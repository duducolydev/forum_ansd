import { FUSEAU } from "@/lib/fuseau";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { Download, ExternalLink } from "lucide-react";
import { auth } from "@/auth";
import { can } from "@/lib/rbac";
import { prisma } from "@/lib/db";
import { BOITES } from "@/lib/mail";
import { getActiveEdition } from "@/lib/edition";
import { STATUS_LABELS } from "@/modules/participants/components/status-badge";
import { aUnCorps, trouverNewsletter, urlFichier } from "@/modules/newsletters/service";
import { avancementEnvoi, lireEtatEnvoi } from "@/modules/newsletters/envoi";
import { boitesDisponibles } from "@/modules/notifications/capacite";
import { ArretEnvoi } from "@/modules/newsletters/components/arret-envoi";
import { lireAudience, STATUTS_NEWSLETTER } from "@/modules/newsletters/schema";
import { FormulaireNewsletter } from "@/modules/newsletters/components/formulaire-newsletter";
import { PublicationNewsletter } from "@/modules/newsletters/components/publication-newsletter";
import { TablePlan } from "@/modules/notifications/components/table-plan";

export const dynamic = "force-dynamic";

const dateLongue = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "long",
  timeStyle: "short",
  timeZone: FUSEAU,
});

/**
 * Fiche d'une newsletter : texte et fichier, publication et envoi,
 * suppression (§34, refondue le 25 novembre 2026).
 */
