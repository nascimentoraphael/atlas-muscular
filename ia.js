// Treino com IA: monta treinos e planos com IA (via Edge Function "gerar-treino" do Supabase).
(function () {
  const AM = () => window.AM;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ler = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const gravar = (k, v) => localStorage.setItem(k, JSON.stringify(v));

  const OBJ = { hipertrofia: 'Hipertrofia', forca: 'Força', resistencia: 'Resistência', mobilidade: 'Mobilidade' };
  const IDEIAS = [
    'Treino de 30 min em casa só com halteres e elástico',
    'Quero fortalecer glúteos e posteriores, 3x por semana',
    'Tenho dor no ombro direito, evitar movimentos acima da cabeça',
    'Voltando a treinar depois de 6 meses parado',
    'Foco em core e postura para quem trabalha sentado',
    'Treino rápido de academia para o horário de almoço',
  ];

  const opcoes = () => ({ texto: '', objetivo: 'hipertrofia', nivel: 'intermediario', dias: 1, duracao: 45, equip: [], musculos: [], usarMedidas: true, ...ler('am.iaOpcoes', {}) });
  let carregando = false, erro = '';

  function pagina() {
    const { EQUIPAMENTOS, MUSCULOS, NIVEIS } = window;
    const o = opcoes();
    const res = ler('am.ia', null);
    const logado = !!window.SYNC?.usuario;
    const configurado = !!window.SYNC?.configurado;
    AM().app.innerHTML = `
      <section class="ia-hero">
        <div>
          <span class="selo">✨ Novo</span>
          <h1>Treino com IA</h1>
          <p>Descreva o que você quer com suas palavras. A IA monta o treino só com exercícios do Atlas, respeitando seu equipamento, nível e limitações.</p>
        </div>
      </section>
      <div class="ia-grade">
        <section class="cartao ia-form">
          <label class="rotulo" for="ia-texto">O que você quer treinar?</label>
          <textarea id="ia-texto" class="campo-txt" rows="4" maxlength="1200" placeholder="Ex.: Quero ganhar força nas pernas, tenho 40 minutos e treino em casa com halteres.">${esc(o.texto)}</textarea>
          <div class="ia-ideias">${IDEIAS.map(t => `<button type="button" class="chip" data-ideia="${esc(t)}">${esc(t)}</button>`).join('')}</div>

          <div class="ia-linha">
            <div class="campo"><label class="rotulo">Objetivo</label>
              <div class="segmentado">${Object.entries(OBJ).map(([k, v]) => `<button data-obj="${k}" class="${o.objetivo === k ? 'ativo' : ''}">${v}</button>`).join('')}</div></div>
            <div class="campo"><label class="rotulo">Nível</label>
              <div class="segmentado">${Object.entries(NIVEIS).map(([k, v]) => `<button data-niv="${k}" class="${o.nivel === k ? 'ativo' : ''}">${v}</button>`).join('')}</div></div>
          </div>
          <div class="ia-linha">
            <div class="campo"><label class="rotulo">Dias por semana: <b id="ia-dias-v">${o.dias === 1 ? 'treino único' : o.dias}</b></label>
              <input type="range" id="ia-dias" min="1" max="6" value="${o.dias}"></div>
            <div class="campo"><label class="rotulo">Duração por treino: <b id="ia-dur-v">${o.duracao}</b> min</label>
              <input type="range" id="ia-dur" min="15" max="120" step="5" value="${o.duracao}"></div>
          </div>
          <details class="ia-mais" ${o.equip.length || o.musculos.length ? 'open' : ''}>
            <summary>Equipamento e músculos <small class="muted">(opcional)</small></summary>
            <label class="rotulo">Equipamento disponível <small>(vazio = academia completa)</small></label>
            <div class="equip-lista">${Object.entries(EQUIPAMENTOS).map(([id, q]) => `<button class="chip ${o.equip.includes(id) ? 'on' : ''}" data-eq="${id}"><span>${q.icone}</span>${q.nome}</button>`).join('')}</div>
            <label class="rotulo" style="margin-top:12px">Músculos prioritários</label>
            <div class="lista-musculos">${Object.entries(MUSCULOS).map(([id, m]) => `<button class="chip ${o.musculos.includes(id) ? 'on' : ''}" data-musc="${id}">${m.nome}</button>`).join('')}</div>
          </details>
          ${(() => {
            const m = window.MEDIDAS?.resumo();
            if (!m) return `<p class="muted ia-medidas-vazio">📏 Quer um treino mais ajustado ao seu corpo? <a href="#/medidas">Adicione suas medidas</a> (opcional).</p>`;
            const partes = [m.peso && `${m.peso.toLocaleString('pt-BR')} kg`, m.altura && `${m.altura.toLocaleString('pt-BR')} cm`, m.imc && `IMC ${m.imc.toLocaleString('pt-BR')}`, m.cintura && `cintura ${m.cintura.toLocaleString('pt-BR')} cm`].filter(Boolean);
            return `<label class="ia-medidas"><input type="checkbox" id="ia-usar-medidas" ${o.usarMedidas ? 'checked' : ''}>
              <span>Usar minhas medidas para adaptar o treino<br><small class="muted">${esc(partes.join(' · ') || 'medidas registradas')} · <a href="#/medidas">ver ou editar</a></small></span></label>`;
          })()}
          ${!configurado ? '<p class="aviso">As contas ainda não estão ativadas neste site.</p>'
            : !logado ? `<p class="aviso">Para usar a IA, <a href="#/conta">entre na sua conta</a>. É grátis e seus treinos ficam salvos.</p>` : ''}
          <button class="btn btn-primario btn-grande" id="ia-gerar" ${carregando || !logado ? 'disabled' : ''}>
            ${carregando ? '<span class="giro"></span> Montando seu treino…' : '✨ Gerar com IA'}</button>
          ${erro ? `<p class="aviso erro">⚠️ ${esc(erro)}</p>` : ''}
        </section>
        <section class="ia-resultado">${carregando ? esqueleto() : res ? resultado(res) : vazio()}</section>
      </div>`;
    ligar(o);
  }

  const vazio = () => `<div class="vazio ia-vazio"><div class="ia-icone">🤖</div>
    <h3>Seu treino aparece aqui</h3><p>Quanto mais detalhes você der (tempo, local, dores, metas), melhor fica o resultado.</p></div>`;
  const esqueleto = () => `<div class="cartao">${'<div class="esq"></div>'.repeat(6)}</div>`;

  function resultado(t) {
    const { listaTreino, minutos } = AM();
    const um = t.dias.length === 1;
    return `<div class="cartao ia-cab">
        <div class="ia-cab-topo"><h2>${esc(t.titulo)}</h2><span class="badge">${OBJ[t.objetivo] || ''}</span></div>
        <p>${esc(t.resumo)}</p>
        ${t.aquecimento ? `<p class="ia-aquec"><b>🔥 Aquecimento:</b> ${esc(t.aquecimento)}</p>` : ''}
        <div class="acoes">
          ${um ? `<button class="btn btn-primario" data-iniciar="0">▶ Iniciar treino</button>
                 <button class="btn" id="ia-salvar">💾 Salvar em Meus treinos</button>
                 <button class="btn" id="ia-gerador">⚡ Editar no gerador</button>`
               : `<button class="btn btn-primario" id="ia-plano">📅 Salvar como plano (${t.semanas || 4} semanas)</button>`}
          <button class="btn" id="ia-descartar">🗑️ Descartar</button>
        </div>
      </div>
      ${t.dias.map((d, i) => `<div class="cartao ia-dia">
        <div class="ia-dia-topo"><div><h3>${esc(d.nome)}</h3><small class="muted">${esc(d.foco)} · ${d.itens.length} exercícios · ≈ ${minutos(d.itens)} min</small></div>
          ${um ? '' : `<button class="btn btn-peq" data-iniciar="${i}">▶ Iniciar</button>`}</div>
        ${listaTreino(d.itens, false)}
        ${d.itens.some(x => x.obs) ? `<ul class="ia-obs">${d.itens.filter(x => x.obs).map(x => `<li><b>${esc(AM().porId[x.id]?.nome)}:</b> ${esc(x.obs)}</li>`).join('')}</ul>` : ''}
      </div>`).join('')}
      ${t.dicas?.length ? `<div class="cartao"><h3>💡 Dicas</h3><ul class="ia-dicas">${t.dicas.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
      <p class="muted ia-nota">Gerado por IA. Confira os exercícios e ajuste as cargas ao seu corpo; em caso de dor ou lesão, procure um profissional.</p>`;
  }

  function ligar(o) {
    const salvar = () => gravar('am.iaOpcoes', o);
    const txt = $('#ia-texto');
    txt.addEventListener('input', () => { o.texto = txt.value; salvar(); });
    $$('[data-ideia]').forEach(b => b.addEventListener('click', () => { txt.value = o.texto = b.dataset.ideia; salvar(); txt.focus(); }));
    const seg = (attr, campo) => $$(`[data-${attr}]`).forEach(b => b.addEventListener('click', () => { o[campo] = b.dataset[attr]; salvar(); pagina(); }));
    seg('obj', 'objetivo'); seg('niv', 'nivel');
    const alternar = (arr, v) => { const i = arr.indexOf(v); i >= 0 ? arr.splice(i, 1) : arr.push(v); };
    $$('[data-eq]').forEach(b => b.addEventListener('click', () => { alternar(o.equip, b.dataset.eq); b.classList.toggle('on'); salvar(); }));
    $$('[data-musc]').forEach(b => b.addEventListener('click', () => { alternar(o.musculos, b.dataset.musc); b.classList.toggle('on'); salvar(); }));
    const dias = $('#ia-dias'), dur = $('#ia-dur');
    dias.addEventListener('input', () => { o.dias = +dias.value; $('#ia-dias-v').textContent = o.dias === 1 ? 'treino único' : o.dias; salvar(); });
    dur.addEventListener('input', () => { o.duracao = +dur.value; $('#ia-dur-v').textContent = o.duracao; salvar(); });
    $('#ia-usar-medidas')?.addEventListener('change', ev => { o.usarMedidas = ev.target.checked; salvar(); });
    $('#ia-gerar').addEventListener('click', () => gerar(o));

    const t = ler('am.ia', null);
    if (!t) return;
    const itensDe = d => d.itens.map(({ id, series, reps, descanso }) => ({ id, series, reps, descanso }));
    $$('[data-iniciar]').forEach(b => b.addEventListener('click', () => {
      const d = t.dias[+b.dataset.iniciar];
      window.EXTRA.iniciarSessao({ nome: t.dias.length > 1 ? `${t.titulo} · ${d.nome}` : t.titulo, itens: itensDe(d) });
    }));
    $('#ia-salvar')?.addEventListener('click', () => {
      const { estado } = AM();
      estado.treinos.unshift({ id: Date.now().toString(36), nome: t.titulo, criado: new Date().toISOString(), objetivo: t.objetivo, itens: itensDe(t.dias[0]) });
      gravar('am.treinos', estado.treinos); AM().toast('Treino salvo em Meus treinos');
    });
    $('#ia-gerador')?.addEventListener('click', () => {
      const g = AM().estado.gerador;
      Object.assign(g, { itens: itensDe(t.dias[0]), objetivo: t.objetivo in OBJ ? t.objetivo : g.objetivo });
      gravar('am.gerador', g); location.hash = '#/gerador';
    });
    $('#ia-plano')?.addEventListener('click', () => {
      const plano = {
        id: 'u-' + Date.now().toString(36), usuario: true, ia: true, nome: t.titulo, semanas: Math.min(16, Math.max(1, t.semanas || 4)),
        nivel: o.nivel, objetivo: t.objetivo, progressao: 'carga', descricao: t.resumo,
        dias: t.dias.map(d => ({ nome: d.nome, itens: d.itens.map(x => [x.id, x.series, x.reps, x.descanso]) })),
      };
      gravar('am.planosUser', [...ler('am.planosUser', []), plano]);
      AM().toast('Plano criado'); location.hash = `#/planos/${plano.id}`;
    });
    $('#ia-descartar')?.addEventListener('click', () => { localStorage.removeItem('am.ia'); pagina(); });
  }

  async function gerar(o) {
    if (carregando) return;
    const sb = window.SYNC?.sb;
    if (!sb || !window.SYNC.usuario) { location.hash = '#/conta'; return; }
    carregando = true; erro = ''; pagina();
    try {
      const { data, error } = await sb.functions.invoke('gerar-treino', {
        body: { ...o, modelo: AM().estado.modelo, medidas: o.usarMedidas ? window.MEDIDAS?.resumo() : null },
      });
      if (error) {
        let msg = error.message;
        try { msg = (await error.context.json()).erro || msg; } catch { /* resposta sem JSON */ }
        throw new Error(msg);
      }
      if (!data?.treino) throw new Error(data?.erro || 'Resposta vazia da IA.');
      gravar('am.ia', data.treino);
      if (typeof data.restantes === 'number') AM().toast(`Treino pronto! Restam ${data.restantes} gerações hoje.`);
    } catch (e) {
      erro = /Failed to fetch|NetworkError/i.test(e.message) ? 'Sem conexão com o servidor. Verifique sua internet.' : e.message;
    } finally {
      carregando = false;
      if (location.hash.startsWith('#/ia')) pagina();
    }
  }

  window.EXTRA.rotas.ia = pagina;
})();
