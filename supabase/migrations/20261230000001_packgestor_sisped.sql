-- Packgestor e SISPED. Cada sistema passa a ter o texto dos seus dois botões.
-- "migra_zenthor" e "migrar_zenthor" valem agora para qualquer migração (Zenthor, Pack 2...).
alter table public.sistemas
  add column rotulo_migrar text,
  add column rotulo_atualizado text not null default 'Atualizado';

update public.sistemas set rotulo_migrar = 'Migrar pra Zenthor' where migra_zenthor;

insert into public.sistemas (nome, pasta_dropbox, marcacao_simples, migra_zenthor, rotulo_migrar, rotulo_atualizado) values
  ('PACKGESTOR', null, true, true, 'Migrar pro Pack 2', 'Migrado pro Pack 2'),
  ('SISPED', null, true, true, 'Migrar', 'Atualizado');

alter table public.sistemas add constraint migracao_com_rotulo check (migra_zenthor = (rotulo_migrar is not null));

create or replace function public.marcar_zenthor(p_instalacao_id bigint)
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
  values (p_instalacao_id, v_atual.versao, (select rotulo_migrar from public.sistemas where id = v_atual.sistema_id), v_email);
  update public.instalacoes
     set migrar_zenthor = true, marcado_por = v_email, marcado_em = now()
   where id = p_instalacao_id
  returning * into v_atual;
  return v_atual;
end;
$$;

create or replace function public.marcar_situacao(p_instalacao_id bigint, p_situacao text)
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
         else (select rotulo_atualizado from public.sistemas where id = v_atual.sistema_id) || coalesce(' (' || v_versao || ')', '') end, v_email);
  update public.instalacoes
     set versao = v_versao, atualizado = v_sem_versao, migrar_zenthor = false,
         marcado_por = case when p_situacao = 'atualizado' then v_email end,
         marcado_em = case when p_situacao = 'atualizado' then now() end
   where id = p_instalacao_id
  returning * into v_atual;
  return v_atual;
end;
$$;
