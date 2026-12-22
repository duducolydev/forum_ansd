import { z } from "zod";
import { identiteSchema } from "@/modules/settings/schema";

/**
 * Code d'une édition : `FID-2027`. Il est unique, il apparaît dans le
 * BackOffice et dans les références des cartes anonymes
 * (`FID-2026-ANON-014`). D'où des majuscules, des chiffres et des tirets
 * seulement.
 */
export const codeEditionSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(
    /^[A-Z0-9][A-Z0-9-]{2,29}$/,
    "Code : majuscules, chiffres et tirets, 3 à 30 caractères (ex. FID-2027).",
  );

/**
 * Nouvelle édition (21 décembre 2026) : son identité, saisie à la création,
 * et l'édition dont on reprend la configuration.
 *
 * L'identité passe par le même schéma que l'écran Paramètres. Les deux écrans
 * suivent ainsi les mêmes règles : la fin ne précède pas le début, et le lieu
 * et la ville sont obligatoires.
 */
export const nouvelleEditionSchema = z.object({
  code: codeEditionSchema,
  sourceId: z.string().trim().min(1, "Choisissez l'édition à reprendre."),
  identite: identiteSchema,
});

export type NouvelleEdition = z.infer<typeof nouvelleEditionSchema>;
