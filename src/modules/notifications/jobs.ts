import { lireLangue, type Langue } from "@/lib/langue";
import { ENVOIS_PAR_MINUTE, momentEnvoi } from "@/lib/cadence-envoi";
import { compteBoite, estRefusQuota, type BoiteEnvoi } from "@/lib/mail";
import { jobQueue } from "@/lib/queue";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import type { Actor } from "@/modules/participants/service";
import { bulkWhere, sendTemplatedEmail, type BulkFilter } from "./service";
import { BOITE_PAR_MODELE, boitePourModele } from "./boites";
import { planifierEnvoi, type CompteEnvoi, type Lot, type Reservation } from "./repartition";

export interface NotificationJobPayload {
  editionId: string;
  templateKey: string;
  to: string;
  variables: Record<string, string>;
  participantId?: string;
  /**
   * Langue imposée. Sans elle, `sendTemplatedEmail` la déduit du participant —
   * ce qui ne marche pas pour un intervenant, qui n'en a pas et n'est pas
   * toujours rattaché à un participant.
   */
  locale?: Langue;
  /** Adresse de réponse (formulaire de contact). */
  replyTo?: string;
  /**
   * Boîte d'envoi (`lib/mail.ts`). Absente, c'est `transactionnel` : seuls les
   * points d'entrée qui envoient en nombre se déclarent `campagne`.
   */
  boite?: BoiteEnvoi;
  /**
   * Nombre de reports déjà subis pour cause de quota. Interne à la file —
   * aucun appelant ne le renseigne.
   */
  reports?: number;
  /**
   * Envoi d'une newsletter et sa génération (28 novembre 2026) : le worker
   * abandonne le message si l'envoi a été arrêté ou relancé depuis
   * (`newsletters/envoi.ts`).
   */
  newsletter?: { id: string; generation: number };
}

/** Au-delà, on cesse de reporter : les pauses doublent à chaque refus. */
const REPORTS_MAX = 5;

/**
 * Pause d'un compte après un refus de son fournisseur.
 *
 * Un quota journalier ne se libère qu'au fil de la fenêtre glissante : six
 * heures. Un bridage temporaire (`4.7.0`, « too many login attempts ») retombe
 * plus vite — quinze minutes —, mais **double** à chaque nouveau refus : Google
 * prolonge le blocage tant qu'on insiste.
 */
export function dureePause(error: unknown, niveau: number): number {
  const message = error instanceof Error ? error.message : String(error);
  const journalier = /\b5\.4\.5\b/.test(message) || /daily (user )?sending limit/i.test(message);
  if (journalier) return 6 * 3600_000;
  return Math.min(15 * 60_000 * 2 ** niveau, 6 * 3600_000);
}

/**
 * Disjoncteur par compte d'envoi (28 novembre 2026).
 *
 * ## Le défaut qu'il ferme
 *
 * Le 28 novembre, une newsletter de 1 451 destinataires répartie sur deux
 * comptes Gmail a buté sur `454-4.7.0 Too many login attempts`. Chaque message
 * était bien reporté de quinze minutes — mais **chacun pour soi** : le suivant
 * dans la file retentait aussitôt une connexion, et quinze minutes plus tard
 * les centaines de reports revenaient ensemble. Or chaque tentative compte pour
 * Google comme une connexion de plus : il prolongeait le blocage, et plus rien
 * ne partait.
 *
 * ## La réponse
 *
 * Le premier refus **met le compte en pause**. Pendant la pause, aucun message
 * de ce compte ne tente de connexion : il est reprogrammé directement après
 * elle, sur un créneau à la cadence normale (`ENVOIS_PAR_MINUTE`), si bien que
 * la reprise se fait en file indienne et non en vague. Le premier envoi réussi
 * lève la pause.
 *
 * L'état vit dans la mémoire du processus qui porte le worker : un seul en
 * production. Un redémarrage l'efface — au pire, un message retente et
 * réarme la pause.
 */
const pauses = new Map<string, { jusqua: number; niveau: number; creneau: number }>();

/** Comptes en pause, et l'heure de reprise (ISO) — pour l'écran d'envoi. */
export function pausesComptes(): Map<string, string> {
  const maintenant = Date.now();
  return new Map(
    [...pauses.entries()]
      .filter(([, pause]) => pause.jusqua > maintenant)
      .map(([cle, pause]) => [cle, new Date(pause.jusqua).toISOString()]),
  );
}

