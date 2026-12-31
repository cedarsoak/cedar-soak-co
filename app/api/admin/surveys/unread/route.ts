import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin-auth";
import { isDatabaseConfigured, query } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!isDatabaseConfigured()) return NextResponse.json({ unread: 0 });
  try {
    const rows = await query(
      `SELECT count(*)::int AS unread FROM booking_surveys WHERE viewed_at IS NULL`
    );
    return NextResponse.json({ unread: rows[0]?.unread ?? 0 });
  } catch {
    return NextResponse.json({ unread: 0 });
  }
}
