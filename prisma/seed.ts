import { PrismaPg } from "@prisma/adapter-pg";
import { hash } from "bcryptjs";
import { PrismaClient } from "../src/generated/prisma/client";
import {
  UserRole,
  RoundType,
  Skill,
  EventType,
  CategoryFormat,
  GigStatus,
  RegistrationMemberRole,
  RegistrationMemberStatus,
} from "../src/generated/prisma/enums";
import { DEMO_ARTIST_PASSWORD, upsertDemoArtists } from "../scripts/demo-artist-data";

const password = process.env.SEED_PASSWORD ?? "Cypher@2026";
const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL must be configured");
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
const passwordHash = await hash(password, 12);
const now = new Date();

// ============================================================
// 1. WIPE — delete everything except admin user
// ============================================================
await prisma.gigApplication.deleteMany({});
await prisma.artistAchievement.deleteMany({});
await prisma.feedback.deleteMany({});
await prisma.scoreAuditLog.deleteMany({});
await prisma.battleTimer.deleteMany({});
await prisma.matchScore.deleteMany({});
await prisma.judgeAssignment.deleteMany({});
await prisma.dancerScore.deleteMany({});
await prisma.feedbackTemplate.deleteMany({});
await prisma.prizePool.deleteMany({});
await prisma.registrationMember.deleteMany({});
await prisma.registration.deleteMany({});
await prisma.judgeSlot.deleteMany({});
await prisma.roundFormat.deleteMany({});
await prisma.category.deleteMany({});
await prisma.battleMatch.deleteMany({});
await prisma.event.deleteMany({});
await prisma.gig.deleteMany({});
await prisma.user.deleteMany({});

console.log("Database wiped.");

// ============================================================
// 2. ADMIN — fresh after full wipe
// ============================================================
await prisma.user.upsert({
  where: { email: "admin@joincyphr.in" },
  update: {
    name: "CYPHR Admin",
    role: UserRole.ADMIN,
    passwordHash,
    emailVerifiedAt: now,
    phone: "+919810000000",
    whatsappNumber: "+919810000000",
  },
  create: {
    email: "admin@joincyphr.in",
    name: "CYPHR Admin",
    role: UserRole.ADMIN,
    passwordHash,
    emailVerifiedAt: now,
    phone: "+919810000000",
    whatsappNumber: "+919810000000",
  },
});

// ============================================================
// 3. ORGANIZERS
// ============================================================
const organizer1 = await prisma.user.create({
  data: {
    email: "organizer@joincyphr.in",
    name: "Mumbai Cypher Collective",
    role: UserRole.ORGANIZER,
    passwordHash,
    emailVerifiedAt: now,
    phone: "+919810000001",
    whatsappNumber: "+919810000001",
    upiId: "mumbaicypher@upi",
  },
});

const organizer2 = await prisma.user.create({
  data: {
    email: "organizer2@joincyphr.in",
    name: "Northeast Groove Society",
    role: UserRole.ORGANIZER,
    passwordHash,
    emailVerifiedAt: now,
    phone: "+919810000002",
    whatsappNumber: "+919810000002",
    upiId: "negroove@upi",
  },
});

const mockOrganizer = await prisma.user.create({
  data: {
    email: "mock-organizer@joincyphr.in",
    name: "CYPHR Mock Organizer",
    role: UserRole.ORGANIZER,
    passwordHash,
    emailVerifiedAt: now,
    phone: "+919810000099",
    whatsappNumber: "+919810000099",
    studioName: "CYPHR Test Studio",
    city: "Mumbai",
    country: "India",
    bio: "Mock organizer for testing gigs, marketplace messaging, and chat notifications.",
  },
});

