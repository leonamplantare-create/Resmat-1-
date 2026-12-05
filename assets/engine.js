/* Motor de cálculo: estruturas planas isostáticas (vigas, pórticos e treliças).
   Usa o método da rigidez só como "resolvedor de equilíbrio": para estruturas
   isostáticas os esforços não dependem de E, A ou I. */
(function (G) {
  const RM = G.RM || (G.RM = {});

  /* ---------- utilidades ---------- */
  RM.fmt = function (v, d) {
    if (d === undefined) d = 2;
    if (Math.abs(v) < 0.5 * Math.pow(10, -d)) v = 0;
    return v.toFixed(d).replace('-', '−').replace('.', ',');
  };
  RM.num = function (v, d) { // sem sinal tipográfico, para inputs
    if (d === undefined) d = 2;
    if (Math.abs(v) < 0.5 * Math.pow(10, -d)) v = 0;
    return v.toFixed(d).replace('.', ',');
  };
  // aceita: 62952101 · 62952101,33 · 62.952.101,33 · 6,295e7 · 6,295x10^7 · 6,295·10⁷
  RM.parse = function (s) {
    if (s === null || s === undefined) return NaN;
    s = String(s).trim().replace(/\s/g, '').replace(/[−–]/g, '-');
    const sup = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '-' };
    s = s.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]/g, (c) => sup[c]);
    let exp = 0;
    const m = s.match(/^(.*?)[x×*·]10\^?\(?(-?\d+)\)?$/i);
    if (m) { s = m[1]; exp = Number(m[2]); }
    const e = s.match(/^(.*?)[eE](-?\d+)$/);
    if (e) { s = e[1]; exp += Number(e[2]); }
    if (s === '' || s === '-') return NaN;
    const nd = (s.match(/\./g) || []).length, nc = (s.match(/,/g) || []).length;
    if (nd && nc) s = s.replace(/\./g, '').replace(',', '.');      // 62.952.101,33
    else if (nd > 1) s = s.replace(/\./g, '');                       // 62.952.101
    else if (nc > 1) s = s.replace(/,/g, '');                        // 62,952,101
    else if (nc === 1) s = s.replace(',', '.');                       // 101,33
    if (!/^-?\d*\.?\d+$|^-?\d+\.$/.test(s)) return NaN;
    return Number(s) * Math.pow(10, exp);
  };
  RM.rng = function (seed) { // mulberry32
    let a = seed >>> 0;
    const f = function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    f.int = (lo, hi) => lo + Math.floor(f() * (hi - lo + 1));
    f.pick = (arr) => arr[Math.floor(f() * arr.length)];
    f.chance = (p) => f() < p;
    f.shuffle = (arr) => { const a2 = arr.slice(); for (let i = a2.length - 1; i > 0; i--) { const j = Math.floor(f() * (i + 1)); [a2[i], a2[j]] = [a2[j], a2[i]]; } return a2; };
    return f;
  };
  RM.newSeed = () => Math.floor(Math.random() * 2147483647) + 1;
  const clean = (v) => (Math.abs(v) < 1e-7 ? 0 : v);

  function gaussSolve(A, b) {
    const n = b.length;
    const M = A.map((r, i) => r.concat([b[i]]));
    let maxDiag = 0;
    for (let i = 0; i < n; i++) maxDiag = Math.max(maxDiag, Math.abs(A[i][i]));
    for (let c = 0; c < n; c++) {
      let p = c;
      for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
      if (Math.abs(M[p][c]) < 1e-9 * (maxDiag || 1)) throw new Error('Estrutura hipostática (instável).');
      [M[c], M[p]] = [M[p], M[c]];
      for (let r = c + 1; r < n; r++) {
        const f = M[r][c] / M[c][c];
        if (f === 0) continue;
        for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
      }
    }
    const x = new Array(n).fill(0);
    for (let r = n - 1; r >= 0; r--) {
      let s = M[r][n];
      for (let k = r + 1; k < n; k++) s -= M[r][k] * x[k];
      x[r] = s / M[r][r];
    }
    return x;
  }

  /* ---------- geometria auxiliar ---------- */
  RM.nodeName = (model, i) => (model.nodes[i].name || String.fromCharCode(65 + i));
  RM.memberName = (model, k) => RM.nodeName(model, model.members[k].i) + RM.nodeName(model, model.members[k].j);

  /* ---------- resolvedor ---------- */
  RM.solve = function (model) {
    const nodes = model.nodes, mem = model.members;
    const nn = nodes.length, nd = nn * 3;
    const EA = 1e6, EI = 1e4;
    const isTruss = model.type === 'truss';
    const hinge = new Set(model.hinges || []);
    const K = Array.from({ length: nd }, () => new Array(nd).fill(0));
    const P = new Array(nd).fill(0);
    const fixedRot = new Array(nn).fill(true); // vira false se algum membro "segura" a rotação no nó

    const ms = mem.map((m) => {
      const a = nodes[m.i], b = nodes[m.j];
      const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy), c = dx / L, s = dy / L;
      const relI = isTruss || !!m.relI || hinge.has(m.i);
      const relJ = isTruss || !!m.relJ || hinge.has(m.j);
      const w = m.w || { x: 0, y: 0 };
      const px = w.x * c + w.y * s, py = -w.x * s + w.y * c;
      const L2 = L * L, L3 = L2 * L;
      let k = [
        [EA / L, 0, 0, -EA / L, 0, 0],
        [0, 12 * EI / L3, 6 * EI / L2, 0, -12 * EI / L3, 6 * EI / L2],
        [0, 6 * EI / L2, 4 * EI / L, 0, -6 * EI / L2, 2 * EI / L],
        [-EA / L, 0, 0, EA / L, 0, 0],
        [0, -12 * EI / L3, -6 * EI / L2, 0, 12 * EI / L3, -6 * EI / L2],
        [0, 6 * EI / L2, 2 * EI / L, 0, -6 * EI / L2, 4 * EI / L]
      ];
      let f0 = [-px * L / 2, -py * L / 2, -py * L2 / 12, -px * L / 2, -py * L / 2, py * L2 / 12];
      const r = [];
      if (relI) r.push(2);
      if (relJ) r.push(5);
      if (r.length) {
        let inv;
        if (r.length === 1) inv = [[1 / k[r[0]][r[0]]]];
        else {
          const a11 = k[r[0]][r[0]], a12 = k[r[0]][r[1]], a21 = k[r[1]][r[0]], a22 = k[r[1]][r[1]];
          const det = a11 * a22 - a12 * a21;
          inv = [[a22 / det, -a12 / det], [-a21 / det, a11 / det]];
        }
        const kn = k.map((row) => row.slice()), fn = f0.slice();
        for (let i = 0; i < 6; i++) {
          if (r.includes(i)) continue;
          for (let j = 0; j < 6; j++) {
            if (r.includes(j)) continue;
            let sum = 0;
            for (let p = 0; p < r.length; p++) for (let q = 0; q < r.length; q++) sum += k[i][r[p]] * inv[p][q] * k[r[q]][j];
            kn[i][j] = k[i][j] - sum;
          }
          let sf = 0;
          for (let p = 0; p < r.length; p++) for (let q = 0; q < r.length; q++) sf += k[i][r[p]] * inv[p][q] * f0[r[q]];
          fn[i] = f0[i] - sf;
        }
        r.forEach((i) => { for (let j = 0; j < 6; j++) { kn[i][j] = 0; kn[j][i] = 0; } fn[i] = 0; });
        k = kn; f0 = fn;
      }
      if (!relI) fixedRot[m.i] = false;
      if (!relJ) fixedRot[m.j] = false;
      const T = [
        [c, s, 0, 0, 0, 0], [-s, c, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0],
        [0, 0, 0, c, s, 0], [0, 0, 0, -s, c, 0], [0, 0, 0, 0, 0, 1]
      ];
      const dofs = [3 * m.i, 3 * m.i + 1, 3 * m.i + 2, 3 * m.j, 3 * m.j + 1, 3 * m.j + 2];
      // K global = T^T k T
      const kT = k.map((row) => T[0].map((_, j) => row.reduce((acc, v, p) => acc + v * T[p][j], 0)));
      for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) {
        let sum = 0;
        for (let p = 0; p < 6; p++) sum += T[p][i] * kT[p][j];
        K[dofs[i]][dofs[j]] += sum;
      }
      for (let i = 0; i < 6; i++) {
        let sum = 0;
        for (let p = 0; p < 6; p++) sum += T[p][i] * f0[p];
        P[dofs[i]] -= sum;
      }
      return { L, c, s, px, py, k, f0, T, dofs, relI, relJ };
    });

    (model.loads || []).forEach((ld) => {
      P[3 * ld.n] += ld.Fx || 0;
      P[3 * ld.n + 1] += ld.Fy || 0;
      P[3 * ld.n + 2] += ld.M || 0;
    });

    const restrained = new Array(nd).fill(false);
    (model.supports || []).forEach((sp) => {
      const b = 3 * sp.n;
      if (sp.type === 'pin') { restrained[b] = true; restrained[b + 1] = true; }
      else if (sp.type === 'fixed') { restrained[b] = true; restrained[b + 1] = true; restrained[b + 2] = true; }
      else if (sp.type === 'roller') { if (sp.dir === 'x') restrained[b] = true; else restrained[b + 1] = true; }
    });
    const dummy = new Array(nd).fill(false);
    for (let i = 0; i < nn; i++) if (fixedRot[i] && !restrained[3 * i + 2]) { restrained[3 * i + 2] = true; dummy[3 * i + 2] = true; }

    const free = [];
    for (let d = 0; d < nd; d++) if (!restrained[d]) free.push(d);
    const Kff = free.map((i) => free.map((j) => K[i][j]));
    const Pf = free.map((i) => P[i]);
    const uf = free.length ? gaussSolve(Kff, Pf) : [];
    const u = new Array(nd).fill(0);
    free.forEach((d, i) => { u[d] = uf[i]; });

    const R = new Array(nd).fill(0);
    for (let d = 0; d < nd; d++) if (restrained[d] && !dummy[d]) {
      let s = -P[d];
      for (let j = 0; j < nd; j++) s += K[d][j] * u[j];
      R[d] = clean(s);
    }
    const reactions = (model.supports || []).map((sp) => {
      const b = 3 * sp.n;
      return { n: sp.n, type: sp.type, dir: sp.dir, Rx: R[b], Ry: R[b + 1], M: R[b + 2] };
    });

    const members = ms.map((m) => {
      const ug = m.dofs.map((d) => u[d]);
      const ul = m.T.map((row) => row.reduce((acc, v, p) => acc + v * ug[p], 0));
      const f = m.k.map((row, i) => clean(row.reduce((acc, v, p) => acc + v * ul[p], 0) + m.f0[i]));
      const out = { L: m.L, c: m.c, s: m.s, px: m.px, py: m.py, f };
      out.at = (x) => ({
        N: clean(-f[0] - m.px * x),
        V: clean(f[1] + m.py * x),
        M: clean(-f[2] + f[1] * x + m.py * x * x / 2)
      });
      const e0 = out.at(0), e1 = out.at(m.L);
      out.N0 = e0.N; out.V0 = e0.V; out.M0 = e0.M; out.NL = e1.N; out.VL = e1.V; out.ML = e1.M;
      out.ext = null;
      if (Math.abs(m.py) > 1e-9) {
        const xs = -f[1] / m.py;
        if (xs > 1e-6 && xs < m.L - 1e-6) out.ext = { s: xs, M: out.at(xs).M };
      }
      return out;
    });

    // checagem de equilíbrio global
    let sx = 0, sy = 0;
    (model.loads || []).forEach((l) => { sx += l.Fx || 0; sy += l.Fy || 0; });
    mem.forEach((m, k) => { const w = m.w || { x: 0, y: 0 }; sx += w.x * ms[k].L; sy += w.y * ms[k].L; });
    reactions.forEach((r) => { sx += r.Rx; sy += r.Ry; });
    if (Math.abs(sx) > 1e-4 || Math.abs(sy) > 1e-4) throw new Error('Falha de equilíbrio (estrutura instável).');

    return { members, reactions };
  };

  /* ---------- amostras para diagramas ---------- */
  // devolve, para cada membro, pontos {s, v} de N, V e M + rótulos
  RM.diagrams = function (model, sol) {
    return sol.members.map((m) => {
      const n = Math.abs(m.py) > 1e-9 ? 24 : 1;
      const pts = [];
      for (let i = 0; i <= n; i++) pts.push((m.L * i) / n);
      if (m.ext) { pts.push(m.ext.s); pts.sort((a, b) => a - b); }
      const d = { L: m.L, N: [], V: [], M: [], lab: { N: [], V: [], M: [] } };
      pts.forEach((s) => { const r = m.at(s); d.N.push({ s, v: r.N }); d.V.push({ s, v: r.V }); d.M.push({ s, v: r.M }); });
      ['N', 'V', 'M'].forEach((k) => {
        d.lab[k].push({ s: 0, v: m.at(0)[k] });
        d.lab[k].push({ s: m.L, v: m.at(m.L)[k] });
      });
      if (m.ext) d.lab.M.push({ s: m.ext.s, v: m.ext.M, ext: true });
      return d;
    });
  };

  /* ---------- texto: equações das reações ---------- */
  const F = (v) => RM.fmt(Math.abs(v));
  function forcesList(model, sol) {
    // cargas externas como forças pontuais (distribuídas -> resultantes)
    const list = [];
    (model.loads || []).forEach((l) => {
      const nd = model.nodes[l.n];
      if (l.Fx) list.push({ x: nd.x, y: nd.y, Fx: l.Fx, Fy: 0, txt: F(l.Fx), node: l.n });
      if (l.Fy) list.push({ x: nd.x, y: nd.y, Fx: 0, Fy: l.Fy, txt: F(l.Fy), node: l.n });
    });
    model.members.forEach((m, k) => {
      const w = m.w; if (!w || (!w.x && !w.y)) return;
      const a = model.nodes[m.i], b = model.nodes[m.j], L = Math.hypot(b.x - a.x, b.y - a.y);
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      if (w.x) list.push({ x: mx, y: my, Fx: w.x * L, Fy: 0, txt: '(' + F(w.x) + '×' + F(L) + ')', member: k });
      if (w.y) list.push({ x: mx, y: my, Fx: 0, Fy: w.y * L, txt: '(' + F(w.y) + '×' + F(L) + ')', member: k });
    });
    return list;
  }
  RM.loadResultants = forcesList;

  function unknowns(model) {
    const U = [];
    (model.supports || []).forEach((sp, idx) => {
      const nm = RM.nodeName(model, sp.n);
      if (sp.type === 'pin' || sp.type === 'fixed' || (sp.type === 'roller' && sp.dir === 'x')) U.push({ sp: idx, n: sp.n, comp: 'x', sym: 'H<sub>' + nm + '</sub>' });
      if (sp.type === 'pin' || sp.type === 'fixed' || (sp.type === 'roller' && sp.dir !== 'x')) U.push({ sp: idx, n: sp.n, comp: 'y', sym: 'V<sub>' + nm + '</sub>' });
      if (sp.type === 'fixed') U.push({ sp: idx, n: sp.n, comp: 'm', sym: 'M<sub>' + nm + '</sub>' });
    });
    return U;
  }

  function term(sign, txt, first) {
    if (first) return (sign < 0 ? '− ' : '') + txt;
    return (sign < 0 ? ' − ' : ' + ') + txt;
  }

  // componentes conectadas ao cortar na rótula h
  function sideOfHinge(model, h) {
    const adj = model.nodes.map(() => []);
    model.members.forEach((m, k) => { adj[m.i].push(k); adj[m.j].push(k); });
    const seen = new Set(), comps = [];
    adj[h].forEach((k0) => {
      if (seen.has(k0)) return;
      const comp = { members: new Set(), nodes: new Set() };
      const stack = [k0];
      while (stack.length) {
        const k = stack.pop();
        if (seen.has(k)) continue;
        seen.add(k); comp.members.add(k);
        const m = model.members[k];
        [m.i, m.j].forEach((n) => {
          if (n === h) return;
          comp.nodes.add(n);
          adj[n].forEach((k2) => { if (!seen.has(k2)) stack.push(k2); });
        });
      }
      comps.push(comp);
    });
    return comps;
  }

  RM.reactionSteps = function (model, sol) {
    const loads = forcesList(model, sol);
    const U = unknowns(model);
    const rx = (u) => { const r = sol.reactions[u.sp]; return u.comp === 'x' ? r.Rx : u.comp === 'y' ? r.Ry : r.M; };
    const out = [];
    // ΣFx
    let s = '', first = true;
    U.filter((u) => u.comp === 'x').forEach((u) => { s += term(1, u.sym, first); first = false; });
    loads.filter((l) => l.Fx).forEach((l) => { s += term(Math.sign(l.Fx), l.txt, first); first = false; });
    if (s) out.push({ title: 'ΣF<sub>x</sub> = 0 (→ +)', eq: s + ' = 0' });
    // ΣFy
    s = ''; first = true;
    U.filter((u) => u.comp === 'y').forEach((u) => { s += term(1, u.sym, first); first = false; });
    loads.filter((l) => l.Fy).forEach((l) => { s += term(Math.sign(l.Fy), l.txt, first); first = false; });
    out.push({ title: 'ΣF<sub>y</sub> = 0 (↑ +)', eq: s + ' = 0' });
    // ΣM em torno do apoio de 2º gênero (ou do 1º apoio)
    const sp0 = (model.supports.find((x) => x.type === 'pin' || x.type === 'fixed') || model.supports[0]);
    const O = model.nodes[sp0.n];
    const mt = (P, x, y, Fx, Fy, txt) => {
      const m = (x - P.x) * Fy - (y - P.y) * Fx; // anti-horário +
      if (Math.abs(m) < 1e-9) return null;
      const arm = Math.abs(Fx) > 0 ? Math.abs(y - P.y) : Math.abs(x - P.x);
      return { sign: Math.sign(m), txt: txt + ' × ' + F(arm) };
    };
    const buildM = (P, nodeSet, memberSet, title) => {
      let str = '', fst = true;
      U.forEach((u) => {
        if (nodeSet && !nodeSet.has(u.n)) return;
        const nd = model.nodes[u.n];
        if (u.comp === 'm') { str += term(1, u.sym, fst); fst = false; return; }
        const t = mt(P, nd.x, nd.y, u.comp === 'x' ? 1 : 0, u.comp === 'y' ? 1 : 0, u.sym);
        if (t) { str += term(t.sign, t.txt, fst); fst = false; }
      });
      loads.forEach((l) => {
        if (nodeSet) {
          if (l.member !== undefined && !memberSet.has(l.member)) return;
          if (l.node !== undefined && !nodeSet.has(l.node)) return;
        }
        const t = mt(P, l.x, l.y, l.Fx, l.Fy, l.txt);
        if (t) { str += term(t.sign, t.txt, fst); fst = false; }
      });
      (model.loads || []).forEach((l) => { if (l.M && (!nodeSet || nodeSet.has(l.n))) { str += term(Math.sign(l.M), F(l.M), fst); fst = false; } });
      if (!str) str = '0';
      out.push({ title, eq: str + ' = 0' });
    };
    buildM(O, null, null, 'ΣM<sub>' + RM.nodeName(model, sp0.n) + '</sub> = 0 (anti-horário +)');
    (model.hinges || []).forEach((h) => {
      const comps = sideOfHinge(model, h);
      // escolhe o lado com menos incógnitas (mas com pelo menos uma)
      let best = null, bestN = 99;
      comps.forEach((c) => {
        const nU = U.filter((u) => c.nodes.has(u.n)).length;
        if (nU > 0 && nU < bestN) { best = c; bestN = nU; }
      });
      if (!best) return;
      buildM(model.nodes[h], best.nodes, best.members, 'ΣM<sub>' + RM.nodeName(model, h) + '</sub> = 0 (rótula: só o lado ' + Array.from(best.nodes).map((n) => RM.nodeName(model, n)).sort().join('') + ', anti-horário +)');
    });
    const res = U.map((u) => {
      const v = rx(u);
      let arrow = '';
      if (u.comp === 'x') arrow = v >= 0 ? '→' : '←';
      else if (u.comp === 'y') arrow = v >= 0 ? '↑' : '↓';
      else arrow = v >= 0 ? '↺' : '↻';
      return { sym: u.sym, v, txt: u.sym + ' = ' + RM.fmt(v) + ' kN' + (u.comp === 'm' ? '·m' : '') + ' ⇒ ' + F(v) + ' ' + arrow };
    });
    return { eqs: out, res };
  };

  /* ---------- reações explicadas "para iniciante" ---------- */
  RM.reactionTeach = function (model, sol) {
    const loads = forcesList(model, sol);
    const U = unknowns(model);
    const val = (u) => { const r = sol.reactions[u.sp]; return u.comp === 'x' ? r.Rx : u.comp === 'y' ? r.Ry : r.M; };
    const nm = (n) => RM.nodeName(model, n);
    // 1) o que cada apoio segura
    let intro = '<p>Um <b>apoio</b> é o que segura a estrutura no lugar. Cada coisa que ele impede vira uma <b>força desconhecida (reação)</b>:</p><ul class="tight">';
    (model.supports || []).forEach((sp) => {
      const n = nm(sp.n);
      if (sp.type === 'pin') intro += '<li><b>' + n + '</b>: apoio <b>fixo</b> (2º gênero, triângulo com hachura). Não deixa andar nem para o lado nem para cima/baixo ⇒ <b>2 incógnitas</b>: H<sub>' + n + '</sub> e V<sub>' + n + '</sub>.</li>';
      else if (sp.type === 'fixed') intro += '<li><b>' + n + '</b>: <b>engaste</b> (parede). Não deixa andar nem girar ⇒ <b>3 incógnitas</b>: H<sub>' + n + '</sub>, V<sub>' + n + '</sub> e o momento M<sub>' + n + '</sub>.</li>';
      else intro += '<li><b>' + n + '</b>: apoio <b>móvel</b> (1º gênero, triângulo com rodinha). Só impede ' + (sp.dir === 'x' ? 'andar para o lado ⇒ <b>1 incógnita</b>: H<sub>' + n + '</sub>.' : 'subir/descer ⇒ <b>1 incógnita</b>: V<sub>' + n + '</sub>. Para o lado ele “desliza”, então não tem H.') + '</li>';
    });
    const nh = (model.hinges || []).length;
    intro += '</ul><p>Total: <b>' + U.length + ' incógnitas</b>. O equilíbrio dá <b>3 equações</b> (ΣFx = 0, ΣFy = 0 e ΣM = 0)' + (nh ? ' e cada <b>rótula</b> dá mais uma (lá o momento é zero), somando <b>' + (3 + nh) + '</b>' : '') + '. Incógnitas = equações ⇒ dá para resolver (isostática).</p>' +
      '<p class="small muted">Regra de sinais que vamos usar: força para a direita (→) e para cima (↑) são positivas; momento anti-horário (↺) é positivo. Arbitramos todas as reações positivas; se der negativo, é só o sentido que estava ao contrário.</p>';
    // 2) resultantes
    const dist = loads.filter((l) => l.member !== undefined);
    let res = '';
    if (dist.length) {
      res = '<p>Uma carga distribuída (as setinhas em fila) é chata de usar na conta. Para calcular as <b>reações</b>, trocamos cada uma por <b>uma força só</b> (a resultante):</p><ul class="tight">';
      dist.forEach((l) => {
        const m = model.members[l.member], a = model.nodes[m.i], b = model.nodes[m.j];
        const L = Math.hypot(b.x - a.x, b.y - a.y), q = Math.abs(l.Fx || l.Fy) / L;
        res += '<li>Barra <b>' + nm(m.i) + nm(m.j) + '</b>: q = ' + F(q) + ' kN/m ao longo de ' + F(L) + ' m ⇒ resultante = ' + F(q) + ' × ' + F(L) + ' = <b>' + F(q * L) + ' kN</b> ' + (l.Fy ? (l.Fy < 0 ? '↓' : '↑') : (l.Fx > 0 ? '→' : '←')) + ', aplicada <b>no meio</b> da barra.</li>';
      });
      res += '</ul><p class="small muted">Atenção: a troca vale só para as reações. Para desenhar V e M, a carga continua distribuída.</p>';
    }
    // 3) equações candidatas
    const mk = (title, why) => ({ title, why, unk: [], kn: [] });
    const cands = [];
    const momentEq = (P, nodeSet, memberSet, title, why) => {
      const q = mk(title, why);
      U.forEach((u) => {
        if (nodeSet && !nodeSet.has(u.n)) return;
        const nd = model.nodes[u.n];
        if (u.comp === 'm') { q.unk.push({ u, c: 1, txt: u.sym }); return; }
        const m = (nd.x - P.x) * (u.comp === 'y' ? 1 : 0) - (nd.y - P.y) * (u.comp === 'x' ? 1 : 0);
        if (Math.abs(m) < 1e-9) return;
        q.unk.push({ u, c: m, txt: u.sym + ' × ' + F(Math.abs(m)) });
      });
      loads.forEach((l) => {
        if (nodeSet) {
          if (l.member !== undefined && !memberSet.has(l.member)) return;
          if (l.node !== undefined && !nodeSet.has(l.node)) return;
        }
        const m = (l.x - P.x) * l.Fy - (l.y - P.y) * l.Fx;
        if (Math.abs(m) < 1e-9) return;
        const arm = Math.abs(l.Fx) > 0 ? Math.abs(l.y - P.y) : Math.abs(l.x - P.x);
        q.kn.push({ v: m, txt: l.txt + ' × ' + F(arm) });
      });
      (model.loads || []).forEach((l) => { if (l.M && (!nodeSet || nodeSet.has(l.n))) q.kn.push({ v: l.M, txt: F(l.M) }); });
      return q;
    };
    (model.hinges || []).forEach((h) => {
      sideOfHinge(model, h).forEach((c) => {
        if (!U.some((u) => c.nodes.has(u.n))) return;
        const side = Array.from(c.nodes).map(nm).sort().join('');
        cands.push(momentEq(model.nodes[h], c.nodes, c.members, 'ΣM<sub>' + nm(h) + '</sub> = 0 só com o lado ' + side,
          'As reações são sempre da <b>estrutura inteira</b>, mas a estrutura inteira só dá 3 equações e aqui temos ' + U.length + ' incógnitas. A equação que falta vem da <b>rótula ' + nm(h) + '</b>: ela é uma “dobradiça” e não transmite momento. Então “cortamos” na rótula e olhamos <b>só o pedaço ' + side + '</b>: a soma dos momentos desse pedaço em torno de ' + nm(h) + ' tem que dar zero. A força que a rótula passa de um pedaço para o outro atua <b>em cima de ' + nm(h) + '</b> (braço zero), por isso ela some da conta. O valor que sai é a reação de verdade, da viga inteira.'));
      });
    });
    const supNodes = [];
    (model.supports || []).slice().sort((a, b) => (a.type === 'pin' ? -1 : 0) - (b.type === 'pin' ? -1 : 0)).forEach((sp) => { if (!supNodes.includes(sp.n)) supNodes.push(sp.n); });
    supNodes.forEach((n) => {
      cands.push(momentEq(model.nodes[n], null, null, 'ΣM<sub>' + nm(n) + '</sub> = 0 (estrutura inteira)',
        'Fazemos a soma dos momentos girando em torno de <b>' + nm(n) + '</b>. Truque: as reações que passam em ' + nm(n) + ' têm <b>braço zero</b>, então somem da conta e sobra menos incógnita. Momento = força × distância perpendicular até ' + nm(n) + '.'));
    });
    let e = mk('ΣF<sub>y</sub> = 0', 'Somamos todas as forças <b>verticais</b> (↑ positivo). A estrutura não sobe nem desce, então a soma é zero.');
    U.filter((u) => u.comp === 'y').forEach((u) => e.unk.push({ u, c: 1, txt: u.sym }));
    loads.filter((l) => l.Fy).forEach((l) => e.kn.push({ v: l.Fy, txt: l.txt }));
    cands.push(e);
    e = mk('ΣF<sub>x</sub> = 0', 'Somamos todas as forças <b>horizontais</b> (→ positivo). A estrutura não anda para os lados, então a soma é zero.');
    U.filter((u) => u.comp === 'x').forEach((u) => e.unk.push({ u, c: 1, txt: u.sym }));
    loads.filter((l) => l.Fx).forEach((l) => e.kn.push({ v: l.Fx, txt: l.txt }));
    if (e.unk.length) cands.push(e);

    // 4) resolve uma equação por vez
    const known = new Map(), used = new Set(), steps = [];
    const eqLine = (q) => {
      let s = '', first = true;
      q.unk.forEach((t) => { s += term(Math.sign(t.c), t.txt, first); first = false; });
      q.kn.forEach((t) => { s += term(Math.sign(t.v), t.txt, first); first = false; });
      return (s || '0') + ' = 0';
    };
    for (let it = 0; it < 12 && known.size < U.length; it++) {
      let pick = -1;
      for (let i = 0; i < cands.length; i++) {
        if (used.has(i)) continue;
        const rem = cands[i].unk.filter((t) => !known.has(t.u));
        if (rem.length === 1) { pick = i; break; }
      }
      if (pick < 0) break;
      used.add(pick);
      const q = cands[pick], t = q.unk.find((x) => !known.has(x.u));
      let S = 0;
      q.kn.forEach((k) => { S += k.v; });
      const subs = [];
      q.unk.forEach((x) => { if (known.has(x.u)) { S += x.c * known.get(x.u); subs.push(x.u.sym + ' = ' + F(known.get(x.u))); } });
      const v = val(t.u);
      let h = '<p>' + q.why + '</p><div class="eq">' + eqLine(q) + '</div>';
      if (subs.length) h += '<p class="small">Já sabemos ' + subs.join(' e ') + ' (passo anterior), então substituímos.</p>';
      h += '<p class="small">Fazendo as contas de tudo que é número, sobra:</p><div class="eq">' + RM.fmt(t.c) + ' · ' + t.u.sym + ' ' + (S >= 0 ? '+ ' : '− ') + F(Math.abs(S)) + ' = 0</div>';
      h += '<div class="eq">' + t.u.sym + ' = ' + (S >= 0 ? '−' : '') + F(Math.abs(S)) + ' / ' + RM.fmt(t.c) + ' = <b>' + RM.fmt(v) + (t.u.comp === 'm' ? ' kN·m' : ' kN') + '</b></div>';
      let dir;
      if (t.u.comp === 'x') dir = v >= 0 ? 'positivo ⇒ aponta para a <b>direita →</b>, como arbitramos.' : 'negativo ⇒ na verdade aponta para a <b>esquerda ←</b>.';
      else if (t.u.comp === 'y') dir = v >= 0 ? 'positivo ⇒ aponta para <b>cima ↑</b>, como arbitramos.' : 'negativo ⇒ na verdade aponta para <b>baixo ↓</b> (o apoio está “puxando” a estrutura).';
      else dir = v >= 0 ? 'positivo ⇒ gira no sentido <b>anti-horário ↺</b>.' : 'negativo ⇒ gira no sentido <b>horário ↻</b>.';
      if (Math.abs(v) < 0.005) dir = 'deu zero: esse apoio não precisa fazer força nessa direção.';
      h += '<p class="res">' + t.u.sym + ' = ' + F(Math.abs(v)) + ' — ' + dir + '</p>';
      known.set(t.u, v);
      steps.push({ title: 'Acha ' + t.u.sym.replace(/<[^>]+>/g, '') + ' com ' + q.title.replace(/<[^>]+>/g, '').split(' ')[0] + (q.title.indexOf('rótula') >= 0 || q.title.indexOf('lado') >= 0 ? ' (rótula)' : ''), eqTitle: q.title, html: h });
    }
    // incógnitas que não saíram uma por vez (sistema): mostra direto
    const left = U.filter((u) => !known.has(u));
    let leftHtml = '';
    if (left.length) leftHtml = '<p>As incógnitas restantes saem resolvendo as equações juntas (sistema): ' + left.map((u) => u.sym + ' = ' + RM.fmt(val(u))).join(' · ') + '.</p>';
    // 5) conferência com uma equação que não foi usada
    let check = '';
    const unused = cands.map((q, i) => ({ q, i })).filter((x) => !used.has(x.i));
    let chk = unused.find((x) => /ΣF<sub>y/.test(x.q.title)) || unused.find((x) => /estrutura inteira/.test(x.q.title)) || unused[0];
    if (!chk) {
      const sup = new Set((model.supports || []).map((s) => s.n));
      let far = 0;
      model.nodes.forEach((n, i) => { if (!sup.has(i) && (sup.has(far) || n.x > model.nodes[far].x)) far = i; });
      chk = { q: momentEq(model.nodes[far], null, null, 'ΣM<sub>' + nm(far) + '</sub> = 0 (ponto extra, só para conferir)', '') };
    }
    if (chk) {
      let s = 0, parts = [];
      chk.q.unk.forEach((x) => { const v2 = val(x.u); s += x.c * v2; parts.push((x.c * v2 >= 0 ? '+' : '−') + ' ' + F(Math.abs(x.c * v2))); });
      chk.q.kn.forEach((k) => { s += k.v; parts.push((k.v >= 0 ? '+' : '−') + ' ' + F(Math.abs(k.v))); });
      check = '<p>Sempre confira com uma equação que <b>não</b> foi usada. Se não der zero, tem conta errada!</p><div class="eq-t">' + chk.q.title + '</div><div class="eq">' + parts.join(' ').replace(/^\+ /, '') + ' = ' + F(s) + (Math.abs(s) < 0.02 ? ' ✓' : '') + '</div>' +
        (Math.abs(s) < 0.02 ? '<p class="note ok">Deu zero: as reações estão certas. ✓</p>' : '');
    }
    const results = U.map((u) => { const v = val(u); const arrow = u.comp === 'x' ? (v >= 0 ? '→' : '←') : u.comp === 'y' ? (v >= 0 ? '↑' : '↓') : (v >= 0 ? '↺' : '↻'); return u.sym + ' = ' + F(Math.abs(v)) + ' ' + arrow; }).join(' · ');
    return { intro, res, steps, leftHtml, check, results };
  };

  /* ---------- viga: V e M "andando" da esquerda para a direita ---------- */
  RM.beamWalk = function (model, sol) {
    const nm = (n) => RM.nodeName(model, n);
    const F = (v) => RM.fmt(v); // aqui os valores aparecem com sinal
    const Pn = (v) => (v < -0.004 ? '(' + RM.fmt(v) + ')' : RM.fmt(v));
    const order = model.members.map((m, k) => k).sort((a, b) => Math.min(model.nodes[model.members[a].i].x, model.nodes[model.members[a].j].x) - Math.min(model.nodes[model.members[b].i].x, model.nodes[model.members[b].j].x));
    const hinge = new Set(model.hinges || []);
    const V = [], M = [];
    let Vprev = 0, Mprev = 0;
    order.forEach((k, idx) => {
      const mm = model.members[k], m = sol.members[k];
      const n0 = mm.i, x0 = model.nodes[n0].x;
      // eventos no nó inicial
      const ev = [];
      (model.loads || []).forEach((l) => { if (l.n === n0 && l.Fy) ev.push((l.Fy > 0 ? '+' : '−') + F(Math.abs(l.Fy)) + ' (carga ' + (l.Fy < 0 ? '↓' : '↑') + ')'); });
      sol.reactions.forEach((r) => { if (r.n === n0 && Math.abs(r.Ry) > 1e-6) ev.push((r.Ry > 0 ? '+' : '−') + F(Math.abs(r.Ry)) + ' (reação ' + (r.Ry > 0 ? '↑' : '↓') + ')'); });
      const pre = idx === 0 ? 'Começamos na ponta esquerda, <b>' + nm(n0) + '</b> (x = ' + F(x0) + ' m). Antes dela não tem nada, então partimos de V = 0.' : 'Chegamos em <b>' + nm(n0) + '</b> (x = ' + F(x0) + ' m) com V = ' + F(Vprev) + '.';
      if (ev.length) V.push(pre + ' Aqui tem força concentrada: ' + ev.join(' e ') + '. Força para cima faz o V <b>subir</b>, para baixo faz <b>descer</b> ⇒ V pula para <b>' + F(m.V0) + '</b>.');
      else V.push(pre + (idx === 0 ? '' : ' Não tem força concentrada aqui, então o V não pula.'));
      const q = memberQ(mm);
      if (q) V.push('Trecho <b>' + nm(mm.i) + nm(mm.j) + '</b> (' + F(m.L) + ' m) tem carga distribuída de ' + F(Math.abs(q)) + ' kN/m ↓. A cada metro o V desce ' + F(Math.abs(q)) + ': desce ' + F(Math.abs(q)) + ' × ' + F(m.L) + ' = ' + F(Math.abs(q) * m.L) + ' ⇒ vai de ' + F(m.V0) + ' até <b>' + F(m.VL) + '</b> numa <b>linha inclinada</b>.' + (m.ext ? ' No caminho ele <b>cruza o zero</b> (guarde isso para o momento!).' : ''));
      else V.push('Trecho <b>' + nm(mm.i) + nm(mm.j) + '</b> (' + F(m.L) + ' m) <b>não tem carga distribuída</b> ⇒ o V fica <b>parado</b> em ' + F(m.V0) + ' (linha reta horizontal).');
      Vprev = m.VL;
      // momento
      if (idx === 0) {
        const rM = sol.reactions.find((r) => r.n === n0 && Math.abs(r.M || 0) > 1e-6);
        M.push('Na ponta esquerda <b>' + nm(n0) + '</b> o momento é <b>' + F(m.M0) + '</b>' + (rM ? ' (é o engaste segurando a viga: M começa com o valor da reação de momento).' : ' (ponta livre ou apoio simples na ponta: nada para fazer girar ⇒ M = 0).'));
      }
      const area = (m.V0 + m.VL) / 2 * m.L;
      let t = 'Trecho <b>' + nm(mm.i) + nm(mm.j) + '</b>: o momento muda o tanto da <b>área do V</b> nesse trecho. Área = ' + (q ? '(V início + V fim)/2 × L = (' + Pn(m.V0) + ' + ' + Pn(m.VL) + ')/2 × ' + F(m.L) : 'V × L = ' + Pn(m.V0) + ' × ' + F(m.L)) + ' = ' + F(area) + ' ⇒ M vai de ' + F(m.M0) + ' para <b>' + F(m.ML) + '</b>. ';
      t += q ? 'Como o V é inclinado, o M é uma <b>curva (parábola)</b>.' : 'Como o V é constante, o M é uma <b>reta</b>.';
      if (m.ext) {
        const d0 = m.ext.s;
        t += '<div class="eq">O V zera em d₀ = V₀ / q = ' + F(Math.abs(m.V0)) + ' / ' + F(Math.abs(q)) + ' = ' + F(d0) + ' m do início do trecho</div><div class="eq">Mmáx = M₀ + área do triângulo até o zero = ' + F(m.M0) + ' + (' + F(m.V0) + ' × ' + F(d0) + ')/2 = <b>' + F(m.ext.M) + ' kN·m</b></div><span class="small muted">É o “topo da parábola”: onde o V passa pelo zero, o M para de subir e começa a descer.</span>';
      }
      M.push(t);
      if (hinge.has(mm.j)) M.push('Chegamos na <b>rótula ' + nm(mm.j) + '</b>: ali o momento <b>tem que ser zero</b>. Deu ' + F(m.ML) + ' ✓');
      Mprev = m.ML;
    });
    const lastK = order[order.length - 1], last = model.members[lastK], lm = sol.members[lastK];
    const endEv = [];
    (model.loads || []).forEach((l) => { if (l.n === last.j && l.Fy) endEv.push(F(Math.abs(l.Fy)) + ' ' + (l.Fy < 0 ? '↓' : '↑')); });
    sol.reactions.forEach((r) => { if (r.n === last.j && Math.abs(r.Ry) > 1e-6) endEv.push(F(Math.abs(r.Ry)) + ' ' + (r.Ry > 0 ? '↑' : '↓')); });
    V.push('Chegamos na ponta direita <b>' + nm(last.j) + '</b> com V = ' + F(lm.VL) + (endEv.length ? '. A força de ' + endEv.join(' e ') + ' faz o V voltar para <b>zero</b> ✓' : ' ✓') + '. Se não voltasse a zero, teria erro nas reações!');
    M.push('Na ponta direita <b>' + nm(last.j) + '</b> o M termina em ' + F(lm.ML) + ' ✓ (ponta livre ou apoio simples ⇒ tem que ser zero).');
    return { V, M };
  };
  function memberQ(mm) { return mm.w && mm.w.y ? mm.w.y : 0; }

  /* ---------- texto: método dos nós ---------- */
  RM.trussSteps = function (model, sol) {
    const N = sol.members.map((m) => m.N0);
    const known = new Array(model.members.length).fill(false);
    const adj = model.nodes.map(() => []);
    model.members.forEach((m, k) => { adj[m.i].push(k); adj[m.j].push(k); });
    const steps = [];
    const done = new Set();
    const ext = model.nodes.map(() => ({ x: 0, y: 0, terms: { x: [], y: [] } }));
    (model.loads || []).forEach((l) => {
      if (l.Fx) ext[l.n].terms.x.push({ v: l.Fx, txt: 'carga ' + F(l.Fx) });
      if (l.Fy) ext[l.n].terms.y.push({ v: l.Fy, txt: 'carga ' + F(l.Fy) });
    });
    sol.reactions.forEach((r) => {
      const nm = RM.nodeName(model, r.n);
      if (Math.abs(r.Rx) > 1e-9) ext[r.n].terms.x.push({ v: r.Rx, txt: 'H<sub>' + nm + '</sub>' });
      if (Math.abs(r.Ry) > 1e-9) ext[r.n].terms.y.push({ v: r.Ry, txt: 'V<sub>' + nm + '</sub>' });
    });
    const dir = (n, k) => {
      const m = model.members[k], o = m.i === n ? m.j : m.i;
      const a = model.nodes[n], b = model.nodes[o];
      const L = Math.hypot(b.x - a.x, b.y - a.y);
      return { ex: clean((b.x - a.x) / L), ey: clean((b.y - a.y) / L) };
    };
    let guard = 0;
    while (done.size < model.nodes.length && guard++ < 100) {
      let pick = -1, best = 99;
      model.nodes.forEach((_, n) => {
        if (done.has(n)) return;
        const unk = adj[n].filter((k) => !known[k]).length;
        if (unk >= 1 && unk <= 2 && unk < best) { best = unk; pick = n; }
      });
      if (pick < 0) break;
      const n = pick, nm = RM.nodeName(model, n);
      const unk = adj[n].filter((k) => !known[k]);
      const kn = adj[n].filter((k) => known[k]);
      const lines = [];
      ['x', 'y'].forEach((ax) => {
        let s = '', first = true;
        ext[n].terms[ax].forEach((t) => { s += term(Math.sign(t.v), F(t.v), first); first = false; });
        kn.forEach((k) => {
          const d = dir(n, k), c = ax === 'x' ? d.ex : d.ey;
          if (Math.abs(c) < 1e-9) return;
          s += term(Math.sign(c), '(' + RM.fmt(N[k]) + ')·' + RM.fmt(Math.abs(c), 3), first);
          first = false;
        });
        unk.forEach((k) => {
          const d = dir(n, k), c = ax === 'x' ? d.ex : d.ey;
          if (Math.abs(c) < 1e-9) return;
          s += term(Math.sign(c), 'F<sub>' + RM.memberName(model, k) + '</sub>·' + RM.fmt(Math.abs(c), 3), first);
          first = false;
        });
        if (s) lines.push('ΣF<sub>' + ax + '</sub> = 0: ' + s + ' = 0');
      });
      const res = unk.map((k) => {
        known[k] = true;
        const v = N[k];
        return 'F<sub>' + RM.memberName(model, k) + '</sub> = ' + RM.fmt(v) + ' kN ' + (Math.abs(v) < 0.005 ? '(barra nula)' : v > 0 ? '(T – tração)' : '(C – compressão)');
      });
      steps.push({
        node: nm, lines, res,
        unk: unk.map((k) => RM.memberName(model, k)), kn: kn.map((k) => RM.memberName(model, k) + ' = ' + RM.fmt(N[k])),
        ext: ext[n].terms.x.map((t) => t.txt + ' ' + (t.v > 0 ? '→' : '←') + (/carga/.test(t.txt) ? '' : ' = ' + F(t.v))).concat(
          ext[n].terms.y.map((t) => t.txt + ' ' + (t.v > 0 ? '↑' : '↓') + (/carga/.test(t.txt) ? '' : ' = ' + F(t.v))))
      });
      done.add(n);
      model.nodes.forEach((_, n2) => { if (!done.has(n2) && adj[n2].every((k) => known[k])) done.add(n2); });
    }
    return steps;
  };

  RM.trussGeometry = function (model) {
    const out = [];
    model.members.forEach((m, k) => {
      const a = model.nodes[m.i], b = model.nodes[m.j];
      const dx = Math.abs(b.x - a.x), dy = Math.abs(b.y - a.y);
      if (dx < 1e-9 || dy < 1e-9) return;
      const L = Math.hypot(dx, dy);
      out.push({ name: RM.memberName(model, k), dx, dy, L, sin: dy / L, cos: dx / L });
    });
    return out;
  };

  /* ---------- estado plano de tensões ---------- */
  RM.stress = function (sx, sy, txy) {
    const c = (sx + sy) / 2, a = (sx - sy) / 2;
    const R = Math.hypot(a, txy);
    let tp = 0.5 * Math.atan2(2 * txy, sx - sy) * 180 / Math.PI; // ângulo de σ1 a partir de x (anti-horário +)
    // forma da professora: θp1 = ½·arctg(2τxy/(σx−σy)), θp2 = θp1 + 90°
    const tg = Math.abs(sx - sy) < 1e-12 ? Infinity : 2 * txy / (sx - sy);
    const thp1 = Math.abs(sx - sy) < 1e-12 ? 45 * Math.sign(txy || 1) : 0.5 * Math.atan(tg) * 180 / Math.PI;
    const sAt = (th) => c + a * Math.cos(2 * th * Math.PI / 180) + txy * Math.sin(2 * th * Math.PI / 180);
    return { c, R, s1: c + R, s2: c - R, tmax: R, thp: tp, ths: tp - 45, tg, thp1, thp2: thp1 + 90, sAt1: sAt(thp1), sAt2: sAt(thp1 + 90) };
  };
  RM.stressRot = function (sx, sy, txy, thDeg) {
    const t = 2 * thDeg * Math.PI / 180, a = (sx - sy) / 2, c = (sx + sy) / 2;
    return {
      sx: c + a * Math.cos(t) + txy * Math.sin(t),
      sy: c - a * Math.cos(t) - txy * Math.sin(t),
      txy: -a * Math.sin(t) + txy * Math.cos(t)
    };
  };

  if (typeof module !== 'undefined') module.exports = RM;
})(typeof window !== 'undefined' ? window : globalThis);
