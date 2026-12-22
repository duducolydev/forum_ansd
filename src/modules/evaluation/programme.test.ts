import { describe, expect, it } from "vitest";
import { construireProgramme, jourDuPanel } from "./programme";

const edition = {
  startDate: new Date("2026-11-23T00:00:00.000Z"),
  endDate: new Date("2026-11-25T00:00:00.000Z"),
};

describe("programme du questionnaire (22 décembre 2026)", () => {
  it("propose les jours de l'édition, libellés dans les trois langues", () => {
    const { jours } = construireProgramme(edition, []);

    expect(jours.map((jour) => jour.value)).toEqual([
      "jour:2026-11-23",
      "jour:2026-11-24",
      "jour:2026-11-25",
    ]);
    expect(jours[0]?.label).toEqual({
      fr: "Lundi 23 novembre",
      en: "Monday 23 November",
      pt: "Segunda-feira, 23 de novembro",
    });
  });

  it("range chaque panel sous son jour, avec ses intitulés et leurs replis", () => {
    const programme = construireProgramme(edition, [
      {
        id: "a",
        day: new Date("2026-11-24T00:00:00.000Z"),
        titleFr: "Panel 4 — Données démographiques",
        titleEn: "Panel 4 — Demographic data",
        titlePt: null,
      },
    ]);

    expect(programme.panels).toEqual([
      {
        value: "session:a",
        jour: "jour:2026-11-24",
        label: {
          fr: "Panel 4 — Données démographiques",
          en: "Panel 4 — Demographic data",
          pt: "Panel 4 — Demographic data",
        },
      },
    ]);
    expect(jourDuPanel(programme, "session:a")).toBe("jour:2026-11-24");
    expect(jourDuPanel(programme, "jour:2026-11-24")).toBeUndefined();
  });

  it("écarte un panel placé hors des dates de l'édition", () => {
    const { panels } = construireProgramme(edition, [
      {
        id: "hors",
        day: new Date("2026-11-26T00:00:00.000Z"),
        titleFr: "Panel égaré",
        titleEn: "Stray panel",
        titlePt: null,
      },
    ]);

    expect(panels).toEqual([]);
  });
});
