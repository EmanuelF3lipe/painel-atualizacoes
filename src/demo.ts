// Só para desenvolvimento: desenha o painel com dados inventados, sem banco.
// Não entra na publicação (o build usa apenas index.html).
import './styles.css';
import type { Linha } from './lib/filtro.ts';
import type { Dados } from './ui/dados.ts';
import { telaPainel } from './ui/painel.ts';

const dia = 86400000;
const iso = (diasAtras: number) => new Date(Date.now() - diasAtras * dia).toISOString();
const nomes = ['Armazém', 'Malharia', 'Distribuidora', 'Comercial', 'Confecções', 'Atacadista', 'Mercadinho', 'Farmácia'];
const lugares = ['Agreste', 'São João', 'Boa Vista', 'Capibaribe', 'Caruaru', 'Recife', 'Ipojuca', 'Gravatá'];

const linhas: Linha[] = [];
let id = 0;
for (let n = 1; n <= 2000; n++) {
  const fantasia = `${nomes[n % nomes.length]} ${lugares[(n * 7) % lugares.length]} ${n}`;
  const cliente = {
    clienteId: `c${n}`, nome: `${fantasia} Ltda`, fantasia,
    cnpj: String(10000000000000 + n * 7919).padStart(14, '0'),
    nuvem: n % 11 === 0 ? null : n % 5 === 0, nuvemManual: n % 97 === 0 ? true : null,
    tecnico: n % 13 === 0 ? null : ['Beatriz', 'Emanuel', 'Guilherme', 'Gustavo', 'Danilo'][n % 5],
    grupo: n % 9 === 0 ? `GRUPO ${lugares[n % lugares.length].toUpperCase()}` : null,
    cancelado: n % 50 === 0,
    observacao: n % 17 === 0 ? 'Verificar grupo com outra empresa' : null,
  };
  const scg = [ '6.0.0.29', '6.0.0.27', '6.0.0.25', '6.0.0.29', null, null ][n % 6];
  linhas.push({ ...cliente, instalacaoId: ++id, sistemaId: 1, sistema: 'SCG-WIN', versao: scg,
    marcadoPor: scg ? 'suporte@aps.teste' : null, marcadoEm: scg ? iso(n % 30) : null });
  if (n % 3 === 0) {
    linhas.push({ ...cliente, instalacaoId: ++id, sistemaId: 2, sistema: 'CORPORE', migrarZenthor: n % 4 === 0, politicaFiscal: n % 5 === 0, danfeNovo: n % 7 === 0, versao: n % 2 ? '3.2.0.10' : '3.2.0.11',
      marcadoPor: 'suporte@aps.teste', marcadoEm: iso(1) });
  } else if (n % 10 === 1) {
    linhas.push({ ...cliente, instalacaoId: ++id, sistemaId: 3, sistema: 'CUMMINS', versao: null, atualizado: n % 20 === 1, marcadoPor: null, marcadoEm: null });
  } else if (n % 10 === 2) {
    linhas.push({ ...cliente, instalacaoId: ++id, sistemaId: 4, sistema: 'OPTIMUS', versao: null, migrarZenthor: true, marcadoPor: null, marcadoEm: null });
  } else if (n % 10 === 4) {
    linhas.push({ ...cliente, instalacaoId: ++id, sistemaId: 5, sistema: 'PACKGESTOR', versao: null, migrarZenthor: n % 20 === 4, atualizado: n % 60 === 14, marcadoPor: null, marcadoEm: null });
  }
}

const dados: Dados = {
  linhas,
  sistemas: [{ id: 1, nome: 'SCG-WIN', versao_alvo: '6.0.0.27', migra_zenthor: false, marcacao_simples: false, rotulo_migrar: null, rotulo_atualizado: 'Atualizado' }, { id: 2, nome: 'CORPORE', versao_alvo: null, migra_zenthor: true, marcacao_simples: true, rotulo_migrar: 'Migrar pra Zenthor', rotulo_atualizado: 'Atualizado' }, { id: 3, nome: 'CUMMINS', versao_alvo: null, migra_zenthor: false, marcacao_simples: true, rotulo_migrar: null, rotulo_atualizado: 'Atualizado' },
    { id: 4, nome: 'OPTIMUS', versao_alvo: null, migra_zenthor: true, marcacao_simples: true, rotulo_migrar: 'Migrar pra Zenthor', rotulo_atualizado: 'Atualizado' },
    { id: 5, nome: 'PACKGESTOR', versao_alvo: null, migra_zenthor: true, marcacao_simples: true, rotulo_migrar: 'Migrar pro Pack 2', rotulo_atualizado: 'Migrado pro Pack 2' },
    { id: 6, nome: 'SISPED', versao_alvo: null, migra_zenthor: true, marcacao_simples: true, rotulo_migrar: 'Migrar', rotulo_atualizado: 'Atualizado' },
    { id: 7, nome: 'GENIX', versao_alvo: null, migra_zenthor: false, marcacao_simples: true, rotulo_migrar: null, rotulo_atualizado: 'Atualizado' }],
  versoes: [
    { sistema_id: 1, versao: '6.0.0.25', vista_em: iso(40) },
    { sistema_id: 1, versao: '6.0.0.26', vista_em: iso(25) },
    { sistema_id: 1, versao: '6.0.0.27', vista_em: iso(3) },
    { sistema_id: 1, versao: '6.0.0.29', vista_em: new Date(Date.now() - 29 * 60000).toISOString() },
    { sistema_id: 2, versao: '3.2.0.10', vista_em: iso(30) },
    { sistema_id: 2, versao: '3.2.0.11', vista_em: iso(5) },
  ],
  sincronizacoes: [
    { fonte: 'dropbox', ultima_ok: new Date(Date.now() - 4 * 60000).toISOString(), ultimo_erro: null, ultimo_erro_em: null },
    { fonte: 'nexus', ultima_ok: iso(0.3), ultimo_erro: null, ultimo_erro_em: null },
  ],
};

const t0 = performance.now();
telaPainel(document.querySelector('#app')!, dados, 'suporte@aps.teste', new Map([['suporte@aps.teste', 'Suporte Teste']]));
console.log(`painel desenhado em ${Math.round(performance.now() - t0)} ms com ${linhas.length} linhas`);
