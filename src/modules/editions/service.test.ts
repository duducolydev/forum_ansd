import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { fileStorage } from "@/lib/storage";
import { lireParametres } from "@/modules/settings/service";
import { parametresSchema } from "@/modules/settings/schema";
import type { NouvelleEdition } from "./schema";
import { activerEdition, creerEditionDepuis, EditionRuleError, listerEditions } from "./service";

/*
 * Une édition source construite par le test, et non FID-2026 : on vérifie
 * ce qui est repris sans dépendre du contenu du seed, et sans toucher à
 * l'édition que les autres fichiers de test utilisent en parallèle.
 *
 * Les éditions créées ici restent **inactives**. La bascule elle-même n'est
 * pas exercée : elle changerait l'édition active pour les autres fichiers de
 * test qui tournent en même temps.
 */
const suffixe = crypto.randomUUID().slice(0, 8).toUpperCase();
const codeSource = `TEST-SRC-${suffixe}`;
const codeCopie = `TEST-NEW-${suffixe}`;
const editionsCreees: string[] = [];
const fichiersCrees: string[] = [];
let sourceId: string;
let acteur: { userId: string };
let logoSource: string;
let imageSource: string;
let logoEditionSource: string;

function nouvelle(valeurs: Partial<NouvelleEdition> = {}): NouvelleEdition {
  return {
    code: codeCopie,
    sourceId,
    identite: {
      title: "Forum 2027",
      titleEn: "Forum 2027",
      titlePt: "",
      theme: "",
      startDate: "2027-11-22",
      endDate: "2027-11-24",
      venue: "Centre de conférences",
      city: "Dakar",
    },
    ...valeurs,
  };
}

beforeAll(async () => {
  const role = await prisma.role.findFirstOrThrow();
  const compte = await prisma.user.create({
    data: {
      email: `editions-${suffixe.toLowerCase()}@example.test`,
      name: "Test éditions",
      passwordHash: "x",
      roleId: role.id,
    },
  });
  acteur = { userId: compte.id };

  logoSource = `sponsors/test-editions-${suffixe}.png`;
  imageSource = `sections/test-editions-${suffixe}.webp`;
  await fileStorage.put(logoSource, Buffer.from("logo"));
  await fileStorage.put(imageSource, Buffer.from("image"));
  logoEditionSource = `editions/test-${suffixe}/logo-abcdef123456.png`;
  await fileStorage.put(logoEditionSource, Buffer.from("logo-edition"));
  fichiersCrees.push(logoSource, imageSource, logoEditionSource);

  const source = await prisma.edition.create({
    data: {
      code: codeSource,
      title: "Forum source",
      startDate: new Date("2026-11-23T00:00:00.000Z"),
      endDate: new Date("2026-11-25T00:00:00.000Z"),
      venue: "Hôtel",
      city: "Dakar",
      isActive: false,
      settings: parametresSchema.parse({
        inscriptions: { ouvertureLe: "2026-10-05", jauges: { "2026-11-23": 900 } },
        theme: { primaire: "#123456" },
        direct: { actif: true, video: { fournisseur: "youtube", identifiant: "abc" } },
        logo: { chemin: logoEditionSource, largeur: 1200, hauteur: 530 },
      }) as object,
    },
  });
  sourceId = source.id;
  editionsCreees.push(sourceId);

  const [entree, pleniere] = await Promise.all([
    prisma.zone.create({ data: { editionId: sourceId, code: "ENTREE", name: "Entrée" } }),
    prisma.zone.create({ data: { editionId: sourceId, code: "PLENIERE", name: "Plénière" } }),
  ]);
  await prisma.participantCategory.create({
    data: {
      editionId: sourceId,
      code: "PRESSE",
      labelFr: "Presse",
      labelEn: "Press",
      requiresAccreditation: true,
      categoryZones: { create: [{ zoneId: entree.id }, { zoneId: pleniere.id }] },
    },
  });
  await prisma.participantCategory.create({
    data: {
      editionId: sourceId,
      code: "PUBLIC",
      labelFr: "Grand public",
      labelEn: "Public",
      categoryZones: { create: [{ zoneId: entree.id }] },
    },
  });
  await prisma.checkpoint.create({
    data: { editionId: sourceId, name: "Accueil", zoneId: entree.id },
  });
  await prisma.room.create({ data: { editionId: sourceId, name: "Salle A", capacity: 300 } });
  await prisma.notificationTemplate.create({
    data: {
      editionId: sourceId,
      key: "registration_received",
      channel: "EMAIL",
      subjectFr: "Inscription reçue",
      bodyFr: "Bonjour",
      bodyEn: "Hello",
    },
  });
  await prisma.contentBlock.create({
    data: { editionId: sourceId, key: "legal.terms", valueFr: "Mentions", valueEn: "Terms" },
  });
  await prisma.pageSection.create({
    data: {
      editionId: sourceId,
      page: "accueil",
      type: "texte",
      variant: "simple",
      settings: { image: imageSource, ancre: "a-propos" },
      contentFr: { titre: "À propos" },
      contentEn: { titre: "About" },
    },
  });
  const niveau = await prisma.sponsorLevel.create({
    data: { editionId: sourceId, code: "OR", name: "Or" },
  });
  await prisma.sponsor.create({
    data: {
      editionId: sourceId,
      levelId: niveau.id,
      name: "Partenaire",
      logoPath: logoSource,
      isPublished: true,
    },
  });
  await prisma.sponsor.create({
    data: {
      editionId: sourceId,
      levelId: niveau.id,
      name: "Partenaire retiré",
      isPublished: true,
      deletedAt: new Date(),
    },
  });
  await prisma.practicalContact.create({
    data: { editionId: sourceId, labelFr: "Accueil", email: "accueil@example.test" },
  });
  await prisma.hotel.create({
    data: {
      editionId: sourceId,
      name: "Hôtel du Port",
      amenities: ["wifi"],
      isPublished: true,
      rates: { create: [{ roomType: "Simple", price: 50000 }] },
    },
  });
});

