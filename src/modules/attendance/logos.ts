import { logoDocumentDataUrl, logoEnDataUrl } from "@/modules/settings/logo-documents";
import { aUnLogoDepose, FICHIERS_LIVRES } from "@/modules/settings/logo";
import { FICHIER_SECONDAIRE_DOCUMENTS } from "@/modules/organisation/logos";
import type { Organisation } from "@/modules/organisation/schema";

/**
 * Les deux logos des listes de présence, en `data:` URI (22 novembre 2026).
 *
 * Le Forum en haut à droite de l'en-tête, le logo secondaire de l'organisation
 * (les 20 ans de l'ANSD par défaut) en bas à droite du pied de page : les
 * mêmes que ceux des courriels (`modules/notifications/courriel.ts`), pour
 * qu'une feuille signée, un badge et une convocation se reconnaissent comme un
 * seul jeu de documents.
 *
 * ## Pourquoi des `data:` URI
 *
 * Le HTML du document est autonome, et le rendu ne l'attend d'aucun réseau
 * (`lib/pdf.ts` charge la page en `domcontentloaded`). Un `src="/images/…"`
 * resterait un cadre vide. C'est d'autant plus vrai du pied de page, que
 * Chromium rend dans un document à part.
 *
 * ## Pourquoi un cache mémoire
 *
 * Une liasse de six cents noms ne doit pas relire les logos à chaque tirage :
 * `settings/logo-documents.ts` les garde en mémoire, par chemin.
 *
 * ## Pourquoi des WebP
 *
 * `LOGO-ANSD-20ans-transparent.png` fait 189 Ko, soit 252 Ko de base64 — pour
 * un logo de 11 mm de large au bas de la page. Les versions WebP (92 et 70 Ko)
 * sont les mêmes images, bien au-delà des 300 ppp d'une impression à cette
 * taille.
 */

/**
 * Logo du Forum, pour l'en-tête : le logo déposé dans le BackOffice s'il y en
 * a un (22 décembre 2026), sinon le même fichier que les badges.
 */
export function logoForumDataUrl(): Promise<string | null> {
  return logoDocumentDataUrl(FICHIERS_LIVRES.badge);
}

/**
 * Logo secondaire de l'organisation, pour le pied de page : le logo déposé
 * (22 décembre 2026), sinon celui des 20 ans de l'ANSD.
 */
export function logoOrganisationDataUrl(organisation: Organisation): Promise<string | null> {
  return logoEnDataUrl(
    aUnLogoDepose(organisation.logoSecondaire) ? organisation.logoSecondaire.chemin : "",
    FICHIER_SECONDAIRE_DOCUMENTS,
  );
}
