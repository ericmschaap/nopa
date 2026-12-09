-- Change 019 / #40: one push on every training day, at the athlete's hour.
--
-- * Sessions keep the start time and title a calendar import brings. With a start time the
--   push comes 30 minutes before it; otherwise at the hour the athlete picked (default 7:00).
-- * "Any training day" messages are given out one or two per training day, one per person,
--   rotating so nobody's words wait behind someone else's (notes.due_on).
-- * A training day with nothing new brings back a message the athlete loved (notes.resurfaced_on).
--   Nothing mentions the gap.
-- * One push per device per day, never a second one, never "did you train?".

alter table public.sessions
  add column starts_at time,
  add column title text check (title is null or char_length(btrim(title)) between 1 and 120);

alter table public.notes
  add column due_on date,
  add column resurfaced_on date;
comment on column public.notes.due_on is 'For an "any training day" message: the day it was given out.';
comment on column public.notes.resurfaced_on is 'The last quiet training day this loved message was brought back on.';

-- Any-day messages already opened count as given out on the day they were opened.
update public.notes set due_on = (heard_at at time zone 'UTC')::date where session_id is null and heard_at is not null;

alter table public.push_subscriptions
  add column names_only boolean not null default false;
comment on column public.push_subscriptions.names_only is 'Lock screen shows who is with the athlete, never their words.';

-- Whose turn it is: a sender is their browser key, or their first name for older messages.
create function public.sender_of(n public.notes) returns text
language sql immutable set search_path = ''
as $$ select coalesce(encode(n.sender_key_hash, 'hex'), lower(btrim(n.sender_name))) $$;

-- Gets a circle's day ready: gives out any-day messages and, on a quiet day, brings one back.
-- Idempotent: calling it again on the same day changes nothing. Called by the app when it
-- opens and by korda-cron before the push.
create function public.prepare_day_internal(p_circle_id uuid, p_day date) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_training boolean := exists (select 1 from public.sessions s where s.circle_id = p_circle_id and s.day = p_day);
  v_plan_ahead boolean := exists (select 1 from public.sessions s where s.circle_id = p_circle_id and s.day >= p_day);
  v_pool integer;
begin
  -- With a plan, messages are given out on training days only. With no plan ahead at all,
  -- any day will do, so no message waits for ever.
  if not v_training and v_plan_ahead then return; end if;

  if not exists (select 1 from public.notes n where n.circle_id = p_circle_id and n.session_id is null and n.due_on = p_day) then
    select count(*) into v_pool from public.notes n
    where n.circle_id = p_circle_id and n.session_id is null and n.due_on is null
      and n.heard_at is null and n.hidden_at is null and n.held_reason is null;
    if v_pool > 0 then
      update public.notes set due_on = p_day
      where id in (
        select x.id from (
          select n.id, n.created_at,
                 row_number() over (partition by public.sender_of(n) order by n.created_at) as turn,
                 (select max(m.due_on) from public.notes m
                  where m.circle_id = p_circle_id and m.session_id is null and m.due_on is not null
                    and public.sender_of(m) = public.sender_of(n)) as last_given
          from public.notes n
          where n.circle_id = p_circle_id and n.session_id is null and n.due_on is null
            and n.heard_at is null and n.hidden_at is null and n.held_reason is null
        ) x
        where x.turn = 1
        order by x.last_given nulls first, x.created_at
        limit case when v_pool >= 3 then 2 else 1 end
      );
    end if;
  end if;

  if v_training
     and not exists (select 1 from public.notes n where n.circle_id = p_circle_id and n.resurfaced_on = p_day)
     and not exists (
       select 1 from public.notes n
       left join public.sessions s on s.id = n.session_id
       where n.circle_id = p_circle_id and n.hidden_at is null and n.held_reason is null
         and (n.due_on = p_day or s.day = p_day
              or (n.heard_at is null and (n.due_on < p_day or s.day < p_day)))
     ) then
    update public.notes set resurfaced_on = p_day
    where id = (
      select n.id from public.notes n
      where n.circle_id = p_circle_id and n.thanked_at is not null and n.hidden_at is null
      order by n.resurfaced_on nulls first, n.thanked_at
      limit 1
    );
  end if;
