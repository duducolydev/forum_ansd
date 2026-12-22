import { randomBytes } from "node:crypto";
import type { Edition } from "@prisma/client";
import { unstable_cache, revalidateTag } from "next/cache";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { getActiveEdition } from "@/lib/edition";
import { fileStorage } from "@/lib/storage";
import { detecterImageDeposee } from "@/lib/image-deposee";
import { dimensionsPng } from "./logo";
import { enqueueBadgeRefresh } from "@/modules/badges/jobs";
import {
  categorieSchema,
  identiteSchema,
  parametresSchema,
  type CategorieInput,
  type Identite,
  type NouvelleCategorieInput,
  type Parametres,
} from "./schema";
import {
  codeDeCategorie,
  CONTRASTE_MIN,
  CONTRASTE_MIN_LARGE,
  etatInscriptions,
  formaterRatio,
  verifierCouleur,
  verifierSurFonds,
  type EtatInscriptions,
} from "./regles";

export class ParametreRuleError extends Error {}

export interface Acteur {
  userId: string;
}

/**
 * Les réglages sont lus au rendu de **chaque** page publique (thème, pied de
 * page, ouverture des inscriptions). Même étiquette de cache que les contenus
 * éditoriaux, invalidée à l'enregistrement : sans cela, chaque visite paierait
 * une requête pour un document qui change quelques fois par mois.
 */
export const ETIQUETTE_PARAMETRES = "parametres-edition";

/** Applique le schéma et ses valeurs par défaut à un document éventuellement ancien. */
export function lireParametres(edition: Pick<Edition, "settings">): Parametres {
  const brut = (edition.settings ?? {}) as Record<string, unknown>;
  const analyse = parametresSchema.safeParse(brut);
  if (analyse.success) return analyse.data;

  /*
   * Un document illisible ne doit pas éteindre le site : on repart des valeurs
   * par défaut plutôt que de propager l'erreur jusqu'à la page d'accueil. Le
   * cas ne peut venir que d'une écriture faite hors de cet écran.
   */
  console.error("Paramètres d'édition illisibles, valeurs par défaut appliquées.", analyse.error);
  return parametresSchema.parse({});
}

const parametresEnCache = unstable_cache(
  async () => {
    const edition = await getActiveEdition();
    return { edition, parametres: lireParametres(edition) };
  },
  ["parametres-edition"],
  { revalidate: 60, tags: [ETIQUETTE_PARAMETRES] },
);

/** Édition active et ses réglages, en une lecture mise en cache. */
export async function parametresEdition(): Promise<{ edition: Edition; parametres: Parametres }> {
  return parametresEnCache();
}

/**
 * Réglages pour le gabarit racine, qui ne doit **jamais** échouer.
 *
 * Le gabarit rend aussi l'écran de connexion et le scanner : une base
 * injoignable ou une édition absente ne doit pas produire une page blanche là
 * où un site aux couleurs par défaut ferait parfaitement l'affaire.
 */
export async function parametresPourGabarit(): Promise<Parametres> {
  try {
    const { parametres } = await parametresEdition();
    return parametres;
  } catch (erreur) {
    console.error("Paramètres indisponibles, apparence par défaut appliquée.", erreur);
    return parametresSchema.parse({});
  }
}

/**
 * Réglages lus **sans cache**, pour les chemins d'écriture.
 *
 * Le cache de 60 s convient à l'affichage : une couleur ou un pied de page qui
 * met une minute à changer ne gêne personne. Il ne convient pas à une décision
 * — laisser passer une inscription une minute après la fermeture du guichet
 * n'est pas un délai d'affichage, c'est une règle non appliquée. Cette lecture
 * ne dépend d'ailleurs d'aucun contexte de requête, ce qui la rend appelable
 * depuis un test comme depuis un job.
 */
export async function parametresFrais(): Promise<{ edition: Edition; parametres: Parametres }> {
  const edition = await getActiveEdition();
  return { edition, parametres: lireParametres(edition) };
}

