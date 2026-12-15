import { NextResponse } from "next/server";
import { resend, CONTACT_TO_EMAIL, FROM_EMAIL, renderNotificationEmail } from "@/lib/resend";
import { addLeadToBrevo } from "@/lib/brevo";

export const dynamic = "force-dynamic";

// Captures a booking-flow lead the moment the customer finishes the details
// step and clicks Continue — before checkout — so an abandoned booking still
// leaves us their name/email/phone and the dates they wanted for follow-up.
// Never blocks the booking flow: the client fires this and moves on.
export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    if (body.website) return NextResponse.json({ ok: true }); // honeypot

    const str = (v: unknown, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : "");
    const firstName = str(body.firstName, 60);
    const lastName = str(body.lastName, 60);
    const email = str(body.email, 120).toLowerCase();
    const phone = str(body.phone, 30);
    const marketingOptIn = body.marketingOptIn === true;
    const startDate = str(body.startDate, 10);
    const nights = Number(body.nights);

    if (!firstName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ ok: false, error: "Name and a valid email are required." }, { status: 400 });
    }

    // Brevo: inquiry list always (service follow-up), marketing list only if ticked.
    await addLeadToBrevo({ email, firstName, lastName, phone, marketingOptIn });

    await resend.emails.send({
      from: FROM_EMAIL,
      to: CONTACT_TO_EMAIL,
      replyTo: email,
      subject: `Booking lead (not yet paid) — ${firstName} ${lastName}`.trim(),
      html: renderNotificationEmail("New booking lead — checkout not completed yet", {
        Name: `${firstName} ${lastName}`.trim(),
        Email: email,
        Phone: phone || "—",
        "Delivery date": startDate || "—",
        Nights: Number.isInteger(nights) && nights > 0 ? String(nights) : "—",
        Address: [str(body.address, 160), str(body.city, 80), str(body.state, 20), str(body.zip, 10)]
          .filter(Boolean)
          .join(", ") || "—",
        Occasion: str(body.occasion, 60) || "—",
        "Marketing opt-in": marketingOptIn ? "Yes" : "No",
        Source: "Booking form — details step (Continue clicked, deposit not yet paid)",
      }),
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("lead capture error", error);
    // Still ok:true — lead capture must never break the booking flow.
    return NextResponse.json({ ok: true });
  }
}
