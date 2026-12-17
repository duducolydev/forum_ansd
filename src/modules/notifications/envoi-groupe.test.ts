import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CompteEnvoi } from "@/modules/notifications/repartition";

/**
 * Envoi groupé : par quelle boîte part chaque message (16 décembre 2026).
 *
 * Jusqu'ici la boîte se déduisait du seul modèle, et l'écran n'offrait aucun
 * choix : un envoi à tous les participants s'arrêtait au quota du compte
 * désigné. Le BackOffice peut désormais imposer des boîtes, et les
 * destinataires sont répartis entre elles — ce que ce fichier vérifie, puisque
 * l'ancien régime doit survivre intact à côté du nouveau.
 */

const file = vi.hoisted(() => ({ enqueueMany: vi.fn() }));
const base = vi.hoisted(() => ({
  findMany: vi.fn(),
  journal: vi.fn(),
}));

vi.mock("@/lib/queue", () => ({
  jobQueue: {
    process: vi.fn(),
    enqueue: vi.fn(),
    enqueueMany: file.enqueueMany,
  },
}));
vi.mock("@/lib/db", () => ({
  prisma: {
    participant: { findMany: base.findMany },
    notificationLog: { findMany: base.journal },
  },
}));
vi.mock("@/lib/audit", () => ({ audit: { log: vi.fn() } }));
vi.mock("@/modules/notifications/service", () => ({
  sendTemplatedEmail: vi.fn(),
  bulkWhere: () => ({}),
}));

function participants(nombre: number) {
  return Array.from({ length: nombre }, (_, index) => ({
    id: `p${index}`,
    email: `p${index}@exemple.sn`,
    firstName: "Awa",
    lastName: `N${index}`,
    publicId: `FID26-${index}`,
    locale: "fr",
  }));
}

/** Deux comptes distincts, deux messages chacun par jour. */
const COMPTES: CompteEnvoi[] = [
  { cle: "a@forum", boite: "campagne", adresse: "a@forum", plafond: 2, dejaUtilise: 0 },
  { cle: "b@forum", boite: "acces", adresse: "b@forum", plafond: 2, dejaUtilise: 0 },
];

async function envoyer(options: Record<string, unknown>) {
  const { enqueueBulk } = await import("./jobs");
  return enqueueBulk({
    editionId: "ed",
    templateKey: "satisfaction_survey",
    filter: {},
    actor: { type: "USER", userId: "u1" },
    ...options,
  } as Parameters<typeof enqueueBulk>[0]);
}

/** Les boîtes des messages mis en file, dans l'ordre. */
function boitesEnFile(): string[] {
  const entrees = file.enqueueMany.mock.calls[0]![1] as {
    payload: { boite: string };
  }[];
  return entrees.map((entree) => entree.payload.boite);
}

function momentsEnFile(): Date[] {
  const entrees = file.enqueueMany.mock.calls[0]![1] as {
    options: { runAt: Date };
  }[];
  return entrees.map((entree) => entree.options.runAt);
}

beforeEach(() => {
  file.enqueueMany.mockReset();
  base.findMany.mockReset();
  base.journal.mockReset().mockResolvedValue([]);
  vi.resetModules();
});

describe("sans boîte imposée", () => {
  it("laisse le modèle décider, comme avant le 16 décembre 2026", async () => {
    base.findMany.mockResolvedValue(participants(3));
    const resultat = await envoyer({});

    // `satisfaction_survey` est sur la campagne (`boites.ts`).
    expect(boitesEnFile()).toEqual(["campagne", "campagne", "campagne"]);
    expect(resultat.queued).toBe(3);
    expect(resultat.lots).toEqual([]);
  });

  it("étale les messages à la cadence, sans jamais les reporter au lendemain", async () => {
    base.findMany.mockResolvedValue(participants(3));
    const resultat = await envoyer({});

    const moments = momentsEnFile();
    // Vingt par minute : trois secondes entre deux départs.
    expect(moments[1]!.getTime() - moments[0]!.getTime()).toBe(3_000);
    expect(resultat.jours).toBe(1);
  });
});

describe("avec des boîtes imposées", () => {
  it("répartit les destinataires entre les comptes cochés", async () => {
    base.findMany.mockResolvedValue(participants(4));
    await envoyer({ comptes: COMPTES });

    // Deux comptes, à tour de rôle : la boîte du modèle ne décide plus.
    expect(new Set(boitesEnFile())).toEqual(new Set(["campagne", "acces"]));
    expect(boitesEnFile().filter((b) => b === "acces")).toHaveLength(2);
  });

  it("reporte au lendemain ce qui dépasse les quotas du jour", async () => {
    // Quatre places aujourd'hui (2 + 2), cinq destinataires : le cinquième
    // attend que la fenêtre glissante ait rendu du quota.
    base.findMany.mockResolvedValue(participants(5));
    const resultat = await envoyer({ comptes: COMPTES });

    expect(resultat.jours).toBe(2);
    const moments = momentsEnFile();
    const ecart = moments[4]!.getTime() - moments[0]!.getTime();
    expect(ecart).toBeGreaterThan(23 * 3600_000);
  });

  it("rend le plan, pour que l'écran puisse l'afficher avant confirmation", async () => {
    base.findMany.mockResolvedValue(participants(4));
    const resultat = await envoyer({ comptes: COMPTES });

    expect(resultat.lots).toHaveLength(2);
    expect(resultat.lots.map((lot) => lot.nombre)).toEqual([2, 2]);
  });
});