/** État courant du guichet d'inscription, lu à la source. */
export async function etatInscriptionsCourant(): Promise<EtatInscriptions> {
  const { parametres } = await parametresFrais();
  return etatInscriptions(parametres.inscriptions);
}

async function enregistrer(
  editionId: string,
  parametres: Parametres,
  acteur: Acteur,
  action: string,
  avant: unknown,
  apres: unknown,
): Promise<void> {
  await prisma.edition.update({
    where: { id: editionId },
    data: { settings: parametres as object },
  });

  revalidateTag(ETIQUETTE_PARAMETRES);

  await audit.log({
    actorType: "USER",
    actorUserId: acteur.userId,
    action,
    entity: "Edition",
    entityId: editionId,
    before: avant,
    after: apres,
  });
}

export async function enregistrerInscriptions(
  editionId: string,
  valeurs: Parametres["inscriptions"],
  acteur: Acteur,
): Promise<void> {
  const edition = await prisma.edition.findUniqueOrThrow({ where: { id: editionId } });
  const parametres = lireParametres(edition);

  if (valeurs.ouvertureLe && valeurs.fermetureLe && valeurs.fermetureLe < valeurs.ouvertureLe) {
    throw new ParametreRuleError("La fermeture ne peut pas précéder l'ouverture.");
  }

  const avant = parametres.inscriptions;
  await enregistrer(
    editionId,
    { ...parametres, inscriptions: valeurs },
    acteur,
    "edition.registration_settings_updated",
    avant,
    valeurs,
  );
}

export async function enregistrerTheme(
  editionId: string,
  valeurs: Parametres["theme"],
  acteur: Acteur,
): Promise<void> {
  const edition = await prisma.edition.findUniqueOrThrow({ where: { id: editionId } });
  const parametres = lireParametres(edition);

  /*
   * Le contraste est vérifié **ici**, à l'enregistrement, et non au rendu.
   * Refuser au rendu produirait un site qui se dégrade sans que personne
   * l'apprenne ; refuser à l'enregistrement le dit à celui qui peut corriger.
   *
   * Le formulaire fait la même vérification en direct, mais elle ne compte pas :
   * une action serveur s'appelle sans passer par l'écran qui la déclare.
   */
  for (const [nom, couleur] of [
    ["d'action", valeurs.primaire],
    ["des liens", valeurs.secondaire],
  ] as const) {
    const verdict = verifierCouleur(couleur);
    if (!verdict.conforme) {
      throw new ParametreRuleError(
        `La couleur ${nom} n'atteint que ${formaterRatio(verdict.ratio)} avec son texte, sous le minimum de ${formaterRatio(CONTRASTE_MIN)} exigé pour un site public.`,
      );
    }
  }

  // L'accent dessine le contour de focus au clavier : seuil non textuel de 3:1
  // (WCAG 1.4.11), sur le moins favorable des deux fonds de thème.
  const accent = verifierSurFonds(valeurs.accent);
  if (!accent.conforme) {
    throw new ParametreRuleError(
      `La couleur d'accent n'atteint que ${formaterRatio(accent.ratio)} sur le fond ${accent.fondLePire}, sous le minimum de ${formaterRatio(CONTRASTE_MIN_LARGE)} exigé pour un contour de focus.`,
    );
  }

  await enregistrer(
    editionId,
    { ...parametres, theme: valeurs },
    acteur,
    "edition.theme_updated",
    parametres.theme,
    valeurs,
  );
}

export async function enregistrerPiedDePage(
  editionId: string,
  valeurs: Parametres["piedDePage"],
  acteur: Acteur,
): Promise<void> {
  const edition = await prisma.edition.findUniqueOrThrow({ where: { id: editionId } });
  const parametres = lireParametres(edition);

  await enregistrer(
    editionId,
    { ...parametres, piedDePage: valeurs },
    acteur,
    "edition.footer_updated",
    parametres.piedDePage,
    valeurs,
  );
}

