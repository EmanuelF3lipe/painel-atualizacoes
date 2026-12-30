import { compararVersoes } from './versao.ts';

/**
 * atualizado: na versão mais recente publicada.
 * atrasado: abaixo da mais recente, mas já na versão-alvo (ou acima dela) — aceitável.
 * desatualizado: abaixo da versão-alvo (ou abaixo da mais recente, quando o sistema não tem alvo).
 * migrar_zenthor: não será atualizado, vai trocar de sistema.
 * cancelado: deixou de ser cliente; fica fora de todas as contagens.
 */
export type Status = 'atualizado' | 'atrasado' | 'desatualizado' | 'sem_informacao' | 'sem_referencia' | 'migrar_zenthor' | 'cancelado';

export interface ResultadoStatus {
  status: Status;
  maisRecente?: string;
  /** Quantas versões conhecidas são maiores que a instalada. */
  atras?: number;
  /** Menor versão conhecida, quando a instalada é anterior a todas. */
  anteriorA?: string;
  /** Instalada é maior que a mais recente publicada. */
  naoPublicada?: true;
}

/** Da mais recente para a mais antiga. */
export function ordenarVersoes(versoes: string[]): string[] {
  return [...versoes].sort((a, b) => compararVersoes(b, a));
}

export function calcularStatus(instalada: string | null, conhecidas: string[], alvo?: string | null): ResultadoStatus {
  if (instalada == null) return { status: 'sem_informacao' };
  if (conhecidas.length === 0) return { status: 'sem_referencia' };

  const ordem = ordenarVersoes(conhecidas);
  const maisRecente = ordem[0];
  const cmp = compararVersoes(instalada, maisRecente);
  if (cmp > 0) return { status: 'atualizado', maisRecente, naoPublicada: true };
  if (cmp === 0) return { status: 'atualizado', maisRecente };

  const atras = ordem.filter((v) => compararVersoes(v, instalada) > 0).length;
  const menor = ordem[ordem.length - 1];
  if (alvo && compararVersoes(instalada, alvo) >= 0) return { status: 'atrasado', maisRecente, atras };
  const r: ResultadoStatus = { status: 'desatualizado', maisRecente, atras };
  if (compararVersoes(instalada, menor) < 0) r.anteriorA = menor;
  return r;
}
