import { NextRequest, NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { mapBooking } from "@/lib/bookings";
import { sendCustomCustomerEmail } from "@/lib/emails";
import { addDays, formatDate } from "@/lib/dates";
import { localDateHour } from "@/lib/timezone";

export const dynamic = "force-dynamic";

// Sends the 24-hour pickup reminder at 10 AM customer-local time
// the day before pickup (end_date), deduped via booking_activity.
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const rows = await sql`
    SELECT b.* FROM bookings b
    WHERE b.status = 'delivered'
      AND b.end_date BETWEEN (CURRENT_DATE - INTERVAL '1 day')::date::text AND (CURRENT_DATE + INTERVAL '2 days')::date::text
      AND NOT EXISTS (
        SELECT 1 FROM booking_activity a
        WHERE a.booking_id = b.id AND a.channel = 'email-out'
          AND a.summary LIKE '%Tomorrow: your Cedar Soak pickup%'
      )`;
  let sent = 0;
  let eligible = 0;
  const now = new Date();
  for (const row of rows) {
    const b = mapBooking(row);
    // 10 AM in the customer's timezone, the day before. Cron slots cover
    // 14:00-20:00 UTC daily (10 AM across US zones, DST included); dedupe
    // via booking_activity makes repeat slots no-ops.
    const local = localDateHour(now, b.timezone);
    const target = b.endDate;
    if (local.date !== addDays(target, -1) || local.hour < 10) continue;
    eligible += 1;
    const body = [
      `Hi ${b.firstName}, this is Nick & Sarah with Cedar Soak — hope you're enjoying your soak! Pickup is tomorrow (${formatDate(b.endDate)}). A few easy steps tonight and in the morning help pickup go smoothly:`,
      `Tonight (last night):\n🚫 No fires past 10:00 PM — let the fire die out on its own overnight so the firebox cools down.\n🚫 Never add water to the firebox to put out the fire. Water in the firebox means a $100 fee for cleaning and potential damage.`,
      `Tomorrow morning:\n✔️ Hook up your hose and start draining the tub, so the water is empty (or nearly) when we arrive.\n✔️ Pull all trash and personal belongings off and away from the trailer.\n✔️ Clear the path so we can go straight to teardown and get out of your way.`,
      `Questions, just call or text us. Thanks for soaking with Cedar Soak!`,
      `— Nick & Sarah, Cedar Soak Co.\n937-604-6399`,
    ].join("\n\n");
    const ok = await sendCustomCustomerEmail(b, "Tomorrow: your Cedar Soak pickup", body, "System (24h pickup reminder)");
    if (ok) sent += 1;
  }
  return NextResponse.json({ checked: rows.length, eligible, sent });
}
