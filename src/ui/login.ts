import { supabase } from '../supabase.ts';
import { esc } from './html.ts';

export const LOGO = `${import.meta.env.BASE_URL}logo-aps.png`;

/** Assinatura da APS com o nome do painel ao lado, como nos outros produtos da casa. */
export const assinatura = (tag: 'h1' | 'span' = 'span') => `
  <span class="assinatura"><img src="${LOGO}" alt="APS negócios digitais" width="98" height="31" />
  <span class="assinatura-divisor" aria-hidden="true"></span><${tag} class="assinatura-nome">Painel de<br />atualizações</${tag}></span>`;

const OLHO = `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>`;

export function telaLogin(raiz: HTMLElement, aviso?: string): void {
  raiz.innerHTML = `
    <div class="login">
      <section class="login-marca">
        <img class="login-logo" src="${LOGO}" alt="APS negócios digitais" width="148" height="47" />
        <div class="login-chamada">
          <p class="login-frase">Cada cliente na versão certa, acompanhado em tempo real.</p>
          <div class="login-nota">
            <p class="login-nota-rotulo">Caruaru e Recife no mesmo painel</p>
            <p class="login-nota-titulo">Marque a versão ao atender</p>
            <p>Quem atende o cliente marca a versão instalada. Todos veem a mudança na hora, com o progresso de cada técnico até a versão-alvo.</p>
          </div>
        </div>
        <p class="login-rodape">© ${new Date().getFullYear()} APS Informática</p>
        <span class="login-simbolo" aria-hidden="true"></span>
      </section>
      <main class="login-lado">
        <div class="login-caixa">
          ${assinatura('h1')}
          <form id="form-entrada" novalidate>
            <div class="campo">
              <label for="email">E-mail de trabalho</label>
              <input id="email" type="email" autocomplete="email" required placeholder="nome@apsinformatica.com.br" />
            </div>
            <div class="campo campo-senha" hidden>
              <label for="senha">Senha</label>
              <input id="senha" type="password" autocomplete="current-password" />
              <button type="button" class="ver-senha" aria-label="Mostrar senha" aria-pressed="false">${OLHO}</button>
            </div>
            <button type="submit" class="primario">Receber link de acesso</button>
            <p class="mensagem" role="status">${aviso ? esc(aviso) : ''}</p>
            <button type="button" class="link" id="modo">Entrar com senha</button>
          </form>
        </div>
      </main>
    </div>`;

  const form = raiz.querySelector<HTMLFormElement>('#form-entrada')!;
  const campo = raiz.querySelector<HTMLInputElement>('#email')!;
  const msg = raiz.querySelector<HTMLParagraphElement>('.mensagem')!;
  const botao = form.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  const senha = raiz.querySelector<HTMLInputElement>('#senha')!;
  const blocoSenha = raiz.querySelector<HTMLDivElement>('.campo-senha')!;
  const modo = raiz.querySelector<HTMLButtonElement>('#modo')!;
  let comSenha = false;

  const ver = raiz.querySelector<HTMLButtonElement>('.ver-senha')!;
  ver.addEventListener('click', () => {
    const mostrar = senha.type === 'password';
    senha.type = mostrar ? 'text' : 'password';
    ver.setAttribute('aria-pressed', String(mostrar));
    ver.setAttribute('aria-label', mostrar ? 'Esconder senha' : 'Mostrar senha');
  });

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
      ${assinatura()}
      <h1>Acesso não liberado</h1>
      <p>O e-mail <strong>${esc(email)}</strong> entrou, mas ainda não está na lista de quem pode ver o painel.
      Peça ao responsável para incluí-lo.</p>
      <button type="button" id="sair">Entrar com outro e-mail</button>
    </main>`;
  raiz.querySelector('#sair')!.addEventListener('click', () => supabase.auth.signOut());
}
