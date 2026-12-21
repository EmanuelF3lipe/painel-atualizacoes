// Gera o SQL de importação a partir das linhas lidas do PDF "Divisão de clientes por técnico".
// Uso: node scripts/gerar-importacao.ts <linhas.json> <saida.sql>
// Os dados de clientes NÃO vão para o repositório: guarde o JSON e o SQL fora dele.
import { readFileSync, writeFileSync } from 'node:fs';
import { clientesDaLista, sqlImportacao, type LinhaLista } from '../src/lib/importacao.ts';

const [entrada, saida] = process.argv.slice(2);
const linhas = (JSON.parse(readFileSync(entrada, 'utf8')) as LinhaLista[]).map((l) =>
  // A lista CUMMINS vem sem técnico: fica sem técnico e com a origem na observação.
  l.tecnico === 'CUMMINS' ? { ...l, tecnico: null, obs: l.obs || 'Lista CUMMINS (sem técnico)' } : l,
);
const clientes = clientesDaLista(linhas);
writeFileSync(saida, sqlImportacao(clientes));
const n = (f: (c: (typeof clientes)[number]) => boolean) => clientes.filter(f).length;
console.log(`${linhas.length} linhas -> ${clientes.length} clientes; nuvem ${n((c) => c.nuvem === true)}, local ${n((c) => c.nuvem === false)}, a definir ${n((c) => c.nuvem == null)}, sem técnico ${n((c) => !c.tecnico)}`);
