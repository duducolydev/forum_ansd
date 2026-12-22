import { PAYS } from "@/lib/pays";
import { traduire } from "@/lib/langue";
import { urlLogo, type ImageLogo } from "@/modules/settings/logo";
import type { Organisation, VarianteLogo } from "./schema";

/**
 * Logos et libellés de l'organisation, côté affichage (22 décembre 2026).
 * Fonctions pures : les composants serveur les calculent et passent le
 * résultat aux composants clients.
 */
export const ROUTE_LOGO_ORGANISATION = "/api/v1/organisation/logo";

/** Logo de l'ANSD livré avec le code, pour l'en-tête. */
export const LOGO_PRINCIPAL_LIVRE: ImageLogo = {
  src: "/images/logo-ansd.webp",
  largeur: 269,
  hauteur: 172,
};

/** Logo des 20 ans de l'ANSD livré avec le code, pour le pied de page. */
export const LOGO_SECONDAIRE_LIVRE: ImageLogo = {
  src: "/images/logo-ansd-20-ans.webp",
  largeur: 800,
  hauteur: 646,
};

/** Même logo en PNG pour les courriels : Outlook pour Windows n'affiche pas le WebP. */
export const LOGO_SECONDAIRE_COURRIEL_LIVRE: ImageLogo = {
  src: "/images/LOGO-ANSD-20ans-transparent.png",
  largeur: 1756,
  hauteur: 1418,
};

/** Fichier de `public/images` des feuilles d'émargement sans logo secondaire déposé. */
export const FICHIER_SECONDAIRE_DOCUMENTS = "logo-ansd-20-ans.webp";

function depose(organisation: Organisation, variante: VarianteLogo): ImageLogo | null {
  const logo = variante === "principal" ? organisation.logo : organisation.logoSecondaire;
  if (!logo.chemin || !logo.largeur || !logo.hauteur) return null;
  return {
    src: urlLogo(`${ROUTE_LOGO_ORGANISATION}/${variante}`, logo.chemin),
    largeur: logo.largeur,
    hauteur: logo.hauteur,
  };
}

export function logoPrincipal(organisation: Organisation): ImageLogo {
  return depose(organisation, "principal") ?? LOGO_PRINCIPAL_LIVRE;
}

export function logoSecondaire(organisation: Organisation): ImageLogo {
  return depose(organisation, "secondaire") ?? LOGO_SECONDAIRE_LIVRE;
}

export function logoSecondaireCourriel(organisation: Organisation): ImageLogo {
  return depose(organisation, "secondaire") ?? LOGO_SECONDAIRE_COURRIEL_LIVRE;
}

/** Nom de l'organisation dans la langue du visiteur. */
export function nomOrganisation(organisation: Organisation, langue: string): string {
  return traduire(langue, {
    fr: organisation.nomFr,
    en: organisation.nomEn,
    pt: organisation.nomPt,
  });
}

/** « Une initiative de l'ANSD », dans la langue du visiteur. */
export function initiativeOrganisation(organisation: Organisation, langue: string): string {
  return traduire(langue, {
    fr: organisation.initiativeFr,
    en: organisation.initiativeEn,
    pt: organisation.initiativePt,
  });
}

export function altLogoSecondaire(organisation: Organisation, langue: string): string {
  return traduire(langue, {
    fr: organisation.logoSecondaireAltFr,
    en: organisation.logoSecondaireAltEn,
    pt: organisation.logoSecondaireAltPt,
  });
}

/** Nom du pays hôte dans les trois langues : « Sénégal », « Senegal »… */
export function paysHote(organisation: Organisation): { fr: string; en: string; pt: string } {
  const pays = PAYS.find((candidat) => candidat.code === organisation.paysHote);
  return pays
    ? { fr: pays.fr, en: pays.en, pt: pays.pt }
    : { fr: organisation.paysHote, en: organisation.paysHote, pt: organisation.paysHote };
}
