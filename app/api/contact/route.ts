import { NextResponse } from "next/server";
import { resend, CONTACT_TO_EMAIL, FROM_EMAIL, renderNotificationEmail } from "@/lib/resend";
import { addLeadToBrevo } from "@/lib/brevo";
import { sendQuickInquiryAutoReply } from "@/lib/emails";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { firstName, email, website, marketingOptIn } = body as {
      firstName?: string;
      email?: string;
      marketingOptIn?: boolean;
      website?: string; // honeypot field — real users never fill this in
    };

    // Silently succeed on spam bots without sending an email.
    if (website) {
      return NextResponse.json({ ok: true });
    }

    if (!firstName?.trim() || !email?.trim()) {
      return NextResponse.json(
        { ok: false, error: "First name and email are required." },
        { status: 400 }
      );
    }

    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailPattern.test(email)) {
      return NextResponse.json({ ok: false, error: "Enter a valid email address." }, { status: 400 });
    }

    await resend.emails.send({
      from: FROM_EMAIL,
      to: CONTACT_TO_EMAIL,
      replyTo: email,
      subject: `Quick inquiry from ${firstName} — Cedar Soak Co. site`,
      html: renderNotificationEmail("New quick inquiry", {
        "First name": firstName,
        Email: email,
        "Marketing opt-in": marketingOptIn === true ? "Yes" : "No",
        Source: "Homepage quick-capture form",
      }),
    });

    await addLeadToBrevo({ email, firstName, marketingOptIn: marketingOptIn === true });

    // Instant auto-reply so the inquiry never meets silence. Never blocks the form.
    try {
      await sendQuickInquiryAutoReply(email, firstName.trim());
    } catch (error) {
      console.error("quick-inquiry auto-reply error", error);
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("quick-capture form error", error);
    return NextResponse.json(
      { ok: false, error: "Something went wrong. Please try again or call/text us directly." },
      { status: 500 }
    );
  }
}
