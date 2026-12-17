#!/usr/bin/env node
// Pré-busca vídeos do YouTube para cada exercício e gênero e gera videos-data.js.
// Uso: node ferramentas/buscar-videos.mjs [--limite N] [--refazer id1,id2]
// A chave é lida de ~/.yt-key (ou da variável YT_KEY) e nunca é gravada no site.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ESTADO = path.join(RAIZ, 'ferramentas', 'videos-data.json');
const SAIDA = path.join(RAIZ, 'videos-data.js');

const args = process.argv.slice(2);
const limite = +(args[args.indexOf('--limite') + 1] || 0) || Infinity;
const refazer = args.includes('--refazer') ? new Set(args[args.indexOf('--refazer') + 1].split(',')) : new Set();

const CHAVE = (process.env.YT_KEY || fs.readFileSync(path.join(os.homedir(), '.yt-key'), 'utf8')).trim();

// Carrega os dados do site sem navegador
const ctx = { window: {} };
vm.createContext(ctx);
for (const f of ['data.js', 'planos.js']) vm.runInContext(fs.readFileSync(path.join(RAIZ, f), 'utf8'), ctx);
const { EXERCICIOS, PLANOS_PRONTOS } = ctx.window;

// Prioridade: exercícios usados nos planos primeiro, depois os demais
const usoPlanos = {};
for (const p of PLANOS_PRONTOS) for (const d of p.dias) for (const [id] of d.itens) usoPlanos[id] = (usoPlanos[id] || 0) + 1;
const ordem = [...EXERCICIOS].sort((a, b) => (usoPlanos[b.id] || 0) - (usoPlanos[a.id] || 0));

const estado = fs.existsSync(ESTADO) ? JSON.parse(fs.readFileSync(ESTADO, 'utf8')) : {};
const norm = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const PALAVRAS_VAZIAS = new Set(['com', 'de', 'do', 'da', 'no', 'na', 'em', 'e', 'o', 'a', 'para', 'baixo']);

async function api(endpoint, params) {
  const u = `https://www.googleapis.com/youtube/v3/${endpoint}?` + new URLSearchParams({ ...params, key: CHAVE });
  const r = await fetch(u);
  const j = await r.json();
  if (j.error) {
    const motivo = j.error.errors?.[0]?.reason || j.error.status;
    const e = new Error(`${j.error.code} ${motivo}: ${j.error.message}`);
    e.cota = /quota|rateLimit/i.test(motivo) || /quota/i.test(j.error.message || '');
    throw e;
  }
  return j;
}

const segundos = iso => { const m = iso?.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/); return m ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : 0; };

const NOMES_F = ['ana', 'isabella', 'isabela', 'tay', 'juliana', 'camila', 'mariana', 'fernanda', 'gabriela', 'bruna', 'carol', 'carolina',
  'paula', 'patricia', 'larissa', 'aline', 'amanda', 'beatriz', 'bia', 'leticia', 'renata', 'vanessa', 'priscila', 'thais', 'natalia',
  'jessica', 'daniela', 'dani', 'carla', 'raquel', 'gracyanne', 'bella', 'luiza', 'luisa', 'maria', 'julia', 'laura', 'rafaela', 'rafa',
  'sabrina', 'monica', 'simone', 'tatiane', 'tati', 'karina', 'karol', 'nathalia', 'gabi', 'debora', 'adriana', 'cris', 'michelle',
  'personal feminina', 'treino feminino', 'fit girl', 'girls'];
const NOMES_M = ['laercio', 'fabio', 'rodrigo', 'leandro', 'julio', 'fabricio', 'aurelio', 'ricardo', 'jezer', 'renato', 'paulo',
  'marcos', 'marcelo', 'bruno', 'felipe', 'gustavo', 'lucas', 'rafael', 'thiago', 'tiago', 'diego', 'andre', 'carlos', 'eduardo',
  'gabriel', 'joao', 'jose', 'pedro', 'mateus', 'matheus', 'vinicius', 'leonardo', 'alexandre', 'daniel', 'guilherme', 'henrique',
  'igor', 'caio', 'renan', 'murilo', 'raphael', 'samuel', 'balestrin', 'cariani', 'twin'];
