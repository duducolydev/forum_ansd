import { FUSEAU_PROGRAMME } from "@/lib/fuseau";
import type { Prisma } from "@prisma/client";
import { PREFIXE_JOUR, PREFIXE_SESSION } from "./programme";

const REPONSES: [string, string][] = [
  ["a0", "A0 — Rôles"],
  ["a1", "A1 — Profil"],
  ["a1Other", "A1 — Autre profil"],
  ["a2", "A2 — Pays de travail"],
  ["a3", "A3 — Panels suivis"],
  ["a4", "A4 — Attentes"],
  ["a4Other", "A4 — Autre attente"],
  ["b1", "B1 — Information avant le Forum"],
  ["b2", "B2 — Inscription et accueil"],
  ["b3", "B3 — Lieu"],
  ["b4", "B4 — Horaires"],
  ["b5", "B5 — Qualité technique"],
  ["b6", "B6 — Restauration et pauses"],
  ["b7", "B7 — Orientation et équipe"],
  ["b8", "B8 — Interprétation"],
  ["c1", "C1 — Pertinence du thème"],
  ["c2", "C2 — Qualité des panels"],
  ["c3", "C3 — Sessions appréciées"],
  ["c4", "C4 — Espace d’exposition"],
  ["c5", "C5 — Partage d’expériences"],
  ["c6", "C6 — Équilibre présentations/discussions"],
  ["c7", "C7 — Diversité des intervenants"],
  ["d1", "D1 — Nouveaux contacts"],
  ["d2", "D2 — Opportunité de collaboration"],
  ["d3", "D3 — Rencontre décideurs et experts"],
  ["d4", "D4 — Place des jeunes, startups, chercheurs"],
  ["e1", "E1 — Application des acquis"],
  ["e2", "E2 — Suites souhaitées"],
  ["e2Other", "E2 — Autre suite"],
  ["e3", "E3 — Recommandation (0–10)"],
  ["e4", "E4 — Participation future"],
  ["f1", "F1 — Satisfaction globale"],
  ["f2", "F2 — Suggestions"],
  ["f3Name", "F3 — Nom"],
  ["f3Email", "F3 — E-mail"],
  ["g1", "G1 — Visiteurs du stand"],
  ["g2", "G2 — Emplacement du stand"],
  ["g3", "G3 — Réservation et installation"],
  ["g4", "G4 — Contacts utiles"],
  ["g5", "G5 — Partenariat ou opportunité"],
  ["g6", "G6 — Exposer à nouveau"],
  ["h1", "H1 — Clarté des consignes"],
  ["h2", "H2 — Animation de la session"],
  ["h3", "H3 — Échanges avec le public"],
  ["h4", "H4 — Gestion du temps"],
  ["h5", "H5 — Temps de parole suffisant"],
  ["i1", "I1 — Hébergement organisé"],
  ["i2", "I2 — Informations avant le voyage"],
  ["i3", "I3 — Accueil à l’aéroport"],
  ["i4", "I4 — Transfert vers l’hôtel"],
  ["i5", "I5 — Chambre d’hôtel"],
  ["i6", "I6 — Services de l’hôtel"],
  ["i7", "I7 — Navettes"],
  ["i8", "I8 — Retour à l’aéroport"],
  ["i9", "I9 — Distance hôtel / Forum"],
];

