-- 013-website-app-and-pull: where each circle came from, the athlete's thank-you or reply, an
-- optional email to a sender when their message is opened, and feedback from anyone.

-- ---------------------------------------------------------------------------------------------
-- 1. Where a circle came from. Counted in events with no personal data: the new circle, the
--    moment that brought its athlete, and (for a sender link) which circle they came from.
-- ---------------------------------------------------------------------------------------------
alter table public.events
  add column source text check (source in ('after_sending', 'opened_on_link', 'opened_email', 'front_door', 'feedback', 'direct')),
  add column from_corner_id uuid references public.corners (id) on delete set null;
alter table public.events drop constraint events_kind_check;
alter table public.events add constraint events_kind_check check (kind in (
  'circle_created', 'link_opened', 'message_sent_text', 'message_sent_voice', 'message_opened', 'message_removed',
  'circle_source', 'message_thanked', 'message_replied', 'opened_email_asked', 'opened_email_sent'
));

-- The app calls this once, right after the athlete makes a goal. p_from_token is the share token
-- of the circle whose sender page sent them here, if any; only the circle's id is kept.
create function public.record_circle_source(p_corner_id uuid, p_source text, p_from_token text default null)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_from uuid;
begin
  perform public.assert_corner_owner(p_corner_id);
  if exists (select 1 from public.events e where e.corner_id = p_corner_id and e.kind = 'circle_source') then return; end if;
  if p_from_token is not null then
    select c.id into v_from from public.corners c where c.share_token = p_from_token and c.id <> p_corner_id;
  end if;
  insert into public.events (corner_id, kind, source, from_corner_id)
  values (p_corner_id, 'circle_source', coalesce(p_source, 'direct'), v_from);
end;
$$;
revoke all on function public.record_circle_source(uuid, text, text) from public, anon;
grant execute on function public.record_circle_source(uuid, text, text) to authenticated;

-- For Eric in the SQL editor: of the circles started each week, where they came from.
create view public.circle_sources with (security_invoker = true) as
  select date_trunc('week', e.created_at)::date as week, e.source, count(*)::integer as circles,
         count(e.from_corner_id)::integer as from_a_sender_link
  from public.events e where e.kind = 'circle_source'
  group by 1, 2;
revoke all on public.circle_sources from anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- 2. The athlete says thank you: a heart, and/or one reply (a few words or up to 20 s of voice).
--    Only the message's own sender sees it, through the token only their browser holds.
-- ---------------------------------------------------------------------------------------------
alter table public.notes add column thanked_at timestamptz;
grant select (thanked_at) on public.notes to authenticated;

create table public.note_replies (
  note_id uuid primary key references public.notes (id) on delete cascade,
  kind text not null check (kind in ('text', 'voice')),
  body text check (char_length(btrim(body)) between 1 and 500),
  audio_path text unique,
  duration_ms integer check (duration_ms between 1 and 21000),
  created_at timestamptz not null default now(),
  constraint note_replies_voice_or_text check (
    (kind = 'voice' and audio_path is not null and duration_ms is not null and body is null)
    or (kind = 'text' and body is not null and audio_path is null and duration_ms is null)
  )
);
alter table public.note_replies enable row level security;
revoke all on public.note_replies from anon, authenticated;
grant select on public.note_replies to authenticated;
create policy "athletes read replies in their own circles" on public.note_replies
  for select to authenticated using (exists (
    select 1 from public.notes n join public.corners c on c.id = n.corner_id
    where n.id = note_replies.note_id and c.owner_id = (select auth.uid())
  ));

-- Reply audio goes in the same private bucket, under replies/<circle id>/<uuid>.wav, uploaded by
-- the athlete who owns the circle. Removed from storage like message audio when the reply goes.
create policy "athletes upload replies in their own circles" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'notes'
    and name ~ '^replies/[0-9a-f-]{36}/[0-9a-f-]{36}\.wav$'
    and exists (select 1 from public.corners c where c.id::text = split_part(objects.name, '/', 2) and c.owner_id = (select auth.uid()))
  );
