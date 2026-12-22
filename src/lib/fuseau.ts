/**
 * Fuseau horaire de l'installation (22 décembre 2026).
 *
 * Le portail a longtemps tenu pour acquis que l'heure de Dakar est UTC, toute
 * l'année. Deux sortes de valeurs coexistent, et ce module les sépare :
 *
 * - les **heures du programme** : jours de l'édition, horaires des sessions,
 *   dates d'ouverture du guichet. Saisies en heure locale (« 10 h 15 »), elles
 *   sont enregistrées telles quelles en UTC (10:15Z) et **lues en UTC**
 *   (`FUSEAU_PROGRAMME`) : une heure murale, qui ne dépend d'aucun fuseau ;
 * - les **instants réels** : une inscription, un envoi, un passage au
 *   contrôle. Ils sont affichés dans le fuseau de l'installation (`FUSEAU`).
 *
 * Les deux ne se rencontrent qu'à trois endroits : comparer « maintenant » au
 * programme (`maintenantLocal`), ranger un instant dans un jour du Forum
 * (`jourLocal`, `bornesJourLocal`), et dater pour le public un horaire du
 * programme (`depuisHeureLocale`).
 *
 * Le fuseau est fixé **à la construction** (`NEXT_PUBLIC_FUSEAU_HORAIRE`,
 * `Africa/Dakar` à défaut), pas dans le BackOffice : le changer une fois des
 * données saisies décalerait tous les instants déjà enregistrés. À Dakar,
 * toutes les conversions sont neutres.
 */
export const FUSEAU_PAR_DEFAUT = "Africa/Dakar";

/** Fuseau de lecture des heures du programme : heure murale, enregistrée en UTC. */
export const FUSEAU_PROGRAMME = "UTC";

export function fuseauValide(fuseau: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone: fuseau });
    return true;
  } catch {
    return false;
  }
}

function lireFuseau(valeur: string | undefined): string {
  const fuseau = valeur?.trim();
  return fuseau && fuseauValide(fuseau) ? fuseau : FUSEAU_PAR_DEFAUT;
}

/** Fuseau de l'installation, pour afficher les instants réels. */
export const FUSEAU: string = lireFuseau(process.env.NEXT_PUBLIC_FUSEAU_HORAIRE);

const lecteurs = new Map<string, Intl.DateTimeFormat>();

function lecteur(fuseau: string): Intl.DateTimeFormat {
  let format = lecteurs.get(fuseau);
  if (!format) {
    format = new Intl.DateTimeFormat("en-US", {
      timeZone: fuseau,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    lecteurs.set(fuseau, format);
  }
  return format;
}

/** Écart du fuseau sur UTC à cet instant, en minutes (+60 à Paris l'hiver). */
export function decalageMinutes(instant: Date, fuseau: string = FUSEAU): number {
  const parties = Object.fromEntries(
    lecteur(fuseau)
      .formatToParts(instant)
      .map((partie) => [partie.type, partie.value]),
  );
  const mural = Date.UTC(
    Number(parties.year),
    Number(parties.month) - 1,
    Number(parties.day),
    Number(parties.hour),
    Number(parties.minute),
    Number(parties.second),
  );
  return Math.round((mural - Math.floor(instant.getTime() / 1000) * 1000) / 60_000);
}

/** Instant réel → heure murale du fuseau, au format des heures du programme. */
export function versHeureLocale(instant: Date, fuseau: string = FUSEAU): Date {
  return new Date(instant.getTime() + decalageMinutes(instant, fuseau) * 60_000);
}

/**
 * Heure murale (au format des heures du programme) → instant réel.
 *
 * Deux passes : l'écart se lit à l'instant visé, qu'on ne connaît qu'après la
 * première. Une heure qui n'existe pas (saut du printemps) avance d'autant.
 */
export function depuisHeureLocale(heure: Date, fuseau: string = FUSEAU): Date {
  const approche = heure.getTime() - decalageMinutes(heure, fuseau) * 60_000;
  return new Date(heure.getTime() - decalageMinutes(new Date(approche), fuseau) * 60_000);
}

/** « Maintenant », dans le repère des heures du programme. */
export function maintenantLocal(fuseau: string = FUSEAU): Date {
  return versHeureLocale(new Date(), fuseau);
}

/** Jour local (« AAAA-MM-JJ ») d'un instant réel. */
export function jourLocal(instant: Date, fuseau: string = FUSEAU): string {
  return versHeureLocale(instant, fuseau).toISOString().slice(0, 10);
}

/**
 * Bornes réelles d'un jour local : `debut` inclus, `fin` exclue. Pour filtrer
 * des instants (passages, envois) sur un jour du Forum.
 */
export function bornesJourLocal(
  jour: string | Date,
  fuseau: string = FUSEAU,
): { debut: Date; fin: Date } {
  const iso = typeof jour === "string" ? jour : jour.toISOString().slice(0, 10);
  const minuit = new Date(`${iso}T00:00:00.000Z`);
  const lendemain = new Date(minuit.getTime() + 86_400_000);
  return { debut: depuisHeureLocale(minuit, fuseau), fin: depuisHeureLocale(lendemain, fuseau) };
}
