import { depuisHeureLocale } from "@/lib/fuseau";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { momentEnvoi } from "@/lib/cadence-envoi";
import { enqueueNotification } from "./jobs";
import { VARIABLES_PROGRAMME } from "./recap-programme";

/**
 * Rappels planifiés avant le Forum (brief §14, Lot 2).
 *
 * Distincts des relances d'invitation (module 3.3), qui poursuivent ceux qui ne
 * se sont **pas** inscrits : ces rappels-ci s'adressent aux confirmés, pour leur
 * redonner la date, le lieu et le lien vers leur badge.
 *
 * Les envois sont **programmés à l'avance** (`runAt`) plutôt que déclenchés par
 * une tâche planifiée quotidienne : la file sait déjà différer un job, et un
 * cron de plus serait une pièce mobile supplémentaire à surveiller le jour J.
 */

export interface Echeance {
  cle: "reminder_j7" | "reminder_j1";
  libelle: string;
  joursAvant: number;
}

export const ECHEANCES: Echeance[] = [
  { cle: "reminder_j7", libelle: "Une semaine avant", joursAvant: 7 },
  { cle: "reminder_j1", libelle: "La veille", joursAvant: 1 },
];

export interface PlanRappel {
  cle: string;
  libelle: string;
  envoiLe: Date;
  destinataires: number;
  /** Déjà passé : rien ne sera programmé, et l'écran doit le dire. */
  depasse: boolean;
  dejaProgrammes: number;
  /**
   * Le modèle porte-t-il le récapitulatif du programme (`{{programme}}` ou
   * `{{mes_panels}}`) ?
   *
   * Demandé le 13 novembre 2026, et posé par migration — mais un modèle
   * retouché dans le BackOffice n'est jamais écrasé, et l'insertion peut donc
   * ne pas avoir eu lieu. L'écran le signale plutôt que de laisser partir un
   * rappel muet sur le programme, ce que personne ne verrait avant l'envoi.
   */
  recapProgramme: boolean;
}

/** 9 h, heure locale : un rappel reçu à 3 h du matin ne sert personne. */
const HEURE_ENVOI = 9;

export function dateEnvoi(debutEdition: Date, joursAvant: number): Date {
  const envoi = new Date(debutEdition);
  envoi.setUTCDate(envoi.getUTCDate() - joursAvant);
  envoi.setUTCHours(HEURE_ENVOI, 0, 0, 0);
  // 9 h au mur, converti en instant réel : neutre à Dakar.
  return depuisHeureLocale(envoi);
}

/**
 * Clé d'idempotence d'un rappel.
 *
 * Elle porte l'échéance **et** le participant : reprogrammer les rappels après
 * avoir confirmé vingt personnes de plus n'enverra pas un second message aux
 * précédentes. C'est ce qui permet de presser le bouton sans hésiter.
 */
function cleIdempotence(editionId: string, cle: string, participantId: string): string {
  return `${cle}:${editionId}:${participantId}`;
}

async function destinataires(editionId: string) {
  return prisma.participant.findMany({
    where: {
      editionId,
      deletedAt: null,
      // Ceux qui viennent. Un rappel à quelqu'un qui a décliné serait au mieux
      // inutile, au pire blessant.
      status: { in: ["CONFIRMED", "BADGED"] },
    },
    select: { id: true, email: true, firstName: true, locale: true },
  });
}

/** Le modèle emploie-t-il au moins une variable de récapitulatif ? */
function porteLeRecap(
  modele: { bodyFr: string; bodyEn: string; bodyPt: string | null } | null,
): boolean {
  if (!modele) return false;
  const corps = `${modele.bodyFr}\n${modele.bodyEn}\n${modele.bodyPt ?? ""}`;
  return VARIABLES_PROGRAMME.some((nom) => corps.includes(`{{${nom}}}`));
}

