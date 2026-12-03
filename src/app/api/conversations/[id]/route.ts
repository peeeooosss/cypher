import { NextResponse } from "next/server";
import { z } from "zod";
import { badRequest, forbidden, notFound, serverError, unauthorized } from "@/lib/api";
import { getCurrentUser } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { getArtistChatAccess, getOrganizerChatAccess } from "@/lib/chat-access";

type Context = { params: Promise<{ id: string }> };

export async function GET(_: Request, { params }: Context) {
  try {
    const { id } = await params;
    const user = await getCurrentUser();
    if (!user) return unauthorized();

    const conversation = await prisma.conversation.findFirst({
      where: { id, OR: [{ organizerId: user.id }, { artistId: user.id }] },
      include: {
        gig: { select: { id: true, title: true } },
        organizer: { select: { id: true, name: true, email: true, upiId: true } },
        artist: { select: { id: true, name: true, email: true } },
        messages: {
          orderBy: { createdAt: "asc" },
          select: { id: true, senderId: true, body: true, createdAt: true },
        },
      },
    });

    if (!conversation) return notFound("Conversation");

    if (user.role === "ORGANIZER") {
      const access = await getOrganizerChatAccess(user.id);
      if (!access.enabled) {
        return NextResponse.json({ error: "Publish and pay for a gig to use chat." }, { status: 403 });
      }
    } else if (user.role === "ARTIST") {
      const access = await getArtistChatAccess(user.id);
      if (!access.active && !conversation.unlockedAt) {
        return NextResponse.json(
          { error: "Enable marketplace access to unlock this conversation." },
          { status: 403 },
        );
      }
    }

    const otherParty =
      user.id === conversation.organizerId
        ? conversation.artist.name ?? "Artist"
        : conversation.organizer.name ?? "Organizer";

    if (!conversation.unlockedAt) {
      const agreement = conversation.applicationId
        ? await prisma.gigAgreement.findUnique({
            where: { applicationId: conversation.applicationId },
            select: {
              id: true,
              status: true,
              connectionPaymentStatus: true,
              connectionPaymentMethod: true,
              connectionPaymentSentAt: true,
              connectionPaidAt: true,
            },
          })
        : null;

      return NextResponse.json({
        id: conversation.id,
        gigTitle: conversation.gig?.title ?? null,
        otherParty,
        organizerName: conversation.organizer.name ?? "Organizer",
        artistName: conversation.artist.name ?? "Artist",
        messages: [],
        myId: user.id,
        locked: true,
        agreement: agreement
          ? {
              id: agreement.id,
              status: agreement.status,
              connectionPaymentStatus: agreement.connectionPaymentStatus,
              connectionPaymentMethod: agreement.connectionPaymentMethod,
              connectionPaymentSentAt: agreement.connectionPaymentSentAt,
              connectionPaidAt: agreement.connectionPaidAt,
            }
          : null,
      });
    }

    await prisma.message.updateMany({
      where: { conversationId: id, senderId: { not: user.id }, readAt: null },
      data: { readAt: new Date() },
    });

    return NextResponse.json({
      id: conversation.id,
      gigTitle: conversation.gig?.title ?? null,
      otherParty,
      organizerName: conversation.organizer.name ?? "Organizer",
      artistName: conversation.artist.name ?? "Artist",
      messages: conversation.messages,
      myId: user.id,
      locked: false,
      agreement: null,
    });
  } catch (error) {
    console.error(error);
    return serverError();
  }
}

const sendSchema = z.object({
  body: z.string().trim().min(1).max(2000),
});

export async function POST(request: Request, { params }: Context) {
  try {
    const { id } = await params;
    const user = await getCurrentUser();
    if (!user) return unauthorized();

    const conversation = await prisma.conversation.findFirst({
      where: { id, OR: [{ organizerId: user.id }, { artistId: user.id }] },
      select: { id: true, unlockedAt: true },
    });
    if (!conversation) return forbidden();

    if (user.role === "ORGANIZER") {
      const access = await getOrganizerChatAccess(user.id);
      if (!access.enabled) {
        return NextResponse.json({ error: "Publish and pay for a gig to use chat." }, { status: 403 });
      }
    } else if (user.role === "ARTIST") {
      const access = await getArtistChatAccess(user.id);
      if (!access.active && !conversation.unlockedAt) {
        return NextResponse.json(
          { error: "Enable marketplace access to reply to this conversation." },
          { status: 403 },
        );
      }
    }

    if (!conversation.unlockedAt) {
      return NextResponse.json(
        { error: "This chat unlocks after the connection fee is paid." },
        { status: 403 },
      );
    }

    const parsed = sendSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? "Invalid message");

    const message = await prisma.message.create({
      data: {
        conversationId: id,
        senderId: user.id,
        body: parsed.data.body,
      },
      select: { id: true, senderId: true, body: true, createdAt: true },
    });

    await prisma.conversation.update({ where: { id }, data: { updatedAt: new Date() } });

    return NextResponse.json(message, { status: 201 });
  } catch (error) {
    console.error(error);
    return serverError();
  }
}