// ============================================================
// 4. ARTISTS (20)
// ============================================================
const artistDefs: Array<{
  name: string;
  username: string;
  style: string;
  crew: string | null;
  city: string;
  experience: string;
  socialHandle: string;
  skills: Skill[];
}> = [
  { name: "Rohan Mehta", username: "rohanm", style: "Breaking", crew: "Soul Mechanics", city: "Mumbai", experience: "ADVANCED", socialHandle: "@rohanbreaks", skills: ["DANCER", "CHOREOGRAPHER"] },
  { name: "Ayesha Khan", username: "ayeshak", style: "Popping", crew: null, city: "Delhi", experience: "PRO", socialHandle: "@ayeshapops", skills: ["DANCER", "PERFORMER"] },
  { name: "Vikram Singh", username: "vikrams", style: "Hip-Hop", crew: "Concrete Kings", city: "Pune", experience: "INTERMEDIATE", socialHandle: "@vikramflows", skills: ["DANCER", "MC"] },
  { name: "Priya Das", username: "priyad", style: "Locking", crew: "Flow State", city: "Kolkata", experience: "ADVANCED", socialHandle: "@priyalocks", skills: ["DANCER", "CHOREOGRAPHER"] },
  { name: "Arjun Nair", username: "arjunn", style: "Breaking", crew: "Floor Assassins", city: "Chennai", experience: "PRO", socialHandle: "@arjunbreaks", skills: ["DANCER", "DJ"] },
  { name: "Neha Gupta", username: "nehag", style: "House", crew: null, city: "Mumbai", experience: "ADVANCED", socialHandle: "@nehahouses", skills: ["DANCER", "PERFORMER"] },
  { name: "Karan Malhotra", username: "karans", style: "Breaking", crew: "Rhythm Killers", city: "Jaipur", experience: "INTERMEDIATE", socialHandle: "@karanbboy", skills: ["DANCER"] },
  { name: "Sana Patel", username: "sanap", style: "Hip-Hop", crew: null, city: "Ahmedabad", experience: "ADVANCED", socialHandle: "@sanahiphop", skills: ["DANCER", "RAPPER"] },
  { name: "Ravi Kumar", username: "ravik", style: "Breaking", crew: "Concrete Kings", city: "Bangalore", experience: "PRO", socialHandle: "@ravibreaks", skills: ["DANCER", "CHOREOGRAPHER"] },
  { name: "Meera Reddy", username: "meerar", style: "Popping", crew: "Flow State", city: "Hyderabad", experience: "ADVANCED", socialHandle: "@meerapops", skills: ["DANCER", "DJ"] },
  { name: "Amit Sharma", username: "amits", style: "Hip-Hop", crew: "Soul Mechanics", city: "Delhi", experience: "INTERMEDIATE", socialHandle: "@amithiphop", skills: ["DANCER", "BEATBOXER"] },
  { name: "Divya Menon", username: "divyam", style: "Locking", crew: null, city: "Chennai", experience: "ADVANCED", socialHandle: "@divyalocks", skills: ["DANCER", "PERFORMER"] },
  { name: "Siddharth Rao", username: "sidr", style: "Breaking", crew: "Floor Assassins", city: "Mumbai", experience: "PRO", socialHandle: "@siddharthbreaks", skills: ["DANCER", "MC", "CHOREOGRAPHER"] },
  { name: "Tanya Joshi", username: "tanyaj", style: "House", crew: "Rhythm Killers", city: "Pune", experience: "INTERMEDIATE", socialHandle: "@tanyahouse", skills: ["DANCER"] },
  { name: "Rahul Verma", username: "rahulv", style: "Breaking", crew: null, city: "Guwahati", experience: "ADVANCED", socialHandle: "@rahulbreaks", skills: ["DANCER", "DJ"] },
  { name: "Ishita Banerjee", username: "ishitab", style: "Hip-Hop", crew: "Concrete Kings", city: "Kolkata", experience: "ADVANCED", socialHandle: "@ishitahiphop", skills: ["DANCER", "CHOREOGRAPHER", "PERFORMER"] },
  { name: "Aditya Kulkarni", username: "adik", style: "Breaking", crew: "Soul Mechanics", city: "Bangalore", experience: "INTERMEDIATE", socialHandle: "@adityaboy", skills: ["DANCER"] },
  { name: "Kavya Iyer", username: "kavyai", style: "Popping", crew: null, city: "Chennai", experience: "ADVANCED", socialHandle: "@kavyapops", skills: ["DANCER", "VOCALIST"] },
  { name: "Mohit Tiwari", username: "mohitt", style: "Hip-Hop", crew: "Flow State", city: "Lucknow", experience: "PRO", socialHandle: "@mohithiphop", skills: ["DANCER", "RAPPER", "PRODUCER"] },
  { name: "Ananya Sen", username: "ananyas", style: "Locking", crew: "Rhythm Killers", city: "Guwahati", experience: "INTERMEDIATE", socialHandle: "@ananyalocks", skills: ["DANCER", "MC"] },
];

