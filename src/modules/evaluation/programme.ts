import { LANGUES, type Langue } from "@/lib/langue";
import { joursDuForum } from "@/modules/participants/jours-forum";

export type Texte = Record<Langue, string>;

/**
 * Jours et panels proposés par le questionnaire (22 décembre 2026).
 *
 * Ils étaient écrits en dur : neuf panels, trois jours, et le lien de l'un à
 * l'autre. Une nouvelle édition aurait demandé de les réécrire dans le
 * formulaire, dans la validation et dans l'export. Ils viennent désormais de
 * l'édition et de son programme :
 *
 * - les **jours** sont ceux de l'édition, du premier au dernier ;
 * - les **panels** sont les sessions publiées de type « Panel » du
 *   programme, rangées sous leur jour. Le BackOffice fait foi, comme pour
 *   le programme public.
 *
 * ## Valeurs enregistrées
 *
 * `jour:2026-11-23` et `session:<identifiant>`. Le préfixe distingue d'un
 * coup d'œil un jour d'un panel, et les sépare des valeurs d'avant le
 * 22 décembre (`day1`, `panel1`), que l'export sait encore lire.
 * L'identifiant de la session, et non son slug, parce qu'il ne change pas
 * quand on corrige un intitulé.
 */
export interface JourEvaluation {
  value: string;
  label: Texte;
}

export interface PanelEvaluation {
  value: string;
  /** Valeur du jour auquel le panel appartient (`jour:AAAA-MM-JJ`). */
  jour: string;
  label: Texte;
}

export interface ProgrammeEvaluation {
  jours: JourEvaluation[];
  panels: PanelEvaluation[];
}

export const PREFIXE_JOUR = "jour:";
export const PREFIXE_SESSION = "session:";
export const SANS_PANEL = "none";

export const estJour = (valeur: string): boolean => valeur.startsWith(PREFIXE_JOUR);
export const estPanel = (valeur: string): boolean => valeur.startsWith(PREFIXE_SESSION);

export const valeurJour = (iso: string): string => `${PREFIXE_JOUR}${iso}`;
export const valeurSession = (id: string): string => `${PREFIXE_SESSION}${id}`;

/** « lundi 23 novembre » → « Lundi 23 novembre », comme les libellés d'avant. */
function capitale(texte: string): string {
  return texte.charAt(0).toLocaleUpperCase() + texte.slice(1);
}

export interface SessionPanel {
  id: string;
  day: Date;
  titleFr: string;
  titleEn: string;
  titlePt: string | null;
}

/**
 * Programme du questionnaire, à partir des dates de l'édition et de ses
 * panels. Fonction pure : la lecture en base est dans `service.ts`.
 *
 * Un panel placé hors des dates de l'édition n'est pas proposé : il ne
 * pourrait être rangé sous aucun jour, et la règle « un panel suivi
 * appartient à un jour coché » le rendrait impossible à choisir.
 */
export function construireProgramme(
  edition: { startDate: Date; endDate: Date },
  sessions: readonly SessionPanel[],
): ProgrammeEvaluation {
  const parLangue = Object.fromEntries(
    LANGUES.map((langue) => [langue, joursDuForum(edition.startDate, edition.endDate, langue)]),
  ) as Record<Langue, ReturnType<typeof joursDuForum>>;

  const jours = parLangue.fr.map((jour, rang) => ({
    value: valeurJour(jour.value),
    label: Object.fromEntries(
      LANGUES.map((langue) => [langue, capitale(parLangue[langue][rang]?.label ?? jour.label)]),
    ) as Texte,
  }));
  const joursConnus = new Set(jours.map((jour) => jour.value));

  const panels = sessions.flatMap((session) => {
    const jour = valeurJour(session.day.toISOString().slice(0, 10));
    if (!joursConnus.has(jour)) return [];
    return [
      {
        value: valeurSession(session.id),
        jour,
        label: {
          fr: session.titleFr,
          en: session.titleEn || session.titleFr,
          pt: session.titlePt || session.titleEn || session.titleFr,
        },
      },
    ];
  });

  return { jours, panels };
}

/** Le jour d'un panel, `undefined` pour tout autre choix de A3. */
export function jourDuPanel(programme: ProgrammeEvaluation, valeur: string): string | undefined {
  return programme.panels.find((panel) => panel.value === valeur)?.jour;
}

/**
 * A3 après un clic sur `valeur` : décocher un jour retire ses panels, « aucun
 * panel » retire les panels, et un panel retire « aucun panel ». Pure, pour
 * être partagée par le formulaire et vérifiée sans navigateur.
 */
export function basculerA3(
  programme: ProgrammeEvaluation,
  selection: readonly string[],
  valeur: string,
): string[] {
  if (selection.includes(valeur)) {
    const reste = selection.filter((element) => element !== valeur);
    return estJour(valeur)
      ? reste.filter((element) => jourDuPanel(programme, element) !== valeur)
      : reste;
  }
  if (valeur === SANS_PANEL) return [...selection.filter(estJour), SANS_PANEL];
  if (estPanel(valeur)) return [...selection.filter((element) => element !== SANS_PANEL), valeur];
  return [...selection, valeur];
}
