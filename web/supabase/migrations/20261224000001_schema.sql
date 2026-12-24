-- Gym admin: core schema. Every tenant table carries gym_id; money is stored in whole rupees (int).
-- Dates are calendar dates in the gym's timezone; check-ins keep a full timestamp.

-- ───────────────────────────── Tenancy ─────────────────────────────
create table public.gyms (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$' and slug not in ('admin', 'www', 'api', 'app', 'platform')),
  name text not null,
  short_name text not null,
  monogram text not null check (char_length(monogram) between 1 and 3),
  logo_url text,
  primary_color text not null default '#3B5BDB' check (primary_color ~ '^#[0-9A-Fa-f]{6}$'),
  accent_color text not null default '#868E96' check (accent_color ~ '^#[0-9A-Fa-f]{6}$'),
  mode text not null default 'system' check (mode in ('light', 'dark', 'system')),
  display_font text not null default 'system' check (display_font in ('archivo-black', 'fraunces', 'space-grotesk', 'system')),
  radius int not null default 12 check (radius between 0 and 32),
  tagline text not null default '',
  contact jsonb not null default '{"phone":"","whatsapp":"","email":"","address":"","instagram":""}',
  locale text not null default 'en-IN',
  timezone text not null default 'Asia/Kolkata',
  currency text not null default 'INR',
  plan text not null default 'STARTER' check (plan in ('STARTER', 'PRO')),
  feature_overrides jsonb not null default '{}',
  receipt_prefix text not null check (receipt_prefix ~ '^[A-Z0-9]{1,6}$'),
  gst_enabled boolean not null default false,
  status text not null default 'active' check (status in ('active', 'suspended')),
  subscription_started_on date,
  subscription_ends_on date,
  /** The owner's last referral reward choice, to prefill the next one. */
  last_reward jsonb,
  /** Display codes for members (M001, M002, …). */
  member_seq int not null default 0,
  created_at timestamptz not null default now()
);

-- ───────────────────────────── People ─────────────────────────────
create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  email text not null default '',
  phone text not null default '',
  created_at timestamptz not null default now()
);

create table public.gym_staff (
  gym_id uuid not null references public.gyms (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('owner', 'front_desk')),
  created_at timestamptz not null default now(),
  primary key (gym_id, user_id)
);
create index gym_staff_user_idx on public.gym_staff (user_id);

create table public.platform_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

-- ───────────────────────────── Plans & members ─────────────────────────────
create table public.membership_plans (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  code text not null,
  name text not null,
  months int not null check (months between 1 and 36),
  price int not null check (price >= 0),
  active boolean not null default true,
  sort int not null default 0,
  unique (gym_id, code),
  unique (gym_id, id)
);

create table public.members (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  code text not null,
  referral_code text not null,
  first_name text not null,
  last_name text not null default '',
  gender text not null check (gender in ('M', 'F')),
  phone text not null,
  birthday date not null,
  joined_on date not null,
  plan_id uuid not null,
  start_on date not null,
  end_on date not null,
  price int not null check (price >= 0),
  paid_amount int not null default 0 check (paid_amount >= 0),
  weekly_frequency int not null default 3,
  created_at timestamptz not null default now(),
  unique (gym_id, code),
  unique (gym_id, id),
  foreign key (gym_id, plan_id) references public.membership_plans (gym_id, id)
);
create index members_gym_end_idx on public.members (gym_id, end_on);
create index members_gym_phone_idx on public.members (gym_id, right(regexp_replace(phone, '\D', '', 'g'), 10));
create index members_gym_refcode_idx on public.members (gym_id, referral_code);

/** Owed from earlier terms (and on-account store sales). One row per member who owes. */
create table public.member_balances (
  member_id uuid primary key references public.members (id) on delete cascade,
  gym_id uuid not null references public.gyms (id) on delete cascade,
  carried int not null check (carried >= 0)
);
create index member_balances_gym_idx on public.member_balances (gym_id);

-- ───────────────────────────── Money ─────────────────────────────
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  member_id uuid not null references public.members (id) on delete cascade,
  amount int not null check (amount > 0),
  paid_on date not null,
  plan_id uuid not null references public.membership_plans (id),
  method text not null check (method in ('UPI', 'Cash', 'Card')),
  created_at timestamptz not null default now()
);
create index payments_gym_paid_idx on public.payments (gym_id, paid_on);
create index payments_member_idx on public.payments (member_id);