export async function enregistrerLangues(
  editionId: string,
  valeurs: Parametres["langues"],
  acteur: Acteur,
): Promise<void> {
  const edition = await prisma.edition.findUniqueOrThrow({ where: { id: editionId } });
  const parametres = lireParametres(edition);

  await enregistrer(
    editionId,
    { ...parametres, langues: valeurs },
    acteur,
    "edition.languages_updated",
    parametres.langues,
    valeurs,
  );
}

/**
 * Réglages de la diffusion en direct.
 *
 * Journalisé comme le reste : pendant les trois jours, le lien et le mode
 * changeront plusieurs fois par jour, parfois dans l'urgence et pas toujours
 * par la même personne. Savoir qui a coupé l'antenne et quand vaut mieux que
 * de le reconstituer après coup.
 */
export async function enregistrerDirect(
  editionId: string,
  valeurs: Parametres["direct"],
  acteur: Acteur,
): Promise<void> {
  const edition = await prisma.edition.findUniqueOrThrow({ where: { id: editionId } });
  const parametres = lireParametres(edition);

  await enregistrer(
    editionId,
    { ...parametres, direct: valeurs },
    acteur,
    "edition.live_updated",
    parametres.direct,
    valeurs,
  );
}

export async function enregistrerIdentite(
  editionId: string,
  valeurs: Identite,
  acteur: Acteur,
): Promise<void> {
  const avant = await prisma.edition.findUniqueOrThrow({ where: { id: editionId } });

  const apres = await prisma.edition.update({
    where: { id: editionId },
    data: {
      title: valeurs.title,
      titleEn: valeurs.titleEn?.trim() || null,
      titlePt: valeurs.titlePt?.trim() || null,
      theme: valeurs.theme?.trim() || null,
      themeEn: valeurs.themeEn?.trim() || null,
      themePt: valeurs.themePt?.trim() || null,
      // Minuit UTC, qui est minuit à Dakar : les dates du Forum sont des jours,
      // pas des instants.
      startDate: new Date(`${valeurs.startDate}T00:00:00.000Z`),
      endDate: new Date(`${valeurs.endDate}T00:00:00.000Z`),
      venue: valeurs.venue,
      city: valeurs.city,
    },
  });

  revalidateTag(ETIQUETTE_PARAMETRES);

  await audit.log({
    actorType: "USER",
    actorUserId: acteur.userId,
    action: "edition.identity_updated",
    entity: "Edition",
    entityId: editionId,
    before: { title: avant.title, startDate: avant.startDate, venue: avant.venue },
    after: { title: apres.title, startDate: apres.startDate, venue: apres.venue },
  });
}

// --- Catégories de participants --------------------------------------------

export async function listerCategories(editionId: string) {
  return prisma.participantCategory.findMany({
    where: { editionId },
    orderBy: { sortOrder: "asc" },
    include: { _count: { select: { participants: true } } },
  });
}

