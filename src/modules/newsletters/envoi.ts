import { Prisma } from "@prisma/client";
import { LANGUES, lireLangue, traduire } from "@/lib/langue";
import { ENVOIS_PAR_MINUTE } from "@/lib/cadence-envoi";
import { BOITES, compteBoite, quotaJourBoite, type BoiteEnvoi } from "@/lib/mail";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { enqueueNotifications, pausesComptes } from "@/modules/notifications/jobs";
import { boitePourModele } from "@/modules/notifications/boites";
import type { Actor } from "@/modules/participants/service";
import {
  planifierEnvoi,
  RepartitionImpossible,
  type CompteEnvoi,
  type Lot,
  type Reservation,
} from "./repartition";
import { NewsletterRuleError, type Ciblage } from "./schema";
import { publierNewsletter, urlFichier } from "./service";

/**
 * Envoi d'une newsletter aux participants (25 novembre 2026).
 *
 * L'annonce part **à la publication**, d'un seul geste : « Publier et
 * envoyer ». Ce n'est pas un effet de bord d'enregistrement — le bouton dit sa
 * portée (« … à 812 participants ») et demande confirmation —, et il ne peut
 * servir qu'une fois : `sentAt` est posé avant la mise en file, par une
 * écriture conditionnelle qui fait échouer le second clic.
 *
 * Les destinataires sont répartis entre les boîtes retenues
 * (`repartition.ts`) : chaque compte dans la limite de son quota du jour, le
 * reste programmé les jours suivants.
 */

/**
 * Part du quota quotidien laissée aux autres envois.
 *
 * La boîte des accès porte aussi les liens de connexion et les badges, celle de
 * la participation les confirmations : une newsletter ne doit pas les assécher.
 */
export const RESERVE_QUOTA = 0.2;

/** Statuts du journal qui ont consommé du quota. Un échec n'a rien coûté. */
const STATUTS_CONSOMMES = ["QUEUED", "SENT", "BOUNCED"] as const;

export interface BoiteDisponible {
  boite: BoiteEnvoi;
  libelle: string;
  sert: string;
  cle: string;
  adresse: string;
  quota: number;
  plafond: number;
  dejaUtilise: number;
  /** Boîte repliée sur le compte d'une autre : sa capacité n'est pas en plus. */
  partageAvec: BoiteEnvoi | null;
  /** Compte bloqué par son fournisseur : heure de reprise (ISO), sinon `null`. */
  pauseJusqua: string | null;
}

/**
 * Messages partis sur vingt-quatre heures, par compte.
 *
 * Les lignes antérieures au 25 novembre n'ont pas de boîte : elle se déduit
 * alors du modèle, ce qui est juste sauf pour les rares envois qui forçaient la
 * leur.
 */
async function consommationParCompte(): Promise<Map<string, number>> {
  const depuis = new Date(Date.now() - 24 * 3600_000);
  const lignes = await prisma.notificationLog.groupBy({
    by: ["boite", "templateKey"],
    where: { createdAt: { gte: depuis }, status: { in: [...STATUTS_CONSOMMES] } },
    _count: { _all: true },
  });

  const parCompte = new Map<string, number>();
  for (const ligne of lignes) {
    const boite = (ligne.boite as BoiteEnvoi | null) ?? boitePourModele(ligne.templateKey);
    const cle = compteBoite(boite in BOITES ? boite : "transactionnel").cle;
    parCompte.set(cle, (parCompte.get(cle) ?? 0) + ligne._count._all);
  }
  return parCompte;
}

/** Les boîtes, leur compte réel, leur quota et ce qu'elles ont déjà envoyé. */
export async function boitesDisponibles(): Promise<BoiteDisponible[]> {
  const consommation = await consommationParCompte();
  const pauses = pausesComptes();
  const vues = new Map<string, BoiteEnvoi>();

  return (Object.keys(BOITES) as BoiteEnvoi[]).map((boite) => {
    const { cle, adresse } = compteBoite(boite);
    const quota = quotaJourBoite(boite);
    const partageAvec = vues.get(cle) ?? null;
    if (!partageAvec) vues.set(cle, boite);
    return {
      boite,
      libelle: BOITES[boite].libelle,
      sert: BOITES[boite].sert,
      cle,
      adresse,
      quota,
      plafond: Math.floor(quota * (1 - RESERVE_QUOTA)),
      dejaUtilise: consommation.get(cle) ?? 0,
      partageAvec,
      pauseJusqua: pauses.get(cle) ?? null,
    };
  });
}

