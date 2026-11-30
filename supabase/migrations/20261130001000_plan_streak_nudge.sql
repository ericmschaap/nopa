-- 012-on-request-messages: the plan reaches the finish date, the streak counts opened
-- messages, and a morning nudge on training days.

-- The usual week now fills the calendar all the way to the finish date (at most two years).
create or replace function public.set_usual_week(p_corner_id uuid, p_week jsonb, p_from date)
returns integer language plpgsql security definer set search_path = ''
as $$
declare
  v_finish date;
  v_until date;
  v_day date;
  v_entry jsonb;
  v_count integer := 0;
begin
  perform public.assert_corner_owner(p_corner_id);
  if jsonb_typeof(p_week) <> 'array' or jsonb_array_length(p_week) <> 7 then
    raise exception 'week_must_have_7_days' using errcode = '22023';
  end if;
  select c.finish_date into v_finish from public.corners c where c.id = p_corner_id;
  v_until := least(v_finish, p_from + 730);

  delete from public.sessions s
  where s.corner_id = p_corner_id and s.day >= p_from
    and (s.day > v_until or jsonb_typeof(p_week -> (extract(isodow from s.day)::integer - 1)) <> 'object');

  v_day := p_from;
  while v_day <= v_until loop
    v_entry := p_week -> (extract(isodow from v_day)::integer - 1);
    if jsonb_typeof(v_entry) = 'object' then
      insert into public.sessions (corner_id, day, kind, minutes)
      values (p_corner_id, v_day, v_entry ->> 'kind', (v_entry ->> 'minutes')::integer)
      on conflict (corner_id, day) do update set kind = excluded.kind, minutes = excluded.minutes;
      v_count := v_count + 1;
    end if;
    v_day := v_day + 1;
  end loop;
  return v_count;
end;
$$;

-- The plan behind a share link, up to the finish date: each upcoming session and how many
-- unopened messages it has. Never who left them.
create or replace function public.get_plan_by_token(p_token text)
returns table (id uuid, day date, kind text, minutes integer, messages integer)
language sql stable security definer set search_path = ''
as $$
  select s.id, s.day, s.kind, s.minutes,
         (select count(*)::integer from public.notes n where n.session_id = s.id and n.heard_at is null)
  from public.corners c
  join public.sessions s on s.corner_id = c.id
  where c.share_token = p_token
    and s.day >= (now() at time zone 'utc')::date - 1
    and s.day <= c.finish_date
  order by s.day;
$$;

-- The streak: consecutive ISO weeks (UTC) in which the athlete opened at least one message.
create or replace function public.corner_streak(p_corner_id uuid, p_today date default (now() at time zone 'utc')::date)
returns table (streak_weeks integer, this_week_kept boolean)
language sql stable security definer set search_path = ''
as $$
  with weeks as (
    select distinct date_trunc('week', n.heard_at at time zone 'utc')::date as week_start
    from public.notes n
    where n.corner_id = p_corner_id and n.heard_at is not null
  ),
  this_week as (
    select date_trunc('week', p_today::timestamp)::date as week_start
  ),
  kept as (
    select exists (select 1 from weeks w, this_week t where w.week_start = t.week_start) as this_week_kept
  ),
  anchor as (
    -- the current week is still open: with nothing opened yet, count back from last week
    select case when k.this_week_kept then t.week_start else t.week_start - 7 end as week_start
    from this_week t, kept k
  ),
  ranked as (
    select w.week_start, row_number() over (order by w.week_start desc) as rn
    from weeks w, anchor a
    where w.week_start <= a.week_start
  )
  select
    (select count(*)::integer from ranked r, anchor a where r.week_start = a.week_start - ((r.rn - 1) * 7)::integer),
    (select k.this_week_kept from kept k);
$$;

-- Morning nudge: one web-push subscription per browser the athlete turned it on in.
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  endpoint text not null unique check (endpoint ~ '^https://'),
  p256dh text not null,
  auth text not null,
  time_zone text not null,
  -- local hour of the nudge; local date of the last one sent
  nudge_hour integer not null default 7 check (nudge_hour between 5 and 11),
  last_nudged_on date,
  created_at timestamptz not null default now()
);
create index push_subscriptions_owner_idx on public.push_subscriptions (owner_id);
alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon, authenticated;
grant select (id, endpoint, time_zone, nudge_hour) on public.push_subscriptions to authenticated;
grant delete on public.push_subscriptions to authenticated;
create policy "athletes see their own subscriptions" on public.push_subscriptions
  for select to authenticated using (owner_id = (select auth.uid()));
create policy "athletes remove their own subscriptions" on public.push_subscriptions
  for delete to authenticated using (owner_id = (select auth.uid()));

