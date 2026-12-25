import { NextResponse } from "next/server";
import { z } from "zod";
import { Skill } from "@/generated/prisma/enums";
import { badRequest, conflict, forbidden, isUniqueConstraintError, serverError, unauthorized } from "@/lib/api";
import { getCurrentUser } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { Prisma } from "@/generated/prisma/client";
import { normalizePhone } from "@/lib/phone";
import { CREDENTIALS_VERSION_BUMP, phoneConflictResponse } from "@/lib/credential-updates";
import { isReservedUsername } from "@/lib/profile-url";

const nullableString = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .optional()
    .transform((value) => (value === "" ? null : value));

const socialLinksSchema = z.object({
  instagram: z.string().url().nullable().optional(),
  facebook: z.string().url().nullable().optional(),
  youtube: z.string().url().nullable().optional(),
  soundcloud: z.string().url().nullable().optional(),
  twitter: z.string().url().nullable().optional(),
}).nullable().optional();

const usernameSchema = z
  .string()
  .trim()
  .transform((value) => value.toLowerCase().replace(/^@+/, ""))
  .pipe(
    z
      .string()
      .regex(/^[a-z0-9_]{3,30}$/, "Username must use 3–30 letters, numbers, or underscores")
      .refine((value) => !isReservedUsername(value), "That username is reserved"),
  );

const updateMeSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  username: usernameSchema.optional(),
  phone: z.string().nullable().optional(),
  upiId: nullableString(120),
  whatsappNumber: nullableString(20),
  style: nullableString(80),
  crew: nullableString(120),
  city: nullableString(120),
  country: nullableString(120),
  experience: nullableString(50),
  keywords: nullableString(500),
  referral: nullableString(200),
  skills: z.array(z.enum(Skill)).max(20).optional(),
  minJudgingPricePerDay: z.number().int().min(0).max(1000000).nullable().optional(),
  minWorkshopPricePerDay: z.number().int().min(0).max(1000000).nullable().optional(),
  isProfilePublic: z.boolean().optional(),
  bio: nullableString(5000),
  hourlyRate: z.number().int().min(0).max(1000000).nullable().optional(),
  responseTime: nullableString(100),
  socialLinks: socialLinksSchema,
});

export async function PATCH(request: Request) {
  try {
    const user = await getCurrentUser();

    if (!user) {
      return unauthorized();
    }

    const parsed = updateMeSchema.safeParse(await request.json().catch(() => null));

    if (!parsed.success) {
      return badRequest(parsed.error.issues[0]?.message ?? "Invalid data");
    }

    const { socialLinks, ...rest } = parsed.data;
    const data = { ...rest };
    if (data.username !== undefined) {
      const taken = await prisma.user.count({
        where: { username: data.username, NOT: { id: user.id } },
      });
      if (taken > 0) {
        return conflict("That username is already in use");
      }
    }
    if (data.phone !== undefined) {
      if (user.role !== "ARTIST") {
        return forbidden();
      }

      const rawPhone = data.phone?.trim() ?? "";
      const normalized = rawPhone ? normalizePhone(rawPhone) : null;
      if (rawPhone && !normalized) {
        return badRequest("Enter a valid 10-digit mobile number.");
      }

      if (normalized) {
        const conflictResponse = await phoneConflictResponse(normalized, user.id);
        if (conflictResponse) return conflictResponse;
      }

      const current = await prisma.user.findUnique({
        where: { id: user.id },
        select: { phone: true, whatsappNumber: true },
      });
      const whatsappMatchesPhone = Boolean(current?.whatsappNumber && current.whatsappNumber === current.phone);

      data.phone = normalized;
      if (normalized && (!current?.whatsappNumber || whatsappMatchesPhone)) {
        data.whatsappNumber = normalized;
      } else if (!normalized && whatsappMatchesPhone) {
        data.whatsappNumber = null;
      }
    }

    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        ...data,
        ...(data.phone !== undefined ? { credentialsVersion: CREDENTIALS_VERSION_BUMP } : {}),
        ...(socialLinks !== undefined
          ? { socialLinks: socialLinks === null ? Prisma.DbNull : socialLinks }
          : {}),
      },
      select: {
        id: true,
        name: true,
        username: true,
        phone: true,
        email: true,
        upiId: true,
        whatsappNumber: true,
        style: true,
        crew: true,
        city: true,
        country: true,
        experience: true,
        keywords: true,
        referral: true,
        skills: true,
        minJudgingPricePerDay: true,
        minWorkshopPricePerDay: true,
        avatarUrl: true,
        isProfilePublic: true,
        bio: true,
        coverUrl: true,
        hourlyRate: true,
        responseTime: true,
        socialLinks: true,
      },
    });

    return NextResponse.json(updated);
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return conflict("That phone number or username is already in use");
    }
    console.error(error);
    return serverError();
  }
}
