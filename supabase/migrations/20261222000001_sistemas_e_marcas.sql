-- Novos sistemas, "migrar pra Zenthor" e marcas de política fiscal e DANFE novo.
alter table public.sistemas
  alter column pasta_dropbox drop not null, -- sem pasta: versão só à mão
  alter column produto_nexus drop not null,
  add column migra_zenthor boolean not null default false;

insert into public.sistemas (nome, pasta_dropbox, migra_zenthor) values
  ('CUMMINS', null, false),
  ('CORPORE', 'Corpore', true),
  ('OPTIMUS', 'Optimus', true),
  ('OFICINA-WIN', 'OficinaWin', true);

alter table public.instalacoes
  add column migrar_zenthor  boolean not null default false,
  add column politica_fiscal boolean not null default false,
  add column danfe_novo      boolean not null default false;

-- O histórico passa a guardar também o que não é versão (troca de sistema, marcas).
alter table public.marcacoes
  alter column versao_nova drop not null,
  add column evento text,
  add constraint marcacao_com_conteudo check (versao_nova is not null or evento is not null);

create or replace function public.marcar_versao(p_instalacao_id bigint, p_versao text)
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
  if v_atual.versao is not distinct from p_versao and not v_atual.migrar_zenthor then
    return v_atual; -- nada muda, nada vai para o histórico
  end if;
  insert into public.marcacoes (instalacao_id, versao_anterior, versao_nova, autor)
  values (p_instalacao_id, v_atual.versao, p_versao, v_email);
  update public.instalacoes
     set versao = p_versao, migrar_zenthor = false, marcado_por = v_email, marcado_em = now()
   where id = p_instalacao_id
  returning * into v_atual;
  return v_atual;
end;
$$;

create function public.marcar_zenthor(p_instalacao_id bigint)
returns public.instalacoes
language plpgsql security definer set search_path = public as $$
declare
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_atual public.instalacoes;
begin
  if not public.autorizado() then
    raise exception 'nao_autorizado' using errcode = '42501';
  end if;
  select * into v_atual from public.instalacoes where id = p_instalacao_id for update;
  if not found then
    raise exception 'instalacao_inexistente' using errcode = 'P0002';
  end if;
  if not (select migra_zenthor from public.sistemas where id = v_atual.sistema_id) then
    raise exception 'sistema_sem_zenthor' using errcode = '22023';
  end if;
  if v_atual.migrar_zenthor then
    return v_atual;
  end if;
  insert into public.marcacoes (instalacao_id, versao_anterior, evento, autor)
  values (p_instalacao_id, v_atual.versao, 'Migrar pra Zenthor', v_email);
  update public.instalacoes
     set migrar_zenthor = true, marcado_por = v_email, marcado_em = now()
   where id = p_instalacao_id
  returning * into v_atual;
  return v_atual;
end;
$$;

-- Troca o sistema do cliente. A versão é do sistema antigo, então volta para "sem informação".
create function public.definir_sistema(p_instalacao_id bigint, p_sistema_id smallint)
returns public.instalacoes
language plpgsql security definer set search_path = public as $$
declare
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_atual public.instalacoes;
  v_novo text;
begin
  if not public.autorizado() then
    raise exception 'nao_autorizado' using errcode = '42501';
  end if;
  select nome into v_novo from public.sistemas where id = p_sistema_id and ativo;
  if not found then
    raise exception 'sistema_inexistente' using errcode = 'P0002';
  end if;
  select * into v_atual from public.instalacoes where id = p_instalacao_id for update;
  if not found then
    raise exception 'instalacao_inexistente' using errcode = 'P0002';
  end if;
  if v_atual.sistema_id = p_sistema_id then
    return v_atual;
  end if;
  if exists (select 1 from public.instalacoes where cliente_id = v_atual.cliente_id and sistema_id = p_sistema_id) then
    raise exception 'sistema_repetido' using errcode = '23505';
  end if;
  insert into public.marcacoes (instalacao_id, versao_anterior, evento, autor)
  values (p_instalacao_id, v_atual.versao,
    'Sistema: ' || (select nome from public.sistemas where id = v_atual.sistema_id) || ' para ' || v_novo, v_email);
  update public.instalacoes
     set sistema_id = p_sistema_id, versao = null, migrar_zenthor = false, marcado_por = null, marcado_em = null
   where id = p_instalacao_id
  returning * into v_atual;
  return v_atual;
end;
$$;

create function public.definir_marca(p_instalacao_id bigint, p_marca text, p_valor boolean)
returns public.instalacoes
language plpgsql security definer set search_path = public as $$
declare
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_atual public.instalacoes;
  v_antes boolean;
begin
  if not public.autorizado() then
    raise exception 'nao_autorizado' using errcode = '42501';
  end if;
  if p_valor is null or p_marca is null or p_marca not in ('politica_fiscal', 'danfe_novo') then
    raise exception 'marca_invalida' using errcode = '22023';
  end if;
  select * into v_atual from public.instalacoes where id = p_instalacao_id for update;
  if not found then
    raise exception 'instalacao_inexistente' using errcode = 'P0002';
  end if;
  v_antes := case p_marca when 'politica_fiscal' then v_atual.politica_fiscal else v_atual.danfe_novo end;
  if v_antes = p_valor then
    return v_atual;
  end if;
  insert into public.marcacoes (instalacao_id, evento, autor)
  values (p_instalacao_id,
    case p_marca when 'politica_fiscal' then 'Política fiscal' else 'DANFE novo' end
      || case when p_valor then ': feito' else ': desmarcado' end, v_email);
  update public.instalacoes
     set politica_fiscal = case when p_marca = 'politica_fiscal' then p_valor else politica_fiscal end,
         danfe_novo      = case when p_marca = 'danfe_novo' then p_valor else danfe_novo end
   where id = p_instalacao_id
  returning * into v_atual;
  return v_atual;
end;
$$;

revoke all on function public.marcar_zenthor(bigint) from public, anon;
revoke all on function public.definir_sistema(bigint, smallint) from public, anon;
revoke all on function public.definir_marca(bigint, text, boolean) from public, anon;
grant execute on function public.marcar_zenthor(bigint) to authenticated;
grant execute on function public.definir_sistema(bigint, smallint) to authenticated;
grant execute on function public.definir_marca(bigint, text, boolean) to authenticated;