function poserPause(cle: string, error: unknown): void {
  const avant = pauses.get(cle);
  // Un nouveau refus peu après la fin de la précédente pause : Google n'a pas
  // désarmé, la pause suivante est plus longue.
  const niveau = avant && avant.jusqua > Date.now() - 3600_000 ? avant.niveau + 1 : 0;
  const jusqua = Date.now() + dureePause(error, niveau);
  pauses.set(cle, { jusqua, niveau, creneau: jusqua });
}

/** Prochain créneau libre après la pause, à la cadence normale du compte. */
function creneauApresPause(cle: string): Date {
  const pause = pauses.get(cle)!;
  pause.creneau = Math.max(pause.creneau, pause.jusqua) + Math.round(60_000 / ENVOIS_PAR_MINUTE);
  return new Date(pause.creneau);
}

/**
 * Remet en file plus tard. `compte` : le report suit un vrai refus et compte
 * dans `REPORTS_MAX` ; un message retenu par la pause sans avoir rien tenté ne
 * compte pas.
 *
 * La clé porte l'heure : une clé déjà prise par un job encore en attente
 * ferait **ignorer** la mise en file, et le message serait perdu sans bruit.
 */
async function reprogrammer(
  payload: NotificationJobPayload,
  runAt: Date,
  compte: boolean,
): Promise<boolean> {
  const reports = (payload.reports ?? 0) + (compte ? 1 : 0);
  if (reports > REPORTS_MAX) return false;
  await jobQueue.enqueue(
    "notification.send",
    { ...payload, reports },
    {
      idempotencyKey: `report-${reports}-${payload.templateKey}-${payload.participantId ?? payload.to}-${runAt.getTime()}`,
      runAt,
    },
  );
  return true;
}

/**
 * Modèles qu'une personne attend devant son écran : en pause, ils sortent par
 * la transactionnelle plutôt que d'attendre la fin du blocage.
 */
const SECOURS_TRANSACTIONNEL = new Set(["magic_link", "speaker_link"]);

