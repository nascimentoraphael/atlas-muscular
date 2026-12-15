// Gera o diagrama corporal anatômico em SVG (inspirado no estilo MuscleWiki),
// com suporte aos modos: básico (grupos musculares), avançado (anatomia detalhada)
// e articulações (foco em articulações e movimentos).
(function () {
  const PARAMS = {
    m: {
      ombroX: 48, axilaX: 68, cinturaX: 74, quadrilX: 70,
      coxaOutX: 65, joelhoOutX: 75, pantOutX: 72, tornozeloOutX: 81,
      coxaInX: 97, joelhoInX: 92, tornozeloInX: 91,
      bracoOutX: 38, cotoveloOutX: 41, antebracoOutX: 34, punhoOutX: 37,
      bracoInX: 58, cotoveloInX: 56, punhoInX: 47,
      pescocoX: 91, peitoBaseY: 105,
    },
    f: {
      ombroX: 55, axilaX: 72, cinturaX: 79, quadrilX: 66,
      coxaOutX: 62, joelhoOutX: 75, pantOutX: 73, tornozeloOutX: 82,
      coxaInX: 96.5, joelhoInX: 92, tornozeloInX: 91.5,
      bracoOutX: 46, cotoveloOutX: 48, antebracoOutX: 42, punhoOutX: 44,
      bracoInX: 63, cotoveloInX: 61, punhoInX: 53,
      pescocoX: 92.5, peitoBaseY: 103,
    },
  };

  // Metadados da anatomia muscular detalhada (modo Avançado)
  window.ANATOMIA_DETALHADA = {
    'trapezio-sup':   { nome: 'Trapézio superior',              pai: 'trapezio',     funcao: 'Elevação e rotação superior da escápula' },
    'trapezio-med':   { nome: 'Trapézio médio e romboides',     pai: 'trapezio',     funcao: 'Retração e estabilização escapular' },
    'trapezio-inf':   { nome: 'Trapézio inferior',              pai: 'trapezio',     funcao: 'Depressão e rotação superior da escápula' },
    'deltoide-ant':   { nome: 'Deltoide anterior',              pai: 'ombros',       funcao: 'Flexão e rotação interna do ombro' },
    'deltoide-lat':   { nome: 'Deltoide lateral',               pai: 'ombros',       funcao: 'Abdução do braço no plano escapular' },
    'deltoide-post':  { nome: 'Deltoide posterior',             pai: 'ombros',       funcao: 'Extensão horizontal e rotação externa do ombro' },
    'infraespinal':   { nome: 'Infraespinal (manguito)',        pai: 'ombros',       funcao: 'Rotação externa e estabilização da cabeça umeral' },
    'peitoral-sup':   { nome: 'Peitoral superior (clavicular)', pai: 'peitoral',     funcao: 'Flexão e adução horizontal superior do ombro' },
    'peitoral-med':   { nome: 'Peitoral médio e inferior',      pai: 'peitoral',     funcao: 'Adução horizontal e depressão da cintura escapular' },
    'serratil':       { nome: 'Serrátil anterior',              pai: 'obliquos',     funcao: 'Protração e estabilização da escápula contra o tórax' },
    'biceps-longa':   { nome: 'Bíceps — cabeça longa',          pai: 'biceps',       funcao: 'Flexão do cotovelo, supinação e auxílio na flexão do ombro' },
    'biceps-curta':   { nome: 'Bíceps — cabeça curta',          pai: 'biceps',       funcao: 'Flexão do cotovelo e adução horizontal' },
    'braquial':       { nome: 'Braquial',                       pai: 'biceps',       funcao: 'Flexor puro do cotovelo em qualquer pegada' },
    'triceps-longa':  { nome: 'Tríceps — cabeça longa',         pai: 'triceps',      funcao: 'Extensão do cotovelo e extensão do ombro' },
    'triceps-lat':    { nome: 'Tríceps — cabeça lateral',       pai: 'triceps',      funcao: 'Extensão potente do cotovelo' },
    'triceps-med':    { nome: 'Tríceps — cabeça medial',        pai: 'triceps',      funcao: 'Extensão do cotovelo em toda a amplitude' },
    'braquiorradial': { nome: 'Braquiorradial',                 pai: 'antebracos',   funcao: 'Flexão do cotovelo com pegada neutra (martelo)' },
    'antebraco-flex': { nome: 'Flexores do punho e dedos',      pai: 'antebracos',   funcao: 'Flexão do punho e força de pegada' },
    'antebraco-ext':  { nome: 'Extensores do punho e dedos',    pai: 'antebracos',   funcao: 'Extensão e estabilização do punho' },
    'reto-abd-sup':   { nome: 'Reto abdominal superior',        pai: 'abdomen',      funcao: 'Flexão torácica da coluna e estabilização do tronco' },
    'reto-abd-inf':   { nome: 'Reto abdominal inferior',        pai: 'abdomen',      funcao: 'Inclinação pélvica posterior e controle do core' },
    'obliquos-ext':   { nome: 'Oblíquos externos',              pai: 'obliquos',     funcao: 'Rotação, flexão lateral e antirrotação do tronco' },
    'redondo-maior':  { nome: 'Redondo maior',                  pai: 'dorsais',      funcao: 'Adução e rotação interna do ombro' },
    'latissimo':      { nome: 'Latíssimo do dorso',             pai: 'dorsais',      funcao: 'Extensão, adução e rotação interna do ombro' },
    'eretores':       { nome: 'Eretores da espinha (lombar)',   pai: 'lombar',       funcao: 'Extensão e estabilização da coluna vertebral' },
    'gluteo-medio':   { nome: 'Glúteo médio',                   pai: 'gluteos',      funcao: 'Abdução do quadril e estabilização pélvica' },
    'gluteo-maximo':  { nome: 'Glúteo máximo',                  pai: 'gluteos',      funcao: 'Extensão e rotação externa do quadril' },
    'reto-femoral':   { nome: 'Reto femoral',                   pai: 'quadriceps',   funcao: 'Extensão do joelho e flexão do quadril' },
    'vasto-lateral':  { nome: 'Vasto lateral',                  pai: 'quadriceps',   funcao: 'Extensão do joelho e suporte lateral da patela' },
    'vasto-medial':   { nome: 'Vasto medial (VMO)',             pai: 'quadriceps',   funcao: 'Extensão final do joelho e alinhamento patelar' },
    'adutores-coxa':  { nome: 'Adutores da coxa',               pai: 'adutores',     funcao: 'Adução do quadril e estabilização da pelve' },
    'biceps-femoral': { nome: 'Bíceps femoral',                 pai: 'posteriores',  funcao: 'Flexão do joelho e extensão do quadril' },
    'semitendinoso':  { nome: 'Semitendinoso / semimembranoso', pai: 'posteriores',  funcao: 'Flexão do joelho, rotação interna e extensão do quadril' },
    'tibial-ant':     { nome: 'Tibial anterior',                pai: 'panturrilhas', funcao: 'Dorsiflexão e inversão do tornozelo' },
    'gastrocnemio':   { nome: 'Gastrocnêmio (cabeças med./lat.)', pai: 'panturrilhas', funcao: 'Flexão plantar do tornozelo e auxílio na flexão do joelho' },
    'soleo':          { nome: 'Sóleo',                          pai: 'panturrilhas', funcao: 'Flexão plantar contínua, especialmente com joelho flexionado' },
  };

  // Metadados de articulações e movimentos (modo Articulações)
  window.ARTICULACOES = {
    cervical: {
      nome: 'Cervical (Pescoço)',
      tipo: 'Articulação sinovial / discos cervicais',
      vistas: ['frente', 'costas'],
      movimentos: ['Flexão', 'Extensão', 'Rotação axial', 'Inclinação lateral'],
      musculos: ['trapezio'],
      dica: 'Mantenha o pescoço neutro durante remadas, agachamentos e desenvolvimentos para evitar sobrecarga cervical.',
    },
    ombro: {
      nome: 'Ombro (Glenoumeral)',
      tipo: 'Sinovial esferoide (alta mobilidade)',
      vistas: ['frente', 'costas'],
      movimentos: ['Flexão', 'Extensão', 'Abdução', 'Adução horizontal', 'Rotação interna e externa'],
      musculos: ['ombros', 'peitoral', 'dorsais', 'trapezio'],
      dica: 'Aqueça o manguito rotador e retraia as escápulas antes de supinos e desenvolvimentos.',
    },
    cotovelo: {
      nome: 'Cotovelo',
      tipo: 'Gínglimo (dobradiça) + radioulnar',
      vistas: ['frente', 'costas'],
      movimentos: ['Flexão', 'Extensão', 'Pronação', 'Supinação'],
      musculos: ['biceps', 'triceps', 'antebracos'],
      dica: 'Evite hiperextensão brusca no final das repetições e controle a fase excêntrica.',
    },
    punho: {
      nome: 'Punho (Radiocarpal)',
      tipo: 'Elipsoide (condilar)',
      vistas: ['frente', 'costas'],
      movimentos: ['Flexão', 'Extensão', 'Desvio radial', 'Desvio ulnar'],
      musculos: ['antebracos'],
      dica: 'Mantenha o punho alinhado ao antebraço em supinos e flexões para distribuir a carga.',
    },
    coluna: {
      nome: 'Coluna Toracolombar',
      tipo: 'Sínfises intervertebrais + facetárias',
      vistas: ['frente', 'costas'],
      movimentos: ['Flexão', 'Extensão', 'Rotação', 'Inclinação lateral', 'Estabilização (antirrotação)'],
      musculos: ['abdomen', 'obliquos', 'lombar'],
      dica: 'Ative o core (bracing) antes de levantar cargas axiais como agachamento e terra.',
    },
    quadril: {
      nome: 'Quadril (Coxofemoral)',
      tipo: 'Sinovial esferoide (alta estabilidade)',
      vistas: ['frente', 'costas'],
      movimentos: ['Flexão', 'Extensão', 'Abdução', 'Adução', 'Rotação interna e externa'],
      musculos: ['gluteos', 'quadriceps', 'posteriores', 'adutores'],
      dica: 'O padrão de dobradiça de quadril (hip hinge) protege a lombar em terras e stiffs.',
    },
    joelho: {
      nome: 'Joelho',
      tipo: 'Gínglimo modificado',
      vistas: ['frente', 'costas'],
      movimentos: ['Extensão', 'Flexão'],
      musculos: ['quadriceps', 'posteriores', 'panturrilhas'],
      dica: 'Alinhe os joelhos com a ponta dos pés durante agachamentos e afundos.',
    },
    tornozelo: {
      nome: 'Tornozelo (Talocrural)',
      tipo: 'Gínglimo (dobradiça)',
      vistas: ['frente', 'costas'],
      movimentos: ['Dorsiflexão', 'Flexão plantar', 'Inversão', 'Eversão'],
      musculos: ['panturrilhas'],
      dica: 'Boa mobilidade de dorsiflexão permite agachar mais fundo sem tirar os calcanhares do chão.',
    },
  };

  let uid = 0;

  // Regiões musculares básicas (lado esquerdo; espelhadas no render)
  function regioesBasicas(vista, p) {
    const {
      ombroX, axilaX, cinturaX, quadrilX, coxaOutX, joelhoOutX, pantOutX, tornozeloOutX,
      coxaInX, joelhoInX, tornozeloInX, bracoOutX, cotoveloOutX, antebracoOutX, punhoOutX,
      bracoInX, cotoveloInX, punhoInX, pescocoX, peitoBaseY,
    } = p;

    if (vista === 'frente') {
      return {
        trapezio: {
          d: `M${pescocoX},50 Q${pescocoX - 4},60 ${ombroX + 14},64 L${ombroX + 20},68 Q${pescocoX - 2},64 ${pescocoX + 4},62 Z`,
          linhas: [],
        },
        ombros: {
          d: `M${ombroX + 14},64 Q${ombroX - 2},67 ${ombroX},88 Q${ombroX + 6},97 ${bracoInX + 2},93 Q${ombroX + 16},84 ${ombroX + 19},70 Z`,
          linhas: [`M${ombroX + 8},70 Q${ombroX + 4},82 ${ombroX + 6},92`],
        },
        peitoral: {
          d: `M98.5,69 L${ombroX + 21},70 Q${axilaX + 1},86 ${axilaX + 3},98 Q82,${peitoBaseY + 3} 98.5,${peitoBaseY - 2} Z`,
          linhas: [`M98,79 Q82,81 ${axilaX + 4},78`],
        },
        biceps: {
          d: `M${ombroX + 1},92 Q${bracoOutX - 1},118 ${cotoveloOutX + 1},142 L${cotoveloInX - 1},140 Q${bracoInX + 1},118 ${bracoInX + 2},95 Z`,
          linhas: [`M${(bracoOutX + bracoInX) / 2},98 Q${(bracoOutX + bracoInX) / 2 - 2},120 ${(cotoveloOutX + cotoveloInX) / 2},139`],
        },
        antebracos: {
          d: `M${cotoveloOutX},145 Q${antebracoOutX - 1},168 ${punhoOutX + 1},195 L${punhoInX - 1},195 Q${cotoveloInX},168 ${cotoveloInX - 1},144 Z`,
          linhas: [`M${cotoveloOutX + 5},148 Q${antebracoOutX + 6},170 ${punhoOutX + 4},192`],
        },
        obliquos: {
          d: `M${axilaX + 4},104 Q${cinturaX - 1},134 ${quadrilX + 2},178 L87,183 L86,108 Z`,
          linhas: [`M${axilaX + 5},116 L84,122`, `M${cinturaX + 2},134 L85,140`, `M${cinturaX + 1},152 L86,158`],
        },
        abdominais: {
          d: `M87.5,107 L98.5,105 L98.5,184 Q94,188 88.5,182 Z`,
          linhas: [],
        },
        quadriceps: {
          d: `M${quadrilX + 3},192 L89,191 L91,210 Q89,246 ${joelhoInX + 1},288 L${joelhoOutX + 2},288 Q${coxaOutX - 1},240 ${quadrilX + 3},192 Z`,
          linhas: [
            `M82,202 Q77,242 82,282`,
            `M88,246 Q85,268 90,284`,
          ],
        },
        adutores: {
          d: `M91.5,198 L98.5,204 L98.5,232 Q95,252 ${joelhoInX + 2},268 Q89,234 91.5,198 Z`,
          linhas: [],
        },
        panturrilhas: {
          d: `M${joelhoOutX + 2},306 Q${pantOutX - 1},338 ${tornozeloOutX + 1},384 L${tornozeloInX - 1},384 Q${joelhoInX + 3},340 ${joelhoInX},306 Z`,
          linhas: [`M${(joelhoOutX + joelhoInX) / 2},310 L${(tornozeloOutX + tornozeloInX) / 2},380`],
        },
      };
    }

    return {
      trapezio: {
        d: `M99,50 L${pescocoX - 4},62 L${ombroX + 16},67 L${axilaX + 10},88 L99,116 Z`,
        linhas: [`M99,66 L${ombroX + 20},70`, `M99,88 L${axilaX + 12},86`],
      },
      ombros: {
        d: `M${ombroX + 14},65 Q${ombroX - 2},68 ${ombroX},89 Q${ombroX + 7},97 ${bracoInX + 2},92 Q${ombroX + 16},84 ${ombroX + 19},70 Z`,
        linhas: [`M${ombroX + 8},70 Q${ombroX + 4},82 ${ombroX + 7},91`],
      },
      dorsais: {
        d: `M${axilaX + 10},90 L98.5,118 L98.5,152 L${cinturaX + 4},150 Q${axilaX - 1},122 ${ombroX + 18},88 Z`,
        linhas: [`M${axilaX + 6},102 Q84,116 97,128`, `M${cinturaX + 5},126 Q86,136 97,144`],
      },
      triceps: {
        d: `M${ombroX + 1},93 Q${bracoOutX - 1},118 ${cotoveloOutX + 1},142 L${cotoveloInX - 1},140 Q${bracoInX + 1},118 ${bracoInX + 2},94 Z`,
        linhas: [`M${(bracoOutX + bracoInX) / 2},98 Q${(bracoOutX + bracoInX) / 2},120 ${(cotoveloOutX + cotoveloInX) / 2},138`],
      },
      antebracos: {
        d: `M${cotoveloOutX},145 Q${antebracoOutX - 1},168 ${punhoOutX + 1},195 L${punhoInX - 1},195 Q${cotoveloInX},168 ${cotoveloInX - 1},144 Z`,
        linhas: [`M${cotoveloOutX + 5},148 Q${antebracoOutX + 6},170 ${punhoOutX + 4},192`],
      },
      lombar: {
        d: `M98.5,154 L${cinturaX + 4},154 Q${cinturaX + 2},170 ${quadrilX + 6},182 L98.5,182 Z`,
        linhas: [`M93,156 L93,180`],
      },
      gluteos: {
        d: `M98.5,184 L${quadrilX + 5},184 Q${coxaOutX - 1},202 ${coxaOutX + 4},226 Q88,236 98.5,226 Z`,
        linhas: [`M${quadrilX + 7},194 Q84,200 96,198`],
      },
      posteriores: {
        d: `M${coxaOutX + 4},229 Q87,238 96,232 Q97,262 ${joelhoInX + 1},290 L${joelhoOutX + 2},290 Q${coxaOutX},262 ${coxaOutX + 4},229 Z`,
        linhas: [`M84,234 L84,286`],
      },
      panturrilhas: {
        d: `M${joelhoOutX + 2},306 Q${pantOutX - 2},332 ${pantOutX + 4},356 L${tornozeloOutX + 1},384 L${tornozeloInX - 1},384 L${joelhoInX + 2},356 Q${joelhoInX + 5},332 ${joelhoInX},306 Z`,
        linhas: [`M${(joelhoOutX + joelhoInX) / 2},310 L${(joelhoOutX + joelhoInX) / 2},346`, `M${pantOutX + 5},348 Q84,358 ${joelhoInX + 1},348`],
      },
    };
  }

  // Regiões anatômicas detalhadas (modo Avançado; lado esquerdo, espelhado)
  function regioesAvancadas(vista, p) {
    const {
      ombroX, axilaX, cinturaX, quadrilX, coxaOutX, joelhoOutX, pantOutX, tornozeloOutX,
      coxaInX, joelhoInX, tornozeloInX, bracoOutX, cotoveloOutX, antebracoOutX, punhoOutX,
      bracoInX, cotoveloInX, punhoInX, pescocoX, peitoBaseY,
    } = p;

    if (vista === 'frente') {
      return {
        'trapezio-sup':   { d: `M${pescocoX},50 Q${pescocoX - 4},60 ${ombroX + 14},64 L${ombroX + 20},68 Q${pescocoX - 2},64 ${pescocoX + 4},62 Z` },
        'deltoide-ant':   { d: `M${ombroX + 14},65 L${ombroX + 19},70 Q${ombroX + 16},84 ${bracoInX + 2},93 Q${ombroX + 9},92 ${ombroX + 8},72 Z` },
        'deltoide-lat':   { d: `M${ombroX + 13},64 Q${ombroX - 2},68 ${ombroX},88 Q${ombroX + 4},96 ${ombroX + 8},93 Q${ombroX + 7},78 ${ombroX + 13},64 Z` },
        'peitoral-sup':   { d: `M98.5,69 L${ombroX + 21},70 Q${axilaX + 4},76 ${axilaX + 3},82 Q82,84 98.5,81 Z` },
        'peitoral-med':   { d: `M98.5,82 Q82,85 ${axilaX + 3},83 Q${axilaX + 2},94 ${axilaX + 3},99 Q82,${peitoBaseY + 3} 98.5,${peitoBaseY - 2} Z` },
        'serratil':       { d: `M${axilaX + 3},100 L${axilaX + 10},102 Q${cinturaX + 3},116 ${cinturaX + 5},126 L${axilaX + 2},120 Z` },
        'biceps-curta':   { d: `M${(bracoOutX + bracoInX) / 2 + 1},95 L${bracoInX + 2},95 Q${bracoInX + 1},118 ${cotoveloInX - 1},140 L${(cotoveloOutX + cotoveloInX) / 2},140 Q${(bracoOutX + bracoInX) / 2},118 ${(bracoOutX + bracoInX) / 2 + 1},95 Z` },
        'biceps-longa':   { d: `M${ombroX + 2},93 L${(bracoOutX + bracoInX) / 2},95 Q${(bracoOutX + bracoInX) / 2 - 1},118 ${(cotoveloOutX + cotoveloInX) / 2 - 1},140 L${cotoveloOutX + 3},141 Q${bracoOutX + 2},118 ${ombroX + 2},93 Z` },
        'braquial':       { d: `M${ombroX + 1},96 Q${bracoOutX - 1},118 ${cotoveloOutX},142 L${cotoveloOutX + 3},141 Q${bracoOutX + 2},118 ${ombroX + 1},96 Z` },
        'braquiorradial': { d: `M${cotoveloOutX},144 L${cotoveloOutX + 7},144 Q${antebracoOutX + 8},168 ${punhoOutX + 5},194 L${punhoOutX + 1},194 Q${antebracoOutX - 1},168 ${cotoveloOutX},144 Z` },
        'antebraco-flex': { d: `M${cotoveloOutX + 8},144 L${cotoveloInX - 1},144 Q${cotoveloInX},168 ${punhoInX - 1},194 L${punhoOutX + 6},194 Q${antebracoOutX + 9},168 ${cotoveloOutX + 8},144 Z` },
        'reto-abd-sup':   { d: `M87.5,107 L98.5,105 L98.5,146 L87.5,146 Z`, linhas: [`M88,126 L98.5,126`] },
        'reto-abd-inf':   { d: `M87.5,148 L98.5,148 L98.5,184 Q94,188 88.5,182 Z`, linhas: [`M88,165 L98.5,165`] },
        'obliquos-ext':   { d: `M${cinturaX + 5},128 L86.5,126 L86.5,182 L${quadrilX + 2},178 Q${cinturaX - 1},150 ${cinturaX + 5},128 Z` },
        'vasto-lateral':  { d: `M${quadrilX + 3},194 L82,202 Q77,242 81,284 L${joelhoOutX + 2},287 Q${coxaOutX - 1},240 ${quadrilX + 3},194 Z` },
        'reto-femoral':   { d: `M83,200 L90,196 Q90,226 88,266 L82,282 Q78,242 83,200 Z` },
        'vasto-medial':   { d: `M88.5,244 L92.5,246 Q94,270 ${joelhoInX + 1},288 L83,286 Q85,264 88.5,244 Z` },
        'adutores-coxa':  { d: `M91.5,198 L98.5,204 L98.5,232 Q95,248 ${joelhoInX + 2},266 Q89,234 91.5,198 Z` },
        'tibial-ant':     { d: `M${joelhoOutX + 2},308 L${(joelhoOutX + joelhoInX) / 2},308 L${(tornozeloOutX + tornozeloInX) / 2},382 L${tornozeloOutX + 1},384 Q${pantOutX - 1},338 ${joelhoOutX + 2},308 Z` },
        'gastrocnemio':   { d: `M${(joelhoOutX + joelhoInX) / 2 + 1},308 L${joelhoInX},308 Q${joelhoInX + 3},340 ${tornozeloInX - 1},382 L${(tornozeloOutX + tornozeloInX) / 2 + 1},382 Z` },
      };
    }

    return {
      'trapezio-sup':   { d: `M99,50 L${pescocoX - 4},62 L${ombroX + 16},67 L99,68 Z` },
      'trapezio-med':   { d: `M99,69 L${ombroX + 17},69 L${axilaX + 10},88 L99,90 Z` },
      'trapezio-inf':   { d: `M99,91 L${axilaX + 11},91 L98.5,118 Z` },
      'deltoide-lat':   { d: `M${ombroX + 13},65 Q${ombroX - 2},68 ${ombroX},89 Q${ombroX + 4},95 ${ombroX + 8},92 Q${ombroX + 7},77 ${ombroX + 13},65 Z` },
      'deltoide-post':  { d: `M${ombroX + 14},65 L${ombroX + 19},70 Q${ombroX + 16},84 ${bracoInX + 2},92 Q${ombroX + 9},92 ${ombroX + 8},73 Z` },
      'infraespinal':   { d: `M${ombroX + 18},72 L${axilaX + 9},86 L${axilaX + 3},92 L${ombroX + 15},86 Z` },
      'redondo-maior':  { d: `M${ombroX + 16},88 L${axilaX + 8},90 L${axilaX + 6},106 L${axilaX - 1},102 Z` },
      'latissimo':      { d: `M${axilaX + 7},104 L98.5,119 L98.5,152 L${cinturaX + 4},150 Q${axilaX},126 ${axilaX + 7},104 Z` },
      'triceps-lat':    { d: `M${ombroX + 1},93 L${(bracoOutX + bracoInX) / 2},95 Q${(bracoOutX + bracoInX) / 2 - 2},118 ${cotoveloOutX + 5},138 L${cotoveloOutX + 1},140 Q${bracoOutX - 1},118 ${ombroX + 1},93 Z` },
      'triceps-longa':  { d: `M${(bracoOutX + bracoInX) / 2 + 1},95 L${bracoInX + 2},94 Q${bracoInX + 1},118 ${cotoveloInX - 1},138 L${cotoveloOutX + 6},138 Q${(bracoOutX + bracoInX) / 2},118 ${(bracoOutX + bracoInX) / 2 + 1},95 Z` },
      'triceps-med':    { d: `M${cotoveloOutX + 2},139 L${cotoveloInX - 1},139 L${cotoveloInX - 2},144 L${cotoveloOutX + 1},144 Z` },
      'antebraco-ext':  { d: `M${cotoveloOutX},145 Q${antebracoOutX - 1},168 ${punhoOutX + 1},195 L${punhoInX - 1},195 Q${cotoveloInX},168 ${cotoveloInX - 1},144 Z` },
      'eretores':       { d: `M98.5,154 L${cinturaX + 4},154 Q${cinturaX + 2},170 ${quadrilX + 6},182 L98.5,182 Z` },
      'gluteo-medio':   { d: `M98.5,184 L${quadrilX + 5},184 Q${quadrilX + 2},193 ${coxaOutX + 1},199 Q82,195 98.5,194 Z` },
      'gluteo-maximo':  { d: `M98.5,195 Q82,196 ${coxaOutX + 1},200 Q${coxaOutX + 1},214 ${coxaOutX + 4},226 Q88,236 98.5,226 Z` },
      'biceps-femoral': { d: `M${coxaOutX + 4},229 L84,234 L84,289 L${joelhoOutX + 2},290 Q${coxaOutX},262 ${coxaOutX + 4},229 Z` },
      'semitendinoso':  { d: `M85,234 L96,232 Q97,262 ${joelhoInX + 1},290 L85,289 Z` },
      'gastrocnemio':   { d: `M${joelhoOutX + 2},306 Q${pantOutX - 2},332 ${pantOutX + 5},352 Q84,360 ${joelhoInX + 1},350 Q${joelhoInX + 5},332 ${joelhoInX},306 Z` },
      'soleo':          { d: `M${pantOutX + 5},354 Q84,362 ${joelhoInX + 1},352 L${tornozeloInX - 1},384 L${tornozeloOutX + 1},384 Z` },
    };
  }

  // Pontos articulares (modo Articulações)
  function pontosArticulacoes(vista, p) {
    const {
      ombroX, quadrilX, joelhoOutX, joelhoInX, tornozeloOutX, tornozeloInX,
      bracoOutX, bracoInX, punhoOutX, punhoInX,
    } = p;
    return [
      { id: 'cervical',  cx: 100, cy: 56, r: 6.5, espelho: false },
      { id: 'ombro',     cx: ombroX + 11, cy: 74, r: 7.5, espelho: true },
      { id: 'cotovelo',  cx: (bracoOutX + bracoInX) / 2, cy: 145, r: 6.5, espelho: true },
      { id: 'punho',     cx: (punhoOutX + punhoInX) / 2, cy: 196, r: 5.5, espelho: true },
      { id: 'coluna',    cx: 100, cy: vista === 'frente' ? 146 : 148, r: 7.5, espelho: false },
      { id: 'quadril',   cx: quadrilX + 13, cy: 194, r: 7.5, espelho: true },
      { id: 'joelho',    cx: (joelhoOutX + joelhoInX) / 2, cy: 296, r: 7, espelho: true },
      { id: 'tornozelo', cx: (tornozeloOutX + tornozeloInX) / 2, cy: 388, r: 5.5, espelho: true },
    ];
  }

  // Silhueta anatômica limpa (estilo MuscleWiki: traços atléticos, sem rosto cartoon)
  function silhueta(vista, modelo, p) {
    const {
      ombroX, axilaX, cinturaX, quadrilX, coxaOutX, joelhoOutX, pantOutX, tornozeloOutX,
      coxaInX, joelhoInX, tornozeloInX, bracoOutX, cotoveloOutX, antebracoOutX, punhoOutX,
      bracoInX, cotoveloInX, punhoInX, pescocoX,
    } = p;

    const corpo = [
      `M100,50`,
      `L${pescocoX},50`,
      `Q${pescocoX - 4},60 ${ombroX + 14},63`,
      `Q${ombroX - 3},67 ${ombroX - 2},92`,
      `Q${bracoOutX - 4},118 ${cotoveloOutX - 1},145`,
      `Q${antebracoOutX - 3},170 ${punhoOutX},196`,
      `L${punhoInX},198`,
      `Q${cotoveloInX + 2},170 ${cotoveloInX + 1},146`,
      `Q${bracoInX + 3},120 ${axilaX - 1},99`,
      `Q${axilaX + 2},116 ${cinturaX},148`,
      `Q${quadrilX - 2},176 ${quadrilX},192`,
      `Q${coxaOutX - 3},226 ${coxaOutX},246`,
      `Q${coxaOutX + 3},272 ${joelhoOutX},296`,
      `Q${pantOutX - 3},328 ${pantOutX + 2},356`,
      `Q${tornozeloOutX - 1},376 ${tornozeloOutX},390`,
      `L${tornozeloInX},390`,
      `Q${tornozeloInX + 2},366 ${joelhoInX + 4},336`,
      `Q${joelhoInX - 1},312 ${joelhoInX},296`,
      `Q${coxaInX - 3},248 ${coxaInX},204`,
      `L100,194`,
      `Z`,
    ].join(' ');

    const mao = `M${punhoOutX},196 Q${punhoOutX - 6},206 ${punhoOutX - 3},222 Q${punhoOutX + 2},228 ${punhoInX - 2},224 Q${punhoInX + 3},216 ${punhoInX + 2},205 L${punhoInX},198 Z`;
    const pe = `M${tornozeloOutX},390 Q${tornozeloOutX - 7},400 ${tornozeloOutX - 4},408 Q${(tornozeloOutX + tornozeloInX) / 2},412 ${tornozeloInX + 2},407 Q${tornozeloInX + 2},398 ${tornozeloInX},390 Z`;

    const jawX = modelo === 'f' ? 87.5 : 86;
    const cabeca = `M100,9 C87,9 82,20 83,33 C84,42 ${jawX},48 100,52 C${200 - jawX},48 116,42 117,33 C118,20 113,9 100,9 Z`;
    const orelha = `M83,27 C80,27 80,36 83,37`;
    const pescoco = `M${pescocoX},46 Q${pescocoX - 1},55 ${pescocoX - 3},63 L${200 - pescocoX + 3},63 Q${200 - pescocoX + 1},55 ${200 - pescocoX},46 Z`;

    const cabelo = modelo === 'f'
      ? (vista === 'frente'
        ? `<path class="avatar-cabelo" d="M82,34 C80,19 86,7 100,6 C114,7 120,19 118,34 C121,49 116,66 111,74 L112,38 C109,24 100,19 100,19 C100,19 91,24 88,38 L89,74 C84,66 79,49 82,34 Z"/>`
        : `<path class="avatar-cabelo" d="M82,34 C80,18 86,6 100,5 C114,6 120,18 118,34 C123,54 118,76 112,90 L108,52 C105,46 100,44 100,44 C100,44 95,46 92,52 L88,90 C82,76 77,54 82,34 Z"/>`)
      : (vista === 'frente'
        ? `<path class="avatar-cabelo" d="M83,29 C83,15 89,7 100,7 C111,7 117,15 117,29 C112,21 106,18 100,18 C94,18 88,21 83,29 Z"/>`
        : `<path class="avatar-cabelo" d="M83,32 C83,15 89,7 100,7 C111,7 117,15 117,32 C113,27 107,25 100,25 C93,25 87,27 83,32 Z"/>`);

    // Linhas anatômicas sutis (clavícula, esterno, joelho/patela, coluna)
    const detalhes = vista === 'frente'
      ? `<g class="avatar-detalhe" fill="none">
          <path d="M97,63 Q84,64 ${ombroX + 18},68"/><path d="M103,63 Q116,64 ${200 - (ombroX + 18)},68"/>
          <circle cx="100" cy="164" r="1"/>
          <path d="M${joelhoOutX + 5},294 Q${(joelhoOutX + joelhoInX) / 2},289 ${joelhoInX - 2},294"/>
          <path d="M${200 - (joelhoOutX + 5)},294 Q${200 - (joelhoOutX + joelhoInX) / 2},289 ${200 - (joelhoInX - 2)},294"/>
        </g>`
      : `<g class="avatar-detalhe" fill="none">
          <path d="M100,62 L100,178"/>
          <path d="M${joelhoOutX + 5},296 Q${(joelhoOutX + joelhoInX) / 2},299 ${joelhoInX - 2},296"/>
          <path d="M${200 - (joelhoOutX + 5)},296 Q${200 - (joelhoOutX + joelhoInX) / 2},299 ${200 - (joelhoInX - 2)},296"/>
        </g>`;

    const lado = `${corpo} ${mao} ${pe}`;
    return `
      <ellipse class="avatar-sombra" cx="100" cy="411" rx="52" ry="6.5"/>
      <g class="avatar-base">
        <path d="${lado}"/><path d="${lado}" transform="translate(200,0) scale(-1,1)"/>
        <path d="${pescoco}"/>
        <path d="${cabeca}"/>
      </g>
      ${cabelo}
      <g class="avatar-contorno" fill="none">
        <path d="${lado}"/><path d="${lado}" transform="translate(200,0) scale(-1,1)"/>
        <path d="${pescoco}"/><path d="${cabeca}"/>
        <path d="${orelha}"/><path d="${orelha}" transform="translate(200,0) scale(-1,1)"/>
      </g>
      ${detalhes}`;
  }

  function defs(id) {
    return `<defs>
      <radialGradient id="${id}-glowbg" cx="50%" cy="38%" r="65%">
        <stop offset="0%" stop-color="var(--acento)" stop-opacity=".14"/>
        <stop offset="100%" stop-color="var(--acento)" stop-opacity="0"/>
      </radialGradient>
    </defs>`;
  }

  function renderMusculos(reg, vista, modo, opts) {
    const prim = new Set(opts.primario || []);
    const sec = new Set(opts.secundario || []);
    const cls = (id, pai) => {
      const c = ['m'];
      if (prim.has(id) || (pai && prim.has(pai))) c.push('prim');
      else if (sec.has(id) || (pai && sec.has(pai))) c.push('sec');
      if (opts.selecionado === id) c.push('sel');
      return c.join(' ');
    };
    const nomeBasico = id => (window.MUSCULOS[id] || {}).nome || id;
    const nomeAvancado = id => (window.ANATOMIA_DETALHADA[id] || {}).nome || nomeBasico(id);
    const nome = id => modo === 'avancado' ? nomeAvancado(id) : nomeBasico(id);

    let out = '';
    for (const [id, info] of Object.entries(reg)) {
      if (id === 'abdominais') continue;
      const pai = modo === 'avancado' ? window.ANATOMIA_DETALHADA[id]?.pai : null;
      const attrs = opts.interativo
        ? `data-m="${id}"${pai ? ` data-pai="${pai}"` : ''} tabindex="0" role="button" aria-label="${nome(id)}"`
        : `data-m="${id}"${pai ? ` data-pai="${pai}"` : ''}`;
      const linhas = (info.linhas || []).map(l =>
        `<path class="linha" d="${l}"/><path class="linha" d="${l}" transform="translate(200,0) scale(-1,1)"/>`).join('');
      out += `<g class="${cls(id, pai)}" ${attrs}><title>${nome(id)}</title>
        <path d="${info.d}"/><path d="${info.d}" transform="translate(200,0) scale(-1,1)"/>${linhas}</g>`;
    }

    if (modo !== 'avancado' && vista === 'frente' && reg.abdominais) {
      const abd = reg.abdominais.d;
      const attrs = opts.interativo
        ? `data-m="abdomen" tabindex="0" role="button" aria-label="${nomeBasico('abdomen')}"`
        : `data-m="abdomen"`;
      out += `<g class="${cls('abdomen')}" ${attrs}><title>${nomeBasico('abdomen')}</title>
        <path d="${abd}"/><path d="${abd}" transform="translate(200,0) scale(-1,1)"/>
        <path class="linha" d="M100,106 L100,185 M89,125 L111,125 M88.5,145 L111.5,145 M89.5,165 L110.5,165"/></g>`;
    }
    return out;
  }

  function renderArticulacoes(vista, p, opts) {
    const pts = pontosArticulacoes(vista, p);
    const sel = opts.articulacao;
    return `<g class="articulacoes">${pts.map(pt => {
      const info = window.ARTICULACOES[pt.id] || {};
      const ativo = sel === pt.id ? ' sel' : '';
      const attrs = opts.interativo
        ? `data-j="${pt.id}" tabindex="0" role="button" aria-label="${info.nome || pt.id}"`
        : `data-j="${pt.id}"`;
      const marcador = (cx, cy, r) => `
        <circle class="art-arco" cx="${cx}" cy="${cy}" r="${r + 4.5}"/>
        <circle class="art-anel" cx="${cx}" cy="${cy}" r="${r}"/>
        <circle class="art-centro" cx="${cx}" cy="${cy}" r="2.6"/>`;
      return `<g class="art${ativo}" ${attrs}><title>${info.nome || pt.id}</title>
        ${marcador(pt.cx, pt.cy, pt.r)}
        ${pt.espelho ? marcador(200 - pt.cx, pt.cy, pt.r) : ''}
      </g>`;
    }).join('')}</g>`;
  }

  window.corpoSVG = function (vista, modelo, opts = {}) {
    const id = 'av' + (++uid);
    const p = PARAMS[modelo] || PARAMS.m;
    const modo = opts.modo || 'basico';

    let musculosHTML = '';
    let artHTML = '';
    if (modo === 'articulacoes') {
      const reg = regioesBasicas(vista, p);
      const artInfo = opts.articulacao ? window.ARTICULACOES[opts.articulacao] : null;
      const muscOpts = {
        ...opts,
        interativo: false,
        secundario: artInfo ? artInfo.musculos : (opts.secundario || []),
      };
      musculosHTML = `<g class="musculos musculos-fantasma">${renderMusculos(reg, vista, 'basico', muscOpts)}</g>`;
      artHTML = renderArticulacoes(vista, p, opts);
    } else if (modo === 'avancado') {
      const reg = regioesAvancadas(vista, p);
      musculosHTML = `<g class="musculos musculos-avancado">${renderMusculos(reg, vista, 'avancado', opts)}</g>`;
    } else {
      const reg = regioesBasicas(vista, p);
      musculosHTML = `<g class="musculos">${renderMusculos(reg, vista, 'basico', opts)}</g>`;
    }

    const classes = ['corpo', `modo-${modo}`];
    if (opts.interativo) classes.push('interativo');

    return `<svg class="${classes.join(' ')}" viewBox="0 0 200 420" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Mapa muscular ${vista}">
      ${defs(id)}
      <ellipse class="avatar-aura" cx="100" cy="210" rx="84" ry="180" fill="url(#${id}-glowbg)"/>
      ${silhueta(vista, modelo, p)}
      ${musculosHTML}
      ${artHTML}
    </svg>`;
  };
})();
