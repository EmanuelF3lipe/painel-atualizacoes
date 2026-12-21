-- Acesso: só e-mails da tabela autorizados leem; ninguém escreve direto pelo site.
-- Escritas acontecem por funções (RPC) ou pelas rotinas do servidor (service_role).

create function public.autorizado() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.autorizados
    where email = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;
revoke all on function public.autorizado() from public;
grant execute on function public.autorizado() to authenticated;

do $$
declare t text;
begin
  foreach t in array array['autorizados','sistemas','versoes','clientes','instalacoes','marcacoes','sincronizacoes'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format(
      'create policy "autorizados leem" on public.%I for select to authenticated using (public.autorizado())', t);
  end loop;
end $$;
