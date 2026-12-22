import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { badRequest, serverError } from "@/lib/api";
import { normalizeLoginUsername } from "@/lib/login-identifier";

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => null);
    const raw = typeof body?.identifier === "string"
      ? body.identifier
      : typeof body?.phone === "string"
        ? body.phone
        : "";
    const trimmed = raw.trim();
    const phone = trimmed.replace(/\D/g, "");
    const username = normalizeLoginUsername(trimmed);

    if (phone.length !== 10 && !username) {
      return badRequest("Enter a valid 10-digit mobile number or username.");
    }

    const user = phone.length === 10
      ? await prisma.user.findFirst({
          where: {
            OR: [
              { phone: phone },
              { phone: `+91${phone}` },
              { phone: { endsWith: phone } },
            ],
          },
          select: { id: true },
        })
      : await prisma.user.findFirst({
          where: { username, role: "ARTIST" },
          select: { id: true },
        });

    if (!user) {
      return NextResponse.json({ exists: false }, { status: 404 });
    }

    return NextResponse.json({ exists: true });
  } catch (error) {
    console.error("forgot-password lookup error", error);
    return serverError();
  }
}
