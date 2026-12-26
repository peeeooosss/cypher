import type { Prisma } from "@/generated/prisma/client";
import { CALLING_ORDER } from "@/lib/registration-order";

export async function clearCategoryCompetitionData(
  transaction: Prisma.TransactionClient,
  categoryId: string,
) {
  const matches = await transaction.battleMatch.findMany({
    where: { categoryId },
    select: { id: true },
  });

  if (matches.length > 0) {
    const matchIds = matches.map((match) => match.id);
    await transaction.judgeAssignment.deleteMany({
      where: { matchId: { in: matchIds } },
    });
    await transaction.scoreAuditLog.deleteMany({
      where: { matchId: { in: matchIds } },
    });
    await transaction.battleMatch.deleteMany({ where: { categoryId } });
  }

  await transaction.dancerScore.deleteMany({
    where: { roundFormat: { categoryId } },
  });
}

export async function restoreCategoryRegistrations(
  transaction: Prisma.TransactionClient,
  categoryId: string,
  reseed = false,
) {
  const registrations = await transaction.registration.findMany({
    where: { categoryId },
    orderBy: CALLING_ORDER,
    select: { id: true },
  });

  for (const [index, registration] of registrations.entries()) {
    await transaction.registration.update({
      where: { id: registration.id },
      data: {
        status: "CONFIRMED",
        mcDoneAt: null,
        ...(reseed ? { seed: index + 1 } : {}),
      },
    });
  }
}
