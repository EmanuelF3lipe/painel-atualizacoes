-- Fora do SCG-WIN não se escolhe versão: só "Atualizado" ou "Migrar pra Zenthor".
alter table public.sistemas add column marcacao_simples boolean not null default false;
update public.sistemas set marcacao_simples = true where nome <> 'SCG-WIN';

-- Só para sistema sem versão conhecida (CUMMINS); nos outros, "Atualizado" guarda a última versão.
alter table public.instalacoes add column atualizado boolean not null default false;

-- Qualquer outra mudança de versão, sistema ou Zenthor derruba o "atualizado" sem versão.
create function public.limpar_atualizado() returns trigger
language plpgsql set search_path = public as $$
begin
  if old.atualizado and new.atualizado
     and (new.versao, new.sistema_id, new.migrar_zenthor) is distinct from (old.versao, old.sistema_id, old.migrar_zenthor) then
    new.atualizado := false;
  end if;
  return new;
end;
$$;
create trigger limpar_atualizado before update on public.instalacoes
  for each row execute function public.limpar_atualizado();

create function public.marcar_situacao(p_instalacao_id bigint, p_situacao text)
returns public.instalacoes
language plpgsql security definer set search_path = public as $$
declare
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_atual public.instalacoes;
  v_versao text;
  v_sem_versao boolean := false;
begin
  if not public.autorizado() then
    raise exception 'nao_autorizado' using errcode = '42501';
  end if;
  if p_situacao is null or p_situacao not in ('atualizado', 'sem_informacao') then
    raise exception 'situacao_invalida' using errcode = '22023';
  end if;
  select * into v_atual from public.instalacoes where id = p_instalacao_id for update;
  if not found then
    raise exception 'instalacao_inexistente' using errcode = 'P0002';
  end if;
  if not (select marcacao_simples from public.sistemas where id = v_atual.sistema_id) then
    raise exception 'sistema_exige_versao' using errcode = '22023';
  end if;
  if p_situacao = 'atualizado' then
    select versao into v_versao from public.versoes where sistema_id = v_atual.sistema_id order by partes desc limit 1;
    v_sem_versao := v_versao is null;
  end if;
  if v_atual.versao is not distinct from v_versao and v_atual.atualizado = v_sem_versao and not v_atual.migrar_zenthor then
    return v_atual;
  end if;
  insert into public.marcacoes (instalacao_id, versao_anterior, versao_nova, evento, autor)
  values (p_instalacao_id, v_atual.versao, v_versao,
    case when p_situacao = 'sem_informacao' then 'Marcação desfeita'
         else 'Atualizado' || coalesce(' (' || v_versao || ')', '') end, v_email);
  update public.instalacoes
     set versao = v_versao, atualizado = v_sem_versao, migrar_zenthor = false,
         marcado_por = case when p_situacao = 'atualizado' then v_email end,
         marcado_em = case when p_situacao = 'atualizado' then now() end
   where id = p_instalacao_id
  returning * into v_atual;
  return v_atual;
end;
$$;
revoke all on function public.marcar_situacao(bigint, text) from public, anon;
grant execute on function public.marcar_situacao(bigint, text) to authenticated;
