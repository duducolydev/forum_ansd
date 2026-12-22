import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// Le cache de Next n'existe qu'au sein d'une requête : ici, on l'observe sans
// l'exécuter.
vi.mock("next/cache", async (original) => ({
  ...(await original<typeof import("next/cache")>()),
  revalidateTag: vi.fn(),
}));

import { prisma } from "@/lib/db";
import { fileStorage } from "@/lib/storage";
import { parametresSchema } from "./schema";
import {
  enregistrerLogoEdition,
  lireParametres,
  ParametreRuleError,
  retirerLogoEdition,
} from "./service";

/**
 * Dépôt du logo de l'édition (22 décembre 2026), sur une édition créée par le
 * test, et non FID-2026, que les autres fichiers lisent en parallèle.
 */
const suffixe = crypto.randomUUID().slice(0, 8).toUpperCase();
let editionId: string;
let acteur: { userId: string };

function png(largeur: number, hauteur: number): Buffer {
  const octets = Buffer.alloc(64);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(octets, 0);
  octets.writeUInt32BE(13, 8);
  octets.write("IHDR", 12, "ascii");
  octets.writeUInt32BE(largeur, 16);
  octets.writeUInt32BE(hauteur, 20);
  return octets;
}

async function logoEnBase() {
  return lireParametres(await prisma.edition.findUniqueOrThrow({ where: { id: editionId } })).logo;
}

async function existe(chemin: string): Promise<boolean> {
  return fileStorage.get(chemin).then(
    () => true,
    () => false,
  );
}

beforeAll(async () => {
  const role = await prisma.role.findFirstOrThrow();
  const compte = await prisma.user.create({
    data: {
      email: `logo-${suffixe.toLowerCase()}@example.test`,
      name: "Test logo",
      passwordHash: "x",
      roleId: role.id,
    },
  });
  acteur = { userId: compte.id };
  const edition = await prisma.edition.create({
    data: {
      code: `TEST-LOGO-${suffixe}`,
      title: "Test logo",
      startDate: new Date("2027-11-22T00:00:00.000Z"),
      endDate: new Date("2027-11-24T00:00:00.000Z"),
      venue: "Lieu",
      city: "Ville",
      settings: parametresSchema.parse({}) as object,
    },
  });
  editionId = edition.id;
});

afterAll(async () => {
  const { chemin } = await logoEnBase();
  if (chemin) await fileStorage.delete(chemin).catch(() => undefined);
  await fileStorage.deleteDirectory(`editions/${editionId}`).catch(() => undefined);
  await prisma.edition.deleteMany({ where: { id: editionId } });
  await prisma.user.deleteMany({ where: { id: acteur.userId } });
  await prisma.$disconnect();
});

describe("logo de l'édition", () => {
  it("refuse ce qui n'est pas un PNG, et ce qui dépasse 1 Mo", async () => {
    await expect(
      enregistrerLogoEdition(editionId, Buffer.from("<svg></svg>"), acteur),
    ).rejects.toThrow(ParametreRuleError);
    const lourd = Buffer.concat([png(100, 50), Buffer.alloc(1024 * 1024)]);
    await expect(enregistrerLogoEdition(editionId, lourd, acteur)).rejects.toThrow(/1 Mo/);
    expect((await logoEnBase()).chemin).toBe("");
  });

  it("enregistre le PNG avec ses dimensions, et efface le précédent quand on le remplace", async () => {
    await enregistrerLogoEdition(editionId, png(1200, 530), acteur);
    const premier = await logoEnBase();
    expect(premier).toMatchObject({ largeur: 1200, hauteur: 530 });
    expect(premier.chemin).toMatch(new RegExp(`^editions/${editionId}/logo-[0-9a-f]{12}\\.png$`));
    expect(await existe(premier.chemin)).toBe(true);

    await enregistrerLogoEdition(editionId, png(800, 400), acteur);
    const second = await logoEnBase();
    expect(second).toMatchObject({ largeur: 800, hauteur: 400 });
    expect(second.chemin).not.toBe(premier.chemin);
    expect(await existe(premier.chemin)).toBe(false);
    expect(await existe(second.chemin)).toBe(true);
  });

  it("retire le logo : réglage vidé, fichier effacé", async () => {
    const { chemin } = await logoEnBase();
    await retirerLogoEdition(editionId, acteur);
    expect(await logoEnBase()).toEqual({ chemin: "", largeur: 0, hauteur: 0 });
    expect(await existe(chemin)).toBe(false);
  });
});