const VARIANTES = ['inclinado', 'declinado', 'smith', 'halter', 'maquina', 'cabo', 'polia', 'unilateral', 'sumo', 'bulgaro',
  'frontal', 'hack', 'goblet', 'kettlebell', 'elastico', 'banda', 'trx', 'bosu', 'sentado', 'deitado', 'barra fixa', 'graviton'];
const raiz = w => w.replace(/(es|s)$/, '');
const tokensDe = txt => norm(txt).replace(/\(.*?\)/g, ' ').split(/[^a-z0-9]+/).filter(w => w.length > 2 && !PALAVRAS_VAZIAS.has(w)).map(raiz);
const VOCAB = new Set(EXERCICIOS.flatMap(e => tokensDe(e.nome)));
const temPalavra = (t, w) => new RegExp(`(^|[^a-z])${w}([^a-z]|$)`).test(t);

// Vários exercícios só têm tutoriais em inglês (ex.: medicine ball). Sem isso o
// título em inglês nunca casaria com o nome em português e a nota ficaria negativa.
// A chave é o token do nome em português; os valores são os equivalentes em inglês.
const ALIASES = {
  arremesso: ['throw', 'pass'],
  bola: ['ball'],
  medicinal: ['medicine', 'med ball', 'medball'],
  peito: ['chest'],
  pinca: ['pinch'],
  anilha: ['anilhas', 'plate'],
  anilhas: ['anilha', 'plate'],
  rolo: ['foam roll', 'foam roller', 'roller'],
  espuma: ['foam'],
  panturrilha: ['calf', 'calves'],
};
const casaTermo = (t, w) => t.includes(w) || (ALIASES[w] || []).some(a => t.includes(a));

const ehFem = v => /(^|[^a-z])(mulher|mulheres|feminin\w*|garota|girl|women|female)([^a-z]|$)/.test(norm(v.titulo + ' ' + v.canal))
  || NOMES_F.some(w => temPalavra(norm(v.canal), w));

function nota(v, ex, genero, evitarId) {
  const t = norm(v.titulo + ' ' + v.canal), canal = norm(v.canal), nomeEx = norm(ex.nome);
  const tokens = nomeEx.replace(/\(.*?\)/g, ' ').split(/[^a-z0-9]+/).filter(w => w.length > 2 && !PALAVRAS_VAZIAS.has(w));
  const acerto = tokens.filter(w => casaTermo(t, w)).length / Math.max(1, tokens.length);
  let n = acerto * 50;
  if (acerto < 0.5) n -= 15;
  // Palavras de outros exercícios da biblioteca que não fazem parte deste (ex.: "francês" em tríceps na corda)
  const meus = new Set(tokensDe(ex.nome));
  const alheios = new Set(tokensDe(v.titulo).filter(w => VOCAB.has(w) && !meus.has(w)));
  n -= Math.min(24, alheios.size * 8);
  if (/(^|[^a-z])(the|how to|exercise|workout|correcting)([^a-z]|$)/.test(norm(v.titulo))) n -= 10; // prefere português
  // Variação diferente da pedida (ex.: "inclinado" quando o exercício é supino reto)
  // (sinônimos não contam: cabo = polia; "halter" num exercício que já é com halteres)
  const sinonimo = w => (w === 'halter' && ex.equip === 'halteres') || (['cabo', 'polia'].includes(w) && /cabo|polia/.test(nomeEx));
  if (VARIANTES.some(w => temPalavra(t, w) && !nomeEx.includes(w) && !sinonimo(w))) n -= 20;
  // Gênero: pelo título e pelo nome do canal
  const fem = ehFem(v), masc = NOMES_M.some(w => temPalavra(canal, w));
  if (genero === 'f') n += (fem ? 20 : 0) - (masc ? 12 : 0); else n += (masc ? 6 : 0) - (fem ? 12 : 0);
  if (v.id === evitarId) n -= 12; // diferente do vídeo escolhido para o outro gênero
  // Duração: demonstrações curtas, mas não clipes de poucos segundos
  if (v.dur < 15) n -= 25; else if (v.dur <= 360) n += 15; else if (v.dur > 900) n -= 25; else n -= 12;
  if (/treino completo|rotina completa|ficha|(^|[^a-z])live([^a-z]|$)|podcast|vlog|desafio|reagindo|react/.test(t)) n -= 20;
  if (/como fazer|execu|tecnica|correto|correta|passo a passo|tutorial|aprenda|forma certa/.test(t)) n += 10;
  n += Math.min(15, Math.log10((v.views || 0) + 1) * 2.5);
  return Math.round(n * 10) / 10;
}

