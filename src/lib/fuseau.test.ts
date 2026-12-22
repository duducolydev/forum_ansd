import { describe, expect, it } from "vitest";
import {
  bornesJourLocal,
  decalageMinutes,
  depuisHeureLocale,
  FUSEAU,
  fuseauValide,
  jourLocal,
  versHeureLocale,
} from "./fuseau";

describe("fuseau de l'installation", () => {
  it("vaut Dakar par défaut, où toutes les conversions sont neutres", () => {
    expect(FUSEAU).toBe("Africa/Dakar");
    const instant = new Date("2026-11-23T10:15:00.000Z");
    expect(decalageMinutes(instant)).toBe(0);
    expect(versHeureLocale(instant)).toEqual(instant);
    expect(depuisHeureLocale(instant)).toEqual(instant);
    expect(jourLocal(new Date("2026-11-23T23:59:00.000Z"))).toBe("2026-11-23");
    expect(bornesJourLocal("2026-11-23")).toEqual({
      debut: new Date("2026-11-23T00:00:00.000Z"),
      fin: new Date("2026-11-24T00:00:00.000Z"),
    });
  });

  it("reconnaît un fuseau inconnu", () => {
    expect(fuseauValide("Europe/Paris")).toBe(true);
    expect(fuseauValide("Mars/Olympus")).toBe(false);
  });
});

describe("hors de GMT", () => {
  it("convertit dans les deux sens, heure d'été comprise", () => {
    // Paris : UTC+1 l'hiver, UTC+2 l'été.
    expect(decalageMinutes(new Date("2026-01-15T12:00:00Z"), "Europe/Paris")).toBe(60);
    expect(decalageMinutes(new Date("2026-07-15T12:00:00Z"), "Europe/Paris")).toBe(120);
    const dixHeures = new Date("2026-07-15T10:00:00.000Z");
    expect(depuisHeureLocale(dixHeures, "Europe/Paris").toISOString()).toBe(
      "2026-07-15T08:00:00.000Z",
    );
    expect(versHeureLocale(new Date("2026-07-15T08:00:00Z"), "Europe/Paris")).toEqual(dixHeures);
  });

  it("range un instant dans le bon jour local", () => {
    // 23 h 30 à New York le 23 novembre = 04:30 UTC le 24.
    expect(jourLocal(new Date("2026-11-24T04:30:00Z"), "America/New_York")).toBe("2026-11-23");
    // Nairobi (UTC+3) : le jour commence la veille à 21:00 UTC.
    expect(bornesJourLocal("2026-11-23", "Africa/Nairobi")).toEqual({
      debut: new Date("2026-11-22T21:00:00.000Z"),
      fin: new Date("2026-11-23T21:00:00.000Z"),
    });
  });

  it("garde des écarts d'une demi-heure", () => {
    expect(decalageMinutes(new Date("2026-11-23T12:00:00Z"), "Asia/Kolkata")).toBe(330);
  });
});
