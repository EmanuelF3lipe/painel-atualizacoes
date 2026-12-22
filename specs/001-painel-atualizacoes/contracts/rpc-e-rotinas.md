# Contratos: RPCs do banco e rotinas agendadas

## RPC `marcar_versao(p_instalacao_id bigint, p_versao text) returns instalacoes`
- `security definer`; exige `autorizado()`, senão erro `42501 nao_autorizado`.
- `p_versao` deve casar `^\d+\.\d+\.\d+\.\d+$`, senão erro `22023 versao_invalida`.
- Atualiza `versao`, `partes`, `marcado_por = email do JWT`, `marcado_em = now()`; insere em `marcacoes`.
- Idempotente para a mesma versão (não duplica histórico).

## RPC `definir_nuvem(p_cliente_id uuid, p_nuvem boolean) returns clientes`
- Exige `autorizado()`. `p_nuvem = null` volta para automático.

## Edge Function `sync-dropbox` (POST, chamada pelo pg_cron a cada 5 min)
- Autorização: cabeçalho `x-cron-secret`, conferido com o segredo gerado no Vault (`conferir_segredo_cron`); sem ele → 401.
- Segredos: `DROPBOX_APP_KEY`, `DROPBOX_REFRESH_TOKEN` (PKCE, sem segredo do app), `DROPBOX_ROOT` (default `/APS/Versões`), `DROPBOX_NAMESPACE`, `DROPBOX_LINK` (pasta por link compartilhado), `DROPBOX_PASTA_UNICA`, `DROPBOX_LINKS` (JSON pasta → link, para sistemas com link próprio). Gravados por `npm run conectar-dropbox`.
- Passos: troca refresh token por access token → lista pastas em `DROPBOX_ROOT` → para cada pasta com
  `sistemas.pasta_dropbox` correspondente e `ativo`, lista arquivos (não recursivo) → extrai versões de `.7z`
  → `insert ... on conflict do nothing` em `versoes` → atualiza `sincronizacoes('dropbox')`.
- Pasta sem sistema cadastrado: registrada no log, ignorada.
- Resposta: `{ ok: true, novas: [{sistema, versao}] }` ou `{ ok: false, erro }` (e grava `ultimo_erro`).

## Edge Function `sync-nexus` (POST, diário 06:00 UTC)
- Autorização: `CRON_SECRET`.
- Segredos: `NEXUS_URL`, `NEXUS_ANON_KEY`, `NEXUS_EMAIL`, `NEXUS_PASSWORD`.
- Passos: login (`/auth/v1/token?grant_type=password`) → pagina `companies` (clientes: `status` nulo ou ≠ `lead`)
  → pagina `company_products` com `products(description)` → upsert `clientes` (sem tocar `nuvem_manual`)
  → upsert `instalacoes` para produtos que existem em `sistemas.produto_nexus` → marca `oculto = true` o que
  não veio e `oculto = false` o que voltou → atualiza `sincronizacoes('nexus')`.
- Proteção: se vierem menos de 50% dos clientes ativos atuais, aborta sem ocultar nada e grava erro
  (evita sumir com todos por falha de permissão ou paginação).

## Funções puras compartilhadas (`src/lib/`, testadas com Vitest)
- `extrairVersao(nomeArquivo): string | null`
- `compararVersoes(a, b): -1 | 0 | 1`
- `calcularStatus(instalacao, versoesDoSistema): { status, atras?, anteriorA?, naoPublicada? }`
- `mapearNexus(companies, companyProducts, sistemas): { clientes, instalacoes }`

## Sistema, Zenthor e marcas fiscais (22/12/2026)

- `definir_sistema(p_instalacao_id, p_sistema_id)`: troca o sistema do cliente; a versão volta a "sem informação". Erros: `sistema_inexistente`, `sistema_repetido`.
- `marcar_zenthor(p_instalacao_id)`: marca "Migrar pra Zenthor" (só CORPORE, OPTIMUS e OFICINA-WIN; `sistemas.migra_zenthor`). `marcar_versao` desfaz.
- `definir_marca(p_instalacao_id, p_marca, p_valor)`: `politica_fiscal` ou `danfe_novo`.
- Todas exigem e-mail liberado e gravam em `marcacoes` (`evento`).
- Sistema com `pasta_dropbox` nula (CUMMINS) não é lido do Dropbox.
- `marcar_situacao(p_instalacao_id, p_situacao)`: `atualizado` ou `sem_informacao` (desfaz), só em sistemas com `marcacao_simples` (todos menos SCG-WIN). `atualizado` guarda a última versão conhecida; sem versão conhecida (CUMMINS), liga `instalacoes.atualizado`.
- `definir_tecnico(p_instalacao_id, p_tecnico)`: técnico responsável pelo cliente (vazio = sem técnico). Liga `clientes.tecnico_manual`, e a reimportação da lista passa a respeitar a escolha.
