export const SCHEMA = /* sql */ `
create table if not exists contexts (
  id uuid primary key,
  lookup_key text unique,
  title_enc text not null,
  address_enc text,
  body_enc text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists redactions (
  token uuid primary key,
  seq bigserial,
  context_id uuid not null references contexts (id),
  text_enc text,
  created_by_id text not null,
  created_by_email text not null,
  created_at timestamptz not null default now(),
  dematerialized_at timestamptz
);
create index if not exists redactions_context on redactions (context_id, seq);

create table if not exists access_log (
  id bigserial primary key,
  at timestamptz not null default now(),
  actor_id text not null,
  actor_email text not null,
  event text not null check (event in ('view', 'copy', 'recovery', 'dematerialization')),
  context_id uuid not null references contexts (id),
  tokens uuid[] not null
);
create index if not exists access_log_context on access_log (context_id, id);

create table if not exists feedback_labels (
  token uuid not null references redactions (token),
  label text not null check (label in ('not_phi', 'should_be_automatic')),
  actor_id text not null,
  actor_email text not null,
  at timestamptz not null default now(),
  primary key (token, label, actor_id)
);

create table if not exists device_sign_ins (
  code text primary key,
  poll_secret_hash text not null unique,
  created_at timestamptz not null default now(),
  approved_by_id text,
  approved_by_email text,
  consumed_at timestamptz
);

create table if not exists device_tokens (
  token_hash text primary key,
  user_id text not null,
  user_email text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz
);
`;
