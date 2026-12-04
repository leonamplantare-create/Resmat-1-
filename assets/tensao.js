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

  const P = (v) => (v < 0 ? '(' + F(v) + ')' : F(v));
  /* resolução no formato do gabarito da 4ª prova */
  RM.mohrSteps = function (sx, sy, t) {
    const r = RM.stress(sx, sy, t);
    const which1 = Math.abs(r.sAt1 - r.s1) < Math.abs(r.sAt1 - r.s2) ? 'σmáx' : 'σmín';
    let h = '<div class="eq-t">a) Planos principais</div>';
    if (Math.abs(sx - sy) < 1e-9) h += '<div class="eq">σx = σy ⇒ tg 2θp = ∞ ⇒ 2θp = ±90° ⇒ θp1 = ' + F(r.thp1) + '°</div>';
    else h += '<div class="eq">tg 2θp1 = 2τxy / (σx − σy) = 2 × ' + P(t) + ' / [' + F(sx) + ' − ' + P(sy) + '] = ' + F(r.tg, 3) + '</div>' +
      '<div class="eq">2θp1 = arctg(' + F(r.tg, 3) + ') = ' + F(2 * r.thp1) + '° ⇒ <b>θp1 = ' + F(r.thp1) + '°</b> &nbsp;·&nbsp; <b>θp2 = θp1 + 90° = ' + F(r.thp2) + '°</b></div>';
    h += '<p class="small">Para saber qual é qual: σx′(θp1) = ' + F(r.sAt1) + ' ⇒ o plano de θp1 recebe a <b>' + which1 + '</b>.</p>';
    h += '<div class="eq-t">b) Tensões principais</div><div class="eq">σmáx,mín = (σx + σy)/2 ± √[((σx − σy)/2)² + τxy²] = (' + F(sx) + ' + ' + P(sy) + ')/2 ± √[(' + F((sx - sy) / 2) + ')² + ' + P(t) + '²]</div>' +
      '<div class="eq">= ' + F(r.c) + ' ± ' + F(r.R) + ' ⇒ <b>σmáx = ' + F(r.s1) + ' MPa</b> · <b>σmín = ' + F(r.s2) + ' MPa</b></div>';
    h += '<div class="eq-t">c) Cisalhamento máximo e a tensão normal correspondente</div><div class="eq"><b>τmáx = ± R = ± ' + F(r.R) + ' MPa</b> → atua junto com <b>σ′ = (σx + σy)/2 = ' + F(r.c) + ' MPa</b> (planos a 45° dos principais: θc = ' + F(r.thp1 - 45) + '° e ' + F(r.thp1 + 45) + '°)</div>';
    h += '<div class="eq-t">d) Círculo de Mohr (τ positivo para cima)</div><div class="eq">X (σx; τxy) = (' + F(sx) + '; ' + F(t) + ') · Y (σy; −τxy) = (' + F(sy) + '; ' + F(-t) + ') · C (' + F(r.c) + '; 0) · R = ' + F(r.R) + '</div>' +
      '<div class="eq">A (σmáx; 0) = (' + F(r.s1) + '; 0) · B (σmín; 0) = (' + F(r.s2) + '; 0) · D (' + F(r.c) + '; ' + F(r.R) + ') · E (' + F(r.c) + '; ' + F(-r.R) + ')</div>' +
      '<p class="small muted">Ligue X a Y: a reta passa pelo centro C. O ângulo entre CX e o eixo σ é 2θp (o dobro do ângulo real no elemento).</p>';
    return h;
  };

  /* sapata com peso próprio (Questão 1 da 4ª prova) */
  RM.sapataSolve = function (d) {
    const sp = d.P / d.Ap, spl = d.P / (d.bp * d.bp), q = d.gamma * d.t;
    const As = d.P / (d.sadm - q);
    return { sp, spl, q, As, lado: Math.sqrt(As) };
  };
  RM.sapataSteps = function (d) {
    const r = RM.sapataSolve(d);
    return '<div class="eq-t">a) Tensão no pilar</div><div class="eq">σ = P / A = ' + F(d.P) + ' kN / ' + RM.fmt(d.Ap * 1000, 3) + '×10⁻³ m² = ' + F(r.sp) + ' kN/m² = <b>' + F(r.sp / 1000) + ' MPa</b></div>' +
      '<div class="eq-t">b) Tensão sob a placa de base</div><div class="eq">σ = P / A<sub>placa</sub> = ' + F(d.P) + ' / (' + F(d.bp) + ' × ' + F(d.bp) + ') = ' + F(r.spl) + ' kN/m² = <b>' + F(r.spl / 1000) + ' MPa</b></div>' +
      '<div class="eq-t">c) Sapata (considerando o peso próprio)</div>' +
      '<div class="eq">F<sub>total</sub> = P + P<sub>sapata</sub> = ' + F(d.P) + ' + γ<sub>conc</sub> × t × A<sub>sap</sub> = ' + F(d.P) + ' + ' + F(d.gamma) + ' × ' + F(d.t) + ' × A<sub>sap</sub> = ' + F(d.P) + ' + ' + F(r.q) + '·A<sub>sap</sub></div>' +
      '<div class="eq">σ<sub>adm</sub> = F<sub>total</sub> / A<sub>sap</sub> ⇒ ' + F(d.sadm) + '·A<sub>sap</sub> = ' + F(d.P) + ' + ' + F(r.q) + '·A<sub>sap</sub> ⇒ ' + F(d.sadm - r.q) + '·A<sub>sap</sub> = ' + F(d.P) + '</div>' +
      '<div class="eq">A<sub>sap</sub> = ' + F(d.P) + ' / ' + F(d.sadm - r.q) + ' = <b>' + F(r.As) + ' m²</b> ⇒ lado = √' + F(r.As) + ' = <b>' + F(r.lado) + ' m</b> (sapata de ' + Math.round(r.lado * 100) + ' cm × ' + Math.round(r.lado * 100) + ' cm)</div>' +
      '<p class="small muted">Sem o peso próprio daria ' + F(d.P / d.sadm) + ' m²: o peso da sapata “come” parte da capacidade do solo, então a área tem que ser maior.</p>';
  };
  RM.SAPATA_EX = [
    { id: 'm', src: 'Prova 4EE – manhã (Q1)', P: 300, Ap: 7.548e-3, bp: 0.35, gamma: 25, t: 0.30, sadm: 190 },
    { id: 'n', src: 'Prova 4EE – noite (Q1)', P: 250, Ap: 7.548e-3, bp: 0.25, gamma: 25, t: 0.35, sadm: 175 }
  ];
  RM.MOHR_EX = [
    { src: 'Prova 4EE – manhã (Q2)', sx: 2, sy: -8, t: -5, ans: 'θp = −22,5° e 67,5° · σ = 4,07 e −10,07 · τmáx = ±7,07 e σ′ = −3' },
    { src: 'Prova 4EE – noite (Q2)', sx: 15, sy: -18, t: -7, ans: 'θp = −11,49° e 78,51° · σ = 16,42 e −19,42 · τmáx = ±17,92 e σ′ = −1,5' },
    { src: 'Slides – Exemplos 01 e 02', sx: 40, sy: -15, t: -30, ans: 'C = 12,5 · X (40; −30) · Y (−15; 30)' },
    { src: 'Lista 08 – Q1', sx: 110, sy: -40, t: -140, ans: '−30,91° e 59,09° · 193,82 e −123,82 · 158,82 e 35' },
    { src: 'Lista 08 – Q2', sx: 35, sy: 200, t: 110, ans: '−26,57° e 63,43° · 255 e −20 · 137,5 e 117,5' },
    { src: 'Lista 08 – Q3', sx: -55, sy: 70, t: -35, ans: '14,62° e 104,62° · 79,13 e −64,13 · 71,63 e 7,5' },
    { src: 'Lista 08 – Q4', sx: 30, sy: -75, t: 60, ans: '24,41° e 114,41° · 57,23 e −102,23 · 79,73 e −22,5' }
  ];

  function mohrExamples(root) {
    root.innerHTML = '<div class="row" style="margin-bottom:10px"><select id="meSel">' + RM.MOHR_EX.map((e, i) => '<option value="' + i + '">' + e.src + ' — σx = ' + e.sx + ', σy = ' + e.sy + ', τxy = ' + e.t + '</option>').join('') + '</select></div><div id="meBody"></div>';
    const show = () => {
      const e = RM.MOHR_EX[+$('#meSel').value];
      $('#meBody').innerHTML = '<div class="lab textwide"><div>' + figBox(RM.drawElement({ sx: e.sx, sy: e.sy, txy: e.t }), 'Elemento') + figBox(RM.drawMohr(e.sx, e.sy, e.t), 'Círculo de Mohr') + '</div><div>' +
        '<p class="note">Gabarito: ' + e.ans + '</p>' + RM.mohrSteps(e.sx, e.sy, e.t) + '</div></div>';
    };
    $('#meSel').onchange = show;
    show();
  }

  function sapataLab(root) {
    const inp = (id, v, step) => '<input type="number" id="' + id + '" value="' + v + '" step="' + (step || 'any') + '" style="width:90px">';
    root.innerHTML = '<div class="row" style="margin-bottom:8px">' + RM.SAPATA_EX.map((e, i) => '<button class="btn sm" data-sx="' + i + '">' + e.src + '</button>').join('') + '</div>' +
      '<div class="row" style="margin-bottom:10px;gap:14px">' +
      '<label>P (kN) ' + inp('zP', 300) + '</label><label>A pilar (m²) ' + inp('zA', 0.007548) + '</label><label>placa (m) ' + inp('zB', 0.35) + '</label>' +
      '<label>γ concreto (kN/m³) ' + inp('zG', 25) + '</label><label>espessura t (m) ' + inp('zT', 0.30) + '</label><label>σadm solo (kPa) ' + inp('zS', 190) + '</label></div><div id="zRes"></div>';
    const upd = () => {
      const d = { P: +$('#zP').value, Ap: +$('#zA').value, bp: +$('#zB').value, gamma: +$('#zG').value, t: +$('#zT').value, sadm: +$('#zS').value };
      if (!(d.P > 0 && d.Ap > 0 && d.bp > 0 && d.sadm > d.gamma * d.t)) { $('#zRes').innerHTML = '<p class="note warn">Confira os valores (σadm tem que ser maior que γ·t).</p>'; return; }
      $('#zRes').innerHTML = RM.sapataSteps(d);
    };
    RM.$$('input', root).forEach((i) => { i.oninput = upd; });
    RM.$$('[data-sx]', root).forEach((b) => {
      b.onclick = () => { const e = RM.SAPATA_EX[+b.dataset.sx]; $('#zP').value = e.P; $('#zA').value = e.Ap; $('#zB').value = e.bp; $('#zG').value = e.gamma; $('#zT').value = e.t; $('#zS').value = e.sadm; upd(); };
    });
    upd();
  }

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
      $('#mRes').innerHTML = RM.mohrSteps(sx, sy, t) +
        '<div class="eq">Elemento girado θ = ' + th + '°: σx′ = ' + F(rot.sx) + ', σy′ = ' + F(rot.sy) + ', τx′y′ = ' + F(rot.txy) + ' (σx′ + σy′ = ' + F(rot.sx + rot.sy) + ' = σx + σy ✓)</div>';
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
        [{ lab: 'Centro C (MPa)', v: r.c, hint: '(σx+σy)/2' }, { lab: 'Raio R (MPa)', v: r.R, hint: '√[((σx−σy)/2)² + τ²]' }, { lab: 'σ₁ (MPa)', v: r.s1, hint: 'C + R' }, { lab: 'σ₂ (MPa)', v: r.s2, hint: 'C − R' }, { lab: 'τmáx (MPa)', v: r.R, hint: '= R' }, { lab: 'θp1 (graus)', v: r.thp1, hint: 'θp1 = ½·arctg[2τxy/(σx−σy)]', tol: 0.3, d: 2 }, { lab: 'θp2 (graus)', v: r.thp2, hint: 'θp2 = θp1 + 90°', tol: 0.3, d: 2 }]);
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
    if (document.getElementById('meRoot')) mohrExamples(document.getElementById('meRoot'));
    if (document.getElementById('zRoot')) sapataLab(document.getElementById('zRoot'));
    const e2 = document.getElementById('ex2fig');
    if (e2) e2.innerHTML = figBox(RM.drawBar(RM.AXIAL_EX2), 'Exemplo 02 (slides)');
  };
})(window);