export default async function FicheNewsletterPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user || !can(session, "content.write")) {
    redirect("/admin/newsletters");
  }

  const { id } = await params;
  const newsletter = await trouverNewsletter(id);
  if (!newsletter) notFound();

  const edition = await getActiveEdition();
  const envoyee = Boolean(newsletter.sentAt);

  const [categories, effectifs, boites, avancement] = await Promise.all([
    prisma.participantCategory.findMany({
      where: { editionId: edition.id, isActive: true },
      select: { id: true, labelFr: true },
      orderBy: { sortOrder: "asc" },
    }),
    prisma.participant.groupBy({
      by: ["categoryId"],
      where: {
        editionId: edition.id,
        deletedAt: null,
        status: { in: [...STATUTS_NEWSLETTER] },
      },
      _count: { _all: true },
    }),
    boitesDisponibles(),
    avancementEnvoi(newsletter),
  ]);
  const effectifPar = new Map(effectifs.map((ligne) => [ligne.categoryId, ligne._count._all]));
  const libellesBoites = Object.fromEntries(
    Object.entries(BOITES).map(([cle, boite]) => [cle, boite.libelle]),
  );
  const audience = lireAudience(newsletter.audience);
  const etat = lireEtatEnvoi(newsletter.envoi, newsletter);
  const libellesCategories = audience?.categoryIds.length
    ? categories
        .filter((categorie) => audience.categoryIds.includes(categorie.id))
        .map((categorie) => categorie.labelFr)
        .join(", ")
    : "toutes";

  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-5">
        <Link href="/admin/newsletters" className="text-link text-sm">
          ← Newsletters
        </Link>
        <h2 className="mt-1 text-2xl">{newsletter.titleFr}</h2>
        <span className="text-text-3 text-sm">
          {newsletter.publishedAt && newsletter.isPublished
            ? `Publiée le ${dateLongue.format(newsletter.publishedAt)}`
            : "Brouillon"}
          {newsletter.sentAt ? ` · envoyée le ${dateLongue.format(newsletter.sentAt)}` : ""}
          {newsletter.isPublished ? ` · ${newsletter.downloadCount} téléchargement(s)` : ""}
        </span>
      </div>

      <div className="mb-5 flex flex-wrap gap-4 text-sm">
        {newsletter.isPublished && (
          <Link
            href={`/newsletters/${newsletter.slug}`}
            className="text-link flex items-center gap-1.5 underline"
          >
            Voir sur le portail
            <ExternalLink aria-hidden size={13} />
          </Link>
        )}
        {newsletter.filePath && (
          <a
            href={urlFichier(newsletter.id)}
            className="text-link flex items-center gap-1.5 underline"
          >
            Télécharger le fichier
            <Download aria-hidden size={13} />
          </a>
        )}
      </div>

      {!newsletter.filePath && (
        <p className="text-warn-text bg-warn-soft mb-5 rounded-lg px-4 py-3 text-sm">
          {aUnCorps(newsletter)
            ? "Newsletter rédigée avant le passage aux fichiers PDF : son texte reste affiché sur le portail. Vous pouvez y joindre un fichier."
            : "Aucun fichier PDF : déposez-le ci-dessous pour pouvoir publier la newsletter."}
        </p>
      )}

      <div className="border-border bg-surface mb-5 rounded-xl border p-6">
        <FormulaireNewsletter
          newsletterId={newsletter.id}
          fichierActuel={
            newsletter.filePath
              ? { nom: newsletter.fileName ?? "newsletter.pdf", octets: newsletter.fileSize }
              : null
          }
          defaultValues={{
            titleFr: newsletter.titleFr,
            titleEn: newsletter.titleEn === newsletter.titleFr ? "" : newsletter.titleEn,
            titlePt: newsletter.titlePt ?? "",
            excerptFr: newsletter.excerptFr,
            excerptEn: newsletter.excerptEn === newsletter.excerptFr ? "" : newsletter.excerptEn,
            excerptPt: newsletter.excerptPt ?? "",
          }}
        />
      </div>

      {envoyee && (
        <div className="border-border bg-surface mb-5 flex flex-col gap-3 rounded-xl border p-6">
          <h3 className="text-lg">Envoi</h3>
          <p className="text-text-2 text-sm">
            Premier envoi le <strong>{dateLongue.format(newsletter.sentAt!)}</strong> à{" "}
            {newsletter.sentCount} participant(s) — catégories : {libellesCategories}
            {audience?.statuts.length
              ? ` ; statuts : ${audience.statuts
                  .map((statut) => STATUS_LABELS[statut as keyof typeof STATUS_LABELS] ?? statut)
                  .join(", ")}`
              : ""}
            .
          </p>

          {etat.lancements.length > 1 && (
            <ul className="text-text-2 list-disc pl-5 text-sm">
              {etat.lancements.map((lancement) => (
                <li key={lancement.generation + lancement.date}>
                  {lancement.mode === "initial" ? "Envoi" : "Relance"} du{" "}
                  {dateLongue.format(new Date(lancement.date))} : {lancement.destinataires}{" "}
                  participant(s)
                </li>
              ))}
            </ul>
          )}

          {avancement && (
            <p className="text-text text-sm">
              {etat.lancements.length > 1 ? "Dernier lancement : " : ""}
              <strong className="text-accent-text">{avancement.partis}</strong> parti(s) ·{" "}
              <strong className={avancement.echecs ? "text-danger-text" : ""}>
                {avancement.echecs}
              </strong>{" "}
              en échec ·{" "}
              {avancement.arrete ? (
                <strong className="text-danger-text">envoi arrêté</strong>
              ) : (
                <>
                  <strong>{avancement.restants}</strong> à venir
                </>
              )}
              <span className="text-text-3 block text-xs">
                Reçue en tout par {avancement.recusTotal} participant(s). Un échec pour quota est
                retenté automatiquement après la pause du compte.
              </span>
            </p>
          )}

          {etat.arreteLe ? (
            <p className="text-warn-text bg-warn-soft rounded-lg px-3 py-2.5 text-sm">
              Envoi arrêté le {dateLongue.format(new Date(etat.arreteLe))} : plus aucun message ne
              part. Relancez-le ci-dessous.
            </p>
          ) : (
            <>
              <TablePlan lots={etat.lots} libelles={libellesBoites} />
              <ArretEnvoi id={newsletter.id} restants={avancement?.restants ?? 0} />
            </>
          )}
        </div>
      )}

      <PublicationNewsletter
        key={envoyee ? `relance-${etat.generation}` : "publication"}
        mode={envoyee ? "relance" : "publication"}
        id={newsletter.id}
        titre={newsletter.titleFr}
        publiee={newsletter.isPublished}
        aUnFichier={Boolean(newsletter.filePath)}
        categories={categories.map((categorie) => ({
          id: categorie.id,
          libelle: categorie.labelFr,
          effectif: effectifPar.get(categorie.id) ?? 0,
        }))}
        statuts={STATUTS_NEWSLETTER.map((statut) => ({
          valeur: statut,
          libelle: STATUS_LABELS[statut],
        }))}
        boites={boites.map((boite) => ({
          boite: boite.boite,
          libelle: boite.libelle,
          sert: boite.sert,
          adresse: boite.adresse,
          quota: boite.quota,
          plafond: boite.plafond,
          dejaUtilise: boite.dejaUtilise,
          partageAvec: boite.partageAvec,
          pauseJusqua: boite.pauseJusqua,
        }))}
      />
    </div>
  );
}
