-- Early-access list for the front door (personal data: an email address and when the
-- person agreed). Nobody can read it through the API; only Eric, via the dashboard or the
-- service role. Visitors add themselves through one function granted to anon.

create table public.early_access (
  email        text primary key check (email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(email) <= 254),
  consented_at timestamptz not null default now(),
  source       text not null default 'front-door' check (length(source) <= 40)
);

alter table public.early_access enable row level security;
-- No policies: anon and authenticated users can neither read nor write the table directly.
revoke all on public.early_access from anon, authenticated;

create or replace function public.join_early_access(p_email text, p_source text default 'front-door')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(trim(p_email));
begin
  if v_email is null or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(v_email) > 254 then
    raise exception 'email_invalid';
  end if;
  insert into public.early_access (email, source)
  values (v_email, left(coalesce(nullif(trim(p_source), ''), 'front-door'), 40))
  on conflict (email) do nothing;  -- signing up twice is fine and reveals nothing
end;
$$;

revoke all on function public.join_early_access(text, text) from public;
grant execute on function public.join_early_access(text, text) to anon, authenticated;
