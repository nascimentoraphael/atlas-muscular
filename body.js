// Gera o diagrama corporal em SVG (desenho original, paramétrico por modelo).
(function () {
  const PARAMS = {
    m: { S: 50, W: 28, H: 32 },
    f: { S: 42, W: 24, H: 36 },
  };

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

  function estrutura(vista, modelo, { S, H }) {
    const s = v => 100 - S + v;
    const h = v => 100 - H + v;
    const lado = `
      <ellipse cx="${s(-6)}" cy="208" rx="6" ry="11"/>
      <ellipse cx="${h(12)}" cy="296" rx="8" ry="6"/>
      <ellipse cx="${h(14)}" cy="398" rx="9" ry="7"/>`;
    const cabelo = modelo === 'f'
      ? `<path class="cabelo" d="M82,30 Q80,6 100,6 Q120,6 118,30 Q122,52 112,60 L112,40 Q100,${vista === 'costas' ? 46 : 20} 88,40 L88,60 Q78,52 82,30 Z"/>`
      : `<path class="cabelo" d="M84,26 Q84,8 100,8 Q116,8 116,26 Q108,${vista === 'costas' ? 34 : 16} 100,${vista === 'costas' ? 36 : 16} Q92,${vista === 'costas' ? 34 : 16} 84,26 Z"/>`;
    const frente = vista === 'frente';
    return `
      ${frente ? cabelo : ''}
      <g class="estrutura">
        <ellipse cx="100" cy="30" rx="16" ry="20"/>
        <rect x="93" y="46" width="14" height="14" rx="4"/>
        ${lado}
        <g transform="translate(200,0) scale(-1,1)">${lado}</g>
      </g>
      ${frente ? '' : cabelo}`;
  }

  function abdomen(H) {
    return `M88.5,106 L111.5,106 L110,182 Q100,192 90,182 Z`;
  }

  /**
   * @param {'frente'|'costas'} vista
   * @param {'m'|'f'} modelo
   * @param {{primario?:string[], secundario?:string[], selecionado?:string, interativo?:boolean}} opts
   */
  window.corpoSVG = function (vista, modelo, opts = {}) {
    const p = PARAMS[modelo] || PARAMS.m;
    const reg = regioes(vista, p);
    const prim = new Set(opts.primario || []);
    const sec = new Set(opts.secundario || []);
    const cls = id => {
      const c = ['m'];
      if (prim.has(id)) c.push('prim');
      else if (sec.has(id)) c.push('sec');
      if (opts.selecionado === id) c.push('sel');
      return c.join(' ');
    };
    const nome = id => (window.MUSCULOS[id] || {}).nome || id;
    const attrs = id => opts.interativo
      ? `data-m="${id}" tabindex="0" role="button" aria-label="${nome(id)}"`
      : `data-m="${id}"`;

    let musculos = '';
    for (const [id, d] of Object.entries(reg)) {
      musculos += `<g class="${cls(id)}" ${attrs(id)}><title>${nome(id)}</title>
        <path d="${d}"/><path d="${d}" transform="translate(200,0) scale(-1,1)"/></g>`;
    }
    if (vista === 'frente') {
      musculos += `<g class="${cls('abdomen')}" ${attrs('abdomen')}><title>${nome('abdomen')}</title>
        <path d="${abdomen(p.H)}"/>
        <path class="linha" d="M100,108 L100,184 M89,126 L111,126 M89,145 L111,145 M89.5,163 L110.5,163"/></g>`;
    }
    return `<svg class="corpo ${opts.interativo ? 'interativo' : ''}" viewBox="0 0 200 410" xmlns="http://www.w3.org/2000/svg">
      ${estrutura(vista, modelo, p)}
      ${musculos}
    </svg>`;
  };
})();
