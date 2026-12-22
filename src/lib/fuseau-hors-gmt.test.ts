import { describe, expect, it, vi } from "vitest";

/*
 * Les règles qui comparent l'horloge au programme, rejouées dans une
 * installation à New York (UTC-5 en novembre). Le fuseau est lu au chargement
 * de `lib/fuseau.ts` : il est posé avant tout import.
 */
vi.hoisted(() => {
  process.env.NEXT_PUBLIC_FUSEAU_HORAIRE = "America/New_York";
});

import { FUSEAU } from "./fuseau";
import { etatDirect, etatInscriptions } from "@/modules/settings/regles";
import { inscriptionsSchema } from "@/modules/settings/schema";
import { bornesDuJour } from "@/modules/badges/filtre";
import { jourDe } from "@/modules/direct/audience";

const inscriptions = inscriptionsSchema.parse({ ouvertureLe: "2026-11-23" });

describe("installation hors de GMT (New York)", () => {
  it("lit le fuseau de la construction", () => {
    expect(FUSEAU).toBe("America/New_York");
  });

  it("ouvre le guichet au jour local, pas au jour UTC", () => {
    // 22 novembre, 21 h à New York : déjà le 23 en UTC, pas encore sur place.
    expect(etatInscriptions(inscriptions, new Date("2026-11-23T02:00:00Z")).ouvertes).toBe(false);
    // 23 novembre, 9 h à New York.
    expect(etatInscriptions(inscriptions, new Date("2026-11-23T14:00:00Z")).ouvertes).toBe(true);
  });

  it("met à l'antenne la session de 10 h à 10 h, heure de New York", () => {
    const creneaux = [
      { titre: "Ouverture", debut: "2026-11-23T10:00:00.000Z", fin: "2026-11-23T11:00:00.000Z" },
    ];
    // 10:30 UTC = 5 h 30 sur place : la session n'a pas commencé.
    expect(etatDirect("auto", 0, creneaux, new Date("2026-11-23T10:30:00Z")).antenne).toBe(false);
    // 15:30 UTC = 10 h 30 sur place.
    expect(etatDirect("auto", 0, creneaux, new Date("2026-11-23T15:30:00Z")).antenne).toBe(true);
  });

  it("range un battement de 23 h dans sa journée et filtre les jours sur place", () => {
    // 23 h le 23 à New York = 04:00 UTC le 24.
    expect(jourDe(new Date("2026-11-24T04:00:00Z")).toISOString()).toBe("2026-11-23T00:00:00.000Z");
    expect(bornesDuJour("2026-11-23")).toEqual({
      gte: new Date("2026-11-23T05:00:00.000Z"),
      lt: new Date("2026-11-24T05:00:00.000Z"),
    });
  });
});