afterAll(async () => {
  const copies = await prisma.edition.findMany({
    where: { id: { in: editionsCreees } },
    select: {
      settings: true,
      sponsors: { select: { logoPath: true } },
      pageSections: { select: { settings: true } },
    },
  });
  for (const edition of copies) {
    const logo = lireParametres(edition).logo.chemin;
    if (logo) fichiersCrees.push(logo);
    for (const { logoPath } of edition.sponsors) if (logoPath) fichiersCrees.push(logoPath);
    for (const { settings } of edition.pageSections) {
      const image = (settings as Record<string, unknown>).image;
      if (typeof image === "string" && image) fichiersCrees.push(image);
    }
  }
  await Promise.all(
    [...new Set(fichiersCrees)].map((chemin) => fileStorage.delete(chemin).catch(() => undefined)),
  );
  await fileStorage.deleteDirectory(`editions/test-${suffixe}`).catch(() => undefined);
  // Les sponsors d'abord : leur lien au niveau n'est pas en cascade, et la
  // suppression de l'édition buterait dessus.
  await prisma.sponsor.deleteMany({ where: { editionId: { in: editionsCreees } } });
  await prisma.edition.deleteMany({ where: { id: { in: editionsCreees } } });
  await prisma.user.deleteMany({ where: { id: acteur.userId } });
  await prisma.$disconnect();
});

