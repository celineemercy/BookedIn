alter table public.email_outbox add column claim_id uuid;

create or replace function public.claim_email_batch(p_limit integer default 20)
returns setof public.email_outbox language plpgsql security definer set search_path = '' as $$
begin
  return query
  with chosen as (
    select id from public.email_outbox
    where sent_at is null and next_attempt_at <= now()
      and (claimed_until is null or claimed_until <= now())
    order by created_at, id limit least(greatest(p_limit, 1), 50) for update skip locked
  )
  update public.email_outbox e
  set claimed_until = now() + interval '2 minutes', claim_id = gen_random_uuid()
  from chosen where e.id = chosen.id returning e.*;
end;
$$;