const artists = [];
for (const [idx, def] of artistDefs.entries()) {
  const user = await prisma.user.create({
    data: {
      email: idx === 0 ? "artist@joincyphr.in" : `${def.username}@artists.joincyphr.in`,
      phone: `+919810${String(10 + idx).padStart(6, "0")}`,
      whatsappNumber: `+919810${String(10 + idx).padStart(6, "0")}`,
      name: def.name,
      username: def.username,
      role: UserRole.ARTIST,
      passwordHash,
      emailVerifiedAt: now,
      style: def.style,
      crew: def.crew,
      city: def.city,
      country: "India",
      experience: def.experience,
      socialHandle: def.socialHandle,
      referral: "Instagram",
      skills: def.skills,
    },
  });
  artists.push(user);
}

const marketplaceExpiresAt = new Date(now);
marketplaceExpiresAt.setMonth(marketplaceExpiresAt.getMonth() + 3);

const switchArtist = await prisma.user.create({
  data: {
    email: "switch@joincyphr.in",
    phone: "+919864854481",
    whatsappNumber: "+919864854481",
    name: "SWITCH",
    username: "peeeooosss",
    role: UserRole.ARTIST,
    passwordHash,
    emailVerifiedAt: now,
    style: "Hip-Hop",
    city: "Mumbai",
    country: "India",
    experience: "PRO",
    referral: "Instagram",
    skills: [Skill.DANCER, Skill.CHOREOGRAPHER],
    bio: "Marketplace-enabled test artist for the mock organizer workflow.",
    gigWorkPaymentStatus: "VERIFIED",
    gigWorkPaidAt: now,
    gigWorkEnabledAt: now,
    gigWorkExpiresAt: marketplaceExpiresAt,
    gigWorkPaymentMethod: "MOCK",
    gigWorkPaymentVerifiedBy: "seed",
  },
});

const demoArtists = await upsertDemoArtists(prisma, {
  passwordHash,
  now,
  expiresAt: marketplaceExpiresAt,
});

console.log("Created 3 organizers (including mock) + 20 artists + marketplace-enabled SWITCH + demo portfolios.");

// ============================================================
// 5. EVENTS
// ============================================================
function future(days: number) {
  return new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
}

// --- Event 1: Underground Battle ---
const battleEvent = await prisma.event.create({
  data: {
    title: "Mumbai Underground Cypher",
    slug: "mumbai-underground-cypher-2026",
    description:
      "Raw underground breaking battles. No frills, no filters — just skill, music, and the floor. Three style categories, live judges, cash prizes. Bring your A-game.",
    eventType: EventType.UNDERGROUND_BATTLE,
    venue: "The Underground",
    city: "Mumbai",
    state: "Maharashtra",
    status: "PUBLISHED",
    startsAt: future(10),
    organizerId: organizer1.id,
    categoryCount: 3,
    flatFee: 299,
    flatFeePaid: true,
    flatFeePaidAt: now,
    flatFeePaymentStatus: "VERIFIED",
    flatFeePaymentMethod: "UPI",
    flatFeePaymentSentAt: now,
  },
});

const battleBreaking = await prisma.category.create({
  data: { eventId: battleEvent.id, name: "Breaking", format: CategoryFormat.BATTLE_1V1, minMembers: 1, maxMembers: 1, maxCompetitors: 32, entryFee: 500, entryCurrency: "INR" },
});
const battlePopping = await prisma.category.create({
  data: { eventId: battleEvent.id, name: "Popping", format: CategoryFormat.BATTLE_1V1, minMembers: 1, maxMembers: 1, maxCompetitors: 16, entryFee: 500, entryCurrency: "INR" },
});
const battleHiphop = await prisma.category.create({
  data: { eventId: battleEvent.id, name: "Hip-Hop", format: CategoryFormat.BATTLE_1V1, minMembers: 1, maxMembers: 1, maxCompetitors: 16, entryFee: 500, entryCurrency: "INR" },
});

