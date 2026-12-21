# Implementation Plan: Painel de Atualizações de Clientes

**Branch**: `001-painel-atualizacoes` | **Date**: 2026-12-21 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/001-painel-atualizacoes/spec.md`

## Summary

Site estático no GitHub Pages que lista os clientes da APS (vindos do Nexus) com a versão instalada de cada
sistema (marcada à mão) comparada à versão mais recente (lida do Dropbox), separados em Local/Nuvem, atualizado
ao vivo para todos os usuários. Supabase fornece banco com RLS, login por link mágico, tempo real e as rotinas
agendadas (Edge Functions + pg_cron) que leem Dropbox e Nexus. Detalhes em [research.md](research.md).

## Technical Context

**Language/Version**: TypeScript 5 (front-end e Edge Functions em Deno 2); SQL (Postgres 15+)

**Primary Dependencies**: Vite, @supabase/supabase-js v2; Supabase CLI; Vitest

**Storage**: Supabase Postgres (ver [data-model.md](data-model.md))

**Testing**: Vitest (lógica pura e mapeamentos com fixtures), pgTAP via `supabase test db` (RLS e RPCs)

**Target Platform**: navegadores atuais em desktop (Chrome/Edge); celular funcional

**Project Type**: web app estático + backend gerenciado (BaaS)

**Performance Goals**: abrir com ~2.000 linhas em < 3 s; marcação visível na outra unidade em < 5 s

**Constraints**: plano gratuito do Supabase e do GitHub Pages; repositório público sem segredos; interface em pt-BR

**Scale/Scope**: ~2.000 clientes, ~3.000 instalações, ~10 sistemas, ~20 usuários

## Constitution Check

| Princípio | Como o plano atende | OK |
|---|---|---|
| I. Dados nunca abertos | RLS em todas as tabelas com `autorizado()`; cadastro público desligado; segredos só no Supabase | ✅ |
| II. Custo zero | GitHub Pages + Supabase gratuito; sem servidor próprio | ✅ |
| III. Fonte única + humano decide | Nexus → clientes; Dropbox → versões; RPC → marcação; `nuvem_manual` prevalece; sync só oculta | ✅ |
| IV. Testes primeiro | Funções puras em `src/lib` com Vitest antes da implementação; fixtures para Nexus/Dropbox; pgTAP para RLS | ✅ |
| V. Simples para o suporte | Uma tela, marcação em ≤ 3 cliques, tempo real, data da última sincronização visível | ✅ |

Reavaliado após a Fase 1 (data model e contratos): sem violações.

## Project Structure

### Documentation (this feature)

```text
specs/001-painel-atualizacoes/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/rpc-e-rotinas.md
└── tasks.md            # /speckit-tasks
```

### Source Code (repository root)

```text
index.html
src/
├── main.ts              # inicialização, roteia login × painel
├── supabase.ts          # cliente (URL + chave pública via variáveis VITE_)
├── lib/                 # lógica pura (compartilhada com as Edge Functions)
│   ├── versao.ts        # extrairVersao, compararVersoes
│   ├── status.ts        # calcularStatus
│   └── nexus.ts         # mapearNexus
├── ui/
│   ├── login.ts
│   ├── painel.ts        # totais, filtros, busca, tabela
│   ├── marcar.ts        # diálogo de marcação e Local/Nuvem
│   └── tempo-real.ts    # assinaturas Realtime
└── styles.css
tests/
├── lib/                 # Vitest
└── fixtures/            # respostas gravadas do Dropbox e do Nexus
supabase/
├── config.toml
├── migrations/          # tabelas, RLS, RPCs, realtime, cron
├── seed.sql             # sistemas iniciais
├── tests/               # pgTAP (RLS, RPCs)
└── functions/
    ├── sync-dropbox/index.ts
    └── sync-nexus/index.ts
.github/workflows/
└── pages.yml            # build + deploy no GitHub Pages
```

**Structure Decision**: projeto único. `src/lib` não depende de DOM nem de Supabase, então as Edge Functions
importam os mesmos arquivos (Deno aceita imports relativos `.ts`), mantendo uma regra só para extração e
comparação de versões.

## Fases de entrega (ordem sugerida para as tarefas)

1. **Base**: Vite + TS, Vitest, Supabase CLI local, migração com tabelas/RLS/RPCs, seed de sistemas.
2. **Lógica pura (TDD)**: `versao.ts`, `status.ts`, `nexus.ts`.
3. **Painel (US1 + US5)**: login por link mágico, tabela, totais, filtros (sistema, status, Local/Nuvem), busca.
4. **Marcação + tempo real (US2, FR-015)**: diálogo, RPCs, assinaturas Realtime.
5. **Dropbox (US3)**: `sync-dropbox` + cron.
6. **Nexus (US4)**: `sync-nexus` + cron + proteção contra sumiço em massa.
7. **Publicação**: GitHub Pages, configuração de URLs de retorno do login, segredos, convites.

## Riscos e mitigação

| Risco | Mitigação |
|---|---|
| Usuário dedicado do Nexus sem visibilidade total → painel incompleto | Proteção de 50% no `sync-nexus`; totais visíveis na tela para conferência |
| Cadastro de produtos incompleto no Nexus | Relatório "clientes sem sistema acompanhado" no log da sync; correção feita no Nexus |
| Pasta do Dropbox em espaço de equipe | `Dropbox-API-Path-Root`; plano B por link compartilhado |
| Projeto Supabase pausado por inatividade | Rotinas a cada 15 min geram atividade; e-mail de aviso do Supabase |
| Nexus mudar a estrutura das tabelas | Falha registrada em `sincronizacoes` e exibida na tela; dados anteriores preservados |

## Complexity Tracking

Sem violações a justificar.