const LIBELLES: Record<string, string> = {
  participant: "Participant",
  speaker: "Intervenant / panéliste",
  exhibitor: "Exposant",
  public: "Institution publique",
  international: "Organisation internationale",
  diplomatic: "Corps diplomatique",
  business: "Entreprise ou startup",
  university: "Université ou centre de recherche",
  technical: "Partenaire technique et financier",
  civil: "Société civile",
  media: "Média",
  senegal: "Sénégal",
  africa: "Autre pays d’Afrique",
  outside: "Hors d’Afrique",
  learn: "Apprendre / échanger",
  present: "Présenter une étude ou une solution",
  peers: "Rencontrer des pairs",
  partners: "Trouver des partenaires",
  none: "Aucun",
  too_many: "Trop de présentations",
  balanced: "Bon équilibre",
  too_few: "Pas assez de présentations",
  several: "Oui, plusieurs",
  one_or_two: "Oui, un ou deux",
  no: "Non",
  yes: "Oui",
  maybe: "Peut-être",
  synthesis: "Rapport de synthèse",
  presentations: "Accès aux présentations",
  webinars: "Webinaires",
  training: "Ateliers de formation",
  network: "Réseau d’échange",
  one_to_five: "De 1 à 5",
  six_to_ten: "De 6 à 10",
  more_than_ten: "Plus de 10",
  committee: "Organisé par le comité",
  self: "Organisé par le participant",
  too_far: "Trop éloignée",
  acceptable: "Acceptable",
  ideal: "Idéale",
  other: "Autre",

  /*
   * Valeurs de A3 et C3 d'avant le 22 décembre 2026, quand les jours et les
   * panels de FID-2026 étaient écrits en dur. Les réponses reçues jusque-là
   * les portent encore : leurs libellés restent ici, pour toujours.
   */
  day1: "Lundi 23 novembre",
  day2: "Mardi 24 novembre",
  day3: "Mercredi 25 novembre",
  panel1: "Panel 1",
  panel2: "Panel 2",
  panel3: "Panel 3",
  panel4: "Panel 4",
  panel5: "Panel 5",
  panel6: "Panel 6",
  panel7: "Panel 7",
  panel8: "Panel 8",
  panel9: "Panel 9",
};

const JOUR_EXPORT = new Intl.DateTimeFormat("fr-FR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: FUSEAU_PROGRAMME,
});

/**
 * Libellé d'un choix. Depuis le 22 décembre 2026, A3 et C3 portent
 * `jour:AAAA-MM-JJ` et `session:<id>` (`programme.ts`) : le jour est écrit en
 * toutes lettres, la session prend son intitulé, à défaut sa valeur brute.
 */
function libelle(valeur: string, sessions: ReadonlyMap<string, string>, paysHote?: string): string {
  // A2 garde la valeur `senegal` pour « le pays hôte » : son libellé suit les
  // réglages de l'organisation (22 décembre 2026).
  if (valeur === "senegal" && paysHote) return paysHote;
  if (valeur.startsWith(PREFIXE_SESSION)) return sessions.get(valeur) ?? valeur;
  if (valeur.startsWith(PREFIXE_JOUR)) {
    const date = new Date(`${valeur.slice(PREFIXE_JOUR.length)}T00:00:00.000Z`);
    if (Number.isNaN(date.getTime())) return valeur;
    const texte = JOUR_EXPORT.format(date);
    return texte.charAt(0).toUpperCase() + texte.slice(1);
  }
  return LIBELLES[valeur] ?? valeur;
}

export const EVALUATION_REPORT_COLUMNS = [
  "Date de réception",
  "Langue du formulaire",
  ...REPONSES.map(([, label]) => label),
];

function afficher(
  valeur: Prisma.JsonValue | undefined,
  sessions: ReadonlyMap<string, string>,
  paysHote?: string,
): string {
  if (valeur === undefined || valeur === null) return "";
  if (Array.isArray(valeur)) {
    return valeur
      .map((item) => (typeof item === "string" ? libelle(item, sessions, paysHote) : item))
      .join(" | ");
  }
  if (typeof valeur === "string") return libelle(valeur, sessions, paysHote);
  if (typeof valeur === "object") return JSON.stringify(valeur);
  return String(valeur);
}

export function ligneEvaluation(
  response: {
    createdAt: Date;
    locale: string;
    name: string | null;
    email: string | null;
    answers: Prisma.JsonValue;
  },
  /** `session:<id>` → intitulé (`libellesSessions` dans `service.ts`). */
  sessions: ReadonlyMap<string, string> = new Map(),
  /** Nom du pays hôte, pour la réponse A2 `senegal` ; « Sénégal » à défaut. */
  paysHote?: string,
): (string | number)[] {
  const answers =
    response.answers !== null &&
    typeof response.answers === "object" &&
    !Array.isArray(response.answers)
      ? response.answers
      : {};

  return [
    response.createdAt.toISOString(),
    response.locale,
    ...REPONSES.map(([key]) =>
      key === "f3Name"
        ? (response.name ?? "")
        : key === "f3Email"
          ? (response.email ?? "")
          : afficher(answers[key], sessions, paysHote),
    ),
  ];
}
