/* Cabeçalho, tema, utilidades de interface. */
(function (G) {
  const RM = G.RM;
  const PAGES = [
    ['index.html', 'Início'],
    ['final.html', 'Final'],
    ['tensoes.html', 'Tensões e Mohr'],
    ['secoes.html', 'Inércia'],
    ['simulado.html', 'Simulados'],
    ['vigas.html', 'Vigas'],
    ['porticos.html', 'Pórticos'],
    ['trelicas.html', 'Treliças']
  ];
  RM.$ = (s, r) => (r || document).querySelector(s);
  RM.$$ = (s, r) => Array.from((r || document).querySelectorAll(s));

  RM.shell = function (active) {
    const top = document.getElementById('top');
    if (!top) return;
    let nav = '';
    PAGES.forEach((p) => { nav += '<a href="' + p[0] + '"' + (p[0] === active ? ' class="on"' : '') + '>' + p[1] + '</a>'; });
    top.className = 'top';
    top.innerHTML = '<div class="top-in"><a class="brand" href="index.html">Resistência dos Materiais 1 <span class="tag">Final</span></a>' +
      '<nav class="nav">' + nav + '</nav><button class="theme-btn" id="themeBtn" title="Alternar tema claro/escuro">◐</button></div>';
    let theme = null;
    try { theme = localStorage.getItem('rm-theme'); } catch (e) { /* sem storage */ }
    if (theme) document.documentElement.setAttribute('data-theme', theme);
    RM.$('#themeBtn').onclick = () => {
      const cur = document.documentElement.getAttribute('data-theme') ||
        (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
      const nx = cur === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', nx);
      try { localStorage.setItem('rm-theme', nx); } catch (e) { /* ok */ }
    };
    if (RM.initTools) RM.initTools(active);
    // destaque da seção na barra lateral
    const links = RM.$$('.side a[href^="#"]');
    if (links.length && 'IntersectionObserver' in window) {
      const obs = new IntersectionObserver((ents) => {
        ents.forEach((en) => {
          if (en.isIntersecting) links.forEach((a) => a.classList.toggle('on', a.getAttribute('href') === '#' + en.target.id));
        });
      }, { rootMargin: '-30% 0px -60% 0px' });
      links.forEach((a) => { const t = document.getElementById(a.getAttribute('href').slice(1)); if (t) obs.observe(t); });
    }
  };

  RM.toast = function (msg) {
    const t = document.createElement('div');
    t.className = 'toast'; t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 1900);
  };
  RM.copyLink = function (hash) {
    const url = location.href.split('#')[0] + '#' + hash;
    history.replaceState(null, '', '#' + hash);
    const done = () => RM.toast('Link copiado!');
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(done, () => RM.toast(url));
    else RM.toast(url);
  };
  RM.hashParams = function () {
    const h = location.hash.replace(/^#/, '');
    const o = {};
    h.split('&').forEach((kv) => { const p = kv.split('='); if (p[0]) o[p[0]] = decodeURIComponent(p[1] || ''); });
    return o;
  };
  RM.close = (a, b) => Math.abs(a - b) <= Math.max(0.02 * Math.abs(b), 0.06);
})(window);
