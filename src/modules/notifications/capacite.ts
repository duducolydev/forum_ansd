import { BOITES, compteBoite, quotaJourBoite, type BoiteEnvoi } from "@/lib/mail";
import { prisma } from "@/lib/db";
import { boitePourModele } from "./boites";
import { pausesComptes } from "./jobs";

/**
 * Capacité des boîtes d'envoi : quota, consommation, pauses (25 novembre 2026,
 * sorti de `newsletters/envoi.ts` le 16 décembre).
 *
 * ## Pourquoi un module à part
 *
 * Ce calcul est né avec la newsletter, qui fut le premier envoi trop gros pour
 * une seule boîte. L'envoi groupé du BackOffice a depuis le même besoin — le
 * questionnaire de satisfaction s'adresse à tous les participants —, et il ne
 * pouvait pas lire ce qui vivait dans le module des newsletters sans que les
 * deux s'importent l'un l'autre.
 *
 * Ce qui est ici ne dépend d'aucun contenu : seulement des comptes
 * (`lib/mail.ts`), de ce que le journal dit qu'ils ont déjà envoyé, et des
 * pauses que la file leur a posées. La carte « quel modèle sort par quelle
 * boîte » reste dans `boites.ts`, et la répartition proprement dite dans
 * `repartition.ts`, qui est pur.
 */

/**
 * Part du quota quotidien laissée aux autres envois.
 *
 * La boîte des accès porte aussi les liens de connexion et les badges, celle de
 * la participation les confirmations : un envoi en nombre ne doit pas les
 * assécher.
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
