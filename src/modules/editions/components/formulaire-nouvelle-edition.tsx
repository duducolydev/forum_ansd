"use client";

import { useActionState } from "react";
import { CopyPlus } from "lucide-react";
import { BoutonEnvoiConfirme } from "@/components/ui/bouton-confirme";
import { CHAMP, Champ, Panneau, Retour } from "@/modules/settings/components/champs";
import { creerEditionAction, type EtatAction } from "../actions";

const etatInitial: EtatAction = {};

export interface EditionReprenable {
  id: string;
  code: string;
  title: string;
  isActive: boolean;
}

/**
 * Création d'une édition (21 décembre 2026).
 *
 * On saisit l'identité de la nouvelle édition et on choisit l'édition dont on
 * reprend la configuration. La nouvelle naît **inactive** : le site n'en
 * change pas tant qu'on ne l'a pas rendue active, dans la liste au-dessus.
 */
export function FormulaireNouvelleEdition({ editions }: { editions: EditionReprenable[] }) {
  const [etat, action, enCours] = useActionState(creerEditionAction, etatInitial);
  const parDefaut = editions.find((edition) => edition.isActive) ?? editions[0];

  return (
    <Panneau
      titre="Nouvelle édition"
      description="Reprend la configuration d'une édition existante : réglages, catégories, zones et points de contrôle, salles, modèles de courriel, contenus, sections, niveaux de sponsors et contacts pratiques. Les sponsors et les hôtels sont repris dépubliés. Rien de ce qui concerne des personnes n'est repris : ni participants, ni badges, ni programme, ni actualités."
    >
      <form action={action} className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
        <Champ id="nouvelle-source" label="Reprendre la configuration de">
          <select
            id="nouvelle-source"
            name="sourceId"
            required
            defaultValue={parDefaut?.id}
            className={CHAMP}
          >
            {editions.map((edition) => (
              <option key={edition.id} value={edition.id}>
                {edition.code} — {edition.title}
                {edition.isActive ? " (active)" : ""}
              </option>
            ))}
          </select>
        </Champ>
        <Champ
          id="nouvelle-code"
          label="Code"
          aide="Unique, en majuscules. Il préfixe les références des cartes anonymes."
        >
          <input
            id="nouvelle-code"
            name="code"
            required
            placeholder="FID-2027"
            pattern="[A-Za-z0-9][A-Za-z0-9\-]{2,29}"
            className={`${CHAMP} uppercase`}
          />
        </Champ>
        <Champ id="nouvelle-title" label="Titre de l'édition">
          <input id="nouvelle-title" name="title" required className={CHAMP} />
        </Champ>
        <Champ id="nouvelle-title-en" label="Titre en anglais">
          <input id="nouvelle-title-en" name="titleEn" className={CHAMP} />
        </Champ>
        <Champ id="nouvelle-title-pt" label="Titre en portugais (repli EN si vide)">
          <input id="nouvelle-title-pt" name="titlePt" className={CHAMP} />
        </Champ>
        <Champ id="nouvelle-theme" label="Thème de l'édition">
          <input id="nouvelle-theme" name="theme" className={CHAMP} />
        </Champ>
        <Champ id="nouvelle-theme-en" label="Thème en anglais">
          <input id="nouvelle-theme-en" name="themeEn" className={CHAMP} />
        </Champ>
        <Champ id="nouvelle-theme-pt" label="Thème en portugais (repli EN si vide)">
          <input id="nouvelle-theme-pt" name="themePt" className={CHAMP} />
        </Champ>
        <Champ id="nouvelle-start" label="Premier jour">
          <input id="nouvelle-start" name="startDate" type="date" required className={CHAMP} />
        </Champ>
        <Champ id="nouvelle-end" label="Dernier jour">
          <input id="nouvelle-end" name="endDate" type="date" required className={CHAMP} />
        </Champ>
        <Champ id="nouvelle-venue" label="Lieu">
          <input id="nouvelle-venue" name="venue" required className={CHAMP} />
        </Champ>
        <Champ id="nouvelle-city" label="Ville">
          <input id="nouvelle-city" name="city" required className={CHAMP} />
        </Champ>

        <div className="md:col-span-2">
          <BoutonEnvoiConfirme
            ton="principal"
            icone={CopyPlus}
            disabled={enCours}
            confirmation={{
              titre: "Créer cette édition ?",
              texte:
                "Elle sera créée inactive, avec la configuration de l'édition choisie. Le site ne change pas tant que vous ne la rendez pas active.",
              confirmer: "Créer l'édition",
              annuler: "Annuler",
              ton: "neutre",
            }}
          >
            {enCours ? "Création…" : "Créer l'édition"}
          </BoutonEnvoiConfirme>
          <Retour etat={etat} />
        </div>
      </form>
    </Panneau>
  );
}
