import { sql } from "./db";
import { logActivity } from "./activity";

// Per-booking operational checklists (delivery / water / pickup).
// Every action is written to booking_checklist_events with who + when,
// so driver/B2B work stays auditable. Templates live here; items are
// seeded per booking on first view.

export type ChecklistKind = "delivery" | "water" | "pickup";

export const CHECKLIST_TEMPLATES: Record<ChecklistKind, { title: string; items: { key: string; label: string; reading?: string }[] }> = {
  delivery: {
    title: "Delivery & Setup",
    items: [
      { key: "keys", label: "Trailer lock keys in hand before leaving home" },
      { key: "grab-kit", label: "Grab kit: hitch pin + spare, air pump, gauge, level, chocks, gloves, tools, flashlight" },
      { key: "hose-filter", label: "Our garden hose + inline filter (fill count logged)" },
      { key: "wood", label: "Plenty of firewood — extra bundles, lighter/matches" },
      { key: "shop-vac", label: "Shop vac loaded" },
      { key: "signage", label: "Signage/banner, Instagram QR sign, business cards, furniture/rugs/drink holder" },
      { key: "pouches", label: "Client pouches pre-measured (MPS 2 oz/night + spare, Day 2 pH 1 tsp), leave-behind card, bucket + strainer" },
      { key: "hookup", label: "Hookup: coupler latched + pin, chains crossed, light plug connected" },
      { key: "lights", label: "Lights check: running, turns, brakes, hazards, plate" },
      { key: "placement", label: "Placement confirmed with customer, trailer chocked and leveled" },
      { key: "walkthrough", label: "Walkthrough: fill ~2 hrs, fire start, 7–9 hrs fill-to-soak, safety talk" },
      { key: "signage-hung", label: "Signage hung facing street/passersby" },
      { key: "photo", label: "Setup photo taken" },
      { key: "pickup-confirmed", label: "Pickup date/time and balance/payment confirmed" },
    ],
  },
  water: {
    title: "Water Setup",
    items: [
      { key: "filter-fill", label: "Filled through inline hose filter, 2 in above plumbing" },
      { key: "metal-prevent", label: "AquaDoc Metal Prevent dosed per label (if on hand)" },
      { key: "bromine-tablets", label: "Bromine tablets in dispenser, lowest setting" },
      { key: "mps-dose", label: "MPS 2 oz pre-dissolved in bucket of warm tub water, poured in + stirred (never sprinkle dry)" },
      { key: "bromine-reading", label: "Bromine reading (target 2–3 ppm)", reading: "ppm" },
      { key: "ph-reading", label: "pH reading (target 7.4–7.8)", reading: "pH" },
      { key: "pouches-left", label: "Pouches + card left with client, dissolve/pour/stir/wait shown", reading: "pouches" },
    ],
  },
  pickup: {
    title: "Pickup",
    items: [
      { key: "keys", label: "Keys in hand before leaving home" },
      { key: "inspect", label: "Inspect tub/cover, damage photos before touching anything" },
      { key: "bromine-reading", label: "Pickup bromine reading", reading: "ppm" },
      { key: "ph-reading", label: "Pickup pH reading", reading: "pH" },
      { key: "pouches-collected", label: "Unused pouches collected", reading: "pouches" },
      { key: "drain", label: "Drained fully incl. firebox, ash removed, firebox dry" },
      { key: "signage-down", label: "Signage taken down and stowed" },
      { key: "hookup", label: "Hookup + lights check before departure" },
      { key: "settle", label: "Balance/deposit settled, review/referral asked" },
      { key: "storage", label: "Back at storage: sloped to drain, pitched cover, locks on, keys home" },
      { key: "restock", label: "Damage/repairs/restock noted" },
    ],
  },
};

export type ChecklistItem = {
  id: string;
  kind: ChecklistKind;
  itemKey: string;
  label: string;
  readingUnit: string | null;
  checked: boolean;
  reading: string | null;
  note: string | null;
  updatedBy: string | null;
  updatedAt: string | null;
};

export type ChecklistEvent = {
  id: string;
  kind: string;
  itemKey: string;
  action: string;
  detail: string | null;
  actor: string;
  createdAt: string;
};

export async function getChecklist(bookingId: string, kind: ChecklistKind): Promise<ChecklistItem[]> {
  const template = CHECKLIST_TEMPLATES[kind];
  for (const item of template.items) {
    await sql`
      INSERT INTO booking_checklist_items (booking_id, kind, item_key, label, reading_unit)
      VALUES (${bookingId}, ${kind}, ${item.key}, ${item.label}, ${item.reading ?? null})
      ON CONFLICT (booking_id, kind, item_key) DO NOTHING`;
  }
  const rows = await sql`
    SELECT * FROM booking_checklist_items
    WHERE booking_id = ${bookingId} AND kind = ${kind}
    ORDER BY created_at, item_key`;
  const order = new Map(template.items.map((i, idx) => [i.key, idx]));
  return rows
    .map((r) => ({
      id: r.id,
      kind: r.kind,
      itemKey: r.item_key,
      label: r.label,
      readingUnit: r.reading_unit,
      checked: r.checked,
      reading: r.reading,
      note: r.note,
      updatedBy: r.updated_by,
      updatedAt: r.updated_at ? new Date(r.updated_at).toISOString() : null,
    }))
    .sort((a, b) => (order.get(a.itemKey) ?? 99) - (order.get(b.itemKey) ?? 99));
}

export async function getChecklistEvents(bookingId: string, limit = 50): Promise<ChecklistEvent[]> {
  const rows = await sql`
    SELECT * FROM booking_checklist_events
    WHERE booking_id = ${bookingId}
    ORDER BY created_at DESC LIMIT ${limit}`;
  return rows.map((r) => ({
    id: r.id,
    kind: r.kind,
    itemKey: r.item_key,
    action: r.action,
    detail: r.detail,
    actor: r.actor,
    createdAt: new Date(r.created_at).toISOString(),
  }));
}

export async function updateChecklistItem(
  bookingId: string,
  kind: ChecklistKind,
  itemKey: string,
  patch: { checked: boolean; reading: string | null; note: string | null },
  actor: string,
) {
  const before = await sql`
    SELECT checked, reading, note FROM booking_checklist_items
    WHERE booking_id = ${bookingId} AND kind = ${kind} AND item_key = ${itemKey}`;
  await sql`
    UPDATE booking_checklist_items
    SET checked = ${patch.checked}, reading = ${patch.reading}, note = ${patch.note},
        updated_by = ${actor}, updated_at = now()
    WHERE booking_id = ${bookingId} AND kind = ${kind} AND item_key = ${itemKey}`;
  const b = before[0];
  const changes: string[] = [];
  if (!b || b.checked !== patch.checked) changes.push(patch.checked ? "checked" : "unchecked");
  if ((b?.reading ?? null) !== patch.reading) changes.push(`reading=${patch.reading ?? "—"}`);
  if ((b?.note ?? null) !== patch.note) changes.push(`note=${patch.note ?? "—"}`);
  await sql`
    INSERT INTO booking_checklist_events (booking_id, kind, item_key, action, detail, actor)
    VALUES (${bookingId}, ${kind}, ${itemKey}, ${changes.join(", ") || "saved"}, ${patch.note}, ${actor})`;
  await logActivity(bookingId, "checklist", `${kind}/${itemKey}: ${changes.join(", ") || "saved"}`, actor, patch.note);
}
