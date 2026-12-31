import { NextRequest, NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { surveyAverage } from "@/lib/survey-score";
import { CONTACT_TO_EMAIL, getResendClient, FROM_EMAIL, renderNotificationEmail } from "@/lib/resend";

export const dynamic = "force-dynamic";
const star = (v: unknown) => (typeof v === "number" && v >= 1 && v <= 5 ? Math.round(v) : null);

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  if (!body?.token) return NextResponse.json({ error: "missing token" }, { status: 400 });
  const token = String(body.token);
  // "test-preview" is the link in test emails. It maps to a clearly-marked
  // TEST booking (status 'test': never blocks dates, never triggers customer
  // crons) so Nick can submit end-to-end and see it in Admin → Surveys
  // without the response landing on a real customer.
  const rows = token === "test-preview"
    ? await sql`
        INSERT INTO bookings (ref, status, source, start_date, end_date, nights,
          first_name, last_name, email, nightly_rate_cents, survey_token)
        VALUES ('TEST-SURVEY', 'test', 'test', '2026-01-01', '2026-01-02', 1,
          'Test', 'Preview (not a customer)', 'cedarsoak@gmail.com', 0, 'test-preview')
        ON CONFLICT (ref) DO UPDATE SET survey_token = 'test-preview'
        RETURNING *`
    : await sql`SELECT * FROM bookings WHERE survey_token = ${token} LIMIT 1`;
  if (!rows.length) return NextResponse.json({ error: "unknown survey link" }, { status: 404 });
  const b = rows[0];
  const isTest = token === "test-preview";
  const s = body.scores ?? {};
  await sql`
    INSERT INTO booking_surveys (booking_id, overall, service, value, cleanliness, delivery, communication, accuracy, recommend, improve, highlight, quote_permission, photo_permission)
    VALUES (${b.id}, ${star(s.overall)}, ${star(s.service)}, ${star(s.value)}, ${star(s.cleanliness)}, ${star(s.delivery)}, ${star(s.communication)}, ${star(s.accuracy)},
      ${body.recommend || null}, ${body.improve || null}, ${body.highlight || null}, ${Boolean(body.quoteOk)}, ${Boolean(body.photoOk)})
    ON CONFLICT (booking_id) DO UPDATE SET overall=EXCLUDED.overall, service=EXCLUDED.service, value=EXCLUDED.value,
      cleanliness=EXCLUDED.cleanliness, delivery=EXCLUDED.delivery, communication=EXCLUDED.communication,
      accuracy=EXCLUDED.accuracy, recommend=EXCLUDED.recommend, improve=EXCLUDED.improve, highlight=EXCLUDED.highlight,
      quote_permission=EXCLUDED.quote_permission, photo_permission=EXCLUDED.photo_permission, created_at=now(), viewed_at=NULL`;
  const scores = { overall: star(s.overall), service: star(s.service), value: star(s.value), cleanliness: star(s.cleanliness), delivery: star(s.delivery), communication: star(s.communication), accuracy: star(s.accuracy) };
  const { average, answered, tier } = surveyAverage(scores);
  const summary = `Survey received: ${tier} ${average !== null ? average.toFixed(1) : "–"}/5 average (${answered} answered, skips excluded) · overall ${star(s.overall) ?? "–"}★ service ${star(s.service) ?? "–"} value ${star(s.value) ?? "–"} cleanliness ${star(s.cleanliness) ?? "–"} delivery ${star(s.delivery) ?? "–"} comms ${star(s.communication) ?? "–"} accuracy ${star(s.accuracy) ?? "–"} · recommend: ${body.recommend || "–"}`;
  await logActivity(b.id, "system", summary, "Customer (survey)", [body.highlight && `Best: ${body.highlight}`, body.improve && `Improve: ${body.improve}`].filter(Boolean).join("\n") || null);
  try {
    await getResendClient().emails.send({
      from: FROM_EMAIL, to: CONTACT_TO_EMAIL, replyTo: b.email,
      subject: `${isTest ? "TEST " : ""}Survey ${tier} ${average !== null ? average.toFixed(1) : "–"}/5 — ${b.ref} ${b.first_name} ${b.last_name}`,
      html: renderNotificationEmail("Pickup-night survey response", {
        Submitted: new Date().toLocaleString("en-US",{timeZone:"America/New_York"})+" ET", Booking: b.ref, Name: `${b.first_name} ${b.last_name}`,
        Average: `${average !== null ? average.toFixed(1) : "–"} / 5 (${answered} answered, skips excluded)`, Tier: tier,
        Overall: `${star(s.overall) ?? "skipped"} / 5`, Service: `${star(s.service) ?? "skipped"} / 5`,
        Value: `${star(s.value) ?? "skipped"} / 5`, Cleanliness: `${star(s.cleanliness) ?? "skipped"} / 5`,
        "Delivery & pickup": `${star(s.delivery) ?? "skipped"} / 5`, Communication: `${star(s.communication) ?? "skipped"} / 5`,
        "As described": `${star(s.accuracy) ?? "skipped"} / 5`, Recommend: body.recommend || "",
        "Best part": body.highlight || "", Improve: body.improve || "",
        "Quote permission": body.quoteOk ? "Yes" : "No", "Photo permission": body.photoOk ? "Yes" : "No",
      }),
    });
  } catch (err) { console.error("survey owner email failed", err); }
  return NextResponse.json({ ok: true, scores, average, answered, tier });
}
