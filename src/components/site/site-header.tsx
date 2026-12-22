import { depuisHeureLocale } from "@/lib/fuseau";
import Image from "next/image";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { Images, Ticket, UserPlus } from "lucide-react";
import { getServerTheme } from "@/lib/theme";
import { languesProposees } from "@/i18n/locale";
import { getActiveEdition, titreEdition } from "@/lib/edition";
import { heureOuverture } from "@/lib/ouverture";
import { parametresPourGabarit } from "@/modules/settings/service";
import { organisationPourAffichage } from "@/modules/organisation/service";
import { logoPrincipal } from "@/modules/organisation/logos";
import { MiniCountdown } from "@/components/home/MiniCountdown";
import { ThemeToggle } from "./theme-toggle";
import { LocaleSwitcher } from "./locale-switcher";
import { LogoForum } from "./logo-forum";
import { aUnLogoDepose, logoSite } from "@/modules/settings/logo";
import { MobileNav } from "./mobile-nav";
import { NavDropdown } from "./nav-dropdown";
import { NAV_ENTRIES, isGroup, type Vedette } from "./nav-items";

export type ResolvedNavEntry =
  /** `vedette` : entrée en pastille pleine — la retransmission, la médiathèque. */
  | { kind: "link"; href: string; label: string; vedette?: Vedette }
  | { kind: "group"; label: string; children: { href: string; label: string }[] };

/**
 * Contrôles posés sur la barre de navigation bleu clair (PLAN.md §20).
 *
 * Couleurs fixes et non jetons de thème : le fond de la barre reste clair en
 * thème sombre, pour le logo transparent, et ses textes doivent rester foncés.
 *
 * - **Texte bleu nuit** : 11,52:1 sur l'arrêt le plus foncé (#d9eaf7).
 * - **Contour de focus bleu nuit** : l'or du reste du site ne tient que 2,73:1
 *   sur ce bleu clair, sous le seuil de 3:1.
 */
export const SUR_ENTETE =
  "text-ansd-bleu-nuit hover:bg-white/60 focus-visible:outline-ansd-bleu-nuit transition-tout";

/**
 * Cible du compte à rebours. Une base injoignable ne doit pas empêcher la
 * barre de navigation de s'afficher : sans cible, pas de compteur.
 */
async function cibleCompteur(
  langue: string,
): Promise<{ cible: string; fin: string; titre: string } | null> {
  try {
    const edition = await getActiveEdition();
    const ouverture = await heureOuverture(edition);
    return {
      cible: ouverture.toISOString(),
      fin: depuisHeureLocale(edition.endDate).toISOString(),
      titre: titreEdition(edition, langue),
    };
  } catch {
    return null;
  }
}

