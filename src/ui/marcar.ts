import type { LinhaComStatus } from '../lib/filtro.ts';
import { ordenarVersoes } from '../lib/status.ts';
import { versaoValida } from '../lib/versao.ts';
import { supabase } from '../supabase.ts';
import type { InstalacaoBanco, Sistema } from './dados.ts';
import { dataCurta, esc, formatarCnpj, haQuanto } from './html.ts';

interface Marcacao { versao_anterior: string | null; versao_nova: string | null; evento: string | null; autor: string; criado_em: string }

export interface ContextoMarcacao {
  linha: LinhaComStatus;
  conhecidas: string[];
  sistemas: Sistema[];
  /** Nomes dos técnicos que já têm clientes. */
  tecnicos: string[];
  autores: Map<string, string>;
  /** Chamado com a linha já atualizada pelo banco, para refletir na hora (o tempo real confirma depois). */
  aoSalvar: (mudanca: { instalacao?: InstalacaoBanco; nuvemManual?: boolean | null; nuvem?: boolean | null; tecnico?: string | null; cancelado?: boolean }) => void;
  /** Abre o quadro de novo, já com o sistema trocado, para marcar a versão. */
  reabrir: () => void;
}

function mensagemErro(e: { message?: string; code?: string }): string {
  if (e.message?.includes('nao_autorizado')) return 'Seu e-mail não tem permissão para marcar.';
  if (e.message?.includes('versao_invalida')) return 'Use o formato 6.0.0.29 (quatro números separados por ponto).';
  if (e.message?.includes('sistema_repetido')) return 'Este cliente já tem outra linha com esse sistema.';
  if (e.message?.includes('inexistente')) return 'Este cliente não existe mais. Recarregue a página.';
  return `Não foi possível salvar: ${e.message ?? 'erro desconhecido'}`;
}

const OUTRO = '__outro__';

