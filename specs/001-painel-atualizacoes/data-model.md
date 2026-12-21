# Data Model: Painel de Atualizações de Clientes

Banco: Postgres (Supabase), schema `public`. Todas as tabelas com RLS ativa.
`autorizado()` = função SQL `exists(select 1 from autorizados where email = lower(auth.jwt()->>'email'))`.

## autorizados
| Campo | Tipo | Regra |
|---|---|---|
| email | text PK | minúsculo |
| nome | text | exibido como "por quem" |
| criado_em | timestamptz | default now() |

RLS: leitura só se `autorizado()`. Escrita só pelo painel do Supabase (sem política de escrita).

## sistemas
| Campo | Tipo | Regra |
|---|---|---|
| id | smallint identity PK | |
| nome | text unique | nome exibido (ex.: SCG-WIN) |
| pasta_dropbox | text unique | nome da subpasta em `APS/Versões` |
| produto_nexus | text unique | `products.description` no Nexus |
| ativo | bool | default true |

Semeado por migração (SCG-WIN; demais conforme pastas existentes). Mapeamento editável.

## versoes
| Campo | Tipo | Regra |
|---|---|---|
| id | bigint identity PK | |
| sistema_id | FK sistemas | |
| versao | text | `N.N.N.N` |
| partes | int[4] | gerado da versão |
| arquivo | text | nome do arquivo onde foi vista |
| vista_em | timestamptz | primeira vez vista |

Unique (sistema_id, versao). Só a rotina `sync-dropbox` insere. "Mais recente" = maior `partes` do sistema.

## clientes
| Campo | Tipo | Regra |
|---|---|---|
| id | uuid PK | = `companies.id` do Nexus |
| nome | text | `name` |
| fantasia | text | `trade_name` |
| cnpj | text | só dígitos |
| nuvem_auto | bool | tem produto Cloud no Nexus |
| nuvem_manual | bool null | null = automático |
| nuvem | bool gerado | `coalesce(nuvem_manual, nuvem_auto)` |
| oculto | bool | true quando sumiu do Nexus |
| sincronizado_em | timestamptz | |

Escrita: `sync-nexus` (todos os campos menos `nuvem_manual`); usuário só via RPC `definir_nuvem`.

## instalacoes
| Campo | Tipo | Regra |
|---|---|---|
| id | bigint identity PK | |
| cliente_id | FK clientes | |
| sistema_id | FK sistemas | |
| versao | text null | null = "sem informação" |
| partes | int[4] null | |
| marcado_por | text null | e-mail |
| marcado_em | timestamptz null | |
| oculto | bool | produto deixou de constar no Nexus |

Unique (cliente_id, sistema_id). Criada pela `sync-nexus`; versão alterada só via RPC `marcar_versao`.

## marcacoes (histórico)
| Campo | Tipo |
|---|---|
| id | bigint identity PK |
| instalacao_id | FK instalacoes |
| versao_anterior | text null |
| versao_nova | text |
| autor | text (e-mail) |
| criado_em | timestamptz default now() |

Só inserida pela RPC `marcar_versao`. Nunca apagada.

## sincronizacoes
| Campo | Tipo |
|---|---|
| fonte | text PK (`dropbox` \| `nexus`) |
| ultima_ok | timestamptz |
| ultimo_erro | text null |
| ultimo_erro_em | timestamptz null |

## Status (calculado no front-end, `src/lib/status.ts`)
- `versao` null → **sem_informacao**
- sistema sem versões conhecidas → **sem_referencia**
- `partes` ≥ mais recente → **atualizado** (+ aviso `nao_publicada` se > mais recente)
- senão → **desatualizado**, `atras` = nº de versões conhecidas maiores que a instalada; se a instalada for
  menor que a menor conhecida, exibir "anterior a <menor>".

## Tempo real
Publicação `supabase_realtime` inclui `instalacoes`, `clientes`, `versoes`, `sincronizacoes`.
