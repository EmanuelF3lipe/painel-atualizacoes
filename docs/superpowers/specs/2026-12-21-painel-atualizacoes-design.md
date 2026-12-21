# Painel de Atualizações de Clientes — Design

Data: 21/12/2026 · Status: aprovado pelo usuário em conversa (ver "Decisões")

## Intenção e porquê

A APS atualiza os sistemas dos clientes manualmente e hoje não existe um lugar único que mostre quem está
na última versão. O suporte de Caruaru e o de Recife precisam ver a mesma lista, ao vivo, para saber a quem
falta aplicar a atualização sem perguntar à outra unidade.

## Objetivos

- Página web hospedada, acessível de qualquer lugar, com a lista de todos os clientes (~2.000) e o status de
  atualização de cada sistema que eles usam.
- Marcação manual simples ("atualizei o cliente X no sistema Y para a versão Z"), refletida em tempo real
  para todos que estiverem com a página aberta.
- A "versão atual" de cada sistema é descoberta sozinha a partir do Dropbox; ninguém a digita.
- A lista de clientes vem sozinha do Nexus; cliente novo aparece sem cadastro manual.

## Não-objetivos

- Não aplica atualização no cliente nem conversa com o sistema instalado nele.
- Não separa clientes por unidade (Caruaru/Recife): a lista é uma só.
- Não substitui o Nexus como cadastro de clientes; é só leitura de lá.

## Anti-objetivos (seria fracasso mesmo funcionando)

- Lista de clientes (nome/CNPJ) aberta para qualquer um com o link.
- Chaves do Nexus ou do Dropbox expostas no código do site ou no repositório.
- Status que fica "verde" para sempre porque alguém esqueceu de desmarcar quando saiu versão nova.

## Decisões (do usuário)

- Abordagem 1: site estático no GitHub Pages + banco Supabase (plano gratuito) com tempo real.
- Versão instalada no cliente é marcada à mão.
- Versões novas são publicadas no Dropbox em `APS / Versões / <SISTEMA>`; a página deve acompanhar por lá.
- Lista de clientes vem da API do Nexus.
- Login obrigatório para ver e para marcar.

## Abordagens consideradas

1. **GitHub Pages + Supabase** (escolhida): independente, gratuita, tempo real de verdade, comporta 2.000
   clientes com folga (limites conferidos em 21/12/2026: 500 MB de banco, 200 conexões de tempo real
   simultâneas; pausa após ~1 semana sem atividade).
2. **Módulo dentro do Nexus**: integraria ao cadastro existente, mas depende de acesso ao código do Nexus.
3. **Artifact do Claude com banco embutido**: mais rápido, mas exige conta Claude da empresa para todos.

## Como funciona

### Tela

- Cabeçalho com totais: atualizados / desatualizados / sem informação.
- Filtros: sistema, status. Busca por nome ou CNPJ.
- Tabela: Cliente · CNPJ · Sistema · Versão instalada · Status · Atualizado em · Por quem.
- Clicar numa linha abre a marcação: escolher a versão (lista das versões conhecidas daquele sistema, mais
  campo livre) e salvar. Grava data/hora e o usuário logado.
- Mudanças feitas por outra pessoa aparecem sem recarregar a página.

### Regras de status (por cliente × sistema)

- **Atualizado** (verde): versão instalada = maior versão publicada daquele sistema.
- **Desatualizado** (vermelho): versão instalada menor; mostra "N versões atrás" quando as versões
  intermediárias são conhecidas, senão "anterior a X".
- **Sem informação** (cinza): nunca foi marcado. Estado inicial de todos ao entrar no painel.
- Comparação de versões numérica por partes (`6.0.0.29` > `6.0.0.27`, `6.0.0.100` > `6.0.0.99`).

### Versão atual (Dropbox)

- Rotina agendada a cada 15 min lê, para cada subpasta de `APS / Versões`, os arquivos `.7z` direto na
  pasta (ignora subpastas como `Doc` e `Outros Serviços`).
- Extrai o número `\d+(\.\d+){3}` de qualquer parte do nome (`6.0.0.29.7z`, `ScgWin_6.0.0.27.7z`,
  `AtualizadorScgWin_6.0.0.27.7z`) e registra toda versão vista, com data. A maior é a atual.
- Acesso por app do Dropbox com permissão só de leitura.

### Clientes (Nexus)

- Rotina noturna puxa clientes e produtos contratados pela API do Nexus.
- Uma linha por cliente × produto, apenas para produtos que têm pasta de versões no Dropbox. O vínculo
  nome-da-pasta ↔ produto do Nexus fica numa tabela de mapeamento editável (ex.: `SCG-WIN` ↔ "SCG-WIN").
- Cliente/produto que some do Nexus é ocultado, não apagado (marcações preservadas).

#### API do Nexus (descoberta em 21/12/2026, observando o próprio Nexus)

- O Nexus é um Supabase próprio: `(endereço do Supabase do Nexus)/rest/v1/` (PostgREST).
- `companies`: id, name, trade_name, cnpj, status, team_id, legacy_code, … Clientes = `status` nulo ou
  diferente de `lead`. Paginação por `offset`/`limit` (o app usa 1000).
- `company_products` (company_id, product_id) liga cliente a `products` (id, description, parent_id).
- O que cada usuário enxerga segue a visibilidade dele: com o login do usuário atual aparecem 668 clientes
  e 834 vínculos de produto. A rotina de sincronização precisa de uma credencial com visibilidade total.
- Não há campo "local/nuvem" em `companies`. Regra confirmada pelo usuário: ter o produto **Cloud**
  contratado = Nuvem (136 dos 668 visíveis); o resto = Local.

### Local × nuvem (pedido do usuário)

- Cada cliente é classificado como **Local** ou **Nuvem**; a tela tem filtro e totais por essa divisão.
- Padrão vem do Nexus (produto Cloud). O usuário pode **mudar à mão** no painel; a escolha manual prevalece
  sobre a sincronização noturna até alguém voltar para "automático". A linha mostra se o valor é automático
  ou manual.
- Clientes em nuvem podem, no futuro, ter a versão lida direto do servidor da nuvem em vez de marcação
  manual (o usuário ofereceu acesso à nuvem para investigar).

### Acesso

- Login por e-mail com link mágico (sem senha). Só entram e-mails da lista de autorizados.
- Regras de acesso no banco (RLS): sem login não se lê nada; autorizados leem tudo e gravam só marcações.
- Chaves do Nexus e do Dropbox ficam como segredos no servidor (Supabase), nunca no site ou no repositório.

## Chamadas do Claude (não decididas pelo usuário; corrigíveis)

- **Rotinas agendadas rodam no próprio Supabase** (funções agendadas), não no GitHub Actions: o GitHub
  desativa agendamentos de repositório público após 60 dias sem commit, e a atividade das rotinas ainda
  ajuda a evitar a pausa do plano gratuito. Por isso os segredos ficam no Supabase.
- Repositório público no GitHub (Pages gratuito exige); não contém dados nem segredos.
- Estado inicial "sem informação" para todos.
- Histórico de marcações guardado (quem mudou o quê e quando), embora a tela mostre só a última.

## Entradas que o usuário precisa fornecer na implantação

- Documentação/endereço da API do Nexus e um token com leitura de clientes e produtos (como segredo, nunca
  no chat).
- Acesso à conta Dropbox dona de `APS / Versões` para criar o app de leitura.
- Conta GitHub e conta Supabase da empresa.
- Lista de e-mails autorizados.

## Fica a cargo do construtor

Estrutura de tabelas, framework do front-end (ou nenhum), layout visual, formato exato das funções.
