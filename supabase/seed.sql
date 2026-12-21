-- DADOS DE EXEMPLO — só para desenvolvimento local. Nada aqui é cliente real.
insert into public.autorizados (email, nome) values ('suporte@aps.teste', 'Suporte Teste')
  on conflict do nothing;

insert into public.sistemas (nome, pasta_dropbox, produto_nexus) values ('SGNFE', 'SGNFE', 'SGNFE')
  on conflict do nothing;

insert into public.versoes (sistema_id, versao, arquivo, vista_em)
select s.id, v.versao, v.versao || '.7z', now() - (v.dias || ' days')::interval
from public.sistemas s
join (values
  ('SCG-WIN', '6.0.0.25', 40), ('SCG-WIN', '6.0.0.26', 25), ('SCG-WIN', '6.0.0.27', 3), ('SCG-WIN', '6.0.0.29', 0),
  ('SGNFE', '3.2.0.10', 30), ('SGNFE', '3.2.0.11', 5)
) as v(sistema, versao, dias) on v.sistema = s.nome
on conflict do nothing;

insert into public.clientes (id, nome, fantasia, cnpj, nuvem_auto)
select
  ('00000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid,
  'Cliente Exemplo ' || lpad(n::text, 4, '0') || ' Ltda',
  'Exemplo ' || n,
  lpad((10000000000000 + n * 7919)::text, 14, '0'),
  n % 5 = 0
from generate_series(1, 2000) as n
on conflict do nothing;

-- Todos com SCG-WIN; um terço também com SGNFE.
insert into public.instalacoes (cliente_id, sistema_id)
select c.id, s.id from public.clientes c, public.sistemas s
where s.nome = 'SCG-WIN' or (s.nome = 'SGNFE' and right(c.id::text, 4)::int % 3 = 0)
on conflict do nothing;

-- Marca uma parte com versões variadas; o resto fica "sem informação".
update public.instalacoes i set
  versao = case (i.id % 6)
    when 0 then '6.0.0.29' when 1 then '6.0.0.27' when 2 then '6.0.0.25' when 3 then '6.0.0.29' else null end,
  marcado_por = 'suporte@aps.teste',
  marcado_em = now() - ((i.id % 30) || ' days')::interval
from public.sistemas s
where s.id = i.sistema_id and s.nome = 'SCG-WIN' and i.id % 6 < 4;

update public.instalacoes i set versao = case when i.id % 2 = 0 then '3.2.0.11' else '3.2.0.10' end,
  marcado_por = 'suporte@aps.teste', marcado_em = now()
from public.sistemas s where s.id = i.sistema_id and s.nome = 'SGNFE';

insert into public.sincronizacoes (fonte, ultima_ok) values ('dropbox', now()), ('nexus', now() - interval '6 hours')
  on conflict do nothing;
