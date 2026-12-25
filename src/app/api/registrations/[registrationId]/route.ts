import { NextResponse } from "next/server";
import { z } from "zod";
import { RegistrationMemberStatus, RegistrationStatus } from "@/generated/prisma/enums";
import { badRequest, conflict, forbidden, isUniqueConstraintError, notFound, serverError, unauthorized } from "@/lib/api";
import { getCurrentUser } from "@/lib/rbac";
import { normalizePhone } from "@/lib/phone";
import { CREDENTIALS_VERSION_BUMP, phoneConflictResponse } from "@/lib/credential-updates";
import { prisma } from "@/lib/prisma";

const updateRegistrationSchema = z.object({
  status: z.enum(RegistrationStatus).optional(),
  paid: z.boolean().optional(),
  paidClaimed: z.literal(true).optional(),
  address: z.string().trim().max(240).nullable().optional(),
  seed: z.number().int().min(0).optional(),
  teamName: z.string().trim().max(120).nullable().optional(),
  choreographerName: z.string().trim().max(120).nullable().optional(),
  age: z.number().int().min(1).max(120).nullable().optional(),
  auditionCity: z.string().trim().max(120).nullable().optional(),
  style: z.string().trim().max(80).nullable().optional(),
  crew: z.string().trim().max(120).nullable().optional(),
  city: z.string().trim().max(120).nullable().optional(),
  country: z.string().trim().max(120).nullable().optional(),
  experience: z.string().trim().max(50).nullable().optional(),
  referral: z.string().trim().max(200).nullable().optional(),
  user: z.object({
    name: z.string().trim().min(1).max(120).optional(),
    phone: z.string().nullable().optional(),
    whatsappNumber: z.string().trim().max(20).nullable().optional(),
  }).optional(),
});

type RegistrationRouteContext = { params: Promise<{ registrationId: string }> };

export async function DELETE(_request: Request, { params }: RegistrationRouteContext) {
  const { registrationId } = await params;

  if (!z.string().cuid().safeParse(registrationId).success) {
    return notFound("Registration");
  }

  try {
    const user = await getCurrentUser();

    if (!user) {
      return unauthorized();
    }

    const registration = await prisma.registration.findUnique({
      where: { id: registrationId },
      include: {
        category: { include: { event: { select: { organizerId: true } } } },
      },
    });

    if (!registration) {
      return notFound("Registration");
    }

    if (registration.category.event.organizerId !== user.id && user.role !== "ADMIN") {
      return forbidden();
    }

    await prisma.registration.delete({ where: { id: registrationId } });

    return NextResponse.json({ id: registrationId });
  } catch (error) {
    console.error(error);
    return serverError();
  }
}

