"use client";

import { FUSEAU } from "@/lib/fuseau";
import type { Lot } from "../repartition";

/**
 * Plan d'un envoi en nombre : quelle boîte part quand, et avec combien de
 * messages (25 novembre 2026 ; sorti du panneau des newsletters le 16 décembre).
 *
 * Deux écrans l'affichent désormais — la publication d'une newsletter et
 * l'envoi groupé du BackOffice —, et c'est la même table : un envoi étalé sur
 * plusieurs jours doit se lire avant d'être confirmé, quel que soit le bouton
 * qui le déclenche.
 */

const jourCourt = new Intl.DateTimeFormat("fr-FR", {
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: FUSEAU,
});

export function libelleJour(lot: Lot): string {
  const quand = jourCourt.format(new Date(lot.debut));
  return lot.jour === 0 ? `Dès maintenant (${quand})` : `Jour ${lot.jour + 1} — ${quand}`;
}

export function TablePlan({ lots, libelles }: { lots: Lot[]; libelles: Record<string, string> }) {
  if (lots.length === 0) return null;
  return (
    <div className="border-border overflow-x-auto rounded-lg border">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-border text-text-3 border-b text-left text-xs">
            <th className="px-3 py-2 font-semibold">Départ</th>
            <th className="px-3 py-2 font-semibold">Boîte</th>
            <th className="px-3 py-2 font-semibold">Adresse</th>
            <th className="px-3 py-2 text-right font-semibold">Messages</th>
          </tr>
        </thead>
        <tbody>
          {lots.map((lot) => (
            <tr key={`${lot.jour}-${lot.cle}`} className="border-border border-b last:border-0">
              <td className="px-3 py-2">{libelleJour(lot)}</td>
              <td className="px-3 py-2">{libelles[lot.boite] ?? lot.boite}</td>
              <td className="text-text-2 px-3 py-2">{lot.adresse}</td>
              <td className="px-3 py-2 text-right tabular-nums">{lot.nombre}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
