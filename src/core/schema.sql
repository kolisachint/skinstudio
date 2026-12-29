-- The Skin Studio clinic database. Money is in paise. Dates are YYYY-MM-DD, times are minutes after midnight, both in Asia/Kolkata.
create table if not exists settings (key text primary key, value text not null) strict;

create table if not exists users (
  id integer primary key, name text not null, login text not null unique, pass text not null,
  role text not null check (role in ('owner','doctor','reception','staff','tenant')),
  active integer not null default 1, must_change integer not null default 0, motion text not null default 'full'
) strict;
create table if not exists sessions (hash text primary key, user integer not null references users, created integer not null, seen integer not null) strict;
create table if not exists tries (login text not null, at integer not null) strict;

-- A doctor's row has the same id as the login. `does` lists the services this doctor may do.
create table if not exists doctors (
  id integer primary key references users, short text not null, qual text not null default '', reg text not null default '',
  system text not null check (system in ('homeopathy','modern')), does text not null default '[]', off text not null default '["Sunday"]',
  start integer not null default 600, stop integer not null default 1140, tone text not null default 'coral'
) strict;
create table if not exists rooms (id integer primary key, name text not null, tenant integer not null default 0, plan text not null default 'desk', active integer not null default 1) strict;
create table if not exists machines (id integer primary key, name text not null, active integer not null default 1) strict;
-- gst is in hundredths of a percent. Null means nobody has set it yet.
create table if not exists services (
  id integer primary key, name text not null, mins integer not null check (mins > 0), paise integer not null check (paise >= 0), rooms text not null default '[]',
  machine integer references machines, treatment integer not null default 0, homeo integer not null default 0, uses text not null default '[]', gst integer, active integer not null default 1
) strict;

create table if not exists patients (
  id integer primary key, no text not null unique, name text not null, mobile text not null, alt text not null default '',
  dob text, age integer, age_on text, gender text not null check (gender in ('F','M','X')), address text not null default '', job text not null default '', employer text not null default '',
  allergies text not null default '[]', history text not null default '', concern text not null default '', source text not null default 'Walk-in', referrer text not null default '',
  guardian text not null default '', guardian_ok text, notice text, tenant integer references users, active integer not null default 1, since text not null, erased text,
  asked text, asked_by integer references users
) strict;
create index if not exists patients_name on patients (lower(name));
create index if not exists patients_mobile on patients (mobile);

create table if not exists blocks (id integer primary key, doctor integer not null references doctors, date text not null, start integer not null, mins integer not null, why text not null) strict;
create index if not exists blocks_day on blocks (date, doctor);
create table if not exists appts (
  id integer primary key, patient integer not null references patients, doctor integer not null references doctors, room integer not null references rooms, machine integer references machines,
  service integer not null references services, date text not null, start integer not null, mins integer not null,
  status text not null check (status in ('booked','confirmed','arrived','inroom','done','noshow','cancelled')),
  walkin integer not null default 0, pack integer references packs, invoice text references invoices, note text not null default '', by integer references users, began integer,
  why text not null default '', coming text not null default '', wants text not null default '', away text
) strict;
create index if not exists appts_day on appts (date, start);
create index if not exists appts_patient on appts (patient);

create table if not exists treatments (
  id integer primary key, appt integer not null unique references appts, patient integer not null references patients, area text not null default '', operator integer references users,
  energy text not null default '', pulse text not null default '', passes text not null default '', shots text not null default '',
  skin text not null default '', adverse text not null default '', note text not null default '', next text, by integer not null references users, at text not null, locked integer not null default 0
) strict;

create table if not exists rx (
  id integer primary key, patient integer not null references patients, doctor integer not null references doctors, appt integer references appts, at text not null,
  root integer, version integer not null default 1, replaced integer references rx,
  complaint text not null default '', diagnosis text not null default '', notes text not null default '', advice text not null default '', follow text, lines text not null, checked text not null default ''
) strict;
create index if not exists rx_patient on rx (patient);
create table if not exists rx_templates (id integer primary key, doctor integer not null references doctors, name text not null, advice text not null default '', lines text not null) strict;

