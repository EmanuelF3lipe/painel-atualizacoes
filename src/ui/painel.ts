import { filtrar, hospedagemDe, montarLinhas, progressoPorTecnico, totais, type Criterios, type LinhaComStatus, type MarcaFiltro } from '../lib/filtro.ts';
import { ordenarVersoes, type ResultadoStatus } from '../lib/status.ts';
import { supabase } from '../supabase.ts';
import { camposDaInstalacao, type Dados, type Sistema } from './dados.ts';
import { dataCurta, esc, formatarCnpj, haQuanto } from './html.ts';
import { assinatura } from './login.ts';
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
  atrasado: 'Atrasados',
  desatualizado: 'Desatualizados',
  sem_informacao: 'Sem informação',
  migrar_zenthor: 'Para migrar',
  cancelado: 'Cancelados',
} as const;

function textoSituacao(r: ResultadoStatus, sistema?: Sistema): string {
  switch (r.status) {
    case 'atualizado':
      return r.naoPublicada ? 'Atualizado (versão ainda não publicada)' : sistema?.rotulo_atualizado ?? 'Atualizado';
    case 'atrasado':
      return r.atras === 1 ? 'Atrasado, 1 versão atrás' : `Atrasado, ${r.atras} versões atrás`;
    case 'desatualizado':
      if (r.anteriorA) return `Anterior a ${r.anteriorA}`;
      return r.atras === 1 ? '1 versão atrás' : `${r.atras} versões atrás`;
    case 'sem_informacao':
      return 'Sem informação';
    case 'sem_referencia':
      return 'Sem versão publicada';
    case 'migrar_zenthor':
      return sistema?.rotulo_migrar ?? 'Migrar';
    case 'cancelado':
      return 'Cancelado';
  }
}

function versoesPorSistema(d: Dados): Map<number, string[]> {
  const m = new Map<number, string[]>();
  for (const v of d.versoes) m.set(v.sistema_id, [...(m.get(v.sistema_id) ?? []), v.versao]);
  return m;
}

function alvosPorSistema(d: Dados): Map<number, string | null> {
  return new Map(d.sistemas.map((s) => [s.id, s.versao_alvo]));
}

const pct = (n: number, total: number) => (total ? Math.round((n / total) * 100) : 0);

/** Barra de um técnico (ou do total): atualizado, atrasado, desatualizado e sem informação, nessa ordem. */
function barraProgresso(p: { total: number; atualizado: number; atrasado: number; desatualizado: number; sem_informacao: number }): string {
  return (['atualizado', 'atrasado', 'desatualizado', 'sem_informacao'] as const)
    .filter((k) => p[k] > 0)
    .map((k) => `<span class="pg pg-${k}" style="flex-grow:${p[k]}"></span>`).join('');
}

