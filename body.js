// Gera o diagrama corporal em SVG (avatar moderno/flat, inspirado em mapas musculares clean).
(function () {
  const PARAMS = {
    m: { S: 52, W: 29, H: 33, ombroY: 72 },
    f: { S: 44, W: 25, H: 37, ombroY: 72 },
  };
  let uid = 0;

  // Região muscular (lado esquerdo); espelhada no render.
  function regioes(vista, { S, W, H }) {
    const s = v => 100 - S + v;
    const h = v => 100 - H + v;
    const w = v => 100 - W + v;
    const ombro = `M${s(14)},64 Q${s(-2)},66 ${s(-1)},90 Q${s(7)},94 ${s(17)},82 Z`;
    const braco = `M${s(-1)},93 Q${s(-10)},118 ${s(-6)},142 L${s(7)},142 Q${s(11)},118 ${s(16)},96 Z`;
    const antebraco = `M${s(-6)},145 L${s(7)},145 Q${s(8)},172 ${s(0)},198 L${s(-12)},198 Q${s(-15)},170 ${s(-6)},145 Z`;
    if (vista === 'frente') {
      return {
        trapezio: `M93,52 L${s(13)},66 L95,65 Z`,
        ombros: ombro,
        peitoral: `M98.5,70 L${s(18)},70 Q${s(14)},92 ${s(20)},102 Q88,108 98.5,104 Z`,
        biceps: braco,
        antebracos: antebraco,
        obliquos: `M87,110 Q${w(-1)},126 ${w(1)},152 Q${w(3)},172 ${h(7)},186 L90,182 L88,110 Z`,
        abdominais: `M88.5,108 L98.5,106 L98.5,184 Q96,189 90,184 Z`,
        quadriceps: `M${h(5)},194 L90,190 L92,204 Q90,244 95,292 L${h(11)},292 Q${h(-2)},242 ${h(5)},194 Z`,
        adutores: `M93,200 L98.5,204 L98.5,234 Q97,252 95,264 Q89,232 93,200 Z`,
        panturrilhas: `M${h(11)},304 Q${h(2)},342 ${h(12)},390 L95,390 Q99,342 95,304 Z`,
      };
    }
    return {
      trapezio: `M100,52 L${s(13)},68 L86,90 L100,114 Z`,
      ombros: ombro,
      dorsais: `M86,92 L99,116 L98.5,152 L${w(5)},152 Q${w(-1)},120 ${s(18)},86 Z`,
      triceps: braco,
      antebracos: antebraco,
      lombar: `M98.5,155 L${w(5)},155 Q${w(3)},172 ${w(7)},183 L98.5,183 Z`,
      gluteos: `M98.5,186 L${w(5)},186 Q${h(-3)},200 ${h(5)},226 Q91,236 98.5,228 Z`,
      posteriores: `M${h(5)},230 Q90,238 96,234 Q98,264 95,294 L${h(11)},294 Q${h(-1)},264 ${h(5)},230 Z`,
      panturrilhas: `M${h(11)},304 Q${h(-1)},336 ${h(10)},362 L${h(14)},390 L95,390 L96,362 Q102,334 95,304 Z`,
    };
  }

  function silhueta(vista, modelo, { S, W, H }) {
    const s = v => 100 - S + v;
    const h = v => 100 - H + v;
    const w = v => 100 - W + v;
    // Silhueta externa moderna (metade esquerda, espelhada)
    const corpo = [
      `M100,52`,
      `L${s(14)},62`,
      `Q${s(-4)},68 ${s(-10)},104`,
      `Q${s(-16)},134 ${s(-10)},160`,
      `Q${s(-8)},180 ${s(-15)},202`,
      `L${s(-4)},208`,
      `Q${s(6)},184 ${s(10)},156`,
      `Q${s(14)},132 ${s(18)},106`,
      `L${s(20)},100`,
      `Q88,110 ${w(0)},140`,
      `Q${w(-2)},168 ${w(4)},190`,
      `Q${h(-4)},210 ${h(4)},236`,
      `Q${h(-6)},266 ${h(8)},300`,
      `Q${h(2)},340 ${h(10)},366`,
      `Q${h(14)},390 ${h(28)},396`,
      `L${h(30)},406`,
      `Q${h(10)},412 ${h(2)},406`,
      `Q${h(-2)},396 ${h(8)},366`,
      `Q${h(-2)},336 ${h(4)},302`,
      `Q${h(-8)},268 ${h(-2)},236`,
      `Q${w(-6)},214 ${90},194`,
      `L100,188`,
      `Z`
    ].join(' ');
    const cabeca = `M100,10 C85,10 79,24 81,38 C83,50 90,56 100,58 C110,56 117,50 119,38 C121,24 115,10 100,10 Z`;
    const pescoco = `M90,48 Q89,56 87,64 L113,64 Q111,56 110,48 Z`;
    const mao = `M${s(-15)},202 Q${s(-22)},214 ${s(-18)},228 Q${s(-10)},232 ${s(-2)},224 L${s(-2)},206 Z`;
    const pe = `M${h(28)},396 Q${h(24)},398 ${h(22)},406 Q${h(10)},412 ${h(4)},408 L${h(8)},396 Z`;

    const cabelo = modelo === 'f'
      ? (vista === 'frente'
        ? `<path class="avatar-cabelo" d="M80,40 C77,24 83,6 100,4 C117,6 123,24 120,40 C123,58 117,76 112,86 L112,46 C108,30 100,24 100,24 C100,24 92,30 88,46 L88,86 C83,76 77,58 80,40 Z"/>`
        : `<path class="avatar-cabelo" d="M80,40 C77,22 83,4 100,2 C117,4 123,22 120,40 C125,64 120,96 114,114 L110,58 C108,50 100,46 100,46 C100,46 92,50 90,58 L86,114 C80,96 75,64 80,40 Z"/>`)
      : (vista === 'frente'
        ? `<path class="avatar-cabelo" d="M82,34 C82,18 88,8 100,8 C112,8 118,18 118,34 C112,26 106,22 100,22 C94,22 88,26 82,34 Z"/>`
        : `<path class="avatar-cabelo" d="M82,36 C82,18 88,8 100,8 C112,8 118,18 118,36 C114,32 108,30 100,30 C92,30 86,32 82,36 Z"/>`);

    const face = vista === 'frente'
      ? `<g class="avatar-face">
          <path d="M93,39 Q96,37 98,39" fill="none"/><path d="M102,39 Q104,37 107,39" fill="none"/>
          <circle cx="95" cy="36" r="1.3"/><circle cx="105" cy="36" r="1.3"/>
          <path d="M96,48 Q100,51 104,48" fill="none"/>
        </g>` : '';

    const lado = `${corpo} ${mao} ${pe}`;
    return `
      <ellipse class="avatar-sombra" cx="100" cy="410" rx="54" ry="7"/>
      <g class="avatar-base">
        <path d="${lado}"/><path d="${lado}" transform="translate(200,0) scale(-1,1)"/>
        <path d="${pescoco}"/>
        <path d="${cabeca}"/>
      </g>
      ${cabelo}
      ${face}
      <g class="avatar-contorno" fill="none">
        <path d="${lado}"/><path d="${lado}" transform="translate(200,0) scale(-1,1)"/>
        <path d="${pescoco}"/><path d="${cabeca}"/>
      </g>`;
  }

  function defs(id) {
    return `<defs>
      <radialGradient id="${id}-glowbg" cx="50%" cy="38%" r="65%">
        <stop offset="0%" stop-color="var(--acento)" stop-opacity=".16"/>
        <stop offset="100%" stop-color="var(--acento)" stop-opacity="0"/>
      </radialGradient>
    </defs>`;
  }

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
      if (muscId === 'abdominais') continue; // tratado separado para não duplicar no espelho
      musculos += `<g class="${cls(muscId)}" ${attrs(muscId)}><title>${nome(muscId)}</title>
        <path d="${d}"/><path d="${d}" transform="translate(200,0) scale(-1,1)"/></g>`;
    }
    if (vista === 'frente') {
      const abd = reg.abdominais;
      musculos += `<g class="${cls('abdomen')}" ${attrs('abdomen')}><title>${nome('abdomen')}</title>
        <path d="${abd}"/><path d="${abd}" transform="translate(200,0) scale(-1,1)"/>
        <path class="linha" d="M100,108 L100,186 M90,128 L110,128 M90,147 L110,147 M91,166 L109,166"/></g>`;
    }

    return `<svg class="corpo ${opts.interativo ? 'interativo' : ''}" viewBox="0 0 200 420" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Mapa muscular ${vista}">
      ${defs(id)}
      <ellipse class="avatar-aura" cx="100" cy="210" rx="84" ry="180" fill="url(#${id}-glowbg)"/>
      ${silhueta(vista, modelo, p)}
      <g class="musculos">${musculos}</g>
    </svg>`;
  };
})();