create table if not exists consent_texts (
  id integer primary key, kind text not null check (kind in ('treatment','photo','marketing','offers')), service integer references services,
  version integer not null, body text not null, active integer not null default 1
) strict;
create table if not exists consents (
  id integer primary key, patient integer not null references patients, kind text not null, service integer references services, text integer references consent_texts,
  signer text not null, signature text not null, at text not null, by integer not null references users, withdrawn text, withdrawn_by integer references users
) strict;
create index if not exists consents_patient on consents (patient);
create table if not exists photos (
  id integer primary key, patient integer not null references patients, date text not null, area text not null, angle text not null, stage text not null check (stage in ('Before','After')),
  data text not null, by integer not null references users, removed text
) strict;

create table if not exists plans (id integer primary key, name text not null, service integer not null references services, sessions integer not null, paise integer not null, days integer not null, gst integer, active integer not null default 1) strict;
create table if not exists packs (
  id integer primary key, patient integer not null references patients, plan integer references plans, name text not null, service integer not null references services,
  total integer not null, paise integer not null, expiry text not null, invoice text not null references invoices, sold text not null, closed text
) strict;
create table if not exists pack_uses (id integer primary key, pack integer not null references packs, appt integer not null references appts, at text not null, reversed text) strict;
create unique index if not exists pack_once on pack_uses (pack, appt) where reversed is null;

create table if not exists invoices (
  id text primary key, n integer not null unique, patient integer not null references patients, date text not null, at text not null, by integer not null references users,
  credit integer not null default 0, cancelled text, reason text not null default '', cancelled_by integer references users
) strict;
create index if not exists invoices_patient on invoices (patient);
create index if not exists invoices_date on invoices (date);
create table if not exists lines (
  id integer primary key, invoice text not null references invoices, kind text not null check (kind in ('service','product','pack','member')), ref integer, label text not null,
  qty integer not null check (qty > 0), paise integer not null, discount integer not null default 0, gst integer
) strict;
create index if not exists lines_invoice on lines (invoice);
-- Refunds are negative. A row with no invoice is money paid in advance. Mode 'Advance' moves that money onto a bill.
create table if not exists payments (
  id integer primary key, invoice text references invoices, patient integer not null references patients, paise integer not null, mode text not null,
  date text not null, time integer not null, by integer not null references users, reason text not null default ''
) strict;
create index if not exists payments_date on payments (date);
create index if not exists payments_invoice on payments (invoice);

create table if not exists items (
  id integer primary key, name text not null, kind text not null check (kind in ('Medicine','Consumable','Retail')), unit text not null, reorder integer not null default 0, full integer not null default 1,
  buy integer not null default 0, paise integer not null default 0, contains text not null default '[]', potency text not null default '', form text not null default '', dose text not null default '', gst integer, active integer not null default 1
) strict;
create table if not exists batches (id integer primary key, item integer not null references items, no text not null, expiry text not null, qty integer not null check (qty >= 0), supplier text not null default '', cost integer not null default 0, received text not null) strict;
create index if not exists batches_item on batches (item, expiry);
create table if not exists moves (
  id integer primary key, item integer not null references items, batch integer not null references batches, qty integer not null, kind text not null check (kind in ('in','sale','use','waste','expired','adjust','return')),
  why text not null, date text not null, time integer not null, by integer not null references users, ref text
) strict;
create index if not exists moves_item on moves (item);

-- `by` is empty when the person wrote through the website.
create table if not exists leads (
  id integer primary key, name text not null, mobile text not null, interest text not null default '', source text not null, status text not null check (status in ('new','contacted','booked','visited','converted','lost')),
  next text, note text not null default '', offers integer not null default 0, patient integer references patients, made text not null, by integer references users,
  service integer references services, day text, part text not null default '', tries integer not null default 0
) strict;
create table if not exists follows (id integer primary key, patient integer not null references patients, why text not null, date text not null, done text, by integer references users,
  kind text not null default 'care', ref text not null default '', result text not null default '', note text not null default '') strict;
