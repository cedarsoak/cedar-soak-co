import { sql } from "./db";
import { BOOKING } from "./booking-config";

// Per-booking clock in/out for Nick's live time on a job: prep, driving,
// setup, teardown. One running entry per booking; manual add/edit for
// anything missed. All display times are business time zone (Dayton).

export const TIME_ACTIVITIES = [
  { key: "prep", label: "Prep" },
  { key: "drive_delivery", label: "Drive to delivery" },
  { key: "setup", label: "Setup" },
  { key: "drive_home", label: "Drive home" },
  { key: "drive_pickup", label: "Drive to pickup" },
  { key: "teardown", label: "Teardown" },
  { key: "other", label: "Other" },
] as const;

export type TimeActivity = (typeof TIME_ACTIVITIES)[number]["key"];

export function isTimeActivity(v: string): v is TimeActivity {
  return TIME_ACTIVITIES.some((a) => a.key === v);
}

export function activityLabel(key: string): string {
  return TIME_ACTIVITIES.find((a) => a.key === key)?.label ?? key;
}

export interface TimeEntry {
  id: string;
  bookingId: string;
  activity: string;
  startedAt: string;
  endedAt: string | null;
  note: string | null;
  actor: string;
}

function mapEntry(r: Record<string, any>): TimeEntry { // eslint-disable-line @typescript-eslint/no-explicit-any
  return {
    id: r.id,
    bookingId: r.booking_id,
    activity: r.activity,
    startedAt: new Date(r.started_at).toISOString(),
    endedAt: r.ended_at ? new Date(r.ended_at).toISOString() : null,
    note: r.note ?? null,
    actor: r.actor ?? "Nick",
  };
}

export async function getTimeEntries(bookingId: string): Promise<TimeEntry[]> {
  const rows = await sql`
    SELECT * FROM booking_time_entries WHERE booking_id = ${bookingId}
    ORDER BY started_at DESC`;
  return rows.map(mapEntry);
}

export async function getRunningEntry(bookingId: string): Promise<TimeEntry | null> {
  const rows = await sql`
    SELECT * FROM booking_time_entries
    WHERE booking_id = ${bookingId} AND ended_at IS NULL
    ORDER BY started_at DESC LIMIT 1`;
  return rows[0] ? mapEntry(rows[0]) : null;
}

/** Minutes for an entry; running entries count up to now. */
export function entryMinutes(e: TimeEntry, now: Date = new Date()): number {
  const end = e.endedAt ? new Date(e.endedAt).getTime() : now.getTime();
  return Math.max(0, (end - new Date(e.startedAt).getTime()) / 60000);
}

export function formatMinutes(mins: number): string {
  const total = Math.round(mins);
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

export function totalsByActivity(entries: TimeEntry[]): { activity: string; label: string; minutes: number; count: number }[] {
  return TIME_ACTIVITIES.map((a) => {
    const mine = entries.filter((e) => e.activity === a.key);
    return {
      activity: a.key,
      label: a.label,
      minutes: mine.reduce((sum, e) => sum + entryMinutes(e), 0),
      count: mine.length,
    };
  }).filter((t) => t.count > 0);
}

/** "2026-12-31T14:30" (datetime-local) interpreted in the business time zone -> Date. */
export function parseLocalInput(value: string): Date | null {
  const m = value.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/);
  if (!m) return null;
  const [, iso, hh, mm] = m;
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: BOOKING.timeZone,
    timeZoneName: "shortOffset",
  }).formatToParts(new Date(`${iso}T12:00:00Z`));
  const name = parts.find((p) => p.type === "timeZoneName")?.value ?? "GMT-5";
  const om = name.match(/GMT([+-])(\d{1,2})(?::(\d{2}))?/);
  const offset = om ? (om[1] === "-" ? -1 : 1) * (Number(om[2]) * 60 + Number(om[3] ?? 0)) : -300;
  const d = new Date(Date.parse(`${iso}T${hh}:${mm}:00Z`) - offset * 60000);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Date -> "2026-12-31T14:30" in business time zone, for datetime-local inputs. */
export function toLocalInput(d: Date | string): string {
  const date = d instanceof Date ? d : new Date(d);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: BOOKING.timeZone,
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hour12: false,
  }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  const hour = get("hour") === "24" ? "00" : get("hour");
  return `${get("year")}-${get("month")}-${get("day")}T${hour}:${get("minute")}`;
}

export interface TimeReportRow {
  bookingId: string;
  ref: string;
  name: string;
  status: string;
  startDate: string;
  endDate: string;
  entries: number;
  minutes: number;
  running: boolean;
}

