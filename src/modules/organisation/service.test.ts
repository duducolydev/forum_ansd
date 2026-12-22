import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// Le cache de Next n'existe qu'au sein d'une requête : ici, on l'observe sans
// l'exécuter.
vi.mock("next/cache", async (original) => ({
  ...(await original<typeof import("next/cache")>()),
  revalidateTag: vi.fn(),
}));

import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { fileStorage } from "@/lib/storage";
import { ORGANISATION_PAR_DEFAUT } from "./schema";
import {
  CLE_ORGANISATION,
  enregistrerIdentiteOrganisation,
  enregistrerLogoOrganisation,
  organisationFraiche,
  OrganisationRuleError,
  retirerLogoOrganisation,
} from "./service";

/**
 * Réglages de l'organisation (22 décembre 2026). La clé est **globale** :
 * le test garde la ligne d'origine et la remet en place à la fin, et
 * n'enregistre que des valeurs qui ne changent rien à ce que lisent les
 * autres fichiers (le sigle reste « ANSD »).
 */
let origine: Prisma.JsonValue | null = null;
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

async function existe(chemin: string): Promise<boolean> {
  return fileStorage.get(chemin).then(
    () => true,
    () => false,
  );
}

beforeAll(async () => {
  origine = (await prisma.setting.findUnique({ where: { key: CLE_ORGANISATION } }))?.value ?? null;
  const utilisateur = await prisma.user.findFirstOrThrow({ select: { id: true } });
  acteur = { userId: utilisateur.id };
});

afterAll(async () => {
  const restante = await organisationFraiche();
  for (const logo of [restante.logo, restante.logoSecondaire]) {
    if (logo.chemin) await fileStorage.delete(logo.chemin).catch(() => undefined);
  }
  if (origine === null) {
    await prisma.setting.deleteMany({ where: { key: CLE_ORGANISATION } });
  } else {
    await prisma.setting.update({
      where: { key: CLE_ORGANISATION },
      data: { value: origine as Prisma.InputJsonValue },
    });
  }
  await prisma.auditLog.deleteMany({
    where: { entity: "Setting", entityId: CLE_ORGANISATION, actorUserId: acteur.userId },
  });
});

describe("réglages de l'organisation", () => {
  it("enregistre l'identité et la relit, logos conservés", async () => {
    const { logo, logoSecondaire, ...identite } = ORGANISATION_PAR_DEFAUT;
    void logo;
    void logoSecondaire;
    await enregistrerIdentiteOrganisation(
      { ...identite, couleurDocumentsAccent: "#2f7fd1", paysHote: "sn" },
      acteur,
    );
    const relue = await organisationFraiche();
    expect(relue.sigle).toBe("ANSD");
    expect(relue.paysHote).toBe("SN");
    expect(relue.logo.chemin).toBe("");

    const trace = await prisma.auditLog.findFirst({
      where: { action: "organisation.updated", entityId: CLE_ORGANISATION },
      orderBy: { createdAt: "desc" },
    });
    expect(trace?.actorUserId).toBe(acteur.userId);
  });

  it("dépose, remplace puis retire un logo, sans laisser de fichier derrière lui", async () => {
    await enregistrerLogoOrganisation("secondaire", png(300, 200), acteur);
    const premier = (await organisationFraiche()).logoSecondaire;
    expect(premier).toMatchObject({ largeur: 300, hauteur: 200 });
    expect(premier.chemin).toMatch(/^organisation\/logo-secondaire-[0-9a-f]{12}\.png$/);
    expect(await existe(premier.chemin)).toBe(true);

    await enregistrerLogoOrganisation("secondaire", png(500, 250), acteur);
    const second = (await organisationFraiche()).logoSecondaire;
    expect(second.chemin).not.toBe(premier.chemin);
    expect(await existe(premier.chemin)).toBe(false);

    // L'autre logo n'a pas bougé.
    expect((await organisationFraiche()).logo.chemin).toBe("");

    await retirerLogoOrganisation("secondaire", acteur);
    expect((await organisationFraiche()).logoSecondaire.chemin).toBe("");
    expect(await existe(second.chemin)).toBe(false);
  });

  it("refuse ce qui n'est pas un PNG", async () => {
    await expect(
      enregistrerLogoOrganisation("principal", Buffer.from("<svg></svg>"), acteur),
    ).rejects.toBeInstanceOf(OrganisationRuleError);
  });
});
