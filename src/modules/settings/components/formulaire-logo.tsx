"use client";

import { useActionState, useRef, useState, useTransition, type ChangeEvent } from "react";
import { useRouter } from "next/navigation";
import { ImageUp, X } from "lucide-react";
import { Bouton } from "@/components/ui/bouton";
import { auClicConfirme } from "@/components/ui/confirmer";
import { ZoneDepot } from "@/components/ui/zone-depot";
import { reduirePourEnvoi, tailleLisible } from "@/lib/redimensionner-image";
import type { ImageLogo } from "../logo";
import { retirerLogoEditionAction, televerserLogoEditionAction, type EtatAction } from "../actions";
import { Panneau, Retour } from "./champs";

const etatInitial: EtatAction = {};

type ActionLogo = (etat: EtatAction, formData: FormData) => Promise<EtatAction>;

/** Logo de l'édition (22 décembre 2026). */
export function FormulaireLogo({
  logo,
  depose,
  limiteOctets,
}: {
  logo: ImageLogo;
  depose: boolean;
  limiteOctets: number;
}) {
  return (
    <FormulaireLogoDepose
      titre="Logo de l'édition"
      description="Paraît sur le site, dans le BackOffice, sur les badges, les feuilles d'émargement, les newsletters et les courriels. PNG à fond transparent, 1 Mo au plus après réduction. Sans logo déposé, le logo livré avec le portail reste en place."
      mentionDepose="Logo déposé pour cette édition."
      confirmationRetrait="Le logo livré avec le portail reprendra sa place partout. Les badges déjà générés gardent le logo retiré."
      logo={logo}
      depose={depose}
      limiteOctets={limiteOctets}
      televerser={televerserLogoEditionAction}
      retirer={retirerLogoEditionAction}
    />
  );
}

/**
 * Dépôt d'un logo PNG : celui de l'édition, ou ceux de l'organisation
 * (`/admin/parametres/organisation`).
 *
 * Le fichier part **dès qu'il est choisi**, comme le logo d'un sponsor : choisir
 * un fichier est l'intention de l'envoyer. Il est d'abord réduit dans le
 * navigateur (1 600 px au plus, `reduirePourEnvoi`), parce qu'il est copié dans
 * chaque badge. Un fichier qui reste au-dessus d'1 Mo est refusé ici, devant
 * l'agent, avant tout envoi.
 */
export function FormulaireLogoDepose({
  titre,
  description,
  mentionDepose,
  confirmationRetrait,
  logo,
  depose,
  limiteOctets,
  televerser,
  retirer,
}: {
  titre: string;
  description: string;
  mentionDepose: string;
  confirmationRetrait: string;
  televerser: ActionLogo;
  retirer: () => Promise<EtatAction>;
  /** Logo en place : le logo déposé, ou celui livré avec le portail. */
  logo: ImageLogo;
  depose: boolean;
  limiteOctets: number;
}) {
  const [etat, action, envoiEnCours] = useActionState(televerser, etatInitial);
  const [refus, setRefus] = useState<string | null>(null);
  const [reduction, setReduction] = useState(false);
  const [retrait, setRetrait] = useState<EtatAction>({});
  const [retraitEnCours, startTransition] = useTransition();
  const formulaire = useRef<HTMLFormElement>(null);
  const router = useRouter();

  async function auChoix(evenement: ChangeEvent<HTMLInputElement>) {
    const champ = evenement.currentTarget;
    const fichier = champ.files?.[0];
    setRefus(null);
    if (!fichier) return;

    if (fichier.type !== "image/png") {
      setRefus(
        "Le logo doit être un PNG : c'est le seul format que toutes les messageries affichent.",
      );
      champ.value = "";
      return;
    }

    setReduction(true);
    try {
      const resultat = await reduirePourEnvoi(fichier, limiteOctets);
      if (!resultat || resultat.fichier.type !== "image/png") {
        setRefus(
          `Logo trop lourd même après réduction (${tailleLisible(fichier.size)}). Enregistrez-le en PNG plus léger.`,
        );
        champ.value = "";
        return;
      }
      if (resultat.reduite) {
        const transfert = new DataTransfer();
        transfert.items.add(resultat.fichier);
        champ.files = transfert.files;
      }
    } finally {
      setReduction(false);
    }
    formulaire.current?.requestSubmit();
  }

  const enCours = envoiEnCours || reduction;

  return (
    <Panneau titre={titre} description={description}>
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element -- servi par une route contrôlée, hors optimiseur */}
          <img
            src={logo.src}
            alt="Logo en place"
            className="border-border bg-bg max-h-20 rounded-lg border object-contain p-2"
          />
          <span className="text-text-3 text-xs">
            {depose ? mentionDepose : "Logo livré avec le portail."}
          </span>
        </div>

        <form ref={formulaire} action={action} className="flex flex-col gap-2">
          <ZoneDepot
            name="logo"
            libelle="Fichier du logo"
            icone={ImageUp}
            accept="image/png"
            disabled={enCours}
            aide="PNG — réduit à 1 600 px avant l'envoi"
            onChange={auChoix}
          />
        </form>
        {enCours && <p className="text-text-3 text-sm">Envoi…</p>}
        {refus && <p className="text-danger-text text-sm">{refus}</p>}
        <Retour etat={etat} />

        {depose && (
          <div>
            <Bouton
              ton="danger"
              taille="petit"
              icone={X}
              type="button"
              disabled={retraitEnCours}
              onClick={auClicConfirme(
                {
                  titre: `Retirer le ${titre.charAt(0).toLowerCase()}${titre.slice(1)} ?`,
                  texte: confirmationRetrait,
                  confirmer: "Retirer le logo",
                  ton: "danger",
                },
                () =>
                  startTransition(async () => {
                    const resultat = await retirer();
                    setRetrait(resultat);
                    if (!resultat.erreur) router.refresh();
                  }),
              )}
            >
              {retraitEnCours ? "Retrait…" : "Retirer le logo"}
            </Bouton>
            <Retour etat={retrait} />
          </div>
        )}
      </div>
    </Panneau>
  );
}
