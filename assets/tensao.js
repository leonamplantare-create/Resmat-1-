/* Tensão e deformação: barra axial composta e estado plano de tensões. */
(function (G) {
  const RM = G.RM;

  const MATS = [
    { mat: 'aço', E: 200 }, { mat: 'aço', E: 210 }, { mat: 'latão', E: 105 }, { mat: 'alumínio', E: 70 }, { mat: 'cobre', E: 120 }
  ];

  // barra composta vertical: segmentos de cima para baixo, base engastada
  RM.axialSolve = function (bar) {
    let N = 0;
    const segs = bar.segs.map((sg, i) => {
      bar.loads.forEach((ld) => { if (ld.at === i) N -= ld.P; }); // P positivo = para baixo (comprime)
      const A = Math.PI * sg.d * sg.d / 4; // mm²
      const sigma = (N / A) * 1000; // MPa
      const delta = (N * sg.L) / (sg.E * A); // mm (E em GPa = kN/mm²)
      return { name: sg.name, N, A, sigma, delta, eps: delta / sg.L };
    });
    return { segs, total: segs.reduce((a, s) => a + s.delta, 0) };
  };

  RM.genAxial = function (rng) {
    const m1 = rng.pick(MATS), m2 = rng.pick(MATS.filter((m) => m.mat !== m1.mat));
    const d1 = rng.pick([20, 25, 30, 40]), d2 = d1 + rng.pick([10, 15, 20, 30]);
    const L1 = rng.pick([200, 250, 300, 400]), L2 = rng.pick([250, 300, 400, 500]);
    const P1 = rng.pick([10, 20, 30, 40, 50]), P2 = rng.pick([20, 30, 40, 60]);
    const tens = rng.chance(0.25);
    return {
      segs: [{ name: 'AB', L: L1, d: d1, E: m1.E, mat: m1.mat }, { name: 'BC', L: L2, d: d2, E: m2.E, mat: m2.mat }],
      loads: [{ at: 0, P: tens ? -P1 : P1 }, { at: 1, P: P2 }]
    };
  };
  RM.AXIAL_EX2 = { segs: [{ name: 'AB', L: 250, d: 30, E: 200, mat: 'aço' }, { name: 'BC', L: 300, d: 50, E: 105, mat: 'latão' }], loads: [{ at: 0, P: 30 }, { at: 1, P: 40 }] };

  RM.genStress = function (rng) {
    let sx, sy, t;
    do {
      sx = rng.int(-8, 12) * 10; sy = rng.int(-8, 10) * 10; t = rng.int(-6, 6) * 10;
    } while (t === 0 || Math.abs(sx - sy) < 1e-9);
    return { sx, sy, txy: t };
  };
})(window);

