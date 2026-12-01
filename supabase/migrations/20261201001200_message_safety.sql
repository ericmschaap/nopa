-- 014-message-safety: the athlete stays in control of what reaches them.
--
--   1. Hide a message (and bring it back), or remove a sender: their messages go and their
--      browser can no longer send to this circle.
--   2. A new link locks out the old one (already in 012: new_share_token).
--   3. Limits per browser as well as per circle, so a forwarded link cannot flood anyone.
--
-- A sender still has no account. Their browser keeps a random "sender key"; the server stores
-- only its sha256, per message. It identifies a browser, not a person, and goes with the message.

alter table public.notes
  add column sender_key_hash bytea,
  -- Set when the athlete hides the message. Hidden messages are not under Today, not counted on
  -- the link or in the morning nudge, and can be brought back or removed.
  add column hidden_at timestamptz;
create index notes_sender_key_idx on public.notes (corner_id, sender_key_hash);
grant select (hidden_at) on public.notes to authenticated;
-- sender_key_hash is never granted: the athlete sees names, not keys.

-- Browsers the athlete removed from a circle. The name is kept so the athlete can recognise
-- whom they removed and let them back in; nothing else about the sender is kept.
create table public.blocked_senders (
  id uuid primary key default gen_random_uuid(),
  corner_id uuid not null references public.corners (id) on delete cascade,
  sender_key_hash bytea not null,
  sender_name text not null,
  blocked_at timestamptz not null default now(),
  unique (corner_id, sender_key_hash)
);
alter table public.blocked_senders enable row level security;
revoke all on public.blocked_senders from anon, authenticated;
grant select (id, corner_id, sender_name, blocked_at) on public.blocked_senders to authenticated;
create policy "owners read who they removed" on public.blocked_senders
  for select to authenticated
  using (exists (select 1 from public.corners c where c.id = corner_id and c.owner_id = (select auth.uid())));

alter table public.events drop constraint events_kind_check;
alter table public.events add constraint events_kind_check check (kind in (
  'circle_created', 'link_opened', 'message_sent_text', 'message_sent_voice', 'message_opened', 'message_removed',
  'circle_source', 'message_thanked', 'message_replied', 'opened_email_asked', 'opened_email_sent',
  'message_hidden', 'sender_removed'
));

-- Limits. Per circle: 30 an hour (from 012) and 100 a day. Per browser: 6 an hour, 20 a day.
create function public.message_limit_reached(p_corner_id uuid, p_sender_key_hash bytea)
returns text language sql stable security definer set search_path = ''
as $$
  select case
    when (select count(*) from public.notes n where n.corner_id = p_corner_id and n.sender_key_hash = p_sender_key_hash
          and n.created_at > now() - interval '1 hour') >= 6 then 'too_many_messages_sender'
    when (select count(*) from public.notes n where n.corner_id = p_corner_id and n.sender_key_hash = p_sender_key_hash
          and n.created_at > now() - interval '1 day') >= 20 then 'too_many_messages_sender'
    when (select count(*) from public.notes n where n.corner_id = p_corner_id
          and n.created_at > now() - interval '1 hour') >= 30 then 'too_many_messages'
    when (select count(*) from public.notes n where n.corner_id = p_corner_id
          and n.created_at > now() - interval '1 day') >= 100 then 'too_many_messages'
  end;
$$;
revoke all on function public.message_limit_reached(uuid, bytea) from public, anon, authenticated;

-- submit_message now needs the sender key. The old signature goes so nothing can skip it.
drop function public.submit_message(text, text, text, text, integer, uuid);

create function public.submit_message(
  p_token text, p_sender_name text, p_sender_key text, p_body text default null,
  p_audio_path text default null, p_duration_ms integer default null, p_session_id uuid default null
)
returns table (id uuid, delete_token text)
language plpgsql security definer set search_path = ''
as $$
declare
  v_corner_id uuid;
  v_kind text := case when p_audio_path is null then 'text' else 'voice' end;
  v_token text := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  v_key_hash bytea;
  v_limit text;
  v_id uuid;
