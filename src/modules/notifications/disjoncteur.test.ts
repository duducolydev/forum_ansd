import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Worker des notifications : disjoncteur par compte, abandon des envois de
 * newsletter arrêtés, secours des liens de connexion (28 novembre 2026).
 */

const file = vi.hoisted(() => ({
  traiter: null as null | ((payload: unknown) => Promise<void>),
  enqueue: vi.fn(),
}));
const envoi = vi.hoisted(() => ({ sendTemplatedEmail: vi.fn() }));
const base = vi.hoisted(() => ({ findUnique: vi.fn() }));

vi.mock("@/lib/queue", () => ({
  jobQueue: {
    process: (_nom: string, traiter: (payload: unknown) => Promise<void>) => {
      file.traiter = traiter;
    },
    enqueue: file.enqueue,
    enqueueMany: vi.fn(),
  },
}));
vi.mock("@/modules/notifications/service", () => ({
  sendTemplatedEmail: envoi.sendTemplatedEmail,
  bulkWhere: vi.fn(),
}));
vi.mock("@/lib/db", () => ({ prisma: { newsletter: { findUnique: base.findUnique } } }));
vi.mock("@/lib/audit", () => ({ audit: { log: vi.fn() } }));

const REFUS = new Error(
  "Invalid login: 454-4.7.0 Too many login attempts, please try again later.",
);

function message(
  participantId: string,
  extra: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    editionId: "ed",
    templateKey: "newsletter_published",
    to: `${participantId}@exemple.sn`,
    participantId,
    boite: "campagne",
    variables: { lien_fichier: "https://forum/api/v1/newsletters/nl3/fichier" },
    ...extra,
  };
}

async function demarrer() {
  vi.resetModules();
  file.traiter = null;
  const { registerNotificationJobs, pausesComptes } = await import("./jobs");
  registerNotificationJobs();
  return { traiter: file.traiter!, pausesComptes };
}

beforeEach(() => {
  file.enqueue.mockReset();
  envoi.sendTemplatedEmail.mockReset();
  base.findUnique.mockReset();
  base.findUnique.mockResolvedValue({ envoi: { generation: 0 } });
  vi.stubEnv("SMTP_HOST", "smtp.gmail.com");
  vi.stubEnv("SMTP_USER", "forum@ansd.sn");
  vi.stubEnv("SMTP_CAMPAGNE_USER", "campagne@gmail.com");
  vi.stubEnv("SMTP_ACCES_USER", "acces@gmail.com");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("disjoncteur par compte", () => {
  it("met le compte en pause au premier refus, puis ne tente plus de connexion", async () => {
    const { traiter, pausesComptes } = await demarrer();
    envoi.sendTemplatedEmail.mockRejectedValueOnce(REFUS);

    const avant = Date.now();
    await traiter(message("p1"));
    expect(envoi.sendTemplatedEmail).toHaveBeenCalledTimes(1);
    expect(pausesComptes().size).toBe(1);

    // Le refusé est reporté après la pause, et compté.
    const [, reporte, options] = file.enqueue.mock.calls[0]!;
    expect(reporte.reports).toBe(1);
    expect(options.runAt.getTime()).toBeGreaterThanOrEqual(avant + 15 * 60_000);

    // Le suivant sur le même compte n'essaie rien : il est reprogrammé, sans compter.
    await traiter(message("p2"));
    expect(envoi.sendTemplatedEmail).toHaveBeenCalledTimes(1);
    const [, retenu, optionsRetenu] = file.enqueue.mock.calls[1]!;
    expect(retenu.reports).toBe(0);
    // En file indienne derrière le premier, à la cadence normale.
    expect(optionsRetenu.runAt.getTime() - options.runAt.getTime()).toBe(3000);
    expect(optionsRetenu.idempotencyKey).not.toBe(options.idempotencyKey);
  });

  it("laisse partir les autres comptes pendant la pause", async () => {
    const { traiter } = await demarrer();
    envoi.sendTemplatedEmail.mockRejectedValueOnce(REFUS);
    await traiter(message("p1", { boite: "campagne" }));

    envoi.sendTemplatedEmail.mockResolvedValueOnce(undefined);
    await traiter(message("p2", { boite: "acces" }));
    expect(envoi.sendTemplatedEmail).toHaveBeenCalledTimes(2);
  });

  it("fait sortir un lien de connexion par la transactionnelle si son compte est en pause", async () => {
    const { traiter } = await demarrer();
    envoi.sendTemplatedEmail.mockRejectedValueOnce(REFUS);
    await traiter({ ...message("p1"), templateKey: "badge_ready", boite: "acces" });

    envoi.sendTemplatedEmail.mockResolvedValueOnce(undefined);
    await traiter({ ...message("p2"), templateKey: "magic_link", boite: "acces" });
    expect(envoi.sendTemplatedEmail).toHaveBeenLastCalledWith(
      expect.objectContaining({ templateKey: "magic_link", boite: "transactionnel" }),
    );
  });

  it("laisse une panne ordinaire suivre son cours", async () => {
    const { traiter, pausesComptes } = await demarrer();
    envoi.sendTemplatedEmail.mockRejectedValueOnce(new Error("connexion réinitialisée"));
    await expect(traiter(message("p1"))).rejects.toThrow("connexion réinitialisée");
    expect(pausesComptes().size).toBe(0);
  });
});

describe("envoi de newsletter arrêté", () => {
  it("abandonne un message d'une génération dépassée", async () => {
    const { traiter } = await demarrer();
    base.findUnique.mockResolvedValue({ envoi: { generation: 1, arreteLe: null } });

    await traiter(message("p1", { newsletter: { id: "nl3", generation: 0 } }));
    expect(envoi.sendTemplatedEmail).not.toHaveBeenCalled();
    expect(file.enqueue).not.toHaveBeenCalled();
  });

  it("reconnaît par son lien un message mis en file avant le 28 novembre", async () => {
    const { traiter } = await demarrer();
    base.findUnique.mockResolvedValue({
      envoi: { generation: 1, arreteLe: "2026-11-28T15:00:00.000Z" },
    });

    await traiter(message("p1"));
    expect(base.findUnique).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "nl3" } }));
    expect(envoi.sendTemplatedEmail).not.toHaveBeenCalled();
  });

  it("envoie un message de la génération courante", async () => {
    const { traiter } = await demarrer();
    base.findUnique.mockResolvedValue({ envoi: { generation: 2, arreteLe: null } });
    envoi.sendTemplatedEmail.mockResolvedValueOnce(undefined);

    await traiter(message("p1", { newsletter: { id: "nl3", generation: 2 } }));
    expect(envoi.sendTemplatedEmail).toHaveBeenCalledTimes(1);
  });
});
