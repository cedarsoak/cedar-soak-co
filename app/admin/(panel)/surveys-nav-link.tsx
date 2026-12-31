"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

// Admin nav link with an unread-count badge. The badge is an inline pill
// inside the link (never absolutely positioned), so the horizontally
// scrolling mobile nav cannot clip it. It stays visible on arrival at its
// own page (the visit clears the count server-side); the next navigation
// or poll after leaving shows the cleared state.
export function NavBadgeLink({
  href,
  label,
  field,
  initialUnread,
  exact = false,
}: {
  href: string;
  label: string;
  field: "bookings" | "surveys";
  initialUnread: number;
  exact?: boolean;
}) {
  const pathname = usePathname();
  const [unread, setUnread] = useState(initialUnread);
  const onPage = exact ? pathname === href : pathname?.startsWith(href);

  useEffect(() => { setUnread(initialUnread); }, [initialUnread]);

  useEffect(() => {
    let live = true;
    const poll = async () => {
      try {
        const res = await fetch("/api/admin/badges", { cache: "no-store" });
        if (res.ok && live) setUnread((await res.json())[field] ?? 0);
      } catch { /* keep last known count */ }
    };
    // Off-page: check now. On-page: the visit just cleared the count, so
    // keep the arrival badge visible until the first interval poll.
    if (!onPage) poll();
    const id = setInterval(poll, 30000);
    return () => { live = false; clearInterval(id); };
  }, [onPage, field]);

  return (
    <Link href={href} aria-label={unread > 0 ? `${label}, ${unread} new` : label}>
      {label}
      {unread > 0 && (
        <span className="ad-nav-badge" aria-hidden="true">{unread > 99 ? "99+" : unread}</span>
      )}
    </Link>
  );
}