begin
  select c.id into v_corner_id from public.corners c where c.share_token = p_token;
  if v_corner_id is null then
    raise exception 'corner_not_found' using errcode = 'P0002';
  end if;
  if coalesce(p_sender_key, '') !~ '^[0-9a-f]{32,64}$' then
    raise exception 'sender_key_required' using errcode = '22023';
  end if;
  v_key_hash := extensions.digest(p_sender_key, 'sha256');
  if exists (select 1 from public.blocked_senders b where b.corner_id = v_corner_id and b.sender_key_hash = v_key_hash) then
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
    select 1 from public.sessions s where s.id = p_session_id and s.corner_id = v_corner_id
  ) then
    raise exception 'session_not_found' using errcode = 'P0002';
  end if;
  v_limit := public.message_limit_reached(v_corner_id, v_key_hash);
  if v_limit is not null then
    raise exception '%', v_limit using errcode = '54000';
  end if;

  insert into public.notes (corner_id, sender_name, kind, body, audio_path, duration_ms, session_id, delete_token_hash, sender_key_hash)
  values (
    v_corner_id, btrim(p_sender_name), v_kind,
    case when v_kind = 'text' then btrim(p_body) end, p_audio_path, p_duration_ms, p_session_id,
    extensions.digest(v_token, 'sha256'), v_key_hash
  )
  returning notes.id into v_id;
  perform public.log_event(v_corner_id, 'message_sent_' || v_kind);
  return query select v_id, v_token;
end;
$$;
revoke all on function public.submit_message(text, text, text, text, text, integer, uuid) from public;
grant execute on function public.submit_message(text, text, text, text, text, integer, uuid) to anon, authenticated;

-- The athlete hides a message, or brings it back. Owner only.
create function public.hide_note(p_note_id uuid, p_hidden boolean default true)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_corner_id uuid;
begin
  update public.notes n
  set hidden_at = case when p_hidden then coalesce(n.hidden_at, now()) end
  from public.corners c
  where n.id = p_note_id and c.id = n.corner_id and c.owner_id = (select auth.uid())
  returning n.corner_id into v_corner_id;
  if v_corner_id is null then
    raise exception 'note_not_found' using errcode = 'P0002';
  end if;
  if p_hidden then perform public.log_event(v_corner_id, 'message_hidden'); end if;
end;
$$;
revoke all on function public.hide_note(uuid, boolean) from public, anon;
grant execute on function public.hide_note(uuid, boolean) to authenticated;

-- The athlete removes the sender of a message: every message from that browser leaves the
-- circle (audio purged by the 012 trigger) and it cannot send here again, even after a new
-- link. Returns how many messages went. Messages sent before 014 carry no key: only that one
-- message goes, and the result is 0 so the app can suggest a new link instead.
create function public.remove_sender(p_note_id uuid)
returns integer language plpgsql security definer set search_path = ''
as $$
declare
  v_note public.notes;
  v_count integer;
begin
  select n.* into v_note from public.notes n join public.corners c on c.id = n.corner_id
  where n.id = p_note_id and c.owner_id = (select auth.uid());
  if v_note.id is null then
    raise exception 'note_not_found' using errcode = 'P0002';
  end if;
  if v_note.sender_key_hash is null then
    delete from public.notes n where n.id = v_note.id;
    return 0;
  end if;
  insert into public.blocked_senders (corner_id, sender_key_hash, sender_name)
  values (v_note.corner_id, v_note.sender_key_hash, v_note.sender_name)
  on conflict (corner_id, sender_key_hash) do nothing;
  delete from public.notes n where n.corner_id = v_note.corner_id and n.sender_key_hash = v_note.sender_key_hash;
  get diagnostics v_count = row_count;
  perform public.log_event(v_note.corner_id, 'sender_removed');
  return v_count;
end;
$$;
revoke all on function public.remove_sender(uuid) from public, anon;
grant execute on function public.remove_sender(uuid) to authenticated;

-- Let a removed sender back in. Their old messages stay gone.
create function public.unblock_sender(p_blocked_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  delete from public.blocked_senders b using public.corners c
  where b.id = p_blocked_id and c.id = b.corner_id and c.owner_id = (select auth.uid());
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
end;
$$;
revoke all on function public.unblock_sender(uuid) from public, anon;
grant execute on function public.unblock_sender(uuid) to authenticated;

-- Hidden messages no longer count on the link ...
create or replace function public.get_plan_by_token(p_token text)
returns table (id uuid, day date, kind text, minutes integer, messages integer)
language sql stable security definer set search_path = ''
as $$
  select s.id, s.day, s.kind, s.minutes,
         (select count(*)::integer from public.notes n
          where n.session_id = s.id and n.heard_at is null and n.hidden_at is null)
  from public.corners c
  join public.sessions s on s.corner_id = c.id
  where c.share_token = p_token
    and s.day >= (now() at time zone 'utc')::date - 1
    and s.day <= c.finish_date
  order by s.day;
$$;

-- ... nor in the morning nudge.
create or replace function public.nudges_due(p_now timestamptz default now())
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
          where n.corner_id = c.id and n.heard_at is null and n.hidden_at is null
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
      where n.corner_id = c.id and n.heard_at is null and n.hidden_at is null
        and (n.session_id is null or ns.day <= s.local_now::date)
    );
$$;
