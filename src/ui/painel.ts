import { filtrar, hospedagemDe, montarLinhas, totais, type Criterios, type LinhaComStatus } from '../lib/filtro.ts';
import { ordenarVersoes, type ResultadoStatus } from '../lib/status.ts';
import { supabase } from '../supabase.ts';
import type { Dados } from './dados.ts';
import { dataCurta, esc, formatarCnpj, haQuanto } from './html.ts';
import { abrirMarcacao } from './marcar.ts';

interface Estado {
  dados: Dados;
  linhas: LinhaComStatus[];
  criterios: Criterios;
  autores: Map<string, string>;
  email: string;
}

const SEM_TECNICO = '__sem_tecnico__';

const NOME_STATUS = {
  atualizado: 'Atualizados',
  desatualizado: 'Desatualizados',
  sem_informacao: 'Sem informação',
} as const;

function textoSituacao(r: ResultadoStatus): string {
  switch (r.status) {
    case 'atualizado':
      return r.naoPublicada ? 'Atualizado (versão ainda não publicada)' : 'Atualizado';
    case 'desatualizado':
      if (r.anteriorA) return `Anterior a ${r.anteriorA}`;
      return r.atras === 1 ? '1 versão atrás' : `${r.atras} versões atrás`;
    case 'sem_informacao':
      return 'Sem informação';
    case 'sem_referencia':
      return 'Sem versão publicada';
  }
}

function versoesPorSistema(d: Dados): Map<number, string[]> {
  const m = new Map<number, string[]>();
  for (const v of d.versoes) m.set(v.sistema_id, [...(m.get(v.sistema_id) ?? []), v.versao]);
  return m;
}

/** Régua: distribuição dos clientes de um sistema por versão instalada. */
function regua(e: Estado, sistemaId: number, nome: string): string {
  const conhecidas = ordenarVersoes(versoesPorSistema(e.dados).get(sistemaId) ?? []);
  const doSistema = filtrar(e.linhas, { sistemaId, hospedagem: e.criterios.hospedagem });
  const total = doSistema.length;
  if (total === 0) return '';

  const contagem = new Map<string | null, number>();
  for (const l of doSistema) contagem.set(l.versao, (contagem.get(l.versao) ?? 0) + 1);
  const instaladas = ordenarVersoes([...contagem.keys()].filter((v): v is string => v != null));

  const publicada = e.dados.versoes
    .filter((v) => v.sistema_id === sistemaId && v.versao === conhecidas[0])
    .map((v) => v.vista_em)[0] ?? null;

  const segmentos = instaladas.map((v) => {
    const r = doSistema.find((l) => l.versao === v)!.resultado;
    const nivel = r.status === 'atualizado' ? 0 : Math.min(r.atras ?? 4, 4);
    return { versao: v as string | null, n: contagem.get(v)!, classe: nivel === 0 ? 'nivel-0' : `nivel-${nivel}`, rotulo: `${v}: ${contagem.get(v)} (${textoSituacao(r).toLowerCase()})` };
  });
  if (contagem.has(null)) {
    segmentos.push({ versao: null, n: contagem.get(null)!, classe: 'sem-info', rotulo: `Sem informação: ${contagem.get(null)}` });
  }

  const ativo = e.criterios.sistemaId === sistemaId;
  const atualizados = doSistema.filter((l) => l.resultado.status === 'atualizado').length;
  const pct = Math.round((atualizados / total) * 100);

  return `
    <section class="regua" aria-label="Distribuição de versões do ${esc(nome)}">
      <div class="regua-titulo">
        <h2>${esc(nome)}</h2>
        <p>${conhecidas[0]
          ? `Última versão <strong>${esc(conhecidas[0])}</strong>, vista no Dropbox ${esc(haQuanto(publicada))}.`
          : 'Nenhuma versão encontrada no Dropbox ainda.'}</p>
        <p class="regua-pct"><strong>${pct}%</strong> na última versão (${atualizados} de ${total})</p>
      </div>
      <div class="barra" role="group">
        ${segmentos.map((s) => {
          const selecionado = ativo && e.criterios.versao === s.versao;
          return `<button type="button" class="seg ${s.classe}${selecionado ? ' selecionado' : ''}"
            style="flex-grow:${s.n}" data-sistema="${sistemaId}" data-versao="${s.versao ?? ''}"
            title="${esc(s.rotulo)}" aria-pressed="${selecionado}">
            <span>${s.n / total > 0.06 ? esc(s.versao ?? 'sem info') : ''}</span></button>`;
        }).join('')}
      </div>
    </section>`;
}

