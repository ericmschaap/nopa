-- 015-training-schedule-import: bring in a plan from a calendar in one go.

-- Replaces the plan from p_from up to the finish day (at most two years) with the sessions
-- given: [{"day": "2026-12-06", "kind": "long", "minutes": 110}, ...]. Days that stay keep
-- their session (and the messages left for it); days that drop out are taken off, and their
-- messages become "any time". Sessions outside the range are ignored. An empty list, or one
-- with nothing in range, changes nothing. Returns how many sessions were saved.
create or replace function public.import_plan(p_corner_id uuid, p_sessions jsonb, p_from date)
returns integer language plpgsql security definer set search_path = ''
as $$
declare
  v_finish date;
  v_until date;
  v_rows jsonb;
  v_count integer;
begin
  perform public.assert_corner_owner(p_corner_id);
  if jsonb_typeof(p_sessions) <> 'array' or jsonb_array_length(p_sessions) > 1000 then
    raise exception 'sessions_must_be_a_list' using errcode = '22023';
  end if;
  select c.finish_date into v_finish from public.corners c where c.id = p_corner_id;
  v_until := least(v_finish, p_from + 730);

  select coalesce(jsonb_agg(e), '[]'::jsonb) into v_rows
  from jsonb_array_elements(p_sessions) e
  where (e ->> 'day')::date between p_from and v_until;
  v_count := jsonb_array_length(v_rows);
  if v_count = 0 then
    raise exception 'nothing_to_import' using errcode = '22023';
  end if;

  delete from public.sessions s
  where s.corner_id = p_corner_id and s.day >= p_from
    and not exists (select 1 from jsonb_array_elements(v_rows) e where (e ->> 'day')::date = s.day);

  -- distinct on: one session per day even if the list repeats a day (the last one wins).
  insert into public.sessions (corner_id, day, kind, minutes)
  select distinct on (x.day) p_corner_id, x.day, x.kind, x.minutes
  from (
    select (e ->> 'day')::date as day, e ->> 'kind' as kind, (e ->> 'minutes')::integer as minutes, ord
    from jsonb_array_elements(v_rows) with ordinality as t(e, ord)
  ) x
  order by x.day, x.ord desc
  on conflict (corner_id, day) do update set kind = excluded.kind, minutes = excluded.minutes;

  return (select count(*)::integer from public.sessions s where s.corner_id = p_corner_id and s.day between p_from and v_until);
end;
$$;

revoke all on function public.import_plan(uuid, jsonb, date) from public, anon;
grant execute on function public.import_plan(uuid, jsonb, date) to authenticated;
