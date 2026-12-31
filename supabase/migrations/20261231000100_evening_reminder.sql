-- Change 020 / #55: one evening reminder to say how the session went, while it is still open.
--
-- * Only for a session today with no post and no "Not today". Rest days stay quiet.
-- * At 19:00 local, or 30 minutes after a session with a start time should be over, if later.
-- * Follows the day's message (#40) by at least two hours, and never comes without it.
-- * Never from 22:00 on, and never the day after. At most one a day per device.

alter table public.push_subscriptions
  add column last_nudged_at timestamptz,
  add column last_reminded_on date;
comment on column public.push_subscriptions.last_nudged_at is 'When the last training-day message went out; the evening reminder keeps its distance.';
comment on column public.push_subscriptions.last_reminded_on is 'Local date of the last evening reminder.';

create or replace function public.nudge_sent(p_subscription_id uuid, p_local_day date)
returns void language sql security definer set search_path = ''
as $$
  update public.push_subscriptions p set last_nudged_on = p_local_day, last_nudged_at = now()
  where p.id = p_subscription_id;
$$;

-- The evening reminders due now: one row per device and circle whose session today is still open.
create function public.reminders_due(p_now timestamptz default now())
returns table (
  subscription_id uuid, endpoint text, p256dh text, auth text, local_day date,
  circle_id uuid, goal text, word text
)
language sql stable security definer set search_path = ''
as $$
  with subs as (
    select p.*, (p_now at time zone p.time_zone) as local_now
    from public.push_subscriptions p
  ),
  still_open as (
    select s.id as sub_id, s.endpoint, s.p256dh, s.auth, s.local_now, c.id as circle_id, c.name as goal,
           public.circle_words(c) ->> t.kind as word,
           -- Hours since midnight, not a time of day: a late session may be over after midnight.
           greatest(interval '19 hours',
                    (t.starts_at - time '00:00') + make_interval(mins => t.minutes + 30)) as ready
    from subs s
    join public.circles c on c.owner_id = s.owner_id
    join public.sessions t on t.circle_id = c.id and t.day = s.local_now::date
    where t.done_at is null and t.not_today_at is null
      and s.last_nudged_on = s.local_now::date
      and s.last_nudged_at <= p_now - interval '2 hours'
      and (s.last_reminded_on is null or s.last_reminded_on < s.local_now::date)
  ),
  -- With several goals today, wait for the last session, so there is one reminder for all.
  due as (
    select o.sub_id from still_open o
    where o.ready < interval '22 hours'
    group by o.sub_id, o.local_now
    having o.local_now::time - time '00:00' >= max(o.ready)
       and o.local_now::time < time '22:00'
  )
  select o.sub_id, o.endpoint, o.p256dh, o.auth, o.local_now::date, o.circle_id, o.goal, o.word
  from still_open o
  where o.ready < interval '22 hours' and o.sub_id in (select d.sub_id from due d);
$$;

create function public.reminder_sent(p_subscription_id uuid, p_local_day date)
returns void language sql security definer set search_path = ''
as $$ update public.push_subscriptions p set last_reminded_on = p_local_day where p.id = p_subscription_id; $$;

revoke all on function public.reminders_due(timestamptz) from public, anon, authenticated;
revoke all on function public.reminder_sent(uuid, date) from public, anon, authenticated;
grant execute on function public.reminders_due(timestamptz) to service_role;
grant execute on function public.reminder_sent(uuid, date) to service_role;
