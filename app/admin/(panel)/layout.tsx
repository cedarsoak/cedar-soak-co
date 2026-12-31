import Link from "next/link";
import { requireAdmin } from "@/lib/admin-auth";
import { logout } from "../auth-actions";
import { isDatabaseConfigured, query } from "@/lib/db";
import { NavBadgeLink } from "./surveys-nav-link";

export const dynamic = "force-dynamic";

export default async function AdminPanelLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  let unreadSurveys = 0;
  let unreadBookings = 0;
  if (isDatabaseConfigured()) {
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
      unreadSurveys = rows[0]?.surveys ?? 0;
      unreadBookings = rows[0]?.bookings ?? 0;
    } catch { unreadSurveys = 0; unreadBookings = 0; }
  }
  return (
    <div className="ad">
      <header className="ad-top">
        <div className="ad-top-in">
          <Link href="/admin" className="ad-brand">
            Cedar Soak<span>Admin</span>
          </Link>
          <nav className="ad-nav">
            <NavBadgeLink href="/admin" label="Bookings" field="bookings" initialUnread={unreadBookings} exact />
            <Link href="/admin/bookings/new">+ New booking</Link>
            <Link href="/admin/availability">Block dates</Link>
            <Link href="/admin/time">Time &amp; mileage</Link>
            <NavBadgeLink href="/admin/surveys" label="Surveys" field="surveys" initialUnread={unreadSurveys} />
            <a href="/" target="_blank" rel="noreferrer">
              View site ↗
            </a>
          </nav>
          <form action={logout}>
            <button type="submit">Sign out</button>
          </form>
        </div>
      </header>
      <main className="ad-main">{children}</main>
    </div>
  );
}
