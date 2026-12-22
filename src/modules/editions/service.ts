import { randomBytes } from "node:crypto";
import { extname } from "node:path";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { fileStorage } from "@/lib/storage";
import { lireParametres } from "@/modules/settings/service";
import { typeSection } from "@/modules/sections/catalogue";
import { parametresPourNouvelleEdition } from "./parametres";
import type { NouvelleEdition } from "./schema";

export class EditionRuleError extends Error {}

export interface Acteur {
  userId: string;
}

/** Une édition telle que la liste la montre. */
export interface ResumeEdition {
  id: string;
  code: string;
  title: string;
  startDate: Date;
  endDate: Date;
  venue: string;
  city: string;
  isActive: boolean;
  createdAt: Date;
  participants: number;
  sessions: number;
}

/** Toutes les éditions, la plus récente d'abord. */
export async function listerEditions(): Promise<ResumeEdition[]> {
  const editions = await prisma.edition.findMany({
    orderBy: [{ startDate: "desc" }, { createdAt: "desc" }],
    include: {
      _count: {
        select: {
          participants: { where: { deletedAt: null } },
          sessions: { where: { deletedAt: null } },
        },
      },
    },
  });
  return editions.map(({ _count, ...edition }) => ({
    id: edition.id,
    code: edition.code,
    title: edition.title,
    startDate: edition.startDate,
    endDate: edition.endDate,
    venue: edition.venue,
    city: edition.city,
    isActive: edition.isActive,
    createdAt: edition.createdAt,
    participants: _count.participants,
    sessions: _count.sessions,
  }));
}

/** Ce que la création a repris, pour le message de l'écran et le journal. */
export interface BilanCopie {
  categories: number;
  zones: number;
  pointsDeControle: number;
  salles: number;
  modelesCourriel: number;
  blocsContenu: number;
  sections: number;
  niveauxSponsors: number;
  sponsors: number;
  contactsPratiques: number;
  hotels: number;
  fichiers: number;
}

/**
 * Copie d'un fichier stocké, dans le même dossier et sous un nom neuf.
 *
 * Les deux éditions ne doivent jamais partager un fichier. Remplacer le logo
 * d'un sponsor efface l'ancien fichier (`sponsors/service.ts`) : si les deux
 * fiches pointaient vers le même, mettre à jour le partenaire de 2027
 * retirerait son logo à la fiche de 2026.
 */
async function dupliquerFichier(chemin: string, crees: string[]): Promise<string> {
  const octets = await fileStorage.get(chemin);
  const dossier = chemin.includes("/") ? chemin.slice(0, chemin.lastIndexOf("/")) : "";
  const nom = `copie-${randomBytes(8).toString("hex")}${extname(chemin)}`;
  const cible = dossier ? `${dossier}/${nom}` : nom;
  await fileStorage.put(cible, octets);
  crees.push(cible);
  return cible;
}

/**
 * Fichier facultatif : un fichier introuvable ne bloque pas la création.
 *
 * La fiche est reprise sans son image, comme si personne n'en avait déposé.
 * Ce cas se produit quand le stockage a perdu un fichier que la base référence
 * encore, et l'ancienne édition affiche déjà cette fiche sans image.
 */
async function dupliquerSiPresent(
  chemin: string | null | undefined,
  crees: string[],
): Promise<string | null> {
  if (!chemin) return null;
  try {
    return await dupliquerFichier(chemin, crees);
  } catch (erreur) {
    console.error(`[editions] fichier introuvable, repris sans lui (${chemin}) :`, erreur);
    return null;
  }
}

/** `null` d'une colonne JSON facultative : Prisma veut `DbNull` en écriture. */
function jsonFacultatif(
  valeur: Prisma.JsonValue | null,
): Prisma.InputJsonValue | typeof Prisma.DbNull {
  return valeur === null ? Prisma.DbNull : (valeur as Prisma.InputJsonValue);
}

