import Link from "next/link";
import { formatDate, formatDateTime } from "@/lib/dates";
import { activityLabel, formatMinutes, getMileageReport, getTimeReport, legLabel } from "@/lib/time-tracking";
import Elapsed from "../bookings/[id]/elapsed";

export const dynamic = "force-dynamic";

export default async function TimeReport() {
  const [report, mileage] = await Promise.all([getTimeReport(), getMileageReport()]);
  const bookingIds = new Set([
    ...report.rows.map((r) => r.bookingId),
    ...mileage.entries.map((e) => e.bookingId),
  ]);
  const rows = [...bookingIds].map((id) => {
    const r = report.rows.find((x) => x.bookingId === id);
    const m = mileage.entries.find((e) => e.bookingId === id);
    return {
      bookingId: id,
      ref: r?.ref ?? m?.ref ?? "",
      name: r?.name ?? m?.name ?? "",
      status: r?.status ?? "",
      startDate: r?.startDate ?? "",
      entries: r?.entries ?? 0,
      minutes: r?.minutes ?? 0,
      running: r?.running ?? false,
      miles: mileage.byBooking.get(id) ?? 0,
    };
  }).sort((a, b) => b.startDate.localeCompare(a.startDate));

  return (
    <>
      <div className="ad-head">
        <div>
          <h1>Time &amp; mileage</h1>
          <p>Live time and odometer miles per job — clock in/out from each booking&apos;s Time &amp; mileage tab.</p>
        </div>
        <div className="ad-btns">
          <a className="ad-btn is-ghost is-sm" href="/api/admin/time-export">⬇ Export CSV (time + mileage)</a>
        </div>
      </div>

      {report.running.length > 0 && (
        <div className="ad-flash">
          🟢 Clocked in now: {report.running.map((r) => (
            <span key={r.bookingId}>
              <Link href={`/admin/bookings/${r.bookingId}?tab=time`}>{r.name} ({r.ref})</Link>
              {" — "}{activityLabel(r.activity)} · <Elapsed startedAt={r.startedAt} />{" "}
            </span>
          ))}
        </div>
      )}

      <div className="ad-grid2">
        <div className="ad-card">
          <h2>Time by activity <span style={{ fontWeight: 400, fontSize: 13 }}>total {formatMinutes(report.totalMinutes)}</span></h2>
          {report.byActivity.length === 0 ? <p style={{ fontSize: 13 }}>No time tracked yet.</p> : (
            <div className="ad-table-wrap"><table className="ad-table">
              <thead><tr><th>Activity</th><th className="num">Entries</th><th className="num">Time</th></tr></thead>
              <tbody>
                {report.byActivity.map((t) => (
                  <tr key={t.activity}><td>{t.label}</td><td className="num">{t.count}</td><td className="num">{formatMinutes(t.minutes)}</td></tr>
                ))}
              </tbody>
            </table></div>
          )}
        </div>
        <div className="ad-card">
          <h2>Mileage by leg <span style={{ fontWeight: 400, fontSize: 13 }}>total {mileage.totalMiles.toFixed(1)} mi</span></h2>
          {mileage.byLeg.length === 0 ? <p style={{ fontSize: 13 }}>No mileage logged yet.</p> : (
            <div className="ad-table-wrap"><table className="ad-table">
              <thead><tr><th>Leg</th><th className="num">Entries</th><th className="num">Miles</th></tr></thead>
              <tbody>
                {mileage.byLeg.map((l) => (
                  <tr key={l.leg}><td>{l.label}</td><td className="num">{l.count}</td><td className="num">{l.miles.toFixed(1)}</td></tr>
                ))}
              </tbody>
            </table></div>
          )}
          <p style={{ fontSize: 13 }}>Business miles for tax records — export the CSV for your accountant.</p>
        </div>
      </div>

      <div className="ad-card">
        <h2>Per booking</h2>
        {rows.length === 0 ? <p style={{ fontSize: 13 }}>Nothing tracked yet — open a booking and use its Time &amp; mileage tab.</p> : (
          <div className="ad-table-wrap"><table className="ad-table">
            <thead><tr><th>Booking</th><th>Delivery</th><th>Status</th><th className="num">Entries</th><th className="num">Time</th><th className="num">Miles</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.bookingId}>
                  <td><Link href={`/admin/bookings/${r.bookingId}?tab=time`}>{r.name}</Link> <span className="muted">{r.ref}</span>{r.running ? " 🟢" : ""}</td>
                  <td>{r.startDate ? formatDate(r.startDate) : "—"}</td>
                  <td>{r.status}</td>
                  <td className="num">{r.entries}</td>
                  <td className="num">{formatMinutes(r.minutes)}</td>
                  <td className="num">{r.miles.toFixed(1)}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
        )}
      </div>

      {mileage.entries.length > 0 && (
        <div className="ad-card">
          <h2>Mileage log</h2>
          <div className="ad-table-wrap"><table className="ad-table">
            <thead><tr><th>Date</th><th>Booking</th><th>Leg</th><th className="num">Odometer start</th><th className="num">Odometer end</th><th className="num">Miles</th><th>Note</th></tr></thead>
            <tbody>
              {mileage.entries.map((e) => (
                <tr key={e.id}>
                  <td>{formatDate(e.drivenOn)}</td>
                  <td><Link href={`/admin/bookings/${e.bookingId}?tab=time`}>{e.name}</Link> <span className="muted">{e.ref}</span></td>
                  <td>{legLabel(e.leg)}</td>
                  <td className="num">{e.odometerStart.toLocaleString()}</td>
                  <td className="num">{e.odometerEnd.toLocaleString()}</td>
                  <td className="num">{e.miles.toFixed(1)}</td>
                  <td>{e.note ?? ""}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
          <p className="muted">Last updated {formatDateTime(new Date())}</p>
        </div>
      )}
    </>
  );
}
