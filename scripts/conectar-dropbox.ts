// Conecta o painel ao Dropbox (uma vez só). Uso: npm run conectar-dropbox
// O acesso é só de leitura de nomes de arquivos e vai direto para os segredos do Supabase:
// não aparece na tela nem fica gravado neste computador.
import { execSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { apiDropbox } from '../src/lib/dropbox-api.ts';
import { versoesDaPasta } from '../src/lib/dropbox.ts';

const leitor = createInterface({ input: process.stdin, output: process.stdout });
const perguntar = async (t: string) => (await leitor.question(t)).trim();

const ehScgWin = (n: string) => n.trim().toLowerCase() === 'scg-win';

/** O link pode abrir em APS, em Versões ou direto em SCG-WIN. */
async function achaNoLink(token: string, link: string) {
  const api = apiDropbox(token, { link });
  for (const caminho of ['', '/Versões', '/APS/Versões']) {
    try {
      const itens = await api.listar(caminho);
      const pastas = itens.filter((e) => e['.tag'] === 'folder').map((e) => e.name);
      if (pastas.some(ehScgWin)) return { caminho, pastas, unica: '' };
      if (!caminho && versoesDaPasta(itens).length) return { caminho, pastas: ['SCG-WIN'], unica: 'SCG-WIN' };
    } catch (e) {
      if (!caminho || !/not_found/.test((e as Error).message)) throw e;
    }
  }
  throw new Error('O link abriu, mas não achei a pasta SCG-WIN nem arquivos .7z com versão nele. Nada foi gravado.');
}

async function achaRaiz(token: string, namespaces: string[]) {
  const tentar = async (caminho: string) => {
    for (const namespace of namespaces) {
      try {
        const pastas = (await apiDropbox(token, { namespace }).listar(caminho)).filter((e) => e['.tag'] === 'folder').map((e) => e.name);
        if (pastas.some(ehScgWin)) return { caminho, namespace, pastas, unica: '' };
      } catch (e) {
        if (!/not_found/.test((e as Error).message)) throw e;
      }
    }
    return null;
  };
  for (const c of ['/APS/Versões', '/Versões']) {
    const r = await tentar(c);
    if (r) return r;
  }
  const naRaiz = new Set<string>();
  for (const n of namespaces) {
    for (const e of await apiDropbox(token, { namespace: n }).listar('')) if (e['.tag'] === 'folder') naRaiz.add(e.name);
  }
  console.log(`\nNão achei a pasta APS/Versões nesta conta. Pastas que ela tem: ${[...naRaiz].join(', ') || 'nenhuma'}`);
  for (;;) {
    const c = await perguntar('\nSe a conta estiver errada, aperte Enter para sair. Senão, digite o caminho (ex.: /Empresa/APS/Versões): ');
    if (!c) throw new Error('Nada foi gravado. Rode de novo e entre com o login do Dropbox da empresa.');
    const r = await tentar(`/${c.replace(/^\/+|\/+$/g, '')}`);
    if (r) return r;
    console.log('Essa pasta não existe ou não tem a subpasta SCG-WIN.');
  }
}

async function main() {
  const appKey = await perguntar('App key do Dropbox: ');
  if (!/^[a-z0-9]{10,20}$/i.test(appKey)) throw new Error('App key inválida. Copie o campo "App key" da página do app.');

  const link = await perguntar('Link compartilhado da pasta (ou Enter, se a pasta está na própria conta): ');
  if (link && !/^https:\/\/(www\.)?dropbox\.com\//.test(link)) throw new Error('Isso não parece um link do Dropbox.');
  if (link) { console.clear(); console.log('Link recebido.'); } // não deixa o link na tela

  const verificador = randomBytes(48).toString('base64url');
  const url = `https://www.dropbox.com/oauth2/authorize?${new URLSearchParams({
    client_id: appKey, response_type: 'code', token_access_type: 'offline', code_challenge_method: 'S256',
    code_challenge: createHash('sha256').update(verificador).digest('base64url'),
    scope: 'account_info.read files.metadata.read',
    // Sem link, a pasta é da conta da empresa, e o navegador costuma estar na pessoal: pede o login.
    ...(link ? {} : { force_reauthentication: 'true' }),
  })}`;
  console.log(`\nAbra este endereço, ${link ? 'entre com a sua conta do Dropbox' : 'entre com o login do Dropbox DA EMPRESA (não o seu)'} e clique em Permitir:\n\n${url}\n`);
  const codigo = await perguntar('Cole aqui o código que o Dropbox mostrar: ');

  const r = await fetch('https://api.dropboxapi.com/oauth2/token', {
    method: 'POST',
    body: new URLSearchParams({ grant_type: 'authorization_code', code: codigo, client_id: appKey, code_verifier: verificador }),
  });
  if (!r.ok) throw new Error(`O Dropbox recusou o código: ${await r.text()}`);
  const { access_token, refresh_token } = (await r.json()) as { access_token: string; refresh_token: string };

  const conta = await fetch('https://api.dropboxapi.com/2/users/get_current_account', {
    method: 'POST', headers: { Authorization: `Bearer ${access_token}` },
  });
  if (!conta.ok) throw new Error(`Não foi possível ler a conta: ${await conta.text()}`);
  const { email, root_info } = (await conta.json()) as { email: string; root_info: { root_namespace_id: string; home_namespace_id: string } };

  console.log(`\nConta conectada: ${email}`);

  const raiz = link
    ? { ...(await achaNoLink(access_token, link)), namespace: '' }
    : await achaRaiz(access_token, [...new Set([root_info.root_namespace_id, root_info.home_namespace_id])]);
  console.log(`\nPasta encontrada: ${raiz.caminho || 'a do próprio link'}\nSistemas nela: ${raiz.pastas.join(', ')}`);

  const pasta = mkdtempSync(join(tmpdir(), 'painel-'));
  try {
    const arq = join(pasta, 'segredos.env');
    const segredos = {
      DROPBOX_APP_KEY: appKey, DROPBOX_REFRESH_TOKEN: refresh_token, DROPBOX_LINK: link,
      DROPBOX_ROOT: raiz.caminho, DROPBOX_NAMESPACE: raiz.namespace, DROPBOX_PASTA_UNICA: raiz.unica,
    };
    // Apaga o que não vale mais, para não misturar com uma conexão anterior.
    const vazios = Object.entries(segredos).filter(([, v]) => !v).map(([k]) => k);
    if (vazios.length) try { execSync(`npx supabase secrets unset --yes ${vazios.join(' ')}`, { stdio: 'ignore' }); } catch { /* não existiam */ }
    writeFileSync(arq, Object.entries(segredos).filter(([, v]) => v).map(([k, v]) => `${k}="${v}"`).join('\n'), { mode: 0o600 });
    execSync(`npx supabase secrets set --yes --env-file "${arq}"`, { stdio: ['ignore', 'ignore', 'inherit'] });
  } finally {
    rmSync(pasta, { recursive: true, force: true });
  }
  console.log('\nPronto. O painel lê o Dropbox em até 5 minutos e repete a cada 5 minutos.');
}

main().catch((e) => { console.error(`\n${(e as Error).message}`); process.exitCode = 1; }).finally(() => leitor.close());
