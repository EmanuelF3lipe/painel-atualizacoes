import { describe, expect, it } from 'vitest';
import { calcularStatus, ordenarVersoes } from '../../src/lib/status.ts';

const conhecidas = ['6.0.0.25', '6.0.0.27', '6.0.0.29', '6.0.0.26'];

describe('calcularStatus', () => {
  it('nunca marcado → sem informação', () => {
    expect(calcularStatus(null, conhecidas)).toEqual({ status: 'sem_informacao' });
  });

  it('sistema sem versões conhecidas → sem referência', () => {
    expect(calcularStatus('6.0.0.29', [])).toEqual({ status: 'sem_referencia' });
  });

  it('igual à mais recente → atualizado', () => {
    expect(calcularStatus('6.0.0.29', conhecidas)).toEqual({ status: 'atualizado', maisRecente: '6.0.0.29' });
  });

  it('maior que a mais recente → atualizado com aviso de versão não publicada', () => {
    expect(calcularStatus('6.0.0.30', conhecidas)).toEqual({
      status: 'atualizado',
      maisRecente: '6.0.0.29',
      naoPublicada: true,
    });
  });

  it('menor → desatualizado, contando as versões conhecidas acima', () => {
    expect(calcularStatus('6.0.0.27', conhecidas)).toEqual({ status: 'desatualizado', maisRecente: '6.0.0.29', atras: 1 });
    expect(calcularStatus('6.0.0.25', conhecidas)).toEqual({ status: 'desatualizado', maisRecente: '6.0.0.29', atras: 3 });
  });

  it('versão instalada desconhecida entre conhecidas conta só as maiores', () => {
    expect(calcularStatus('6.0.0.28', conhecidas)).toEqual({ status: 'desatualizado', maisRecente: '6.0.0.29', atras: 1 });
  });

  it('menor que a menor conhecida → anterior a', () => {
    expect(calcularStatus('5.9.0.1', conhecidas)).toEqual({
      status: 'desatualizado',
      maisRecente: '6.0.0.29',
      atras: 4,
      anteriorA: '6.0.0.25',
    });
  });
});

describe('calcularStatus com versão-alvo', () => {
  const alvo = '6.0.0.27';

  it('na mais recente continua atualizado', () => {
    expect(calcularStatus('6.0.0.29', conhecidas, alvo).status).toBe('atualizado');
  });

  it('no alvo, abaixo da mais recente → atrasado (não desatualizado)', () => {
    expect(calcularStatus('6.0.0.27', conhecidas, alvo)).toEqual({ status: 'atrasado', maisRecente: '6.0.0.29', atras: 1 });
  });

  it('entre o alvo e a mais recente → atrasado', () => {
    expect(calcularStatus('6.0.0.28', conhecidas, alvo).status).toBe('atrasado');
  });

  it('abaixo do alvo → desatualizado', () => {
    expect(calcularStatus('6.0.0.26', conhecidas, alvo)).toEqual({ status: 'desatualizado', maisRecente: '6.0.0.29', atras: 2 });
  });

  it('sem alvo, mantém a regra antiga', () => {
    expect(calcularStatus('6.0.0.27', conhecidas, null).status).toBe('desatualizado');
  });
});

describe('ordenarVersoes', () => {
  it('ordena da mais recente para a mais antiga, numericamente', () => {
    expect(ordenarVersoes(['6.0.0.9', '6.0.0.100', '6.0.0.29'])).toEqual(['6.0.0.100', '6.0.0.29', '6.0.0.9']);
  });
});
