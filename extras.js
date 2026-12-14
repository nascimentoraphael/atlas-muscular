// Registro de treinos, progresso, planos e vídeos do Atlas Muscular.
(function () {
  const { MUSCULOS, EQUIPAMENTOS, EXERCICIOS, PLANOS_PRONTOS, NIVEIS } = window;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const porId = Object.fromEntries(EXERCICIOS.map(e => [e.id, e]));
  // Exercícios de esteira não usam carga/repetições: registram velocidade, inclinação e tempo.
  const CARDIO_ESTEIRA = new Set(['corrida-na-esteira']);
  const ehEsteira = exId => CARDIO_ESTEIRA.has(exId);
  const serieEsteira = s => s.velocidade != null || s.tempo != null;
  const temDadosEsteira = it => ehEsteira(it.exId) && it.series.some(serieEsteira);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const ler = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const gravar = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  const AM = () => window.AM;
  const app = () => document.getElementById('app');
  const toast = m => AM().toast(m);

  // ---------- Formatação ----------
  const num = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : 0; };
  const fmtN = (n, d = 1) => (+n).toLocaleString('pt-BR', { maximumFractionDigits: d });
  const fmtData = (ts, ano = true) => new Date(ts).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', ...(ano ? { year: 'numeric' } : {}) });
  const fmtDur = min => min >= 60 ? `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, '0')}min` : `${min} min`;
  const fmtRelogio = s => { s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), ss = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(ss).padStart(2, '0'); };
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const tempoSerie = s => num(s.tempo) + (s.inicio ? (Date.now() - s.inicio) / 1000 : 0); // segundos, inclui cronômetro em andamento
  const pararCrono = s => { s.tempo = Math.max(1, Math.round(tempoSerie(s))); s.inicio = 0; };
  const distanciaSerie = s => (num(s.velocidade) * num(s.tempo)) / 3600; // km

  // ---------- Dados ----------
  const historico = () => ler('am.historico', []);
  const salvarHistorico = h => gravar('am.historico', h);
  const sessao = () => ler('am.sessao', null);
  const salvarSessao = s => s ? gravar('am.sessao', s) : localStorage.removeItem('am.sessao');

  const e1rm = (carga, reps) => (carga > 0 && reps > 0) ? (reps === 1 ? carga : carga * (1 + reps / 30)) : 0;
  const volumeDe = series => series.reduce((t, s) => t + num(s.carga) * num(s.reps), 0);
  const seriesTotais = reg => reg.itens.reduce((t, it) => t + it.series.length, 0);
  const volumeReg = reg => reg.itens.reduce((t, it) => t + volumeDe(it.series), 0);
  const distanciaDe = series => series.reduce((t, s) => t + distanciaSerie(s), 0);
  const distanciaReg = reg => reg.itens.reduce((t, it) => t + (ehEsteira(it.exId) ? distanciaDe(it.series) : 0), 0);
  const tempoReg = reg => reg.itens.reduce((t, it) => t + (ehEsteira(it.exId) ? it.series.reduce((u, s) => u + num(s.tempo), 0) : 0), 0);

  // Desempenho por sessão de um exercício (ordem cronológica)
  function historicoExercicio(exId, h = historico()) {
    const out = [];
    for (const reg of h) for (const it of reg.itens) {
      if (it.exId !== exId || !it.series.length) continue;
      out.push({
        data: reg.fim, regId: reg.id, series: it.series,
        cargaMax: Math.max(...it.series.map(s => num(s.carga))),
        e1rm: Math.max(...it.series.map(s => e1rm(num(s.carga), num(s.reps)))),
        repsMax: Math.max(...it.series.map(s => num(s.reps))),
        volume: volumeDe(it.series),
        velMax: Math.max(...it.series.map(s => num(s.velocidade))),
        inclMax: Math.max(...it.series.map(s => num(s.inclinacao))),
        tempoTotal: it.series.reduce((t, s) => t + num(s.tempo), 0),
        distancia: distanciaDe(it.series),
      });
    }
    return out.sort((a, b) => a.data - b.data);
  }

  function recordes(h = historico()) {
    const r = {};
    for (const reg of [...h].sort((a, b) => a.fim - b.fim)) for (const it of reg.itens) for (const s of it.series) {
      const x = r[it.exId] ||= { carga: null, e1rm: null, reps: null };
      const atual = { carga: num(s.carga), e1rm: e1rm(num(s.carga), num(s.reps)), reps: num(s.reps) };
      for (const k of ['carga', 'e1rm', 'reps']) {
        if (atual[k] > 0 && (!x[k] || atual[k] > x[k].valor)) x[k] = { valor: atual[k], data: reg.fim, serie: s };
      }
    }
    return r;
  }

  function ultimaVez(exId) {
    const h = historicoExercicio(exId);
    return h[h.length - 1] || null;
  }

  // ---------- Sessão de treino ----------
  function iniciarSessao({ nome, itens, origem = null }) {
    const atual = sessao();
    if (atual && atual.itens.some(it => it.series.some(s => s.feito)) &&
        !confirm('Já existe um treino em andamento. Descartar e começar outro?')) { location.hash = '#/treinar'; return; }
    salvarSessao({
      id: uid(), nome: nome || 'Treino', inicio: Date.now(), origem, descansoAte: 0, descansoTotal: 0,
      itens: AM().normalizarBiset(itens.filter(it => porId[it.id]).map(novoItemSessao)),
    });
    location.hash = '#/treinar';
    if (location.hash === '#/treinar') AM().render();
  }

  // Sessões antigas de esteira tinham carga/reps; converte para o formato com tempo.
  function migrarSessaoEsteira(s) {
    let mudou = false;
    for (const it of s.itens || []) {
      if (!ehEsteira(it.exId)) continue;
      for (const serie of it.series || []) {
        if (serie.velocidade != null) continue;
        serie.velocidade = ''; serie.inclinacao = ''; serie.tempo = 0; serie.inicio = 0;
        delete serie.carga; delete serie.reps; mudou = true;
      }
    }
    if (mudou) salvarSessao(s);
    return s;
  }

  function novoItemSessao(it) {
    const n = Math.max(1, it.series || 3);
    if (ehEsteira(it.id)) {
      const alvo = String(it.reps ?? '').trim();
      const alvoTxt = !alvo || alvo === '0' ? '10 min' : /^\d+$/.test(alvo) ? `${alvo} min` : alvo;
      return {
        exId: it.id, alvo: `${n} × ${alvoTxt}`, descanso: it.descanso ?? 60,
        series: Array.from({ length: n }, () => ({ velocidade: '', inclinacao: '', tempo: 0, inicio: 0, feito: false })),
        ...(it.biset ? { biset: it.biset } : {}),
      };
    }
    return {
      exId: it.id, alvo: `${n} × ${it.reps || '10'}`, descanso: it.descanso ?? 90,
      repsAlvo: parseInt(it.reps) || '',
      series: Array.from({ length: n }, () => ({ carga: '', reps: '', feito: false })),
      ...(it.biset ? { biset: it.biset } : {}),
    };
  }

  // Lista da sessão com os bi-sets agrupados e o botão de juntar entre exercícios soltos
  function listaSessao(itens) {
    if (!itens.length) return '<div class="vazio">Adicione exercícios abaixo para começar.</div>';
    let html = '';
    for (let i = 0; i < itens.length; i++) {
      const it = itens[i], prox = itens[i + 1];
      if (it.biset && prox?.biset === it.biset) {
        const desc = prox.descanso; // o descanso do par é o do 2º exercício
        html += `<div class="biset">
          <div class="biset-topo"><span class="biset-tag">🔗 Bi-set</span>
            <small>faça uma série de cada, sem descanso entre eles · descanso de ${desc}s depois do par</small>
            <button class="btn btn-peq" data-op="desbiset" data-i="${i}">Desfazer</button></div>
          ${blocoExercicio(it, i, 'a', desc)}${blocoExercicio(prox, i + 1, 'b', desc)}</div>`;
        i++;
      } else html += blocoExercicio(it, i);
      const seg = itens[i + 1];
      if (seg && !itens[i].biset && !seg.biset)
        html += `<button class="biset-link" data-op="biset" data-i="${i}" title="Fazer este exercício e o próximo em sequência, sem descanso entre eles">🔗 bi-set com o próximo</button>`;
    }
    return html;
  }

  // Som curto ao fim do descanso
  function bipe() {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      [0, .25].forEach(t => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.frequency.value = 880; o.connect(g); g.connect(ctx.destination);
        g.gain.setValueAtTime(.2, ctx.currentTime + t); g.gain.exponentialRampToValueAtTime(.001, ctx.currentTime + t + .2);
        o.start(ctx.currentTime + t); o.stop(ctx.currentTime + t + .2);
      });
      navigator.vibrate?.([200, 100, 200]);
    } catch { /* sem áudio */ }
  }

  let ultimoBipe = 0;
  setInterval(() => {
    const s = sessao();
    const cron = $('#cron');
    if (s && cron) cron.textContent = fmtRelogio((Date.now() - s.inicio) / 1000);
    if (s) $$('.crono-t').forEach(el => {
      const it = s.itens[+el.dataset.i], serie = it?.series[+el.dataset.j];
      if (serie) el.textContent = fmtRelogio(tempoSerie(serie));
    });
    if (s) atualizarResumo(s);
    const barra = $('#descanso');
    if (!barra) return;
    const resta = s ? (s.descansoAte - Date.now()) / 1000 : 0;
    if (resta > 0) {
      barra.hidden = false;
      $('#descanso-tempo').textContent = fmtRelogio(resta);
      $('#descanso-prog').style.width = `${100 - (resta / (s.descansoTotal || 1)) * 100}%`;
    } else {
      if (!barra.hidden && s?.descansoAte && ultimoBipe !== s.descansoAte) { ultimoBipe = s.descansoAte; bipe(); toast('Descanso encerrado'); }
      barra.hidden = true;
    }
  }, 250);

  function paginaTreinar() {
    const s = sessao();
    if (!s) return telaInicioTreino();
    migrarSessaoEsteira(s);
    app().innerHTML = `<div id="treino-raiz"></div>`;
    const el = $('#treino-raiz');
    el.innerHTML = `
      <div class="sessao-topo">
        <div>
          <input class="sessao-nome" id="sessao-nome" value="${esc(s.nome)}" aria-label="Nome do treino">
          <div class="sessao-meta">⏱ <span id="cron">${fmtRelogio((Date.now() - s.inicio) / 1000)}</span>
            · <span id="sessao-resumo"></span>
            ${s.origem?.planoNome ? ` · 📅 ${esc(s.origem.planoNome)}` : ''}</div>
        </div>
        <div class="acoes" style="margin:0">
          <button class="btn" id="descartar">Descartar</button>
          <button class="btn btn-primario" id="finalizar">✔ Finalizar treino</button>
        </div>
      </div>
      <div class="sessao-lista">
        ${listaSessao(s.itens)}
      </div>
      <div class="cartao add-ex">
        <h3>Adicionar exercício</h3>
        <input id="add-ex-busca" type="search" placeholder="Digite o nome do exercício…" autocomplete="off">
        <div id="add-ex-res" class="add-ex-res"></div>
      </div>
      <div id="descanso" class="descanso" hidden>
        <div class="descanso-prog"><span id="descanso-prog"></span></div>
        <span>Descanso</span><b id="descanso-tempo">0:00</b>
        <button data-desc="-15">−15s</button><button data-desc="15">+15s</button><button data-desc="0">Pular</button>
      </div>`;
    atualizarResumo();

    $('#sessao-nome').addEventListener('input', ev => { const x = sessao(); x.nome = ev.target.value; salvarSessao(x); });
    $('#descartar').addEventListener('click', () => {
      if (!confirm('Descartar este treino? Nada será salvo.')) return;
      salvarSessao(null); AM().render();
    });
    $('#finalizar').addEventListener('click', finalizar);

    el.addEventListener('input', ev => {
      const t = ev.target;
      if (!t.dataset.campo) return;
      const x = sessao();
      x.itens[+t.dataset.i].series[+t.dataset.j][t.dataset.campo] = t.value;
      salvarSessao(x); atualizarResumo();
    });

    el.addEventListener('click', ev => {
      const b = ev.target.closest('button[data-op]');
      if (!b) return;
      const x = sessao(), i = +b.dataset.i, it = x.itens[i];
      let destaque = null; // série do outro exercício do bi-set, para levar o olho até ela
      switch (b.dataset.op) {
        case 'feito': {
          const j = +b.dataset.j, serie = it.series[j];
          if (!serie.feito) {
            const linha = b.closest('tr');
            if (ehEsteira(it.exId)) {
              // Esteira: sem carga/reps — confere velocidade, inclinação e encerra o cronômetro
              const iv = $('[data-campo="velocidade"]', linha), ii = $('[data-campo="inclinacao"]', linha);
              if (serie.velocidade === '' && iv?.placeholder !== '—') serie.velocidade = iv.placeholder;
              if (serie.inclinacao === '' && ii?.placeholder !== '—') serie.inclinacao = ii.placeholder;
              if (!num(serie.velocidade)) { toast('Informe a velocidade'); iv?.focus(); return; }
              if (serie.inicio) pararCrono(serie);
              if (!serie.tempo) {
                serie.inicio = Date.now();
                toast('Cronômetro iniciado — toque ✓ de novo para concluir');
                break;
              }
              serie.feito = true;
            } else {
              // Completa com os valores sugeridos se o campo estiver vazio
              const ic = $('[data-campo="carga"]', linha), ir = $('[data-campo="reps"]', linha);
              if (serie.carga === '' && ic.placeholder !== '—') serie.carga = ic.placeholder;
              if (serie.reps === '' && ir.placeholder !== '—') serie.reps = ir.placeholder;
              if (!num(serie.reps)) { toast('Informe as repetições'); ir.focus(); return; }
              serie.feito = true;
            }
            const p = AM().parceiroBiset(x.itens, i), outro = x.itens[p];
            if (outro && outro.series[j] && !outro.series[j].feito) {
              // Bi-set: sem descanso, vai direto para a mesma série do outro exercício
              x.descansoAte = 0; destaque = { i: p, j };
              toast(`Bi-set: agora ${porId[outro.exId].nome} (série ${j + 1}), sem descanso`);
            } else {
              const desc = outro ? x.itens[Math.max(i, p)].descanso : it.descanso;
              if (desc > 0) { x.descansoAte = Date.now() + desc * 1000; x.descansoTotal = desc; }
            }
          } else serie.feito = false;
          break;
        }
        case 'crono': {
          const j = +b.dataset.j, serie = it.series[j];
          if (serie.inicio) pararCrono(serie); else serie.inicio = Date.now();
          break;
        }
        case 'biset': if (x.itens[i + 1]) { const id = AM().novoBiset(); it.biset = id; x.itens[i + 1].biset = id; } break;
        case 'desbiset': delete it.biset; if (x.itens[i + 1]) delete x.itens[i + 1].biset; break;
        case 'mais': {
          const ult = it.series[it.series.length - 1];
          it.series.push(ehEsteira(it.exId)
            ? { velocidade: ult?.velocidade ?? '', inclinacao: ult?.inclinacao ?? '', tempo: 0, inicio: 0, feito: false }
            : { carga: ult?.carga ?? '', reps: '', feito: false });
          break;
        }
        case 'menos': if (it.series.length > 1) it.series.pop(); break;
        case 'remover': if (!confirm(`Remover ${porId[it.exId].nome}?`)) return; x.itens.splice(i, 1); break;
        case 'cima': AM().moverItem(x.itens, i, -1); break;
        case 'baixo': AM().moverItem(x.itens, i, 1); break;
      }
      AM().normalizarBiset(x.itens);
      salvarSessao(x); paginaTreinar();
      if (destaque) {
        const linha = $(`[data-campo="carga"][data-i="${destaque.i}"][data-j="${destaque.j}"]`)?.closest('tr');
        if (linha) { linha.classList.add('proxima'); linha.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
      }
    });

    $$('[data-desc]').forEach(b => b.addEventListener('click', () => {
      const x = sessao(), d = +b.dataset.desc;
      if (d === 0) x.descansoAte = 0;
      else { x.descansoAte = Math.max(Date.now(), x.descansoAte + d * 1000); x.descansoTotal = Math.max(x.descansoTotal + d, 1); }
      salvarSessao(x);
    }));

    const busca = $('#add-ex-busca'), res = $('#add-ex-res');
    busca.addEventListener('input', () => {
      const q = norm(busca.value.trim());
      if (!q) { res.innerHTML = ''; return; }
      const exatos = EXERCICIOS.filter(e => AM().buscaEx(e, q));
      res.innerHTML = (exatos.length ? exatos : AM().parecidos(q)).slice(0, 8)
        .map(e => `<button class="chip" data-add="${e.id}">${esc(e.nome)} <small>${MUSCULOS[e.musculo].nome}</small></button>`).join('')
        || '<span class="muted">Nada encontrado</span>';
    });
    res.addEventListener('click', ev => {
      const b = ev.target.closest('[data-add]');
      if (!b) return;
      const x = sessao(); x.itens.push(novoItemSessao({ id: b.dataset.add, series: 3, reps: '10', descanso: 90 }));
      salvarSessao(x); paginaTreinar(); toast('Exercício adicionado');
      $('#add-ex-busca')?.scrollIntoView({ block: 'center' });
    });
  }

  function atualizarResumo(s = sessao()) {
    const el = $('#sessao-resumo');
    if (!s || !el) return;
    let feitas = 0, total = 0, vol = 0, tempo = 0;
    s.itens.forEach(it => it.series.forEach(x => {
      total++;
      if (x.feito) { feitas++; vol += num(x.carga) * num(x.reps); }
      if (ehEsteira(it.exId)) tempo += tempoSerie(x);
    }));
    const partes = [`${feitas}/${total} séries`];
    if (vol > 0) partes.push(`${fmtN(vol, 0)} kg`);
    if (tempo > 0) partes.push(`${fmtRelogio(tempo)} na esteira`);
    el.textContent = partes.join(' · ');
  }

  function blocoExercicio(it, i, papel = null, descPar = 0) {
    const e = porId[it.exId];
    const ant = ultimaVez(it.exId);
    const pr = recordes()[it.exId];
    return `<section class="cartao sessao-ex">
      <header>
        <div class="mini">${corpoSVG(AM().vistaDe(e.musculo), AM().estado.modelo, { primario: [e.musculo], secundario: e.secundarios })}</div>
        <div class="sessao-ex-titulo">
          <a href="#/exercicio/${e.id}"><b>${esc(e.nome)}</b></a>
          <small>Meta ${esc(it.alvo)} · ${papel === 'a' ? 'sem descanso → próximo' : papel === 'b' ? `descanso ${descPar}s após o par` : `descanso ${it.descanso}s`}${pr?.carga ? ` · 🏆 ${fmtN(pr.carga.valor)} kg` : ''}</small>
          ${ant ? `<small class="muted">Última vez (${fmtData(ant.data, false)}): ${ant.series.map(fmtSerie).join(', ')}</small>` : ''}
        </div>
        <div class="ctrl">
          <button data-op="cima" data-i="${i}" title="Subir">↑</button>
          <button data-op="baixo" data-i="${i}" title="Descer">↓</button>
          <button data-op="remover" data-i="${i}" title="Remover">✕</button>
        </div>
      </header>
      ${ehEsteira(it.exId) ? `<div class="rolagem-x">
      <table class="series-tab series-esteira">
        <thead><tr><th>Série</th><th>Anterior</th><th>Velocidade <small>km/h</small></th><th>Inclinação <small>%</small></th><th>Tempo</th><th></th></tr></thead>
        <tbody>${it.series.map((s, j) => {
          const a = ant?.series[j];
          const phV = s.velocidade === '' && j > 0 && it.series[j - 1].velocidade !== '' ? it.series[j - 1].velocidade : (a?.velocidade != null && a.velocidade !== '' ? a.velocidade : '—');
          const phI = s.inclinacao === '' && j > 0 && it.series[j - 1].inclinacao !== '' ? it.series[j - 1].inclinacao : (a?.inclinacao != null && a.inclinacao !== '' ? a.inclinacao : '—');
          const rodando = !!s.inicio;
          return `<tr class="${s.feito ? 'feito' : ''}">
            <td>${j + 1}</td>
            <td class="muted">${a ? fmtSerie(a) : '—'}</td>
            <td><input inputmode="decimal" data-campo="velocidade" data-i="${i}" data-j="${j}" value="${esc(s.velocidade ?? '')}" placeholder="${esc(phV)}" aria-label="Velocidade série ${j + 1}"></td>
            <td><input inputmode="decimal" data-campo="inclinacao" data-i="${i}" data-j="${j}" value="${esc(s.inclinacao ?? '')}" placeholder="${esc(phI)}" aria-label="Inclinação série ${j + 1}"></td>
            <td><button class="crono ${rodando ? 'rodando' : ''}" data-op="crono" data-i="${i}" data-j="${j}" title="${rodando ? 'Pausar cronômetro' : 'Iniciar cronômetro'}"><span class="crono-ic">${rodando ? '⏸' : '▶'}</span> <span class="crono-t" data-i="${i}" data-j="${j}">${fmtRelogio(tempoSerie(s))}</span></button></td>
            <td><button class="check ${s.feito ? 'on' : ''}" data-op="feito" data-i="${i}" data-j="${j}" title="Marcar série como feita">✓</button></td>
          </tr>`;
        }).join('')}</tbody>
      </table></div>` : `<table class="series-tab">
        <thead><tr><th>Série</th><th>Anterior</th><th>kg</th><th>Reps</th><th></th></tr></thead>
        <tbody>${it.series.map((s, j) => {
          const a = ant?.series[j];
          const phC = s.carga === '' && j > 0 && it.series[j - 1].carga !== '' ? it.series[j - 1].carga : (a?.carga ? a.carga : '—');
          const phR = a ? a.reps : (it.repsAlvo || '—');
          return `<tr class="${s.feito ? 'feito' : ''}">
            <td>${j + 1}</td>
            <td class="muted">${a ? fmtSerie(a) : '—'}</td>
            <td><input inputmode="decimal" data-campo="carga" data-i="${i}" data-j="${j}" value="${esc(s.carga)}" placeholder="${esc(phC)}" aria-label="Carga série ${j + 1}"></td>
            <td><input inputmode="numeric" data-campo="reps" data-i="${i}" data-j="${j}" value="${esc(s.reps)}" placeholder="${esc(phR)}" aria-label="Repetições série ${j + 1}"></td>
            <td><button class="check ${s.feito ? 'on' : ''}" data-op="feito" data-i="${i}" data-j="${j}" title="Marcar série como feita">✓</button></td>
          </tr>`;
        }).join('')}</tbody>
      </table>`}
      <div class="acoes" style="margin:8px 0 0">
        <button class="btn btn-peq" data-op="mais" data-i="${i}">＋ Série</button>
        <button class="btn btn-peq" data-op="menos" data-i="${i}">− Série</button>
      </div>
      ${ehEsteira(it.exId) ? '<p class="muted" style="margin:6px 0 0;font-size:12.5px">▶ inicia o cronômetro · ✓ encerra e registra o tempo</p>' : ''}
    </section>`;
  }

  function telaInicioTreino() {
    const g = AM().estado.gerador, salvos = AM().estado.treinos;
    const ativo = ler('am.planoAtivo', null);
    const plano = ativo && planoPorId(ativo.planoId);
    const prox = plano && proximoDia(plano, ativo);
    const h = historico().slice(0, 4);
    app().innerHTML = `
      <div class="cabecalho"><h1>Treinar</h1></div>
      <div class="grade-inicio">
        ${prox ? `<div class="cartao destaque">
          <h3>📅 Próximo do plano</h3>
          <p><b>${esc(plano.nome)}</b><br><span class="muted">Semana ${prox.w} · ${esc(plano.dias[prox.d].nome)}</span></p>
          <button class="btn btn-primario" id="ini-plano">▶ Começar</button></div>` : ''}
        <div class="cartao">
          <h3>Treino vazio</h3><p class="muted">Monte na hora, adicionando os exercícios um a um.</p>
          <button class="btn btn-primario" id="ini-vazio">▶ Começar treino vazio</button></div>
        ${g.itens.length ? `<div class="cartao">
          <h3>Do gerador</h3><p class="muted">${g.itens.length} exercícios · ≈ ${AM().minutos(g.itens)} min</p>
          <button class="btn" id="ini-gerador">▶ Usar treino do gerador</button></div>` : ''}
      </div>
      ${salvos.length ? `<h2 class="sec">Meus treinos salvos</h2><div class="grade">${salvos.map(t => `
        <div class="cartao"><h3>${esc(t.nome)}</h3><p class="muted">${t.itens.length} exercícios</p>
        <button class="btn btn-peq btn-primario" data-ini-salvo="${t.id}">▶ Começar</button></div>`).join('')}</div>` : ''}
      ${h.length ? `<h2 class="sec">Recentes</h2><div class="hist-lista">${h.map(linhaHistorico).join('')}</div>` : ''}`;
    $('#ini-vazio').addEventListener('click', () => iniciarSessao({ nome: 'Treino livre', itens: [] }));
    $('#ini-gerador')?.addEventListener('click', () => iniciarSessao({ nome: 'Treino do gerador', itens: g.itens }));
    $('#ini-plano')?.addEventListener('click', () => iniciarDiaPlano(plano, prox.w, prox.d));
    $$('[data-ini-salvo]').forEach(b => b.addEventListener('click', () => {
      const t = salvos.find(x => x.id === b.dataset.iniSalvo); iniciarSessao({ nome: t.nome, itens: t.itens });
    }));
  }

  function finalizar() {
    const s = sessao();
    // Encerra cronômetros que ainda estejam correndo
    s.itens.forEach(it => it.series.forEach(serie => { if (serie.inicio) pararCrono(serie); }));
    const itens = s.itens.map(it => ({
      exId: it.exId,
      series: it.series.filter(x => x.feito).map(x => ehEsteira(it.exId)
        ? { carga: 0, reps: 0, velocidade: num(x.velocidade), inclinacao: num(x.inclinacao), tempo: Math.round(num(x.tempo)) }
        : { carga: num(x.carga), reps: num(x.reps) }),
    })).filter(it => it.series.length);
    if (!itens.length) return toast('Marque pelo menos uma série como feita (✓)');
    const pendentes = s.itens.reduce((t, it) => t + it.series.filter(x => !x.feito).length, 0);
    if (pendentes && !confirm(`${pendentes} série(s) não marcadas serão ignoradas. Finalizar mesmo assim?`)) return;

    const h = historico();
    const antes = recordes(h);
    const prs = [];
    for (const it of itens) {
      if (ehEsteira(it.exId)) continue; // esteira não tem recorde de carga/reps
      const r = antes[it.exId];
      if (!r) continue; // primeira vez não conta como recorde
      const cMax = Math.max(...it.series.map(x => x.carga));
      const eMax = Math.max(...it.series.map(x => e1rm(x.carga, x.reps)));
      const rMax = Math.max(...it.series.map(x => x.reps));
      if (cMax > 0 && cMax > (r.carga?.valor || 0)) prs.push({ exId: it.exId, tipo: 'carga', valor: cMax });
      else if (eMax > 0 && eMax > (r.e1rm?.valor || 0) + 0.01) prs.push({ exId: it.exId, tipo: 'e1rm', valor: eMax });
      if (cMax === 0 && rMax > (r.reps?.valor || 0)) prs.push({ exId: it.exId, tipo: 'reps', valor: rMax });
    }
    const reg = { id: s.id, nome: s.nome || 'Treino', inicio: s.inicio, fim: Date.now(), origem: s.origem, itens, prs };
    h.unshift(reg); salvarHistorico(h);
    if (s.origem?.planoId) {
      const ativo = ler('am.planoAtivo', null);
      if (ativo && ativo.planoId === s.origem.planoId) { ativo.feitos[s.origem.chave] = reg.id; gravar('am.planoAtivo', ativo); }
    }
    salvarSessao(null);
    location.hash = `#/historico/${reg.id}`;
    const msgs = [];
    const maxAntes = Math.max(0, ...Object.values(antes).map(r => r.carga?.valor || 0));
    const maxDepois = Math.max(maxAntes, ...itens.flatMap(it => it.series.map(s => s.carga)));
    if (maxDepois > maxAntes && maxDepois > 0) {
      const exId = itens.find(it => it.series.some(s => s.carga === maxDepois))?.exId;
      msgs.push(`💥 Novo peso máximo: ${fmtN(maxDepois)} kg${exId && porId[exId] ? ` em ${porId[exId].nome}` : ''}!`);
    }
    if (prs.length) msgs.push(`🏆 ${prs.length} novo(s) recorde(s) pessoal(is)!`);
    const of = ofensivaTreino(h);
    const marcoOf = MARCOS_TREINO.find(([n]) => n === of.atual);
    if (marcoOf) msgs.push(`${marcoOf[1]} Conquista: ${marcoOf[2]} (${of.atual} dias seguidos)!`);
    else if (of.atual > 1) msgs.push(`🔥 Ofensiva: ${of.atual} dias seguidos treinando!`);
    const totalPRs = h.reduce((t, r) => t + (r.prs?.length || 0), 0);
    const marcoPR = MARCOS_PRS.find(([n]) => n === totalPRs);
    if (marcoPR && prs.length) msgs.push(`🎖️ Marco de recordes: ${marcoPR[2]}!`);
    const volTotal = h.reduce((t, r) => t + volumeReg(r), 0);
    const volAntes = volTotal - volumeReg(reg);
    const marcoVol = MARCOS_VOLUME.find(([n]) => volTotal >= n && volAntes < n);
    if (marcoVol) msgs.push(`${marcoVol[1]} Você já levantou ${marcoVol[2]} no total!`);
    toast(msgs[0] || 'Treino salvo!');
  }

  // ---------- Histórico ----------
  const fmtSerie = s => s.velocidade != null
    ? `${fmtN(s.velocidade)} km/h · ${fmtN(s.inclinacao || 0)}% · ${fmtRelogio(s.tempo || 0)}`
    : s.carga ? `${fmtN(s.carga)}×${s.reps}` : `${s.reps} reps`;
  const NOME_PR = { carga: 'Maior carga', e1rm: '1RM estimada', reps: 'Mais repetições' };

  function linhaHistorico(reg) {
    const dur = Math.max(1, Math.round((reg.fim - reg.inicio) / 60000));
    const vol = volumeReg(reg), dist = distanciaReg(reg);
    return `<a class="hist-item" href="#/historico/${reg.id}">
      <div><b>${esc(reg.nome)}</b><small>${fmtData(reg.fim)} · ${fmtDur(dur)}</small></div>
      <div class="hist-num"><span>${seriesTotais(reg)} ${seriesTotais(reg) === 1 ? 'série' : 'séries'}</span><span>${vol > 0 ? fmtN(vol, 0) + ' kg' : dist > 0 ? fmtN(dist, 2) + ' km' : '—'}</span>
      ${reg.prs?.length ? `<span class="pr">🏆 ${reg.prs.length}</span>` : ''}</div></a>`;
  }

  function paginaHistorico(id) {
    const reg = historico().find(r => r.id === id);
    if (!reg) { app().innerHTML = '<div class="vazio">Treino não encontrado. <a href="#/progresso">Ver progresso</a></div>'; return; }
    const dur = Math.max(1, Math.round((reg.fim - reg.inicio) / 60000));
    const vol = volumeReg(reg), dist = distanciaReg(reg), tempoCardio = tempoReg(reg);
    app().innerHTML = `
      <a class="voltar" href="#/progresso">← Progresso</a>
      <div class="cabecalho"><h1>${esc(reg.nome)}</h1><span class="contagem">${new Date(reg.fim).toLocaleString('pt-BR', { dateStyle: 'full', timeStyle: 'short' })}</span></div>
      <div class="tiles">
        ${tile('Duração', fmtDur(dur))}${tile('Séries', seriesTotais(reg))}
        ${vol > 0 ? tile('Volume', fmtN(vol, 0) + ' kg') : dist > 0 ? tile('Distância', fmtN(dist, 2) + ' km') : tile('Volume', '0 kg')}
        ${tempoCardio > 0 ? tile('Tempo na esteira', fmtRelogio(tempoCardio)) : ''}${tile('Recordes', reg.prs?.length || 0)}
      </div>
      ${reg.prs?.length ? `<div class="cartao prs"><h3>🏆 Novos recordes</h3>${reg.prs.map(p => `
        <div>${esc(porId[p.exId]?.nome || p.exId)} — ${NOME_PR[p.tipo]}: <b>${p.tipo === 'reps' ? p.valor + ' reps' : fmtN(p.valor) + ' kg'}</b></div>`).join('')}</div>` : ''}
      <div class="grade">${reg.itens.map(it => temDadosEsteira(it) ? `
        <div class="cartao"><h3><a href="#/exercicio/${it.exId}">${esc(porId[it.exId]?.nome || it.exId)}</a></h3>
          <table class="series-tab"><thead><tr><th>Série</th><th>Velocidade</th><th>Inclinação</th><th>Tempo</th><th>Distância</th></tr></thead>
          <tbody>${it.series.map((s, j) => `<tr><td>${j + 1}</td><td>${fmtN(s.velocidade)} km/h</td><td>${fmtN(s.inclinacao)}%</td><td>${fmtRelogio(s.tempo || 0)}</td><td class="muted">${fmtN(distanciaSerie(s), 2)} km</td></tr>`).join('')}</tbody></table>
        </div>` : `
        <div class="cartao"><h3><a href="#/exercicio/${it.exId}">${esc(porId[it.exId]?.nome || it.exId)}</a></h3>
          <table class="series-tab"><thead><tr><th>Série</th><th>kg</th><th>Reps</th><th>1RM est.</th></tr></thead>
          <tbody>${it.series.map((s, j) => `<tr><td>${j + 1}</td><td>${fmtN(s.carga)}</td><td>${s.reps}</td><td class="muted">${s.carga ? fmtN(e1rm(s.carga, s.reps)) : '—'}</td></tr>`).join('')}</tbody></table>
        </div>`).join('')}</div>
      <div class="acoes">
        <button class="btn btn-primario" id="repetir">↻ Repetir este treino</button>
        <button class="btn" id="excluir">🗑️ Excluir registro</button>
      </div>`;
    $('#repetir').addEventListener('click', () => iniciarSessao({
      nome: reg.nome, itens: reg.itens.map(it => ({
        id: it.exId, series: it.series.length,
        reps: ehEsteira(it.exId) ? '10 min' : String(it.series[0].reps), descanso: 90,
      })),
    }));
    $('#excluir').addEventListener('click', () => {
      if (!confirm('Excluir este registro do histórico?')) return;
      salvarHistorico(historico().filter(r => r.id !== id));
      const ativo = ler('am.planoAtivo', null);
      if (ativo) { for (const k in ativo.feitos) if (ativo.feitos[k] === id) delete ativo.feitos[k]; gravar('am.planoAtivo', ativo); }
      location.hash = '#/progresso';
    });
  }

  // ---------- Gráficos (SVG, uma série, com dica ao passar o mouse) ----------
  let tip;
  function dica(html, ev) {
    tip ||= Object.assign(document.body.appendChild(document.createElement('div')), { className: 'tip' });
    if (!html) { tip.hidden = true; return; }
    tip.innerHTML = html; tip.hidden = false;
    const r = tip.getBoundingClientRect();
    let x = ev.clientX + 14, y = ev.clientY - r.height - 10;
    if (x + r.width > innerWidth - 8) x = ev.clientX - r.width - 14;
    if (y < 8) y = ev.clientY + 16;
    tip.style.left = x + 'px'; tip.style.top = y + 'px';
  }
  function maxBonito(v) {
    if (v <= 0) return 1;
    const p = 10 ** Math.floor(Math.log10(v)), n = v / p;
    return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
  }
  function eixoY(max, alt, m, larg, fmt) {
    let g = '';
    for (let k = 0; k <= 4; k++) {
      const v = max * k / 4, y = m.t + alt - alt * k / 4;
      g += `<line class="grade-l" x1="${m.l}" x2="${larg - m.r}" y1="${y}" y2="${y}"/>
        <text class="eixo" x="${m.l - 6}" y="${y + 4}" text-anchor="end">${fmt(v)}</text>`;
    }
    return g;
  }
  function rotulosX(dados, xDe, y, largura, direita = Infinity) {
    // Mostra sempre o rótulo mais recente e espaça os demais para não colidirem
    const n = dados.length, cabe = Math.max(2, Math.floor(largura / 78));
    const passo = Math.ceil(n / cabe);
    return dados.map((d, i) => (n - 1 - i) % passo === 0
      ? `<text class="eixo" x="${xDe(i)}" y="${y}" text-anchor="${xDe(i) + 36 > direita ? 'end' : 'middle'}">${esc(d.rotulo)}</text>` : '').join('');
  }
  function tabelaDados(dados, nomeValor, fmt) {
    return `<details class="tabela-dados"><summary>Ver dados em tabela</summary>
      <table><thead><tr><th>Período</th><th>${nomeValor}</th></tr></thead>
      <tbody>${dados.map(d => `<tr><td>${esc(d.rotuloLongo || d.rotulo)}</td><td>${fmt(d.valor)}</td></tr>`).join('')}</tbody></table></details>`;
  }

  function graficoBarras(el, dados, { fmt = v => fmtN(v, 0), nome = 'Valor' } = {}) {
    const larg = Math.max(280, el.clientWidth), altT = 220, m = { t: 12, r: 8, b: 26, l: 48 };
    const alt = altT - m.t - m.b, w = larg - m.l - m.r;
    const max = maxBonito(Math.max(...dados.map(d => d.valor), 0));
    const banda = w / dados.length, bl = Math.max(4, Math.min(36, banda - 6));
    const xDe = i => m.l + banda * i + banda / 2;
    let barras = '';
    dados.forEach((d, i) => {
      const h = d.valor > 0 ? Math.max(2, alt * d.valor / max) : 0, x = xDe(i) - bl / 2, y = m.t + alt - h, r = Math.min(4, bl / 2, h);
      if (h) barras += `<path class="barra" d="M${x},${m.t + alt} V${y + r} Q${x},${y} ${x + r},${y} H${x + bl - r} Q${x + bl},${y} ${x + bl},${y + r} V${m.t + alt} Z"/>`;
      barras += `<rect class="alvo" data-k="${i}" x="${m.l + banda * i}" y="${m.t}" width="${banda}" height="${alt}"/>`;
    });
    el.innerHTML = `<svg class="grafico" width="${larg}" height="${altT}" role="img" aria-label="${esc(nome)}">
      ${eixoY(max, alt, m, larg, v => fmtN(v, 0))}
      <line class="base" x1="${m.l}" x2="${larg - m.r}" y1="${m.t + alt}" y2="${m.t + alt}"/>
      ${barras}${rotulosX(dados, xDe, altT - 6, w, larg)}</svg>${tabelaDados(dados, nome, fmt)}`;
    $$('.alvo', el).forEach(r => {
      const d = dados[+r.dataset.k];
      r.addEventListener('mousemove', ev => { r.classList.add('hover'); dica(`<b>${esc(d.rotuloLongo || d.rotulo)}</b><br>${fmt(d.valor)}`, ev); });
      r.addEventListener('mouseleave', () => { r.classList.remove('hover'); dica(null); });
    });
  }

  function graficoLinha(el, dados, { fmt = v => fmtN(v), nome = 'Valor' } = {}) {
    const larg = Math.max(260, el.clientWidth), altT = 200, m = { t: 14, r: 14, b: 26, l: 44 };
    const alt = altT - m.t - m.b, w = larg - m.l - m.r;
    const vals = dados.map(d => d.valor);
    let min = Math.min(...vals), max = Math.max(...vals);
    if (min === max) { min = Math.max(0, min - 5); max += 5; }
    const pad = (max - min) * .15; min = Math.max(0, min - pad); max += pad;
    const xDe = i => m.l + (dados.length === 1 ? w / 2 : w * i / (dados.length - 1));
    const yDe = v => m.t + alt - alt * (v - min) / (max - min);
    let grade = '';
    for (let k = 0; k <= 3; k++) {
      const v = min + (max - min) * k / 3, y = yDe(v);
      grade += `<line class="grade-l" x1="${m.l}" x2="${larg - m.r}" y1="${y}" y2="${y}"/><text class="eixo" x="${m.l - 6}" y="${y + 4}" text-anchor="end">${fmtN(v, 0)}</text>`;
    }
    const caminho = dados.map((d, i) => `${i ? 'L' : 'M'}${xDe(i)},${yDe(d.valor)}`).join(' ');
    const ultimo = dados.length - 1;
    el.innerHTML = `<svg class="grafico" width="${larg}" height="${altT}" role="img" aria-label="${esc(nome)}">
      ${grade}
      <path class="linha-g" d="${caminho}"/>
      ${dados.map((d, i) => `<circle class="ponto" cx="${xDe(i)}" cy="${yDe(d.valor)}" r="4"/>`).join('')}
      <text class="rot-direto" x="${Math.min(xDe(ultimo), larg - m.r - 2)}" y="${yDe(dados[ultimo].valor) - 10}" text-anchor="${dados.length > 1 ? 'end' : 'middle'}">${fmt(dados[ultimo].valor)}</text>
      <line class="mira" x1="0" x2="0" y1="${m.t}" y2="${m.t + alt}" visibility="hidden"/>
      ${rotulosX(dados, xDe, altT - 6, w, larg)}
      <rect class="alvo-linha" x="${m.l}" y="${m.t}" width="${w}" height="${alt}"/>
    </svg>${tabelaDados(dados, nome, fmt)}`;
    const svg = $('svg', el), mira = $('.mira', el), pontos = $$('.ponto', el);
    $('.alvo-linha', el).addEventListener('mousemove', ev => {
      const x = ev.clientX - svg.getBoundingClientRect().left;
      let k = 0, best = Infinity;
      dados.forEach((_, i) => { const dd = Math.abs(xDe(i) - x); if (dd < best) { best = dd; k = i; } });
      mira.setAttribute('x1', xDe(k)); mira.setAttribute('x2', xDe(k)); mira.setAttribute('visibility', 'visible');
      pontos.forEach((p, i) => p.classList.toggle('ativo', i === k));
      dica(`<b>${esc(dados[k].rotuloLongo || dados[k].rotulo)}</b><br>${nome}: ${fmt(dados[k].valor)}${dados[k].extra ? '<br>' + dados[k].extra : ''}`, ev);
    });
    $('.alvo-linha', el).addEventListener('mouseleave', () => { mira.setAttribute('visibility', 'hidden'); pontos.forEach(p => p.classList.remove('ativo')); dica(null); });
  }

  // ---------- Progresso ----------
  const tile = (rotulo, valor, sub = '') => `<div class="tile"><span>${rotulo}</span><b>${valor}</b>${sub ? `<small>${sub}</small>` : ''}</div>`;
  function inicioSemana(ts) {
    const d = new Date(ts); d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.getTime();
  }
  const SEMANA = 7 * 864e5;

  function sequenciaSemanas(h) {
    const semanas = new Set(h.map(r => inicioSemana(r.fim)));
    let s = inicioSemana(Date.now()), n = 0;
    if (!semanas.has(s)) s -= SEMANA; // a semana atual ainda pode estar em andamento
    while (semanas.has(s)) { n++; s -= SEMANA; }
    return n;
  }

  // ---------- Gamificação ----------
  const diaDe = ts => { const d = new Date(ts); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
  const somaDias = (dia, n) => { const d = new Date(dia + 'T12:00:00'); d.setDate(d.getDate() + n); return diaDe(d); };
  const MARCOS_TREINO = [[2, '💪', 'Aquecendo', '2 dias seguidos'], [3, '🔥', 'No ritmo', '3 dias seguidos'], [7, '⚡', '1 semana', '7 dias seguidos'], [14, '🏅', '2 semanas', '14 dias seguidos'], [30, '🏆', '30 dias', '30 dias seguidos'], [60, '👑', 'Imparável', '60 dias seguidos']];
  const MARCOS_PRS = [[1, '🎯', '1º recorde', '1 recorde quebrado'], [5, '🥉', '5 recordes', '5 recordes quebrados'], [10, '🥈', '10 recordes', '10 recordes quebrados'], [25, '🥇', '25 recordes', '25 recordes quebrados'], [50, '💎', '50 recordes', '50 recordes quebrados'], [100, '👑', '100 recordes', '100 recordes quebrados']];
  const MARCOS_VOLUME = [[1000, '📦', '1 tonelada', '1.000 kg levantados'], [10000, '🚚', '10 toneladas', '10.000 kg levantados'], [50000, '🏗️', '50 toneladas', '50.000 kg levantados'], [100000, '🦣', '100 toneladas', '100.000 kg levantados'], [250000, '🚀', '250 toneladas', '250.000 kg levantados'], [500000, '🌋', '500 toneladas', '500.000 kg levantados']];

  function ofensivaTreino(h) {
    const dias = new Set(h.map(r => diaDe(r.fim)));
    const hoje = diaDe(Date.now());
    const treinouHoje = dias.has(hoje);
    let atual = 0, d = treinouHoje ? hoje : somaDias(hoje, -1);
    while (dias.has(d)) { atual++; d = somaDias(d, -1); if (atual > 500) break; }
    // recorde
    const ordenados = [...dias].sort();
    let recorde = 0, cur = 0, ant = null;
    for (const dia of ordenados) {
      cur = ant && dia === somaDias(ant, 1) ? cur + 1 : 1;
      if (cur > recorde) recorde = cur;
      ant = dia;
    }
    const prox = MARCOS_TREINO.find(([n]) => n > atual) || null;
    return { atual, recorde: Math.max(recorde, atual), treinouHoje, prox, conquistas: MARCOS_TREINO.filter(([n]) => Math.max(recorde, atual) >= n) };
  }

  function statsGamificacao(h) {
    const totalPRs = h.reduce((t, r) => t + (r.prs?.length || 0), 0);
    const volTotal = h.reduce((t, r) => t + volumeReg(r), 0);
    let maiorCarga = { valor: 0, exId: null, data: 0 };
    for (const reg of h) for (const it of reg.itens) for (const s of it.series) {
      if (s.carga > maiorCarga.valor) maiorCarga = { valor: s.carga, exId: it.exId, data: reg.fim, reps: s.reps };
    }
    const proxPR = MARCOS_PRS.find(([n]) => n > totalPRs) || null;
    const proxVol = MARCOS_VOLUME.find(([n]) => n > volTotal) || null;
    // recordes recentes (últimos PRs)
    const recentes = [];
    for (const reg of h) for (const p of (reg.prs || [])) recentes.push({ ...p, data: reg.fim, nome: porId[p.exId]?.nome || p.exId });
    recentes.sort((a, b) => b.data - a.data);
    return {
      totalPRs, volTotal, maiorCarga, recentes: recentes.slice(0, 5),
      proxPR, proxVol,
      conquistasPR: MARCOS_PRS.filter(([n]) => totalPRs >= n),
      conquistasVol: MARCOS_VOLUME.filter(([n]) => volTotal >= n),
    };
  }

  function conquistasHTML(marcos, obtidas, atual, prox, rotuloAtual) {
    const proxPct = prox ? Math.min(100, atual / prox[0] * 100) : 100;
    const badges = marcos.map(([n, ic, nome, desc]) => {
      const ok = atual >= n;
      return `<div class="agua-conq ${ok ? 'ok' : ''}" title="${esc(nome)}: ${esc(desc)}${ok ? ' (conquistado!)' : ''}"><span class="agua-conq-ic">${ic}</span><small>${n >= 1000 ? fmtN(n / 1000) + 'k' : n}</small></div>`;
    }).join('');
    const dica = prox ? `Faltam ${fmtN(prox[0] - atual)} para “${prox[2]}”.` : `Você desbloqueou tudo em ${rotuloAtual}. Incrível!`;
    return `<div class="agua-prox"><div class="agua-prox-barra"><span style="width:${proxPct}%"></span></div><small class="muted">${esc(dica)}</small></div>
      <div class="agua-conquistas">${badges}</div>`;
  }

  let metrica = 'volume';
  function paginaProgresso() {
    const h = historico();
    const el = app();
    if (!h.length) {
      el.innerHTML = `<div class="cabecalho"><h1>Progresso</h1></div>
        <div class="vazio">Você ainda não registrou nenhum treino.<br>Os gráficos, recordes e o histórico aparecem aqui depois do primeiro.<br><br>
        <a class="btn btn-primario" href="#/treinar">▶ Começar a treinar</a></div>
        ${cartaoBackup()}`;
      ligarBackup(); return;
    }
    const agora = Date.now();
    const estaSemana = h.filter(r => r.fim >= inicioSemana(agora)).length;
    const volTotal = h.reduce((t, r) => t + volumeReg(r), 0);
    const serTotal = h.reduce((t, r) => t + seriesTotais(r), 0);
    const seq = sequenciaSemanas(h);
    const ofensiva = ofensivaTreino(h);
    const g = statsGamificacao(h);
    const recs = recordes(h);
    const listaRec = Object.entries(recs).filter(([id]) => porId[id] && !ehEsteira(id))
      .sort((a, b) => (b[1].e1rm?.valor || 0) - (a[1].e1rm?.valor || 0) || (b[1].reps?.valor || 0) - (a[1].reps?.valor || 0));

    const proxOfPct = ofensiva.prox ? Math.min(100, ofensiva.atual / ofensiva.prox[0] * 100) : 100;
    const dicaOf = !ofensiva.treinouHoje && ofensiva.atual > 0
      ? `Treine hoje para manter sua ofensiva de ${ofensiva.atual} ${ofensiva.atual === 1 ? 'dia' : 'dias'}!`
      : ofensiva.prox ? `Faltam ${ofensiva.prox[0] - ofensiva.atual} ${ofensiva.prox[0] - ofensiva.atual === 1 ? 'dia' : 'dias'} para “${ofensiva.prox[2]}”.`
      : 'Você desbloqueou todas as ofensivas. Lenda!';
    const badgesOf = MARCOS_TREINO.map(([n, ic, nome, desc]) => {
      const ok = ofensiva.recorde >= n;
      return `<div class="agua-conq ${ok ? 'ok' : ''}" title="${esc(nome)}: ${esc(desc)}${ok ? ' (conquistado!)' : ''}"><span class="agua-conq-ic">${ic}</span><small>${n}d</small></div>`;
    }).join('');

    const nomeMaior = g.maiorCarga.exId ? porId[g.maiorCarga.exId]?.nome : null;
    const recentesPR = g.recentes.length ? `<div class="game-recentes">${g.recentes.map(p => `<div class="game-recente"><span class="game-recente-ic">🏆</span><div><b>${esc(p.nome)}</b><small class="muted">${NOME_PR[p.tipo]}: ${p.tipo === 'reps' ? p.valor + ' reps' : fmtN(p.valor) + ' kg'} · ${fmtData(p.data, false)}</small></div></div>`).join('')}</div>` : '<p class="muted" style="margin:8px 0 0">Quebre um recorde no treino para ver aqui.</p>';

    el.innerHTML = `
      <div class="cabecalho"><h1>Progresso</h1><span class="contagem">${h.length} treinos registrados</span></div>
      <div class="tiles">
        ${tile('Treinos', h.length)}${tile('Nesta semana', estaSemana)}
        ${tile('Sequência', seq + (seq === 1 ? ' semana' : ' semanas'), 'semanas com treino')}
        ${tile('Volume total', fmtN(volTotal / 1000, 1) + ' t')}${tile('Recordes', g.totalPRs, 'recordes quebrados')}
      </div>

      <div class="prog-grade game-grade">
        <div class="cartao">
          <h3>🔥 Ofensiva de treinos</h3>
          <div class="agua-game-topo">
            <div class="agua-seq ${ofensiva.atual > 0 ? 'acesa' : ''}">
              <span class="agua-seq-fogo">${ofensiva.atual > 0 ? '🔥' : '💤'}</span>
              <div><b>${ofensiva.atual} ${ofensiva.atual === 1 ? 'dia seguido' : 'dias seguidos'}</b><small class="muted">treinando${ofensiva.treinouHoje ? ' · hoje já contou!' : ''}</small></div>
            </div>
            <div class="agua-recorde"><small class="muted">Recorde</small><b>🏅 ${ofensiva.recorde}</b></div>
          </div>
          <div class="agua-prox"><div class="agua-prox-barra"><span style="width:${proxOfPct}%"></span></div><small class="muted">${esc(dicaOf)}</small></div>
          <div class="agua-conquistas" aria-label="Conquistas de ofensiva">${badgesOf}</div>
        </div>

        <div class="cartao">
          <h3>🏆 Recordes quebrados</h3>
          <div class="agua-game-topo">
            <div class="agua-seq ${g.totalPRs > 0 ? 'acesa' : ''}">
              <span class="agua-seq-fogo">🏆</span>
              <div><b>${g.totalPRs} ${g.totalPRs === 1 ? 'recorde' : 'recordes'}</b><small class="muted">quebrados no total</small></div>
            </div>
            <div class="agua-recorde"><small class="muted">Maior carga</small><b>${g.maiorCarga.valor ? fmtN(g.maiorCarga.valor) + ' kg' : '—'}</b></div>
          </div>
          ${nomeMaior ? `<p class="muted" style="margin:6px 0 0">Seu maior peso: <b style="color:var(--txt)">${fmtN(g.maiorCarga.valor)} kg</b> em ${esc(nomeMaior)}.</p>` : ''}
          ${conquistasHTML(MARCOS_PRS, g.conquistasPR, g.totalPRs, g.proxPR, 'recordes')}
          ${recentesPR}
        </div>

        <div class="cartao">
          <h3>🏋️ Peso levantado</h3>
          <div class="agua-game-topo">
            <div class="agua-seq ${volTotal > 0 ? 'acesa' : ''}">
              <span class="agua-seq-fogo">🏋️</span>
              <div><b>${fmtN(volTotal / 1000, 1)} t</b><small class="muted">de volume total levantado</small></div>
            </div>
            <div class="agua-recorde"><small class="muted">Séries</small><b>${fmtN(serTotal)}</b></div>
          </div>
          <p class="muted" style="margin:6px 0 0">Soma de carga × repetições de todos os seus treinos.</p>
          ${conquistasHTML(MARCOS_VOLUME, g.conquistasVol, Math.round(volTotal), g.proxVol, 'volume')}
        </div>
      </div>

      <div class="prog-grade">
        <div class="cartao">
          <h3>Por semana <span class="muted">últimas 12</span></h3>
          <div class="segmentado seg-peq">
            ${[['volume', 'Volume (kg)'], ['series', 'Séries'], ['treinos', 'Treinos']].map(([k, n]) => `<button data-met="${k}" class="${metrica === k ? 'ativo' : ''}">${n}</button>`).join('')}
          </div>
          <div id="g-semanas" class="g-wrap"></div>
        </div>
        <div class="cartao">
          <h3>Séries por músculo <span class="muted">últimos 30 dias</span></h3>
          <div class="calor">
            <div class="minis" id="calor-corpo"></div>
            <div id="calor-lista" class="calor-lista"></div>
          </div>
          <div class="legenda-seq"><span>menos</span>${[1, 2, 3, 4, 5].map(k => `<i class="n${k}"></i>`).join('')}<span>mais</span></div>
        </div>
      </div>
      <div class="prog-grade">
        <div class="cartao">
          <h3>Recordes pessoais</h3>
          ${listaRec.length ? `<div class="tabela-rolagem"><table class="series-tab rec-tab">
            <thead><tr><th>Exercício</th><th>Maior carga</th><th>1RM est.</th><th>Mais reps</th></tr></thead>
            <tbody>${listaRec.map(([id, r]) => `<tr>
              <td><a href="#/exercicio/${id}">${esc(porId[id].nome)}</a></td>
              <td>${r.carga ? fmtN(r.carga.valor) + ' kg' : '—'}</td>
              <td>${r.e1rm ? fmtN(r.e1rm.valor) + ' kg' : '—'}</td>
              <td>${r.reps ? r.reps.valor : '—'}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Sem recordes ainda.</p>'}
        </div>
        <div class="cartao">
          <h3>Histórico</h3>
          <div class="hist-lista">${h.slice(0, 30).map(linhaHistorico).join('')}</div>
        </div>
      </div>
      ${cartaoBackup()}`;

    desenharSemanas(h);
    $$('[data-met]').forEach(b => b.addEventListener('click', () => {
      metrica = b.dataset.met;
      $$('[data-met]').forEach(x => x.classList.toggle('ativo', x === b));
      desenharSemanas(h);
    }));
    desenharCalor(h);
    ligarBackup();
  }

  function desenharSemanas(h) {
    const ini = inicioSemana(Date.now());
    const dados = Array.from({ length: 12 }, (_, k) => {
      const s = ini - (11 - k) * SEMANA;
      const regs = h.filter(r => inicioSemana(r.fim) === s);
      const valor = metrica === 'volume' ? regs.reduce((t, r) => t + volumeReg(r), 0)
        : metrica === 'series' ? regs.reduce((t, r) => t + seriesTotais(r), 0) : regs.length;
      return { rotulo: fmtData(s, false), rotuloLongo: `Semana de ${fmtData(s)}`, valor };
    });
    const nomes = { volume: 'Volume', series: 'Séries', treinos: 'Treinos' };
    graficoBarras($('#g-semanas'), dados, { nome: nomes[metrica], fmt: v => metrica === 'volume' ? fmtN(v, 0) + ' kg' : fmtN(v, 0) });
  }

  function desenharCalor(h) {
    const desde = Date.now() - 30 * 864e5;
    const cont = Object.fromEntries(Object.keys(MUSCULOS).map(m => [m, 0]));
    for (const r of h) if (r.fim >= desde) for (const it of r.itens) {
      const e = porId[it.exId]; if (!e) continue;
      cont[e.musculo] += it.series.length;
      e.secundarios.forEach(m => (cont[m] += it.series.length * 0.5));
    }
    const max = Math.max(...Object.values(cont), 0);
    const nivel = v => v <= 0 ? 0 : Math.min(5, Math.ceil(5 * v / max));
    const modelo = AM().estado.modelo;
    const corpo = $('#calor-corpo');
    corpo.innerHTML = corpoSVG('frente', modelo, { interativo: true }) + corpoSVG('costas', modelo, { interativo: true });
    $$('.m', corpo).forEach(g => {
      const v = cont[g.dataset.m]; g.classList.add('calor-n' + nivel(v));
      $('title', g).textContent = `${MUSCULOS[g.dataset.m].nome}: ${fmtN(v)} séries`;
      g.addEventListener('click', () => (location.hash = `#/musculo/${g.dataset.m}`));
    });
    const ordenados = Object.entries(cont).sort((a, b) => b[1] - a[1]);
    $('#calor-lista').innerHTML = ordenados.map(([m, v]) => `
      <div class="calor-linha"><span>${MUSCULOS[m].nome}</span>
        <span class="calor-barra"><i style="width:${max ? 100 * v / max : 0}%"></i></span><b>${fmtN(v)}</b></div>`).join('');
  }

  // ---------- Backup ----------
  const CHAVES = ['am.historico', 'am.treinos', 'am.fav', 'am.planosUser', 'am.planoAtivo', 'am.videos', 'am.gerador', 'am.medidas', 'am.perfil', 'am.suplementos', 'am.suplementosTomados'];
  function cartaoBackup() {
    return `<div class="cartao backup"><h3>Backup dos seus dados</h3>
      <p class="muted">Tudo fica salvo só neste navegador. Exporte para não perder ou para levar para outro aparelho. Vídeos enviados do computador não entram no backup (os links do YouTube entram).</p>
      <div class="acoes" style="margin:0"><button class="btn" id="exportar">⬇ Exportar</button>
      <label class="btn">⬆ Importar<input type="file" id="importar" accept="application/json" hidden></label></div></div>`;
  }
  function ligarBackup() {
    $('#exportar')?.addEventListener('click', () => {
      const dados = Object.fromEntries(CHAVES.map(k => [k, ler(k, null)]));
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify({ app: 'atlas-muscular', versao: 1, dados }, null, 2)], { type: 'application/json' }));
      a.download = `atlas-muscular-backup-${new Date().toISOString().slice(0, 10)}.json`; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    });
    $('#importar')?.addEventListener('change', async ev => {
      const f = ev.target.files[0]; if (!f) return;
      try {
        const j = JSON.parse(await f.text());
        if (j.app !== 'atlas-muscular' || !j.dados) throw new Error();
        if (!confirm('Importar vai substituir os dados atuais deste navegador. Continuar?')) return;
        for (const k of CHAVES) if (k in j.dados) j.dados[k] === null ? localStorage.removeItem(k) : gravar(k, j.dados[k]);
        toast('Backup importado'); setTimeout(() => location.reload(), 600);
      } catch { toast('Arquivo de backup inválido'); }
    });
  }

  // ---------- Planos ----------
  const OBJ_NOME = { forca: 'Força', hipertrofia: 'Hipertrofia', resistencia: 'Resistência', mobilidade: 'Mobilidade' };
  const PROG_TEXTO = {
    carga: 'Mantenha as séries. Quando completar todas as repetições com boa técnica, aumente a carga em 2–5% na sessão seguinte.',
    series: 'O volume sobe aos poucos: +1 série por exercício a cada 2 semanas (no máximo +2).',
    nenhuma: 'Mantenha o volume. Busque um pouco mais de amplitude a cada sessão, sem dor.',
  };
  const planosUsuario = () => ler('am.planosUser', []);
  const todosPlanos = () => [...PLANOS_PRONTOS, ...planosUsuario()];
  const planoPorId = id => todosPlanos().find(p => p.id === id);

  function itensDia(plano, w, d) {
    const extra = plano.progressao === 'series' ? Math.min(2, Math.floor((w - 1) / 2)) : 0;
    return plano.dias[d].itens.filter(([id]) => porId[id])
      .map(([id, series, reps, descanso]) => ({ id, series: series + (series > 1 ? extra : 0), reps, descanso }));
  }
  function proximoDia(plano, ativo) {
    for (let w = 1; w <= plano.semanas; w++) for (let d = 0; d < plano.dias.length; d++)
      if (!ativo.feitos[`${w}-${d}`]) return { w, d };
    return null;
  }
  function iniciarDiaPlano(plano, w, d) {
    let ativo = ler('am.planoAtivo', null);
    if (!ativo || ativo.planoId !== plano.id) {
      if (ativo && !confirm(`Isso troca o plano ativo por "${plano.nome}". Continuar?`)) return;
      ativo = { planoId: plano.id, inicio: Date.now(), feitos: {} };
      gravar('am.planoAtivo', ativo);
    }
    iniciarSessao({
      nome: `${plano.nome} · S${w} · ${plano.dias[d].nome}`, itens: itensDia(plano, w, d),
      origem: { planoId: plano.id, planoNome: plano.nome, chave: `${w}-${d}` },
    });
  }

  function cartaoPlano(p, ativo) {
    return `<a class="cartao plano-card" href="#/planos/${p.id}">
      <h3>${esc(p.nome)} ${ativo?.planoId === p.id ? '<span class="badge iniciante">Ativo</span>' : ''}</h3>
      <div class="badges">
        <span class="badge">${p.semanas} semanas</span><span class="badge">${p.dias.length}× por semana</span>
        ${NIVEIS[p.nivel] ? `<span class="badge ${p.nivel}">${NIVEIS[p.nivel]}</span>` : ''}
        <span class="badge">${OBJ_NOME[p.objetivo] || ''}</span>
      </div>
      <p class="muted">${esc(p.descricao)}</p></a>`;
  }

  function paginaPlanos(id) {
    if (id === 'novo') return paginaNovoPlano();
    if (id) return paginaPlano(id);
    const ativo = ler('am.planoAtivo', null);
    const pa = ativo && planoPorId(ativo.planoId);
    const prox = pa && proximoDia(pa, ativo);
    const total = pa ? pa.semanas * pa.dias.length : 0;
    const feitos = pa ? Object.keys(ativo.feitos).length : 0;
    const meus = planosUsuario();
    app().innerHTML = `
      <div class="cabecalho"><h1>Planos de treino</h1></div>
      ${pa ? `<div class="cartao destaque plano-ativo">
        <div><h3>📅 Plano ativo: ${esc(pa.nome)}</h3>
          <div class="progresso-barra"><i style="width:${100 * feitos / total}%"></i></div>
          <small class="muted">${feitos} de ${total} treinos · ${prox ? `próximo: Semana ${prox.w} · ${esc(pa.dias[prox.d].nome)}` : 'plano concluído 🎉'}</small></div>
        <div class="acoes" style="margin:0">
          <a class="btn" href="#/planos/${pa.id}">Ver plano</a>
          ${prox ? '<button class="btn btn-primario" id="cont-plano">▶ Continuar</button>' : ''}
        </div></div>` : ''}
      <h2 class="sec">Planos prontos</h2>
      <div class="grade">${PLANOS_PRONTOS.map(p => cartaoPlano(p, ativo)).join('')}</div>
      <h2 class="sec">Meus planos <a class="btn btn-peq btn-primario" href="#/planos/novo">＋ Criar plano</a></h2>
      ${meus.length ? `<div class="grade">${meus.map(p => cartaoPlano(p, ativo)).join('')}</div>`
        : '<div class="vazio">Crie um plano juntando seus treinos salvos em uma programação de várias semanas.</div>'}`;
    $('#cont-plano')?.addEventListener('click', () => iniciarDiaPlano(pa, prox.w, prox.d));
  }

  let diaSel = null;
  function paginaPlano(id) {
    const p = planoPorId(id);
    if (!p) { app().innerHTML = '<div class="vazio">Plano não encontrado. <a href="#/planos">Ver planos</a></div>'; return; }
    const ativo = ler('am.planoAtivo', null);
    const eAtivo = ativo?.planoId === p.id;
    const feitos = eAtivo ? ativo.feitos : {};
    const prox = eAtivo ? proximoDia(p, ativo) : { w: 1, d: 0 };
    const total = p.semanas * p.dias.length, nFeitos = Object.keys(feitos).length;
    if (!diaSel || diaSel.plano !== id) diaSel = { plano: id, ...(prox || { w: 1, d: 0 }) };
    const { w, d } = diaSel;
    const itens = itensDia(p, w, d);
    app().innerHTML = `
      <a class="voltar" href="#/planos">← Planos</a>
      <div class="cabecalho"><h1>${esc(p.nome)}</h1>
        <div class="badges"><span class="badge">${p.semanas} semanas</span><span class="badge">${p.dias.length}× por semana</span>
        ${NIVEIS[p.nivel] ? `<span class="badge ${p.nivel}">${NIVEIS[p.nivel]}</span>` : ''}<span class="badge">${OBJ_NOME[p.objetivo] || ''}</span></div></div>
      <p class="muted" style="max-width:760px">${esc(p.descricao)}</p>
      <div class="dica" style="max-width:760px"><b>Progressão:</b> ${PROG_TEXTO[p.progressao] || PROG_TEXTO.nenhuma}</div>
      <div class="acoes">
        ${eAtivo ? `<span class="badge iniciante" style="align-self:center">Plano ativo · ${nFeitos}/${total}</span>
          <button class="btn" id="encerrar">Encerrar plano</button>`
          : '<button class="btn btn-primario" id="ativar">Ativar este plano</button>'}
        ${p.usuario ? '<button class="btn" id="excluir-plano">🗑️ Excluir plano</button>' : ''}
      </div>
      ${eAtivo ? `<div class="progresso-barra" style="max-width:760px"><i style="width:${100 * nFeitos / total}%"></i></div>` : ''}
      <div class="plano-layout">
        <div class="semanas">
          ${Array.from({ length: p.semanas }, (_, k) => k + 1).map(sw => `
            <div class="semana"><span class="semana-n">Semana ${sw}</span><div class="dias">
            ${p.dias.map((dia, dd) => {
              const chave = `${sw}-${dd}`, feito = feitos[chave];
              const ehProx = eAtivo && prox && prox.w === sw && prox.d === dd;
              return `<button class="dia-chip ${feito ? 'feito' : ''} ${ehProx ? 'prox' : ''} ${w === sw && d === dd ? 'sel' : ''}" data-dia="${chave}" title="${esc(dia.nome)}">
                ${feito ? '✓' : dd + 1}<small>${esc(dia.nome.split(' · ')[0])}</small></button>`;
            }).join('')}</div></div>`).join('')}
        </div>
        <div class="cartao dia-detalhe">
          <h3>Semana ${w} · ${esc(p.dias[d].nome)} ${feitos[`${w}-${d}`] ? `<a class="badge iniciante" href="#/historico/${feitos[`${w}-${d}`]}">✓ feito</a>` : ''}</h3>
          <p class="muted">${itens.length} exercícios · ≈ ${AM().minutos(itens)} min</p>
          ${AM().listaTreino(itens, false)}
          <div class="acoes"><button class="btn btn-primario" id="comecar-dia">▶ Começar este treino</button></div>
        </div>
      </div>`;
    $$('[data-dia]').forEach(b => b.addEventListener('click', () => {
      const [sw, dd] = b.dataset.dia.split('-').map(Number); diaSel = { plano: id, w: sw, d: dd }; paginaPlano(id);
    }));
    $('#comecar-dia').addEventListener('click', () => iniciarDiaPlano(p, w, d));
    $('#ativar')?.addEventListener('click', () => {
      if (ativo && !confirm('Isso substitui o plano ativo atual. Continuar?')) return;
      gravar('am.planoAtivo', { planoId: p.id, inicio: Date.now(), feitos: {} }); diaSel = null; toast('Plano ativado'); paginaPlano(id);
    });
    $('#encerrar')?.addEventListener('click', () => {
      if (!confirm('Encerrar este plano? O histórico dos treinos continua salvo.')) return;
      localStorage.removeItem('am.planoAtivo'); paginaPlano(id);
    });
    $('#excluir-plano')?.addEventListener('click', () => {
      if (!confirm('Excluir este plano?')) return;
      gravar('am.planosUser', planosUsuario().filter(x => x.id !== id));
      if (eAtivo) localStorage.removeItem('am.planoAtivo');
      location.hash = '#/planos';
    });
  }

  function paginaNovoPlano() {
    const salvos = AM().estado.treinos;
    if (!salvos.length) {
      app().innerHTML = `<a class="voltar" href="#/planos">← Planos</a>
        <div class="vazio">Para criar um plano, primeiro salve pelo menos um treino no gerador.<br><br>
        <a class="btn btn-primario" href="#/gerador">⚡ Ir ao gerador</a></div>`;
      return;
    }
    const opcoes = salvos.map(t => `<option value="${t.id}">${esc(t.nome)} (${t.itens.length} ex.)</option>`).join('');
    const linhaDia = n => `<div class="dia-linha"><span>Dia ${n}</span><select class="dia-sel">${opcoes}</select><button class="btn btn-peq" data-rm-dia>✕</button></div>`;
    app().innerHTML = `<a class="voltar" href="#/planos">← Planos</a>
      <div class="cartao" style="max-width:640px">
        <h2>Criar plano</h2>
        <div class="campo"><label class="rotulo" for="np-nome">Nome</label><input id="np-nome" class="campo-txt" value="Meu plano"></div>
        <div class="campo"><label class="rotulo" for="np-sem">Duração (semanas)</label><input id="np-sem" class="campo-txt" type="number" min="1" max="16" value="6"></div>
        <div class="campo"><label class="rotulo" for="np-prog">Progressão</label>
          <select id="np-prog" class="campo-txt"><option value="carga">Aumentar carga</option><option value="series">Aumentar séries</option><option value="nenhuma">Sem progressão</option></select></div>
        <div class="campo"><label class="rotulo">Treinos da semana</label><div id="np-dias">${linhaDia(1)}</div>
          <button class="btn btn-peq" id="np-add">＋ Adicionar dia</button></div>
        <button class="btn btn-primario" id="np-salvar">💾 Salvar plano</button>
      </div>`;
    const renumerar = () => $$('.dia-linha span').forEach((s, i) => (s.textContent = `Dia ${i + 1}`));
    $('#np-add').addEventListener('click', () => {
      if ($$('.dia-linha').length >= 7) return toast('No máximo 7 dias por semana');
      $('#np-dias').insertAdjacentHTML('beforeend', linhaDia($$('.dia-linha').length + 1));
    });
    $('#np-dias').addEventListener('click', ev => {
      if (!ev.target.closest('[data-rm-dia]') || $$('.dia-linha').length === 1) return;
      ev.target.closest('.dia-linha').remove(); renumerar();
    });
    $('#np-salvar').addEventListener('click', () => {
      const nome = $('#np-nome').value.trim() || 'Meu plano';
      const semanas = Math.min(16, Math.max(1, parseInt($('#np-sem').value) || 4));
      const dias = $$('.dia-sel').map(sel => {
        const t = salvos.find(x => x.id === sel.value);
        return { nome: t.nome, itens: t.itens.map(it => [it.id, it.series, it.reps, it.descanso]) };
      });
      const obj = salvos.find(x => x.id === $$('.dia-sel')[0].value)?.objetivo || 'hipertrofia';
      const plano = { id: 'u-' + uid(), usuario: true, nome, semanas, nivel: '', objetivo: obj, progressao: $('#np-prog').value, descricao: 'Plano personalizado.', dias };
      gravar('am.planosUser', [...planosUsuario(), plano]);
      toast('Plano criado'); location.hash = `#/planos/${plano.id}`;
    });
  }

  // ---------- Vídeos (link do YouTube ou arquivo local em IndexedDB) ----------
  function idb() {
    return new Promise((ok, erro) => {
      const r = indexedDB.open('atlas-muscular', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('videos');
      r.onsuccess = () => ok(r.result); r.onerror = () => erro(r.error);
    });
  }
  async function idbOp(modo, fn) {
    const db = await idb();
    return new Promise((ok, erro) => {
      const tx = db.transaction('videos', modo), req = fn(tx.objectStore('videos'));
      tx.oncomplete = () => ok(req?.result); tx.onerror = () => erro(tx.error);
    });
  }
  const videoGet = k => idbOp('readonly', s => s.get(k));
  const videoPut = (k, blob) => idbOp('readwrite', s => s.put(blob, k));
  const videoDel = k => idbOp('readwrite', s => s.delete(k));

  function idYoutube(url) {
    const m = String(url).trim().match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/))([\w-]{11})/);
    return m ? m[1] : (/^[\w-]{11}$/.test(url.trim()) ? url.trim() : null);
  }

  // ---------- YouTube automático (YouTube Data API v3, chave do próprio usuário) ----------
  const YT_VALIDADE = 30 * 864e5;
  const ytChave = () => localStorage.getItem('am.ytKey') || '';
  const decodificar = s => { const t = document.createElement('textarea'); t.innerHTML = s; return t.value; };
  const ROTULO_GENERO = { m: 'masculino', f: 'feminino' };

  async function ytBuscar(q, chave, duracao = 'short') {
    const p = new URLSearchParams({
      part: 'snippet', type: 'video', videoEmbeddable: 'true', safeSearch: 'strict',
      relevanceLanguage: 'pt', regionCode: 'BR', maxResults: '6', videoDuration: duracao, q, key: chave,
    });
    const r = await fetch('https://www.googleapis.com/youtube/v3/search?' + p);
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      const motivo = j?.error?.errors?.[0]?.reason || j?.error?.status || r.status;
      const msg = /quota/i.test(motivo) ? 'A cota diária gratuita da API do YouTube acabou. Tente amanhã.'
        : /key|INVALID_ARGUMENT|badRequest|forbidden|PERMISSION/i.test(String(motivo)) ? 'Chave da API do YouTube inválida ou sem a API "YouTube Data API v3" ativada.'
        : `Erro do YouTube (${motivo}).`;
      throw new Error(msg);
    }
    return (j.items || []).filter(i => i.id?.videoId).map(i => ({
      id: i.id.videoId, titulo: decodificar(i.snippet.title), canal: decodificar(i.snippet.channelTitle),
    }));
  }

  async function videosAuto(e, modelo, forcar = false) {
    const cache = ler('am.ytCache', {}), k = `${e.id}|${modelo}`;
    if (!forcar && cache[k] && Date.now() - cache[k].ts < YT_VALIDADE) return cache[k].itens;
    const chave = ytChave();
    if (!chave) return null;
    const q = `${e.nome} execução exercício ${ROTULO_GENERO[modelo]}`;
    let itens = await ytBuscar(q, chave);
    if (!itens.length) itens = await ytBuscar(q, chave, 'any');
    const c = ler('am.ytCache', {}); c[k] = { ts: Date.now(), itens }; gravar('am.ytCache', c);
    return itens;
  }

  const autoplayLigado = () => localStorage.getItem('am.videoAuto') !== '0';
  const embed = (id, titulo) => {
    const i = encodeURIComponent(id);
    const extra = autoplayLigado() ? `&autoplay=1&mute=1&loop=1&playlist=${i}&playsinline=1` : '';
    return `<iframe src="https://www.youtube-nocookie.com/embed/${i}?rel=0&modestbranding=1${extra}" title="${esc(titulo)}"
      allow="autoplay; accelerometer; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>`;
  };

  // Vídeo principal de um exercício (fixado pelo usuário ou pré-carregado), para miniaturas
  function videoPrincipal(exId, modelo) {
    const vs = ler('am.videos', {});
    const v = vs[`${exId}|${modelo}`] || vs[exId];
    if (v) return v.tipo === 'youtube' ? { id: v.id, fixado: true } : { arquivo: true, fixado: true };
    const p = window.VIDEOS_PRONTOS?.[`${exId}|${modelo}`];
    if (p?.length) return { id: p[0].id };
    const c = ler('am.ytCache', {})[`${exId}|${modelo}`];
    return c?.itens?.length ? { id: c.itens[0].id } : null;
  }

  // ---------- Vídeo na página do exercício ----------
  let urlObjeto = null;
  const indiceVideo = {};
  async function montarVideo(e, el) {
    const demo = $('.demo', el);
    if (!demo) return;
    const modelo = AM().estado.modelo;
    const chaveG = `${e.id}|${modelo}`;
    const videos = ler('am.videos', {});
    const chaveUsada = videos[chaveG] ? chaveG : (videos[e.id] ? e.id : null);
    const v = chaveUsada && videos[chaveUsada];
    const original = demo.innerHTML;
    if (urlObjeto) { URL.revokeObjectURL(urlObjeto); urlObjeto = null; }
    let ctrl = $('.video-ctrl', el);
    if (!ctrl) { ctrl = document.createElement('div'); ctrl.className = 'video-ctrl'; demo.after(ctrl); }
    const genero = `<span class="badge">${modelo === 'f' ? '♀ Feminino' : '♂ Masculino'}</span>`;

    const formProprio = `<form class="video-form" hidden>
        <input type="url" name="url" placeholder="Cole um link do YouTube (youtube.com/watch?v=… ou youtu.be/…)">
        <button class="btn btn-peq btn-primario">Salvar link</button>
        <span class="muted">ou</span>
        <label class="btn btn-peq">📁 Escolher arquivo<input type="file" accept="video/*" hidden></label>
        <small class="muted" style="width:100%">Vale só para o modelo ${ROTULO_GENERO[modelo]}. Troque ♂/♀ no topo para definir o outro.</small>
      </form>`;

    function ligarFormProprio() {
      const form = $('.video-form', ctrl);
      $('[data-v="trocar"]', ctrl)?.addEventListener('click', () => { form.hidden = !form.hidden; if (!form.hidden) form.url.focus(); });
      form.addEventListener('submit', async ev => {
        ev.preventDefault();
        const id = idYoutube(form.url.value);
        if (!id) return toast('Link do YouTube não reconhecido');
        await salvarProprio({ tipo: 'youtube', id });
      });
      $('input[type=file]', form).addEventListener('change', async ev => {
        const f = ev.target.files[0]; if (!f) return;
        try { await videoPut(chaveG, f); await salvarProprio({ tipo: 'arquivo', nome: f.name }, true); }
        catch { toast('Não foi possível salvar o vídeo (espaço insuficiente?)'); }
      });
    }
    async function salvarProprio(dado, arquivoJaSalvo = false) {
      const vs = ler('am.videos', {});
      if (vs[chaveG]?.tipo === 'arquivo' && !arquivoJaSalvo) await videoDel(chaveG).catch(() => {});
      vs[chaveG] = dado; gravar('am.videos', vs);
      toast(`Vídeo fixado para o modelo ${ROTULO_GENERO[modelo]}`); AM().render();
    }

    // 1) Vídeo fixado pelo usuário
    if (v) {
      demo.classList.add('com-video');
      if (v.tipo === 'youtube') demo.innerHTML = embed(v.id, `Vídeo: ${e.nome}`);
      else {
        try {
          const blob = await videoGet(chaveUsada);
          if (!blob) throw new Error();
          urlObjeto = URL.createObjectURL(blob);
          demo.innerHTML = `<video src="${urlObjeto}" controls loop muted playsinline></video>`;
        } catch { demo.innerHTML = '<p>Não foi possível carregar o vídeo salvo.</p>'; }
      }
      ctrl.innerHTML = `${genero}<span class="muted">📌 ${v.tipo === 'youtube' ? (v.titulo ? esc(v.titulo) : 'Vídeo do YouTube fixado') : esc(v.nome || 'Vídeo do computador')}</span>
        <button class="btn btn-peq" data-v="trocar">Trocar vídeo</button><button class="btn btn-peq" data-v="remover">Desafixar</button>${formProprio}`;
      ligarFormProprio();
      $('[data-v="remover"]', ctrl).addEventListener('click', async () => {
        if (v.tipo === 'arquivo') await videoDel(chaveUsada).catch(() => {});
        const vs = ler('am.videos', {}); delete vs[chaveUsada]; gravar('am.videos', vs);
        AM().render();
      });
      return;
    }

    // 2) Vídeos pré-carregados com o site (instantâneo, sem gastar cota)
    const prontos = window.VIDEOS_PRONTOS?.[chaveG];
    // 3) Sem pré-carregados e sem chave: convite para ativar
    if (!prontos?.length && !ytChave()) {
      ctrl.innerHTML = `${genero}<a class="btn btn-peq btn-primario" href="#/config">🎬 Ativar vídeos automáticos do YouTube</a>
        <button class="btn btn-peq" data-v="trocar">Usar meu próprio vídeo</button>${formProprio}`;
      ligarFormProprio();
      return;
    }

    // 4) Busca ao vivo por exercício + gênero
    let itens = prontos;
    if (!itens?.length) ctrl.innerHTML = `${genero}<span class="muted">Buscando vídeo…</span>`;
    try { if (!itens?.length) itens = (await videosAuto(e, modelo)) || []; }
    catch (err) {
      demo.innerHTML = original;
      ctrl.innerHTML = `${genero}<span class="erro-txt">⚠️ ${esc(err.message)}</span><a class="btn btn-peq" href="#/config">Configurar</a>
        <button class="btn btn-peq" data-v="trocar">Usar meu próprio vídeo</button>${formProprio}`;
      ligarFormProprio();
      return;
    }
    if (!$('.video-ctrl', el) || location.hash !== `#/exercicio/${e.id}`) return; // usuário já saiu da página
    if (!itens.length) {
      ctrl.innerHTML = `${genero}<span class="muted">Nenhum vídeo encontrado no YouTube para este exercício.</span>
        <button class="btn btn-peq" data-v="trocar">Usar meu próprio vídeo</button>${formProprio}`;
      ligarFormProprio();
      return;
    }
    let i = Math.min(indiceVideo[chaveG] || 0, itens.length - 1);
    const mostrar = () => {
      const it = itens[i];
      demo.classList.add('com-video');
      demo.innerHTML = embed(it.id, it.titulo);
      ctrl.innerHTML = `${genero}
        <span class="credito">▶ <a href="https://www.youtube.com/watch?v=${encodeURIComponent(it.id)}" target="_blank" rel="noopener">${esc(it.titulo)}</a>
          <small class="muted">· ${esc(it.canal)}</small></span>
        <span class="nav-video">
          <button class="btn btn-peq" data-v="ant" ${i === 0 ? 'disabled' : ''} title="Vídeo anterior">◀</button>
          <small class="muted">${i + 1}/${itens.length}</small>
          <button class="btn btn-peq" data-v="prox" ${i === itens.length - 1 ? 'disabled' : ''} title="Próximo vídeo">▶</button>
        </span>
        <button class="btn btn-peq" data-v="fixar" title="Sempre mostrar este vídeo para este exercício e gênero">📌 Fixar este</button>
        <button class="btn btn-peq" data-v="trocar">Usar meu próprio vídeo</button>${formProprio}`;
      ligarFormProprio();
      $('[data-v="ant"]', ctrl).addEventListener('click', () => { i--; indiceVideo[chaveG] = i; mostrar(); });
      $('[data-v="prox"]', ctrl).addEventListener('click', () => { i++; indiceVideo[chaveG] = i; mostrar(); });
      $('[data-v="fixar"]', ctrl).addEventListener('click', () => salvarProprio({ tipo: 'youtube', id: it.id, titulo: it.titulo }));
    };
    mostrar();
  }

  // ---------- Configurações ----------
  function paginaConfig() {
    const chave = ytChave();
    const nCache = Object.keys(ler('am.ytCache', {})).length;
    app().innerHTML = `
      <div class="cabecalho"><h1>Configurações</h1></div>
      <div class="cartao sobre">
        <h2>Vídeos automáticos do YouTube</h2>
        <p>✅ <b>${Object.keys(window.VIDEOS_PRONTOS || {}).length}</b> de ${EXERCICIOS.length * 2} combinações de exercício e gênero já vêm com vídeo
        pré-carregado no site. Elas abrem na hora e não precisam de chave.</p>
        <label class="chip" style="display:inline-flex;margin-bottom:12px"><input type="checkbox" id="yt-auto" ${autoplayLigado() ? 'checked' : ''}>
          Tocar sozinho, sem som e em repetição (estilo demonstração)</label>
        <p>Para os que faltarem, uma chave da <b>YouTube Data API v3</b> permite buscar o vídeo na hora. Essa parte é opcional.
        O vídeo segue o modelo escolhido no topo: com ♀ o site busca uma demonstração feminina, com ♂ uma masculina.</p>
        <div class="campo"><label class="rotulo" for="yt-chave">Sua chave da API</label>
          <div class="linha-campo">
            <input id="yt-chave" class="campo-txt" type="password" autocomplete="off" value="${esc(chave)}" placeholder="AIza…">
            <button class="btn btn-peq" id="yt-ver" type="button">👁</button>
          </div></div>
        <div class="acoes">
          <button class="btn btn-primario" id="yt-salvar">Salvar e testar</button>
          ${chave ? '<button class="btn" id="yt-remover">Remover chave</button>' : ''}
          <button class="btn" id="yt-limpar">Limpar buscas salvas (${nCache})</button>
        </div>
        <p id="yt-status" class="muted"></p>
        <details>
          <summary><b>Como conseguir a chave (grátis, uns 3 minutos)</b></summary>
          <ol>
            <li>Acesse <a href="https://console.cloud.google.com/" target="_blank" rel="noopener">console.cloud.google.com</a> com sua conta Google e crie um projeto.</li>
            <li>Em <b>APIs e serviços → Biblioteca</b>, procure <b>YouTube Data API v3</b> e clique em <b>Ativar</b>.</li>
            <li>Em <b>APIs e serviços → Credenciais</b>, clique em <b>Criar credenciais → Chave de API</b> e copie a chave.</li>
            <li>Recomendado: em <b>Restrições da chave</b>, limite o uso à YouTube Data API v3 e aos endereços do seu site
              (por exemplo, <code>http://localhost:8765/*</code>).</li>
          </ol>
          <p class="muted">A cota gratuita permite cerca de 100 buscas por dia. Cada exercício e gênero é buscado uma vez
          e o resultado fica guardado por 30 dias, então o uso normal fica bem abaixo do limite.</p>
        </details>
        <p class="muted">A chave fica salva só neste navegador e é enviada apenas ao Google. Ela não entra no arquivo de backup.</p>
      </div>`;
    const inp = $('#yt-chave'), st = $('#yt-status');
    $('#yt-auto').addEventListener('change', ev => { localStorage.setItem('am.videoAuto', ev.target.checked ? '1' : '0'); toast('Preferência salva'); });
    $('#yt-ver').addEventListener('click', () => { inp.type = inp.type === 'password' ? 'text' : 'password'; });
    $('#yt-salvar').addEventListener('click', async () => {
      const k = inp.value.trim();
      if (!k) return toast('Cole a chave primeiro');
      st.textContent = 'Testando a chave…';
      try {
        const r = await ytBuscar('agachamento livre execução', k);
        localStorage.setItem('am.ytKey', k);
        st.textContent = `✅ Chave funcionando (${r.length} vídeos encontrados no teste). Os vídeos já aparecem nos exercícios.`;
        toast('Vídeos automáticos ativados');
      } catch (err) { st.textContent = '❌ ' + err.message; }
    });
    $('#yt-remover')?.addEventListener('click', () => { localStorage.removeItem('am.ytKey'); toast('Chave removida'); paginaConfig(); });
    $('#yt-limpar').addEventListener('click', () => { localStorage.removeItem('am.ytCache'); toast('Buscas salvas apagadas'); paginaConfig(); });
  }

  // ---------- Progresso na página do exercício ----------
  function progressoExercicio(e, el) {
    const painel = $('.detalhe .painel', el);
    if (!painel) return;
    const hx = historicoExercicio(e.id);
    const card = document.createElement('div');
    card.className = 'cartao';
    if (!hx.length) {
      card.innerHTML = `<h3>Seu progresso</h3><p class="muted">Você ainda não registrou este exercício.</p>
        <button class="btn btn-primario btn-peq" id="treinar-ex">▶ Treinar agora</button>`;
      painel.prepend(card);
      $('#treinar-ex', card).addEventListener('click', () => {
        const s = sessao();
        if (s) { s.itens.push(novoItemSessao({ id: e.id, series: 3, reps: '10', descanso: 90 })); salvarSessao(s); location.hash = '#/treinar'; toast('Adicionado ao treino em andamento'); }
        else iniciarSessao({ nome: e.nome, itens: [{ id: e.id, series: 3, reps: '10', descanso: 90 }] });
      });
      return;
    }
    const r = recordes()[e.id] || {};
    if (ehEsteira(e.id) && hx.some(x => x.velMax > 0 || x.tempoTotal > 0)) {
      const velMax = Math.max(...hx.map(x => x.velMax));
      const inclMax = Math.max(...hx.map(x => x.inclMax));
      const tempoTotal = hx.reduce((t, x) => t + x.tempoTotal, 0);
      card.innerHTML = `<h3>Seu progresso</h3>
        <div class="tiles tiles-peq">
          ${tile('Velocidade máx.', fmtN(velMax) + ' km/h')}${tile('Inclinação máx.', fmtN(inclMax) + '%')}
          ${tile('Tempo total', fmtRelogio(tempoTotal))}${tile('Sessões', hx.length)}
        </div>
        <div class="g-wrap" id="g-ex"></div>
        <div class="hist-mini">${hx.slice(-4).reverse().map(x => `<a href="#/historico/${x.regId}">
          <span>${fmtData(x.data, false)}</span><span class="muted">${fmtN(x.distancia, 2)} km · ${fmtRelogio(x.tempoTotal)}</span></a>`).join('')}</div>`;
      painel.prepend(card);
      const dados = hx.map(x => ({
        rotulo: fmtData(x.data, false), rotuloLongo: fmtData(x.data),
        valor: Math.round(x.distancia * 100) / 100,
        extra: `${fmtN(x.velMax)} km/h · ${fmtN(x.inclMax)}% · ${fmtRelogio(x.tempoTotal)}`,
      }));
      graficoLinha($('#g-ex', card), dados, { nome: 'Distância', fmt: v => fmtN(v, 2) + ' km' });
      return;
    }
    const comCarga = hx.some(x => x.cargaMax > 0);
    card.innerHTML = `<h3>Seu progresso</h3>
      <div class="tiles tiles-peq">
        ${comCarga ? tile('Maior carga', fmtN(r.carga?.valor || 0) + ' kg') + tile('1RM estimada', fmtN(r.e1rm?.valor || 0) + ' kg') : ''}
        ${tile('Mais reps', r.reps?.valor || 0)}${tile('Sessões', hx.length)}
      </div>
      <div class="g-wrap" id="g-ex"></div>
      <div class="hist-mini">${hx.slice(-4).reverse().map(x => `<a href="#/historico/${x.regId}">
        <span>${fmtData(x.data, false)}</span><span class="muted">${x.series.map(s => comCarga ? `${fmtN(s.carga)}×${s.reps}` : s.reps).join(' · ')}</span></a>`).join('')}</div>`;
    painel.prepend(card);
    const dados = hx.map(x => ({
      rotulo: fmtData(x.data, false), rotuloLongo: fmtData(x.data),
      valor: comCarga ? Math.round(x.e1rm * 10) / 10 : x.repsMax,
      extra: comCarga ? `Maior carga: ${fmtN(x.cargaMax)} kg` : '',
    }));
    graficoLinha($('#g-ex', card), dados, comCarga
      ? { nome: '1RM estimada', fmt: v => fmtN(v) + ' kg' }
      : { nome: 'Mais repetições', fmt: v => fmtN(v, 0) + ' reps' });
  }

  // ---------- Registro ----------
  window.EXTRA = {
    iniciarSessao,
    videoPrincipal,
    graficoLinha,
    exercicio(e, el) { montarVideo(e, el); progressoExercicio(e, el); },
    rotas: { treinar: paginaTreinar, progresso: paginaProgresso, historico: paginaHistorico, planos: paginaPlanos, config: paginaConfig },
    _teste: { e1rm, volumeDe, volumeReg, seriesTotais, recordes, historicoExercicio, sequenciaSemanas, ofensivaTreino, statsGamificacao, inicioSemana, MARCOS_TREINO, MARCOS_PRS, MARCOS_VOLUME, ehEsteira, distanciaDe, distanciaReg, tempoReg, tempoSerie },
  };

  // Indicador de treino em andamento na navegação
  setInterval(() => {
    const a = document.querySelector('.lateral a[data-rota="treinar"]');
    a?.classList.toggle('andamento', !!localStorage.getItem('am.sessao'));
  }, 1000);
})();