/**
 * Crée une édition à partir d'une autre (21 décembre 2026).
 *
 * ## Ce qui est repris
 *
 * La **configuration** : réglages (cf. `parametresPourNouvelleEdition`),
 * catégories, zones, matrice catégorie ↔ zone, points de contrôle, salles,
 * modèles de courriel, blocs de contenu, sections de page, niveaux de
 * sponsors et contacts pratiques. Les sponsors et les hôtels sont repris
 * **dépubliés** (décision du 21 décembre 2026) : les partenaires et les hôtels
 * reviennent souvent, mais c'est au comité de republier ceux qui sont
 * reconduits.
 *
 * ## Ce qui ne l'est jamais
 *
 * Les personnes et ce qu'elles ont produit : participants, invitations,
 * délégations, référents, badges (anonymes compris), scans, programme
 * (sessions et intervenants), contributions, documents, actualités, lettres
 * d'information, médiathèque, réponses au questionnaire, mesures du direct,
 * historique des envois.
 *
 * ## Ce que la création ne fait pas
 *
 * Elle ne **bascule pas** le site. La nouvelle édition naît inactive, et
 * `activerEdition` la met en ligne dans un second temps, après vérification.
 *
 * ## Fichiers
 *
 * Les illustrations des sections, les logos des sponsors et le logo de
 * l'édition sont dupliqués
 * **avant** la transaction : on ne peut pas lire un fichier à l'intérieur
 * d'une transaction sans la prolonger. Si la transaction échoue, les copies
 * sont effacées : une création ratée ne laisse rien derrière elle.
 */
