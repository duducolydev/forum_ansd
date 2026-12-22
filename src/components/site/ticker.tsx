import { FUSEAU_PROGRAMME } from "@/lib/fuseau";
import { getLocale, getTranslations } from "next-intl/server";
import { getActiveEdition, titreEdition } from "@/lib/edition";
import { localeIntl } from "@/lib/langue";
import { plageDeDates } from "@/lib/dates-edition";
import { parametresPourGabarit } from "@/modules/settings/service";
import { etatInscriptions } from "@/modules/settings/regles";

/**
 * Bandeau défilant du haut de page (brief « Constellation » §3).
 *
 * Nom, lieu, dates et état des inscriptions viennent de l'édition active et
 * de ses réglages ; les autres messages, des fichiers de traduction. La liste
 * est posée **deux fois** sur la piste, qui recule de la moitié de sa
 * largeur : la boucle reprend sans à-coup.
 *
 * Les inscriptions (22 décembre 2026) : le bandeau annonçait « Ouverture des
 * inscriptions : 5 octobre 2026 » en dur, y compris une fois le Forum passé.
 * Il annonce désormais la date d'ouverture réglée dans le BackOffice tant
 * qu'elle est à venir, « Inscriptions ouvertes » pendant, et plus rien après.
 *
 * `aria-hidden` : ce sont des rappels décoratifs de ce que la page dit déjà,
 * et un texte qui défile se lit mal à la synthèse vocale.
 */
export async function Ticker() {
  const t = await getTranslations("constellation.ticker");
  const locale = await getLocale();
  // L'édition est lue à la source : le cache des réglages la sérialise en
  // JSON, et ses dates en reviendraient sous forme de texte.
  const [edition, parametres] = await Promise.all([getActiveEdition(), parametresPourGabarit()]);
  const inscriptions = etatInscriptions(parametres.inscriptions);

  const annonceInscriptions =
    inscriptions.motif === "PAS_ENCORE" && inscriptions.ouvreLe
      ? t("registrationsOpenOn", {
          date: new Intl.DateTimeFormat(localeIntl(locale), {
            day: "numeric",
            month: "long",
            year: "numeric",
            timeZone: FUSEAU_PROGRAMME,
          }).format(new Date(`${inscriptions.ouvreLe}T00:00:00.000Z`)),
        })
      : inscriptions.ouvertes
        ? t("registrationsOpen")
        : null;

  const items = [
    titreEdition(edition, locale),
    t("dates", {
      venue: edition.venue,
      city: edition.city,
      dates: plageDeDates(edition.startDate, edition.endDate, locale),
    }),
    ...(annonceInscriptions ? [annonceInscriptions] : []),
    t("translation"),
    t("motto"),
  ];

  return (
    <div
      className="bandeau-defilant fond-entete h-8 overflow-hidden text-[0.8rem] leading-8 font-semibold whitespace-nowrap text-white"
      aria-hidden
    >
      <div className="bandeau-defilant__piste">
        {[...items, ...items].map((item, rang) => (
          <span key={rang}>{item}</span>
        ))}
      </div>
    </div>
  );
}
