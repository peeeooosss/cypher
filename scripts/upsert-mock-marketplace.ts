import { PrismaPg } from "@prisma/adapter-pg";
import { hash } from "bcryptjs";
import { GigStatus, Skill, UserRole } from "../src/generated/prisma/enums";
import { PrismaClient } from "../src/generated/prisma/client";
import { DEMO_ARTIST_PASSWORD, upsertDemoArtists } from "./demo-artist-data";

const connectionString = process.env.DIRECT_URL ?? process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL must be configured");

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

const password = process.env.SEED_PASSWORD ?? "Cypher@2026";
const passwordHash = await hash(password, 12);
const now = new Date();
const expiresAt = new Date(now);
expiresAt.setMonth(expiresAt.getMonth() + 3);

const mockOrganizerEmail = "mock-organizer@joincyphr.in";
const mockOrganizerPhone = "+919810000099";
const mockGigTitle = "Mock Gig: Hip-Hop Workshop";

const organizer =
  (await prisma.user.findUnique({ where: { email: mockOrganizerEmail } })) ??
  (await prisma.user.create({
    data: {
      email: mockOrganizerEmail,
      name: "CYPHR Mock Organizer",
      role: UserRole.ORGANIZER,
      passwordHash,
      phone: mockOrganizerPhone,
      whatsappNumber: mockOrganizerPhone,
      emailVerifiedAt: now,
      studioName: "CYPHR Test Studio",
      city: "Mumbai",
      country: "India",
      bio: "Mock organizer for testing gigs, marketplace messaging, and chat notifications.",
    },
  }));

await prisma.user.update({
  where: { id: organizer.id },
  data: {
    name: "CYPHR Mock Organizer",
    role: UserRole.ORGANIZER,
    passwordHash,
    phone: mockOrganizerPhone,
    whatsappNumber: mockOrganizerPhone,
    emailVerifiedAt: organizer.emailVerifiedAt ?? now,
    studioName: "CYPHR Test Studio",
    city: "Mumbai",
    country: "India",
    bio: "Mock organizer for testing gigs, marketplace messaging, and chat notifications.",
  },
});

const existingGig = await prisma.gig.findFirst({
  where: { organizerId: organizer.id, title: mockGigTitle },
  select: { id: true },
});

const gig = existingGig
  ? await prisma.gig.update({
      where: { id: existingGig.id },
      data: {
        title: mockGigTitle,
        description:
          "A paid mock gig for testing the full workflow: artist messaging, unread notifications, proposals, agreements, and organizer chat.",
        skillsRequired: [Skill.DANCER, Skill.CHOREOGRAPHER],
        location: "Mumbai",
        budget: 15000,
        currency: "INR",
        startsAt: new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000),
        status: GigStatus.OPEN,
        feePaid: true,
        feePaidAt: now,
        feePaymentStatus: "VERIFIED",
        feePaymentMethod: "MOCK",
        feePaymentVerifiedBy: "mock-setup",
      },
      select: { id: true, title: true },
    })
  : await prisma.gig.create({
      data: {
        organizerId: organizer.id,
        title: mockGigTitle,
        description:
          "A paid mock gig for testing the full workflow: artist messaging, unread notifications, proposals, agreements, and organizer chat.",
        skillsRequired: [Skill.DANCER, Skill.CHOREOGRAPHER],
        location: "Mumbai",
        budget: 15000,
        currency: "INR",
        startsAt: new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000),
        status: GigStatus.OPEN,
        feePaid: true,
        feePaidAt: now,
        feePaymentStatus: "VERIFIED",
        feePaymentMethod: "MOCK",
        feePaymentVerifiedBy: "mock-setup",
      },
      select: { id: true, title: true },
    });

let switchArtist = await prisma.user.findFirst({
  where: {
    OR: [{ username: "peeeooosss" }, { name: "SWITCH", role: UserRole.ARTIST }],
  },
  select: { id: true, name: true, username: true, phone: true },
});

if (!switchArtist) {
  switchArtist = await prisma.user.create({
    data: {
      email: "switch@joincyphr.in",
      name: "SWITCH",
      username: "peeeooosss",
      role: UserRole.ARTIST,
      passwordHash,
      phone: "+919864854481",
      whatsappNumber: "+919864854481",
      emailVerifiedAt: now,
      city: "Mumbai",
      country: "India",
      style: "Hip-Hop",
      experience: "PRO",
      isProfilePublic: true,
    },
    select: { id: true, name: true, username: true, phone: true },
  });
}

await prisma.user.update({
  where: { id: switchArtist.id },
  data: {
    gigWorkPaymentStatus: "VERIFIED",
    gigWorkPaidAt: now,
    gigWorkEnabledAt: now,
    gigWorkExpiresAt: expiresAt,
    gigWorkPaymentMethod: "MOCK",
    gigWorkPaymentVerifiedBy: "mock-setup",
  },
});

const existingConversation = await prisma.conversation.findFirst({
  where: {
    organizerId: organizer.id,
    artistId: switchArtist.id,
    gigId: gig.id,
    applicationId: null,
  },
  select: { id: true },
});

const conversation = existingConversation
  ? await prisma.conversation.update({
      where: { id: existingConversation.id },
      data: { status: "OPEN", unlockedAt: existingConversation.id ? now : undefined },
      select: { id: true },
    })
  : await prisma.conversation.create({
      data: {
        organizerId: organizer.id,
        artistId: switchArtist.id,
        gigId: gig.id,
        status: "OPEN",
        unlockedAt: now,
      },
      select: { id: true },
    });

const messageCount = await prisma.message.count({
  where: { conversationId: conversation.id },
});

if (messageCount === 0) {
  await prisma.message.create({
    data: {
      conversationId: conversation.id,
      senderId: organizer.id,
      body: `Hi ${switchArtist.name ?? "SWITCH"}, we'd love to book you for the mock gig. Are you available?`,
    },
  });
}

const demoArtists = await upsertDemoArtists(prisma, { passwordHash, now, expiresAt });

console.log("=== Mock marketplace workflow ready ===");
console.log(`organizer: ${organizer.email}`);
console.log(`phone    : ${mockOrganizerPhone}`);
console.log(`password : ${password}`);
console.log(`gig      : ${gig.title} (${gig.id})`);
console.log(`artist   : ${switchArtist.name ?? "SWITCH"} (@${switchArtist.username ?? "peeeooosss"})`);
console.log(`market   : VERIFIED until ${expiresAt.toISOString()}`);
console.log(`chat     : ${conversation.id}`);
console.log("");
console.log("=== Demo artist portfolios ===");
for (const a of demoArtists) {
  console.log(`${a.name} (@${a.username})`);
  console.log(`  email   : ${a.email}`);
  console.log(`  phone   : ${a.phone.replace(/^\+91/, "")}`);
  console.log(`  password: ${a.password}`);
  console.log(`  profile : /artist/${a.username}`);
}
console.log("");
console.log("=== Mock login credentials ===");
console.log(`admin          : 9810000000 / ${DEMO_ARTIST_PASSWORD}`);
console.log(`organizer      : 9810000001 / ${DEMO_ARTIST_PASSWORD}`);
console.log(`organizer2     : 9810000002 / ${DEMO_ARTIST_PASSWORD}`);
console.log(`mock organizer : 9810000099 / ${password}`);
console.log(`SWITCH artist  : 9864854481 / @Brock000`);
for (const a of demoArtists) {
  console.log(`${a.username.padEnd(14)}: ${a.phone.replace(/^\+91/, "")} / ${a.password}`);
}

await prisma.$disconnect();
