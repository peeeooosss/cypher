const TRANSIENT_PG_CODES = new Set([
  "08000",
  "08001",
  "08003",
  "08004",
  "08006",
  "40001",
  "40P01",
  "53300",
  "57P01",
  "57P02",
  "57P03",
]);

const TRANSIENT_NET_CODES = new Set([
  "EAI_AGAIN",
  "ECONNRESET",
  "ENOTFOUND",
  "EPIPE",
  "ETIMEDOUT",
]);

export function isTransientPgError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const code = "code" in error ? String(error.code) : "";
  if (TRANSIENT_PG_CODES.has(code) || TRANSIENT_NET_CODES.has(code)) return true;
  const message = error instanceof Error ? error.message : "";
  return /Connection terminated|Connection timeout|Connection closed|timeout exceeded|terminating connection/i.test(message);
}

export async function withPgRetry<T>(fn: () => Promise<T>, attempts = 3): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      if (attempt === attempts || !isTransientPgError(error)) throw error;
      await new Promise((resolve) => setTimeout(resolve, attempt === 1 ? 150 : 400));
    }
  }
  throw lastError;
}
