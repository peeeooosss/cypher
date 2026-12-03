import { prisma } from "@/lib/prisma";

export function isArtistMarketplaceActive(gigWorkExpiresAt: Date | null | undefined): boolean {
  return gigWorkExpiresAt != null && gigWorkExpiresAt.getTime() > Date.now();
}

export function isGigOpenForChat(gig: { feePaid: boolean; status: string } | null | undefined): boolean {
  return gig != null && gig.feePaid && gig.status !== "CLOSED";
}

export async function getOrganizerChatAccess(organizerId: string) {
  const paidGigCount = await prisma.gig.count({
    where: { organizerId, feePaid: true },
  });
  return { enabled: paidGigCount > 0, paidGigCount };
}

export async function getArtistChatAccess(artistId: string) {
  const artist = await prisma.user.findUnique({
    where: { id: artistId },
    select: { gigWorkExpiresAt: true },
  });
  const expiresAt = artist?.gigWorkExpiresAt ?? null;
  return { active: isArtistMarketplaceActive(expiresAt), expiresAt };
}

export async function hasUnlockedArtistConversation(artistId: string): Promise<boolean> {
  const count = await prisma.conversation.count({
    where: { artistId, unlockedAt: { not: null } },
  });
  return count > 0;
}
