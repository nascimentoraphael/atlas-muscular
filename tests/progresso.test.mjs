import test from 'node:test';
import assert from 'node:assert/strict';
import { carregar, criarAmbiente } from './helpers/load.mjs';

function carregarExtras(historico = []) {
  const env = carregar(['data.js', 'planos.js', 'extras.js'], criarAmbiente({
    ls: { 'am.historico': historico },
  }));
  return env.window.EXTRA._teste;
}

const diaMs = (iso) => new Date(iso + 'T12:00:00').getTime();
const hist = (dias, mkReg) => dias.map((d, i) => mkReg(d, i));

test('e1rm calcula estimativa e trata casos de borda', () => {
  const { e1rm } = carregarExtras();
  assert.equal(e1rm(0, 10), 0);
  assert.equal(e1rm(100, 0), 0);
  assert.equal(e1rm(100, 1), 100); // 1 rep = a própria carga
  assert.ok(Math.abs(e1rm(100, 10) - 133.333) < 0.01);
  assert.ok(e1rm(80, 5) > 80);
});

test('volume/séries somam corretamente', () => {
  const { volumeDe, volumeReg, seriesTotais } = carregarExtras();
  assert.equal(volumeDe([{ carga: 100, reps: 5 }, { carga: 100, reps: 5 }]), 1000);
  const reg = { itens: [
    { series: [{ carga: 50, reps: 10 }, { carga: 50, reps: 8 }] },
    { series: [{ carga: 20, reps: 12 }] },
  ] };
  assert.equal(seriesTotais(reg), 3);
  assert.equal(volumeReg(reg), 50 * 10 + 50 * 8 + 20 * 12);
});

test('recordes extraem maior carga, e1rm e reps por exercício', () => {
  const h = [
    { id: 'a', fim: diaMs('2026-06-01'), itens: [{ exId: 'supino-reto-com-barra', series: [{ carga: 80, reps: 5 }, { carga: 70, reps: 8 }] }] },
    { id: 'b', fim: diaMs('2026-06-05'), itens: [{ exId: 'supino-reto-com-barra', series: [{ carga: 85, reps: 3 }] }] },
    { id: 'c', fim: diaMs('2026-06-06'), itens: [{ exId: 'agachamento-livre', series: [{ carga: 100, reps: 5 }] }] },
  ];
  const { recordes, e1rm } = carregarExtras(h);
  const r = recordes();
  assert.equal(r['supino-reto-com-barra'].carga.valor, 85);
  assert.equal(r['supino-reto-com-barra'].reps.valor, 8);
  assert.ok(Math.abs(r['supino-reto-com-barra'].e1rm.valor - e1rm(85, 3)) < 0.01); // 85x3 (93.5) > 80x5 (93.33)
  assert.equal(r['agachamento-livre'].carga.valor, 100);
});

test('recordes ignora séries sem carga para carga/e1rm mas conta reps', () => {
  const h = [{ id: 'a', fim: diaMs('2026-06-01'), itens: [{ exId: 'flexao-de-braco', series: [{ carga: 0, reps: 15 }, { carga: 0, reps: 12 }] }] }];
  const r = carregarExtras(h).recordes();
  assert.equal(r['flexao-de-braco'].reps.valor, 15);
  assert.equal(r['flexao-de-braco'].carga, null);
});

test('historicoExercicio retorna sessões ordenadas com métricas', () => {
  const h = [
    { id: 'b', fim: diaMs('2026-06-10'), itens: [{ exId: 'agachamento-livre', series: [{ carga: 100, reps: 5 }] }] },
    { id: 'a', fim: diaMs('2026-06-01'), itens: [{ exId: 'agachamento-livre', series: [{ carga: 90, reps: 5 }, { carga: 90, reps: 5 }] }] },
    { id: 'c', fim: diaMs('2026-06-05'), itens: [{ exId: 'supino-reto-com-barra', series: [{ carga: 60, reps: 8 }] }] },
  ];
  const { historicoExercicio } = carregarExtras(h);
  const hx = historicoExercicio('agachamento-livre');
  assert.equal(hx.length, 2);
  assert.ok(hx[0].data < hx[1].data, 'ordem cronológica');
  assert.equal(hx[0].cargaMax, 90);
  assert.equal(hx[0].volume, 900);
  assert.equal(hx[1].cargaMax, 100);
});

