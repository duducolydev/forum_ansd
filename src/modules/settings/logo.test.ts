import { describe, expect, it } from "vitest";
import {
  dimensionsPng,
  LOGO_COURRIEL_LIVRE,
  LOGO_SITE_LIVRE,
  logoCourriel,
  logoSite,
} from "./logo";

/** En-tête PNG minimal : signature, puis bloc IHDR avec largeur et hauteur. */
function enTetePng(largeur: number, hauteur: number): Buffer {
  const octets = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(octets, 0);
  octets.writeUInt32BE(13, 8);
  octets.write("IHDR", 12, "ascii");
  octets.writeUInt32BE(largeur, 16);
  octets.writeUInt32BE(hauteur, 20);
  return octets;
}

describe("logo de l'édition (22 décembre 2026)", () => {
  it("lit les dimensions d'un PNG dans son en-tête", () => {
    expect(dimensionsPng(enTetePng(1200, 530))).toEqual({ largeur: 1200, hauteur: 530 });
  });

  it("ne reconnaît pas comme PNG ce qui n'en est pas un", () => {
    expect(dimensionsPng(Buffer.from("RIFF0000WEBPVP8 extra bytes here"))).toBeNull();
    expect(dimensionsPng(enTetePng(0, 10))).toBeNull();
    expect(dimensionsPng(Buffer.alloc(4))).toBeNull();
  });

  it("garde les logos livrés tant que rien n'est déposé", () => {
    const vide = { chemin: "", largeur: 0, hauteur: 0 };
    expect(logoSite(vide)).toEqual(LOGO_SITE_LIVRE);
    expect(logoCourriel(vide)).toEqual(LOGO_COURRIEL_LIVRE);
  });

  it("sert le logo déposé à une adresse versionnée par son fichier", () => {
    const depose = { chemin: "editions/e1/logo-a1b2c3d4e5f6.png", largeur: 1200, hauteur: 530 };
    const attendu = { src: "/api/v1/edition/logo?v=a1b2c3d4e5f6", largeur: 1200, hauteur: 530 };
    expect(logoSite(depose)).toEqual(attendu);
    expect(logoCourriel(depose)).toEqual(attendu);
  });
});
