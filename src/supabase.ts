import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const chave = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** false quando faltam as variáveis (ver .env.example); a tela avisa em vez de quebrar. */
export const configurado = Boolean(url && chave);

export const supabase = createClient(url || 'http://configuracao-ausente.invalid', chave || 'ausente', {
  // 'implicit': o link do e-mail funciona em qualquer navegador (o e-mail costuma abrir em outro
  // navegador, diferente de onde o link foi pedido; o fluxo 'pkce' exigiria o mesmo).
  auth: { persistSession: true, detectSessionInUrl: true, flowType: 'implicit' },
});
