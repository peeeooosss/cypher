import { NextResponse } from "next/server";
import { badRequest, forbidden, notFound, serverError, unauthorized } from "@/lib/api";
import { clearCategoryCompetitionData, restoreCategoryRegistrations } from "@/lib/category-phase";
import { BATTLE_PHASE_TYPES, generateBracket, BracketError } from "@/lib/bracket";
import { getCurrentUser } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { emitToSocket } from "@/lib/socket-emit";

type Context = { params: Promise<{ categoryId: string }> };

export async function POST(_request: Request, { params }: Context) {
  try {
    const { categoryId } = await params;
    const user = await getCurrentUser();

    if (!user) return unauthorized();
    if (user.role !== "ORGANIZER") return forbidden();

    const category = await prisma.category.findUnique({
      where: { id: categoryId },
      include: {
        event: { select: { organizerId: true, id: true } },
        rounds: { orderBy: { order: "asc" } },
        _count: { select: { registrations: true } },
      },
    });

    if (!category) return notFound("Category");
    if (category.event.organizerId !== user.id) return forbidden();

    const firstPhase = category.rounds[0];
    if (!firstPhase) return badRequest("Add a phase before resetting this category");

    await prisma.$transaction(async (transaction) => {
      await clearCategoryCompetitionData(transaction, categoryId);
      await transaction.advancementAudit.deleteMany({ where: { categoryId } });
      await restoreCategoryRegistrations(transaction, categoryId, true);
      await transaction.roundFormat.updateMany({
        where: { categoryId },
        data: { phaseStatus: "PENDING" },
      });
      await transaction.roundFormat.update({
        where: { id: firstPhase.id },
        data: { phaseStatus: "ACTIVE" },
      });
      await transaction.category.update({
        where: { id: categoryId },
        data: { currentPhaseOrder: firstPhase.order },
      });
    });

    let matches: unknown[] = [];
    if (BATTLE_PHASE_TYPES.includes(firstPhase.type as (typeof BATTLE_PHASE_TYPES)[number])) {
      try {
        matches = await generateBracket(categoryId, user.id, firstPhase.id);
      } catch (error) {
        if (error instanceof BracketError) return badRequest(error.message);
        throw error;
      }
    }

    await emitToSocket(category.event.id, "phase_activated", {
      phaseId: firstPhase.id,
      phaseOrder: firstPhase.order,
      type: firstPhase.type,
      label: firstPhase.label,
      categoryId,
    });
    await emitToSocket(category.event.id, "leaderboard_update", { categoryId });

    return NextResponse.json({
      reset: true,
      phase: firstPhase,
      matches,
      registrationCount: category._count.registrations,
    });
  } catch (error) {
    console.error(error);
    return serverError();
  }
}
