// Diário alimentar do Atlas Muscular: refeições por foto (IA estima calorias e macros), entrada manual e meta diária.
(function () {
  const AM = () => window.AM;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ler = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const gravar = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  const fmtN = (v, d = 0) => (+v || 0).toLocaleString('pt-BR', { maximumFractionDigits: d });
  const num = v => { const x = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(x) && x >= 0 ? x : 0; };
  const r1 = v => Math.round(v * 10) / 10;

  const TIPOS = { cafe: ['☕', 'Café da manhã'], almoco: ['🍛', 'Almoço'], lanche: ['🥪', 'Lanche'], jantar: ['🍽️', 'Jantar'] };
  const MACROS = [['proteina', 'Proteína', '#3b82f6'], ['carboidrato', 'Carboidrato', '#f59e0b'], ['gordura', 'Gordura', '#a855f7']];
  const ATIVIDADE = {
    sedentario: [1.2, 'Sedentário', 'pouco ou nenhum exercício'], leve: [1.375, 'Leve', 'treino 1–3x por semana'],
    moderado: [1.55, 'Moderado', 'treino 3–5x por semana'], intenso: [1.725, 'Intenso', 'treino 6–7x por semana'],
    atleta: [1.9, 'Muito intenso', 'treino 2x por dia ou trabalho físico'],
  };
  const OBJETIVO = { perder: ['Perder gordura', -0.2, 2.0], manter: ['Manter o peso', 0, 1.6], ganhar: ['Ganhar massa', 0.1, 1.8] };

  // ---------- Dados ----------
  const diaDe = (d = new Date()) => { const x = new Date(d); x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 10); };
  const somaDias = (dia, n) => { const d = new Date(dia + 'T12:00:00'); d.setDate(d.getDate() + n); return diaDe(d); };
  const diario = () => ler('am.diario', []);
  const doDia = dia => diario().filter(r => r.dia === dia).sort((a, b) => a.criado - b.criado);
  const config = () => ({ objetivo: 'manter', atividade: 'moderado', ...ler('am.dieta', {}) });
  const fotos = () => ler('am.diarioFotos', {}); // miniaturas: só neste aparelho, fora da sincronização
  const total = itens => itens.reduce((t, i) => ({ kcal: t.kcal + num(i.kcal), proteina: t.proteina + num(i.proteina), carboidrato: t.carboidrato + num(i.carboidrato), gordura: t.gordura + num(i.gordura) }), { kcal: 0, proteina: 0, carboidrato: 0, gordura: 0 });
  const totalDia = dia => total(doDia(dia).flatMap(r => r.itens));
  const tipoPadrao = () => { const h = new Date().getHours() + new Date().getMinutes() / 60; return h < 10.5 ? 'cafe' : h < 15 ? 'almoco' : h < 18.5 ? 'lanche' : 'jantar'; };

  function corpo() {
    const c = config(), a = window.MEDIDAS?.atuais() || {};
    const sexo = ler('am.perfil', {}).sexo || (AM().estado.modelo === 'f' ? 'f' : 'm');
    // Peso/altura digitados na meta valem até haver uma medida mais recente na página Medidas
    const recente = k => num(c[k]) && (!a[k] || (c.atualizadoEm || 0) > a[k].data) ? num(c[k]) : a[k]?.valor || num(c[k]) || 0;
    return { peso: recente('peso'), altura: recente('altura'), idade: num(c.idade), sexo };
  }
  // Meta diária: Mifflin-St Jeor × fator de atividade, ajustada ao objetivo. Ou valores definidos pela pessoa.
  function meta() {
    const c = config();
    if (c.manual?.kcal) return { ...c.manual, manual: true };
    const { peso, altura, idade, sexo } = corpo();
    if (!peso || !altura || !idade) return null;
    const tmb = 10 * peso + 6.25 * altura - 5 * idade + (sexo === 'f' ? -161 : 5);
    const [, ajuste, protKg] = OBJETIVO[c.objetivo] || OBJETIVO.manter;
    const gasto = tmb * (ATIVIDADE[c.atividade] || ATIVIDADE.moderado)[0];
    const kcal = Math.round(Math.max(sexo === 'f' ? 1200 : 1500, gasto * (1 + ajuste)) / 10) * 10;
    const proteina = Math.round(peso * protKg);
    const gordura = Math.round(Math.max(peso * 0.8, kcal * 0.25 / 9));
    const carboidrato = Math.max(50, Math.round((kcal - proteina * 4 - gordura * 9) / 4));
    return { kcal, proteina, carboidrato, gordura, tmb: Math.round(tmb), gasto: Math.round(gasto) };
  }

  // ---------- Imagens ----------
  function carregarImagem(arquivo) {
    return new Promise((ok, falha) => {
      const url = URL.createObjectURL(arquivo), img = new Image();
      img.onload = () => { ok(img); setTimeout(() => URL.revokeObjectURL(url), 0); };
      img.onerror = () => { URL.revokeObjectURL(url); falha(new Error('Não consegui abrir essa imagem.')); };
      img.src = url;
    });
  }
  // Foto para a IA: lado maior até 1280 px, JPEG (~150–250 KB)
  function paraIA(img) {
    const L = 1280, f = Math.min(1, L / Math.max(img.naturalWidth, img.naturalHeight));
    const c = Object.assign(document.createElement('canvas'), { width: Math.round(img.naturalWidth * f), height: Math.round(img.naturalHeight * f) });
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.82);
  }
  // Miniatura quadrada de 160 px (~6 KB) para o diário
  function miniatura(img) {
    const L = 160, lado = Math.min(img.naturalWidth, img.naturalHeight);
    const c = Object.assign(document.createElement('canvas'), { width: L, height: L });
    c.getContext('2d').drawImage(img, (img.naturalWidth - lado) / 2, (img.naturalHeight - lado) / 2, lado, lado, 0, 0, L, L);
    return c.toDataURL('image/jpeg', 0.7);
  }
  function guardarFoto(id, dataUrl) {
    const f = fotos(); f[id] = dataUrl;
    const ids = new Set(diario().map(r => r.id));
    const manter = Object.entries(f).filter(([k]) => ids.has(k) || k === id).slice(-60); // até 60 miniaturas
    try { gravar('am.diarioFotos', Object.fromEntries(manter)); } catch { /* armazenamento cheio: segue sem miniatura */ }
  }

  // ---------- Estado da página ----------
  let dia = diaDe(), rascunho = null, carregando = false, erro = '', entrada = { tipo: tipoPadrao(), texto: '', imagem: null, mini: null }, editandoMeta = false;

  const novoItem = () => ({ nome: '', porcao: '', gramas: 0, kcal: 0, proteina: 0, carboidrato: 0, gordura: 0 });

  function pagina() {
    const m = meta(), t = totalDia(dia), refeicoes = doDia(dia), hoje = diaDe();
    const rotuloDia = dia === hoje ? 'Hoje' : dia === somaDias(hoje, -1) ? 'Ontem'
      : new Date(dia + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: 'short' });
    AM().app.innerHTML = `
      <div class="cabecalho dieta-cab"><h1>Diário alimentar</h1>
        <div class="dieta-dia">
          <button class="btn-icone" id="d-ant" title="Dia anterior">‹</button>
          <label class="dieta-dia-rot"><b>${esc(rotuloDia)}</b><input type="date" id="d-data" value="${dia}" max="${hoje}"></label>
          <button class="btn-icone" id="d-prox" title="Próximo dia" ${dia >= hoje ? 'disabled' : ''}>›</button>
          ${dia !== hoje ? '<button class="btn btn-peq" id="d-hoje">Hoje</button>' : ''}
        </div></div>
      ${resumoHTML(t, m)}
      <div class="prog-grade dieta-grade">
        <section class="cartao dieta-add">${rascunho ? revisaoHTML() : entradaHTML()}</section>
        <section class="cartao dieta-lista"><h3>Refeições ${refeicoes.length ? `<small class="muted">· ${refeicoes.length}</small>` : ''}</h3>
          ${refeicoes.length ? Object.keys(TIPOS).map(k => grupoHTML(k, refeicoes.filter(r => r.tipo === k))).join('')
            : '<p class="muted">Nenhuma refeição registrada neste dia. Tire uma foto do prato ou adicione manualmente.</p>'}
        </section>
      </div>
      <div class="prog-grade dieta-grade">
        <section class="cartao">${metaHTML(m)}</section>
        <section class="cartao"><h3>Últimos 7 dias</h3>${semanaHTML(m)}</section>
      </div>
      <p class="muted ia-nota">As estimativas por foto são aproximadas (costumam variar ±20–30%, principalmente por óleo, molhos e tamanho real da porção). Ajuste as porções quando souber. Para metas e dietas específicas, consulte um nutricionista.</p>`;
    ligar();
  }

  // ---------- Resumo do dia ----------
  function resumoHTML(t, m) {
    const pct = m ? Math.min(1, t.kcal / m.kcal) : 0, R = 52, C = 2 * Math.PI * R;
    const resta = m ? m.kcal - t.kcal : 0;
    return `<section class="cartao dieta-resumo">
      <div class="dieta-anel ${m && t.kcal > m.kcal * 1.05 ? 'acima' : ''}">
        <svg viewBox="0 0 120 120" aria-hidden="true"><circle class="anel-fundo" cx="60" cy="60" r="${R}"/>
          <circle class="anel-valor" cx="60" cy="60" r="${R}" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - pct)}"/></svg>
        <div><b>${fmtN(t.kcal)}</b><small>${m ? `de ${fmtN(m.kcal)} kcal` : 'kcal'}</small></div>
      </div>
      <div class="dieta-macros">
        <p class="dieta-resta">${!m ? '<a href="#" data-ir-meta>Defina sua meta diária</a> para acompanhar o quanto falta.'
          : resta >= 0 ? `Faltam <b>${fmtN(resta)} kcal</b> para a meta de hoje.` : `<b>${fmtN(-resta)} kcal</b> acima da meta de hoje.`}</p>
        ${MACROS.map(([k, nome, cor]) => {
          const alvo = m?.[k] || 0, v = t[k];
          return `<div class="macro"><div class="macro-top"><span><i style="background:${cor}"></i>${nome}</span>
            <b>${fmtN(v)}${alvo ? ` <small class="muted">/ ${fmtN(alvo)} g</small>` : ' g'}</b></div>
            <div class="macro-barra"><span style="width:${alvo ? Math.min(100, v / alvo * 100) : 0}%;background:${cor}"></span></div></div>`;
        }).join('')}
      </div></section>`;
  }

  // ---------- Entrada (foto / texto / manual) ----------
  function entradaHTML() {
    const logado = !!window.SYNC?.usuario;
    const recentes = [...new Map(diario().slice().sort((a, b) => b.criado - a.criado).map(r => [r.titulo, r])).values()].slice(0, 6);
    return `<h3>Adicionar refeição</h3>
      <div class="segmentado seg-peq dieta-tipos">${Object.entries(TIPOS).map(([k, [ic, n]]) => `<button data-tipo="${k}" class="${entrada.tipo === k ? 'ativo' : ''}">${ic} ${n}</button>`).join('')}</div>
      <label class="dieta-foto ${entrada.imagem ? 'com-foto' : ''}" for="d-arquivo">
        ${entrada.imagem ? `<img src="${entrada.imagem}" alt="Foto da refeição">` : `<span class="dieta-foto-ic">📷</span><b>Tirar ou escolher foto do prato</b><small class="muted">A IA identifica os alimentos e estima calorias e macros</small>`}
      </label>
      <input type="file" id="d-arquivo" accept="image/*" hidden>
      ${entrada.imagem ? '<button class="btn btn-peq dieta-trocar" id="d-trocar">Trocar foto</button>' : ''}
      <label class="rotulo" for="d-texto">${entrada.imagem ? 'Detalhes que ajudam (opcional)' : 'Ou descreva o que comeu'}</label>
      <textarea id="d-texto" class="campo-txt" rows="2" maxlength="600" placeholder="${entrada.imagem ? 'Ex.: frito no azeite, o copo é de suco de laranja sem açúcar' : 'Ex.: 2 ovos mexidos, 1 pão francês com manteiga e café com leite'}">${esc(entrada.texto)}</textarea>
      ${!window.SYNC?.configurado ? '<p class="aviso">A análise com IA precisa das contas ativadas neste site. Você ainda pode adicionar manualmente.</p>'
        : !logado ? '<p class="aviso">Para analisar com IA, <a href="#/conta">entre na sua conta</a>. Você ainda pode adicionar manualmente.</p>' : ''}
      <div class="acoes" style="margin-bottom:0">
        <button class="btn btn-primario" id="d-analisar" ${carregando || !logado || (!entrada.imagem && entrada.texto.trim().length < 3) ? 'disabled' : ''}>
          ${carregando ? '<span class="giro"></span> Analisando…' : '✨ Estimar com IA'}</button>
        <button class="btn" id="d-manual">✏️ Adicionar manualmente</button>
      </div>
      ${erro ? `<p class="aviso erro">⚠️ ${esc(erro)}</p>` : ''}
      ${recentes.length ? `<div class="dieta-recentes"><span class="rotulo">Repetir uma refeição recente</span>
        <div>${recentes.map(r => `<button class="chip" data-repetir="${r.id}" title="${fmtN(total(r.itens).kcal)} kcal">${TIPOS[r.tipo]?.[0] || ''} ${esc(r.titulo)}</button>`).join('')}</div></div>` : ''}`;
  }

  // ---------- Revisão antes de salvar ----------
  const ROT = { gramas: 'Gramas', kcal: 'kcal', proteina: 'Prot. g', carboidrato: 'Carb. g', gordura: 'Gord. g' };
  const CONF = { alta: ['Confiança alta', 'ok'], media: ['Confiança média', 'atencao'], baixa: ['Confiança baixa', 'alerta'] };
  function revisaoHTML() {
    const r = rascunho, t = total(r.itens);
    return `<h3>${r.editId ? 'Editar refeição' : r.origem === 'manual' ? 'Nova refeição' : 'Confira a estimativa'}</h3>
      <div class="dieta-rev-topo">
        ${r.mini ? `<img class="dieta-rev-foto" src="${r.mini}" alt="">` : ''}
        <div>
          <input id="r-titulo" class="campo-txt" maxlength="80" placeholder="Nome da refeição" value="${esc(r.titulo)}">
          <div class="segmentado seg-peq dieta-tipos">${Object.entries(TIPOS).map(([k, [ic, n]]) => `<button data-rtipo="${k}" class="${r.tipo === k ? 'ativo' : ''}">${ic} ${n}</button>`).join('')}</div>
          ${r.confianca ? `<span class="dieta-conf conf-${CONF[r.confianca]?.[1]}">${CONF[r.confianca]?.[0]}</span>` : ''}
        </div>
      </div>
      ${r.observacoes ? `<p class="muted dieta-obs">💡 ${esc(r.observacoes)}</p>` : ''}
      <div class="tabela-rolagem"><table class="dieta-itens">
        <thead><tr><th>Alimento</th><th>g</th><th>kcal</th><th>P</th><th>C</th><th>G</th><th></th></tr></thead>
        <tbody>${r.itens.map((it, i) => `<tr data-i="${i}">
          <td><input class="campo-txt" data-c="nome" value="${esc(it.nome)}" placeholder="Alimento" maxlength="80">${it.porcao ? `<small class="muted">${esc(it.porcao)}</small>` : ''}</td>
          ${['gramas', 'kcal', 'proteina', 'carboidrato', 'gordura'].map(c => `<td data-l="${ROT[c]}"><input class="campo-txt num" data-c="${c}" inputmode="decimal" value="${it[c] ? fmtN(it[c], 1) : ''}" placeholder="0"></td>`).join('')}
          <td><button class="btn-icone" data-rem="${i}" title="Remover">✕</button></td></tr>`).join('')}</tbody>
        <tfoot><tr><td><button class="btn btn-peq" id="r-mais">+ Alimento</button></td><td></td>
          <td id="t-kcal" data-l="kcal"><b>${fmtN(t.kcal)}</b></td><td id="t-proteina" data-l="Prot.">${fmtN(t.proteina)}</td><td id="t-carboidrato" data-l="Carb.">${fmtN(t.carboidrato)}</td><td id="t-gordura" data-l="Gord.">${fmtN(t.gordura)}</td><td></td></tr></tfoot>
      </table></div>
      <p class="muted dieta-dica">Mude os gramas e as calorias e macros se ajustam na mesma proporção. P = proteína, C = carboidrato, G = gordura (em gramas).</p>
      ${r.imagem || r.texto ? `<details class="dieta-corrigir"><summary>A IA errou algum alimento?</summary>
        <textarea id="r-correcao" class="campo-txt" rows="2" maxlength="600" placeholder="Ex.: não é arroz, é purê de batata; o bife era maior, uns 200 g"></textarea>
        <button class="btn btn-peq" id="r-reanalisar" ${carregando ? 'disabled' : ''}>${carregando ? '<span class="giro"></span> Analisando…' : '✨ Analisar de novo'}</button></details>` : ''}
      <div class="acoes" style="margin-bottom:0">
        <button class="btn btn-primario" id="r-salvar">💾 Salvar no diário</button>
        <button class="btn" id="r-cancelar">Cancelar</button>
      </div>
      ${erro ? `<p class="aviso erro">⚠️ ${esc(erro)}</p>` : ''}`;
  }

  // ---------- Lista do dia ----------
  function grupoHTML(tipo, lista) {
    if (!lista.length) return '';
    const [ic, nome] = TIPOS[tipo], f = fotos();
    return `<div class="dieta-grupo"><h4>${ic} ${nome} <small class="muted">${fmtN(total(lista.flatMap(r => r.itens)).kcal)} kcal</small></h4>
      ${lista.map(r => { const t = total(r.itens); return `<div class="dieta-ref">
        ${f[r.id] ? `<img src="${f[r.id]}" alt="">` : `<span class="dieta-ref-ic">${r.origem === 'manual' ? '✏️' : '✨'}</span>`}
        <div class="dieta-ref-info"><b>${esc(r.titulo)}</b>
          <small class="muted">${esc(r.itens.map(i => i.nome).join(', '))}</small>
          <small>${fmtN(t.kcal)} kcal · P ${fmtN(t.proteina)} g · C ${fmtN(t.carboidrato)} g · G ${fmtN(t.gordura)} g</small></div>
        <div class="dieta-ref-acoes"><button class="btn-icone" data-editar="${r.id}" title="Editar">✏️</button><button class="btn-icone" data-apagar="${r.id}" title="Apagar">🗑️</button></div>
      </div>`; }).join('')}</div>`;
  }

  // ---------- Meta diária ----------
  function metaHTML(m) {
    const c = config(), b = corpo(), a = window.MEDIDAS?.atuais() || {};
    if (m && !editandoMeta) {
      return `<div class="dieta-meta-cab"><h3>Meta diária</h3><button class="btn btn-peq" id="m-editar">Ajustar</button></div>
        <div class="tiles dieta-tiles">
          <div class="tile"><span>Calorias</span><b>${fmtN(m.kcal)} kcal</b><small>${m.manual ? 'definida por você' : OBJETIVO[c.objetivo]?.[0]}</small></div>
          ${MACROS.map(([k, n]) => `<div class="tile"><span>${n}</span><b>${fmtN(m[k])} g</b><small>${fmtN(m[k] * (k === 'gordura' ? 9 : 4))} kcal</small></div>`).join('')}
        </div>
        ${m.manual ? '' : `<p class="muted dieta-dica">Gasto estimado: ${fmtN(m.gasto)} kcal/dia (metabolismo basal ${fmtN(m.tmb)} kcal × atividade ${esc(ATIVIDADE[c.atividade]?.[1].toLowerCase())}), com ${fmtN(b.peso, 1)} kg, ${fmtN(b.altura)} cm e ${fmtN(b.idade)} anos.</p>`}`;
    }
    const manual = c.manual || {};
    return `<h3>Meta diária</h3>
      <form id="m-form" class="dieta-meta-form" novalidate>
        <p class="muted dieta-dica">Calculamos sua meta pela fórmula de Mifflin-St Jeor, com base no seu corpo, na rotina de atividade e no objetivo.${a.peso ? ' Peso e altura vêm das suas <a href="#/medidas">medidas</a>.' : ''}</p>
        <div class="med-campos">
          <label class="med-campo"><span>Idade <small>anos</small></span><input name="idade" class="campo-txt" inputmode="numeric" value="${b.idade || ''}" placeholder="—"></label>
          <label class="med-campo"><span>Peso <small>kg</small></span><input name="peso" class="campo-txt" inputmode="decimal" value="${b.peso ? fmtN(b.peso, 1) : ''}" placeholder="—"></label>
          <label class="med-campo"><span>Altura <small>cm</small></span><input name="altura" class="campo-txt" inputmode="decimal" value="${b.altura ? fmtN(b.altura) : ''}" placeholder="—"></label>
        </div>
        <span class="rotulo">Sexo (referência do cálculo)</span>
        <div class="segmentado seg-peq" id="m-sexo">${[['m', 'Masculino'], ['f', 'Feminino']].map(([k, n]) => `<button type="button" data-msexo="${k}" class="${b.sexo === k ? 'ativo' : ''}">${n}</button>`).join('')}</div>
        <span class="rotulo">Objetivo</span>
        <div class="segmentado seg-peq">${Object.entries(OBJETIVO).map(([k, [n]]) => `<button type="button" data-mobj="${k}" class="${c.objetivo === k ? 'ativo' : ''}">${n}</button>`).join('')}</div>
        <label class="rotulo" for="m-ativ">Nível de atividade</label>
        <select id="m-ativ" name="atividade" class="campo-txt">${Object.entries(ATIVIDADE).map(([k, [, n, d]]) => `<option value="${k}" ${c.atividade === k ? 'selected' : ''}>${n} · ${d}</option>`).join('')}</select>
        <details class="dieta-manual" ${manual.kcal ? 'open' : ''}><summary>Prefiro definir minha meta manualmente <small class="muted">(ex.: passada pelo nutricionista)</small></summary>
          <div class="med-campos">
            <label class="med-campo"><span>Calorias <small>kcal</small></span><input name="m_kcal" class="campo-txt" inputmode="numeric" value="${manual.kcal || ''}" placeholder="—"></label>
            ${MACROS.map(([k, n]) => `<label class="med-campo"><span>${n} <small>g</small></span><input name="m_${k}" class="campo-txt" inputmode="numeric" value="${manual[k] || ''}" placeholder="auto"></label>`).join('')}
          </div><small class="muted">Deixe as calorias em branco para voltar ao cálculo automático.</small></details>
        <p class="aviso erro" id="m-erro" hidden></p>
        <div class="acoes" style="margin-bottom:0"><button class="btn btn-primario">Salvar meta</button>${m ? '<button type="button" class="btn" id="m-cancelar">Cancelar</button>' : ''}</div>
      </form>`;
  }

  // ---------- Semana ----------
  function semanaHTML(m) {
    const dias = Array.from({ length: 7 }, (_, i) => somaDias(dia, i - 6)).map(d => ({ d, kcal: totalDia(d).kcal }));
    const max = Math.max(m?.kcal * 1.25 || 0, ...dias.map(x => x.kcal), 1);
    const comDados = dias.filter(x => x.kcal > 0);
    const media = comDados.length ? comDados.reduce((s, x) => s + x.kcal, 0) / comDados.length : 0;
    return `<div class="dieta-semana" role="img" aria-label="Calorias dos últimos 7 dias">
        ${m ? `<div class="dieta-linha-meta" style="bottom:${22 + m.kcal / max * 130}px"><span>meta ${fmtN(m.kcal)}</span></div>` : ''}
        ${dias.map(x => `<button class="dieta-barra ${x.d === dia ? 'atual' : ''} ${m && x.kcal > m.kcal * 1.05 ? 'acima' : ''}" data-dia="${x.d}" title="${new Date(x.d + 'T12:00:00').toLocaleDateString('pt-BR')}: ${fmtN(x.kcal)} kcal">
          <span class="dieta-barra-v" style="height:${Math.max(3, x.kcal / max * 130)}px">${x.kcal ? `<em>${fmtN(x.kcal)}</em>` : ''}</span>
          <small>${new Date(x.d + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '')}</small></button>`).join('')}
      </div>
      <p class="muted dieta-dica">${comDados.length ? `Média de ${fmtN(media)} kcal nos ${comDados.length} ${comDados.length === 1 ? 'dia registrado' : 'dias registrados'}${m ? ` (${media > m.kcal ? '+' : '−'}${fmtN(Math.abs(media - m.kcal))} kcal da meta)` : ''}.` : 'Registre refeições para ver sua semana.'}</p>`;
  }

  // ---------- Ações ----------
  async function analisar(texto, imagem) {
    if (carregando) return;
    const sb = window.SYNC?.sb;
    if (!sb || !window.SYNC.usuario) { location.hash = '#/conta'; return; }
    carregando = true; erro = ''; pagina();
    try {
      const { data, error } = await sb.functions.invoke('analisar-refeicao', { body: { imagem, texto, tipo: TIPOS[rascunho?.tipo || entrada.tipo][1] } });
      if (error) {
        let msg = error.message;
        try { msg = (await error.context.json()).erro || msg; } catch { /* resposta sem JSON */ }
        throw new Error(msg);
      }
      if (!data?.refeicao) throw new Error(data?.erro || 'Resposta vazia da IA.');
      const ref = data.refeicao;
      rascunho = {
        editId: rascunho?.editId, tipo: rascunho?.tipo || entrada.tipo, mini: rascunho?.mini ?? entrada.mini,
        imagem, texto, origem: imagem ? 'foto' : 'texto',
        titulo: ref.titulo || 'Refeição', itens: ref.itens, confianca: ref.confianca, observacoes: ref.observacoes,
      };
      if (typeof data.restantes === 'number' && data.restantes <= 5) AM().toast(`Restam ${data.restantes} análises hoje`);
    } catch (e) {
      erro = /Failed to fetch|NetworkError/i.test(e.message) ? 'Sem conexão com o servidor. Verifique sua internet.' : e.message;
    } finally {
      carregando = false;
      if (location.hash.startsWith('#/dieta')) pagina();
    }
  }

  function salvarRascunho() {
    const r = rascunho;
    const itens = r.itens.filter(i => i.nome.trim() || num(i.kcal)).map(i => ({
      nome: i.nome.trim() || 'Alimento', porcao: i.porcao || '',
      gramas: r1(num(i.gramas)), kcal: Math.round(num(i.kcal)), proteina: r1(num(i.proteina)), carboidrato: r1(num(i.carboidrato)), gordura: r1(num(i.gordura)),
    }));
    if (!itens.length) { erro = 'Adicione pelo menos um alimento com calorias.'; return pagina(); }
    const todas = diario(), antiga = r.editId && todas.find(x => x.id === r.editId);
    const reg = {
      id: antiga?.id || Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      dia: antiga?.dia || dia, criado: antiga?.criado || (dia === diaDe() ? Date.now() : new Date(dia + 'T12:00:00').getTime()),
      tipo: r.tipo, titulo: r.titulo.trim() || itens.map(i => i.nome).slice(0, 2).join(' e '), itens,
      origem: r.origem, ...(r.confianca ? { confianca: r.confianca } : {}),
    };
    gravar('am.diario', [...todas.filter(x => x.id !== reg.id), reg]);
    if (r.mini && !antiga) guardarFoto(reg.id, r.mini);
    AM().toast(antiga ? 'Refeição atualizada' : `${TIPOS[reg.tipo][1]} salvo · ${fmtN(total(itens).kcal)} kcal`);
    rascunho = null; erro = ''; entrada = { tipo: tipoPadrao(), texto: '', imagem: null, mini: null };
    pagina();
  }

  function ligar() {
    const irDia = d => { dia = d > diaDe() ? diaDe() : d; pagina(); };
    $('#d-ant').addEventListener('click', () => irDia(somaDias(dia, -1)));
    $('#d-prox').addEventListener('click', () => irDia(somaDias(dia, 1)));
    $('#d-hoje')?.addEventListener('click', () => irDia(diaDe()));
    $('#d-data').addEventListener('change', ev => ev.target.value && irDia(ev.target.value));
    $$('[data-dia]').forEach(b => b.addEventListener('click', () => irDia(b.dataset.dia)));
    $('[data-ir-meta]')?.addEventListener('click', ev => { ev.preventDefault(); editandoMeta = true; pagina(); $('#m-form')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); });

    // Lista
    $$('[data-apagar]').forEach(b => b.addEventListener('click', () => {
      if (!confirm('Apagar esta refeição?')) return;
      gravar('am.diario', diario().filter(r => r.id !== b.dataset.apagar));
      pagina();
    }));
    $$('[data-editar]').forEach(b => b.addEventListener('click', () => {
      const r = diario().find(x => x.id === b.dataset.editar);
      if (!r) return;
      rascunho = { ...r, editId: r.id, itens: r.itens.map(i => ({ ...i })), mini: fotos()[r.id] || null, observacoes: '', confianca: null };
      erro = ''; pagina(); $('.dieta-add').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }));

    if (rascunho) ligarRevisao(); else ligarEntrada();
    ligarMeta();
  }

  function ligarEntrada() {
    const atualizarBotao = () => { const b = $('#d-analisar'); if (b && !carregando) b.disabled = !window.SYNC?.usuario || (!entrada.imagem && entrada.texto.trim().length < 3); };
    $$('[data-tipo]').forEach(b => b.addEventListener('click', () => { entrada.tipo = b.dataset.tipo; $$('[data-tipo]').forEach(x => x.classList.toggle('ativo', x === b)); }));
    $('#d-texto').addEventListener('input', ev => { entrada.texto = ev.target.value; atualizarBotao(); });
    $('#d-trocar')?.addEventListener('click', () => $('#d-arquivo').click());
    $('#d-arquivo').addEventListener('change', async ev => {
      const arq = ev.target.files?.[0];
      if (!arq) return;
      try {
        const img = await carregarImagem(arq);
        entrada.imagem = paraIA(img); entrada.mini = miniatura(img); erro = '';
      } catch (e) { erro = e.message; }
      pagina();
    });
    $('#d-analisar').addEventListener('click', () => { rascunho = null; analisar(entrada.texto.trim(), entrada.imagem); });
    $('#d-manual').addEventListener('click', () => {
      rascunho = { tipo: entrada.tipo, titulo: '', itens: [novoItem()], origem: 'manual', mini: entrada.mini };
      erro = ''; pagina(); $('[data-c="nome"]')?.focus();
    });
    $$('[data-repetir]').forEach(b => b.addEventListener('click', () => {
      const r = diario().find(x => x.id === b.dataset.repetir);
      if (!r) return;
      rascunho = { tipo: entrada.tipo, titulo: r.titulo, itens: r.itens.map(i => ({ ...i })), origem: r.origem, mini: fotos()[r.id] || null };
      erro = ''; pagina();
    }));
  }

  function ligarRevisao() {
    const r = rascunho;
    const atualizarTotais = () => {
      const t = total(r.itens);
      $('#t-kcal').innerHTML = `<b>${fmtN(t.kcal)}</b>`;
      for (const k of ['proteina', 'carboidrato', 'gordura']) $(`#t-${k}`).textContent = fmtN(t[k]);
    };
    $('#r-titulo').addEventListener('input', ev => { r.titulo = ev.target.value; });
    $$('[data-rtipo]').forEach(b => b.addEventListener('click', () => { r.tipo = b.dataset.rtipo; $$('[data-rtipo]').forEach(x => x.classList.toggle('ativo', x === b)); }));
    $$('.dieta-itens tbody tr').forEach(tr => {
      const it = r.itens[+tr.dataset.i];
      $$('input', tr).forEach(inp => inp.addEventListener('input', () => {
        const c = inp.dataset.c;
        if (c === 'nome') { it.nome = inp.value; return; }
        const novo = num(inp.value);
        // Mudou os gramas: calorias e macros acompanham na mesma proporção
        if (c === 'gramas' && it.gramas > 0 && novo > 0) {
          const f = novo / it.gramas;
          for (const k of ['kcal', 'proteina', 'carboidrato', 'gordura']) {
            it[k] = r1(num(it[k]) * f);
            $(`[data-c="${k}"]`, tr).value = it[k] ? fmtN(it[k], 1) : '';
          }
        }
        it[c] = novo;
        atualizarTotais();
      }));
    });
    $$('[data-rem]').forEach(b => b.addEventListener('click', () => { r.itens.splice(+b.dataset.rem, 1); if (!r.itens.length) r.itens.push(novoItem()); pagina(); }));
    $('#r-mais').addEventListener('click', () => { r.itens.push(novoItem()); pagina(); $$('[data-c="nome"]').at(-1)?.focus(); });
    $('#r-reanalisar')?.addEventListener('click', () => {
      const corr = $('#r-correcao').value.trim();
      if (!corr) return $('#r-correcao').focus();
      analisar([r.texto, corr].filter(Boolean).join('\n'), r.imagem || null);
    });
    $('#r-salvar').addEventListener('click', salvarRascunho);
    $('#r-cancelar').addEventListener('click', () => { rascunho = null; erro = ''; pagina(); });
  }

  function ligarMeta() {
    $('#m-editar')?.addEventListener('click', () => { editandoMeta = true; pagina(); $('#m-form')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); });
    const form = $('#m-form');
    if (!form) return;
    $('#m-cancelar')?.addEventListener('click', () => { editandoMeta = false; pagina(); });
    let objetivo = config().objetivo, sexo = corpo().sexo;
    $$('[data-mobj]').forEach(b => b.addEventListener('click', () => { objetivo = b.dataset.mobj; $$('[data-mobj]').forEach(x => x.classList.toggle('ativo', x === b)); }));
    $$('[data-msexo]').forEach(b => b.addEventListener('click', () => { sexo = b.dataset.msexo; $$('[data-msexo]').forEach(x => x.classList.toggle('ativo', x === b)); }));
    form.addEventListener('submit', ev => {
      ev.preventDefault();
      const f = new FormData(form), erroEl = $('#m-erro'), erros = [];
      const faixa = (k, nome, min, max) => { const v = num(f.get(k)); if (String(f.get(k) || '').trim() && (v < min || v > max)) erros.push(`${nome}: entre ${min} e ${max}`); return v >= min && v <= max ? v : 0; };
      const idade = faixa('idade', 'Idade', 14, 100), peso = faixa('peso', 'Peso', 30, 300), altura = faixa('altura', 'Altura', 120, 230);
      const mk = faixa('m_kcal', 'Calorias', 800, 6000);
      let manual = null;
      if (mk) {
        manual = { kcal: Math.round(mk) };
        for (const [k] of MACROS) manual[k] = Math.round(num(f.get('m_' + k)));
        // Macros em branco: distribui pelo padrão (proteína 25%, gordura 27%, resto carboidrato)
        if (!manual.proteina) manual.proteina = Math.round(mk * 0.25 / 4);
        if (!manual.gordura) manual.gordura = Math.round(mk * 0.27 / 9);
        if (!manual.carboidrato) manual.carboidrato = Math.max(0, Math.round((mk - manual.proteina * 4 - manual.gordura * 9) / 4));
      } else if (!idade || !peso || !altura) erros.push('Preencha idade, peso e altura (ou defina as calorias manualmente).');
      if (erros.length) { erroEl.hidden = false; erroEl.innerHTML = '⚠️ ' + erros.map(esc).join('<br>'); return; }
      const a = window.MEDIDAS?.atuais() || {};
      gravar('am.dieta', {
        ...config(), objetivo, atividade: f.get('atividade'), idade: idade || config().idade, manual,
        // Guarda peso/altura aqui só se forem diferentes das medidas registradas
        peso: peso && peso !== a.peso?.valor ? peso : null, altura: altura && altura !== a.altura?.valor ? altura : null, atualizadoEm: Date.now(),
      });
      if (sexo !== ler('am.perfil', {}).sexo) gravar('am.perfil', { ...ler('am.perfil', {}), sexo });
      editandoMeta = false; AM().toast('Meta salva'); pagina();
    });
  }

  window.EXTRA.rotas.dieta = pagina;
  window.DIETA = { meta, totalDia, diaDe };
})();