export async function enregistrerCategorie(
  editionId: string,
  categoryId: string,
  valeurs: CategorieInput,
  acteur: Acteur,
) {
  const avant = await prisma.participantCategory.findFirst({
    where: { id: categoryId, editionId },
  });
  if (!avant) throw new ParametreRuleError("Catégorie introuvable.");

  const apres = await prisma.participantCategory.update({
    where: { id: categoryId },
    data: {
      labelFr: valeurs.labelFr,
      labelEn: valeurs.labelEn,
      labelPt: valeurs.labelPt?.trim() || null,
      color: valeurs.color?.trim() || null,
      sortOrder: valeurs.sortOrder,
      isActive: valeurs.isActive,
      autoConfirm: valeurs.autoConfirm,
      requiresLogistics: valeurs.requiresLogistics,
      alertOnScan: valeurs.alertOnScan,
      requiresAccreditation: valeurs.requiresAccreditation,
      isPublic: valeurs.isPublic,
    },
  });

  /*
   * Ce que le badge imprime de la catégorie a changé : les badges déjà
   * générés sont refaits dans leur version (même QR), sans e-mail — une
   * nuance de couleur ne vaut pas un message à chacun (24 octobre 2026).
   *
   * Depuis le 12 novembre 2026, le badge ne porte plus que **la couleur** de
   * la catégorie : renommer une catégorie ne change plus rien à l'impression
   * et ne doit donc plus déclencher le rendu de deux cents badges.
   */
  const apparenceModifiee = avant.color !== apres.color;
  let badgesRafraichis = 0;
  if (apparenceModifiee) {
    const porteurs = await prisma.participant.findMany({
      where: {
        categoryId,
        deletedAt: null,
        badges: { some: { revokedAt: null, generatedAt: { not: null } } },
      },
      select: { id: true },
    });
    for (const porteur of porteurs) {
      if (await enqueueBadgeRefresh(porteur.id, { silencieux: true })) badgesRafraichis += 1;
    }
  }

  await audit.log({
    actorType: "USER",
    actorUserId: acteur.userId,
    action: "participant_category.updated",
    entity: "ParticipantCategory",
    entityId: categoryId,
    before: {
      labelFr: avant.labelFr,
      autoConfirm: avant.autoConfirm,
      isActive: avant.isActive,
      isPublic: avant.isPublic,
      alertOnScan: avant.alertOnScan,
      requiresAccreditation: avant.requiresAccreditation,
    },
    after: {
      labelFr: apres.labelFr,
      autoConfirm: apres.autoConfirm,
      isActive: apres.isActive,
      isPublic: apres.isPublic,
      alertOnScan: apres.alertOnScan,
      requiresAccreditation: apres.requiresAccreditation,
      badgesRafraichis,
    },
  });

  return { categorie: apres, badgesRafraichis };
}

/**
 * Crée une catégorie de participants depuis le BackOffice (24 octobre 2026) —
 * le comité d'organisation, par exemple, distinct du personnel de l'ANSD.
 *
 * Le code est tiré du libellé s'il n'est pas saisi, et doit être unique dans
 * l'édition : la matrice d'accès, les imports et les invitations le
 * référencent, il ne changera plus.
 *
 * **Les zones d'accès sont posées dans le même geste** : une catégorie sans
 * zone verrait chaque badge refusé à chaque porte (`DENIED_ZONE`), et la cause
 * ne se verrait qu'au contrôle, le jour J. Elles se copient d'une catégorie
 * existante, ou s'ouvrent toutes ; la matrice reste réglable ensuite, sous
 * Zones d'accès.
 */
export async function creerCategorie(
  editionId: string,
  valeurs: NouvelleCategorieInput,
  acteur: Acteur,
) {
  const code = valeurs.code || codeDeCategorie(valeurs.labelFr);
  const doublon = await prisma.participantCategory.findFirst({
    where: { editionId, code },
    select: { labelFr: true },
  });
  if (doublon) {
    throw new ParametreRuleError(
      `Le code ${code} est déjà pris par la catégorie « ${doublon.labelFr} » : saisissez-en un autre.`,
    );
  }

  let zones: string[];
  if (valeurs.zonesDepuis === "TOUTES") {
    zones = (await prisma.zone.findMany({ where: { editionId }, select: { id: true } })).map(
      (zone) => zone.id,
    );
  } else if (valeurs.zonesDepuis === "AUCUNE") {
    zones = [];
  } else {
    const modele = await prisma.participantCategory.findFirst({
      where: { id: valeurs.zonesDepuis, editionId },
      select: { categoryZones: { select: { zoneId: true } } },
    });
    if (!modele) throw new ParametreRuleError("Catégorie modèle introuvable pour les zones.");
    zones = modele.categoryZones.map((lien) => lien.zoneId);
  }

  // Placée en fin de liste si aucun ordre n'est saisi : elle ne s'intercale pas
  // d'elle-même entre des catégories déjà ordonnées.
  const derniere = await prisma.participantCategory.aggregate({
    where: { editionId },
    _max: { sortOrder: true },
  });

  const categorie = await prisma.participantCategory.create({
    data: {
      editionId,
      code,
      labelFr: valeurs.labelFr,
      labelEn: valeurs.labelEn,
      labelPt: valeurs.labelPt?.trim() || null,
      color: valeurs.color?.trim() || null,
      sortOrder: valeurs.sortOrder > 0 ? valeurs.sortOrder : (derniere._max.sortOrder ?? 0) + 10,
      isActive: valeurs.isActive,
      isPublic: valeurs.isPublic,
      autoConfirm: valeurs.autoConfirm,
      requiresLogistics: valeurs.requiresLogistics,
      alertOnScan: valeurs.alertOnScan,
      requiresAccreditation: valeurs.requiresAccreditation,
      categoryZones: { create: zones.map((zoneId) => ({ zoneId })) },
    },
  });

  await audit.log({
    actorType: "USER",
    actorUserId: acteur.userId,
    action: "participant_category.created",
    entity: "ParticipantCategory",
    entityId: categorie.id,
    after: {
      code,
      labelFr: categorie.labelFr,
      isPublic: categorie.isPublic,
      zones: zones.length,
      zonesDepuis: valeurs.zonesDepuis,
    },
  });

  return { categorie, zones: zones.length };
}

