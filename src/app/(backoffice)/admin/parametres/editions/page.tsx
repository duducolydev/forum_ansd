import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { can } from "@/lib/rbac";
import { plageDeDates } from "@/lib/dates-edition";
import { listerEditions } from "@/modules/editions/service";
import { BoutonActiverEdition } from "@/modules/editions/components/bouton-activer-edition";
import { FormulaireNouvelleEdition } from "@/modules/editions/components/formulaire-nouvelle-edition";

export const metadata = { title: "Éditions" };

/**
 * Éditions du Forum (21 décembre 2026).
 *
 * Créer l'édition suivante sans développeur : elle reprend la configuration
 * d'une édition existante, naît inactive, et se met en ligne d'un geste.
 *
 * Réservé à `editions.manage`, que seul le SUPER_ADMIN porte par défaut :
 * changer d'édition active change tout ce que voient le public et l'accueil.
 */
export default async function EditionsPage() {
  const session = await auth();
  if (!session?.user || !can(session, "editions.manage")) {
    redirect("/admin");
  }

  const editions = await listerEditions();
  const active = editions.find((edition) => edition.isActive) ?? null;

  return (
    <div>
      <div className="mb-5">
        <Link href="/admin/parametres" className="text-link text-sm">
          ← Paramètres
        </Link>
        <h2 className="mt-1 text-2xl">Éditions</h2>
        <span className="text-text-3 text-sm">
          Une seule édition est active à la fois : c&apos;est elle que montrent le site public, le
          BackOffice et le scanner. Les autres restent en base, intactes.
        </span>
      </div>

      <div className="flex flex-col gap-4">
        <section className="border-border bg-surface overflow-x-auto rounded-xl border">
          <table className="w-full text-sm">
            <thead className="text-text-3 border-border border-b text-left text-xs">
              <tr>
                <th className="px-4 py-3 font-semibold">Code</th>
                <th className="px-4 py-3 font-semibold">Titre</th>
                <th className="px-4 py-3 font-semibold">Dates</th>
                <th className="px-4 py-3 font-semibold">Lieu</th>
                <th className="px-4 py-3 text-right font-semibold">Participants</th>
                <th className="px-4 py-3 text-right font-semibold">Sessions</th>
                <th className="px-4 py-3 font-semibold">État</th>
              </tr>
            </thead>
            <tbody>
              {editions.map((edition) => (
                <tr key={edition.id} className="border-border border-b last:border-b-0">
                  <td className="px-4 py-3 font-mono text-xs">{edition.code}</td>
                  <td className="px-4 py-3">{edition.title}</td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {plageDeDates(edition.startDate, edition.endDate, "fr")}
                  </td>
                  <td className="px-4 py-3">
                    {edition.venue}, {edition.city}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">{edition.participants}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{edition.sessions}</td>
                  <td className="px-4 py-3">
                    {edition.isActive ? (
                      <span className="bg-accent-soft text-accent-text rounded-full px-2.5 py-1 text-xs font-semibold">
                        Active
                      </span>
                    ) : (
                      <BoutonActiverEdition
                        id={edition.id}
                        code={edition.code}
                        codeActive={active?.code ?? null}
                      />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <FormulaireNouvelleEdition
          editions={editions.map(({ id, code, title, isActive }) => ({
            id,
            code,
            title,
            isActive,
          }))}
        />
      </div>
    </div>
  );
}
