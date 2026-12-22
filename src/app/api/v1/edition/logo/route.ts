import { NextResponse } from "next/server";
import { fileStorage } from "@/lib/storage";
import { detecterImageDeposee } from "@/lib/image-deposee";
import { parametresEdition } from "@/modules/settings/service";
import { aUnLogoDepose } from "@/modules/settings/logo";

/**
 * Logo déposé de l'édition active (22 décembre 2026).
 *
 * Public : il s'affiche sur le site, dans les courriels et dans le
 * BackOffice. L'adresse porte l'empreinte du fichier (`?v=`, cf.
 * `settings/logo.ts`) : un nouveau dépôt change l'adresse, ce qui permet de
 * laisser les navigateurs et les messageries garder celle-ci longtemps.
 *
 * Sans logo déposé, 404 : les pages utilisent alors le logo livré avec le
 * code, à son adresse propre, et n'appellent pas cette route.
 */
export async function GET(request: Request): Promise<NextResponse> {
  let chemin = "";
  try {
    const { parametres } = await parametresEdition();
    if (aUnLogoDepose(parametres.logo)) chemin = parametres.logo.chemin;
  } catch {
    // Pas d'édition lisible : pas de logo.
  }
  if (!chemin) return NextResponse.json({ error: "Introuvable." }, { status: 404 });

  let fichier: Buffer;
  try {
    fichier = await fileStorage.get(chemin);
  } catch {
    return NextResponse.json({ error: "Introuvable." }, { status: 404 });
  }

  // Type redéduit des octets à la lecture, comme pour les logos de sponsors.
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