function linhaTabela(l: LinhaComStatus, autores: Map<string, string>): string {
  const r = l.resultado;
  const autor = l.marcadoPor ? autores.get(l.marcadoPor) ?? l.marcadoPor : '';
  return `<tr class="st-${r.status}" data-instalacao="${l.instalacaoId}">
    <td class="cliente"><button type="button" class="abrir" data-abrir="${l.instalacaoId}"
      aria-label="Marcar versão de ${esc(l.fantasia || l.nome)} no ${esc(l.sistema)}"><span class="nome">${esc(l.fantasia || l.nome)}</span>${l.fantasia ? `<span class="razao">${esc(l.nome)}</span>` : ''}${l.grupo ? `<span class="grupo">${esc(l.grupo)}</span>` : ''}</button>${l.observacao ? `<span class="obs">${esc(l.observacao)}</span>` : ''}</td>
    <td>${l.tecnico ? esc(l.tecnico) : '<span class="fraco">sem técnico</span>'}</td>
    <td class="num">${esc(formatarCnpj(l.cnpj))}</td>
    <td>${esc(l.sistema)}</td>
    <td>${l.nuvem == null ? '<span class="fraco">a definir</span>' : l.nuvem ? 'Nuvem' : 'Local'}${l.nuvemManual != null ? ' <span class="manual" title="Definido à mão no painel">manual</span>' : ''}</td>
    <td class="num">${esc(l.versao ?? '')}</td>
    <td class="situacao"><span class="marca" aria-hidden="true"></span>${esc(textoSituacao(r))}</td>
    <td class="quando">${l.marcadoEm ? `${esc(dataCurta(l.marcadoEm))} <span class="autor">${esc(autor)}</span>` : ''}</td>
  </tr>`;
}

function rodape(e: Estado): string {
  const item = (fonte: 'dropbox' | 'nexus', rotulo: string) => {
    const s = e.dados.sincronizacoes.find((x) => x.fonte === fonte);
    const erro = s?.ultimo_erro && (!s.ultima_ok || s.ultimo_erro_em! > s.ultima_ok)
      ? ` <span class="erro">Falhou ${esc(haQuanto(s.ultimo_erro_em))}: ${esc(s.ultimo_erro)}</span>` : '';
    return `<span>${rotulo} ${esc(haQuanto(s?.ultima_ok ?? null))}.${erro}</span>`;
  };
  return `${item('dropbox', 'Versões lidas do Dropbox')} <span>Clientes da divisão por técnico.</span>`;
}