export async function apercu(editionId: string, debutEdition: Date): Promise<PlanRappel[]> {
  const attendus = await destinataires(editionId);
  const maintenant = Date.now();

  return Promise.all(
    ECHEANCES.map(async (echeance) => {
      const envoiLe = dateEnvoi(debutEdition, echeance.joursAvant);
      const [dejaProgrammes, modele] = await Promise.all([
        prisma.notificationLog.count({
          where: { templateKey: echeance.cle, participant: { editionId } },
        }),
        prisma.notificationTemplate.findUnique({
          where: { editionId_key_channel: { editionId, key: echeance.cle, channel: "EMAIL" } },
          select: { bodyFr: true, bodyEn: true, bodyPt: true },
        }),
      ]);

      return {
        cle: echeance.cle,
        libelle: echeance.libelle,
        envoiLe,
        destinataires: attendus.length,
        depasse: envoiLe.getTime() < maintenant,
        dejaProgrammes,
        recapProgramme: porteLeRecap(modele),
      };
    }),
  );
}

export interface ResultatPlanification {
  programmes: number;
  ignores: number;
  echeancesDepassees: string[];
}

/**
 * Programme les rappels pour toutes les échéances encore à venir.
 *
 * Une échéance dépassée est **sautée et signalée**, pas envoyée immédiatement :
 * recevoir « le Forum commence dans sept jours » la veille de l'ouverture
 * décrédibiliserait tout le dispositif.
 */
export async function planifier(
  editionId: string,
  debutEdition: Date,
  actorUserId: string | undefined,
): Promise<ResultatPlanification> {
  const attendus = await destinataires(editionId);
  const maintenant = Date.now();

  let programmes = 0;
  let ignores = 0;
  const echeancesDepassees: string[] = [];

  for (const echeance of ECHEANCES) {
    const envoiLe = dateEnvoi(debutEdition, echeance.joursAvant);
    if (envoiLe.getTime() < maintenant) {
      echeancesDepassees.push(echeance.libelle);
      continue;
    }

    /*
     * Ceux qui ont déjà reçu ce rappel sont écartés.
     *
     * La clé d'idempotence de la file ne suffit pas : BullMQ efface un job
     * terminé, si bien qu'une seconde planification après l'envoi recréerait le
     * même message. `NotificationLog` garde la trace, elle.
     */
    const dejaRecu = new Set(
      (
        await prisma.notificationLog.findMany({
          where: { templateKey: echeance.cle, participant: { editionId } },
          select: { participantId: true },
        })
      ).map((ligne) => ligne.participantId),
    );

    /*
     * Les rappels sont **étalés** à partir de l'heure d'échéance.
     *
     * Ils portaient tous le même `runAt` : trois cents messages à la même
     * seconde. Le plafond du transport (`lib/mail.ts`) les écoulait sans
     * rafale de connexions, mais ils restaient une vague qui occupe la boîte
     * d'envoi pendant un quart d'heure. La même règle que les envois groupés
     * s'applique ici — c'est le même geste, et `cadence-envoi.ts` existe pour
     * que les deux modules la partagent.
     */
    const aEnvoyer = attendus.filter((participant) => !dejaRecu.has(participant.id));
    ignores += attendus.length - aEnvoyer.length;

    for (const [index, participant] of aEnvoyer.entries()) {
      await enqueueNotification(
        {
          editionId,
          templateKey: echeance.cle,
          to: participant.email,
          participantId: participant.id,
          variables: { prenom: participant.firstName },
          // Envoi en nombre : boîte de campagne (`lib/mail.ts`). Le 18 novembre
          // 2026, les rappels J-7 avaient épuisé à eux seuls le quota
          // journalier du compte, et les confirmations d'inscription, les
          // badges et les codes de connexion du BackOffice étaient refusés
          // derrière eux.
          boite: "campagne",
        },
        cleIdempotence(editionId, echeance.cle, participant.id),
        momentEnvoi(index, envoiLe),
      );
      programmes++;
    }
  }

  await audit.log({
    actorType: "USER",
    actorUserId,
    action: "reminders.scheduled",
    entity: "Edition",
    entityId: editionId,
    after: { programmes, ignores, echeancesDepassees, destinataires: attendus.length },
  });

  return { programmes, ignores, echeancesDepassees };
}
