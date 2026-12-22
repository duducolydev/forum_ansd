import { randomBytes } from "node:crypto";
import { unstable_cache, revalidateTag } from "next/cache";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { fileStorage } from "@/lib/storage";
import { verifierLogoPng } from "@/modules/settings/logo";
import {
  identiteOrganisationSchema,
  ORGANISATION_PAR_DEFAUT,
  organisationSchema,
  type IdentiteOrganisation,
  type Organisation,
  type VarianteLogo,
} from "./schema";

/**
 * Réglages de l'organisation (22 décembre 2026) : lecture et écriture de la
 * clé `organisation` de la table `Setting`. Cf. `schema.ts`.
 */
export const CLE_ORGANISATION = "organisation";
export const ETIQUETTE_ORGANISATION = "organisation";

export class OrganisationRuleError extends Error {}

export interface Acteur {
  userId: string;
}

/** Applique le schéma et ses valeurs par défaut à un document éventuellement ancien. */
export function lireOrganisation(valeur: unknown): Organisation {
  const analyse = organisationSchema.safeParse(valeur ?? {});
  if (analyse.success) return analyse.data;
  // Un document illisible ne doit pas éteindre le site : valeurs par défaut.
  console.error(
    "Réglages de l'organisation illisibles, valeurs par défaut appliquées.",
    analyse.error,
  );
  return ORGANISATION_PAR_DEFAUT;
}

/**
 * Réglages lus **sans cache** : chemins d'écriture, jobs et tests, qui
 * tournent hors de toute requête.
 */
export async function organisationFraiche(): Promise<Organisation> {
  const ligne = await prisma.setting.findUnique({ where: { key: CLE_ORGANISATION } });
  return lireOrganisation(ligne?.value);
}

const organisationEnCache = unstable_cache(organisationFraiche, ["organisation"], {
  revalidate: 300,
  tags: [ETIQUETTE_ORGANISATION],
});

/**
 * Réglages pour l'affichage, mis en cache, et qui ne **jamais** échouent : ils
 * sont lus par le gabarit racine, l'écran de connexion compris. Une base
 * injoignable rend le site aux couleurs de l'ANSD plutôt qu'une page blanche.
 */
export async function organisationPourAffichage(): Promise<Organisation> {
  try {
    return await organisationEnCache();
  } catch (erreur) {
    console.error("Réglages de l'organisation indisponibles, valeurs par défaut.", erreur);
    return ORGANISATION_PAR_DEFAUT;
  }
}

/** Même garantie, sans cache : pour les jobs (courriels, documents). */
export async function organisationSansEchec(): Promise<Organisation> {
  try {
    return await organisationFraiche();
  } catch (erreur) {
    console.error("Réglages de l'organisation indisponibles, valeurs par défaut.", erreur);
    return ORGANISATION_PAR_DEFAUT;
  }
}

async function enregistrer(
  organisation: Organisation,
  acteur: Acteur,
  action: string,
  avant: unknown,
  apres: unknown,
): Promise<void> {
  const valeur = organisation as object;
  await prisma.setting.upsert({
    where: { key: CLE_ORGANISATION },
    create: { key: CLE_ORGANISATION, value: valeur },
    update: { value: valeur },
  });
  revalidateTag(ETIQUETTE_ORGANISATION);
  await audit.log({
    actorType: "USER",
    actorUserId: acteur.userId,
    action,
    entity: "Setting",
    entityId: CLE_ORGANISATION,
    before: avant,
    after: apres,
  });
}

export async function enregistrerIdentiteOrganisation(
  valeurs: IdentiteOrganisation,
  acteur: Acteur,
): Promise<void> {
  const identite = identiteOrganisationSchema.parse(valeurs);
  const organisation = await organisationFraiche();
  const { logo, logoSecondaire, ...avant } = organisation;
  await enregistrer(
    { ...identite, logo, logoSecondaire },
    acteur,
    "organisation.updated",
    avant,
    identite,
  );
}

function champ(variante: VarianteLogo): "logo" | "logoSecondaire" {
  return variante === "principal" ? "logo" : "logoSecondaire";
}

export async function enregistrerLogoOrganisation(
  variante: VarianteLogo,
  octets: Buffer,
  acteur: Acteur,
): Promise<void> {
  const verdict = verifierLogoPng(octets);
  if ("refus" in verdict) throw new OrganisationRuleError(verdict.refus);

  const organisation = await organisationFraiche();
  const avant = organisation[champ(variante)];

  const chemin = `organisation/logo-${variante}-${randomBytes(6).toString("hex")}.png`;
  await fileStorage.put(chemin, octets, "image/png");

  const logo = { chemin, ...verdict };
  try {
    await enregistrer(
      { ...organisation, [champ(variante)]: logo },
      acteur,
      "organisation.logo_updated",
      { variante, ...avant },
      { variante, ...logo },
    );
  } catch (erreur) {
    await fileStorage.delete(chemin).catch(() => undefined);
    throw erreur;
  }

  if (avant.chemin) await fileStorage.delete(avant.chemin).catch(() => undefined);
}

/** Retire un logo déposé : celui livré avec le code reprend sa place. */
export async function retirerLogoOrganisation(
  variante: VarianteLogo,
  acteur: Acteur,
): Promise<void> {
  const organisation = await organisationFraiche();
  const avant = organisation[champ(variante)];
  if (!avant.chemin) return;

  const logo = { chemin: "", largeur: 0, hauteur: 0 };
  await enregistrer(
    { ...organisation, [champ(variante)]: logo },
    acteur,
    "organisation.logo_removed",
    { variante, ...avant },
    { variante, ...logo },
  );
  await fileStorage.delete(avant.chemin).catch(() => undefined);
}
