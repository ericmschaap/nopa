-- 014-message-safety, layer 4 step 1: simple rules hold a written message back for the athlete
-- to decide. Nothing is dropped and the sender is not told. Voice is not checked yet (no
-- transcript). Rules are deliberately narrow: abuse and spam first (Eric, 1 Dec 2026).

alter table public.notes
  -- Why the message was held, or null. Cleared when the athlete chooses "show it".
  add column held_reason text check (held_reason in ('link', 'contact', 'gibberish', 'words'));
grant select (held_reason) on public.notes to authenticated;

-- Words and phrases that hold a message, per language. Whole words only, lower case.
-- Kept short on purpose: sports talk ("kill it", "smash it", "crush them") must pass.
create table public.screening_words (
  phrase text primary key check (phrase = lower(phrase) and char_length(phrase) between 2 and 60),
  lang text not null check (lang in ('en', 'de', 'fr', 'nl', 'lb', 'any'))
);
alter table public.screening_words enable row level security;
revoke all on public.screening_words from anon, authenticated;

insert into public.screening_words (phrase, lang) values
  -- en
  ('kill yourself', 'en'), ('kys', 'en'), ('go die', 'en'), ('hope you die', 'en'), ('cunt', 'en'),
  ('whore', 'en'), ('slut', 'en'), ('retard', 'en'), ('retarded', 'en'), ('faggot', 'en'), ('nigger', 'en'),
  ('fatso', 'en'), ('fat cow', 'en'), ('fat pig', 'en'), ('ugly bitch', 'en'), ('stupid bitch', 'en'),
  ('fuck you', 'en'), ('fuck off', 'en'), ('pathetic', 'en'), ('worthless', 'en'),
  ('nobody likes you', 'en'), ('you will fail', 'en'), ('you will never make it', 'en'),
  -- de
  ('bring dich um', 'de'), ('häng dich auf', 'de'), ('fotze', 'de'), ('hure', 'de'), ('schlampe', 'de'),
  ('wichser', 'de'), ('missgeburt', 'de'), ('spast', 'de'), ('behindert', 'de'), ('fettsau', 'de'),
  ('fette sau', 'de'), ('verpiss dich', 'de'), ('fick dich', 'de'), ('versager', 'de'), ('du opfer', 'de'),
  ('schwuchtel', 'de'),
  -- fr
  ('suicide-toi', 'fr'), ('va crever', 'fr'), ('crève', 'fr'), ('salope', 'fr'), ('pute', 'fr'),
  ('connard', 'fr'), ('connasse', 'fr'), ('enculé', 'fr'), ('grosse vache', 'fr'), ('nique ta mère', 'fr'),
  ('ta gueule', 'fr'), ('pédé', 'fr'), ('abruti', 'fr'), ('nul à chier', 'fr'),
  -- nl
  ('kanker', 'nl'), ('kankerlijer', 'nl'), ('tyfus', 'nl'), ('hoer', 'nl'), ('slet', 'nl'), ('mongool', 'nl'),
  ('flikker', 'nl'), ('kutwijf', 'nl'), ('dikke koe', 'nl'), ('vetzak', 'nl'), ('rot op', 'nl'),
  ('ga dood', 'nl'), ('sukkel', 'nl'),
  -- lb (to be checked by Eric)
  ('houer', 'lb'), ('fotz', 'lb'), ('dreckssak', 'lb'), ('fetts schwäin', 'lb');

-- The rules. Returns a reason, or null when the message can go straight through.
create function public.screen_text(p_text text)
returns text language sql stable security definer set search_path = ''
as $$
  select case
    when t ~ '[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}' then 'contact'
    when t ~ '(https?://|www\.|\m[a-z0-9-]+\.(com|net|org|ru|xyz|io|info|biz|top|click|link|ly|me|shop|online|site)(/|\M))' then 'link'
    when t ~ '\+?\d[\d ()./-]{7,}\d' and char_length(regexp_replace(t, '\D', '', 'g')) >= 9 then 'contact'
    -- Long runs of one character ("goooo!" up to 20 is cheering, not spam).
    when t ~ '(.)\1{20,}' then 'gibberish'
    when exists (select 1 from public.screening_words w where t ~ ('(^|[^[:alnum:]])' || w.phrase || '($|[^[:alnum:]])')) then 'words'
  end
  from (select lower(coalesce(p_text, '')) as t) x;
$$;
revoke all on function public.screen_text(text) from public, anon, authenticated;

-- Screen on the way in: the message text and the name it is signed with.
create function public.screen_note() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  new.held_reason := coalesce(public.screen_text(new.body), public.screen_text(new.sender_name));
  return new;
end;
$$;
create trigger notes_screen before insert on public.notes
  for each row execute function public.screen_note();

-- The athlete lets a held message through.
create function public.release_note(p_note_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  update public.notes n set held_reason = null
  from public.corners c
  where n.id = p_note_id and c.id = n.corner_id and c.owner_id = (select auth.uid());
  if not found then
    raise exception 'note_not_found' using errcode = 'P0002';
  end if;
end;
$$;
revoke all on function public.release_note(uuid) from public, anon;
grant execute on function public.release_note(uuid) to authenticated;

-- A held message does not make a morning nudge. (On the link it still counts, so the sender
-- learns nothing.)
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
          where n.corner_id = c.id and n.heard_at is null and n.hidden_at is null and n.held_reason is null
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
      where n.corner_id = c.id and n.heard_at is null and n.hidden_at is null and n.held_reason is null
        and (n.session_id is null or ns.day <= s.local_now::date)
    );
$$;
