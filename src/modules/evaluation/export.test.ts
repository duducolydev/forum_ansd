import { describe, expect, it } from "vitest";
import { EVALUATION_REPORT_COLUMNS, ligneEvaluation } from "./export";

describe("export des évaluations", () => {
  it("aplatit les réponses conditionnelles et traduit les choix stables", () => {
    const row = ligneEvaluation({
      createdAt: new Date("2026-12-10T12:00:00.000Z"),
      locale: "pt",
      name: null,
      email: null,
      answers: {
        a0: ["participant", "speaker"],
        a3: ["panel1", "panel3"],
        c4: "5",
        h5: "yes",
      },
    });

    expect(row).toHaveLength(EVALUATION_REPORT_COLUMNS.length);
    expect(row[0]).toBe("2026-12-10T12:00:00.000Z");
    expect(row[2]).toBe("Participant | Intervenant / panéliste");
    expect(row[6]).toBe("Panel 1 | Panel 3");
    expect(row[20]).toBe("5");
    expect(row[47]).toBe("Oui");
  });
});
