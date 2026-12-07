-- TripSplit schema. Paste into the Supabase SQL editor, or run `npm run db:push`.
-- Every money column is an integer number of paise: no floats, ever.
-- `version` on each mutable row is the optimistic-concurrency token that turns a
-- simultaneous edit into a visible 409 instead of silent data loss.

create table if not exists trips (
  id uuid primary key,
  code text not null unique,
  name text not null,
  origin text not null,
  destination text not null,
  start_day date not null,
  end_day date not null,
  currency text not null default 'INR',
  status text not null default 'open' check (status in ('open', 'closed')),
  admin_member_id uuid not null,
  version integer not null default 1,
  created_at timestamptz not null default now()
);

create table if not exists trip_members (
  id uuid primary key,
  trip_id uuid not null references trips(id) on delete cascade,
  name text not null,
  anon_key text not null default '',
  joined_day date not null,
  joined_at timestamptz not null default now(),
  left_day date,
  role text not null default 'member' check (role in ('admin', 'member')),
  version integer not null default 1
);
create index if not exists trip_members_trip on trip_members (trip_id);
create unique index if not exists trip_members_session on trip_members (trip_id, anon_key) where anon_key <> '';

create table if not exists stops (
  id uuid primary key,
  trip_id uuid not null references trips(id) on delete cascade,
  name text not null,
  position integer not null,
  mode_to_next text check (mode_to_next in ('car', 'bus', 'train', 'flight', 'bike', 'walk')),
  arrive_on text,
  depart_on text,
  note text,
  version integer not null default 1
);
create index if not exists stops_trip on stops (trip_id, position);

create table if not exists expenses (
  id uuid primary key,
  trip_id uuid not null references trips(id) on delete cascade,
  title text not null,
  category text not null check (category in ('stay', 'food', 'transport', 'activities', 'shopping', 'other')),
  total_paise integer not null check (total_paise > 0),
  occurred_on date not null,
  paid_by_member_id uuid not null references trip_members(id),
  split_mode text not null default 'equal' check (split_mode in ('equal', 'exact')),
  audience text not null default 'auto' check (audience in ('auto', 'explicit')),
  is_fixed boolean not null default false,
  note text,
  version integer not null default 1,
  created_at timestamptz not null default now()
);
create index if not exists expenses_trip on expenses (trip_id, occurred_on);

-- The only stored opinion about participation: an explicit include or exclude.
-- Everything else (who was on the trip that day) is derived from join/leave windows.
create table if not exists expense_participants (
  id uuid primary key,
  expense_id uuid not null references expenses(id) on delete cascade,
  member_id uuid not null references trip_members(id),
  paise integer,
  role text not null default 'include' check (role in ('include', 'exclude'))
);
create index if not exists expense_participants_expense on expense_participants (expense_id);

-- added with the extras branch: UPI payouts, weighted splits, activity feed
alter table trips add column if not exists is_demo boolean not null default false;
alter table trip_members add column if not exists upi_id text;
alter table trip_members add column if not exists pin_hash text;
alter table trip_members add column if not exists pin_sealed text;
alter table trip_members add column if not exists alt_keys text[] not null default '{}';
alter table trip_members add column if not exists failed_pins integer not null default 0;
alter table trip_members add column if not exists locked_until timestamptz;
alter table expense_participants add column if not exists weight integer not null default 1;

create table if not exists activity (
  id uuid primary key,
  trip_id uuid not null references trips(id) on delete cascade,
  member_id uuid references trip_members(id) on delete set null,
  actor_name text not null,
  kind text not null,
  summary text not null,
  created_at timestamptz not null default now()
);

create index if not exists activity_trip_idx on activity (trip_id, created_at desc);
