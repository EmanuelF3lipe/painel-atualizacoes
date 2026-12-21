# Feature Specification: Painel de Atualizações de Clientes

**Feature Branch**: `001-painel-atualizacoes`

**Created**: 2026-12-21

**Status**: Draft

**Input**: User description: "Um site hospedado, acessível em Caruaru e Recife, que mostre em tempo real todos os clientes da APS e se estão ou não atualizados. A versão instalada é marcada à mão; a versão mais recente de cada sistema é publicada no Dropbox (APS / Versões / <sistema>); a lista de clientes vem do Nexus." Design de referência: `docs/superpowers/specs/2026-12-21-painel-atualizacoes-design.md`.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Ver quem está e quem não está atualizado (Priority: P1)

Um técnico do suporte (de Caruaru ou de Recife) entra no painel e vê todos os clientes, cada sistema que
usam, a versão instalada e se ela é a mais recente. Filtra por sistema e por status, ou busca por nome/CNPJ,
para saber a quem falta atualizar.

**Why this priority**: é o motivo de o painel existir; sem isso nada mais tem valor.

**Independent Test**: com clientes e versões carregados, abrir o painel e conferir que totais, filtros,
busca e cores batem com os dados.

**Acceptance Scenarios**:

1. **Given** a versão mais recente do SCG-WIN é 6.0.0.29 e o cliente A está marcado com 6.0.0.29, **When**
   o técnico abre o painel, **Then** o cliente A aparece como "Atualizado".
2. **Given** o cliente B está marcado com 6.0.0.27 e as versões 6.0.0.28 e 6.0.0.29 são conhecidas, **When**
   o técnico abre o painel, **Then** B aparece como "Desatualizado — 2 versões atrás".
3. **Given** o cliente C nunca foi marcado, **When** o técnico abre o painel, **Then** C aparece como
   "Sem informação".
4. **Given** o filtro "Desatualizado" e o sistema "SCG-WIN" estão selecionados, **When** a lista é exibida,
   **Then** só aparecem clientes do SCG-WIN que não estão na versão mais recente.

---

### User Story 2 - Marcar a atualização de um cliente e todos verem na hora (Priority: P1)

Depois de atualizar um cliente, o técnico abre o cliente no painel, escolhe a versão aplicada e salva. Quem
estiver com o painel aberto, em qualquer unidade, vê a mudança sem recarregar.

**Why this priority**: a marcação manual é a única fonte da versão instalada; sem ela o painel fica vazio.

**Independent Test**: abrir o painel em dois computadores, marcar num deles e ver a linha mudar no outro.

**Acceptance Scenarios**:

1. **Given** o cliente C está "Sem informação", **When** o técnico marca o SCG-WIN de C como 6.0.0.29 e
   salva, **Then** C passa a "Atualizado", com a data/hora e o nome do técnico.
2. **Given** o painel está aberto em Recife, **When** alguém em Caruaru salva uma marcação, **Then** a linha
   muda em Recife em poucos segundos, sem recarregar.
3. **Given** a lista de versões conhecidas não tem a versão aplicada, **When** o técnico digita a versão
   manualmente, **Then** ela é aceita se estiver no formato de quatro números separados por ponto.

---

### User Story 3 - Versão nova publicada vira referência sozinha (Priority: P2)

Quando um arquivo de versão nova é colocado na pasta do sistema no Dropbox, o painel passa a considerá-la a
mais recente, e os clientes que ficaram para trás mudam para "Desatualizado" sem ninguém cadastrar nada.

**Why this priority**: evita o status "verde para sempre" por esquecimento; sem isso alguém teria de digitar
cada versão.

**Independent Test**: colocar um arquivo de versão maior na pasta e conferir, dentro do intervalo de
verificação, que a versão mais recente e os status mudaram.

**Acceptance Scenarios**:

1. **Given** a pasta SCG-WIN tem `ScgWin_6.0.0.27.7z` e `6.0.0.29.7z`, **When** a verificação roda,
   **Then** a versão mais recente do SCG-WIN é 6.0.0.29.
