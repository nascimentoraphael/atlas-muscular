import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const raiz = path.resolve(import.meta.dirname, '../..');

export function criarAmbiente({ ls = {}, agora = Date.now() } = {}) {
  const store = new Map(Object.entries(ls).map(([k, v]) => [k, JSON.stringify(v)]));
  const localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(k, String(v)); },
    removeItem: (k) => { store.delete(k); },
    clear: () => store.clear(),
    key: (i) => [...store.keys()][i] ?? null,
    get length() { return store.size; },
  };
  const noop = () => {};
  const el = () => ({ innerHTML: '', style: {}, classList: { toggle: noop, add: noop, remove: noop }, addEventListener: noop, appendChild: noop, prepend: noop, querySelector: () => null, querySelectorAll: () => [], setAttribute: noop, getAttribute: () => null, focus: noop, scrollIntoView: noop, value: '' });
  const document = {
    getElementById: () => el(),
    querySelector: () => null,
    querySelectorAll: () => [],
    createElement: () => ({ ...el(), click: noop }),
    addEventListener: noop,
    body: { classList: { toggle: noop, add: noop, remove: noop } },
  };
  const sessionStore = new Map();
  const sessionStorage = {
    getItem: (k) => (sessionStore.has(k) ? sessionStore.get(k) : null),
    setItem: (k, v) => { sessionStore.set(k, String(v)); },
    removeItem: (k) => { sessionStore.delete(k); },
  };
  const window = {
    localStorage,
    sessionStorage,
    document,
    navigator: { onLine: true, mediaDevices: {} },
    location: { hash: '#/', origin: 'http://localhost', pathname: '/', href: 'http://localhost/', search: '' },
    history: { replaceState: noop },
    matchMedia: () => ({ matches: false, addEventListener: noop }),
    addEventListener: noop,
    removeEventListener: noop,
    setTimeout: () => 0,
    clearTimeout: noop,
    setInterval: () => 0,
    clearInterval: noop,
    alert: noop,
    confirm: () => true,
    scrollTo: noop,
    URL,
    Blob,
    Date,
    Math,
    JSON,
    Object,
    Array,
    String,
    Number,
    Set,
    Map,
    Promise,
    console,
    AM: {
      toast: noop,
      render: noop,
      estado: { modelo: 'm', treinos: [] },
      minutos: () => 0,
      normalizarBiset: (x) => x,
      listaTreino: () => '',
    },
    EXTRA: { rotas: {} },
    MEDIDAS: { atuais: () => ({}) },
  };
  window.window = window;
  // localStorage também como global (código usa localStorage direto)
  const ctx = { window, document, localStorage, sessionStorage, navigator: window.navigator, location: window.location,
    history: window.history, matchMedia: window.matchMedia, setTimeout: window.setTimeout,
    clearTimeout: window.clearTimeout, setInterval: window.setInterval, clearInterval: window.clearInterval,
    alert: window.alert, confirm: window.confirm, scrollTo: noop, URL, Blob, console,
    Intl, structuredClone: typeof structuredClone === 'function' ? structuredClone : ((v) => JSON.parse(JSON.stringify(v))),
    requestAnimationFrame: noop, cancelAnimationFrame: noop,
    FileReader: class { readAsDataURL() { this.onload?.({ target: { result: '' } }); } },
    Image: class { set src(_) { setTimeout(() => this.onload?.(), 0); } },
    indexedDB: { open: () => ({ onerror: null, onsuccess: null, onupgradeneeded: null }) },
  };
  return { window, localStorage, store, ctx, agora };
}

export function carregar(arquivos, env = criarAmbiente()) {
  const { window: win, ctx } = env;
  // expõe globais no contexto (window.* e também nomes soltos usados pelos scripts)
  const sandbox = {
    ...ctx,
    window: win,
    self: win,
    globalThis: win,
    MUSCULOS: undefined, EQUIPAMENTOS: undefined, NIVEIS: undefined, EXERCICIOS: undefined, PLANOS_PRONTOS: undefined,
  };
  // aliases: scripts leem localStorage/document/etc como globais
  vm.createContext(sandbox);
  // garante que window reflete o sandbox
  sandbox.window = win;
  sandbox.globalThis = win;
  for (const arq of arquivos) {
    const cod = fs.readFileSync(path.join(raiz, arq), 'utf8');
    vm.runInContext(cod, sandbox, { filename: arq });
    // sincroniza globais que os scripts definem em window.*
    for (const k of ['MUSCULOS','EQUIPAMENTOS','NIVEIS','EXERCICIOS','PLANOS_PRONTOS','EXTRA','DIETA','SYNC','AM']) {
      if (win[k] !== undefined) sandbox[k] = win[k];
    }
  }
  return { ...env, sandbox };
}

export { raiz };
