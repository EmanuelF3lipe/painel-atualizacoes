import { describe, expect, it } from 'vitest';
import { compararVersoes, extrairVersao, partesDe, versaoValida } from '../../src/lib/versao.ts';

describe('extrairVersao', () => {
  it.each([
    ['6.0.0.29.7z', '6.0.0.29'],
    ['ScgWin_6.0.0.27.7z', '6.0.0.27'],
    ['AtualizadorScgWin_6.0.0.27.7z', '6.0.0.27'],
    ['Oficina_7.7.0.25.rar', '7.7.0.25'],
    ['SCGWIN_6.0.0.27.7Z', '6.0.0.27'],
  ])('%s → %s', (nome, esperado) => {
    expect(extrairVersao(nome)).toBe(esperado);
  });

  it('ignora arquivo sem número de versão', () => {
    expect(extrairVersao('LeiaMe.7z')).toBeNull();
  });

  it('ignora arquivo que não é .7z nem .rar', () => {
    expect(extrairVersao('ScgWin_6.0.0.27.zip')).toBeNull();
    expect(extrairVersao('Notas 6.0.0.27.pdf')).toBeNull();
  });

  it('não aceita versão com 3 partes', () => {
    expect(extrairVersao('ScgWin_6.0.27.7z')).toBeNull();
  });

  it('remove zeros à esquerda para normalizar', () => {
    expect(extrairVersao('ScgWin_6.0.0.07.7z')).toBe('6.0.0.7');
  });
});

describe('compararVersoes', () => {
  it('compara numericamente parte a parte', () => {
    expect(compararVersoes('6.0.0.100', '6.0.0.99')).toBe(1);
    expect(compararVersoes('6.0.0.27', '6.0.0.29')).toBe(-1);
    expect(compararVersoes('6.0.0.29', '6.0.0.29')).toBe(0);
    expect(compararVersoes('7.0.0.0', '6.9.9.9')).toBe(1);
  });
});

describe('versaoValida / partesDe', () => {
  it('aceita só N.N.N.N', () => {
    expect(versaoValida('6.0.0.29')).toBe(true);
    expect(versaoValida(' 6.0.0.29 ')).toBe(false);
    expect(versaoValida('6.0.29')).toBe(false);
    expect(versaoValida('6.0.0.x')).toBe(false);
  });

  it('converte em partes numéricas', () => {
    expect(partesDe('6.0.0.29')).toEqual([6, 0, 0, 29]);
  });
});
