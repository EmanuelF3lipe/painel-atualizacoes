# Painel de atualizações

Site do suporte da APS (Caruaru e Recife) que mostra, em tempo real, quais clientes estão na última
versão de cada sistema.

- **Versão instalada**: marcada à mão no painel, por quem atendeu o cliente.
- **Última versão**: a publicada no Dropbox (`APS / Versões / <sistema>`).
- **Clientes**: a divisão de clientes por técnico, importada do PDF do suporte.
- **Acesso**: só e-mails liberados, com link de acesso enviado por e-mail.

O site é estático (GitHub Pages). Banco, tempo real e login ficam no Supabase. Nenhum dado de cliente
fica neste repositório: ele só existe no banco, protegido por login.

## Rodar no computador

```
npm install
copy .env.example .env.local   # preencha com a URL e a chave pública (anon) do Supabase
npm run dev
```

`demo.html` abre o painel com 2.000 clientes fictícios, sem banco.

## Testes

```
npm test
```

Os testes do banco rodam as migrações reais num Postgres embutido (PGlite), sem Docker.

## Publicar

```
npm run publicar
```

Gera o site com as variáveis do `.env.local` e envia para o ramo `gh-pages`.

## Ligar o Dropbox (uma vez)

1. Em https://www.dropbox.com/developers/apps, crie um app *Scoped access*, *Full Dropbox*, e marque em
   *Permissions* apenas `files.metadata.read` (só nomes de arquivos).
2. `npm run conectar-dropbox` (aceita o link compartilhado da pasta ou o login da conta dona dela)

A Edge Function `sync-dropbox` lê a pasta a cada 5 minutos. Para republicá-la depois de mudar o código:
`npx supabase functions deploy sync-dropbox --no-verify-jwt --use-api`

## Atualizar a lista de clientes

1. Extraia as linhas do PDF para um JSON (fora deste repositório).
2. `node scripts/gerar-importacao.ts <linhas.json> <saida.sql>`
3. `npx supabase db query --remote --file <saida.sql>`

Reimportar atualiza técnico, grupo e observações, e preserva as versões marcadas e a hospedagem
definida à mão.

## Documentação

- Especificação e tarefas: `specs/001-painel-atualizacoes/`
- Princípios do projeto: `.specify/memory/constitution.md`
- Banco: `supabase/migrations/`
