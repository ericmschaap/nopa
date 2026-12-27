-- Change 019 / #9: rename corner to circle and nopa to korda in the database.
-- Generated from the schema of all earlier migrations by a one-off script, then reviewed.
-- Nothing is public yet and the hosted data is test data only (Eric's OK, 9 Dec 2026).

-- 1. Tables, columns, constraints, indexes, policies
alter table public.corners rename to circles;
alter table public.blocked_senders rename column corner_id to circle_id;
alter table public.events rename column corner_id to circle_id;
alter table public.events rename column from_corner_id to from_circle_id;
alter table public.notes rename column corner_id to circle_id;
alter table public.sessions rename column corner_id to circle_id;
alter table public.blocked_senders rename constraint blocked_senders_corner_id_fkey to blocked_senders_circle_id_fkey;
alter table public.blocked_senders rename constraint blocked_senders_corner_id_sender_key_hash_key to blocked_senders_circle_id_sender_key_hash_key;
alter table public.circles rename constraint corners_athlete_name_check to circles_athlete_name_check;
alter table public.circles rename constraint corners_name_check to circles_name_check;
alter table public.circles rename constraint corners_owner_id_fkey to circles_owner_id_fkey;
alter table public.circles rename constraint corners_owner_token_key to circles_owner_token_key;
alter table public.circles rename constraint corners_pkey to circles_pkey;
alter table public.circles rename constraint corners_share_token_key to circles_share_token_key;
alter table public.events rename constraint events_corner_id_fkey to events_circle_id_fkey;
alter table public.events rename constraint events_from_corner_id_fkey to events_from_circle_id_fkey;
alter table public.notes rename constraint notes_corner_id_fkey to notes_circle_id_fkey;
alter table public.sessions rename constraint sessions_corner_id_day_key to sessions_circle_id_day_key;
alter table public.sessions rename constraint sessions_corner_id_fkey to sessions_circle_id_fkey;
alter index public.corners_owner_idx rename to circles_owner_idx;
alter index public.notes_corner_idx rename to notes_circle_idx;
alter policy "athletes create their own corners" on public.circles rename to "athletes create their own circles";
alter policy "athletes read their own corners" on public.circles rename to "athletes read their own circles";
alter policy "athletes read notes in their own corners" on public.notes rename to "athletes read notes in their own circles";

-- 2. Functions whose code mentions corners or nopa: recreated under the new words.
drop trigger corners_created_event on public.circles;
drop function public.assert_corner_owner(p_corner_id uuid);
drop function public.call_nopa_cron();
drop function public.claim_corner(p_owner_token text);
drop function public.corner_created_event();
drop function public.corner_streak(p_corner_id uuid, p_today date);
drop function public.delete_corner(p_corner_id uuid);
drop function public.get_corner_by_token(p_token text);
drop function public.import_plan(p_corner_id uuid, p_sessions jsonb, p_from date);
drop function public.log_event(p_corner_id uuid, p_kind text);
drop function public.message_limit_reached(p_corner_id uuid, p_sender_key_hash bytea);
drop function public.my_corner_streaks();
drop function public.new_share_token(p_corner_id uuid);
drop function public.nopa_cron_settings();
drop function public.nopa_mail_settings();
drop function public.nopa_save_vapid(p_public text, p_private text);
drop function public.record_circle_source(p_corner_id uuid, p_source text, p_from_token text);
drop function public.set_session(p_corner_id uuid, p_day date, p_kind text, p_minutes integer);
drop function public.set_usual_week(p_corner_id uuid, p_week jsonb, p_from date);

CREATE OR REPLACE FUNCTION public.ask_opened_email(p_delete_token text, p_email text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_note uuid; v_circle uuid;
begin
  if not public.opened_email_ready() then raise exception 'email_not_available' using errcode = '55000'; end if;
  select n.id, n.circle_id into v_note, v_circle from public.notes n
  where n.delete_token_hash = extensions.digest(p_delete_token, 'sha256');
  if v_note is null then return false; end if;
  -- Someone who said "stop" is not asked again by mistake: a stop removes every row with that address.
  insert into public.note_contacts (note_id, contact) values (v_note, lower(btrim(p_email)))
  on conflict (note_id) do update set contact = excluded.contact;
  perform public.log_event(v_circle, 'opened_email_asked');
  return true;
end;
$function$;
CREATE OR REPLACE FUNCTION public.assert_circle_owner(p_circle_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not exists (select 1 from public.circles c where c.id = p_circle_id and c.owner_id = (select auth.uid())) then
    raise exception 'circle_not_found' using errcode = 'P0002';
  end if;
end;
$function$;
CREATE OR REPLACE FUNCTION public.assert_opened_own_note(p_note_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_circle_id uuid;
begin
  select n.circle_id into v_circle_id from public.notes n join public.circles c on c.id = n.circle_id
  where n.id = p_note_id and c.owner_id = (select auth.uid());
  if v_circle_id is null then raise exception 'note_not_found' using errcode = 'P0002'; end if;
  if not exists (select 1 from public.notes n where n.id = p_note_id and n.heard_at is not null) then
    raise exception 'not_opened_yet' using errcode = '22023';
  end if;
  return v_circle_id;
end;
$function$;
CREATE OR REPLACE FUNCTION public.call_korda_cron()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_url text := (select s.decrypted_secret from vault.decrypted_secrets s where s.name = 'korda_cron_url');
  v_secret text := (select s.decrypted_secret from vault.decrypted_secrets s where s.name = 'korda_cron_secret');
begin
  if v_url is null or v_secret is null then return; end if;
  perform net.http_post(
    url := v_url,
    headers := jsonb_build_object('content-type', 'application/json', 'x-korda-cron', v_secret),
    body := '{}'::jsonb
  );
end;
$function$;
CREATE OR REPLACE FUNCTION public.can_upload_audio(p_name text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select p_name ~ '^inbox/[0-9a-f]{20}/[0-9a-f-]{36}\.wav$'
    and exists (select 1 from public.circles c where c.share_token = split_part(p_name, '/', 2))
    and (select count(*) from storage.objects o
         where o.bucket_id = 'notes' and o.name like 'inbox/' || split_part(p_name, '/', 2) || '/%'
           and o.created_at > now() - interval '1 hour') < 20;
$function$;
CREATE OR REPLACE FUNCTION public.claim_circle(p_owner_token text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_id uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'not_signed_in' using errcode = '42501';
  end if;
  update public.circles c set owner_id = (select auth.uid()) where c.owner_token = p_owner_token
  returning c.id into v_id;
  if v_id is null then
    raise exception 'circle_not_found' using errcode = 'P0002';
  end if;
  return v_id;
end;
$function$;
CREATE OR REPLACE FUNCTION public.circle_created_event()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$ begin perform public.log_event(new.id, 'circle_created'); return new; end; $function$;
CREATE OR REPLACE FUNCTION public.circle_streak(p_circle_id uuid, p_today date DEFAULT ((now() AT TIME ZONE 'utc'::text))::date)
 RETURNS TABLE(streak_weeks integer, this_week_kept boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with weeks as (
    select distinct date_trunc('week', n.heard_at at time zone 'utc')::date as week_start
    from public.notes n
    where n.circle_id = p_circle_id and n.heard_at is not null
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
$function$;
CREATE OR REPLACE FUNCTION public.delete_circle(p_circle_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  delete from public.circles c where c.id = p_circle_id and c.owner_id = (select auth.uid());
  if not found then
    raise exception 'circle_not_found' using errcode = 'P0002';
  end if;
end;
$function$;
CREATE OR REPLACE FUNCTION public.delete_idle_anonymous_users()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_count integer;
begin
  delete from auth.users u
  where u.is_anonymous
    and coalesce(u.last_sign_in_at, u.created_at) < now() - interval '30 days'
    and not exists (select 1 from public.circles c where c.owner_id = u.id);
  get diagnostics v_count = row_count;
  return v_count;
end;
$function$;
CREATE OR REPLACE FUNCTION public.get_circle_by_token(p_token text)
 RETURNS TABLE(name text, athlete_name text, finish_date date, streak_weeks integer, this_week_kept boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select c.name, c.athlete_name, c.finish_date, s.streak_weeks, s.this_week_kept
  from public.circles c
  cross join lateral public.circle_streak(c.id) s
  where c.share_token = p_token;
$function$;
CREATE OR REPLACE FUNCTION public.get_plan_by_token(p_token text)
 RETURNS TABLE(id uuid, day date, kind text, minutes integer, messages integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select s.id, s.day, s.kind, s.minutes,
         (select count(*)::integer from public.notes n
          where n.session_id = s.id and n.heard_at is null and n.hidden_at is null)
  from public.circles c
  join public.sessions s on s.circle_id = c.id
  where c.share_token = p_token
    and s.day >= (now() at time zone 'utc')::date - 1
    and s.day <= c.finish_date
  order by s.day;
$function$;
CREATE OR REPLACE FUNCTION public.hide_note(p_note_id uuid, p_hidden boolean DEFAULT true)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_circle_id uuid;
begin
  update public.notes n
  set hidden_at = case when p_hidden then coalesce(n.hidden_at, now()) end
  from public.circles c
  where n.id = p_note_id and c.id = n.circle_id and c.owner_id = (select auth.uid())
  returning n.circle_id into v_circle_id;
  if v_circle_id is null then
    raise exception 'note_not_found' using errcode = 'P0002';
  end if;
  if p_hidden then perform public.log_event(v_circle_id, 'message_hidden'); end if;
end;
$function$;
CREATE OR REPLACE FUNCTION public.import_plan(p_circle_id uuid, p_sessions jsonb, p_from date)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  insert into public.sessions (circle_id, day, kind, minutes)
  select distinct on (x.day) p_circle_id, x.day, x.kind, x.minutes
  from (
    select (e ->> 'day')::date as day, e ->> 'kind' as kind, (e ->> 'minutes')::integer as minutes, ord
    from jsonb_array_elements(v_rows) with ordinality as t(e, ord)
  ) x
  order by x.day, x.ord desc
  on conflict (circle_id, day) do update set kind = excluded.kind, minutes = excluded.minutes;

  return (select count(*)::integer from public.sessions s where s.circle_id = p_circle_id and s.day between p_from and v_until);
end;
$function$;
CREATE OR REPLACE FUNCTION public.log_event(p_circle_id uuid, p_kind text)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$ insert into public.events (circle_id, kind) values (p_circle_id, p_kind); $function$;
CREATE OR REPLACE FUNCTION public.log_link_opened(p_token text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_id uuid;
begin
  select c.id into v_id from public.circles c where c.share_token = p_token;
  if v_id is not null then perform public.log_event(v_id, 'link_opened'); end if;
end;
$function$;
CREATE OR REPLACE FUNCTION public.mark_note_heard(p_note_id uuid, p_heard_at timestamp with time zone DEFAULT now())
 RETURNS timestamp with time zone
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_heard_at timestamptz;
  v_circle_id uuid;
begin
  update public.notes n
  set heard_at = greatest(n.created_at, least(coalesce(p_heard_at, now()), now()))
  from public.circles c
  where n.id = p_note_id
    and c.id = n.circle_id
    and c.owner_id = (select auth.uid())
    and n.heard_at is null
  returning n.circle_id into v_circle_id;
  if v_circle_id is not null then perform public.log_event(v_circle_id, 'message_opened'); end if;

  select n.heard_at into v_heard_at
  from public.notes n
  join public.circles c on c.id = n.circle_id
  where n.id = p_note_id and c.owner_id = (select auth.uid());

  if not found then
    raise exception 'note_not_found' using errcode = 'P0002';
  end if;
  return v_heard_at;
end;
$function$;
CREATE OR REPLACE FUNCTION public.message_limit_reached(p_circle_id uuid, p_sender_key_hash bytea)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select case
    when (select count(*) from public.notes n where n.circle_id = p_circle_id and n.sender_key_hash = p_sender_key_hash
          and n.created_at > now() - interval '1 hour') >= 6 then 'too_many_messages_sender'
    when (select count(*) from public.notes n where n.circle_id = p_circle_id and n.sender_key_hash = p_sender_key_hash
          and n.created_at > now() - interval '1 day') >= 20 then 'too_many_messages_sender'
    when (select count(*) from public.notes n where n.circle_id = p_circle_id
          and n.created_at > now() - interval '1 hour') >= 30 then 'too_many_messages'
    when (select count(*) from public.notes n where n.circle_id = p_circle_id
          and n.created_at > now() - interval '1 day') >= 100 then 'too_many_messages'
  end;
$function$;
CREATE OR REPLACE FUNCTION public.my_circle_streaks()
 RETURNS TABLE(circle_id uuid, streak_weeks integer, this_week_kept boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select c.id, s.streak_weeks, s.this_week_kept
  from public.circles c
  cross join lateral public.circle_streak(c.id) s
  where c.owner_id = (select auth.uid());
$function$;
CREATE OR REPLACE FUNCTION public.new_share_token(p_circle_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_token text := substr(replace(gen_random_uuid()::text, '-', ''), 1, 20);
begin
  update public.circles c set share_token = v_token where c.id = p_circle_id and c.owner_id = (select auth.uid());
  if not found then
    raise exception 'circle_not_found' using errcode = 'P0002';
  end if;
  return v_token;
end;
$function$;
CREATE OR REPLACE FUNCTION public.korda_cron_settings()
 RETURNS TABLE(cron_secret text, vapid_public text, vapid_private text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select
    (select s.decrypted_secret from vault.decrypted_secrets s where s.name = 'korda_cron_secret'),
    (select s.decrypted_secret from vault.decrypted_secrets s where s.name = 'korda_vapid_public'),
    (select s.decrypted_secret from vault.decrypted_secrets s where s.name = 'korda_vapid_private');
$function$;
CREATE OR REPLACE FUNCTION public.korda_mail_settings()
 RETURNS TABLE(resend_key text, mail_from text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select (select s.decrypted_secret from vault.decrypted_secrets s where s.name = 'korda_resend_key'),
         (select s.decrypted_secret from vault.decrypted_secrets s where s.name = 'korda_mail_from');
$function$;
CREATE OR REPLACE FUNCTION public.korda_save_vapid(p_public text, p_private text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if exists (select 1 from vault.secrets s where s.name = 'korda_vapid_public') then return; end if;
  perform vault.create_secret(p_public, 'korda_vapid_public');
  perform vault.create_secret(p_private, 'korda_vapid_private');
end;
$function$;
CREATE OR REPLACE FUNCTION public.nudges_due(p_now timestamp with time zone DEFAULT now())
 RETURNS TABLE(subscription_id uuid, endpoint text, p256dh text, auth text, local_day date, goal text, kind text, waiting integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with subs as (
    select p.*, (p_now at time zone p.time_zone) as local_now
    from public.push_subscriptions p
  )
  select s.id, s.endpoint, s.p256dh, s.auth, s.local_now::date, c.name, t.kind,
         (select count(*)::integer from public.notes n
          left join public.sessions ns on ns.id = n.session_id
          where n.circle_id = c.id and n.heard_at is null and n.hidden_at is null and n.held_reason is null
            and (n.session_id is null or ns.day <= s.local_now::date))
  from subs s
  join public.circles c on c.owner_id = s.owner_id
  join public.sessions t on t.circle_id = c.id and t.day = s.local_now::date
  where extract(hour from s.local_now) >= s.nudge_hour
    and extract(hour from s.local_now) < 12
    and (s.last_nudged_on is null or s.last_nudged_on < s.local_now::date)
    and exists (
      select 1 from public.notes n
      left join public.sessions ns on ns.id = n.session_id
      where n.circle_id = c.id and n.heard_at is null and n.hidden_at is null and n.held_reason is null
        and (n.session_id is null or ns.day <= s.local_now::date)
    );
$function$;
CREATE OR REPLACE FUNCTION public.opened_email_ready()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (select 1 from vault.decrypted_secrets s where s.name = 'korda_mail_from' and s.decrypted_secret <> '')
     and exists (select 1 from vault.decrypted_secrets s where s.name = 'korda_resend_key' and s.decrypted_secret <> '');
$function$;
CREATE OR REPLACE FUNCTION public.opened_email_sent(p_note_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_circle uuid;
begin
  update public.note_contacts k set notified_at = now() where k.note_id = p_note_id;
  select n.circle_id into v_circle from public.notes n where n.id = p_note_id;
  perform public.log_event(v_circle, 'opened_email_sent');
end;
$function$;
CREATE OR REPLACE FUNCTION public.opened_emails_due(p_now timestamp with time zone DEFAULT now())
 RETURNS TABLE(note_id uuid, email text, stop_token text, share_token text, athlete_name text, goal text, session_day date, session_kind text, opened_at timestamp with time zone, thanked boolean, reply_kind text, reply_body text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select n.id, k.contact, k.stop_token, c.share_token, c.athlete_name, c.name, s.day, s.kind, n.heard_at,
         n.thanked_at is not null, r.kind, r.body
  from public.note_contacts k
  join public.notes n on n.id = k.note_id
  join public.circles c on c.id = n.circle_id
  left join public.sessions s on s.id = n.session_id
  left join public.note_replies r on r.note_id = n.id
  where k.notified_at is null and n.heard_at is not null
    and n.heard_at < p_now - interval '20 minutes' and n.heard_at > p_now - interval '3 days'
  order by n.heard_at
  limit 100;
$function$;
CREATE OR REPLACE FUNCTION public.record_circle_source(p_circle_id uuid, p_source text, p_from_token text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_from uuid;
begin
  perform public.assert_circle_owner(p_circle_id);
  if exists (select 1 from public.events e where e.circle_id = p_circle_id and e.kind = 'circle_source') then return; end if;
  if p_from_token is not null then
    select c.id into v_from from public.circles c where c.share_token = p_from_token and c.id <> p_circle_id;
  end if;
  insert into public.events (circle_id, kind, source, from_circle_id)
  values (p_circle_id, 'circle_source', coalesce(p_source, 'direct'), v_from);
end;
$function$;
CREATE OR REPLACE FUNCTION public.release_note(p_note_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  update public.notes n set held_reason = null
  from public.circles c
  where n.id = p_note_id and c.id = n.circle_id and c.owner_id = (select auth.uid());
  if not found then
    raise exception 'note_not_found' using errcode = 'P0002';
  end if;
end;
$function$;
CREATE OR REPLACE FUNCTION public.remove_my_message(p_delete_token text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_circle_id uuid;
begin
  delete from public.notes n where n.delete_token_hash = extensions.digest(p_delete_token, 'sha256')
  returning n.circle_id into v_circle_id;
  if v_circle_id is null then return false; end if;
  perform public.log_event(v_circle_id, 'message_removed');
  return true;
end;
$function$;
CREATE OR REPLACE FUNCTION public.remove_note(p_note_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  delete from public.notes n using public.circles c
  where n.id = p_note_id and c.id = n.circle_id and c.owner_id = (select auth.uid());
  if not found then
    raise exception 'note_not_found' using errcode = 'P0002';
  end if;
end;
$function$;
CREATE OR REPLACE FUNCTION public.remove_reply(p_note_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  delete from public.note_replies r using public.notes n, public.circles c
  where r.note_id = p_note_id and n.id = r.note_id and c.id = n.circle_id and c.owner_id = (select auth.uid());
end;
$function$;
CREATE OR REPLACE FUNCTION public.remove_sender(p_note_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_note public.notes;
  v_count integer;
begin
  select n.* into v_note from public.notes n join public.circles c on c.id = n.circle_id
  where n.id = p_note_id and c.owner_id = (select auth.uid());
  if v_note.id is null then
    raise exception 'note_not_found' using errcode = 'P0002';
  end if;
  if v_note.sender_key_hash is null then
    delete from public.notes n where n.id = v_note.id;
    return 0;
  end if;
  insert into public.blocked_senders (circle_id, sender_key_hash, sender_name)
  values (v_note.circle_id, v_note.sender_key_hash, v_note.sender_name)
  on conflict (circle_id, sender_key_hash) do nothing;
  delete from public.notes n where n.circle_id = v_note.circle_id and n.sender_key_hash = v_note.sender_key_hash;
  get diagnostics v_count = row_count;
  perform public.log_event(v_note.circle_id, 'sender_removed');
  return v_count;
end;
$function$;
CREATE OR REPLACE FUNCTION public.remove_session(p_session_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  delete from public.sessions s using public.circles c
  where s.id = p_session_id and c.id = s.circle_id and c.owner_id = (select auth.uid());
end;
$function$;
CREATE OR REPLACE FUNCTION public.reply_to_note(p_note_id uuid, p_body text DEFAULT NULL::text, p_audio_path text DEFAULT NULL::text, p_duration_ms integer DEFAULT NULL::integer)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_circle_id uuid := public.assert_opened_own_note(p_note_id);
  v_kind text := case when p_audio_path is null then 'text' else 'voice' end;
begin
  if v_kind = 'text' and char_length(btrim(coalesce(p_body, ''))) = 0 then
    raise exception 'message_empty' using errcode = '22023';
  end if;
  if v_kind = 'voice' then
    if p_body is not null then raise exception 'voice_or_text' using errcode = '22023'; end if;
    if p_audio_path not like 'replies/' || v_circle_id::text || '/%' or not exists (
      select 1 from storage.objects o where o.bucket_id = 'notes' and o.name = p_audio_path
    ) then
      raise exception 'audio_not_found' using errcode = 'P0002';
    end if;
  end if;
  insert into public.note_replies (note_id, kind, body, audio_path, duration_ms)
  values (p_note_id, v_kind, case when v_kind = 'text' then btrim(p_body) end, p_audio_path, p_duration_ms)
  on conflict (note_id) do update
    set kind = excluded.kind, body = excluded.body, audio_path = excluded.audio_path,
        duration_ms = excluded.duration_ms, created_at = now();
  perform public.log_event(v_circle_id, 'message_replied');
end;
$function$;
CREATE OR REPLACE FUNCTION public.set_session(p_circle_id uuid, p_day date, p_kind text, p_minutes integer)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_id uuid;
begin
  perform public.assert_circle_owner(p_circle_id);
  insert into public.sessions (circle_id, day, kind, minutes) values (p_circle_id, p_day, p_kind, p_minutes)
  on conflict (circle_id, day) do update set kind = excluded.kind, minutes = excluded.minutes
  returning id into v_id;
  return v_id;
end;
$function$;
CREATE OR REPLACE FUNCTION public.set_usual_week(p_circle_id uuid, p_week jsonb, p_from date)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_finish date;
  v_until date;
  v_day date;
  v_entry jsonb;
  v_count integer := 0;
begin
  perform public.assert_circle_owner(p_circle_id);
  if jsonb_typeof(p_week) <> 'array' or jsonb_array_length(p_week) <> 7 then
    raise exception 'week_must_have_7_days' using errcode = '22023';
  end if;
  select c.finish_date into v_finish from public.circles c where c.id = p_circle_id;
  v_until := least(v_finish, p_from + 730);

  delete from public.sessions s
  where s.circle_id = p_circle_id and s.day >= p_from
    and (s.day > v_until or jsonb_typeof(p_week -> (extract(isodow from s.day)::integer - 1)) <> 'object');

  v_day := p_from;
  while v_day <= v_until loop
    v_entry := p_week -> (extract(isodow from v_day)::integer - 1);
    if jsonb_typeof(v_entry) = 'object' then
      insert into public.sessions (circle_id, day, kind, minutes)
      values (p_circle_id, v_day, v_entry ->> 'kind', (v_entry ->> 'minutes')::integer)
      on conflict (circle_id, day) do update set kind = excluded.kind, minutes = excluded.minutes;
      v_count := v_count + 1;
    end if;
    v_day := v_day + 1;
  end loop;
  return v_count;
end;
$function$;
CREATE OR REPLACE FUNCTION public.submit_message(p_token text, p_sender_name text, p_sender_key text, p_body text DEFAULT NULL::text, p_audio_path text DEFAULT NULL::text, p_duration_ms integer DEFAULT NULL::integer, p_session_id uuid DEFAULT NULL::uuid)
 RETURNS TABLE(id uuid, delete_token text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_circle_id uuid;
  v_kind text := case when p_audio_path is null then 'text' else 'voice' end;
  v_token text := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  v_key_hash bytea;
  v_limit text;
  v_id uuid;
begin
  select c.id into v_circle_id from public.circles c where c.share_token = p_token;
  if v_circle_id is null then
    raise exception 'circle_not_found' using errcode = 'P0002';
  end if;
  if coalesce(p_sender_key, '') !~ '^[0-9a-f]{32,64}$' then
    raise exception 'sender_key_required' using errcode = '22023';
  end if;
  v_key_hash := extensions.digest(p_sender_key, 'sha256');
  if exists (select 1 from public.blocked_senders b where b.circle_id = v_circle_id and b.sender_key_hash = v_key_hash) then
    raise exception 'sender_removed' using errcode = '42501';
  end if;
  if char_length(btrim(coalesce(p_sender_name, ''))) = 0 then
    raise exception 'sender_name_required' using errcode = '22023';
  end if;
  if v_kind = 'text' and char_length(btrim(coalesce(p_body, ''))) = 0 then
    raise exception 'message_empty' using errcode = '22023';
  end if;
  if v_kind = 'voice' then
    if p_body is not null then
      raise exception 'voice_or_text' using errcode = '22023';
    end if;
    if p_audio_path not like 'inbox/' || p_token || '/%' or not exists (
      select 1 from storage.objects o where o.bucket_id = 'notes' and o.name = p_audio_path
    ) then
      raise exception 'audio_not_found' using errcode = 'P0002';
    end if;
  end if;
  if p_session_id is not null and not exists (
    select 1 from public.sessions s where s.id = p_session_id and s.circle_id = v_circle_id
  ) then
    raise exception 'session_not_found' using errcode = 'P0002';
  end if;
  v_limit := public.message_limit_reached(v_circle_id, v_key_hash);
  if v_limit is not null then
    raise exception '%', v_limit using errcode = '54000';
  end if;

  insert into public.notes (circle_id, sender_name, kind, body, audio_path, duration_ms, session_id, delete_token_hash, sender_key_hash)
  values (
    v_circle_id, btrim(p_sender_name), v_kind,
    case when v_kind = 'text' then btrim(p_body) end, p_audio_path, p_duration_ms, p_session_id,
    extensions.digest(v_token, 'sha256'), v_key_hash
  )
  returning notes.id into v_id;
  perform public.log_event(v_circle_id, 'message_sent_' || v_kind);
  return query select v_id, v_token;
end;
$function$;
CREATE OR REPLACE FUNCTION public.submit_note(p_token text, p_sender_name text, p_audio_path text, p_duration_ms integer, p_session_id uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_circle_id uuid;
  v_note_id uuid;
begin
  select c.id into v_circle_id from public.circles c where c.share_token = p_token;
  if v_circle_id is null then
    raise exception 'circle_not_found' using errcode = 'P0002';
  end if;
  if char_length(btrim(coalesce(p_sender_name, ''))) = 0 then
    raise exception 'sender_name_required' using errcode = '22023';
  end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'notes' and o.name = p_audio_path) then
    raise exception 'audio_not_found' using errcode = 'P0002';
  end if;
  if p_session_id is not null and not exists (
    select 1 from public.sessions s where s.id = p_session_id and s.circle_id = v_circle_id
  ) then
    raise exception 'session_not_found' using errcode = 'P0002';
  end if;

  insert into public.notes (circle_id, sender_name, audio_path, duration_ms, session_id)
  values (v_circle_id, btrim(p_sender_name), p_audio_path, p_duration_ms, p_session_id)
  returning id into v_note_id;
  return v_note_id;
end;
$function$;
CREATE OR REPLACE FUNCTION public.thank_note(p_note_id uuid, p_thanked boolean DEFAULT true)
 RETURNS timestamp with time zone
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_circle_id uuid := public.assert_opened_own_note(p_note_id); v_at timestamptz;
begin
  update public.notes n set thanked_at = case when p_thanked then coalesce(n.thanked_at, now()) end
  where n.id = p_note_id returning n.thanked_at into v_at;
  if p_thanked then perform public.log_event(v_circle_id, 'message_thanked'); end if;
  return v_at;
end;
$function$;
CREATE OR REPLACE FUNCTION public.unblock_sender(p_blocked_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  delete from public.blocked_senders b using public.circles c
  where b.id = p_blocked_id and c.id = b.circle_id and c.owner_id = (select auth.uid());
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
end;
$function$;
CREATE OR REPLACE FUNCTION public.vapid_public_key()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$ select s.decrypted_secret from vault.decrypted_secrets s where s.name = 'korda_vapid_public'; $function$;

revoke all on function public.assert_circle_owner(p_circle_id uuid) from public, anon, authenticated, service_role;
grant execute on function public.assert_circle_owner(p_circle_id uuid) to service_role;
revoke all on function public.call_korda_cron() from public, anon, authenticated, service_role;
grant execute on function public.call_korda_cron() to service_role;
revoke all on function public.claim_circle(p_owner_token text) from public, anon, authenticated, service_role;
grant execute on function public.claim_circle(p_owner_token text) to authenticated;
grant execute on function public.claim_circle(p_owner_token text) to service_role;
revoke all on function public.circle_created_event() from public, anon, authenticated, service_role;
grant execute on function public.circle_created_event() to public;
grant execute on function public.circle_created_event() to anon;
grant execute on function public.circle_created_event() to authenticated;
grant execute on function public.circle_created_event() to service_role;
revoke all on function public.circle_streak(p_circle_id uuid, p_today date) from public, anon, authenticated, service_role;
grant execute on function public.circle_streak(p_circle_id uuid, p_today date) to service_role;
revoke all on function public.delete_circle(p_circle_id uuid) from public, anon, authenticated, service_role;
grant execute on function public.delete_circle(p_circle_id uuid) to authenticated;
grant execute on function public.delete_circle(p_circle_id uuid) to service_role;
revoke all on function public.get_circle_by_token(p_token text) from public, anon, authenticated, service_role;
grant execute on function public.get_circle_by_token(p_token text) to anon;
grant execute on function public.get_circle_by_token(p_token text) to authenticated;
grant execute on function public.get_circle_by_token(p_token text) to service_role;
revoke all on function public.import_plan(p_circle_id uuid, p_sessions jsonb, p_from date) from public, anon, authenticated, service_role;
grant execute on function public.import_plan(p_circle_id uuid, p_sessions jsonb, p_from date) to authenticated;
grant execute on function public.import_plan(p_circle_id uuid, p_sessions jsonb, p_from date) to service_role;
revoke all on function public.log_event(p_circle_id uuid, p_kind text) from public, anon, authenticated, service_role;
grant execute on function public.log_event(p_circle_id uuid, p_kind text) to service_role;
revoke all on function public.message_limit_reached(p_circle_id uuid, p_sender_key_hash bytea) from public, anon, authenticated, service_role;
grant execute on function public.message_limit_reached(p_circle_id uuid, p_sender_key_hash bytea) to service_role;
revoke all on function public.my_circle_streaks() from public, anon, authenticated, service_role;
grant execute on function public.my_circle_streaks() to authenticated;
grant execute on function public.my_circle_streaks() to service_role;
revoke all on function public.new_share_token(p_circle_id uuid) from public, anon, authenticated, service_role;
grant execute on function public.new_share_token(p_circle_id uuid) to authenticated;
grant execute on function public.new_share_token(p_circle_id uuid) to service_role;
revoke all on function public.korda_cron_settings() from public, anon, authenticated, service_role;
grant execute on function public.korda_cron_settings() to service_role;
revoke all on function public.korda_mail_settings() from public, anon, authenticated, service_role;
grant execute on function public.korda_mail_settings() to service_role;
revoke all on function public.korda_save_vapid(p_public text, p_private text) from public, anon, authenticated, service_role;
grant execute on function public.korda_save_vapid(p_public text, p_private text) to service_role;
revoke all on function public.record_circle_source(p_circle_id uuid, p_source text, p_from_token text) from public, anon, authenticated, service_role;
grant execute on function public.record_circle_source(p_circle_id uuid, p_source text, p_from_token text) to authenticated;
grant execute on function public.record_circle_source(p_circle_id uuid, p_source text, p_from_token text) to service_role;
revoke all on function public.set_session(p_circle_id uuid, p_day date, p_kind text, p_minutes integer) from public, anon, authenticated, service_role;
grant execute on function public.set_session(p_circle_id uuid, p_day date, p_kind text, p_minutes integer) to authenticated;
grant execute on function public.set_session(p_circle_id uuid, p_day date, p_kind text, p_minutes integer) to service_role;
revoke all on function public.set_usual_week(p_circle_id uuid, p_week jsonb, p_from date) from public, anon, authenticated, service_role;
grant execute on function public.set_usual_week(p_circle_id uuid, p_week jsonb, p_from date) to authenticated;
grant execute on function public.set_usual_week(p_circle_id uuid, p_week jsonb, p_from date) to service_role;

create trigger circles_created_event after insert on public.circles for each row execute function public.circle_created_event();

-- 3. Vault secret names (nopa_* becomes korda_*) and the scheduled jobs.
do $$
declare s record;
begin
  for s in select id, name, decrypted_secret from vault.decrypted_secrets where name like 'nopa\_%' loop
    perform vault.update_secret(
      s.id,
      case when s.name = 'nopa_cron_url' then replace(s.decrypted_secret, '/nopa-cron', '/korda-cron') else s.decrypted_secret end,
      'korda_' || substr(s.name, 6));
  end loop;
  if exists (select 1 from cron.job where jobname = 'nopa-cron') then perform cron.unschedule('nopa-cron'); end if;
  if exists (select 1 from cron.job where jobname = 'nopa-idle-anonymous-users') then perform cron.unschedule('nopa-idle-anonymous-users'); end if;
end $$;
select cron.schedule('korda-cron', '*/15 * * * *', 'select public.call_korda_cron()');
select cron.schedule('korda-idle-anonymous-users', '17 3 * * *', 'select public.delete_idle_anonymous_users()');
