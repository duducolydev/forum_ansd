import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileStorage } from "@/lib/storage";
import { aUnLogoDepose } from "./logo";
import { parametresFrais } from "./service";

/**
 * Logo du Forum pour les documents générés : badges, feuilles d'émargement,
 * PDF des newsletters (22 décembre 2026).
 *
 * Le logo déposé dans le BackOffice s'il y en a un, sinon le fichier livré
 * avec le code que chaque document utilisait jusque-là. Les deux sont lus une
 * fois puis gardés en mémoire : une liasse de six cents badges ne relit pas
 * le logo à chaque tirage. La clé du cache est le chemin, et un nouveau dépôt
 * porte un nouveau chemin : le logo remplacé n'est donc jamais resservi.
 *
 * Les réglages sont lus **sans cache** (`parametresFrais`) : ce module tourne
 * aussi dans les jobs, hors de toute requête.
 */
const lectures = new Map<string, Promise<string>>();

function lire(cle: string, charger: () => Promise<string>): Promise<string> {
  let lecture = lectures.get(cle);
  if (!lecture) {
    lecture = charger();
    lectures.set(cle, lecture);
  }
  return lecture;
}

function dataUrl(octets: Buffer, fichier: string): string {
  const type = fichier.endsWith(".png") ? "image/png" : "image/webp";
  return `data:${type};base64,${octets.toString("base64")}`;
}

/**
 * Chemin du logo déposé, relu au plus toutes les dix secondes. Un tirage de
 * six cents badges ne refait donc pas six cents fois la même requête, et un
 * logo remplacé est pris en compte dans les dix secondes.
 */
const DUREE_CHEMIN_MS = 10_000;
let cheminConnu: { valeur: string; expire: number } | null = null;

async function cheminDepose(): Promise<string> {
  if (cheminConnu && cheminConnu.expire > Date.now()) return cheminConnu.valeur;
  let valeur = "";
  try {
    const { parametres } = await parametresFrais();
    if (aUnLogoDepose(parametres.logo)) valeur = parametres.logo.chemin;
  } catch (erreur) {
    // Sans édition lisible, le document garde le logo livré.
    console.error("[logo] réglages illisibles, logo livré utilisé :", erreur);
  }
  cheminConnu = { valeur, expire: Date.now() + DUREE_CHEMIN_MS };
  return valeur;
}

/**
 * Logo du Forum en `data:` URI, ou `null` s'il est introuvable.
 *
 * @param fichierLivre fichier de `public/images` à utiliser sans logo déposé.
 */
export async function logoDocumentDataUrl(fichierLivre: string): Promise<string | null> {
  return logoEnDataUrl(await cheminDepose(), fichierLivre);
}

/**
 * Un logo en `data:` URI : le fichier déposé `chemin` s'il est renseigné,
 * sinon `fichierLivre` dans `public/images`. Partagé avec les logos de
 * l'organisation (`modules/organisation`).
 */
export async function logoEnDataUrl(chemin: string, fichierLivre: string): Promise<string | null> {
  const cle = chemin ? `stockage:${chemin}` : `livre:${fichierLivre}`;
  try {
    return await lire(cle, async () =>
      chemin
        ? dataUrl(await fileStorage.get(chemin), chemin)
        : dataUrl(
            await readFile(join(process.cwd(), "public", "images", fichierLivre)),
            fichierLivre,
          ),
    );
  } catch (erreur) {
    /*
     * Un document sans logo reste un document : ce qui compte sur un badge
     * est le nom et le QR. Refuser le rendu pour un fichier manquant priverait
     * l'accueil de ses badges le jour J.
     *
     * La promesse est relâchée pour que la lecture soit retentée : sans cela,
     * un fichier restauré entre-temps resterait ignoré jusqu'au redémarrage.
     */
    lectures.delete(cle);
    console.error(`[logo] logo introuvable, document généré sans lui (${cle}) :`, erreur);
    return null;
  }
}
