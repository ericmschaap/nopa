-- Change 019 / #42: "How did it go?" A photo and a line after a session, with the names of the
-- people who backed it. "Not today" tells no one and asks no reason.
--
-- * One post per session, by the athlete: a photo, a line, or both (a line alone is fine when
--   a photo is awkward: the gym, the pool). Posting lights the session's step on the trail.
-- * Photos are shrunk in the phone before upload (which drops location data), kept in a private
--   bucket and shown only through short-lived signed links. Deleting the circle deletes them.
-- * Backers: the people whose messages were for that session or were given out that day.
--   Never a list of who was not there.
-- * The circle sees posts in Sprint 4 (circle page, #48); until then only the athlete reads them.

alter table public.sessions add column not_today_at timestamptz;
comment on column public.sessions.not_today_at is 'The athlete tapped "Not today". Tells no one.';

create table public.posts (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.circles (id) on delete cascade,
  session_id uuid not null unique references public.sessions (id) on delete cascade,
  photo_path text,
  line text check (line is null or char_length(btrim(line)) between 1 and 280),
  hidden_at timestamptz,
  created_at timestamptz not null default now(),
  check (photo_path is not null or line is not null)
);
create index posts_circle_idx on public.posts (circle_id, created_at desc);
alter table public.posts enable row level security;
revoke all on public.posts from anon, authenticated;
grant select on public.posts to authenticated;
create policy "athletes read posts in their own circles" on public.posts
  for select to authenticated
  using (exists (select 1 from public.circles c where c.id = posts.circle_id and c.owner_id = (select auth.uid())));

-- Photos: private, small, images only.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 1048576, array['image/jpeg', 'image/webp'])
on conflict (id) do nothing;

create policy "athletes upload photos into their own circles" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'photos'
    and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|webp)$'
    and exists (select 1 from public.circles c
                where c.id::text = split_part(objects.name, '/', 1) and c.owner_id = (select auth.uid()))
  );
create policy "athletes read photos of their own circles" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'photos'
    and exists (select 1 from public.circles c
                where c.id::text = split_part(objects.name, '/', 1) and c.owner_id = (select auth.uid()))
  );

-- Who backed a session: first names, each once, first to write first.
create function public.session_backers(p_session_id uuid) returns text[]
language sql stable security definer set search_path = ''
as $$
  select coalesce(array_agg(x.sender_name order by x.first_at), '{}') from (
    select n.sender_name, min(n.created_at) as first_at
    from public.sessions s
    join public.notes n on n.circle_id = s.circle_id
    where s.id = p_session_id and n.hidden_at is null and n.held_reason is null
      and (n.session_id = s.id or (n.session_id is null and n.due_on = s.day))
    group by n.sender_name
  ) x
$$;
revoke all on function public.session_backers(uuid) from public, anon, authenticated;

-- The athlete posts how it went. Returns the backers' names for "Anna and Ben were with Sam today".
create function public.post_session(p_session_id uuid, p_photo_path text default null, p_line text default null)
returns text[]
language plpgsql security definer set search_path = ''
as $$
declare v_circle uuid;
begin
  select s.circle_id into v_circle
  from public.sessions s join public.circles c on c.id = s.circle_id
  where s.id = p_session_id and c.owner_id = (select auth.uid());
  if v_circle is null then raise exception 'session_not_found' using errcode = 'P0002'; end if;
  if p_photo_path is null and nullif(btrim(coalesce(p_line, '')), '') is null then
    raise exception 'photo_or_line' using errcode = '22023';
  end if;
  if p_photo_path is not null and (
       split_part(p_photo_path, '/', 1) <> v_circle::text
       or not exists (select 1 from storage.objects o where o.bucket_id = 'photos' and o.name = p_photo_path)) then
    raise exception 'photo_not_found' using errcode = 'P0002';
  end if;
  insert into public.posts (circle_id, session_id, photo_path, line)
  values (v_circle, p_session_id, p_photo_path, nullif(btrim(coalesce(p_line, '')), ''))
  on conflict (session_id) do update set photo_path = excluded.photo_path, line = excluded.line;
  update public.sessions set done_at = coalesce(done_at, now()), not_today_at = null where id = p_session_id;
  return public.session_backers(p_session_id);
