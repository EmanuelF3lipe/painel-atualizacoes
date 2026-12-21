-- Clientes vêm da "Divisão de clientes por técnico" (PDF do suporte), não mais do Nexus.
-- Hospedagem pode ficar "a definir" (nuvem = null) quando a lista não diz se é Local ou Nuvem.
alter table public.clientes
  alter column nuvem_auto drop not null,
  alter column nuvem_auto drop default,
  add column tecnico    text,
  add column grupo      text,
  add column observacao text;

comment on column public.clientes.id is 'Gerado da chave do cliente na lista (documento + fantasia), estável entre importações.';
comment on column public.clientes.nuvem_auto is 'Tipo da lista: true = CLOUD, false = LOCAL, null = a definir.';
