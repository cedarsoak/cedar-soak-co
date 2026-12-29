import { sql } from "./db";

// Per-booking activity log + timestamped notes.
// Outbound system emails, payments and checklist actions are logged here;
// inbound email/SMS will join the same feed when those integrations exist.

export type ActivityEntry = {
  id: string;
  channel: string; // email-out | email-in | sms-out | sms-in | payment | checklist | note | system
  summary: string;
  detail: string | null;
  actor: string;
  createdAt: string;
};

export async function logActivity(
  bookingId: string,
  channel: string,
  summary: string,
  actor = "System",
  detail: string | null = null,
): Promise<void> {
  try {
    await sql`
      INSERT INTO booking_activity (booking_id, channel, summary, detail, actor)
      VALUES (${bookingId}, ${channel}, ${summary}, ${detail}, ${actor})`;
  } catch (err) {
    console.error("activity log failed", err);
  }
}

export async function getActivity(bookingId: string, limit = 100): Promise<ActivityEntry[]> {
  const rows = await sql`
    SELECT * FROM booking_activity WHERE booking_id = ${bookingId}
    ORDER BY created_at DESC LIMIT ${limit}`;
  return rows.map((r) => ({
    id: r.id,
    channel: r.channel,
    summary: r.summary,
    detail: r.detail,
    actor: r.actor,
    createdAt: new Date(r.created_at).toISOString(),
  }));
}

export type BookingNote = {
  id: string;
  body: string;
  author: string;
  createdAt: string;
};

export async function getNotes(bookingId: string): Promise<BookingNote[]> {
  const rows = await sql`
    SELECT * FROM booking_notes WHERE booking_id = ${bookingId}
    ORDER BY created_at DESC`;
  return rows.map((r) => ({
    id: r.id,
    body: r.body,
    author: r.author,
    createdAt: new Date(r.created_at).toISOString(),
  }));
}

export async function addNote(bookingId: string, body: string, author: string): Promise<void> {
  await sql`
    INSERT INTO booking_notes (booking_id, body, author)
    VALUES (${bookingId}, ${body}, ${author})`;
  await logActivity(bookingId, "note", "Note added", author, body.slice(0, 200));
}
