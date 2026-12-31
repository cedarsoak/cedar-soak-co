import { NextRequest, NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { mapBooking } from "@/lib/bookings";
import { sendCustomCustomerEmail } from "@/lib/emails";
import { formatDate } from "@/lib/dates";

export const dynamic = "force-dynamic";

// Daily: send the 24-hour pickup reminder for tomorrow's pickups
// (end_date = pickup day) that haven't received one yet.
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const rows = await sql`
    SELECT b.* FROM bookings b
    WHERE b.status = 'confirmed'
      AND b.end_date = (CURRENT_DATE + INTERVAL '1 day')::date::text
      AND NOT EXISTS (
        SELECT 1 FROM booking_activity a
        WHERE a.booking_id = b.id AND a.channel = 'email-out'
          AND a.summary LIKE '%Tomorrow: your Cedar Soak pickup%'
      )`;
  let sent = 0;
  for (const row of rows) {
    const b = mapBooking(row);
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
  return NextResponse.json({ checked: rows.length, sent });
}
