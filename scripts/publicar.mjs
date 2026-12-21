// Publica o site no GitHub Pages: gera o build (com as variáveis do .env.local) e envia
// a pasta dist para o ramo gh-pages do repositório "origin".
// Uso: npm run publicar
import { execSync } from 'node:child_process';
import { writeFileSync, rmSync } from 'node:fs';

const rodar = (cmd, cwd) => execSync(cmd, { stdio: 'inherit', cwd });
const ler = (cmd) => execSync(cmd, { encoding: 'utf8' }).trim();

const origem = ler('git remote get-url origin');
const nome = ler('git config user.name');
const email = ler('git config user.email');
const commit = ler('git rev-parse --short HEAD');

rodar('npm run build');
writeFileSync('dist/.nojekyll', '');
rmSync('dist/.git', { recursive: true, force: true });
rodar('git init -q -b gh-pages', 'dist');
rodar('git add -A', 'dist');
rodar(`git -c user.name="${nome}" -c user.email="${email}" commit -q -m "Publica ${commit}"`, 'dist');
rodar(`git push -f -q "${origem}" gh-pages`, 'dist');
rmSync('dist/.git', { recursive: true, force: true });
console.log('Publicado. O GitHub Pages atualiza em cerca de 1 minuto.');
