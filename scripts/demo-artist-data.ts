import type { PrismaClient, Prisma } from "../src/generated/prisma/client";
import { PaymentStatus, Skill, UserRole } from "../src/generated/prisma/enums";

type DemoArtistSeed = {
  email: string;
  phone: string;
  name: string;
  username: string;
  password: string;
  role: UserRole;
  createdAt: Date;
  avatarUrl: string;
  coverUrl: string;
  bio: string;
  style: string;
  crew: string | null;
  city: string;
  country: string;
  experience: "PRO";
  keywords: string;
  skills: Skill[];
  hourlyRate: number;
  responseTime: string;
  socialLinks: Record<string, string>;
  works: Array<{
    title: string;
    description: string;
    videoUrl: string;
    thumbnailUrl: string;
    platform: "youtube";
    order: number;
    isPublished: boolean;
  }>;
  achievements: Array<{
    title: string;
    competition: string;
    placement: string;
    year: number;
    prize: number;
    currency: "INR";
    note: string;
  }>;
};

export const DEMO_ARTIST_PASSWORD = process.env.SEED_PASSWORD ?? "Cypher@2026";

export const DEMO_ARTISTS: DemoArtistSeed[] = [
  {
    email: "ghostmoves@joincyphr.in",
    phone: "+919810000101",
    name: "Aarav \"GHOST\" Mehta",
    username: "ghostmoves",
    password: DEMO_ARTIST_PASSWORD,
    role: UserRole.ARTIST,
    createdAt: new Date("2023-02-14T09:00:00.000Z"),
    avatarUrl: "https://images.unsplash.com/photo-1524594152303-9fd13543fe6e?auto=format&fit=crop&w=900&q=80",
    coverUrl: "https://images.unsplash.com/photo-1508700115892-45ecd05ae2ad?auto=format&fit=crop&w=1600&q=80",
    bio: "Mumbai-based B-boy and movement director known for sharp musicality, clean freezes, and high-energy battle rounds. GHOST started in local cyphers, grew through underground battles, and now splits time between competitive breaking, choreography, and workshops for the next generation.",
    style: "Breaking / Hip-Hop",
    crew: "Floor Assassins",
    city: "Mumbai",
    country: "India",
    experience: "PRO",
    keywords: "Breaking, Hip-Hop, Choreography, Power Moves, Battle Strategy, Kids Workshops, Stage Shows",
    skills: [Skill.DANCER, Skill.CHOREOGRAPHER, Skill.PERFORMER],
    hourlyRate: 5000,
    responseTime: "Within 6 hours",
    socialLinks: {
      instagram: "https://www.instagram.com/ghostmoves.cyphr/",
      youtube: "https://www.youtube.com/@RedBullBCOne",
    },
    works: [
      {
        title: "Breaking Battle Reel",
        description: "High-intensity breaking rounds with power moves, freezes, and battle musicality.",
        videoUrl: "https://www.youtube.com/watch?v=O--lb2uPMHc",
        thumbnailUrl: "https://img.youtube.com/vi/O--lb2uPMHc/maxresdefault.jpg",
        platform: "youtube",
        order: 1,
        isPublished: true,
      },
      {
        title: "Mumbai Cypher Finals",
        description: "A finals-style showcase built around crowd control, footwork, and explosive transitions.",
        videoUrl: "https://www.youtube.com/watch?v=9oj2nBzJNtI",
        thumbnailUrl: "https://img.youtube.com/vi/9oj2nBzJNtI/maxresdefault.jpg",
        platform: "youtube",
        order: 2,
        isPublished: true,
      },
      {
        title: "Crew Choreography Showcase",
        description: "Stage choreography blending breaking foundations with commercial hip-hop performance.",
        videoUrl: "https://www.youtube.com/watch?v=zfJdTdyF7hE",
        thumbnailUrl: "https://img.youtube.com/vi/zfJdTdyF7hE/maxresdefault.jpg",
        platform: "youtube",
        order: 3,
        isPublished: true,
      },
    ],
    achievements: [
      {
        title: "Champion",
        competition: "Red Bull BC One City Qualifier Showcase",
        placement: "1st",
        year: 2025,
        prize: 50000,
        currency: "INR",
        note: "Won the final battle with a clean power-to-freeze finish.",
      },
      {
        title: "Winner",
        competition: "Mumbai Street Clash",
        placement: "1st",
        year: 2024,
        prize: 30000,
        currency: "INR",
        note: "Top-scored for musicality and crowd response.",
      },
      {
        title: "Finalist",
        competition: "Northeast Underground Jam",
        placement: "Finalist",
        year: 2024,
        prize: 10000,
        currency: "INR",
        note: "Invited as a guest battler and workshop lead.",
      },
      {
        title: "Best Choreography",
        competition: "College Hip-Hop League",
        placement: "Award",
        year: 2023,
        prize: 15000,
        currency: "INR",
        note: "Recognized for original crew choreography and staging.",
      },
    ],
  },
  {
    email: "nylabars@joincyphr.in",
    phone: "+919810000102",
    name: "NYLA",
    username: "nylabars",
    password: DEMO_ARTIST_PASSWORD,
    role: UserRole.ARTIST,
    createdAt: new Date("2024-06-03T09:00:00.000Z"),
    avatarUrl: "https://images.unsplash.com/photo-1598387993441-a364f854c3e1?auto=format&fit=crop&w=900&q=80",
    coverUrl: "https://images.unsplash.com/photo-1493225457124-a3eb161ffa5f?auto=format&fit=crop&w=1600&q=80",
    bio: "NYLA is a Mumbai-based rapper and songwriter blending Hindi, English, and Assamese influences into sharp, crowd-moving sets. From intimate cyphers to festival stages, she brings punchline-heavy writing, confident delivery, and a strong hook sense for live shows and features.",
    style: "Desi Hip-Hop / Rap",
    crew: null,
    city: "Mumbai",
    country: "India",
    experience: "PRO",
    keywords: "Rap, Songwriting, Freestyle, Bilingual Writing, Live Performance, Feature Verses, Cypher Hosting",
    skills: [Skill.RAPPER, Skill.VOCALIST, Skill.PERFORMER],
    hourlyRate: 4500,
    responseTime: "Within 12 hours",
    socialLinks: {
      instagram: "https://www.instagram.com/nylabars.cyphr/",
      youtube: "https://www.youtube.com/@RapperKaviraa",
    },
    works: [
      {
        title: "Live Cypher Performance",
        description: "A raw cypher performance focused on breath control, cadence, and crowd engagement.",
        videoUrl: "https://www.youtube.com/watch?v=5KuRyoDatuY",
        thumbnailUrl: "https://img.youtube.com/vi/5KuRyoDatuY/maxresdefault.jpg",
        platform: "youtube",
        order: 1,
        isPublished: true,
      },
      {
        title: "Mumbai Cypher Verse",
        description: "A punchline-driven verse in a classic Mumbai rap cypher format.",
        videoUrl: "https://www.youtube.com/watch?v=CceP22ZaxSs",
        thumbnailUrl: "https://img.youtube.com/vi/CceP22ZaxSs/maxresdefault.jpg",
        platform: "youtube",
        order: 2,
        isPublished: true,
      },
      {
        title: "Studio 16-Bar Session",
        description: "Tight studio delivery showcasing bilingual writing and hook-ready cadence.",
        videoUrl: "https://www.youtube.com/watch?v=yvPYKxaJFXo",
        thumbnailUrl: "https://img.youtube.com/vi/yvPYKxaJFXo/maxresdefault.jpg",
        platform: "youtube",
        order: 3,
        isPublished: true,
      },
    ],
    achievements: [
      {
        title: "Winner",
        competition: "Desi Hip-Hop Cypher Night",
        placement: "1st",
        year: 2025,
        prize: 25000,
        currency: "INR",
        note: "Crowd-voted best verse of the night.",
      },
      {
        title: "Runner-up",
        competition: "Bars & Beats Competition",
        placement: "2nd",
        year: 2024,
        prize: 12000,
        currency: "INR",
        note: "Recognized for songwriting and stage presence.",
      },
      {
        title: "Best Lyricist",
        competition: "Indie Mic Showcase",
        placement: "Award",
        year: 2024,
        prize: 8000,
        currency: "INR",
        note: "Awarded for bilingual writing and storytelling.",
      },
      {
        title: "Top 8",
        competition: "National Rap Auditions",
        placement: "Top 8",
        year: 2023,
        prize: 5000,
        currency: "INR",
        note: "Selected from 300+ audition entries.",
      },
    ],
  },
];