// Round phases for battle categories
for (const cat of [battleBreaking, battlePopping, battleHiphop]) {
  await prisma.roundFormat.createMany({
    data: [
      { categoryId: cat.id, order: 1, type: RoundType.CYPHER, label: "Cypher Round", roundCount: 1, roundDuration: 60, advanceCount: 8, phaseStatus: "PENDING" },
      { categoryId: cat.id, order: 2, type: RoundType.BATTLE_1V1, label: "Top 8", roundCount: 2, roundDuration: 30, phaseStatus: "PENDING" },
      { categoryId: cat.id, order: 3, type: RoundType.FINAL, label: "Finals", roundCount: 3, roundDuration: 45, phaseStatus: "PENDING" },
    ],
  });
}

// Judge slots — battle event
for (const [cat, code] of [[battleBreaking, "BRK"], [battlePopping, "POP"], [battleHiphop, "HIP"]] as const) {
  for (let i = 1; i <= 3; i++) {
    const names = ["Head Judge", "Score Judge", "Tech Judge"];
    await prisma.judgeSlot.create({
      data: { code: `${code}00${i}`, name: names[i - 1], eventId: battleEvent.id, categoryId: cat.id, isActive: true },
    });
  }
}

// Prize pools — battle event
const prizeDistribution = [
  { rank: 1, label: "Winner", percentage: 50 },
  { rank: 2, label: "Runner-up", percentage: 30 },
  { rank: 3, label: "Semi-finalist", percentage: 20 },
];
await prisma.prizePool.create({ data: { categoryId: battleBreaking.id, totalAmount: 100000, currency: "INR", distribution: prizeDistribution } });
await prisma.prizePool.create({ data: { categoryId: battlePopping.id, totalAmount: 50000, currency: "INR", distribution: prizeDistribution } });
await prisma.prizePool.create({ data: { categoryId: battleHiphop.id, totalAmount: 50000, currency: "INR", distribution: prizeDistribution } });

console.log("Created battle event with 3 categories + rounds + judge slots + prize pools.");

// --- Event 2: Dance Competition ---
const danceCompEvent = await prisma.event.create({
  data: {
    title: "Delhi Dance Open 2026",
    slug: "delhi-dance-open-2026",
    description:
      "A judged solo and duo dance competition. Performers scored 0–10 by a live panel. No eliminations in prelims — top scorers advance to finals. Cash prizes and trophies.",
    eventType: EventType.DANCE_COMPETITION,
    venue: "Jawaharlal Nehru Stadium",
    city: "Delhi",
    state: "Delhi",
    status: "PUBLISHED",
    startsAt: future(20),
    organizerId: organizer1.id,
    categoryCount: 2,
    flatFee: 199,
    flatFeePaid: true,
    flatFeePaidAt: now,
    flatFeePaymentStatus: "VERIFIED",
    flatFeePaymentMethod: "UPI",
    flatFeePaymentSentAt: now,
  },
});

const compSolo = await prisma.category.create({
  data: { eventId: danceCompEvent.id, name: "Solo Dance", format: CategoryFormat.SOLO, minMembers: 1, maxMembers: 1, maxCompetitors: 24, entryFee: 800, entryCurrency: "INR" },
});
const compDuo = await prisma.category.create({
  data: { eventId: danceCompEvent.id, name: "Duo Performance", format: CategoryFormat.DUO, minMembers: 2, maxMembers: 2, maxCompetitors: 16, entryFee: 1200, entryCurrency: "INR" },
});

for (const cat of [compSolo, compDuo]) {
  await prisma.roundFormat.createMany({
    data: [
      { categoryId: cat.id, order: 1, type: RoundType.QUALIFIER, label: "Qualifiers", roundCount: 1, roundDuration: 120, advanceCount: 8, phaseStatus: "PENDING" },
      { categoryId: cat.id, order: 2, type: RoundType.FINAL, label: "Finals", roundCount: 3, roundDuration: 60, phaseStatus: "PENDING" },
    ],
  });
}

