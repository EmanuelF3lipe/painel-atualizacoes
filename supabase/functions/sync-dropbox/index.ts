// Lê as versões publicadas no Dropbox e grava as novas em `versoes`. Chamada pelo pg_cron.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { apiDropbox, tokenDeAcesso } from '../../../src/lib/dropbox-api.ts';
import { apiDePastaUnica, lerVersoesDoDropbox, lerVersoesPorLink, type SistemaDropbox } from '../../../src/lib/dropbox.ts';

const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  const banco = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

  // O segredo nasce e fica no cofre do banco; aqui só se pergunta se o recebido confere.
  const segredo = req.headers.get('x-cron-secret');
  const { data: confere, error: erroSegredo } = segredo
    ? await banco.rpc('conferir_segredo_cron', { p_segredo: segredo })
    : { data: false, error: null };
  if (erroSegredo) return json({ ok: false, erro: 'falha ao conferir o segredo' }, 500);
  if (confere !== true) return json({ ok: false, erro: 'nao_autorizado' }, 401);

  try {
    const appKey = Deno.env.get('DROPBOX_APP_KEY');
    const refreshToken = Deno.env.get('DROPBOX_REFRESH_TOKEN');
    if (!appKey || !refreshToken) throw new Error('Dropbox ainda não conectado');

    const { data: sistemas, error } = await banco.from('sistemas').select('id, nome, pasta_dropbox, ativo').eq('ativo', true);
    if (error) throw new Error(error.message);

    const token = await tokenDeAcesso({ appKey, refreshToken });
    const link = Deno.env.get('DROPBOX_LINK') || undefined;
    const unica = Deno.env.get('DROPBOX_PASTA_UNICA');
    const daConta = apiDropbox(token, { link, namespace: Deno.env.get('DROPBOX_NAMESPACE') || undefined });
    const api = unica ? apiDePastaUnica(daConta, unica) : daConta;
    // Com link, os caminhos são relativos a ele.
    const raiz = Deno.env.get('DROPBOX_ROOT') || (link ? '' : '/APS/Versões');
    // DROPBOX_LINKS: {"Corpore": "https://…", …} para sistemas cuja pasta tem link próprio.
    const links = JSON.parse(Deno.env.get('DROPBOX_LINKS') || '{}') as Record<string, string>;
    const todos = sistemas as SistemaDropbox[];
    const porLink = await lerVersoesPorLink((l) => apiDropbox(token, { link: l }), links, todos);
    const lido = await lerVersoesDoDropbox(api, raiz, todos.filter((s) => !links[s.pasta_dropbox ?? '']));
    lido.versoes.push(...porLink.versoes);

    let novas: { sistema_id: number; versao: string }[] = [];
    if (lido.versoes.length) {
      const r = await banco.from('versoes')
        .upsert(lido.versoes, { onConflict: 'sistema_id,versao', ignoreDuplicates: true })
        .select('sistema_id, versao');
      if (r.error) throw new Error(r.error.message);
      novas = r.data;
    }
    if (porLink.erros.length) throw new Error(porLink.erros.join('; '));
    if (lido.sistemasSemPasta.length) throw new Error(`pasta não encontrada no Dropbox: ${lido.sistemasSemPasta.join(', ')}`);

    const ok = await banco.from('sincronizacoes').upsert({ fonte: 'dropbox', ultima_ok: new Date().toISOString() });
    if (ok.error) throw new Error(ok.error.message);
    if (lido.pastasSemSistema.length) console.log('Pastas sem sistema no painel:', lido.pastasSemSistema.join(', '));
    return json({ ok: true, lidas: lido.versoes.length, novas, pastasSemSistema: lido.pastasSemSistema });
  } catch (e) {
    const erro = (e as Error).message;
    console.error(erro);
    await banco.from('sincronizacoes').upsert({ fonte: 'dropbox', ultimo_erro: erro, ultimo_erro_em: new Date().toISOString() });
    return json({ ok: false, erro }, 502);
  }
});
