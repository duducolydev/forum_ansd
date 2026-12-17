import { z } from "zod";
import { LANGUES, lireLangue } from "@/lib/langue";

const score = z.enum(["1", "2", "3", "4", "5"]);
const scoreOptionnelle = score.optional();
const texteOptionnel = (maximum: number) =>
  z
    .string()
    .trim()
    .max(maximum)
    .optional()
    .transform((value) => value || undefined);
const emailOptionnel = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
  z.email().max(190).optional(),
);
const panels = [
  "panel1",
  "panel2",
  "panel3",
  "panel4",
  "panel5",
  "panel6",
  "panel7",
  "panel8",
  "panel9",
] as const;
const jours = ["day1", "day2", "day3"] as const;

/**
 * Le jour de chaque panel (17 décembre 2026).
 *
 * A3 mêle jours et panels dans une même question : sans ce lien, on pouvait
 * déclarer n'être venu que le lundi et cocher un panel du mercredi. Le
 * formulaire n'affiche donc que les panels des jours cochés, et le schéma
 * refuse un panel dont le jour ne l'est pas.
 */
const JOUR_DU_PANEL: Record<(typeof panels)[number], (typeof jours)[number]> = {
  panel1: "day1",
  panel2: "day1",
  panel3: "day1",
  panel4: "day2",
  panel5: "day2",
  panel6: "day2",
  panel7: "day3",
  panel8: "day3",
  panel9: "day3",
};

/** Le jour d'un panel, `undefined` pour tout autre choix de A3. */
export function jourDuPanel(valeur: string): string | undefined {
  return (JOUR_DU_PANEL as Record<string, string>)[valeur];
}

/**
 * A3 après un clic sur `valeur` : décocher un jour retire ses panels, « aucun
 * panel » retire les panels, et un panel retire « aucun panel ». Pure, pour
 * être partagée par le formulaire et vérifiée sans navigateur.
 */
export function basculerA3(selection: readonly string[], valeur: string): string[] {
  if (selection.includes(valeur)) {
    const reste = selection.filter((element) => element !== valeur);
    return valeur.startsWith("day")
      ? reste.filter((element) => jourDuPanel(element) !== valeur)
      : reste;
  }
  if (valeur === "none")
    return [...selection.filter((element) => element.startsWith("day")), "none"];
  if (valeur.startsWith("panel"))
    return [...selection.filter((element) => element !== "none"), valeur];
  return [...selection, valeur];
}

