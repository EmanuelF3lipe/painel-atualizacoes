-- Técnico responsável escolhido no painel; a reimportação da lista respeita a escolha.
alter table public.clientes add column tecnico_manual boolean not null default false;

create function public.definir_tecnico(p_instalacao_id bigint, p_tecnico text)
returns public.clientes
language plpgsql security definer set search_path = public as $$
declare
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  v public.clientes;
  v_novo text := nullif(trim(regexp_replace(coalesce(p_tecnico, ''), '\s+', ' ', 'g')), '');
begin
  if not public.autorizado() then
    raise exception 'nao_autorizado' using errcode = '42501';
  end if;
  if length(v_novo) > 60 then
    raise exception 'tecnico_invalido' using errcode = '22023';
  end if;
  select c.* into v from public.clientes c
    join public.instalacoes i on i.cliente_id = c.id
   where i.id = p_instalacao_id for update of c;
  if not found then
    raise exception 'instalacao_inexistente' using errcode = 'P0002';
  end if;
  -- "gustavo" vira o "Gustavo" que já existe, para não duplicar na lista.
  v_novo := coalesce((select tecnico from public.clientes where lower(tecnico) = lower(v_novo) limit 1), v_novo);
  if v.tecnico is not distinct from v_novo then
    return v;
  end if;
  insert into public.marcacoes (instalacao_id, evento, autor)
  values (p_instalacao_id, 'Técnico: ' || coalesce(v.tecnico, 'sem técnico') || ' para ' || coalesce(v_novo, 'sem técnico'), v_email);
  update public.clientes set tecnico = v_novo, tecnico_manual = true where id = v.id returning * into v;
  return v;
end;
$$;
revoke all on function public.definir_tecnico(bigint, text) from public, anon;
grant execute on function public.definir_tecnico(bigint, text) to authenticated;
