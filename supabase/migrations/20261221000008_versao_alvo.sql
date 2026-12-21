-- Versão-alvo de cada sistema: quem está nela (ou acima) não está desatualizado, só "atrasado"
-- em relação à mais recente. Quem está abaixo dela está desatualizado.
alter table public.sistemas
  add column versao_alvo text check (versao_alvo ~ '^\d+\.\d+\.\d+\.\d+$');

update public.sistemas set versao_alvo = '6.0.0.27' where nome = 'SCG-WIN';

create function public.definir_alvo(p_sistema_id smallint, p_versao text)
returns public.sistemas
language plpgsql security definer set search_path = public as $$
declare v public.sistemas;
begin
  if not public.autorizado() then
    raise exception 'nao_autorizado' using errcode = '42501';
  end if;
  if p_versao is not null and p_versao !~ '^\d+\.\d+\.\d+\.\d+$' then
    raise exception 'versao_invalida' using errcode = '22023';
  end if;
  update public.sistemas set versao_alvo = p_versao where id = p_sistema_id returning * into v;
  if not found then
    raise exception 'sistema_inexistente' using errcode = 'P0002';
  end if;
  return v;
end;
$$;

revoke all on function public.definir_alvo(smallint, text) from public, anon;
grant execute on function public.definir_alvo(smallint, text) to authenticated;

-- Mudança de alvo aparece na hora para todos.
alter publication supabase_realtime add table public.sistemas;
