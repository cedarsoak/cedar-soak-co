import { neon } from "@neondatabase/serverless";

// Postgres via Neon (what Vercel's "Postgres" storage option installs).
// Vercel adds DATABASE_URL automatically when you connect the database to the
// project. Tables are created automatically the first time they're needed.

type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type SqlTag = (strings: TemplateStringsArray, ...values: unknown[]) => Promise<Row[]>;
type SqlClient = SqlTag & { query: (text: string, params?: unknown[]) => Promise<Row[]> };

let client: SqlClient | null = null;
let schemaReady: Promise<void> | null = null;

function getClient(): SqlClient {
  if (!client) {
    const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
    if (!url) {
      throw new Error("DATABASE_URL is not set. Connect a Postgres database to the Vercel project (see BOOKING-SETUP.md).");
    }
    client = neon(url) as unknown as SqlClient;
  }
  return client;
}

const SCHEMA: string[] = [
  `CREATE TABLE IF NOT EXISTS bookings (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    ref text UNIQUE NOT NULL,
    status text NOT NULL DEFAULT 'pending',
    source text NOT NULL DEFAULT 'website',
    start_date text NOT NULL,
    end_date text NOT NULL,
    nights int NOT NULL,
    first_name text NOT NULL,
    last_name text NOT NULL,
    email text NOT NULL,
    phone text NOT NULL DEFAULT '',
    address text NOT NULL DEFAULT '',
    city text NOT NULL DEFAULT '',
    state text NOT NULL DEFAULT 'OH',
    zip text NOT NULL DEFAULT '',
    occasion text,
    heat text,
    package text NOT NULL DEFAULT 'escape',
    guests int,
    notes text,
    admin_notes text,
    referral text,
    promo_code text,
    referred_by text,
    nightly_rate_cents int NOT NULL,
    bonus_night boolean NOT NULL DEFAULT false,
    package_cents int NOT NULL DEFAULT 0,
    delivery_miles numeric,
    delivery_miles_estimated boolean NOT NULL DEFAULT false,
    delivery_override_cents int,
    discount_cents int NOT NULL DEFAULT 0,
    credit_cents int NOT NULL DEFAULT 0,
    credit_note text,
    discount_note text,
    extras_cents int NOT NULL DEFAULT 0,
    extras_note text,
    deposit_cents int NOT NULL DEFAULT 24900,
    deposit_status text NOT NULL DEFAULT 'unpaid',
    waiver_signed_at timestamptz,
    waiver_name text,
    waiver_token text UNIQUE,
    hold_expires_at timestamptz,
    confirmed_at timestamptz,
    cancelled_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  )`,
  `ALTER TABLE bookings ADD COLUMN IF NOT EXISTS referred_by text`,
  `ALTER TABLE bookings ADD COLUMN IF NOT EXISTS credit_cents int NOT NULL DEFAULT 0`,
  `ALTER TABLE bookings ADD COLUMN IF NOT EXISTS credit_note text`,
  `ALTER TABLE bookings ADD COLUMN IF NOT EXISTS marketing_opt_in boolean NOT NULL DEFAULT false`,
  `ALTER TABLE bookings ADD COLUMN IF NOT EXISTS holiday_cents int NOT NULL DEFAULT 0`,
  `CREATE TABLE IF NOT EXISTS referral_credits (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    email text NOT NULL,
    amount_cents int NOT NULL,
    from_booking_id uuid UNIQUE REFERENCES bookings(id) ON DELETE CASCADE,
    applied_booking_id uuid REFERENCES bookings(id) ON DELETE SET NULL,
    status text NOT NULL DEFAULT 'available',
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS referral_credits_email_idx ON referral_credits (lower(email))`,
  `CREATE INDEX IF NOT EXISTS bookings_dates_idx ON bookings (start_date, end_date)`,
  `CREATE INDEX IF NOT EXISTS bookings_email_idx ON bookings (lower(email))`,
  `CREATE TABLE IF NOT EXISTS payments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id uuid NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
    kind text NOT NULL,
    method text NOT NULL,
    amount_cents int NOT NULL,
    status text NOT NULL DEFAULT 'pending',
    refund_of uuid REFERENCES payments(id) ON DELETE SET NULL,
    stripe_session_id text UNIQUE,
    stripe_payment_intent text,
    checkout_url text,
    note text,
    created_at timestamptz NOT NULL DEFAULT now(),
    paid_at timestamptz
  )`,
  `CREATE INDEX IF NOT EXISTS payments_booking_idx ON payments (booking_id)`,
  `CREATE TABLE IF NOT EXISTS booking_files (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id uuid NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
    kind text NOT NULL DEFAULT 'other',
    filename text NOT NULL,
    content_type text NOT NULL,
    size_bytes int NOT NULL,
    data_b64 text NOT NULL,
    note text,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS booking_files_booking_idx ON booking_files (booking_id)`,
  `CREATE TABLE IF NOT EXISTS blocked_dates (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    start_date text NOT NULL,
    end_date text NOT NULL,
    reason text,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  // Stripe customers + invoices (balance and damage charges are billed as Stripe Invoices)
  `CREATE TABLE IF NOT EXISTS booking_checklist_items (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id uuid NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
    kind text NOT NULL,
    item_key text NOT NULL,
    label text NOT NULL,
    reading_unit text,
    checked boolean NOT NULL DEFAULT false,
    reading text,
    note text,
    updated_by text,
    updated_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (booking_id, kind, item_key)
  )`,
  `CREATE TABLE IF NOT EXISTS booking_checklist_events (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id uuid NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
    kind text NOT NULL,
    item_key text NOT NULL,
    action text NOT NULL,
    detail text,
    actor text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS booking_checklist_events_booking_idx ON booking_checklist_events (booking_id, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS booking_activity (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id uuid NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
    channel text NOT NULL,
    summary text NOT NULL,
    detail text,
    actor text NOT NULL DEFAULT 'System',
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS booking_activity_booking_idx ON booking_activity (booking_id, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS booking_notes (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id uuid NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
    body text NOT NULL,
    author text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `ALTER TABLE bookings ADD COLUMN IF NOT EXISTS stripe_customer_id text`,
  `ALTER TABLE payments ADD COLUMN IF NOT EXISTS stripe_invoice_id text UNIQUE`,
  `ALTER TABLE bookings ADD COLUMN IF NOT EXISTS survey_token text UNIQUE`,
  `ALTER TABLE bookings ADD COLUMN IF NOT EXISTS completed_at timestamptz`,
  `ALTER TABLE bookings ADD COLUMN IF NOT EXISTS timezone text NOT NULL DEFAULT 'America/New_York'`,
  // Backfill stored timezone from delivery state for pre-existing bookings
  `UPDATE bookings SET timezone='America/Chicago' WHERE timezone='America/New_York' AND state IN ('AL','AR','IA','IL','KS','LA','MN','MO','MS','NE','ND','OK','SD','TN','TX','WI')`,
  `UPDATE bookings SET timezone='America/Denver' WHERE timezone='America/New_York' AND state IN ('CO','MT','NM','UT','WY')`,
  `UPDATE bookings SET timezone='America/Los_Angeles' WHERE timezone='America/New_York' AND state IN ('CA','NV','OR','WA')`,
  `UPDATE bookings SET timezone='America/Phoenix' WHERE timezone='America/New_York' AND state='AZ'`,
  `UPDATE bookings SET timezone='America/Anchorage' WHERE timezone='America/New_York' AND state='AK'`,
  `UPDATE bookings SET timezone='Pacific/Honolulu' WHERE timezone='America/New_York' AND state='HI'`,
  `UPDATE bookings SET timezone='America/Indiana/Indianapolis' WHERE timezone='America/New_York' AND state='IN'`,
  `UPDATE bookings SET timezone='America/Kentucky/Louisville' WHERE timezone='America/New_York' AND state='KY'`,
  `UPDATE bookings SET timezone='America/Detroit' WHERE timezone='America/New_York' AND state='MI'`,
  `UPDATE bookings SET timezone='America/Boise' WHERE timezone='America/New_York' AND state='ID'`,
  `CREATE TABLE IF NOT EXISTS booking_surveys (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id uuid NOT NULL UNIQUE REFERENCES bookings(id) ON DELETE CASCADE,
    overall int, service int, value int, cleanliness int, delivery int,
    communication int, accuracy int, recommend text,
    improve text, highlight text, quote_permission boolean NOT NULL DEFAULT false,
    photo_permission boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now(),
    viewed_at timestamptz
  )`,
  `ALTER TABLE booking_surveys ADD COLUMN IF NOT EXISTS viewed_at timestamptz`,
  // Admin nav badges: when Bookings was last viewed (seeded to now so only
  // changes after this ships light the badge, not the whole history).
  `CREATE TABLE IF NOT EXISTS admin_state (
    key text PRIMARY KEY,
    value timestamptz NOT NULL DEFAULT now()
  )`,
  `INSERT INTO admin_state (key, value) VALUES ('bookings_last_viewed_at', now())
   ON CONFLICT (key) DO NOTHING`,
  // Clock in/out per booking: Nick's live time (prep, drive, setup, teardown).
  // ended_at NULL = currently clocked in; one running entry per booking.
  `CREATE TABLE IF NOT EXISTS booking_time_entries (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id uuid NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
    activity text NOT NULL DEFAULT 'other',
    started_at timestamptz NOT NULL DEFAULT now(),
    ended_at timestamptz,
    note text,
    actor text NOT NULL DEFAULT 'Nick',
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS booking_time_entries_booking_idx ON booking_time_entries (booking_id, started_at DESC)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS booking_time_entries_one_running
     ON booking_time_entries (booking_id) WHERE ended_at IS NULL`,
  // Odometer mileage per leg (delivery/pickup) for tax-deductible tracking.
  `CREATE TABLE IF NOT EXISTS booking_mileage_entries (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id uuid NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
    leg text NOT NULL DEFAULT 'delivery',
    odometer_start numeric NOT NULL,
    odometer_end numeric NOT NULL,
    driven_on date NOT NULL DEFAULT CURRENT_DATE,
    note text,
    actor text NOT NULL DEFAULT 'Nick',
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS booking_mileage_entries_booking_idx ON booking_mileage_entries (booking_id, driven_on DESC)`,
];

async function ensureSchema(): Promise<void> {
  if (!schemaReady) {
    schemaReady = (async () => {
      const c = getClient();
      for (const statement of SCHEMA) {
        await c.query(statement);
      }
    })().catch((err) => {
      schemaReady = null;
      throw err;
    });
  }
  return schemaReady;
}

/** Tagged-template query: await sql`SELECT * FROM bookings WHERE id = ${id}` */
export async function sql(strings: TemplateStringsArray, ...values: unknown[]): Promise<Row[]> {
  await ensureSchema();
  return getClient()(strings, ...values);
}

/** Plain query with $1, $2 placeholders — for dynamic statements. */
export async function query(text: string, params: unknown[] = []): Promise<Row[]> {
  await ensureSchema();
  return getClient().query(text, params);
}

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL || process.env.POSTGRES_URL);
}