await prisma.judgeSlot.create({ data: { code: "DNC001", name: "Panel Judge 1", eventId: danceCompEvent.id, categoryId: compSolo.id, isActive: true } });
await prisma.judgeSlot.create({ data: { code: "DNC002", name: "Panel Judge 2", eventId: danceCompEvent.id, categoryId: compSolo.id, isActive: true } });
await prisma.judgeSlot.create({ data: { code: "DNC003", name: "Panel Judge 1", eventId: danceCompEvent.id, categoryId: compDuo.id, isActive: true } });
await prisma.judgeSlot.create({ data: { code: "DNC004", name: "Panel Judge 2", eventId: danceCompEvent.id, categoryId: compDuo.id, isActive: true } });

console.log("Created dance competition event with 2 categories.");

// --- Event 3: Music Competition ---
const musicCompEvent = await prisma.event.create({
  data: {
    title: "Guwahati Music Clash",
    slug: "guwahati-music-clash-2026",
    description:
      "Hip-hop music competition — rap battles and producer showcases. Beatmakers bring their best instrumentals, MCs spit bars. Judges score on delivery, flow, and crowd impact.",
    eventType: EventType.MUSIC_COMPETITION,
    venue: "Rabindra Bhawan",
    city: "Guwahati",
    state: "Assam",
    status: "PUBLISHED",
    startsAt: future(28),
    organizerId: organizer2.id,
    categoryCount: 2,
    flatFee: 149,
    flatFeePaid: true,
    flatFeePaidAt: now,
    flatFeePaymentStatus: "VERIFIED",
    flatFeePaymentMethod: "UPI",
    flatFeePaymentSentAt: now,
  },
});

const musicRap = await prisma.category.create({
  data: { eventId: musicCompEvent.id, name: "Rap Battle", format: CategoryFormat.SOLO, minMembers: 1, maxMembers: 1, maxCompetitors: 16, entryFee: 400, entryCurrency: "INR" },
});
const musicProducer = await prisma.category.create({
  data: { eventId: musicCompEvent.id, name: "Producer Showcase", format: CategoryFormat.SOLO, minMembers: 1, maxMembers: 1, maxCompetitors: 12, entryFee: 600, entryCurrency: "INR" },
});

for (const cat of [musicRap, musicProducer]) {
  await prisma.roundFormat.createMany({
    data: [
      { categoryId: cat.id, order: 1, type: RoundType.QUALIFIER, label: "Qualifiers", roundCount: 1, roundDuration: 90, advanceCount: 6, phaseStatus: "PENDING" },
      { categoryId: cat.id, order: 2, type: RoundType.FINAL, label: "Finals", roundCount: 3, roundDuration: 45, phaseStatus: "PENDING" },
    ],
  });
}

await prisma.judgeSlot.create({ data: { code: "MUS001", name: "Head Judge", eventId: musicCompEvent.id, categoryId: musicRap.id, isActive: true } });
await prisma.judgeSlot.create({ data: { code: "MUS002", name: "Panel Judge", eventId: musicCompEvent.id, categoryId: musicRap.id, isActive: true } });
await prisma.judgeSlot.create({ data: { code: "MUS003", name: "Head Judge", eventId: musicCompEvent.id, categoryId: musicProducer.id, isActive: true } });

console.log("Created music competition event with 2 categories.");

// --- Event 4: Hip-Hop Workshop ---
const workshopEvent = await prisma.event.create({
  data: {
    title: "Shillong Hip-Hop Intensive",
    slug: "shillong-hiphop-intensive-2026",
    description:
      "A 2-day intensive hip-hop workshop. Learn breaking foundations, freestyle techniques, and beatbox from some of the best in the scene. Open to all levels — bring your energy.",
    eventType: EventType.WORKSHOP,
    venue: "Blue Diamond Cultural Centre",
    city: "Shillong",
    state: "Meghalaya",
    status: "PUBLISHED",
    startsAt: future(15),
    organizerId: organizer2.id,
    categoryCount: 3,
    flatFee: 99,
    flatFeePaid: true,
    flatFeePaidAt: now,
    flatFeePaymentStatus: "VERIFIED",
    flatFeePaymentMethod: "UPI",
    flatFeePaymentSentAt: now,
  },
});