/** Plan d'envoi enregistré avec une newsletter. */
export function lireLots(brut: unknown): Lot[] {
  if (!brut || typeof brut !== "object" || !("lots" in brut)) return [];
  const lots = (brut as { lots: unknown }).lots;
  return Array.isArray(lots) ? (lots as Lot[]) : [];
}

/** Une mise en file : l'envoi initial, puis chaque relance. */
export interface Lancement {
  date: string;
  generation: number;
  destinataires: number;
  mode: "initial" | "relance";
}

/**
 * État de l'envoi, rangé dans `Newsletter.envoi` (28 novembre 2026).
 *
 * La **génération** est ce qui permet d'arrêter : chaque message mis en file
 * porte la sienne, et le worker abandonne ceux dont la génération n'est plus
 * la courante (`notifications/jobs.ts`). Arrêter, c'est donc passer à la
 * génération suivante sans rien mettre en file ; relancer, c'est mettre en
 * file sous la génération courante. Les messages déjà en file — y compris ceux
 * reportés pour quota — n'ont pas à être retrouvés un par un dans la file.
 */
export interface EtatEnvoi {
  lots: Lot[];
  jours: number;
  generation: number;
  arreteLe: string | null;
  lancements: Lancement[];
}

/** Relit l'état ; les envois antérieurs au 28 novembre sont en génération 0. */
export function lireEtatEnvoi(
  brut: unknown,
  repli?: { sentAt: Date | null; sentCount: number },
): EtatEnvoi {
  const objet = (brut && typeof brut === "object" ? brut : {}) as Partial<EtatEnvoi>;
  const lancements = Array.isArray(objet.lancements) ? objet.lancements : [];
  return {
    lots: lireLots(brut),
    jours: typeof objet.jours === "number" ? objet.jours : 0,
    generation: typeof objet.generation === "number" ? objet.generation : 0,
    arreteLe: typeof objet.arreteLe === "string" ? objet.arreteLe : null,
    lancements:
      lancements.length > 0 || !repli?.sentAt
        ? lancements
        : [
            {
              date: repli.sentAt.toISOString(),
              generation: 0,
              destinataires: repli.sentCount,
              mode: "initial",
            },
          ],
  };
}

/** Lots des autres newsletters encore en cours ou à venir, à déduire des capacités. */
async function reservationsEnCours(editionId: string, saufId: string): Promise<Reservation[]> {
  const depuis = new Date(Date.now() - 24 * 3600_000);
  const autres = await prisma.newsletter.findMany({
    where: { editionId, id: { not: saufId }, sentAt: { not: null } },
    select: { envoi: true },
  });
  return (
    autres
      .map((autre) => lireEtatEnvoi(autre.envoi))
      // Un envoi arrêté ne réserve plus rien : ses messages ne partiront pas.
      .filter((etat) => !etat.arreteLe)
      .flatMap((etat) => etat.lots)
      .map((lot) => ({ cle: lot.cle, debut: new Date(lot.debut), nombre: lot.nombre }))
      .filter((reservation) => reservation.debut > depuis)
  );
}

/** Participants qui ont déjà reçu cette newsletter (journal, depuis le premier envoi). */
async function dejaServis(sentAt: Date | null): Promise<Set<string>> {
  if (!sentAt) return new Set();
  const lignes = await prisma.notificationLog.findMany({
    where: {
      templateKey: "newsletter_published",
      status: "SENT",
      createdAt: { gte: sentAt },
      participantId: { not: null },
    },
    distinct: ["participantId"],
    select: { participantId: true },
  });
  return new Set(lignes.map((ligne) => ligne.participantId!));
}

const CHAMPS_DESTINATAIRE = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  publicId: true,
  locale: true,
} as const;

type Destinataire = Prisma.ParticipantGetPayload<{ select: typeof CHAMPS_DESTINATAIRE }>;