end;
$$;
revoke all on function public.prepare_day_internal(uuid, date) from public, anon, authenticated;
grant execute on function public.prepare_day_internal(uuid, date) to service_role;

create function public.prepare_day(p_circle_id uuid, p_day date) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.assert_circle_owner(p_circle_id);
  if p_day not between current_date - 1 and current_date + 1 then
    raise exception 'day_out_of_range' using errcode = '22023';   -- "today" in any time zone
  end if;
  perform public.prepare_day_internal(p_circle_id, p_day);
end;
$$;
revoke all on function public.prepare_day(uuid, date) from public, anon;
grant execute on function public.prepare_day(uuid, date) to authenticated;

-- The athlete's push settings for this device: the hour (0-23) and names only on the lock screen.
create function public.set_push_prefs(p_endpoint text, p_hour integer, p_names_only boolean) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if p_hour not between 0 and 23 then raise exception 'hour_out_of_range' using errcode = '22023'; end if;
  update public.push_subscriptions p set nudge_hour = p_hour, names_only = p_names_only
  where p.endpoint = p_endpoint and p.owner_id = (select auth.uid());
  if not found then raise exception 'subscription_not_found' using errcode = 'P0002'; end if;
end;
$$;
revoke all on function public.set_push_prefs(text, integer, boolean) from public, anon;
grant execute on function public.set_push_prefs(text, integer, boolean) to authenticated;