// Termos de busca mais específicos para nomes ambíguos
const BUSCA = {
  'postura-da-crianca': 'postura da criança yoga balasana',
  'cachorro-olhando-para-baixo': 'postura cachorro olhando para baixo yoga adho mukha',
  'crucifixo-no-cabo': 'crucifixo crossover na polia peitoral',
  'crossover-na-polia-baixa': 'crossover polia baixa peitoral inferior',
  'abdominal-crunch': 'abdominal supra crunch no chão',
  'remada-sentada-no-cabo': 'remada baixa sentada triângulo polia',
  'alongamento-de-posteriores-sentado': 'alongamento posterior de coxa sentado',
  'elevacao-de-pernas-suspenso': 'elevação de pernas pendurado na barra abdominal',
  'pike-push-up': 'pike push up flexão para ombros',
  'alongamento-de-quadriceps-em-pe': 'alongamento de quadríceps em pé',
  'borboleta-alongamento': 'alongamento borboleta adutores sentado',
  'mergulho-no-banco': 'tríceps mergulho no banco',
  'hundred': 'hundred pilates exercício abdominal cem',
  'slam-com-bola-medicinal': 'medicine ball slam arremessar bola medicinal no chão',
  'kettlebell-gorilla-row': 'gorilla row kettlebell remada',
  'arremesso-de-bola-medicinal-no-peito': 'medicine ball chest pass',
  'pinca-com-anilhas': 'pegada em pinça com anilhas',
  'rolo-de-espuma-no-quadriceps': 'liberação miofascial com rolo no quadríceps',
  'liberacao-de-panturrilha-com-bola': 'liberação miofascial panturrilha com bolinha',
  'paralelas': 'mergulho nas paralelas dips tríceps',
  'rosca-no-cabo': 'rosca bíceps na polia baixa barra',
  'hiperextensao-lombar': 'hiperextensão lombar banco romano',
  'caminhada-do-fazendeiro': 'farmer walk caminhada do fazendeiro',
  'kettlebell-press': 'kettlebell press desenvolvimento unilateral',
  'suspensao-na-barra': 'dead hang suspensão passiva na barra fixa',
  'rosca-biceps-no-trx': 'rosca bíceps no TRX suspensão',
  'agachamento-com-peso-corporal': 'agachamento livre sem peso air squat',
};
// Abaixo desta nota o vídeo costuma ser de outro exercício: não vai para o site e é buscado de novo uma vez
const NOTA_MINIMA = 30;
async function buscar(ex, genero) {
  const base = BUSCA[ex.id] || ex.nome;
  // A API às vezes devolve zero resultados para buscas longas: tenta termos mais simples antes de desistir
  const tentativas = genero === 'f'
    ? [`${base} execução correta mulher`, `${base} mulher`, `${base} como fazer`]
    : [`${base} execução correta`, `${base} como fazer`, base];
  let s = { items: [] };
  for (const q of tentativas) {
    s = await api('search', {
      part: 'snippet', type: 'video', videoEmbeddable: 'true', safeSearch: 'strict',
      relevanceLanguage: 'pt', regionCode: 'BR', maxResults: '10', q,
    });
    if (s.items?.length) break;
  }
  const ids = s.items.map(i => i.id.videoId).filter(Boolean);
  if (!ids.length) return [];
  const det = await api('videos', { part: 'contentDetails,statistics,status', id: ids.join(',') }); // custo 1
  const info = Object.fromEntries(det.items.map(i => [i.id, i]));
  const candidatos = s.items
    .filter(i => i.id.videoId && info[i.id.videoId]?.status?.embeddable !== false)
    .map(i => {
      const d = info[i.id.videoId];
      return {
        id: i.id.videoId,
        titulo: i.snippet.title.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&'),
        canal: i.snippet.channelTitle.replace(/&amp;/g, '&'),
        dur: segundos(d?.contentDetails?.duration),
        views: +(d?.statistics?.viewCount || 0),
      };
    });
  return ordenar(candidatos, ex, genero).slice(0, 8);
}

