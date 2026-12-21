const MAPA: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** Escapa texto vindo do banco antes de pôr em HTML. */
export const esc = (v: unknown): string => String(v ?? '').replace(/[&<>"']/g, (c) => MAPA[c]);

export function formatarCnpj(d: string | null): string {
  if (!d) return '';
  if (d.length !== 14) return d;
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
}

const rtf = new Intl.RelativeTimeFormat('pt-BR', { numeric: 'auto' });

export function haQuanto(iso: string | null): string {
  if (!iso) return 'nunca';
  const seg = (new Date(iso).getTime() - Date.now()) / 1000;
  const abs = Math.abs(seg);
  if (abs < 60) return 'agora há pouco';
  if (abs < 3600) return rtf.format(Math.round(seg / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.round(seg / 3600), 'hour');
  if (abs < 86400 * 45) return rtf.format(Math.round(seg / 86400), 'day');
  return new Date(iso).toLocaleDateString('pt-BR');
}

export const dataCurta = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' }) : '';
