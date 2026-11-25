// Gera supabase/functions/gerar-treino/catalogo.ts a partir de data.js (rodar após mudar exercícios).
import fs from 'node:fs'; import vm from 'node:vm';
const ctx = { window: {} }; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(new URL('../data.js', import.meta.url), 'utf8'), ctx);
const { EXERCICIOS, MUSCULOS, EQUIPAMENTOS } = ctx.window;
const linhas = EXERCICIOS.map(e => [e.id, e.nome, e.musculo, e.secundarios.join('+'), e.equip, e.nivel].join('|'));
const out = `// Gerado por ferramentas/gerar-catalogo.mjs. Não editar à mão.
export const MUSCULOS = ${JSON.stringify(Object.fromEntries(Object.entries(MUSCULOS).map(([k, v]) => [k, v.nome])))};
export const EQUIPAMENTOS = ${JSON.stringify(Object.fromEntries(Object.entries(EQUIPAMENTOS).map(([k, v]) => [k, v.nome])))};
// id|nome|músculo principal|secundários|equipamento|nível
export const CATALOGO = ${JSON.stringify(linhas.join('\n'))};
export const IDS = new Set(CATALOGO.split("\\n").map((l) => l.split("|")[0]));
`;
fs.writeFileSync(new URL('../supabase/functions/gerar-treino/catalogo.ts', import.meta.url), out);
console.log('catálogo:', EXERCICIOS.length, 'exercícios');
