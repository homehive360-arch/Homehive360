create schema hh_review;
revoke all on schema hh_review from public,anon,authenticated;
grant usage on schema hh_review to authenticated;
create table hh_review.reviewers (
 user_id uuid primary key references auth.users(id) on delete cascade,
 granted_at timestamptz not null default now()
);
create table hh_review.decisions (
 applicant uuid primary key,
 reviewer uuid not null,
 decision text not null check(decision in ('approved','declined')),
 note text not null check(char_length(note) between 1 and 500),
 decided_at timestamptz not null default now(),
 check(applicant<>reviewer)
);
alter table hh_review.reviewers enable row level security;
alter table hh_review.decisions enable row level security;
revoke all on all tables in schema hh_review from public,anon,authenticated;

create function hh_review.authorized() returns boolean
language sql stable security definer set search_path='' as $fn$
 select exists(select from hh_review.reviewers r join auth.users u on r.user_id=u.id
 where r.user_id=auth.uid() and u.email_confirmed_at is not null and u.deleted_at is null
 and (u.banned_until is null or u.banned_until<now()))
$fn$;
create function public.can_review_members() returns boolean
language sql stable security invoker set search_path='' as $fn$
 select hh_review.authorized()
$fn$;

create function hh_review.queue() returns jsonb
language plpgsql stable security definer set search_path='' as $fn$
begin
 if not hh_review.authorized() then raise insufficient_privilege; end if;
 return coalesce((select jsonb_agg(to_jsonb(q) order by q.submitted_at desc,q.user_id) from (
 select a.user_id,a.name,a.category,a.territory,a.phone,a.website,a.review,a.submitted_at,
 a.payment_confirmed_at is not null as paid,a.access_granted,d.decided_at,d.note
 from public.member_applications a left join hh_review.decisions d on d.applicant=a.user_id
 where a.user_id<>auth.uid()) q),'[]'::jsonb);
end
$fn$;
create function public.member_review_queue() returns jsonb
language sql stable security invoker set search_path='' as $fn$
 select hh_review.queue()
$fn$;

create function hh_review.decide(p_applicant uuid,p_decision text,p_note text) returns boolean
language plpgsql security definer set search_path='' as $fn$
begin
 if not hh_review.authorized() or p_applicant=auth.uid() then raise insufficient_privilege; end if;
 if p_decision is null or p_decision not in ('approved','declined') or coalesce(length(trim(p_note)),0) not between 1 and 500
 or p_note !~ '[^[:space:]]' then raise invalid_parameter_value; end if;
 update public.member_applications set review=p_decision where user_id=p_applicant and review='pending';
 if not found then return false; end if;
 insert into hh_review.decisions(applicant,reviewer,decision,note) values(p_applicant,auth.uid(),p_decision,trim(p_note));
 return true;
end
$fn$;
create function public.decide_member_application(p_applicant uuid,p_decision text,p_note text) returns boolean
language sql security invoker set search_path='' as $fn$
 select hh_review.decide(p_applicant,p_decision,p_note)
$fn$;
revoke execute on all functions in schema hh_review from public,anon,authenticated;
grant execute on all functions in schema hh_review to authenticated;
revoke execute on function public.can_review_members(),public.member_review_queue(),public.decide_member_application(uuid,text,text) from public,anon;
grant execute on function public.can_review_members(),public.member_review_queue(),public.decide_member_application(uuid,text,text) to authenticated;
