-- 012-on-request-messages: deletion that also removes the audio, uploads that need a real
-- link, and a clean-up of what nobody owns.

-- Audio waiting to be removed from storage. Files in storage can only be removed through the
-- storage API, so a scheduled edge function (supabase/functions/nopa-cron) empties this queue.
create table public.audio_to_delete (
  path text primary key,
  queued_at timestamptz not null default now()
);
alter table public.audio_to_delete enable row level security;
revoke all on public.audio_to_delete from anon, authenticated;

create function public.queue_note_audio() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if old.audio_path is not null then
    insert into public.audio_to_delete (path) values (old.audio_path) on conflict do nothing;
  end if;
  return old;
end;
$$;
-- Fires for every way a note goes: removed by its sender, by the athlete, or with its circle.
create trigger notes_queue_audio after delete on public.notes
  for each row execute function public.queue_note_audio();

-- What the clean-up should remove: queued audio, and uploads never attached to a message
-- after a day. Service role only.
create function public.audio_to_purge(p_limit integer default 500)
returns table (path text)
language sql stable security definer set search_path = ''
as $$
  (select a.path from public.audio_to_delete a order by a.queued_at limit p_limit)
  union
  (select o.name from storage.objects o
   where o.bucket_id = 'notes' and o.created_at < now() - interval '1 day'
     and not exists (select 1 from public.notes n where n.audio_path = o.name)
   limit p_limit);
$$;
create function public.audio_purged(p_paths text[])
returns void language sql security definer set search_path = ''
as $$ delete from public.audio_to_delete a where a.path = any (p_paths); $$;
revoke all on function public.audio_to_purge(integer) from public, anon, authenticated;
revoke all on function public.audio_purged(text[]) from public, anon, authenticated;
grant execute on function public.audio_to_purge(integer) to service_role;
grant execute on function public.audio_purged(text[]) to service_role;

-- Uploads: only into inbox/<a real share token>/<uuid>.wav, at most 20 an hour per link.
create function public.can_upload_audio(p_name text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select p_name ~ '^inbox/[0-9a-f]{20}/[0-9a-f-]{36}\.wav$'
    and exists (select 1 from public.corners c where c.share_token = split_part(p_name, '/', 2))
    and (select count(*) from storage.objects o
         where o.bucket_id = 'notes' and o.name like 'inbox/' || split_part(p_name, '/', 2) || '/%'
           and o.created_at > now() - interval '1 hour') < 20;
$$;
revoke all on function public.can_upload_audio(text) from public;
grant execute on function public.can_upload_audio(text) to anon, authenticated;

alter policy "anyone can upload a note" on storage.objects
  with check (bucket_id = 'notes' and public.can_upload_audio(name));
-- (The policy keeps its old name: renaming needs the storage owner role. It now means "a link holder".)

-- The athlete deletes a goal: the circle, its plan and messages go now, the audio within minutes.
create function public.delete_corner(p_corner_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  delete from public.corners c where c.id = p_corner_id and c.owner_id = (select auth.uid());
  if not found then
    raise exception 'corner_not_found' using errcode = 'P0002';
  end if;
end;
$$;
revoke all on function public.delete_corner(uuid) from public, anon;
grant execute on function public.delete_corner(uuid) to authenticated;

-- A new link for the circle. The old one stops working at once.
create function public.new_share_token(p_corner_id uuid)
returns text language plpgsql security definer set search_path = ''
as $$
declare v_token text := substr(replace(gen_random_uuid()::text, '-', ''), 1, 20);
begin
  update public.corners c set share_token = v_token where c.id = p_corner_id and c.owner_id = (select auth.uid());
  if not found then
    raise exception 'corner_not_found' using errcode = 'P0002';
  end if;
  return v_token;
end;
$$;
revoke all on function public.new_share_token(uuid) from public, anon;
grant execute on function public.new_share_token(uuid) to authenticated;

-- "Your own link": opens the goal on another phone or browser. Only the owner can read it.
alter table public.corners
  add column owner_token text not null unique
    default replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
-- Athletes already read their own corners (all columns); the row policy keeps this to the owner.

create function public.claim_corner(p_owner_token text)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_id uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'not_signed_in' using errcode = '42501';
  end if;
  update public.corners c set owner_id = (select auth.uid()) where c.owner_token = p_owner_token
  returning c.id into v_id;
  if v_id is null then
    raise exception 'corner_not_found' using errcode = 'P0002';
  end if;
  return v_id;
end;
$$;
revoke all on function public.claim_corner(text) from public, anon;
grant execute on function public.claim_corner(text) to authenticated;

-- Anonymous athletes who never made a goal (or deleted it) and have not been back for 30 days.
create function public.delete_idle_anonymous_users()
returns integer language plpgsql security definer set search_path = ''
as $$
declare v_count integer;
begin
  delete from auth.users u
  where u.is_anonymous
    and coalesce(u.last_sign_in_at, u.created_at) < now() - interval '30 days'
    and not exists (select 1 from public.corners c where c.owner_id = u.id);
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
revoke all on function public.delete_idle_anonymous_users() from public, anon, authenticated;
grant execute on function public.delete_idle_anonymous_users() to service_role;
