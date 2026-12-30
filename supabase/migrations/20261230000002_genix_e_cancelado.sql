insert into public.sistemas (nome, pasta_dropbox, marcacao_simples) values ('GENIX', null, true);

-- Cliente que cancelou: sai das contagens do painel, mas nada dele é apagado.
alter table public.clientes add column cancelado boolean not null default false;

create function public.definir_cancelado(p_instalacao_id bigint, p_valor boolean)
returns public.clientes
language plpgsql security definer set search_path = public as $$
declare
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  v public.clientes;
begin
  if not public.autorizado() then
    raise exception 'nao_autorizado' using errcode = '42501';
  end if;
  if p_valor is null then
    raise exception 'valor_invalido' using errcode = '22023';
  end if;
  select c.* into v from public.clientes c
    join public.instalacoes i on i.cliente_id = c.id
   where i.id = p_instalacao_id for update of c;
  if not found then
    raise exception 'instalacao_inexistente' using errcode = 'P0002';
  end if;
  if v.cancelado = p_valor then
    return v;
  end if;
  insert into public.marcacoes (instalacao_id, evento, autor)
  values (p_instalacao_id, case when p_valor then 'Cliente cancelou' else 'Cancelamento desfeito' end, v_email);
  update public.clientes set cancelado = p_valor where id = v.id returning * into v;
  return v;
end;
$$;
revoke all on function public.definir_cancelado(bigint, boolean) from public, anon;
grant execute on function public.definir_cancelado(bigint, boolean) to authenticated;
