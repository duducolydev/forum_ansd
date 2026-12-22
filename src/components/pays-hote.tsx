"use client";

import { createContext, useContext, type ReactNode } from "react";

/**
 * Pays hôte de l'organisation (code ISO), pour les champs des formulaires
 * (22 décembre 2026) : indicatif proposé au téléphone, pays proposé au
 * comptoir. Posé une fois par le gabarit racine, lu là où il sert, sans le
 * faire passer de composant en composant.
 *
 * Le Sénégal hors de tout fournisseur : c'était la valeur écrite en dur.
 */
const ContextePaysHote = createContext("SN");

export function FournisseurPaysHote({ code, children }: { code: string; children: ReactNode }) {
  return <ContextePaysHote.Provider value={code}>{children}</ContextePaysHote.Provider>;
}

export function usePaysHote(): string {
  return useContext(ContextePaysHote);
}
