import { getLocale, getTranslations } from "next-intl/server";
import { ClipboardCheck } from "lucide-react";
import { lireLangue, selon } from "@/lib/langue";
import { BandeauPage, CorpsPage } from "@/components/site/bandeau-page";
import { EnteteSection } from "@/components/site/entete-section";
import { getActiveEdition } from "@/lib/edition";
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
  const programme = await programmeEvaluation(await getActiveEdition());

  return (
    <>
      <BandeauPage largeur="moyen">
        <EnteteSection
          bandeau
          niveau="h1"
          surtitre={selon(langue, {
            fr: "Forum international sur les données 2026",
            en: "International Forum on Data 2026",
            pt: "Fórum Internacional sobre Dados 2026",
          })}
          titre={t("evaluation")}
          icone={ClipboardCheck}
        />
      </BandeauPage>
      <CorpsPage largeur="moyen">
        <p className="text-text-2 mb-6 leading-relaxed">
          {selon(langue, {
            fr: "Dakar, King Fahd Palace · 23–25 novembre 2026. Gouvernance économique et sociale : la donnée au cœur du développement.",
            en: "Dakar, King Fahd Palace · 23–25 November 2026. Economic and social governance: data at the heart of development.",
            pt: "Dakar, King Fahd Palace · 23–25 de novembro de 2026. Governação económica e social: os dados no centro do desenvolvimento.",
          })}
        </p>
        <EvaluationForm programme={programme} />
      </CorpsPage>
    </>
  );
}
