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
  // Água extra para repor o suor do treino, conforme o nível de atividade
  const AGUA_ATIV = { sedentario: 0, leve: 250, moderado: 500, intenso: 750, atleta: 1000 };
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

  // Meta de água: 35 ml por kg de peso + reposição da atividade, com piso de referência para adultos
  // (EFSA: ~2,0 L/dia em bebidas para homens e ~1,6 L para mulheres). Ou valor definido pela pessoa.
  const aguaDias = () => ler('am.agua', {});
  const aguaDia = d => num(aguaDias()[d]?.ml);
  function metaAgua() {
    const c = config();
    if (num(c.aguaManual)) return { ml: num(c.aguaManual), manual: true };
    const { peso, sexo } = corpo(), piso = sexo === 'f' ? 1600 : 2000;
    if (!peso) return { ml: piso, semPeso: true, piso };
    const base = peso * 35, extra = AGUA_ATIV[c.atividade] ?? 500;
    return { ml: Math.min(5000, Math.max(piso, Math.round((base + extra) / 50) * 50)), base: Math.round(base), extra, peso, piso, atividade: c.atividade };
  }
  function somarAgua(d, ml) {
    const todos = aguaDias(), novo = Math.max(0, Math.min(10000, aguaDia(d) + ml));
    todos[d] = { ml: novo, em: Date.now() };
    gravar('am.agua', todos);
    return novo;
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
  let dia = diaDe(), rascunho = null, carregando = false, recalculando = -1, erro = '', entrada = { tipo: tipoPadrao(), texto: '', imagens: [], minis: [] }, editandoMeta = false, editandoAgua = false;
  const MAX_FOTOS = 3; // uma é obrigatória para analisar; as outras ajudam a IA
  let visao = sessionStorage.getItem('am.dietaVisao') === 'semana' ? 'semana' : 'dia';
  const inicioSemana = d => somaDias(d, -new Date(d + 'T12:00:00').getDay()); // domingo

  const novoItem = () => ({ nome: '', porcao: '', gramas: 0, kcal: 0, proteina: 0, carboidrato: 0, gordura: 0 });

  const seletorVisao = () => `<div class="segmentado seg-peq dieta-visao" role="group" aria-label="Visualização">${[['dia', 'Dia'], ['semana', 'Semana']].map(([k, n]) => `<button data-visao="${k}" class="${visao === k ? 'ativo' : ''}" aria-pressed="${visao === k}">${n}</button>`).join('')}</div>`;
  function pagina() {
    if (visao === 'semana') return paginaSemana();
    const m = meta(), t = totalDia(dia), refeicoes = doDia(dia), hoje = diaDe();
    const rotuloDia = dia === hoje ? 'Hoje' : dia === somaDias(hoje, -1) ? 'Ontem'
      : new Date(dia + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: 'short' });
    AM().app.innerHTML = `
      <div class="cabecalho dieta-cab"><h1>Diário alimentar</h1>
        <div class="dieta-dia">${seletorVisao()}
          <button class="btn-icone" id="d-ant" title="Dia anterior">‹</button>
          <label class="dieta-dia-rot"><b>${esc(rotuloDia)}</b><input type="date" id="d-data" value="${dia}" max="${hoje}"></label>
          <button class="btn-icone" id="d-prox" title="Próximo dia" ${dia >= hoje ? 'disabled' : ''}>›</button>
          ${dia !== hoje ? '<button class="btn btn-peq" id="d-hoje">Hoje</button>' : ''}
        </div></div>
      ${resumoHTML(t, m)}
      ${aguaHTML()}
      <div class="prog-grade dieta-grade">
        <section class="cartao dieta-add">${rascunho ? revisaoHTML() : entradaHTML()}</section>
        <section class="cartao dieta-lista"><h3>Refeições ${refeicoes.length ? `<small class="muted">· ${refeicoes.length}</small>` : ''}</h3>
          ${refeicoes.length ? Object.keys(TIPOS).map(k => grupoHTML(k, refeicoes.filter(r => r.tipo === k))).join('')
            : '<p class="muted">Nenhuma refeição registrada neste dia. Tire uma foto do prato ou adicione manualmente.</p>'}
        </section>
      </div>
      <section class="cartao dieta-suplementos" id="dieta-suplementos"></section>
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

  // ---------- Voz (ditado por fala) ----------
  // Transcreve a fala para o campo de texto ativo (entrada ou correção da revisão).
  // Dois modos: logado + MediaRecorder grava o áudio e transcreve com OpenAI (Whisper via Edge
  // Function "transcrever"), mais preciso em pt-BR; sem login usa o reconhecimento nativo do navegador.
  // Nenhum áudio é guardado: o clipe é enviado só para transcrever e descartado.
  const Recon = window.SpeechRecognition || window.webkitSpeechRecognition;
  const MediaRec = window.MediaRecorder;
  const temMicrofone = !!(navigator.mediaDevices?.getUserMedia);
  const temSpeech = !!Recon;
  const temGravador = !!(MediaRec && temMicrofone);
  const vozSuportada = temSpeech || temGravador;
  const MAX_AUDIO = 4_000_000; // bytes do áudio (~4 MB)

  let rec = null, escutando = false, interimVoz = '', alvoVoz = null;
  let gravador = null, pedacos = [], preparando = false, gravando = false, transcrevendo = false;

  const capturando = () => preparando || escutando || gravando || transcrevendo;

  function modoVoz() {
    if (window.SYNC?.usuario && temGravador) return 'transcrever';
    if (temSpeech) return 'navegador';
    if (temGravador) return 'login';
    return null;
  }

  function pintarVoz() {
    if (!alvoVoz) return;
    const b = $(alvoVoz.mic), dica = $(alvoVoz.dica);
    const ativo = capturando();
    if (b) {
      b.classList.toggle('gravando', ativo);
      b.setAttribute('aria-pressed', String(ativo));
      b.textContent = ativo ? '⏹' : '🎤';
      b.title = ativo ? 'Parar ditado' : 'Ditar por voz';
      b.setAttribute('aria-label', ativo ? 'Parar ditado por voz' : `Ditar ${alvoVoz.label || 'por voz'}`);
    }
    let texto = '';
    if (preparando) texto = '⏳ Pedindo permissão do microfone…';
    else if (gravando) texto = '🎤 Gravando… toque em ⏹ para parar';
    else if (transcrevendo) texto = '⏳ Transcrevendo o áudio…';
    else if (escutando) texto = `🎤 Ouvindo… ${interimVoz}`.trim();
    if (dica) { dica.hidden = !texto; dica.textContent = texto; }
  }

  function anexarVoz(texto, alvo = alvoVoz) {
    if (!alvo) return;
    const atual = alvo.get() || '';
    const sep = atual && !/\s$/.test(atual) ? ' ' : '';
    alvo.set((atual + sep + texto.trim()).slice(0, alvo.max || 600));
    const el = $(alvo.ta);
    if (el) el.value = alvo.get();
    alvo.aoAtualizar?.();
  }

  // --- Reconhecimento nativo do navegador (fallback sem login) ---
  function reconhecimento() {
    if (!Recon) return null;
    if (!rec) {
      rec = new Recon();
      rec.lang = 'pt-BR';
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      rec.onstart = () => { escutando = true; pintarVoz(); };
      rec.onresult = ev => {
        if (!alvoVoz) return;
        let finais = '', parciais = '';
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          const res = ev.results[i];
          if (res.isFinal) finais += res[0].transcript; else parciais += res[0].transcript;
        }
        if (finais.trim()) anexarVoz(finais);
        interimVoz = parciais.trim();
        pintarVoz();
      };
      rec.onerror = ev => {
        if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') AM().toast('Permissão do microfone negada. Libere o microfone ou digite.');
        else if (ev.error === 'audio-capture') AM().toast('Nenhum microfone encontrado.');
        else if (ev.error && ev.error !== 'aborted' && ev.error !== 'no-speech') AM().toast('Não consegui ouvir. Tente de novo.');
      };
      rec.onend = () => { escutando = false; interimVoz = ''; pintarVoz(); };
    }
    return rec;
  }

  function iniciarSpeech() {
    const r = reconhecimento();
    if (!r) return;
    try {
      r.lang = 'pt-BR';
      r.start(); escutando = true; pintarVoz(); AM().toast('🎤 Ouvindo… fale agora');
    } catch (e) {
      escutando = e?.name === 'InvalidStateError';
      pintarVoz();
      if (!escutando) AM().toast('Não consegui iniciar o microfone.');
    }
  }

  // --- Gravação + transcrição (Whisper/OpenAI) ---
  function blobParaDataUrl(blob) {
    return new Promise((ok, falha) => {
      const fr = new FileReader();
      fr.onload = () => ok(fr.result);
      fr.onerror = () => falha(fr.error);
      fr.readAsDataURL(blob);
    });
  }

  // Se a gravação falhar de vez, cai no ditado nativo do navegador (quando existir).
  function falharGravacao() {
    AM().toast('Não consegui gravar o áudio. Vou usar o ditado do navegador.');
    if (temSpeech) iniciarSpeech();
  }

  async function iniciarGravacao() {
    const alvo = alvoVoz;
    const sb = window.SYNC?.sb;
    if (!sb || !window.SYNC.usuario) { AM().toast('Entre na sua conta para ditar por voz.'); location.hash = '#/conta'; return; }
    preparando = true; pintarVoz();
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch (e) {
      preparando = false; pintarVoz();
      AM().toast(e?.name === 'NotAllowedError' || e?.name === 'SecurityError' ? 'Permissão do microfone negada. Libere o microfone ou digite.' : 'Nenhum microfone encontrado.');
      return;
    }
    preparando = false;
    pedacos = [];
    const mime = MediaRec.isTypeSupported?.('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus' : '';
    try {
      // O 1º argumento é o stream; a opção de formato vem depois.
      gravador = mime ? new MediaRec(stream, { mimeType: mime }) : new MediaRec(stream);
    } catch {
      stream.getTracks().forEach(t => t.stop());
      pintarVoz(); falharGravacao(); return;
    }
    const g = gravador;
    g.ondataavailable = e => { if (e.data?.size) pedacos.push(e.data); };
    g.onstop = () => {
      stream.getTracks().forEach(t => t.stop());
      const descartar = g._descartar;
      // Tira parâmetros como ";codecs=opus" do tipo, senão o data URL vira "audio/webm;codecs=opus;base64,..."
      const tipo = (g.mimeType || 'audio/webm').split(';')[0];
      const blob = new Blob(pedacos, { type: tipo });
      pedacos = []; gravador = null; gravando = false;
      if (descartar) { pintarVoz(); return; }
      transcrever(blob, alvo);
    };
    try { g.start(); }
    catch {
      stream.getTracks().forEach(t => t.stop());
      gravador = null; gravando = false; pintarVoz();
      falharGravacao(); return;
    }
    gravando = true; pintarVoz();
    AM().toast('🎤 Gravando… toque em ⏹ para parar');
  }

  async function transcrever(blob, alvo) {
    if (!alvo) { pintarVoz(); return; }
    if (!blob.size) { AM().toast('Não gravei nenhum áudio. Fale mais perto do microfone e tente de novo.'); pintarVoz(); return; }
    if (blob.size > MAX_AUDIO) { AM().toast('Áudio muito longo. Fale em trechos mais curtos.'); pintarVoz(); return; }
    const sb = window.SYNC?.sb;
    if (!sb || !window.SYNC.usuario) { AM().toast('Entre na sua conta para transcrever o áudio.'); return; }
    transcrevendo = true; pintarVoz();
    try {
      const audio = await blobParaDataUrl(blob);
      const { data, error } = await sb.functions.invoke('transcrever', { body: { audio, mime: blob.type } });
      if (error) {
        let msg = error.message;
        try { msg = (await error.context.json()).erro || msg; } catch { /* resposta sem JSON */ }
        throw new Error(msg);
      }
      const texto = String(data?.texto || '').trim();
      if (!texto) { AM().toast('Não entendi o áudio. Tente de novo ou digite.'); return; }
      const destino = alvo && $(alvo.ta) ? alvo : (alvoVoz && $(alvoVoz.ta) ? alvoVoz : null);
      if (destino) anexarVoz(texto, destino);
    } catch (e) {
      AM().toast(/Failed to fetch|NetworkError/i.test(e.message) ? 'Sem conexão com o servidor. Verifique sua internet.' : (e.message || 'Não consegui transcrever o áudio.'));
    } finally {
      transcrevendo = false; pintarVoz();
    }
  }

  function pararCaptura() { // botão ⏹: encerra e transcreve (ou aceita o que o navegador ouviu)
    if (gravador) { try { gravador.stop(); } catch { /* já parado */ } return; }
    if (rec) { try { rec.stop(); } catch { /* já parado */ } }
    escutando = false; interimVoz = ''; pintarVoz();
  }

  function cancelarVoz() { // navegação/ações: descarta sem transcrever
    if (gravador) { gravador._descartar = true; try { gravador.stop(); } catch { /* já parado */ } }
    if (rec) { try { rec.abort ? rec.abort() : rec.stop(); } catch { /* já parado */ } }
    escutando = false; interimVoz = ''; pintarVoz();
  }

  function aoClicarMic() {
    if (preparando) { AM().toast('Aguardando a permissão do microfone…'); return; }
    if (transcrevendo) { AM().toast('Aguarde a transcrição terminar.'); return; }
    if (gravando || escutando) { pararCaptura(); return; }
    const modo = modoVoz();
    if (modo === 'transcrever') return iniciarGravacao();
    if (modo === 'navegador') return iniciarSpeech();
    if (modo === 'login') { AM().toast('Entre na sua conta para ditar por voz.'); location.hash = '#/conta'; return; }
    AM().toast('Este navegador não suporta ditado. Digite.');
  }

  // Liga o microfone de um campo. `alvo`: { mic, dica, ta, get, set, label?, max?, aoAtualizar? }
  function montarVoz(alvo) {
    const mic = $(alvo.mic);
    if (!mic || !vozSuportada) return;
    alvoVoz = alvo;
    mic.addEventListener('click', aoClicarMic);
    pintarVoz();
  }

  const pararVoz = cancelarVoz;
  window.addEventListener('hashchange', pararVoz);
  document.addEventListener('visibilitychange', () => { if (document.hidden) pararVoz(); });

  // ---------- Entrada (foto / texto / manual) ----------
  function entradaHTML() {
    const logado = !!window.SYNC?.usuario;
    const nf = entrada.imagens.length, podeFoto = nf < MAX_FOTOS;
    const recentes = [...new Map(diario().slice().sort((a, b) => b.criado - a.criado).map(r => [r.titulo, r])).values()].slice(0, 6);
    return `<h3>Adicionar refeição</h3>
      <div class="segmentado seg-peq dieta-tipos">${Object.entries(TIPOS).map(([k, [ic, n]]) => `<button data-tipo="${k}" class="${entrada.tipo === k ? 'ativo' : ''}">${ic} ${n}</button>`).join('')}</div>
      <div class="dieta-fotos ${nf ? '' : 'vazio'}">
        ${entrada.minis.map((m, i) => `<div class="dieta-foto-item"><img src="${m}" alt="Foto ${i + 1} da refeição"><button type="button" data-remover-foto="${i}" title="Remover foto" aria-label="Remover foto ${i + 1}">✕</button></div>`).join('')}
        ${podeFoto ? `<label class="dieta-foto-add" for="d-camera"><span class="dieta-foto-ic">📷</span><b>${nf ? 'Adicionar foto' : 'Tirar foto do prato'}</b><small class="muted">${nf ? 'Câmera' : '1 obrigatória · até 3'}</small></label>` : ''}
      </div>
      <input type="file" id="d-camera" class="arquivo-oculto" accept="image/*" capture="environment">
      <input type="file" id="d-arquivo" class="arquivo-oculto" accept="image/*" multiple>
      <div class="dieta-foto-acoes">
        <label class="btn btn-peq" for="d-arquivo">🖼️ Escolher imagem</label>
        ${nf ? `<span class="dieta-foto-cont muted">${nf} de ${MAX_FOTOS} foto${nf > 1 ? 's' : ''}</span>` : ''}
      </div>
      <p class="muted dieta-foto-dica">${nf >= MAX_FOTOS ? 'Máximo de 3 fotos. Remova uma para trocar.' : nf ? 'Fotos extras ajudam a IA: mostre o prato inteiro, um detalhe e o rótulo/embalagem quando houver.' : 'A foto é obrigatória para a análise por foto. Você pode adicionar até 3 ângulos para melhorar a precisão.'}</p>
      <label class="rotulo" for="d-texto">${nf ? 'Detalhes que ajudam (opcional)' : 'Ou descreva o que comeu'}</label>
      <div class="dieta-voz">
        <textarea id="d-texto" class="campo-txt" rows="2" maxlength="600" placeholder="${nf ? 'Ex.: frito no azeite, o copo é de suco de laranja sem açúcar' : 'Ex.: 2 ovos mexidos, 1 pão francês com manteiga e café com leite'}">${esc(entrada.texto)}</textarea>
        ${vozSuportada ? `<button type="button" class="btn-icone dieta-mic ${escutando ? 'gravando' : ''}" id="d-voz" aria-pressed="${escutando}" title="${escutando ? 'Parar ditado' : 'Ditar por voz'}" aria-label="${escutando ? 'Parar ditado por voz' : 'Ditar refeição por voz'}">${escutando ? '⏹' : '🎤'}</button>` : ''}
      </div>
      <p class="muted dieta-voz-dica" id="d-voz-dica"${escutando ? '' : ' hidden'}>${escutando ? `🎤 Ouvindo… ${esc(interimVoz)}`.trim() : ''}</p>
      ${!window.SYNC?.configurado ? '<p class="aviso">A análise com IA precisa das contas ativadas neste site. Você ainda pode adicionar manualmente.</p>'
        : !logado ? '<p class="aviso">Para analisar com IA, <a href="#/conta">entre na sua conta</a>. Você ainda pode adicionar manualmente.</p>' : ''}
      <div class="acoes" style="margin-bottom:0">
        <button class="btn btn-primario" id="d-analisar" ${carregando || !logado || (!nf && entrada.texto.trim().length < 3) ? 'disabled' : ''}>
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
  // Nome atual difere do nome para o qual as calorias foram estimadas: os valores podem estar errados
  const nomeMudou = it => it.nome.trim().length >= 2 && it.nome.trim().toLowerCase() !== (it._base ?? '').trim().toLowerCase();
  const rotuloRecalc = it => num(it.kcal) ? '✨ Recalcular calorias' : '✨ Estimar com IA';
  function revisaoHTML() {
    for (const it of rascunho.itens) if (it._base === undefined) it._base = it.nome;
    const r = rascunho, t = total(r.itens);
    const minis = r.minis?.length ? r.minis : r.mini ? [r.mini] : [];
    return `<h3>${r.editId ? 'Editar refeição' : r.origem === 'manual' ? 'Nova refeição' : 'Confira a estimativa'}</h3>
      ${minis.length ? `<div class="dieta-rev-fotos">${minis.map((m, i) => `<img class="dieta-rev-foto" src="${m}" alt="Foto ${i + 1} da refeição">`).join('')}</div>` : ''}
      <div class="dieta-rev-topo">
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
          <td><input class="campo-txt" data-c="nome" value="${esc(it.nome)}" placeholder="Alimento" maxlength="80">${it.porcao ? `<small class="muted">${esc(it.porcao)}</small>` : ''}
            <button class="btn btn-peq dieta-recalc" data-recalc="${i}" ${nomeMudou(it) ? '' : 'hidden'} ${carregando || !window.SYNC?.usuario ? 'disabled' : ''} title="${window.SYNC?.usuario ? 'Pedir à IA as calorias e macros deste alimento' : 'Entre na sua conta para usar a IA'}">${recalculando === i ? '<span class="giro"></span> Calculando…' : rotuloRecalc(it)}</button></td>
          ${['gramas', 'kcal', 'proteina', 'carboidrato', 'gordura'].map(c => `<td data-l="${ROT[c]}"><input class="campo-txt num" data-c="${c}" inputmode="decimal" value="${it[c] ? fmtN(it[c], 1) : ''}" placeholder="0"></td>`).join('')}
          <td><button class="btn-icone" data-rem="${i}" title="Remover">✕</button></td></tr>`).join('')}</tbody>
        <tfoot><tr><td><button class="btn btn-peq" id="r-mais">+ Alimento</button></td><td></td>
          <td id="t-kcal" data-l="kcal"><b>${fmtN(t.kcal)}</b></td><td id="t-proteina" data-l="Prot.">${fmtN(t.proteina)}</td><td id="t-carboidrato" data-l="Carb.">${fmtN(t.carboidrato)}</td><td id="t-gordura" data-l="Gord.">${fmtN(t.gordura)}</td><td></td></tr></tfoot>
      </table></div>
      <p class="muted dieta-dica">Mude os gramas e as calorias e macros se ajustam na mesma proporção. Trocou o nome do alimento? Toque em ✨ para recalcular com IA. P = proteína, C = carboidrato, G = gordura (em gramas).</p>
      ${r.imagens?.length || r.texto ? `<details class="dieta-corrigir"><summary>A IA errou algum alimento?</summary>
        <div class="dieta-voz">
          <textarea id="r-correcao" class="campo-txt" rows="2" maxlength="600" placeholder="Ex.: não é arroz, é purê de batata; o bife era maior, uns 200 g">${esc(r.correcao || '')}</textarea>
          ${vozSuportada ? `<button type="button" class="btn-icone dieta-mic ${escutando ? 'gravando' : ''}" id="r-voz" aria-pressed="${escutando}" title="${escutando ? 'Parar ditado' : 'Ditar por voz'}" aria-label="${escutando ? 'Parar ditado por voz' : 'Ditar correção por voz'}">${escutando ? '⏹' : '🎤'}</button>` : ''}
        </div>
        <p class="muted dieta-voz-dica" id="r-voz-dica"${escutando ? '' : ' hidden'}>${escutando ? `🎤 Ouvindo… ${esc(interimVoz)}`.trim() : ''}</p>
        <button class="btn btn-peq" id="r-reanalisar" ${carregando ? 'disabled' : ''}>${carregando ? '<span class="giro"></span> Analisando…' : '✨ Analisar de novo'}</button></details>` : ''}
      <div class="acoes" style="margin-bottom:0">
        <button class="btn btn-primario" id="r-salvar">💾 Salvar no diário</button>
        <button class="btn" id="r-cancelar">Cancelar</button>
      </div>
      ${erro ? `<p class="aviso erro">⚠️ ${esc(erro)}</p>` : ''}`;
  }

  // ---------- Água ----------
  const litros = ml => fmtN(ml / 1000, 2).replace(/,(\d)0$/, ',$1') + ' L';
  const AGUA_CONQUISTAS = [
    [3, '💧', 'Hidratado', '3 dias seguidos'],
    [7, '🌊', '1 semana', '7 dias seguidos'],
    [14, '🏄', '2 semanas', '14 dias seguidos'],
    [30, '🏆', '30 dias', '30 dias seguidos'],
    [60, '💎', '60 dias', '60 dias seguidos'],
    [100, '👑', '100 dias', '100 dias seguidos'],
  ];
  function sequenciaAgua() {
    const ma = metaAgua().ml, hoje = diaDe(), todos = aguaDias();
    const bateu = d => num(todos[d]?.ml) >= ma;
    const bateuHoje = bateu(hoje);
    let atual = 0, d = bateuHoje ? hoje : somaDias(hoje, -1);
    while (bateu(d)) { atual++; d = somaDias(d, -1); if (atual > 400) break; }
    let recorde = 0, cur = 0;
    for (let i = 400; i >= 0; i--) { const dia = somaDias(hoje, -i); if (bateu(dia)) { cur++; if (cur > recorde) recorde = cur; } else cur = 0; }
    const prox = AGUA_CONQUISTAS.find(([n]) => n > atual) || null;
    const conquistas = AGUA_CONQUISTAS.filter(([n]) => recorde >= n);
    return { atual, recorde: Math.max(recorde, atual), bateuHoje, prox, conquistas };
  }
  function aguaHTML() {
    const ma = metaAgua(), v = aguaDia(dia), pct = Math.min(100, v / ma.ml * 100), copos = Math.ceil(ma.ml / 250), cheios = Math.floor(v / 250);
    const exp = ma.manual ? 'Meta definida por você.'
      : ma.semPeso ? `Referência geral para adultos. <a href="#" data-agua-meta>Informe seu peso</a> na meta diária para calcular pela sua medida (35 ml por kg).`
      : `35 ml × ${fmtN(ma.peso, 1)} kg = ${litros(ma.base)}${ma.extra ? ` + ${litros(ma.extra)} pelo nível de atividade (${esc(ATIVIDADE[ma.atividade]?.[1].toLowerCase())})` : ''}${ma.ml === ma.piso ? ` (mínimo de referência: ${litros(ma.piso)})` : ''}.`;
    const seq = sequenciaAgua();
    const proxPct = seq.prox ? Math.min(100, seq.atual / seq.prox[0] * 100) : 100;
    const conquistas = AGUA_CONQUISTAS.map(([n, ic, nome, desc]) => {
      const ok = seq.recorde >= n;
      return `<div class="agua-conq ${ok ? 'ok' : ''}" title="${esc(nome)}: ${esc(desc)}${ok ? ' (conquistado!)' : ''}">
        <span class="agua-conq-ic">${ic}</span><small>${n}d</small>
      </div>`;
    }).join('');
    const dicaSeq = !seq.bateuHoje && seq.atual > 0
      ? `Beba ${litros(ma.ml - v)} hoje para manter sua sequência de ${seq.atual} ${seq.atual === 1 ? 'dia' : 'dias'}!`
      : seq.prox ? `Faltam ${seq.prox[0] - seq.atual} ${seq.prox[0] - seq.atual === 1 ? 'dia' : 'dias'} para desbloquear “${seq.prox[2]}”.`
      : 'Você desbloqueou todas as conquistas de água. Incrível!';
    return `<section class="cartao dieta-agua">
      <div class="agua-topo"><h3>💧 Água</h3>
        <div class="agua-valor"><b>${litros(v)}</b> <span class="muted">de ${litros(ma.ml)}</span></div>
        <button class="btn btn-peq" id="a-ajustar">${editandoAgua ? 'Fechar' : 'Meta'}</button></div>
      <div class="agua-barra" role="progressbar" aria-valuemin="0" aria-valuemax="${ma.ml}" aria-valuenow="${v}" aria-label="Água bebida"><span style="width:${pct}%"></span></div>
      <div class="agua-copos" aria-hidden="true" title="Cada copo = 250 ml">${Array.from({ length: Math.min(copos, 24) }, (_, i) => `<i class="${i < cheios ? 'cheio' : ''}"></i>`).join('')}</div>
      <div class="agua-botoes">
        <button class="btn" data-agua="200">+ Copo <small>200 ml</small></button>
        <button class="btn" data-agua="300">+ Caneca <small>300 ml</small></button>
        <button class="btn" data-agua="500">+ Garrafa <small>500 ml</small></button>
        <button class="btn btn-icone" data-agua="-200" title="Tirar 200 ml" ${v ? '' : 'disabled'}>−</button>
      </div>
      <form class="agua-outra" id="a-outra" novalidate>
        <input id="a-ml" name="ml" aria-label="Outra quantidade em ml" class="campo-txt" inputmode="numeric" enterkeyhint="done" autocomplete="off" placeholder="Outra quantidade (ml)">
        <button class="btn">+ Adicionar</button>
      </form>
      <p class="muted dieta-dica">${v >= ma.ml ? '✅ Meta de água batida! ' : `Faltam ${litros(ma.ml - v)}. `}${exp} Conta água e outras bebidas sem álcool; beba mais em dias quentes e de treino longo.</p>

      <div class="agua-game">
        <div class="agua-game-topo">
          <div class="agua-seq ${seq.atual > 0 ? 'acesa' : ''}">
            <span class="agua-seq-fogo">${seq.atual > 0 ? '🔥' : '💧'}</span>
            <div><b>${seq.atual} ${seq.atual === 1 ? 'dia seguido' : 'dias seguidos'}</b><small class="muted">batendo a meta de água${seq.bateuHoje ? ' · hoje já contou!' : ''}</small></div>
          </div>
          <div class="agua-recorde" title="Seu maior número de dias seguidos batendo a meta">
            <small class="muted">Recorde</small><b>🏅 ${seq.recorde}</b>
          </div>
        </div>
        <div class="agua-prox">
          <div class="agua-prox-barra"><span style="width:${proxPct}%"></span></div>
          <small class="muted">${esc(dicaSeq)}</small>
        </div>
        <div class="agua-conquistas" aria-label="Conquistas de hidratação">${conquistas}</div>
      </div>

      ${editandoAgua ? `<form id="a-form" class="agua-form" novalidate>
        <label class="med-campo"><span>Minha meta <small>ml por dia</small></span><input name="ml" class="campo-txt" inputmode="numeric" value="${ma.manual ? ma.ml : ''}" placeholder="automática: ${fmtN(ma.manual ? 0 : ma.ml)}"></label>
        <p class="aviso erro" id="a-erro" hidden></p>
        <div class="acoes" style="margin-bottom:0"><button class="btn btn-primario">Salvar</button>${ma.manual ? '<button type="button" class="btn" id="a-auto">Voltar ao cálculo automático</button>' : ''}</div>
        <small class="muted">Quem tem doença nos rins ou no coração deve seguir a quantidade indicada pelo médico.</small>
      </form>` : ''}
    </section>`;
  }

  function ligarAgua() {
    const celebrarAgua = (antes, novo, ma) => {
      if (!(antes < ma.ml && novo >= ma.ml)) return null;
      const seq = sequenciaAgua();
      const marco = AGUA_CONQUISTAS.find(([n]) => n === seq.atual);
      if (marco) return `${marco[1]} Conquista desbloqueada: ${marco[2]} (${seq.atual} dias seguidos)!`;
      if (seq.atual > 1) return `🔥 Meta batida! ${seq.atual} dias seguidos de hidratação!`;
      return '💧 Meta de água batida! +1 dia na sequência.';
    };
    $$('[data-agua]').forEach(b => b.addEventListener('click', () => {
      const ml = +b.dataset.agua, ma = metaAgua(), antes = aguaDia(dia), novo = somarAgua(dia, ml);
      const msg = ml > 0 ? celebrarAgua(antes, novo, ma) : null;
      if (msg) AM().toast(msg);
      pagina();
    }));
    $('#a-outra').addEventListener('submit', ev => {
      ev.preventDefault();
      const inp = $('#a-ml'), ml = Math.round(num(inp.value));
      if (!ml || ml > 3000) { AM().toast(ml ? 'Use até 3000 ml por vez' : 'Digite a quantidade em ml'); inp.focus(); return; }
      const ma = metaAgua(), antes = aguaDia(dia), novo = somarAgua(dia, ml);
      AM().toast(celebrarAgua(antes, novo, ma) || `+${fmtN(ml)} ml de água`);
      pagina();
    });
    $('#a-ajustar').addEventListener('click', () => { editandoAgua = !editandoAgua; pagina(); $('#a-form input')?.focus(); });
    $('[data-agua-meta]')?.addEventListener('click', ev => { ev.preventDefault(); editandoMeta = true; pagina(); $('#m-form')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); });
    $('#a-auto')?.addEventListener('click', () => { gravar('am.dieta', { ...config(), aguaManual: null }); editandoAgua = false; AM().toast('Meta de água automática'); pagina(); });
    $('#a-form')?.addEventListener('submit', ev => {
      ev.preventDefault();
      const txt = String(new FormData(ev.target).get('ml') || '').trim(), v = num(txt);
      if (txt && (v < 500 || v > 8000)) { const e = $('#a-erro'); e.hidden = false; e.textContent = '⚠️ Use um valor entre 500 e 8000 ml.'; return; }
      gravar('am.dieta', { ...config(), aguaManual: txt ? Math.round(v) : null });
      editandoAgua = false; AM().toast('Meta de água salva'); pagina();
    });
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

  // ---------- Visão da semana (domingo a sábado) ----------
  const fmtData = (d, o) => new Date(d + 'T12:00:00').toLocaleDateString('pt-BR', o).replace('.', '');
  function statusDia(kcal, m) {
    if (!kcal) return '';
    if (!m) return 'neutro';
    const r = kcal / m.kcal;
    return r > 1.05 ? 'acima' : r >= 0.9 ? 'na-meta' : 'abaixo';
  }
  function paginaSemana() {
    const m = meta(), ma = metaAgua(), hoje = diaDe(), ini = inicioSemana(dia), fim = somaDias(ini, 6);
    const dias = Array.from({ length: 7 }, (_, i) => somaDias(ini, i)).map(d => {
      const refs = doDia(d);
      return { d, refs, t: total(refs.flatMap(r => r.itens)), agua: aguaDia(d), futuro: d > hoje };
    });
    const reg = dias.filter(x => x.t.kcal > 0), n = reg.length;
    const media = k => n ? reg.reduce((s, x) => s + x.t[k], 0) / n : 0;
    const comAgua = dias.filter(x => x.agua > 0);
    const naMeta = m ? reg.filter(x => statusDia(x.t.kcal, m) === 'na-meta').length : 0;
    const aguaOk = dias.filter(x => x.agua >= ma.ml).length;
    const rotulo = ini === inicioSemana(hoje) ? 'Esta semana' : ini === inicioSemana(somaDias(hoje, -7)) ? 'Semana passada'
      : `${fmtData(ini, { day: '2-digit', month: 'short' })} – ${fmtData(fim, { day: '2-digit', month: 'short' })}`;
    const maxK = Math.max(m?.kcal * 1.2 || 0, ...dias.map(x => x.t.kcal), 1);
    const mk = media('kcal');

    AM().app.innerHTML = `
      <div class="cabecalho dieta-cab"><h1>Diário alimentar</h1>
        <div class="dieta-dia">${seletorVisao()}
          <button class="btn-icone" id="s-ant" title="Semana anterior">‹</button>
          <span class="dieta-dia-rot dieta-sem-rot"><b>${esc(rotulo)}</b></span>
          <button class="btn-icone" id="s-prox" title="Próxima semana" ${fim >= hoje ? 'disabled' : ''}>›</button>
          ${ini !== inicioSemana(hoje) ? '<button class="btn btn-peq" id="s-hoje">Esta semana</button>' : ''}
        </div></div>
      <section class="cartao dieta-sem-resumo">
        <div class="tiles dieta-tiles">
          <div class="tile"><span>Média por dia</span><b>${n ? fmtN(mk) + ' kcal' : '—'}</b><small>${n ? `${n} ${n === 1 ? 'dia registrado' : 'dias registrados'}${m ? ` · ${mk > m.kcal ? '+' : '−'}${fmtN(Math.abs(mk - m.kcal))} da meta` : ''}` : 'nenhum registro'}</small></div>
          <div class="tile"><span>Total da semana</span><b>${fmtN(reg.reduce((s, x) => s + x.t.kcal, 0))} kcal</b><small>${m ? `meta: ${fmtN(m.kcal * 7)} kcal` : '&nbsp;'}</small></div>
          <div class="tile"><span>Dias na meta</span><b>${m ? `${naMeta} de ${n || 0}` : '—'}</b><small>${m ? 'entre 90% e 105% da meta' : '<a href="#" data-ir-meta>defina sua meta</a>'}</small></div>
          <div class="tile"><span>💧 Água</span><b>${comAgua.length ? litros(comAgua.reduce((s, x) => s + x.agua, 0) / comAgua.length) : '—'}</b><small>média · meta batida em ${aguaOk} ${aguaOk === 1 ? 'dia' : 'dias'}</small></div>
        </div>
        <div class="dieta-sem-macros">${MACROS.map(([k, nome, cor]) => {
          const v = media(k), alvo = m?.[k] || 0;
          return `<div class="macro"><div class="macro-top"><span><i style="background:${cor}"></i>${nome} <small class="muted">média</small></span>
            <b>${fmtN(v)}${alvo ? ` <small class="muted">/ ${fmtN(alvo)} g</small>` : ' g'}</b></div>
            <div class="macro-barra"><span style="width:${alvo ? Math.min(100, v / alvo * 100) : 0}%;background:${cor}"></span></div></div>`;
        }).join('')}</div>
      </section>
      <div class="dieta-sem-grade">${dias.map(x => diaCartaoHTML(x, m, ma, maxK, hoje)).join('')}</div>
      <p class="muted dieta-dica dieta-sem-legenda"><i class="na-meta"></i> na meta (90–105%) <i class="abaixo"></i> abaixo <i class="acima"></i> acima · Toque em um dia para ver os detalhes e registrar refeições.</p>`;

    $$('[data-visao]').forEach(b => b.addEventListener('click', () => trocarVisao(b.dataset.visao)));
    const irSemana = d => { dia = d > hoje ? hoje : d; pagina(); };
    $('#s-ant').addEventListener('click', () => irSemana(somaDias(ini, -1)));
    $('#s-prox').addEventListener('click', () => irSemana(somaDias(ini, 7)));
    $('#s-hoje')?.addEventListener('click', () => irSemana(hoje));
    $('[data-ir-meta]')?.addEventListener('click', ev => { ev.preventDefault(); editandoMeta = true; trocarVisao('dia'); $('#m-form')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); });
    $$('[data-abrir-dia]').forEach(b => b.addEventListener('click', () => { dia = b.dataset.abrirDia; trocarVisao('dia'); window.scrollTo({ top: 0, behavior: 'smooth' }); }));
  }
  function diaCartaoHTML(x, m, ma, maxK, hoje) {
    const st = statusDia(x.t.kcal, m), nome = fmtData(x.d, { weekday: 'short' }), data = fmtData(x.d, { day: '2-digit', month: '2-digit' });
    if (x.futuro) return `<div class="dieta-sem-dia futuro"><div class="sd-cab"><b>${nome}</b><small>${data}</small></div><p class="muted sd-vazio">—</p></div>`;
    const grupos = Object.keys(TIPOS).map(k => [k, x.refs.filter(r => r.tipo === k)]).filter(([, l]) => l.length);
    return `<button class="dieta-sem-dia ${st} ${x.d === hoje ? 'hoje' : ''} ${x.d === dia ? 'sel' : ''}" data-abrir-dia="${x.d}" title="Ver ${fmtData(x.d, { weekday: 'long', day: '2-digit', month: 'long' })}">
      <div class="sd-cab"><b>${nome}</b><small>${data}</small>${x.d === hoje ? '<em>Hoje</em>' : ''}</div>
      <div class="sd-kcal"><b>${x.t.kcal ? fmtN(x.t.kcal) : '—'}</b><small>${x.t.kcal ? 'kcal' : ''}${m && x.t.kcal ? ` · ${Math.round(x.t.kcal / m.kcal * 100)}%` : ''}</small></div>
      <div class="sd-barra"><span style="width:${Math.min(100, x.t.kcal / maxK * 100)}%"></span>${m ? `<i style="left:${m.kcal / maxK * 100}%"></i>` : ''}</div>
      ${x.t.kcal ? `<div class="sd-macros">${MACROS.map(([k, n, cor]) => `<span title="${n}"><i style="background:${cor}"></i>${n[0]} ${fmtN(x.t[k])}g</span>`).join('')}</div>` : ''}
      <ul class="sd-refs">${grupos.length ? grupos.map(([k, l]) => `<li><span>${TIPOS[k][0]}</span><span class="sd-ref-nome">${esc(l.map(r => r.titulo).join(', '))}</span><small>${fmtN(total(l.flatMap(r => r.itens)).kcal)}</small></li>`).join('')
        : '<li class="muted">Sem refeições</li>'}</ul>
      <div class="sd-agua" title="Água: ${litros(x.agua)} de ${litros(ma.ml)}"><span>💧 ${x.agua ? litros(x.agua) : '—'}</span><div class="agua-barra"><span style="width:${Math.min(100, x.agua / ma.ml * 100)}%"></span></div></div>
    </button>`;
  }
  function trocarVisao(v) { pararVoz(); visao = v; sessionStorage.setItem('am.dietaVisao', v); pagina(); }

  // ---------- Ações ----------
  async function analisar(texto, imagens) {
    if (carregando) return;
    const sb = window.SYNC?.sb;
    if (!sb || !window.SYNC.usuario) { location.hash = '#/conta'; return; }
    const fotosIA = (Array.isArray(imagens) ? imagens : imagens ? [imagens] : []).filter(Boolean).slice(0, MAX_FOTOS);
    carregando = true; erro = ''; pagina();
    try {
      // Envia as 1–3 fotos: a função analisa todas para estimar melhor. "imagem" mantém
      // compatibilidade com versões antigas da função (usa só a primeira).
      const { data, error } = await sb.functions.invoke('analisar-refeicao', {
        body: { imagens: fotosIA, imagem: fotosIA[0] || null, texto, tipo: TIPOS[rascunho?.tipo || entrada.tipo][1] },
      });
      if (error) {
        let msg = error.message;
        try { msg = (await error.context.json()).erro || msg; } catch { /* resposta sem JSON */ }
        throw new Error(msg);
      }
      if (!data?.refeicao) throw new Error(data?.erro || 'Resposta vazia da IA.');
      const ref = data.refeicao;
      const minis = (rascunho?.minis?.length ? rascunho.minis : entrada.minis).slice(0, MAX_FOTOS);
      rascunho = {
        editId: rascunho?.editId, tipo: rascunho?.tipo || entrada.tipo, mini: minis[0] ?? null,
        minis, imagens: fotosIA, texto, origem: fotosIA.length ? 'foto' : 'texto',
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

  // Reestima só um alimento pelo nome (e pelos gramas, se informados), sem foto
  async function recalcularItem(i) {
    const r = rascunho, it = r?.itens[i];
    if (!it || carregando) return;
    const sb = window.SYNC?.sb;
    if (!sb || !window.SYNC.usuario) { location.hash = '#/conta'; return; }
    const g = num(it.gramas);
    const texto = `Apenas este alimento: ${it.nome.trim()}${g ? `, ${fmtN(g)} g` : ''}.${g ? ' Use exatamente essa quantidade em gramas.' : ''}`;
    carregando = true; recalculando = i; erro = ''; pagina();
    try {
      const { data, error } = await sb.functions.invoke('analisar-refeicao', { body: { texto, imagem: null, tipo: TIPOS[r.tipo][1] } });
      if (error) {
        let msg = error.message;
        try { msg = (await error.context.json()).erro || msg; } catch { /* resposta sem JSON */ }
        throw new Error(msg);
      }
      const novos = data?.refeicao?.itens;
      if (!novos?.length) throw new Error(data?.erro || 'A IA não reconheceu esse alimento. Preencha os valores manualmente.');
      if (rascunho !== r) return; // a pessoa cancelou ou trocou de refeição enquanto esperava
      const nome = it.nome.trim();
      let trocar;
      if (novos.length === 1) {
        // Mantém os gramas da pessoa; se a IA usou outra quantidade, ajusta calorias e macros na proporção
        const n = novos[0], f = g && num(n.gramas) > 0 ? g / num(n.gramas) : 1;
        trocar = [{ ...n, nome, gramas: g || n.gramas, _base: nome,
          ...Object.fromEntries(['kcal', 'proteina', 'carboidrato', 'gordura'].map(k => [k, r1(num(n[k]) * f)])) }];
      } else trocar = novos.map(n => ({ ...n, _base: n.nome }));
      r.itens.splice(i, 1, ...trocar);
      AM().toast(`${nome}: ${fmtN(total(trocar).kcal)} kcal`);
      if (typeof data.restantes === 'number' && data.restantes <= 5) AM().toast(`Restam ${data.restantes} análises hoje`);
    } catch (e) {
      erro = /Failed to fetch|NetworkError/i.test(e.message) ? 'Sem conexão com o servidor. Verifique sua internet.' : e.message;
    } finally {
      carregando = false; recalculando = -1;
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
    rascunho = null; erro = ''; entrada = { tipo: tipoPadrao(), texto: '', imagens: [], minis: [] };
    pagina();
  }

  function ligar() {
    $$('[data-visao]').forEach(b => b.addEventListener('click', () => trocarVisao(b.dataset.visao)));
    const irDia = d => { pararVoz(); dia = d > diaDe() ? diaDe() : d; pagina(); };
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
      pararVoz();
      const r = diario().find(x => x.id === b.dataset.editar);
      if (!r) return;
      const mini = fotos()[r.id] || null;
      rascunho = { ...r, editId: r.id, itens: r.itens.map(i => ({ ...i })), mini, minis: mini ? [mini] : [], imagens: [], observacoes: '', confianca: null };
      erro = ''; pagina(); $('.dieta-add').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }));

    if (rascunho) ligarRevisao(); else ligarEntrada();
    ligarMeta();
    ligarAgua();
    window.SUPLEMENTOS?.montar($('#dieta-suplementos'), { dia });
  }

  function ligarEntrada() {
    const atualizarBotao = () => { const b = $('#d-analisar'); if (b && !carregando) b.disabled = !window.SYNC?.usuario || (!entrada.imagens.length && entrada.texto.trim().length < 3); };
    $$('[data-tipo]').forEach(b => b.addEventListener('click', () => { entrada.tipo = b.dataset.tipo; $$('[data-tipo]').forEach(x => x.classList.toggle('ativo', x === b)); }));
    $('#d-texto').addEventListener('input', ev => { entrada.texto = ev.target.value; atualizarBotao(); });
    montarVoz({
      mic: '#d-voz', dica: '#d-voz-dica', ta: '#d-texto', label: 'refeição por voz',
      get: () => entrada.texto, set: v => { entrada.texto = v; }, aoAtualizar: atualizarBotao,
    });
    const aoEscolherFoto = async ev => {
      pararVoz();
      const arquivos = [...(ev.target.files || [])];
      ev.target.value = ''; // permite tirar/escolher a mesma foto de novo
      if (!arquivos.length) return;
      erro = '';
      for (const arq of arquivos) {
        if (entrada.imagens.length >= MAX_FOTOS) { erro = `Máximo de ${MAX_FOTOS} fotos por refeição.`; break; }
        try {
          const img = await carregarImagem(arq);
          entrada.imagens.push(paraIA(img));
          entrada.minis.push(miniatura(img));
        } catch (e) { erro = e.message; break; }
      }
      pagina();
    };
    // Dois inputs: #d-camera abre a câmera (capture) e #d-arquivo a galeria/arquivos
    $('#d-camera').addEventListener('change', aoEscolherFoto);
    $('#d-arquivo').addEventListener('change', aoEscolherFoto);
    $$('[data-remover-foto]').forEach(b => b.addEventListener('click', () => {
      const i = +b.dataset.removerFoto;
      entrada.imagens.splice(i, 1); entrada.minis.splice(i, 1); erro = ''; pagina();
    }));
    $('#d-analisar').addEventListener('click', () => { pararVoz(); rascunho = null; analisar(entrada.texto.trim(), entrada.imagens); });
    $('#d-manual').addEventListener('click', () => {
      pararVoz();
      rascunho = { tipo: entrada.tipo, titulo: '', itens: [novoItem()], origem: 'manual', mini: entrada.minis[0] || null };
      erro = ''; pagina(); $('[data-c="nome"]')?.focus();
    });
    $$('[data-repetir]').forEach(b => b.addEventListener('click', () => {
      pararVoz();
      const r = diario().find(x => x.id === b.dataset.repetir);
      if (!r) return;
      const mini = fotos()[r.id] || null;
      rascunho = { tipo: entrada.tipo, titulo: r.titulo, itens: r.itens.map(i => ({ ...i })), origem: r.origem, mini, minis: mini ? [mini] : [], imagens: [] };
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
        if (c === 'nome') {
          it.nome = inp.value;
          const b = $('[data-recalc]', tr);
          b.hidden = !nomeMudou(it);
          if (!carregando) b.innerHTML = rotuloRecalc(it);
          return;
        }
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
    $$('[data-recalc]').forEach(b => b.addEventListener('click', () => recalcularItem(+b.dataset.recalc)));
    $$('[data-rem]').forEach(b => b.addEventListener('click', () => { r.itens.splice(+b.dataset.rem, 1); if (!r.itens.length) r.itens.push(novoItem()); pagina(); }));
    $('#r-mais').addEventListener('click', () => { r.itens.push(novoItem()); pagina(); $$('[data-c="nome"]').at(-1)?.focus(); });
    const correcao = $('#r-correcao');
    if (correcao) {
      r.correcao = r.correcao || '';
      correcao.addEventListener('input', () => { r.correcao = correcao.value; });
      montarVoz({
        mic: '#r-voz', dica: '#r-voz-dica', ta: '#r-correcao', label: 'correção por voz',
        get: () => r.correcao, set: v => { r.correcao = v; },
      });
    }
    $('#r-reanalisar')?.addEventListener('click', () => {
      const corr = (r.correcao || '').trim();
      if (!corr) return $('#r-correcao')?.focus();
      pararVoz();
      analisar([r.texto, corr].filter(Boolean).join('\n'), r.imagens || []);
    });
    $('#r-salvar').addEventListener('click', salvarRascunho);
    $('#r-cancelar').addEventListener('click', () => { pararVoz(); rascunho = null; erro = ''; pagina(); });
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
  window.DIETA = { meta, metaAgua, aguaDia, totalDia, diaDe, _teste: { sequenciaAgua, AGUA_CONQUISTAS, somaDias, somarAgua, config } };
})();
