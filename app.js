(function () {
  const { MUSCULOS, EQUIPAMENTOS, NIVEIS, EXERCICIOS } = window;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const app = $('#app');
  const porId = Object.fromEntries(EXERCICIOS.map(e => [e.id, e]));
  const ORDEM_NIVEL = ['iniciante', 'intermediario', 'avancado'];
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

  // Busca por palavras (em qualquer ordem), com sinônimos de equipamento: "elevação frontal peso livre" acha a versão com halteres
  const SINONIMOS_EQUIP = {
    halteres: 'halter halteres peso livre dumbbell', barra: 'peso livre barbell', anilha: 'peso livre disco',
    kettlebell: 'peso livre', cabo: 'polia crossover', 'peso-corporal': 'sem equipamento calistenia', banda: 'elastico faixa',
  };
  const PALAVRAS_VAZIAS = new Set(['com', 'de', 'do', 'da', 'dos', 'das', 'no', 'na', 'nos', 'nas', 'em', 'e', 'o', 'a', 'os', 'as', 'para', 'pra']);
  const textoBusca = e => norm([e.nome, MUSCULOS[e.musculo].nome, ...e.secundarios.map(m => MUSCULOS[m].nome),
    EQUIPAMENTOS[e.equip].nome, SINONIMOS_EQUIP[e.equip] || ''].join(' '));
  const termosDe = q => norm(q).split(/[^a-z0-9]+/).filter(w => w && !PALAVRAS_VAZIAS.has(w)).map(w => w.length > 3 ? w.replace(/s$/, '') : w);
  function buscaEx(e, q) {
    const termos = termosDe(q);
    if (!termos.length) return true;
    const t = textoBusca(e);
    return termos.every(w => t.includes(w));
  }
  // Sem resultado exato: exercícios que batem com a maior parte das palavras (ex.: variação que ainda não existe)
  function parecidos(q, base = EXERCICIOS, max = 8) {
    const termos = termosDe(q);
    if (termos.length < 2) return [];
    const minimo = Math.ceil(termos.length / 2);
    return base.map(e => { const t = textoBusca(e); return [e, termos.filter(w => t.includes(w)).length]; })
      .filter(([, n]) => n >= minimo).sort((a, b) => b[1] - a[1]).slice(0, max).map(([e]) => e);
  }

  // ---------- Estado persistente ----------
  const ler = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const gravar = (k, v) => localStorage.setItem(k, JSON.stringify(v));

  const estado = {
    modelo: new URLSearchParams(location.search).get('model') || ler('am.modelo', 'm'),
    modoMapa: ler('am.modoMapa', 'basico'),
    articulacaoAtiva: 'ombro',
    equip: new Set(ler('am.equip', [])),
    nivel: new Set(ler('am.nivel', [])),
    favoritos: new Set(ler('am.fav', [])),
    treinos: ler('am.treinos', []),
    gerador: ler('am.gerador', { musculos: [], equip: [], nivel: 'intermediario', objetivo: 'hipertrofia', duracao: 45, itens: [] }),
    libBusca: '', libMusculo: '', libOrdem: 'nome', libTipo: '', libFav: false, libVideo: false, libSecundario: true,
  };
  if (!['m', 'f'].includes(estado.modelo)) estado.modelo = 'm';
  if (!['basico', 'avancado', 'articulacoes'].includes(estado.modoMapa)) estado.modoMapa = 'basico';
  const salvarFiltros = () => { gravar('am.equip', [...estado.equip]); gravar('am.nivel', [...estado.nivel]); };
  const salvarGerador = () => gravar('am.gerador', estado.gerador);

  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.hidden = false;
    clearTimeout(toast.h); toast.h = setTimeout(() => (t.hidden = true), 2200);
  }

  // ---------- Modelo (♂/♀) ----------
  function aplicarModelo(m) {
    estado.modelo = m; gravar('am.modelo', m);
    const u = new URL(location.href); u.searchParams.set('model', m);
    history.replaceState(null, '', u);
    $$('.seletor-modelo button').forEach(b => b.classList.toggle('ativo', b.dataset.modelo === m));
  }
  $$('.seletor-modelo button').forEach(b => b.addEventListener('click', () => { aplicarModelo(b.dataset.modelo); render(); }));
  aplicarModelo(estado.modelo);

  // ---------- Tema ----------
  const TEMAS = ['sistema', 'claro', 'escuro'];
  const ICONE_TEMA = { sistema: '🖥️', claro: '☀️', escuro: '🌙' };
  function aplicarTema() {
    const t = localStorage.getItem('am.tema') || 'sistema';
    const escuro = t === 'escuro' || (t === 'sistema' && matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.dataset.tema = escuro ? 'escuro' : 'claro';
    $('#tema').textContent = ICONE_TEMA[t];
    $('#tema').title = `Tema: ${t}. Clique para alternar.`;
  }
  $('#tema').addEventListener('click', () => {
    const t = localStorage.getItem('am.tema') || 'sistema';
    localStorage.setItem('am.tema', TEMAS[(TEMAS.indexOf(t) + 1) % 3]); aplicarTema();
  });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', aplicarTema);
  aplicarTema();

  // ---------- Utilidades de UI ----------
  const filtrar = (lista, { equip = estado.equip, nivel = estado.nivel } = {}) =>
    lista.filter(e => (!equip.size || equip.has(e.equip)) && (!nivel.size || nivel.has(e.nivel)));

  function vistaDe(m) { return MUSCULOS[m].vista[0]; }

  function cardExercicio(e) {
    const fav = estado.favoritos.has(e.id);
    const vid = window.EXTRA?.videoPrincipal?.(e.id, estado.modelo);
    return `<a class="ex-card ${vid?.id ? 'com-thumb' : ''}" href="#/exercicio/${e.id}">
      ${vid?.id ? `<div class="thumb"><img loading="lazy" alt="" src="https://i.ytimg.com/vi/${encodeURIComponent(vid.id)}/mqdefault.jpg"><span>▶</span></div>` : ''}
      <div class="mini">${corpoSVG(vistaDe(e.musculo), estado.modelo, { primario: [e.musculo], secundario: e.secundarios })}</div>
      <div>
        <h3>${esc(e.nome)}</h3>
        <div class="badges">
          <span class="badge">${EQUIPAMENTOS[e.equip].icone} ${EQUIPAMENTOS[e.equip].nome}</span>
          <span class="badge ${e.nivel}">${NIVEIS[e.nivel]}</span>
          <span class="badge">${MUSCULOS[e.musculo].nome}</span>
        </div>
      </div>
      <button class="fav-btn ${fav ? 'on' : ''}" data-fav="${e.id}" title="${fav ? 'Remover dos' : 'Adicionar aos'} favoritos">${fav ? '★' : '☆'}</button>
    </a>`;
  }

  function grade(lista, vazio = 'Nenhum exercício encontrado com esses filtros.') {
    return lista.length ? `<div class="grade">${lista.map(cardExercicio).join('')}</div>` : `<div class="vazio">${vazio}</div>`;
  }

  function painelFiltros() {
    return `
      <div class="cartao">
        <h3>Equipamento <button data-limpar="equip">Limpar</button></h3>
        <div class="equip-lista">
          ${Object.entries(EQUIPAMENTOS).map(([id, q]) => `
            <label class="chip"><input type="checkbox" data-filtro="equip" value="${id}" ${estado.equip.has(id) ? 'checked' : ''}>
            <span>${q.icone}</span>${q.nome}</label>`).join('')}
        </div>
      </div>
      <div class="cartao">
        <h3>Dificuldade <button data-limpar="nivel">Limpar</button></h3>
        <div class="niveis">
          ${Object.entries(NIVEIS).map(([id, n]) => `
            <label class="chip"><input type="checkbox" data-filtro="nivel" value="${id}" ${estado.nivel.has(id) ? 'checked' : ''}>${n}</label>`).join('')}
        </div>
      </div>`;
  }

  function ligarFiltros(raiz, aoMudar) {
    $$('[data-filtro]', raiz).forEach(inp => inp.addEventListener('change', () => {
      const set = estado[inp.dataset.filtro];
      inp.checked ? set.add(inp.value) : set.delete(inp.value);
      salvarFiltros(); aoMudar();
    }));
    $$('[data-limpar]', raiz).forEach(b => b.addEventListener('click', () => {
      estado[b.dataset.limpar].clear(); salvarFiltros(); render();
    }));
  }

  function ligarCorpos(raiz, aoClicar) {
    $$('.corpo.interativo .m', raiz).forEach(g => {
      const ir = () => aoClicar(g.dataset.m, g.dataset.pai);
      g.addEventListener('click', ir);
      g.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); ir(); } });
    });
  }

  // Favoritos (delegado)
  document.addEventListener('click', ev => {
    const b = ev.target.closest('[data-fav]');
    if (!b) return;
    ev.preventDefault(); ev.stopPropagation();
    const id = b.dataset.fav;
    if (estado.favoritos.has(id)) { estado.favoritos.delete(id); toast('Removido dos favoritos'); }
    else { estado.favoritos.add(id); toast('Adicionado aos favoritos'); }
    gravar('am.fav', [...estado.favoritos]);
    render();
  });

  // ---------- Páginas ----------
  const MODOS_MAPA = [
    { id: 'basico', titulo: 'Básico', sub: 'Grupos musculares' },
    { id: 'avancado', titulo: 'Avançado', sub: 'Anatomia muscular detalhada' },
    { id: 'articulacoes', titulo: 'Articulações', sub: 'Foco em articulações e movimentos' },
  ];

  function painelArticulacaoHTML(artId) {
    const art = window.ARTICULACOES?.[artId];
    if (!art) return '';
    const muscSet = new Set(art.musculos);
    const relacionados = filtrar(EXERCICIOS)
      .filter(e => muscSet.has(e.musculo) || (e.equip === 'alongamento' && e.secundarios.some(s => muscSet.has(s))))
      .sort((a, b) => (a.equip === 'alongamento' ? -1 : 0) - (b.equip === 'alongamento' ? -1 : 0))
      .slice(0, 6);
    return `
      <div class="art-detalhe" id="painel-articulacao">
        <div class="art-detalhe-topo">
          <div>
            <h3>${esc(art.nome)}</h3>
            <span class="muted">${esc(art.tipo)}</span>
          </div>
          <div class="art-seletores">
            ${Object.entries(window.ARTICULACOES).map(([id, a]) =>
              `<button type="button" class="chip ${id === artId ? 'on' : ''}" data-art-chip="${id}">${esc(a.nome.split(' ')[0])}</button>`
            ).join('')}
          </div>
        </div>
        <div class="art-blocos">
          <div>
            <span class="rotulo">Movimentos principais</span>
            <div class="art-movs">${art.movimentos.map(mv => `<span class="badge">${esc(mv)}</span>`).join('')}</div>
          </div>
          <div>
            <span class="rotulo">Músculos envolvidos</span>
            <div class="lista-musculos">
              ${art.musculos.map(m => `<a class="chip" href="#/musculo/${m}">${esc(MUSCULOS[m].nome)}</a>`).join('')}
            </div>
          </div>
        </div>
        <p class="art-dica">💡 ${esc(art.dica)}</p>
        ${relacionados.length ? `
          <div class="art-exercicios">
            <span class="rotulo">Exercícios e mobilidade relacionados</span>
            <div class="art-ex-lista">
              ${relacionados.map(e => `<a class="chip" href="#/exercicio/${e.id}">${EQUIPAMENTOS[e.equip].icone} ${esc(e.nome)}</a>`).join('')}
            </div>
          </div>` : ''}
      </div>`;
  }

  function paginaInicio() {
    const contar = m => filtrar(EXERCICIOS).filter(e => e.musculo === m).length;
    const nVideos = new Set(Object.keys(window.VIDEOS_PRONTOS || {}).map(k => k.split('|')[0])).size;
    const nTreinos = ler('am.historico', []).length;
    const modo = estado.modoMapa;
    const dicaPadrao = modo === 'avancado'
      ? 'Passe o cursor ou clique em uma região anatômica para ver os exercícios.'
      : modo === 'articulacoes'
        ? 'Clique em uma articulação para explorar movimentos e músculos envolvidos.'
        : 'Clique em um músculo para ver os exercícios.';

    app.innerHTML = `
      <section class="hero">
        <div class="hero-txt">
          <span class="selo">Biblioteca de exercícios</span>
          <h1>Escolha um músculo.<br><span>Treine com método.</span></h1>
          <p>${EXERCICIOS.length} exercícios com passo a passo e vídeo, gerador de treinos, planos prontos e um treinador com IA que monta tudo para você.</p>
          <div class="hero-acoes">
            <a class="btn btn-primario btn-grande" href="#/ia">✨ Montar treino com IA</a>
            <a class="btn btn-grande btn-vidro" href="#/exercicios">📚 Ver exercícios</a>
          </div>
        </div>
        <div class="hero-nums">
          <div><b>${EXERCICIOS.length}</b><span>exercícios</span></div>
          <div><b>${Object.keys(MUSCULOS).length}</b><span>grupos musculares</span></div>
          <div><b>${nVideos || '—'}</b><span>com vídeo</span></div>
          <div><b>${nTreinos}</b><span>treinos seus</span></div>
        </div>
      </section>
      <div class="home">
        <section class="mapa">
          <div class="mapa-topo">
            <div class="seletor-modo-mapa" role="tablist" aria-label="Modo de visualização do atlas">
              ${MODOS_MAPA.map(m => `
                <button type="button" role="tab" aria-selected="${modo === m.id}" data-modo-mapa="${m.id}" class="${modo === m.id ? 'ativo' : ''}">
                  <strong>${m.titulo}</strong>
                  <span>${m.sub}</span>
                </button>`).join('')}
            </div>
          </div>
          <div class="mapa-corpos">
            <figure>${corpoSVG('frente', estado.modelo, { interativo: true, modo, articulacao: estado.articulacaoAtiva })}<figcaption>Frente</figcaption></figure>
            <figure>${corpoSVG('costas', estado.modelo, { interativo: true, modo, articulacao: estado.articulacaoAtiva })}<figcaption>Costas</figcaption></figure>
          </div>
          <p class="dica-mapa" id="mapa-foco">${dicaPadrao}</p>
          ${modo === 'articulacoes' ? painelArticulacaoHTML(estado.articulacaoAtiva) : ''}
        </section>
        <aside class="painel">
          ${painelFiltros()}
          <div class="cartao">
            <h3>Grupos musculares</h3>
            <div class="lista-musculos">
              ${Object.entries(MUSCULOS).map(([id, m]) => `<a class="chip" href="#/musculo/${id}">${m.nome} <span class="badge">${contar(id)}</span></a>`).join('')}
            </div>
          </div>
        </aside>
      </div>`;

    $$('[data-modo-mapa]', app).forEach(b => b.addEventListener('click', () => {
      estado.modoMapa = b.dataset.modoMapa;
      gravar('am.modoMapa', estado.modoMapa);
      paginaInicio();
    }));

    const focoEl = $('#mapa-foco', app);
    if (modo === 'articulacoes') {
      const selecionarArt = id => {
        estado.articulacaoAtiva = id;
        paginaInicio();
      };
      $$('.corpo.interativo .art', app).forEach(g => {
        const id = g.dataset.j;
        g.addEventListener('click', () => selecionarArt(id));
        g.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); selecionarArt(id); } });
        g.addEventListener('mouseenter', () => {
          $$(`.corpo .art[data-j="${id}"]`, app).forEach(x => x.classList.add('hover'));
          const info = window.ARTICULACOES?.[id];
          if (info && focoEl) focoEl.innerHTML = `<b>${esc(info.nome)}</b> · ${esc(info.movimentos.slice(0, 3).join(', '))}`;
        });
        g.addEventListener('mouseleave', () => {
          $$('.corpo .art.hover', app).forEach(x => x.classList.remove('hover'));
          if (focoEl) focoEl.textContent = dicaPadrao;
        });
      });
      $$('[data-art-chip]', app).forEach(b => b.addEventListener('click', () => selecionarArt(b.dataset.artChip)));
    } else {
      ligarCorpos(app, (m, pai) => {
        location.hash = pai ? `#/musculo/${pai}/${m}` : `#/musculo/${m}`;
      });
      // Hover: destaca o mesmo músculo nas duas vistas e exibe o foco anatômico
      $$('.corpo .m', app).forEach(g => {
        g.addEventListener('mouseenter', () => {
          const id = g.dataset.m;
          $$(`.corpo .m[data-m="${id}"]`, app).forEach(x => x.classList.add('sel'));
          if (!focoEl) return;
          if (modo === 'avancado') {
            const det = window.ANATOMIA_DETALHADA?.[id];
            if (det) focoEl.innerHTML = `<b>${esc(det.nome)}</b> · ${esc(det.funcao)}`;
          } else {
            const m = MUSCULOS[id];
            if (m) focoEl.innerHTML = `<b>${esc(m.nome)}</b> · ${contar(id)} exercícios`;
          }
        });
        g.addEventListener('mouseleave', () => {
          $$('.corpo .m.sel', app).forEach(x => x.classList.remove('sel'));
          if (focoEl) focoEl.textContent = dicaPadrao;
        });
      });
    }
    ligarFiltros(app, paginaInicio);
  }

  function paginaMusculo(id, sub) {
    const m = MUSCULOS[id];
    if (!m) return pagina404();
    const det = sub && window.ANATOMIA_DETALHADA?.[sub]?.pai === id ? window.ANATOMIA_DETALHADA[sub] : null;
    const lista = filtrar(EXERCICIOS).filter(e => e.musculo === id);
    const total = EXERCICIOS.filter(e => e.musculo === id).length;
    const vistas = m.vista;
    app.innerHTML = `
      <a class="voltar" href="#/">← Voltar ao mapa</a>
      <div class="home">
        <section>
          <div class="cabecalho">
            <h1>${m.nome}</h1>
            <span class="contagem">${lista.length} de ${total} exercícios</span>
          </div>
          ${det ? `<div class="cartao foco-anatomico">
            <div><b>Foco anatômico:</b> ${esc(det.nome)} <span class="muted">— ${esc(det.funcao)}</span></div>
            <a class="btn btn-peq" href="#/musculo/${id}">Ver grupo completo</a>
          </div>` : ''}
          ${grade(lista, 'Nenhum exercício para este músculo com os filtros atuais. <br><button class="btn btn-peq" data-limpar-tudo>Limpar filtros</button>')}
        </section>
        <aside class="painel">
          <div class="cartao"><div class="minis">
            ${vistas.map(v => corpoSVG(v, estado.modelo, det
              ? { modo: 'avancado', primario: [sub], interativo: true }
              : { primario: [id], interativo: true })).join('')}
          </div></div>
          ${painelFiltros()}
        </aside>
      </div>`;
    ligarCorpos(app, (mm, pai) => {
      location.hash = pai ? `#/musculo/${pai}/${mm}` : `#/musculo/${mm}`;
    });
    ligarFiltros(app, () => paginaMusculo(id, sub));
    $('[data-limpar-tudo]', app)?.addEventListener('click', () => { estado.equip.clear(); estado.nivel.clear(); salvarFiltros(); render(); });
  }

  function boneco() {
    return `<svg class="boneco" viewBox="0 0 120 160" aria-hidden="true">
      <circle cx="60" cy="20" r="12"/>
      <line x1="60" y1="34" x2="60" y2="90"/>
      <line x1="60" y1="90" x2="40" y2="150"/><line x1="60" y1="90" x2="80" y2="150"/>
      <g class="anim"><line x1="60" y1="45" x2="25" y2="70"/><line x1="60" y1="45" x2="95" y2="70"/></g>
    </svg>`;
  }

  function paginaExercicio(id) {
    const e = porId[id];
    if (!e) return pagina404();
    const fav = estado.favoritos.has(id);
    const todos = [e.musculo, ...e.secundarios];
    const temFrente = todos.some(m => MUSCULOS[m].vista.includes('frente'));
    const temCostas = todos.some(m => MUSCULOS[m].vista.includes('costas'));
    const vistas = [temFrente && 'frente', temCostas && 'costas'].filter(Boolean);
    const relacionados = EXERCICIOS.filter(x => x.musculo === e.musculo && x.id !== id).slice(0, 6);
    const yt = `https://www.youtube.com/results?search_query=${encodeURIComponent(e.nome + ' execução')}`;
    app.innerHTML = `
      <a class="voltar" href="#/musculo/${e.musculo}">← ${MUSCULOS[e.musculo].nome}</a>
      <div class="detalhe">
        <article>
          <h1>${esc(e.nome)}</h1>
          <div class="badges">
            <span class="badge">${EQUIPAMENTOS[e.equip].icone} ${EQUIPAMENTOS[e.equip].nome}</span>
            <span class="badge ${e.nivel}">${NIVEIS[e.nivel]}</span>
          </div>
          <div class="acoes">
            <button class="btn ${fav ? 'btn-primario' : ''}" data-fav="${id}">${fav ? '★ Favorito' : '☆ Favoritar'}</button>
            <button class="btn" id="add-treino">＋ Adicionar ao treino</button>
            <button class="btn" id="compartilhar">🔗 Copiar link</button>
          </div>
          <div class="demo">${boneco()}<a href="${yt}" target="_blank" rel="noopener">▶ Ver vídeos no YouTube</a></div>
          <h2>Como executar</h2>
          <ol class="passos">${e.passos.map(p => `<li><span>${esc(p)}</span></li>`).join('')}</ol>
          ${e.dica ? `<div class="dica"><b>Dica:</b> ${esc(e.dica)}</div>` : ''}
        </article>
        <aside class="painel">
          <div class="cartao">
            <h3>Músculos trabalhados</h3>
            <div class="minis">${vistas.map(v => corpoSVG(v, estado.modelo, { primario: [e.musculo], secundario: e.secundarios })).join('')}</div>
            <div class="legenda"><span class="l1">Principal</span><span class="l2">Secundário</span></div>
            <div class="lista-musculos" style="margin-top:10px">
              ${todos.map((m, i) => `<a class="chip ${i === 0 ? 'on' : ''}" href="#/musculo/${m}">${MUSCULOS[m].nome}</a>`).join('')}
            </div>
          </div>
          ${relacionados.length ? `<div class="cartao"><h3>Relacionados</h3>
            <div class="lista-musculos">${relacionados.map(r => `<a class="chip" href="#/exercicio/${r.id}">${esc(r.nome)}</a>`).join('')}</div></div>` : ''}
        </aside>
      </div>`;
    $('#add-treino').addEventListener('click', () => {
      const g = estado.gerador;
      g.itens.push(itemTreino(e));
      salvarGerador(); toast('Adicionado ao treino do gerador');
    });
    $('#compartilhar').addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(location.href); toast('Link copiado'); } catch { toast(location.href); }
    });
    window.EXTRA?.exercicio?.(e, app);
  }

  function paginaExercicios() {
    const termo = norm(estado.libBusca);
    const filtrados = filtrar(EXERCICIOS).filter(e =>
      (!estado.libMusculo || e.musculo === estado.libMusculo || (estado.libSecundario && e.secundarios.includes(estado.libMusculo))) &&
      (!estado.libTipo || tipoDe(e) === estado.libTipo) &&
      (!estado.libFav || estado.favoritos.has(e.id)) &&
      (!estado.libVideo || window.EXTRA?.videoPrincipal?.(e.id, estado.modelo)));
    let lista = termo ? filtrados.filter(e => buscaEx(e, termo)) : filtrados;
    const similares = termo && !lista.length ? parecidos(termo, filtrados) : [];
    lista = [...lista].sort(estado.libOrdem === 'nivel'
      ? (a, b) => ORDEM_NIVEL.indexOf(a.nivel) - ORDEM_NIVEL.indexOf(b.nivel) || a.nome.localeCompare(b.nome)
      : (a, b) => a.nome.localeCompare(b.nome, 'pt'));
    app.innerHTML = `
      <div class="home">
        <section>
          <div class="cabecalho"><h1>Biblioteca de exercícios</h1><span class="contagem">${lista.length} exercícios</span></div>
          <div class="filtros-linha">
            <input id="lib-busca" type="search" placeholder="Filtrar por nome…" value="${esc(estado.libBusca)}">
            <select id="lib-musculo"><option value="">Todos os músculos</option>
              ${Object.entries(MUSCULOS).map(([id, m]) => `<option value="${id}" ${estado.libMusculo === id ? 'selected' : ''}>${m.nome}</option>`).join('')}
            </select>
            <select id="lib-tipo">
              <option value="">Qualquer tipo</option>
              ${Object.entries(TIPOS).map(([id, n]) => `<option value="${id}" ${estado.libTipo === id ? 'selected' : ''}>${n}</option>`).join('')}
            </select>
            <label class="chip"><input type="checkbox" id="lib-sec" ${estado.libSecundario ? 'checked' : ''}>Incluir músculo secundário</label>
            <label class="chip"><input type="checkbox" id="lib-fav" ${estado.libFav ? 'checked' : ''}>★ Só favoritos</label>
            <label class="chip"><input type="checkbox" id="lib-video" ${estado.libVideo ? 'checked' : ''}>🎬 Com vídeo pronto</label>
            <select id="lib-ordem">
              <option value="nome" ${estado.libOrdem === 'nome' ? 'selected' : ''}>Ordenar: A–Z</option>
              <option value="nivel" ${estado.libOrdem === 'nivel' ? 'selected' : ''}>Ordenar: dificuldade</option>
            </select>
          </div>
          <div id="lib-grade">${similares.length
            ? `<p class="aviso">Nenhum exercício com todas as palavras de “${esc(estado.libBusca.trim())}”. Talvez seja um destes:</p>${grade(similares)}`
            : grade(lista)}</div>
        </section>
        <aside class="painel">${painelFiltros()}</aside>
      </div>`;
    const b = $('#lib-busca');
    b.addEventListener('input', () => {
      estado.libBusca = b.value; const pos = b.selectionStart;
      paginaExercicios(); const nb = $('#lib-busca'); nb.focus(); nb.setSelectionRange(pos, pos);
    });
    $('#lib-musculo').addEventListener('change', ev => { estado.libMusculo = ev.target.value; paginaExercicios(); });
    $('#lib-ordem').addEventListener('change', ev => { estado.libOrdem = ev.target.value; paginaExercicios(); });
    $('#lib-tipo').addEventListener('change', ev => { estado.libTipo = ev.target.value; paginaExercicios(); });
    $('#lib-sec').addEventListener('change', ev => { estado.libSecundario = ev.target.checked; paginaExercicios(); });
    $('#lib-fav').addEventListener('change', ev => { estado.libFav = ev.target.checked; paginaExercicios(); });
    $('#lib-video').addEventListener('change', ev => { estado.libVideo = ev.target.checked; paginaExercicios(); });
    ligarFiltros(app, paginaExercicios);
  }

  const TIPOS = { composto: 'Composto (multiarticular)', isolado: 'Isolado', mobilidade: 'Mobilidade / alongamento', cardio: 'Cardio' };
  function tipoDe(e) {
    if (e.equip === 'cardio') return 'cardio';
    if (['alongamento', 'yoga', 'recuperacao'].includes(e.equip)) return 'mobilidade';
    return e.secundarios.length >= 2 ? 'composto' : 'isolado';
  }

  // ---------- Gerador ----------
  const OBJETIVOS = {
    forca:       { nome: 'Força',       series: 5, reps: '3–5',   descanso: 150 },
    hipertrofia: { nome: 'Hipertrofia', series: 4, reps: '8–12',  descanso: 75 },
    resistencia: { nome: 'Resistência', series: 3, reps: '15–20', descanso: 40 },
    mobilidade:  { nome: 'Mobilidade',  series: 2, reps: '30–60 s', descanso: 15 },
  };
  const SO_MOBILIDADE = new Set(['alongamento', 'yoga', 'recuperacao']);

  function itemTreino(e, obj = estado.gerador.objetivo) {
    const o = OBJETIVOS[obj];
    const mob = SO_MOBILIDADE.has(e.equip);
    const cardio = e.equip === 'cardio';
    return { id: e.id, series: mob ? 2 : cardio ? 1 : o.series, reps: mob ? '30–60 s' : cardio ? '10 min' : o.reps, descanso: mob ? 15 : cardio ? 60 : o.descanso };
  }

  function candidatos(musculo, usados) {
    const g = estado.gerador;
    const maxNivel = ORDEM_NIVEL.indexOf(g.nivel);
    const equip = new Set(g.equip);
    const soMob = g.objetivo === 'mobilidade';
    return EXERCICIOS.filter(e =>
      e.musculo === musculo && !usados.has(e.id) &&
      ORDEM_NIVEL.indexOf(e.nivel) <= maxNivel &&
      (!equip.size || equip.has(e.equip)) &&
      (soMob ? SO_MOBILIDADE.has(e.equip) : !SO_MOBILIDADE.has(e.equip) && e.equip !== 'cardio'));
  }

  const embaralhar = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };

  function gerarTreino() {
    const g = estado.gerador;
    const musculos = g.musculos.length ? g.musculos : Object.keys(MUSCULOS);
    const o = OBJETIVOS[g.objetivo];
    const minPorEx = (o.series * (45 + o.descanso)) / 60 + 1;
    const alvo = Math.max(2, Math.min(14, Math.round(g.duracao / minPorEx)));
    const usados = new Set();
    const itens = [];
    // Compostos (mais músculos secundários) primeiro, rodízio entre os músculos escolhidos.
    const filas = embaralhar([...musculos]).map(m => embaralhar(candidatos(m, usados)).sort((a, b) => b.secundarios.length - a.secundarios.length));
    let rodada = 0;
    while (itens.length < alvo && filas.some(f => f.length)) {
      const f = filas[rodada++ % filas.length];
      while (f.length) { const e = f.shift(); if (!usados.has(e.id)) { usados.add(e.id); itens.push(itemTreino(e)); break; } }
    }
    g.itens = itens; salvarGerador();
    if (!itens.length) toast('Nenhum exercício combina com essas opções');
  }

  function trocar(i) {
    const g = estado.gerador;
    const atual = porId[g.itens[i].id];
    const usados = new Set(g.itens.map(x => x.id));
    const ops = candidatos(atual.musculo, usados);
    if (!ops.length) return toast('Sem alternativas para este músculo');
    const novo = itemTreino(ops[Math.random() * ops.length | 0]);
    if (g.itens[i].biset) novo.biset = g.itens[i].biset;
    g.itens[i] = novo; salvarGerador(); paginaGerador();
  }

  function minutos(itens) {
    return Math.round(itens.reduce((t, it, i) => {
      const e = porId[it.id];
      if (!e) return t;
      if (e.equip === 'cardio') return t + 10 * 60;
      const semDescanso = it.biset && itens[i + 1]?.biset === it.biset; // 1º do bi-set: vai direto ao próximo
      return t + it.series * (45 + (semDescanso ? 0 : +it.descanso || 0));
    }, 0) / 60);
  }

  // ---------- Bi-set: dois exercícios seguidos com o mesmo campo `biset` ----------
  const novoBiset = () => 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  // Desfaz pares quebrados (exercício removido, movido para longe, grupo com mais de dois)
  function normalizarBiset(itens) {
    const qtd = {};
    itens.forEach(it => { if (it.biset) qtd[it.biset] = (qtd[it.biset] || 0) + 1; });
    const validos = itens.map((it, i) => it.biset && qtd[it.biset] === 2 &&
      (itens[i - 1]?.biset === it.biset || itens[i + 1]?.biset === it.biset));
    itens.forEach((it, i) => { if (it.biset && !validos[i]) delete it.biset; });
    return itens;
  }
  // Índice do outro exercício do bi-set, ou -1
  function parceiroBiset(itens, i) {
    const b = itens[i]?.biset;
    if (!b) return -1;
    if (itens[i - 1]?.biset === b) return i - 1;
    if (itens[i + 1]?.biset === b) return i + 1;
    return -1;
  }
  // Move um exercício; num bi-set, ↑/↓ em direção ao par troca a ordem dentro dele, senão move o par inteiro
  function moverItem(itens, i, dir) {
    const bloco = k => { const p = parceiroBiset(itens, k); return p < 0 ? [k, k] : [Math.min(k, p), Math.max(k, p)]; };
    const [s, e] = bloco(i), n = e - s + 1;
    if (n === 2 && ((dir < 0 && i === e) || (dir > 0 && i === s))) { [itens[s], itens[e]] = [itens[e], itens[s]]; return; }
    if (dir < 0) {
      if (s === 0) return;
      const [ps] = bloco(s - 1);
      itens.splice(ps, 0, ...itens.splice(s, n));
    } else {
      if (e === itens.length - 1) return;
      const [, ne] = bloco(e + 1);
      itens.splice(ne - n + 1, 0, ...itens.splice(s, n));
    }
  }

  function listaTreino(itens, editavel) {
    if (!itens.length) return editavel
      ? `<div class="vazio">Busque exercícios acima para montar seu treino manualmente,<br>ou escolha as opções ao lado e toque em <b>Gerar treino</b>.</div>`
      : `<div class="vazio">Nenhum exercício neste treino.</div>`;
    const item = (it, i, papel) => {
      const e = porId[it.id];
      if (!e) return '';
      const descTxt = papel === 'a' ? 'sem descanso → próximo' : `descanso ${it.descanso}s${papel === 'b' ? ' após o par' : ''}`;
      return `<div class="treino-item">
        <span class="n">${i + 1}</span>
        <div class="mini">${corpoSVG(vistaDe(e.musculo), estado.modelo, { primario: [e.musculo], secundario: e.secundarios })}</div>
        <div><a href="#/exercicio/${e.id}">${esc(e.nome)}</a>
          ${editavel ? `<div class="series series-edit">
            <label><input class="campo-txt" data-ed="series" data-i="${i}" inputmode="numeric" value="${esc(it.series)}" aria-label="Séries"> séries</label>
            <label>× <input class="campo-txt" data-ed="reps" data-i="${i}" value="${esc(it.reps)}" aria-label="Repetições" maxlength="12"> reps</label>
            ${papel === 'a' ? '<span class="biset-sem">sem descanso</span>' : `<label><input class="campo-txt" data-ed="descanso" data-i="${i}" inputmode="numeric" value="${esc(it.descanso)}" aria-label="Descanso em segundos"> s desc.${papel === 'b' ? ' após o par' : ''}</label>`}
            <small>${EQUIPAMENTOS[e.equip].nome}</small></div>`
          : `<div class="series">${it.series} × ${it.reps} · ${descTxt} · ${EQUIPAMENTOS[e.equip].nome}</div>`}</div>
        ${editavel ? `<div class="ctrl">
          <button data-acao="cima" data-i="${i}" title="Subir">↑</button>
          <button data-acao="baixo" data-i="${i}" title="Descer">↓</button>
          <button data-acao="trocar" data-i="${i}" title="Trocar">⟳</button>
          <button data-acao="remover" data-i="${i}" title="Remover">✕</button></div>` : ''}
      </div>`;
    };
    let html = '';
    for (let i = 0; i < itens.length; i++) {
      const it = itens[i], prox = itens[i + 1];
      if (it.biset && prox?.biset === it.biset) {
        html += `<div class="biset">
          <div class="biset-topo"><span class="biset-tag">🔗 Bi-set</span><small>faça os dois em sequência, sem descanso; descanse só depois do par</small>
            ${editavel ? `<button class="btn btn-peq" data-acao="desbiset" data-i="${i}">Desfazer</button>` : ''}</div>
          ${item(it, i, 'a')}${item(prox, i + 1, 'b')}</div>`;
        i++;
      } else html += item(it, i, null);
      const seg = itens[i + 1];
      if (editavel && seg && !itens[i].biset && !seg.biset && itens[i] === it)
        html += `<button class="biset-link" data-acao="biset" data-i="${i}" title="Juntar este exercício e o próximo em bi-set">🔗 bi-set com o próximo</button>`;
    }
    return `<div class="treino-lista">${html}</div>`;
  }

  function paginaGerador() {
    const g = estado.gerador;
    const editando = g.editando && estado.treinos.find(t => t.id === g.editando);
    if (g.editando && !editando) { delete g.editando; salvarGerador(); } // treino excluído enquanto era editado
    app.innerHTML = `
      <div class="gerador">
        <section class="cartao">
          <div class="gerador-topo"><h2>Gerador de treino</h2><button class="btn btn-peq" id="ir-manual">✍️ Montar manualmente</button></div>
          <div class="campo">
            <label class="rotulo">Músculos alvo <small>(vazio = corpo todo)</small></label>
            <div class="minis">
              ${corpoSVG('frente', estado.modelo, { primario: g.musculos, interativo: true })}
              ${corpoSVG('costas', estado.modelo, { primario: g.musculos, interativo: true })}
            </div>
            <div class="lista-musculos" style="margin-top:8px">
              ${Object.entries(MUSCULOS).map(([id, m]) => `<button class="chip ${g.musculos.includes(id) ? 'on' : ''}" data-musc="${id}">${m.nome}</button>`).join('')}
            </div>
          </div>
          <div class="campo">
            <label class="rotulo">Objetivo</label>
            <div class="segmentado">${Object.entries(OBJETIVOS).map(([id, o]) => `<button data-obj="${id}" class="${g.objetivo === id ? 'ativo' : ''}">${o.nome}</button>`).join('')}</div>
          </div>
          <div class="campo">
            <label class="rotulo">Nível máximo</label>
            <div class="segmentado">${Object.entries(NIVEIS).map(([id, n]) => `<button data-niv="${id}" class="${g.nivel === id ? 'ativo' : ''}">${n}</button>`).join('')}</div>
          </div>
          <div class="campo">
            <label class="rotulo">Duração: <span id="dur-v">${g.duracao}</span> min</label>
            <input type="range" id="dur" min="15" max="120" step="5" value="${g.duracao}">
          </div>
          <div class="campo">
            <label class="rotulo">Equipamento disponível <small>(vazio = todos)</small></label>
            <div class="equip-lista">${Object.entries(EQUIPAMENTOS).map(([id, q]) => `
              <button class="chip ${g.equip.includes(id) ? 'on' : ''}" data-eq="${id}"><span>${q.icone}</span>${q.nome}</button>`).join('')}</div>
          </div>
          <button class="btn btn-primario" id="gerar" style="width:100%;justify-content:center">⚡ Gerar treino</button>
        </section>
        <section>
          <div class="cabecalho"><h1>Seu treino</h1></div>
          ${editando ? `<div class="cartao editando-banner">
            <span>✏️ Editando <b>${esc(editando.nome)}</b></span>
            <button class="btn btn-peq" id="cancelar-edicao">Cancelar edição</button></div>` : ''}
          <div class="cartao add-manual">
            <label class="rotulo" for="g-busca">＋ Adicionar exercício <small>(monte seu treino manualmente)</small></label>
            <input id="g-busca" class="campo-txt" type="search" placeholder="Buscar por nome, músculo ou equipamento" autocomplete="off">
            <div id="g-busca-res" class="add-manual-res"></div>
          </div>
          ${g.itens.length ? `<div class="resumo">
            <span><b>${g.itens.length}</b> exercícios</span>
            <span>≈ <b>${minutos(g.itens)}</b> min</span>
            <span>Objetivo: <b>${OBJETIVOS[g.objetivo].nome}</b></span></div>
            <div class="acoes acoes-treino">
              <button class="btn btn-primario" id="iniciar">▶ Iniciar treino</button>
              ${editando ? `<button class="btn btn-primario" id="salvar-edicao">💾 Salvar alterações</button>` : ''}
              <button class="btn" id="salvar">💾 ${editando ? 'Salvar como novo' : 'Salvar treino'}</button>
              <button class="btn" id="imprimir">🖨️ Imprimir</button>
              <button class="btn" id="limpar">🗑️ Limpar</button>
            </div>` : ''}
          ${listaTreino(g.itens, true)}
        </section>
      </div>`;

    const alternar = (arr, v) => { const i = arr.indexOf(v); i >= 0 ? arr.splice(i, 1) : arr.push(v); };
    ligarCorpos(app, m => { alternar(g.musculos, m); salvarGerador(); paginaGerador(); });
    $$('[data-musc]').forEach(b => b.addEventListener('click', () => { alternar(g.musculos, b.dataset.musc); salvarGerador(); paginaGerador(); }));
    $$('[data-eq]').forEach(b => b.addEventListener('click', () => { alternar(g.equip, b.dataset.eq); salvarGerador(); paginaGerador(); }));
    $$('[data-obj]').forEach(b => b.addEventListener('click', () => { g.objetivo = b.dataset.obj; salvarGerador(); paginaGerador(); }));
    $$('[data-niv]').forEach(b => b.addEventListener('click', () => { g.nivel = b.dataset.niv; salvarGerador(); paginaGerador(); }));
    const dur = $('#dur');
    dur.addEventListener('input', () => { $('#dur-v').textContent = dur.value; });
    dur.addEventListener('change', () => { g.duracao = +dur.value; salvarGerador(); });
    $('#gerar').addEventListener('click', () => {
      if (g.itens.length && !confirm(`Gerar um treino novo vai substituir os ${g.itens.length} exercícios da lista. Continuar?`)) return;
      g.duracao = +dur.value; gerarTreino(); paginaGerador();
    });
    const gBusca = $('#g-busca'), gRes = $('#g-busca-res');
    $('#ir-manual').addEventListener('click', () => { gBusca.scrollIntoView({ behavior: 'smooth', block: 'center' }); gBusca.focus({ preventScroll: true }); });
    const mostrarResultados = () => {
      const q = gBusca.value.trim();
      if (!q) { gRes.innerHTML = ''; return; }
      const naLista = new Set(g.itens.map(x => x.id));
      let achados = EXERCICIOS.filter(e => buscaEx(e, q)).slice(0, 12), aviso = '';
      if (!achados.length) { achados = parecidos(q); if (achados.length) aviso = '<span class="muted" style="width:100%">Sem resultado exato. Parecidos:</span>'; }
      gRes.innerHTML = aviso + achados.map(e => `<button class="chip" data-gadd="${e.id}" ${naLista.has(e.id) ? 'title="Já está na lista"' : ''}>${naLista.has(e.id) ? '✓' : '＋'} ${esc(e.nome)} <small>${MUSCULOS[e.musculo].nome} · ${EQUIPAMENTOS[e.equip].nome}</small></button>`).join('')
        || '<span class="muted">Nada encontrado. Tente outra palavra.</span>';
    };
    gBusca.addEventListener('input', mostrarResultados);
    gRes.addEventListener('click', ev => {
      const b = ev.target.closest('[data-gadd]');
      if (!b) return;
      const e = porId[b.dataset.gadd];
      g.itens.push(itemTreino(e)); salvarGerador();
      const q = gBusca.value;
      paginaGerador(); toast(`${e.nome} adicionado`);
      const nb = $('#g-busca'); nb.value = q; nb.dispatchEvent(new Event('input')); nb.focus();
    });
    $$('[data-ed]').forEach(inp => inp.addEventListener('change', () => {
      const it = g.itens[+inp.dataset.i], c = inp.dataset.ed, v = inp.value.trim();
      if (c === 'reps') it.reps = v || it.reps;
      else { const n = parseInt(v, 10); if (n > 0) it[c] = Math.min(c === 'series' ? 20 : 600, n); }
      inp.value = it[c]; salvarGerador();
      const r = $('.resumo'); if (r) r.firstElementChild.nextElementSibling.innerHTML = `≈ <b>${minutos(g.itens)}</b> min`;
    }));
    $$('[data-acao]').forEach(b => b.addEventListener('click', () => {
      const i = +b.dataset.i, it = g.itens;
      if (b.dataset.acao === 'trocar') return trocar(i);
      if (b.dataset.acao === 'remover') it.splice(i, 1);
      if (b.dataset.acao === 'cima') moverItem(it, i, -1);
      if (b.dataset.acao === 'baixo') moverItem(it, i, 1);
      if (b.dataset.acao === 'biset' && it[i + 1]) { const id = novoBiset(); it[i].biset = id; it[i + 1].biset = id; }
      if (b.dataset.acao === 'desbiset') { delete it[i].biset; if (it[i + 1]) delete it[i + 1].biset; }
      normalizarBiset(it); salvarGerador(); paginaGerador();
    }));
    $('#salvar')?.addEventListener('click', () => {
      const nome = prompt('Nome do treino:', `Treino ${estado.treinos.length + 1}`);
      if (!nome) return;
      estado.treinos.unshift({ id: Date.now().toString(36), nome, criado: new Date().toISOString(), objetivo: g.objetivo, itens: structuredClone(g.itens) });
      gravar('am.treinos', estado.treinos); toast('Treino salvo');
      if (editando) { delete g.editando; salvarGerador(); paginaGerador(); }
    });
    $('#salvar-edicao')?.addEventListener('click', () => {
      const nome = prompt('Nome do treino:', editando.nome);
      if (nome === null) return;
      Object.assign(editando, { nome: nome.trim() || editando.nome, objetivo: g.objetivo, itens: structuredClone(g.itens), editado: new Date().toISOString() });
      gravar('am.treinos', estado.treinos);
      g.itens = []; delete g.editando; salvarGerador();
      toast('Alterações salvas'); location.hash = `#/treinos/${editando.id}`;
    });
    $('#cancelar-edicao')?.addEventListener('click', () => {
      if (!confirm('Cancelar a edição? As mudanças feitas aqui não serão salvas no treino.')) return;
      g.itens = []; delete g.editando; salvarGerador(); location.hash = `#/treinos/${editando.id}`;
    });
    $('#imprimir')?.addEventListener('click', () => print());
    $('#iniciar')?.addEventListener('click', () => window.EXTRA.iniciarSessao({ nome: `Treino de ${OBJETIVOS[g.objetivo].nome.toLowerCase()}`, itens: g.itens }));
    $('#limpar')?.addEventListener('click', () => { g.itens = []; delete g.editando; salvarGerador(); paginaGerador(); });
  }

  function paginaTreinos(id) {
    if (id) {
      const t = estado.treinos.find(x => x.id === id);
      if (!t) return pagina404();
      app.innerHTML = `<a class="voltar" href="#/treinos">← Meus treinos</a>
        <div class="cabecalho"><h1>${esc(t.nome)}</h1></div>
        <div class="resumo"><span><b>${t.itens.length}</b> exercícios</span><span>≈ <b>${minutos(t.itens)}</b> min</span>
          <span>Objetivo: <b>${OBJETIVOS[t.objetivo]?.nome || '—'}</b></span></div>
        <div class="acoes acoes-treino">
          <button class="btn btn-primario" id="iniciar">▶ Iniciar treino</button>
          <button class="btn" id="editar">✏️ Editar</button>
          <button class="btn" onclick="print()">🖨️ Imprimir</button>
          <button class="btn" id="excluir">🗑️ Excluir</button>
        </div>
        ${listaTreino(t.itens, false)}`;
      $('#iniciar').addEventListener('click', () => window.EXTRA.iniciarSessao({ nome: t.nome, itens: t.itens }));
      $('#editar').addEventListener('click', () => editarTreino(t));
      $('#excluir').addEventListener('click', () => { if (excluirTreino(t)) location.hash = '#/treinos'; });
      return;
    }
    app.innerHTML = `<div class="cabecalho"><h1>Meus treinos</h1><span class="contagem">${estado.treinos.length} salvos</span></div>
      ${estado.treinos.length ? `<div class="grade">${estado.treinos.map(t => `
        <div class="cartao">
          <h3>${esc(t.nome)}</h3>
          <p class="series" style="color:var(--txt2);font-size:13px">${t.itens.length} exercícios · ≈ ${minutos(t.itens)} min · ${new Date(t.criado).toLocaleDateString('pt-BR')}</p>
          <div class="acoes" style="margin:0">
            <a class="btn btn-peq btn-primario" href="#/treinos/${t.id}">Abrir</a>
            <button class="btn btn-peq" data-edit="${t.id}">✏️ Editar</button>
            <button class="btn btn-peq" data-del="${t.id}">🗑️ Excluir</button>
          </div>
        </div>`).join('')}</div>`
        : `<div class="vazio">Você ainda não salvou nenhum treino. <br><br><a class="btn btn-primario" href="#/gerador">⚡ Ir ao gerador</a></div>`}`;
    $$('[data-edit]').forEach(b => b.addEventListener('click', () => editarTreino(estado.treinos.find(t => t.id === b.dataset.edit))));
    $$('[data-del]').forEach(b => b.addEventListener('click', () => {
      if (excluirTreino(estado.treinos.find(t => t.id === b.dataset.del))) paginaTreinos();
    }));
  }

  // Abre o treino salvo no gerador; "Salvar alterações" grava por cima dele
  function editarTreino(t) {
    if (!t) return;
    const g = estado.gerador;
    if (g.itens.length && g.editando !== t.id &&
        !confirm(`O gerador tem ${g.itens.length} exercícios que ainda não foram salvos. Substituir pelo treino "${t.nome}"?`)) return;
    Object.assign(g, { itens: structuredClone(t.itens), objetivo: OBJETIVOS[t.objetivo] ? t.objetivo : g.objetivo, editando: t.id });
    salvarGerador(); location.hash = '#/gerador';
  }
  function excluirTreino(t) {
    if (!t || !confirm(`Excluir o treino "${t.nome}"? Isso não pode ser desfeito.`)) return false;
    estado.treinos = estado.treinos.filter(x => x.id !== t.id);
    gravar('am.treinos', estado.treinos);
    // Lembra o id para a sincronização não trazer o treino de volta de outro aparelho
    gravar('am.treinosExcluidos', [...new Set([...ler('am.treinosExcluidos', []), t.id])].slice(-500));
    if (estado.gerador.editando === t.id) { delete estado.gerador.editando; salvarGerador(); }
    toast('Treino excluído');
    return true;
  }

  function paginaFavoritos() {
    const lista = EXERCICIOS.filter(e => estado.favoritos.has(e.id));
    app.innerHTML = `<div class="cabecalho"><h1>Favoritos</h1><span class="contagem">${lista.length} exercícios</span></div>
      ${grade(lista, 'Toque na ☆ de qualquer exercício para salvá-lo aqui.')}`;
  }

  function paginaSobre() {
    const porEquip = Object.keys(EQUIPAMENTOS).length;
    app.innerHTML = `<div class="sobre cartao">
      <h1>Sobre o Atlas Muscular</h1>
      <p>Biblioteca gratuita de exercícios com mapa muscular interativo. São <b>${EXERCICIOS.length}</b> exercícios,
      <b>${Object.keys(MUSCULOS).length}</b> grupos musculares e <b>${porEquip}</b> categorias de equipamento.</p>
      <ul>
        <li>Mapa corporal interativo (frente e costas), com modelo masculino e feminino.</li>
        <li>Filtros por equipamento e dificuldade, que ficam salvos no navegador.</li>
        <li>Página de cada exercício com passo a passo, dicas e músculos trabalhados.</li>
        <li>Treino com IA: descreva o que quer e a IA monta treinos e planos usando só exercícios do Atlas.</li>
        <li>Gerador de treino por objetivo, nível, duração e equipamento disponível.</li>
        <li>Registro de treinos com séries, cargas, cronômetro de descanso e recordes pessoais.</li>
        <li>Progresso com gráficos semanais, mapa de calor muscular e evolução por exercício.</li>
        <li>Planos de várias semanas, prontos ou montados por você, com progressão automática.</li>
        <li>Vídeos por exercício: link do YouTube ou arquivo do seu computador.</li>
        <li>Favoritos, treinos e histórico salvos localmente, com backup em arquivo.</li>
        <li>Tema claro, escuro ou do sistema.</li>
      </ul>
      <p><a class="btn" href="#/config">⚙️ Configurações (vídeos do YouTube)</a></p>
      <p style="color:var(--txt2)">As orientações são gerais e não substituem um profissional de educação física.</p>
    </div>`;
  }

  function pagina404() {
    app.innerHTML = `<div class="vazio"><h2>Página não encontrada</h2><a class="btn btn-primario" href="#/">Voltar ao início</a></div>`;
  }

  // ---------- Busca global ----------
  const busca = $('#busca'), res = $('#busca-resultados');
  let foco = -1;
  function resultadosBusca(q) {
    const t = norm(q.trim());
    if (!t) return [];
    const musc = Object.entries(MUSCULOS).filter(([, m]) => norm(m.nome).includes(t)).map(([id, m]) => ({ href: `#/musculo/${id}`, titulo: m.nome, sub: 'Grupo muscular' }));
    let achados = EXERCICIOS.filter(e => buscaEx(e, t)), parecido = false;
    if (!achados.length && !musc.length) { achados = parecidos(t); parecido = true; }
    const ex = achados.slice(0, 10).map(e => ({ href: `#/exercicio/${e.id}`, titulo: e.nome, sub: `${parecido ? 'Parecido · ' : ''}${MUSCULOS[e.musculo].nome} · ${EQUIPAMENTOS[e.equip].nome}` }));
    return [...musc, ...ex];
  }
  function mostrarBusca() {
    const r = resultadosBusca(busca.value);
    foco = -1;
    if (!busca.value.trim()) { res.hidden = true; return; }
    res.innerHTML = r.length ? r.map(x => `<a href="${x.href}">${esc(x.titulo)}<small>${esc(x.sub)}</small></a>`).join('')
      : `<a href="#/exercicios">Nenhum resultado<small>Ver biblioteca completa</small></a>`;
    res.hidden = false;
  }
  busca.addEventListener('input', mostrarBusca);
  busca.addEventListener('focus', mostrarBusca);
  busca.addEventListener('keydown', ev => {
    const itens = $$('a', res);
    if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
      ev.preventDefault();
      foco = (foco + (ev.key === 'ArrowDown' ? 1 : -1) + itens.length) % itens.length;
      itens.forEach((a, i) => a.classList.toggle('foco', i === foco));
    } else if (ev.key === 'Enter') {
      const alvo = itens[foco] || itens[0];
      if (alvo) { location.hash = alvo.getAttribute('href'); fecharBusca(); }
    } else if (ev.key === 'Escape') fecharBusca();
  });
  function fecharBusca() { res.hidden = true; busca.value = ''; busca.blur(); }
  document.addEventListener('click', ev => { if (!ev.target.closest('.busca')) res.hidden = true; });
  res.addEventListener('click', ev => { if (ev.target.closest('a')) fecharBusca(); });
  document.addEventListener('keydown', ev => {
    if (ev.key === '/' && !/input|textarea|select/i.test(document.activeElement.tagName)) { ev.preventDefault(); busca.focus(); }
  });

  // ---------- Roteador ----------
  function bloqueioLogin() {
    const sync = window.SYNC;
    if (!sync?.configurado) return false;
    if (!sync.pronto) {
      app.innerHTML = `<div class="login-wrap"><div class="cartao login"><h1>Carregando…</h1><p class="muted">Verificando sua conta.</p></div></div>`;
      return true;
    }
    if (!sync.usuario) {
      if (location.hash !== '#/conta' && !location.hash.startsWith('#/conta/')) location.hash = '#/conta';
      window.EXTRA?.rotas?.conta?.();
      return true;
    }
    return false;
  }

  function render() {
    const [, rota = '', param, subParam] = (location.hash.replace(/^#/, '') || '/').split('/');
    const mapaRota = { '': 'inicio', musculo: 'inicio', exercicio: 'exercicios', exercicios: 'exercicios', gerador: 'gerador', treinos: 'treinos', favoritos: 'favoritos', sobre: 'sobre', config: 'sobre', conta: 'conta', perfil: 'conta', treinar: 'treinar', progresso: 'progresso', historico: 'progresso', planos: 'planos', ia: 'ia', medidas: 'medidas', dieta: 'dieta' };
    $$('.lateral nav a').forEach(a => a.classList.toggle('ativo', a.dataset.rota === mapaRota[rota]));

    const rotaConta = rota === 'conta' || rota === 'perfil';
    if (!rotaConta && bloqueioLogin()) {
      document.title = 'Entrar — Atlas Muscular';
      return;
    }
    // Mesmo na rota de conta, se estiver deslogado mostra só o login (sem acesso ao app)
    if (rotaConta && window.SYNC?.configurado && !window.SYNC?.usuario) {
      if (!window.SYNC.pronto) {
        app.innerHTML = `<div class="login-wrap"><div class="cartao login"><h1>Carregando…</h1><p class="muted">Verificando sua conta.</p></div></div>`;
        document.title = 'Entrar — Atlas Muscular';
        return;
      }
      window.EXTRA?.rotas?.conta?.();
      document.title = 'Entrar — Atlas Muscular';
      return;
    }

    const p = param && decodeURIComponent(param);
    const sub = subParam && decodeURIComponent(subParam);
    switch (rota) {
      case '': paginaInicio(); break;
      case 'musculo': paginaMusculo(p, sub); break;
      case 'exercicio': paginaExercicio(p); break;
      case 'exercicios': paginaExercicios(); break;
      case 'gerador': paginaGerador(); break;
      case 'treinos': paginaTreinos(p); break;
      case 'favoritos': paginaFavoritos(); break;
      case 'sobre': paginaSobre(); break;
      default: window.EXTRA?.rotas?.[rota] ? window.EXTRA.rotas[rota](p) : pagina404();
    }
    const titulo = $('h1', app)?.textContent;
    document.title = (titulo && rota ? `${titulo} — ` : '') + 'Atlas Muscular';
  }
  window.AM = { estado, ler, gravar, porId, esc, norm, buscaEx, parecidos, toast, render, $, $$, app, minutos, OBJETIVOS, listaTreino, cardExercicio, grade, vistaDe, tipoDe, normalizarBiset, parceiroBiset, moverItem, novoBiset };

  let ultimaRota = location.hash;
  window.addEventListener('hashchange', () => {
    render();
    if (location.hash !== ultimaRota) { scrollTo(0, 0); ultimaRota = location.hash; }
  });
  render();
})();
