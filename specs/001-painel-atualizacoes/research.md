# Research: Painel de Atualizações de Clientes

## R1. Hospedagem do site
- **Decision**: Site estático (Vite + TypeScript, sem framework) publicado no GitHub Pages por GitHub Actions a
  cada push na `main`.
- **Rationale**: gratuito; ~2.000 linhas cabem numa tabela HTML simples com filtro em memória; sem framework há
  menos para manter. Pages gratuito exige repositório público — aceitável (constituição: repositório sem dados
  nem segredos).
- **Alternatives**: React/Vue (peso desnecessário para uma tela); Netlify/Vercel (equivalentes, mas o usuário
  sugeriu GitHub).

## R2. Banco, login e tempo real
- **Decision**: Supabase (plano gratuito): Postgres com RLS, Auth por link mágico, Realtime
  (`postgres_changes`) nas tabelas `instalacoes`, `clientes` e `versoes`.
- **Rationale**: tudo num serviço só; limites (500 MB, 200 conexões de tempo real) conferidos em 21/12/2026 e
  muito acima do necessário. A chave pública ("anon") vai no site; a proteção real é a RLS.
- **Alternatives**: Firebase (regras de segurança menos naturais para SQL/relatórios).

## R3. Quem pode entrar
- **Decision**: cadastro público desligado no Supabase Auth; usuários convidados pelo painel do Supabase.
  Além disso, toda política RLS exige `auth.jwt()->>'email'` presente na tabela `autorizados`.
- **Rationale**: duas barreiras independentes; remover alguém = apagar da tabela (efeito imediato).
- **Alternatives**: só lista de e-mails no front-end (vazaria dados — viola princípio I).

## R4. Rotinas agendadas
- **Decision**: Supabase Edge Functions (`sync-dropbox`, `sync-nexus`) disparadas por `pg_cron` + `pg_net`
  (Dropbox a cada 15 min; Nexus diariamente às 03:00 de Brasília = 06:00 UTC). Segredos via
  `supabase secrets set`.
- **Rationale**: GitHub desativa agendamentos de repositório público após 60 dias sem commit; rodar no
  Supabase mantém tudo junto e gera atividade que ajuda a evitar a pausa do plano gratuito.
- **Alternatives**: GitHub Actions agendado (risco acima); servidor próprio (viola princípio II).

## R5. Leitura do Dropbox
- **Decision**: App Dropbox com escopo só `files.metadata.read`, autorizado uma vez pela conta dona de
  `APS/Versões`, com *refresh token* de longa duração (`token_access_type=offline`). A função chama
  `files/list_folder` em `/APS/Versões` (pastas = sistemas) e em cada pasta de sistema (não recursivo).
  Se a pasta estiver num espaço de equipe, usar o cabeçalho `Dropbox-API-Path-Root`.
- **Rationale**: só metadados (nomes), nenhum download; refresh token não expira.
- **Alternatives**: link compartilhado + `shared_link` no `list_folder` (também exige token de app; fica como
  plano B se a conta dona não puder autorizar o app).
- **Extração**: regex `(\d+)\.(\d+)\.(\d+)\.(\d+)` no nome de arquivos terminados em `.7z`; arquivos sem
  número são ignorados.

## R6. Leitura do Nexus
- **Decision**: PostgREST do Nexus em `(endereço do Supabase do Nexus)/rest/v1/`. A função faz login
  com um **usuário dedicado do Nexus** ("painel-atualizacoes", com visibilidade de todos os clientes) via
  `POST /auth/v1/token?grant_type=password`, e lê:
  - `companies?select=id,name,trade_name,cnpj,status&or=(status.is.null,status.neq.lead)` paginado de 1000 em 1000;
  - `company_products?select=company_id,product:products(description)` paginado.
- **Rationale**: descoberto observando o próprio Nexus (21/12/2026). Usuário dedicado evita depender da conta
  pessoal de alguém e respeita as permissões do Nexus. A chave pública (anon) do Nexus também é necessária e
  vai como segredo.
- **Alternatives**: `service_role` do Nexus (poder total de escrita — rejeitado); token pessoal (visibilidade
  limitada a 668 clientes; quebra se a pessoa sair).
- **Local/Nuvem**: Nuvem = tem produto com `description = 'Cloud'` (confirmado pelo usuário).

## R7. Comparação de versões e status
- **Decision**: versão guardada como texto + `int[]` de 4 partes; comparação numérica parte a parte. Status
  calculado no front-end por função pura (`status.ts`), a partir da instalação e da lista de versões do sistema.
  "N versões atrás" = quantidade de versões conhecidas maiores que a instalada.
- **Rationale**: uma regra só, testável, recalculada na hora em que chega um evento de tempo real.

## R8. Testes
- **Decision**: Vitest para lógica pura (front e funções compartilhadas); testes das Edge Functions com
  respostas gravadas do Dropbox/Nexus (fixtures JSON); testes de RLS com `supabase test db` (pgTAP) no banco
  local (Supabase CLI + Docker).
- **Rationale**: cobre o que pode quebrar silenciosamente: regras, mapeamento e acesso.

## Pendências externas (não bloqueiam a implementação)
- Criar usuário dedicado no Nexus com visibilidade total (precisa de um administrador do Nexus).
- Autorizar o app Dropbox com a conta dona de `APS/Versões`.
- Contas GitHub e Supabase da empresa; lista de e-mails autorizados.
