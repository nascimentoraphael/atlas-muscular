import test from 'node:test';
import assert from 'node:assert/strict';
import { carregar, criarAmbiente } from './helpers/load.mjs';

function carregarDieta(ls = {}) {
  const env = carregar(['dieta.js'], criarAmbiente({ ls }));
  return { ...env.window.DIETA, ...env.window.DIETA._teste, window: env.window, localStorage: env.localStorage };
}

const hoje = () => {
  const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
};
const somaDiasIso = (dia, n) => {
  const d = new Date(dia + 'T12:00:00'); d.setDate(d.getDate() + n);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10);
};

test('diaDe e somaDias funcionam em ISO local', () => {
  const { diaDe, somaDias } = carregarDieta();
  assert.match(diaDe(new Date('2026-06-10T12:00:00Z')), /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(somaDias('2026-06-10', 1), '2026-06-11');
  assert.equal(somaDias('2026-06-10', -1), '2026-06-09');
  assert.equal(somaDias('2026-03-01', -1), '2026-02-28');
});

test('metaAgua usa piso por sexo quando não há peso', () => {
  const masc = carregarDieta({ 'am.perfil': { sexo: 'm' } });
  assert.equal(masc.metaAgua().ml, 2000);
  assert.equal(masc.metaAgua().semPeso, true);
  const fem = carregarDieta({ 'am.perfil': { sexo: 'f' } });
  assert.equal(fem.metaAgua().ml, 1600);
});

test('metaAgua calcula por peso e atividade e arredonda', () => {
  // peso 80kg, moderado (+500) => 80*35 + 500 = 3300, arredonda para 50
  const d = carregarDieta({ 'am.perfil': { sexo: 'm' }, 'am.dieta': { peso: 80, altura: 180, idade: 30, atividade: 'moderado' } });
  const ma = d.metaAgua();
  assert.equal(ma.base, 2800);
  assert.equal(ma.extra, 500);
  assert.equal(ma.ml, 3300);
});

test('metaAgua respeita mínimo (piso) e teto', () => {
  const leve = carregarDieta({ 'am.perfil': { sexo: 'f' }, 'am.dieta': { peso: 30, altura: 150, idade: 25, atividade: 'sedentario' } });
  assert.equal(leve.metaAgua().ml, 1600); // piso feminino
  const grande = carregarDieta({ 'am.perfil': { sexo: 'm' }, 'am.dieta': { peso: 200, altura: 190, idade: 30, atividade: 'atleta' } });
  assert.equal(grande.metaAgua().ml, 5000); // teto
});

test('metaAgua manual prevalece', () => {
  const d = carregarDieta({ 'am.perfil': { sexo: 'm' }, 'am.dieta': { aguaManual: 2500, peso: 80, altura: 180, idade: 30 } });
  const ma = d.metaAgua();
  assert.equal(ma.ml, 2500);
  assert.equal(ma.manual, true);
});

test('somarAgua acumula, limita em 0 e 10000 e persiste', () => {
  const d = carregarDieta();
  const dia = '2026-06-10';
  assert.equal(d.somarAgua(dia, 500), 500);
  assert.equal(d.somarAgua(dia, 300), 800);
  assert.equal(d.aguaDia(dia), 800);
  assert.equal(d.somarAgua(dia, -2000), 0); // não fica negativo
  assert.equal(d.somarAgua(dia, 999999), 10000); // teto
});

test('sequenciaAgua conta dias seguidos batendo a meta', () => {
  const base = hoje();
  const d = carregarDieta({ 'am.perfil': { sexo: 'm' }, 'am.dieta': { aguaManual: 2000 } });
  d.somarAgua(base, 2000);               // hoje bateu
  d.somarAgua(somaDiasIso(base, -1), 2000); // ontem
  d.somarAgua(somaDiasIso(base, -2), 2000); // anteontem
  d.somarAgua(somaDiasIso(base, -3), 500);  // não bateu (quebra)
  const seq = d.sequenciaAgua();
  assert.equal(seq.atual, 3);
  assert.equal(seq.bateuHoje, true);
  assert.equal(seq.recorde, 3);
  assert.equal(seq.prox[0], 7);
});

test('sequenciaAgua mantém sequência se hoje ainda não bateu mas ontem bateu', () => {
  const base = hoje();
  const d = carregarDieta({ 'am.perfil': { sexo: 'm' }, 'am.dieta': { aguaManual: 2000 } });
  d.somarAgua(base, 500); // hoje insuficiente
  d.somarAgua(somaDiasIso(base, -1), 2000);
  d.somarAgua(somaDiasIso(base, -2), 2100);
  const seq = d.sequenciaAgua();
  assert.equal(seq.atual, 2); // conta até ontem
  assert.equal(seq.bateuHoje, false);
});

test('sequenciaAgua calcula recorde histórico maior que a sequência atual', () => {
  const base = hoje();
  const d = carregarDieta({ 'am.perfil': { sexo: 'm' }, 'am.dieta': { aguaManual: 1000 } });
  // recorde antigo de 4 dias
  d.somarAgua(somaDiasIso(base, -10), 1000);
  d.somarAgua(somaDiasIso(base, -9), 1000);
  d.somarAgua(somaDiasIso(base, -8), 1000);
  d.somarAgua(somaDiasIso(base, -7), 1000);
  // atual de 2 dias
  d.somarAgua(base, 1000);
  d.somarAgua(somaDiasIso(base, -1), 1000);
  const seq = d.sequenciaAgua();
  assert.equal(seq.atual, 2);
  assert.equal(seq.recorde, 4);
});

test('AGUA_CONQUISTAS tem marcos ordenados e únicos', () => {
  const { AGUA_CONQUISTAS } = carregarDieta();
  const dias = AGUA_CONQUISTAS.map(x => x[0]);
  assert.equal(JSON.stringify(dias), JSON.stringify([...dias].sort((a, b) => a - b)));
  assert.equal(new Set(dias).size, dias.length);
  for (const [n, ic, nome] of AGUA_CONQUISTAS) {
    assert.ok(n > 0);
    assert.ok(typeof ic === 'string' && ic.length > 0);
    assert.ok(typeof nome === 'string' && nome.length > 0);
  }
});
