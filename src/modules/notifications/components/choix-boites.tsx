"use client";

import { FUSEAU } from "@/lib/fuseau";
import type { ReactNode } from "react";
import type { BoiteEnvoi } from "@/lib/mail";

/**
 * Choix des boîtes d'envoi (25 novembre 2026 ; partagé le 16 décembre).
 *
 * Écrit pour la publication d'une newsletter, repris tel quel par l'envoi
 * groupé du BackOffice : ce sont les mêmes comptes, les mêmes quotas et les
 * mêmes pièges — une boîte repliée sur le compte d'une autre, un compte mis en
 * pause par son fournisseur. Les deux écrans doivent les montrer de la même
 * façon, sinon l'un des deux finira par mentir.
 *
 * Ce qui reste propre à chaque écran est passé en paramètre : la phrase
 * d'explication, et le mot qui nomme l'envoi dans « jusqu'à N par jour
 * pour … ». La sélection par défaut aussi — une newsletter prend d'office les
 * boîtes à compte propre, un envoi groupé n'en prend aucune et laisse le
 * modèle décider.
 */

/** Une boîte telle que l'écran la propose : son quota, et ce qu'elle a déjà servi. */
export interface BoiteProposee {
  boite: BoiteEnvoi;
  libelle: string;
  sert: string;
  adresse: string;
  quota: number;
  plafond: number;
  dejaUtilise: number;
  /** Boîte repliée sur le compte d'une autre : sa capacité n'est pas en plus. */
  partageAvec: BoiteEnvoi | null;
  /** Compte bloqué par son fournisseur : heure de reprise (ISO). */
  pauseJusqua: string | null;
}

const heureCourte = new Intl.DateTimeFormat("fr-FR", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: FUSEAU,
});

export function ChoixBoites({
  boites,
  choix,
  onChange,
  aide,
  pour,
  legende = "Boîtes d'envoi",
}: {
  boites: BoiteProposee[];
  choix: BoiteEnvoi[];
  onChange: (boite: BoiteEnvoi, coche: boolean) => void;
  /** Phrase d'explication, propre à l'écran. */
  aide: ReactNode;
  /** Nomme l'envoi dans « jusqu'à N par jour pour … ». */
  pour: string;
  legende?: ReactNode;
}) {
  const libelles = Object.fromEntries(boites.map((b) => [b.boite, b.libelle]));

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="text-heading mb-1 text-sm font-semibold">{legende}</legend>
      <span className="text-text-3 text-xs">{aide}</span>
      <div className="flex flex-col gap-2">
        {boites.map((boite) => (
          <label key={boite.boite} className="text-text-2 flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              name="boites"
              value={boite.boite}
              className="mt-0.5 size-4"
              checked={choix.includes(boite.boite)}
              onChange={(evenement) => onChange(boite.boite, evenement.target.checked)}
            />
            <span>
              <strong className="text-heading">{boite.libelle}</strong> — {boite.adresse}
              <span className="text-text-3 block text-xs">
                {boite.dejaUtilise} / {boite.quota} envois sur 24 h · jusqu&apos;à {boite.plafond}{" "}
                par jour pour {pour} · sert aussi : {boite.sert}
                {boite.partageAvec &&
                  ` · même compte que « ${libelles[boite.partageAvec]} » : pas de capacité en plus`}
              </span>
              {boite.pauseJusqua && (
                <span className="text-danger-text block text-xs font-semibold">
                  Bloquée par le fournisseur jusqu&apos;à{" "}
                  {heureCourte.format(new Date(boite.pauseJusqua))} : ses messages attendront la
                  reprise.
                </span>
              )}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