-- Turn the nudge on (or move it) for this browser.
create function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_time_zone text)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'not_signed_in' using errcode = '42501';
  end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names z where z.name = p_time_zone) then
    raise exception 'unknown_time_zone' using errcode = '22023';
  end if;
  insert into public.push_subscriptions (owner_id, endpoint, p256dh, auth, time_zone)
  values ((select auth.uid()), p_endpoint, p_p256dh, p_auth, p_time_zone)
  on conflict (endpoint) do update
    set owner_id = excluded.owner_id, p256dh = excluded.p256dh, auth = excluded.auth, time_zone = excluded.time_zone;
end;
$$;
revoke all on function public.save_push_subscription(text, text, text, text) from public, anon;
grant execute on function public.save_push_subscription(text, text, text, text) to authenticated;

-- The nudges due now: subscriptions whose local time is past their hour (and before noon),
-- not yet nudged today, whose owner has a session today with messages waiting. The messages
-- waiting are the ones the athlete would see today: left for today, for "any time", or for an
-- earlier day and not opened. Service role only.
create function public.nudges_due(p_now timestamptz default now())
returns table (subscription_id uuid, endpoint text, p256dh text, auth text, local_day date,
               goal text, kind text, waiting integer)
language sql stable security definer set search_path = ''
as $$
  with subs as (
    select p.*, (p_now at time zone p.time_zone) as local_now
    from public.push_subscriptions p
  )
  select s.id, s.endpoint, s.p256dh, s.auth, s.local_now::date, c.name, t.kind,
         (select count(*)::integer from public.notes n
          left join public.sessions ns on ns.id = n.session_id
          where n.corner_id = c.id and n.heard_at is null
            and (n.session_id is null or ns.day <= s.local_now::date))
  from subs s
  join public.corners c on c.owner_id = s.owner_id
  join public.sessions t on t.corner_id = c.id and t.day = s.local_now::date
  where extract(hour from s.local_now) >= s.nudge_hour
    and extract(hour from s.local_now) < 12
    and (s.last_nudged_on is null or s.last_nudged_on < s.local_now::date)
    and exists (
      select 1 from public.notes n
      left join public.sessions ns on ns.id = n.session_id
      where n.corner_id = c.id and n.heard_at is null
        and (n.session_id is null or ns.day <= s.local_now::date)
    );
$$;
create function public.nudge_sent(p_subscription_id uuid, p_local_day date)
returns void language sql security definer set search_path = ''
as $$ update public.push_subscriptions p set last_nudged_on = p_local_day where p.id = p_subscription_id; $$;
create function public.push_subscription_gone(p_subscription_id uuid)
returns void language sql security definer set search_path = ''
as $$ delete from public.push_subscriptions p where p.id = p_subscription_id; $$;
revoke all on function public.nudges_due(timestamptz) from public, anon, authenticated;
revoke all on function public.nudge_sent(uuid, date) from public, anon, authenticated;
revoke all on function public.push_subscription_gone(uuid) from public, anon, authenticated;
grant execute on function public.nudges_due(timestamptz) to service_role;
grant execute on function public.nudge_sent(uuid, date) to service_role;
grant execute on function public.push_subscription_gone(uuid) to service_role;

-- Every 15 minutes: call the nopa-cron edge function (purge audio, send nudges). Its URL and
-- shared secret live in Vault (set once per project, never in the repo); without them this
-- does nothing, as on the local stack. Daily: remove idle anonymous accounts.
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;

create function public.call_nopa_cron()
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_url text := (select s.decrypted_secret from vault.decrypted_secrets s where s.name = 'nopa_cron_url');
  v_secret text := (select s.decrypted_secret from vault.decrypted_secrets s where s.name = 'nopa_cron_secret');
begin
  if v_url is null or v_secret is null then return; end if;
  perform net.http_post(
    url := v_url,
    headers := jsonb_build_object('content-type', 'application/json', 'x-nopa-cron', v_secret),
    body := '{}'::jsonb
  );
end;
$$;
revoke all on function public.call_nopa_cron() from public, anon, authenticated;

-- The edge function's own settings, for projects that keep them in Vault rather than as
-- function secrets. Service role only.
create function public.nopa_cron_settings()
returns table (cron_secret text, vapid_public text, vapid_private text)
language sql stable security definer set search_path = ''
as $$
  select
    (select s.decrypted_secret from vault.decrypted_secrets s where s.name = 'nopa_cron_secret'),
    (select s.decrypted_secret from vault.decrypted_secrets s where s.name = 'nopa_vapid_public'),
    (select s.decrypted_secret from vault.decrypted_secrets s where s.name = 'nopa_vapid_private');
$$;
revoke all on function public.nopa_cron_settings() from public, anon, authenticated;
grant execute on function public.nopa_cron_settings() to service_role;

select cron.schedule('nopa-cron', '*/15 * * * *', 'select public.call_nopa_cron()');
select cron.schedule('nopa-idle-anonymous-users', '17 3 * * *', 'select public.delete_idle_anonymous_users()');