const answersSchema = z
  .object({
    a0: z.array(z.enum(["participant", "speaker", "exhibitor"])).min(1),
    a1: z.enum([
      "public",
      "international",
      "diplomatic",
      "business",
      "university",
      "technical",
      "civil",
      "media",
      "other",
    ]),
    a1Other: texteOptionnel(200),
    a2: z.enum(["senegal", "africa", "outside"]),
    a3: z.array(z.enum([...jours, ...panels, "none"])).min(1),
    a4: z.enum(["learn", "present", "peers", "partners", "other"]),
    a4Other: texteOptionnel(200),
    b1: score,
    b2: score,
    b3: score,
    b4: score,
    b5: score,
    b6: score,
    b7: score,
    // Interprétation : seuls les non-francophones la notent — voir plus bas.
    b8: scoreOptionnelle,
    c1: scoreOptionnelle,
    c2: scoreOptionnelle,
    c3: z.array(z.enum(panels)).max(3).optional(),
    c4: scoreOptionnelle,
    c5: scoreOptionnelle,
    c6: z.enum(["too_many", "balanced", "too_few"]).optional(),
    c7: scoreOptionnelle,
    d1: z.enum(["several", "one_or_two", "no"]),
    d2: z.enum(["yes", "maybe", "no"]),
    d3: score,
    d4: score,
    e1: z.enum(["yes", "no"]),
    e2: z.array(z.enum(["synthesis", "presentations", "webinars", "training", "network", "other"])),
    e2Other: texteOptionnel(200),
    e3: z.enum(["0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10"]),
    e4: z.enum(["yes", "maybe", "no"]),
    f1: score,
    f2: texteOptionnel(2000),
    f3Name: texteOptionnel(120),
    f3Email: emailOptionnel,
    g1: scoreOptionnelle,
    g2: scoreOptionnelle,
    g3: scoreOptionnelle,
    g4: z.enum(["none", "one_to_five", "six_to_ten", "more_than_ten"]).optional(),
    g5: z.enum(["yes", "maybe", "no"]).optional(),
    g6: z.enum(["yes", "maybe", "no"]).optional(),
    h1: scoreOptionnelle,
    h2: scoreOptionnelle,
    h3: scoreOptionnelle,
    h4: scoreOptionnelle,
    h5: z.enum(["yes", "no"]).optional(),
    i1: z.enum(["committee", "self"]).optional(),
    i2: scoreOptionnelle,
    i3: scoreOptionnelle,
    i4: scoreOptionnelle,
    i5: scoreOptionnelle,
    i6: scoreOptionnelle,
    i7: scoreOptionnelle,
    i8: scoreOptionnelle,
    i9: z.enum(["too_far", "acceptable", "ideal"]).optional(),
    /** Langue du formulaire, lue dans le champ caché `locale`. Pas une réponse. */
    langue: z.enum(LANGUES),
  })
  .superRefine((answers, context) => {
    const demander = (actif: boolean, noms: string[], valeurs: unknown[]) => {
      if (!actif) return;
      valeurs.forEach((value, index) => {
        if (value === undefined || value === "") {
          context.addIssue({
            code: "custom",
            path: [noms[index]],
            message: "Réponse requise.",
          });
        }
      });
    };

    if (answers.a3.includes("none") && answers.a3.some((value) => value.startsWith("panel"))) {
      context.addIssue({
        code: "custom",
        path: ["a3"],
        message: "« Aucun panel » ne peut pas être combiné avec un panel suivi.",
      });
    }

    const joursCoches = new Set<string>(answers.a3.filter((value) => value.startsWith("day")));
    const panelHorsJour = answers.a3.some((value) => {
      const jour = jourDuPanel(value);
      return jour !== undefined && !joursCoches.has(jour);
    });
    if (panelHorsJour) {
      context.addIssue({
        code: "custom",
        path: ["a3"],
        message: "Un panel suivi doit appartenir à un jour coché.",
      });
    }

    // Interprétation (17 décembre 2026) : la question ne concerne que les
    // participants non francophones. Faute de question sur la langue de
    // travail, c'est la langue dans laquelle le formulaire est rempli qui en
    // tient lieu.
    demander(answers.langue !== "fr", ["b8"], [answers.b8]);

    demander(answers.a1 === "other", ["a1Other"], [answers.a1Other]);
    demander(answers.a4 === "other", ["a4Other"], [answers.a4Other]);
    demander(answers.e2.includes("other"), ["e2Other"], [answers.e2Other]);

    const aSuiviUnPanel = answers.a3.some((value) => value.startsWith("panel"));
    const panelsSuivis = new Set(answers.a3.filter((value) => value.startsWith("panel")));
    const panelsAppreciesNonSuivis = (answers.c3 ?? []).filter((panel) => !panelsSuivis.has(panel));
    if (panelsAppreciesNonSuivis.length > 0) {
      context.addIssue({
        code: "custom",
        path: ["c3"],
        message: "Une session appréciée doit faire partie des panels suivis.",
      });
    }
    demander(
      aSuiviUnPanel,
      ["c1", "c2", "c6", "c7"],
      [answers.c1, answers.c2, answers.c6, answers.c7],
    );
    demander(true, ["c4", "c5"], [answers.c4, answers.c5]);

    const exposant = answers.a0.includes("exhibitor");
    demander(
      exposant,
      ["g1", "g2", "g3", "g4", "g5", "g6"],
      [answers.g1, answers.g2, answers.g3, answers.g4, answers.g5, answers.g6],
    );

    const intervenant = answers.a0.includes("speaker");
    demander(
      intervenant,
      ["h1", "h2", "h3", "h4", "h5"],
      [answers.h1, answers.h2, answers.h3, answers.h4, answers.h5],
    );

    const international = answers.a2 !== "senegal";
    demander(
      international,
      ["i1", "i2", "i3", "i4", "i7", "i8"],
      [answers.i1, answers.i2, answers.i3, answers.i4, answers.i7, answers.i8],
    );
    demander(answers.i1 === "committee", ["i5", "i6", "i9"], [answers.i5, answers.i6, answers.i9]);
  })
  .transform((submitted) => {
    const answers = { ...submitted };

    if (!answers.a0.includes("exhibitor")) {
      delete answers.g1;
      delete answers.g2;
      delete answers.g3;
      delete answers.g4;
      delete answers.g5;
      delete answers.g6;
    }
    if (!answers.a0.includes("speaker")) {
      delete answers.h1;
      delete answers.h2;
      delete answers.h3;
      delete answers.h4;
      delete answers.h5;
    }
    if (!answers.a3.some((value) => value.startsWith("panel"))) {
      delete answers.c1;
      delete answers.c2;
      delete answers.c3;
      delete answers.c6;
      delete answers.c7;
    }
    if (answers.a2 === "senegal") {
      delete answers.i1;
      delete answers.i2;
      delete answers.i3;
      delete answers.i4;
      delete answers.i5;
      delete answers.i6;
      delete answers.i7;
      delete answers.i8;
      delete answers.i9;
    } else if (answers.i1 === "self") {
      delete answers.i5;
      delete answers.i6;
      delete answers.i9;
    }
    if (answers.langue === "fr") delete answers.b8;
    if (answers.a1 !== "other") delete answers.a1Other;
    if (answers.a4 !== "other") delete answers.a4Other;
    if (!answers.e2.includes("other")) delete answers.e2Other;

    const { f3Name, f3Email, langue: _langue, ...reponses } = answers;
    return {
      answers: reponses,
      name: f3Name ?? null,
      email: f3Email ?? null,
    };
  });

