// Regras de versão compartilhadas entre o site e as rotinas do servidor.
// Formato aceito: quatro números separados por ponto (ex.: 6.0.0.29).

const FORMATO = /^\d+\.\d+\.\d+\.\d+$/;
const NO_NOME = /(?:^|[^\d.])(\d+)\.(\d+)\.(\d+)\.(\d+)(?=\.(?:7z|rar)$)/i;

export type Partes = [number, number, number, number];

export function versaoValida(v: string): boolean {
  return FORMATO.test(v);
}

export function partesDe(v: string): Partes {
  if (!versaoValida(v)) throw new Error(`versão inválida: ${v}`);
  return v.split('.').map(Number) as Partes;
}

/** Extrai a versão do nome de um arquivo compactado (.7z ou .rar), em qualquer parte do nome; null se não houver. */
export function extrairVersao(nomeArquivo: string): string | null {
  const m = NO_NOME.exec(nomeArquivo);
  if (!m) return null;
  return m.slice(1, 5).map((p) => String(Number(p))).join('.');
}

export function compararVersoes(a: string, b: string): -1 | 0 | 1 {
  const pa = partesDe(a);
  const pb = partesDe(b);
  for (let i = 0; i < 4; i++) {
    if (pa[i] !== pb[i]) return pa[i] > pb[i] ? 1 : -1;
  }
  return 0;
}
