-- 012-on-request-messages: the morning-message keys live in Vault, made by nopa-cron itself on
-- its first run, so no private key ever passes through a person or a file.

-- The public half, for the athlete app to subscribe with. Null until nopa-cron has run once.
create function public.vapid_public_key()
returns text language sql stable security definer set search_path = ''
as $$ select s.decrypted_secret from vault.decrypted_secrets s where s.name = 'nopa_vapid_public'; $$;
revoke all on function public.vapid_public_key() from public;
grant execute on function public.vapid_public_key() to anon, authenticated;

-- nopa-cron stores the pair it generated. The first pair stays: later calls change nothing.
create function public.nopa_save_vapid(p_public text, p_private text)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if exists (select 1 from vault.secrets s where s.name = 'nopa_vapid_public') then return; end if;
  perform vault.create_secret(p_public, 'nopa_vapid_public');
  perform vault.create_secret(p_private, 'nopa_vapid_private');
end;
$$;
revoke all on function public.nopa_save_vapid(text, text) from public, anon, authenticated;
grant execute on function public.nopa_save_vapid(text, text) to service_role;