create policy "athletes read their own reply audio" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'notes' and name like 'replies/%'
    and exists (select 1 from public.corners c where c.id::text = split_part(objects.name, '/', 2) and c.owner_id = (select auth.uid()))
  );

create function public.queue_reply_audio() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if old.audio_path is not null then
    insert into public.audio_to_delete (path) values (old.audio_path) on conflict do nothing;
  end if;
  return old;
end;
$$;
create trigger note_replies_queue_audio after delete on public.note_replies
  for each row execute function public.queue_reply_audio();
create trigger note_replies_queue_old_audio after update of audio_path on public.note_replies
  for each row when (old.audio_path is distinct from new.audio_path) execute function public.queue_reply_audio();

-- Uploads never attached to a message or a reply are purged after a day.
create or replace function public.audio_to_purge(p_limit integer default 500)
returns table (path text)
language sql stable security definer set search_path = ''
as $$
  (select a.path from public.audio_to_delete a order by a.queued_at limit p_limit)
  union
  (select o.name from storage.objects o
   where o.bucket_id = 'notes' and o.created_at < now() - interval '1 day'
     and not exists (select 1 from public.notes n where n.audio_path = o.name)
     and not exists (select 1 from public.note_replies r where r.audio_path = o.name)
   limit p_limit);
$$;

-- The note, if the caller owns its circle and has opened it. Raises otherwise.
create function public.assert_opened_own_note(p_note_id uuid)
returns uuid language plpgsql stable security definer set search_path = ''
as $$
declare v_corner_id uuid;
begin
  select n.corner_id into v_corner_id from public.notes n join public.corners c on c.id = n.corner_id
  where n.id = p_note_id and c.owner_id = (select auth.uid());
  if v_corner_id is null then raise exception 'note_not_found' using errcode = 'P0002'; end if;
  if not exists (select 1 from public.notes n where n.id = p_note_id and n.heard_at is not null) then
    raise exception 'not_opened_yet' using errcode = '22023';
  end if;
  return v_corner_id;
end;
$$;
revoke all on function public.assert_opened_own_note(uuid) from public, anon, authenticated;

create function public.thank_note(p_note_id uuid, p_thanked boolean default true)
returns timestamptz language plpgsql security definer set search_path = ''
as $$
declare v_corner_id uuid := public.assert_opened_own_note(p_note_id); v_at timestamptz;
begin
  update public.notes n set thanked_at = case when p_thanked then coalesce(n.thanked_at, now()) end
  where n.id = p_note_id returning n.thanked_at into v_at;
  if p_thanked then perform public.log_event(v_corner_id, 'message_thanked'); end if;
  return v_at;
end;
$$;
revoke all on function public.thank_note(uuid, boolean) from public, anon;
grant execute on function public.thank_note(uuid, boolean) to authenticated;

-- One reply per message; a new one replaces the old.
create function public.reply_to_note(p_note_id uuid, p_body text default null, p_audio_path text default null, p_duration_ms integer default null)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_corner_id uuid := public.assert_opened_own_note(p_note_id);
  v_kind text := case when p_audio_path is null then 'text' else 'voice' end;
