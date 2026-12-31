import { NextRequest, NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { mapBooking } from "@/lib/bookings";
import { sendCustomCustomerEmail } from "@/lib/emails";
import { formatDate } from "@/lib/dates";

export const dynamic = "force-dynamic";

// Daily: send the 24-hour delivery confirmation for tomorrow's confirmed
// bookings that haven't received one yet (template: Suzanne, Dec 2026).
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const rows = await sql`
    SELECT b.* FROM bookings b
    WHERE b.status = 'confirmed'
      AND b.start_date = (CURRENT_DATE + INTERVAL '1 day')::date::text
      AND NOT EXISTS (
        SELECT 1 FROM booking_activity a
        WHERE a.booking_id = b.id AND a.channel = 'email-out'
          AND a.summary LIKE '%Tomorrow: your Cedar Soak delivery%'
      )`;
  let sent = 0;
  for (const row of rows) {
    const b = mapBooking(row);
    const body = [
      `Hi ${b.firstName}, this is Sarah with Cedar Soak — looking forward to tomorrow (${formatDate(b.startDate)}).`,
      `I'd like to arrive around 10:00 AM (give or take 30 minutes) to deliver and set up, since filling and heating takes a few hours once the tub is in place. Would that window work for you?`,
      `Two quick things that help tomorrow go smoothly:\n- Will someone be home?\n- Please make sure an outdoor spigot is accessible and has water running to it — with overnight lows this cold, it may be shut off for winter. If your hose reaches the spot, I can start the fill as soon as the tub is set; if not, I'll bring one to extend with.`,
      `One thing to plan for: the fill takes about an hour and a half to two hours, and someone should be around to shut the water off so it doesn't overfill. If no one will be home during that window, I can stay and watch the fill for an additional $75 — just let me know either way.`,
      `We'll get you set up, walk you through firing, and get out of your way.`,
      `Questions or concerns, please give me a call or send a text.`,
      `— Sarah, Cedar Soak Co.\n937-604-6399`,
    ].join("\n\n");
    const ok = await sendCustomCustomerEmail(b, "Tomorrow: your Cedar Soak delivery", body, "System (24h confirmation)");
    if (ok) sent += 1;
  }
  return NextResponse.json({ checked: rows.length, sent });
}
