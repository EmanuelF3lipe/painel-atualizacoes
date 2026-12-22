-- Leitura do Dropbox a cada 5 minutos: pg_cron chama a Edge Function sync-dropbox via pg_net.
-- O segredo da chamada é gerado aqui e fica só no cofre (Vault). No Postgres de teste (PGlite) essas
-- extensões não existem, e o agendamento é pulado.

create function public.conferir_segredo_cron(p_segredo text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  return exists (select 1 from vault.decrypted_secrets where name = 'cron_secret' and decrypted_secret = p_segredo);
end;
$$;

create function public.chamar_sync_dropbox() returns bigint
language plpgsql security definer set search_path = '' as $$
begin
  return net.http_post(
    url := 'https://sbooifvhbawxflzdlhpb.supabase.co/functions/v1/sync-dropbox',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret',
      (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000);
end;
$$;

revoke all on function public.conferir_segredo_cron(text) from public, anon, authenticated;
revoke all on function public.chamar_sync_dropbox() from public, anon, authenticated;
grant execute on function public.conferir_segredo_cron(text) to service_role;

do $$
begin
  if not exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    return;
  end if;
  create extension if not exists pg_cron;
  create extension if not exists pg_net;
  if not exists (select 1 from vault.secrets where name = 'cron_secret') then
    perform vault.create_secret(gen_random_uuid()::text || gen_random_uuid()::text, 'cron_secret');
  end if;
  perform cron.schedule('sync-dropbox', '*/5 * * * *', 'select public.chamar_sync_dropbox()');
end;
$$;
