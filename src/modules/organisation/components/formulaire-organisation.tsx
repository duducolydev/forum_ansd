"use client";

import { useActionState } from "react";
import { Save } from "lucide-react";
import { Bouton } from "@/components/ui/bouton";
import { PAYS } from "@/lib/pays";
import { CHAMP, Champ, Panneau, Retour } from "@/modules/settings/components/champs";
import { enregistrerOrganisationAction, type EtatAction } from "../actions";
import type { IdentiteOrganisation } from "../schema";

const etatInitial: EtatAction = {};

const PAYS_TRIES = [...PAYS].sort((a, b) => a.fr.localeCompare(b.fr, "fr"));

type Cle = keyof IdentiteOrganisation;

function Texte({
  cle,
  label,
  valeurs,
  aide,
  requis,
}: {
  cle: Cle;
  label: string;
  valeurs: IdentiteOrganisation;
  aide?: string;
  requis?: boolean;
}) {
  const id = `organisation-${cle}`;
  return (
    <Champ id={id} label={label} aide={aide}>
      <input id={id} name={cle} required={requis} defaultValue={valeurs[cle]} className={CHAMP} />
    </Champ>
  );
}

/**
 * Identité de l'organisation (22 décembre 2026) : ce qui désigne la structure
 * qui porte le Forum, sur toutes ses éditions.
 */
export function FormulaireOrganisation({ valeurs }: { valeurs: IdentiteOrganisation }) {
  const [etat, action, enCours] = useActionState(enregistrerOrganisationAction, etatInitial);

  return (
    <Panneau
      titre="Organisation"
      description="La structure qui porte le Forum. Ces réglages valent pour toutes les éditions : nom et sigle dans les titres des pages et les courriels, phrase du pied de page, pays hôte des statistiques et des numéros de téléphone."
    >
      <form action={action} className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
        <Texte cle="nomFr" label="Nom complet" valeurs={valeurs} requis />
        <Texte
          cle="sigle"
          label="Sigle"
          valeurs={valeurs}
          requis
          aide="Ajouté au titre des onglets : « Forum… — ANSD »."
        />
        <Texte cle="nomEn" label="Nom en anglais" valeurs={valeurs} />
        <Texte cle="nomPt" label="Nom en portugais" valeurs={valeurs} />

        <Texte cle="initiativeFr" label="Mention du pied de page" valeurs={valeurs} />
        <Texte cle="initiativeEn" label="Mention en anglais" valeurs={valeurs} />
        <Texte cle="initiativePt" label="Mention en portugais" valeurs={valeurs} />

        <Champ
          id="organisation-paysHote"
          label="Pays hôte"
          aide="Indicatif proposé pour les téléphones, pays proposé au comptoir, « au pays / hors pays » du tableau de bord."
        >
          <select
            id="organisation-paysHote"
            name="paysHote"
            defaultValue={valeurs.paysHote}
            className={CHAMP}
          >
            {PAYS_TRIES.map((pays) => (
              <option key={pays.code} value={pays.code}>
                {pays.fr}
              </option>
            ))}
          </select>
        </Champ>

        <Champ
          id="organisation-couleurDocuments"
          label="Couleur des titres des documents"
          aide="Feuilles d'émargement : titres et filets."
        >
          <input
            id="organisation-couleurDocuments"
            name="couleurDocuments"
            type="color"
            defaultValue={valeurs.couleurDocuments}
            className="border-border h-10 w-20 rounded-lg border"
          />
        </Champ>
        <Champ
          id="organisation-couleurDocumentsAccent"
          label="Couleur d'accent des documents"
          aide="Feuilles d'émargement : rappels et numéros."
        >
          <input
            id="organisation-couleurDocumentsAccent"
            name="couleurDocumentsAccent"
            type="color"
            defaultValue={valeurs.couleurDocumentsAccent}
            className="border-border h-10 w-20 rounded-lg border"
          />
        </Champ>

        <Texte
          cle="logoSecondaireAltFr"
          label="Description du logo secondaire"
          valeurs={valeurs}
          aide="Lue par les lecteurs d'écran à la place du logo."
        />
        <Texte cle="logoSecondaireAltEn" label="Description en anglais" valeurs={valeurs} />
        <Texte cle="logoSecondaireAltPt" label="Description en portugais" valeurs={valeurs} />

        <div className="md:col-span-2">
          <Bouton ton="principal" icone={Save} type="submit" disabled={enCours}>
            {enCours ? "Enregistrement…" : "Enregistrer"}
          </Bouton>
          <Retour etat={etat} />
        </div>
      </form>
    </Panneau>
  );
}
