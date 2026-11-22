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
  RM.parse = function (s) {
    if (s === null || s === undefined) return NaN;
    s = String(s).trim().replace(/\s/g, '').replace('−', '-').replace(',', '.');
    if (s === '') return NaN;
    return Number(s);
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
    const momTerm = (x, y, Fx, Fy) => -((x - O.x) * Fy - (y - O.y) * Fx); // horário +
    const mt = (P, x, y, Fx, Fy, txt) => {
      const m = -((x - P.x) * Fy - (y - P.y) * Fx);
      if (Math.abs(m) < 1e-9) return null;
      const arm = Math.abs(Fx) > 0 ? Math.abs(y - P.y) : Math.abs(x - P.x);
      return { sign: Math.sign(m), txt: txt + ' × ' + F(arm) };
    };
    const buildM = (P, nodeSet, memberSet, title) => {
      let str = '', fst = true;
      U.forEach((u) => {
        if (nodeSet && !nodeSet.has(u.n)) return;
        const nd = model.nodes[u.n];
        if (u.comp === 'm') { str += term(-1, u.sym, fst); fst = false; return; }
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
      (model.loads || []).forEach((l) => { if (l.M && (!nodeSet || nodeSet.has(l.n))) { str += term(-Math.sign(l.M), F(l.M), fst); fst = false; } });
      if (!str) str = '0';
      out.push({ title, eq: str + ' = 0' });
    };
    buildM(O, null, null, 'ΣM<sub>' + RM.nodeName(model, sp0.n) + '</sub> = 0 (horário +)');
    (model.hinges || []).forEach((h) => {
      const comps = sideOfHinge(model, h);
      // escolhe o lado com menos incógnitas (mas com pelo menos uma)
      let best = null, bestN = 99;
      comps.forEach((c) => {
        const nU = U.filter((u) => c.nodes.has(u.n)).length;
        if (nU > 0 && nU < bestN) { best = c; bestN = nU; }
      });
      if (!best) return;
      buildM(model.nodes[h], best.nodes, best.members, 'ΣM<sub>' + RM.nodeName(model, h) + '</sub> = 0 (rótula: só o lado ' + Array.from(best.nodes).map((n) => RM.nodeName(model, n)).sort().join('') + ', horário +)');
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
      steps.push({ node: nm, lines, res });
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
    return { c, R, s1: c + R, s2: c - R, tmax: R, thp: tp, ths: tp - 45 };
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
