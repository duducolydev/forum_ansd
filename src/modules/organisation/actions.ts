"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { can } from "@/lib/rbac";
import * as service from "./service";
import { identiteOrganisationSchema, type VarianteLogo } from "./schema";

export interface EtatAction {
  erreur?: string;
  avis?: string;
}

/** `settings.write`, comme les autres paramètres : réservé au SUPER_ADMIN. */
async function exigerParametreur() {
  const session = await auth();
  if (!session?.user) throw new Error("Non authentifié.");
  if (!can(session, "settings.write")) throw new Error("Permission refusée.");
  return { userId: session.user.id };
}

function messageErreur(erreur: unknown): string {
  if (erreur && typeof erreur === "object" && "issues" in erreur) {
    const issues = (erreur as { issues: { message: string }[] }).issues;
    if (issues?.[0]) return issues[0].message;
  }
  return erreur instanceof Error ? erreur.message : "Une erreur est survenue.";
}

/** L'organisation paraît sur toutes les pages : en-tête, pied de page, titres. */
function rafraichirTout(): void {
  revalidatePath("/", "layout");
}

function lireVariante(valeur: unknown): VarianteLogo {
  if (valeur === "principal" || valeur === "secondaire") return valeur;
  throw new Error("Logo inconnu.");
}

export async function enregistrerOrganisationAction(
  _etat: EtatAction,
  formData: FormData,
): Promise<EtatAction> {
  try {
    const acteur = await exigerParametreur();
    const texte = (cle: string) => formData.get(cle) ?? undefined;
    const valeurs = identiteOrganisationSchema.parse({
      nomFr: texte("nomFr"),
      nomEn: texte("nomEn"),
      nomPt: texte("nomPt"),
      sigle: texte("sigle"),
      initiativeFr: texte("initiativeFr"),
      initiativeEn: texte("initiativeEn"),
      initiativePt: texte("initiativePt"),
      paysHote: texte("paysHote"),
      couleurDocuments: texte("couleurDocuments"),
      couleurDocumentsAccent: texte("couleurDocumentsAccent"),
      logoSecondaireAltFr: texte("logoSecondaireAltFr"),
      logoSecondaireAltEn: texte("logoSecondaireAltEn"),
      logoSecondaireAltPt: texte("logoSecondaireAltPt"),
    });
    await service.enregistrerIdentiteOrganisation(valeurs, acteur);
  } catch (erreur) {
    return { erreur: messageErreur(erreur) };
  }
  rafraichirTout();
  return { avis: "Organisation enregistrée." };
}

/** Liée à sa variante par `.bind` dans la page. */
export async function televerserLogoOrganisationAction(
  variante: VarianteLogo,
  _etat: EtatAction,
  formData: FormData,
): Promise<EtatAction> {
  try {
    const acteur = await exigerParametreur();
    const fichier = formData.get("logo");
    if (!(fichier instanceof File) || fichier.size === 0) return { erreur: "Aucun fichier reçu." };
    await service.enregistrerLogoOrganisation(
      lireVariante(variante),
      Buffer.from(await fichier.arrayBuffer()),
      acteur,
    );
  } catch (erreur) {
    return { erreur: messageErreur(erreur) };
  }
  rafraichirTout();
  return { avis: "Logo enregistré." };
}

export async function retirerLogoOrganisationAction(variante: VarianteLogo): Promise<EtatAction> {
  try {
    const acteur = await exigerParametreur();
    await service.retirerLogoOrganisation(lireVariante(variante), acteur);
  } catch (erreur) {
    return { erreur: messageErreur(erreur) };
  }
  rafraichirTout();
  return { avis: "Logo retiré : le logo livré avec le portail est de retour." };
}
