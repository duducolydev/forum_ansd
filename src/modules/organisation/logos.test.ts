import { describe, expect, it } from "vitest";
import {
  altLogoSecondaire,
  initiativeOrganisation,
  LOGO_PRINCIPAL_LIVRE,
  LOGO_SECONDAIRE_COURRIEL_LIVRE,
  LOGO_SECONDAIRE_LIVRE,
  logoPrincipal,
  logoSecondaire,
  logoSecondaireCourriel,
  nomOrganisation,
  paysHote,
} from "./logos";
import { identiteOrganisationSchema, ORGANISATION_PAR_DEFAUT, organisationSchema } from "./schema";
import { lireOrganisation } from "./service";

describe("réglages de l'organisation par défaut", () => {
  it("reprennent ce que le code écrivait pour l'ANSD", () => {
    const organisation = ORGANISATION_PAR_DEFAUT;
    expect(organisation.sigle).toBe("ANSD");
    expect(organisation.paysHote).toBe("SN");
    expect(nomOrganisation(organisation, "fr")).toBe(
      "Agence nationale de la Statistique et de la Démographie",
    );
    expect(initiativeOrganisation(organisation, "en")).toBe("An ANSD initiative");
    expect(altLogoSecondaire(organisation, "pt")).toBe(
      "ANSD, 20 anos ao serviço da estatística pública e do desenvolvimento",
    );
    expect(paysHote(organisation)).toEqual({ fr: "Sénégal", en: "Senegal", pt: "Senegal" });
  });

  it("gardent les logos livrés tant que rien n'est déposé", () => {
    expect(logoPrincipal(ORGANISATION_PAR_DEFAUT)).toEqual(LOGO_PRINCIPAL_LIVRE);
    expect(logoSecondaire(ORGANISATION_PAR_DEFAUT)).toEqual(LOGO_SECONDAIRE_LIVRE);
    expect(logoSecondaireCourriel(ORGANISATION_PAR_DEFAUT)).toEqual(LOGO_SECONDAIRE_COURRIEL_LIVRE);
  });

  it("complètent un document ancien champ par champ", () => {
    const organisation = lireOrganisation({ sigle: "INS" });
    expect(organisation.sigle).toBe("INS");
    expect(organisation.couleurDocuments).toBe("#082c4e");
  });

  it("repartent des valeurs par défaut sur un document illisible", () => {
    expect(lireOrganisation({ couleurDocuments: 12 })).toEqual(ORGANISATION_PAR_DEFAUT);
    expect(lireOrganisation(null)).toEqual(ORGANISATION_PAR_DEFAUT);
  });
});

describe("logos déposés", () => {
  it("passent par la route de l'organisation, versionnée par l'empreinte du fichier", () => {
    const organisation = organisationSchema.parse({
      logo: { chemin: "organisation/logo-principal-a1b2c3d4e5f6.png", largeur: 400, hauteur: 200 },
      logoSecondaire: {
        chemin: "organisation/logo-secondaire-0f0f0f0f0f0f.png",
        largeur: 300,
        hauteur: 300,
      },
    });
    expect(logoPrincipal(organisation)).toEqual({
      src: "/api/v1/organisation/logo/principal?v=a1b2c3d4e5f6",
      largeur: 400,
      hauteur: 200,
    });
    expect(logoSecondaire(organisation).src).toBe(
      "/api/v1/organisation/logo/secondaire?v=0f0f0f0f0f0f",
    );
    // Le courriel prend le même fichier : un PNG, que toutes les messageries affichent.
    expect(logoSecondaireCourriel(organisation).src).toBe(logoSecondaire(organisation).src);
  });
});

describe("identité saisie", () => {
  it("refuse une couleur qui n'est pas #rrggbb et un pays inconnu", () => {
    expect(identiteOrganisationSchema.safeParse({ couleurDocuments: "red" }).success).toBe(false);
    expect(identiteOrganisationSchema.safeParse({ paysHote: "ZZ" }).success).toBe(false);
  });

  it("met le code pays en majuscules et exige un sigle", () => {
    expect(identiteOrganisationSchema.parse({ paysHote: "ml" }).paysHote).toBe("ML");
    expect(identiteOrganisationSchema.safeParse({ sigle: " " }).success).toBe(false);
  });

  it("donne le nom du pays hôte dans les trois langues", () => {
    expect(paysHote(organisationSchema.parse({ paysHote: "CI" })).fr).toBe("Côte d'Ivoire");
  });
});