export function abrirMarcacao(ctx: ContextoMarcacao): void {
  const { linha: l, autores } = ctx;
  const versoes = ordenarVersoes(ctx.conhecidas);
  const sistema = ctx.sistemas.find((s) => s.id === l.sistemaId);
  const dlg = document.createElement('dialog');
  dlg.className = 'marcacao';
  dlg.setAttribute('aria-labelledby', 'marcacao-titulo');

  const hosp = l.nuvemManual == null ? 'auto' : l.nuvemManual ? 'nuvem' : 'local';
  const autoTexto = l.nuvemManual == null ? ` (${l.nuvem == null ? 'a definir' : l.nuvem ? 'Nuvem' : 'Local'})` : '';

  const marcada = l.marcadoEm ? `, marcada ${esc(haQuanto(l.marcadoEm))} por ${esc(autores.get(l.marcadoPor ?? '') ?? l.marcadoPor)}` : '';
  const st = l.resultado.status;
  const hoje = st === 'migrar_zenthor' ? esc(sistema?.rotulo_migrar ?? 'Migrar') : st === 'atualizado' ? esc(sistema?.rotulo_atualizado ?? 'Atualizado') : l.versao ? `Desatualizado (está na ${esc(l.versao)})` : 'sem informação';
  /** Fora do SCG-WIN: dois botões, sem escolher versão. Clicar no que está marcado desfaz. */
  const simples = `
      <h3>Situação do ${esc(l.sistema)}</h3>
      <p class="sub">Hoje: <strong>${hoje}</strong>${marcada}</p>
      <div class="opcoes-versao">
        <button type="button" class="op-atualizado" data-situacao aria-pressed="${st === 'atualizado'}">${esc(sistema?.rotulo_atualizado ?? 'Atualizado')}</button>
        ${sistema?.rotulo_migrar ? `<button type="button" class="op-zenthor" data-zenthor aria-pressed="${st === 'migrar_zenthor'}">${esc(sistema.rotulo_migrar)}</button>` : ''}
      </div>
      <p class="sub">Clique de novo no botão marcado para desfazer.</p>`;
  const porVersao = `
      <h3>Versão do ${esc(l.sistema)} instalada</h3>
      <p class="sub">Hoje: <strong>${esc(l.versao ?? 'sem informação')}</strong>${marcada}</p>
      <div class="opcoes-versao">
        ${versoes.length
          ? versoes.map((v, i) => `<button type="button" data-versao="${esc(v)}" ${v === l.versao ? 'aria-current="true"' : ''}>
              ${esc(v)}${i === 0 ? ' <span class="etiqueta">última</span>' : ''}</button>`).join('')
          : '<p class="sub">Nenhuma versão publicada encontrada no Dropbox para este sistema.</p>'}
      </div>
      <form class="outra-versao">
        <label for="versao-livre">Outra versão</label>
        <input id="versao-livre" inputmode="decimal" placeholder="6.0.0.29" autocomplete="off" />
        <button type="submit">Salvar versão</button>
      </form>
`;

  dlg.innerHTML = `
    <form method="dialog" class="fechar-form"><button class="fechar" aria-label="Fechar">×</button></form>
    <h2 id="marcacao-titulo">${esc(l.fantasia || l.nome)}</h2>
    <p class="sub">${esc(formatarCnpj(l.cnpj))} ${l.fantasia ? `<br>${esc(l.nome)}` : ''}${l.grupo ? `<br>Grupo ${esc(l.grupo)}` : ''}</p>
    ${l.observacao ? `<p class="obs">${esc(l.observacao)}</p>` : ''}

    <section>
      <h3><label for="tecnico-cliente">Técnico responsável</label></h3>
      <select id="tecnico-cliente">
        <option value="">Sem técnico</option>
        ${ctx.tecnicos.map((t) => `<option value="${esc(t)}" ${t === l.tecnico ? 'selected' : ''}>${esc(t)}</option>`).join('')}
        <option value="${OUTRO}">Outro técnico…</option>
      </select>
      <form class="outra-versao outro-tecnico" hidden>
        <label for="tecnico-novo">Nome</label>
        <input id="tecnico-novo" maxlength="60" autocomplete="off" />
        <button type="submit">Salvar técnico</button>
      </form>
    </section>

    <section>
      <h3>Sistema do cliente</h3>
      <div class="opcoes-hosp" role="radiogroup" aria-label="Sistema">
        ${ctx.sistemas.map((s) => `<button type="button" role="radio" data-novo-sistema="${s.id}" aria-checked="${s.id === l.sistemaId}">${esc(s.nome)}</button>`).join('')}
      </div>
      <p class="sub">Ao trocar o sistema, a versão volta para "sem informação".</p>
    </section>

    <section>
${l.cancelado ? '<p class="sub"><strong>Cliente cancelado.</strong> Desmarque "Cliente cancelou" abaixo para voltar a marcar a situação.</p>' : sistema?.marcacao_simples ? simples : porVersao}
    </section>

    <section>
      <h3>Fiscal</h3>
      <label class="marca-fiscal"><input type="checkbox" data-marca="politica_fiscal" ${l.politicaFiscal ? 'checked' : ''} /> Migrado para política fiscal</label>
      <label class="marca-fiscal"><input type="checkbox" data-marca="danfe_novo" ${l.danfeNovo ? 'checked' : ''} /> DANFE novo colocado</label>
    </section>

    <section>
      <h3>Hospedagem do cliente</h3>
      <div class="opcoes-hosp" role="radiogroup" aria-label="Hospedagem">
        <button type="button" role="radio" data-hosp="auto" aria-checked="${hosp === 'auto'}">Como na lista${esc(autoTexto)}</button>
        <button type="button" role="radio" data-hosp="local" aria-checked="${hosp === 'local'}">Local</button>
        <button type="button" role="radio" data-hosp="nuvem" aria-checked="${hosp === 'nuvem'}">Nuvem</button>
      </div>
      <p class="sub">"Como na lista" segue a divisão de clientes por técnico. Local ou Nuvem escolhido aqui vale até voltar para "Como na lista".</p>
    </section>

    <section>
      <h3>Cancelamento</h3>
      <label class="marca-fiscal"><input type="checkbox" data-cancelado ${l.cancelado ? 'checked' : ''} /> Cliente cancelou</label>
      <p class="sub">Sai da lista e das contagens. Fica em "Cancelados", com o histórico, e dá para desfazer.</p>
    </section>

    <p class="mensagem" role="status"></p>

    <section>
      <h3>Histórico</h3>
      <ol class="historico"><li class="sub">Carregando…</li></ol>
    </section>`;

  document.body.append(dlg);
  dlg.addEventListener('close', () => dlg.remove());
  dlg.showModal();

  const msg = dlg.querySelector<HTMLParagraphElement>('.mensagem')!;
  const ocupado = (sim: boolean) => dlg.querySelectorAll<HTMLButtonElement | HTMLInputElement | HTMLSelectElement>('button:not(.fechar), [data-marca], [data-cancelado], #tecnico-cliente').forEach((b) => (b.disabled = sim));

  async function salvarVersao(versao: string) {
    if (!versaoValida(versao)) { msg.textContent = mensagemErro({ message: 'versao_invalida' }); return; }
    ocupado(true);
    msg.textContent = 'Salvando…';
    const { data, error } = await supabase.rpc('marcar_versao', { p_instalacao_id: l.instalacaoId, p_versao: versao });
    ocupado(false);
    if (error) { msg.textContent = mensagemErro(error); return; }
    ctx.aoSalvar({ instalacao: data });
    dlg.close();
  }

  async function salvarSituacao(rpc: 'marcar_situacao' | 'marcar_zenthor', desfazer: boolean) {
    ocupado(true);
    msg.textContent = 'Salvando…';
    const { data, error } = rpc === 'marcar_zenthor' && !desfazer
      ? await supabase.rpc('marcar_zenthor', { p_instalacao_id: l.instalacaoId })
      : await supabase.rpc('marcar_situacao', { p_instalacao_id: l.instalacaoId, p_situacao: desfazer ? 'sem_informacao' : 'atualizado' });
    ocupado(false);
    if (error) { msg.textContent = mensagemErro(error); return; }
    ctx.aoSalvar({ instalacao: data });
    dlg.close();
  }

  async function salvarSistema(id: number) {
    if (id === l.sistemaId) return;
    ocupado(true);
    msg.textContent = 'Salvando…';
    const { data, error } = await supabase.rpc('definir_sistema', { p_instalacao_id: l.instalacaoId, p_sistema_id: id });
    ocupado(false);
    if (error) { msg.textContent = mensagemErro(error); return; }
    ctx.aoSalvar({ instalacao: data });
    dlg.close();
    ctx.reabrir();
  }

  const selTecnico = dlg.querySelector<HTMLSelectElement>('#tecnico-cliente')!;
  const formTecnico = dlg.querySelector<HTMLFormElement>('.outro-tecnico')!;
  let tecnicoAtual = l.tecnico ?? '';

  async function salvarTecnico(nome: string) {
    ocupado(true);
    msg.textContent = 'Salvando…';
    const { data, error } = await supabase.rpc('definir_tecnico', { p_instalacao_id: l.instalacaoId, p_tecnico: nome });
    ocupado(false);
    if (error) { selTecnico.value = tecnicoAtual; msg.textContent = mensagemErro(error); return; }
    tecnicoAtual = data.tecnico ?? '';
    if (![...selTecnico.options].some((o) => o.value === tecnicoAtual)) selTecnico.add(new Option(tecnicoAtual, tecnicoAtual), selTecnico.options.length - 1);
    selTecnico.value = tecnicoAtual;
    formTecnico.hidden = true;
    ctx.aoSalvar({ tecnico: data.tecnico });
    msg.textContent = 'Técnico salvo.';
  }

  selTecnico.addEventListener('change', () => {
    formTecnico.hidden = selTecnico.value !== OUTRO;
    if (formTecnico.hidden) void salvarTecnico(selTecnico.value);
    else formTecnico.querySelector('input')!.focus();
  });
  formTecnico.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const nome = formTecnico.querySelector('input')!.value.trim();
    if (nome) void salvarTecnico(nome);
    else msg.textContent = 'Digite o nome do técnico.';
  });

  async function salvarMarca(caixa: HTMLInputElement) {
    const valor = caixa.checked;
    ocupado(true);
    msg.textContent = 'Salvando…';
    const { data, error } = await supabase.rpc('definir_marca', { p_instalacao_id: l.instalacaoId, p_marca: caixa.dataset.marca, p_valor: valor });
    ocupado(false);
    if (error) { caixa.checked = !valor; msg.textContent = mensagemErro(error); return; }
    ctx.aoSalvar({ instalacao: data });
    msg.textContent = 'Salvo.';
  }

  async function salvarCancelado(caixa: HTMLInputElement) {
    const valor = caixa.checked;
    ocupado(true);
    msg.textContent = 'Salvando…';
    const { data, error } = await supabase.rpc('definir_cancelado', { p_instalacao_id: l.instalacaoId, p_valor: valor });
    ocupado(false);
    if (error) { caixa.checked = !valor; msg.textContent = mensagemErro(error); return; }
    ctx.aoSalvar({ cancelado: data.cancelado });
    dlg.close();
    if (!valor) ctx.reabrir();
  }

  async function salvarHospedagem(valor: 'auto' | 'local' | 'nuvem') {
    ocupado(true);
    msg.textContent = 'Salvando…';
    const p_nuvem = valor === 'auto' ? null : valor === 'nuvem';
    const { data, error } = await supabase.rpc('definir_nuvem', { p_cliente_id: l.clienteId, p_nuvem });
    ocupado(false);
    if (error) { msg.textContent = mensagemErro(error); return; }
    ctx.aoSalvar({ nuvemManual: data.nuvem_manual, nuvem: data.nuvem });
    dlg.querySelectorAll<HTMLButtonElement>('[data-hosp]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.hosp === valor)));
    msg.textContent = 'Hospedagem salva.';
  }

  dlg.addEventListener('click', (ev) => {
    const b = (ev.target as HTMLElement).closest<HTMLButtonElement>('button');
    if (!b) return;
    if (b.dataset.novoSistema) void salvarSistema(Number(b.dataset.novoSistema));
    else if (b.dataset.zenthor !== undefined) void salvarSituacao('marcar_zenthor', st === 'migrar_zenthor');
    else if (b.dataset.situacao !== undefined) void salvarSituacao('marcar_situacao', st === 'atualizado');
    else if (b.dataset.versao) void salvarVersao(b.dataset.versao);
    else if (b.dataset.hosp) void salvarHospedagem(b.dataset.hosp as 'auto' | 'local' | 'nuvem');
  });
  dlg.addEventListener('change', (ev) => {
    const caixa = ev.target as HTMLInputElement;
    if (caixa.dataset.marca) void salvarMarca(caixa);
    else if (caixa.dataset.cancelado !== undefined) void salvarCancelado(caixa);
  });
  dlg.querySelector<HTMLFormElement>('.outra-versao:not(.outro-tecnico)')?.addEventListener('submit', (ev) => {
    ev.preventDefault();
    void salvarVersao(dlg.querySelector<HTMLInputElement>('#versao-livre')!.value.trim());
  });

  void (async () => {
    const lista = dlg.querySelector('.historico')!;
    const { data, error } = await supabase
      .from('marcacoes')
      .select('versao_anterior, versao_nova, evento, autor, criado_em')
      .eq('instalacao_id', l.instalacaoId)
      .order('criado_em', { ascending: false })
      .limit(10);
    if (error) { lista.innerHTML = `<li class="sub">Não foi possível carregar o histórico.</li>`; return; }
    const itens = data as Marcacao[];
    lista.innerHTML = itens.length
      ? itens.map((m) => `<li><strong>${esc(m.evento ?? m.versao_nova)}</strong>${m.versao_anterior ? ` (antes ${esc(m.versao_anterior)})` : ''}
          <span class="sub">${esc(dataCurta(m.criado_em))}, ${esc(autores.get(m.autor) ?? m.autor)}</span></li>`).join('')
      : '<li class="sub">Nenhuma marcação ainda.</li>';
  })();
}
