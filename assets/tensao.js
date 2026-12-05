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

  RM.genStress = function (rng, kind) {
    let sx, sy, t;
    if (kind && kind !== 'any') {
      for (let k = 0; k < 200; k++) {
        const small = kind === 'prova';
        sx = small ? rng.int(-20, 20) : rng.int(-8, 12) * 10;
        sy = small ? rng.int(-20, 20) : rng.int(-8, 10) * 10;
        t = small ? rng.int(-9, 9) : rng.int(-6, 6) * 10;
        if (t === 0 || sx === sy) continue;
        if (kind === 'tneg' && t >= 0) continue;
        if (kind === 'tpos' && t <= 0) continue;
        if (kind === 'ymaior' && sy <= sx) continue;
        if (kind === 'comp' && (sx >= 0 || sy >= 0)) continue;
        if (kind === 'trac' && (sx <= 0 || sy <= 0)) continue;
        return { sx, sy, txy: t };
      }
    }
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
    const half = (sx - sy) / 2;
    let h = '<div class="eq-t">0) Leia o desenho e anote os 3 números (com sinal!)</div><ul class="tight small">' +
      '<li><b>σx = ' + F(sx) + '</b>: é a seta na face da <b>direita</b>, perpendicular a ela. ' + (sx > 0 ? 'Seta <b>saindo</b> da face = puxando = <b>tração (+)</b>.' : sx < 0 ? 'Seta <b>entrando</b> na face = empurrando = <b>compressão (−)</b>.' : 'Não há seta: σx = 0.') + '</li>' +
      '<li><b>σy = ' + F(sy) + '</b>: é a seta na face de <b>cima</b>. ' + (sy > 0 ? 'Saindo = tração (+).' : sy < 0 ? 'Entrando = compressão (−).' : 'Não há seta: σy = 0.') + '</li>' +
      '<li><b>τxy = ' + F(t) + '</b>: é a seta “deitada” sobre a face da <b>direita</b>. ' + (t > 0 ? 'Aponta para <b>cima</b> ⇒ positivo.' : 'Aponta para <b>baixo</b> ⇒ negativo.') + ' (As 4 setas de τ formam um “giro”; basta olhar a da face da direita.)</li></ul>';
    h += '<div class="eq-t">a) Planos principais</div><p class="small"><b>O que é:</b> girando o quadradinho, existe uma posição em que o cisalhamento some (τ = 0) e só sobram tensões normais. Esses giros são os <b>planos principais</b>. Sempre são dois, a 90° um do outro.</p>';
    if (Math.abs(sx - sy) < 1e-9) h += '<div class="eq">σx = σy ⇒ tg 2θp = ∞ ⇒ 2θp = ±90° ⇒ θp1 = ' + F(r.thp1) + '°</div>';
    else h += '<div class="eq">tg 2θp1 = 2·τxy / (σx − σy) = 2 × ' + P(t) + ' / [' + F(sx) + ' − ' + P(sy) + '] = ' + F(2 * t) + ' / ' + F(sx - sy) + ' = ' + F(r.tg, 3) + '</div>' +
      '<p class="small">Na calculadora (modo <b>graus</b>): tecla tan⁻¹ (arctg) do número acima. Isso dá <b>2θ</b>; divida por 2.</p>' +
      '<div class="eq">2θp1 = arctg(' + F(r.tg, 3) + ') = ' + F(2 * r.thp1) + '° ⇒ <b>θp1 = ' + F(r.thp1) + '°</b> &nbsp;·&nbsp; <b>θp2 = θp1 + 90° = ' + F(r.thp2) + '°</b></div>';
    h += '<p class="small">Ângulo negativo = giro no sentido horário; positivo = anti-horário. Para saber qual plano recebe a maior tensão, jogue θp1 na fórmula do giro: σx′(θp1) = ' + F(r.sAt1) + ' ⇒ o plano de θp1 recebe a <b>' + which1 + '</b>.</p>';
    h += '<div class="eq-t">b) Tensões principais</div><p class="small"><b>Ideia:</b> σmáx e σmín são “a média ± o raio”. Calcule em 3 contas pequenas:</p>' +
      '<div class="eq">1) média: (σx + σy)/2 = (' + F(sx) + ' + ' + P(sy) + ')/2 = <b>' + F(r.c) + '</b></div>' +
      '<div class="eq">2) meia-diferença: (σx − σy)/2 = (' + F(sx) + ' − ' + P(sy) + ')/2 = ' + F(half) + '</div>' +
      '<div class="eq">3) raio: R = √[' + P(half) + '² + ' + P(t) + '²] = √[' + F(half * half) + ' + ' + F(t * t) + '] = √' + F(half * half + t * t) + ' = <b>' + F(r.R) + '</b></div>' +
      '<div class="eq">σmáx = média + R = ' + F(r.c) + ' + ' + F(r.R) + ' = <b>' + F(r.s1) + ' MPa</b> &nbsp;·&nbsp; σmín = média − R = ' + F(r.c) + ' − ' + F(r.R) + ' = <b>' + F(r.s2) + ' MPa</b></div>' +
      '<p class="small muted">Confira: σmáx + σmín = ' + F(r.s1 + r.s2) + ' = σx + σy = ' + F(sx + sy) + ' ✓ (a soma nunca muda com o giro).</p>';
    h += '<div class="eq-t">c) Cisalhamento máximo e a tensão normal correspondente</div><p class="small">O maior cisalhamento possível é o próprio <b>raio</b>. Ele acontece num quadradinho girado 45° em relação aos planos principais, e nesse quadradinho as tensões normais valem a <b>média</b>.</p>' +
      '<div class="eq"><b>τmáx = ± R = ± ' + F(r.R) + ' MPa</b> &nbsp;·&nbsp; <b>σ′ = média = ' + F(r.c) + ' MPa</b> &nbsp;(θc = ' + F(r.thp1 - 45) + '° e ' + F(r.thp1 + 45) + '°)</div>';
    h += '<div class="eq-t">d) Círculo de Mohr (τ positivo para cima)</div><p class="small">Desenhe nesta ordem:</p><ol class="tight small">' +
      '<li>Eixo <b>σ</b> deitado e eixo <b>τ</b> em pé (para cima é positivo).</li>' +
      '<li>Marque <b>X (σx; τxy) = (' + F(sx) + '; ' + F(t) + ')</b>.</li>' +
      '<li>Marque <b>Y (σy; −τxy) = (' + F(sy) + '; ' + F(-t) + ')</b>: o τ troca de sinal!</li>' +
      '<li>Ligue X a Y com uma reta: ela corta o eixo σ no centro <b>C (' + F(r.c) + '; 0)</b>, que é a média.</li>' +
      '<li>Com o compasso em C e abertura até X, desenhe o círculo: raio <b>R = ' + F(r.R) + '</b>.</li>' +
      '<li>Onde o círculo corta o eixo σ: <b>A (' + F(r.s1) + '; 0)</b> = σmáx e <b>B (' + F(r.s2) + '; 0)</b> = σmín.</li>' +
      '<li>Topo e fundo: <b>D (' + F(r.c) + '; ' + F(r.R) + ')</b> e <b>E (' + F(r.c) + '; ' + F(-r.R) + ')</b> = ±τmáx.</li>' +
      '<li>O ângulo entre a reta CX e o eixo σ é <b>2θp</b> (no círculo, todo ângulo é o dobro do ângulo real).</li></ol>';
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
    return '<p class="small"><b>A história:</b> a carga P desce pelo pilar, passa para uma placa de aço e depois para uma sapata de concreto, que espalha tudo no solo. Em cada “andar” a pergunta é a mesma: <b>quanta força cai em cada m² (σ = força ÷ área)</b>. Unidades: kN ÷ m² = kN/m² = kPa; dividindo por 1000 vira MPa.</p>' +
      '<div class="eq-t">a) Tensão no pilar</div><p class="small">A força P inteira passa pela seção do pilar (área A).</p><div class="eq">σ = P / A = ' + F(d.P) + ' kN / ' + RM.fmt(d.Ap * 1000, 3) + '×10⁻³ m² = ' + F(r.sp) + ' kN/m² ÷ 1000 = <b>' + F(r.sp / 1000) + ' MPa</b></div>' +
      '<div class="eq-t">b) Tensão sob a placa de base</div><p class="small">A mesma força agora se espalha na área da placa (quadrada: lado × lado). Área maior ⇒ tensão menor.</p><div class="eq">A<sub>placa</sub> = ' + F(d.bp) + ' × ' + F(d.bp) + ' = ' + RM.fmt(d.bp * d.bp, 4) + ' m² ⇒ σ = ' + F(d.P) + ' / ' + RM.fmt(d.bp * d.bp, 4) + ' = ' + F(r.spl) + ' kN/m² = <b>' + F(r.spl / 1000) + ' MPa</b></div>' +
      '<div class="eq-t">c) Sapata (considerando o peso próprio)</div>' +
      '<p class="small"><b>Pegadinha:</b> o solo aguenta a carga P <b>e também o peso da própria sapata</b>. O peso da sapata = peso específico × volume = γ × (A × t). Como ainda não sabemos A, ele fica como incógnita.</p>' +
      '<div class="eq">1) Força total no solo: F = P + γ·t·A = ' + F(d.P) + ' + ' + F(d.gamma) + ' × ' + F(d.t) + ' × A = ' + F(d.P) + ' + ' + F(r.q) + '·A</div>' +
      '<div class="eq">2) O solo aguenta σadm em cada m²: σadm × A = F ⇒ ' + F(d.sadm) + '·A = ' + F(d.P) + ' + ' + F(r.q) + '·A</div>' +
      '<div class="eq">3) Passe o ' + F(r.q) + '·A para a esquerda: (' + F(d.sadm) + ' − ' + F(r.q) + ')·A = ' + F(d.P) + ' ⇒ ' + F(d.sadm - r.q) + '·A = ' + F(d.P) + '</div>' +
      '<div class="eq">4) A = ' + F(d.P) + ' / ' + F(d.sadm - r.q) + ' = <b>' + F(r.As) + ' m²</b> ⇒ sapata quadrada: lado = √A = √' + F(r.As) + ' = <b>' + F(r.lado) + ' m</b> (' + Math.round(r.lado * 100) + ' cm × ' + Math.round(r.lado * 100) + ' cm)</div>' +
      '<p class="small muted">Atalho para decorar: <b>A = P / (σadm − γ·t)</b>. Sem o peso próprio daria P/σadm = ' + F(d.P / d.sadm) + ' m², ou seja, menor: o peso da sapata “come” parte da capacidade do solo. Atenção às unidades: σadm em kPa (= kN/m²), γ em kN/m³, t em m.</p>';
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

  RM.genSapata = function (rng) {
    return { P: rng.pick([150, 200, 250, 300, 350, 400, 450]), Ap: rng.pick([4.8e-3, 5.5e-3, 6.2e-3, 7.548e-3, 8.4e-3, 9.6e-3]), bp: rng.pick([0.25, 0.30, 0.35, 0.40, 0.45]), gamma: 25, t: rng.pick([0.25, 0.30, 0.35, 0.40, 0.50]), sadm: rng.pick([150, 175, 190, 200, 220, 250]) };
  };

  function sapataLab(root) {
    const inp = (id, v, step) => '<input type="number" id="' + id + '" value="' + v + '" step="' + (step || 'any') + '" style="width:90px">';
    root.innerHTML = '<div class="row" style="margin-bottom:8px">' + RM.SAPATA_EX.map((e, i) => '<button class="btn sm" data-sx="' + i + '">' + e.src + '</button>').join('') + '<button class="btn sm" id="zRnd">🎲 Valores novos</button>' +
      '<label class="small" style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="zTrain"> Modo treino (esconder a resolução)</label></div>' +
      '<div class="row" style="margin-bottom:10px;gap:14px">' +
      '<label>P (kN) ' + inp('zP', 300) + '</label><label>A pilar (m²) ' + inp('zA', 0.007548) + '</label><label>placa (m) ' + inp('zB', 0.35) + '</label>' +
      '<label>γ concreto (kN/m³) ' + inp('zG', 25) + '</label><label>espessura t (m) ' + inp('zT', 0.30) + '</label><label>σadm solo (kPa) ' + inp('zS', 190) + '</label></div>' +
      '<div id="zTr" class="hide"><div class="qgrid">' + ['σ pilar (MPa)', 'σ placa (MPa)', 'A sapata (m²)', 'lado (m)'].map((l, i) => '<div class="qf"><label>' + l + '</label><input type="text" inputmode="decimal" data-z="' + i + '"><div class="fb"></div></div>').join('') +
      '</div><div class="row" style="margin:10px 0"><button class="btn pri" id="zChk">Corrigir</button><button class="btn" id="zShow">Ver resolução</button></div></div><div id="zRes"></div>';
    let cur = null;
    const read = () => ({ P: +$('#zP').value, Ap: +$('#zA').value, bp: +$('#zB').value, gamma: +$('#zG').value, t: +$('#zT').value, sadm: +$('#zS').value });
    const upd = () => {
      const d = read();
      if (!(d.P > 0 && d.Ap > 0 && d.bp > 0 && d.sadm > d.gamma * d.t)) { $('#zRes').innerHTML = '<p class="note warn">Confira os valores (σadm tem que ser maior que γ·t).</p>'; return; }
      cur = d;
      const train = $('#zTrain').checked;
      $('#zTr').classList.toggle('hide', !train);
      RM.$$('[data-z]', root).forEach((i) => { i.value = ''; i.className = ''; i.parentNode.querySelector('.fb').textContent = ''; });
      $('#zRes').innerHTML = train ? '' : RM.sapataSteps(d);
    };
    RM.$$('input[type="number"]', root).forEach((i) => { i.oninput = upd; });
    $('#zTrain').onchange = upd;
    const setv = (e) => { $('#zP').value = e.P; $('#zA').value = e.Ap; $('#zB').value = e.bp; $('#zG').value = e.gamma; $('#zT').value = e.t; $('#zS').value = e.sadm; upd(); };
    RM.$$('[data-sx]', root).forEach((b) => { b.onclick = () => setv(RM.SAPATA_EX[+b.dataset.sx]); });
    $('#zRnd').onclick = () => setv(RM.genSapata(RM.rng(RM.newSeed())));
    $('#zChk').onclick = () => {
      const r = RM.sapataSolve(cur), ans = [r.sp / 1000, r.spl / 1000, r.As, r.lado];
      let ok = 0;
      RM.$$('[data-z]', root).forEach((i, k) => {
        const v = RM.parse(i.value), good = !isNaN(v) && Math.abs(v - ans[k]) <= Math.max(0.015 * Math.abs(ans[k]), 0.01);
        if (good) ok++;
        i.className = isNaN(v) ? '' : good ? 'ok' : 'bad';
        const fb = i.parentNode.querySelector('.fb'); fb.className = 'fb ' + (good ? 'ok' : 'bad'); fb.textContent = isNaN(v) ? 'em branco' : good ? '✓' : '✗';
      });
      $('#zRes').innerHTML = '<div class="note ' + (ok === 4 ? 'ok' : 'warn') + '"><b>' + ok + ' de 4</b> corretos</div>' + RM.sapataSteps(cur);
    };
    $('#zShow').onclick = () => { $('#zRes').innerHTML = RM.sapataSteps(cur); };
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
    root.innerHTML = '<div class="row" style="margin-bottom:10px"><select id="tKind"><option value="prova">Estado plano: números pequenos (como na prova)</option><option value="any">Estado plano: qualquer</option><option value="tneg">Estado plano: τxy negativo</option><option value="tpos">Estado plano: τxy positivo</option><option value="ymaior">Estado plano: σy maior que σx</option><option value="comp">Estado plano: compressão nas duas direções</option><option value="trac">Estado plano: tração nas duas direções</option></select>' +
      '<button class="btn sm pri" id="tS">🎲 Novo estado de tensões</button><button class="btn sm" id="tA">🎲 Nova barra axial</button></div><div id="tBody"></div>';
    let fields = [], solHtml = '';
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
      $('#tMsg', root).innerHTML = (rev ? '' : '<div class="note ' + (ok === fields.length ? 'ok' : 'warn') + '"><b>' + ok + ' de ' + fields.length + '</b> corretos</div>') + '<h3 style="margin-top:14px">Resolução</h3>' + solHtml;
    };
    const render = (title, fig, fs, sol) => {
      fields = fs; solHtml = sol || '';
      $('#tBody', root).innerHTML = '<div class="lab"><div>' + fig + '</div><div><p>' + title + '</p><div class="qgrid">' +
        fs.map((f, i) => '<div class="qf"><label>' + f.lab + '</label><input type="text" inputmode="decimal" data-i="' + i + '" autocomplete="off"><div class="fb" id="tfb' + i + '"></div></div>').join('') +
        '</div><div class="row" style="margin-top:10px"><button class="btn pri" id="tChk">Corrigir</button><button class="btn" id="tShow">Ver respostas</button></div><div id="tMsg"></div></div></div>';
      $('#tChk', root).onclick = () => check(false);
      $('#tShow', root).onclick = () => check(true);
    };
    const newS = () => {
      const g = RM.genStress(RM.rng(RM.newSeed()), $('#tKind', root).value), r = RM.stress(g.sx, g.sy, g.txy);
      render('Estado plano: σx = <b>' + F(g.sx) + '</b>, σy = <b>' + F(g.sy) + '</b>, τxy = <b>' + F(g.txy) + '</b> MPa. Calcule:',
        figBox(RM.drawElement(g), 'Elemento'),
        [{ lab: 'Centro C (MPa)', v: r.c, hint: '(σx+σy)/2' }, { lab: 'Raio R (MPa)', v: r.R, hint: '√[((σx−σy)/2)² + τ²]' }, { lab: 'σ₁ (MPa)', v: r.s1, hint: 'C + R' }, { lab: 'σ₂ (MPa)', v: r.s2, hint: 'C − R' }, { lab: 'τmáx (MPa)', v: r.R, hint: '= R' }, { lab: 'θp1 (graus)', v: r.thp1, hint: 'θp1 = ½·arctg[2τxy/(σx−σy)]', tol: 0.3, d: 2 }, { lab: 'θp2 (graus)', v: r.thp2, hint: 'θp2 = θp1 + 90°', tol: 0.3, d: 2 }],
        figBox(RM.drawMohr(g.sx, g.sy, g.txy), 'Círculo de Mohr') + RM.mohrSteps(g.sx, g.sy, g.txy));
    };
    const newA = () => {
      const b = RM.genAxial(RM.rng(RM.newSeed())), s = RM.axialSolve(b);
      render('Barra composta, base engastada. AB: ' + b.segs[0].mat + ' (E = ' + b.segs[0].E + ' GPa); BC: ' + b.segs[1].mat + ' (E = ' + b.segs[1].E + ' GPa). Tração +, compressão −.',
        figBox(RM.drawBar(b), 'Barra'),
        [{ lab: 'N<sub>AB</sub> (kN)', v: s.segs[0].N, hint: 'cargas acima do corte' }, { lab: 'N<sub>BC</sub> (kN)', v: s.segs[1].N, hint: 'some as duas cargas' }, { lab: 'σ<sub>AB</sub> (MPa)', v: s.segs[0].sigma, hint: 'N/A, A = πd²/4' }, { lab: 'σ<sub>BC</sub> (MPa)', v: s.segs[1].sigma, hint: 'N/A' }, { lab: 'δ total (mm)', v: s.total, hint: 'Σ N·L/(E·A)', tol: 0.003, d: 4 }],
        s.segs.map((sg, i) => '<div class="eq-t">Trecho ' + sg.name + '</div><div class="eq">N = ' + F(sg.N) + ' kN (soma das cargas acima do corte; ↓ comprime = −) · A = π·' + b.segs[i].d + '²/4 = ' + F(sg.A) + ' mm²</div><div class="eq">σ = N/A = ' + F(sg.N) + '×1000/' + F(sg.A) + ' = ' + F(sg.sigma) + ' MPa · δ = N·L/(E·A) = ' + F(sg.N) + '×' + b.segs[i].L + '/(' + b.segs[i].E + '×' + F(sg.A) + ') = ' + F(sg.delta, 4) + ' mm</div>').join('') + '<div class="eq">δ total = soma = ' + F(s.total, 4) + ' mm</div>');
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