create index if not exists follows_date on follows (date);
create table if not exists messages (id integer primary key, name text not null, body text not null, promo integer not null default 0) strict;

create table if not exists member_plans (id integer primary key, name text not null, paise integer not null, discount integer not null default 0, includes text not null default '[]', gst integer, active integer not null default 1) strict;
create table if not exists members (
  id integer primary key, patient integer not null references patients, plan integer not null references member_plans, status text not null check (status in ('active','paused','cancelled')),
  since text not null, paid_from text not null, paid_to text not null, note text not null default ''
) strict;
create table if not exists member_uses (id integer primary key, member integer not null references members, appt integer not null unique references appts, service integer not null references services, date text not null) strict;

create table if not exists referrals (
  id integer primary key, doctor integer not null references doctors, name text not null, mobile text not null, note text not null default '', date text not null,
  patient integer references patients, flyer text, offer text not null default '', sample text not null default '', by integer not null references users
) strict;
create table if not exists expenses (
  id integer primary key, kind text not null check (kind in ('expense','payout','rent')), category text not null, payee text not null default '', paise integer not null check (paise > 0), mode text not null,
  date text not null, note text not null default '', by integer not null references users, cancelled text
) strict;

create table if not exists audit (id integer primary key, at text not null, who integer, act text not null, what text not null, patient integer) strict;
create index if not exists audit_patient on audit (patient);
create trigger if not exists audit_keep before delete on audit begin select raise(abort, 'The record cannot be deleted'); end;
create trigger if not exists audit_fixed before update on audit begin select raise(abort, 'The record cannot be changed'); end;
create trigger if not exists invoices_keep before delete on invoices begin select raise(abort, 'Bills are cancelled, not deleted'); end;
create trigger if not exists payments_keep before delete on payments begin select raise(abort, 'Payments are refunded, not deleted'); end;
create trigger if not exists rx_fixed before update of lines, advice, diagnosis, complaint, notes, follow, doctor, patient on rx begin select raise(abort, 'A final prescription is locked'); end;
create table if not exists undos (id integer primary key, user integer not null references users, tbl text not null, row integer not null, before text, after text not null, say text not null, at integer not null, more text not null default '[]') strict;
create table if not exists backups (id integer primary key, at text not null, file text not null, bytes integer not null, how text not null, tested text) strict;
-- A private link for one thing of one patient. Only a print of the key and of the code is kept, so nobody can read a working link out of the database.
create table if not exists links (
  id integer primary key, hash text not null unique, code text not null, patient integer not null references patients, kind text not null check (kind in ('visit','bill','rx','consent')), ref text not null,
  made text not null, by integer not null references users, ends text not null, tries integer not null default 0, opened text, closed text
) strict;
create index if not exists links_patient on links (patient);

-- ---------- hand-overs between people ----------
-- One question or request from one person of the team to another. docs/WORKFLOWS.md lists the kinds and who sees each.
create table if not exists asks (
  id integer primary key, kind text not null, by integer references users, to_user integer references users, to_role text not null default '', urgent integer not null default 0, say text not null default '',
  patient integer references patients, appt integer references appts, invoice text references invoices, item integer references items, ref text not null default '',
  made text not null, status text not null default 'open' check (status in ('open','coming','answered','closed')), taken integer references users,
  answer text not null default '', yes integer, answered text, used text, closed text
) strict;
create index if not exists asks_status on asks (status);
-- What the doctor wants next for a patient. Reception reads this and never the notes.
create table if not exists nexts (
  id integer primary key, patient integer not null references patients, appt integer references appts, service integer not null references services, sessions integer not null default 1, date text, today integer not null default 0,
  by integer not null references users, made text not null, status text not null default 'open' check (status in ('open','booked','dropped')), booked integer references appts
) strict;
create index if not exists nexts_patient on nexts (patient);
create table if not exists lates (id integer primary key, doctor integer not null references doctors, date text not null, mins integer not null, unique (doctor, date)) strict;
create table if not exists closings (id integer primary key, date text not null unique, expected integer not null, counted integer not null, note text not null default '', by integer not null references users, at text not null) strict;