test('esteira usa velocidade, inclinação e tempo em vez de carga/reps', () => {
  const h = [{
    id: 'a', fim: diaMs('2026-06-01'),
    itens: [{ exId: 'corrida-na-esteira', series: [
      { carga: 0, reps: 0, velocidade: 8, inclinacao: 2, tempo: 600 },
      { carga: 0, reps: 0, velocidade: 10, inclinacao: 5, tempo: 900 },
    ] }],
  }];
  const { historicoExercicio, ehEsteira, distanciaReg, tempoReg, volumeReg } = carregarExtras(h);
  assert.ok(ehEsteira('corrida-na-esteira'));
  const hx = historicoExercicio('corrida-na-esteira')[0];
  assert.equal(hx.cargaMax, 0);
  assert.equal(hx.repsMax, 0);
  assert.equal(hx.velMax, 10);
  assert.equal(hx.inclMax, 5);
  assert.equal(hx.tempoTotal, 1500);
  assert.equal(volumeReg(h[0]), 0);
  assert.equal(tempoReg(h[0]), 1500);
  const esperado = (8 * 600 + 10 * 900) / 3600; // km
  assert.ok(Math.abs(hx.distancia - esperado) < 0.001);
  assert.ok(Math.abs(distanciaReg(h[0]) - esperado) < 0.001);
});

test('sequenciaSemanas conta semanas consecutivas com treino', () => {
  const { sequenciaSemanas, inicioSemana } = carregarExtras();
  const base = inicioSemana(Date.now()); // início da semana atual
  const h = [
    { fim: base + 864e5 }, // esta semana
    { fim: base - 7 * 864e5 + 864e5 }, // semana passada
    { fim: base - 14 * 864e5 + 864e5 }, // 2 semanas atrás
  ];
  assert.equal(sequenciaSemanas(h), 3);
});

test('sequenciaSemanas tolera semana atual ainda sem treino (conta a partir da anterior)', () => {
  const { sequenciaSemanas, inicioSemana } = carregarExtras();
  const base = inicioSemana(Date.now());
  const h = [
    { fim: base - 7 * 864e5 + 864e5 }, // semana passada
    { fim: base - 14 * 864e5 + 864e5 }, // 2 semanas atrás
  ];
  assert.equal(sequenciaSemanas(h), 2);
});

test('sequenciaSemanas quebra quando falta uma semana', () => {
  const { sequenciaSemanas, inicioSemana } = carregarExtras();
  const base = inicioSemana(Date.now());
  const h = [
    { fim: base + 864e5 }, // esta semana
    // pulou semana passada
    { fim: base - 14 * 864e5 + 864e5 },
  ];
  assert.equal(sequenciaSemanas(h), 1);
});

test('ofensivaTreino conta dias consecutivos e recorde', () => {
  const hoje = new Date();
  const iso = (n) => { const d = new Date(hoje); d.setDate(d.getDate() + n); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
  const mk = (d) => ({ id: d, fim: diaMs(d), itens: [{ exId: 'agachamento-livre', series: [{ carga: 50, reps: 5 }] }], prs: [] });
  // 3 dias seguidos terminando hoje + um gap antigo
  const h = [mk(iso(0)), mk(iso(-1)), mk(iso(-2)), mk(iso(-10)), mk(iso(-11))];
  const { ofensivaTreino } = carregarExtras(h);
  const of = ofensivaTreino(h);
  assert.equal(of.atual, 3);
  assert.equal(of.recorde, 3);
  assert.equal(of.treinouHoje, true);
  assert.equal(of.prox[0], 7); // próximo marco = 7 dias
});

test('ofensivaTreino mantém sequência se ainda não treinou hoje mas treinou ontem', () => {
  const hoje = new Date();
  const iso = (n) => { const d = new Date(hoje); d.setDate(d.getDate() + n); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
  const mk = (d) => ({ id: d, fim: diaMs(d), itens: [{ exId: 'agachamento-livre', series: [{ carga: 50, reps: 5 }] }], prs: [] });
  const h = [mk(iso(-1)), mk(iso(-2))]; // ontem e anteontem, nada hoje
  const of = carregarExtras(h).ofensivaTreino(h);
  assert.equal(of.atual, 2);
  assert.equal(of.treinouHoje, false);
});

test('statsGamificacao soma PRs, volume e maior carga', () => {
  const h = [
    { id: '1', fim: diaMs('2026-06-01'), prs: [{ exId: 'agachamento-livre', tipo: 'carga', valor: 100 }], itens: [{ exId: 'agachamento-livre', series: [{ carga: 100, reps: 5 }] }] },
    { id: '2', fim: diaMs('2026-06-02'), prs: [{ exId: 'agachamento-livre', tipo: 'e1rm', valor: 120 }, { exId: 'supino-reto-com-barra', tipo: 'carga', valor: 80 }], itens: [{ exId: 'supino-reto-com-barra', series: [{ carga: 80, reps: 5 }, { carga: 80, reps: 5 }] }] },
  ];
  const g = carregarExtras(h).statsGamificacao(h);
  assert.equal(g.totalPRs, 3);
  assert.equal(g.volTotal, 100 * 5 + 80 * 5 + 80 * 5);
  assert.equal(g.maiorCarga.valor, 100);
  assert.equal(g.maiorCarga.exId, 'agachamento-livre');
  assert.equal(g.conquistasPR.length, 1); // marco de 1
  assert.equal(g.proxPR[0], 5);
});
