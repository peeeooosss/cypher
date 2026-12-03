import { NextResponse } from "next/server";
import { z } from "zod";
import { badRequest, forbidden, notFound, serverError, unauthorized } from "@/lib/api";
import { getCurrentUser } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import type { Prisma } from "@/generated/prisma/client";
import {
  getArtistChatAccess,
  getOrganizerChatAccess,
  isArtistMarketplaceActive,
  isGigOpenForChat,
} from "@/lib/chat-access";

const directConversationSchema = z.object({
  artistId: z.string().cuid(),
  gigId: z.string().cuid(),
  body: z.string().trim().min(1).max(2000),
});

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return unauthorized();

    const where: Prisma.ConversationWhereInput =
      user.role === "ORGANIZER"
        ? { organizerId: user.id }
        : user.role === "ARTIST"
          ? { artistId: user.id }
          : { OR: [{ organizerId: user.id }, { artistId: user.id }] };

    if (user.role === "ORGANIZER") {
      const access = await getOrganizerChatAccess(user.id);
      if (!access.enabled) {
        return NextResponse.json([], { headers: { "Cache-Control": "no-store" } });
      }
    }

    if (user.role === "ARTIST") {
      const access = await getArtistChatAccess(user.id);
      if (!access.active) {
        where.unlockedAt = { not: null };
      }
    }

    const conversations = await prisma.conversation.findMany({
      where,
      include: {
        gig: { select: { id: true, title: true } },
        organizer: { select: { id: true, name: true } },
        artist: { select: { id: true, name: true } },
        messages: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { body: true, createdAt: true, senderId: true },
        },
        _count: {
          select: {
            messages: {
              where: {
                senderId: { not: user.id },
                readAt: null,
              },
            },
          },
        },
      },
      orderBy: { updatedAt: "desc" },
    });

    const applicationIds = conversations
      .map((c) => c.applicationId)
      .filter((id): id is string => id != null);

    const agreements = await prisma.gigAgreement.findMany({
      where: {
        applicationId: applicationIds.length > 0 ? { in: applicationIds } : { in: ["__none__"] },
      },
      select: { applicationId: true, id: true, status: true, connectionPaymentStatus: true },
    });

    const agreementByAppId = new Map(agreements.map((a) => [a.applicationId, a]));

    const payload = conversations.map((c) => {
      const agreement = c.applicationId ? agreementByAppId.get(c.applicationId) : undefined;
      return {
        id: c.id,
        gigTitle: c.gig?.title ?? null,
        organizerName: c.organizer.name ?? "Organizer",
        artistName: c.artist.name ?? "Artist",
        otherParty: user.id === c.organizerId ? (c.artist.name ?? "Artist") : (c.organizer.name ?? "Organizer"),
        lastMessage: c.messages[0] ?? null,
        unlocked: c.unlockedAt !== null,
        agreementId: agreement?.id ?? null,
        unreadCount: c._count.messages,
      };
    });

    return NextResponse.json(payload, {
      headers: {
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error(error);
    return serverError();
  }
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return unauthorized();
    if (user.role !== "ORGANIZER") return forbidden();

    const parsed = directConversationSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? "Invalid message");
    const { artistId, gigId, body } = parsed.data;

    const [organizerAccess, artist, gig] = await Promise.all([
      getOrganizerChatAccess(user.id),
      prisma.user.findFirst({
        where: { id: artistId, role: "ARTIST", isSuspended: false },
        select: { id: true, gigWorkExpiresAt: true },
      }),
      prisma.gig.findFirst({
        where: { id: gigId, organizerId: user.id },
        select: { id: true, feePaid: true, status: true },
      }),
    ]);

    if (!organizerAccess.enabled) {
      return NextResponse.json(
        { error: "Publish and pay for a gig before messaging artists." },
        { status: 403 },
      );
    }
    if (!artist) return notFound("Artist");
    if (!isArtistMarketplaceActive(artist.gigWorkExpiresAt)) {
      return NextResponse.json(
        { error: "This artist has not enabled marketplace access yet." },
        { status: 403 },
      );
    }
    if (!gig) return notFound("Gig");
    if (!isGigOpenForChat(gig)) {
      return NextResponse.json(
        { error: "Choose a published, paid gig before messaging this artist." },
        { status: 403 },
      );
    }

    const existing = await prisma.conversation.findFirst({
      where: { organizerId: user.id, artistId: artist.id, gigId: gig.id, applicationId: null },
      select: { id: true, unlockedAt: true },
    });

    const conversationId = await prisma.$transaction(async (tx) => {
      const conversation = existing
        ? await tx.conversation.update({
            where: { id: existing.id },
            data: {
              status: "OPEN",
              unlockedAt: existing.unlockedAt ?? new Date(),
              updatedAt: new Date(),
            },
            select: { id: true },
          })
        : await tx.conversation.create({
            data: {
              organizerId: user.id,
              artistId: artist.id,
              gigId: gig.id,
              status: "OPEN",
              unlockedAt: new Date(),
            },
            select: { id: true },
          });

      await tx.message.create({
        data: {
          conversationId: conversation.id,
          senderId: user.id,
          body,
        },
      });

      return conversation.id;
    });

    return NextResponse.json({ conversationId }, { status: 201 });
  } catch (error) {
    console.error(error);
    return serverError();
  }
}