-- The pushes due now: one row per device and circle with a session today, for devices whose
-- push time today has come (30 min before the earliest start time, else the athlete's hour) and
-- that have not had today's push. Nothing after 21:00 local, so a late start never wakes anyone.
-- Gets each circle's day ready first, so the push and the app agree on today's messages.
create function public.pushes_due(p_now timestamptz default now())
returns table (
  subscription_id uuid, endpoint text, p256dh text, auth text, local_day date, names_only boolean,
  circle_id uuid, goal text, kind text, title text, names text[], teaser text, came_back text
)
language plpgsql security definer set search_path = ''
as $$
declare r record;
begin
  for r in
    select distinct c.id, (p_now at time zone p.time_zone)::date as d
    from public.push_subscriptions p
    join public.circles c on c.owner_id = p.owner_id
    join public.sessions t on t.circle_id = c.id and t.day = (p_now at time zone p.time_zone)::date
  loop
    perform public.prepare_day_internal(r.id, r.d);
  end loop;

  return query
  with subs as (
    select p.*, (p_now at time zone p.time_zone) as local_now
    from public.push_subscriptions p
  ),
  today as (
    select s.id as sub_id, s.endpoint, s.p256dh, s.auth, s.local_now, s.local_now::date as d, s.names_only,
           s.last_nudged_on, s.nudge_hour, c.id as circle_id, c.name as goal, t.kind, t.title, t.starts_at
    from subs s
    join public.circles c on c.owner_id = s.owner_id
    join public.sessions t on t.circle_id = c.id and t.day = s.local_now::date
  ),
  due as (
    select sub_id from today
    group by sub_id, local_now, nudge_hour
    having local_now::time >= coalesce(
             min(case when starts_at is not null then greatest(starts_at, time '00:30') - interval '30 minutes' end),
             make_time(nudge_hour, 0, 0))
       and local_now::time < time '21:00'
  )
  select t.sub_id, t.endpoint, t.p256dh, t.auth, t.d, t.names_only, t.circle_id, t.goal, t.kind, t.title,
         coalesce((
           select array_agg(x.sender_name order by x.first_at) from (
             select n.sender_name, min(n.created_at) as first_at
             from public.notes n left join public.sessions ns on ns.id = n.session_id
             where n.circle_id = t.circle_id and n.heard_at is null and n.hidden_at is null and n.held_reason is null
               and (n.due_on <= t.d or ns.day <= t.d)
             group by n.sender_name
           ) x
         ), '{}'),
         (select left(n.body, 80) from public.notes n left join public.sessions ns on ns.id = n.session_id
          where n.circle_id = t.circle_id and n.heard_at is null and n.hidden_at is null and n.held_reason is null
            and n.kind = 'text' and (n.due_on <= t.d or ns.day <= t.d)
          order by n.created_at limit 1),
         (select n.sender_name from public.notes n where n.circle_id = t.circle_id and n.resurfaced_on = t.d limit 1)
  from today t
  where t.sub_id in (select sub_id from due)
    and (t.last_nudged_on is null or t.last_nudged_on < t.d);
end;
$$;
revoke all on function public.pushes_due(timestamptz) from public, anon, authenticated;
grant execute on function public.pushes_due(timestamptz) to service_role;

drop function public.nudges_due(timestamptz);

-- The calendar import keeps each session's start time and title.
create or replace function public.import_plan(p_circle_id uuid, p_sessions jsonb, p_from date)
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v_finish date;
  v_until date;
  v_rows jsonb;
  v_count integer;
begin
  perform public.assert_circle_owner(p_circle_id);
  if jsonb_typeof(p_sessions) <> 'array' or jsonb_array_length(p_sessions) > 1000 then
    raise exception 'sessions_must_be_a_list' using errcode = '22023';
  end if;
  select c.finish_date into v_finish from public.circles c where c.id = p_circle_id;
  v_until := least(v_finish, p_from + 730);

  select coalesce(jsonb_agg(e), '[]'::jsonb) into v_rows
  from jsonb_array_elements(p_sessions) e
  where (e ->> 'day')::date between p_from and v_until;
  v_count := jsonb_array_length(v_rows);
  if v_count = 0 then
    raise exception 'nothing_to_import' using errcode = '22023';
  end if;

  delete from public.sessions s
  where s.circle_id = p_circle_id and s.day >= p_from
    and not exists (select 1 from jsonb_array_elements(v_rows) e where (e ->> 'day')::date = s.day);

  -- distinct on: one session per day even if the list repeats a day (the last one wins).
  insert into public.sessions (circle_id, day, kind, minutes, starts_at, title)
  select distinct on (x.day) p_circle_id, x.day, x.kind, x.minutes, x.starts_at, x.title
  from (
    select (e ->> 'day')::date as day, e ->> 'kind' as kind, (e ->> 'minutes')::integer as minutes,
           nullif(e ->> 'start', '')::time as starts_at, nullif(left(btrim(e ->> 'title'), 120), '') as title, ord
    from jsonb_array_elements(v_rows) with ordinality as t(e, ord)
  ) x
  order by x.day, x.ord desc
  on conflict (circle_id, day) do update
    set kind = excluded.kind, minutes = excluded.minutes, starts_at = excluded.starts_at, title = excluded.title;

  return (select count(*)::integer from public.sessions s where s.circle_id = p_circle_id and s.day between p_from and v_until);
end;
$$;

-- The athlete's app reads the new columns.
grant select (due_on, resurfaced_on) on public.notes to authenticated;
grant select (names_only) on public.push_subscriptions to authenticated;

-- Letting a held "any training day" message through shows it now: it is given out at once
-- (dated yesterday, so it counts as out in every time zone and today's turn is still free).
create or replace function public.release_note(p_note_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  update public.notes n
  set held_reason = null,
      due_on = case when n.session_id is null then coalesce(n.due_on, current_date - 1) else n.due_on end
  from public.circles c
  where n.id = p_note_id and c.id = n.circle_id and c.owner_id = (select auth.uid());
  if not found then
    raise exception 'note_not_found' using errcode = 'P0002';
  end if;
end;
$$;