2. **Given** a pasta tem subpastas `Doc` e `Outros Serviços` com arquivos de versão, **When** a verificação
   roda, **Then** as subpastas são ignoradas.
3. **Given** o cliente A está "Atualizado" em 6.0.0.29, **When** `6.0.0.30.7z` é publicado, **Then** A passa
   a "Desatualizado — 1 versão atrás" sem ação humana.

---

### User Story 4 - Clientes chegam sozinhos do Nexus (Priority: P2)

> **Mudança em 21/12/2026**: a lista de clientes passou a vir da "Divisão de clientes por técnico" (PDF do suporte),
> importada com `scripts/gerar-importacao.ts` (migração 20261221000007). Cada cliente tem técnico, grupo, observação
> e hospedagem Local / Nuvem / a definir; o painel filtra por técnico. A sincronização com o Nexus fica suspensa.
> Os dados dos clientes ficam fora do repositório.


A lista de clientes e dos sistemas contratados é atualizada todos os dias a partir do Nexus. Cliente novo
aparece como "Sem informação"; cliente que sai do Nexus deixa de aparecer, mas o histórico é guardado.

**Why this priority**: são ~2.000 clientes; cadastro manual não é viável.

**Independent Test**: depois da sincronização, comparar a quantidade de clientes e produtos com o Nexus.

**Acceptance Scenarios**:

1. **Given** um cliente novo com SCG-WIN foi cadastrado no Nexus, **When** a sincronização diária roda,
   **Then** ele aparece no painel como "Sem informação" no SCG-WIN.
2. **Given** um cliente contrata um produto sem pasta de versões no Dropbox (ex.: Consultoria), **When** a
   sincronização roda, **Then** esse produto não aparece no painel.
3. **Given** um cliente marcado deixou de existir no Nexus, **When** a sincronização roda, **Then** ele some
   da lista e suas marcações ficam guardadas.

---

### User Story 5 - Só pessoas autorizadas entram (Priority: P1)

Para ver ou marcar é preciso entrar com um e-mail autorizado, recebendo um link de acesso, sem senha.

**Why this priority**: a lista tem nome e CNPJ de ~2.000 clientes e não pode ficar aberta.

**Independent Test**: tentar abrir o painel sem login e com e-mail não autorizado; nenhum dado aparece.

**Acceptance Scenarios**:

1. **Given** um visitante sem login, **When** abre o endereço do painel, **Then** vê só a tela de entrada e
   nenhum dado de cliente.
2. **Given** um e-mail fora da lista de autorizados, **When** tenta entrar, **Then** não recebe acesso aos
   dados.
3. **Given** um e-mail autorizado, **When** clica no link recebido, **Then** entra e vê o painel.

### Edge Cases

- Arquivo na pasta de versões sem número de versão no nome: ignorado.
- Duas pastas mapeadas para o mesmo produto, ou produto do Nexus com nome diferente da pasta: resolvido por
  tabela de correspondência editável.
- Cliente marcado numa versão maior que a mais recente conhecida (marcação errada ou versão ainda não
  publicada): mostrar como "Atualizado" e sinalizar "versão não publicada".
- Versão instalada anterior à primeira versão registrada: "Desatualizado — anterior a X".
- Dropbox ou Nexus fora do ar: manter os últimos dados e mostrar quando foi a última verificação bem-sucedida.
- Duas pessoas marcam o mesmo cliente ao mesmo tempo: vale a última; ambas ficam no histórico.
- Comparação numérica por partes: 6.0.0.100 é maior que 6.0.0.99.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: O sistema MUST exibir uma linha por cliente × sistema acompanhado, com nome, CNPJ, sistema,
  versão instalada, status, data/hora e autor da última marcação.
- **FR-002**: O sistema MUST calcular o status: "Atualizado" (versão instalada ≥ mais recente),
  "Desatualizado" (menor, com quantas versões atrás quando conhecido) ou "Sem informação" (nunca marcado).
