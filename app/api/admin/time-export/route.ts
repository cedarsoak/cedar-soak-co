import { requireAdmin } from "@/lib/admin-auth";
import { sql } from "@/lib/db";
import { activityLabel, entryMinutes, legLabel, toLocalInput } from "@/lib/time-tracking";

export const dynamic = "force-dynamic";

const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;

/** CSV of every time + mileage entry, for tax/accountant records. Admin only. */
export async function GET() {
  await requireAdmin();
  const timeRows = await sql`
    SELECT e.*, b.ref, b.first_name, b.last_name
    FROM booking_time_entries e JOIN bookings b ON b.id = e.booking_id
    WHERE b.status <> 'test' ORDER BY e.started_at`;
  const mileRows = await sql`
    SELECT m.*, b.ref, b.first_name, b.last_name
    FROM booking_mileage_entries m JOIN bookings b ON b.id = m.booking_id
    WHERE b.status <> 'test' ORDER BY m.driven_on, m.created_at`;

  const lines: string[] = [
    "type,date,booking_ref,customer,activity_or_leg,start,end,minutes,hours,odometer_start,odometer_end,miles,note,actor",
  ];
  for (const r of timeRows) {
    const mins = entryMinutes({
      id: r.id, bookingId: r.booking_id, activity: r.activity,
      startedAt: new Date(r.started_at).toISOString(),
      endedAt: r.ended_at ? new Date(r.ended_at).toISOString() : null,
      note: r.note, actor: r.actor,
    });
    lines.push([
      "time",
      toLocalInput(r.started_at).slice(0, 10),
      r.ref,
      `${r.first_name} ${r.last_name}`,
      activityLabel(r.activity),
      toLocalInput(r.started_at).replace("T", " "),
      r.ended_at ? toLocalInput(r.ended_at).replace("T", " ") : "running",
      Math.round(mins),
      (mins / 60).toFixed(2),
      "", "", "",
      r.note ?? "",
      r.actor,
    ].map(esc).join(","));
  }
  for (const r of mileRows) {
    const miles = Math.round((Number(r.odometer_end) - Number(r.odometer_start)) * 10) / 10;
    lines.push([
      "mileage",
      typeof r.driven_on === "string" ? r.driven_on.slice(0, 10) : new Date(r.driven_on).toISOString().slice(0, 10),
      r.ref,
      `${r.first_name} ${r.last_name}`,
      legLabel(r.leg),
      "", "", "", "",
      r.odometer_start,
      r.odometer_end,
      miles.toFixed(1),
      r.note ?? "",
      r.actor,
    ].map(esc).join(","));
  }

  return new Response(lines.join("\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="cedar-soak-time-mileage.csv"`,
    },
  });
}
