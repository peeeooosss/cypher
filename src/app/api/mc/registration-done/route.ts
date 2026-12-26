import { NextResponse } from "next/server";
import { z } from "zod";
import { badRequest, forbidden, notFound, serverError } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { emitToSocket } from "@/lib/socket-emit";
import { getStaffSession } from "@/lib/staff-codes";

const bodySchema = z.object({
  registrationId: z.string().cuid(),
  done: z.boolean(),
});

export async function POST(request: Request) {
  try {
    const session = await getStaffSession();
    if (!session) return forbidden();

    const parsed = bodySchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return badRequest("Provide a registration and done flag");

    const registration = await prisma.registration.findUnique({
      where: { id: parsed.data.registrationId },
      select: { id: true, categoryId: true },
    });
    if (!registration) return notFound("Registration");

    const category = await prisma.category.findUnique({
      where: { id: registration.categoryId },
      select: { id: true, eventId: true },
    });
    if (!category || category.eventId !== session.eventId) return forbidden();

    const updated = await prisma.registration.update({
      where: { id: registration.id },
      data: { mcDoneAt: parsed.data.done ? new Date() : null },
      select: { id: true, mcDoneAt: true },
    });

    await emitToSocket(session.eventId, "registration_done", {
      categoryId: category.id,
      registrationId: registration.id,
      done: updated.mcDoneAt != null,
    });

    return NextResponse.json({ ok: true, done: updated.mcDoneAt != null });
  } catch (error) {
    console.error(error);
    return serverError();
  }
}
