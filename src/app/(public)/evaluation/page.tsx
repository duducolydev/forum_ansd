import { getLocale, getTranslations } from "next-intl/server";
import { ClipboardCheck } from "lucide-react";
import { lireLangue } from "@/lib/langue";
import { BandeauPage, CorpsPage } from "@/components/site/bandeau-page";
import { EnteteSection } from "@/components/site/entete-section";
import { getActiveEdition, themeEdition, titreEdition } from "@/lib/edition";
import { plageDeDates } from "@/lib/dates-edition";
import { EvaluationForm } from "@/modules/evaluation/components/evaluation-form";
import { programmeEvaluation } from "@/modules/evaluation/service";

export async function generateMetadata() {
  const t = await getTranslations("nav");
  return { title: t("evaluation") };
}

export default async function EvaluationPage() {
  const t = await getTranslations("nav");
  const langue = lireLangue(await getLocale());
  // Jours et panels tirés de l'édition et de son programme (22 décembre 2026).
  const edition = await getActiveEdition();
  const programme = await programmeEvaluation(edition);
  const theme = themeEdition(edition, langue);

  return (
    <>
      <BandeauPage largeur="moyen">
        <EnteteSection
          bandeau
          niveau="h1"
          surtitre={titreEdition(edition, langue)}
          titre={t("evaluation")}
          icone={ClipboardCheck}
        />
      </BandeauPage>
      <CorpsPage largeur="moyen">
        <p className="text-text-2 mb-6 leading-relaxed">
          {/* Lieu, dates et thème de l'édition (22 décembre 2026 : écrits en dur). */}
          {`${edition.city}, ${edition.venue} · ${plageDeDates(edition.startDate, edition.endDate, langue)}.`}
          {theme && ` ${theme}`}
        </p>
        <EvaluationForm programme={programme} />
      </CorpsPage>
    </>
  );
}