function gerarSaida() {
  const dados = {};
  for (const [k, v] of Object.entries(estado)) {
    const bons = v.itens.filter(x => (x.nota ?? 100) >= NOTA_MINIMA);
    if (bons.length) dados[k] = bons.map(({ id, titulo, canal, dur }) => ({ id, titulo, canal, dur }));
  }
  fs.writeFileSync(SAIDA, `// Gerado por ferramentas/buscar-videos.mjs em ${new Date().toISOString()}. Não edite à mão.\nwindow.VIDEOS_PRONTOS = ${JSON.stringify(dados)};\n`);
}

function ordenar(itens, ex, genero) {
  const outroTop = genero === 'f' ? estado[`${ex.id}|m`]?.itens?.[0]?.id : null;
  const lista = itens.map(v => ({ ...v, nota: nota(v, ex, genero, outroTop), fem: ehFem(v) })).sort((a, b) => b.nota - a.nota);
  if (genero === 'f' && !lista[0]?.fem) {
    const f = lista.find(x => x.fem && x.nota >= lista[0].nota - 25);
    if (f) return [f, ...lista.filter(x => x !== f)];
  }
  return lista;
}
if (args.includes('--reavaliar')) {
  let mudou = 0;
  for (const g of ['m', 'f']) for (const ex of EXERCICIOS) {
    const k = `${ex.id}|${g}`;
    if (!estado[k]) continue;
    if (!estado[k].itens.length) { delete estado[k]; continue; }
    const antes = estado[k].itens[0].id;
    estado[k].itens = ordenar(estado[k].itens, ex, g);
    if (estado[k].itens[0].id !== antes) { mudou++; console.log(`↺ [${g}] ${ex.nome} → ${estado[k].itens[0].titulo.slice(0, 60)}`); }
  }
  fs.writeFileSync(ESTADO, JSON.stringify(estado, null, 1));
  gerarSaida();
  console.log(`\nReavaliados sem usar a API. Escolha principal mudou em ${mudou}. Total pronto: ${Object.keys(estado).length}/${EXERCICIOS.length * 2}`);
  process.exit(0);
}

let feitas = 0, pulos = 0;
const fraco = k => estado[k] && !estado[k].refeito && (estado[k].itens[0]?.nota ?? 100) < NOTA_MINIMA;
const pendentes = ordem.flatMap(ex => ['m', 'f'].map(g => [ex, g]))
  .filter(([ex, g]) => refazer.has(ex.id) || !estado[`${ex.id}|${g}`])
  .concat(ordem.flatMap(ex => ['m', 'f'].map(g => [ex, g])).filter(([ex, g]) => fraco(`${ex.id}|${g}`)));
console.log(`Pendentes: ${pendentes.length} de ${EXERCICIOS.length * 2}`);
try {
  for (const [ex, g] of pendentes) {
    if (feitas >= limite) break;
    const itens = await buscar(ex, g);
    const k = `${ex.id}|${g}`, eraFraco = fraco(k);
    if (eraFraco) { // junta os antigos com os novos e fica com os melhores
      const vistos = new Map([...estado[k].itens, ...itens].map(v => [v.id, v]));
      estado[k] = { ts: Date.now(), refeito: true, itens: ordenar([...vistos.values()], ex, g).slice(0, 8) };
    } else if (itens.length) estado[k] = { ts: Date.now(), itens };
    feitas++;
    fs.writeFileSync(ESTADO, JSON.stringify(estado, null, 1));
    const top = itens[0];
    console.log(`✓ [${g}] ${ex.nome} → ${top ? `${top.titulo.slice(0, 60)} (${top.dur}s, nota ${top.nota})` : 'nenhum resultado'}`);
    if (!itens.length) pulos++;
  }
} catch (e) {
  if (e.cota) console.log('\n⏸ Cota diária da API esgotada. Rode o script de novo amanhã para continuar de onde parou.');
  else { console.error('\n✗ Erro:', e.message); process.exitCode = 1; }
}
gerarSaida();
const total = Object.keys(estado).length;
console.log(`\nBuscas nesta execução: ${feitas} · Sem resultado: ${pulos} · Total pronto: ${total}/${EXERCICIOS.length * 2}`);