const MOTIF_NEWSLETTER = /\/newsletters\/([^/?#]+)\/fichier/;

/**
 * Message d'une newsletter dont l'envoi a été arrêté ou relancé depuis sa mise
 * en file. Les messages mis en file avant le 28 novembre ne portent pas
 * `newsletter` : l'identifiant se lit dans leur lien de téléchargement, et leur
 * génération est 0.
 */
async function envoiAbandonne(payload: NotificationJobPayload): Promise<boolean> {
  if (payload.templateKey !== "newsletter_published") return false;
  const id = payload.newsletter?.id ?? payload.variables.lien_fichier?.match(MOTIF_NEWSLETTER)?.[1];
  if (!id) return false;
  const newsletter = await prisma.newsletter.findUnique({ where: { id }, select: { envoi: true } });
  if (!newsletter) return true;
  const etat = (newsletter.envoi ?? {}) as { generation?: number; arreteLe?: string | null };
  return (payload.newsletter?.generation ?? 0) !== (etat.generation ?? 0) || Boolean(etat.arreteLe);
}

let registered = false;

/**
 * Enregistrement paresseux (même raison que pour les invitations : éviter
 * d'ouvrir un worker BullMQ à l'import du module, et garder BullMQ hors du
 * bundle Edge du middleware).
 */
export function registerNotificationJobs(): void {
  if (registered) return;
  registered = true;

  jobQueue.process<NotificationJobPayload>("notification.send", async (payload) => {
    if (await envoiAbandonne(payload)) return;

    const boite = payload.boite ?? boitePourModele(payload.templateKey);
    const cle = compteBoite(boite).cle;
    const pause = pauses.get(cle);

    if (pause && pause.jusqua > Date.now()) {
      const secours = compteBoite("transactionnel").cle;
      const secoursLibre = (pauses.get(secours)?.jusqua ?? 0) <= Date.now();
      if (SECOURS_TRANSACTIONNEL.has(payload.templateKey) && secours !== cle && secoursLibre) {
        await sendTemplatedEmail({ ...payload, boite: "transactionnel" });
        return;
      }
      // Aucune tentative pendant la pause : c'est elle qui prolongerait le blocage.
      await reprogrammer(payload, creneauApresPause(cle), false);
      return;
    }

    try {
      await sendTemplatedEmail({ ...payload, boite });
      pauses.delete(cle);
    } catch (error) {
      if (!estRefusQuota(error)) throw error;
      poserPause(cle, error);
      if (!(await reprogrammer(payload, creneauApresPause(cle), true))) throw error;
    }
  });
}

/**
 * Mise en file d'une notification — jamais d'envoi synchrone (brief §3.3).
 *
 * `runAt` permet de programmer un envoi à l'avance (rappels J-7 et J-1) : sans
 * lui, un rappel « dans sept jours » partait à la seconde où on le planifiait.
 */
export async function enqueueNotification(
  payload: NotificationJobPayload,
  idempotencyKey?: string,
  runAt?: Date,
): Promise<void> {
  registerNotificationJobs();
  await jobQueue.enqueue("notification.send", payload, { idempotencyKey, runAt });
}

/**
 * Mise en file **en tête** (23 novembre 2026) : pour ce qu'une personne attend
 * devant son écran — lien de connexion, code du BackOffice. Une campagne ou un
 * lot de badges en cours ne doit pas faire expirer un code avant son départ.
 */
export async function enqueueNotificationPrioritaire(
  payload: NotificationJobPayload,
  idempotencyKey?: string,
): Promise<void> {
  registerNotificationJobs();
  await jobQueue.enqueue("notification.send", payload, { idempotencyKey, prioritaire: true });
}

/**
 * Mise en file d'une série de notifications **en une écriture**.
 *
 * Avertir les inscrits d'un panel déplacé peut viser deux cents personnes : un
 * `enqueueNotification` par destinataire ferait deux cents allers-retours au
 * milieu de l'enregistrement du formulaire (même constat qu'au §22 pour les
 * invitations).
 */
export async function enqueueNotifications(
  entrees: { payload: NotificationJobPayload; idempotencyKey?: string; runAt?: Date }[],
): Promise<void> {
  if (entrees.length === 0) return;
  registerNotificationJobs();
  await jobQueue.enqueueMany(
    "notification.send",
    entrees.map((entree) => ({
      payload: entree.payload,
      options: { idempotencyKey: entree.idempotencyKey, runAt: entree.runAt },
    })),
  );
}

/**
 * Envoi groupé (brief §5.13). Un job **par destinataire** plutôt qu'un job
 * unique qui boucle : un échec isolé (adresse invalide) n'interrompt pas la
 * campagne, chaque envoi est réessayé indépendamment, et `NotificationLog`
 * garde une ligne par participant.
 *
 * La clé d'idempotence porte l'identifiant de campagne : relancer le même envoi
 * groupé deux fois d'affilée ne double pas les messages, alors qu'une nouvelle
 * campagne vers les mêmes personnes reste possible.
 */
export async function enqueueBulk(options: {
  editionId: string;
  templateKey: string;
  filter: BulkFilter;
  variables?: Record<string, string>;
  /** Variables propres à la langue du destinataire (titre et chapô d'une newsletter…). */
  variablesParLangue?: Partial<Record<string, Record<string, string>>>;
  /**
   * Écarte les participants à qui ce modèle a **déjà** été envoyé avec succès.
   *
   * Sert à reprendre une campagne interrompue sans servir deux fois ceux
   * qu'elle avait atteints — le cas du 17 novembre 2026, où 80 des 273 rappels
   * J-7 étaient partis avant que la boîte d'envoi ne coupe. Hors reprise, on
   * laisse à faux : une relance délibérée vers les mêmes personnes reste
   * légitime, et ce n'est pas au code d'en décider.
   */
  exclureDejaRecu?: boolean;
  /**
   * Boîtes retenues pour cet envoi (16 décembre 2026).
   *
   * Vide, le modèle décide seul comme avant. Renseignées, les destinataires
   * sont répartis entre ces comptes, chacun dans la limite de son quota du
   * jour, le surplus programmé les jours suivants — exactement ce que fait la
   * newsletter, et par le même module (`repartition.ts`).
   */
  comptes?: CompteEnvoi[];
  /** Ce que d'autres envois ont déjà promis à ces comptes (newsletters en vol). */
  reservations?: Reservation[];
  actor: Actor;
}): Promise<{ campaignId: string; queued: number; exclus: number; lots: Lot[]; jours: number }> {
  const campaignId = crypto.randomUUID();
  const baseUrl = process.env.PUBLIC_BASE_URL ?? "http://localhost:3000";

  const tous = await prisma.participant.findMany({
    where: bulkWhere(options.editionId, options.filter),
    select: {
      id: true,
      email: true,
      firstName: true,
      lastName: true,
      publicId: true,
      locale: true,
    },
  });

  let dejaServis = new Set<string>();
  if (options.exclureDejaRecu) {
    const lignes = await prisma.notificationLog.findMany({
      where: { templateKey: options.templateKey, status: "SENT", participantId: { not: null } },
      distinct: ["participantId"],
      select: { participantId: true },
    });
    dejaServis = new Set(lignes.map((ligne) => ligne.participantId!));
  }

  const recipients = tous.filter((candidat) => !dejaServis.has(candidat.id));

  /*
   * Les envois sont **étalés** (`lib/cadence-envoi.ts`), et mis en file en une
   * seule écriture.
   *
   * Sans cadence, 273 rappels sont partis d'un coup le 17 novembre 2026 :
   * Gmail en a accepté 80 puis a refusé les autres. La règle existait pour les
   * invitations depuis septembre ; elle n'avait jamais été reprise ici. Le
   * transport SMTP est mutualisé par ailleurs (`lib/mail.ts`) — c'étaient les
   * connexions que Google comptait, pas les messages, et les deux correctifs
   * vont ensemble.
   */
  const depart = new Date();

  /*
   * Deux régimes, et le second est celui que le BackOffice emprunte depuis le
   * 16 décembre 2026.
   *
   * - **Sans boîtes choisies** : la boîte du modèle (`boites.ts`), et la
   *   cadence seule. C'est ce que faisaient tous les appels jusqu'ici — un
   *   envoi groupé de badges doit sortir par le compte des badges, dont le
   *   quota est dimensionné pour. Le repli reste la campagne, et non le défaut
   *   transactionnel de `boitePourModele` : un modèle créé en base sans passer
   *   par le catalogue, envoyé **en nombre**, a toutes les propriétés d'une
   *   campagne et aucune de celles d'un code de connexion.
   * - **Avec boîtes choisies** : la répartition de la newsletter, qui sait
   *   tenir mille destinataires là où un seul compte Gmail s'arrête à cinq
   *   cents. C'est ce qui rend possible le questionnaire de satisfaction à
   *   tous les participants.
   */
  const plan = options.comptes?.length
    ? planifierEnvoi(recipients.length, options.comptes, depart, {
        envoisParMinute: ENVOIS_PAR_MINUTE,
        reservations: options.reservations,
      })
    : null;
  const boiteDuModele = BOITE_PAR_MODELE[options.templateKey] ?? "campagne";

  await enqueueNotifications(
    recipients.map((recipient, index) => ({
      payload: {
        editionId: options.editionId,
        templateKey: options.templateKey,
        to: recipient.email,
        participantId: recipient.id,
        boite: plan ? plan.affectations[index]!.boite : boiteDuModele,
        variables: {
          prenom: recipient.firstName,
          nom: recipient.lastName,
          identifiant: recipient.publicId,
          lien_espace: `${baseUrl}/mon-espace`,
          lien_badge: `${baseUrl}/mon-espace`,
          ...options.variables,
          ...options.variablesParLangue?.[lireLangue(recipient.locale)],
        },
      },
      idempotencyKey: `bulk-${campaignId}-${recipient.id}`,
      runAt: plan ? plan.affectations[index]!.runAt : momentEnvoi(index, depart),
    })),
  );

  await audit.log({
    actorType: options.actor.type,
    actorUserId: options.actor.userId,
    action: "notification.bulk_sent",
    entity: "Edition",
    entityId: options.editionId,
    after: {
      campaignId,
      templateKey: options.templateKey,
      filter: options.filter,
      recipients: recipients.length,
      exclus: tous.length - recipients.length,
      cadence: ENVOIS_PAR_MINUTE,
      // Quelle boîte a porté combien, et sur combien de jours : c'est ce qu'on
      // relit le jour où l'on cherche pourquoi un message est parti si tard.
      boites: plan ? plan.lots : [{ boite: boiteDuModele, nombre: recipients.length }],
      jours: plan?.jours ?? 1,
    },
  });

  return {
    campaignId,
    queued: recipients.length,
    exclus: tous.length - recipients.length,
    lots: plan?.lots ?? [],
    jours: plan?.jours ?? (recipients.length > 0 ? 1 : 0),
  };
}
