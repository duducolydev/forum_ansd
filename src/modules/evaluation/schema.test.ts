import { describe, expect, it } from "vitest";
import { basculerA3, lireReponsesFormulaire } from "./schema";

function reponsesBase(): FormData {
  const data = new FormData();
  for (const [field, value] of Object.entries({
    a0: ["participant"],
    a1: ["public"],
    a2: ["senegal"],
    a3: ["none"],
    a4: ["learn"],
    b1: ["5"],
    b2: ["5"],
    b3: ["5"],
    b4: ["5"],
    b5: ["5"],
    b6: ["5"],
    b7: ["5"],
    b8: ["5"],
    c4: ["4"],
    c5: ["4"],
    d1: ["several"],
    d2: ["yes"],
    d3: ["4"],
    d4: ["4"],
    e1: ["yes"],
    e2: [],
    e3: ["9"],
    e4: ["yes"],
    f1: ["5"],
  })) {
    for (const answer of value) data.append(field, answer);
  }
  return data;
}

describe("questionnaire d'évaluation", () => {
  it("accepte les sections communes et omet les questions de panel quand aucun panel n'a été suivi", () => {
    const parsed = lireReponsesFormulaire(reponsesBase());

    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(parsed.data.answers).not.toHaveProperty("c1");
    expect(parsed.data.answers).not.toHaveProperty("c3");
    expect(parsed.data.answers).toMatchObject({ c4: "4", c5: "4" });
    expect(parsed.data.name).toBeNull();
    expect(parsed.data.email).toBeNull();
  });

  it("exige les évaluations des panels quand un panel a été suivi", () => {
    const data = reponsesBase();
    data.set("a3", "day1");
    data.append("a3", "panel1");

    expect(lireReponsesFormulaire(data).success).toBe(false);
  });

  it("limite les sessions appréciées aux panels suivis", () => {
    const data = reponsesBase();
    data.set("a3", "day1");
    data.append("a3", "panel1");
    data.set("c1", "4");
    data.set("c2", "4");
    data.set("c3", "panel1");
    data.set("c6", "balanced");
    data.set("c7", "4");

    expect(lireReponsesFormulaire(data).success).toBe(true);

    data.set("c3", "panel2");
    expect(lireReponsesFormulaire(data).success).toBe(false);
  });

  it("traite l'attente principale comme un choix unique et exige la précision pour « Autre »", () => {
    const data = reponsesBase();
    data.set("a4", "other");

    expect(lireReponsesFormulaire(data).success).toBe(false);

    data.set("a4Other", "Autre attente");
    const parsed = lireReponsesFormulaire(data);

    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(parsed.data.answers).toMatchObject({ a4: "other", a4Other: "Autre attente" });
  });

  it("valide les sections conditionnelles et retire celles qui ne s'appliquent pas", () => {
    const data = reponsesBase();
    data.set("a0", "participant");
    data.append("a0", "exhibitor");
    data.set("g1", "4");
    data.set("g2", "4");
    data.set("g3", "4");
    data.set("g4", "one_to_five");
    data.set("g5", "yes");
    data.set("g6", "yes");

    const parsed = lireReponsesFormulaire(data);

    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(parsed.data.answers).toMatchObject({ g1: "4", g6: "yes" });
    expect(parsed.data.answers).not.toHaveProperty("h1");
  });

  it("n'exige pas les notes d'hôtel si le participant international a organisé son séjour", () => {
    const data = reponsesBase();
    data.set("a2", "africa");
    data.set("i1", "self");
    data.set("i2", "4");
    data.set("i3", "4");
    data.set("i4", "4");
    data.set("i7", "4");
    data.set("i8", "4");

    const parsed = lireReponsesFormulaire(data);

    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(parsed.data.answers).not.toHaveProperty("i5");
    expect(parsed.data.answers).not.toHaveProperty("i9");
  });

  it("retire du stockage les réponses propres aux sections non concernées", () => {
    const data = reponsesBase();
    data.set("g1", "5");
    data.set("i5", "1");

    const parsed = lireReponsesFormulaire(data);

    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(parsed.data.answers).not.toHaveProperty("g1");
    expect(parsed.data.answers).not.toHaveProperty("i5");
  });

  it("permet de déclarer les jours fréquentés sans panel, mais refuse le choix contradictoire", () => {
    const data = reponsesBase();
    data.set("a3", "day1");
    expect(lireReponsesFormulaire(data).success).toBe(true);

    data.append("a3", "none");
    expect(lireReponsesFormulaire(data).success).toBe(true);

    data.append("a3", "panel1");

    expect(lireReponsesFormulaire(data).success).toBe(false);
  });

  it("refuse un panel dont le jour n'est pas coché", () => {
    const data = reponsesBase();
    for (const [champ, valeur] of [
      ["c1", "4"],
      ["c2", "4"],
      ["c6", "balanced"],
      ["c7", "4"],
    ]) {
      data.set(champ, valeur);
    }
    data.set("a3", "day1");
    data.append("a3", "panel7");

    expect(lireReponsesFormulaire(data).success).toBe(false);

    data.append("a3", "day3");
    expect(lireReponsesFormulaire(data).success).toBe(true);
  });

  it("retire les panels d'un jour décoché, et tient « aucun panel » à l'écart des panels", () => {
    const selection = ["day1", "panel1", "day3", "panel7", "panel8"];

    expect(basculerA3(selection, "day3")).toEqual(["day1", "panel1"]);
    expect(basculerA3(selection, "panel8")).toEqual(["day1", "panel1", "day3", "panel7"]);
    expect(basculerA3(selection, "none")).toEqual(["day1", "day3", "none"]);
    expect(basculerA3(["day2", "none"], "panel4")).toEqual(["day2", "panel4"]);
    expect(basculerA3(["day2"], "day1")).toEqual(["day2", "day1"]);
  });

  it("ne demande l'interprétation qu'aux répondants non francophones", () => {
    const francais = reponsesBase();
    francais.delete("b8");
    const parsed = lireReponsesFormulaire(francais);
    expect(parsed.success).toBe(true);

    francais.set("b8", "3");
    const note = lireReponsesFormulaire(francais);
    expect(note.success).toBe(true);
    if (!note.success) return;
    expect(note.data.answers).not.toHaveProperty("b8");
    expect(note.data.answers).not.toHaveProperty("langue");

    const anglais = reponsesBase();
    anglais.set("locale", "en");
    anglais.delete("b8");
    expect(lireReponsesFormulaire(anglais).success).toBe(false);

    anglais.set("b8", "4");
    const retenue = lireReponsesFormulaire(anglais);
    expect(retenue.success).toBe(true);
    if (!retenue.success) return;
    expect(retenue.data.answers).toMatchObject({ b8: "4" });
  });
});