/**
 * Les destinataires d'un ciblage, dans l'ordre des catégories.
 *
 * - Une liste **précise** (adresses ou identifiants) remplace catégories et
 *   statuts : c'est le cas « renvoyer à ces vingt personnes-là ».
 * - Une même adresse inscrite deux fois ne reçoit qu'un message : le 28
 *   novembre, un participant inscrit trois fois l'a reçu… trois fois en échec.
 * - `exclureDejaServis` écarte ceux qui l'ont déjà reçue.
 */
async function choisirDestinataires(
  editionId: string,
  ciblage: Ciblage,
  sentAt: Date | null,
): Promise<{ destinataires: Destinataire[]; introuvables: string[] }> {
  const adresses = ciblage.precis.filter((valeur) => valeur.includes("@"));
  const identifiants = ciblage.precis.filter((valeur) => !valeur.includes("@"));

  const where: Prisma.ParticipantWhereInput =
    ciblage.precis.length > 0
      ? {
          editionId,
          deletedAt: null,
          OR: [
            ...(adresses.length ? [{ email: { in: adresses } }] : []),
            ...(identifiants.length ? [{ publicId: { in: identifiants } }] : []),
          ],
        }
      : {
          editionId,
          deletedAt: null,
          status: { in: [...ciblage.statuts] },
          ...(ciblage.categoryIds.length ? { categoryId: { in: ciblage.categoryIds } } : {}),
        };

  const [participants, servis] = await Promise.all([
    prisma.participant.findMany({
      where,
      select: CHAMPS_DESTINATAIRE,
      orderBy: [{ category: { sortOrder: "asc" } }, { lastName: "asc" }, { firstName: "asc" }],
    }),
    ciblage.exclureDejaServis ? dejaServis(sentAt) : Promise.resolve(new Set<string>()),
  ]);

  const vues = new Set<string>();
  const destinataires = participants.filter((participant) => {
    const adresse = participant.email.trim().toLowerCase();
    if (servis.has(participant.id) || vues.has(adresse)) return false;
    vues.add(adresse);
    return true;
  });

  // Ce qui a été demandé et ne correspond à aucun participant : signalé, pour
  // qu'une faute de frappe ne passe pas pour un envoi réussi.
  const trouves = new Set(
    participants.flatMap((participant) => [
      participant.email.trim().toLowerCase(),
      participant.publicId.toLowerCase(),
    ]),
  );
  const introuvables = ciblage.precis.filter((valeur) => !trouves.has(valeur.toLowerCase()));

  return { destinataires, introuvables };
}

function comptesRetenus(boites: BoiteDisponible[], ciblage: Ciblage): CompteEnvoi[] {
  return boites
    .filter((boite) => ciblage.boites.includes(boite.boite))
    .map((boite) => ({
      cle: boite.cle,
      boite: boite.boite,
      adresse: boite.adresse,
      plafond: boite.plafond,
      dejaUtilise: boite.dejaUtilise,
    }));
}

export interface ApercuEnvoi {
  destinataires: number;
  lots: Lot[];
  jours: number;
  /** Boîtes cochées qui partagent le compte d'une autre cochée : sans effet. */
  doublons: BoiteEnvoi[];
  /** Adresses ou identifiants demandés qui ne correspondent à aucun participant. */
  introuvables: string[];
  erreur?: string;
}

function planifier(
  nombre: number,
  boites: BoiteDisponible[],
  ciblage: Ciblage,
  reservations: Reservation[],
) {
  return planifierEnvoi(nombre, comptesRetenus(boites, ciblage), new Date(), {
    envoisParMinute: ENVOIS_PAR_MINUTE,
    reservations,
  });
}

