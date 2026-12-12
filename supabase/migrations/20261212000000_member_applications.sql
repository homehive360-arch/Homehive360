create table public.member_applications (
 user_id uuid primary key references auth.users(id) on delete cascade,
 name varchar(200) not null check (length(trim(name)) > 0),
 category varchar(150) not null check (length(trim(category)) > 0),
 phone varchar(40) not null default '',
 website varchar(500) not null default '' check (website='' or website ~ '^https?://[^[:space:]]+$'),
 territory varchar(500) not null check (length(trim(territory)) > 0),
 submitted_at timestamptz not null default now(),
 review text not null default 'pending' check (review in ('pending','approved','declined')),
 payment_confirmed_at timestamptz,
 access_granted boolean generated always as (review='approved' and payment_confirmed_at is not null) stored
);
alter table public.member_applications enable row level security;
revoke all on public.member_applications from public, anon, authenticated;
grant select on public.member_applications to authenticated;
grant insert(user_id,name,category,phone,website,territory) on public.member_applications to authenticated;
create policy read_own_application on public.member_applications for select to authenticated using (user_id=(select auth.uid()));
create policy apply_for_self on public.member_applications for insert to authenticated with check (user_id=(select auth.uid()) and review='pending' and payment_confirmed_at is null);
alter table public.member_registration_drafts add column territory varchar(500) not null default '';
grant update(territory) on public.member_registration_drafts to authenticated;