export async function SiteHeader() {
  const t = await getTranslations("nav");
  const theme = await getServerTheme();
  const langues = await languesProposees();
  const locale = await getLocale();
  const compteur = await cibleCompteur(locale);
  const organisation = await organisationPourAffichage();
  const logoOrganisation = logoPrincipal(organisation);
  const nomAccueil = [organisation.sigle, compteur?.titre, t("home")].filter(Boolean).join(" — ");
  const { logo: logoEdition } = await parametresPourGabarit();
  // L'anneau est calé sur le globe du logo livré : il n'a rien à faire sur
  // un autre logo (22 décembre 2026).
  const logoLivre = !aUnLogoDepose(logoEdition);

  const entries: ResolvedNavEntry[] = NAV_ENTRIES.map((entry) =>
    isGroup(entry)
      ? {
          kind: "group",
          label: t(entry.key),
          children: entry.children.map((child) => ({ href: child.href, label: t(child.key) })),
        }
      : { kind: "link", href: entry.href, label: t(entry.key), vedette: entry.vedette },
  );

  /*
   * « En direct » n'est pas dans `NAV_ENTRIES` : l'entrée n'a de sens que
   * pendant la retransmission, et une adresse qui répond 404 n'a rien à faire
   * dans un menu. Elle est posée juste avant « Partenaires », en vue directe —
   * pendant les trois jours, c'est ce que le visiteur vient chercher.
   */
  const { direct } = await parametresPourGabarit();
  if (direct.actif) {
    const rang = entries.findIndex((entry) => entry.kind === "link" && entry.href === "/sponsors");
    entries.splice(rang < 0 ? entries.length : rang, 0, {
      kind: "link",
      href: "/direct",
      label: t("live"),
      vedette: "direct",
    });
  }

  return (
    <header className="entete-site fond-navbar sticky top-0 z-50 shadow-[0_1px_0_rgb(8_44_78/0.12)]">
      {/*
        Barre de 80 px sur téléphone, 104 px sur grand écran : le logo du Forum
        y passe de 64 à 80 px de haut (demande du commanditaire, 28 septembre
        2026), précédé du logo de l'organisation. Le cadre s'élargit à 1 400 px pour
        que logos, menu et boutons tiennent sur une ligne ; en dessous de
        1 280 px, le menu passe dans le tiroir mobile plutôt que de se tasser.
      */}
      <div className="mx-auto flex h-[80px] max-w-[1400px] items-center justify-between gap-3 px-6 lg:h-[104px]">
        {/*
          Les deux logos forment un seul lien vers l'accueil : l'organisation à gauche,
          organisatrice, puis le Forum. Le lien reçoit un nom accessible
          explicite et les images, décoratives ici, un texte vide.
        */}
        <Link
          href="/"
          aria-label={nomAccueil}
          className="entete-logos focus-visible:outline-ansd-bleu-nuit flex shrink-0 items-center gap-2.5 rounded-xl sm:gap-3.5"
        >
          <Image
            src={logoOrganisation.src}
            alt=""
            width={logoOrganisation.largeur}
            height={logoOrganisation.hauteur}
            unoptimized
            priority
            className="h-10 w-auto sm:h-12 lg:h-16"
          />
          <span aria-hidden className="bg-ansd-bleu-nuit/20 h-10 w-px lg:h-14" />
          {/*
            Anneau tricolore qui tourne autour du globe du logo (brief §3), en
            décor : le logo officiel reste intact, l'anneau est posé par-dessus,
            centré sur son globe (16,8 % de la largeur, 60,6 % de la hauteur du
            fichier recadré).
          */}
          <span className="relative inline-flex">
            <LogoForum alt="" taille="entete" prioritaire logo={logoSite(logoEdition)} />
            {logoLivre && (
              <span
                aria-hidden
                className="anneau-globe"
                style={{ left: "-3.6%", top: "15%", width: "40.5%", aspectRatio: "1" }}
              />
            )}
          </span>
        </Link>

        <nav className="hidden shrink-0 items-center gap-0.5 xl:flex" aria-label={t("menu")}>
          {entries.map((entry) =>
            entry.kind === "group" ? (
              <NavDropdown key={entry.label} label={entry.label} links={entry.children} />
            ) : (
              <Link
                key={entry.href}
                href={entry.href}
                className={
                  entry.vedette
                    ? `pastille-${entry.vedette} ml-1 inline-flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-sm font-bold whitespace-nowrap`
                    : `${SUR_ENTETE} lien-menu rounded-lg px-2 py-2 text-sm font-medium whitespace-nowrap`
                }
              >
                {entry.vedette === "direct" && (
                  <span aria-hidden className="direct-pouls point-direct" />
                )}
                {entry.vedette === "mediatheque" && (
                  <Images aria-hidden size={15} strokeWidth={2.4} />
                )}
                {entry.label}
              </Link>
            ),
          )}
        </nav>

        {/*
         * Boutons, puis compte à rebours aligné sous « S'inscrire » (demande du
         * 30 septembre 2026) : visible sur toutes les pages, sans occuper le
         * bandeau d'accueil. Sous 1 280 px, la barre se réduit au menu et le
         * compteur reste en tête de l'accueil.
         */}
        <div className="hidden shrink-0 flex-col items-end gap-1.5 xl:flex">
          <div className="flex items-center gap-2">
            <LocaleSwitcher variante="entete" langues={langues} />
            <ThemeToggle initialTheme={theme} variante="entete" />
            <Link
              href="/mon-espace"
              data-magnetic
              className={`${SUR_ENTETE} border-ansd-bleu-nuit/25 hidden items-center gap-2 rounded-[10px] border px-3 py-2 text-[0.84rem] font-semibold whitespace-nowrap hover:-translate-y-0.5 xl:inline-flex`}
            >
              <Ticket aria-hidden size={15} strokeWidth={2.2} />
              {t("myRegistrations")}
            </Link>
            <Link
              href="/inscription"
              data-magnetic
              className="bouton-reflet bg-primary text-primary-text hover:bg-primary-hover transition-tout focus-visible:outline-ansd-bleu-nuit relative inline-flex items-center gap-2 overflow-hidden rounded-[10px] px-3 py-2 text-[0.84rem] font-semibold whitespace-nowrap shadow-sm hover:-translate-y-0.5 hover:shadow-lg"
            >
              <UserPlus aria-hidden size={15} strokeWidth={2.2} />
              {t("register")}
            </Link>
          </div>
          {compteur && <MiniCountdown entete cibleIso={compteur.cible} finIso={compteur.fin} />}
        </div>

        <MobileNav entries={entries} theme={theme} langues={langues} />
      </div>
    </header>
  );
}
