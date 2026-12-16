import { NextResponse } from "next/server";
import { addFile, getBookingByRef } from "@/lib/bookings";

export const dynamic = "force-dynamic";

const ALLOWED = ["image/jpeg", "image/png", "image/heic", "image/heif", "image/webp"];
const MAX_BYTES = 4 * 1024 * 1024; // Vercel limits uploads to ~4.5 MB

// Customer upload from booking step 2: a photo of the spot where the tub
// will go. Attached to the booking created at checkout (matched by booking
// ref + the email on the booking) and shown in the admin file list.
export async function POST(request: Request) {
  try {
    const form = await request.formData();
    if (form.get("website")) return NextResponse.json({ ok: true }); // honeypot
    const ref = String(form.get("ref") || "").trim();
    const email = String(form.get("email") || "").trim().toLowerCase();
    const file = form.get("file");
    if (!ref || !email || !(file instanceof File) || file.size === 0) {
      return NextResponse.json({ ok: false, error: "Missing photo." }, { status: 400 });
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json({ ok: false, error: "Photo is over 4 MB." }, { status: 400 });
    }
    const ext = file.name.toLowerCase().split(".").pop() ?? "";
    const byExt: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", heic: "image/heic", heif: "image/heif", webp: "image/webp" };
    const type = file.type || byExt[ext] || "";
    if (!ALLOWED.includes(type)) {
      return NextResponse.json({ ok: false, error: "Upload a photo (JPG, PNG, HEIC)." }, { status: 400 });
    }
    const booking = await getBookingByRef(ref);
    if (!booking || booking.email.toLowerCase() !== email) {
      return NextResponse.json({ ok: false, error: "Booking not found." }, { status: 404 });
    }
    const data = Buffer.from(await file.arrayBuffer());
    await addFile(booking.id, {
      kind: "photo",
      filename: file.name.slice(0, 120) || "delivery-spot.jpg",
      contentType: type,
      data,
      note: "Delivery spot photo (customer upload)",
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("spot photo upload error", error);
    return NextResponse.json({ ok: false, error: "Upload failed." }, { status: 500 });
  }
}
