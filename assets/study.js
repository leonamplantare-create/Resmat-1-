/* Modo estudo: exemplos, passo a passo e treino para vigas, pórticos e treliças. */
(function (G) {
  const RM = G.RM, $ = RM.$, F = RM.fmt;
  const mname = (model, k) => RM.memberName(model, k);
  const nname = (model, n) => RM.nodeName(model, n);

  function figBox(svg, cap) { return '<div class="figbox">' + (cap ? '<div class="figcap">' + cap + '</div>' : '') + svg + '</div>'; }

  /* ---------- textos por membro ---------- */
  function memberLoadTxt(model, k) {
    const w = model.members[k].w;
    if (!w || (!w.x && !w.y)) return null;
    return (w.y ? F(Math.abs(w.y)) + ' kN/m ' + (w.y < 0 ? '↓' : '↑') : F(Math.abs(w.x)) + ' kN/m ' + (w.x > 0 ? '→' : '←'));
  }
  function hasPy(sol, k) { return Math.abs(sol.members[k].py) > 1e-9; }

  function textN(model, sol) {
    let h = '<p>Em cada barra, o esforço normal é a soma das forças <b>na direção da barra</b> de um dos lados do corte. Tração é positiva (+) e compressão é negativa (−).</p><table class="tbl"><tr><th>Barra</th><th class="num">N início</th><th class="num">N fim</th><th>Situação</th></tr>';
    sol.members.forEach((m, k) => {
      const st = Math.abs(m.N0) < 0.005 && Math.abs(m.NL) < 0.005 ? 'sem normal' : (m.N0 + m.NL) / 2 > 0 ? 'tração' : 'compressão';
      h += '<tr><td>' + mname(model, k) + '</td><td class="num">' + F(m.N0) + '</td><td class="num">' + F(m.NL) + '</td><td>' + st + (Math.abs(m.px) > 1e-9 ? ' (varia: carga ao longo da barra)' : '') + '</td></tr>';
    });
    return h + '</table>';
  }
  function textV(model, sol) {
    let h = '<p>Regra: <b>carga distribuída → V inclinado</b> (a inclinação é a própria carga q). <b>Sem carga distribuída → V constante</b>. Cada <b>força concentrada ou reação</b> provoca um <b>salto</b> do mesmo tamanho no V.</p><ul class="tight">';
    sol.members.forEach((m, k) => {
      const lt = memberLoadTxt(model, k);
      if (hasPy(sol, k)) h += '<li><b>' + mname(model, k) + '</b> (' + F(m.L) + ' m, q = ' + lt + '): V <b>linear</b> de ' + F(m.V0) + ' até ' + F(m.VL) + ' kN.</li>';
      else h += '<li><b>' + mname(model, k) + '</b> (' + F(m.L) + ' m, sem carga distribuída): V <b>constante</b> = ' + F(m.V0) + ' kN.</li>';
    });
    return h + '</ul>';
  }
  function textM(model, sol) {
    let h = '<p>Regra: <b>carga distribuída → M parabólico</b>; <b>sem carga distribuída → M reto</b> (linear). O M é desenhado do <b>lado tracionado</b>. Nas <b>rótulas e extremidades livres ou articuladas, M = 0</b>. O <b>Mmáx</b> do trecho acontece onde <b>V = 0</b>.</p><ul class="tight">';
    sol.members.forEach((m, k) => {
      const nm = mname(model, k);
      if (hasPy(sol, k)) {
        h += '<li><b>' + nm + '</b>: <b>parábola</b>, de ' + F(m.M0) + ' a ' + F(m.ML) + ' kN·m.';
        if (m.ext) {
          const q = m.py, d0 = m.ext.s;
          h += '<div class="eq">d₀ = V₀/|q| = ' + F(Math.abs(m.V0)) + '/' + F(Math.abs(q)) + ' = ' + F(d0) + ' m</div>';
          h += '<div class="eq">Mmáx = M₀ + V₀·d₀ + q·d₀²/2 = ' + F(m.M0) + ' + ' + F(m.V0) + '×' + F(d0) + ' + (' + F(q) + ')×' + F(d0) + '²/2 = <b>' + F(m.ext.M) + ' kN·m</b></div>';
          h += '<span class="muted small">Pela área do cortante: M₀ + (V₀·d₀)/2 = ' + F(m.M0) + ' + ' + F(m.V0 * d0 / 2) + ' = ' + F(m.M0 + m.V0 * d0 / 2) + '.</span>';
        } else h += ' <span class="muted">(V não zera dentro do trecho: o maior valor está numa das pontas)</span>';
        h += '</li>';
      } else {
        h += '<li><b>' + nm + '</b>: <b>reta</b>, de ' + F(m.M0) + ' a ' + F(m.ML) + ' kN·m (variação = V × L = ' + F(m.V0) + ' × ' + F(m.L) + ' = ' + F(m.V0 * m.L) + ').</li>';
      }
    });
    h += '</ul><p class="muted small">Sinal dos valores da lista: + traciona o lado de baixo da viga (ou o lado de dentro do pilar, no sentido de percorrer a barra do 1º para o 2º nó). No desenho o diagrama fica sempre do lado tracionado.</p>';
    return h;
  }

  function reactionsHTML(model, sol) {
    const r = RM.reactionSteps(model, sol);
    let h = '<p>Arbitre H para a direita (→) e V para cima (↑). Se o resultado der negativo, o sentido real é o contrário.</p>';
    r.eqs.forEach((e) => { h += '<div class="eq-t">' + e.title + '</div><div class="eq">' + e.eq + '</div>'; });
    h += '<div class="eq-t">Resultados</div>';
    r.res.forEach((x) => { if (Math.abs(x.v) > 1e-6 || /V/.test(x.sym)) h += '<div class="res">' + x.txt + '</div>'; });
    return h;
  }

  function teachReactions(model, sol, fig) {
    const T = RM.reactionTeach(model, sol);
    const out = [];
    out.push({ k: 'Reações 1', t: 'O que cada apoio segura', h: T.intro, fig: fig({}) });
    if (T.res) out.push({ k: 'Reações 2', t: 'Troque as cargas distribuídas por uma força', h: T.res, fig: fig({}) });
    T.steps.forEach((s, i) => out.push({ k: 'Reações ' + (out.length + 1), t: s.title, h: '<div class="eq-t">' + s.eqTitle + '</div>' + s.html, fig: fig({}) }));
    out.push({ k: 'Reações: conferência', t: 'Confira antes de seguir', h: T.leftHtml + T.check + '<p><b>Reações:</b> ' + T.results + '</p>' + (model.type === 'truss' ? '<p class="note">As reações devem “segurar” as cargas, ficando em sentido contrário a elas no conjunto. Na 3ª prova esse foi o 1º erro plantado.</p>' : ''), fig: fig({ reactions: sol.reactions }) });
    return out;
  }

  /* ---------- passos ---------- */
  function buildSteps(ctx) {
    const { model, sol } = ctx;
    const st = [];
    const W = 640;
    const loadsList = () => {
      let h = '<ul class="tight">';
      (model.loads || []).forEach((l) => {
        if (l.Fx) h += '<li>' + F(Math.abs(l.Fx)) + ' kN ' + (l.Fx > 0 ? '→' : '←') + ' no nó ' + nname(model, l.n) + '</li>';
        if (l.Fy) h += '<li>' + F(Math.abs(l.Fy)) + ' kN ' + (l.Fy < 0 ? '↓' : '↑') + ' no nó ' + nname(model, l.n) + '</li>';
      });
      model.members.forEach((m, k) => { const t = memberLoadTxt(model, k); if (t) h += '<li>' + t + ' na barra ' + mname(model, k) + ' (resultante ' + F(Math.hypot(m.w.x, m.w.y) * sol.members[k].L) + ' kN no meio)</li>'; });
      (model.supports || []).forEach((s) => { h += '<li>Apoio ' + (s.type === 'pin' ? 'fixo (2º gênero: H e V)' : s.type === 'fixed' ? 'engaste (H, V e M)' : 'móvel (1º gênero: só ' + (s.dir === 'x' ? 'H' : 'V') + ')') + ' em ' + nname(model, s.n) + '</li>'; });
      if ((model.hinges || []).length) h += '<li>Rótula em ' + model.hinges.map((n) => nname(model, n)).join(', ') + ': M = 0 ali (equação extra)</li>';
      return h + '</ul>';
    };
    const fig = (o) => RM.draw(model, Object.assign({ width: W }, o));
    if (model.type === 'truss') {
      st.push({ k: 'Estrutura', t: 'Leia a treliça', h: '<p>Treliça: barras retas ligadas por rótulas, cargas só nos nós ⇒ cada barra só tem <b>esforço normal</b> (tração + ou compressão −).</p>' + loadsList(), fig: fig({}) });
      const nb = model.members.length, nn = model.nodes.length;
      let nr = 0; model.supports.forEach((s) => { nr += s.type === 'pin' ? 2 : s.type === 'fixed' ? 3 : 1; });
      let geo = RM.trussGeometry(model).map((g) => '<li>' + g.name + ': ' + F(g.dx) + ' × ' + F(g.dy) + ' ⇒ L = ' + F(g.L) + ' m; sen θ = ' + F(g.sin, 3) + '; cos θ = ' + F(g.cos, 3) + '</li>').join('');
      st.push({
        k: 'Classificação e geometria', t: 'Confira se é isostática',
        h: '<div class="eq">2n = 2 × ' + nn + ' = ' + 2 * nn + ' &nbsp;|&nbsp; b + r = ' + nb + ' + ' + nr + ' = ' + (nb + nr) + '</div><p>' + (2 * nn === nb + nr ? '2n = b + r ⇒ <b>isostática</b> (desde que bem vinculada).' : 2 * nn > nb + nr ? '2n > b + r ⇒ hipostática.' : '2n < b + r ⇒ hiperestática.') + '</p>' +
          (geo ? '<p>Barras inclinadas (sen e cos a partir dos catetos):</p><ul class="tight">' + geo + '</ul>' : '<p>Não há barras inclinadas.</p>'),
        fig: fig({})
      });
      teachReactions(model, sol, fig).forEach((s) => st.push(s));
      const ts = RM.trussSteps(model, sol);
      const N = sol.members.map((m) => m.N0);
      const known = new Set();
      ts.forEach((s, i) => {
        let h = '<p><b>Por que o nó ' + s.node + '?</b> Num nó só temos 2 equações (ΣFx = 0 e ΣFy = 0), então só dá para achar <b>2 barras de cada vez</b>. No nó ' + s.node + ' as barras que ainda não sabemos são: <b>' + s.unk.join(' e ') + '</b>' + (s.unk.length === 1 ? ' (só uma!)' : '') + '.</p>';
        h += '<ul class="tight small">' + (s.ext.length ? '<li>Forças externas no nó: ' + s.ext.join(', ') + '.</li>' : '<li>Nenhuma carga ou reação neste nó.</li>') +
          (s.kn.length ? '<li>Barras que já sabemos (dos nós anteriores): ' + s.kn.join(', ') + '.</li>' : '') +
          '<li>Truque: fingimos que toda barra desconhecida está <b>tracionada</b>, ou seja, “puxando” o nó na direção da barra. Ela entra na conta com o cos (parte horizontal) e o sen (parte vertical) do ângulo, com sinal + se a barra sai do nó para a direita/para cima e − se sai para a esquerda/para baixo.</li></ul>';
        s.lines.forEach((l) => { h += '<div class="eq">' + l + '</div>'; });
        h += '<p class="small">Resolvendo (se uma equação só tem uma incógnita, comece por ela):</p>';
        s.res.forEach((r) => { h += '<div class="res">' + r + '</div>'; });
        h += '<p class="small muted">Deu positivo ⇒ a barra realmente puxa o nó (tração). Deu negativo ⇒ ela empurra (compressão).</p>';
        model.members.forEach((m, k) => { if (s.res.some((r) => r.indexOf('F<sub>' + mname(model, k) + '</sub>') === 0)) known.add(k); });
        const NN = N.map((v, k) => (known.has(k) ? v : NaN));
        const hl = new Set(); model.members.forEach((m, k) => { if (nname(model, m.i) === s.node || nname(model, m.j) === s.node) hl.add(k); });
        st.push({ k: 'Nó ' + s.node, t: 'Equilíbrio do nó ' + s.node, h, fig: RM.draw(model, { width: W, reactions: sol.reactions, highlight: hl, truss: { N: NN, names: false } }), trussPartial: true });
      });
      let tb = '<table class="tbl"><tr><th>Barra</th><th class="num">N (kN)</th><th>Situação</th></tr>';
      N.forEach((v, k) => { tb += '<tr><td>' + mname(model, k) + '</td><td class="num">' + F(v) + '</td><td>' + (Math.abs(v) < 0.005 ? 'barra nula' : v > 0 ? 'tração (T)' : 'compressão (C)') + '</td></tr>'; });
      tb += '</table>';
      st.push({ k: 'Resultado', t: 'Esforços em todas as barras', h: '<p class="small muted">Azul = tração (+) · Vermelho = compressão (−).</p><div class="scroll-x">' + tb + '</div>', fig: fig({ reactions: sol.reactions, truss: { N, names: true } }) });
      return st;
    }
    const D = RM.diagrams(model, sol);
    st.push({ k: 'Estrutura', t: 'Leia a estrutura e as cargas', h: loadsList() + '<p class="muted small">Dica: substitua cada carga distribuída pela resultante (q × comprimento) no meio do trecho só para calcular as reações.</p>', fig: fig({}) });
    teachReactions(model, sol, fig).forEach((s) => st.push(s));
    const anyN = sol.members.some((m) => Math.abs(m.N0) > 0.005 || Math.abs(m.NL) > 0.005);
    if (anyN || model.type === 'frame') st.push({ k: 'Esforço normal', t: 'Diagrama de N', h: '<p><b>O que é N?</b> É a força que tenta <b>esticar</b> (tração, +) ou <b>esmagar</b> (compressão, −) a barra no sentido do comprimento dela. Para achar: corte a barra e some as forças <b>na direção da barra</b> de um dos lados.</p><p class="small">Dica de pórtico: no pilar, o N costuma ser a reação vertical do pé (pilar comprimido quando a reação sobe). Na viga, o N é a soma das forças horizontais de um lado.</p>' + textN(model, sol), fig: fig({ reactions: sol.reactions, loads: false, diagram: { kind: 'N', data: D } }) });
    if (model.type === 'beam') {
      const wk = RM.beamWalk(model, sol);
      const intro = '<p><b>O que é V?</b> É o quanto a viga “quer escorregar” num corte: a soma das forças verticais <b>à esquerda</b> do corte. O jeito mais fácil é <b>andar da esquerda para a direita</b> anotando o que acontece.</p>';
      st.push({ k: 'Cortante (andando)', t: 'Construindo o V passo a passo', h: intro + '<ol class="tight">' + wk.V.map((x) => '<li>' + x + '</li>').join('') + '</ol>', fig: fig({ loads: true, diagram: { kind: 'V', data: D } }) });
      const intro2 = '<p><b>O que é M?</b> É o quanto a viga “quer dobrar” no corte. Regra de ouro: <b>o M muda o tanto da área do diagrama de V</b>. Área positiva faz o M subir; área negativa faz descer. Andamos de novo da esquerda para a direita:</p>';
      st.push({ k: 'Momento (andando)', t: 'Construindo o M passo a passo', h: intro2 + '<ol class="tight">' + wk.M.map((x) => '<li>' + x + '</li>').join('') + '</ol><p class="small muted">No desenho, M positivo (viga “sorrindo”, tracionada embaixo) fica embaixo e M negativo (viga “triste”, tracionada em cima) fica em cima.</p>', fig: fig({ loads: false, diagram: { kind: 'M', data: D } }) });
    } else {
      st.push({ k: 'Esforço cortante', t: 'Diagrama de V', h: '<p><b>O que é V?</b> É a força que tenta “cortar” a barra, perpendicular a ela. Em cada barra, imagine que você está andando do 1º nó para o 2º: forças perpendiculares fazem o V pular, e carga distribuída faz o V ir mudando aos poucos.</p>' + textV(model, sol), fig: fig({ loads: false, diagram: { kind: 'V', data: D } }) });
      st.push({ k: 'Momento fletor', t: 'Diagrama de M', h: '<p><b>O que é M?</b> É o quanto a barra “quer dobrar”. Em cada barra o M muda o tanto da <b>área do V</b>. Nos cantos do pórtico, o momento que chega por uma barra <b>continua</b> na outra (o nó precisa ficar em equilíbrio).</p>' + textM(model, sol), fig: fig({ loads: false, diagram: { kind: 'M', data: D } }) });
    }
    st.push({
      k: 'Conferência', t: 'Checklist antes de entregar',
      h: '<ul class="tight"><li>ΣFx, ΣFy e ΣM fecham com as reações encontradas?</li><li>V tem salto igual a cada força concentrada ou reação?</li><li>Onde há q, V é inclinado e M é parábola; onde não há, V é constante e M é reto.</li><li>M = 0 nas rótulas, extremidades livres e apoios articulados de ponta.</li><li>Nos nós de 2 barras de pórtico, o M que chega numa barra é o mesmo que sai na outra.</li><li>Mmáx = onde V = 0 (use M₀ + V₀·d₀ + q·d₀²/2).</li></ul>',
      fig: '<div class="figs2">' + figBox(fig({ diagram: { kind: 'V', data: D }, loads: false, dims: false, width: 520 }), 'Cortante') + figBox(fig({ diagram: { kind: 'M', data: D }, loads: false, dims: false, width: 520 }), 'Momento') + '</div>', rawFig: true
    });
    return st;
  }

  /* ---------- laboratório ---------- */
  function Lab(root, kind) {
    this.root = root; this.kind = kind; this.i = 0; this.steps = []; this.ctx = null;
    root.innerHTML = '<div class="row" style="justify-content:space-between;margin-bottom:10px"><div><div class="pill new" id="labSrc"></div><h3 id="labTitle" style="margin:6px 0 0"></h3></div>' +
      '<div class="row"><select id="labTpl"></select><button class="btn sm" id="labRnd">🎲 Aleatório</button><button class="btn sm" id="labShare">🔗 Copiar link</button></div></div>' +
      '<div class="lab"><div id="labFig"></div><div><div class="stepbox"><div class="k" id="labK"></div><h3 id="labT"></h3><div id="labH"></div></div>' +
      '<div class="dots" id="labDots"></div><div class="row"><button class="btn" id="labPrev">◀ Anterior</button><button class="btn pri" id="labNext">Próximo ▶</button><button class="btn" id="labAll">Mostrar tudo</button><button class="btn" id="labTrain">✍️ Treinar este</button></div></div></div>' +
      '<div id="labAllBox" class="hide" style="margin-top:16px"></div>';
    const tpl = $('#labTpl', root);
    tpl.innerHTML = '<option value="">Modelo: qualquer</option>' + Object.entries(RM.GEN[kind].templates).map((e) => '<option value="' + e[0] + '">' + e[1] + '</option>').join('');
    $('#labPrev', root).onclick = () => this.go(this.i - 1);
    $('#labNext', root).onclick = () => this.go(this.i + 1);
    $('#labRnd', root).onclick = () => this.random();
    $('#labAll', root).onclick = () => this.showAll();
    $('#labShare', root).onclick = () => RM.copyLink(this.ctx.hash);
    $('#labTrain', root).onclick = () => { if (RM.trainer) { RM.trainer.load(this.ctx); document.getElementById('treino').scrollIntoView({ behavior: 'smooth' }); } };
  }
  Lab.prototype.load = function (ctx) {
    this.ctx = ctx;
    this.steps = buildSteps(ctx);
    $('#labSrc', this.root).textContent = ctx.src;
    $('#labTitle', this.root).textContent = ctx.title;
    $('#labAllBox', this.root).classList.add('hide');
    this.go(0);
  };
  Lab.prototype.random = function (seed) {
    seed = seed || RM.newSeed();
    const tpl = $('#labTpl', this.root).value || undefined;
    const g = RM.generate(this.kind, seed, tpl);
    this.load({ model: g.model, sol: g.sol, title: g.title, src: 'Exercício aleatório', hash: 'rnd=' + g.seed + (tpl ? '&tpl=' + tpl : '') });
  };
  Lab.prototype.go = function (i) {
    i = Math.max(0, Math.min(this.steps.length - 1, i));
    this.i = i;
    const s = this.steps[i];
    $('#labK', this.root).textContent = 'Passo ' + (i + 1) + ' de ' + this.steps.length + ' · ' + s.k;
    $('#labT', this.root).textContent = s.t;
    $('#labH', this.root).innerHTML = s.h;
    $('#labFig', this.root).innerHTML = s.rawFig ? s.fig : figBox(s.fig);
    const dots = $('#labDots', this.root);
    dots.innerHTML = this.steps.map((x, j) => '<span title="' + x.k + '" class="' + (j === i ? 'on' : '') + '"></span>').join('');
    Array.from(dots.children).forEach((d, j) => { d.onclick = () => this.go(j); });
    $('#labPrev', this.root).disabled = i === 0;
    $('#labNext', this.root).disabled = i === this.steps.length - 1;
  };
  Lab.prototype.showAll = function () {
    const box = $('#labAllBox', this.root);
    let h = '';
    this.steps.forEach((s, j) => {
      h += '<div class="card" style="box-shadow:none"><div class="k muted small">Passo ' + (j + 1) + ' · ' + s.k + '</div><h3>' + s.t + '</h3><div class="lab"><div>' + (s.rawFig ? s.fig : figBox(s.fig)) + '</div><div>' + s.h + '</div></div></div>';
    });
    box.innerHTML = h;
    box.classList.remove('hide');
    box.scrollIntoView({ behavior: 'smooth' });
  };

  /* ---------- treino ---------- */
  function trainFields(model, sol) {
    const f = [];
    sol.reactions.forEach((r) => {
      const nm = nname(model, r.n);
      const sp = model.supports.find((s) => s.n === r.n);
      if (sp.type === 'pin' || sp.type === 'fixed' || sp.dir === 'x') f.push({ lab: 'H<sub>' + nm + '</sub> (kN, → +)', v: r.Rx, hint: 'Use ΣFx = 0 (e ΣM, se houver dois apoios com H).' });
      if (sp.type === 'pin' || sp.type === 'fixed' || sp.dir !== 'x') f.push({ lab: 'V<sub>' + nm + '</sub> (kN, ↑ +)', v: r.Ry, hint: 'Use ΣM em torno do outro apoio e depois ΣFy = 0.' });
      if (sp.type === 'fixed') f.push({ lab: 'M<sub>' + nm + '</sub> (kN·m, anti-horário +)', v: r.M, hint: 'ΣM no engaste.' });
    });
    if (model.type === 'truss') {
      sol.members.forEach((m, k) => f.push({ lab: 'F<sub>' + mname(model, k) + '</sub> (kN, T +)', v: m.N0, hint: 'Método dos nós: comece por um nó com até 2 barras desconhecidas.' }));
      return f;
    }
    const beam = model.type === 'beam';
    const seen = new Set();
    sol.members.forEach((m, k) => {
      const mm = model.members[k];
      [[mm.i, m.M0], [mm.j, m.ML]].forEach((p) => {
        if (Math.abs(p[1]) < 0.01) return;
        const key = p[0] + ':' + Math.abs(p[1]).toFixed(2);
        if (seen.has(key)) return; seen.add(key);
        const multi = sol.members.filter((m2, k2) => (model.members[k2].i === p[0] || model.members[k2].j === p[0])).length > 2 && !beam;
        f.push({ lab: (beam ? 'M em ' : '|M| em ') + nname(model, p[0]) + (multi ? ' (barra ' + mname(model, k) + ')' : '') + ' (kN·m)', v: beam ? p[1] : Math.abs(p[1]), hint: 'Some os momentos das forças de um lado do corte.' });
      });
      if (m.ext && Math.abs(m.ext.M) > 0.01) f.push({ lab: (beam ? 'Mmáx em ' : '|Mmáx| em ') + mname(model, k) + ' (kN·m)', v: beam ? m.ext.M : Math.abs(m.ext.M), hint: 'Onde V = 0: d₀ = V₀/q; Mmáx = M₀ + V₀·d₀ + q·d₀²/2.' });
    });
    return f;
  }

  function Trainer(root, kind, examples) {
    this.root = root; this.kind = kind; this.examples = examples;
    root.innerHTML = '<div class="row" style="margin-bottom:10px"><select id="trSel"></select><button class="btn sm" id="trRnd">🎲 Aleatório</button></div>' +
      '<div class="lab"><div id="trFig"></div><div><p class="small muted" id="trInfo"></p><div class="qgrid" id="trFields"></div>' +
      '<div class="row" style="margin-top:12px"><button class="btn pri" id="trCheck">Corrigir</button><button class="btn" id="trShow">Ver respostas</button><button class="btn" id="trLab">Ver passo a passo</button></div><div id="trMsg"></div></div></div><div id="trAfter"></div>';
    const sel = $('#trSel', root);
    sel.innerHTML = examples.map((e, i) => '<option value="' + i + '">' + e.src + ' — ' + e.title + '</option>').join('');
    sel.onchange = () => { const e = examples[+sel.value]; this.load({ model: e.model, sol: RM.solve(e.model), title: e.title, src: e.src, hash: 'ex=' + e.id }); };
    $('#trRnd', root).onclick = () => { const g = RM.generate(kind, RM.newSeed()); this.load({ model: g.model, sol: g.sol, title: g.title, src: 'Exercício aleatório', hash: 'rnd=' + g.seed }); };
    $('#trCheck', root).onclick = () => this.check(false);
    $('#trShow', root).onclick = () => this.check(true);
    $('#trLab', root).onclick = () => { if (RM.lab) { RM.lab.load(this.ctx); document.getElementById('lab').scrollIntoView({ behavior: 'smooth' }); } };
  }
  Trainer.prototype.load = function (ctx) {
    this.ctx = ctx;
    this.fields = trainFields(ctx.model, ctx.sol);
    $('#trFig', this.root).innerHTML = figBox(RM.draw(ctx.model, { width: 640 }), ctx.src + ' · ' + ctx.title);
    $('#trInfo', this.root).innerHTML = ctx.model.type === 'truss' ? 'Digite as reações e o esforço em cada barra (tração +, compressão −). Use vírgula ou ponto.' : 'Digite as reações e os momentos pedidos. ' + (ctx.model.type === 'beam' ? 'M positivo traciona embaixo.' : 'Nos pórticos, digite o módulo de M.');
    $('#trFields', this.root).innerHTML = this.fields.map((f, i) => '<div class="qf"><label>' + f.lab + '</label><input type="text" inputmode="decimal" data-i="' + i + '" autocomplete="off"><div class="fb" id="fb' + i + '"></div></div>').join('');
    $('#trMsg', this.root).innerHTML = '';
    $('#trAfter', this.root).innerHTML = '';
  };
  Trainer.prototype.check = function (reveal) {
    let ok = 0;
    this.fields.forEach((f, i) => {
      const inp = $('input[data-i="' + i + '"]', this.root), fb = $('#fb' + i, this.root);
      if (reveal) { inp.value = RM.num(f.v); inp.className = ''; fb.className = 'fb'; fb.textContent = ''; return; }
      const v = RM.parse(inp.value);
      if (isNaN(v)) { inp.className = ''; fb.className = 'fb bad'; fb.textContent = 'em branco · dica: ' + f.hint; return; }
      if (RM.close(v, f.v)) { ok++; inp.className = 'ok'; fb.className = 'fb ok'; fb.textContent = '✓ certo'; }
      else if (RM.close(-v, f.v)) { inp.className = 'bad'; fb.className = 'fb bad'; fb.textContent = '✗ sinal trocado'; }
      else { inp.className = 'bad'; fb.className = 'fb bad'; fb.textContent = '✗ ' + f.hint; }
    });
    const n = this.fields.length;
    $('#trMsg', this.root).innerHTML = reveal ? '<div class="note">Respostas preenchidas. Veja os diagramas abaixo.</div>' : '<div class="note ' + (ok === n ? 'ok' : 'warn') + '"><b>' + ok + ' de ' + n + '</b> corretos' + (ok === n ? ' — mandou bem! 🎉' : '') + '</div>';
    const { model, sol } = this.ctx;
    if (model.type === 'truss') {
      $('#trAfter', this.root).innerHTML = '<div style="margin-top:14px">' + figBox(RM.draw(model, { width: 640, reactions: sol.reactions, truss: { N: sol.members.map((m) => m.N0), names: true } }), 'Solução') + '</div>';
    } else {
      const D = RM.diagrams(model, sol);
      const kinds = model.type === 'frame' ? ['N', 'V', 'M'] : ['V', 'M'];
      $('#trAfter', this.root).innerHTML = '<div class="figs2" style="margin-top:14px">' + figBox(RM.draw(model, { width: 560, reactions: sol.reactions, loads: false, dims: false }), 'Reações') +
        kinds.map((k) => figBox(RM.draw(model, { width: 560, loads: false, dims: false, diagram: { kind: k, data: D } }), { N: 'Esforço normal', V: 'Esforço cortante', M: 'Momento fletor' }[k])).join('') + '</div>';
    }
  };

  /* ---------- página ---------- */
  RM.initStudy = function (kind) {
    const exs = RM.EXAMPLES[kind];
    const grid = document.getElementById('exGrid');
    grid.innerHTML = exs.map((e, i) => '<div class="tile"><span class="pill' + (/Prova/.test(e.src) ? ' hot' : '') + '">' + e.src + '</span><h3>' + e.title + '</h3><p>' + e.desc + '</p>' +
      '<div class="row"><button class="btn sm pri" data-lab="' + i + '">Passo a passo</button><button class="btn sm" data-tr="' + i + '">Treinar</button></div></div>').join('');
    const ctxOf = (e) => ({ model: e.model, sol: RM.solve(e.model), title: e.title, src: e.src, hash: 'ex=' + e.id });
    RM.lab = new Lab(document.getElementById('labRoot'), kind);
    RM.trainer = new Trainer(document.getElementById('trRoot'), kind, exs);
    RM.$$('[data-lab]', grid).forEach((b) => { b.onclick = () => { RM.lab.load(ctxOf(exs[+b.dataset.lab])); document.getElementById('lab').scrollIntoView({ behavior: 'smooth' }); }; });
    RM.$$('[data-tr]', grid).forEach((b) => { b.onclick = () => { $('#trSel').value = b.dataset.tr; RM.trainer.load(ctxOf(exs[+b.dataset.tr])); document.getElementById('treino').scrollIntoView({ behavior: 'smooth' }); }; });
    const hp = RM.hashParams();
    let first = exs[0];
    if (hp.ex) { const f = exs.find((e) => e.id === hp.ex); if (f) first = f; }
    if (hp.rnd) {
      try { if (hp.tpl) $('#labTpl').value = hp.tpl; RM.lab.random(+hp.rnd); } catch (e) { RM.lab.load(ctxOf(first)); }
      setTimeout(() => document.getElementById('lab').scrollIntoView(), 50);
    } else {
      RM.lab.load(ctxOf(first));
      if (hp.ex) setTimeout(() => document.getElementById('lab').scrollIntoView(), 50);
    }
    RM.trainer.load(ctxOf(exs[0]));
  };
})(window);
