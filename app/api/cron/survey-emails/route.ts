import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { sql } from "@/lib/db";
import { mapBooking } from "@/lib/bookings";
import { sendSurveyEmail } from "@/lib/emails";
import { siteUrl } from "@/lib/stripe";
import { localDateHour } from "@/lib/timezone";

export const dynamic = "force-dynamic";

// Sends the pickup-night survey at 8 PM customer-local time on the day the
// booking is marked Completed (Nick marks it when he pulls away with the
// trailer; completed_at is stamped then). If completion is marked after the
// last evening slot, it catches up at 8 PM the next day. Deduped via
// booking_activity. Cron slots 00:00-06:00 UTC cover 8 PM across US zones
// in both DST seasons (ET 00/01 UTC ... HI 06 UTC).
// ?test=1 sends one test to cedarsoak@gmail.com, no customer send.
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const isTest = req.nextUrl.searchParams.get("test") === "1";
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (isTest) {
    const rows = await sql`SELECT * FROM bookings ORDER BY created_at DESC LIMIT 1`;
    if (!rows.length) return NextResponse.json({ test: true, sent: 0, note: "no bookings" });
    const b = mapBooking(rows[0]);
    const token = "test-preview";
    const ok = await sendSurveyEmail(b, `${siteUrl()}/survey/${token}`, "cedarsoak@gmail.com");
    return NextResponse.json({ test: true, sent: ok ? 1 : 0, to: "cedarsoak@gmail.com" });
  }
  const rows = await sql`
    SELECT b.* FROM bookings b
    WHERE b.status = 'completed'
      AND COALESCE(b.completed_at, b.end_date::timestamp) >= now() - INTERVAL '3 days'
      AND NOT EXISTS (
        SELECT 1 FROM booking_activity a
        WHERE a.booking_id = b.id AND a.channel = 'email-out'
          AND a.summary LIKE '%Survey email sent%'
      )`;
  let sent = 0;
  let eligible = 0;
  const now = new Date();
  for (const row of rows) {
    const b = mapBooking(row);
    const local = localDateHour(now, b.timezone);
    // Completion date in the customer's timezone; bookings completed before
    // completed_at existed fall back to their pickup (end) date.
    const completedLocalDate = row.completed_at
      ? localDateHour(new Date(row.completed_at), b.timezone).date
      : b.endDate;
    if (local.date < completedLocalDate || local.hour < 20) continue;
    eligible += 1;
    let token = row.survey_token as string | null;
    if (!token) {
      token = randomUUID();
      await sql`UPDATE bookings SET survey_token = ${token} WHERE id = ${row.id}`;
    }
    if (await sendSurveyEmail(b, `${siteUrl()}/survey/${token}`)) sent += 1;
  }
  return NextResponse.json({ checked: rows.length, eligible, sent });
}