export async function getTimeReport(): Promise<{
  rows: TimeReportRow[];
  byActivity: { activity: string; label: string; minutes: number; count: number }[];
  totalMinutes: number;
  running: { bookingId: string; ref: string; name: string; activity: string; startedAt: string }[];
}> {
  const rows = await sql`
    SELECT e.*, b.ref, b.first_name, b.last_name, b.status, b.start_date, b.end_date
    FROM booking_time_entries e JOIN bookings b ON b.id = e.booking_id
    WHERE b.status <> 'test'
    ORDER BY e.started_at DESC`;
  const entries = rows.map(mapEntry);
  const byBooking = new Map<string, TimeReportRow>();
  for (const r of rows) {
    const e = mapEntry(r);
    let row = byBooking.get(e.bookingId);
    if (!row) {
      row = {
        bookingId: e.bookingId,
        ref: r.ref,
        name: `${r.first_name} ${r.last_name}`,
        status: r.status,
        startDate: r.start_date,
        endDate: r.end_date,
        entries: 0,
        minutes: 0,
        running: false,
      };
      byBooking.set(e.bookingId, row);
    }
    row.entries += 1;
    row.minutes += entryMinutes(e);
    if (!e.endedAt) row.running = true;
  }
  return {
    rows: [...byBooking.values()].sort((a, b) => b.startDate.localeCompare(a.startDate)),
    byActivity: totalsByActivity(entries),
    totalMinutes: entries.reduce((sum, e) => sum + entryMinutes(e), 0),
    running: rows
      .filter((r) => !r.ended_at)
      .map((r) => ({
        bookingId: r.booking_id,
        ref: r.ref,
        name: `${r.first_name} ${r.last_name}`,
        activity: r.activity,
        startedAt: new Date(r.started_at).toISOString(),
      })),
  };
}

// ---------------------------------------------------------------------------
// Mileage: odometer start/end per leg, for tax-deductible business miles.
// ---------------------------------------------------------------------------

export const MILEAGE_LEGS = [
  { key: "delivery", label: "Delivery leg" },
  { key: "pickup", label: "Pickup leg" },
  { key: "other", label: "Other business miles" },
] as const;

export function isMileageLeg(v: string): boolean {
  return MILEAGE_LEGS.some((l) => l.key === v);
}
export function legLabel(key: string): string {
  return MILEAGE_LEGS.find((l) => l.key === key)?.label ?? key;
}

export interface MileageEntry {
  id: string;
  bookingId: string;
  leg: string;
  odometerStart: number;
  odometerEnd: number;
  miles: number;
  drivenOn: string;
  note: string | null;
  actor: string;
}

function mapMileage(r: Record<string, any>): MileageEntry { // eslint-disable-line @typescript-eslint/no-explicit-any
  const start = Number(r.odometer_start);
  const end = Number(r.odometer_end);
  return {
    id: r.id,
    bookingId: r.booking_id,
    leg: r.leg,
    odometerStart: start,
    odometerEnd: end,
    miles: Math.round((end - start) * 10) / 10,
    drivenOn: typeof r.driven_on === "string" ? r.driven_on.slice(0, 10) : new Date(r.driven_on).toISOString().slice(0, 10),
    note: r.note ?? null,
    actor: r.actor ?? "Nick",
  };
}

export async function getMileageEntries(bookingId: string): Promise<MileageEntry[]> {
  const rows = await sql`
    SELECT * FROM booking_mileage_entries WHERE booking_id = ${bookingId}
    ORDER BY driven_on DESC, created_at DESC`;
  return rows.map(mapMileage);
}

export async function getMileageReport(): Promise<{
  totalMiles: number;
  byLeg: { leg: string; label: string; miles: number; count: number }[];
  byBooking: Map<string, number>;
  entries: (MileageEntry & { ref: string; name: string })[];
}> {
  const rows = await sql`
    SELECT m.*, b.ref, b.first_name, b.last_name
    FROM booking_mileage_entries m JOIN bookings b ON b.id = m.booking_id
    WHERE b.status <> 'test'
    ORDER BY m.driven_on DESC, m.created_at DESC`;
  const entries = rows.map((r) => ({ ...mapMileage(r), ref: r.ref as string, name: `${r.first_name} ${r.last_name}` }));
  const byBooking = new Map<string, number>();
  for (const e of entries) byBooking.set(e.bookingId, (byBooking.get(e.bookingId) ?? 0) + e.miles);
  return {
    totalMiles: Math.round(entries.reduce((s, e) => s + e.miles, 0) * 10) / 10,
    byLeg: MILEAGE_LEGS.map((l) => {
      const mine = entries.filter((e) => e.leg === l.key);
      return { leg: l.key, label: l.label, miles: Math.round(mine.reduce((s, e) => s + e.miles, 0) * 10) / 10, count: mine.length };
    }).filter((x) => x.count > 0),
    byBooking,
    entries,
  };
}
