import type { Prisma } from "@/generated/prisma/client";
import { type UserRole } from "@/generated/prisma/enums";
import { authPrisma } from "@/lib/prisma";
import { normalizePhone } from "@/lib/phone";
import { withPgRetry } from "@/lib/db-retry";

export type AuthCandidate = {
  id: string;
  email: string | null;
  phone: string | null;
  name: string | null;
  role: UserRole;
  avatarUrl: string | null;
  passwordHash: string | null;
  credentialsVersion: number;
};

const CANDIDATE_SELECT = {
  id: true,
  email: true,
  phone: true,
  name: true,
  role: true,
  avatarUrl: true,
  passwordHash: true,
  credentialsVersion: true,
} as const;

export function normalizeLoginUsername(input: string): string | null {
  const username = input.trim().toLowerCase().replace(/^@+/, "");
  return /^[a-z0-9_]{3,30}$/.test(username) ? username : null;
}

export async function findAuthCandidates(identifier: string): Promise<AuthCandidate[]> {
  const trimmed = identifier.trim();
  const phone = normalizePhone(trimmed);
  const username = normalizeLoginUsername(trimmed);

  const conditions: Prisma.UserWhereInput[] = [];
  if (phone) conditions.push({ phone });
  if (username) conditions.push({ username, role: "ARTIST" });
  if (trimmed.includes("@")) conditions.push({ email: trimmed.toLowerCase() });

  if (conditions.length === 0) return [];

  return withPgRetry(() =>
    authPrisma.user.findMany({
      where: { OR: conditions },
      select: CANDIDATE_SELECT,
    }),
  );
}
