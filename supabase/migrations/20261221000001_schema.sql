-- Estrutura do Painel de Atualizações (ver specs/001-painel-atualizacoes/data-model.md)

create table public.autorizados (
  email      text primary key check (email = lower(email)),
  nome       text not null,
  criado_em  timestamptz not null default now()
);

create table public.sistemas (
  id             smallint generated always as identity primary key,
  nome           text not null unique,
  pasta_dropbox  text not null unique,
  produto_nexus  text not null unique,
  ativo          boolean not null default true
);

create table public.versoes (
  id          bigint generated always as identity primary key,
  sistema_id  smallint not null references public.sistemas (id),
  versao      text not null check (versao ~ '^\d+\.\d+\.\d+\.\d+$'),
  partes      int[] generated always as (string_to_array(versao, '.')::int[]) stored,
  arquivo     text not null,
  vista_em    timestamptz not null default now(),
  unique (sistema_id, versao)
);

create table public.clientes (
  id               uuid primary key, -- = companies.id no Nexus
  nome             text not null,
  fantasia         text,
  cnpj             text check (cnpj ~ '^\d*$'),
  nuvem_auto       boolean not null default false,
  nuvem_manual     boolean,
  nuvem            boolean generated always as (coalesce(nuvem_manual, nuvem_auto)) stored,
  oculto           boolean not null default false,
  sincronizado_em  timestamptz not null default now()
);

create table public.instalacoes (
  id           bigint generated always as identity primary key,
  cliente_id   uuid not null references public.clientes (id),
  sistema_id   smallint not null references public.sistemas (id),
  versao       text check (versao ~ '^\d+\.\d+\.\d+\.\d+$'), -- null = sem informação
  partes       int[] generated always as (string_to_array(versao, '.')::int[]) stored,
  marcado_por  text,
  marcado_em   timestamptz,
  oculto       boolean not null default false,
  unique (cliente_id, sistema_id)
);

create table public.marcacoes (
  id               bigint generated always as identity primary key,
  instalacao_id    bigint not null references public.instalacoes (id),
  versao_anterior  text,
  versao_nova      text not null,
  autor            text not null,
  criado_em        timestamptz not null default now()
);
create index on public.marcacoes (instalacao_id, criado_em desc);

create table public.sincronizacoes (
  fonte           text primary key check (fonte in ('dropbox', 'nexus')),
  ultima_ok       timestamptz,
  ultimo_erro     text,
  ultimo_erro_em  timestamptz
);
