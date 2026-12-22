import { FUSEAU, FUSEAU_PROGRAMME, jourLocal } from "@/lib/fuseau";
import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { can } from "@/lib/rbac";
import { prisma } from "@/lib/db";
import { getActiveEdition } from "@/lib/edition";
import { StatTile } from "@/modules/dashboard/components/stat-tile";
import { getFluxRecent, getPresenceDuJour, listerJours } from "@/modules/attendance/service";
import { LiveFeed } from "@/modules/attendance/components/live-feed";
import { ExportPanel } from "@/modules/attendance/components/export-panel";
import { SelecteurJour } from "@/modules/attendance/components/selecteur-jour";
import { audienceDuJour, joursAvecAudience } from "@/modules/direct/audience-service";
import { CourbeAudience } from "@/modules/direct/components/courbe-audience";
import { lireParametres } from "@/modules/settings/service";

export const dynamic = "force-dynamic";

const dateLongue = new Intl.DateTimeFormat("fr-FR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: FUSEAU_PROGRAMME,
});

/** Heure d'un relevé réel (pic d'audience), dans le fuseau de l'installation. */
const heureReelle = new Intl.DateTimeFormat("fr-FR", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: FUSEAU,
});

function enIso(jour: Date): string {
  return jour.toISOString().slice(0, 10);
}

/** Date `AAAA-MM-JJ` demandée en paramètre, ou `null` si absente ou mal formée. */
function jourValide(valeur: string | undefined): Date | null {
  if (!valeur || !/^\d{4}-\d{2}-\d{2}$/.test(valeur)) return null;
  const jour = new Date(`${valeur}T00:00:00.000Z`);
  return Number.isNaN(jour.getTime()) || enIso(jour) !== valeur ? null : jour;
}

/** Journées du Forum, bornes comprises — plafonnées pour une édition mal saisie. */
function joursDuForum(debut: Date, fin: Date): Date[] {
  const jours: Date[] = [];
  const courant = new Date(enIso(debut) + "T00:00:00.000Z");
  const dernier = new Date(enIso(fin) + "T00:00:00.000Z");
  while (courant <= dernier && jours.length < 10) {
    jours.push(new Date(courant));
    courant.setUTCDate(courant.getUTCDate() + 1);
  }
  return jours;
}

