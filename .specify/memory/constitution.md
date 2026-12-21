# Painel de Atualizações APS — Constitution

## Core Principles

### I. Dados de cliente nunca abertos
Nome, CNPJ e qualquer dado de cliente só são lidos por usuários autenticados e autorizados. Toda tabela tem
regras de acesso no banco (RLS) ativas; nenhuma tela ou rotina depende só do front-end para esconder dados.
Credenciais de terceiros (Nexus, Dropbox) vivem apenas como segredos do servidor — nunca no código do site,
no repositório ou na conversa.

### II. Custo zero e nada para manter de pé
A solução roda em serviços gerenciados com plano gratuito (site estático + banco gerenciado). Nenhum servidor
próprio, nenhuma máquina da empresa precisa ficar ligada. Adotar algo pago exige justificativa registrada.

### III. Cada dado tem uma fonte, e o humano tem a palavra final
Clientes e produtos vêm do Nexus; versões publicadas vêm do Dropbox; a versão instalada vem da marcação humana.
Quando o usuário corrige algo à mão (ex.: Local/Nuvem), a correção prevalece sobre a sincronização até ser
revertida explicitamente. Sincronizações nunca apagam histórico: ocultam.

### IV. Regras testadas antes de escritas (NON-NEGOTIABLE para lógica pura)
Extração de versão do nome do arquivo, comparação de versões, cálculo de status e mapeamento do Nexus são
funções puras com testes escritos primeiro (vermelho → verde). Integrações externas têm teste com respostas
gravadas.

### V. Simples para o suporte
Interface em português, poucas telas, marcar uma atualização em até 3 cliques. Mudanças aparecem para todos
sem recarregar. Falhas de sincronização ficam visíveis (data da última verificação bem-sucedida).

## Restrições técnicas

- Front-end estático publicado no GitHub Pages; banco, login, tempo real e rotinas agendadas no Supabase.
- Repositório pode ser público: não contém dados nem segredos.
- Português do Brasil em textos de interface, mensagens de erro e documentação.

## Fluxo de trabalho

- Mudanças relevantes seguem o Spec Kit: specify → plan → tasks → implement.
- Alterações de banco são feitas por migrações versionadas no repositório, nunca à mão no painel do serviço.

## Governance

Esta constituição prevalece sobre preferências pontuais. Emendas exigem registro aqui, com versão e data.
Toda revisão de plano confere os princípios I a V.

**Version**: 1.0.0 | **Ratified**: 2026-12-21 | **Last Amended**: 2026-12-21
