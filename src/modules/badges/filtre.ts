import { bornesJourLocal } from "@/lib/fuseau";

/**
 * Filtre de l'écran Badges, tel qu'il voyage dans l'URL (brief §5.4).
 *
 * Module pur, sans accès à la base : l'écran (composant client), la planche
 * d'impression, la route d'export ZIP et les actions de lot le lisent tous
 * ici. Jusqu'au 22 novembre 2026, chacun recopiait sa propre lecture, et la
 * planche avait oublié le filtre d'export : elle imprimait tout le périmètre
 * là où l'écran n'en montrait qu'une partie.
 */

export interface FiltreBadges {
  categoryId?: string;
  delegationId?: string;
  /** `SANS` : pas encore de badge ; `AVEC` : badge valide ; `REVOQUE` : à réémettre. */
  etat?: "SANS" | "AVEC" | "REVOQUE";
  /**
   * `JAMAIS` : badge encore jamais emporté par un export ZIP ; `DEJA` : au
   * moins une fois. C'est ce qui permet de ne confier à l'imprimeur que le
   * complément d'un envoi précédent (19 novembre 2026).
   */
  export?: "JAMAIS" | "DEJA";
  /**
   * Jour du **dernier** export, `AAAA-MM-JJ` (22 novembre 2026) : retrouver
   * un lot précis pour le réimprimer. Plus précis que `DEJA`, qu'il remplace
   * quand les deux sont posés.
   */
  exporteLe?: string;
  /**
   * Nom, prénom ou identifiant, en partie (`?q=`, 22 novembre 2026) : retrouver
   * sur la planche quelques badges précis à exporter. Chaque mot doit figurer
   * dans l'un des trois champs.
   */
  recherche?: string;
}

/** Au-delà, une saisie n'est plus un nom : on la tronque plutôt que de la refuser. */
const RECHERCHE_MAX = 80;

/** Mots de la recherche, sans les espaces superflus ; vide si rien d'utile. */
export function motsRecherche(recherche: string | undefined): string[] {
  return (recherche ?? "").split(/\s+/).filter(Boolean).slice(0, 5);
}

/** `AAAA-MM-JJ` d'une vraie date du calendrier, ou `undefined`. */
export function jourValide(valeur: string | null | undefined): string | undefined {
  if (!valeur || !/^\d{4}-\d{2}-\d{2}$/.test(valeur)) return undefined;
  const jour = new Date(`${valeur}T00:00:00.000Z`);
  // « 2026-02-31 » passe l'expression mais devient le 3 mars : on l'écarte.
  return !Number.isNaN(jour.getTime()) && jour.toISOString().slice(0, 10) === valeur
    ? valeur
    : undefined;
}

/**
 * Lit le filtre depuis des paramètres d'URL. Une valeur inconnue est écartée
 * plutôt que renvoyée en erreur : un lien abîmé montre le périmètre entier,
 * pas une page d'erreur.
 */
export function lireFiltreBadges(lire: (cle: string) => string | null | undefined): FiltreBadges {
  const etat = lire("etat");
  const exporte = lire("export");
  const exporteLe = jourValide(lire("exporteLe"));
  const recherche = (lire("q") ?? "").trim().slice(0, RECHERCHE_MAX);
  return {
    categoryId: lire("categoryId") || undefined,
    delegationId: lire("delegationId") || undefined,
    etat: etat === "SANS" || etat === "AVEC" || etat === "REVOQUE" ? etat : undefined,
    // Un jour d'export désigne des badges exportés : « jamais exportés » le
    // contredirait, « déjà exportés » ne dirait rien de plus.
    export: exporteLe
      ? undefined
      : exporte === "JAMAIS" || exporte === "DEJA"
        ? exporte
        : undefined,
    exporteLe,
    recherche: recherche || undefined,
  };
}

/** Bornes réelles d'un jour local, dans le fuseau de l'installation. */
export function bornesDuJour(jour: string): { gte: Date; lt: Date } {
  const { debut, fin } = bornesJourLocal(jour);
  return { gte: debut, lt: fin };
}