export default async function PresencesPage({
  searchParams,
}: {
  searchParams: Promise<{ jour?: string }>;
}) {
  const session = await auth();
  if (!session?.user) redirect("/connexion");
  if (!can(session, "presences.read")) {
    return (
      <div className="border-border bg-surface text-text-2 rounded-xl border p-5">
        Votre rôle ne donne pas accès aux présences.
      </div>
    );
  }

  const edition = await getActiveEdition();
  const { jour: jourDemande } = await searchParams;

  const [joursScannes, joursDiffuses] = await Promise.all([
    listerJours(edition.id),
    joursAvecAudience(edition.id),
  ]);
  // Jours actifs : scannés à l'entrée ou suivis en direct. Les seconds comptent
  // aussi, car une retransmission peut se tenir un jour sans scan, et sa
  // journée resterait sinon introuvable.
  const jours = [...joursScannes, ...joursDiffuses].sort((a, b) => b.getTime() - a.getTime());
  const aujourdhui = new Date(jourLocal(new Date()) + "T00:00:00.000Z");
  // Sans date demandée : le jour actif le plus récent, sinon aujourd'hui plutôt
  // qu'un écran vide, pour que l'export reste utilisable en préparation. Une
  // date demandée est respectée même sans scan : c'est le cas de l'émargement
  // préparé à l'avance.
  const choisi = jourValide(jourDemande) ?? jours[0] ?? aujourdhui;

  // Raccourcis : les journées du Forum, les jours actifs hors Forum, et le
  // jour choisi s'il n'en fait pas partie, pour qu'il reste visible.
  const raccourcis = new Map<string, Date>();
  for (const jour of [...joursDuForum(edition.startDate, edition.endDate), ...jours, choisi]) {
    raccourcis.set(enIso(jour), jour);
  }
  const disponibles = [...raccourcis.values()].sort((a, b) => a.getTime() - b.getTime());

  const [presence, flux, categories, audience] = await Promise.all([
    getPresenceDuJour(edition.id, choisi),
    getFluxRecent(edition.id),
    prisma.participantCategory.findMany({
      where: { editionId: edition.id, isActive: true },
      orderBy: { sortOrder: "asc" },
      select: { id: true, labelFr: true },
    }),
    audienceDuJour(edition.id, choisi),
  ]);

  // La carte du direct n'a de sens que si la retransmission existe : sur une
  // édition sans diffusion, elle n'afficherait que des zéros.
  const direct = lireParametres(edition).direct;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl">Présences</h2>
          <p className="text-text-3 text-sm">Ce que l&apos;entrée a enregistré, jour par jour.</p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          {disponibles.map((jour) => {
            const iso = enIso(jour);
            const actif = iso === enIso(choisi);
            return (
              <Link
                key={iso}
                href={`/admin/presences?jour=${iso}`}
                className={`rounded-lg border px-3 py-1.5 text-sm font-semibold ${
                  actif
                    ? "border-primary bg-primary text-primary-text"
                    : "border-border text-heading"
                }`}
              >
                {dateLongue.format(jour)}
              </Link>
            );
          })}
          <SelecteurJour jour={enIso(choisi)} />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile
          label="Présents"
          value={presence.kpis.presents}
          hint="Personnes distinctes entrées ce jour — voir la liste"
          emphasis
          href={`/admin/presences/liste?jour=${enIso(choisi)}`}
        />
        <StatTile
          label="Taux de présence"
          value={presence.kpis.taux === null ? "—" : `${presence.kpis.taux} %`}
          hint="Présents / confirmés attendus"
          emphasis
        />
        <StatTile label="Attendus" value={presence.kpis.attendus} hint="Participants confirmés" />
        <StatTile
          label="Scans · refus"
          value={`${presence.kpis.scans} · ${presence.kpis.refus}`}
          hint="Tous passages, dont refusés"
        />
      </div>

      {direct.actif && (
        <section className="border-border bg-surface rounded-xl border p-5">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-heading text-sm font-semibold">Diffusion en direct</h3>
            <p className="text-text-3 text-xs">
              Lecteurs ouverts sur le portail. Les spectateurs qui suivent depuis YouTube ne sont
              pas comptés ici.
            </p>
          </div>

          <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-3">
            <StatTile
              label="Pic de spectateurs"
              value={audience.pic}
              hint={
                audience.picA
                  ? `Lecteurs simultanés, à ${heureReelle.format(new Date(audience.picA))}`
                  : "Lecteurs simultanés sur la journée"
              }
              emphasis
            />
            <StatTile
              label="Spectateurs uniques"
              value={audience.uniques}
              hint="Lecteurs distincts ouverts dans la journée"
              emphasis
            />
            {audience.maintenant !== null && (
              <StatTile
                label="En ce moment"
                value={audience.maintenant}
                hint="Lecteurs actifs à l’instant"
              />
            )}
          </div>

          <CourbeAudience points={audience.courbe} />
        </section>
      )}

      <ExportPanel
        jour={enIso(choisi)}
        jourLibelle={dateLongue.format(choisi)}
        categories={categories}
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="border-border bg-surface rounded-xl border p-5">
          <h3 className="text-heading mb-3 text-sm font-semibold">Taux par catégorie</h3>
          <TableauTaux lignes={presence.parCategorie} />
        </section>

        <section className="border-border bg-surface rounded-xl border p-5">
          <h3 className="text-heading mb-3 text-sm font-semibold">Taux par pays</h3>
          <TableauTaux lignes={presence.parPays.slice(0, 12)} />
        </section>
      </div>

      <LiveFeed initial={flux} />
    </div>
  );
}

function TableauTaux({
  lignes,
}: {
  lignes: { libelle: string; presents: number; attendus: number; taux: number }[];
}) {
  if (lignes.length === 0) {
    return <p className="text-text-2 text-sm">Aucune donnée.</p>;
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="text-text-3 text-xs">
            <th scope="col" className="px-2 py-1.5 text-left font-semibold">
              Libellé
            </th>
            <th scope="col" className="px-2 py-1.5 text-right font-semibold">
              Présents
            </th>
            <th scope="col" className="px-2 py-1.5 text-right font-semibold">
              Attendus
            </th>
            <th scope="col" className="px-2 py-1.5 text-right font-semibold">
              Taux
            </th>
          </tr>
        </thead>
        <tbody>
          {lignes.map((ligne) => (
            <tr key={ligne.libelle} className="border-border border-t">
              <td className="text-heading px-2 py-1.5">{ligne.libelle}</td>
              <td className="px-2 py-1.5 text-right tabular-nums">{ligne.presents}</td>
              <td className="text-text-3 px-2 py-1.5 text-right tabular-nums">{ligne.attendus}</td>
              <td className="px-2 py-1.5 text-right font-semibold tabular-nums">{ligne.taux} %</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
