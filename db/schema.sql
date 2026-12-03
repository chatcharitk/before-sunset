-- Before Sunset · booking database (Neon Postgres). Idempotent: safe to run repeatedly.

create table if not exists layouts (
  id          text primary key,
  name        text not null,
  tables      jsonb not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Days that use a layout other than 'daily'.
create table if not exists day_layouts (
  date       date primary key,
  layout_id  text not null references layouts(id) on delete cascade
);

create table if not exists bookings (
  id           text primary key,                 -- BS-YYMMDD-NNN
  date         date not null,
  name         text not null,
  pax          int  not null check (pax between 1 and 40),
  start_min    int  not null check (start_min between 0 and 1439),
  dur          int  not null check (dur between 15 and 720),
  channel      text not null check (channel in ('Phone','LINE','WhatsApp','Email','Online','Walk-in')),
  phone        text not null default '',
  email        text,
  contact_via  text,
  note         text not null default '',
  tables       text[] not null default '{}',
  status       text not null default 'confirmed' check (status in ('confirmed','seated','done','cancelled','noshow')),
  deposit      jsonb,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists bookings_date_idx on bookings (date);

-- Simple fixed-window rate limiting for login and public booking endpoints.
create table if not exists rate_hits (
  key  text not null,
  at   timestamptz not null default now()
);
create index if not exists rate_hits_key_at_idx on rate_hits (key, at);

-- v2: per-layout capacity (total guests in house + optional per-floor limits).
alter table layouts add column if not exists capacity jsonb not null default '{"total":80,"floors":{}}';

-- v3 (meeting 10 Nov 2026): reserved-awaiting-payment status, Minimum Spending, guest food preferences, settings.
alter table bookings add column if not exists min_spend int;
alter table bookings add column if not exists diets text[] not null default '{}';
alter table bookings add column if not exists spice text;
alter table bookings drop constraint if exists bookings_status_check;
alter table bookings add constraint bookings_status_check check (status in ('pending','confirmed','seated','done','cancelled','noshow'));

create table if not exists settings (
  key         text primary key,
  value       jsonb not null,
  updated_at  timestamptz not null default now()
);

-- v4: guest accounts for the booking page (LINE login or email + password).
create table if not exists guests (
  id          text primary key,
  email       text unique,                 -- lower case; null for LINE-only accounts
  pass_hash   text,                        -- scrypt; null for LINE-only accounts
  line_id     text unique,                 -- LINE user id (sub)
  name        text not null default '',    -- display name from LINE or sign-up
  picture     text,
  first       text not null default '',    -- last details used on a booking, to prefill the next one
  last        text not null default '',
  cc          text not null default '+66',
  phone       text not null default '',
  created_at  timestamptz not null default now(),
  last_login  timestamptz not null default now()
);
alter table bookings add column if not exists guest_id text references guests(id) on delete set null;

-- One-time tokens (password reset). Only a hash of the token is stored.
create table if not exists guest_tokens (
  token_hash  text primary key,
  guest_id    text not null references guests(id) on delete cascade,
  kind        text not null,
  expires     timestamptz not null
);

-- v5: event days (New Year's Eve…): set menus picked, deposit deadline and the guest's payment slip.
alter table bookings add column if not exists menu jsonb;
alter table bookings add column if not exists pay_by timestamptz;
alter table bookings add column if not exists slip_at timestamptz;
create table if not exists slips (
  booking_id  text primary key references bookings(id) on delete cascade,
  image       text not null,               -- data URL (JPEG, resized on the guest's phone)
  at          timestamptz not null default now()
);

-- v6: photo albums for event set menus (shown to guests on the booking page).
create table if not exists menu_photos (
  id          text primary key,
  menu_id     text not null,               -- SetMenu.id in settings (event days)
  ct          text not null,               -- image/jpeg …
  data        text not null,               -- base64 (resized in the staff browser)
  at          timestamptz not null default now()
);
create index if not exists menu_photos_menu on menu_photos (menu_id, at);
