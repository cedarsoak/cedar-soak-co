"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

export default function SurveysNavLink({ initialUnread }: { initialUnread: number }) {
  const pathname = usePathname();
  const [unread, setUnread] = useState(initialUnread);
  const onSurveys = pathname?.startsWith("/admin/surveys");

  useEffect(() => {
    if (onSurveys) { setUnread(0); return; }
    let live = true;
    const poll = async () => {
      try {
        const res = await fetch("/api/admin/surveys/unread", { cache: "no-store" });
        if (res.ok && live) setUnread((await res.json()).unread ?? 0);
      } catch { /* keep last known count */ }
    };
    poll();
    const id = setInterval(poll, 60000);
    return () => { live = false; clearInterval(id); };
  }, [onSurveys]);

  return (
    <Link href="/admin/surveys" style={{ position: "relative" }} aria-label={unread > 0 ? `Surveys, ${unread} new` : "Surveys"}>
      Surveys
      {unread > 0 && !onSurveys && (
        <span aria-hidden="true" style={{
          position: "absolute", top: 2, right: -2, minWidth: 18, height: 18,
          padding: "0 5px", borderRadius: 100, background: "#C0392B", color: "#fff",
          fontSize: 11, fontWeight: 700, lineHeight: "18px", textAlign: "center",
          boxSizing: "border-box",
        }}>{unread > 99 ? "99+" : unread}</span>
      )}
    </Link>
  );
}
