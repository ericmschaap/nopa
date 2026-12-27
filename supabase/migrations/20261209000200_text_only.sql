-- Change 019 / #41: messages are text only, at most 280 characters, for now.
-- Voice comes back once it can be screened (screening needs a transcript first). Messages
-- already sent are untouched and old voice messages still play; only new ones change.

-- New messages: written, 280 characters at most.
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
  -- Text only for now (#41): voice comes back once it can be screened.
  if p_audio_path is not null then
    raise exception 'text_only' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_body, ''))) > 280 then
    raise exception 'message_too_long' using errcode = '22023';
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

-- The sender page no longer uploads audio. The function stays for when voice returns.
create or replace function public.can_upload_audio(p_name text)
returns boolean language sql stable security definer set search_path = ''
as $$ select false $$;

-- The table agrees for every new message, whoever inserts it. A trigger rather than a check
-- constraint, so that older, longer messages can still be marked opened or hidden.
create function public.notes_body_280() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if char_length(btrim(new.body)) > 280 then
    raise exception 'message_too_long' using errcode = '22023';
  end if;
  return new;
end;
$$;
revoke all on function public.notes_body_280() from public, anon, authenticated;
create trigger notes_body_280 before insert on public.notes
  for each row execute function public.notes_body_280();