const wsBreaking = await prisma.category.create({
  data: { eventId: workshopEvent.id, name: "B-Boy Fundamentals", format: CategoryFormat.SOLO, minMembers: 1, maxMembers: 1, maxCompetitors: 30, entryFee: 300, entryCurrency: "INR" },
});
const wsFreestyle = await prisma.category.create({
  data: { eventId: workshopEvent.id, name: "Freestyle Session", format: CategoryFormat.SOLO, minMembers: 1, maxMembers: 1, maxCompetitors: 25, entryFee: 250, entryCurrency: "INR" },
});
const wsBeatbox = await prisma.category.create({
  data: { eventId: workshopEvent.id, name: "Beatbox Workshop", format: CategoryFormat.SOLO, minMembers: 1, maxMembers: 1, maxCompetitors: 20, entryFee: 200, entryCurrency: "INR" },
});

console.log("Created workshop event with 3 sessions.");

// ============================================================
// 6. REGISTRATIONS
// ============================================================

// --- Battle event registrations (15 artists, paid) ---
const battleRegs = [
  { artistIdx: 0, cat: battleBreaking },
  { artistIdx: 2, cat: battleBreaking },
  { artistIdx: 4, cat: battleBreaking },
  { artistIdx: 6, cat: battleBreaking },
  { artistIdx: 8, cat: battleBreaking },
  { artistIdx: 10, cat: battlePopping },
  { artistIdx: 12, cat: battlePopping },
  { artistIdx: 14, cat: battlePopping },
  { artistIdx: 16, cat: battlePopping },
  { artistIdx: 18, cat: battlePopping },
  { artistIdx: 1, cat: battleHiphop },
  { artistIdx: 3, cat: battleHiphop },
  { artistIdx: 5, cat: battleHiphop },
  { artistIdx: 7, cat: battleHiphop },
  { artistIdx: 9, cat: battleHiphop },
];

for (const reg of battleRegs) {
  const artist = artists[reg.artistIdx];
  await prisma.registration.create({
    data: {
      userId: artist.id,
      categoryId: reg.cat.id,
      status: "CONFIRMED",
      format: CategoryFormat.BATTLE_1V1,
      entryFee: reg.cat.entryFee,
      entryCurrency: "INR",
      paid: true,
      paidAt: now,
      paidClaimedAt: now,
      seed: 1,
      style: artist.style,
      crew: artist.crew,
      city: artist.city,
      country: "India",
      experience: artist.experience,
      socialHandle: artist.socialHandle,
      referral: "Instagram",
      members: {
        create: [{ categoryId: reg.cat.id, userId: artist.id, role: RegistrationMemberRole.CAPTAIN, status: RegistrationMemberStatus.ACCEPTED, acceptedAt: now }],
      },
    },
  });
}

// --- Dance competition: solo entries (8 artists) ---
const soloEntries = [0, 1, 3, 5, 8, 11, 13, 17];
for (const artistIdx of soloEntries) {
  const artist = artists[artistIdx];
  await prisma.registration.create({
    data: {
      userId: artist.id,
      categoryId: compSolo.id,
      status: "CONFIRMED",
      format: CategoryFormat.SOLO,
      entryFee: compSolo.entryFee,
      entryCurrency: "INR",
      paid: true,
      paidAt: now,
      paidClaimedAt: now,
      seed: 1,
      style: artist.style,
      crew: artist.crew,
      city: artist.city,
      country: "India",
      experience: artist.experience,
      socialHandle: artist.socialHandle,
      referral: "Friend",
      members: {
        create: [{ categoryId: compSolo.id, userId: artist.id, role: RegistrationMemberRole.CAPTAIN, status: RegistrationMemberStatus.ACCEPTED, acceptedAt: now }],
      },
    },
  });
}