/** Painel de entrada: quanto falta para cada técnico deixar seus clientes na versão-alvo. */
function progresso(e: Estado): string {
  const c = e.criterios;
  const base = filtrar(e.linhas, { hospedagem: c.hospedagem });
  return e.dados.sistemas.filter((s) => s.versao_alvo).map((s) => {
    const tecnicos = progressoPorTecnico(base, s.id);
    if (!tecnicos.length) return '';
    const soma = tecnicos.reduce((a, t) => ({
      tecnico: null, total: a.total + t.total, atualizado: a.atualizado + t.atualizado, atrasado: a.atrasado + t.atrasado,
      desatualizado: a.desatualizado + t.desatualizado, sem_informacao: a.sem_informacao + t.sem_informacao, noAlvo: a.noAlvo + t.noAlvo,
    }));
    const conhecidas = ordenarVersoes(versoesPorSistema(e.dados).get(s.id) ?? []);
    const opcoes = [...new Set([...conhecidas, s.versao_alvo!])];
    const selTec = c.tecnico === undefined ? undefined : c.tecnico ?? SEM_TECNICO;
    return `
    <section class="progresso" aria-labelledby="progresso-${s.id}">
      <div class="progresso-topo">
        <div>
          <h2 id="progresso-${s.id}">${esc(s.nome)} até a versão-alvo</h2>
          <p class="progresso-alvo">
            <label for="alvo-${s.id}">Alvo</label>
            <select id="alvo-${s.id}" data-alvo="${s.id}">${opcoes.map((v) =>
              `<option value="${esc(v)}" ${v === s.versao_alvo ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select>
            ${conhecidas[0] ? `<span>Última publicada: <strong>${esc(conhecidas[0])}</strong></span>` : ''}
          </p>
        </div>
        <p class="progresso-geral"><strong>${pct(soma.noAlvo, soma.total)}%</strong>
          <span>dos clientes no alvo ou acima<br>${soma.noAlvo} de ${soma.total}${c.hospedagem ? ` (${c.hospedagem === 'indefinido' ? 'hospedagem a definir' : c.hospedagem})` : ''}</span></p>
      </div>
      <ul class="legenda">
        <li><span class="pg pg-atualizado"></span>Atualizado${conhecidas[0] ? ` (${esc(conhecidas[0])})` : ''}</li>
        <li><span class="pg pg-atrasado"></span>Atrasado: no alvo, falta a última</li>
        <li><span class="pg pg-desatualizado"></span>Desatualizado: abaixo do alvo</li>
        <li><span class="pg pg-sem_informacao"></span>Sem informação</li>
      </ul>
      <ol class="tecnicos">
        ${tecnicos.map((t) => {
          const chave = t.tecnico ?? SEM_TECNICO;
          const ativo = selTec === chave;
          const titulo = `${t.atualizado} atualizados, ${t.atrasado} atrasados, ${t.desatualizado} desatualizados, ${t.sem_informacao} sem informação`;
          return `<li><button type="button" class="tecnico${ativo ? ' ativo' : ''}" data-tec="${esc(chave)}" aria-pressed="${ativo}" title="${titulo}">
            <span class="tec-nome">${esc(t.tecnico ?? 'Sem técnico')}</span>
            <span class="tec-barra">${barraProgresso(t)}</span>
            <span class="tec-pct">${pct(t.noAlvo, t.total)}%</span>
            <span class="tec-conta">${t.noAlvo} de ${t.total}${t.desatualizado ? `, <span class="falta">${t.desatualizado} abaixo</span>` : ''}</span>
          </button></li>`;
        }).join('')}
      </ol>
    </section>`;
  }).join('');
}

/** Régua: distribuição dos clientes de um sistema por versão instalada. */
function regua(e: Estado, sistemaId: number, nome: string): string {
  const conhecidas = ordenarVersoes(versoesPorSistema(e.dados).get(sistemaId) ?? []);
  const doSistema = filtrar(e.linhas, { sistemaId, hospedagem: e.criterios.hospedagem });
  if (!doSistema.length) return '';
  const total = doSistema.length;

  const contagem = new Map<string | null, number>();
  for (const l of doSistema) contagem.set(l.versao, (contagem.get(l.versao) ?? 0) + 1);
  const instaladas = ordenarVersoes([...contagem.keys()].filter((v): v is string => v != null));

  const publicada = e.dados.versoes
    .filter((v) => v.sistema_id === sistemaId && v.versao === conhecidas[0])
    .map((v) => v.vista_em)[0] ?? null;

  const segmentos = instaladas.map((v) => {
    const r = doSistema.find((l) => l.versao === v)!.resultado;
    const nivel = r.status === 'atualizado' ? 0 : Math.min(r.atras ?? 4, 4);
    const classe = r.status === 'atrasado' ? 'nivel-atrasado' : nivel === 0 ? 'nivel-0' : `nivel-${nivel}`;
    return { versao: v as string | null, n: contagem.get(v)!, classe, rotulo: `${v}: ${contagem.get(v)} (${textoSituacao(r).toLowerCase()})` };
  });
  if (contagem.has(null)) {
    segmentos.push({ versao: null, n: contagem.get(null)!, classe: 'sem-info', rotulo: `Sem informação: ${contagem.get(null)}` });
  }

  const ativo = e.criterios.sistemaId === sistemaId;
  const atualizados = doSistema.filter((l) => l.resultado.status === 'atualizado').length;
  const pctUltima = pct(atualizados, total);

  return `
    <section class="regua" aria-label="Distribuição de versões do ${esc(nome)}">
      <div class="regua-titulo">
        <h2>${esc(nome)}</h2>
        <p>${conhecidas[0]
          ? `Última versão <strong>${esc(conhecidas[0])}</strong>, vista no Dropbox ${esc(haQuanto(publicada))}.`
          : 'Nenhuma versão encontrada no Dropbox ainda.'}</p>
        <p class="regua-pct"><strong>${pctUltima}%</strong> na última versão (${atualizados} de ${total})</p>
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

const ORDEM_CARTAO = ['migrar_zenthor', 'atualizado', 'desatualizado', 'sem_informacao', 'sem_referencia'] as const;

/** Cartões dos sistemas sem versão: quantos faltam migrar (juntos por destino) ou atualizar. Cada número filtra a tabela. */
function cartoes(e: Estado): string {
  const c = e.criterios;
  const base = filtrar(e.linhas, { hospedagem: c.hospedagem, tecnico: c.tecnico });
  const grupos = new Map<string, Sistema[]>();
  for (const s of e.dados.sistemas) {
    if (!s.marcacao_simples) continue;
    // "Migrar" sozinho não diz o destino, então o sistema fica no próprio cartão.
    const chave = s.rotulo_migrar && s.rotulo_migrar !== 'Migrar' ? s.rotulo_migrar : s.nome;
    grupos.set(chave, [...(grupos.get(chave) ?? []), s]);
  }
  const de = (n: number) => (n === 1 ? 'cliente' : 'clientes');

  const html = [...grupos].map(([chave, sistemas]) => {
    const linhas = base.filter((l) => sistemas.some((s) => s.id === l.sistemaId));
    const migra = !!sistemas[0].rotulo_migrar;
    const feitos = linhas.filter((l) => l.resultado.status === 'atualizado').length;
    const falta = migra ? linhas.filter((l) => l.resultado.status === 'migrar_zenthor').length : linhas.length - feitos;
    const titulo = sistemas.length > 1 ? chave : sistemas[0].nome;
    const frase = !linhas.length ? 'Nenhum cliente neste sistema'
      : migra ? `${de(falta)} para migrar, de ${linhas.length}`
      : `${falta === 1 ? 'cliente falta' : 'clientes faltam'} atualizar, de ${linhas.length}`;
    return `
    <article class="cartao">
      <h3>${esc(titulo)}</h3>
      <p class="cartao-total${falta ? '' : ' zerado'}">${linhas.length ? `<strong>${falta}</strong> ` : ''}<span>${frase}</span></p>
      ${linhas.length ? `<ul>${sistemas.map((s) => {
        const doSistema = linhas.filter((l) => l.sistemaId === s.id);
        if (!doSistema.length) return '';
        const rotulo = { migrar_zenthor: 'para migrar', atualizado: s.rotulo_atualizado.startsWith('Migrado') ? 'já migrados' : 'atualizados',
          desatualizado: 'desatualizados', sem_informacao: 'sem marcação', sem_referencia: 'sem versão publicada' };
        const partes = ORDEM_CARTAO.map((st) => ({ st, n: doSistema.filter((l) => l.resultado.status === st).length })).filter((p) => p.n);
        return `<li>${sistemas.length > 1 ? `<span class="cartao-sistema">${esc(s.nome)}</span>` : ''}
          <span class="cartao-barra" aria-hidden="true">${partes.map((p) => `<span class="pg pg-${p.st}" style="flex-grow:${p.n}"></span>`).join('')}</span>
          <span class="cartao-partes">${partes.map((p) => `<button type="button" data-seg-sistema="${s.id}" data-seg-status="${p.st}"
            aria-pressed="${c.sistemaId === s.id && c.status === p.st}"><span class="pg pg-${p.st}" aria-hidden="true"></span><strong>${p.n}</strong> ${rotulo[p.st]}</button>`).join('')}</span></li>`;
      }).join('')}</ul>` : '<p class="sub">Para incluir, abra o cliente na tabela e escolha este sistema.</p>'}
    </article>`;
  }).join('');
  if (!html) return '';
  const quem = c.tecnico === undefined ? '' : ` de ${esc(c.tecnico ?? 'clientes sem técnico')}`;
  return `<section class="cartoes" aria-labelledby="cartoes-titulo"><h2 id="cartoes-titulo">Outros sistemas e migrações${quem}</h2>
    <p class="sub">Clique em um número para ver os clientes.</p><div class="cartoes-grade">${html}</div></section>`;
}

function linhaTabela(l: LinhaComStatus, autores: Map<string, string>, sistema?: Sistema): string {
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
    <td class="situacao"><span class="marca" aria-hidden="true"></span>${esc(textoSituacao(r, sistema))}</td>
    <td class="fiscal">${l.politicaFiscal ? '<span class="selo">Política fiscal</span>' : ''}${l.danfeNovo ? '<span class="selo">DANFE novo</span>' : ''}</td>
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
      ${assinatura('h1')}
      <span class="ao-vivo" data-conectado="false" role="status"><span class="ponto" aria-hidden="true"></span><span class="txt-on">Ao vivo</span><span class="txt-off">Reconectando…</span></span>
      <div class="hospedagem" role="radiogroup" aria-label="Local ou nuvem"></div>
      <select id="sistema" aria-label="Sistema"></select>
      <select id="tecnico" aria-label="Técnico"></select>
      <select id="marca" aria-label="Política fiscal e DANFE">
        <option value="">Fiscal: todos</option>
        <option value="falta_fiscal">Falta política fiscal</option>
        <option value="com_fiscal">Com política fiscal</option>
        <option value="falta_danfe">Falta DANFE novo</option>
        <option value="com_danfe">Com DANFE novo</option>
      </select>
      <input id="busca" type="search" placeholder="Buscar cliente, grupo ou CNPJ" aria-label="Buscar cliente, grupo ou CNPJ" />
      <span class="usuario">${esc(email)} <button type="button" id="sair" class="link">Sair</button></span>
    </header>
    <div id="progresso"></div>
    <div id="reguas"></div>
    <div id="cartoes"></div>
    <nav class="filtros" aria-label="Filtrar por situação"></nav>
    <div class="tabela-wrap">
      <table>
        <thead><tr><th>Cliente</th><th>Técnico</th><th>CNPJ / CPF</th><th>Sistema</th><th>Hospedagem</th><th>Versão</th><th>Situação</th><th>Fiscal</th><th>Marcado em</th></tr></thead>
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
    t.cancelado = filtrar(e.linhas, { ...c, status: 'cancelado' }).length; // fora do total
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

    $('#sistema').innerHTML = `<option value="">Todos os sistemas</option>` + e.dados.sistemas.map((s) =>
      `<option value="${s.id}" ${s.id === c.sistemaId ? 'selected' : ''}>${esc(s.nome)} (${filtrar(e.linhas, { sistemaId: s.id }).length})</option>`).join('');

    $('#progresso').innerHTML = progresso(e);
    $('#reguas').innerHTML = e.dados.sistemas.filter((s) => !s.marcacao_simples).map((s) => regua(e, s.id, s.nome)).join('');
    $('#cartoes').innerHTML = cartoes(e);

    const filtroAtivo = c.sistemaId != null
      ? `<span class="chip">${esc(e.dados.sistemas.find((s) => s.id === c.sistemaId)?.nome)}${c.versao !== undefined ? ` em ${esc(c.versao ?? 'sem informação')}` : ''}
         <button type="button" class="link" data-limpar>limpar</button></span>` : '';
    $('.filtros').innerHTML = `
      <button type="button" data-status="" aria-pressed="${!c.status}">Todos <span class="num">${t.total}</span></button>
      ${(Object.keys(NOME_STATUS) as (keyof typeof NOME_STATUS)[]).map((k) =>
        `<button type="button" class="f-${k}" data-status="${k}" aria-pressed="${c.status === k}">${NOME_STATUS[k]} <span class="num">${t[k]}</span></button>`,
      ).join('')}
      ${filtroAtivo}`;

    const porId = new Map(e.dados.sistemas.map((s) => [s.id, s]));
    $('tbody').innerHTML = visiveis.map((l) => linhaTabela(l, e.autores, porId.get(l.sistemaId))).join('');
    const vazio = $<HTMLParagraphElement>('.vazio');
    vazio.hidden = visiveis.length > 0;
    vazio.textContent = c.busca ? `Nenhum cliente encontrado para "${c.busca}".${t.cancelado && c.status !== 'cancelado' ? ' Há cliente cancelado com essa busca: veja em "Cancelados".' : ''}` : 'Nenhum cliente nesta combinação de filtros.';
    $('.rodape').innerHTML = rodape(e);
  }

  function atualizarDados(d: Dados) {
    e.dados = d;
    const vps = versoesPorSistema(d);
    e.linhas = montarLinhas(d.linhas, vps, alvosPorSistema(d)).sort((a, b) => (a.fantasia || a.nome).localeCompare(b.fantasia || b.nome, 'pt-BR', { numeric: true }) || a.sistema.localeCompare(b.sistema));
    desenhar();
  }

  function abrir(instalacaoId: number) {
    const linha = e.linhas.find((l) => l.instalacaoId === instalacaoId);
    if (!linha) return;
    abrirMarcacao({
      linha,
      conhecidas: versoesPorSistema(e.dados).get(linha.sistemaId) ?? [],
      sistemas: e.dados.sistemas,
      tecnicos: [...new Set(e.linhas.flatMap((l) => l.tecnico ?? []))].sort((a, b) => a.localeCompare(b, 'pt-BR')),
      autores: e.autores,
      reabrir: () => abrir(instalacaoId),
      aoSalvar: (m) => aplicar((d) => {
        for (const x of d.linhas) {
          if (x.instalacaoId === instalacaoId && m.instalacao) {
            const i = m.instalacao;
            Object.assign(x, camposDaInstalacao(i, d.sistemas.find((s) => s.id === i.sistema_id)?.nome ?? x.sistema));
          }
          if (x.clienteId === linha.clienteId && m.tecnico !== undefined) x.tecnico = m.tecnico;
          if (x.clienteId === linha.clienteId && m.cancelado !== undefined) x.cancelado = m.cancelado;
          if (x.clienteId === linha.clienteId && m.nuvem !== undefined) { x.nuvem = m.nuvem; x.nuvemManual = m.nuvemManual ?? null; }
        }
      }),
    });
  }

  raiz.addEventListener('click', (ev) => {
    const alvo = (ev.target as HTMLElement).closest<HTMLElement>('button');
    if (!alvo) return;
    const c = e.criterios;
    if (alvo.id === 'sair') { void supabase.auth.signOut(); return; }
    if (alvo.dataset.abrir) { abrir(Number(alvo.dataset.abrir)); return; }
    if (alvo.dataset.tec !== undefined) {
      const v = alvo.dataset.tec;
      const valor = v === SEM_TECNICO ? null : v;
      c.tecnico = c.tecnico === valor ? undefined : valor;
      desenhar();
      raiz.querySelector('.filtros')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    if (alvo.dataset.hospedagem !== undefined) c.hospedagem = (alvo.dataset.hospedagem || undefined) as Criterios['hospedagem'];
    else if (alvo.dataset.status !== undefined) c.status = (alvo.dataset.status || undefined) as Criterios['status'];
    else if (alvo.dataset.limpar !== undefined) { delete c.sistemaId; delete c.versao; }
    else if (alvo.dataset.segSistema) {
      const id = Number(alvo.dataset.segSistema);
      const status = alvo.dataset.segStatus as Criterios['status'];
      const estava = c.sistemaId === id && c.status === status;
      delete c.versao;
      if (estava) { delete c.sistemaId; delete c.status; } else { c.sistemaId = id; c.status = status; }
    } else if (alvo.dataset.sistema) {
      const sistemaId = Number(alvo.dataset.sistema);
      const versao = alvo.dataset.versao || null;
      if (c.sistemaId === sistemaId && c.versao === versao) { delete c.sistemaId; delete c.versao; }
      else { c.sistemaId = sistemaId; c.versao = versao; c.status = undefined; }
    } else return;
    desenhar();
  });

  raiz.addEventListener('change', async (ev) => {
    const sel = ev.target as HTMLSelectElement;
    if (!sel.dataset.alvo) return;
    const sistemaId = Number(sel.dataset.alvo);
    sel.disabled = true;
    const { data, error } = await supabase.rpc('definir_alvo', { p_sistema_id: sistemaId, p_versao: sel.value });
    sel.disabled = false;
    if (error) { alert(`Não foi possível mudar o alvo: ${error.message}`); desenhar(); return; }
    aplicar((d) => { const s = d.sistemas.find((x) => x.id === sistemaId); if (s) s.versao_alvo = (data as { versao_alvo: string | null }).versao_alvo; });
  });

  $<HTMLSelectElement>('#sistema').addEventListener('change', (ev) => {
    const v = (ev.target as HTMLSelectElement).value;
    delete e.criterios.versao;
    e.criterios.sistemaId = v ? Number(v) : undefined;
    desenhar();
  });
  $<HTMLSelectElement>('#marca').addEventListener('change', (ev) => {
    e.criterios.marca = ((ev.target as HTMLSelectElement).value || undefined) as MarcaFiltro | undefined;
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
