import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { PrismaClient } from "@/generated/prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
  authPrisma: PrismaClient | undefined;
};

function createPrismaClient(connectionString: string, max: number) {
  return new PrismaClient({
    adapter: new PrismaPg(
      new Pool({
        connectionString,
        max,
        idleTimeoutMillis: 30_000,
        connectionTimeoutMillis: 10_000,
        maxUses: 7500,
      }),
    ),
  });
}

function getPrisma() {
  if (globalForPrisma.prisma) return globalForPrisma.prisma;
  const connectionString =
    process.env.DIRECT_URL ?? process.env.DATABASE_URL;

  if (!connectionString) {
    throw new Error("DATABASE_URL is not configured");
  }

  const client = createPrismaClient(connectionString, 10);
  globalForPrisma.prisma = client;
  return client;
}

function getAuthPrisma() {
  if (globalForPrisma.authPrisma) return globalForPrisma.authPrisma;
  const connectionString =
    process.env.DATABASE_URL ?? process.env.DIRECT_URL;

  if (!connectionString) {
    throw new Error("DATABASE_URL is not configured");
  }

  const client = createPrismaClient(connectionString, 5);
  globalForPrisma.authPrisma = client;
  return client;
}

export const prisma = new Proxy<PrismaClient>({} as PrismaClient, {
  get(_, prop, receiver) {
    return Reflect.get(getPrisma(), prop, receiver);
  },
});

export const authPrisma = new Proxy<PrismaClient>({} as PrismaClient, {
  get(_, prop, receiver) {
    return Reflect.get(getAuthPrisma(), prop, receiver);
  },
});
