import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin-auth";
import { isDatabaseConfigured, query } from "@/lib/db";

export const dynamic = "force-dynamic";

// Unread counts for the admin nav badges (Bookings + Surveys).
export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!isDatabaseConfigured()) return NextResponse.json({ bookings: 0, surveys: 0 });
  try {
    const rows = await query(
      `SELECT
         (SELECT count(*)::int FROM booking_surveys WHERE viewed_at IS NULL) AS surveys,
         (SELECT count(*)::int FROM bookings b
           WHERE b.status <> 'test'
             AND GREATEST(b.created_at, b.updated_at) >
                 COALESCE((SELECT value FROM admin_state WHERE key = 'bookings_last_viewed_at'), now())
         ) AS bookings`
    );
    return NextResponse.json({ bookings: rows[0]?.bookings ?? 0, surveys: rows[0]?.surveys ?? 0 });
  } catch {
    return NextResponse.json({ bookings: 0, surveys: 0 });
  }
}
