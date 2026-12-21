import { compararVersoes } from './versao.ts';

export type Status = 'atualizado' | 'desatualizado' | 'sem_informacao' | 'sem_referencia';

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

export function calcularStatus(instalada: string | null, conhecidas: string[]): ResultadoStatus {
  if (instalada == null) return { status: 'sem_informacao' };
  if (conhecidas.length === 0) return { status: 'sem_referencia' };

  const ordem = ordenarVersoes(conhecidas);
  const maisRecente = ordem[0];
  const cmp = compararVersoes(instalada, maisRecente);
  if (cmp > 0) return { status: 'atualizado', maisRecente, naoPublicada: true };
  if (cmp === 0) return { status: 'atualizado', maisRecente };

  const atras = ordem.filter((v) => compararVersoes(v, instalada) > 0).length;
  const menor = ordem[ordem.length - 1];
  const r: ResultadoStatus = { status: 'desatualizado', maisRecente, atras };
  if (compararVersoes(instalada, menor) < 0) r.anteriorA = menor;
  return r;
}
