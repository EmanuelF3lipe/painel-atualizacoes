import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '../supabase.ts';
import { carregar, type Sincronizacao, type Versao } from './dados.ts';
import type { Painel } from './painel.ts';

interface InstalacaoEvento { id: number; cliente_id: string; sistema_id: number; versao: string | null; marcado_por: string | null; marcado_em: string | null; oculto: boolean }
interface ClienteEvento { id: string; nome: string; fantasia: string | null; cnpj: string | null; nuvem_auto: boolean | null; nuvem_manual: boolean | null; oculto: boolean; tecnico: string | null; grupo: string | null; observacao: string | null }

/**
 * Assina as mudanças do banco e aplica no painel sem recarregar.
 * Quando algo não dá para aplicar só com o evento (linha nova, cliente ocultado), recarrega tudo.
 * Ao reconectar (rede caiu, computador dormiu), recarrega para não perder eventos.
 */
export function assinarTempoReal(painel: Painel, aoMudarEstado: (conectado: boolean) => void): RealtimeChannel {
  let jaConectou = false;
  let recarregando = false;

  async function recarregarTudo() {
    if (recarregando) return;
    recarregando = true;
    try { painel.substituir(await carregar()); } finally { recarregando = false; }
  }

  const canal = supabase
    .channel('painel')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'instalacoes' }, (p) => {
      const n = p.new as InstalacaoEvento;
      const existe = painel.dados().linhas.some((l) => l.instalacaoId === n.id);
      if (p.eventType !== 'UPDATE' || !existe || n.oculto) { void recarregarTudo(); return; }
      painel.aplicar((d) => {
        const l = d.linhas.find((x) => x.instalacaoId === n.id)!;
        l.versao = n.versao; l.marcadoPor = n.marcado_por; l.marcadoEm = n.marcado_em;
      });
    })
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'clientes' }, (p) => {
      const n = p.new as ClienteEvento;
      if (n.oculto) { void recarregarTudo(); return; }
      painel.aplicar((d) => {
        for (const l of d.linhas) if (l.clienteId === n.id) {
          // "nuvem" é coluna gerada e pode não vir no evento: calcula aqui.
          l.nuvemManual = n.nuvem_manual; l.nuvem = n.nuvem_manual ?? n.nuvem_auto;
          l.tecnico = n.tecnico; l.grupo = n.grupo; l.observacao = n.observacao;
          l.nome = n.nome; l.fantasia = n.fantasia; l.cnpj = n.cnpj;
        }
      });
    })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'versoes' }, (p) => {
      const v = p.new as Versao;
      painel.aplicar((d) => { if (!d.versoes.some((x) => x.sistema_id === v.sistema_id && x.versao === v.versao)) d.versoes.push(v); });
    })
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'sistemas' }, (p) => {
      const n = p.new as { id: number; nome: string; ativo: boolean; versao_alvo: string | null };
      const s = painel.dados().sistemas.find((x) => x.id === n.id);
      if (!s || !n.ativo || s.nome !== n.nome) { void recarregarTudo(); return; }
      painel.aplicar(() => { s.versao_alvo = n.versao_alvo; });
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'sincronizacoes' }, (p) => {
      const s = p.new as Sincronizacao;
      painel.aplicar((d) => { d.sincronizacoes = [...d.sincronizacoes.filter((x) => x.fonte !== s.fonte), s]; });
    })
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        aoMudarEstado(true);
        if (jaConectou) void recarregarTudo(); // voltou depois de cair: busca o que perdeu
        jaConectou = true;
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        aoMudarEstado(false);
      }
    });

  window.addEventListener('online', () => void recarregarTudo());
  return canal;
}