begin
  if v_kind = 'text' and char_length(btrim(coalesce(p_body, ''))) = 0 then
    raise exception 'message_empty' using errcode = '22023';
  end if;
  if v_kind = 'voice' then
    if p_body is not null then raise exception 'voice_or_text' using errcode = '22023'; end if;
    if p_audio_path not like 'replies/' || v_corner_id::text || '/%' or not exists (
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
  perform public.log_event(v_corner_id, 'message_replied');
end;
$$;
revoke all on function public.reply_to_note(uuid, text, text, integer) from public, anon;
grant execute on function public.reply_to_note(uuid, text, text, integer) to authenticated;

create function public.remove_reply(p_note_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  delete from public.note_replies r using public.notes n, public.corners c
  where r.note_id = p_note_id and n.id = r.note_id and c.id = n.corner_id and c.owner_id = (select auth.uid());
end;
$$;
revoke all on function public.remove_reply(uuid) from public, anon;
grant execute on function public.remove_reply(uuid) to authenticated;

-- What a sender's browser may ask about the messages it sent: opened, thanked, the reply.
-- Voice replies come as a path the nopa-reply edge function turns into a short-lived link.
drop function public.my_sent_messages(text[]);
create function public.my_sent_messages(p_delete_tokens text[])
returns table (delete_token text, created_at timestamptz, opened_at timestamptz, thanked_at timestamptz,
               reply_kind text, reply_body text, reply_duration_ms integer, email_asked boolean)
language sql stable security definer set search_path = ''
as $$
  select t.token, n.created_at, n.heard_at, n.thanked_at, r.kind, r.body, r.duration_ms,
         exists (select 1 from public.note_contacts k where k.note_id = n.id)
  from unnest(p_delete_tokens[1:50]) as t(token)
  join public.notes n on n.delete_token_hash = extensions.digest(t.token, 'sha256')
  left join public.note_replies r on r.note_id = n.id;
$$;
revoke all on function public.my_sent_messages(text[]) from public;
grant execute on function public.my_sent_messages(text[]) to anon, authenticated;

-- Service role only (nopa-reply): the reply audio behind a sender's token.
create function public.reply_audio_for_sender(p_delete_token text)
returns text language sql stable security definer set search_path = ''
as $$
  select r.audio_path from public.notes n join public.note_replies r on r.note_id = n.id
  where n.delete_token_hash = extensions.digest(p_delete_token, 'sha256') and r.kind = 'voice';
$$;
revoke all on function public.reply_audio_for_sender(text) from public, anon, authenticated;
grant execute on function public.reply_audio_for_sender(text) to service_role;

-- ---------------------------------------------------------------------------------------------
-- 3. "Tell me when Sam opens it": one optional email per message, used for one note only.
--    Reuses note_contacts (empty since 012). Deleted with the message, the goal, or "stop".
--    The sender page only offers it once a sending address is set (opened_email_ready).
-- ---------------------------------------------------------------------------------------------
delete from public.note_contacts;
alter table public.note_contacts
  add constraint note_contacts_email check (contact ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(contact) <= 200),
  add column stop_token text not null unique default replace(gen_random_uuid()::text, '-', ''),
  add column notified_at timestamptz;

create function public.opened_email_ready()
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from vault.decrypted_secrets s where s.name = 'nopa_mail_from' and s.decrypted_secret <> '')
     and exists (select 1 from vault.decrypted_secrets s where s.name = 'nopa_resend_key' and s.decrypted_secret <> '');
$$;
revoke all on function public.opened_email_ready() from public;
grant execute on function public.opened_email_ready() to anon, authenticated;

create function public.ask_opened_email(p_delete_token text, p_email text)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare v_note uuid; v_corner uuid;
begin
  if not public.opened_email_ready() then raise exception 'email_not_available' using errcode = '55000'; end if;
  select n.id, n.corner_id into v_note, v_corner from public.notes n
  where n.delete_token_hash = extensions.digest(p_delete_token, 'sha256');
  if v_note is null then return false; end if;
  -- Someone who said "stop" is not asked again by mistake: a stop removes every row with that address.
  insert into public.note_contacts (note_id, contact) values (v_note, lower(btrim(p_email)))
  on conflict (note_id) do update set contact = excluded.contact;
  perform public.log_event(v_corner, 'opened_email_asked');
  return true;
end;
$$;
revoke all on function public.ask_opened_email(text, text) from public;
grant execute on function public.ask_opened_email(text, text) to anon, authenticated;

-- "Stop these": forget this address everywhere.
create function public.stop_opened_emails(p_stop_token text)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare v_contact text;
begin
  select k.contact into v_contact from public.note_contacts k where k.stop_token = p_stop_token;
  if v_contact is null then return false; end if;
  delete from public.note_contacts k where k.contact = v_contact;
  return true;
end;
$$;
revoke all on function public.stop_opened_emails(text) from public;
grant execute on function public.stop_opened_emails(text) to anon, authenticated;

-- For nopa-cron: notes opened at least 20 minutes ago (time for a thank-you or reply) whose
-- sender asked to hear, not yet told. Opened more than 3 days ago is too late: dropped.
create function public.opened_emails_due(p_now timestamptz default now())
returns table (note_id uuid, email text, stop_token text, share_token text, athlete_name text, goal text,
               session_day date, session_kind text, opened_at timestamptz, thanked boolean,
               reply_kind text, reply_body text)
language sql stable security definer set search_path = ''
as $$
  select n.id, k.contact, k.stop_token, c.share_token, c.athlete_name, c.name, s.day, s.kind, n.heard_at,
         n.thanked_at is not null, r.kind, r.body
  from public.note_contacts k
  join public.notes n on n.id = k.note_id
  join public.corners c on c.id = n.corner_id
  left join public.sessions s on s.id = n.session_id
  left join public.note_replies r on r.note_id = n.id
  where k.notified_at is null and n.heard_at is not null
    and n.heard_at < p_now - interval '20 minutes' and n.heard_at > p_now - interval '3 days'
  order by n.heard_at
  limit 100;
$$;
create function public.opened_email_sent(p_note_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_corner uuid;
begin
  update public.note_contacts k set notified_at = now() where k.note_id = p_note_id;
  select n.corner_id into v_corner from public.notes n where n.id = p_note_id;
  perform public.log_event(v_corner, 'opened_email_sent');
end;
$$;
create function public.nopa_mail_settings()
returns table (resend_key text, mail_from text)
language sql stable security definer set search_path = ''
as $$
  select (select s.decrypted_secret from vault.decrypted_secrets s where s.name = 'nopa_resend_key'),
         (select s.decrypted_secret from vault.decrypted_secrets s where s.name = 'nopa_mail_from');
$$;
revoke all on function public.opened_emails_due(timestamptz) from public, anon, authenticated;
revoke all on function public.opened_email_sent(uuid) from public, anon, authenticated;
revoke all on function public.nopa_mail_settings() from public, anon, authenticated;
grant execute on function public.opened_emails_due(timestamptz) to service_role;
grant execute on function public.opened_email_sent(uuid) to service_role;
grant execute on function public.nopa_mail_settings() to service_role;

-- ---------------------------------------------------------------------------------------------
-- 4. Feedback and "I'd use this" on the website. Anyone writes, nobody reads through the API.
-- ---------------------------------------------------------------------------------------------
create table public.feedback (
  id bigint generated always as identity primary key,
  role text not null check (role in ('athlete', 'sender', 'other')),
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  email text check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 200),
  created_at timestamptz not null default now()
);
create table public.roadmap_votes (
  id bigint generated always as identity primary key,
  item text not null check (item ~ '^[a-z0-9-]{1,40}$'),
  created_at timestamptz not null default now()
);
alter table public.feedback enable row level security;
alter table public.roadmap_votes enable row level security;
revoke all on public.feedback, public.roadmap_votes from anon, authenticated;

create function public.leave_feedback(p_role text, p_body text, p_email text default null)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  -- A crude brake on floods: the page is public.
  if (select count(*) from public.feedback f where f.created_at > now() - interval '1 hour') >= 200 then
    raise exception 'too_many' using errcode = '54000';
  end if;
  insert into public.feedback (role, body, email)
  values (p_role, btrim(p_body), nullif(lower(btrim(coalesce(p_email, ''))), ''));
end;
$$;
create function public.vote_roadmap(p_item text)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if (select count(*) from public.roadmap_votes v where v.created_at > now() - interval '1 hour') >= 1000 then
    raise exception 'too_many' using errcode = '54000';
  end if;
  insert into public.roadmap_votes (item) values (p_item);
end;
$$;
revoke all on function public.leave_feedback(text, text, text) from public;
revoke all on function public.vote_roadmap(text) from public;
grant execute on function public.leave_feedback(text, text, text) to anon, authenticated;
grant execute on function public.vote_roadmap(text) to anon, authenticated;

create view public.roadmap_tally with (security_invoker = true) as
  select v.item, count(*)::integer as votes from public.roadmap_votes v group by v.item;
revoke all on public.roadmap_tally from anon, authenticated;
