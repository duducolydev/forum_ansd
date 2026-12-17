"use client";

import { useActionState, useState } from "react";
import { sendBulkAction, type NotificationActionState } from "../actions";
import { Eye, Send } from "lucide-react";
import { Bouton } from "@/components/ui/bouton";
import type { BoiteEnvoi } from "@/lib/mail";
import { TablePlan } from "./table-plan";
import { ChoixBoites, type BoiteProposee } from "./choix-boites";

const initialState: NotificationActionState = {};

interface Props {
  templates: { key: string; subjectFr: string | null }[];
  categories: { id: string; labelFr: string }[];
  statuses: { value: string; label: string }[];
  countries: string[];
  /** Boîtes d'envoi proposées (16 décembre 2026), comme pour une newsletter. */
  boites: BoiteProposee[];
}

export function BulkSendForm({ templates, categories, statuses, countries, boites }: Props) {
  const [state, formAction, pending] = useActionState(sendBulkAction, initialState);

  /**
   * Champs **contrôlés**. En non contrôlé, le re-rendu qui suit la
   * prévisualisation vidait les `<select>` : le formulaire échouait alors la
   * validation HTML (`templateKey` est `required`) et « Confirmer » ne
   * déclenchait plus rien — silencieusement, `requestSubmit` n'émettant même
   * pas d'événement. Défaut constaté en pilotant un vrai navigateur.
   */
  const [filters, setFilters] = useState({
    templateKey: "",
    status: "",
    categoryId: "",
    country: "",
  });

  const [exclureDejaRecu, setExclureDejaRecu] = useState(false);

  /*
   * Aucune boîte cochée au départ : le modèle décide seul, comme avant le
   * 16 décembre 2026. C'est le bon défaut — un envoi groupé de badges doit
   * sortir par le compte des badges sans qu'on ait à y penser. Les cocher sert
   * au cas inverse : un envoi plus gros que ce qu'une seule boîte peut porter.
   */
  const [choixBoites, setChoixBoites] = useState<BoiteEnvoi[]>([]);
  const libelles = Object.fromEntries(boites.map((b) => [b.boite, b.libelle]));

  function set(name: keyof typeof filters) {
    return (value: string) => setFilters((current) => ({ ...current, [name]: value }));
  }

  function basculerBoite(boite: BoiteEnvoi, coche: boolean) {
    setChoixBoites((avant) => (coche ? [...avant, boite] : avant.filter((b) => b !== boite)));
  }

  return (
    <div className="flex max-w-2xl flex-col gap-4">
      <form action={formAction} className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="templateKey" className="text-heading text-sm font-semibold">
            Modèle
          </label>
          <select
            id="templateKey"
            name="templateKey"
            required
            value={filters.templateKey}
            onChange={(event) => set("templateKey")(event.target.value)}
            className="border-border bg-surface text-text rounded-lg border px-3 py-2.5 text-sm"
          >
            <option value="">—</option>
            {templates.map((template) => (
              <option key={template.key} value={template.key}>
                {template.key} — {template.subjectFr}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
          <Select
            label="Statut"
            name="status"
            options={statuses}
            value={filters.status}
            onChange={set("status")}
          />
          <Select
            label="Catégorie"
            name="categoryId"
            options={categories.map((c) => ({ value: c.id, label: c.labelFr }))}
            value={filters.categoryId}
            onChange={set("categoryId")}
          />
          <Select
            label="Pays"
            name="country"
            options={countries.map((c) => ({ value: c, label: c }))}
            value={filters.country}
            onChange={set("country")}
          />
        </div>

        {/*
          Reprise d'une campagne interrompue (17 novembre 2026). Décoché par
          défaut : une relance délibérée vers les mêmes personnes reste
          légitime, et le code n'a pas à en décider à la place du comité.
        */}
        <label className="flex items-start gap-2.5 text-sm">
          <input
            type="checkbox"
            name="exclureDejaRecu"
            value="1"
            checked={exclureDejaRecu}
            onChange={(evenement) => setExclureDejaRecu(evenement.target.checked)}
            className="mt-0.5"
          />
          <span>
            <span className="text-heading font-medium">
              Ne pas renvoyer à ceux qui ont déjà reçu ce modèle
            </span>
            <span className="text-text-3 block text-xs">
              À cocher pour reprendre une campagne interrompue : les personnes déjà servies sont
              écartées du décompte et de l&apos;envoi.
            </span>
          </span>
        </label>

        <ChoixBoites
          legende={
            <>
              Boîtes d&apos;envoi <span className="text-text-3 font-normal">(facultatif)</span>
            </>
          }
          pour="un envoi groupé"
          aide={
            <>
              Aucune cochée : le message part par la boîte prévue pour son modèle. Cochez-en une ou
              plusieurs pour imposer le départ : les destinataires sont alors répartis entre elles,
              chacune dans la limite de son quota du jour, et le surplus part les jours suivants. 20
              % de chaque quota restent réservés aux autres courriels (connexions, badges,
              confirmations).
            </>
          }
          boites={boites}
          choix={choixBoites}
          onChange={basculerBoite}
        />

        <p className="text-text-3 text-sm">
          Chaque destinataire reçoit le message dans sa langue (`Participant.locale`). Les variables
          <code className="bg-bg-3 mx-1 rounded px-1 py-0.5 text-xs">prenom</code>,
          <code className="bg-bg-3 mx-1 rounded px-1 py-0.5 text-xs">nom</code>,
          <code className="bg-bg-3 mx-1 rounded px-1 py-0.5 text-xs">identifiant</code>,
          <code className="bg-bg-3 mx-1 rounded px-1 py-0.5 text-xs">lien_espace</code> et
          <code className="bg-bg-3 mx-1 rounded px-1 py-0.5 text-xs">lien_badge</code> sont
          renseignées automatiquement, ainsi que
          <code className="bg-bg-3 mx-1 rounded px-1 py-0.5 text-xs">programme</code> et
          <code className="bg-bg-3 mx-1 rounded px-1 py-0.5 text-xs">mes_panels</code>, calculées au
          moment de l&apos;envoi.
        </p>

        {state.error && <p className="text-danger-text text-sm">{state.error}</p>}
        {state.success && (
          <p className="bg-accent-soft text-accent-text rounded-lg px-3 py-2 text-sm">
            {state.success}
          </p>
        )}

        <Bouton
          ton="secondaire"
          icone={Eye}
          type="submit"
          disabled={pending}

          className="w-fit"
        >
          {pending ? "Calcul…" : "Prévisualiser la population"}
        </Bouton>
      </form>

      {state.preview && (
        <div className="border-border bg-surface flex flex-col gap-3 rounded-xl border p-5">
          <p className="text-heading font-semibold">
            {state.preview.total} destinataire(s) — modèle « {state.preview.templateKey} »
          </p>
          {state.preview.sample.length > 0 && (
            <ul className="text-text-2 flex flex-col gap-1 text-sm">
              {state.preview.sample.map((line) => (
                <li key={line}>{line}</li>
              ))}
              {state.preview.total > state.preview.sample.length && (
                <li className="text-text-3">
                  … et {state.preview.total - state.preview.sample.length} autre(s)
                </li>
              )}
            </ul>
          )}
          {state.preview.doublons.length > 0 && (
            <p className="text-warn-text text-xs">
              {state.preview.doublons.map((b) => libelles[b] ?? b).join(", ")} : même compte
              qu&apos;une autre boîte cochée, sans effet sur la capacité.
            </p>
          )}
          {state.preview.jours > 1 && (
            <p className="text-text-2 text-sm">
              Envoi étalé sur {state.preview.jours} jour(s), le temps que les quotas se libèrent.
            </p>
          )}
          <TablePlan lots={state.preview.lots} libelles={libelles} />

          {state.preview.erreur ? (
            <p className="text-danger-text text-sm">{state.preview.erreur}</p>
          ) : state.preview.total === 0 ? (
            <p className="text-warn-text text-sm">
              Aucun destinataire ne correspond : ajustez les filtres.
            </p>
          ) : (
            <ConfirmForm preview={state.preview} />
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Confirmation dans un **formulaire distinct**, qui rejoue le filtre exact
 * ayant produit le décompte affiché, transporté en champs cachés.
 *
 * Deux raisons. D'abord la robustesse : le formulaire de filtres est réinitialisé
 * par le re-rendu qui suit la prévisualisation, et comme `templateKey` y est
 * `required`, la confirmation échouait la validation HTML et ne déclenchait
 * plus rien — silencieusement. Ensuite la justesse : l'opérateur confirme la
 * population qu'il a vue, même s'il a modifié un filtre entre-temps.
 */
function ConfirmForm({ preview }: { preview: NonNullable<NotificationActionState["preview"]> }) {
  const [state, formAction, pending] = useActionState(sendBulkAction, initialState);

  if (state.success) {
    return (
      <p className="bg-accent-soft text-accent-text rounded-lg px-3 py-2 text-sm">
        {state.success}
      </p>
    );
  }

  return (
    <form action={formAction} className="flex flex-col gap-2">
      <input type="hidden" name="confirm" value="1" />
      <input type="hidden" name="templateKey" value={preview.templateKey} />
      <input type="hidden" name="status" value={preview.filter.status} />
      <input type="hidden" name="categoryId" value={preview.filter.categoryId} />
      <input type="hidden" name="country" value={preview.filter.country} />
      <input
        type="hidden"
        name="exclureDejaRecu"
        value={preview.filter.exclureDejaRecu ? "1" : ""}
      />
      {/* Les boîtes vues à l'aperçu, et elles seules : c'est ce plan-là qu'on confirme. */}
      {preview.boites.map((boite) => (
        <input key={boite} type="hidden" name="boites" value={boite} />
      ))}
      <Bouton
        ton="principal"
        icone={Send}
        type="submit"
        disabled={pending}

        className="w-fit"
      >
        {pending ? "Mise en file…" : `Confirmer l'envoi à ${preview.total} personne(s)`}
      </Bouton>
      {state.error && <p className="text-danger-text text-sm">{state.error}</p>}
    </form>
  );
}

function Select({
  label,
  name,
  options,
  value,
  onChange,
}: {
  label: string;
  name: string;
  options: { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={name} className="text-heading text-sm font-semibold">
        {label}
      </label>
      <select
        id={name}
        name={name}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="border-border bg-surface text-text rounded-lg border px-3 py-2.5 text-sm"
      >
        <option value="">Tous</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}