/** Ce que l'envoi ferait, sans rien envoyer : nombre et plan par boîte et par jour. */
export async function apercuEnvoi(
  editionId: string,
  newsletterId: string,
  ciblage: Ciblage,
): Promise<ApercuEnvoi> {
  const newsletter = await prisma.newsletter.findUniqueOrThrow({
    where: { id: newsletterId },
    select: { sentAt: true },
  });
  const [{ destinataires, introuvables }, boites, reservations] = await Promise.all([
    choisirDestinataires(editionId, ciblage, newsletter.sentAt),
    boitesDisponibles(),
    reservationsEnCours(editionId, newsletterId),
  ]);

  const comptes = comptesRetenus(boites, ciblage);
  const doublons = comptes
    .filter((compte, index) => comptes.findIndex((autre) => autre.cle === compte.cle) !== index)
    .map((compte) => compte.boite);

  try {
    const plan = planifier(destinataires.length, boites, ciblage, reservations);
    return {
      destinataires: destinataires.length,
      lots: plan.lots,
      jours: plan.jours,
      doublons,
      introuvables,
    };
  } catch (erreur) {
    if (!(erreur instanceof RepartitionImpossible)) throw erreur;
    return {
      destinataires: destinataires.length,
      lots: [],
      jours: 0,
      doublons,
      introuvables,
      erreur: erreur.message,
    };
  }
}

/** Met en file, sous une génération donnée, et rend le plan retenu. */
async function enfiler(
  editionId: string,
  newsletter: {
    id: string;
    slug: string;
    titleFr: string;
    titleEn: string;
    titlePt: string | null;
    excerptFr: string;
    excerptEn: string;
    excerptPt: string | null;
  },
  destinataires: Destinataire[],
  ciblage: Ciblage,
  generation: number,
) {
  const [boites, reservations] = await Promise.all([
    boitesDisponibles(),
    reservationsEnCours(editionId, newsletter.id),
  ]);

  let plan;
  try {
    plan = planifier(destinataires.length, boites, ciblage, reservations);
  } catch (erreur) {
    if (erreur instanceof RepartitionImpossible) throw new NewsletterRuleError(erreur.message);
    throw erreur;
  }

  const baseUrl = process.env.PUBLIC_BASE_URL ?? "http://localhost:3000";
  const communes = {
    lien_newsletter: `${baseUrl}/newsletters/${newsletter.slug}`,
    lien_fichier: `${baseUrl}${urlFichier(newsletter.id)}`,
    lien_espace: `${baseUrl}/mon-espace`,
  };
  const parLangue = Object.fromEntries(
    LANGUES.map((langue) => [
      langue,
      {
        titre: traduire(langue, {
          fr: newsletter.titleFr,
          en: newsletter.titleEn,
          pt: newsletter.titlePt,
        }),
        chapo: traduire(langue, {
          fr: newsletter.excerptFr,
          en: newsletter.excerptEn,
          pt: newsletter.excerptPt,
        }),
      },
    ]),
  );

  await enqueueNotifications(
    destinataires.map((destinataire, index) => ({
      payload: {
        editionId,
        templateKey: "newsletter_published",
        to: destinataire.email,
        participantId: destinataire.id,
        boite: plan.affectations[index]!.boite,
        newsletter: { id: newsletter.id, generation },
        variables: {
          prenom: destinataire.firstName,
          nom: destinataire.lastName,
          identifiant: destinataire.publicId,
          ...communes,
          ...parLangue[lireLangue(destinataire.locale)],
        },
      },
      idempotencyKey: `newsletter-${newsletter.id}-g${generation}-${destinataire.id}`,
      runAt: plan.affectations[index]!.runAt,
    })),
  );

  return plan;
}

/**
 * Publie (si besoin) et envoie.
 *
 * Les destinataires sont pris dans l'ordre des catégories (`sortOrder`) : si
 * l'envoi s'étale sur plusieurs jours, ce sont les premières catégories qui
 * reçoivent le premier jour.
 */
