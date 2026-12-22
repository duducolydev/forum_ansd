import { NextResponse } from "next/server";
import { fileStorage } from "@/lib/storage";
import { detecterImageDeposee } from "@/lib/image-deposee";
import { aUnLogoDepose } from "@/modules/settings/logo";
import { organisationPourAffichage } from "@/modules/organisation/service";

/**
 * Logos déposés de l'organisation (22 décembre 2026) : `principal` (en-tête)
 * et `secondaire` (pied de page, courriels). Même politique que le logo de
 * l'édition (`/api/v1/edition/logo`) : public, versionné par `?v=`, 404 sans
 * logo déposé.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ variante: string }> },
): Promise<NextResponse> {
  const { variante } = await params;
  if (variante !== "principal" && variante !== "secondaire") {
    return NextResponse.json({ error: "Introuvable." }, { status: 404 });
  }

  const organisation = await organisationPourAffichage();
  const logo = variante === "principal" ? organisation.logo : organisation.logoSecondaire;
  if (!aUnLogoDepose(logo)) return NextResponse.json({ error: "Introuvable." }, { status: 404 });

  let fichier: Buffer;
  try {
    fichier = await fileStorage.get(logo.chemin);
  } catch {
    return NextResponse.json({ error: "Introuvable." }, { status: 404 });
  }

  const { type } = detecterImageDeposee(fichier);
  if (type?.type !== "image/png") {
    return NextResponse.json({ error: "Introuvable." }, { status: 404 });
  }

  const versionnee = new URL(request.url).searchParams.has("v");
  return new NextResponse(new Uint8Array(fichier), {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": versionnee ? "public, max-age=31536000, immutable" : "public, max-age=300",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
