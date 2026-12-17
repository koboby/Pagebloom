-- Pagebloom content model. Apply this migration to a dedicated Supabase project.
create extension if not exists pgcrypto;

create table if not exists public.topics (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  slug text not null unique,
  description text,
  created_at timestamptz not null default now()
);

create table if not exists public.books (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  slug text not null unique,
  subtitle text,
  description text not null default '',
  author_name text not null default 'Fateemah',
  cover_url text,
  topic_id uuid references public.topics(id) on delete set null,
  total_reading_minutes integer not null default 0 check (total_reading_minutes >= 0),
  is_featured boolean not null default false,
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.chapters (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null references public.books(id) on delete cascade,
  chapter_number integer not null check (chapter_number > 0),
  title text not null,
  body jsonb not null default '[]'::jsonb,
  reading_minutes integer not null default 1 check (reading_minutes > 0),
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  unique(book_id, chapter_number)
);

create table if not exists public.articles (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  slug text not null unique,
  excerpt text not null default '',
  body jsonb not null default '[]'::jsonb,
  topic_id uuid references public.topics(id) on delete set null,
  author_name text not null default 'Fateemah',
  reading_minutes integer not null default 1 check (reading_minutes > 0),
  is_featured boolean not null default false,
  is_published boolean not null default false,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.ad_slots (
  id uuid primary key default gen_random_uuid(),
  slot_key text not null unique,
  label text not null,
  placement text not null,
  is_enabled boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null,
  message text not null,
  created_at timestamptz not null default now()
);

alter table public.topics enable row level security;
alter table public.books enable row level security;
alter table public.chapters enable row level security;
alter table public.articles enable row level security;
alter table public.ad_slots enable row level security;
alter table public.contact_messages enable row level security;

-- Public visitors can only read published content and enabled ad-slot metadata.
create policy "Anyone can read topics" on public.topics for select using (true);
create policy "Anyone can read published books" on public.books for select using (is_published = true);
create policy "Anyone can read published chapters" on public.chapters for select using (
  is_published = true and exists (
    select 1 from public.books b where b.id = book_id and b.is_published = true
  )
);
create policy "Anyone can read published articles" on public.articles for select using (is_published = true);
create policy "Anyone can read enabled ad slots" on public.ad_slots for select using (is_enabled = true);

-- No anonymous write policies are created. Owner publishing is performed through
-- a trusted server/admin workflow, never with the service-role key in the browser.
insert into public.ad_slots(slot_key,label,placement) values
 ('book_overview','Book overview placement','Below table of contents'),
 ('chapter_top','Chapter reader placement','Above chapter content'),
 ('chapter_bottom','Chapter reader placement','After chapter content'),
 ('article_inline','Article placement','Within article content')
on conflict (slot_key) do nothing;