describe("création d'une édition depuis une autre (21 décembre 2026)", () => {
  let copieId: string;

  beforeAll(async () => {
    const { id } = await creerEditionDepuis(nouvelle(), acteur);
    copieId = id;
    editionsCreees.push(id);
  });

  it("crée l'édition inactive, avec l'identité saisie", async () => {
    const copie = await prisma.edition.findUniqueOrThrow({ where: { id: copieId } });
    expect(copie.isActive).toBe(false);
    expect(copie.code).toBe(codeCopie);
    expect(copie.title).toBe("Forum 2027");
    expect(copie.titlePt).toBeNull();
    expect(copie.startDate.toISOString()).toBe("2027-11-22T00:00:00.000Z");
    expect(copie.endDate.toISOString()).toBe("2027-11-24T00:00:00.000Z");
  });

  it("reprend les réglages, dates d'inscription, jauges et direct remis à zéro", async () => {
    const parametres = lireParametres(
      await prisma.edition.findUniqueOrThrow({ where: { id: copieId } }),
    );
    expect(parametres.theme.primaire).toBe("#123456");
    expect(parametres.inscriptions.ouvertureLe).toBe("");
    expect(parametres.inscriptions.jauges).toEqual({});
    expect(parametres.direct.actif).toBe(false);
    expect(parametres.direct.video).toBeNull();
  });

  it("reprend la matrice catégorie ↔ zone sur les zones de la nouvelle édition", async () => {
    const categories = await prisma.participantCategory.findMany({
      where: { editionId: copieId },
      include: { categoryZones: { include: { zone: true } } },
      orderBy: { code: "asc" },
    });
    expect(
      categories.map((categorie) => ({
        code: categorie.code,
        accreditation: categorie.requiresAccreditation,
        zones: categorie.categoryZones.map(({ zone }) => zone.code).sort(),
        editionsDesZones: [...new Set(categorie.categoryZones.map(({ zone }) => zone.editionId))],
      })),
    ).toEqual([
      {
        code: "PRESSE",
        accreditation: true,
        zones: ["ENTREE", "PLENIERE"],
        editionsDesZones: [copieId],
      },
      { code: "PUBLIC", accreditation: false, zones: ["ENTREE"], editionsDesZones: [copieId] },
    ]);

    const points = await prisma.checkpoint.findMany({
      where: { editionId: copieId },
      include: { zone: true },
    });
    expect(points.map((point) => [point.name, point.zone.code, point.zone.editionId])).toEqual([
      ["Accueil", "ENTREE", copieId],
    ]);
  });

  it("reprend salles, modèles de courriel, contenus et contacts pratiques", async () => {
    const [salles, modeles, blocs, contacts] = await Promise.all([
      prisma.room.findMany({ where: { editionId: copieId } }),
      prisma.notificationTemplate.findMany({ where: { editionId: copieId } }),
      prisma.contentBlock.findMany({ where: { editionId: copieId } }),
      prisma.practicalContact.findMany({ where: { editionId: copieId } }),
    ]);
    expect(salles.map((salle) => [salle.name, salle.capacity])).toEqual([["Salle A", 300]]);
    expect(modeles.map((modele) => [modele.key, modele.subjectFr, modele.bodyPt])).toEqual([
      ["registration_received", "Inscription reçue", null],
    ]);
    expect(blocs.map((bloc) => [bloc.key, bloc.valueFr, bloc.valuePt])).toEqual([
      ["legal.terms", "Mentions", null],
    ]);
    expect(contacts.map((contact) => contact.email)).toEqual(["accueil@example.test"]);
  });

  it("reprend sponsors et hôtels dépubliés, sans les sponsors supprimés", async () => {
    const [sponsors, hotels] = await Promise.all([
      prisma.sponsor.findMany({ where: { editionId: copieId }, include: { level: true } }),
      prisma.hotel.findMany({ where: { editionId: copieId }, include: { rates: true } }),
    ]);
    expect(
      sponsors.map((sponsor) => [sponsor.name, sponsor.isPublished, sponsor.level.editionId]),
    ).toEqual([["Partenaire", false, copieId]]);
    expect(
      hotels.map((hotel) => [hotel.name, hotel.isPublished, hotel.rates.map((t) => t.price)]),
    ).toEqual([["Hôtel du Port", false, [50000]]]);
  });

  it("duplique les fichiers : aucune image n'est partagée entre les deux éditions", async () => {
    const [sponsor, section] = await Promise.all([
      prisma.sponsor.findFirstOrThrow({ where: { editionId: copieId } }),
      prisma.pageSection.findFirstOrThrow({ where: { editionId: copieId } }),
    ]);
    const image = (section.settings as Record<string, unknown>).image as string;

    expect(sponsor.logoPath).not.toBe(logoSource);
    expect(sponsor.logoPath).toMatch(/^sponsors\/copie-[0-9a-f]+\.png$/);
    expect(image).not.toBe(imageSource);
    expect(image).toMatch(/^sections\/copie-[0-9a-f]+\.webp$/);
    expect((section.settings as Record<string, unknown>).ancre).toBe("a-propos");

    expect((await fileStorage.get(sponsor.logoPath!)).toString()).toBe("logo");
    expect((await fileStorage.get(image)).toString()).toBe("image");
  });

  it("donne au logo de l'édition un fichier à elle", async () => {
    const { logo } = lireParametres(
      await prisma.edition.findUniqueOrThrow({ where: { id: copieId } }),
    );
    expect(logo).toMatchObject({ largeur: 1200, hauteur: 530 });
    expect(logo.chemin).not.toBe(logoEditionSource);
    expect((await fileStorage.get(logo.chemin)).toString()).toBe("logo-edition");
  });

  it("ne reprend aucune personne", async () => {
    const [participants, sessions, intervenants] = await Promise.all([
      prisma.participant.count({ where: { editionId: copieId } }),
      prisma.session.count({ where: { editionId: copieId } }),
      prisma.speaker.count({ where: { editionId: copieId } }),
    ]);
    expect([participants, sessions, intervenants]).toEqual([0, 0, 0]);
  });

  it("laisse l'édition source intacte", async () => {
    const source = await prisma.edition.findUniqueOrThrow({
      where: { id: sourceId },
      include: { _count: { select: { categories: true, zones: true, sponsors: true } } },
    });
    expect(source._count).toEqual({ categories: 2, zones: 2, sponsors: 2 });
    const sponsor = await prisma.sponsor.findFirstOrThrow({
      where: { editionId: sourceId, deletedAt: null },
    });
    expect(sponsor.logoPath).toBe(logoSource);
    expect(sponsor.isPublished).toBe(true);
  });

  it("figure dans la liste des éditions", async () => {
    const liste = await listerEditions();
    expect(liste.find((edition) => edition.id === copieId)).toMatchObject({
      code: codeCopie,
      isActive: false,
      participants: 0,
    });
  });
});

describe("refus", () => {
  it("refuse un code déjà pris", async () => {
    await expect(creerEditionDepuis(nouvelle({ code: codeSource }), acteur)).rejects.toThrow(
      EditionRuleError,
    );
  });

  it("refuse une édition source introuvable", async () => {
    await expect(
      creerEditionDepuis(nouvelle({ code: `TEST-X-${suffixe}`, sourceId: "inexistante" }), acteur),
    ).rejects.toThrow(EditionRuleError);
  });

  it("refuse d'activer une édition introuvable", async () => {
    await expect(activerEdition("inexistante", acteur)).rejects.toThrow(EditionRuleError);
  });

  it("n'écrit rien quand l'édition est déjà active", async () => {
    const active = await prisma.edition.findFirstOrThrow({ where: { isActive: true } });
    await activerEdition(active.id, acteur);
    expect(await prisma.edition.count({ where: { isActive: true } })).toBe(1);
  });
});
