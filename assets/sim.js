/* Simulador da 3ª EE: a estrutura vem com uma "solução" com erros plantados.
   O aluno avalia cada item (certo/errado e qual o erro), como na prova. */
(function (G) {
  const RM = G.RM, F = RM.fmt, $ = RM.$;
  const mname = (model, k) => RM.memberName(model, k);
  const nname = (model, n) => RM.nodeName(model, n);
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const figBox = (svg, cap) => '<div class="figbox">' + (cap ? '<div class="figcap">' + cap + '</div>' : '') + svg + '</div>';

  /* ---------- reamostragem de diagramas ---------- */
  function resample(L, fn, extS) {
    const pts = [];
    for (let i = 0; i <= 24; i++) pts.push(L * i / 24);
    if (extS !== undefined) { pts.push(extS); pts.sort((a, b) => a - b); }
    return pts.map((s) => ({ s, v: fn(s) }));
  }
  function memberInfo(model, sol) {
    const deg = model.nodes.map(() => 0);
    model.members.forEach((m) => { deg[m.i]++; deg[m.j]++; });
    const sup = new Set(model.supports.map((s) => s.n));
    return sol.members.map((m, k) => {
      const mm = model.members[k];
      const freeI = deg[mm.i] === 1 && !sup.has(mm.i), freeJ = deg[mm.j] === 1 && !sup.has(mm.j);
      return { k, hasQ: Math.abs(m.py) > 1e-9, freeI, freeJ, overhang: freeI || freeJ, m };
    });
  }

  /* ---------- injeção de erros em vigas e pórticos ---------- */
  function applyFrameErrors(model, sol, spec) {
    const D = RM.diagrams(model, sol);
    const W = clone(D);
    let R = clone(sol.reactions);
    const info = memberInfo(model, sol);
    const notes = {};
    if (spec.R === 'inv') R.forEach((r) => { r.Rx = -r.Rx; r.Ry = -r.Ry; r.M = -r.M; });
    if (spec.R === 'hinv') R.forEach((r) => { r.Rx = -r.Rx; });
    if (spec.R === 'swap') {
      const v = R.filter((r) => Math.abs(r.Ry) > 1e-6);
      const a = v[0], b = v[v.length - 1];
      const t = a.Ry; a.Ry = b.Ry; b.Ry = t;
      notes.swap = [nname(model, a.n), nname(model, b.n)];
    }
    if (spec.R === 'val') {
      const r = R.find((x) => Math.abs(x.Ry) > 1e-6);
      r.Ry = Math.round(r.Ry * 1.25 * 100) / 100 + 0.5;
      notes.val = nname(model, r.n);
    }
    if (spec.N) {
      const d = W[spec.N.k];
      d.N.forEach((p) => { p.v = -p.v; }); d.lab.N.forEach((p) => { p.v = -p.v; });
    }
    if (spec.V) {
      const it = info[spec.V.k], d = W[spec.V.k], m = it.m;
      if (spec.V.type === 'const') {
        const v = Math.round(((m.V0 + m.VL) / 2) * 100) / 100;
        d.V = resample(m.L, () => v); d.lab.V = [{ s: 0, v }, { s: m.L, v }];
        notes.V = v;
      } else {
        const v = m.V0;
        let a, b;
        if (it.freeJ) { a = 2 * v; b = 0; } else if (it.freeI) { a = 0; b = 2 * v; } else { a = 1.5 * v; b = 0.5 * v; }
        d.V = resample(m.L, (s) => a + (b - a) * s / m.L); d.lab.V = [{ s: 0, v: a }, { s: m.L, v: b }];
        notes.V = [a, b];
      }
    }
    if (spec.Ms) {
      const it = info[spec.Ms.k], d = W[spec.Ms.k], m = it.m;
      if (spec.Ms.type === 'line') {
        d.M = resample(m.L, (s) => m.M0 + (m.ML - m.M0) * s / m.L);
        d.lab.M = [{ s: 0, v: m.M0 }, { s: m.L, v: m.ML }];
      } else {
        const big = Math.abs(m.M0) > Math.abs(m.ML) ? m.M0 : m.ML;
        const b = 0.45 * (Math.abs(big) > 0.1 ? big : 1);
        d.M = resample(m.L, (s) => m.M0 + (m.ML - m.M0) * s / m.L + b * 4 * s * (m.L - s) / (m.L * m.L));
        d.lab.M = [{ s: 0, v: m.M0 }, { s: m.L, v: m.ML }];
      }
    }
    if (spec.Mv) {
      const it = info[spec.Mv.k], d = W[spec.Mv.k], m = it.m, Wv = spec.Mv.value;
      if (spec.Mv.type === 'max') {
        const s0 = m.ext.s, base = d.M.slice();
        const bump = (s) => (s * (m.L - s)) / (s0 * (m.L - s0));
        const prevFn = (s) => { // interpola o diagrama atual (pode já ter outro erro)
          for (let j = 1; j < base.length; j++) if (base[j].s >= s - 1e-9) { const p0 = base[j - 1], p1 = base[j]; return p0.v + (p1.v - p0.v) * ((s - p0.s) / ((p1.s - p0.s) || 1)); }
          return base[base.length - 1].v;
        };
        d.M = resample(m.L, (s) => prevFn(s) + (Wv - m.ext.M) * bump(s), s0);
        d.lab.M = d.lab.M.map((l) => (l.ext ? { s: s0, v: Wv, ext: true } : l));
        if (!d.lab.M.some((l) => l.ext)) d.lab.M.push({ s: s0, v: Wv, ext: true });
      } else {
        const atJ = spec.Mv.end === 'j', M0 = m.M0, ML = m.ML;
        const delta = Wv - (atJ ? ML : M0);
        d.M = resample(m.L, (s) => m.at(s).M + delta * (atJ ? s / m.L : 1 - s / m.L), m.ext ? m.ext.s : undefined);
        d.lab.M = d.lab.M.map((l) => ((atJ && l.s > m.L - 1e-9) || (!atJ && l.s < 1e-9) ? { s: l.s, v: Wv } : (l.ext ? { s: l.s, v: m.at(l.s).M + delta * (atJ ? l.s / m.L : 1 - l.s / m.L), ext: true } : l)));
      }
    }
    return { D, W, R, notes };
  }

  function wrongMax(rng, m) {
    const c = m.ext.M;
    const forgot = m.M0 + m.V0 * m.ext.s; // esqueceu o termo q·d0²/2
    const cands = [];
    if (Math.abs(forgot - c) > Math.max(0.3, 0.12 * Math.abs(c))) cands.push(forgot);
    const f = 1 + rng.pick([0.17, 0.25, 0.35, -0.2, 0.45]);
    cands.push(c * f + (Math.abs(c) < 1 ? 0.8 * Math.sign(c || 1) : 0));
    const v = rng.pick(cands);
    return Math.round(v * 100) / 100;
  }

  function pickSpec(rng, model, sol, isFrame) {
    const info = memberInfo(model, sol);
    const spec = { R: 'ok' };
    let errs = 0;
    const r = rng();
    if (isFrame) { if (r < 0.3) { spec.R = sol.reactions.some((x) => Math.abs(x.Rx) > 1e-6) ? 'hinv' : 'inv'; errs++; } }
    else if (r < 0.15) { spec.R = 'inv'; errs++; } else if (r < 0.28 && sol.reactions.filter((x) => Math.abs(x.Ry) > 1e-6).length >= 2) { spec.R = 'swap'; errs++; }
    if (isFrame && rng.chance(0.35)) {
      const cand = info.filter((it) => Math.abs(it.m.N0) > 0.05 || Math.abs(it.m.NL) > 0.05);
      if (cand.length) { spec.N = { k: rng.pick(cand).k }; errs++; }
    }
    // forma do cortante / momento
    const vCand = info.filter((it) => (it.hasQ && Math.abs(it.m.V0 - it.m.VL) > 0.1) || (!it.hasQ && Math.abs(it.m.V0) > 0.05));
    if (vCand.length && rng.chance(0.65)) {
      const pref = vCand.filter((it) => it.overhang);
      const it = rng.pick(pref.length && rng.chance(0.7) ? pref : vCand);
      spec.V = { k: it.k, type: it.hasQ ? 'const' : 'lin' };
      errs++;
      if (rng.chance(0.8) && (Math.abs(it.m.M0) > 0.05 || Math.abs(it.m.ML) > 0.05)) spec.Ms = { k: it.k, type: it.hasQ ? 'line' : 'parab' };
    } else {
      const mCand = info.filter((it) => Math.abs(it.m.M0) > 0.05 || Math.abs(it.m.ML) > 0.05);
      if (mCand.length && rng.chance(0.4)) { const it = rng.pick(mCand); spec.Ms = { k: it.k, type: it.hasQ ? 'line' : 'parab' }; errs++; }
    }
    // valor do momento
    const xCand = info.filter((it) => it.m.ext && Math.abs(it.m.ext.M) > 0.2 && (!spec.Ms || spec.Ms.k !== it.k));
    if (rng.chance(0.75) || errs === 0) {
      if (xCand.length && (!isFrame || rng.chance(0.6))) {
        const it = rng.pick(xCand);
        spec.Mv = { k: it.k, type: 'max', value: wrongMax(rng, it.m) };
      } else {
        // erro de valor num nó
        const nCand = [];
        info.forEach((it) => {
          if (spec.Ms && spec.Ms.k === it.k) return;
          if (Math.abs(it.m.M0) > 0.3 && !it.freeI) nCand.push({ it, end: 'i', v: it.m.M0 });
          if (Math.abs(it.m.ML) > 0.3 && !it.freeJ) nCand.push({ it, end: 'j', v: it.m.ML });
        });
        if (nCand.length) {
          const c = rng.pick(nCand);
          const f = rng.pick([1.25, 1.4, 0.6, 1.5]);
          spec.Mv = { k: c.it.k, type: 'node', end: c.end, value: Math.round(c.v * f * 100) / 100 };
        }
      }
    }
    if (!spec.Mv && !spec.V && !spec.Ms && spec.R === 'ok' && !spec.N && !rng.chance(0.1)) spec.R = 'inv';
    return spec;
  }

  /* ---------- itens de avaliação ---------- */
  function choiceItem(id, title, w, correctIdx, opts, expl) {
    return { id, title, w, type: 'choice', options: opts.map((t, i) => ({ t, ok: i === correctIdx })), expl };
  }
  function shuffleKeepFirst(rng, opts, correctIdx) {
    // mantém "está correto" em primeiro e embaralha o resto
    const first = opts[0], rest = opts.slice(1).map((t, i) => ({ t, ok: i + 1 === correctIdx }));
    const sh = rng.shuffle(rest);
    const all = [{ t: first, ok: correctIdx === 0 }].concat(sh);
    return all;
  }

  function reactionsTxt(model, R) {
    return R.map((r) => {
      const nm = nname(model, r.n), parts = [];
      if (Math.abs(r.Rx) > 0.004) parts.push('H<sub>' + nm + '</sub> = ' + F(Math.abs(r.Rx)) + ' ' + (r.Rx > 0 ? '→' : '←'));
      if (Math.abs(r.Ry) > 0.004) parts.push('V<sub>' + nm + '</sub> = ' + F(Math.abs(r.Ry)) + ' ' + (r.Ry > 0 ? '↑' : '↓'));
      if (Math.abs(r.M || 0) > 0.004) parts.push('M<sub>' + nm + '</sub> = ' + F(Math.abs(r.M)));
      return parts.join(', ');
    }).filter(Boolean).join(' · ');
  }
  function sumLoads(model, sol) {
    let sx = 0, sy = 0;
    (model.loads || []).forEach((l) => { sx += l.Fx; sy += l.Fy; });
    model.members.forEach((m, k) => { if (m.w) { sx += m.w.x * sol.members[k].L; sy += m.w.y * sol.members[k].L; } });
    return { sx, sy };
  }

  function frameItems(rng, model, sol, spec, notes, isFrame) {
    const info = memberInfo(model, sol);
    const items = [];
    const ld = sumLoads(model, sol);
    const rTrue = reactionsTxt(model, sol.reactions);
    const sumR = sol.reactions.reduce((a, r) => a + r.Ry, 0);
    // 1. Reações
    {
      const opts = ['As reações estão corretas (intensidades e sentidos).', 'As intensidades estão corretas, mas os sentidos estão invertidos.',
        isFrame ? 'A reação horizontal está com o sentido invertido; as verticais estão certas.' : 'Os valores de dois apoios estão trocados entre si.',
        'As intensidades estão erradas: ΣFy não fecha com as cargas.'];
      const idx = { ok: 0, inv: 1, hinv: 2, swap: 2, val: 3 }[spec.R];
      let ex = '<p><b>Reações corretas:</b> ' + rTrue + '.</p><p>Conferência: ΣFy ⇒ reações verticais somam ' + F(sumR) + ' kN e as cargas verticais somam ' + F(-ld.sy) + ' kN.' + (Math.abs(ld.sx) > 1e-6 ? ' ΣFx ⇒ a soma das reações horizontais (' + F(-ld.sx) + ' kN) equilibra as cargas horizontais.' : '') + '</p>';
      if (spec.R === 'inv') ex += '<p class="note bad">Na solução apresentada as reações estão no <b>mesmo sentido das cargas</b>, o que é impossível: as reações precisam equilibrá-las (ΣF = 0). Esse foi o erro da treliça da manhã no 3EE.</p>';
      if (spec.R === 'hinv') ex += '<p class="note bad">A reação horizontal aponta no mesmo sentido das cargas horizontais; ΣFx não fecha.</p>';
      if (spec.R === 'swap') ex += '<p class="note bad">Os valores de ' + notes.swap.join(' e ') + ' foram trocados. ΣFy continua fechando, mas ΣM em torno de um apoio não fecha. Por isso sempre confira com ΣM.</p>';
      items.push({ id: 'R', title: 'Reações de apoio', w: 1.5, type: 'choice', options: [{ t: opts[0], ok: idx === 0 }, { t: opts[1], ok: idx === 1 }, { t: opts[2], ok: idx === 2 }, { t: opts[3], ok: idx === 3 }], expl: ex });
    }
    // 2. Normal (pórtico)
    if (isFrame) {
      const cand = info.filter((it) => Math.abs(it.m.N0) > 0.05 || Math.abs(it.m.NL) > 0.05);
      let pool = rng.shuffle(cand.map((it) => it.k));
      if (spec.N) pool = [spec.N.k].concat(pool.filter((k) => k !== spec.N.k));
      pool = pool.slice(0, 3);
      const opts = [{ t: 'O diagrama de esforço normal está correto.', ok: !spec.N }];
      pool.forEach((k) => {
        const m = sol.members[k], shownTension = (spec.N && spec.N.k === k) ? (m.N0 < 0) : (m.N0 > 0);
        opts.push({ t: 'Barra ' + mname(model, k) + ': o sinal está trocado (é ' + (shownTension ? 'compressão, não tração' : 'tração, não compressão') + ').', ok: !!(spec.N && spec.N.k === k) });
      });
      let ex = '<p><b>N correto por barra:</b> ' + sol.members.map((m, k) => mname(model, k) + ' = ' + F(m.N0) + (Math.abs(m.N0 - m.NL) > 0.01 ? ' a ' + F(m.NL) : '')).join('; ') + '.</p>';
      if (spec.N) ex += '<p class="note bad">Na barra ' + mname(model, spec.N.k) + ' o sinal foi invertido. Pense fisicamente: um pilar que “segura” a estrutura (reação para cima no pé) está <b>comprimido</b> (−).</p>';
      items.push({ id: 'N', title: 'Diagrama de esforço normal', w: 1.0, type: 'choice', options: [opts[0]].concat(rng.shuffle(opts.slice(1))), expl: ex });
    }
    // 3. Cortante (forma)
    {
      const cand = info.filter((it) => (it.hasQ && Math.abs(it.m.V0 - it.m.VL) > 0.1) || (!it.hasQ && Math.abs(it.m.V0) > 0.05));
      let pool = rng.shuffle(cand.map((it) => it.k));
      if (spec.V) pool = [spec.V.k].concat(pool.filter((k) => k !== spec.V.k));
      pool = pool.slice(0, 3);
      const stmt = (k) => info[k].hasQ ? 'Trecho ' + mname(model, k) + ': deveria ser inclinado (há carga distribuída), e não constante.' : 'Trecho ' + mname(model, k) + ': deveria ser constante (não há carga distribuída), e não inclinado.';
      const opts = [{ t: 'O diagrama de esforço cortante está correto.', ok: !spec.V }];
      pool.forEach((k) => opts.push({ t: stmt(k), ok: !!(spec.V && spec.V.k === k) }));
      let ex = '<p>Regra: com carga distribuída o V é <b>linear</b>; sem carga distribuída o V é <b>constante</b>; força concentrada dá <b>salto</b>.</p>';
      if (spec.V) {
        const m = sol.members[spec.V.k];
        ex += '<p class="note bad">Trecho <b>' + mname(model, spec.V.k) + '</b>: ' + (info[spec.V.k].hasQ ? 'há carga distribuída, então V varia <b>linearmente de ' + F(m.V0) + ' a ' + F(m.VL) + '</b> (triangular/trapezoidal), e não constante ' + F(notes.V) + '.' : 'não há carga distribuída (só a carga concentrada), então V é <b>constante = ' + F(m.V0) + '</b>, e não variando de ' + F(notes.V[0]) + ' a ' + F(notes.V[1]) + '.') + '</p>';
      } else ex += '<p class="note ok">Todos os trechos respeitam a regra.</p>';
      items.push({ id: 'V', title: 'Diagrama de esforço cortante (formato)', w: 1.0, type: 'choice', options: [opts[0]].concat(rng.shuffle(opts.slice(1))), expl: ex });
    }
    // 4. Momento (forma)
    {
      const cand = info.filter((it) => Math.abs(it.m.M0) > 0.05 || Math.abs(it.m.ML) > 0.05 || it.m.ext);
      let pool = rng.shuffle(cand.map((it) => it.k));
      if (spec.Ms) pool = [spec.Ms.k].concat(pool.filter((k) => k !== spec.Ms.k));
      pool = pool.slice(0, 3);
      const stmt = (k) => info[k].hasQ ? 'Trecho ' + mname(model, k) + ': deveria ser uma parábola (há carga distribuída), e não uma reta.' : 'Trecho ' + mname(model, k) + ': deveria ser uma reta (não há carga distribuída), e não uma curva.';
      const opts = [{ t: 'O formato do diagrama de momento fletor está correto.', ok: !spec.Ms }];
      pool.forEach((k) => opts.push({ t: stmt(k), ok: !!(spec.Ms && spec.Ms.k === k) }));
      let ex = '<p>Regra: com carga distribuída o M é <b>parábola</b>; sem carga distribuída o M é <b>reta</b>. Em rótulas e pontas livres, M = 0.</p>';
      if (spec.Ms) {
        const m = sol.members[spec.Ms.k];
        ex += '<p class="note bad">Trecho <b>' + mname(model, spec.Ms.k) + '</b>: ' + (info[spec.Ms.k].hasQ ? 'tem carga distribuída ⇒ o M é uma <b>parábola</b> de ' + F(m.M0) + ' a ' + F(m.ML) + '.' : 'não tem carga distribuída ⇒ o M é uma <b>reta</b> de ' + F(m.M0) + ' a ' + F(m.ML) + ' (variação = V·L = ' + F(m.V0) + '×' + F(m.L) + ').') + '</p>';
      } else ex += '<p class="note ok">Os formatos estão coerentes com as cargas.</p>';
      items.push({ id: 'Ms', title: 'Diagrama de momento fletor (formato)', w: 1.0, type: 'choice', options: [opts[0]].concat(rng.shuffle(opts.slice(1))), expl: ex });
    }
    // 5. Momento (valores)
    {
      const opts = [{ t: 'Os valores do momento fletor estão corretos.', ok: !spec.Mv }];
      const xs = info.filter((it) => it.m.ext && Math.abs(it.m.ext.M) > 0.2);
      const add = [];
      if (spec.Mv) {
        const k = spec.Mv.k, m = sol.members[k];
        if (spec.Mv.type === 'max') {
          add.push({ t: 'O Mmáx do trecho ' + mname(model, k) + ' está errado: o correto é ' + F(Math.abs(m.ext.M)) + ' kN·m.', ok: true });
          add.push({ t: 'O Mmáx do trecho ' + mname(model, k) + ' está errado: o correto é ' + F(Math.abs(m.M0 + m.V0 * m.ext.s + 0.5 * m.py * m.ext.s * m.ext.s * 0.5)) + ' kN·m.', ok: false });
        } else {
          const n = spec.Mv.end === 'j' ? model.members[k].j : model.members[k].i;
          const cv = spec.Mv.end === 'j' ? m.ML : m.M0;
          add.push({ t: 'O momento no nó ' + nname(model, n) + ' (barra ' + mname(model, k) + ') está errado: o correto é ' + F(Math.abs(cv)) + ' kN·m.', ok: true });
          add.push({ t: 'O momento no nó ' + nname(model, n) + ' (barra ' + mname(model, k) + ') está errado: o correto é ' + F(Math.abs(cv) * 0.5) + ' kN·m.', ok: false });
        }
      }
      rng.shuffle(xs).slice(0, 2).forEach((it) => {
        if (spec.Mv && spec.Mv.k === it.k) return;
        add.push({ t: 'O Mmáx do trecho ' + mname(model, it.k) + ' está errado: o correto é ' + F(Math.abs(it.m.ext.M) * 1.2 + 0.3) + ' kN·m.', ok: false });
      });
      if (add.length < 3) add.push({ t: 'O momento deveria ser zero no apoio central.', ok: false });
      let ex = '';
      if (spec.Mv) {
        const k = spec.Mv.k, m = sol.members[k];
        if (spec.Mv.type === 'max') {
          const d0 = m.ext.s;
          ex += '<p class="note bad">O Mmáx do trecho <b>' + mname(model, k) + '</b> foi apresentado como ' + F(Math.abs(spec.Mv.value)) + ', mas o certo é <b>' + F(Math.abs(m.ext.M)) + ' kN·m</b>.</p>' +
            '<div class="eq">d₀ = V₀/|q| = ' + F(Math.abs(m.V0)) + '/' + F(Math.abs(m.py)) + ' = ' + F(d0) + ' m</div>' +
            '<div class="eq">Mmáx = M₀ + V₀·d₀ + q·d₀²/2 = ' + F(m.M0) + ' + ' + F(m.V0) + '×' + F(d0) + ' + (' + F(m.py) + ')×' + F(d0) + '²/2 = ' + F(m.ext.M) + ' kN·m</div>' +
            '<p class="small">Ou pela área do cortante: M₀ + V₀·d₀/2 = ' + F(m.M0) + ' + ' + F(m.V0 * d0 / 2) + ' = ' + F(m.M0 + m.V0 * d0 / 2) + '.</p>';
        } else {
          const n = spec.Mv.end === 'j' ? model.members[k].j : model.members[k].i;
          const list = [];
          sol.members.forEach((mm, kk) => { const me = model.members[kk]; if (me.i === n) list.push(mname(model, kk) + ': ' + F(Math.abs(mm.M0))); if (me.j === n) list.push(mname(model, kk) + ': ' + F(Math.abs(mm.ML))); });
          ex += '<p class="note bad">No nó <b>' + nname(model, n) + '</b> a barra ' + mname(model, k) + ' foi apresentada com ' + F(Math.abs(spec.Mv.value)) + ', mas o equilíbrio do nó exige <b>' + F(Math.abs(spec.Mv.end === 'j' ? m.ML : m.M0)) + ' kN·m</b>.</p><p>Momentos que chegam no nó ' + nname(model, n) + ' (corretos): ' + list.join('; ') + '. Num nó de 2 barras eles são iguais; num nó de 3 barras um é a soma/diferença dos outros dois.</p>';
        }
      } else ex += '<p class="note ok">Valores conferem.</p>';
      ex += '<p class="small muted">Valores corretos: ' + sol.members.map((m, k) => mname(model, k) + ' [' + F(m.M0) + '; ' + F(m.ML) + (m.ext ? '; máx ' + F(m.ext.M) : '') + ']').join(' · ') + '</p>';
      items.push({ id: 'Mv', title: 'Momento fletor (valores)', w: isFrame ? 2.0 : 2.5, type: 'choice', options: [opts[0]].concat(rng.shuffle(add)), expl: ex });
    }
    return items;
  }

  /* ---------- questões ---------- */
  function qFrameLike(rng, kind, preset) {
    let model, title, spec, sol, src;
    if (preset) { model = preset.model; sol = RM.solve(model); spec = preset.spec; title = preset.title; src = preset.src; }
    else {
      const tpl = kind === 'viga' ? (rng.chance(0.55) ? 'gerber' : undefined) : undefined;
      const g = RM.generate(kind === 'viga' ? 'viga' : 'portico', Math.floor(rng() * 1e9) + 1, tpl);
      model = g.model; sol = g.sol; title = g.title; src = 'Gerada aleatoriamente';
      spec = pickSpec(rng, model, sol, kind !== 'viga');
    }
    const isFrame = model.type === 'frame';
    const E = applyFrameErrors(model, sol, spec);
    const items = frameItems(rng, model, sol, spec, E.notes, isFrame);
    const statement = isFrame
      ? 'Um pórtico está submetido ao carregamento da figura (a). A figura (b) apresenta a solução: reações de apoio e diagramas de esforço normal, cortante e momento fletor. Avalie os resultados, identifique erros e acertos e explique cada um.'
      : 'Uma viga está submetida a um carregamento e apresenta as reações de apoio e os diagramas de esforço cortante e momento fletor, conforme mostrado abaixo. Diante dos resultados, identifique erros e acertos, valores e explique os erros.';
    const kinds = isFrame ? ['N', 'V', 'M'] : ['V', 'M'];
    const names = { N: 'Esforço normal', V: 'Esforço cortante', M: 'Momento fletor' };
    const W = 620;
    const figs = (D, R, tag) => figBox(RM.draw(model, { width: W, loads: false, reactions: R, dims: false }), tag + ' Reações') +
      kinds.map((k) => figBox(RM.draw(model, { width: W, loads: false, dims: false, diagram: { kind: k, data: D } }), tag + ' ' + names[k])).join('');
    return {
      kind: isFrame ? 'portico' : 'viga', title: isFrame ? 'Pórtico' : 'Viga', src, sub: title, statement, items,
      figA: '<div class="figA">' + figBox(RM.draw(model, { width: W }), '(a) Carregamento') + '</div>',
      figB: '<div class="' + (isFrame ? 'figs2' : 'figs1') + '">' + figs(E.W, E.R, '(b)') + '</div>',
      figC: '<div class="' + (isFrame ? 'figs2' : 'figs1') + '">' + figs(E.D, sol.reactions, 'Correto ·') + '</div>'
    };
  }

  function qTruss(rng, preset) {
    let model, sol, spec, title, src;
    if (preset) { model = preset.model; sol = RM.solve(model); spec = preset.spec; title = preset.title; src = preset.src; }
    else {
      const g = RM.generate('trelica', Math.floor(rng() * 1e9) + 1, rng.chance(0.5) ? 'parede' : undefined);
      model = g.model; sol = g.sol; title = g.title; src = 'Gerada aleatoriamente';
      const nz = sol.members.map((m, k) => k).filter((k) => Math.abs(sol.members[k].N0) > 0.01);
      const r = rng();
      spec = { R: rng.chance(0.4) ? 'inv' : 'ok' };
      if (spec.R === 'inv' && rng.chance(0.6)) spec.bars = { type: 'all' };
      else if (r < 0.75) spec.bars = { type: 'set', set: rng.shuffle(nz).slice(0, rng.int(2, Math.min(3, nz.length))) };
      else if (r < 0.9) spec.bars = { type: 'val', set: [rng.pick(nz)] };
      else spec.bars = { type: 'none' };
      if (spec.R === 'ok' && spec.bars.type === 'none') spec.bars = { type: 'set', set: rng.shuffle(nz).slice(0, 2) };
    }
    const N = sol.members.map((m) => m.N0);
    const Nw = N.slice();
    const wrongSet = new Set();
    if (spec.bars.type === 'all') N.forEach((v, k) => { if (Math.abs(v) > 0.005) { Nw[k] = -v; wrongSet.add(k); } });
    if (spec.bars.type === 'set') spec.bars.set.forEach((k) => { Nw[k] = -N[k]; wrongSet.add(k); });
    if (spec.bars.type === 'val') spec.bars.set.forEach((k) => {
      const geo = RM.trussGeometry(model).find((g) => g.name === mname(model, k));
      Nw[k] = geo ? N[k] * (geo.sin / geo.cos) : N[k] * 1.5;
      if (Math.abs(Nw[k] - N[k]) < 0.05) Nw[k] = N[k] * 1.5;
      Nw[k] = Math.round(Nw[k] * 100) / 100; wrongSet.add(k);
    });
    const Rw = clone(sol.reactions);
    if (spec.R === 'inv') Rw.forEach((r) => { r.Rx = -r.Rx; r.Ry = -r.Ry; });
    const items = [];
    {
      const opts = ['As reações estão corretas (intensidades e sentidos).', 'As intensidades estão corretas, mas os sentidos estão invertidos.', 'As intensidades estão erradas.', 'Faltou a reação horizontal.'];
      let ex = '<p><b>Reações corretas:</b> ' + reactionsTxt(model, sol.reactions) + '.</p>';
      ex += RM.reactionSteps(model, sol).eqs.map((e) => '<div class="eq-t">' + e.title + '</div><div class="eq">' + e.eq + '</div>').join('');
      if (spec.R === 'inv') ex += '<p class="note bad">As reações apresentadas estão <b>no mesmo sentido das forças aplicadas</b>, então não as equilibram. Intensidades certas, sentidos errados (1,5 ponto na prova da manhã).</p>';
      items.push({ id: 'R', title: 'Reações de apoio', w: 1.5, type: 'choice', options: [{ t: opts[0], ok: spec.R !== 'inv' }, { t: opts[1], ok: spec.R === 'inv' }, { t: opts[2], ok: false }, { t: opts[3], ok: false }], expl: ex });
    }
    {
      const ts = RM.trussSteps(model, sol);
      let ex = '<p>Barras com erro: ' + (wrongSet.size ? Array.from(wrongSet).map((k) => '<b>' + mname(model, k) + '</b> (mostrado ' + F(Nw[k]) + ', correto ' + F(N[k]) + ')').join('; ') : 'nenhuma') + '.</p>';
      if (spec.bars.type === 'all') ex += '<p class="note bad">Todas as intensidades estão certas, mas com <b>sinais trocados</b>: o que é tração aparece como compressão e vice-versa.</p>';
      if (spec.bars.type === 'set') ex += '<p class="note bad">Essas barras estão com o <b>sinal trocado</b>. Raciocínio físico: na treliça em balanço, o banzo de cima é tracionado e o de baixo comprimido; numa treliça biapoiada, o banzo de cima é comprimido e o de baixo tracionado.</p>';
      if (spec.bars.type === 'val') ex += '<p class="note bad">A intensidade está errada (típico de trocar sen por cos na projeção da barra inclinada).</p>';
      ex += '<details><summary>Ver método dos nós completo</summary>' + ts.map((s) => '<div class="eq-t">Nó ' + s.node + '</div>' + s.lines.map((l) => '<div class="eq">' + l + '</div>').join('') + s.res.map((r) => '<div class="res small">' + r + '</div>').join('')).join('') + '</details>';
      items.push({ id: 'B', title: 'Esforços nas barras: marque as barras ERRADAS', w: 2.5, type: 'bars', bars: model.members.map((m, k) => ({ name: mname(model, k), wrong: wrongSet.has(k) })), expl: ex });
    }
    const W = 620;
    return {
      kind: 'trelica', title: 'Treliça', src, sub: title,
      statement: 'Os carregamentos da treliça são apresentados na figura (a). A solução das reações e dos esforços em cada uma das barras é mostrada na figura (b). Avalie os resultados, identifique erros e acertos, a repercussão desses valores e explique cada um deles.',
      items,
      figA: '<div class="figA">' + figBox(RM.draw(model, { width: W }), '(a) Carregamento') + '</div>',
      figB: '<div class="figA">' + figBox(RM.draw(model, { width: W, loads: false, reactions: Rw, truss: { N: Nw, names: true }, dims: false }), '(b) Solução apresentada (+ tração, − compressão)') + '</div>',
      figC: '<div class="figA">' + figBox(RM.draw(model, { width: W, loads: false, reactions: sol.reactions, truss: { N, names: true }, dims: false }), 'Correto') + '</div>'
    };
  }

  function qStress(rng) {
    const st = RM.genStress(rng), r = RM.stress(st.sx, st.sy, st.txy);
    const errs = {};
    const pool = rng.shuffle(['el', 'cr', 'pr', 'tm']);
    const nErr = rng.pick([1, 2, 2, 3]);
    pool.slice(0, nErr).forEach((e) => { errs[e] = true; });
    const typeCR = rng.pick(['R', 'C']), typeTM = rng.pick(['t', 'th']), typePR = rng.pick(['swap', 'sign']);
    const shown = { c: r.c, R: r.R, s1: r.s1, s2: r.s2, tmax: r.tmax, thp: r.thp1 };
    if (errs.cr) { if (typeCR === 'R') shown.R = Math.hypot(st.sx - st.sy, st.txy); else shown.c = (st.sx - st.sy) / 2; }
    if (errs.pr) { if (typePR === 'swap') { shown.s1 = r.s2; shown.s2 = r.s1; } else { shown.s2 = r.R - r.c; if (Math.abs(shown.s2 - r.s2) < 0.05) shown.s2 = -r.s2 - 10; } }
    if (errs.tm) { if (typeTM === 't') shown.tmax = r.s1 - r.s2; else shown.thp = 2 * r.thp1; }
    const elShown = { sx: st.sx, sy: st.sy, txy: st.txy, tyx: errs.el ? -st.txy : st.txy };
    const items = [];
    items.push({ id: 'el', title: 'Elemento de tensões (componentes)', w: 1, type: 'choice', options: [
      { t: 'O elemento está correto.', ok: !errs.el },
      { t: 'τyx deveria ter a mesma intensidade e formar o “par” com τxy (τxy = τyx, por ΣM = 0 no elemento).', ok: !!errs.el },
      { t: 'σx deveria ser de compressão (setas entrando).', ok: false },
      { t: 'Faltou σz no elemento plano.', ok: false }],
      expl: '<p>Pelo equilíbrio de momentos do elemento (ΣMz = 0): τxy·ΔA·a − τyx·ΔA·a = 0 ⇒ <b>τxy = τyx</b>. As tensões de cisalhamento das faces vizinhas “se encontram” num canto (ou saem do mesmo canto).</p>' + (errs.el ? '<p class="note bad">No desenho, τyx foi colocado no sentido oposto, de modo que o elemento giraria. Isso não é equilíbrio.</p>' : '') });
    const cOk = 'C = (σx+σy)/2 = (' + F(st.sx) + ' + ' + F(st.sy) + ')/2 = ' + F(r.c) + ' MPa';
    const rOk = 'R = √[((σx−σy)/2)² + τxy²] = √[(' + F((st.sx - st.sy) / 2) + ')² + (' + F(st.txy) + ')²] = ' + F(r.R) + ' MPa';
    items.push({ id: 'cr', title: 'Centro e raio do círculo de Mohr', w: 1, type: 'choice', options: [
      { t: 'Centro e raio estão corretos.', ok: !errs.cr },
      { t: 'O raio está errado: faltou dividir (σx − σy) por 2.', ok: !!errs.cr && typeCR === 'R' },
      { t: 'O centro está errado: C = (σx + σy)/2, e não (σx − σy)/2.', ok: !!errs.cr && typeCR === 'C' },
      { t: 'O raio deveria ser τxy.', ok: false }],
      expl: '<div class="eq">' + cOk + '</div><div class="eq">' + rOk + '</div>' });
    items.push({ id: 'pr', title: 'Tensões principais', w: 1, type: 'choice', options: [
      { t: 'σ₁ e σ₂ estão corretas.', ok: !errs.pr },
      { t: 'σ₁ e σ₂ estão trocadas: σ₁ é sempre a maior (C + R).', ok: !!errs.pr && typePR === 'swap' },
      { t: 'σ₂ está errada: σ₂ = C − R.', ok: !!errs.pr && typePR === 'sign' },
      { t: 'As principais deveriam ser σx e σy.', ok: false }],
      expl: '<div class="eq">σ₁ = C + R = ' + F(r.c) + ' + ' + F(r.R) + ' = ' + F(r.s1) + ' MPa</div><div class="eq">σ₂ = C − R = ' + F(r.c) + ' − ' + F(r.R) + ' = ' + F(r.s2) + ' MPa</div>' });
    items.push({ id: 'tm', title: 'τmáx e ângulo principal', w: 1, type: 'choice', options: [
      { t: 'τmáx e θp estão corretos.', ok: !errs.tm },
      { t: 'τmáx está errado: τmáx = R = (σ₁ − σ₂)/2.', ok: !!errs.tm && typeTM === 't' },
      { t: 'θp está errado: faltou dividir por 2 (tg 2θp = 2τxy/(σx − σy)).', ok: !!errs.tm && typeTM === 'th' },
      { t: 'θp deveria ser sempre 45°.', ok: false }],
      expl: '<div class="eq">τmáx = R = ' + F(r.R) + ' MPa</div><div class="eq">tg 2θp = 2τxy/(σx − σy) = ' + F(2 * st.txy) + '/' + F(st.sx - st.sy) + ' ⇒ θp1 = ' + F(r.thp1) + '° e θp2 = ' + F(r.thp2) + '°</div><p class="small muted">θp1 = ½·arctg[2τxy/(σx − σy)], como nos slides; θp2 = θp1 + 90°.</p>' });
    const tbl = (o) => '<table class="tbl"><tr><th>Grandeza</th><th class="num">Valor</th></tr>' +
      [['Centro C (MPa)', o.c], ['Raio R (MPa)', o.R], ['σ₁ (MPa)', o.s1], ['σ₂ (MPa)', o.s2], ['τmáx (MPa)', o.tmax]].map((x) => '<tr><td>' + x[0] + '</td><td class="num">' + F(x[1]) + '</td></tr>').join('') +
      '<tr><td>θp1 (graus)</td><td class="num">' + F(o.thp, 2) + '</td></tr></table>';
    return {
      kind: 'tensao', title: 'Estado de tensões', src: 'Gerada aleatoriamente', sub: 'Estado plano: σx = ' + F(st.sx) + ', σy = ' + F(st.sy) + ', τxy = ' + F(st.txy) + ' MPa',
      statement: 'Um ponto de uma peça está no estado plano de tensões dado em (a): σx = ' + F(st.sx) + ' MPa, σy = ' + F(st.sy) + ' MPa e τxy = ' + F(st.txy) + ' MPa. Em (b) estão o elemento desenhado, o círculo de Mohr e os resultados calculados. Avalie cada item e aponte os erros.',
      items,
      figA: '<div class="figs2">' + figBox(RM.drawElement(elShown), '(b) Elemento apresentado') + figBox(RM.drawMohr(st.sx, st.sy, st.txy, { c: shown.c, R: shown.R }), '(b) Círculo de Mohr apresentado') + '</div>',
      figB: '<div class="figbox" style="padding:10px"><div class="figcap">(b) Resultados apresentados</div>' + tbl(shown) + '</div>',
      figC: '<div class="figs2">' + figBox(RM.drawElement(st), 'Correto · elemento') + figBox(RM.drawMohr(st.sx, st.sy, st.txy), 'Correto · Mohr') + '<div class="figbox" style="padding:10px">' + tbl(r) + '</div></div>'
    };
  }

  function qAxial(rng) {
    const bar = RM.genAxial(rng), sol = RM.axialSolve(bar);
    const errs = {};
    rng.shuffle(['N', 'S', 'D']).slice(0, rng.pick([1, 2, 2])).forEach((e) => { errs[e] = true; });
    const tN = rng.pick(['lower', 'sign']), tS = rng.pick(['diam', 'unit']), tD = rng.pick(['E', 'sum']);
    const shown = sol.segs.map((s) => Object.assign({}, s));
    if (errs.N) { if (tN === 'lower') { shown[1].N = shown[0].N === shown[1].N ? shown[1].N * 2 : -bar.loads[1].P; } else { shown.forEach((s) => { s.N = -s.N; }); } }
    const kS = rng.int(0, 1);
    if (errs.S && tS === 'diam') shown[kS].A = Math.PI * Math.pow(bar.segs[kS].d, 2);
    shown.forEach((s, i) => {
      s.sigma = (s.N / s.A) * 1000;
      s.delta = (s.N * bar.segs[i].L) / (bar.segs[i].E * s.A);
    });
    if (errs.S && tS === 'unit') shown[kS].sigma = shown[kS].sigma / 1000;
    let total = shown.reduce((a, s) => a + s.delta, 0);
    if (errs.D) { if (tD === 'E') { const k = rng.int(0, 1); shown[k].delta = shown[k].delta / 1000; total = shown.reduce((a, s) => a + s.delta, 0); } else { total = shown[0].delta - shown[1].delta; } }
    const nm = (v) => F(v) + ' kN';
    const items = [
      { id: 'N', title: 'Esforço normal em cada trecho', w: 1, type: 'choice', options: [
        { t: 'Os esforços normais estão corretos.', ok: !errs.N },
        { t: 'No trecho BC o normal deve acumular as cargas de cima: N_BC = −(P₁ + P₂).', ok: !!errs.N && tN === 'lower' },
        { t: 'Os sinais estão trocados: a barra está comprimida (ou tracionada) ao contrário do mostrado.', ok: !!errs.N && tN === 'sign' },
        { t: 'O normal deveria ser igual nos dois trechos.', ok: false }],
        expl: '<p>Corte em cada trecho e olhe as cargas <b>acima</b> do corte: N<sub>AB</sub> = ' + nm(sol.segs[0].N) + '; N<sub>BC</sub> = ' + nm(sol.segs[1].N) + '. Carga para baixo no topo ⇒ compressão (−).</p>' },
      { id: 'S', title: 'Área e tensão normal', w: 1.5, type: 'choice', options: [
        { t: 'As áreas e as tensões estão corretas.', ok: !errs.S },
        { t: 'A área foi calculada com o diâmetro no lugar do raio: A = π·d²/4.', ok: !!errs.S && tS === 'diam' },
        { t: 'Erro de unidade: kN/mm² × 1000 = MPa.', ok: !!errs.S && tS === 'unit' },
        { t: 'A tensão deveria usar o comprimento da barra.', ok: false }],
        expl: sol.segs.map((s, i) => '<div class="eq">' + s.name + ': A = π·' + bar.segs[i].d + '²/4 = ' + F(s.A) + ' mm² ⇒ σ = N/A = ' + F(s.N) + '×1000/' + F(s.A) + ' = ' + F(s.sigma) + ' MPa</div>').join('') },
      { id: 'D', title: 'Deformação (δ = N·L / E·A)', w: 1.5, type: 'choice', options: [
        { t: 'As deformações e o total estão corretos.', ok: !errs.D },
        { t: 'Erro de unidade no E: com E em GPa (= kN/mm²), N em kN e L, A em mm, δ sai direto em mm.', ok: !!errs.D && tD === 'E' },
        { t: 'O δ total é a soma (com sinal) dos δ de cada trecho.', ok: !!errs.D && tD === 'sum' },
        { t: 'δ deveria ser calculado com o comprimento total da barra e uma área média.', ok: false }],
        expl: sol.segs.map((s, i) => '<div class="eq">δ<sub>' + s.name + '</sub> = ' + F(s.N) + '×' + bar.segs[i].L + '/(' + bar.segs[i].E + '×' + F(s.A) + ') = ' + F(s.delta, 4) + ' mm</div>').join('') + '<div class="eq">δ total = ' + F(sol.total, 4) + ' mm (' + (sol.total < 0 ? 'encurtamento' : 'alongamento') + '); deflexão em B = δ<sub>BC</sub> = ' + F(sol.segs[1].delta, 4) + ' mm</div>' }
    ];
    const tbl = (S, tot) => '<table class="tbl"><tr><th>Trecho</th><th class="num">N (kN)</th><th class="num">A (mm²)</th><th class="num">σ (MPa)</th><th class="num">δ (mm)</th></tr>' +
      S.map((s) => '<tr><td>' + s.name + '</td><td class="num">' + F(s.N) + '</td><td class="num">' + F(s.A) + '</td><td class="num">' + F(s.sigma) + '</td><td class="num">' + F(s.delta, 4) + '</td></tr>').join('') +
      '<tr><td colspan="4"><b>δ total</b></td><td class="num"><b>' + F(tot, 4) + '</b></td></tr></table>';
    return {
      kind: 'axial', title: 'Tensão e deformação', src: 'Gerada aleatoriamente (estilo Exemplo 02 dos slides)', sub: 'Barra composta ' + bar.segs.map((s) => s.mat).join(' + '),
      statement: 'Duas barras cilíndricas maciças estão ligadas em B e carregadas como na figura (a). AB é de ' + bar.segs[0].mat + ' (E = ' + bar.segs[0].E + ' GPa) e BC de ' + bar.segs[1].mat + ' (E = ' + bar.segs[1].E + ' GPa). A tabela (b) traz uma solução. Avalie os resultados e aponte os erros.',
      items,
      figA: figBox(RM.drawBar(bar), '(a) Barra e cargas'),
      figB: '<div class="figbox" style="padding:10px"><div class="figcap">(b) Solução apresentada</div>' + tbl(shown, total) + '</div>',
      figC: '<div class="figbox" style="padding:10px"><div class="figcap">Correto</div>' + tbl(sol.segs, sol.total) + '</div>'
    };
  }

  /* ---------- provas reais do 3EE ---------- */
  function presetBeam(which) {
    const ex = RM.EXAMPLES.viga.find((e) => e.id === 'p3-viga');
    const spec = which === 'm'
      ? { R: 'ok', V: { k: 0, type: 'const' }, Ms: { k: 0, type: 'line' }, Mv: { k: 1, type: 'max', value: 3.28 } }
      : { R: 'ok', V: { k: 4, type: 'lin' }, Ms: { k: 4, type: 'parab' }, Mv: { k: 3, type: 'max', value: 4.02 } };
    return { model: ex.model, spec, title: ex.title, src: 'Prova 3EE 2026.1 – ' + (which === 'm' ? 'manhã' : 'noite') };
  }
  function presetTruss(which) {
    const ex = RM.EXAMPLES.trelica.find((e) => e.id === 'p3t');
    const spec = which === 'm' ? { R: 'inv', bars: { type: 'all' } } : { R: 'ok', bars: { type: 'set', set: [0, 1, 5] } };
    return { model: ex.model, spec, title: ex.title, src: 'Prova 3EE 2026.1 – ' + (which === 'm' ? 'manhã' : 'noite') };
  }

  /* ---------- 4ª prova: questões de calcular (resposta numérica) ---------- */
  const numItem = (id, title, w, fields, expl) => ({ id, title, w, type: 'num', fields, expl });
  function qSapata(rng, preset) {
    const d = preset || {
      P: rng.pick([200, 250, 300, 350, 400]), Ap: rng.pick([5.5e-3, 6.2e-3, 7.548e-3, 8.4e-3, 9.6e-3]), bp: rng.pick([0.25, 0.30, 0.35, 0.40]),
      gamma: 25, t: rng.pick([0.25, 0.30, 0.35, 0.40]), sadm: rng.pick([150, 175, 190, 200, 220, 250])
    };
    const r = RM.sapataSolve(d);
    const items = [
      numItem('a', 'a) Tensão normal no pilar', 1, [{ lab: 'σ pilar (MPa)', v: r.sp / 1000 }], RM.sapataSteps(d).split('<div class="eq-t">b)')[0]),
      numItem('b', 'b) Tensão sob a placa de base', 1, [{ lab: 'σ placa (MPa)', v: r.spl / 1000 }], '<div class="eq-t">b)' + RM.sapataSteps(d).split('<div class="eq-t">b)')[1].split('<div class="eq-t">c)')[0]),
      numItem('c', 'c) Dimensões da sapata (com peso próprio)', 1.5, [{ lab: 'A sapata (m²)', v: r.As }, { lab: 'lado (m)', v: r.lado }], '<div class="eq-t">c)' + RM.sapataSteps(d).split('<div class="eq-t">c)')[1])
    ];
    return {
      kind: 'sapata', title: 'Tensão: pilar, placa e sapata', src: preset ? preset.src + ' (enunciado reconstruído pelo gabarito)' : 'Gerada aleatoriamente (estilo 4EE Q1)', sub: 'P = ' + F(d.P) + ' kN',
      statement: 'Um pilar com área de seção A = ' + RM.fmt(d.Ap * 1000, 3) + ' × 10⁻³ m² recebe uma carga axial P = ' + F(d.P) + ' kN e se apoia numa placa de base quadrada de ' + F(d.bp) + ' m × ' + F(d.bp) + ' m, sobre uma sapata quadrada de concreto (γ = ' + F(d.gamma) + ' kN/m³) com ' + F(d.t) + ' m de espessura. A tensão admissível do solo é ' + F(d.sadm) + ' kPa. Determine: (a) a tensão no pilar; (b) a tensão sob a placa de base; (c) a área e o lado da sapata, considerando o seu peso próprio.',
      items, figA: '', figB: '', figC: '<div class="note">Respostas: σ pilar = ' + F(r.sp / 1000) + ' MPa · σ placa = ' + F(r.spl / 1000) + ' MPa · A = ' + F(r.As) + ' m² · lado = ' + F(r.lado) + ' m</div>'
    };
  }
  function qMohr4(rng, preset) {
    let st = preset;
    if (!st) {
      do { st = { sx: rng.int(-20, 30) * rng.pick([1, 5]), sy: rng.int(-30, 20) * rng.pick([1, 5]), txy: rng.int(-15, 15) * rng.pick([1, 5]) }; } while (st.txy === 0 || st.sx === st.sy || Math.abs(st.sx) > 200 || Math.abs(st.sy) > 200);
    }
    const r = RM.stress(st.sx, st.sy, st.txy);
    const all = RM.mohrSteps(st.sx, st.sy, st.txy);
    const part = (a, b) => { const i = all.indexOf('<div class="eq-t">' + a); const j = b ? all.indexOf('<div class="eq-t">' + b) : all.length; return all.slice(i, j); };
    const items = [
      numItem('a', 'a) Planos principais', 1, [{ lab: 'θp1 (graus)', v: r.thp1, tol: 0.3 }, { lab: 'θp2 (graus)', v: r.thp2, tol: 0.3 }], part('a)', 'b)')),
      numItem('b', 'b) Tensões principais', 1, [{ lab: 'σmáx (MPa)', v: r.s1 }, { lab: 'σmín (MPa)', v: r.s2 }], part('b)', 'c)')),
      numItem('c', 'c) Cisalhamento máximo e tensão normal', 0.6, [{ lab: 'τmáx (MPa)', v: r.R }, { lab: 'σ′ correspondente (MPa)', v: r.c }], part('c)', 'd)')),
      numItem('d', 'd) Círculo de Mohr: centro e raio', 0.4, [{ lab: 'centro C (MPa)', v: r.c }, { lab: 'raio R (MPa)', v: r.R }], part('d)'))
    ];
    return {
      kind: 'mohr', title: 'Estado plano de tensões', src: preset ? preset.src : 'Gerada aleatoriamente (estilo Lista 08 / 4EE Q2)', sub: 'σx = ' + F(st.sx) + ', σy = ' + F(st.sy) + ', τxy = ' + F(st.txy) + ' MPa',
      statement: 'Para o estado plano de tensões dado (σx = ' + F(st.sx) + ' MPa, σy = ' + F(st.sy) + ' MPa, τxy = ' + F(st.txy) + ' MPa), determine: (a) os planos principais; (b) as tensões principais; (c) a tensão de cisalhamento máxima e a tensão normal correspondente; (d) trace o círculo de Mohr (informe centro e raio).',
      items, figA: '<div class="figA">' + figBox(RM.drawElement(st), 'Elemento') + '</div>', figB: '',
      figC: '<div class="figs2">' + figBox(RM.drawMohr(st.sx, st.sy, st.txy), 'Círculo de Mohr') + '</div>'
    };
  }
  function qInercia(rng, preset) {
    let ex = preset;
    if (!ex) { const g = RM.genSection(RM.rng(Math.floor(rng() * 1e9) + 1)); ex = { src: 'Gerada aleatoriamente (estilo 4EE Q3)', title: g.title, unit: g.unit, pieces: g.pieces }; }
    const sol = RM.sectionSolve(ex.pieces), u = ex.unit;
    const tb = RM.sectionTables(sol, u);
    const items = [
      numItem('cg', 'Centroide', 1, [{ lab: 'x̄ (' + u + ')', v: sol.xb }, { lab: 'ȳ (' + u + ')', v: sol.yb }], tb.split('<div class="eq-t">2)')[0]),
      numItem('ix', 'Momento de inércia Ix', 1.5, [{ lab: 'Ix (' + u + '⁴)', v: sol.Ix, tol: 0.015 }], '<div class="eq-t">2)' + tb.split('<div class="eq-t">2)')[1].split('<div class="eq-t">3)')[0]),
      numItem('iy', 'Momento de inércia Iy', 1.5, [{ lab: 'Iy (' + u + '⁴)', v: sol.Iy, tol: 0.015 }], '<div class="eq-t">3)' + tb.split('<div class="eq-t">3)')[1])
    ];
    return {
      kind: 'inercia', title: 'Momento de inércia', src: ex.src, sub: ex.title,
      statement: 'Determine o momento de inércia da seção transversal de uma viga em relação aos eixos baricêntricos x e y (cotas em ' + u + '; use a origem de referência marcada). Pode digitar 62952101, 62.952.101,33, 6,295e7 ou 6,295x10^7.' + RM.tablesHTML(),
      items, figA: '<div class="figA">' + figBox(RM.drawSection(ex.pieces, null, { unit: u }), 'Seção') + '</div>', figB: '',
      figC: '<div class="figA">' + figBox(RM.drawSection(ex.pieces, sol, { unit: u }), 'CG e eixos baricêntricos') + '</div>'
    };
  }
  const sec = (id) => RM.SECTIONS.find((e) => e.id === id);

  /* ---------- Final: questões de calcular ---------- */
  const big = (v) => (Math.abs(v) >= 1e4 ? RM.sci(v) : F(v));
  const eqs = (list) => list.map((e) => '<div class="eq-t">' + e.title + '</div><div class="eq">' + e.eq + '</div>').join('');
  function reactFields(model, sol) {
    const out = [];
    sol.reactions.forEach((r) => {
      const nm = nname(model, r.n);
      if (Math.abs(r.Rx) > 1e-6) out.push({ lab: 'H<sub>' + nm + '</sub> (kN, + →)', v: r.Rx });
      if (Math.abs(r.Ry) > 1e-6) out.push({ lab: 'V<sub>' + nm + '</sub> (kN, + ↑)', v: r.Ry });
      if (Math.abs(r.M || 0) > 1e-6) out.push({ lab: 'M<sub>' + nm + '</sub> (kN·m, + ↺)', v: r.M });
    });
    return out;
  }
  const reactExpl = (model, sol) => '<p>Desenhe as reações, escreva <b>ΣM = 0</b> num apoio (anti-horário +) para achar uma, depois <b>ΣFy = 0</b> e <b>ΣFx = 0</b>.</p>' + eqs(RM.reactionSteps(model, sol).eqs) + '<p class="small"><b>Resultado:</b> ' + reactionsTxt(model, sol.reactions) + '</p>';

  // Q1 da Final: treliça + tensão e deformação de uma barra
  const MATS = [{ E: 180, t: 'E = 180 MPa (= 180 × 10³ kPa), como na Final' }, { E: 180, t: 'E = 180 MPa (= 180 × 10³ kPa), como na Final' }, { E: 12000, t: 'E = 12 GPa (madeira)' }, { E: 70000, t: 'E = 70 GPa (alumínio)' }, { E: 200000, t: 'E = 200 GPa (aço)' }];
  function qTrelAx(rng, preset) {
    let model, sol, bar, Acm, mat, src, sub;
    if (preset) {
      model = RM.mk('truss', [['A', 0, 0], ['D', 2, 2], ['C', 4, 0], ['E', 6, 2], ['B', 8, 0]],
        [['A', 'D'], ['D', 'C'], ['C', 'E'], ['E', 'B'], ['D', 'E'], ['A', 'C'], ['C', 'B']], [['A', 'roller'], ['B', 'pin']], [['D', 3, 0], ['C', 0, -8]]);
      sol = RM.solve(model); bar = model.members.findIndex((m, k) => mname(model, k) === (preset.which === 'm' ? 'EB' : 'AD'));
      Acm = 33.6; mat = MATS[0]; src = preset.src; sub = 'Treliça em “W”, barra ' + mname(model, bar);
    } else {
      const g = RM.generate('trelica', Math.floor(rng() * 1e9) + 1, rng.chance(0.65) ? 'final' : undefined);
      model = g.model; sol = g.sol; src = 'Gerada aleatoriamente (estilo Final Q1)'; sub = g.title;
      const sup = new Set(model.supports.map((s) => s.n));
      const nz = sol.members.map((m, k) => k).filter((k) => Math.abs(sol.members[k].N0) > 0.05);
      const geo = (k) => { const m = model.members[k], a = model.nodes[m.i], b = model.nodes[m.j]; return Math.abs(a.x - b.x) > 1e-9 && Math.abs(a.y - b.y) > 1e-9; };
      const pref = nz.filter((k) => geo(k) && (sup.has(model.members[k].i) || sup.has(model.members[k].j)));
      bar = rng.pick(pref.length && rng.chance(0.7) ? pref : nz);
      Acm = rng.pick([12, 20, 25, 33.6, 40, 50]); mat = rng.pick(MATS);
    }
    const mm = model.members[bar], a = model.nodes[mm.i], b = model.nodes[mm.j], nm = mname(model, bar);
    const dx = Math.abs(b.x - a.x), dy = Math.abs(b.y - a.y), L = Math.hypot(dx, dy);
    const N = sol.members[bar].N0, Am = Acm * 1e-4, sk = N / Am, sM = sk / 1000, eps = sM / mat.E, dm = eps * L;
    const useCm = Math.abs(dm) >= 1e-3, dU = useCm ? dm * 100 : dm * 1000, uD = useCm ? 'cm' : 'mm';
    const tipo = N < 0 ? 'compressão' : 'tração', def = N < 0 ? 'encurtamento' : 'alongamento';
    const ts = RM.trussSteps(model, sol);
    const upto = ts.findIndex((s) => s.unk.indexOf(nm) >= 0);
    let shortcut = '';
    [mm.i, mm.j].some((n) => {
      const ks = model.members.map((m, k) => k).filter((k) => model.members[k].i === n || model.members[k].j === n);
      if (ks.length !== 2) return false;
      const k2 = ks.find((k) => k !== bar);
      const dir = (k) => { const m = model.members[k], o = m.i === n ? m.j : m.i, P = model.nodes[n], Q = model.nodes[o], l = Math.hypot(Q.x - P.x, Q.y - P.y); return { x: (Q.x - P.x) / l, y: (Q.y - P.y) / l }; };
      const e1 = dir(bar), e2 = dir(k2);
      const ax = Math.abs(e2.y) < 1e-9 ? 'y' : Math.abs(e2.x) < 1e-9 ? 'x' : null;
      if (!ax) return false;
      const terms = [];
      (model.loads || []).forEach((l) => { const v = ax === 'y' ? l.Fy : l.Fx; if (l.n === n && v) terms.push({ v, t: 'carga' }); });
      sol.reactions.forEach((r) => { const v = ax === 'y' ? r.Ry : r.Rx; if (r.n === n && Math.abs(v) > 1e-9) terms.push({ v, t: (ax === 'y' ? 'V' : 'H') + '<sub>' + nname(model, n) + '</sub>' }); });
      const F0 = terms.reduce((s, t) => s + t.v, 0), c = ax === 'y' ? e1.y : e1.x;
      if (Math.abs(c) < 1e-9 || Math.abs(-F0 / c - N) > 0.01) return false;
      const lhs = terms.map((t, i) => (t.v < 0 ? '− ' : i ? '+ ' : '') + F(Math.abs(t.v))).join(' ') || '0';
      shortcut = '<div class="eq-t">Jeito rápido (o do gabarito): nó ' + nname(model, n) + ', que só tem as barras ' + nm + ' e ' + mname(model, k2) + '</div>' +
        '<p class="small">A barra ' + mname(model, k2) + ' é ' + (ax === 'y' ? 'horizontal, então não tem componente vertical' : 'vertical, então não tem componente horizontal') + '. Uma equação só (ΣF' + ax + ') já dá o N<sub>' + nm + '</sub>:</p>' +
        '<div class="eq">ΣF<sub>' + ax + '</sub> = 0: ' + lhs + ' ' + (c < 0 ? '−' : '+') + ' N<sub>' + nm + '</sub>·' + F(Math.abs(c), 3) + ' = 0 ⇒ N<sub>' + nm + '</sub> = ' + F(-F0) + ' / ' + F(c, 3) + ' = <b>' + F(N) + ' kN</b></div>';
      return true;
    });
    const nodeTxt = ts.slice(0, upto + 1).map((s) => '<div class="eq-t">Nó ' + s.node + (s.kn.length ? ' (já sei: ' + s.kn.join(', ') + ')' : '') + '</div>' + s.lines.map((l) => '<div class="eq">' + l + '</div>').join('') + s.res.map((r) => '<div class="res small">' + r + '</div>').join('')).join('');
    const items = [
      numItem('r', 'a) Reações de apoio', 1, reactFields(model, sol), reactExpl(model, sol)),
      numItem('n', 'b) Esforço normal na barra ' + nm, 1.5, [{ lab: 'N<sub>' + nm + '</sub> (kN, + tração / − compressão)', v: N }],
        '<p><b>Método dos nós:</b> comece num nó com no máximo 2 barras desconhecidas (de preferência um apoio, porque a reação já é conhecida). Suponha todas as barras <b>tracionadas</b> (seta saindo do nó). Se der negativo, é compressão.</p><p class="small">Barra inclinada: a componente vertical é N·sen θ e a horizontal é N·cos θ. Aqui sen θ = ' + F(dy / L, 3) + ' e cos θ = ' + F(dx / L, 3) + ' (cateto ÷ comprimento).</p>' + (shortcut ? shortcut + '<details><summary>Ver pelo caminho completo (nó a nó)</summary>' + nodeTxt + '</details>' : nodeTxt) +
        '<div class="note ' + (N < 0 ? 'warn' : 'ok') + '">N<sub>' + nm + '</sub> = <b>' + F(N) + ' kN</b> ⇒ ' + tipo + '.</div>'),
      numItem('s', 'c) Tensão normal na barra ' + nm, 1, [{ lab: 'σ (MPa, com sinal)', v: sM, rtol: 0.02 }],
        '<div class="eq">σ = N / A = ' + F(N) + ' kN / (' + F(Acm) + ' × 10⁻⁴ m²) = ' + F(sk) + ' kN/m² (kPa)</div><div class="eq">÷ 1000 ⇒ σ = <b>' + F(sM, 3) + ' MPa</b> (' + tipo + ')</div><p class="small muted">Atenção à unidade: 1 cm² = 10⁻⁴ m², e 1 kN/m² = 1 kPa = 10⁻³ MPa.</p>'),
      numItem('d', 'd) Deformação da barra ' + nm, 1.5, [{ lab: 'ε (%, com sinal)', v: eps * 100, rtol: 0.02 }, { lab: 'δ (' + uD + ', − encurtamento)', v: dU, rtol: 0.02 }],
        '<p><b>Comprimento da barra</b> (Pitágoras): L² = ' + F(dx) + '² + ' + F(dy) + '² ⇒ L = ' + F(L) + ' m</p>' +
        '<div class="eq-t">Jeito 1 (direto)</div><div class="eq">δ = N·L / (E·A) = ' + F(N) + ' × ' + F(L) + ' / (' + F(mat.E) + ' × 10³ kPa × ' + F(Acm) + ' × 10⁻⁴ m²) = ' + F(dm, 5) + ' m</div>' +
        '<div class="eq-t">Jeito 2 (da professora: primeiro ε)</div><div class="eq">ε = σ / E = ' + F(sM, 3) + ' / ' + F(mat.E) + ' = ' + RM.fmt(eps, 6) + ' = ' + F(eps * 100, 4) + ' %</div><div class="eq">δ = ε · L = ' + RM.fmt(eps, 6) + ' × ' + F(L) + ' = ' + F(dm, 5) + ' m</div>' +
        '<div class="note">δ = <b>' + F(dU, 3) + ' ' + uD + '</b> ⇒ ' + def + ' (o sinal de δ é o mesmo do N).</div>')
    ];
    const W = 620;
    return {
      kind: 'trelax', title: 'Treliça, tensão e deformação', src, sub,
      statement: 'A treliça da figura está submetida ao carregamento indicado (cotas em m). Todas as barras têm área A = ' + F(Acm) + ' cm² e ' + mat.t + '. Determine: (a) as reações de apoio; (b) o esforço normal na barra <b>' + nm + '</b>, dizendo se é tração ou compressão; (c) a tensão normal nessa barra; (d) a deformação específica ε e o alongamento ou encurtamento δ da barra.',
      items, figA: '<div class="figA">' + figBox(RM.draw(model, { width: W }), 'Treliça e cargas') + '</div>', figB: '',
      figC: '<div class="figA">' + figBox(RM.draw(model, { width: W, loads: false, reactions: sol.reactions, truss: { N: sol.members.map((m) => m.N0), names: true }, dims: false }), 'Todas as barras (+ tração, − compressão)') + '</div>'
    };
  }

  // Q3 da Final: viga com reações e diagramas V e M
  function supportSides(model, sol) {
    const pts = [];
    model.supports.forEach((s) => {
      const n = s.n, nm = nname(model, n);
      const kl = model.members.findIndex((m) => m.j === n), kr = model.members.findIndex((m) => m.i === n);
      if (kl >= 0) pts.push({ lab: 'V logo à esquerda de ' + nm, v: sol.members[kl].VL });
      if (kr >= 0) pts.push({ lab: 'V logo à direita de ' + nm, v: sol.members[kr].V0 });
    });
    return pts;
  }
  function qVigaCalc(rng, preset) {
    let model, sol, title, src;
    if (preset) { model = preset.model; sol = RM.solve(model); title = preset.title; src = preset.src; }
    else {
      for (let t = 0; t < 30; t++) {
        const g = RM.generate('viga', Math.floor(rng() * 1e9) + 1, rng.pick(['dupla', 'dupla', 'dupla', 'balanco', 'biapoiada', 'gerber', 'engaste']));
        model = g.model; sol = g.sol; title = g.title;
        if (sol.members.some((m) => m.ext) || t > 25) break;
      }
      src = 'Gerada aleatoriamente (estilo Final Q3)';
    }
    const walk = RM.beamWalk(model, sol);
    const Vf = supportSides(model, sol);
    const Mf = [];
    model.supports.forEach((s) => {
      const k = model.members.findIndex((m) => m.j === s.n), k2 = model.members.findIndex((m) => m.i === s.n);
      const v = k >= 0 ? sol.members[k].ML : sol.members[k2].M0;
      if (Math.abs(v) > 0.01) Mf.push({ lab: 'M em ' + nname(model, s.n) + ' (kN·m)', v });
    });
    const hang = [];
    sol.members.forEach((m, k) => {
      const mm = model.members[k], q = mm.w && mm.w.y ? Math.abs(mm.w.y) : 0;
      if (m.ext) Mf.push({ lab: 'M máximo em ' + mname(model, k) + ' (onde V = 0)', v: m.ext.M });
      if (q) hang.push('<div class="eq">' + mname(model, k) + ': q·L²/8 = ' + F(q) + ' × ' + F(m.L) + '² / 8 = ' + F(q * m.L * m.L / 8) + ' kN·m ⇒ M no meio do trecho = (' + F(m.M0) + ' + ' + F(m.ML) + ')/2 + ' + F(q * m.L * m.L / 8) + ' = ' + F((m.M0 + m.ML) / 2 + q * m.L * m.L / 8) + '</div>');
    });
    const D = RM.diagrams(model, sol), W = 620;
    const items = [
      numItem('r', 'a) Reações de apoio', 1.5, reactFields(model, sol), reactExpl(model, sol)),
      numItem('v', 'b) Esforço cortante nos apoios', 1.5, Vf, '<p>Ande da esquerda para a direita: força para cima faz o V <b>subir</b>, para baixo faz <b>descer</b>; carga distribuída faz o V descer em <b>linha inclinada</b>.</p><ol class="tight small">' + walk.V.map((t) => '<li>' + t + '</li>').join('') + '</ol>'),
      numItem('m', 'c) Momento fletor (nos apoios e o máximo)', 2, Mf, '<p>O momento muda o tanto da <b>área do diagrama de V</b>. Nos balanços o momento sobre o apoio sai <b>negativo</b> (tração em cima), como no gabarito.</p><ol class="tight small">' + walk.M.map((t) => '<li>' + t + '</li>').join('') + '</ol>' +
        (hang.length ? '<div class="eq-t">Para desenhar a parábola (método do gabarito: “pendurar” q·L²/8)</div><p class="small">Ligue os momentos das pontas do trecho com uma reta tracejada e, no meio dela, desça q·L²/8. Isso dá o valor <b>no meio</b> do trecho (não é o máximo, a não ser que o trecho seja simétrico).</p>' + hang.join('') : ''))
    ];
    return {
      kind: 'vigacalc', title: 'Viga: reações, V e M', src, sub: title,
      statement: 'Para a viga da figura (cargas em kN e kN/m, cotas em m), calcule as reações de apoio e trace os diagramas de esforço cortante (V) e momento fletor (M) em desenho proporcional. Informe os valores nos apoios e o momento máximo de cada vão. Use a convenção do gabarito: V positivo subindo pela esquerda; M negativo quando traciona em cima.',
      items, figA: '<div class="figA">' + figBox(RM.draw(model, { width: W }), 'Viga e cargas') + '</div>', figB: '',
      figC: '<div class="figs1">' + figBox(RM.draw(model, { width: W, loads: false, reactions: sol.reactions, dims: false }), 'Reações') + figBox(RM.draw(model, { width: W, loads: false, dims: false, diagram: { kind: 'V', data: D } }), 'Cortante V') + figBox(RM.draw(model, { width: W, loads: false, dims: false, diagram: { kind: 'M', data: D } }), 'Momento M') + '</div>'
    };
  }

  // 2ª EE: pórtico de calcular
  function qPorticoCalc(rng) {
    const g = RM.generate('portico', Math.floor(rng() * 1e9) + 1);
    const model = g.model, sol = g.sol, W = 620;
    const Mf = [], seen = new Set();
    model.nodes.forEach((nd, n) => {
      const ks = model.members.map((m, k) => k).filter((k) => model.members[k].i === n || model.members[k].j === n);
      const vals = ks.map((k) => ({ k, v: Math.abs(model.members[k].i === n ? sol.members[k].M0 : sol.members[k].ML) })).filter((x) => x.v > 0.01);
      if (!vals.length) return;
      const same = vals.every((x) => Math.abs(x.v - vals[0].v) < 0.01);
      if (same) { const key = nd.name; if (!seen.has(key)) { seen.add(key); Mf.push({ lab: '|M| no nó ' + nd.name + ' (kN·m)', v: vals[0].v }); } }
      else vals.forEach((x) => Mf.push({ lab: '|M| em ' + nd.name + ' na barra ' + mname(model, x.k) + ' (kN·m)', v: x.v }));
    });
    sol.members.forEach((m, k) => { if (m.ext && Math.abs(m.ext.M) > 0.01) Mf.push({ lab: '|M| máximo em ' + mname(model, k) + ' (kN·m)', v: Math.abs(m.ext.M) }); });
    const Nf = [];
    sol.members.forEach((m, k) => { if (Math.abs(m.N0) > 0.01 && Math.abs(m.N0 - m.NL) < 1e-6 && Nf.length < 3) Nf.push({ lab: 'N em ' + mname(model, k) + ' (kN, − compressão)', v: m.N0 }); });
    const D = RM.diagrams(model, sol);
    const ends = sol.members.map((m, k) => mname(model, k) + ': N ' + F(m.N0) + (Math.abs(m.N0 - m.NL) > 1e-6 ? ' → ' + F(m.NL) : '') + ' · V ' + F(m.V0) + ' → ' + F(m.VL) + ' · M ' + F(m.M0) + ' → ' + F(m.ML) + (m.ext ? ' (extremo ' + F(m.ext.M) + ')' : '')).join('<br>');
    const items = [
      numItem('r', 'a) Reações de apoio', 1.5, reactFields(model, sol), reactExpl(model, sol)),
      numItem('m', 'b) Momentos fletores (em módulo)', 2, Mf.slice(0, 6), '<p>Corte a estrutura logo antes do nó e some os momentos de tudo que ficou de um lado. Num nó com só duas barras (canto), o momento que sai de uma é o mesmo que entra na outra.</p><p class="small">' + ends + '</p>'),
      numItem('n', 'c) Esforço normal', 1, Nf.length ? Nf : [{ lab: 'N em ' + mname(model, 0) + ' (kN)', v: sol.members[0].N0 }], '<p>N é a força <b>ao longo</b> da barra. No pilar, pegue as forças verticais de um lado do corte (reação para cima empurrando o pilar ⇒ compressão, −). Na viga, as forças horizontais.</p><p class="small">' + ends + '</p>')
    ];
    return {
      kind: 'porticocalc', title: 'Pórtico: reações e esforços', src: 'Gerada aleatoriamente (estilo 2ª EE)', sub: g.title,
      statement: 'Para o pórtico da figura (cargas em kN e kN/m, cotas em m), calcule as reações de apoio, os momentos fletores nos nós e o esforço normal nas barras, e trace os diagramas N, V e M.',
      items, figA: '<div class="figA">' + figBox(RM.draw(model, { width: W }), 'Pórtico e cargas') + '</div>', figB: '',
      figC: '<div class="figs2">' + ['N', 'V', 'M'].map((k) => figBox(RM.draw(model, { width: W, loads: false, dims: false, diagram: { kind: k, data: D } }), { N: 'Normal N', V: 'Cortante V', M: 'Momento M' }[k])).join('') + '</div>'
    };
  }

  // 2ª EE: treliça de calcular (todas as barras)
  function qTrelCalc(rng) {
    const g = RM.generate('trelica', Math.floor(rng() * 1e9) + 1);
    const model = g.model, sol = g.sol, W = 620;
    const ts = RM.trussSteps(model, sol);
    const items = [
      numItem('r', 'a) Reações de apoio', 1, reactFields(model, sol), reactExpl(model, sol)),
      numItem('b', 'b) Esforço em todas as barras', 3, sol.members.map((m, k) => ({ lab: 'N<sub>' + mname(model, k) + '</sub> (kN, ± )', v: m.N0 })),
        '<p>Nó a nó, sempre começando por um nó com no máximo <b>2 barras desconhecidas</b>. Suponha tração (seta saindo do nó); resultado negativo = compressão.</p>' + ts.map((s) => '<div class="eq-t">Nó ' + s.node + '</div>' + s.lines.map((l) => '<div class="eq">' + l + '</div>').join('') + s.res.map((r) => '<div class="res small">' + r + '</div>').join('')).join(''))
    ];
    return {
      kind: 'trelcalc', title: 'Treliça: esforço em todas as barras', src: 'Gerada aleatoriamente (estilo 2ª EE)', sub: g.title,
      statement: 'Determine as reações de apoio e o esforço normal em todas as barras da treliça (cargas em kN, cotas em m). Indique tração (+) ou compressão (−).',
      items, figA: '<div class="figA">' + figBox(RM.draw(model, { width: W }), 'Treliça e cargas') + '</div>', figB: '',
      figC: '<div class="figA">' + figBox(RM.draw(model, { width: W, loads: false, reactions: sol.reactions, truss: { N: sol.members.map((m) => m.N0), names: true }, dims: false }), 'Esforços (+ tração, − compressão)') + '</div>'
    };
  }

  const FINAL_BEAM = {
    m: { src: 'Prova Final 2026.1 – manhã', title: 'Viga com dois balanços (manhã)', model: RM.mk('beam', [['C', 0, 0], ['A', 3.5, 0], ['B', 17, 0], ['D', 21.5, 0]], [['C', 'A'], ['A', 'B', { wy: -1.75 }], ['B', 'D', { wy: -1.75 }]], [['A', 'pin'], ['B', 'roller']], [['C', 0, -4.2]]) },
    n: { src: 'Prova Final 2026.1 – noite', title: 'Viga com dois balanços (noite)', model: RM.mk('beam', [['C', 0, 0], ['A', 3, 0], ['B', 12, 0], ['D', 14.5, 0]], [['C', 'A', { wy: -1.25 }], ['A', 'B', { wy: -1.25 }], ['B', 'D']], [['A', 'pin'], ['B', 'roller']], [['D', 0, -3]]) }
  };

  const T3 = 10 / 3;
  RM.CALC = ['sapata', 'mohr4', 'inercia', 'trelax', 'vigacalc', 'porticocalc', 'trelcalc'];
  RM.MODES = {
    'final': { name: 'Estilo Final: treliça + inércia + viga', desc: 'Igual à Final de 2026.1: Q1 treliça com tensão e deformação, Q2 inércia (placa com furo ou seção composta) e Q3 viga com reações, V e M. Valores novos a cada vez.', parts: [['trelax', T3], ['inercia', T3, null, 'placa'], ['vigacalc', T3]], calc: true },
    'finalmix': { name: 'Final surpresa: qualquer assunto', desc: '3 questões sorteadas entre todos os assuntos do semestre: treliça, viga, pórtico, inércia, Mohr, sapata e tensão/deformação.', parts: [['any', T3], ['any', T3], ['any', T3]], calc: true },
    'finalall': { name: 'Final completa: todos os assuntos', desc: 'Uma questão de cada assunto (6 questões): para revisar tudo de uma vez.', parts: [['trelax', 10 / 6], ['vigacalc', 10 / 6], ['porticocalc', 10 / 6], ['inercia', 10 / 6], ['mohr4', 10 / 6], ['sapata', 10 / 6]], calc: true },
    'pfm': { name: 'Prova real Final – manhã', desc: 'A Final de 2026.1 (manhã), reconstruída a partir do gabarito.', parts: [['trelax', T3, 'm'], ['inercia', T3, 'fm'], ['vigacalc', T3, 'm']], fixed: true, calc: true },
    'pfn': { name: 'Prova real Final – noite', desc: 'A Final de 2026.1 (noite), reconstruída a partir do gabarito.', parts: [['trelax', T3, 'n'], ['inercia', T3, 'fn'], ['vigacalc', T3, 'n']], fixed: true, calc: true },
    'vigacalc': { name: 'Só viga (calcular)', desc: 'Reações, V nos apoios, M nos apoios e Mmáx (10 pontos).', parts: [['vigacalc', 10]], calc: true },
    'trelax': { name: 'Só treliça + deformação', desc: 'Reações, N numa barra, σ, ε e δ (10 pontos).', parts: [['trelax', 10]], calc: true },
    'porticocalc': { name: 'Só pórtico (calcular)', desc: 'Reações, momentos nos nós e normal (10 pontos).', parts: [['porticocalc', 10]], calc: true },
    'trelcalc': { name: 'Só treliça (todas as barras)', desc: 'Reações e esforço em todas as barras (10 pontos).', parts: [['trelcalc', 10]], calc: true },
    '4ee': { name: 'Estilo 4EE: sapata + Mohr + inércia', desc: 'Igual à 4ª prova: Q1 pilar/sapata (3,0), Q2 estado plano e Mohr (3,0) e Q3 inércia (4,0), com valores novos.', parts: [['sapata', 3], ['mohr4', 3], ['inercia', 4]], calc: true },
    'p4m': { name: 'Prova real 4EE – manhã', desc: 'A 4ª prova de 2026.1 (manhã) com os dados do gabarito.', parts: [['sapata', 3, 'm'], ['mohr4', 3, 'm'], ['inercia', 4, 'm']], fixed: true, calc: true },
    'p4n': { name: 'Prova real 4EE – noite', desc: 'A 4ª prova de 2026.1 (noite) com os dados do gabarito.', parts: [['sapata', 3, 'n'], ['mohr4', 3, 'n'], ['inercia', 4, 'n']], fixed: true, calc: true },
    'inercia': { name: 'Só inércia', desc: 'Uma seção composta: x̄, ȳ, Ix e Iy (10 pontos).', parts: [['inercia', 10]], calc: true },
    'mohr4': { name: 'Só estado plano (calcular)', desc: 'θp, σmáx, σmín, τmáx e o círculo (10 pontos).', parts: [['mohr4', 10]], calc: true },
    'sapata': { name: 'Só pilar e sapata', desc: 'σ no pilar, na placa e a sapata com peso próprio (10 pontos).', parts: [['sapata', 10]], calc: true },
    '3ee': { name: 'Estilo 3EE: treliça + viga', desc: 'Igual à prova: Q1 treliça (4,0) e Q2 viga (6,0), com estruturas novas.', parts: [['trelica', 4], ['viga', 6]] },
    'full': { name: 'Prova completa (4 assuntos)', desc: 'Viga (3,0) + pórtico (3,0) + treliça (2,0) + estado de tensões (2,0).', parts: [['viga', 3], ['portico', 3], ['trelica', 2], ['tensao', 2]] },
    'p3m': { name: 'Prova real 3EE – manhã', desc: 'A prova de 2026.1 (manhã) exatamente como caiu.', parts: [['trelica', 4, 'm'], ['viga', 6, 'm']], fixed: true },
    'p3n': { name: 'Prova real 3EE – noite', desc: 'A prova de 2026.1 (noite) exatamente como caiu.', parts: [['trelica', 4, 'n'], ['viga', 6, 'n']], fixed: true },
    'viga': { name: 'Só viga', desc: 'Uma viga com erros plantados (10 pontos).', parts: [['viga', 10]] },
    'portico': { name: 'Só pórtico', desc: 'Um pórtico com N, V e M para conferir (10 pontos).', parts: [['portico', 10]] },
    'trelica': { name: 'Só treliça', desc: 'Uma treliça com sinais/valores para conferir (10 pontos).', parts: [['trelica', 10]] },
    'tensao': { name: 'Só estado de tensões', desc: 'Elemento + círculo de Mohr para conferir (10 pontos).', parts: [['tensao', 10]] },
    'axial': { name: 'Só tensão e deformação', desc: 'Barra composta: N, σ e δ para conferir (10 pontos).', parts: [['axial', 10]] }
  };

  RM.CUSTOM_TOPICS = [
    ['trelax', 'Treliça + tensão/deformação (Final)', true], ['inercia', 'Momento de inércia (4ª e Final)', true], ['vigacalc', 'Viga: reações, V e M (Final)', true],
    ['sapata', 'Pilar e sapata (4ª)'], ['mohr4', 'Estado plano e Mohr (4ª)'],
    ['porticocalc', 'Pórtico: calcular (2ª)'], ['trelcalc', 'Treliça: todas as barras (2ª)'],
    ['viga', 'Viga: ache o erro (3ª)'], ['portico', 'Pórtico: ache o erro (3ª)'], ['trelica', 'Treliça: ache o erro (3ª)'],
    ['tensao', 'Estado de tensões: ache o erro'], ['axial', 'Barra axial: ache o erro']
  ];
  RM.setCustom = function (list) { // list: [['inercia', 2], ...]
    const parts = [];
    list.forEach((x) => { for (let i = 0; i < x[1]; i++) parts.push([x[0], 0]); });
    parts.forEach((p) => { p[1] = 10 / parts.length; });
    const calc = parts.every((p) => RM.CALC.includes(p[0]));
    const mixed = !calc && parts.some((p) => RM.CALC.includes(p[0]));
    RM.MODES.custom = { name: 'Prova personalizada', desc: '', parts, calc, mixed };
    RM.customStr = list.filter((x) => x[1] > 0).map((x) => x[0] + '.' + x[1]).join(',');
    return parts.length;
  };

  RM.buildExam = function (mode, seed) {
    const M = RM.MODES[mode];
    const rng = RM.rng(seed);
    let pool = M.parts.some((p) => p[0] === 'any') ? rng.shuffle(['trelax', 'vigacalc', 'inercia', 'mohr4', 'sapata', 'porticocalc', 'trelcalc']) : [];
    return M.parts.map((p0) => {
      let q, p = p0;
      if (p[0] === 'any') {
        const t = pool.shift();
        if (t === 'trelax') pool = pool.filter((x) => x !== 'trelcalc');
        if (t === 'trelcalc') pool = pool.filter((x) => x !== 'trelax');
        p = [t, p0[1]];
      }
      if (p[0] === 'trelax') q = qTrelAx(rng, p[2] ? { which: p[2], src: FINAL_BEAM[p[2]].src } : null);
      else if (p[0] === 'vigacalc') q = qVigaCalc(rng, p[2] ? FINAL_BEAM[p[2]] : null);
      else if (p[0] === 'porticocalc') q = qPorticoCalc(rng);
      else if (p[0] === 'trelcalc') q = qTrelCalc(rng);
      else if (p[0] === 'inercia' && p[3] === 'placa' && rng.chance(0.5)) { const g = RM.genSection(RM.rng(Math.floor(rng() * 1e9) + 1), 'placa'); q = qInercia(rng, { src: 'Gerada aleatoriamente (estilo Final Q2)', title: g.title, unit: g.unit, pieces: g.pieces }); }
      else if (p[0] === 'viga') q = qFrameLike(rng, 'viga', p[2] ? presetBeam(p[2]) : null);
      else if (p[0] === 'portico') q = qFrameLike(rng, 'portico', null);
      else if (p[0] === 'trelica') q = qTruss(rng, p[2] ? presetTruss(p[2]) : null);
      else if (p[0] === 'tensao') q = qStress(rng);
      else if (p[0] === 'sapata') q = qSapata(rng, p[2] ? RM.SAPATA_EX.find((e) => e.id === p[2]) : null);
      else if (p[0] === 'mohr4') q = qMohr4(rng, p[2] ? (p[2] === 'm' ? { src: 'Prova 4EE – manhã', sx: 2, sy: -8, txy: -5 } : { src: 'Prova 4EE – noite', sx: 15, sy: -18, txy: -7 }) : null);
      else if (p[0] === 'inercia') q = qInercia(rng, p[2] ? sec({ m: 'p4m', n: 'p4n', fm: 'pfm', fn: 'pfn' }[p[2]]) : null);
      else q = qAxial(rng);
      const sw = q.items.reduce((a, it) => a + it.w, 0);
      q.pts = p[1];
      q.items.forEach((it) => { it.pts = (it.w / sw) * p[1]; });
      return q;
    });
  };

  function parseSci(s) { return RM.parse(s); }
  function small(v) { return Math.abs(v) < 0.1 && Math.abs(v) > 1e-12 ? String(Number(v.toPrecision(3))).replace('.', ',') : F(v); }

  /* prova resolvida (para a página da Final): enunciado, figura e resolução de cada item */
  RM.renderSolved = function (root, mode) {
    const exam = RM.buildExam(mode, 1);
    root.innerHTML = exam.map((q, qi) => '<div class="solved"><h3>Questão ' + (qi + 1) + ' — ' + q.title + '</h3><p class="small muted">' + q.sub + '</p><p class="statement">' + q.statement + '</p>' + (RM.formulaBox ? RM.formulaBox(q.kind) : '') + q.figA +
      '<details><summary>Ver resolução passo a passo (formato do gabarito)</summary>' +
      q.items.map((it) => '<div class="solitem"><h4>' + it.title + '</h4>' + (it.fields ? '<div class="note ok">' + it.fields.map((f) => f.lab + ' = <b>' + (Math.abs(f.v) >= 1e4 ? RM.sci(f.v) : small(f.v)) + '</b>').join(' &nbsp;·&nbsp; ') + '</div>' : '') + it.expl + '</div>').join('') +
      q.figC + '</details></div>').join('');
  };

  /* ---------- interface ---------- */
  RM.renderExam = function (root, mode, seed) {
    const exam = RM.buildExam(mode, seed);
    const M = RM.MODES[mode];
    let h = '<div class="card"><div class="qhead"><div><span class="pill hot">' + M.name + '</span><h2 style="margin:6px 0 0">Simulado</h2></div><div class="row"><button class="btn sm" id="exShare">🔗 Copiar link desta prova</button></div></div>' +
      '<p class="muted" style="margin-top:8px">' + (M.mixed ? 'Questões de <b>calcular</b>: digite os resultados (aceita 1,863e6 ou 1,863x10^6). Questões de <b>ache o erro</b>: marque se está correto ou qual é o erro. No fim, clique em <b>Corrigir prova</b>.' : M.calc ? 'Resolva no papel e digite os resultados (vírgula ou ponto; para números grandes use 1,863e6 ou 1,863x10^6). Tolerância de ~1,5%. No fim, clique em <b>Corrigir prova</b>.' : 'Para cada item, diga se está <b>correto</b> ou aponte <b>qual é o erro</b>. Na treliça, toque nas barras que estão <b>erradas</b>. No fim, clique em <b>Corrigir prova</b>.') + '</p></div>';
    exam.forEach((q, qi) => {
      h += '<div class="card" id="q' + qi + '"><div class="qhead"><h2>Questão ' + (qi + 1) + ' — ' + q.title + '</h2><span class="pill">' + F(q.pts, 1) + ' pontos</span></div>' +
        '<p class="small muted">' + q.src + ' · ' + q.sub + '</p><p class="statement">' + q.statement + '</p>' + (RM.formulaBox ? RM.formulaBox(q.kind) : '') +
        q.figA + '<div style="margin-top:10px">' + q.figB + '</div>' +
        '<h3 style="margin-top:18px">' + (M.calc ? 'Suas respostas' : 'Sua avaliação') + '</h3>';
      q.items.forEach((it, ii) => {
        const key = 'q' + qi + 'i' + ii;
        h += '<div class="item" id="' + key + '"><h4><span>' + (ii + 1) + '. ' + it.title + '</span><span class="pts">' + F(it.pts, 2) + ' pt</span></h4>';
        if (it.type === 'choice') {
          it.options.forEach((o, oi) => { h += '<label class="opt"><input type="radio" name="' + key + '" value="' + oi + '"><span>' + o.t + '</span></label>'; });
        } else if (it.type === 'num') {
          h += '<div class="qgrid">' + it.fields.map((f, fi) => '<div class="qf"><label>' + f.lab + '</label><input type="text" inputmode="decimal" autocomplete="off" data-f="' + fi + '"><div class="fb"></div></div>').join('') + '</div>';
        } else {
          h += '<div class="chips">' + it.bars.map((b, bi) => '<button type="button" class="chip" data-b="' + bi + '">' + b.name + '</button>').join('') + '</div><p class="small muted" style="margin:6px 0 0">Nenhuma marcada = você acha que todas estão certas.</p>';
        }
        h += '<div class="expl"></div></div>';
      });
      h += '<div class="hide" id="q' + qi + 'c"><h3 style="margin-top:16px">Solução correta</h3>' + q.figC + '</div></div>';
    });
    h += '<div class="sticky-bar"><button class="btn pri" id="exGrade">Corrigir prova</button><button class="btn" id="exNew">Nova prova</button><span id="exScore" class="muted">Responda os itens e corrija.</span></div>';
    root.innerHTML = h;
    RM.$$('.chip', root).forEach((c) => { c.onclick = () => { if (!c.disabled) c.classList.toggle('on'); }; });
    const hx = (sd) => 'mode=' + mode + (mode === 'custom' ? '&parts=' + RM.customStr : '') + '&seed=' + sd;
    $('#exShare', root).onclick = () => RM.copyLink(hx(seed));
    $('#exNew', root).onclick = () => { const s = RM.newSeed(); history.replaceState(null, '', '#' + hx(s)); RM.renderExam(root, mode, s); window.scrollTo({ top: root.offsetTop - 70, behavior: 'smooth' }); };
    $('#exGrade', root).onclick = () => {
      let total = 0, max = 0;
      exam.forEach((q, qi) => {
        let qs = 0;
        q.items.forEach((it, ii) => {
          const key = 'q' + qi + 'i' + ii, box = document.getElementById(key);
          let got = 0;
          if (it.type === 'choice') {
            const sel = box.querySelector('input:checked');
            const pick = sel ? +sel.value : -1;
            RM.$$('.opt', box).forEach((lab, oi) => {
              lab.classList.toggle('right', it.options[oi].ok);
              lab.classList.toggle('wrongpick', oi === pick && !it.options[oi].ok);
              lab.querySelector('input').disabled = true;
            });
            if (pick >= 0 && it.options[pick].ok) got = it.pts;
          } else if (it.type === 'num') {
            let right = 0;
            RM.$$('input[data-f]', box).forEach((inp, fi) => {
              const f = it.fields[fi], v = parseSci(inp.value), fb = inp.parentNode.querySelector('.fb');
              const tol = f.rtol ? Math.max(f.rtol * Math.abs(f.v), 1e-9) : f.tol !== undefined && f.tol < 0.1 ? Math.max(f.tol * Math.abs(f.v), 0.06) : Math.max(0.015 * Math.abs(f.v), f.tol || 0.06);
              const ok = !isNaN(v) && Math.abs(v - f.v) <= tol;
              if (ok) right++;
              inp.className = isNaN(v) ? 'bad' : ok ? 'ok' : 'bad';
              inp.disabled = true;
              fb.className = 'fb ' + (ok ? 'ok' : 'bad');
              const shown = Math.abs(f.v) >= 1e4 ? RM.sci(f.v).replace(/<sup>/, '^').replace('</sup>', '') : small(f.v);
              fb.textContent = ok ? '✓ ' + shown : (isNaN(v) ? 'em branco' : '✗') + ' · correto: ' + shown;
            });
            got = it.pts * right / it.fields.length;
          } else {
            let right = 0;
            RM.$$('.chip', box).forEach((c, bi) => {
              const marked = c.classList.contains('on'), wrong = it.bars[bi].wrong;
              if (marked === wrong) right++;
              c.classList.remove('on');
              c.classList.add(wrong ? 'r-bad' : 'r-ok');
              c.textContent = it.bars[bi].name + (marked ? (marked === wrong ? ' ✓' : ' ✗') : (wrong ? ' (errada)' : ''));
              c.disabled = true;
            });
            got = it.pts * right / it.bars.length;
          }
          qs += got;
          box.classList.add('graded', got >= it.pts - 1e-9 ? 'ok' : 'bad');
          box.querySelector('.expl').innerHTML = '<div class="row" style="justify-content:space-between"><b>' + (got >= it.pts - 1e-9 ? '✓ Certo' : got > 0 ? '◐ Parcial' : '✗ Errado') + '</b><span class="pts">' + F(got, 2) + ' / ' + F(it.pts, 2) + '</span></div>' + it.expl;
        });
        document.getElementById('q' + qi + 'c').classList.remove('hide');
        total += qs; max += q.pts;
      });
      const nota = total / max * 10;
      $('#exScore', root).innerHTML = '<span class="score">' + F(nota, 1) + '</span> / 10 &nbsp; <span class="muted">(' + F(total, 2) + ' de ' + F(max, 1) + ' pontos)</span>';
      $('#exGrade', root).disabled = true;
      try {
        const hist = JSON.parse(localStorage.getItem('rm-hist') || '[]');
        hist.unshift({ mode, nota: Math.round(nota * 10) / 10, t: Date.now() });
        localStorage.setItem('rm-hist', JSON.stringify(hist.slice(0, 20)));
      } catch (e) { /* sem storage */ }
      if (RM.renderHist) RM.renderHist();
    };
  };
})(window);
