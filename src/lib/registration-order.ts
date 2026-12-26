import type { Prisma } from "@/generated/prisma/client";

export const CALLING_ORDER: Prisma.RegistrationOrderByWithRelationInput[] = [
  { callOrder: { sort: "asc", nulls: "last" } },
  { createdAt: "asc" },
  { id: "asc" },
];

export const CATEGORY_CALLING_ORDER: Prisma.RegistrationOrderByWithRelationInput[] = [
  { category: { name: "asc" } },
  ...CALLING_ORDER,
];

type CallingOrderItem = {
  callOrder: number | null;
  createdAt: Date;
  id: string;
};

export function compareCallingOrder(a: CallingOrderItem, b: CallingOrderItem): number {
  const aOrder = a.callOrder ?? Number.MAX_SAFE_INTEGER;
  const bOrder = b.callOrder ?? Number.MAX_SAFE_INTEGER;
  if (aOrder !== bOrder) return aOrder - bOrder;
  const aTime = a.createdAt.getTime();
  const bTime = b.createdAt.getTime();
  if (aTime !== bTime) return aTime - bTime;
  return a.id.localeCompare(b.id);
}
