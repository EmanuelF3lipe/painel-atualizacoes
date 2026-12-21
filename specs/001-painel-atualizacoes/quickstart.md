# Quickstart: validar o Painel de Atualizações

## Pré-requisitos
- Node 20+, Supabase CLI, Docker Desktop (banco local), Deno 2 (Edge Functions).
- Arquivo `.env.local` (não versionado) com `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` do ambiente local.

## Rodar localmente
```powershell
npm install
supabase start
supabase db reset          # aplica migrações + seed
npm test                   # Vitest: versão, status, mapeamento Nexus
supabase test db           # pgTAP: RLS e RPCs
npm run dev
```

## Cenários de validação (ligados à spec)

| # | Cenário | Esperado |
|---|---|---|
| 1 | Abrir o site sem login (US5) | Só a tela de entrada; nenhuma chamada retorna dados |
| 2 | Entrar com e-mail fora de `autorizados` | Sem dados; mensagem "acesso não liberado" |
| 3 | Entrar com e-mail autorizado (US1) | Lista, totais por status e por Local/Nuvem |
| 4 | Rodar `sync-dropbox` com fixture contendo `6.0.0.27` e `6.0.0.29` (US3) | Mais recente do SCG-WIN = 6.0.0.29; `Doc/` ignorada |
| 5 | Marcar cliente como 6.0.0.27 (US2) | Vermelho, "2 versões atrás" se 6.0.0.28 for conhecida, senão "1 versão atrás" |
| 6 | Abrir em dois navegadores e marcar num deles | Outro muda em < 5 s, sem recarregar |
| 7 | Rodar `sync-nexus` com fixture com cliente novo e um removido (US4) | Novo aparece cinza; removido some, histórico mantido |
| 8 | Fixture do Nexus com só 30% dos clientes | Sync aborta, nada é ocultado, erro aparece na tela |
| 9 | Trocar cliente para Nuvem à mão e rodar `sync-nexus` | Continua Nuvem, marcado "manual" |
| 10 | Publicar arquivo `6.0.0.30.7z` (US3) | Em até 20 min, quem estava em 6.0.0.29 fica vermelho |

## Publicação
1. Criar projeto Supabase; `supabase link`; `supabase db push`; `supabase functions deploy`.
2. `supabase secrets set` para Dropbox, Nexus e `CRON_SECRET` (feito pelo responsável, fora do chat).
3. Auth: desligar cadastro público; URL do site do GitHub Pages como URL de retorno; convidar e-mails.
4. GitHub: repositório público, variáveis `VITE_SUPABASE_URL`/`VITE_SUPABASE_ANON_KEY` nas variáveis do
   Actions; Pages com origem "GitHub Actions".
