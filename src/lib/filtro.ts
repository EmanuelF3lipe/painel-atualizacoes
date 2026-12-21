import { calcularStatus, type ResultadoStatus, type Status } from './status.ts';

export interface Linha {
  instalacaoId: number;
  clienteId: string;
  nome: string;
  fantasia: string | null;
  cnpj: string | null;
  /** null = a definir (a lista não diz se é Local ou Nuvem). */
  nuvem: boolean | null;
  nuvemManual: boolean | null;
  tecnico?: string | null;
  grupo?: string | null;
  observacao?: string | null;
  sistemaId: number;
  sistema: string;
  versao: string | null;
  marcadoPor: string | null;
  marcadoEm: string | null;
}

export interface LinhaComStatus extends Linha {
  resultado: ResultadoStatus;
  /** Texto normalizado para busca (sem acento, minúsculo). */
  chave: string;
}

export interface Criterios {
  sistemaId?: number;
  status?: Status;
  hospedagem?: Hospedagem;
  /** Nome do técnico; null = clientes sem técnico. */
  tecnico?: string | null;
  versao?: string | null;
  busca?: string;
}

export type Hospedagem = 'local' | 'nuvem' | 'indefinido';

export const hospedagemDe = (nuvem: boolean | null): Hospedagem =>
  nuvem == null ? 'indefinido' : nuvem ? 'nuvem' : 'local';

export const normalizar = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function montarLinhas(linhas: Linha[], versoesPorSistema: Map<number, string[]>): LinhaComStatus[] {
  return linhas.map((l) => ({
    ...l,
    resultado: calcularStatus(l.versao, versoesPorSistema.get(l.sistemaId) ?? []),
    chave: normalizar(`${l.nome} ${l.fantasia ?? ''} ${l.grupo ?? ''}`),
  }));
}

export function filtrar(linhas: LinhaComStatus[], c: Criterios): LinhaComStatus[] {
  const texto = c.busca ? normalizar(c.busca.trim()) : '';
  const digitos = texto.replace(/\D/g, '');
  const pareceCnpj = digitos.length >= 3 && /^[\d.\/\-\s]+$/.test(texto);
  return linhas.filter((l) => {
    if (c.sistemaId != null && l.sistemaId !== c.sistemaId) return false;
    if (c.status && l.resultado.status !== c.status) return false;
    if (c.hospedagem && c.hospedagem !== hospedagemDe(l.nuvem)) return false;
    if (c.tecnico !== undefined && (l.tecnico ?? null) !== c.tecnico) return false;
    if (c.versao !== undefined && l.versao !== c.versao) return false;
    if (texto) {
      if (pareceCnpj) return (l.cnpj ?? '').includes(digitos);
      return l.chave.includes(texto);
    }
    return true;
  });
}

export function totais(linhas: LinhaComStatus[]) {
  const t = { atualizado: 0, desatualizado: 0, sem_informacao: 0, sem_referencia: 0, local: 0, nuvem: 0, indefinido: 0, total: 0 };
  for (const l of linhas) {
    t[l.resultado.status]++;
    t[hospedagemDe(l.nuvem)]++;
    t.total++;
  }
  return t;
}
