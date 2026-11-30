-- 012-on-request-messages: a message is written or spoken, and the sender can take it back.
--
-- notes.heard_at now means "opened": read, or started playing. The column keeps its name until
-- the rename in change 011.

alter table public.notes
  add column kind text not null default 'voice' check (kind in ('voice', 'text')),
  add column body text check (char_length(btrim(body)) between 1 and 1000),
  -- sha256 of the token only the sender's browser holds; lets them remove the message.
  add column delete_token_hash bytea;

alter table public.notes alter column audio_path drop not null;
alter table public.notes alter column duration_ms drop not null;
alter table public.notes add constraint notes_voice_or_text check (
  (kind = 'voice' and audio_path is not null and duration_ms is not null and body is null)
  or (kind = 'text' and body is not null and audio_path is null and duration_ms is null)
);
grant select (kind, body) on public.notes to authenticated;

-- Counts only, for "does this work?" in the beta: no names, no content, no contacts.
create table public.events (
  id bigint generated always as identity primary key,
  corner_id uuid references public.corners (id) on delete set null,
  kind text not null check (kind in ('circle_created', 'link_opened', 'message_sent_text', 'message_sent_voice', 'message_opened', 'message_removed')),
  created_at timestamptz not null default now()
);
create index events_kind_idx on public.events (kind, created_at);
alter table public.events enable row level security;
revoke all on public.events from anon, authenticated;

create function public.log_event(p_corner_id uuid, p_kind text)
returns void language sql security definer set search_path = ''
as $$ insert into public.events (corner_id, kind) values (p_corner_id, p_kind); $$;
revoke all on function public.log_event(uuid, text) from public, anon, authenticated;

create function public.corner_created_event() returns trigger
language plpgsql security definer set search_path = ''
as $$ begin perform public.log_event(new.id, 'circle_created'); return new; end; $$;
create trigger corners_created_event after insert on public.corners
  for each row execute function public.corner_created_event();

-- A sender opening a link. Called by the sender page once per visit.
create function public.log_link_opened(p_token text)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_id uuid;
begin
  select c.id into v_id from public.corners c where c.share_token = p_token;
  if v_id is not null then perform public.log_event(v_id, 'link_opened'); end if;
end;
$$;
revoke all on function public.log_link_opened(text) from public;
grant execute on function public.log_link_opened(text) to anon, authenticated;

-- Leave a message: written (p_body) or spoken (p_audio_path + p_duration_ms, uploaded first to
-- inbox/<share token>/). Returns the id and a token that lets this sender remove it later.
create function public.submit_message(
  p_token text, p_sender_name text, p_body text default null, p_audio_path text default null,
  p_duration_ms integer default null, p_session_id uuid default null
)
returns table (id uuid, delete_token text)
language plpgsql security definer set search_path = ''
as $$
declare
  v_corner_id uuid;
  v_kind text := case when p_audio_path is null then 'text' else 'voice' end;
  v_token text := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  v_id uuid;
begin
  select c.id into v_corner_id from public.corners c where c.share_token = p_token;
  if v_corner_id is null then
    raise exception 'corner_not_found' using errcode = 'P0002';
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
  -- A forwarded link must not be able to flood the athlete.
  if (select count(*) from public.notes n where n.corner_id = v_corner_id and n.created_at > now() - interval '1 hour') >= 30 then
    raise exception 'too_many_messages' using errcode = '54000';
  end if;

  insert into public.notes (corner_id, sender_name, kind, body, audio_path, duration_ms, session_id, delete_token_hash)
  values (
    v_corner_id, btrim(p_sender_name), v_kind,
    case when v_kind = 'text' then btrim(p_body) end, p_audio_path, p_duration_ms, p_session_id,
    extensions.digest(v_token, 'sha256')
  )
  returning notes.id into v_id;
  perform public.log_event(v_corner_id, 'message_sent_' || v_kind);
  return query select v_id, v_token;
end;
$$;
revoke all on function public.submit_message(text, text, text, text, integer, uuid) from public;
grant execute on function public.submit_message(text, text, text, text, integer, uuid) to anon, authenticated;

-- The old voice-only entry points stop: contacts are no longer collected (nothing sends to
-- them yet, see #15), and every message now goes through submit_message.
revoke execute on function public.submit_note(text, text, text, integer, uuid) from anon, authenticated;
revoke execute on function public.add_note_contact(uuid, text) from anon, authenticated;

-- What a sender's browser may ask about the messages it sent: when each was opened.
-- Tokens it does not hold reveal nothing.
create function public.my_sent_messages(p_delete_tokens text[])
returns table (delete_token text, created_at timestamptz, opened_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select t.token, n.created_at, n.heard_at
  from unnest(p_delete_tokens[1:50]) as t(token)
  join public.notes n on n.delete_token_hash = extensions.digest(t.token, 'sha256');
$$;
revoke all on function public.my_sent_messages(text[]) from public;
grant execute on function public.my_sent_messages(text[]) to anon, authenticated;

-- A sender removes their own message. Its audio is purged (see the next migration).
create function public.remove_my_message(p_delete_token text)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare v_corner_id uuid;
begin
  delete from public.notes n where n.delete_token_hash = extensions.digest(p_delete_token, 'sha256')
  returning n.corner_id into v_corner_id;
  if v_corner_id is null then return false; end if;
  perform public.log_event(v_corner_id, 'message_removed');
  return true;
end;
$$;
revoke all on function public.remove_my_message(text) from public;
grant execute on function public.remove_my_message(text) to anon, authenticated;

-- The athlete opens a message: same rules as before (owner only, first mark wins), now counted.
create or replace function public.mark_note_heard(p_note_id uuid, p_heard_at timestamptz default now())
returns timestamptz
language plpgsql security definer set search_path = ''
as $$
declare
  v_heard_at timestamptz;
  v_corner_id uuid;
begin
  update public.notes n
  set heard_at = greatest(n.created_at, least(coalesce(p_heard_at, now()), now()))
  from public.corners c
  where n.id = p_note_id
    and c.id = n.corner_id
    and c.owner_id = (select auth.uid())
    and n.heard_at is null
  returning n.corner_id into v_corner_id;
  if v_corner_id is not null then perform public.log_event(v_corner_id, 'message_opened'); end if;

  select n.heard_at into v_heard_at
  from public.notes n
  join public.corners c on c.id = n.corner_id
  where n.id = p_note_id and c.owner_id = (select auth.uid());

  if not found then
    raise exception 'note_not_found' using errcode = 'P0002';
  end if;
  return v_heard_at;
end;
$$;

-- The athlete removes a message from their circle (someone they don't want to hear from).
create function public.remove_note(p_note_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  delete from public.notes n using public.corners c
  where n.id = p_note_id and c.id = n.corner_id and c.owner_id = (select auth.uid());
  if not found then
    raise exception 'note_not_found' using errcode = 'P0002';
  end if;
end;
$$;
revoke all on function public.remove_note(uuid) from public, anon;
grant execute on function public.remove_note(uuid) to authenticated;
