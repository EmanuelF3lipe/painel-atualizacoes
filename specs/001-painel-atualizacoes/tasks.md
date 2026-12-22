# Tasks: Painel de Atualizações de Clientes

**Input**: Design documents from `/specs/001-painel-atualizacoes/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/rpc-e-rotinas.md, quickstart.md

**Tests**: obrigatórios para lógica pura e acesso (constituição, princípio IV) — escrever antes e ver falhar.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: pode rodar em paralelo (arquivos diferentes, sem dependência pendente)
- **[Story]**: US1…US5 conforme spec.md

## Path Conventions

Projeto único na raiz: `src/`, `tests/`, `supabase/`, `.github/` (ver plan.md → Project Structure).

---

## Phase 1: Setup (Shared Infrastructure)

- [x] T001 Criar projeto Vite + TypeScript (vanilla) com `package.json`, `tsconfig.json`, `vite.config.ts` (base `./` para GitHub Pages) e `index.html`
- [x] T002 [P] Configurar Vitest em `vite.config.ts` e script `npm test` em `package.json`
- [x] T003 [P] Criar `.gitignore` (node_modules, dist, .env*, supabase/.temp, graphify-out) e `.env.example` com `VITE_SUPABASE_URL`/`VITE_SUPABASE_ANON_KEY`
- [x] T004 Inicializar Supabase CLI (`supabase init`) gerando `supabase/config.toml`; desligar cadastro público (`enable_signup = false`) e ativar login por e-mail sem senha

---

## Phase 2: Foundational (Blocking Prerequisites)

**⚠️ Nenhuma história começa antes desta fase.**

### Testes primeiro

- [x] T005 [P] Testes de `extrairVersao` e `compararVersoes` em `tests/lib/versao.test.ts` (nomes do print: `6.0.0.29.7z`, `ScgWin_6.0.0.27.7z`, `AtualizadorScgWin_6.0.0.27.7z`; sem número → null; não-.7z → null; `6.0.0.100` > `6.0.0.99`)
- [x] T006 [P] Testes de RLS em `tests/db/rls.test.ts` (Vitest + PGlite com papéis do Supabase simulados, sem Docker; substitui pgTAP): anônimo não lê nenhuma tabela; autenticado fora de `autorizados` não lê; autorizado lê tudo e não escreve direto em `instalacoes`, `clientes`, `versoes`

### Implementação

- [x] T007 Implementar `src/lib/versao.ts` (`extrairVersao`, `compararVersoes`, `partesDe`) até T005 passar
- [x] T008 Migração `supabase/migrations/0001_schema.sql`: tabelas conforme data-model.md — `autorizados.email` (PK, minúsculo), `sistemas.nome`/`pasta_dropbox`/`produto_nexus` (unique), `versoes.versao` (`N.N.N.N`, check regex) com unique (`versoes.sistema_id`, `versoes.versao`) e `versoes.partes` int[4], `clientes.nuvem` gerado de `clientes.nuvem_manual`/`clientes.nuvem_auto`, `instalacoes` unique (`instalacoes.cliente_id`, `instalacoes.sistema_id`) com `instalacoes.versao` nulo = sem informação, `marcacoes`, `sincronizacoes.fonte` (`dropbox`|`nexus`)
- [x] T009 Migração `supabase/migrations/0002_rls.sql`: função `autorizado()` e políticas só-leitura por `autorizado()` em todas as tabelas, até T006 passar
- [x] T010 [P] Seed `supabase/seed.sql`: sistema SCG-WIN (`pasta_dropbox` = `SCG-WIN`, `produto_nexus` = `SCG-WIN`) e demais sistemas com pasta em `APS/Versões`; e-mail de teste em `autorizados` (só local)
- [x] T011 [P] Cliente Supabase em `src/supabase.ts` lendo `import.meta.env.VITE_SUPABASE_URL`/`VITE_SUPABASE_ANON_KEY`

**Checkpoint**: `supabase db reset`, `npm test` e `supabase test db` passam.

---

## Phase 3: User Story 5 - Só pessoas autorizadas entram (Priority: P1)

**Goal**: login por link mágico; sem login ou fora da lista, nenhum dado.
**Independent Test**: quickstart cenários 1, 2 e 3 (parte de entrada).

- [x] T012 [US5] Tela de entrada em `src/ui/login.ts` (campo e-mail, "enviar link", mensagens em pt-BR; `shouldCreateUser: false`)
- [x] T013 [US5] Roteamento sessão × login em `src/main.ts`, incluindo retorno do link (`detectSessionInUrl`) e botão "sair"
- [x] T014 [US5] Mensagem "acesso não liberado" em `src/ui/login.ts` quando o usuário autenticado não está em `autorizados` (consulta retorna vazio em `autorizados`)

**Checkpoint**: cenários 1–2 do quickstart OK.

---

## Phase 4: User Story 1 - Ver quem está e quem não está atualizado (Priority: P1) 🎯 MVP

**Goal**: tabela com status, totais, filtros (sistema, status, Local/Nuvem) e busca.
**Independent Test**: quickstart cenário 3, com dados de seed.

### Testes primeiro

- [x] T015 [P] [US1] Testes de `calcularStatus` em `tests/lib/status.test.ts`: `instalacoes.versao` nulo → sem_informacao; sistema sem versões → sem_referencia; igual → atualizado; maior → atualizado + `naoPublicada`; menor → desatualizado com `atras`; menor que a menor conhecida → `anteriorA`

### Implementação

- [x] T016 [US1] Implementar `src/lib/status.ts` até T015 passar
- [x] T017 [US1] Carga inicial em `src/ui/painel.ts`: buscar `instalacoes` (não ocultas) com `clientes`, `sistemas`, todas as `versoes` e `sincronizacoes`, em páginas de 1000
- [x] T018 [US1] Totais (atualizados / desatualizados / sem informação; Local / Nuvem) e filtros sistema, status, Local/Nuvem em `src/ui/painel.ts`
- [x] T019 [US1] Busca por nome, fantasia ou CNPJ (com ou sem máscara) em `src/ui/painel.ts`
- [x] T020 [P] [US1] Estilos em `src/styles.css`: cores verde/vermelho/cinza com texto (não só cor), tabela legível com ~3.000 linhas, cabeçalho fixo
- [x] T021 [US1] Rodapé com "Dropbox verificado em … / Nexus sincronizado em …" e erro mais recente de `sincronizacoes.ultimo_erro` em `src/ui/painel.ts`

**Checkpoint**: MVP navegável com dados de seed.

---

## Phase 5: User Story 2 - Marcar e todos verem na hora (Priority: P1)

**Goal**: marcação em ≤ 3 cliques, histórico, tempo real; troca manual Local/Nuvem (FR-015).
**Independent Test**: quickstart cenários 5, 6 e 9 (parte manual).

### Testes primeiro

- [x] T022 [P] [US2] Testes em `tests/db/rpc.test.ts` (Vitest + PGlite): `marcar_versao` recusa não autorizado (42501) e versão fora de `N.N.N.N` (22023), grava `instalacoes.marcado_por`/`instalacoes.marcado_em`, insere `marcacoes` e não duplica para a mesma versão; `definir_nuvem` grava `clientes.nuvem_manual` e `null` volta a automático

### Implementação

- [x] T023 [US2] Migração `supabase/migrations/0003_rpcs.sql` com `marcar_versao` e `definir_nuvem` conforme contracts/rpc-e-rotinas.md, até T022 passar
- [x] T024 [US2] Migração `supabase/migrations/0004_realtime.sql`: publicar `instalacoes`, `clientes`, `versoes`, `sincronizacoes` em `supabase_realtime`
- [x] T025 [US2] Diálogo de marcação em `src/ui/marcar.ts`: versões conhecidas do sistema (mais recente primeiro) + campo livre validado com `extrairVersao`; histórico das últimas marcações da instalação
- [x] T026 [US2] Controle Local/Nuvem/Automático em `src/ui/marcar.ts` usando `definir_nuvem`; indicador "manual" na linha em `src/ui/painel.ts`
- [x] T027 [US2] Assinaturas em `src/ui/tempo-real.ts`: aplicar eventos de `instalacoes`/`clientes`/`versoes`/`sincronizacoes` no estado local e recalcular status sem recarregar; reconectar e recarregar ao voltar a ficar online

**Checkpoint**: dois navegadores sincronizados em < 5 s.

---

## Phase 6: User Story 3 - Versão nova vira referência sozinha (Priority: P2)

**Goal**: `sync-dropbox` a cada 5 min.
**Independent Test**: quickstart cenários 4 e 10.

### Testes primeiro

- [x] T028 [P] [US3] Fixtures `tests/fixtures/dropbox-raiz.json` e `tests/fixtures/dropbox-scg-win.json` (inclui pastas `Doc`, `Outros Serviços` e os três `.7z` do print)
- [x] T029 [P] [US3] Teste de `versoesDaPasta(entries)` em `tests/lib/dropbox.test.ts`: ignora pastas e não-.7z, extrai 6.0.0.27 e 6.0.0.29 sem duplicar

### Implementação

- [x] T030 [US3] `src/lib/dropbox.ts` com `versoesDaPasta` até T029 passar
- [x] T031 [US3] Edge Function `supabase/functions/sync-dropbox/index.ts`: valida `CRON_SECRET`, renova token pelo refresh token, `list_folder` na raiz e em cada `sistemas.pasta_dropbox` ativo (com `Dropbox-API-Path-Root` se configurado), insere em `versoes` com `on conflict do nothing`, grava `sincronizacoes` (ok/erro)
- [x] T032 [US3] Migração `supabase/migrations/20261221000009_cron_dropbox.sql`: `pg_cron` a cada 5 min chamando a função via `pg_net`, segredo lido do Vault

**Checkpoint**: publicar `6.0.0.30.7z` de teste muda a referência.

---

## Phase 7: User Story 4 - Clientes chegam sozinhos do Nexus (Priority: P2)

> **Mudança em 21/12/2026**: a lista de clientes passou a vir da "Divisão de clientes por técnico" (PDF do suporte),
> importada com `scripts/gerar-importacao.ts` (migração 20261221000007). Cada cliente tem técnico, grupo, observação
> e hospedagem Local / Nuvem / a definir; o painel filtra por técnico. A sincronização com o Nexus fica suspensa.
> Os dados dos clientes ficam fora do repositório.


**Goal**: `sync-nexus` diário com proteção contra sumiço em massa.
**Independent Test**: quickstart cenários 7, 8 e 9.

### Testes primeiro

- [ ] T033 [P] [US4] Fixtures `tests/fixtures/nexus-companies.json` e `tests/fixtures/nexus-company-products.json` (cliente com Cloud, sem Cloud, com Consultoria, lead)
- [ ] T034 [P] [US4] Testes de `mapearNexus` em `tests/lib/nexus.test.ts`: exclui `status = lead`; `clientes.nuvem_auto` = tem "Cloud"; só cria instalações para `sistemas.produto_nexus`; `clientes.cnpj` só dígitos; `deveAbortar(atuais, recebidos)` quando recebidos < 50%

### Implementação

- [ ] T035 [US4] `src/lib/nexus.ts` com `mapearNexus` e `deveAbortar` até T034 passar
- [ ] T036 [US4] Edge Function `supabase/functions/sync-nexus/index.ts`: valida `CRON_SECRET`, login no Nexus (`grant_type=password`), paginação de `companies` e `company_products`, aborta por `deveAbortar`, upsert de `clientes` sem tocar `clientes.nuvem_manual`, upsert de `instalacoes`, oculta/reexibe (`clientes.oculto`, `instalacoes.oculto`), grava `sincronizacoes`; loga clientes sem sistema acompanhado
- [ ] T037 [US4] Migração `supabase/migrations/0006_cron_nexus.sql`: `pg_cron` diário 06:00 UTC chamando a função

**Checkpoint**: primeira carga real conferida contra o total do Nexus.

---

## Phase 8: Polish & Cross-Cutting Concerns

- [ ] T038 [P] Workflow `.github/workflows/pages.yml`: `npm ci`, `npm test`, `vite build` com variáveis do Actions, deploy no Pages
- [ ] T039 [P] `README.md` em pt-BR: o que é, como rodar local, como publicar, onde ficam os segredos (sem valores), como liberar um e-mail
- [ ] T040 Medir carga com 3.000 instalações de teste (SC-001 < 3 s) e otimizar renderização em `src/ui/painel.ts` se necessário
- [ ] T041 Rodar todos os cenários de `quickstart.md` em ambiente publicado e registrar resultado
- [ ] T042 Atualizar grafo com `graphify update .`

---

## Dependencies & Execution Order

### Phase Dependencies

- Setup (1) → Foundational (2) → US5 (3) → US1 (4) → US2 (5)
- US3 (6) e US4 (7) dependem só da Fase 2 e podem correr em paralelo com 3–5
- Polish (8) depois de tudo

### User Story Dependencies

- US1 precisa de US5 para enxergar dados (RLS); US2 usa a tabela de US1.
- US3 e US4 são independentes entre si e da interface (validáveis pelo banco).

### Within Each User Story

- Testes escritos e falhando antes da implementação; lógica pura antes da UI/Edge Function; migração antes do uso.

### Parallel Opportunities

- T002/T003; T005/T006; T010/T011; T015/T020; T028/T029; T033/T034; T038/T039.
- Fases 6 e 7 inteiras em paralelo com 3–5.

## Parallel Example: User Story 1

```text
T015 tests/lib/status.test.ts   ‖   T020 src/styles.css
```

## Implementation Strategy

### MVP First

Fases 1 → 2 → 3 → 4: painel com login e dados de seed. Validar com o usuário antes de seguir.

### Incremental Delivery

1. MVP (US5 + US1) → 2. Marcação ao vivo (US2) → 3. Dropbox (US3) → 4. Nexus (US4) → 5. Publicação.
As integrações reais (Dropbox, Nexus) dependem das credenciais pendentes; até lá, rodam com fixtures.

## Notes

- Pendências externas: usuário dedicado do Nexus com visibilidade total; autorização do app Dropbox;
  contas GitHub/Supabase da empresa; lista de e-mails.
- Commits por tarefa ou grupo lógico.
