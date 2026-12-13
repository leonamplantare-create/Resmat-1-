/* Centroide e momento de inércia de seções compostas (retângulos, triângulos retângulos e círculos). */
(function (G) {
  const RM = G.RM;
  const F = (v, d) => RM.fmt(v, d === undefined ? 2 : d);
  const sci = function (v) { // notação da professora: 1,863 × 10^6
    if (Math.abs(v) < 1e-9) return '0';
    const e = Math.floor(Math.log10(Math.abs(v)));
    if (e < 4 && e > -3) return F(v, 2);
    return RM.fmt(v / Math.pow(10, e), 3) + ' × 10<sup>' + e + '</sup>';
  };
  RM.sci = sci;

  /* peça: {type:'rect'|'tri'|'circ', x0, y0, b, h, corner, cx, cy, r, sign} */
  RM.pieceProps = function (p) {
    const s = p.sign || 1;
    if (p.type === 'rect') {
      return { A: p.b * p.h, xc: p.x0 + p.b / 2, yc: p.y0 + p.h / 2, Ixc: p.b * Math.pow(p.h, 3) / 12, Iyc: p.h * Math.pow(p.b, 3) / 12, s,
        fA: F(p.b) + ' × ' + F(p.h), fIx: 'b·h³/12 = ' + F(p.b) + '·' + F(p.h) + '³/12', fIy: 'h·b³/12 = ' + F(p.h) + '·' + F(p.b) + '³/12', kind: 'retângulo' };
    }
    if (p.type === 'tri') {
      const c = p.corner || 'bl';
      const xc = p.x0 + (c[1] === 'l' ? p.b / 3 : 2 * p.b / 3);
      const yc = p.y0 + (c[0] === 'b' ? p.h / 3 : 2 * p.h / 3);
      return { A: p.b * p.h / 2, xc, yc, Ixc: p.b * Math.pow(p.h, 3) / 36, Iyc: p.h * Math.pow(p.b, 3) / 36, s,
        fA: F(p.b) + ' × ' + F(p.h) + '/2', fIx: 'b·h³/36 = ' + F(p.b) + '·' + F(p.h) + '³/36', fIy: 'h·b³/36 = ' + F(p.h) + '·' + F(p.b) + '³/36', kind: 'triângulo' };
    }
    const r = p.r;
    return { A: Math.PI * r * r, xc: p.cx, yc: p.cy, Ixc: Math.PI * Math.pow(r, 4) / 4, Iyc: Math.PI * Math.pow(r, 4) / 4, s,
      fA: 'π·' + F(r) + '²', fIx: 'π·r⁴/4 = π·' + F(r) + '⁴/4', fIy: 'π·r⁴/4', kind: 'círculo' };
  };

  RM.sectionSolve = function (pieces) {
    const rows = pieces.map((p, i) => Object.assign({ n: i + 1 }, RM.pieceProps(p)));
    let A = 0, Sx = 0, Sy = 0;
    rows.forEach((r) => { r.As = r.s * r.A; A += r.As; Sx += r.As * r.xc; Sy += r.As * r.yc; r.xA = r.As * r.xc; r.yA = r.As * r.yc; });
    const xb = Sx / A, yb = Sy / A;
    let Ix = 0, Iy = 0, sIxc = 0, sIyc = 0, sAdy = 0, sAdx = 0;
    rows.forEach((r) => {
      r.dy = r.yc - yb; r.dx = r.xc - xb;
      r.Ady2 = r.As * r.dy * r.dy; r.Adx2 = r.As * r.dx * r.dx;
      r.IxcS = r.s * r.Ixc; r.IycS = r.s * r.Iyc;
      sIxc += r.IxcS; sIyc += r.IycS; sAdy += r.Ady2; sAdx += r.Adx2;
    });
    Ix = sIxc + sAdy; Iy = sIyc + sAdx;
    return { rows, A, Sx, Sy, xb, yb, Ix, Iy, sIxc, sIyc, sAdy, sAdx };
  };

  /* ---------- desenho ---------- */
  RM.drawSection = function (pieces, sol, opt) {
    opt = opt || {};
    let xs = [], ys = [];
    pieces.forEach((p) => {
      if (p.type === 'circ') { xs.push(p.cx - p.r, p.cx + p.r); ys.push(p.cy - p.r, p.cy + p.r); }
      else { xs.push(p.x0, p.x0 + p.b); ys.push(p.y0, p.y0 + p.h); }
    });
    xs.push(0); ys.push(0);
    const xmin = Math.min.apply(null, xs), xmax = Math.max.apply(null, xs), ymin = Math.min.apply(null, ys), ymax = Math.max.apply(null, ys);
    let W = opt.width || 560;
    if (typeof window !== 'undefined' && window.innerWidth < 600) W = Math.min(W, 420);
    const padL = 70, padR = 70, padT = 40, padB = 70;
    const k = Math.min((W - padL - padR) / (xmax - xmin), 300 / (ymax - ymin));
    const offX = padL + (W - padL - padR - (xmax - xmin) * k) / 2;
    const X = (x) => offX + (x - xmin) * k, Y = (y) => padT + (ymax - y) * k;
    const H = Math.round(padT + (ymax - ymin) * k + padB);
    let s = '';
    const tri = (p) => {
      const x0 = p.x0, y0 = p.y0, x1 = p.x0 + p.b, y1 = p.y0 + p.h, c = p.corner || 'bl';
      const pts = { bl: [[x0, y0], [x1, y0], [x0, y1]], br: [[x0, y0], [x1, y0], [x1, y1]], tl: [[x0, y0], [x0, y1], [x1, y1]], tr: [[x1, y0], [x1, y1], [x0, y1]] }[c];
      return pts.map((q) => X(q[0]).toFixed(1) + ',' + Y(q[1]).toFixed(1)).join(' ');
    };
    const shape = (p, cls) => {
      if (p.type === 'rect') return '<rect class="' + cls + '" x="' + X(p.x0).toFixed(1) + '" y="' + Y(p.y0 + p.h).toFixed(1) + '" width="' + (p.b * k).toFixed(1) + '" height="' + (p.h * k).toFixed(1) + '"/>';
      if (p.type === 'tri') return '<polygon class="' + cls + '" points="' + tri(p) + '"/>';
      return '<circle class="' + cls + '" cx="' + X(p.cx).toFixed(1) + '" cy="' + Y(p.cy).toFixed(1) + '" r="' + (p.r * k).toFixed(1) + '"/>';
    };
    pieces.forEach((p) => { if ((p.sign || 1) > 0) s += shape(p, 'sec-pos'); });
    pieces.forEach((p) => { if ((p.sign || 1) < 0) s += shape(p, 'sec-neg'); });
    pieces.forEach((p) => { if ((p.sign || 1) > 0) s += shape(p, 'sec-line'); });
    // cotas
    const dl = (v) => F(v, Math.abs(v - Math.round(v)) < 1e-6 ? 0 : Math.abs(v * 10 - Math.round(v * 10)) < 1e-6 ? 1 : 2);
    const ux = Array.from(new Set(xs.map((v) => Math.round(v * 1000) / 1000))).sort((a, b) => a - b);
    const uy = Array.from(new Set(ys.map((v) => Math.round(v * 1000) / 1000))).sort((a, b) => a - b);
    const by = Y(ymin) + 40, lx = X(xmin) - 40, u = opt.unit || 'cm';
    ux.forEach((x) => { s += '<line class="dim" x1="' + X(x) + '" y1="' + (by - 5) + '" x2="' + X(x) + '" y2="' + (by + 5) + '"/>'; });
    if (ux.length > 1) s += '<line class="dim" x1="' + X(ux[0]) + '" y1="' + by + '" x2="' + X(ux[ux.length - 1]) + '" y2="' + by + '"/>';
    for (let i = 1; i < ux.length; i++) s += '<text class="dim-lbl" x="' + ((X(ux[i - 1]) + X(ux[i])) / 2) + '" y="' + (by - 4) + '" text-anchor="middle">' + dl(ux[i] - ux[i - 1]) + '</text>';
    uy.forEach((y) => { s += '<line class="dim" x1="' + (lx - 5) + '" y1="' + Y(y) + '" x2="' + (lx + 5) + '" y2="' + Y(y) + '"/>'; });
    if (uy.length > 1) s += '<line class="dim" x1="' + lx + '" y1="' + Y(uy[0]) + '" x2="' + lx + '" y2="' + Y(uy[uy.length - 1]) + '"/>';
    for (let i = 1; i < uy.length; i++) s += '<text class="dim-lbl" x="' + (lx - 6) + '" y="' + ((Y(uy[i - 1]) + Y(uy[i])) / 2 + 4) + '" text-anchor="end">' + dl(uy[i] - uy[i - 1]) + '</text>';
    s += '<text class="dim-lbl" x="' + (W - 8) + '" y="' + (H - 8) + '" text-anchor="end">cotas em ' + u + '</text>';
    // origem de referência
    s += '<circle class="sec-orig" cx="' + X(0) + '" cy="' + Y(0) + '" r="4"/><text class="nd-lbl" x="' + (X(0) - 6) + '" y="' + (Y(0) + 16) + '" text-anchor="end">Ref. (0,0)</text>';
    // número das peças
    const placed = [];
    pieces.forEach((p, i) => {
      const pr = RM.pieceProps(p);
      let nx = X(pr.xc), ny = Y(pr.yc);
      while (placed.some((q) => Math.hypot(q[0] - nx, q[1] - ny) < 20)) nx += 22;
      placed.push([nx, ny]);
      s += '<circle class="sec-num" cx="' + nx + '" cy="' + ny + '" r="9"/><text class="sec-numt" x="' + nx + '" y="' + (ny + 4) + '" text-anchor="middle">' + (i + 1) + '</text>';
    });
    if (sol && opt.centroid !== false) {
      const cx = X(sol.xb), cy = Y(sol.yb);
      s += '<line class="sec-ax" x1="' + (X(xmin) - 14) + '" y1="' + cy + '" x2="' + (X(xmax) + 24) + '" y2="' + cy + '"/>';
      s += '<line class="sec-ax" x1="' + cx + '" y1="' + (Y(ymax) - 14) + '" x2="' + cx + '" y2="' + (Y(ymin) + 14) + '"/>';
      s += '<text class="sec-axl" x="' + (X(xmax) + 26) + '" y="' + (cy + 4) + '">x</text><text class="sec-axl" x="' + (cx + 6) + '" y="' + (Y(ymax) - 16) + '">y</text>';
      s += '<circle class="sec-cg" cx="' + cx + '" cy="' + cy + '" r="5"/><text class="sec-cgl" x="' + (cx + 8) + '" y="' + (cy - 8) + '">CG (' + F(sol.xb) + '; ' + F(sol.yb) + ')</text>';
    }
    return '<svg class="fig" viewBox="0 0 ' + W + ' ' + H + '">' + s + '</svg>';
  };

  /* ---------- tabelas da professora (imagens) ---------- */
  RM.tablesHTML = function (open) {
    return '<details class="tabdet"' + (open ? ' open' : '') + '><summary>📋 Ver tabelas de centroide e inércia (da professora)</summary><div class="tabs2">' +
      '<a class="figbox" href="assets/img/tabela-centroides.png" target="_blank" rel="noopener"><img class="tabimg" src="assets/img/tabela-centroides.png" alt="Tabela de centroides de áreas simples"></a>' +
      '<a class="figbox" href="assets/img/tabela-inercia.png" target="_blank" rel="noopener"><img class="tabimg" src="assets/img/tabela-inercia.png" alt="Tabela de momento de inércia"></a></div></details>';
  };

  /* ---------- tabelas no formato do gabarito ---------- */
  RM.sectionTables = function (sol, u) {
    u = u || 'cm';
    const n = (v) => sci(v);
    let h = '<div class="eq-t">1) Centroide (tabela A · x · xA · y · yA)</div><div class="scroll-x"><table class="tbl"><tr><th>Peça</th><th class="num">A (' + u + '²)</th><th class="num">x</th><th class="num">x·A</th><th class="num">y</th><th class="num">y·A</th></tr>';
    sol.rows.forEach((r) => { h += '<tr><td>' + r.n + (r.s < 0 ? ' (vazio, −)' : '') + '</td><td class="num">' + n(r.As) + '</td><td class="num">' + F(r.xc) + '</td><td class="num">' + n(r.xA) + '</td><td class="num">' + F(r.yc) + '</td><td class="num">' + n(r.yA) + '</td></tr>'; });
    h += '<tr><td><b>Σ</b></td><td class="num"><b>' + n(sol.A) + '</b></td><td></td><td class="num"><b>' + n(sol.Sx) + '</b></td><td></td><td class="num"><b>' + n(sol.Sy) + '</b></td></tr></table></div>';
    h += '<div class="eq">x̄ = Σx·A / ΣA = ' + n(sol.Sx) + ' / ' + n(sol.A) + ' = <b>' + F(sol.xb) + ' ' + u + '</b> &nbsp;·&nbsp; ȳ = Σy·A / ΣA = ' + n(sol.Sy) + ' / ' + n(sol.A) + ' = <b>' + F(sol.yb) + ' ' + u + '</b></div>';
    h += '<div class="eq-t">2) Ix pelo teorema dos eixos paralelos (dy = y da peça − ȳ)</div><div class="scroll-x"><table class="tbl"><tr><th>Peça</th><th class="num">Ixc</th><th class="num">dy</th><th class="num">dy²</th><th class="num">A·dy²</th></tr>';
    sol.rows.forEach((r) => { h += '<tr><td>' + r.n + '</td><td class="num">' + n(r.IxcS) + '</td><td class="num">' + F(r.dy) + '</td><td class="num">' + F(r.dy * r.dy) + '</td><td class="num">' + n(r.Ady2) + '</td></tr>'; });
    h += '<tr><td><b>Σ</b></td><td class="num"><b>' + n(sol.sIxc) + '</b></td><td></td><td></td><td class="num"><b>' + n(sol.sAdy) + '</b></td></tr></table></div>';
    h += '<div class="eq">Ix = ΣIxc + ΣA·dy² = ' + n(sol.sIxc) + ' + ' + n(sol.sAdy) + ' = <b>' + n(sol.Ix) + ' ' + u + '⁴</b></div>';
    h += '<div class="eq-t">3) Iy (dx = x da peça − x̄)</div><div class="scroll-x"><table class="tbl"><tr><th>Peça</th><th class="num">Iyc</th><th class="num">dx</th><th class="num">dx²</th><th class="num">A·dx²</th></tr>';
    sol.rows.forEach((r) => { h += '<tr><td>' + r.n + '</td><td class="num">' + n(r.IycS) + '</td><td class="num">' + F(r.dx) + '</td><td class="num">' + F(r.dx * r.dx) + '</td><td class="num">' + n(r.Adx2) + '</td></tr>'; });
    h += '<tr><td><b>Σ</b></td><td class="num"><b>' + n(sol.sIyc) + '</b></td><td></td><td></td><td class="num"><b>' + n(sol.sAdx) + '</b></td></tr></table></div>';
    h += '<div class="eq">Iy = ΣIyc + ΣA·dx² = ' + n(sol.sIyc) + ' + ' + n(sol.sAdx) + ' = <b>' + n(sol.Iy) + ' ' + u + '⁴</b></div>';
    return h;
  };

  /* ---------- exemplos ---------- */
  const R = (x0, y0, b, h, sign) => ({ type: 'rect', x0, y0, b, h, sign: sign || 1 });
  const T = (x0, y0, b, h, corner, sign) => ({ type: 'tri', x0, y0, b, h, corner, sign: sign || 1 });
  RM.SECTIONS = [
    { id: 'pfm', src: 'Prova Final 2026.1 – manhã', title: 'Placa 10,5 × 10,5 com furo 3,5 × 3,5 no centro', unit: 'cm', desc: 'Os CGs das duas peças coincidem: não precisa de A·d². Gabarito: Ix = Iy = 1000,42 cm⁴.', pieces: [R(-5.25, -5.25, 10.5, 10.5), R(-1.75, -1.75, 3.5, 3.5, -1)] },
    { id: 'pfn', src: 'Prova Final 2026.1 – noite', title: 'Placa 10,5 × 10,5 com rasgo 3,5 × 7,5', unit: 'cm', desc: 'Recorte que sai da base: ȳ muda e entra A·d² em Ix. Gabarito: ȳ = 0,47 cm, Ix = 812,29 e Iy = 986,13 cm⁴.', pieces: [R(-5.25, -5.25, 10.5, 10.5), R(-1.75, -5.25, 3.5, 7.5, -1)] },
    { id: 'p4m', src: 'Prova 4EE 2026.1 – manhã', title: 'Seção em “L” (80 × 160 cm)', unit: 'cm', desc: 'Alma 20 × 80 + aba 140 × 20. Gabarito: Ix = 1,863 × 10⁶ e Iy = 1,114 × 10⁷ cm⁴.', pieces: [R(0, 0, 20, 80), R(20, 0, 140, 20)] },
    { id: 'p4n', src: 'Prova 4EE 2026.1 – noite', title: 'Seção em “Z” (mm)', unit: 'mm', desc: 'Três retângulos. Gabarito: Ix = 6,295 × 10⁷ mm⁴ e Iy = 2,063 × 10⁷ mm⁴.', pieces: [R(-60, 160, 100, 40), R(0, 40, 40, 120), R(0, 0, 120, 40)] },
    { id: 'l09-1', src: 'Lista 09 – Q01', title: 'T invertido', unit: 'cm', desc: 'Aba 8 × 2 embaixo e alma 2 × 5. x̄ = 0; ȳ = 2,35; Ix = 101,55; Iy = 88,67.', pieces: [R(-1, 2, 2, 5), R(-4, 0, 8, 2)] },
    { id: 'l09-2', src: 'Lista 09 – Q02', title: 'Cantoneira (L)', unit: 'cm', desc: 'Perna vertical 1 × 8 e horizontal 4 × 2. x̄ = 1,75; ȳ = 2,5; Ix = 81,33; Iy = 36,33.', pieces: [R(0, 0, 1, 8), R(1, 0, 4, 2)] },
    { id: 'l09-3', src: 'Lista 09 – Q03', title: 'Perfil I assimétrico', unit: 'cm', desc: 'Mesa de baixo 12 × 2, alma 2 × 6 e mesa de cima 6 × 2. ȳ = 4; Ix = 576; Iy = 328.', pieces: [R(-6, 0, 12, 2), R(-1, 2, 2, 6), R(-3, 8, 6, 2)] },
    { id: 'a04-1', src: 'Atividade 04 – Q01', title: 'Quadrado com dois furos', unit: 'cm', desc: '6 × 6 com dois vazios 3 × 1 (áreas negativas). x̄ = 3,3; ȳ = 3,1; Ix = 99,7; Iy = 87,3.', pieces: [R(0, 0, 6, 6), R(0, 1, 3, 1, -1), R(0, 3, 3, 1, -1)] },
    { id: 'a04-2', src: 'Atividade 04 – Q02', title: 'Quadrado com dois recortes', unit: 'cm', desc: '6 × 6 sem o quadrado 3 × 3 de baixo e sem o 2 × 2 de cima. x̄ = 3,59; ȳ = 3,24; Ix = 62,35; Iy = 71,74.', pieces: [R(0, 0, 6, 6), R(0, 0, 3, 3, -1), R(2, 4, 2, 2, -1)] },
    { id: 'sl-1', src: 'Slides – Exemplos 01 e 03', title: 'Retângulo + triângulo', unit: 'cm', desc: 'Retângulo 9 × 3 com triângulo 9 × 3 em cima. x̄ = 5; ȳ = 2,33; Ix = 83,30; Iy = 263,25.', pieces: [T(0, 3, 9, 3, 'br'), R(0, 0, 9, 3)] },
    { id: 'sl-2', src: 'Slides – Exemplo 02 (CG)', title: 'Retângulo com recorte', unit: 'cm', desc: 'Retângulo 9 × 6 sem o pedaço 4,5 × 3 do canto. x̄ = 3,75; ȳ = 2,5.', pieces: [R(0, 0, 9, 6), R(4.5, 3, 4.5, 3, -1)] },
    { id: 'sl-3', src: 'Slides – Inércia (perfil I)', title: 'Perfil I simétrico 6 × 6', unit: 'cm', desc: 'Mesas 6 × 1 e alma 2 × 4. Ix = 108 − 21,3 = 86,67 cm⁴ (por subtração ou eixos paralelos).', pieces: [R(0, 5, 6, 1), R(2, 1, 2, 4), R(0, 0, 6, 1)] }
  ];

  /* ---------- gerador ---------- */
  RM.genSection = function (rng, tpl) {
    tpl = tpl || rng.pick(['L', 'T', 'I', 'Z', 'U', 'furo', 'placa', 'caixao', 'furo2', 'Isub', 'escada', 'cruz', 'Iassim']);
    if (tpl === 'placa') {
      const B = rng.pick([8, 9, 10, 10.5, 12, 15]), b = rng.pick([2, 2.5, 3, 3.5, 4]), kind = rng.pick(['centro', 'centro', 'rasgo', 'rasgo', 'ret']);
      const h = kind === 'centro' ? b : rng.pick([4, 5, 6, 7.5].filter((v) => v < B - 1));
      const hy = kind === 'rasgo' ? (rng.chance(0.5) ? -B / 2 : B / 2 - h) : -h / 2;
      const pieces = [R(-B / 2, -B / 2, B, B), R(-b / 2, hy, b, h, -1)];
      return { pieces, unit: 'cm', title: kind === 'centro' ? 'Placa com furo quadrado no centro' : kind === 'rasgo' ? 'Placa com rasgo saindo da borda' : 'Placa com furo retangular no centro', sol: RM.sectionSolve(pieces) };
    }
    const big = rng.chance(0.4);
    const m = big ? 10 : 1, unit = big ? 'mm' : 'cm';
    const p = (a) => rng.pick(a) * m;
    let pieces, title;
    if (tpl === 'L') {
      const t1 = p([1, 2, 2, 3]), H = p([6, 8, 10, 12]), t2 = p([1, 2, 2, 3]), B = p([5, 6, 8, 10]);
      pieces = [R(0, 0, t1, H), R(t1, 0, B - t1, t2)]; title = 'Seção em L';
    } else if (tpl === 'T') {
      const bf = p([6, 8, 10, 12]), tf = p([1, 2]), tw = p([1, 2]), hw = p([4, 5, 6, 8]);
      const inv = rng.chance(0.5);
      pieces = inv ? [R(-tw / 2, tf, tw, hw), R(-bf / 2, 0, bf, tf)] : [R(-bf / 2, hw, bf, tf), R(-tw / 2, 0, tw, hw)];
      title = inv ? 'Seção T invertido' : 'Seção T';
    } else if (tpl === 'I') {
      const b1 = p([8, 10, 12]), b2 = p([4, 6, 8]), t = p([1, 2]), tw = p([1, 2]), hw = p([4, 6, 8]);
      pieces = [R(-b1 / 2, 0, b1, t), R(-tw / 2, t, tw, hw), R(-b2 / 2, t + hw, b2, t)]; title = 'Perfil I';
    } else if (tpl === 'Z') {
      const tw = p([2, 3, 4]), hw = p([8, 10, 12]), t = p([2, 3, 4]), b1 = p([8, 10]), b2 = p([10, 12]);
      pieces = [R(tw - b1, t + hw, b1, t), R(0, t, tw, hw), R(0, 0, b2, t)]; title = 'Seção em Z';
    } else if (tpl === 'U') {
      const B = p([8, 10, 12]), H = p([6, 8, 10]), t = p([1, 2]);
      pieces = [R(0, 0, B, t), R(0, t, t, H - t), R(B - t, t, t, H - t)]; title = 'Seção U';
    } else if (tpl === 'furo') {
      const B = p([6, 8, 10]), H = p([6, 8, 10]), b = p([2, 3]), h = p([1, 2, 3]);
      const hx = rng.pick([0, (B - b) / 2, B - b]), hy = rng.pick([m, (H - h) / 2]);
      pieces = [R(0, 0, B, H), R(hx, hy, b, h, -1)]; title = 'Retângulo com vazio';
    } else if (tpl === 'caixao') {
      const B = p([8, 10, 12]), H = p([8, 10, 12]), t = p([1, 2]);
      pieces = [R(0, 0, B, H), R(t, t, B - 2 * t, H - 2 * t, -1)]; title = 'Seção caixão (subtração)';
    } else if (tpl === 'furo2') {
      const B = p([10, 12, 14]), H = p([8, 10, 12]);
      const bh = p([2, 3]), hh = p([2, 3]);
      const gap = p([1, 2]);
      const x1 = rng.pick([m, 2 * m]), x2 = x1 + bh + gap;
      const yh = rng.pick([m, (H - hh) / 2]);
      pieces = [R(0, 0, B, H), R(x1, yh, bh, hh, -1), R(x2, yh, bh, hh, -1)]; title = 'Retângulo com 2 vazios';
    } else if (tpl === 'Isub') {
      const B = p([8, 10, 12]), H = p([8, 10, 12]), tf = p([1, 2]), tw = p([2, 3]);
      const bcut = (B - tw) / 2;
      pieces = [R(0, 0, B, H), R(0, tf, bcut, H - 2 * tf, -1), R(B - bcut, tf, bcut, H - 2 * tf, -1)]; title = 'Perfil I (por subtração)';
    } else if (tpl === 'escada') {
      const t = p([2, 3]), w1 = p([4, 5, 6]), w2 = p([3, 4, 5]), w3 = p([2, 3, 4]), w4 = p([1, 2, 3]);
      pieces = [R(0, 0, w1, t), R(0, t, w2, t), R(0, 2 * t, w3, t), R(0, 3 * t, w4, t)]; title = 'Seção escada (4 peças)';
    } else if (tpl === 'cruz') {
      const B = p([10, 12, 14]), H = p([10, 12, 14]), tw = p([3, 4]), tf = p([3, 4]);
      const bx = (B - tw) / 2, by = (H - tf) / 2;
      pieces = [R(0, 0, B, H), R(0, 0, bx, by, -1), R(B - bx, 0, bx, by, -1), R(0, H - by, bx, by, -1), R(B - bx, H - by, bx, by, -1)];
      title = 'Seção cruz (5 peças, subtração)';
    } else if (tpl === 'Iassim') {
      const b1 = p([10, 12]), t1 = p([2, 3]), tw = p([2, 3]), hw = p([6, 8, 10]), b2 = p([6, 8]), t2 = p([2, 3]);
      const off = rng.pick([0, m, 2 * m]);
      pieces = [R(-b1 / 2, 0, b1, t1), R(-tw / 2, t1, tw, hw), R(-b2 / 2 + off, t1 + hw, b2, t2),
        R(rng.chance(0.5) ? -b1 / 2 : b1 / 2 - p([2, 3]), t1, p([2, 3]), hw / 2)];
      title = 'I assimétrico (4 peças)';
    } else if (tpl === 'dificil') {
      return RM.genSection(rng, rng.pick(['caixao', 'furo2', 'Isub', 'escada', 'cruz', 'Iassim']));
    } else {
      return RM.genSection(rng, rng.pick(['caixao', 'furo2', 'Isub', 'escada', 'cruz', 'Iassim']));
    }
    return { pieces, unit, title, sol: RM.sectionSolve(pieces) };
  };

  /* ---------- página ---------- */
  RM.initSecoes = function () {
    const $ = RM.$;
    const figBox = (svg, cap) => '<div class="figbox">' + (cap ? '<div class="figcap">' + cap + '</div>' : '') + svg + '</div>';
    const grid = document.getElementById('secGrid');
    grid.innerHTML = RM.SECTIONS.map((e, i) => '<div class="tile"><span class="pill' + (/Prova/.test(e.src) ? ' hot' : '') + '">' + e.src + '</span><h3>' + e.title + '</h3><p>' + e.desc + '</p><div class="row"><button class="btn sm pri" data-s="' + i + '">Passo a passo</button><button class="btn sm" data-t="' + i + '">Treinar</button></div></div>').join('');
    let cur = null;
    const steps = (ex) => {
      const sol = RM.sectionSolve(ex.pieces), u = ex.unit;
      const cxTxt = (p) => {
        if (p.type === 'rect') return 'x = (início) + b/2 = ' + F(p.x0) + ' + ' + F(p.b) + '/2 = ' + F(p.x0 + p.b / 2) + ' · y = (início) + h/2 = ' + F(p.y0) + ' + ' + F(p.h) + '/2 = ' + F(p.y0 + p.h / 2);
        if (p.type === 'tri') { const pr = RM.pieceProps(p); return 'a 1/3 dos catetos, contando do ângulo reto ⇒ x = ' + F(pr.xc) + ' · y = ' + F(pr.yc); }
        return 'no centro: x = ' + F(p.cx) + ' · y = ' + F(p.cy);
      };
      const list = ex.pieces.map((p, i) => { const pr = RM.pieceProps(p); return '<li><b>Peça ' + (i + 1) + '</b> (' + pr.kind + (p.sign < 0 ? ', <b>vazio → entra com área negativa</b>' : '') + '): área A = ' + pr.fA + ' = <b>' + F(pr.A) + ' ' + u + '²</b>. Centro dela: ' + cxTxt(p) + '.</li>'; }).join('');
      const ixc = ex.pieces.map((p, i) => {
        const pr = RM.pieceProps(p);
        const big = p.type === 'rect' ? ' = ' + F(p.b) + ' × ' + sci(Math.pow(p.h, 3)) + ' / 12' : '';
        const bigY = p.type === 'rect' ? ' = ' + F(p.h) + ' × ' + sci(Math.pow(p.b, 3)) + ' / 12' : '';
        return '<li>Peça ' + (i + 1) + ': Ixc = ' + pr.fIx + big + ' = <b>' + sci(pr.Ixc) + '</b> · Iyc = ' + pr.fIy + bigY + ' = <b>' + sci(pr.Iyc) + '</b>' + (p.sign < 0 ? ' (vazio: subtrai)' : '') + '</li>';
      }).join('');
      const dlist = sol.rows.map((r) => '<li>Peça ' + r.n + ': dy = ' + F(r.yc) + ' − ' + F(sol.yb) + ' = <b>' + F(r.dy) + '</b> · dx = ' + F(r.xc) + ' − ' + F(sol.xb) + ' = <b>' + F(r.dx) + '</b></li>').join('');
      return [
        { k: 'Divida a seção', h: '<p><b>Por quê?</b> Ninguém sabe de cabeça o centro de um “L” ou de um “Z”, mas todo mundo sabe o centro de um retângulo: é o meio. Então quebramos a figura em <b>peças simples</b> (retângulos, triângulos) e trabalhamos peça por peça. Furos e recortes entram como peças de <b>área negativa</b> (é como “tirar” um pedaço).</p><p class="small">Todas as medidas de x e y são contadas a partir da <b>origem de referência</b> (o ponto marcado, normalmente o canto de baixo à esquerda).</p><ul class="tight">' + list + '</ul>', fig: RM.drawSection(ex.pieces, null, { unit: u }) },
        { k: 'Centroide (x̄ e ȳ)', h: '<p><b>O que é:</b> o centroide (CG) é o ponto onde a figura ficaria “equilibrada na ponta de um lápis”. Ele é uma <b>média ponderada</b>: peças grandes puxam o CG para perto delas.</p><p class="small">Conta: para cada peça, multiplique a área pela posição (A·x e A·y). Some tudo e divida pela área total.</p>' + RM.sectionTables(sol, u).split('<div class="eq-t">2)')[0] + '<p class="small muted">Confira no desenho: o CG tem que ficar dentro da “massa” da figura, mais perto da peça maior.</p>', fig: RM.drawSection(ex.pieces, sol, { unit: u }) },
        { k: 'Inércia de cada peça', h: '<p><b>O que é inércia:</b> mede o quanto a seção resiste a dobrar. Material <b>longe</b> do eixo ajuda muito mais (por isso a régua deitada dobra fácil e em pé quase não dobra).</p><p>Primeiro, cada peça sozinha, em torno do <b>próprio centro</b> (fórmula da tabela). Para o retângulo: <b>Ixc = b·h³/12</b>, onde quem vai ao cubo é a medida <b>na direção y (altura)</b>. Para Iyc, inverte: <b>h·b³/12</b>, e quem vai ao cubo é a largura.</p><ul class="tight">' + ixc + '</ul>' + RM.tablesHTML(), fig: RM.drawSection(ex.pieces, sol, { unit: u }) },
        { k: 'Eixos paralelos (Steiner)', h: '<p><b>Por quê?</b> A inércia de cada peça foi calculada em torno do centro <b>dela</b>, mas a pergunta é em torno do CG da seção <b>inteira</b>. Para “mudar de eixo”, soma-se <b>A·d²</b>, onde d é a distância entre o centro da peça e o CG geral. Peça longe do CG ⇒ d grande ⇒ contribui muito.</p><div class="eq">Ix = ΣIxc + ΣA·dy² &nbsp;·&nbsp; Iy = ΣIyc + ΣA·dx²</div><p class="small">As distâncias (centro da peça − CG):</p><ul class="tight small">' + dlist + '</ul>' + '<div class="eq-t">2)' + RM.sectionTables(sol, u).split('<div class="eq-t">2)')[1], fig: RM.drawSection(ex.pieces, sol, { unit: u }) },
        { k: 'Resultado', h: '<div class="note ok"><b>x̄ = ' + F(sol.xb) + ' ' + u + '</b> · <b>ȳ = ' + F(sol.yb) + ' ' + u + '</b><br><b>Ix = ' + sci(sol.Ix) + ' ' + u + '⁴</b> · <b>Iy = ' + sci(sol.Iy) + ' ' + u + '⁴</b>' + (u === 'mm' ? '<br><span class="small">Em cm⁴: divida por 10⁴ (1 cm⁴ = 10⁴ mm⁴) ⇒ Ix = ' + sci(sol.Ix / 1e4) + ' cm⁴ · Iy = ' + sci(sol.Iy / 1e4) + ' cm⁴</span>' : '') + '</div><ul class="tight small"><li>Erro comum: esquecer o sinal negativo dos vazios.</li><li>Erro comum: usar d medido da origem em vez de medido do CG.</li><li>Erro comum: trocar b e h no b·h³/12.</li><li>Confira: a maior inércia é na direção em que a seção é mais “espalhada”.</li></ul>', fig: RM.drawSection(ex.pieces, sol, { unit: u }) }
      ];
    };
    const lab = document.getElementById('secLab');
    let st = [], si = 0;
    const show = () => {
      const s = st[si];
      lab.querySelector('.k').textContent = 'Passo ' + (si + 1) + ' de ' + st.length + ' · ' + s.k;
      lab.querySelector('.sbody').innerHTML = s.h;
      lab.querySelector('.sfig').innerHTML = figBox(s.fig);
      lab.querySelector('.dots').innerHTML = st.map((x, j) => '<span class="' + (j === si ? 'on' : '') + '"></span>').join('');
      Array.from(lab.querySelector('.dots').children).forEach((d, j) => { d.onclick = () => { si = j; show(); }; });
    };
    const load = (ex) => { cur = ex; st = steps(ex); si = 0; $('#secSrc').textContent = ex.src; $('#secTitle').textContent = ex.title; show(); };
    $('#secPrev').onclick = () => { if (si > 0) { si--; show(); } };
    $('#secNext').onclick = () => { if (si < st.length - 1) { si++; show(); } };
    $('#secRnd').onclick = () => { const g = RM.genSection(RM.rng(RM.newSeed()), $('#secTpl').value || undefined); load({ src: 'Seção aleatória', title: g.title, unit: g.unit, pieces: g.pieces }); };
    RM.$$('[data-s]', grid).forEach((b) => { b.onclick = () => { load(RM.SECTIONS[+b.dataset.s]); document.getElementById('lab').scrollIntoView({ behavior: 'smooth' }); }; });
    load(RM.SECTIONS[0]);

    // treino
    const tr = document.getElementById('secTrain');
    let tf = [];
    const trLoad = (ex) => {
      const sol = RM.sectionSolve(ex.pieces), u = ex.unit;
      tf = [{ lab: 'x̄ (' + u + ')', v: sol.xb }, { lab: 'ȳ (' + u + ')', v: sol.yb }, { lab: 'Ix (' + u + '⁴)', v: sol.Ix }, { lab: 'Iy (' + u + '⁴)', v: sol.Iy }];
      tr.innerHTML = '<div class="lab textwide"><div>' + figBox(RM.drawSection(ex.pieces, null, { unit: u }), ex.src + ' · ' + ex.title) + '</div><div><p class="small muted">Calcule em relação aos eixos baricêntricos. Pode digitar do jeito que quiser: 62952101 · 62.952.101,33 · 6,295e7 · 6,295x10^7.</p>' + RM.tablesHTML() + '<div class="qgrid" style="margin-top:8px">' +
        tf.map((f, i) => '<div class="qf"><label>' + f.lab + '</label><input type="text" data-i="' + i + '" autocomplete="off"><div class="fb" id="sfb' + i + '"></div></div>').join('') +
        '</div><div class="row" style="margin-top:10px"><button class="btn pri" id="sChk">Corrigir</button><button class="btn" id="sShow">Ver respostas</button><button class="btn" id="sRnd">🎲 Nova seção</button></div><div id="sMsg"></div></div></div><div id="sAfter"></div>';
      const chk = (rev) => {
        let ok = 0;
        tf.forEach((f, i) => {
          const el = $('input[data-i="' + i + '"]', tr), fb = $('#sfb' + i, tr);
          if (rev) { el.value = Math.abs(f.v) >= 1e4 ? f.v.toExponential(3).replace('.', ',') : RM.num(f.v); return; }
          const v = RM.parse(el.value);
          const good = !isNaN(v) && Math.abs(v - f.v) <= Math.max(0.015 * Math.abs(f.v), 0.06);
          if (good) ok++;
          el.className = isNaN(v) ? '' : good ? 'ok' : 'bad';
          fb.className = 'fb ' + (good ? 'ok' : 'bad'); fb.textContent = isNaN(v) ? 'em branco' : good ? '✓' : '✗';
        });
        $('#sMsg', tr).innerHTML = rev ? '' : '<div class="note ' + (ok === tf.length ? 'ok' : 'warn') + '"><b>' + ok + ' de ' + tf.length + '</b> corretos</div>';
        $('#sAfter', tr).innerHTML = '<div style="margin-top:12px">' + RM.sectionTables(sol, u) + '</div>';
      };
      $('#sChk', tr).onclick = () => chk(false);
      $('#sShow', tr).onclick = () => chk(true);
      $('#sRnd', tr).onclick = () => { const g = RM.genSection(RM.rng(RM.newSeed())); trLoad({ src: 'Seção aleatória', title: g.title, unit: g.unit, pieces: g.pieces }); };
    };
    RM.$$('[data-t]', grid).forEach((b) => { b.onclick = () => { trLoad(RM.SECTIONS[+b.dataset.t]); document.getElementById('treino').scrollIntoView({ behavior: 'smooth' }); }; });
    trLoad(RM.SECTIONS[1]);

    // calculadora
    const calc = document.getElementById('secCalc');
    let rows = [{ type: 'rect', x0: 0, y0: 0, b: 20, h: 80, sign: 1 }, { type: 'rect', x0: 20, y0: 0, b: 140, h: 20, sign: 1 }];
    const draw = () => {
      let h = '<div class="scroll-x"><table class="tbl"><tr><th>#</th><th>Tipo</th><th>x₀</th><th>y₀</th><th>b</th><th>h</th><th>Ângulo reto</th><th>Cheio/vazio</th><th></th></tr>';
      rows.forEach((r, i) => {
        h += '<tr><td>' + (i + 1) + '</td><td><select data-r="' + i + '" data-f="type"><option value="rect"' + (r.type === 'rect' ? ' selected' : '') + '>retângulo</option><option value="tri"' + (r.type === 'tri' ? ' selected' : '') + '>triângulo</option></select></td>' +
          ['x0', 'y0', 'b', 'h'].map((f) => '<td><input type="number" step="any" style="width:70px" data-r="' + i + '" data-f="' + f + '" value="' + r[f] + '"></td>').join('') +
          '<td><select data-r="' + i + '" data-f="corner"' + (r.type !== 'tri' ? ' disabled' : '') + '>' + [['bl', 'emb. esq.'], ['br', 'emb. dir.'], ['tl', 'cima esq.'], ['tr', 'cima dir.']].map((c) => '<option value="' + c[0] + '"' + (r.corner === c[0] ? ' selected' : '') + '>' + c[1] + '</option>').join('') + '</select></td>' +
          '<td><select data-r="' + i + '" data-f="sign"><option value="1"' + (r.sign > 0 ? ' selected' : '') + '>cheio (+)</option><option value="-1"' + (r.sign < 0 ? ' selected' : '') + '>vazio (−)</option></select></td><td><button class="btn sm" data-del="' + i + '">✕</button></td></tr>';
      });
      h += '</table></div><div class="row" style="margin:8px 0"><button class="btn sm" id="cAdd">+ Peça</button><span class="small muted">x₀, y₀ = canto inferior esquerdo da peça (retângulo ou triângulo), em relação à sua origem.</span></div>';
      let res = '';
      try {
        if (!rows.length) throw new Error('sem peças');
        const sol = RM.sectionSolve(rows);
        if (!(Math.abs(sol.A) > 1e-9)) throw new Error('área zero');
        res = '<div class="lab textwide"><div>' + figBox(RM.drawSection(rows, sol, { unit: 'u' })) + '</div><div>' + RM.sectionTables(sol, 'u') + '</div></div>';
      } catch (e) { res = '<p class="note warn">Preencha as peças com dimensões positivas.</p>'; }
      calc.innerHTML = h + res;
      RM.$$('[data-f]', calc).forEach((el) => {
        el.onchange = () => {
          const r = rows[+el.dataset.r], f = el.dataset.f;
          if (f === 'type' || f === 'corner') r[f] = el.value; else r[f] = Number(el.value);
          if (r.type === 'tri' && !r.corner) r.corner = 'bl';
          draw();
        };
      });
      RM.$$('[data-del]', calc).forEach((b) => { b.onclick = () => { rows.splice(+b.dataset.del, 1); draw(); }; });
      $('#cAdd', calc).onclick = () => { rows.push({ type: 'rect', x0: 0, y0: 0, b: 10, h: 10, sign: 1 }); draw(); };
    };
    draw();
  };
})(typeof window !== 'undefined' ? window : globalThis);