// --- Dance competition: duo entries (4 pairs) ---
const duoPairs = [[2, 3], [6, 7], [12, 13], [16, 17]];
for (const [a1, a2] of duoPairs) {
  const captain = artists[a1];
  const mate = artists[a2];
  await prisma.registration.create({
    data: {
      userId: captain.id,
      categoryId: compDuo.id,
      status: "CONFIRMED",
      format: CategoryFormat.DUO,
      entryFee: compDuo.entryFee,
      entryCurrency: "INR",
      paid: true,
      paidAt: now,
      paidClaimedAt: now,
      seed: 1,
      teamName: `${captain.name} & ${mate.name}`,
      style: captain.style,
      crew: captain.crew,
      city: captain.city,
      country: "India",
      experience: captain.experience,
      socialHandle: captain.socialHandle,
      referral: "Crew",
      members: {
        create: [
          { categoryId: compDuo.id, userId: captain.id, role: RegistrationMemberRole.CAPTAIN, status: RegistrationMemberStatus.ACCEPTED, acceptedAt: now },
          { categoryId: compDuo.id, userId: mate.id, role: RegistrationMemberRole.MEMBER, status: RegistrationMemberStatus.ACCEPTED, acceptedAt: now },
        ],
      },
    },
  });
}

// --- Music competition: rap battle (6 artists) ---
const rapArtists = [1, 7, 10, 14, 18, 19];
for (const artistIdx of rapArtists) {
  const artist = artists[artistIdx];
  await prisma.registration.create({
    data: {
      userId: artist.id,
      categoryId: musicRap.id,
      status: "CONFIRMED",
      format: CategoryFormat.SOLO,
      entryFee: musicRap.entryFee,
      entryCurrency: "INR",
      paid: true,
      paidAt: now,
      paidClaimedAt: now,
      seed: 1,
      style: artist.style,
      crew: artist.crew,
      city: artist.city,
      country: "India",
      experience: artist.experience,
      socialHandle: artist.socialHandle,
      referral: "Instagram",
      members: {
        create: [{ categoryId: musicRap.id, userId: artist.id, role: RegistrationMemberRole.CAPTAIN, status: RegistrationMemberStatus.ACCEPTED, acceptedAt: now }],
      },
    },
  });
}

// --- Music competition: producer showcase (4 artists, paidClaimedAt only — pending) ---
const producerArtists = [9, 15, 17, 19];
for (const artistIdx of producerArtists) {
  const artist = artists[artistIdx];
  await prisma.registration.create({
    data: {
      userId: artist.id,
      categoryId: musicProducer.id,
      status: "CONFIRMED",
      format: CategoryFormat.SOLO,
      entryFee: musicProducer.entryFee,
      entryCurrency: "INR",
      paid: false,
      seed: 1,
      style: artist.style,
      crew: artist.crew,
      city: artist.city,
      country: "India",
      experience: artist.experience,
      socialHandle: artist.socialHandle,
      referral: "TikTok",
      members: {
        create: [{ categoryId: musicProducer.id, userId: artist.id, role: RegistrationMemberRole.CAPTAIN, status: RegistrationMemberStatus.ACCEPTED, acceptedAt: now }],
      },
    },
  });
}

// --- Workshop registrations (8 artists, paid) ---
const workshopRegs: Array<[number, typeof wsBreaking]> = [
  [0, wsBreaking], [4, wsBreaking], [6, wsBreaking],
  [2, wsFreestyle], [8, wsFreestyle], [11, wsFreestyle],
  [5, wsBeatbox], [13, wsBeatbox],
];
for (const [artistIdx, cat] of workshopRegs) {
  const artist = artists[artistIdx];
  await prisma.registration.create({
    data: {
      userId: artist.id,
      categoryId: cat.id,
      status: "CONFIRMED",
      format: CategoryFormat.SOLO,
      entryFee: cat.entryFee,
      entryCurrency: "INR",
      paid: true,
      paidAt: now,
      paidClaimedAt: now,
      seed: 1,
      style: artist.style,
      crew: artist.crew,
      city: artist.city,
      country: "India",
      experience: artist.experience,
      socialHandle: artist.socialHandle,
      referral: "Friend",
      members: {
        create: [{ categoryId: cat.id, userId: artist.id, role: RegistrationMemberRole.CAPTAIN, status: RegistrationMemberStatus.ACCEPTED, acceptedAt: now }],
      },
    },
  });
}

