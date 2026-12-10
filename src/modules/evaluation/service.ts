import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";
import type { Langue } from "@/lib/langue";
import type { EvaluationSubmission } from "./schema";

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
