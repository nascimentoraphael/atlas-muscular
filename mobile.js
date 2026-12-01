// Celular: menu "Mais" com as páginas que não cabem na barra inferior.
(function () {
  const folha = document.getElementById('mais-folha');
  const botao = document.querySelector('.nav-mais');
  const grade = folha.querySelector('.mais-grade');
  const originais = [...document.querySelectorAll('.lateral nav a.nav-sec')];
  grade.innerHTML = originais.map(a => a.outerHTML.replace('class="nav-sec', 'class="mais-item')).join('');

  function abrir(v) {
    folha.hidden = !v;
    botao.setAttribute('aria-expanded', String(v));
    document.body.classList.toggle('mais-aberto', v);
  }
  botao.addEventListener('click', () => abrir(folha.hidden));
  folha.addEventListener('click', ev => { if (ev.target.closest('[data-fechar], a')) abrir(false); });
  addEventListener('keydown', ev => { if (ev.key === 'Escape' && !folha.hidden) abrir(false); });

  // Marca "Mais" quando a página atual está dentro dele
  function marcar() {
    const ativo = originais.find(a => a.classList.contains('ativo'));
    botao.classList.toggle('ativo', !!ativo);
    grade.querySelectorAll('a').forEach(a => a.classList.toggle('ativo', a.dataset.rota === ativo?.dataset.rota));
  }
  addEventListener('hashchange', () => { abrir(false); setTimeout(marcar, 0); });
  setTimeout(marcar, 0);
})();