/* ---------- página de tensões ---------- */
(function (G) {
  const RM = G.RM, F = RM.fmt, $ = RM.$;
  const figBox = (svg, cap) => '<div class="figbox">' + (cap ? '<div class="figcap">' + cap + '</div>' : '') + svg + '</div>';

  function mohrLab(root) {
    root.innerHTML = '<div class="row" style="margin-bottom:10px">' +
      '<label>σx <input type="number" id="mSx" value="80" step="5" style="width:80px"></label>' +
      '<label>σy <input type="number" id="mSy" value="-40" step="5" style="width:80px"></label>' +
      '<label>τxy <input type="number" id="mT" value="30" step="5" style="width:80px"></label>' +
      '<label>θ <input type="range" id="mTh" min="-90" max="90" value="0" step="1" style="vertical-align:middle"> <span id="mThv">0°</span></label>' +
      '<button class="btn sm" id="mRnd">🎲 Outros valores</button><button class="btn sm" id="mP">Girar até σ₁</button></div>' +
      '<div class="figs3"><div id="mEl"></div><div id="mEl2"></div><div id="mMohr"></div></div><div id="mRes" style="margin-top:10px"></div>';
    const upd = () => {
      const sx = +$('#mSx').value || 0, sy = +$('#mSy').value || 0, t = +$('#mT').value || 0, th = +$('#mTh').value;
      $('#mThv').textContent = th + '°';
      const r = RM.stress(sx, sy, t), rot = RM.stressRot(sx, sy, t, th);
      $('#mEl').innerHTML = figBox(RM.drawElement({ sx, sy, txy: t }), 'Elemento em x-y');
      $('#mEl2').innerHTML = figBox(RM.drawElement({ sx: rot.sx, sy: rot.sy, txy: rot.txy, angle: th }), 'Elemento girado θ = ' + th + '°');
      $('#mMohr').innerHTML = figBox(RM.drawMohr(sx, sy, t), 'Círculo de Mohr');
      $('#mRes').innerHTML = '<div class="cols2"><div>' +
        '<div class="eq">C = (σx + σy)/2 = (' + F(sx) + ' + ' + F(sy) + ')/2 = <b>' + F(r.c) + '</b></div>' +
        '<div class="eq">R = √[((σx − σy)/2)² + τxy²] = √[' + F((sx - sy) / 2) + '² + ' + F(t) + '²] = <b>' + F(r.R) + '</b></div>' +
        '<div class="eq">σ₁ = C + R = <b>' + F(r.s1) + '</b> &nbsp; σ₂ = C − R = <b>' + F(r.s2) + '</b></div></div><div>' +
        '<div class="eq">τmáx = R = <b>' + F(r.R) + '</b> (planos a 45° dos principais)</div>' +
        '<div class="eq">tg 2θp = 2τxy/(σx − σy) ⇒ θp = <b>' + F(r.thp, 1) + '°</b></div>' +
        '<div class="eq">Girado: σx′ = ' + F(rot.sx) + ', σy′ = ' + F(rot.sy) + ', τx′y′ = ' + F(rot.txy) + ' (σx′ + σy′ = ' + F(rot.sx + rot.sy) + ' = σx + σy)</div></div></div>';
    };
    ['#mSx', '#mSy', '#mT', '#mTh'].forEach((s) => { $(s).oninput = upd; });
    $('#mRnd').onclick = () => { const g = RM.genStress(RM.rng(RM.newSeed())); $('#mSx').value = g.sx; $('#mSy').value = g.sy; $('#mT').value = g.txy; $('#mTh').value = 0; upd(); };
    $('#mP').onclick = () => { const r = RM.stress(+$('#mSx').value, +$('#mSy').value, +$('#mT').value); $('#mTh').value = Math.round(r.thp); upd(); };
    upd();
  }

  function axialLab(root) {
    const B = JSON.parse(JSON.stringify(RM.AXIAL_EX2));
    const inp = (id, v) => '<input type="number" id="' + id + '" value="' + v + '" style="width:76px">';
    root.innerHTML = '<div class="scroll-x"><table class="tbl"><tr><th>Trecho</th><th>L (mm)</th><th>⌀ (mm)</th><th>E (GPa)</th><th>Carga no topo do trecho (kN, ↓ +)</th></tr>' +
      '<tr><td>AB</td><td>' + inp('aL1', 250) + '</td><td>' + inp('ad1', 30) + '</td><td>' + inp('aE1', 200) + '</td><td>' + inp('aP1', 30) + '</td></tr>' +
      '<tr><td>BC</td><td>' + inp('aL2', 300) + '</td><td>' + inp('ad2', 50) + '</td><td>' + inp('aE2', 105) + '</td><td>' + inp('aP2', 40) + '</td></tr></table></div>' +
      '<div class="row" style="margin:8px 0"><button class="btn sm" id="aRnd">🎲 Outros valores</button><button class="btn sm" id="aEx">Exemplo 02 dos slides</button></div>' +
      '<div class="lab"><div id="aRes"></div><div id="aFig"></div></div>';
    const upd = () => {
      B.segs[0].L = +$('#aL1').value; B.segs[0].d = +$('#ad1').value; B.segs[0].E = +$('#aE1').value;
      B.segs[1].L = +$('#aL2').value; B.segs[1].d = +$('#ad2').value; B.segs[1].E = +$('#aE2').value;
      B.loads[0].P = +$('#aP1').value; B.loads[1].P = +$('#aP2').value;
      if (B.segs.some((s) => !(s.L > 0 && s.d > 0 && s.E > 0))) return;
      const s = RM.axialSolve(B);
      $('#aFig').innerHTML = figBox(RM.drawBar(B), 'Barra');
      let h = '';
      s.segs.forEach((sg, i) => {
        h += '<div class="eq-t">Trecho ' + sg.name + '</div>' +
          '<div class="eq">N = ' + F(sg.N) + ' kN (' + (sg.N < 0 ? 'compressão' : 'tração') + ') · A = π·' + B.segs[i].d + '²/4 = ' + F(sg.A) + ' mm²</div>' +
          '<div class="eq">σ = N/A = ' + F(sg.N) + '×1000/' + F(sg.A) + ' = <b>' + F(sg.sigma) + ' MPa</b> · ε = σ/E = ' + F(sg.eps * 1000, 4) + ' ‰</div>' +
          '<div class="eq">δ = N·L/(E·A) = ' + F(sg.N) + '×' + B.segs[i].L + '/(' + B.segs[i].E + '×' + F(sg.A) + ') = <b>' + F(sg.delta, 4) + ' mm</b></div>';
      });
      h += '<div class="note"><b>δ total = ' + F(s.total, 4) + ' mm</b> (' + (s.total < 0 ? 'encurtamento' : 'alongamento') + ') · deslocamento de B = δ<sub>BC</sub> = ' + F(s.segs[1].delta, 4) + ' mm</div>' +
        '<p class="small muted">Unidades: N em kN, L e ⌀ em mm, E em GPa (= kN/mm²) ⇒ δ sai em mm e N/A em kN/mm² (× 1000 = MPa).</p>';
      $('#aRes').innerHTML = h;
    };
    RM.$$('input', root).forEach((i) => { i.oninput = upd; });
    const setv = (g) => {
      $('#aL1').value = g.segs[0].L; $('#ad1').value = g.segs[0].d; $('#aE1').value = g.segs[0].E; $('#aP1').value = g.loads[0].P;
      $('#aL2').value = g.segs[1].L; $('#ad2').value = g.segs[1].d; $('#aE2').value = g.segs[1].E; $('#aP2').value = g.loads[1].P;
      B.segs[0].mat = g.segs[0].mat; B.segs[1].mat = g.segs[1].mat; upd();
    };
    $('#aRnd').onclick = () => setv(RM.genAxial(RM.rng(RM.newSeed())));
    $('#aEx').onclick = () => setv(RM.AXIAL_EX2);
    upd();
  }

  function trainer(root) {
    root.innerHTML = '<div class="row" style="margin-bottom:10px"><button class="btn sm pri" id="tS">Novo: estado de tensões</button><button class="btn sm" id="tA">Novo: barra axial</button></div><div id="tBody"></div>';
    let fields = [];
    const check = (rev) => {
      let ok = 0;
      fields.forEach((f, i) => {
        const el = $('input[data-i="' + i + '"]', root), fb = $('#tfb' + i, root);
        if (rev) { el.value = RM.num(f.v, f.d || 2); el.className = ''; fb.textContent = ''; return; }
        const v = RM.parse(el.value);
        const good = !isNaN(v) && Math.abs(v - f.v) <= Math.max(0.02 * Math.abs(f.v), f.tol || 0.06);
        if (good) ok++;
        el.className = isNaN(v) ? '' : good ? 'ok' : 'bad';
        fb.className = 'fb ' + (good ? 'ok' : 'bad');
        fb.textContent = isNaN(v) ? 'em branco · ' + f.hint : good ? '✓' : '✗ ' + f.hint;
      });
      $('#tMsg', root).innerHTML = rev ? '' : '<div class="note ' + (ok === fields.length ? 'ok' : 'warn') + '"><b>' + ok + ' de ' + fields.length + '</b> corretos</div>';
    };
    const render = (title, fig, fs) => {
      fields = fs;
      $('#tBody', root).innerHTML = '<div class="lab"><div>' + fig + '</div><div><p>' + title + '</p><div class="qgrid">' +
        fs.map((f, i) => '<div class="qf"><label>' + f.lab + '</label><input type="text" inputmode="decimal" data-i="' + i + '" autocomplete="off"><div class="fb" id="tfb' + i + '"></div></div>').join('') +
        '</div><div class="row" style="margin-top:10px"><button class="btn pri" id="tChk">Corrigir</button><button class="btn" id="tShow">Ver respostas</button></div><div id="tMsg"></div></div></div>';
      $('#tChk', root).onclick = () => check(false);
      $('#tShow', root).onclick = () => check(true);
    };
    const newS = () => {
      const g = RM.genStress(RM.rng(RM.newSeed())), r = RM.stress(g.sx, g.sy, g.txy);
      render('Estado plano: σx = <b>' + F(g.sx) + '</b>, σy = <b>' + F(g.sy) + '</b>, τxy = <b>' + F(g.txy) + '</b> MPa. Calcule:',
        figBox(RM.drawElement(g), 'Elemento'),
        [{ lab: 'Centro C (MPa)', v: r.c, hint: '(σx+σy)/2' }, { lab: 'Raio R (MPa)', v: r.R, hint: '√[((σx−σy)/2)² + τ²]' }, { lab: 'σ₁ (MPa)', v: r.s1, hint: 'C + R' }, { lab: 'σ₂ (MPa)', v: r.s2, hint: 'C − R' }, { lab: 'τmáx (MPa)', v: r.R, hint: '= R' }, { lab: 'θp (graus)', v: r.thp, hint: '½·atan2(2τ, σx−σy): cuidado com o quadrante', tol: 0.6, d: 1 }]);
    };
    const newA = () => {
      const b = RM.genAxial(RM.rng(RM.newSeed())), s = RM.axialSolve(b);
      render('Barra composta, base engastada. AB: ' + b.segs[0].mat + ' (E = ' + b.segs[0].E + ' GPa); BC: ' + b.segs[1].mat + ' (E = ' + b.segs[1].E + ' GPa). Tração +, compressão −.',
        figBox(RM.drawBar(b), 'Barra'),
        [{ lab: 'N<sub>AB</sub> (kN)', v: s.segs[0].N, hint: 'cargas acima do corte' }, { lab: 'N<sub>BC</sub> (kN)', v: s.segs[1].N, hint: 'some as duas cargas' }, { lab: 'σ<sub>AB</sub> (MPa)', v: s.segs[0].sigma, hint: 'N/A, A = πd²/4' }, { lab: 'σ<sub>BC</sub> (MPa)', v: s.segs[1].sigma, hint: 'N/A' }, { lab: 'δ total (mm)', v: s.total, hint: 'Σ N·L/(E·A)', tol: 0.003, d: 4 }]);
    };
    $('#tS', root).onclick = newS; $('#tA', root).onclick = newA;
    newS();
  }

  RM.initTensoes = function () {
    mohrLab(document.getElementById('mohrRoot'));
    axialLab(document.getElementById('axRoot'));
    trainer(document.getElementById('tRoot'));
    const e2 = document.getElementById('ex2fig');
    if (e2) e2.innerHTML = figBox(RM.drawBar(RM.AXIAL_EX2), 'Exemplo 02 (slides)');
  };
})(window);
