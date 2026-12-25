import { NextResponse } from "next/server";
import { conflict } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { withPgRetry } from "@/lib/db-retry";

export const CREDENTIALS_VERSION_BUMP = { increment: 1 } as const;

export async function phoneConflictResponse(
  phone: string,
  excludeUserId?: string,
): Promise<NextResponse | null> {
  const existing = await withPgRetry(() =>
    prisma.user.findFirst({
      where: {
        phone,
        ...(excludeUserId ? { NOT: { id: excludeUserId } } : {}),
      },
      select: { id: true },
    }),
  );

  if (existing) {
    return conflict("That phone number is already used by another account");
  }

  return null;
}
