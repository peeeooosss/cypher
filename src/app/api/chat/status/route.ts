import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import {
  getArtistChatAccess,
  getOrganizerChatAccess,
  hasUnlockedArtistConversation,
} from "@/lib/chat-access";

export async function GET() {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json({ authenticated: false }, { status: 401 });
  }

  if (user.role === "ORGANIZER") {
    const access = await getOrganizerChatAccess(user.id);
    const unread = access.enabled
      ? await prisma.message.count({
          where: {
            conversation: { organizerId: user.id },
            senderId: { not: user.id },
            readAt: null,
          },
        })
      : 0;

    return NextResponse.json(
      {
        authenticated: true,
        role: user.role,
        enabled: access.enabled,
        unread,
        lockedTitle: "Chatbox locked",
        lockedMessage:
          "Publish and pay for a gig to message artists. Once a gig is live, your chatbox and artist message buttons unlock.",
        lockedHref: "/organizer/gigs",
        lockedCtaLabel: "Publish a gig",
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  if (user.role === "ARTIST") {
    const access = await getArtistChatAccess(user.id);
    const unlocked = access.active ? false : await hasUnlockedArtistConversation(user.id);
    const enabled = access.active || unlocked;
    const unread = enabled
      ? await prisma.message.count({
          where: {
            conversation: {
              artistId: user.id,
              ...(access.active ? {} : { unlockedAt: { not: null } }),
            },
            senderId: { not: user.id },
            readAt: null,
          },
        })
      : 0;

    return NextResponse.json(
      {
        authenticated: true,
        role: user.role,
        enabled,
        unread,
        lockedTitle: "Chatbox locked",
        lockedMessage:
          "Enable marketplace access for 3 months to message organizers and receive gig chats.",
        lockedHref: "/artist/gig-bill",
        lockedCtaLabel: "Enable marketplace",
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  return NextResponse.json(
    { authenticated: true, role: user.role, enabled: false, unread: 0 },
    { headers: { "Cache-Control": "no-store" } },
  );
}