create table public.receipts (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  seq bigint generated always as identity,
  number text not null,
  issued_on date not null,
  issued_at text check (issued_at ~ '^\d{2}:\d{2}$'),
  kind text not null check (kind in ('membership', 'store')),
  purpose text not null check (purpose in ('new', 'renew', 'balance', 'sale')),
  sale_id uuid,
  on_account boolean not null default false,
  member_id uuid references public.members (id) on delete set null,
  customer_name text not null,
  customer_phone text not null default '',
  lines jsonb not null default '[]',
  total int not null,
  paid int not null,
  method text not null check (method in ('UPI', 'Cash', 'Card')),
  balance_after int,
  note text not null default '',
  received_by text not null default '',
  payment_id uuid references public.payments (id) on delete set null,
  voided boolean not null default false,
  imported boolean not null default false,
  tax_lines jsonb not null default '[]',
  offer_id uuid,
  public_token uuid not null unique default gen_random_uuid(),
  created_at timestamptz not null default now(),
  unique (gym_id, number)
);
create index receipts_gym_issued_idx on public.receipts (gym_id, issued_on);
create index receipts_member_idx on public.receipts (member_id, seq);

create table public.receipt_counters (
  gym_id uuid not null references public.gyms (id) on delete cascade,
  financial_year text not null check (financial_year ~ '^\d{2}-\d{2}$'),
  last_number int not null default 0,
  primary key (gym_id, financial_year)
);

/** What a payment changed, so the latest one per member can be voided cleanly. */
create table public.payment_snapshots (
  receipt_id uuid primary key references public.receipts (id) on delete cascade,
  gym_id uuid not null references public.gyms (id) on delete cascade,
  member_id uuid not null references public.members (id) on delete cascade,
  before jsonb not null,
  carried_before int not null default 0,
  credit_ids uuid[] not null default '{}'
);
create index payment_snapshots_member_idx on public.payment_snapshots (member_id);

-- ───────────────────────────── Attendance ─────────────────────────────
create table public.check_ins (
  id bigint generated always as identity primary key,
  gym_id uuid not null references public.gyms (id) on delete cascade,
  member_id uuid not null references public.members (id) on delete cascade,
  checked_in_at timestamptz not null default now(),
  source text not null default 'desk' check (source in ('desk', 'import'))
);
create index check_ins_gym_at_idx on public.check_ins (gym_id, checked_in_at);
create index check_ins_member_at_idx on public.check_ins (member_id, checked_in_at);

-- ───────────────────────────── Leads ─────────────────────────────
create table public.inquiries (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  name text not null,
  phone text not null,
  source text not null check (source in ('Walk-in', 'Instagram', 'Referral', 'Google', 'WhatsApp')),
  interest text not null default 'General fitness',
  created_on date not null,
  follow_up_on date not null,
  status text not null default 'new' check (status in ('new', 'follow_up', 'converted', 'lost')),
  via text not null default 'manual' check (via in ('form', 'manual')),
  channel text,
  unread boolean not null default false,
  "values" jsonb not null default '{}',
  ref_code text,
  duplicate_of jsonb,
  created_at timestamptz not null default now()
);
create index inquiries_gym_follow_idx on public.inquiries (gym_id, follow_up_on);
create index inquiries_gym_created_idx on public.inquiries (gym_id, created_at);

create table public.lead_forms (
  gym_id uuid primary key references public.gyms (id) on delete cascade,
  config jsonb not null,
  updated_at timestamptz not null default now()
);

create table public.lead_form_views (
  gym_id uuid not null references public.gyms (id) on delete cascade,
  day date not null,
  channel text not null default 'direct',
  count int not null default 0,
  primary key (gym_id, day, channel)
);

/** Public submissions, for rate limiting (by IP and by phone). */
create table public.lead_submissions_log (
  id bigint generated always as identity primary key,
  gym_id uuid not null references public.gyms (id) on delete cascade,
  ip text not null default '',
  phone_digits text not null default '',
  at timestamptz not null default now()
);
create index lead_submissions_log_ip_idx on public.lead_submissions_log (ip, at);
create index lead_submissions_log_phone_idx on public.lead_submissions_log (gym_id, phone_digits, at);

