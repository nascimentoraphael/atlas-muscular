// Suplementos do perfil do usuário: cadastro da rotina e registro diário dos suplementos tomados.
(function () {
  const AM = () => window.AM;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ler = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const gravar = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  const toast = m => AM()?.toast?.(m);

  const HORARIOS = {
    manha: ['🌅', 'Manhã'],
    pre_treino: ['⚡', 'Pré-treino'],
    pos_treino: ['💪', 'Pós-treino'],
    refeicao: ['🍽️', 'Com refeição'],
    noite: ['🌙', 'Noite'],
    livre: ['💊', 'Outro horário'],
  };
  const ORDEM_HORARIO = Object.keys(HORARIOS);

  const SUGESTOES = [
    { nome: 'Creatina monohidratada', dose: '5 g', horario: 'pos_treino' },
    { nome: 'Whey Protein', dose: '30 g', horario: 'pos_treino' },
    { nome: 'Ômega 3', dose: '1000 mg', horario: 'refeicao' },
    { nome: 'Vitamina D3', dose: '2000 UI', horario: 'manha' },
    { nome: 'Magnésio', dose: '400 mg', horario: 'noite' },
    { nome: 'Cafeína', dose: '200 mg', horario: 'pre_treino' },
    { nome: 'Beta-alanina', dose: '3,2 g', horario: 'pre_treino' },
    { nome: 'Multivitamínico', dose: '1 cápsula', horario: 'manha' },
  ];

  // ---------- Datas e dados ----------
  const diaDe = (d = new Date()) => {
    const x = new Date(d);
    x.setMinutes(x.getMinutes() - x.getTimezoneOffset());
    return x.toISOString().slice(0, 10);
  };
  const somaDias = (dia, n) => {
    const d = new Date(dia + 'T12:00:00');
    d.setDate(d.getDate() + n);
    return diaDe(d);
  };
  const fmtHora = ts => new Date(ts).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

  const lista = () => {
    const arr = ler('am.suplementos', []);
    return Array.isArray(arr) ? arr : [];
  };
  const salvarLista = arr => {
    gravar('am.suplementos', arr);
    const cont = $('#sync-sup-count');
    if (cont) cont.textContent = String(arr.length);
  };

  const todosTomados = () => {
    const o = ler('am.suplementosTomados', {});
    return o && typeof o === 'object' ? o : {};
  };
  const tomadosNoDia = d => todosTomados()[d]?.itens || {};

  function definirTomado(d, id, tomado, dose) {
    const todos = todosTomados();
    const atual = todos[d]?.itens ? { ...todos[d].itens } : {};
    if (tomado) atual[id] = { em: Date.now(), ...(dose ? { dose } : {}) };
    else delete atual[id];
    todos[d] = { itens: atual, em: Date.now() };
    gravar('am.suplementosTomados', todos);
  }

  // ---------- Estado de UI ----------
  let dia = diaDe();
  let editId = null;

  function ordenar(itens) {
    return itens.slice().sort((a, b) => {
      const ia = ORDEM_HORARIO.indexOf(a.horario), ib = ORDEM_HORARIO.indexOf(b.horario);
      const oa = ia >= 0 ? ia : 99, ob = ib >= 0 ? ib : 99;
      return oa !== ob ? oa - ob : (a.criadoEm || 0) - (b.criadoEm || 0);
    });
  }

  function rotuloData(d, hoje) {
    if (d === hoje) return 'Hoje';
    if (d === somaDias(hoje, -1)) return 'Ontem';
    return new Date(d + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: 'short' });
  }

  function montar(el, opts = {}) {
    if (!el) return;
    if (opts.dia) dia = opts.dia;
    const itens = ordenar(lista());
    const hoje = diaDe();
    if (dia > hoje) dia = hoje;
    const tomados = tomadosNoDia(dia);
    const feitos = itens.filter(s => !!tomados[s.id]).length;
    const total = itens.length;
    const pct = total ? Math.round((feitos / total) * 100) : 0;
    const base = editId ? itens.find(s => s.id === editId) : null;
    if (editId && !base) editId = null;

    const nomesAtivos = new Set(itens.map(s => s.nome.trim().toLowerCase()));
    const ehHoje = dia === hoje;

    el.innerHTML = `
      <div class="sup-topo">
        <div>
          <h3>💊 Suplementos ${total ? `<small class="muted">· ${feitos} de ${total} ${ehHoje ? 'tomados hoje' : 'tomados'}</small>` : ''}</h3>
          ${opts.local ? '<p class="muted sup-sub">Salvos neste aparelho · entre na sua conta acima para sincronizar entre aparelhos.</p>'
            : '<p class="muted sup-sub">Cadastre os suplementos que você toma e marque a dose de cada dia.</p>'}
        </div>
        <div class="sup-dia">
          <button type="button" class="btn-icone" id="sup-ant" title="Dia anterior" aria-label="Dia anterior">‹</button>
          <label class="dieta-dia-rot sup-dia-rot"><b>${esc(rotuloData(dia, hoje))}</b><input type="date" id="sup-data" value="${dia}" max="${hoje}" aria-label="Selecionar data"></label>
          <button type="button" class="btn-icone" id="sup-prox" title="Próximo dia" aria-label="Próximo dia" ${dia >= hoje ? 'disabled' : ''}>›</button>
          ${!ehHoje ? '<button type="button" class="btn btn-peq" id="sup-hoje">Hoje</button>' : ''}
        </div>
      </div>

      ${total ? `
        <div class="sup-progresso" aria-label="Progresso de suplementos">
          <div class="sup-barra" role="progressbar" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${feitos}">
            <span style="width:${pct}%"></span>
          </div>
          <small class="muted">${feitos === total ? '✅ Todos os suplementos tomados!' : `${pct}% concluído`}</small>
        </div>
        <ul class="sup-lista">
          ${itens.map(s => {
            const reg = tomados[s.id];
            const [ic, hNome] = HORARIOS[s.horario] || HORARIOS.livre;
            const emEdicao = editId === s.id;
            return `<li class="sup-item ${reg ? 'tomado' : ''} ${emEdicao ? 'editando' : ''}">
              <button type="button" class="check ${reg ? 'on' : ''}" data-sup-toggle="${esc(s.id)}" aria-pressed="${!!reg}" title="${reg ? 'Desmarcar' : 'Marcar como tomado'}">${reg ? '✓' : ''}</button>
              <div class="sup-info">
                <div class="sup-nome-linha">
                  <b>${esc(s.nome)}</b>
                  ${s.dose ? `<span class="badge">${esc(s.dose)}</span>` : ''}
                  <span class="badge sup-hora">${ic} ${esc(hNome)}</span>
                </div>
                <small class="muted">
                  ${reg ? `✅ Tomado${ehHoje && reg.em ? ` às ${fmtHora(reg.em)}` : ''}` : 'Pendente'}
                  ${s.obs ? ` · ${esc(s.obs)}` : ''}
                </small>
              </div>
              <div class="sup-acoes">
                <button type="button" class="btn-icone" data-sup-editar="${esc(s.id)}" title="Editar">✏️</button>
                <button type="button" class="btn-icone" data-sup-apagar="${esc(s.id)}" title="Remover">🗑️</button>
              </div>
            </li>`;
          }).join('')}
        </ul>
      ` : `<p class="muted sup-vazio">Nenhum suplemento adicionado ainda. Escolha uma sugestão abaixo ou cadastre o seu.</p>`}

      <form class="sup-form" id="sup-form" novalidate>
        <h4>${base ? 'Editar suplemento' : 'Adicionar suplemento'}</h4>
        ${!base ? `
          <div class="sup-sugestoes" aria-label="Sugestões rápidas">
            ${SUGESTOES.map(sg => {
              const jaTem = nomesAtivos.has(sg.nome.toLowerCase());
              return `<button type="button" class="chip ${jaTem ? 'on' : ''}" data-sup-sug="${esc(sg.nome)}" data-dose="${esc(sg.dose)}" data-hor="${sg.horario}">
                ${jaTem ? '✓ ' : '+ '}${esc(sg.nome)} <small>${esc(sg.dose)}</small>
              </button>`;
            }).join('')}
          </div>
        ` : ''}
        <div class="sup-campos">
          <label class="med-campo sup-campo-nome">
            <span>Suplemento</span>
            <input id="sup-nome" name="nome" class="campo-txt" maxlength="80" placeholder="Ex.: Creatina monohidratada" value="${esc(base?.nome || '')}" required>
          </label>
          <label class="med-campo">
            <span>Dose</span>
            <input id="sup-dose" name="dose" class="campo-txt" maxlength="40" placeholder="Ex.: 5 g, 2 cáps." value="${esc(base?.dose || '')}">
          </label>
          <label class="med-campo">
            <span>Horário</span>
            <select id="sup-horario" name="horario" class="campo-txt">
              ${ORDEM_HORARIO.map(k => `<option value="${k}" ${(base?.horario || 'manha') === k ? 'selected' : ''}>${HORARIOS[k][0]} ${HORARIOS[k][1]}</option>`).join('')}
            </select>
          </label>
        </div>
        <label class="med-campo sup-campo-obs">
          <span>Observação <small>(opcional)</small></span>
          <input id="sup-obs" name="obs" class="campo-txt" maxlength="140" placeholder="Ex.: Tomar com água após o almoço" value="${esc(base?.obs || '')}">
        </label>
        ${!base ? `
          <label class="sup-check-hoje">
            <input type="checkbox" id="sup-ja-tomado" name="jaTomado" checked>
            <span>Marcar como tomado em ${esc(rotuloData(dia, hoje).toLowerCase())}</span>
          </label>
        ` : ''}
        <p class="aviso erro" id="sup-erro" hidden></p>
        <div class="acoes" style="margin-bottom:0">
          <button class="btn btn-primario" type="submit">${base ? 'Salvar alterações' : '+ Adicionar suplemento'}</button>
          ${base ? '<button type="button" class="btn" id="sup-cancelar">Cancelar</button>' : ''}
        </div>
      </form>
    `;

    ligar(el, opts);
  }

  function ligar(el, opts) {
    const hoje = diaDe();
    const irDia = d => { dia = d > hoje ? hoje : d; montar(el, { ...opts, dia }); };

    $('#sup-ant', el)?.addEventListener('click', () => irDia(somaDias(dia, -1)));
    $('#sup-prox', el)?.addEventListener('click', () => irDia(somaDias(dia, 1)));
    $('#sup-hoje', el)?.addEventListener('click', () => irDia(hoje));
    $('#sup-data', el)?.addEventListener('change', ev => ev.target.value && irDia(ev.target.value));

    $$('[data-sup-toggle]', el).forEach(b => b.addEventListener('click', () => {
      const id = b.dataset.supToggle;
      const item = lista().find(s => s.id === id);
      if (!item) return;
      const jaTomado = !!tomadosNoDia(dia)[id];
      definirTomado(dia, id, !jaTomado, item.dose);
      toast(!jaTomado ? `✅ ${item.nome} marcado como tomado` : `${item.nome} desmarcado`);
      montar(el, opts);
    }));

    $$('[data-sup-editar]', el).forEach(b => b.addEventListener('click', () => {
      editId = b.dataset.supEditar;
      montar(el, opts);
      $('#sup-nome', el)?.focus();
    }));

    $$('[data-sup-apagar]', el).forEach(b => b.addEventListener('click', () => {
      const id = b.dataset.supApagar;
      const itens = lista();
      const item = itens.find(s => s.id === id);
      if (!item || !confirm(`Remover "${item.nome}" dos seus suplementos?`)) return;
      salvarLista(itens.filter(s => s.id !== id));
      if (editId === id) editId = null;
      toast('Suplemento removido');
      montar(el, opts);
    }));

    $$('[data-sup-sug]', el).forEach(b => b.addEventListener('click', () => {
      $('#sup-nome', el).value = b.dataset.supSug || '';
      $('#sup-dose', el).value = b.dataset.dose || '';
      $('#sup-horario', el).value = b.dataset.hor || 'manha';
      const e = $('#sup-erro', el);
      if (e) e.hidden = true;
      $('#sup-dose', el).focus();
    }));

    $('#sup-cancelar', el)?.addEventListener('click', () => {
      editId = null;
      montar(el, opts);
    });

    $('#sup-form', el)?.addEventListener('submit', ev => {
      ev.preventDefault();
      const nome = ($('#sup-nome', el)?.value || '').trim();
      const dose = ($('#sup-dose', el)?.value || '').trim();
      const horario = HORARIOS[$('#sup-horario', el)?.value] ? $('#sup-horario', el).value : 'livre';
      const obs = ($('#sup-obs', el)?.value || '').trim();
      const erroEl = $('#sup-erro', el);

      if (nome.length < 2) {
        if (erroEl) {
          erroEl.hidden = false;
          erroEl.textContent = '⚠️ Informe o nome do suplemento (pelo menos 2 caracteres).';
        }
        $('#sup-nome', el)?.focus();
        return;
      }

      const itens = lista();
      const agora = Date.now();
      if (editId) {
        const idx = itens.findIndex(s => s.id === editId);
        if (idx >= 0) {
          itens[idx] = { ...itens[idx], nome, dose, horario, obs, atualizadoEm: agora };
          salvarLista(itens);
          toast('Suplemento atualizado');
        }
        editId = null;
      } else {
        const id = 'sup-' + agora.toString(36) + Math.random().toString(36).slice(2, 6);
        itens.push({ id, nome, dose, horario, obs, criadoEm: agora, atualizadoEm: agora });
        salvarLista(itens);
        if ($('#sup-ja-tomado', el)?.checked) definirTomado(dia, id, true, dose);
        toast(`${nome} adicionado aos suplementos`);
      }

      montar(el, opts);
    });
  }

  window.SUPLEMENTOS = { lista, tomadosNoDia, definirTomado, montar };
})();
