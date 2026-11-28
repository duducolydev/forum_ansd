"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { OctagonX } from "lucide-react";
import { Bouton } from "@/components/ui/bouton";
import { auClicConfirme } from "@/components/ui/confirmer";
import { arreterEnvoiAction } from "../actions";

/**
 * Arrêt de l'envoi d'une newsletter (28 novembre 2026) : les messages encore
 * en file, prévus plus tard ou reportés après un refus du fournisseur, sont
 * abandonnés sans être envoyés.
 */
export function ArretEnvoi({ id, restants }: { id: string; restants: number }) {
  const router = useRouter();
  const [message, setMessage] = useState<{ texte: string; erreur: boolean } | null>(null);
  const [enCours, startTransition] = useTransition();

  return (
    <div className="flex flex-col gap-2">
      <div>
        <Bouton
          ton="danger"
          icone={OctagonX}
          disabled={enCours}
          onClick={auClicConfirme(
            {
              titre: "Arrêter l'envoi ?",
              texte: `Les ${restants} message(s) encore en file ne partiront pas. Ce qui est déjà parti l'est. Vous pourrez relancer ensuite, vers les mêmes ou d'autres destinataires.`,
              confirmer: "Arrêter l'envoi",
              ton: "danger",
            },
            () =>
              startTransition(async () => {
                const resultat = await arreterEnvoiAction(id).catch(() => ({
                  erreur: "Le serveur n'a pas répondu.",
                  avis: undefined,
                }));
                setMessage(
                  resultat.erreur
                    ? { texte: resultat.erreur, erreur: true }
                    : { texte: resultat.avis ?? "Envoi arrêté.", erreur: false },
                );
                router.refresh();
              }),
          )}
        >
          {enCours ? "Arrêt…" : "Arrêter l'envoi"}
        </Bouton>
      </div>
      {message && (
        <p
          role="status"
          className={`text-sm ${message.erreur ? "text-danger-text" : "text-accent-text"}`}
        >
          {message.texte}
        </p>
      )}
    </div>
  );
}
