export type GigAgreementSummaryInput = {
  offerAmount: number | null;
  currency: string;
  status: string;
  paymentStatus: string;
};

export type CurrencyTotal = {
  currency: string;
  amount: number;
};

export type ArtistGigSummary = {
  paidEarnings: CurrencyTotal[];
  awaitingConfirmation: CurrencyTotal[];
  unpaidCompleted: CurrencyTotal[];
  completedCount: number;
  activeCount: number;
  unknownAmountCount: number;
};

const CLOSED_STATUSES = new Set(["CANCELLED", "EXPIRED"]);

function addToCurrency(map: Map<string, number>, currency: string, amount: number) {
  const code = currency || "INR";
  map.set(code, (map.get(code) ?? 0) + amount);
}

function toCurrencyTotals(map: Map<string, number>): CurrencyTotal[] {
  return [...map.entries()]
    .filter(([, amount]) => amount > 0)
    .map(([currency, amount]) => ({ currency, amount }))
    .sort((a, b) => a.currency.localeCompare(b.currency));
}

export function summarizeGigAgreements(agreements: GigAgreementSummaryInput[]): ArtistGigSummary {
  const paid = new Map<string, number>();
  const awaiting = new Map<string, number>();
  const unpaidCompleted = new Map<string, number>();
  let completedCount = 0;
  let activeCount = 0;
  let unknownAmountCount = 0;

  for (const agreement of agreements) {
    if (CLOSED_STATUSES.has(agreement.status)) continue;

    const amount = agreement.offerAmount ?? 0;
    if (agreement.offerAmount == null) unknownAmountCount += 1;

    if (agreement.paymentStatus === "PAID") {
      addToCurrency(paid, agreement.currency, amount);
    } else if (agreement.paymentStatus === "ARTIST_REPORTED") {
      addToCurrency(awaiting, agreement.currency, amount);
    }

    if (agreement.status === "COMPLETED") {
      completedCount += 1;
      if (agreement.paymentStatus !== "PAID") {
        addToCurrency(unpaidCompleted, agreement.currency, amount);
      }
    } else if (agreement.status === "ACTIVE") {
      activeCount += 1;
    }
  }

  return {
    paidEarnings: toCurrencyTotals(paid),
    awaitingConfirmation: toCurrencyTotals(awaiting),
    unpaidCompleted: toCurrencyTotals(unpaidCompleted),
    completedCount,
    activeCount,
    unknownAmountCount,
  };
}
