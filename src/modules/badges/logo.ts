import { logoDocumentDataUrl } from "@/modules/settings/logo-documents";
import { FICHIERS_LIVRES } from "@/modules/settings/logo";

/**
 * Logo du Forum, en `data:` URI, pour le gabarit du badge (§33).
 *
 * ## Pourquoi un fichier dédié plutôt que le logo officiel
 *
 * Le logo « Dakar 2026 » de l'en-tête du site (`logo-forum-2026.webp`, celui de
 * la maquette du badge) fait 1 800 px de large. Encodé en base64 dans le HTML
 * de **chaque** badge, il alourdirait chaque page pour rien, alors que la cible
 * est de 500 badges en moins de cinq minutes (brief §5.4).
 * `logo_forum_badge_2026.webp` est le même logo réduit à 1 000 px, soit 94 Ko :
 * à 75 mm de large sur le badge, cela fait encore 340 ppp, au-delà des 300 ppp
 * d'une impression. (`logo_forum_badge.png`, l'ancien logo réduit, sert encore
 * aux PDF des lettres d'information.)
 *
 * ## Pourquoi un cache mémoire
 *
 * Le fichier ne change jamais entre deux redémarrages. Le relire à chaque
 * badge coûterait 500 lectures disque pour un tirage complet, sans qu'aucune
 * puisse renvoyer autre chose que la précédente.
 *
 * La promesse est mise en cache, et non son résultat : deux badges générés en
 * parallèle au tout premier tirage partagent alors la même lecture au lieu
 * d'en lancer deux.
 *
 * ## Depuis le 22 décembre 2026
 *
 * Le logo déposé dans le BackOffice (Paramètres → Logo de l'édition)
 * remplace ce fichier. La lecture et son cache sont dans
 * `settings/logo-documents.ts`, partagés avec l'émargement et les newsletters.
 */
export function logoBadgeDataUrl(): Promise<string | null> {
  return logoDocumentDataUrl(FICHIERS_LIVRES.badge);
}
