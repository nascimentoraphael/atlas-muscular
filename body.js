// Gera o diagrama corporal em SVG (avatar estilizado, paramétrico por modelo).
(function () {
  const PARAMS = {
    m: { S: 50, W: 28, H: 32 },
    f: { S: 42, W: 24, H: 36 },
  };
  let uid = 0;

  // Caminhos do lado esquerdo do observador; o lado direito é espelhado.
  function regioes(vista, { S, W, H }) {
    const s = v => 100 - S + v; // relativo ao ombro
    const h = v => 100 - H + v; // relativo ao quadril
    const w = v => 100 - W + v; // relativo à cintura
    const ombro = `M${s(14)},64 Q${s(-4)},66 ${s(-2)},92 Q${s(8)},95 ${s(16)},82 Z`;
    const braco = `M${s(-2)},95 Q${s(-10)},118 ${s(-6)},140 L${s(6)},140 Q${s(10)},116 ${s(15)},96 Z`;
    const antebraco = `M${s(-6)},143 L${s(6)},143 Q${s(7)},170 ${s(-1)},196 L${s(-12)},196 Q${s(-15)},168 ${s(-6)},143 Z`;
    if (vista === 'frente') {
      return {
        trapezio: `M93,50 L${s(13)},65 L95,64 Z`,
        ombros: ombro,
        peitoral: `M98,68 L${s(17)},68 Q${s(12)},90 ${s(19)},100 Q87,106 98,103 Z`,
        biceps: braco,
        antebracos: antebraco,
        obliquos: `M87,108 Q${w(-1)},120 ${w(0)},150 Q${w(2)},172 ${h(6)},186 L90,182 L88,108 Z`,
        quadriceps: `M${h(4)},192 L90,188 L92,202 Q90,240 95,290 L${h(10)},290 Q${h(-4)},240 ${h(4)},192 Z`,
        adutores: `M93,198 L98.5,202 L98.5,232 Q97,250 95,262 Q89,230 93,198 Z`,
        panturrilhas: `M${h(10)},302 Q${h(2)},340 ${h(12)},388 L95,388 Q99,340 95,302 Z`,
      };
    }
    return {
      trapezio: `M100,50 L${s(13)},66 L86,88 L100,112 Z`,
      ombros: ombro,
      dorsais: `M86,90 L99,114 L98.5,150 L${w(4)},150 Q${w(-2)},118 ${s(17)},84 Z`,
      triceps: braco,
      antebracos: antebraco,
      lombar: `M98.5,153 L${w(4)},153 Q${w(2)},170 ${w(6)},181 L98.5,181 Z`,
      gluteos: `M98.5,184 L${w(4)},184 Q${h(-4)},198 ${h(4)},224 Q90,234 98.5,226 Z`,
      posteriores: `M${h(4)},228 Q90,236 96,232 Q98,262 95,292 L${h(10)},292 Q${h(-2)},262 ${h(4)},228 Z`,
      panturrilhas: `M${h(10)},302 Q${h(-2)},332 ${h(10)},360 L${h(14)},388 L95,388 L96,360 Q102,332 95,302 Z`,
    };
  }

  function baseSilhueta(vista, modelo, { S, W, H }) {
    const s = v => 100 - S + v;
    const h = v => 100 - H + v;
    const w = v => 100 - W + v;
    // Silhueta base (lado esquerdo) espelhada para dar volume ao avatar
    const braco = `M${s(12)},64 Q${s(-8)},72 ${s(-10)},108 Q${s(-14)},132 ${s(-10)},158 Q${s(-8)},178 ${s(-14)},198 L${s(0)},202 Q${s(6)},176 ${s(8)},150 Q${s(10)},126 ${s(16)},102 Q${s(20)},84 ${s(18)},68 Z`;
    const perna = `M${h(2)},184 Q${w(-2)},190 ${w(2)},214 Q${h(-6)},248 ${h(8)},292 L${h(6)},340 Q${h(-2)},372 ${h(12)},396 L${h(26)},396 Q${h(24)},368 ${h(20)},340 L${h(16)},296 Q${h(20)},248 ${h(14)},214 Q${h(10)},196 ${98.5},184 Z`;
    const tronco = `M${s(14)},62 Q${s(20)},70 88,92 Q${w(0)},120 ${w(2)},160 Q${w(4)},184 98.5,188 L98.5,62 Z`;
    const pescoco = `M91,48 Q90,56 88,64 L112,64 Q110,56 109,48 Z`;
    const cabeca = `M100,10 C84,10 78,24 80,38 C82,50 90,56 100,58 C110,56 118,50 120,38 C122,24 116,10 100,10 Z`;
    const pe = `M${h(12)},394 Q${h(4)},398 ${h(2)},406 Q${h(10)},412 ${h(30)},406 Q${h(28)},398 ${h(24)},394 Z`;
    const mao = `M${s(-14)},198 Q${s(-20)},210 ${s(-16)},224 Q${s(-8)},228 ${s(-2)},220 L${s(2)},202 Z`;

    const cabelo = modelo === 'f'
      ? (vista === 'frente'
        ? `<path class="cabelo" d="M79,40 C76,24 82,6 100,4 C118,6 124,24 121,40 C124,58 118,74 112,82 L112,44 C108,30 100,24 100,24 C100,24 92,30 88,44 L88,82 C82,74 76,58 79,40 Z"/>`
        : `<path class="cabelo" d="M79,40 C76,22 82,4 100,2 C118,4 124,22 121,40 C126,62 120,92 114,108 L110,58 C108,50 100,46 100,46 C100,46 92,50 90,58 L86,108 C80,92 74,62 79,40 Z"/>`)
      : (vista === 'frente'
        ? `<path class="cabelo" d="M82,34 C82,18 88,8 100,8 C112,8 118,18 118,34 C112,26 106,22 100,22 C94,22 88,26 82,34 Z"/>`
        : `<path class="cabelo" d="M82,36 C82,18 88,8 100,8 C112,8 118,18 118,36 C114,32 108,30 100,30 C92,30 86,32 82,36 Z"/>`);

    const face = vista === 'frente'
      ? `<g class="face" opacity=".55">
          <path d="M92,38 Q96,36 100,38 Q104,36 108,38" fill="none"/>
          <circle cx="94" cy="36" r="1.2"/><circle cx="106" cy="36" r="1.2"/>
          <path d="M96,47 Q100,50 104,47" fill="none"/>
        </g>`
      : '';

    const lado = `${braco}${perna}${mao}${pe}`;
    return `
      <g class="base">
        <ellipse cx="100" cy="406" rx="52" ry="7" class="sombra-base"/>
        <g class="silhueta">
          <path d="${tronco}"/><path d="${tronco}" transform="translate(200,0) scale(-1,1)"/>
          <path d="${lado}"/><path d="${lado}" transform="translate(200,0) scale(-1,1)"/>
          ${pescoco}
          <path d="${cabeca}"/>
        </g>
        ${cabelo}
        ${face}
        <g class="contorno">
          <path d="${cabeca}" fill="none"/>
          <path d="${pescoco}" fill="none"/>
        </g>
      </g>`;
  }

  function abdomen() {
    return `M88.5,106 L111.5,106 L110,182 Q100,192 90,182 Z`;
  }

  function defs(id) {
    return `<defs>
      <radialGradient id="${id}-aura" cx="50%" cy="42%" r="62%">
        <stop offset="0%" stop-color="var(--acento)" stop-opacity=".22"/>
        <stop offset="60%" stop-color="var(--acento)" stop-opacity=".06"/>
        <stop offset="100%" stop-color="var(--acento)" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="${id}-base" x1="0" y1="0" x2=".3" y2="1">
        <stop offset="0%" stop-color="var(--avatar-base1)"/>
        <stop offset="100%" stop-color="var(--avatar-base2)"/>
      </linearGradient>
      <linearGradient id="${id}-prim" x1="0" y1="0" x2=".2" y2="1">
        <stop offset="0%" stop-color="var(--acento2)"/>
        <stop offset="100%" stop-color="var(--acento)"/>
      </linearGradient>
      <linearGradient id="${id}-sec" x1="0" y1="0" x2=".2" y2="1">
        <stop offset="0%" stop-color="var(--sec2)"/>
        <stop offset="100%" stop-color="var(--sec)"/>
      </linearGradient>
      <filter id="${id}-glow" x="-20%" y="-10%" width="140%" height="130%">
        <feGaussianBlur stdDeviation="3" result="b"/>
        <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
      </filter>
      <filter id="${id}-soft" x="-5%" y="-2%" width="110%" height="108%">
        <feDropShadow dx="0" dy="2" stdDeviation="2" flood-color="#000" flood-opacity=".18"/>
      </filter>
    </defs>`;
  }

  /**
   * @param {'frente'|'costas'} vista
   * @param {'m'|'f'} modelo
   * @param {{primario?:string[], secundario?:string[], selecionado?:string, interativo?:boolean}} opts
   */
  window.corpoSVG = function (vista, modelo, opts = {}) {
    const id = 'av' + (++uid);
    const p = PARAMS[modelo] || PARAMS.m;
    const reg = regioes(vista, p);
    const prim = new Set(opts.primario || []);
    const sec = new Set(opts.secundario || []);
    const cls = muscId => {
      const c = ['m'];
      if (prim.has(muscId)) c.push('prim');
      else if (sec.has(muscId)) c.push('sec');
      if (opts.selecionado === muscId) c.push('sel');
      return c.join(' ');
    };
    const nome = muscId => (window.MUSCULOS[muscId] || {}).nome || muscId;
    const attrs = muscId => opts.interativo
      ? `data-m="${muscId}" tabindex="0" role="button" aria-label="${nome(muscId)}"`
      : `data-m="${muscId}"`;

    let musculos = '';
    for (const [muscId, d] of Object.entries(reg)) {
      musculos += `<g class="${cls(muscId)}" ${attrs(muscId)}><title>${nome(muscId)}</title>
        <path d="${d}"/><path d="${d}" transform="translate(200,0) scale(-1,1)"/></g>`;
    }
    if (vista === 'frente') {
      musculos += `<g class="${cls('abdomen')}" ${attrs('abdomen')}><title>${nome('abdomen')}</title>
        <path d="${abdomen()}"/>
        <path class="linha" d="M100,108 L100,184 M89,126 L111,126 M89,145 L111,145 M89.5,163 L110.5,163"/></g>`;
    }

    return `<svg class="corpo ${opts.interativo ? 'interativo' : ''}" viewBox="0 0 200 420" xmlns="http://www.w3.org/2000/svg" aria-label="Mapa muscular ${vista}">
      ${defs(id)}
      <g class="avatar-cena">
        <ellipse class="aura" cx="100" cy="205" rx="82" ry="175" fill="url(#${id}-aura)"/>
        ${baseSilhueta(vista, modelo, p)}
        <g class="musculos">${musculos}</g>
      </g>
    </svg>`;
  };
})();
