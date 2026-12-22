import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { can } from "@/lib/rbac";
import { LOGO_MAX_OCTETS } from "@/modules/settings/logo";
import { FormulaireLogoDepose } from "@/modules/settings/components/formulaire-logo";
import { organisationFraiche } from "@/modules/organisation/service";
import { logoPrincipal, logoSecondaire } from "@/modules/organisation/logos";
import {
  retirerLogoOrganisationAction,
  televerserLogoOrganisationAction,
} from "@/modules/organisation/actions";
import { FormulaireOrganisation } from "@/modules/organisation/components/formulaire-organisation";

export const metadata = { title: "Organisation" };

/**
 * Organisation (22 décembre 2026) : la structure qui porte le Forum, ses
 * logos et son pays. Réservé à `settings.write`, comme les autres paramètres.
 */
export default async function OrganisationPage() {
  const session = await auth();
  if (!session?.user || !can(session, "settings.write")) {
    redirect("/admin");
  }

  const organisation = await organisationFraiche();
  const { logo, logoSecondaire: secondaire, ...identite } = organisation;

  return (
    <div>
      <div className="mb-5">
        <Link href="/admin/parametres" className="text-link text-sm">
          ← Paramètres
        </Link>
        <h2 className="mt-1 text-2xl">Organisation</h2>
        <span className="text-text-3 text-sm">
          Ces réglages valent pour toutes les éditions. Les pages publiques les prennent en compte
          dans les cinq minutes.
        </span>
      </div>

      <div className="flex flex-col gap-4">
        <FormulaireOrganisation valeurs={identite} />
        <FormulaireLogoDepose
          titre="Logo de l'organisation"
          description="En-tête du site, à côté du logo du Forum. PNG à fond transparent, 1 Mo au plus après réduction."
          mentionDepose="Logo déposé pour l'organisation."
          confirmationRetrait="Le logo livré avec le portail reprendra sa place dans l'en-tête."
          logo={logoPrincipal(organisation)}
          depose={logo.chemin.length > 0}
          limiteOctets={LOGO_MAX_OCTETS}
          televerser={televerserLogoOrganisationAction.bind(null, "principal")}
          retirer={retirerLogoOrganisationAction.bind(null, "principal")}
        />
        <FormulaireLogoDepose
          titre="Logo secondaire"
          description="Pied de page du site, signature des courriels, feuilles d'émargement : un logo institutionnel ou commémoratif. PNG à fond transparent, 1 Mo au plus après réduction."
          mentionDepose="Logo secondaire déposé."
          confirmationRetrait="Le logo livré avec le portail reprendra sa place dans le pied de page, les courriels et les feuilles d'émargement."
          logo={logoSecondaire(organisation)}
          depose={secondaire.chemin.length > 0}
          limiteOctets={LOGO_MAX_OCTETS}
          televerser={televerserLogoOrganisationAction.bind(null, "secondaire")}
          retirer={retirerLogoOrganisationAction.bind(null, "secondaire")}
        />
      </div>
    </div>
  );
}