const CHAMPS_MULTIPLES = ["a0", "a3", "c3", "e2"] as const;
const CHAMPS_TEXTE = ["a1Other", "a4Other", "e2Other", "f2", "f3Name", "f3Email"] as const;
const CHAMPS_UNIQUES = [
  "a1",
  "a2",
  "a4",
  "b1",
  "b2",
  "b3",
  "b4",
  "b5",
  "b6",
  "b7",
  "b8",
  "c1",
  "c2",
  "c4",
  "c5",
  "c6",
  "c7",
  "d1",
  "d2",
  "d3",
  "d4",
  "e1",
  "e3",
  "e4",
  "f1",
  "g1",
  "g2",
  "g3",
  "g4",
  "g5",
  "g6",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "i1",
  "i2",
  "i3",
  "i4",
  "i5",
  "i6",
  "i7",
  "i8",
  "i9",
] as const;

export function lireReponsesFormulaire(formData: FormData) {
  const raw: Record<string, unknown> = {};
  for (const field of CHAMPS_MULTIPLES) raw[field] = formData.getAll(field).map(String);
  for (const field of CHAMPS_UNIQUES) {
    const value = formData.get(field);
    if (value !== null) raw[field] = String(value);
  }
  for (const field of CHAMPS_TEXTE) {
    const value = formData.get(field);
    if (value !== null) raw[field] = String(value);
  }
  raw.langue = lireLangue(formData.get("locale"));
  return answersSchema.safeParse(raw);
}

export type EvaluationSubmission = z.output<typeof answersSchema>;
