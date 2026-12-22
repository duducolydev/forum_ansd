import { describe, expect, it } from "vitest";
import { parametresSchema } from "@/modules/settings/schema";
import { parametresPourNouvelleEdition } from "./parametres";

const source = parametresSchema.parse({
  inscriptions: {
    active: true,
    validationComite: true,
    ouvertureLe: "2026-10-05",
    fermetureLe: "2026-11-20",
    jauges: { "2026-11-23": 900, "2026-11-24": 600 },
    messageFermeFr: "Complet.",
  },
  theme: { primaire: "#123456", police: "ibm-plex" },
  piedDePage: { organisation: "Agence", reseaux: [{ reseau: "x", url: "https://x.com/a" }] },
  langues: { portugais: false },
  direct: {
    actif: true,
    video: { fournisseur: "youtube", identifiant: "abc123" },
    margeMinutes: 15,
    messages: [{ fr: "Pause", en: "Break", pt: "Pausa" }],
  },
  // Clé héritée du premier seed, que rien ne lit.
  featureFlags: { ancien: true },
});

describe("réglages repris par une nouvelle édition (21 décembre 2026)", () => {
  const repris = parametresPourNouvelleEdition(source);

  it("vide ce qui dépend des dates de l'édition reprise", () => {
    expect(repris.inscriptions.ouvertureLe).toBe("");
    expect(repris.inscriptions.fermetureLe).toBe("");
    expect(repris.inscriptions.jauges).toEqual({});
  });

  it("coupe le direct et oublie son flux", () => {
    expect(repris.direct.actif).toBe(false);
    expect(repris.direct.video).toBeNull();
  });

  it("garde l'apparence, le pied de page, les langues et les habitudes du comité", () => {
    expect(repris.theme).toEqual(source.theme);
    expect(repris.piedDePage).toEqual(source.piedDePage);
    expect(repris.langues).toEqual({ portugais: false });
    expect(repris.inscriptions.validationComite).toBe(true);
    expect(repris.inscriptions.messageFermeFr).toBe("Complet.");
    expect(repris.direct.margeMinutes).toBe(15);
    expect(repris.direct.messages).toEqual([{ fr: "Pause", en: "Break", pt: "Pausa" }]);
  });

  it("laisse les clés héritées derrière elle", () => {
    expect(repris).not.toHaveProperty("featureFlags");
  });

  it("reste un document de réglages valide", () => {
    expect(parametresSchema.parse(repris)).toEqual(repris);
  });

  it("ne partage aucun objet avec la source", () => {
    repris.piedDePage.reseaux[0]!.url = "https://autre.example";
    repris.direct.messages[0]!.fr = "Autre";
    expect(source.piedDePage.reseaux[0]!.url).toBe("https://x.com/a");
    expect(source.direct.messages[0]!.fr).toBe("Pause");
  });
});