export async function creerEditionDepuis(
  valeurs: NouvelleEdition,
  acteur: Acteur,
): Promise<{ id: string; bilan: BilanCopie }> {
  const existante = await prisma.edition.findUnique({
    where: { code: valeurs.code },
    select: { id: true },
  });
  if (existante) {
    throw new EditionRuleError(`Le code ${valeurs.code} est déjà pris par une autre édition.`);
  }

  const source = await prisma.edition.findUnique({ where: { id: valeurs.sourceId } });
  if (!source) throw new EditionRuleError("L'édition à reprendre est introuvable.");

  const editionSource = { editionId: source.id };
  const [
    categories,
    zones,
    checkpoints,
    salles,
    modeles,
    blocs,
    sections,
    niveaux,
    sponsors,
    contacts,
    hotels,
  ] = await Promise.all([
    prisma.participantCategory.findMany({
      where: editionSource,
      include: { categoryZones: { select: { zoneId: true } } },
    }),
    prisma.zone.findMany({ where: editionSource }),
    prisma.checkpoint.findMany({ where: editionSource }),
    prisma.room.findMany({ where: editionSource }),
    prisma.notificationTemplate.findMany({ where: editionSource }),
    prisma.contentBlock.findMany({ where: editionSource }),
    prisma.pageSection.findMany({ where: editionSource }),
    prisma.sponsorLevel.findMany({ where: editionSource }),
    prisma.sponsor.findMany({ where: { ...editionSource, deletedAt: null } }),
    prisma.practicalContact.findMany({ where: editionSource }),
    prisma.hotel.findMany({
      where: { ...editionSource, deletedAt: null },
      include: { rates: true },
    }),
  ]);

  // --- Fichiers, hors transaction -----------------------------------------
  const fichiersCrees: string[] = [];

  try {
    const reglagesSections = await Promise.all(
      sections.map(async (section) => {
        const reglages = { ...((section.settings ?? {}) as Record<string, unknown>) };
        const champsImage = (typeSection(section.type)?.reglages ?? []).filter(
          (champ) => champ.type === "image",
        );
        for (const champ of champsImage) {
          const chemin = reglages[champ.cle];
          if (typeof chemin === "string" && chemin) {
            reglages[champ.cle] = (await dupliquerSiPresent(chemin, fichiersCrees)) ?? "";
          }
        }
        return reglages;
      }),
    );
    const logosSponsors = await Promise.all(
      sponsors.map((sponsor) => dupliquerSiPresent(sponsor.logoPath, fichiersCrees)),
    );
    const photosHotels = await Promise.all(
      hotels.map((hotel) => dupliquerSiPresent(hotel.photoPath, fichiersCrees)),
    );

    const { identite } = valeurs;
    const parametres = parametresPourNouvelleEdition(lireParametres(source));
    // Le logo déposé : un fichier à elle, comme les logos des sponsors.
    if (parametres.logo.chemin) {
      const copie = await dupliquerSiPresent(parametres.logo.chemin, fichiersCrees);
      parametres.logo = copie
        ? { ...parametres.logo, chemin: copie }
        : { chemin: "", largeur: 0, hauteur: 0 };
    }

    // --- Base, en une seule transaction -------------------------------------
    const id = await prisma.$transaction(
      async (tx) => {
        const edition = await tx.edition.create({
          data: {
            code: valeurs.code,
            title: identite.title,
            titleEn: identite.titleEn?.trim() || null,
            titlePt: identite.titlePt?.trim() || null,
            theme: identite.theme?.trim() || null,
            themeEn: identite.themeEn?.trim() || null,
            themePt: identite.themePt?.trim() || null,
            // Minuit UTC, comme `enregistrerIdentite` : les dates du Forum
            // sont des jours, pas des instants.
            startDate: new Date(`${identite.startDate}T00:00:00.000Z`),
            endDate: new Date(`${identite.endDate}T00:00:00.000Z`),
            venue: identite.venue,
            city: identite.city,
            isActive: false,
            settings: parametres as Prisma.InputJsonValue,
          },
        });
        const editionId = edition.id;

        // Zones d'abord : catégories et points de contrôle s'y rattachent.
        const zoneCorrespondante = new Map<string, string>();
        for (const zone of zones) {
          const copie = await tx.zone.create({
            data: {
              editionId,
              code: zone.code,
              name: zone.name,
              description: zone.description,
            },
          });
          zoneCorrespondante.set(zone.id, copie.id);
        }

        for (const categorie of categories) {
          const zonesOuvertes = categorie.categoryZones
            .map(({ zoneId }) => zoneCorrespondante.get(zoneId))
            .filter((zoneId): zoneId is string => Boolean(zoneId));
          await tx.participantCategory.create({
            data: {
              editionId,
              code: categorie.code,
              labelFr: categorie.labelFr,
              labelEn: categorie.labelEn,
              labelPt: categorie.labelPt,
              color: categorie.color,
              badgeTemplateId: categorie.badgeTemplateId,
              autoConfirm: categorie.autoConfirm,
              requiresLogistics: categorie.requiresLogistics,
              alertOnScan: categorie.alertOnScan,
              requiresAccreditation: categorie.requiresAccreditation,
              badgeMention: categorie.badgeMention,
              sortOrder: categorie.sortOrder,
              isActive: categorie.isActive,
              isPublic: categorie.isPublic,
              categoryZones: { create: zonesOuvertes.map((zoneId) => ({ zoneId })) },
            },
          });
        }

        const pointsDeControle = checkpoints.flatMap((point) => {
          const zoneId = zoneCorrespondante.get(point.zoneId);
          return zoneId
            ? [
                {
                  editionId,
                  zoneId,
                  name: point.name,
                  deviceLabel: point.deviceLabel,
                  isActive: point.isActive,
                },
              ]
            : [];
        });
        if (pointsDeControle.length) await tx.checkpoint.createMany({ data: pointsDeControle });

        if (salles.length) {
          await tx.room.createMany({
            data: salles.map((salle) => ({
              editionId,
              name: salle.name,
              capacity: salle.capacity,
              floor: salle.floor,
            })),
          });
        }

        if (modeles.length) {
          await tx.notificationTemplate.createMany({
            data: modeles.map((modele) => ({
              editionId,
              key: modele.key,
              channel: modele.channel,
              subjectFr: modele.subjectFr,
              subjectEn: modele.subjectEn,
              subjectPt: modele.subjectPt,
              bodyFr: modele.bodyFr,
              bodyEn: modele.bodyEn,
              bodyPt: modele.bodyPt,
              variables: jsonFacultatif(modele.variables),
            })),
          });
        }

        if (blocs.length) {
          await tx.contentBlock.createMany({
            data: blocs.map((bloc) => ({
              editionId,
              key: bloc.key,
              valueFr: bloc.valueFr as Prisma.InputJsonValue,
              valueEn: bloc.valueEn as Prisma.InputJsonValue,
              valuePt: jsonFacultatif(bloc.valuePt),
              updatedById: bloc.updatedById,
            })),
          });
        }

        if (sections.length) {
          await tx.pageSection.createMany({
            data: sections.map((section, rang) => ({
              editionId,
              page: section.page,
              type: section.type,
              variant: section.variant,
              sortOrder: section.sortOrder,
              isVisible: section.isVisible,
              settings: reglagesSections[rang] as Prisma.InputJsonValue,
              contentFr: section.contentFr as Prisma.InputJsonValue,
              contentEn: section.contentEn as Prisma.InputJsonValue,
              contentPt: jsonFacultatif(section.contentPt),
            })),
          });
        }

        const niveauCorrespondant = new Map<string, string>();
        for (const niveau of niveaux) {
          const copie = await tx.sponsorLevel.create({
            data: {
              editionId,
              code: niveau.code,
              name: niveau.name,
              sortOrder: niveau.sortOrder,
              logoMaxWidth: niveau.logoMaxWidth,
              color: niveau.color,
            },
          });
          niveauCorrespondant.set(niveau.id, copie.id);
        }

        const sponsorsRepris = sponsors.flatMap((sponsor, rang) => {
          const levelId = niveauCorrespondant.get(sponsor.levelId);
          return levelId
            ? [
                {
                  editionId,
                  levelId,
                  name: sponsor.name,
                  logoPath: logosSponsors[rang],
                  descriptionFr: sponsor.descriptionFr,
                  descriptionEn: sponsor.descriptionEn,
                  descriptionPt: sponsor.descriptionPt,
                  website: sponsor.website,
                  videoUrl: sponsor.videoUrl,
                  standNumber: sponsor.standNumber,
                  contactName: sponsor.contactName,
                  contactEmail: sponsor.contactEmail,
                  sortOrder: sponsor.sortOrder,
                  isPublished: false,
                },
              ]
            : [];
        });
        if (sponsorsRepris.length) await tx.sponsor.createMany({ data: sponsorsRepris });

        if (contacts.length) {
          await tx.practicalContact.createMany({
            data: contacts.map((contact) => ({
              editionId,
              labelFr: contact.labelFr,
              labelEn: contact.labelEn,
              labelPt: contact.labelPt,
              name: contact.name,
              email: contact.email,
              phone: contact.phone,
              sortOrder: contact.sortOrder,
            })),
          });
        }

        for (const [rang, hotel] of hotels.entries()) {
          await tx.hotel.create({
            data: {
              editionId,
              name: hotel.name,
              category: hotel.category,
              address: hotel.address,
              district: hotel.district,
              distanceKm: hotel.distanceKm,
              phone: hotel.phone,
              email: hotel.email,
              website: hotel.website,
              mapUrl: hotel.mapUrl,
              descriptionFr: hotel.descriptionFr,
              descriptionEn: hotel.descriptionEn,
              descriptionPt: hotel.descriptionPt,
              amenities: hotel.amenities as Prisma.InputJsonValue,
              bookingCode: hotel.bookingCode,
              bookingUrl: hotel.bookingUrl,
              photoPath: photosHotels[rang],
              isPublished: false,
              sortOrder: hotel.sortOrder,
              rates: {
                create: hotel.rates.map((tarif) => ({
                  roomType: tarif.roomType,
                  price: tarif.price,
                  currency: tarif.currency,
                  conditions: tarif.conditions,
                  sortOrder: tarif.sortOrder,
                })),
              },
            },
          });
        }

        return editionId;
      },
      // Une centaine d'écritures : le délai par défaut (5 s) ne suffit pas
      // toujours sur un serveur chargé.
      { maxWait: 10_000, timeout: 60_000 },
    );

    const bilan: BilanCopie = {
      categories: categories.length,
      zones: zones.length,
      pointsDeControle: checkpoints.length,
      salles: salles.length,
      modelesCourriel: modeles.length,
      blocsContenu: blocs.length,
      sections: sections.length,
      niveauxSponsors: niveaux.length,
      sponsors: sponsors.length,
      contactsPratiques: contacts.length,
      hotels: hotels.length,
      fichiers: fichiersCrees.length,
    };

    await audit.log({
      actorType: "USER",
      actorUserId: acteur.userId,
      action: "edition.created",
      entity: "Edition",
      entityId: id,
      after: { code: valeurs.code, depuis: source.code, ...bilan },
    });

    return { id, bilan };
  } catch (erreur) {
    await Promise.all(
      fichiersCrees.map((chemin) => fileStorage.delete(chemin).catch(() => undefined)),
    );
    throw erreur;
  }
}