export async function PATCH(request: Request, { params }: RegistrationRouteContext) {
  const { registrationId } = await params;

  if (!z.string().cuid().safeParse(registrationId).success) {
    return notFound("Registration");
  }

  try {
    const user = await getCurrentUser();

    if (!user) {
      return unauthorized();
    }

    const registration = await prisma.registration.findUnique({
      where: { id: registrationId },
      include: {
        category: { include: { event: { select: { organizerId: true } } } },
        members: true,
      },
    });

    if (!registration) {
      return notFound("Registration");
    }

    const isOwner = registration.userId === user.id;
    const isEventOrganizer = registration.category.event.organizerId === user.id;

    if (!isOwner && !isEventOrganizer) {
      return forbidden();
    }

    const parsed = updateRegistrationSchema.safeParse(await request.json().catch(() => null));

    if (!parsed.success) {
      return badRequest(parsed.error.issues[0]?.message ?? "Invalid data");
    }

    if (isOwner && parsed.data.status && parsed.data.status !== RegistrationStatus.WITHDRAWN) {
      return forbidden();
    }

    if (isOwner && parsed.data.paid !== undefined) {
      return forbidden();
    }

    if (isOwner && parsed.data.paidClaimed !== undefined) {
      if (registration.paid || registration.paidClaimedAt) {
        return badRequest("Payment already reported for this registration");
      }
    }

    const updateData: Record<string, unknown> = {};
    const userUpdate: Record<string, unknown> = {};
    if (parsed.data.status) updateData.status = parsed.data.status;
    if (isEventOrganizer) {
      if (parsed.data.seed !== undefined) updateData.seed = parsed.data.seed;
      if (parsed.data.address !== undefined) updateData.address = parsed.data.address ?? null;
      for (const field of ["teamName", "choreographerName", "auditionCity"] as const) {
        if (parsed.data[field] !== undefined) updateData[field] = parsed.data[field] ?? null;
      }
      if (parsed.data.age !== undefined) updateData.age = parsed.data.age ?? null;
      if (parsed.data.user) {
        const target = await prisma.user.findUnique({
          where: { id: registration.userId },
          select: { role: true, phone: true, whatsappNumber: true },
        });
        if (!target) return notFound("Artist");
        if (parsed.data.user.name !== undefined) userUpdate.name = parsed.data.user.name;
        if (parsed.data.user.phone !== undefined) {
          const rawPhone = parsed.data.user.phone?.trim() ?? "";
          const normalized = rawPhone ? normalizePhone(rawPhone) : null;
          if (rawPhone && !normalized) {
            return badRequest("Enter a valid 10-digit mobile number.");
          }
          if (normalized) {
            const conflictResponse = await phoneConflictResponse(normalized, registration.userId);
            if (conflictResponse) return conflictResponse;
          }
          const whatsappMatchesPhone = Boolean(target.whatsappNumber && target.whatsappNumber === target.phone);
          userUpdate.phone = normalized;
          userUpdate.credentialsVersion = CREDENTIALS_VERSION_BUMP;
          if (normalized && (!target.whatsappNumber || whatsappMatchesPhone)) {
            userUpdate.whatsappNumber = normalized;
          } else if (!normalized && whatsappMatchesPhone) {
            userUpdate.whatsappNumber = null;
          }
        }
        if (parsed.data.user.whatsappNumber !== undefined) {
          userUpdate.whatsappNumber = parsed.data.user.whatsappNumber || null;
        }
      }
      if (parsed.data.paid !== undefined) {
        if (parsed.data.paid && registration.members.length > 0 && registration.members.some((member) => member.status !== RegistrationMemberStatus.ACCEPTED)) {
          return badRequest("Every invited team member must accept before payment can be confirmed");
        }
        updateData.paid = parsed.data.paid;
        updateData.paidAt = parsed.data.paid ? new Date() : null;
        updateData.rosterLockedAt = parsed.data.paid ? new Date() : null;
        if (parsed.data.paid) updateData.status = RegistrationStatus.CONFIRMED;
      }
    }
    for (const field of ["style", "crew", "city", "country", "experience", "referral"] as const) {
      if (parsed.data[field] !== undefined) updateData[field] = parsed.data[field] ?? null;
    }
    if (isOwner && parsed.data.paidClaimed !== undefined) {
      if (registration.members.length > 0 && registration.members.some((member) => member.status !== RegistrationMemberStatus.ACCEPTED)) {
        return badRequest("Every invited team member must accept before payment can be reported");
      }
      updateData.paidClaimedAt = new Date();
    }

    const updated = await prisma.$transaction(async (transaction) => {
      if (Object.keys(userUpdate).length > 0) {
        await transaction.user.update({
          where: { id: registration.userId },
          data: userUpdate,
        });
      }
      return transaction.registration.update({
        where: { id: registrationId },
        data: updateData,
        include: { category: { include: { event: { select: { id: true, title: true } } } } },
      });
    });

    return NextResponse.json(updated);
  } catch (error) {
    if (isUniqueConstraintError(error)) return conflict("One of these artists is already registered for this category");
    console.error(error);
    return serverError();
  }
}
