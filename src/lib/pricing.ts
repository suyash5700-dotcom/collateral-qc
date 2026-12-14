/** Credit packs sold through Razorpay. Prices in paise (₹1 = 100 paise). */
export const CREDIT_PACKS = [
  { id: "starter", name: "Starter", credits: 5, pricePaise: 1_999_00, blurb: "Try it on a few brochures" },
  { id: "studio", name: "Studio", credits: 20, pricePaise: 6_999_00, blurb: "For agencies and in-house teams" },
  { id: "developer", name: "Developer", credits: 60, pricePaise: 17_999_00, blurb: "Multiple projects every month" },
] as const;

export type PackId = (typeof CREDIT_PACKS)[number]["id"];

export function findPack(id: string) {
  return CREDIT_PACKS.find((p) => p.id === id);
}

/**
 * Credits a check costs. One credit covers up to 24 pages of collateral and
 * drawings combined; every further 24 pages adds a credit.
 */
export const PAGES_PER_CREDIT = 24;
export function creditsForPages(totalPages: number) {
  return Math.max(1, Math.ceil(totalPages / PAGES_PER_CREDIT));
}

export function formatINR(paise: number) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(paise / 100);
}