-- ───────────────────────────── Growth ─────────────────────────────
create table public.referrals (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  seq bigint generated always as identity,
  referrer_id uuid not null references public.members (id) on delete cascade,
  referred_name text not null,
  referred_phone text not null default '',
  inquiry_id uuid references public.inquiries (id) on delete set null,
  member_id uuid references public.members (id) on delete set null,
  created_on date not null,
  status text not null default 'lead' check (status in ('lead', 'joined', 'ready', 'rewarded', 'declined')),
  via text not null check (via in ('form', 'inquiry', 'member')),
  reward jsonb
);
create index referrals_gym_idx on public.referrals (gym_id, seq);

create table public.member_credits (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  member_id uuid not null references public.members (id) on delete cascade,
  kind text not null check (kind in ('days', 'amount', 'percent')),
  value int not null check (value > 0),
  label text not null,
  referral_id uuid references public.referrals (id) on delete set null,
  used_on_receipt uuid references public.receipts (id) on delete set null
);
create index member_credits_member_idx on public.member_credits (member_id);

create table public.offers (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  seq bigint generated always as identity,
  title text not null,
  type text not null check (type in ('percent', 'amount', 'days', 'joining')),
  value int not null check (value >= 0),
  plans uuid[] not null default '{}',
  for_new boolean not null default true,
  for_renewals boolean not null default true,
  valid_from date not null,
  valid_to date not null,
  code text not null,
  max_redemptions int,
  message text not null default '',
  created_on date not null,
  unique (gym_id, code),
  check (valid_to >= valid_from)
);

create table public.offer_sends (
  id bigint generated always as identity primary key,
  gym_id uuid not null references public.gyms (id) on delete cascade,
  offer_id uuid not null references public.offers (id) on delete cascade,
  target_kind text not null check (target_kind in ('member', 'inquiry')),
  target_id uuid not null,
  sent_on date not null
);
create index offer_sends_offer_idx on public.offer_sends (offer_id);

create table public.events (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  title text not null,
  kind text not null check (kind in ('class', 'workshop', 'challenge', 'social')),
  date date not null,
  start_hour int not null check (start_hour between 0 and 23),
  start_minute int not null default 0 check (start_minute between 0 and 59),
  duration_mins int not null default 60 check (duration_mins > 0),
  capacity int not null check (capacity > 0),
  registered int not null default 0 check (registered >= 0),
  host text not null default '',
  location text not null default '',
  description text not null default '',
  created_at timestamptz not null default now()
);
create index events_gym_date_idx on public.events (gym_id, date);

create table public.event_bookings (
  id bigint generated always as identity primary key,
  gym_id uuid not null references public.gyms (id) on delete cascade,
  event_id uuid not null references public.events (id) on delete cascade,
  member_id uuid not null references public.members (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (event_id, member_id)
);

create table public.reminders_log (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  member_id uuid not null references public.members (id) on delete cascade,
  kind text not null check (kind in ('due', 'renewal', 'birthday')),
  sent_on date not null,
  channel text not null default 'WhatsApp' check (channel in ('WhatsApp', 'SMS')),
  sent_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index reminders_log_gym_idx on public.reminders_log (gym_id, sent_on);

-- ───────────────────────────── Store ─────────────────────────────
create table public.products (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  seq bigint generated always as identity,
  name text not null,
  category text not null check (category in ('Supplements', 'Snacks', 'Drinks', 'Merchandise', 'Other')),
  unit text not null default '',
  price int not null check (price > 0),
  cost int check (cost >= 0),
  low_at int not null default 0 check (low_at >= 0),
  active boolean not null default true,
  created_on date not null
);
create index products_gym_idx on public.products (gym_id, seq);

create table public.sales (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  seq bigint generated always as identity,
  "on" date not null,
  at text,
  lines jsonb not null,
  member_id uuid references public.members (id) on delete set null,
  customer_name text not null,
  customer_phone text not null default '',
  discount int not null default 0 check (discount >= 0),
  total int not null check (total >= 0),
  method text not null check (method in ('UPI', 'Cash', 'Card')),
  on_account boolean not null default false,
  receipt_id uuid
);
create index sales_gym_on_idx on public.sales (gym_id, "on");

create table public.stock_moves (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references public.gyms (id) on delete cascade,
  seq bigint generated always as identity,
  product_id uuid not null references public.products (id) on delete cascade,
  kind text not null check (kind in ('restock', 'sale', 'adjust')),
  qty int not null check (qty <> 0),
  "on" date not null,
  unit_cost int,
  supplier text,
  reason text,
  sale_id uuid references public.sales (id) on delete set null
);
create index stock_moves_product_idx on public.stock_moves (product_id, seq);
create index stock_moves_gym_idx on public.stock_moves (gym_id, seq);