export { categorieSchema, identiteSchema };

/**
 * Poids maximal du logo de l'édition : 1 Mo. Il est copié dans **chaque**
 * badge, et le logo livré pèse 94 Ko pour que 500 badges se rendent en
 * quelques minutes. Le formulaire réduit l'image à 1 600 px avant l'envoi.
 */
export const LOGO_EDITION_MAX_OCTETS = 1024 * 1024;

/**
 * Dépose le logo de l'édition (22 décembre 2026).
 *
 * **PNG seulement**. Le logo part dans les courriels, et Outlook pour Windows
 * n'affiche ni le WebP ni le SVG. Or c'est la messagerie de bien des
 * administrations destinataires. Un seul fichier sert donc partout, et il
 * doit passer partout.
 *
 * Le fichier précédent n'est effacé qu'**après** l'enregistrement du
 * nouveau : dans l'autre ordre, un échec laisserait l'édition pointer vers un
 * fichier disparu.
 */
export async function enregistrerLogoEdition(
  editionId: string,
  octets: Buffer,
  acteur: Acteur,
): Promise<void> {
  if (octets.length === 0) throw new ParametreRuleError("Le fichier est vide.");
  if (octets.length > LOGO_EDITION_MAX_OCTETS) {
    throw new ParametreRuleError("Le logo dépasse 1 Mo.");
  }
  const { type } = detecterImageDeposee(octets);
  const dimensions = type?.type === "image/png" ? dimensionsPng(octets) : null;
  if (!dimensions) {
    throw new ParametreRuleError(
      "Le logo doit être un PNG : c'est le seul format que toutes les messageries affichent.",
    );
  }

  const edition = await prisma.edition.findUniqueOrThrow({ where: { id: editionId } });
  const parametres = lireParametres(edition);
  const avant = parametres.logo;

  const chemin = `editions/${editionId}/logo-${randomBytes(6).toString("hex")}.png`;
  await fileStorage.put(chemin, octets, "image/png");

  const logo = { chemin, ...dimensions };
  try {
    await enregistrer(
      editionId,
      { ...parametres, logo },
      acteur,
      "edition.logo_updated",
      avant,
      logo,
    );
  } catch (erreur) {
    await fileStorage.delete(chemin).catch(() => undefined);
    throw erreur;
  }

  if (avant.chemin) await fileStorage.delete(avant.chemin).catch(() => undefined);
}

/** Retire le logo déposé : les logos livrés avec le code reprennent leur place. */
export async function retirerLogoEdition(editionId: string, acteur: Acteur): Promise<void> {
  const edition = await prisma.edition.findUniqueOrThrow({ where: { id: editionId } });
  const parametres = lireParametres(edition);
  const avant = parametres.logo;
  if (!avant.chemin) return;

  const logo = { chemin: "", largeur: 0, hauteur: 0 };
  await enregistrer(
    editionId,
    { ...parametres, logo },
    acteur,
    "edition.logo_removed",
    avant,
    logo,
  );
  await fileStorage.delete(avant.chemin).catch(() => undefined);
}
