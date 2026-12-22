import { describe, expect, it } from "vitest";
import { EVALUATION_REPORT_COLUMNS, ligneEvaluation } from "./export";

const reponse = (answers: Record<string, unknown>) => ({
  createdAt: new Date("2026-12-10T12:00:00.000Z"),
  locale: "pt",
  name: null,
  email: null,
  answers: answers as never,
});

describe("export des évaluations", () => {
  it("aplatit les réponses conditionnelles et traduit les choix stables", () => {
    const row = ligneEvaluation(
      reponse({
        a0: ["participant", "speaker"],
        a3: ["jour:2026-11-23", "session:p1", "session:p3"],
        c4: "5",
        h5: "yes",
      }),
      new Map([
        ["session:p1", "Panel 1 — Recensements"],
        ["session:p3", "Panel 3 — Qualité"],
      ]),
    );

    expect(row).toHaveLength(EVALUATION_REPORT_COLUMNS.length);
    expect(row[0]).toBe("2026-12-10T12:00:00.000Z");
    expect(row[2]).toBe("Participant | Intervenant / panéliste");
    expect(row[6]).toBe("Lundi 23 novembre | Panel 1 — Recensements | Panel 3 — Qualité");
    expect(row[20]).toBe("5");
    expect(row[47]).toBe("Oui");
  });

  it("garde lisibles les réponses reçues avant le 22 décembre 2026", () => {
    const row = ligneEvaluation(reponse({ a3: ["day1", "panel1", "panel3"] }));

    expect(row[6]).toBe("Lundi 23 novembre | Panel 1 | Panel 3");
  });

  it("montre la valeur brute d'une session inconnue plutôt qu'une case vide", () => {
    const row = ligneEvaluation(reponse({ c3: ["session:disparue"] }));

    expect(row[19]).toBe("session:disparue");
  });

  it("nomme le pays hôte des réglages de l'organisation pour la réponse A2", () => {
    const colonne = EVALUATION_REPORT_COLUMNS.indexOf(
      EVALUATION_REPORT_COLUMNS.find((titre) => /pays/i.test(titre)) ?? "",
    );
    expect(colonne).toBeGreaterThan(1);
    expect(ligneEvaluation(reponse({ a2: "senegal" }))[colonne]).toBe("Sénégal");
    expect(ligneEvaluation(reponse({ a2: "senegal" }), new Map(), "Mali")[colonne]).toBe("Mali");
    expect(ligneEvaluation(reponse({ a2: "africa" }), new Map(), "Mali")[colonne]).toBe(
      "Autre pays d’Afrique",
    );
  });
});