export async function upsertDemoArtists(
  prisma: PrismaClient,
  opts: { passwordHash: string; now: Date; expiresAt: Date },
) {
  const results: Array<{ name: string; username: string; email: string; phone: string; password: string }> = [];

  for (const artist of DEMO_ARTISTS) {
    const existing = await prisma.user.findFirst({
      where: { OR: [{ email: artist.email }, { username: artist.username }, { phone: artist.phone }] },
      select: { id: true },
    });

    const data = {
      email: artist.email,
      phone: artist.phone,
      whatsappNumber: artist.phone,
      name: artist.name,
      username: artist.username,
      role: artist.role,
      createdAt: artist.createdAt,
      passwordHash: opts.passwordHash,
      emailVerifiedAt: opts.now,
      avatarUrl: artist.avatarUrl,
      coverUrl: artist.coverUrl,
      bio: artist.bio,
      style: artist.style,
      crew: artist.crew,
      city: artist.city,
      country: artist.country,
      experience: artist.experience,
      keywords: artist.keywords,
      skills: artist.skills,
      hourlyRate: artist.hourlyRate,
      responseTime: artist.responseTime,
      socialLinks: artist.socialLinks as unknown as Prisma.InputJsonValue,
      isProfilePublic: true,
      isSuspended: false,
      gigWorkPaymentStatus: PaymentStatus.VERIFIED,
      gigWorkPaidAt: opts.now,
      gigWorkEnabledAt: opts.now,
      gigWorkExpiresAt: opts.expiresAt,
      gigWorkPaymentMethod: "MOCK",
      gigWorkPaymentVerifiedBy: "mock-setup",
      plainPassword: artist.password,
    };

    const user = existing
      ? await prisma.user.update({ where: { id: existing.id }, data, select: { id: true, name: true, username: true, email: true, phone: true } })
      : await prisma.user.create({ data, select: { id: true, name: true, username: true, email: true, phone: true } });

    await prisma.artistWork.deleteMany({ where: { userId: user.id } });
    await prisma.artistAchievement.deleteMany({ where: { userId: user.id } });

    await prisma.artistWork.createMany({
      data: artist.works.map((work) => ({ ...work, userId: user.id })),
    });
    await prisma.artistAchievement.createMany({
      data: artist.achievements.map((achievement) => ({ ...achievement, userId: user.id })),
    });

    results.push({
      name: user.name ?? artist.name,
      username: user.username ?? artist.username,
      email: user.email ?? artist.email,
      phone: user.phone ?? artist.phone,
      password: artist.password,
    });
  }

  return results;
}
