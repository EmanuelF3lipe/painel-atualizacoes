import type { RealtimeChannel } from '@supabase/supabase-js';
import './styles.css';
import { assinarTempoReal } from './ui/tempo-real.ts';
import { configurado, supabase } from './supabase.ts';
import { carregar, estouAutorizado, nomesDosAutores } from './ui/dados.ts';
import { esc } from './ui/html.ts';
import { telaLogin, telaSemAcesso } from './ui/login.ts';
import { telaPainel } from './ui/painel.ts';

const raiz = document.querySelector<HTMLElement>('#app')!;
let usuarioAtual: string | null = null;
let canal: RealtimeChannel | null = null;

async function abrir(email: string | null) {
  if (email === usuarioAtual && email !== null) return;
  usuarioAtual = email;
  if (!email) {
    if (canal) { void supabase.removeChannel(canal); canal = null; }
    telaLogin(raiz);
    return;
  }
  raiz.innerHTML = '<p class="carregando">Carregando clientes…</p>';
  try {
    if (!(await estouAutorizado(email))) { telaSemAcesso(raiz, email); return; }
    const [dados, autores] = await Promise.all([carregar(), nomesDosAutores()]);
    const painel = telaPainel(raiz, dados, email, autores);
    if (canal) void supabase.removeChannel(canal);
    canal = assinarTempoReal(painel, (conectado) => {
      raiz.querySelector('.ao-vivo')?.setAttribute('data-conectado', String(conectado));
    });
  } catch (err) {
    raiz.innerHTML = `<main class="entrada"><h1>Não foi possível carregar</h1>
      <p>${esc((err as Error).message)}</p><button type="button" onclick="location.reload()">Tentar de novo</button></main>`;
  }
}

if (!configurado) {
  raiz.innerHTML = `<main class="entrada"><h1>Configuração ausente</h1>
    <p>Defina VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY (veja .env.example) e publique de novo.</p></main>`;
} else {
  supabase.auth.onAuthStateChange((_evento, sessao) => {
    // Fora do callback, para não travar o cliente do Supabase.
    setTimeout(() => void abrir(sessao?.user.email ?? null), 0);
  });
}
