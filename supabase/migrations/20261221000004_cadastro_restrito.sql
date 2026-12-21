-- Gancho "Before User Created" do Supabase Auth: só e-mails da tabela autorizados criam conta.
-- Assim o login por link funciona sem convite, e liberar alguém = inserir em autorizados.

create function public.antes_de_criar_usuario(event jsonb) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if exists (select 1 from public.autorizados where email = lower(event -> 'user' ->> 'email')) then
    return '{}'::jsonb;
  end if;
  return jsonb_build_object('error', jsonb_build_object(
    'http_code', 403,
    'message', 'Este e-mail não tem acesso ao painel. Peça a liberação ao responsável.'));
end;
$$;

revoke all on function public.antes_de_criar_usuario(jsonb) from public, anon, authenticated;
grant execute on function public.antes_de_criar_usuario(jsonb) to supabase_auth_admin;