end;
$$;
revoke all on function public.post_session(uuid, text, text) from public, anon;
grant execute on function public.post_session(uuid, text, text) to authenticated;

-- The athlete's own view of who backed a session (before posting, for the post screen).
create function public.my_session_backers(p_session_id uuid) returns text[]
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.sessions s join public.circles c on c.id = s.circle_id
                 where s.id = p_session_id and c.owner_id = (select auth.uid())) then
    raise exception 'session_not_found' using errcode = 'P0002';
  end if;
  return public.session_backers(p_session_id);
end;
$$;
revoke all on function public.my_session_backers(uuid) from public, anon;
grant execute on function public.my_session_backers(uuid) to authenticated;

-- "Not today": one tap, no reason, no one told. Tapping again takes it back.
create function public.not_today(p_session_id uuid, p_not_today boolean default true) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  update public.sessions s set not_today_at = case when p_not_today then now() end
  from public.circles c
  where s.id = p_session_id and c.id = s.circle_id and c.owner_id = (select auth.uid()) and s.done_at is null;
  if not found then raise exception 'session_not_found' using errcode = 'P0002'; end if;
end;
$$;
revoke all on function public.not_today(uuid, boolean) from public, anon;
grant execute on function public.not_today(uuid, boolean) to authenticated;

-- Removing a post takes its photo with it, and the step goes dark again.
create function public.remove_post(p_session_id uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  delete from public.posts p using public.circles c
  where p.session_id = p_session_id and c.id = p.circle_id and c.owner_id = (select auth.uid());
  if not found then raise exception 'post_not_found' using errcode = 'P0002'; end if;
  update public.sessions set done_at = null where id = p_session_id;
end;
$$;
revoke all on function public.remove_post(uuid) from public, anon;
grant execute on function public.remove_post(uuid) to authenticated;

-- Photos to delete: those of removed posts (and of deleted circles, which cascade), and
-- uploads never attached to a post after a day. korda-cron removes them from storage.
create table public.photos_to_delete (
  path text primary key,
  queued_at timestamptz not null default now()
);
alter table public.photos_to_delete enable row level security;
revoke all on public.photos_to_delete from anon, authenticated;

create function public.queue_post_photo() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if old.photo_path is not null and (tg_op = 'DELETE' or new.photo_path is distinct from old.photo_path) then
    insert into public.photos_to_delete (path) values (old.photo_path) on conflict do nothing;
  end if;
  return old;
end;
$$;
revoke all on function public.queue_post_photo() from public, anon, authenticated;
create trigger posts_queue_photo after delete on public.posts for each row execute function public.queue_post_photo();
create trigger posts_queue_old_photo after update of photo_path on public.posts for each row execute function public.queue_post_photo();

create function public.photos_to_purge(p_limit integer default 500) returns table (path text)
language sql stable security definer set search_path = ''
as $$
  (select d.path from public.photos_to_delete d order by d.queued_at limit p_limit)
  union
  (select o.name from storage.objects o
   where o.bucket_id = 'photos' and o.created_at < now() - interval '1 day'
     and not exists (select 1 from public.posts p where p.photo_path = o.name)
   limit p_limit);
$$;
create function public.photos_purged(p_paths text[]) returns void
language sql security definer set search_path = ''
as $$ delete from public.photos_to_delete d where d.path = any (p_paths); $$;
revoke all on function public.photos_to_purge(integer) from public, anon, authenticated;
revoke all on function public.photos_purged(text[]) from public, anon, authenticated;
grant execute on function public.photos_to_purge(integer) to service_role;
grant execute on function public.photos_purged(text[]) to service_role;

grant select (not_today_at) on public.sessions to authenticated;
