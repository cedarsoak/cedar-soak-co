import Link from "next/link";
import { isDatabaseConfigured, query } from "@/lib/db";
import { surveyAverage } from "@/lib/survey-score";

export const dynamic = "force-dynamic";

const SECTIONS: [string, string][] = [
  ["overall", "Overall"], ["service", "Service"], ["value", "Value"],
  ["cleanliness", "Cleanliness"], ["delivery", "Delivery & pickup"],
  ["communication", "Communication"], ["accuracy", "As described"],
];

function stars(v: unknown) {
  const n = typeof v === "number" ? v : null;
  return n ? "★★★★★".slice(0, n) + "☆☆☆☆☆".slice(0, 5 - n) + ` ${n}/5` : "—";
}
// Average across answered sections only (skips excluded).
// Tiers: 0–3.0 Bad, 3.1–4.5 Good, 4.6–5.0 Great.
function overview(r: any) {
  const { average, answered, tier } = surveyAverage(r);
  const color = tier === "Great" ? "#2F6B2F" : tier === "Good" ? "#9A7B1E" : tier === "Bad" ? "#9B2C16" : "#666";
  return { label: tier, color, average, answered };
}
function fmt(dt: unknown) {
  const d = new Date(String(dt));
  return {
    date: d.toLocaleDateString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", year: "numeric" }),
    time: d.toLocaleTimeString("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" }),
  };
}

export default async function SurveysPage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const { id } = await searchParams;
  if (!isDatabaseConfigured()) return <div className="ad-card">Database not configured.</div>;
  let rows: any[] = [];
  try {
    rows = await query(
      `SELECT s.*, b.ref, b.first_name, b.last_name, b.email, b.start_date, b.end_date
       FROM booking_surveys s JOIN bookings b ON b.id = s.booking_id
       ORDER BY s.created_at DESC LIMIT 200`
    );
  } catch { rows = []; }
  const sel = id ? rows.find((r) => String(r.id) === id) : null;
  // Visiting Surveys clears the nav badge. Rows that were unread on arrival
  // keep a NEW tag for this view so Nick can spot what just came in.
  const newIds = new Set(rows.filter((r) => !r.viewed_at).map((r) => String(r.id)));
  if (newIds.size) {
    try { await query(`UPDATE booking_surveys SET viewed_at = now() WHERE viewed_at IS NULL`); } catch {}
  }

  if (sel) {
    const o = overview(sel); const f = fmt(sel.created_at);
    return (
      <>
        <Link href="/admin/surveys" className="ad-crumb">← All surveys</Link>
        <div className="ad-head"><div>
          <h1>{sel.first_name} {sel.last_name} — <span style={{ color: o.color }}>{o.label}</span></h1>
          <p>Average {o.average !== null ? `${o.average.toFixed(1)}/5` : "—"} across {o.answered} answered section{o.answered === 1 ? "" : "s"} (skips excluded) · Submitted {f.date} at {f.time} ET · Booking {sel.ref} · {sel.start_date} → {sel.end_date} · {sel.email}</p>
        </div></div>
        <div className="ad-card"><h2>Section ratings</h2>
          {SECTIONS.map(([k, label]) => (
            <p key={k} style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid #EFE9DB" }}>
              <span>{label}</span><strong>{typeof sel[k] === "number" ? stars(sel[k]) : "Skipped"}</strong>
            </p>
          ))}
          <p style={{ marginTop: 14 }}><strong>Book again / recommend:</strong> {sel.recommend || "—"}</p>
          <p><strong>Best part:</strong> {sel.highlight || "—"}</p>
          <p><strong>What could we do better:</strong> {sel.improve || "—"}</p>
          <p><strong>Quote permission:</strong> {sel.quote_permission ? "Yes" : "No"} · <strong>Photo permission:</strong> {sel.photo_permission ? "Yes" : "No"}</p>
        </div>
      </>
    );
  }

  const counts = { Great: 0, Good: 0, Bad: 0 } as Record<string, number>;
  rows.forEach((r) => { const l = overview(r).label; if (l in counts) counts[l]++; });
  return (
    <>
      <div className="ad-head"><div><h1>Surveys</h1><p>{rows.length} submitted · {counts.Great} great · {counts.Good} good · {counts.Bad} bad</p></div></div>
      <div className="ad-card">
        {rows.length === 0 ? <p>No surveys submitted yet. Responses land here the night of pickup.</p> :
          rows.map((r) => { const o = overview(r); const f = fmt(r.created_at); return (
            <Link key={r.id} href={`/admin/surveys?id=${r.id}`} style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", padding: "12px 0", borderBottom: "1px solid #EFE9DB", textDecoration: "none" }}>
              <span><strong>{r.first_name} {r.last_name}</strong> · {r.ref}{newIds.has(String(r.id)) && <span style={{ marginLeft: 8, background: "#C0392B", color: "#fff", fontSize: 10, fontWeight: 700, padding: "2px 7px", borderRadius: 100, verticalAlign: "middle" }}>NEW</span>}<br /><small>{f.date} · {f.time} ET</small></span>
              <span style={{ textAlign: "right" }}><strong style={{ color: o.color }}>{o.label}</strong><br /><small>{o.average !== null ? `${o.average.toFixed(1)}/5 average · ${o.answered} answered` : "no ratings"}{r.recommend ? ` · ${r.recommend}` : ""}</small></span>
            </Link> ); })}
      </div>
    </>
  );
}
