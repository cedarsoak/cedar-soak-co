// Pricing math shared by the booking page, the checkout API and the admin.
// Pure functions only — no database or network — so it runs anywhere.

import { BOOKING, PackageKey } from "./booking-config";

export function dollars(cents: number | null | undefined): string {
  const value = (cents ?? 0) / 100;
  return value.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
    maximumFractionDigits: 2,
  });
}

/** "$12.50" / "12.5" / "12" -> 1250. Returns null for blank or invalid input. */
export function parseDollarsToCents(input: unknown): number | null {
  if (input === null || input === undefined) return null;
  const cleaned = String(input).replace(/[$,\s]/g, "");
  if (cleaned === "") return null;
  if (!/^-?\d+(\.\d{0,2})?$/.test(cleaned)) return null;
  return Math.round(parseFloat(cleaned) * 100);
}

export function deliveryFeeCents(miles: number | null | undefined): number | null {
  if (miles === null || miles === undefined || Number.isNaN(miles)) return null;
  const d = BOOKING.delivery;
  if (miles <= d.freeRadiusMiles) return 0;
  const extraMiles = Math.ceil(miles - d.freeRadiusMiles);
  return d.feeCents + extraMiles * d.perMileCents;
}

export function packageCents(pkg: string | null | undefined): number {
  if (pkg === "lux") return BOOKING.packages.lux.addOnCents ?? 0;
  return 0;
}

export function packageLabel(pkg: string | null | undefined): string {
  const key = (pkg || "escape") as PackageKey;
  return BOOKING.packages[key]?.label ?? String(pkg);
}

export interface PriceInput {
  nights: number;
  /** ISO delivery date; enables holiday-night markup when set. */
  startDate?: string | null;
  /** Stored holiday markup for an existing booking (overrides startDate math). */
  holidayCents?: number | null;
  nightlyRateCents?: number;
  bonusNight: boolean;
  packageKey?: string | null;
  packageCents?: number | null;
  deliveryMiles?: number | null;
  deliveryOverrideCents?: number | null;
  discountCents?: number | null;
  promoCode?: string | null;
  /** Referral discounts and credits. */
  creditCents?: number | null;
  extrasCents?: number | null;
}

export interface PriceBreakdown {
  nights: number;
  nightlyRateCents: number;
  rentalCents: number;
  holidayCents: number;
  bonusNightCents: number;
  packageCents: number;
  deliveryCents: number | null; // null = not calculated yet
  discountCents: number;
  creditCents: number;
  extrasCents: number;
  totalCents: number; // rental total (excludes the damage deposit unless it applies)
  depositCents: number;
  dueTodayCents: number;
  balanceAfterDepositCents: number;
}

export function normalizePromo(code: string | null | undefined): string {
  return String(code ?? "").trim().toUpperCase().replace(/[^A-Z0-9-]/g, "");
}

/** True when the code unlocks the bonus-night offer (e.g. AFTERGLOW). */
export function isBonusPromo(code: string | null | undefined): boolean {
  const c = normalizePromo(code);
  return Boolean(c) && (BOOKING.bonusNight.promoCodes as readonly string[]).includes(c);
}

/** True when the code waives the holiday-night markup (WAIVEHOLIDAY, through 2026-12-31). */
export function isHolidayFreePromo(code: string | null | undefined): boolean {
  const c = normalizePromo(code);
  if (!c || !(BOOKING.holidayPricing.freePromoCodes as readonly string[]).includes(c)) return false;
  return new Date().toISOString().slice(0, 10) <= BOOKING.holidayPricing.freePromoExpires;
}

/** The free night applies with a bonus promo code and a long enough stay. */
export function bonusNightQualifies(nights: number, promoCode: string | null | undefined): boolean {
  return BOOKING.bonusNight.enabled && isBonusPromo(promoCode) && nights >= BOOKING.bonusNight.minNightsForFreeNight;
}

/** Rental price before extras: 2-night Winter Weekday Special is flat $549; 3+ nights per night ($747 for 3). */
export function stayPriceCents(nights: number, rate: number = BOOKING.nightlyRateCents): number {
  if (nights === BOOKING.stays.winterWeekday.nights) return BOOKING.stays.winterWeekday.priceCents;
  return nights * rate;
}

/** True when a 2-night stay may start on this ISO date (Winter Weekday Special: Tuesday check-in). */
export function winterWeekdayCheckInAllowed(startIso: string): boolean {
  const day = new Date(`${startIso}T00:00:00Z`).getUTCDay();
  return (BOOKING.stays.winterWeekday.checkInDays as readonly number[]).includes(day);
}

/** How the rental line reads on receipts: "Winter Weekday Special (2 nights)", "Cedar Soak (3 nights)", "5 nights × $249". */
export function stayLabel(nights: number, rate: number = BOOKING.nightlyRateCents): string {
  if (nights === BOOKING.stays.winterWeekday.nights) return `${BOOKING.stays.winterWeekday.name} (2 nights)`;
  if (nights === BOOKING.stays.cedarSoak.nights && rate === BOOKING.nightlyRateCents) return `${BOOKING.stays.cedarSoak.name} (3 nights)`;
  return `${nights} nights × ${dollars(rate)}`;
}