export async function publierEtEnvoyer(
  editionId: string,
  id: string,
  ciblage: Ciblage,
  acteur: Actor,
): Promise<{ destinataires: number; lots: Lot[]; jours: number }> {
  const avant = await prisma.newsletter.findUniqueOrThrow({ where: { id } });
  if (avant.sentAt) {
    throw new NewsletterRuleError(
      `Déjà envoyée le ${avant.sentAt.toLocaleDateString("fr-FR")} : utilisez « Relancer l'envoi ».`,
    );
  }
  if (!avant.filePath) {
    throw new NewsletterRuleError("Déposez le fichier PDF avant d'envoyer la newsletter.");
  }

  const { destinataires } = await choisirDestinataires(editionId, ciblage, null);
  if (destinataires.length === 0) {
    throw new NewsletterRuleError("Aucun participant ne correspond à ces critères.");
  }

  const newsletter = await publierNewsletter(id, acteur);

  // Le verrou : une écriture conditionnelle. Deux clics simultanés ne posent
  // `sentAt` qu'une fois, et le second s'arrête ici.
  const maintenant = new Date();
  const verrou = await prisma.newsletter.updateMany({
    where: { id, sentAt: null },
    data: { sentAt: maintenant, sentCount: destinataires.length },
  });
  if (verrou.count === 0) {
    throw new NewsletterRuleError("Cette newsletter vient d'être envoyée.");
  }

  let plan;
  try {
    plan = await enfiler(editionId, newsletter, destinataires, ciblage, 0);
  } catch (erreur) {
    // Rien n'est parti : le verrou est levé pour qu'un nouvel essai soit possible.
    await prisma.newsletter.update({ where: { id }, data: { sentAt: null, sentCount: 0 } });
    throw erreur;
  }

  const etat: EtatEnvoi = {
    lots: plan.lots,
    jours: plan.jours,
    generation: 0,
    arreteLe: null,
    lancements: [
      {
        date: maintenant.toISOString(),
        generation: 0,
        destinataires: destinataires.length,
        mode: "initial",
      },
    ],
  };
  await prisma.newsletter.update({
    where: { id },
    data: {
      audience: { categoryIds: ciblage.categoryIds, statuts: ciblage.statuts },
      envoi: etat as unknown as Prisma.InputJsonValue,
    },
  });

  await audit.log({
    actorType: acteur.type,
    actorUserId: acteur.userId,
    action: "newsletter.sent",
    entity: "Newsletter",
    entityId: id,
    after: {
      slug: newsletter.slug,
      destinataires: destinataires.length,
      categories: ciblage.categoryIds,
      statuts: ciblage.statuts,
      lots: plan.lots.map((lot) => ({ boite: lot.boite, jour: lot.jour, nombre: lot.nombre })),
    },
  });

  return { destinataires: destinataires.length, lots: plan.lots, jours: plan.jours };
}

/**
 * Arrête l'envoi (28 novembre 2026) : les messages encore en file — prévus
 * plus tard, ou reportés après un refus du fournisseur — sont abandonnés par le
 * worker sans être envoyés. Ce qui est déjà parti l'est.
 */
export async function arreterEnvoi(id: string, acteur: Actor): Promise<void> {
  const newsletter = await prisma.newsletter.findUniqueOrThrow({ where: { id } });
  if (!newsletter.sentAt) throw new NewsletterRuleError("Cette newsletter n'a pas été envoyée.");
  const etat = lireEtatEnvoi(newsletter.envoi, newsletter);
  if (etat.arreteLe) return;

  const apres: EtatEnvoi = {
    ...etat,
    generation: etat.generation + 1,
    arreteLe: new Date().toISOString(),
  };
  await prisma.newsletter.update({
    where: { id },
    data: { envoi: apres as unknown as Prisma.InputJsonValue },
  });

  await audit.log({
    actorType: acteur.type,
    actorUserId: acteur.userId,
    action: "newsletter.send_stopped",
    entity: "Newsletter",
    entityId: id,
    after: { generationAbandonnee: etat.generation },
  });
}

/**
 * Relance l'envoi vers un nouveau ciblage. Un envoi encore en cours est
 * d'abord arrêté : deux files pour la même newsletter écriraient deux fois.
 */