console.log("Created all registrations.");

// ============================================================
// 7. ARTIST ACHIEVEMENTS
// ============================================================
const achievementData = [
  { artistIdx: 0, title: "Champion", competition: "Mumbai Street Clash 2025", placement: "1st", year: 2025, prize: 30000 },
  { artistIdx: 4, title: "Runner-up", competition: "South India Breaking Open", placement: "2nd", year: 2024, prize: 15000 },
  { artistIdx: 8, title: "Winner", competition: "Delhi Cypher League", placement: "1st", year: 2025, prize: 40000 },
  { artistIdx: 12, title: "Semi-finalist", competition: "National B-Boy Showcase", placement: "Semi-final", year: 2024, prize: 8000 },
  { artistIdx: 18, title: "Champion", competition: "Northeast Hip-Hop Awards", placement: "1st", year: 2025, prize: 25000 },
];

for (const def of achievementData) {
  await prisma.artistAchievement.create({
    data: {
      userId: artists[def.artistIdx].id,
      title: def.title,
      competition: def.competition,
      placement: def.placement,
      year: def.year,
      prize: def.prize,
      currency: "INR",
    },
  });
}

console.log("Created achievements.");

// ============================================================
// 8. MOCK MARKETPLACE WORKFLOW
// ============================================================
const mockGig = await prisma.gig.create({
  data: {
    organizerId: mockOrganizer.id,
    title: "Mock Gig: Hip-Hop Workshop",
    description:
      "A paid mock gig for testing the full workflow: artist messaging, unread notifications, proposals, agreements, and organizer chat.",
    skillsRequired: [Skill.DANCER, Skill.CHOREOGRAPHER],
    location: "Mumbai",
    budget: 15000,
    currency: "INR",
    startsAt: future(14),
    status: GigStatus.OPEN,
    feePaid: true,
    feePaidAt: now,
    feePaymentStatus: "VERIFIED",
    feePaymentMethod: "MOCK",
    feePaymentVerifiedBy: "seed",
  },
});

const mockConversation = await prisma.conversation.create({
  data: {
    organizerId: mockOrganizer.id,
    artistId: switchArtist.id,
    gigId: mockGig.id,
    status: "OPEN",
    unlockedAt: now,
  },
});

await prisma.message.create({
  data: {
    conversationId: mockConversation.id,
    senderId: mockOrganizer.id,
    body: "Hi SWITCH, we'd love to book you for the mock gig. Are you available?",
  },
});

console.log("Created mock organizer, paid gig, and unread SWITCH conversation.");

// ============================================================
// DONE
// ============================================================
console.log("\n=== Seed Complete ===");
console.log("1 admin   → admin@joincyphr.in");
console.log("3 orgs    → organizer@joincyphr.in | organizer2@joincyphr.in | mock-organizer@joincyphr.in");
console.log("1 artist  → artist@joincyphr.in (+19 background artists)");
console.log("1 test    → SWITCH (@peeeooosss, marketplace enabled)");
console.log(`password  → ${password}`);
console.log("4 events: Battle + Dance Comp + Music Comp + Workshop");
console.log("50+ registrations across all events");
console.log("1 mock gig | 1 unread conversation | 5 achievements | 0 gig applications");
console.log("\n=== Demo artist portfolios ===");
for (const a of demoArtists) {
  console.log(`${a.name} (@${a.username}) → ${a.email} / ${a.phone.replace(/^\+91/, "")} / ${a.password}`);
}
console.log("\n=== Mock login credentials ===");
console.log(`admin          : 9810000000 / ${DEMO_ARTIST_PASSWORD}`);
console.log(`organizer      : 9810000001 / ${DEMO_ARTIST_PASSWORD}`);
console.log(`organizer2     : 9810000002 / ${DEMO_ARTIST_PASSWORD}`);
console.log(`mock organizer : 9810000099 / ${password}`);
console.log(`SWITCH artist  : 9864854481 / @Brock000`);
for (const a of demoArtists) {
  console.log(`${a.username.padEnd(14)}: ${a.phone.replace(/^\+91/, "")} / ${a.password}`);
}

await prisma.$disconnect();
