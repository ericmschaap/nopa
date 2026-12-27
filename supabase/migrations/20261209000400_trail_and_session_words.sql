-- Change 019 / #43: a trail of sessions and the sport's own session words replace the calendar
-- and the shared streak.
--
-- * Every session is light, hard or big underneath (was easy, hard, long).
-- * A circle has a sport, which sets the words its sessions go by; the athlete can rename them.
-- * A session is done once the athlete posts how it went (#42 fills done_at); the trail lights
--   one step per done session, and "N sessions together" only ever goes up.
-- * The streak is gone, everywhere.

-- 1. light, hard, big
alter table public.sessions drop constraint sessions_kind_check;
update public.sessions set kind = case kind when 'easy' then 'light' when 'long' then 'big' else kind end;
alter table public.sessions add constraint sessions_kind_check check (kind in ('light', 'hard', 'big'));
alter table public.sessions add column done_at timestamptz;
comment on column public.sessions.done_at is 'When the athlete posted how it went (#42). Lights the step on the trail.';

-- 2. The sport and its words
create function public.valid_session_words(p_words jsonb) returns boolean
language sql immutable set search_path = ''
as $$
  select p_words is null or (
    jsonb_typeof(p_words) = 'object'
    and coalesce((select bool_and(k in ('light', 'hard', 'big') and jsonb_typeof(v) = 'string'
                                  and char_length(btrim(v #>> '{}')) between 1 and 30)
                  from jsonb_each(p_words) as e(k, v)), true))
$$;
alter table public.circles
  add column sport text not null default 'other' check (sport in ('run', 'swim', 'lift', 'climb', 'other')),
  add column session_words jsonb check (public.valid_session_words(session_words)),
  add column show_titles boolean not null default true;
comment on column public.circles.session_words is 'The athlete''s own names for light, hard and big; null keeps the sport''s defaults.';
comment on column public.circles.show_titles is 'Whether the circle sees imported session titles ("6 x 800 m").';

-- The defaults per sport. athlete/src/lib/words.ts holds the same table (e2e/db.test.mjs checks).
create function public.default_session_words(p_sport text) returns jsonb
language sql immutable set search_path = ''
as $$
  select case p_sport
    when 'run'   then '{"light": "easy run", "hard": "intervals", "big": "long run"}'::jsonb
    when 'swim'  then '{"light": "easy swim", "hard": "sets", "big": "long swim"}'::jsonb
    when 'lift'  then '{"light": "technique", "hard": "heavy day", "big": "max day"}'::jsonb
    when 'climb' then '{"light": "short outing", "hard": "training", "big": "big day"}'::jsonb
    else              '{"light": "easy", "hard": "hard", "big": "big"}'::jsonb
  end
$$;

create function public.circle_words(c public.circles) returns jsonb
language sql stable set search_path = ''
as $$ select public.default_session_words(c.sport) || coalesce(c.session_words, '{}'::jsonb) $$;

create function public.set_circle_words(p_circle_id uuid, p_sport text, p_words jsonb, p_show_titles boolean)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare v_words jsonb;
begin
  perform public.assert_circle_owner(p_circle_id);
  -- Keep only the words that differ from the sport's defaults.
  select nullif(coalesce(jsonb_object_agg(k, to_jsonb(btrim(v #>> '{}'))), '{}'::jsonb), '{}'::jsonb) into v_words
  from jsonb_each(coalesce(p_words, '{}'::jsonb)) as e(k, v)
  where btrim(v #>> '{}') <> coalesce(public.default_session_words(p_sport) ->> k, '');
  update public.circles c set sport = p_sport, session_words = v_words, show_titles = p_show_titles
  where c.id = p_circle_id
  returning public.circle_words(c) into v_words;
  return v_words;
end;
$$;
revoke all on function public.set_circle_words(uuid, text, jsonb, boolean) from public, anon;
grant execute on function public.set_circle_words(uuid, text, jsonb, boolean) to authenticated;

-- 3. The link: the goal, the words and how many sessions so far, no streak.
drop function public.get_circle_by_token(text);
create function public.get_circle_by_token(p_token text)
returns table (name text, athlete_name text, finish_date date, words jsonb, sessions_together integer)
language sql stable security definer set search_path = ''
as $$
  select c.name, c.athlete_name, c.finish_date, public.circle_words(c),
         (select count(*)::integer from public.sessions s where s.circle_id = c.id and s.done_at is not null)
  from public.circles c
  where c.share_token = p_token;
$$;
revoke all on function public.get_circle_by_token(text) from public;
grant execute on function public.get_circle_by_token(text) to anon, authenticated;

drop function public.get_plan_by_token(text);
create function public.get_plan_by_token(p_token text)
returns table (id uuid, day date, kind text, minutes integer, title text, messages integer)
language sql stable security definer set search_path = ''
as $$
  select s.id, s.day, s.kind, s.minutes, case when c.show_titles then s.title end,
         (select count(*)::integer from public.notes n
          where n.session_id = s.id and n.heard_at is null and n.hidden_at is null)
  from public.circles c
  join public.sessions s on s.circle_id = c.id
  where c.share_token = p_token
    and s.day >= (now() at time zone 'utc')::date - 1
    and s.day <= c.finish_date
  order by s.day;
$$;
revoke all on function public.get_plan_by_token(text) from public;
grant execute on function public.get_plan_by_token(text) to anon, authenticated;

-- 4. No streak.
drop function public.my_circle_streaks();
drop function public.circle_streak(uuid, date);

-- 5. The push names the session in the circle's words.
drop function public.pushes_due(timestamptz);
create function public.pushes_due(p_now timestamp with time zone DEFAULT now())
 RETURNS TABLE(subscription_id uuid, endpoint text, p256dh text, auth text, local_day date, names_only boolean, circle_id uuid, goal text, kind text, word text, title text, names text[], teaser text, came_back text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
           s.last_nudged_on, s.nudge_hour, c.id as circle_id, c.name as goal, t.kind,
           public.circle_words(c) ->> t.kind as word, case when c.show_titles then t.title end as title, t.starts_at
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
  select t.sub_id, t.endpoint, t.p256dh, t.auth, t.d, t.names_only, t.circle_id, t.goal, t.kind, t.word, t.title,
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
$function$;
revoke all on function public.pushes_due(timestamptz) from public, anon, authenticated;
grant execute on function public.pushes_due(timestamptz) to service_role;

-- A new circle can say its sport straight away.
grant insert (sport) on public.circles to authenticated;
