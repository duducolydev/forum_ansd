import { z } from "zod";
import { PAYS } from "@/lib/pays";
import { logoSchema } from "@/modules/settings/schema";

/**
 * Réglages de l'organisation (22 décembre 2026).
 *
 * La structure qui porte le Forum : son nom, son sigle, ses logos, son pays.
 * Ils valent pour **toute l'installation**, quelle que soit l'édition : une
 * autre agence qui voudrait le même portail aurait sa propre installation et
 * ses propres réglages, sans toucher au code.
 *
 * Les valeurs par défaut sont celles de l'ANSD, telles que le code les
 * écrivait jusqu'ici : tant que personne ne modifie ces réglages, rien ne
 * change à l'écran.
 *
 * Stockés dans la table `Setting`, clé `organisation` : un document JSON lu
 * d'un bloc, tolérant aux champs ajoutés plus tard (chacun a sa valeur par
 * défaut).
 */
const texte = (maximum: number, parDefaut: string) =>
  z.string().trim().max(maximum).default(parDefaut);

const couleur = z
  .string()
  .trim()
  .regex(/^#[0-9a-fA-F]{6}$/, "Couleur attendue au format #rrggbb");

export const CODES_PAYS = new Set(PAYS.map((pays) => pays.code));

export const identiteOrganisationSchema = z.object({
  nomFr: texte(200, "Agence nationale de la Statistique et de la Démographie").pipe(
    z.string().min(2, "Le nom est requis."),
  ),
  nomEn: texte(200, "National Agency for Statistics and Demography"),
  nomPt: texte(200, "Agência Nacional de Estatística e Demografia"),
  sigle: z.string().trim().min(1, "Le sigle est requis.").max(20).default("ANSD"),
  /** « Une initiative de l'ANSD » : la phrase entière, l'article dépend du sigle. */
  initiativeFr: texte(120, "Une initiative de l'ANSD"),
  initiativeEn: texte(120, "An ANSD initiative"),
  initiativePt: texte(120, "Uma iniciativa da ANSD"),
  /** Pays hôte (code ISO) : indicatif téléphonique proposé, « au pays / hors pays ». */
  paysHote: z
    .string()
    .trim()
    .toUpperCase()
    .refine((code) => CODES_PAYS.has(code), "Pays inconnu.")
    .default("SN"),
  /** Couleurs des documents imprimés (feuilles d'émargement) : titres, puis rappels. */
  couleurDocuments: couleur.default("#082c4e"),
  couleurDocumentsAccent: couleur.default("#2f7fd1"),
  /** Texte de remplacement du logo secondaire (pied de page, courriels, émargement). */
  logoSecondaireAltFr: texte(
    200,
    "ANSD, 20 ans au service de la statistique publique et du développement",
  ),
  logoSecondaireAltEn: texte(200, "ANSD, 20 years serving public statistics and development"),
  logoSecondaireAltPt: texte(
    200,
    "ANSD, 20 anos ao serviço da estatística pública e do desenvolvimento",
  ),
});

export const organisationSchema = identiteOrganisationSchema.extend({
  /** Logo de l'organisation : en-tête du site, à gauche du logo du Forum. */
  logo: logoSchema.default(logoSchema.parse({})),
  /** Logo secondaire : pied de page, courriels, feuilles d'émargement. */
  logoSecondaire: logoSchema.default(logoSchema.parse({})),
});

export type Organisation = z.infer<typeof organisationSchema>;
export type IdentiteOrganisation = z.infer<typeof identiteOrganisationSchema>;
export type VarianteLogo = "principal" | "secondaire";

export const ORGANISATION_PAR_DEFAUT: Organisation = organisationSchema.parse({});
