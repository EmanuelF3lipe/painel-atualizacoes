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
        <div class="campo-senha" hidden>
          <label for="senha">Senha</label>
          <input id="senha" type="password" autocomplete="current-password" />
        </div>
        <button type="submit">Receber link de acesso</button>
        <button type="button" class="link" id="modo">Entrar com senha</button>
        <p class="mensagem" role="status">${aviso ? esc(aviso) : ''}</p>
      </form>
    </main>`;

  const form = raiz.querySelector<HTMLFormElement>('#form-entrada')!;
  const campo = raiz.querySelector<HTMLInputElement>('#email')!;
  const msg = raiz.querySelector<HTMLParagraphElement>('.mensagem')!;
  const botao = form.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  const senha = raiz.querySelector<HTMLInputElement>('#senha')!;
  const blocoSenha = raiz.querySelector<HTMLDivElement>('.campo-senha')!;
  const modo = raiz.querySelector<HTMLButtonElement>('#modo')!;
  let comSenha = false;

  // Login com senha: para quem ainda não recebe e-mail (a conta é criada pelo responsável).
  modo.addEventListener('click', () => {
    comSenha = !comSenha;
    blocoSenha.hidden = !comSenha;
    botao.textContent = comSenha ? 'Entrar' : 'Receber link de acesso';
    modo.textContent = comSenha ? 'Receber link por e-mail' : 'Entrar com senha';
    msg.textContent = '';
    (comSenha ? senha : campo).focus();
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = campo.value.trim().toLowerCase();
    if (!campo.checkValidity() || !email) {
      msg.textContent = 'Digite um e-mail válido.';
      return;
    }
    botao.disabled = true;
    if (comSenha) {
      msg.textContent = 'Entrando…';
      const { error } = await supabase.auth.signInWithPassword({ email, password: senha.value });
      botao.disabled = false;
      if (!error) return; // a troca de tela acontece pelo onAuthStateChange
      if (error.code === 'email_not_confirmed') msg.textContent = 'Este login ainda não foi ativado. Peça ao responsável.';
      else if (error.status === 400) msg.textContent = 'E-mail ou senha incorretos.';
      else if (error.status === 429) msg.textContent = 'Muitas tentativas em pouco tempo. Espere alguns minutos e tente de novo.';
      else msg.textContent = `Não foi possível entrar: ${error.message}`;
      return;
    }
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
