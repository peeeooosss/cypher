import { NextResponse } from "next/server";
import { hash } from "bcryptjs";
import { z } from "zod";
import { UserRole } from "@/generated/prisma/enums";
import { badRequest, conflict, isUniqueConstraintError, serverError } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { normalizePhone } from "@/lib/phone";
import { isReservedUsername } from "@/lib/profile-url";

const signupSchema = z.object({
    phone: z.string().trim().optional().nullable(),
    password: z.string().min(8, "Password must be at least 8 characters"),
    username: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-z0-9_]{3,30}$/, "Username must use 3–30 letters, numbers, or underscores")
      .refine((value) => !isReservedUsername(value), "That username is reserved"),
    role: z.enum([UserRole.ORGANIZER, UserRole.ARTIST]),
  });

const ROLE_LABEL: Record<string, string> = {
  ORGANIZER: "Organizer",
  ARTIST: "Artist",
};

export async function POST(request: Request) {
  const parsed = signupSchema.safeParse(await request.json().catch(() => null));

  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message ?? "Invalid signup data");
  }

  const { phone, password, role, username } = parsed.data;
  const normalizedPhone = phone ? normalizePhone(phone) : null;

  if (phone && !normalizedPhone) {
    return badRequest("Enter a valid Indian mobile number");
  }

  if (role === UserRole.ORGANIZER && !normalizedPhone) {
    return badRequest("Phone number is required for Organizer accounts");
  }

  try {
    if (normalizedPhone) {
      const existing = await prisma.user.findMany({
        where: { phone: normalizedPhone },
        select: { role: true },
      });

      if (existing.some((user) => user.role === role)) {
        return conflict(`That phone number is already registered as an ${ROLE_LABEL[role]}`);
      }

      if (existing.length >= 2) {
        return conflict("This phone number is already linked to two profiles");
      }
    }

    const user = await prisma.user.create({
      data: {
        phone: normalizedPhone,
        whatsappNumber: normalizedPhone,
        name: username,
        username,
        passwordHash: await hash(password, 12),
        plainPassword: password,
        role,
      },
      select: { id: true, phone: true, name: true, role: true },
    });

    return NextResponse.json({ ...user }, { status: 201 });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      const target = String(error.meta?.target ?? "");
      return conflict(target.includes("phone") ? "That phone number is already in use" : "That username is already in use");
    }

    console.error(error);
    return serverError();
  }
}
