import type { Linha } from '../lib/filtro.ts';
import { supabase } from '../supabase.ts';

export interface Sistema { id: number; nome: string; versao_alvo: string | null; migra_zenthor: boolean; marcacao_simples: boolean;
  /** Texto dos botões: null em rotulo_migrar = sistema sem migração. */
  rotulo_migrar: string | null; rotulo_atualizado: string }
export interface Versao { sistema_id: number; versao: string; vista_em: string }
export interface Sincronizacao { fonte: 'dropbox' | 'nexus'; ultima_ok: string | null; ultimo_erro: string | null; ultimo_erro_em: string | null }

export interface Dados {
  linhas: Linha[];
  sistemas: Sistema[];
  versoes: Versao[];
  sincronizacoes: Sincronizacao[];
}

const PAGINA = 1000;

/** Colunas de instalacoes como vêm do banco (consulta, RPCs e tempo real). */
export interface InstalacaoBanco {
  id: number;
  sistema_id: number;
  versao: string | null;
  marcado_por: string | null;
  marcado_em: string | null;
  migrar_zenthor: boolean;
  atualizado: boolean;
  politica_fiscal: boolean;
  danfe_novo: boolean;
}

/** Parte da linha do painel que vem da instalação. */
export function camposDaInstalacao(i: InstalacaoBanco, sistema: string) {
  return {
    sistemaId: i.sistema_id, sistema, versao: i.versao, marcadoPor: i.marcado_por, marcadoEm: i.marcado_em,
    migrarZenthor: i.migrar_zenthor, atualizado: i.atualizado, politicaFiscal: i.politica_fiscal, danfeNovo: i.danfe_novo,
  };
}

interface LinhaBanco extends InstalacaoBanco {
  clientes: { id: string; nome: string; fantasia: string | null; cnpj: string | null; nuvem: boolean | null; nuvem_manual: boolean | null; oculto: boolean; tecnico: string | null; grupo: string | null; observacao: string | null; cancelado: boolean };
}

async function todasInstalacoes(): Promise<LinhaBanco[]> {
  const todas: LinhaBanco[] = [];
  for (let de = 0; ; de += PAGINA) {
    const { data, error } = await supabase
      .from('instalacoes')
      .select('id, sistema_id, versao, marcado_por, marcado_em, migrar_zenthor, atualizado, politica_fiscal, danfe_novo, clientes!inner(id, nome, fantasia, cnpj, nuvem, nuvem_manual, oculto, tecnico, grupo, observacao, cancelado)')
      .eq('oculto', false)
      .eq('clientes.oculto', false)
      .order('id')
      .range(de, de + PAGINA - 1);
    if (error) throw error;
    todas.push(...(data as unknown as LinhaBanco[]));
    if (!data || data.length < PAGINA) return todas;
  }
}

export async function carregar(): Promise<Dados> {
  const [instalacoes, sistemas, versoes, sincronizacoes] = await Promise.all([
    todasInstalacoes(),
    supabase.from('sistemas').select('id, nome, versao_alvo, migra_zenthor, marcacao_simples, rotulo_migrar, rotulo_atualizado').eq('ativo', true).order('nome'),
    supabase.from('versoes').select('sistema_id, versao, vista_em'),
    supabase.from('sincronizacoes').select('*'),
  ]);
  for (const r of [sistemas, versoes, sincronizacoes]) if (r.error) throw r.error;
  const nomes = new Map((sistemas.data as Sistema[]).map((s) => [s.id, s.nome]));

  return {
    sistemas: sistemas.data as Sistema[],
    versoes: versoes.data as Versao[],
    sincronizacoes: sincronizacoes.data as Sincronizacao[],
    linhas: instalacoes
      .filter((i) => nomes.has(i.sistema_id))
      .map((i) => ({
        instalacaoId: i.id,
        clienteId: i.clientes.id,
        nome: i.clientes.nome,
        fantasia: i.clientes.fantasia,
        cnpj: i.clientes.cnpj,
        nuvem: i.clientes.nuvem,
        nuvemManual: i.clientes.nuvem_manual,
        tecnico: i.clientes.tecnico,
        grupo: i.clientes.grupo,
        observacao: i.clientes.observacao,
        cancelado: i.clientes.cancelado,
        ...camposDaInstalacao(i, nomes.get(i.sistema_id)!),
      })),
  };
}

export async function estouAutorizado(email: string): Promise<boolean> {
  const { data, error } = await supabase.from('autorizados').select('email').eq('email', email.toLowerCase()).maybeSingle();
  if (error) throw error;
  return data != null;
}

export async function nomesDosAutores(): Promise<Map<string, string>> {
  const { data } = await supabase.from('autorizados').select('email, nome');
  return new Map((data ?? []).map((a: { email: string; nome: string }) => [a.email, a.nome]));
}
