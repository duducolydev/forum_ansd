import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  rateLimit: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  prisma: { evaluationResponse: { create: mocks.create } },
}));
vi.mock("@/lib/rate-limit", () => ({
  rateLimit: mocks.rateLimit,
}));

import { lireReponsesFormulaire } from "./schema";
import { enregistrerEvaluation } from "./service";

function soumissionValide() {
  const data = new FormData();
  const values: Record<string, string[]> = {
    a0: ["participant"],
    a1: ["public"],
    a2: ["senegal"],
    a3: ["none"],
    a4: ["learn"],
    b1: ["4"],
    b2: ["4"],
    b3: ["4"],
    b4: ["4"],
    b5: ["4"],
    b6: ["4"],
    b7: ["4"],
    b8: ["4"],
    c4: ["4"],
    c5: ["4"],
    d1: ["several"],
    d2: ["yes"],
    d3: ["4"],
    d4: ["4"],
    e1: ["yes"],
    e2: [],
    e3: ["8"],
    e4: ["yes"],
    f1: ["4"],
  };
  for (const [key, answers] of Object.entries(values)) {
    answers.forEach((answer) => data.append(key, answer));
  }
  const parsed = lireReponsesFormulaire(data, { jours: [], panels: [] });
  if (!parsed.success) throw new Error("Fixture d'évaluation invalide.");
  return parsed.data;
}

describe("enregistrerEvaluation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.create.mockResolvedValue({});
    mocks.rateLimit.mockResolvedValue({ allowed: true, retryAfterSeconds: 3600 });
  });

  it("stocke les réponses pour l'édition sans enregistrer l'adresse IP", async () => {
    await enregistrerEvaluation({
      editionId: "edition-2026",
      langue: "fr",
      ip: "192.0.2.1",
      soumission: soumissionValide(),
    });

    expect(mocks.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        editionId: "edition-2026",
        locale: "fr",
        name: null,
        email: null,
        answers: expect.objectContaining({ a0: ["participant"], c4: "4" }),
      }),
    });
    expect(mocks.create.mock.calls[0]?.[0].data).not.toHaveProperty("ip");
    expect(mocks.rateLimit).toHaveBeenCalledWith(
      expect.stringMatching(/^evaluation:edition-2026:[a-f0-9]{64}$/),
      30,
      60,
    );
  });

  it("refuse un envoi lorsqu'il dépasse la limite et ne stocke rien", async () => {
    mocks.rateLimit.mockResolvedValue({ allowed: false, retryAfterSeconds: 120 });

    const result = await enregistrerEvaluation({
      editionId: "edition-2026",
      langue: "en",
      ip: "192.0.2.1",
      soumission: soumissionValide(),
    });

    expect(result).toEqual({ status: "LIMITE", retryAfterSeconds: 120 });
    expect(mocks.create).not.toHaveBeenCalled();
  });
});
