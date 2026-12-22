import { type UserRole } from "@/generated/prisma/enums";
import { prisma } from "@/lib/prisma";
import { normalizePhone } from "@/lib/phone";

export type AuthCandidate = {
  id: string;
  email: string | null;
  phone: string | null;
  name: string | null;
  role: UserRole;
  avatarUrl: string | null;
  passwordHash: string | null;
};

const CANDIDATE_SELECT = {
  id: true,
  email: true,
  phone: true,
  name: true,
  role: true,
  avatarUrl: true,
  passwordHash: true,
} as const;

export function normalizeLoginUsername(input: string): string | null {
  const username = input.trim().toLowerCase().replace(/^@+/, "");
  return /^[a-z0-9_]{3,30}$/.test(username) ? username : null;
}

export async function findAuthCandidates(identifier: string): Promise<AuthCandidate[]> {
  const trimmed = identifier.trim();
  const phone = normalizePhone(trimmed);
  const username = normalizeLoginUsername(trimmed);

  const [byPhone, byUsername] = await Promise.all([
    phone
      ? prisma.user.findMany({ where: { phone }, select: CANDIDATE_SELECT })
      : Promise.resolve([]),
    username
      ? prisma.user.findMany({ where: { username, role: "ARTIST" }, select: CANDIDATE_SELECT })
      : Promise.resolve([]),
  ]);

  const candidates = new Map<string, AuthCandidate>();
  for (const candidate of [...byPhone, ...byUsername]) {
    candidates.set(candidate.id, candidate);
  }

  if (candidates.size === 0 && trimmed.includes("@")) {
    const emailUser = await prisma.user.findUnique({
      where: { email: trimmed.toLowerCase() },
      select: CANDIDATE_SELECT,
    });
    if (emailUser) candidates.set(emailUser.id, emailUser);
  }

  return Array.from(candidates.values());
}
