import { NextResponse } from "next/server";
import { compare } from "bcryptjs";
import { z } from "zod";
import { badRequest } from "@/lib/api";
import { findAuthCandidates } from "@/lib/login-identifier";

const checkSchema = z.object({
  identifier: z.string().trim().min(3),
  password: z.string().min(1),
});

export async function POST(request: Request) {
  const parsed = checkSchema.safeParse(await request.json().catch(() => null));

  if (!parsed.success) {
    return badRequest("Enter a valid phone number or username and password");
  }

  const { identifier, password } = parsed.data;

  const candidates = await findAuthCandidates(identifier);

  const matches = [];
  for (const candidate of candidates) {
    if (candidate.passwordHash && (await compare(password, candidate.passwordHash))) {
      matches.push({
        id: candidate.id,
        name: candidate.name,
        email: candidate.email,
        phone: candidate.phone,
        role: candidate.role,
        avatarUrl: candidate.avatarUrl,
      });
    }
  }

  return NextResponse.json({ matches });
}