- **FR-003**: O sistema MUST mostrar totais por status e permitir filtrar por sistema e status e buscar por
  nome ou CNPJ.
- **FR-004**: Usuários autorizados MUST poder registrar a versão instalada de um cliente num sistema,
  escolhendo entre as versões conhecidas ou digitando uma no formato `N.N.N.N`.
- **FR-005**: O sistema MUST refletir marcações e mudanças de versão mais recente para todos os usuários
  conectados sem recarregar a página.
- **FR-006**: O sistema MUST guardar o histórico de marcações (quem, quando, de qual para qual versão).
- **FR-007**: O sistema MUST verificar a cada 15 minutos as pastas de `APS / Versões` no Dropbox, considerar
  só arquivos `.7z` direto na pasta de cada sistema, extrair o número de versão de qualquer parte do nome e
  registrar toda versão nova vista; a maior é a mais recente.
- **FR-008**: O sistema MUST sincronizar diariamente clientes e produtos contratados a partir do Nexus,
  incluindo só produtos com pasta de versões correspondente.
- **FR-009**: O sistema MUST ocultar, sem apagar, clientes ou produtos que deixaram de existir no Nexus.
- **FR-010**: O sistema MUST exigir login por link enviado ao e-mail, aceitando só e-mails da lista de
  autorizados, para ver ou marcar qualquer dado.
- **FR-011**: As credenciais de acesso ao Nexus e ao Dropbox MUST ficar fora do código do site e do
  repositório, acessíveis só às rotinas do servidor.
- **FR-012**: O sistema MUST mostrar a data/hora da última verificação bem-sucedida do Dropbox e do Nexus.
- **FR-013**: Todos os clientes MUST começar como "Sem informação" (não há registro prévio de versões).
- **FR-014**: O sistema MUST classificar cada cliente como "Local" ou "Nuvem" — Nuvem quando tem o produto
  Cloud contratado no Nexus — e oferecer filtro e totais por essa classificação.
- **FR-015**: Usuários autorizados MUST poder mudar à mão a classificação Local/Nuvem de um cliente; a escolha
  manual prevalece sobre a sincronização até ser revertida para "automático", e a tela indica qual está valendo.

### Key Entities

- **Cliente**: empresa vinda do Nexus; nome, CNPJ, identificador no Nexus, ativo/oculto, Local/Nuvem
  (automático ou manual).
- **Sistema**: produto acompanhado; nome exibido, pasta no Dropbox, produto correspondente no Nexus.
- **Versão publicada**: versão vista no Dropbox para um sistema; número, data em que foi vista.
- **Instalação**: cliente × sistema contratado; versão instalada atual.
- **Marcação**: registro histórico de mudança de versão de uma instalação; versão, autor, data/hora.
- **Usuário autorizado**: e-mail com permissão de entrar.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: O painel abre e mostra os ~2.000 clientes em até 3 segundos numa conexão comum de escritório.
- **SC-002**: Uma marcação feita numa unidade aparece na outra em até 5 segundos.
- **SC-003**: Uma versão nova publicada no Dropbox passa a ser a referência em até 20 minutos.
- **SC-004**: Marcar a atualização de um cliente leva no máximo 3 cliques após encontrá-lo.
- **SC-005**: Nenhum dado de cliente é acessível sem login autorizado (verificado tentando acessar sem login).
- **SC-006**: Achar um cliente pelo nome ou CNPJ leva menos de 10 segundos.

## Assumptions

- Todos os clientes são atendidos pelas duas unidades; não há separação por unidade.
- Cada subpasta de `APS / Versões` corresponde a um sistema e segue o padrão visto no SCG-WIN.
- O Nexus oferece API com listagem de clientes e produtos contratados; a documentação e um token de leitura
  serão fornecidos na implantação.
- A conta Dropbox dona de `APS / Versões` permite criar um acesso somente leitura.
- O uso diário pelo suporte mantém o serviço de hospedagem gratuito ativo (pausa só após ~1 semana sem uso).
- Uso em computador é o principal; celular deve funcionar, mas não é otimizado na primeira versão.
