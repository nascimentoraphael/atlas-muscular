// Medidas corporais (opcionais) do Atlas Muscular: peso, altura, IMC, circunferências e evolução.
(function () {
  const AM = () => window.AM;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ler = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const gravar = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  const fmtN = (n, d = 1) => (+n).toLocaleString('pt-BR', { maximumFractionDigits: d });
  const fmtData = (ts, ano = true) => new Date(ts).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', ...(ano ? { year: 'numeric' } : {}) });
  const num = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(n) && n > 0 ? n : null; };

  // Campos: [chave, nome, unidade, mínimo, máximo]
  const CAMPOS = [
    ['peso', 'Peso', 'kg', 20, 400], ['altura', 'Altura', 'cm', 90, 250], ['gordura', 'Gordura corporal', '%', 2, 70],
    ['cintura', 'Cintura', 'cm', 30, 250], ['quadril', 'Quadril', 'cm', 40, 250], ['peito', 'Peito / busto', 'cm', 40, 250],
    ['abdomen', 'Abdômen (umbigo)', 'cm', 30, 250], ['braco', 'Braço (relaxado)', 'cm', 10, 80], ['coxa', 'Coxa', 'cm', 20, 120],
    ['panturrilha', 'Panturrilha', 'cm', 15, 80], ['pescoco', 'Pescoço', 'cm', 20, 70],
  ];
  const NOME = Object.fromEntries(CAMPOS.map(([k, n, u]) => [k, { n, u }]));

  const medidas = () => ler('am.medidas', []).slice().sort((a, b) => a.data - b.data);
  const perfil = () => ler('am.perfil', {});
  const sexo = () => perfil().sexo || (AM().estado.modelo === 'f' ? 'f' : 'm');

  // Valor mais recente de cada campo (as medições podem ser parciais)
  function atuais(lista = medidas()) {
    const r = {};
    for (const m of lista) for (const [k] of CAMPOS) if (m[k] != null) r[k] = { valor: m[k], data: m.data };
    return r;
  }
  const imcDe = (peso, alturaCm) => peso && alturaCm ? peso / (alturaCm / 100) ** 2 : null;
  function classeIMC(v) {
    if (v < 18.5) return ['Abaixo do peso', 'atencao'];
    if (v < 25) return ['Peso adequado', 'ok'];
    if (v < 30) return ['Sobrepeso', 'atencao'];
    if (v < 35) return ['Obesidade grau I', 'alerta'];
    if (v < 40) return ['Obesidade grau II', 'alerta'];
    return ['Obesidade grau III', 'alerta'];
  }
  // Relação cintura/quadril (OMS): risco aumentado acima de 0,90 (homens) ou 0,85 (mulheres)
  const classeRCQ = (v, s) => v > (s === 'f' ? 0.85 : 0.90) ? ['Risco aumentado', 'alerta'] : ['Adequada', 'ok'];
  // Relação cintura/altura: acima de 0,5 indica acúmulo de gordura abdominal
  const classeRCA = v => v >= 0.6 ? ['Risco alto', 'alerta'] : v >= 0.5 ? ['Atenção', 'atencao'] : ['Adequada', 'ok'];

  // Resumo enviado à IA (só o que a pessoa preencheu)
  function resumo() {
    const a = atuais();
    if (!Object.keys(a).length) return null;
    const r = { sexo: sexo() };
    for (const [k] of CAMPOS) if (a[k]) r[k] = a[k].valor;
    const imc = imcDe(a.peso?.valor, a.altura?.valor);
    if (imc) r.imc = Math.round(imc * 10) / 10;
    if (a.cintura && a.quadril) r.rcq = Math.round(a.cintura.valor / a.quadril.valor * 100) / 100;
    // Variação de peso nos últimos ~90 dias
    const pesos = medidas().filter(m => m.peso != null && m.data >= Date.now() - 90 * 864e5);
    if (pesos.length >= 2) r.variacaoPeso90d = Math.round((pesos.at(-1).peso - pesos[0].peso) * 10) / 10;
    return r;
  }

  const tile = (rotulo, valor, sub = '', cls = '') => `<div class="tile ${cls}"><span>${rotulo}</span><b>${valor}</b>${sub ? `<small>${sub}</small>` : ''}</div>`;
  const delta = (k, lista) => {
    const v = lista.filter(m => m[k] != null);
    if (v.length < 2) return '';
    const d = v.at(-1)[k] - v[0][k];
    if (Math.abs(d) < 0.05) return 'sem variação desde o início';
    return `${d > 0 ? '+' : '−'}${fmtN(Math.abs(d))} ${NOME[k].u} desde ${fmtData(v[0].data, false)}`;
  };

  let metrica = 'peso', editando = null;

  function pagina() {
    const lista = medidas(), a = atuais(lista), s = sexo();
    const imc = imcDe(a.peso?.valor, a.altura?.valor);
    const rcq = a.cintura && a.quadril ? a.cintura.valor / a.quadril.valor : null;
    const rca = a.cintura && a.altura ? a.cintura.valor / a.altura.valor : null;
    const comDados = CAMPOS.filter(([k]) => lista.filter(m => m[k] != null).length >= 1).map(([k]) => k);
    if (!comDados.includes(metrica)) metrica = comDados.includes('peso') ? 'peso' : comDados[0] || 'peso';
    const base = editando ? lista.find(m => m.id === editando) : null;
    const hoje = new Date(); hoje.setMinutes(hoje.getMinutes() - hoje.getTimezoneOffset());
    const dataForm = base ? new Date(base.data - new Date(base.data).getTimezoneOffset() * 60000).toISOString().slice(0, 10) : hoje.toISOString().slice(0, 10);

    const indicadores = [
      a.peso && tile('Peso', fmtN(a.peso.valor) + ' kg', delta('peso', lista)),
      imc && (([t, c]) => tile('IMC', fmtN(imc), t, 'tile-' + c))(classeIMC(imc)),
      rcq && (([t, c]) => tile('Cintura / quadril', fmtN(rcq, 2), t, 'tile-' + c))(classeRCQ(rcq, s)),
      rca && (([t, c]) => tile('Cintura / altura', fmtN(rca, 2), t, 'tile-' + c))(classeRCA(rca)),
      a.gordura && tile('Gordura corporal', fmtN(a.gordura.valor) + ' %', delta('gordura', lista)),
      a.cintura && tile('Cintura', fmtN(a.cintura.valor) + ' cm', delta('cintura', lista)),
    ].filter(Boolean);

    AM().app.innerHTML = `
      <div class="cabecalho"><h1>Medidas corporais</h1><span class="contagem">${lista.length ? `${lista.length} ${lista.length === 1 ? 'medição' : 'medições'}` : 'opcional'}</span></div>
      <p class="muted med-intro">Tudo aqui é opcional: preencha só o que quiser. As medidas ajudam a acompanhar sua evolução e, se você permitir, a IA usa os valores mais recentes para adaptar os treinos.</p>
      ${indicadores.length ? `<div class="tiles">${indicadores.join('')}</div>` : ''}
      <div class="prog-grade">
        <form class="cartao med-form" id="med-form" novalidate>
          <h3>${base ? 'Editar medição' : 'Nova medição'}</h3>
          <div class="med-campos">
            <label class="med-campo med-data"><span>Data</span><input type="date" name="data" class="campo-txt" value="${dataForm}" max="${hoje.toISOString().slice(0, 10)}" required></label>
            ${CAMPOS.map(([k, n, u, min, max]) => `<label class="med-campo"><span>${n} <small>${u}</small></span>
              <input name="${k}" class="campo-txt" inputmode="decimal" autocomplete="off" data-min="${min}" data-max="${max}"
                placeholder="${k === 'altura' && !base && a.altura ? fmtN(a.altura.valor) : '—'}" value="${base?.[k] != null ? fmtN(base[k]) : (k === 'altura' && !base && a.altura ? fmtN(a.altura.valor) : '')}"></label>`).join('')}
          </div>
          <div class="med-sexo"><span class="rotulo">Referência para os índices</span>
            <div class="segmentado seg-peq" id="med-sexo">
              <button type="button" data-sexo="m" class="${s === 'm' ? 'ativo' : ''}">Masculino</button>
              <button type="button" data-sexo="f" class="${s === 'f' ? 'ativo' : ''}">Feminino</button></div></div>
          <p class="aviso erro" id="med-erro" hidden></p>
          <div class="acoes" style="margin-bottom:0">
            <button class="btn btn-primario">${base ? 'Salvar alterações' : '+ Registrar'}</button>
            ${base ? '<button type="button" class="btn" id="med-cancelar">Cancelar</button>' : ''}
          </div>
          <details class="med-dicas"><summary class="muted">Como medir</summary>
            <ul class="muted">
              <li>Meça de manhã, em jejum e sempre nas mesmas condições.</li>
              <li><b>Cintura:</b> na parte mais estreita do tronco, entre a última costela e o umbigo, ao fim de uma expiração normal.</li>
              <li><b>Quadril:</b> na parte mais larga dos glúteos, com os pés juntos.</li>
              <li><b>Braço e coxa:</b> no ponto mais largo, com o músculo relaxado, sempre do mesmo lado.</li>
              <li>A fita deve ficar firme, sem apertar a pele.</li>
            </ul></details>
        </form>
        <div class="cartao">
          <h3>Evolução</h3>
          ${comDados.length ? `<div class="segmentado seg-peq med-metricas">${comDados.map(k => `<button data-met="${k}" class="${metrica === k ? 'ativo' : ''}">${NOME[k].n}</button>`).join('')}</div>
            <div id="g-medida" class="g-wrap"></div>` : '<p class="muted">O gráfico aparece depois da primeira medição.</p>'}
          ${imc ? `<p class="muted med-nota">O IMC não diferencia músculo de gordura: quem tem muita massa muscular pode ter IMC alto e estar saudável. Use junto com a cintura e a evolução ao longo do tempo.</p>` : ''}
        </div>
      </div>
      ${lista.length ? `<div class="cartao"><h3>Histórico</h3><div class="tabela-rolagem"><table class="series-tab med-tab">
        <thead><tr><th>Data</th>${CAMPOS.filter(([k]) => comDados.includes(k)).map(([k, n, u]) => `<th>${n} <small>${u}</small></th>`).join('')}<th>IMC</th><th></th></tr></thead>
        <tbody>${lista.slice().reverse().map(m => {
          const alt = m.altura ?? atuais(lista.filter(x => x.data <= m.data)).altura?.valor;
          const i = imcDe(m.peso, alt);
          return `<tr><td>${new Date(m.data).toLocaleDateString("pt-BR")}</td>${CAMPOS.filter(([k]) => comDados.includes(k)).map(([k]) => `<td>${m[k] != null ? fmtN(m[k]) : '<span class="muted">—</span>'}</td>`).join('')}
            <td>${i ? fmtN(i) : '<span class="muted">—</span>'}</td>
            <td class="med-acoes"><button class="btn-icone" data-editar="${m.id}" title="Editar">✏️</button><button class="btn-icone" data-apagar="${m.id}" title="Apagar">🗑️</button></td></tr>`;
        }).join('')}</tbody></table></div></div>` : ''}
      <p class="muted ia-nota">Os índices são referências gerais de saúde (OMS) e não substituem a avaliação de um profissional.</p>`;
    ligar(lista);
  }

  function ligar(lista) {
    const form = $('#med-form'), erroEl = $('#med-erro');
    $$('[data-sexo]').forEach(b => b.addEventListener('click', () => { gravar('am.perfil', { ...perfil(), sexo: b.dataset.sexo }); pagina(); }));
    $('#med-cancelar')?.addEventListener('click', () => { editando = null; pagina(); });
    form.addEventListener('submit', ev => {
      ev.preventDefault();
      const f = new FormData(form), reg = { id: editando || Date.now().toString(36) + Math.random().toString(36).slice(2, 6) };
      const d = f.get('data');
      reg.data = d ? new Date(d + 'T12:00:00').getTime() : Date.now();
      const erros = [];
      for (const [k, n, u, min, max] of CAMPOS) {
        const bruto = String(f.get(k) || '').trim();
        if (!bruto) continue;
        const v = num(bruto);
        if (v == null || v < min || v > max) { erros.push(`${n}: use um valor entre ${min} e ${max} ${u}`); continue; }
        reg[k] = Math.round(v * 10) / 10;
      }
      if (erros.length) { erroEl.hidden = false; erroEl.innerHTML = '⚠️ ' + erros.map(esc).join('<br>'); return; }
      if (!CAMPOS.some(([k]) => reg[k] != null)) { erroEl.hidden = false; erroEl.textContent = '⚠️ Preencha pelo menos uma medida.'; return; }
      // Altura repetida da última medição não conta sozinha como medição nova
      if (!editando && CAMPOS.every(([k]) => k === 'altura' || reg[k] == null) && reg.altura === atuais(lista).altura?.valor) {
        erroEl.hidden = false; erroEl.textContent = '⚠️ Preencha pelo menos uma medida além da altura.'; return;
      }
      const todas = ler('am.medidas', []).filter(m => m.id !== reg.id);
      gravar('am.medidas', [...todas, reg]);
      AM().toast(editando ? 'Medição atualizada' : 'Medição registrada');
      editando = null; pagina();
    });
    $$('[data-editar]').forEach(b => b.addEventListener('click', () => { editando = b.dataset.editar; pagina(); scrollTo({ top: 0, behavior: 'smooth' }); }));
    $$('[data-apagar]').forEach(b => b.addEventListener('click', () => {
      if (!confirm('Apagar esta medição?')) return;
      gravar('am.medidas', ler('am.medidas', []).filter(m => m.id !== b.dataset.apagar));
      if (editando === b.dataset.apagar) editando = null;
      pagina();
    }));
    $$('[data-met]').forEach(b => b.addEventListener('click', () => { metrica = b.dataset.met; pagina(); }));
    const g = $('#g-medida');
    if (g) {
      const pts = lista.filter(m => m[metrica] != null);
      const { u, n } = NOME[metrica];
      window.EXTRA.graficoLinha(g, pts.map(m => ({ rotulo: fmtData(m.data, false), rotuloLongo: fmtData(m.data), valor: m[metrica] })),
        { nome: n, fmt: v => fmtN(v) + ' ' + u });
    }
  }

  window.EXTRA.rotas.medidas = pagina;
  window.MEDIDAS = { resumo, atuais, imcDe };
})();
