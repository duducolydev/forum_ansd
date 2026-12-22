import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";
import type { Langue } from "@/lib/langue";
import type { EvaluationSubmission } from "./schema";
import { construireProgramme, valeurSession, type ProgrammeEvaluation } from "./programme";

const ENVOIS_PAR_IP_PAR_MINUTE = 30;
const UNE_MINUTE = 60;

export type ResultatEvaluation =
  { status: "ENREGISTRE" } | { status: "LIMITE"; retryAfterSeconds: number };

export async function enregistrerEvaluation(options: {
  editionId: string;
  langue: Langue;
  ip: string;
  soumission: EvaluationSubmission;
}): Promise<ResultatEvaluation> {
  const limite = await rateLimit(
    `evaluation:${options.editionId}:${createHash("sha256").update(options.ip).digest("hex")}`,
    ENVOIS_PAR_IP_PAR_MINUTE,
    UNE_MINUTE,
  );
  if (!limite.allowed) {
    return { status: "LIMITE", retryAfterSeconds: limite.retryAfterSeconds };
  }

  const reponses: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(options.soumission.answers)) {
    if (value !== undefined) reponses[key] = value;
  }

  await prisma.evaluationResponse.create({
    data: {
      editionId: options.editionId,
      locale: options.langue,
      name: options.soumission.name,
      email: options.soumission.email,
      answers: reponses as Prisma.InputJsonValue,
    },
  });

  return { status: "ENREGISTRE" };
}

/**
 * Jours et panels du questionnaire pour une édition (22 décembre 2026) : ses
 * dates, et les sessions publiées de type « Panel » de son programme, dans
 * l'ordre du programme public.
 */
export async function programmeEvaluation(edition: {
  id: string;
  startDate: Date;
  endDate: Date;
}): Promise<ProgrammeEvaluation> {
  const sessions = await prisma.session.findMany({
    where: { editionId: edition.id, type: "PANEL", isPublished: true, deletedAt: null },
    orderBy: [{ day: "asc" }, { startTime: "asc" }, { number: "asc" }],
    select: { id: true, day: true, titleFr: true, titleEn: true, titlePt: true },
  });
  return construireProgramme(edition, sessions);
}

/**
 * Libellés des sessions d'une édition pour l'export : `session:<id>` →
 * intitulé français.
 *
 * Les sessions supprimées ou dépubliées sont comprises : une réponse reçue
 * avant leur retrait doit garder un libellé lisible.
 */
export async function libellesSessions(editionId: string): Promise<Map<string, string>> {
  const sessions = await prisma.session.findMany({
    where: { editionId },
    select: { id: true, titleFr: true },
  });
  return new Map(sessions.map((session) => [valeurSession(session.id), session.titleFr]));
}
