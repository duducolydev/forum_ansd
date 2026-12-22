import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages } from "next-intl/server";
import { headers } from "next/headers";
import { getServerTheme } from "@/lib/theme";
import { getActiveEdition, titreEdition } from "@/lib/edition";
import { plageDeDates } from "@/lib/dates-edition";
import { selon } from "@/lib/langue";
import { parametresPourGabarit } from "@/modules/settings/service";
import { organisationPourAffichage } from "@/modules/organisation/service";
import { initiativeOrganisation } from "@/modules/organisation/logos";
import { cssDuTheme } from "@/modules/settings/theme-css";
import { FournisseurPaysHote } from "@/components/pays-hote";
import { CLASSES_POLICE, inter, outfit, sora, spaceGrotesk } from "./polices";
import "./globals.css";

const BASE_URL = new URL(process.env.PUBLIC_BASE_URL ?? "http://localhost:3000");

/**
 * Métadonnées du site, tirées de l'édition active (22 décembre 2026) : le
 * titre, les dates et la ville étaient écrits en dur.
 *
 * Le sigle et la mention « Une initiative de… » viennent des réglages de
 * l'organisation, qui ne font jamais échouer la page. Comme le gabarit, ces métadonnées ne doivent jamais faire échouer une page :
 * sans édition lisible, le site garde un titre générique.
 */
export async function generateMetadata(): Promise<Metadata> {
  const [locale, organisation] = await Promise.all([getLocale(), organisationPourAffichage()]);
  const { sigle } = organisation;
  try {
    const edition = await getActiveEdition();
    const titre = titreEdition(edition, locale);
    const dates = plageDeDates(edition.startDate, edition.endDate, locale);
    const portail = selon(locale, {
      fr: `Portail du ${titre}, ${dates}, ${edition.city}.`,
      en: `Portal of the ${titre}, ${dates}, ${edition.city}.`,
      pt: `Portal do ${titre}, ${dates}, ${edition.city}.`,
    });
    return {
      metadataBase: BASE_URL,
      title: { default: `${titre} — ${sigle}`, template: `%s — ${titre}` },
      description: `${portail} ${initiativeOrganisation(organisation, locale)}.`,
      openGraph: { type: "website", siteName: `${titre} — ${sigle}`, locale: "fr_FR" },
    };
  } catch (erreur) {
    console.error("Édition indisponible, métadonnées génériques.", erreur);
    return { metadataBase: BASE_URL, title: { default: sigle, template: `%s — ${sigle}` } };
  }
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const locale = await getLocale();
  const messages = await getMessages();
  const theme = await getServerTheme();
  const [parametres, organisation] = await Promise.all([
    parametresPourGabarit(),
    organisationPourAffichage(),
  ]);

  const classePolice = CLASSES_POLICE[parametres.theme.police] ?? inter.variable;
  const nonce = (await headers()).get("x-nonce") ?? undefined;

  return (
    <html
      lang={locale}
      data-theme={theme ?? undefined}
      // « Animations : aucune » (§8.3) coupe aussi les animations en JavaScript,
      // qui lisent cet attribut comme un `prefers-reduced-motion`.
      data-animations={parametres.theme.animation}
      // `data-motion` est posé par le script ci-dessous, avant l'hydratation.
      suppressHydrationWarning
    >
      <head>
        {/*
          Animations autorisées ? La réponse est posée sur `<html>` avant le
          premier affichage : les blocs animés partent masqués d'emblée, au lieu
          d'apparaître, disparaître puis réapparaître à l'hydratation. Sans
          JavaScript, le script ne tourne pas et tout reste visible.
        */}
        <script
          nonce={nonce}
          // Le navigateur masque la valeur du nonce une fois lu (sécurité) : le
          // client voit un attribut vide, React signalerait un écart à tort.
          suppressHydrationWarning
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var d=document.documentElement;if(!matchMedia("(prefers-reduced-motion: reduce)").matches&&d.getAttribute("data-animations")!=="aucune")d.setAttribute("data-motion","")}catch(e){}})();`,
          }}
        />
        {/*
          Apparence de l'édition, injectée avant le premier rendu pour éviter
          le clignotement d'une page repeinte après coup. La CSP autorise les
          styles en ligne (`style-src 'self' 'unsafe-inline'`), ce que Next
          impose de toute façon pour ses styles calculés.
        */}
        <style id="theme-edition">{cssDuTheme(parametres.theme)}</style>
      </head>
      <body
        className={`${sora.variable} ${outfit.variable} ${spaceGrotesk.variable} ${classePolice} antialiased`}
      >
        <NextIntlClientProvider locale={locale} messages={messages}>
          <FournisseurPaysHote code={organisation.paysHote}>{children}</FournisseurPaysHote>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