function nthWeekdayOfMonth(year: number, month: number, weekday: number, n: number): string {
  const first = new Date(Date.UTC(year, month - 1, 1));
  const offset = (weekday - first.getUTCDay() + 7) % 7;
  const day = 1 + offset + (n - 1) * 7;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function lastWeekdayOfMonth(year: number, month: number, weekday: number): string {
  const last = new Date(Date.UTC(year, month, 0));
  const offset = (last.getUTCDay() - weekday + 7) % 7;
  return `${year}-${String(month).padStart(2, "0")}-${String(last.getUTCDate() - offset).padStart(2, "0")}`;
}

/** Markup % for one night's ISO date: 30 New Year's Eve/Valentine's, 20 major holidays, else 0. */
export function holidayMarkupPct(isoDate: string): number {
  const md = isoDate.slice(5);
  if (md === "12-31" || (BOOKING.holidayPricing.premiumHolidays as readonly string[]).includes(md)) return BOOKING.holidayPricing.newYearsEveMarkupPct;
  if ((BOOKING.holidayPricing.fixedHolidays as readonly string[]).includes(md)) return BOOKING.holidayPricing.holidayMarkupPct;
  const year = Number(isoDate.slice(0, 4));
  const computed = [
    lastWeekdayOfMonth(year, 5, 1), // Memorial Day (last Mon of May)
    nthWeekdayOfMonth(year, 9, 1, 1), // Labor Day (first Mon of Sep)
    nthWeekdayOfMonth(year, 11, 4, 4), // Thanksgiving (fourth Thu of Nov)
  ];
  return computed.includes(isoDate) ? BOOKING.holidayPricing.holidayMarkupPct : 0;
}

/** True when any night of the stay falls on a major/premium holiday. */
export function stayIncludesHoliday(startIso: string, nights: number): boolean {
  const start = new Date(`${startIso}T00:00:00Z`);
  for (let i = 0; i < nights; i++) {
    const d = new Date(start.getTime() + i * 86400000);
    if (holidayMarkupPct(d.toISOString().slice(0, 10)) > 0) return true;
  }
  return false;
}

/** Cancellation notice (hours) for a stay: 7 days if it includes a holiday, else 48 hours. */
export function cancellationNoticeHoursForStay(startIso: string | null | undefined, nights: number): number {
  return startIso && stayIncludesHoliday(startIso, nights)
    ? BOOKING.holidayCancellationNoticeDays * 24
    : BOOKING.cancellationNoticeHours;
}

/** Customer-facing label, e.g. "7 days" for holiday stays, "48 hours" otherwise. */
export function cancellationNoticeLabel(startIso: string | null | undefined, nights: number): string {
  return cancellationNoticeHoursForStay(startIso, nights) >= 24 * BOOKING.holidayCancellationNoticeDays
    ? `${BOOKING.holidayCancellationNoticeDays} days`
    : `${BOOKING.cancellationNoticeHours} hours`;
}

/** Total holiday markup for a stay, rounded to whole dollars per holiday night. */
export function holidayMarkupCents(startIso: string, nights: number, rate: number = BOOKING.nightlyRateCents): number {
  let total = 0;
  const start = new Date(`${startIso}T00:00:00Z`);
  for (let i = 0; i < nights; i++) {
    const d = new Date(start.getTime() + i * 86400000);
    const pct = holidayMarkupPct(d.toISOString().slice(0, 10));
    if (pct > 0) total += Math.round((rate * (1 + pct / 100)) / 100) * 100 - rate;
  }
  return total;
}

export function computePrice(input: PriceInput): PriceBreakdown {
  const rate = input.nightlyRateCents ?? BOOKING.nightlyRateCents;
  const rentalCents = stayPriceCents(input.nights, rate);
  const holidayCents =
    input.holidayCents !== null && input.holidayCents !== undefined
      ? input.holidayCents
      : isHolidayFreePromo(input.promoCode)
        ? 0
        : input.startDate
          ? holidayMarkupCents(input.startDate, input.nights, rate)
          : 0;
  const bonusNightCents = input.bonusNight ? rate : 0;
  const pkg = input.packageCents ?? packageCents(input.packageKey);
  const delivery =
    input.deliveryOverrideCents !== null && input.deliveryOverrideCents !== undefined
      ? input.deliveryOverrideCents
      : deliveryFeeCents(input.deliveryMiles);
  const discount = input.discountCents ?? 0;
  const extras = input.extrasCents ?? 0;
  const beforeCredit = rentalCents + holidayCents - bonusNightCents + pkg + (delivery ?? 0) - discount + extras;
  const credit = Math.min(Math.max(0, input.creditCents ?? 0), Math.max(0, beforeCredit));
  const totalCents = beforeCredit - credit;
  const depositCents = BOOKING.depositCents;
  return {
    nights: input.nights,
    nightlyRateCents: rate,
    rentalCents,
    holidayCents,
    bonusNightCents,
    packageCents: pkg,
    deliveryCents: delivery,
    discountCents: discount,
    creditCents: credit,
    extrasCents: extras,
    totalCents,
    depositCents,
    dueTodayCents: depositCents,
    balanceAfterDepositCents: BOOKING.depositAppliesToRental ? totalCents - depositCents : totalCents,
  };
}

/** What the share link offers, e.g. "Friends get $25 off their rental, and you get $25 off yours for each friend who books." */
export function referralRewardText(): string | null {
  const friend = BOOKING.referral.friendDiscountCents;
  const you = BOOKING.referral.referrerCreditCents;
  if (!friend && !you) return null;
  if (friend && you) return `Friends get ${dollars(friend)} off their rental, and you get ${dollars(you)} off yours for each friend who books.`;
  if (friend) return `Friends get ${dollars(friend)} off their rental when they book with your link.`;
  return `You get ${dollars(you)} off your rental for each friend who books with your link.`;
}

/** Straight-line miles between two lat/lng points. */
export function haversineMiles(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (x: number) => (x * Math.PI) / 180;
  const R = 3958.8;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}
