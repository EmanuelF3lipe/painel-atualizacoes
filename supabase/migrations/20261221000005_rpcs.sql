-- Escritas feitas pelo site passam por estas funções (contracts/rpc-e-rotinas.md).

create function public.marcar_versao(p_instalacao_id bigint, p_versao text)
returns public.instalacoes
language plpgsql security definer set search_path = public as $$
declare
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_atual public.instalacoes;
begin
  if not public.autorizado() then
    raise exception 'nao_autorizado' using errcode = '42501';
  end if;
  if p_versao is null or p_versao !~ '^\d+\.\d+\.\d+\.\d+$' then
    raise exception 'versao_invalida' using errcode = '22023';
  end if;

  select * into v_atual from public.instalacoes where id = p_instalacao_id for update;
  if not found then
    raise exception 'instalacao_inexistente' using errcode = 'P0002';
  end if;
  if v_atual.versao is not distinct from p_versao then
    return v_atual; -- mesma versão: nada muda, nada vai para o histórico
  end if;

  insert into public.marcacoes (instalacao_id, versao_anterior, versao_nova, autor)
  values (p_instalacao_id, v_atual.versao, p_versao, v_email);

  update public.instalacoes
     set versao = p_versao, marcado_por = v_email, marcado_em = now()
   where id = p_instalacao_id
  returning * into v_atual;

  return v_atual;
end;
$$;

create function public.definir_nuvem(p_cliente_id uuid, p_nuvem boolean)
returns public.clientes
language plpgsql security definer set search_path = public as $$
declare v public.clientes;
begin
  if not public.autorizado() then
    raise exception 'nao_autorizado' using errcode = '42501';
  end if;
  update public.clientes set nuvem_manual = p_nuvem where id = p_cliente_id returning * into v;
  if not found then
    raise exception 'cliente_inexistente' using errcode = 'P0002';
  end if;
  return v;
end;
$$;

revoke all on function public.marcar_versao(bigint, text) from public, anon;
revoke all on function public.definir_nuvem(uuid, boolean) from public, anon;
grant execute on function public.marcar_versao(bigint, text) to authenticated;
grant execute on function public.definir_nuvem(uuid, boolean) to authenticated;
