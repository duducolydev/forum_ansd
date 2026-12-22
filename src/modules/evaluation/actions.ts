"use server";

import { headers } from "next/headers";
import { adresseClient } from "@/lib/adresse-client";
import { lireLangue, selon } from "@/lib/langue";
import { getActiveEdition } from "@/lib/edition";
import { lireReponsesFormulaire } from "./schema";
import { enregistrerEvaluation, programmeEvaluation } from "./service";

export interface EtatEvaluation {
  envoye?: boolean;
  erreur?: string;
}

export async function envoyerEvaluationAction(
  _etat: EtatEvaluation,
  formData: FormData,
): Promise<EtatEvaluation> {
  const langue = lireLangue(formData.get("locale"));

  // Champ invisible réservé aux robots ; ne rien enregistrer et ne pas leur
  // révéler la détection.
  if (String(formData.get("site_web") ?? "")) return { envoye: true };

  const edition = await getActiveEdition();
  const analyse = lireReponsesFormulaire(formData, await programmeEvaluation(edition));
  if (!analyse.success) {
    return {
      erreur: selon(langue, {
        fr: "Vérifiez les réponses obligatoires et les choix conditionnels.",
        en: "Please check the required answers and conditional sections.",
        pt: "Verifique as respostas obrigatórias e as secções condicionais.",
      }),
    };
  }

  const resultat = await enregistrerEvaluation({
    editionId: edition.id,
    langue,
    ip: adresseClient(await headers()),
    soumission: analyse.data,
  });

  if (resultat.status === "LIMITE") {
    const minutes = Math.max(1, Math.ceil(resultat.retryAfterSeconds / 60));
    return {
      erreur: selon(langue, {
        fr: `Trop de réponses depuis cette adresse. Réessayez dans ${minutes} minute(s).`,
        en: `Too many responses from this address. Please retry in ${minutes} minute(s).`,
        pt: `Demasiadas respostas deste endereço. Tente novamente dentro de ${minutes} minuto(s).`,
      }),
    };
  }

  return { envoye: true };
}
