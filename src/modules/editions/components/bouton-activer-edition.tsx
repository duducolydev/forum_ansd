"use client";

import { useActionState } from "react";
import { Power } from "lucide-react";
import { BoutonEnvoiConfirme } from "@/components/ui/bouton-confirme";
import { Retour } from "@/modules/settings/components/champs";
import { activerEditionAction, type EtatAction } from "../actions";

const etatInitial: EtatAction = {};

/**
 * Bascule du site vers une édition.
 *
 * Confirmation en rouge : le geste se défait, mais il change d'un coup tout ce
 * que voient le public, l'équipe et les agents d'accueil. Le scanner, en
 * particulier, ne reconnaît plus que les badges de l'édition active.
 */
export function BoutonActiverEdition({
  id,
  code,
  codeActive,
}: {
  id: string;
  code: string;
  codeActive: string | null;
}) {
  const [etat, action, enCours] = useActionState(activerEditionAction, etatInitial);

  return (
    <form action={action}>
      <input type="hidden" name="id" value={id} />
      <BoutonEnvoiConfirme
        ton="secondaire"
        taille="petit"
        icone={Power}
        disabled={enCours}
        confirmation={{
          titre: `Rendre ${code} active ?`,
          texte: `Le site public, le BackOffice et le scanner passeront sur ${code}${
            codeActive ? ` et cesseront de montrer ${codeActive}` : ""
          } : participants, badges, programme et contenus. ${
            codeActive ? `${codeActive} reste en base et pourra être réactivée.` : ""
          }`,
          confirmer: `Rendre ${code} active`,
          annuler: "Annuler",
          ton: "danger",
        }}
      >
        {enCours ? "Bascule…" : "Rendre active"}
      </BoutonEnvoiConfirme>
      <Retour etat={etat} />
    </form>
  );
}
