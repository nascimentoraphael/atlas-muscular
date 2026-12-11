// Conta e sincronização na nuvem (Supabase) do Atlas Muscular.
(function () {
  const CFG = window.ATLAS_CONFIG || {};
  const CHAVES = ['am.historico', 'am.treinos', 'am.fav', 'am.planosUser', 'am.planoAtivo', 'am.videos', 'am.gerador', 'am.modelo', 'am.perfil', 'am.ia', 'am.iaOpcoes', 'am.medidas', 'am.diario', 'am.dieta', 'am.agua', 'am.treinosExcluidos', 'am.suplementos', 'am.suplementosTomados'];
  const $ = (s, el = document) => el.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const app = () => document.getElementById('app');
  const toast = m => window.AM?.toast(m);
  const parse = v => { try { return JSON.parse(v); } catch { return v; } };

  const configurado = !!(CFG.supabaseUrl && CFG.supabaseAnonKey && window.supabase?.createClient);
  const sb = configurado ? window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey, {
    auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  }) : null;

  let usuario = null;
  let pronto = !configurado; // sem Supabase configurado não há auth para aguardar
  let status = { tipo: 'desligado', msg: '' }; // desligado | ok | pendente | sincronizando | erro | offline
  let aplicando = false;
  let recuperandoSenha = false;

  // ---------- Metadados de sincronização ----------
  const origSet = Storage.prototype.setItem, origRem = Storage.prototype.removeItem;
  const meta = () => parse(localStorage.getItem('am.sync')) || {};
  const salvarMeta = m => origSet.call(localStorage, 'am.sync', JSON.stringify(m));

  // Detecta qualquer alteração nos dados sincronizados, venha de onde vier
  Storage.prototype.setItem = function (k, v) {
    const vigiar = this === localStorage && CHAVES.includes(k);
    const antes = vigiar ? this.getItem(k) : null;
    origSet.call(this, k, v);
    if (vigiar && antes !== String(v)) marcarAlterado();
  };
  Storage.prototype.removeItem = function (k) {
    const vigiar = this === localStorage && CHAVES.includes(k) && this.getItem(k) !== null;
    origRem.call(this, k);
    if (vigiar) marcarAlterado();
  };
  // O servidor devolve "…+00:00" e o navegador gera "…Z": compara como instante, nunca como texto
  const mesmoInstante = (a, b) => !!a && !!b && Date.parse(a) === Date.parse(b);

  // Trava contra recarregamento em loop: no máximo 2 recargas da sincronização a cada 60 s
  function recarregar() {
    const agora = Date.now();
    const r = (parse(sessionStorage.getItem('am.syncRecargas')) || []).filter(t => agora - t < 60000);
    if (r.length >= 2) { console.warn('[sync] recarga bloqueada para evitar loop'); window.AM?.render?.(); return; }
    r.push(agora); sessionStorage.setItem('am.syncRecargas', JSON.stringify(r));
    location.reload();
  }

  function marcarAlterado() {
    if (aplicando) return;
    const m = meta(); m.alteradoEm = Date.now(); salvarMeta(m);
    if (usuario) agendarEnvio();
  }
  let timer;
  function agendarEnvio() { clearTimeout(timer); definirStatus('pendente'); timer = setTimeout(enviar, 1500); }

  function definirStatus(tipo, msg = '') {
    status = { tipo, msg };
    aplicarBloqueio();
    const b = $('#conta-btn');
    if (b) {
      b.dataset.status = tipo;
      const foto = usuario && fotoPerfil();
      b.classList.toggle('com-foto', !!foto);
      b.innerHTML = foto ? `<img src="${esc(foto)}" alt="" referrerpolicy="no-referrer">` : usuario ? esc((nomeExibicao()[0] || '👤').toUpperCase()) : '👤';
      b.title = usuario
        ? { ok: 'Conta sincronizada', pendente: 'Alterações a enviar…', sincronizando: 'Sincronizando…', erro: 'Erro ao sincronizar: ' + msg, offline: 'Sem internet: sincroniza quando voltar' }[tipo] || 'Conta'
        : 'Entrar na sua conta';
    }
    const s = $('#sync-status');
    if (s) s.innerHTML = textoStatus();
  }
  function textoStatus() {
    const m = meta();
    const quando = m.ultimoSync ? new Date(m.ultimoSync).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : 'nunca';
    return ({
      ok: `✅ Sincronizado · última vez ${quando}`, pendente: '⏳ Alterações aguardando envio…', sincronizando: '🔄 Sincronizando…',
      erro: `⚠️ Erro: ${esc(status.msg)}`, offline: '📴 Sem internet. As alterações serão enviadas quando a conexão voltar.',
    })[status.tipo] || '';
  }
  // Foto do perfil (opcional): a escolhida pela pessoa; senão a do Google; null = removida de propósito
  const fotoPerfil = () => {
    const f = (parse(localStorage.getItem('am.perfil')) || {}).foto;
    return f === undefined ? usuario?.user_metadata?.avatar_url || usuario?.user_metadata?.picture || '' : f || '';
  };
  const avatarHTML = () => {
    const foto = fotoPerfil();
    return `<span class="avatar">${foto ? `<img src="${esc(foto)}" alt="Foto do perfil" referrerpolicy="no-referrer">` : esc((nomeExibicao()[0] || '?').toUpperCase())}</span>`;
  };
  // Recorta no centro e reduz para 192×192 JPEG (~10 KB), para caber na sincronização
  function reduzirFoto(arquivo) {
    return new Promise((ok, falha) => {
      const url = URL.createObjectURL(arquivo), img = new Image();
      img.onload = () => {
        const L = 192, lado = Math.min(img.naturalWidth, img.naturalHeight);
        const c = Object.assign(document.createElement('canvas'), { width: L, height: L });
        c.getContext('2d').drawImage(img, (img.naturalWidth - lado) / 2, (img.naturalHeight - lado) / 2, lado, lado, 0, 0, L, L);
        URL.revokeObjectURL(url); ok(c.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = () => { URL.revokeObjectURL(url); falha(new Error('Não consegui abrir essa imagem.')); };
      img.src = url;
    });
  }
  const nomeExibicao = () => (parse(localStorage.getItem('am.perfil')) || {}).nome || usuario?.user_metadata?.full_name || usuario?.email || '';

  // ---------- Dados ----------
  const coletar = () => Object.fromEntries(CHAVES.map(k => [k, localStorage.getItem(k) === null ? null : parse(localStorage.getItem(k))]));

  function aplicar(dados, remotoEm) {
    aplicando = true;
    for (const k of CHAVES) {
      const v = dados?.[k];
      if (v === null || v === undefined) origRem.call(localStorage, k);
      else origSet.call(localStorage, k, JSON.stringify(v));
    }
    aplicando = false;
    salvarMeta({ ...meta(), usuario: usuario.id, remotoEm, ultimoSync: Date.now(), alteradoEm: 0 });
    // O modelo salvo na conta prevalece sobre o ?model= antigo do link
    if (dados?.['am.modelo']) { const u = new URL(location.href); u.searchParams.set('model', dados['am.modelo']); history.replaceState(null, '', u); }
  }

  const porId = (a = [], b = []) => {
    const m = new Map();
    for (const x of b || []) if (x?.id) m.set(x.id, x);
    for (const x of a || []) if (x?.id) m.set(x.id, x); // local prevalece no mesmo id
    return [...m.values()];
  };
  // Registros por dia ({ 'AAAA-MM-DD': { ..., em } }): vale o mais recente de cada dia
  const porDia = (a, b) => {
    if (!a && !b) return null;
    const m = { ...(b || {}) };
    for (const [d, v] of Object.entries(a || {})) if (!m[d] || (v?.em || 0) >= (m[d]?.em || 0)) m[d] = v;
    return m;
  };
  function mesclar(local, remoto) {
    const r = remoto || {}, l = local || {};
    // Treinos excluídos em qualquer aparelho não voltam na mescla
    const excluidos = new Set([...(r['am.treinosExcluidos'] || []), ...(l['am.treinosExcluidos'] || [])]);
    const pa = l['am.planoAtivo'], pr = r['am.planoAtivo'];
    let plano = pa || pr || null;
    if (pa && pr) plano = pa.planoId === pr.planoId ? { ...pr, ...pa, feitos: { ...pr.feitos, ...pa.feitos } } : ((pa.inicio || 0) >= (pr.inicio || 0) ? pa : pr);
    return {
      'am.historico': porId(l['am.historico'], r['am.historico']).sort((a, b) => b.fim - a.fim),
      'am.treinos': porId(l['am.treinos'], r['am.treinos']).filter(t => !excluidos.has(t.id)),
      'am.treinosExcluidos': excluidos.size ? [...excluidos].slice(-500) : null,
      'am.planosUser': porId(l['am.planosUser'], r['am.planosUser']),
      'am.medidas': porId(l['am.medidas'], r['am.medidas']).sort((a, b) => a.data - b.data),
      'am.fav': [...new Set([...(r['am.fav'] || []), ...(l['am.fav'] || [])])],
      'am.videos': { ...(r['am.videos'] || {}), ...(l['am.videos'] || {}) },
      'am.planoAtivo': plano,
      'am.gerador': l['am.gerador'] ?? r['am.gerador'] ?? null,
      'am.modelo': l['am.modelo'] ?? r['am.modelo'] ?? null,
      'am.perfil': { ...(r['am.perfil'] || {}), ...(l['am.perfil'] || {}) },
      'am.ia': l['am.ia'] ?? r['am.ia'] ?? null,
      'am.iaOpcoes': l['am.iaOpcoes'] ?? r['am.iaOpcoes'] ?? null,
      'am.diario': porId(l['am.diario'], r['am.diario']).sort((a, b) => a.criado - b.criado),
      'am.dieta': l['am.dieta'] ?? r['am.dieta'] ?? null,
      'am.agua': porDia(l['am.agua'], r['am.agua']),
      'am.suplementos': porId(l['am.suplementos'], r['am.suplementos']).sort((a, b) => (a.criadoEm || 0) - (b.criadoEm || 0)),
      'am.suplementosTomados': porDia(l['am.suplementosTomados'], r['am.suplementosTomados']),
    };
  }

  // ---------- Envio e recebimento ----------
  let enviando = false;
  async function enviar() {
    if (!usuario || enviando) return;
    if (!navigator.onLine) return definirStatus('offline');
    enviando = true; definirStatus('sincronizando');
    const inicio = Date.now(), agora = new Date().toISOString();
    const { data: gravado, error } = await sb.from('dados_usuario')
      .upsert({ user_id: usuario.id, dados: coletar(), atualizado_em: agora })
      .select('atualizado_em').maybeSingle();
    enviando = false;
    if (error) return definirStatus('erro', error.message);
    const m = meta();
    salvarMeta({ ...m, usuario: usuario.id, remotoEm: gravado?.atualizado_em || agora, ultimoSync: inicio });
    definirStatus((m.alteradoEm || 0) > inicio ? 'pendente' : 'ok');
    if ((m.alteradoEm || 0) > inicio) agendarEnvio();
  }

  let ultimaPuxada = 0;
  async function puxar() {
    if (!usuario) return;
    if (!navigator.onLine) return definirStatus('offline');
    ultimaPuxada = Date.now();
    definirStatus('sincronizando');
    const { data, error } = await sb.from('dados_usuario').select('dados, atualizado_em').eq('user_id', usuario.id).maybeSingle();
    if (error) return definirStatus('erro', error.message);
    const m = meta();
    const temDadosLocais = CHAVES.some(k => !['am.modelo', 'am.gerador'].includes(k) && localStorage.getItem(k) !== null);

    // Aparelho com dados de OUTRA conta
    if (m.usuario && m.usuario !== usuario.id && temDadosLocais) {
      const trocar = confirm('Este aparelho tem dados de outra conta. Substituir pelos dados da conta que acabou de entrar?\n\n(Cancelar mantém os dados atuais sem sincronizar.)');
      if (!trocar) { await sb.auth.signOut(); return; }
      if (data) { aplicar(data.dados, data.atualizado_em); recarregar(); }
      else { CHAVES.forEach(k => origRem.call(localStorage, k)); salvarMeta({ usuario: usuario.id }); await enviar(); recarregar(); }
      return;
    }
    if (!data) { await enviar(); return; } // primeira vez nesta conta: sobe o que já existe no aparelho

    const remotoNovo = !mesmoInstante(data.atualizado_em, m.remotoEm);
    const localMudou = (m.alteradoEm || 0) > (m.ultimoSync || 0) || (!m.usuario && temDadosLocais);
    if (!remotoNovo && !localMudou) return definirStatus('ok');
    if (!remotoNovo) return enviar();
    if (!localMudou) { aplicar(data.dados, data.atualizado_em); recarregar(); return; }
    // Os dois lados mudaram: junta tudo e sobe o resultado
    aplicar(mesclar(coletar(), data.dados), data.atualizado_em);
    await enviar();
    recarregar();
  }

  // ---------- Sessão ----------
  const ROTA_LIVRE = rota => rota === 'conta' || rota === 'perfil';
  function rotaAtual() { return (location.hash.replace(/^#\/?/, '') || '').split('/')[0]; }
  function aplicarBloqueio() {
    const bloqueado = configurado && !usuario;
    document.body.classList.toggle('nao-logado', bloqueado);
  }

  if (sb) {
    sb.auth.onAuthStateChange((evento, sessao) => {
      const antes = usuario?.id;
      usuario = sessao?.user || null;
      pronto = true;
      if (evento === 'PASSWORD_RECOVERY') { recuperandoSenha = true; location.hash = '#/conta'; }
      // Limpa o ?code= do retorno do login
      const u = new URL(location.href);
      if (u.searchParams.has('code')) { u.searchParams.delete('code'); history.replaceState(null, '', u); }
      setTimeout(() => {
        definirStatus(usuario ? 'ok' : 'desligado');
        if (usuario && usuario.id !== antes && Date.now() - ultimaPuxada > 3000) puxar();
        const entrouAgora = !antes && !!usuario;
        if (!usuario) {
          if (!ROTA_LIVRE(rotaAtual())) location.hash = '#/conta';
          else { paginaConta(); window.AM?.render?.(); }
        } else if (entrouAgora && ROTA_LIVRE(rotaAtual()) && !recuperandoSenha) {
          location.hash = '#/'; // acabou de entrar: leva para o app
        } else if (location.hash.startsWith('#/ia')) {
          window.EXTRA.rotas.ia?.();
        } else {
          window.AM?.render?.();
        }
      }, 0);
    });
    // Garante liberação mesmo se o evento inicial atrasar/falhar
    sb.auth.getSession().then(({ data }) => {
      if (pronto) return;
      usuario = data?.session?.user || null;
      pronto = true;
      definirStatus(usuario ? 'ok' : 'desligado');
      if (!usuario && !ROTA_LIVRE(rotaAtual())) location.hash = '#/conta';
      else window.AM?.render?.();
    }).catch(() => { pronto = true; if (!ROTA_LIVRE(rotaAtual())) location.hash = '#/conta'; else window.AM?.render?.(); });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && usuario && Date.now() - ultimaPuxada > 30000) puxar();
    });
    addEventListener('online', () => { if (usuario) (meta().alteradoEm || 0) > (meta().ultimoSync || 0) ? enviar() : puxar(); });
    addEventListener('offline', () => usuario && definirStatus('offline'));
  }

  // ---------- Página da conta ----------
  const urlRetorno = () => location.origin + location.pathname;

  function paginaConta() {
    const el = app();
    if (!configurado) {
      el.innerHTML = `<div class="cabecalho"><h1>Conta</h1></div>
        <div class="cartao sobre"><h2>Contas ainda não ativadas</h2>
        <p>Para ter login e sincronizar treinos e progresso entre aparelhos, configure o Supabase em <code>config.js</code>.
        O passo a passo está em <code>ferramentas/SUPABASE.md</code>.</p>
        <p class="muted">Enquanto isso, tudo continua salvo neste navegador e você pode usar o backup em Progresso.</p></div>`;
      return;
    }
    if (recuperandoSenha && usuario) return telaNovaSenha();
    if (!usuario) return telaLogin();

    const perfil = parse(localStorage.getItem('am.perfil')) || {};
    const h = parse(localStorage.getItem('am.historico')) || [];
    const t = parse(localStorage.getItem('am.treinos')) || [];
    const s = parse(localStorage.getItem('am.suplementos')) || [];
    const provedor = usuario.app_metadata?.provider === 'google' ? 'Google' : 'e-mail e senha';
    el.innerHTML = `<div class="cabecalho"><h1>Minha conta</h1></div>
      <div class="conta-grade">
        <div class="cartao">
          <div class="perfil-topo">${avatarHTML()}
            <div><b>${esc(nomeExibicao())}</b><small class="muted">${esc(usuario.email)} · entrou com ${provedor}</small>
              <div class="foto-acoes">
                <label class="btn btn-mini">📷 ${fotoPerfil() ? 'Trocar foto' : 'Adicionar foto'}<input type="file" id="p-foto" accept="image/*" hidden></label>
                ${fotoPerfil() ? '<button class="btn btn-mini" id="p-foto-remover">Remover</button>' : ''}
                <small class="muted">opcional</small></div></div></div>
          <div class="campo"><label class="rotulo" for="p-nome">Nome</label>
            <input id="p-nome" class="campo-txt" value="${esc(perfil.nome || usuario.user_metadata?.full_name || '')}" placeholder="Como quer ser chamado(a)"></div>
          <div class="campo"><label class="rotulo">Modelo padrão</label>
            <div class="segmentado" id="p-modelo">
              <button data-m="m" class="${window.AM?.estado.modelo === 'm' ? 'ativo' : ''}">♂ Masculino</button>
              <button data-m="f" class="${window.AM?.estado.modelo === 'f' ? 'ativo' : ''}">♀ Feminino</button></div>
            <small class="muted">Define o boneco do mapa e os vídeos dos exercícios em todos os seus aparelhos.</small></div>
          <button class="btn btn-primario" id="p-salvar">Salvar perfil</button>
        </div>
        <div class="cartao">
          <h3>Sincronização</h3>
          <p id="sync-status">${textoStatus()}</p>
          <p class="muted">Ficam salvos na sua conta: ${h.length} treinos registrados, ${t.length} treinos montados, ${(parse(localStorage.getItem('am.medidas')) || []).length} medições corporais, ${(parse(localStorage.getItem('am.diario')) || []).length} refeições no diário, <span id="sync-sup-count">${s.length}</span> suplementos, planos, favoritos, vídeos fixados (links do YouTube) e preferências.
          Vídeos enviados do computador ficam só neste aparelho.</p>
          <div class="acoes">
            <button class="btn" id="sync-agora">🔄 Sincronizar agora</button>
            <button class="btn" id="sair">Sair</button>
          </div>
          <details><summary class="muted">Zona de perigo</summary>
            <p class="muted">Apaga da nuvem todos os dados desta conta. Os dados deste aparelho não são apagados.</p>
            <button class="btn" id="apagar-nuvem">🗑️ Apagar meus dados da nuvem</button></details>
        </div>
      </div>`;
    definirStatus(status.tipo, status.msg);
    $('#p-modelo').addEventListener('click', ev => {
      const b = ev.target.closest('[data-m]'); if (!b) return;
      document.querySelector(`.seletor-modelo [data-modelo="${b.dataset.m}"]`)?.click();
      location.hash = '#/conta';
    });
    const salvarFoto = foto => {
      localStorage.setItem('am.perfil', JSON.stringify({ ...(parse(localStorage.getItem('am.perfil')) || {}), foto }));
      definirStatus(status.tipo, status.msg); paginaConta();
    };
    $('#p-foto').addEventListener('change', async ev => {
      const f = ev.target.files[0]; if (!f) return;
      if (!f.type.startsWith('image/')) return toast('Escolha um arquivo de imagem');
      if (f.size > 20e6) return toast('Imagem muito grande (máx. 20 MB)');
      try { salvarFoto(await reduzirFoto(f)); toast('Foto atualizada'); } catch (e) { toast(e.message); }
    });
    $('#p-foto-remover')?.addEventListener('click', () => { salvarFoto(null); toast('Foto removida'); });
    $('#p-salvar').addEventListener('click', () => {
      localStorage.setItem('am.perfil', JSON.stringify({ ...(parse(localStorage.getItem('am.perfil')) || {}), nome: $('#p-nome').value.trim() }));
      toast('Perfil salvo'); paginaConta();
    });
    $('#sync-agora').addEventListener('click', async () => { await enviar(); await puxar(); toast('Sincronizado'); });
    $('#sair').addEventListener('click', async () => {
      if ((meta().alteradoEm || 0) > (meta().ultimoSync || 0)) await enviar();
      const limpar = confirm('Sair da conta.\n\nOK = também apagar os dados deste aparelho (recomendado em aparelho compartilhado).\nCancelar = sair e manter os dados aqui.');
      await sb.auth.signOut();
      if (limpar) { CHAVES.forEach(k => origRem.call(localStorage, k)); origRem.call(localStorage, 'am.sync'); origRem.call(localStorage, 'am.sessao'); origRem.call(localStorage, 'am.diarioFotos'); location.hash = '#/'; location.reload(); }
      else { salvarMeta({ ...meta(), usuario: null }); location.hash = '#/'; }
    });
    $('#apagar-nuvem').addEventListener('click', async () => {
      if (!confirm('Apagar TODOS os seus dados da nuvem? Isso não pode ser desfeito.')) return;
      const { error } = await sb.from('dados_usuario').delete().eq('user_id', usuario.id);
      if (error) return toast('Erro: ' + error.message);
      salvarMeta({ ...meta(), remotoEm: null, ultimoSync: 0 });
      toast('Dados apagados da nuvem. Eles serão enviados de novo na próxima alteração.');
    });
  }

  function telaLogin(modo = 'entrar') {
    app().innerHTML = `<div class="login-wrap">
      <div class="cartao login">
        <h1>${modo === 'entrar' ? 'Entrar' : modo === 'criar' ? 'Criar conta' : 'Recuperar senha'}</h1>
        <p class="muted">${modo === 'recuperar' ? 'Enviaremos um link para você criar uma nova senha.' : 'Sua conta guarda treinos, progresso e planos, e sincroniza entre seus aparelhos.'}</p>
        ${modo !== 'recuperar' ? `<button class="btn google" id="google" type="button"><span>G</span> Continuar com Google</button>
          <div class="ou"><span>ou</span></div>` : ''}
        <form id="f-login">
          <label class="rotulo" for="l-email">E-mail</label>
          <input id="l-email" class="campo-txt" type="email" autocomplete="email" required>
          ${modo !== 'recuperar' ? `<label class="rotulo" for="l-senha">Senha</label>
            <input id="l-senha" class="campo-txt" type="password" autocomplete="${modo === 'criar' ? 'new-password' : 'current-password'}" minlength="6" required>` : ''}
          <button class="btn btn-primario" style="width:100%;justify-content:center;margin-top:14px">
            ${modo === 'entrar' ? 'Entrar' : modo === 'criar' ? 'Criar conta' : 'Enviar link'}</button>
        </form>
        <p id="l-msg" class="muted"></p>
        <div class="login-links">
          ${modo !== 'entrar' ? '<a href="#" data-modo="entrar">Já tenho conta</a>' : '<a href="#" data-modo="criar">Criar uma conta</a>'}
          ${modo === 'entrar' ? '<a href="#" data-modo="recuperar">Esqueci minha senha</a>' : ''}
        </div>
        ${localStorage.getItem('am.historico') ? '<p class="muted login-nota">Os treinos que você já tem neste aparelho serão adicionados à sua conta.</p>' : ''}
      </div></div>`;
    const msg = $('#l-msg');
    app().querySelectorAll('[data-modo]').forEach(a => a.addEventListener('click', ev => { ev.preventDefault(); telaLogin(a.dataset.modo); }));
    $('#google')?.addEventListener('click', async () => {
      const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: urlRetorno() } });
      if (error) msg.textContent = traduzir(error.message);
    });
    $('#f-login').addEventListener('submit', async ev => {
      ev.preventDefault();
      const email = $('#l-email').value.trim(), senha = $('#l-senha')?.value;
      msg.textContent = 'Aguarde…';
      let r;
      if (modo === 'entrar') r = await sb.auth.signInWithPassword({ email, password: senha });
      else if (modo === 'criar') r = await sb.auth.signUp({ email, password: senha, options: { emailRedirectTo: urlRetorno() } });
      else r = await sb.auth.resetPasswordForEmail(email, { redirectTo: urlRetorno() });
      if (r.error) { msg.textContent = '⚠️ ' + traduzir(r.error.message); return; }
      if (modo === 'criar' && !r.data.session) msg.textContent = '📧 Conta criada! Confirme pelo link enviado ao seu e-mail e depois entre.';
      else if (modo === 'recuperar') msg.textContent = '📧 Se o e-mail estiver cadastrado, você receberá o link em instantes.';
      else { toast('Bem-vindo(a)!'); }
    });
  }

  function telaNovaSenha() {
    app().innerHTML = `<div class="login-wrap"><div class="cartao login"><h1>Nova senha</h1>
      <form id="f-senha"><label class="rotulo" for="n-senha">Nova senha</label>
      <input id="n-senha" class="campo-txt" type="password" minlength="6" autocomplete="new-password" required>
      <button class="btn btn-primario" style="width:100%;justify-content:center;margin-top:14px">Salvar nova senha</button></form>
      <p id="n-msg" class="muted"></p></div></div>`;
    $('#f-senha').addEventListener('submit', async ev => {
      ev.preventDefault();
      const { error } = await sb.auth.updateUser({ password: $('#n-senha').value });
      if (error) { $('#n-msg').textContent = '⚠️ ' + traduzir(error.message); return; }
      recuperandoSenha = false; toast('Senha alterada'); paginaConta();
    });
  }

  function traduzir(m) {
    const t = {
      'Invalid login credentials': 'E-mail ou senha incorretos.',
      'Email not confirmed': 'Confirme seu e-mail pelo link que enviamos antes de entrar.',
      'User already registered': 'Já existe uma conta com este e-mail.',
      'Password should be at least 6 characters': 'A senha precisa ter pelo menos 6 caracteres.',
      'Unsupported provider: provider is not enabled': 'O login com Google ainda não foi ativado no Supabase.',
    };
    for (const [en, pt] of Object.entries(t)) if (m.includes(en)) return pt;
    if (/rate limit/i.test(m)) return 'Muitas tentativas. Aguarde um pouco e tente de novo.';
    return m;
  }

  window.EXTRA.rotas.conta = window.EXTRA.rotas.perfil = paginaConta;
  window.SYNC = { configurado, mesclar, sb, get usuario() { return usuario; }, get pronto() { return pronto; } };
  document.addEventListener('DOMContentLoaded', () => definirStatus(status.tipo));
  if (document.readyState !== 'loading') setTimeout(() => definirStatus(status.tipo), 0);
})();
