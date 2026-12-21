import { supabase } from '../supabase.ts';
import { esc } from './html.ts';

export function telaLogin(raiz: HTMLElement, aviso?: string): void {
  raiz.innerHTML = `
    <main class="entrada">
      <h1>Painel de atualizações</h1>
      <p>Veja quais clientes estão na última versão de cada sistema.</p>
      <form id="form-entrada" novalidate>
        <label for="email">Seu e-mail de trabalho</label>
        <input id="email" type="email" autocomplete="email" required placeholder="nome@apsinformatica.com.br" />
        <button type="submit">Receber link de acesso</button>
        <p class="mensagem" role="status">${aviso ? esc(aviso) : ''}</p>
      </form>
    </main>`;

  const form = raiz.querySelector<HTMLFormElement>('#form-entrada')!;
  const campo = raiz.querySelector<HTMLInputElement>('#email')!;
  const msg = raiz.querySelector<HTMLParagraphElement>('.mensagem')!;
  const botao = form.querySelector('button')!;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = campo.value.trim().toLowerCase();
    if (!campo.checkValidity() || !email) {
      msg.textContent = 'Digite um e-mail válido.';
      return;
    }
    botao.disabled = true;
    msg.textContent = 'Enviando…';
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { shouldCreateUser: true, emailRedirectTo: location.origin + location.pathname },
    });
    botao.disabled = false;
    if (!error) msg.textContent = `Enviamos um link para ${email}. Abra o e-mail neste computador para entrar.`;
    else if (error.status === 403) msg.textContent = 'Este e-mail não tem acesso ao painel. Peça a liberação ao responsável.';
    else if (error.status === 429) msg.textContent = 'Muitos pedidos de link em pouco tempo. Espere alguns minutos e tente de novo.';
    else msg.textContent = `Não foi possível enviar o link: ${error.message}`;
  });
}

export function telaSemAcesso(raiz: HTMLElement, email: string): void {
  raiz.innerHTML = `
    <main class="entrada">
      <h1>Acesso não liberado</h1>
      <p>O e-mail <strong>${esc(email)}</strong> entrou, mas ainda não está na lista de quem pode ver o painel.
      Peça ao responsável para incluí-lo.</p>
      <button type="button" id="sair">Entrar com outro e-mail</button>
    </main>`;
  raiz.querySelector('#sair')!.addEventListener('click', () => supabase.auth.signOut());
}
