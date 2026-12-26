import { NextResponse } from "next/server";
import { z } from "zod";
import { badRequest, forbidden, notFound, serverError, unauthorized } from "@/lib/api";
import { getCurrentUser } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { emitToSocket } from "@/lib/socket-emit";

type Context = { params: Promise<{ eventId: string }> };

const ReorderSchema = z.object({
  categoryId: z.string().cuid(),
  registrationIds: z.array(z.string().cuid()).max(5000),
});

export async function POST(request: Request, { params }: Context) {
  try {
    const { eventId } = await params;
    const user = await getCurrentUser();
    if (!user) return unauthorized();

    const event = await prisma.event.findUnique({
      where: { id: eventId },
      select: { organizerId: true, categories: { select: { id: true } } },
    });
    if (!event) return notFound("Event");
    if (event.organizerId !== user.id) return forbidden();

    const body = await request.json().catch(() => null);
    const parsed = ReorderSchema.safeParse(body);
    if (!parsed.success) return badRequest("Invalid reorder payload");

    const { categoryId, registrationIds } = parsed.data;
    if (!event.categories.some((c) => c.id === categoryId)) {
      return notFound("Category");
    }

    const existing = await prisma.registration.findMany({
      where: { categoryId },
      select: { id: true },
    });
    const existingIds = new Set(existing.map((r) => r.id));
    if (registrationIds.length !== existingIds.size || registrationIds.some((id) => !existingIds.has(id))) {
      return badRequest("Registration list does not match this category");
    }

    await prisma.$transaction(async (tx) => {
      for (const [index, id] of registrationIds.entries()) {
        await tx.registration.update({
          where: { id },
          data: { callOrder: index + 1 },
        });
      }
    });

    await emitToSocket(eventId, "registrations_reordered", { categoryId });
    return NextResponse.json({ ok: true, count: registrationIds.length });
  } catch (error) {
    console.error(error);
    return serverError();
  }
}