export async function relancerEnvoi(
  editionId: string,
  id: string,
  ciblage: Ciblage,
  acteur: Actor,
): Promise<{ destinataires: number; jours: number; introuvables: string[] }> {
  const newsletter = await prisma.newsletter.findUniqueOrThrow({ where: { id } });
  if (!newsletter.sentAt) {
    throw new NewsletterRuleError("Cette newsletter n'a pas encore été envoyée.");
  }
  if (!newsletter.filePath) {
    throw new NewsletterRuleError("La newsletter n'a plus de fichier PDF : déposez-le d'abord.");
  }

  const { destinataires, introuvables } = await choisirDestinataires(
    editionId,
    ciblage,
    newsletter.sentAt,
  );
  if (destinataires.length === 0) {
    throw new NewsletterRuleError(
      ciblage.exclureDejaServis
        ? "Personne à relancer : tous les participants visés l'ont déjà reçue."
        : "Aucun participant ne correspond à ces critères.",
    );
  }

  const etat = lireEtatEnvoi(newsletter.envoi, newsletter);
  // Déjà arrêté, la génération a avancé : elle sert telle quelle. Sinon,
  // l'envoi en cours est abandonné en passant à la suivante.
  const generation = etat.arreteLe ? etat.generation : etat.generation + 1;

  // La génération est écrite **avant** la mise en file : les messages de
  // l'envoi précédent qui passeraient pendant la relance sont déjà abandonnés.
  await prisma.newsletter.update({
    where: { id },
    data: {
      envoi: { ...etat, generation, arreteLe: null } as unknown as Prisma.InputJsonValue,
    },
  });

  const plan = await enfiler(editionId, newsletter, destinataires, ciblage, generation);

  const apres: EtatEnvoi = {
    lots: plan.lots,
    jours: plan.jours,
    generation,
    arreteLe: null,
    lancements: [
      ...etat.lancements,
      {
        date: new Date().toISOString(),
        generation,
        destinataires: destinataires.length,
        mode: "relance",
      },
    ],
  };
  await prisma.newsletter.update({
    where: { id },
    data: { envoi: apres as unknown as Prisma.InputJsonValue },
  });

  await audit.log({
    actorType: acteur.type,
    actorUserId: acteur.userId,
    action: "newsletter.send_relaunched",
    entity: "Newsletter",
    entityId: id,
    after: {
      generation,
      destinataires: destinataires.length,
      precis: ciblage.precis.length,
      exclureDejaServis: ciblage.exclureDejaServis,
      categories: ciblage.categoryIds,
      statuts: ciblage.statuts,
      lots: plan.lots.map((lot) => ({ boite: lot.boite, jour: lot.jour, nombre: lot.nombre })),
    },
  });

  return { destinataires: destinataires.length, jours: plan.jours, introuvables };
}

export interface Avancement {
  /** Destinataires servis depuis le dernier lancement. */
  partis: number;
  /** En échec depuis le dernier lancement, sans avoir été servis depuis. */
  echecs: number;
  /** Encore en file — zéro une fois l'envoi arrêté. */
  restants: number;
  arrete: boolean;
  /** Participants qui ont reçu la newsletter, tous lancements confondus. */
  recusTotal: number;
}

/**
 * Avancement du dernier lancement, lu dans le journal.
 *
 * Compté **par destinataire** et non par ligne : un message refusé faute de
 * quota laisse une ligne en échec puis une ligne envoyée au report suivant, et
 * ne doit compter qu'une fois, comme servi. Si deux newsletters partent en même
 * temps, leurs lignes se confondent — le modèle est le même — et les chiffres
 * deviennent approximatifs.
 */
export async function avancementEnvoi(newsletter: {
  sentAt: Date | null;
  sentCount: number;
  envoi: unknown;
}): Promise<Avancement | null> {
  if (!newsletter.sentAt) return null;
  const etat = lireEtatEnvoi(newsletter.envoi, newsletter);
  const dernier = etat.lancements.at(-1);
  const depuis = dernier ? new Date(dernier.date) : newsletter.sentAt;
  const vises = dernier?.destinataires ?? newsletter.sentCount;

  const [lignes, recus] = await Promise.all([
    prisma.notificationLog.findMany({
      where: {
        templateKey: "newsletter_published",
        createdAt: { gte: depuis },
        participantId: { not: null },
      },
      select: { participantId: true, status: true },
    }),
    dejaServis(newsletter.sentAt),
  ]);

  const servis = new Set<string>();
  const enEchec = new Set<string>();
  for (const ligne of lignes) {
    if (ligne.status === "SENT") servis.add(ligne.participantId!);
    else if (ligne.status === "FAILED" || ligne.status === "BOUNCED") {
      enEchec.add(ligne.participantId!);
    }
  }
  const partis = Math.min(servis.size, vises);
  const echecs = [...enEchec].filter((id) => !servis.has(id)).length;
  const arrete = Boolean(etat.arreteLe);
  return {
    partis,
    echecs,
    restants: arrete ? 0 : Math.max(0, vises - partis - echecs),
    arrete,
    recusTotal: recus.size,
  };
}
