"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { auth } from "@/auth";
import { can } from "@/lib/rbac";
import { ETIQUETTE_PARAMETRES } from "@/modules/settings/service";
import { ETIQUETTE_CONTENU } from "@/modules/content/service";
import { nouvelleEditionSchema } from "./schema";
import * as service from "./service";

export interface EtatAction {
  erreur?: string;
  avis?: string;
}

/** `editions.manage` : le §12 ne l'accorde qu'au SUPER_ADMIN. */
async function exigerGestionnaireEditions() {
  const session = await auth();
  if (!session?.user) throw new Error("Non authentifié.");
  if (!can(session, "editions.manage")) throw new Error("Permission refusée.");
  return { userId: session.user.id };
}

function messageErreur(erreur: unknown): string {
  if (erreur && typeof erreur === "object" && "issues" in erreur) {
    const issues = (erreur as { issues: { message: string }[] }).issues;
    if (issues?.[0]) return issues[0].message;
  }
  return erreur instanceof Error ? erreur.message : "Une erreur est survenue.";
}

function texte(formData: FormData, champ: string): string {
  const valeur = formData.get(champ);
  return typeof valeur === "string" ? valeur : "";
}

export async function creerEditionAction(
  _etat: EtatAction,
  formData: FormData,
): Promise<EtatAction> {
  let code: string;
  try {
    const acteur = await exigerGestionnaireEditions();
    const valeurs = nouvelleEditionSchema.parse({
      code: texte(formData, "code"),
      sourceId: texte(formData, "sourceId"),
      identite: {
        title: texte(formData, "title"),
        titleEn: texte(formData, "titleEn"),
        titlePt: texte(formData, "titlePt"),
        theme: texte(formData, "theme"),
        themeEn: texte(formData, "themeEn"),
        themePt: texte(formData, "themePt"),
        startDate: texte(formData, "startDate"),
        endDate: texte(formData, "endDate"),
        venue: texte(formData, "venue"),
        city: texte(formData, "city"),
      },
    });
    code = valeurs.code;
    await service.creerEditionDepuis(valeurs, acteur);
  } catch (erreur) {
    return { erreur: messageErreur(erreur) };
  }

  revalidatePath("/admin/parametres/editions");
  return {
    avis: `Édition ${code} créée, inactive. Vérifiez-la, puis rendez-la active pour mettre le site à ses dates.`,
  };
}

export async function activerEditionAction(
  _etat: EtatAction,
  formData: FormData,
): Promise<EtatAction> {
  try {
    const acteur = await exigerGestionnaireEditions();
    await service.activerEdition(texte(formData, "id"), acteur);
  } catch (erreur) {
    return { erreur: messageErreur(erreur) };
  }

  /*
   * Tout le site dépend de l'édition active : réglages et contenus en cache
   * (60 s) comme pages rendues. Sans cette purge, le site public montrerait
   * encore l'ancienne édition pendant une minute, et le gabarit son thème.
   */
  revalidateTag(ETIQUETTE_PARAMETRES);
  revalidateTag(ETIQUETTE_CONTENU);
  revalidatePath("/", "layout");
  return { avis: "Édition activée. Le site public, le BackOffice et le scanner la suivent." };
}
