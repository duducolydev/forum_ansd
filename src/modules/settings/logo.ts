import type { LogoEdition } from "./schema";

/**
 * Logo de l'édition, côté affichage (22 décembre 2026). Fonctions pures,
 * utilisables par les composants serveur comme par les composants clients.
 */
export interface ImageLogo {
  src: string;
  largeur: number;
  hauteur: number;
}

/** Route qui sert le logo déposé de l'édition active. */
export const ROUTE_LOGO_EDITION = "/api/v1/edition/logo";

/**
 * Logo livré avec le code, pour le site : version « Dakar 2026 » fournie par
 * le commanditaire le 28 septembre 2026 (cf. `logo-forum.tsx`).
 */
export const LOGO_SITE_LIVRE: ImageLogo = {
  src: "/images/logo-forum-2026.webp",
  largeur: 1800,
  hauteur: 793,
};

/**
 * Logo livré avec le code, pour les courriels : un PNG, que toutes les
 * messageries affichent. Outlook pour Windows n'affiche pas le WebP.
 */
export const LOGO_COURRIEL_LIVRE: ImageLogo = {
  src: "/images/logo_forum_badge.png",
  largeur: 500,
  hauteur: 224,
};

/** Fichiers de `public/images` utilisés par les documents quand aucun logo n'est déposé. */
export const FICHIERS_LIVRES = {
  /** Badges et feuilles d'émargement. */
  badge: "logo_forum_badge_2026.webp",
  /** PDF des newsletters. */
  newsletter: "logo_forum_badge.png",
} as const;

export function aUnLogoDepose(logo: LogoEdition): boolean {
  return logo.chemin.length > 0 && logo.largeur > 0 && logo.hauteur > 0;
}

/**
 * URL du logo déposé, versionnée par l'empreinte de son nom de fichier : un
 * nouveau dépôt change l'adresse, et le navigateur ne ressert pas l'ancien
 * logo depuis son cache.
 */
function urlLogoDepose(logo: LogoEdition): string {
  const empreinte = /-([0-9a-f]{6,})\.png$/i.exec(logo.chemin)?.[1];
  return empreinte ? `${ROUTE_LOGO_EDITION}?v=${empreinte}` : ROUTE_LOGO_EDITION;
}

/** Logo à afficher sur le site : le logo déposé, à défaut celui livré avec le code. */
export function logoSite(logo: LogoEdition): ImageLogo {
  return aUnLogoDepose(logo)
    ? { src: urlLogoDepose(logo), largeur: logo.largeur, hauteur: logo.hauteur }
    : LOGO_SITE_LIVRE;
}

/** Logo des courriels : le logo déposé (un PNG), à défaut le PNG livré. */
export function logoCourriel(logo: LogoEdition): ImageLogo {
  return aUnLogoDepose(logo)
    ? { src: urlLogoDepose(logo), largeur: logo.largeur, hauteur: logo.hauteur }
    : LOGO_COURRIEL_LIVRE;
}

/**
 * Dimensions d'un PNG, lues dans son en-tête (bloc IHDR) : largeur sur les
 * octets 16 à 19, hauteur sur les octets 20 à 23. `null` si ce n'est pas un
 * PNG lisible.
 */
export function dimensionsPng(octets: Uint8Array): { largeur: number; hauteur: number } | null {
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (octets.length < 24 || signature.some((octet, rang) => octets[rang] !== octet)) return null;
  const vue = new DataView(octets.buffer, octets.byteOffset, octets.byteLength);
  if (String.fromCharCode(...octets.subarray(12, 16)) !== "IHDR") return null;
  const largeur = vue.getUint32(16);
  const hauteur = vue.getUint32(20);
  return largeur > 0 && hauteur > 0 ? { largeur, hauteur } : null;
}
