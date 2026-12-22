import { traduire } from "./langue";
import { prisma } from "./db";

/**
 * L'édition active (D1 : le portail est multi-édition, mais une seule édition
 * est "en cours" à la fois). Utilisé par tous les modules pour scoper leurs
 * requêtes — cf. brief §4 : « Toutes les tables métier portent editionId ».
 */
export async function getActiveEdition() {
  const edition = await prisma.edition.findFirst({ where: { isActive: true } });
  if (!edition) {
    throw new Error("Aucune édition active — vérifier la table Edition (cf. prisma/seed.ts).");
  }
  return edition;
}

/**
 * Titre de l'édition dans la langue du visiteur, avec le repli habituel
 * (portugais → anglais → français).
 */
export function titreEdition(
  edition: { title: string; titleEn: string | null; titlePt: string | null },
  langue: string,
): string {
  return traduire(langue, { fr: edition.title, en: edition.titleEn, pt: edition.titlePt });
}

/** Thème de l'édition dans la langue du visiteur ; vide s'il n'est pas renseigné. */
export function themeEdition(
  edition: { theme: string | null; themeEn: string | null; themePt: string | null },
  langue: string,
): string {
  return traduire(langue, { fr: edition.theme, en: edition.themeEn, pt: edition.themePt });
}
