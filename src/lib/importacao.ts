// Transforma as linhas da "Divisão de clientes por técnico" em SQL de importação.
// A importação é repetível: o id do cliente vem de uma chave estável (documento + fantasia),
// atualiza os dados da lista e preserva o que foi feito no painel (versão marcada, técnico e hospedagem à mão, oculto).

export interface LinhaLista {
  tecnico: string | null;
  grupo: string;
  razao: string;
  fantasia: string;
  cnpj: string;
  tipo: string;
  obs?: string;
}

export interface ClienteImportado {
  chave: string;
  nome: string;
  fantasia: string | null;
  cnpj: string | null;
  nuvem: boolean | null;
  tecnico: string | null;
  grupo: string | null;
  observacao: string | null;
}

const vazio = (s: string | undefined | null) => (s ?? '').replace(/\s+/g, ' ').trim() || null;

export function hospedagemDoTipo(tipo: string): boolean | null {
  const t = tipo.trim().toUpperCase();
  if (t === 'CLOUD' || t === 'NUVEM') return true;
  if (t === 'LOCAL') return false;
  return null;
}

/** Chave estável: documento + fantasia (o mesmo CNPJ pode aparecer com duas bases, ex.: "LOJA X" e "LOJA X - (DG)"). */
export function chaveDoCliente(l: { cnpj: string | null; fantasia: string | null; nome: string }): string {
  const nome = (l.fantasia ?? l.nome).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
  return `${l.cnpj ?? ''}|${nome}`;
}

export function clientesDaLista(linhas: LinhaLista[]): ClienteImportado[] {
  const porChave = new Map<string, ClienteImportado>();
  for (const l of linhas) {
    const base = {
      nome: vazio(l.razao) ?? vazio(l.fantasia)!,
      fantasia: vazio(l.fantasia),
      cnpj: l.cnpj.replace(/\D/g, '') || null,
    };
    const c: ClienteImportado = {
      ...base,
      chave: chaveDoCliente(base),
      nuvem: hospedagemDoTipo(l.tipo),
      tecnico: vazio(l.tecnico),
      grupo: vazio(l.grupo),
      observacao: vazio(l.obs),
    };
    if (!porChave.has(c.chave)) porChave.set(c.chave, c);
  }
  return [...porChave.values()];
}

const lit = (v: string | boolean | null) =>
  v === null ? 'null' : typeof v === 'boolean' ? String(v) : `'${v.replace(/'/g, "''")}'`;

/**
 * SQL de uma linha só (o CLI do Supabase não aceita várias linhas em `db query`).
 * Cria/atualiza os clientes e dá a quem ainda não tem sistema uma instalação "sem informação" do SCG-WIN.
 */
export function sqlImportacao(clientes: ClienteImportado[]): string {
  const valores = clientes
    .map((c) => `(md5(${lit(c.chave)})::uuid,${lit(c.nome)},${lit(c.fantasia)},${lit(c.cnpj)},${lit(c.nuvem)}::boolean,${lit(c.tecnico)},${lit(c.grupo)},${lit(c.observacao)})`)
    .join(',');
  return [
    'begin;',
    `insert into public.clientes (id,nome,fantasia,cnpj,nuvem_auto,tecnico,grupo,observacao) values ${valores}`,
    'on conflict (id) do update set nome=excluded.nome,fantasia=excluded.fantasia,cnpj=excluded.cnpj,nuvem_auto=excluded.nuvem_auto,tecnico=case when clientes.tecnico_manual then clientes.tecnico else excluded.tecnico end,grupo=excluded.grupo,observacao=excluded.observacao,sincronizado_em=now();',
    "insert into public.instalacoes (cliente_id,sistema_id) select c.id,s.id from public.clientes c join public.sistemas s on s.nome='SCG-WIN' where not exists (select 1 from public.instalacoes i where i.cliente_id=c.id);",
    'commit;',
  ].join(' ');
}