export function telaPainel(raiz: HTMLElement, dados: Dados, email: string, autores: Map<string, string>) {
  const e: Estado = { dados, linhas: [], criterios: {}, autores, email };

  raiz.innerHTML = `
    <header class="topo">
      <h1>Painel de atualizações</h1>
      <span class="ao-vivo" data-conectado="false" role="status"><span class="ponto" aria-hidden="true"></span><span class="txt-on">Ao vivo</span><span class="txt-off">Reconectando…</span></span>
      <div class="hospedagem" role="radiogroup" aria-label="Local ou nuvem"></div>
      <select id="tecnico" aria-label="Técnico"></select>
      <input id="busca" type="search" placeholder="Buscar cliente, grupo ou CNPJ" aria-label="Buscar cliente, grupo ou CNPJ" />
      <span class="usuario">${esc(email)} <button type="button" id="sair" class="link">Sair</button></span>
    </header>
    <div id="reguas"></div>
    <nav class="filtros" aria-label="Filtrar por situação"></nav>
    <div class="tabela-wrap">
      <table>
        <thead><tr><th>Cliente</th><th>Técnico</th><th>CNPJ / CPF</th><th>Sistema</th><th>Hospedagem</th><th>Versão</th><th>Situação</th><th>Marcado em</th></tr></thead>
        <tbody></tbody>
      </table>
      <p class="vazio" hidden></p>
    </div>
    <footer class="rodape"></footer>`;

  const $ = <T extends HTMLElement>(s: string) => raiz.querySelector<T>(s)!;
  const busca = $<HTMLInputElement>('#busca');

  function desenhar() {
    const c = e.criterios;
    const visiveis = filtrar(e.linhas, c);
    const baseContagem = filtrar(e.linhas, { ...c, status: undefined });
    const t = totais(baseContagem);
    // Local/Nuvem conta clientes, não linhas (um cliente pode ter vários sistemas).
    const clientes = new Map<string, string>();
    for (const l of filtrar(e.linhas, { ...c, hospedagem: undefined, status: undefined })) clientes.set(l.clienteId, hospedagemDe(l.nuvem));
    const conta = (h: string) => [...clientes.values()].filter((x) => x === h).length;
    const tHosp = { total: clientes.size, nuvem: conta('nuvem'), local: conta('local'), indefinido: conta('indefinido') };

    $('.hospedagem').innerHTML = ([
      [undefined, 'Todos', tHosp.total], ['local', 'Local', tHosp.local], ['nuvem', 'Nuvem', tHosp.nuvem], ['indefinido', 'A definir', tHosp.indefinido],
    ] as const).map(([v, r, n]) =>
      `<button type="button" role="radio" aria-checked="${c.hospedagem === v}" data-hospedagem="${v ?? ''}"
        title="${n} clientes">${r} <span class="num">${n}</span></button>`,
    ).join('');

    // Técnicos: contagem de clientes de cada um, respeitando os outros filtros.
    const porTecnico = new Map<string | null, Set<string>>();
    for (const l of filtrar(e.linhas, { ...c, tecnico: undefined, status: undefined })) {
      const k = l.tecnico ?? null;
      if (!porTecnico.has(k)) porTecnico.set(k, new Set());
      porTecnico.get(k)!.add(l.clienteId);
    }
    const nomes = [...new Set(e.linhas.map((l) => l.tecnico ?? null))]
      .sort((a, b) => (a == null ? 1 : b == null ? -1 : a.localeCompare(b, 'pt-BR')));
    const valorTec = c.tecnico === undefined ? '' : c.tecnico === null ? SEM_TECNICO : c.tecnico;
    $('#tecnico').innerHTML = `<option value="">Todos os técnicos</option>` + nomes.map((n) =>
      `<option value="${esc(n ?? SEM_TECNICO)}" ${(n ?? SEM_TECNICO) === valorTec ? 'selected' : ''}>${esc(n ?? 'Sem técnico')} (${porTecnico.get(n)?.size ?? 0})</option>`,
    ).join('');

    $('#reguas').innerHTML = e.dados.sistemas.map((s) => regua(e, s.id, s.nome)).join('');

    const filtroAtivo = c.sistemaId != null
      ? `<span class="chip">${esc(e.dados.sistemas.find((s) => s.id === c.sistemaId)?.nome)}${c.versao !== undefined ? ` em ${esc(c.versao ?? 'sem informação')}` : ''}
         <button type="button" class="link" data-limpar>limpar</button></span>` : '';
    $('.filtros').innerHTML = `
      <button type="button" data-status="" aria-pressed="${!c.status}">Todos <span class="num">${t.total}</span></button>
      ${(Object.keys(NOME_STATUS) as (keyof typeof NOME_STATUS)[]).map((k) =>
        `<button type="button" class="f-${k}" data-status="${k}" aria-pressed="${c.status === k}">${NOME_STATUS[k]} <span class="num">${t[k]}</span></button>`,
      ).join('')}
      ${filtroAtivo}`;

    $('tbody').innerHTML = visiveis.map((l) => linhaTabela(l, e.autores)).join('');
    const vazio = $<HTMLParagraphElement>('.vazio');
    vazio.hidden = visiveis.length > 0;
    vazio.textContent = c.busca ? `Nenhum cliente encontrado para "${c.busca}".` : 'Nenhum cliente nesta combinação de filtros.';
    $('.rodape').innerHTML = rodape(e);
  }

  function atualizarDados(d: Dados) {
    e.dados = d;
    const vps = versoesPorSistema(d);
    e.linhas = montarLinhas(d.linhas, vps).sort((a, b) => (a.fantasia || a.nome).localeCompare(b.fantasia || b.nome, 'pt-BR', { numeric: true }) || a.sistema.localeCompare(b.sistema));
    desenhar();
  }

  raiz.addEventListener('click', (ev) => {
    const alvo = (ev.target as HTMLElement).closest<HTMLElement>('button');
    if (!alvo) return;
    const c = e.criterios;
    if (alvo.id === 'sair') { void supabase.auth.signOut(); return; }
    if (alvo.dataset.abrir) {
      const linha = e.linhas.find((l) => l.instalacaoId === Number(alvo.dataset.abrir));
      if (!linha) return;
      abrirMarcacao({
        linha,
        conhecidas: versoesPorSistema(e.dados).get(linha.sistemaId) ?? [],
        autores: e.autores,
        aoSalvar: (m) => aplicar((d) => {
          for (const x of d.linhas) {
            if (x.instalacaoId === linha.instalacaoId && m.versao !== undefined) {
              x.versao = m.versao; x.marcadoPor = m.marcadoPor ?? x.marcadoPor; x.marcadoEm = m.marcadoEm ?? x.marcadoEm;
            }
            if (x.clienteId === linha.clienteId && m.nuvem !== undefined) { x.nuvem = m.nuvem; x.nuvemManual = m.nuvemManual ?? null; }
          }
        }),
      });
      return;
    }
    if (alvo.dataset.hospedagem !== undefined) c.hospedagem = (alvo.dataset.hospedagem || undefined) as Criterios['hospedagem'];
    else if (alvo.dataset.status !== undefined) c.status = (alvo.dataset.status || undefined) as Criterios['status'];
    else if (alvo.dataset.limpar !== undefined) { delete c.sistemaId; delete c.versao; }
    else if (alvo.dataset.sistema) {
      const sistemaId = Number(alvo.dataset.sistema);
      const versao = alvo.dataset.versao || null;
      if (c.sistemaId === sistemaId && c.versao === versao) { delete c.sistemaId; delete c.versao; }
      else { c.sistemaId = sistemaId; c.versao = versao; c.status = undefined; }
    } else return;
    desenhar();
  });

  $<HTMLSelectElement>('#tecnico').addEventListener('change', (ev) => {
    const v = (ev.target as HTMLSelectElement).value;
    e.criterios.tecnico = v === '' ? undefined : v === SEM_TECNICO ? null : v;
    desenhar();
  });

  let espera: number | undefined;
  busca.addEventListener('input', () => {
    clearTimeout(espera);
    espera = window.setTimeout(() => { e.criterios.busca = busca.value; desenhar(); }, 120);
  });

  /** Muda os dados em memória e redesenha (usado pela marcação e pelo tempo real). */
  function aplicar(mudar: (d: Dados) => void) {
    mudar(e.dados);
    atualizarDados(e.dados);
  }

  atualizarDados(dados);
  return { aplicar, substituir: atualizarDados, dados: () => e.dados };
}

export type Painel = ReturnType<typeof telaPainel>;