/**
 * Met une édition en ligne (21 décembre 2026).
 *
 * Une seule édition est active à la fois (D1) : la précédente est désactivée
 * dans la même transaction, pour que le site ne trouve jamais zéro ni deux
 * éditions actives. L'ancienne reste en base, intacte, et peut être réactivée
 * par le même geste.
 *
 * La bascule change tout ce que le site public, le BackOffice et le scanner
 * montrent : les participants, les badges et le programme sont ceux de
 * l'édition active.
 */
export async function activerEdition(id: string, acteur: Acteur): Promise<void> {
  const cible = await prisma.edition.findUnique({ where: { id } });
  if (!cible) throw new EditionRuleError("Édition introuvable.");
  if (cible.isActive) return;

  const precedente = await prisma.edition.findFirst({
    where: { isActive: true },
    select: { id: true, code: true },
  });

  await prisma.$transaction([
    prisma.edition.updateMany({ where: { isActive: true }, data: { isActive: false } }),
    prisma.edition.update({ where: { id }, data: { isActive: true } }),
  ]);

  await audit.log({
    actorType: "USER",
    actorUserId: acteur.userId,
    action: "edition.activated",
    entity: "Edition",
    entityId: id,
    before: { active: precedente?.code ?? null },
    after: { active: cible.code },
  });
}
