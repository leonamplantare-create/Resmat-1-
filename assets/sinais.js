/* Treino de sinais em treliças: o aluno marca cada barra como tração (+), compressão (−) ou nula (0). */
(function (G) {
  const RM = G.RM;
  const EPS = 1e-6;

  function deform(model) { // deslocamentos com EA igual em todas as barras, normalizados (máx = 1)
    const n = model.nodes.length, nd = 2 * n;
    const K = Array.from({ length: nd }, () => new Array(nd).fill(0)), F = new Array(nd).fill(0);
    model.members.forEach((m) => {
      const a = model.nodes[m.i], b = model.nodes[m.j];
      const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy), c = dx / L, s = dy / L, k = 1 / L;
      const t = [[c * c, c * s], [c * s, s * s]], d = [2 * m.i, 2 * m.i + 1, 2 * m.j, 2 * m.j + 1];
      for (let p = 0; p < 4; p++) for (let q = 0; q < 4; q++) K[d[p]][d[q]] += ((p < 2) === (q < 2) ? 1 : -1) * k * t[p % 2][q % 2];
    });
    (model.loads || []).forEach((l) => { F[2 * l.n] += l.Fx || 0; F[2 * l.n + 1] += l.Fy || 0; });
    const fix = new Set();
    (model.supports || []).forEach((sp) => {
      if (sp.type === 'roller') fix.add(2 * sp.n + (sp.dir === 'x' ? 0 : 1));
      else { fix.add(2 * sp.n); fix.add(2 * sp.n + 1); }
    });
    const fr = []; for (let i = 0; i < nd; i++) if (!fix.has(i)) fr.push(i);
    const A = fr.map((r) => fr.map((c) => K[r][c]).concat([F[r]])), m = fr.length;
    for (let p = 0; p < m; p++) {
      let mx = p; for (let r = p + 1; r < m; r++) if (Math.abs(A[r][p]) > Math.abs(A[mx][p])) mx = r;
      [A[p], A[mx]] = [A[mx], A[p]];
      if (Math.abs(A[p][p]) < 1e-12) return null;
      for (let r = 0; r < m; r++) if (r !== p) { const f = A[r][p] / A[p][p]; for (let c = p; c <= m; c++) A[r][c] -= f * A[p][c]; }
    }
    const u = new Array(nd).fill(0); fr.forEach((d, k) => { u[d] = A[k][m] / A[k][k]; });
    const mxu = Math.max.apply(null, u.map(Math.abs)) || 1;
    return model.nodes.map((_, i) => [u[2 * i] / mxu, u[2 * i + 1] / mxu]);
  }

  function signOf(N) { return Math.abs(N) < 1e-4 ? 'z' : N > 0 ? 't' : 'c'; }
  const WORD = { t: 'tração (+)', c: 'compressão (−)', z: 'nula (0)' };

  // dica de raciocínio para cada barra
  function hint(model, k, sg, sol) {
    const m = model.members[k], a = model.nodes[m.i], b = model.nodes[m.j];
    const ys = model.nodes.map((n) => n.y), ymax = Math.max.apply(null, ys), ymin = Math.min.apply(null, ys);
    // barra nula por regra de nó
    for (const n of [m.i, m.j]) {
      const bars = model.members.map((q, kk) => ({ q, kk })).filter((o) => o.q.i === n || o.q.j === n);
      const loaded = (model.loads || []).some((l) => l.n === n && (Math.abs(l.Fx) > EPS || Math.abs(l.Fy) > EPS));
      const sup = (model.supports || []).some((s) => s.n === n);
      if (loaded || sup) continue;
      const dir = (o) => { const p = model.nodes[o.q.i === n ? o.q.j : o.q.i], c = model.nodes[n], L = Math.hypot(p.x - c.x, p.y - c.y); return [(p.x - c.x) / L, (p.y - c.y) / L]; };
      if (bars.length === 2) return 'Nó ' + model.nodes[n].name + ': só 2 barras, não alinhadas e sem carga ⇒ as duas são nulas.';
      if (bars.length === 3) {
        const d = bars.map(dir);
        for (let x = 0; x < 3; x++) for (let y = x + 1; y < 3; y++) {
          if (Math.abs(d[x][0] * d[y][1] - d[x][1] * d[y][0]) < 1e-6) {
            const third = bars[3 - x - y];
            if (third.kk === k) return 'Nó ' + model.nodes[n].name + ': 3 barras, 2 alinhadas e sem carga ⇒ a terceira é nula.';
          }
        }
      }
    }
    if (sg === 'z') return 'Por equilíbrio essa barra não tem esforço (as outras já equilibram os nós dela).';
    const horiz = Math.abs(a.y - b.y) < EPS, vert = Math.abs(a.x - b.x) < EPS;
    if (horiz && Math.abs(a.y - ymax) < EPS && ymax > ymin) return 'Banzo de cima. Treliça como viga: momento positivo (sorri) ⇒ cima comprime; negativo (balanço) ⇒ cima traciona.';
    if (horiz && Math.abs(a.y - ymin) < EPS && ymax > ymin) return 'Banzo de baixo. Momento positivo (sorri) ⇒ baixo traciona; negativo (balanço) ⇒ baixo comprime.';
    if (vert) return 'Montante: faça ΣFy no nó de cima ou de baixo dele (a carga vertical que chega ali tem de ser levada pela barra).';
    const wall = (model.supports || []).some((sp) => sp.dir === 'x');
    const xm = (a.x + b.x) / 2;
    const cutOk = model.members.every((q, kk) => {
      if (kk === k) return true;
      const p1 = model.nodes[q.i], p2 = model.nodes[q.j];
      const spans = Math.min(p1.x, p2.x) < xm - EPS && Math.max(p1.x, p2.x) > xm + EPS;
      return !spans || Math.abs(p1.y - p2.y) < EPS;
    });
    if (!wall && sol && cutOk) {
      let V = 0;
      sol.reactions.forEach((r) => { if (model.nodes[r.n].x < xm - EPS) V += r.Ry; });
      (model.loads || []).forEach((l) => { if (model.nodes[l.n].x < xm - EPS) V += l.Fy || 0; });
      const slash = (b.y - a.y) * (b.x - a.x) > 0 ? '/' : '\\';
      if (Math.abs(V) > 1e-6) {
        const pred = (V > 0) === (slash === '/') ? 'c' : 't';
        return 'Diagonal “' + slash + '”. Somando as forças verticais à esquerda do corte: V = ' + RM.fmt(V) + ' kN ⇒ a esquerda ' + (V > 0 ? 'sobe' : 'desce') + ' em relação à direita. ' +
          'O painel vira paralelogramo e essa diagonal ' + (pred === 't' ? 'estica ⇒ tração' : 'encurta ⇒ compressão') + '.' + (pred !== sg ? ' (Aqui as outras cargas mudam o resultado: confira pelo nó.)' : '');
      }
    }
    return 'Diagonal: pense no cortante do painel. O painel vira paralelogramo: a diagonal que estica traciona, a que encurta comprime. Diagonal saindo do apoio até o banzo de cima costuma comprimir.';
  }

  function sources() {
    const list = [{ id: 'prob', title: 'Treliça do problema (4 kN em E)', model: RM.mk('truss', [['A', 0, 0], ['B', 3, 0], ['C', 6, 0], ['D', 1.5, 2], ['E', 4.5, 2]],
      [['A', 'D'], ['A', 'B'], ['D', 'B'], ['D', 'E'], ['B', 'E'], ['B', 'C'], ['E', 'C']], [['A', 'pin'], ['C', 'roller']], [['E', 0, -4]]) }];
    (RM.EXAMPLES.trelica || []).forEach((e) => list.push({ id: e.id, title: (e.src ? e.src + ' · ' : '') + e.title, model: e.model }));
    list.push({ id: 'rand', title: 'Aleatória (gerada pelo site)' });
    return list;
  }

  RM.initSinais = function (root) {
    const src = sources();
    let cur = null, model = null, sol = null, ans = [], marks = [], tool = 'cycle', corr = null, showAns = false, showDef = false, defU = null, title = '';
    root.innerHTML =
      '<div class="sg-tools"><label class="small muted">Treliça: <select id="sgSrc">' + src.map((s) => '<option value="' + s.id + '">' + s.title + '</option>').join('') + '</select></label>' +
      '<button class="btn sm" id="sgNew">Nova aleatória</button></div>' +
      '<div class="sg-tools"><span class="small muted">Ferramenta:</span>' +
      '<button class="btn sm on" data-tool="cycle">Clique alterna + / − / 0</button>' +
      '<button class="btn sm t" data-tool="t">+ Tração</button><button class="btn sm c" data-tool="c">− Compressão</button>' +
      '<button class="btn sm" data-tool="z">0 Nula</button><button class="btn sm" data-tool="x">Apagar</button></div>' +
      '<div id="sgFig"></div>' +
      '<div class="sg-tools"><button class="btn pri" id="sgCheck">Corrigir</button><button class="btn" id="sgAns">Mostrar resposta</button>' +
      '<button class="btn" id="sgDef">Mostrar deformada</button><button class="btn" id="sgClr">Limpar</button></div>' +
      '<div id="sgOut"></div>';
    const $ = (id) => root.querySelector('#' + id);

    function load(id, seed) {
      cur = src.find((s) => s.id === id);
      if (id === 'rand') { const g = RM.generate('trelica', seed || RM.newSeed()); model = g.model; sol = g.sol; title = g.title; }
      else { model = cur.model; sol = RM.solve(model); title = cur.title; }
      ans = sol.members.map((m) => signOf(m.N0));
      marks = new Array(model.members.length).fill('');
      defU = deform(model); corr = null; showAns = false; showDef = false;
      render();
    }
    function render() {
      const signs = showAns ? ans : marks;
      const opt = { title, reactions: false, pick: !showAns, signs, names: true };
      if (corr) opt.signMark = corr;
      if (showDef && defU) { opt.deform = defU; opt.deformSigns = ans; }
      if (showAns) opt.truss = { N: sol.members.map((m) => m.N0), names: false };
      $('sgFig').innerHTML = RM.draw(model, opt);
      $('sgFig').querySelectorAll('.st-hit').forEach((el) => el.addEventListener('click', () => {
        const k = +el.dataset.k; corr = null;
        if (tool === 'cycle') marks[k] = { '': 't', t: 'c', c: 'z', z: '' }[marks[k]];
        else if (tool === 'x') marks[k] = '';
        else marks[k] = marks[k] === tool ? '' : tool;
        render(); $('sgOut').innerHTML = '';
      }));
      $('sgAns').textContent = showAns ? 'Voltar a marcar' : 'Mostrar resposta';
      $('sgDef').textContent = showDef ? 'Esconder deformada' : 'Mostrar deformada';
    }
    function report(full) {
      let ok = 0, blank = 0;
      const rows = model.members.map((m, k) => {
        const nm = RM.memberName(model, k), mine = marks[k], right = ans[k];
        if (!mine) blank++; else if (mine === right) ok++;
        const st = mine === right ? 'ok' : 'bad';
        const N = sol.members[k].N0;
        return '<div class="' + (full || mine ? st : '') + '"><b>' + nm + '</b>: ' + WORD[right] +
          (full ? ' · N = ' + RM.fmt(N) + ' kN' : '') +
          (mine && mine !== right ? ' <span class="small">(você: ' + WORD[mine] + ')</span>' : '') +
          (!mine && !full ? ' <span class="small muted">(em branco)</span>' : '') +
          (st === 'bad' || full ? '<div class="small muted">' + hint(model, k, right, sol) + '</div>' : '') + '</div>';
      });
      const tot = model.members.length;
      return (full && blank === tot ? '<p class="muted">Resposta completa (+ tração, − compressão). Em “Mostrar deformada”, a linha tracejada laranja é a forma deformada (exagerada).</p>' : '<p><b>' + ok + ' de ' + tot + '</b> barras certas' + (blank ? ' · ' + blank + ' em branco' : '') + '.</p>') + '<div class="sg-list">' + rows.join('') + '</div>';
    }

    root.querySelectorAll('[data-tool]').forEach((b) => b.addEventListener('click', () => {
      tool = b.dataset.tool; root.querySelectorAll('[data-tool]').forEach((x) => x.classList.toggle('on', x === b));
    }));
    $('sgSrc').addEventListener('change', (e) => load(e.target.value));
    $('sgNew').addEventListener('click', () => { $('sgSrc').value = 'rand'; load('rand'); });
    $('sgCheck').addEventListener('click', () => {
      showAns = false;
      corr = marks.map((m, k) => (m ? (m === ans[k] ? 'ok' : 'bad') : 'bad'));
      render(); $('sgOut').innerHTML = report(false);
    });
    $('sgAns').addEventListener('click', () => { showAns = !showAns; corr = null; render(); $('sgOut').innerHTML = showAns ? report(true) : ''; });
    $('sgDef').addEventListener('click', () => { showDef = !showDef; render(); });
    $('sgClr').addEventListener('click', () => { marks = marks.map(() => ''); corr = null; showAns = false; render(); $('sgOut').innerHTML = ''; });
    load('prob');
  };
  RM.trussDeform = deform;
})(typeof window !== 'undefined' ? window : globalThis);
