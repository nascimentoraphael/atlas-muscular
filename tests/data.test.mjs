import test from 'node:test';
import assert from 'node:assert/strict';
import { carregar, criarAmbiente } from './helpers/load.mjs';

const env = carregar(['data.js', 'planos.js'], criarAmbiente());
const { EXERCICIOS, MUSCULOS, EQUIPAMENTOS, NIVEIS, PLANOS_PRONTOS } = env.window;

test('catálogos básicos existem', () => {
  assert.ok(Object.keys(MUSCULOS).length >= 10);
  assert.ok(Object.keys(EQUIPAMENTOS).length >= 10);
  assert.deepEqual(Object.keys(NIVEIS).sort(), ['avancado', 'iniciante', 'intermediario']);
  assert.ok(Array.isArray(EXERCICIOS) && EXERCICIOS.length > 100);
  assert.ok(Array.isArray(PLANOS_PRONTOS) && PLANOS_PRONTOS.length >= 4);
});

test('exercícios têm ids únicos e slug válido', () => {
  const ids = EXERCICIOS.map(e => e.id);
  assert.equal(new Set(ids).size, ids.length, 'ids duplicados');
  for (const e of EXERCICIOS) {
    assert.match(e.id, /^[a-z0-9]+(?:-[a-z0-9]+)*$/, `slug inválido: ${e.id}`);
    assert.ok(e.nome && e.nome.length > 2);
  }
});

test('exercícios referenciam músculo/equipamento/nível válidos', () => {
  for (const e of EXERCICIOS) {
    assert.ok(MUSCULOS[e.musculo], `músculo inválido em ${e.id}: ${e.musculo}`);
    for (const s of e.secundarios) assert.ok(MUSCULOS[s], `secundário inválido em ${e.id}: ${s}`);
    assert.ok(EQUIPAMENTOS[e.equip], `equip inválido em ${e.id}: ${e.equip}`);
    assert.ok(NIVEIS[e.nivel], `nível inválido em ${e.id}: ${e.nivel}`);
    assert.ok(Array.isArray(e.passos) && e.passos.length > 0, `sem passos: ${e.id}`);
  }
});

test('planos prontos referenciam exercícios existentes e têm estrutura válida', () => {
  const ids = new Set(EXERCICIOS.map(e => e.id));
  for (const p of PLANOS_PRONTOS) {
    assert.ok(p.id && p.nome);
    assert.ok(p.semanas >= 1 && p.semanas <= 16);
    assert.ok(Array.isArray(p.dias) && p.dias.length >= 1);
    for (const d of p.dias) {
      assert.ok(d.nome);
      assert.ok(Array.isArray(d.itens) && d.itens.length > 0);
      for (const [id, series, reps, descanso] of d.itens) {
        assert.ok(ids.has(id), `plano ${p.id} referencia exercício inexistente: ${id}`);
        assert.ok(series >= 1);
        assert.ok(String(reps).length > 0);
        assert.ok(descanso >= 0);
      }
    }
  }
});
