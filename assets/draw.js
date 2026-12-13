/* Desenho em SVG: estrutura, cargas, reações, cotas e diagramas N, V, M. */
(function (G) {
  const RM = G.RM;
  const f2 = (v) => RM.fmt(v);
  const esc = (s) => String(s);

  function arrow(x1, y1, x2, y2, cls, head) {
    head = head || 7;
    const a = Math.atan2(y2 - y1, x2 - x1);
    const hx1 = x2 - head * Math.cos(a - 0.4), hy1 = y2 - head * Math.sin(a - 0.4);
    const hx2 = x2 - head * Math.cos(a + 0.4), hy2 = y2 - head * Math.sin(a + 0.4);
    return '<line class="' + cls + '" x1="' + x1.toFixed(1) + '" y1="' + y1.toFixed(1) + '" x2="' + x2.toFixed(1) + '" y2="' + y2.toFixed(1) + '"/>' +
      '<polygon class="' + cls + ' fill" points="' + x2.toFixed(1) + ',' + y2.toFixed(1) + ' ' + hx1.toFixed(1) + ',' + hy1.toFixed(1) + ' ' + hx2.toFixed(1) + ',' + hy2.toFixed(1) + '"/>';
  }
  function text(x, y, t, cls, anchor, rot) {
    const tr = rot ? ' transform="rotate(' + rot + ' ' + x.toFixed(1) + ' ' + y.toFixed(1) + ')"' : '';
    return '<text class="' + (cls || 'lbl') + '" x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" text-anchor="' + (anchor || 'middle') + '"' + tr + '>' + esc(t) + '</text>';
  }

  function supportSide(model, sp) {
    if (sp.side) return sp.side;
    if (sp.type === 'roller' && sp.dir === 'x') {
      const xs = model.nodes.map((n) => n.x);
      return model.nodes[sp.n].x >= Math.max.apply(null, xs) - 1e-9 ? 'right' : 'left';
    }
    if (sp.type === 'fixed') return 'left';
    return 'down';
  }
  const SIDE = { down: [0, 1], up: [0, -1], left: [-1, 0], right: [1, 0] };

  function drawSupport(px, py, sp, side) {
    const d = SIDE[side], p = [-d[1], d[0]];
    let s = '';
    if (sp.type === 'fixed') {
      const a = [px + p[0] * 16, py + p[1] * 16], b = [px - p[0] * 16, py - p[1] * 16];
      s += '<line class="st-sup thick" x1="' + a[0] + '" y1="' + a[1] + '" x2="' + b[0] + '" y2="' + b[1] + '"/>';
      for (let i = -14; i <= 14; i += 7) {
        const q = [px + p[0] * i, py + p[1] * i];
        s += '<line class="st-sup" x1="' + q[0] + '" y1="' + q[1] + '" x2="' + (q[0] + d[0] * 8 - p[0] * 6) + '" y2="' + (q[1] + d[1] * 8 - p[1] * 6) + '"/>';
      }
      return s;
    }
    const h = 13, w = 9;
    const b1 = [px + d[0] * h + p[0] * w, py + d[1] * h + p[1] * w], b2 = [px + d[0] * h - p[0] * w, py + d[1] * h - p[1] * w];
    s += '<polygon class="st-sup bg" points="' + px + ',' + py + ' ' + b1[0] + ',' + b1[1] + ' ' + b2[0] + ',' + b2[1] + '"/>';
    if (sp.type === 'pin') {
      const c1 = [px + d[0] * h + p[0] * 13, py + d[1] * h + p[1] * 13], c2 = [px + d[0] * h - p[0] * 13, py + d[1] * h - p[1] * 13];
      s += '<line class="st-sup" x1="' + c1[0] + '" y1="' + c1[1] + '" x2="' + c2[0] + '" y2="' + c2[1] + '"/>';
      for (let i = -11; i <= 11; i += 5.5) {
        const q = [px + d[0] * h + p[0] * i, py + d[1] * h + p[1] * i];
        s += '<line class="st-sup" x1="' + q[0] + '" y1="' + q[1] + '" x2="' + (q[0] + d[0] * 5 - p[0] * 4) + '" y2="' + (q[1] + d[1] * 5 - p[1] * 4) + '"/>';
      }
    } else {
      const c1 = [px + d[0] * (h + 5) + p[0] * 13, py + d[1] * (h + 5) + p[1] * 13], c2 = [px + d[0] * (h + 5) - p[0] * 13, py + d[1] * (h + 5) - p[1] * 13];
      const e1 = [px + d[0] * h + p[0] * 11, py + d[1] * h + p[1] * 11], e2 = [px + d[0] * h - p[0] * 11, py + d[1] * h - p[1] * 11];
      s += '<line class="st-sup" x1="' + e1[0] + '" y1="' + e1[1] + '" x2="' + e2[0] + '" y2="' + e2[1] + '"/>';
      s += '<line class="st-sup" x1="' + c1[0] + '" y1="' + c1[1] + '" x2="' + c2[0] + '" y2="' + c2[1] + '"/>';
    }
    return s;
  }

  /* opt: {width, loads, reactions, diagram:{kind,data}, truss:{N, wrong:Set}, dims, names, title, hideValues} */
  RM.draw = function (model, opt) {
    opt = opt || {};
    let W = opt.width || 640;
    if (typeof window !== 'undefined' && window.innerWidth && window.innerWidth < 600) W = Math.min(W, 430);
    const xs = model.nodes.map((n) => n.x), ys = model.nodes.map((n) => n.y);
    const xmin = Math.min.apply(null, xs), xmax = Math.max.apply(null, xs);
    const ymin = Math.min.apply(null, ys), ymax = Math.max.apply(null, ys);
    const Ww = Math.max(xmax - xmin, 1e-6), Hw = ymax - ymin;
    const hasDiag = !!opt.diagram;
    const upSup = (model.supports || []).some((sp) => supportSide(model, sp) === 'up');
    const padL = 78, padR = opt.dims === false ? 78 : 96, padT = 62 + (hasDiag ? 10 : 0) + (upSup && opt.reactions ? 48 : 0), padB = opt.dims === false ? 78 : 104;
    const maxH = opt.maxH || (model.type === 'frame' ? 400 : 330);
    let s = (W - padL - padR) / Ww;
    if (Hw > 1e-9) s = Math.min(s, maxH / Hw);
    const usedW = Ww * s;
    const offX = padL + (W - padL - padR - usedW) / 2;
    const X = (x) => offX + (x - xmin) * s;
    const Y = (y) => padT + (ymax - y) * s;
    const H = Math.round(padT + Hw * s + padB);
    let svg = '';
    const out = [];

    // ---- diagrama (atrás da estrutura)
    if (hasDiag) {
      const kind = opt.diagram.kind, data = opt.diagram.data;
      let maxAbs = 0;
      data.forEach((d) => d[kind].forEach((p) => { maxAbs = Math.max(maxAbs, Math.abs(p.v)); }));
      const kD = maxAbs > 1e-9 ? (opt.diagram.px || 44) / maxAbs : 0;
      const placed = [];
      data.forEach((d, k) => {
        const m = model.members[k], a = model.nodes[m.i], b = model.nodes[m.j];
        const L = Math.hypot(b.x - a.x, b.y - a.y), c = (b.x - a.x) / L, sn = (b.y - a.y) / L;
        const ny = [-sn, -c]; // normal local +y em coordenadas de tela
        const sg = kind === 'M' ? -1 : 1;
        const P = (sv, v) => {
          const x = X(a.x + c * sv), y = Y(a.y + sn * sv);
          return [x + ny[0] * v * kD * sg, y + ny[1] * v * kD * sg];
        };
        const pts = d[kind];
        let poly = X(a.x).toFixed(1) + ',' + Y(a.y).toFixed(1) + ' ';
        let line = '';
        pts.forEach((p, i) => { const q = P(p.s, p.v); poly += q[0].toFixed(1) + ',' + q[1].toFixed(1) + ' '; line += (i ? 'L' : 'M') + q[0].toFixed(1) + ' ' + q[1].toFixed(1) + ' '; });
        poly += X(b.x).toFixed(1) + ',' + Y(b.y).toFixed(1);
        const pos = pts.reduce((acc, p) => acc + p.v, 0) >= 0;
        const cls = kind === 'M' ? 'dg-m' : (pos ? 'dg-pos' : 'dg-neg');
        svg += '<polygon class="dg-fill ' + cls + '" points="' + poly + '"/>';
        // hachuras perpendiculares
        const nH = Math.max(2, Math.round(L * s / 14));
        for (let i = 1; i < nH; i++) {
          const sv = (L * i) / nH;
          let v = 0;
          for (let j = 1; j < pts.length; j++) if (pts[j].s >= sv - 1e-9) { const p0 = pts[j - 1], p1 = pts[j]; v = p0.v + (p1.v - p0.v) * ((sv - p0.s) / ((p1.s - p0.s) || 1)); break; }
          const q0 = P(sv, 0), q1 = P(sv, v);
          if (Math.abs(v) * kD > 2) svg += '<line class="dg-hatch ' + cls + '" x1="' + q0[0].toFixed(1) + '" y1="' + q0[1].toFixed(1) + '" x2="' + q1[0].toFixed(1) + '" y2="' + q1[1].toFixed(1) + '"/>';
        }
        svg += '<path class="dg-line ' + cls + '" d="' + line + '"/>';
        // fechamento nas pontas
        const qa = P(pts[0].s, pts[0].v), qb = P(pts[pts.length - 1].s, pts[pts.length - 1].v);
        svg += '<line class="dg-line ' + cls + '" x1="' + X(a.x).toFixed(1) + '" y1="' + Y(a.y).toFixed(1) + '" x2="' + qa[0].toFixed(1) + '" y2="' + qa[1].toFixed(1) + '"/>';
        svg += '<line class="dg-line ' + cls + '" x1="' + X(b.x).toFixed(1) + '" y1="' + Y(b.y).toFixed(1) + '" x2="' + qb[0].toFixed(1) + '" y2="' + qb[1].toFixed(1) + '"/>';
        if (!opt.hideValues) {
          (d.lab[kind] || []).forEach((lb) => {
            if (Math.abs(lb.v) < 0.005) return;
            const q = P(lb.s, lb.v);
            const dir = Math.sign(lb.v * sg) || 1;
            let tx = q[0] + ny[0] * dir * 11, ty = q[1] + ny[1] * dir * 11 + 4;
            // empurra o rótulo para dentro do membro perto das pontas
            const along = [c, -sn];
            if (lb.s < 1e-9) { tx += along[0] * 14; ty += along[1] * 14; }
            else if (lb.s > L - 1e-9) { tx -= along[0] * 14; ty -= along[1] * 14; }
            const t = kind === 'M' ? f2(Math.abs(lb.v)) : f2(lb.v);
            if (placed.some((p) => Math.abs(p.x - tx) < 26 && Math.abs(p.y - ty) < 11 && p.t === t)) return;
            let guard = 0;
            while (placed.some((p) => Math.abs(p.x - tx) < 30 && Math.abs(p.y - ty) < 11) && guard++ < 6) { ty += (ny[1] * dir >= 0 ? 12 : -12); tx += Math.abs(ny[0]) > 0.5 ? ny[0] * dir * 6 : 0; }
            placed.push({ x: tx, y: ty, t });
            out.push(text(tx, ty, t, 'dg-lbl' + (lb.ext ? ' ext' : '') + (lb.wrong ? ' wrong' : ''), Math.abs(ny[0]) > 0.5 ? (ny[0] * dir > 0 ? 'start' : 'end') : 'middle'));
          });
        }
      });
    }

    // ---- barras
    model.members.forEach((m, k) => {
      const a = model.nodes[m.i], b = model.nodes[m.j];
      let cls = 'st-member' + (model.type === 'truss' ? ' truss' : '');
      if (opt.highlight && opt.highlight.has(k)) cls += ' hl';
      if (opt.signs && opt.signs[k]) cls += ' sg sg-' + opt.signs[k];
      svg += '<line class="' + cls + '" x1="' + X(a.x).toFixed(1) + '" y1="' + Y(a.y).toFixed(1) + '" x2="' + X(b.x).toFixed(1) + '" y2="' + Y(b.y).toFixed(1) + '"/>';
    });

    // ---- deformada (exagerada) e marcas de sinal
    if (opt.deform) {
      const u = opt.deform, amp = opt.deformPx || 26;
      const DX = (i) => X(model.nodes[i].x) + u[i][0] * amp, DY = (i) => Y(model.nodes[i].y) - u[i][1] * amp;
      model.members.forEach((m, k) => {
        const sg = opt.deformSigns ? opt.deformSigns[k] : '';
        svg += '<line class="st-def' + (sg ? ' sg-' + sg : '') + '" x1="' + DX(m.i).toFixed(1) + '" y1="' + DY(m.i).toFixed(1) + '" x2="' + DX(m.j).toFixed(1) + '" y2="' + DY(m.j).toFixed(1) + '"/>';
      });
      model.nodes.forEach((n, i) => { svg += '<circle class="st-defn" cx="' + DX(i).toFixed(1) + '" cy="' + DY(i).toFixed(1) + '" r="2.6"/>'; });
    }
    if (opt.signs) {
      model.members.forEach((m, k) => {
        const sg = opt.signs[k], mk2 = opt.signMark ? opt.signMark[k] : '';
        if (!sg && !mk2) return;
        const a = model.nodes[m.i], b = model.nodes[m.j];
        const mx = (X(a.x) + X(b.x)) / 2, my = (Y(a.y) + Y(b.y)) / 2;
        const t = sg === 't' ? '+' : sg === 'c' ? '−' : sg === 'z' ? '0' : '?';
        out.push('<g class="sg-badge' + (sg ? ' sg-' + sg : '') + (mk2 ? ' ' + mk2 : '') + '"><circle cx="' + mx.toFixed(1) + '" cy="' + my.toFixed(1) + '" r="11"/>' +
          '<text x="' + mx.toFixed(1) + '" y="' + (my + 5).toFixed(1) + '" text-anchor="middle">' + t + '</text></g>');
      });
    }

    // ---- esforços na treliça
    if (opt.truss) {
      model.members.forEach((m, k) => {
        const a = model.nodes[m.i], b = model.nodes[m.j];
        const v = opt.truss.N[k];
        if (v === null || v === undefined || isNaN(v)) return;
        const mx = (X(a.x) + X(b.x)) / 2, my = (Y(a.y) + Y(b.y)) / 2;
        let ang = Math.atan2(Y(b.y) - Y(a.y), X(b.x) - X(a.x)) * 180 / Math.PI;
        if (ang > 90) ang -= 180; if (ang < -90) ang += 180;
        const cls = Math.abs(v) < 0.005 ? 'zero' : v > 0 ? 'ten' : 'com';
        const t = f2(v);
        const wdt = t.length * 7 + 8;
        out.push('<g transform="translate(' + mx.toFixed(1) + ' ' + my.toFixed(1) + ') rotate(' + ang.toFixed(1) + ')">' +
          '<rect class="tf-bg ' + cls + (opt.truss.mark && opt.truss.mark.has(k) ? ' marked' : '') + '" x="' + (-wdt / 2) + '" y="-9" width="' + wdt + '" height="17" rx="4"/>' +
          '<text class="tf-lbl ' + cls + '" x="0" y="4" text-anchor="middle">' + t + '</text>' +
          (opt.truss.names ? '<text class="tf-name" x="0" y="-13" text-anchor="middle">' + RM.memberName(model, k) + '</text>' : '') + '</g>');
      });
    }

    // ---- apoios
    (model.supports || []).forEach((sp) => {
      const n = model.nodes[sp.n];
      svg += drawSupport(X(n.x), Y(n.y), sp, supportSide(model, sp));
    });

    // ---- nós e rótulas
    const hingeSet = new Set(model.hinges || []);
    model.nodes.forEach((n, i) => {
      if (model.type === 'truss' || hingeSet.has(i)) svg += '<circle class="st-node" cx="' + X(n.x).toFixed(1) + '" cy="' + Y(n.y).toFixed(1) + '" r="' + (hingeSet.has(i) ? 4.5 : 3.6) + '"/>';
    });

    // ---- cargas
    if (opt.loads !== false) {
      (model.members || []).forEach((m) => {
        if (!m.w || (!m.w.x && !m.w.y)) return;
        const a = model.nodes[m.i], b = model.nodes[m.j];
        const x1 = X(a.x), y1 = Y(a.y), x2 = X(b.x), y2 = Y(b.y);
        const len = Math.hypot(x2 - x1, y2 - y1);
        const nA = Math.max(2, Math.round(len / 15));
        if (m.w.y) {
          const dn = m.w.y < 0; // para baixo: setas acima da barra
          const off = 26;
          const ty = dn ? -off : off;
          let tl = '';
          for (let i = 0; i <= nA; i++) {
            const t = i / nA, x = x1 + (x2 - x1) * t, y = y1 + (y2 - y1) * t;
            out.push(arrow(x, y + ty, x, y + (dn ? -3 : 3), 'ld-dist', 5));
            tl += (i ? 'L' : 'M') + x.toFixed(1) + ' ' + (y + ty).toFixed(1) + ' ';
          }
          out.push('<path class="ld-dist" d="' + tl + '"/>');
          out.push(text((x1 + x2) / 2, (y1 + y2) / 2 + ty + (dn ? -6 : 16), f2(Math.abs(m.w.y)) + ' kN/m', 'ld-lbl'));
        }
        if (m.w.x) {
          const rt = m.w.x > 0; // para a direita: setas à esquerda da barra
          const off = 26, tx = rt ? -off : off;
          let tl = '';
          for (let i = 0; i <= nA; i++) {
            const t = i / nA, x = x1 + (x2 - x1) * t, y = y1 + (y2 - y1) * t;
            out.push(arrow(x + tx, y, x + (rt ? -3 : 3), y, 'ld-dist', 5));
            tl += (i ? 'L' : 'M') + (x + tx).toFixed(1) + ' ' + y.toFixed(1) + ' ';
          }
          out.push('<path class="ld-dist" d="' + tl + '"/>');
          const lx = (x1 + x2) / 2 + tx + (rt ? -8 : 8), ly = (y1 + y2) / 2;
          out.push(text(lx, ly, f2(Math.abs(m.w.x)) + ' kN/m', 'ld-lbl', 'middle', -90));
        }
      });
      (model.loads || []).forEach((l) => {
        const n = model.nodes[l.n], px = X(n.x), py = Y(n.y);
        if (l.Fy) {
          const dn = l.Fy < 0;
          const y0 = dn ? py - 46 : py + 46, y1 = dn ? py - 4 : py + 4;
          out.push(arrow(px, y0, px, y1, 'ld-pt', 8));
          out.push(text(px + 5, dn ? y0 - 6 : y0 + 15, f2(Math.abs(l.Fy)) + ' kN', 'ld-lbl', 'middle'));
        }
        if (l.Fx) {
          const rt = l.Fx > 0;
          const x0 = rt ? px - 50 : px + 50, x1 = rt ? px - 4 : px + 4;
          out.push(arrow(x0, py, x1, py, 'ld-pt', 8));
          out.push(text((x0 + x1) / 2, py - 7, f2(Math.abs(l.Fx)) + ' kN', 'ld-lbl', 'middle'));
        }
      });
    }

    // ---- reações
    if (opt.reactions) {
      opt.reactions.forEach((r) => {
        const sp = model.supports.find((q) => q.n === r.n) || { type: 'pin' };
        const side = supportSide(model, sp);
        const n = model.nodes[r.n], px = X(n.x), py = Y(n.y);
        const cls = 'rx' + (r.wrong ? ' wrong' : '');
        if (Math.abs(r.Ry) > 0.004) {
          let ax = px, ay0, ay1;
          if (side === 'down') { ay0 = py + 32; ay1 = py + 70; }
          else if (side === 'up') { ay0 = py - 70; ay1 = py - 32; }
          else { ax = px + (side === 'left' ? -30 : 30); ay0 = py + 22; ay1 = py + 60; }
          const up = r.Ry > 0;
          out.push(arrow(ax, up ? ay1 : ay0, ax, up ? ay0 : ay1, cls, 8));
          out.push(text(ax + 6, (ay0 + ay1) / 2 + 4, f2(Math.abs(r.Ry)) + ' kN', 'rx-lbl' + (r.wrong ? ' wrong' : ''), 'start'));
        }
        if (Math.abs(r.Rx) > 0.004) {
          let ay, ax0, ax1;
          if (side === 'down') { ay = py + 26; ax0 = px - 66; ax1 = px - 22; }
          else if (side === 'up') { ay = py - 26; ax0 = px + 22; ax1 = px + 66; }
          else if (side === 'left') { ay = py - 14; ax0 = px - 70; ax1 = px - 26; }
          else { ay = py - 14; ax0 = px + 26; ax1 = px + 70; }
          const rt = r.Rx > 0;
          out.push(arrow(rt ? ax0 : ax1, ay, rt ? ax1 : ax0, ay, cls, 8));
          out.push(text((ax0 + ax1) / 2, ay - 6, f2(Math.abs(r.Rx)) + ' kN', 'rx-lbl' + (r.wrong ? ' wrong' : ''), 'middle'));
        }
        if (Math.abs(r.M || 0) > 0.004) {
          const cx = px + (side === 'left' ? -34 : 34), cy = py - 30;
          out.push('<path class="' + cls + '" d="M ' + (cx - 12) + ' ' + (cy + 8) + ' A 14 14 0 1 1 ' + (cx + 12) + ' ' + (cy + 8) + '"/>');
          out.push(text(cx, cy - 20, f2(Math.abs(r.M)) + ' kN·m ' + (r.M > 0 ? '↺' : '↻'), 'rx-lbl' + (r.wrong ? ' wrong' : '')));
        }
      });
    }

    // ---- nomes dos nós
    if (opt.names !== false) {
      const cx = xs.reduce((a, b) => a + b, 0) / xs.length, cy = ys.reduce((a, b) => a + b, 0) / ys.length;
      model.nodes.forEach((n) => {
        let dx = n.x - cx, dy = n.y - cy;
        const L = Math.hypot(dx, dy);
        if (L < 1e-9) { dx = -1; dy = 1; } else { dx /= L; dy /= L; }
        if (model.type !== 'truss') { dx = -0.7; dy = 0.7; }
        const tx = X(n.x) + dx * 13 - 2, ty = Y(n.y) - dy * 13 + 4;
        out.push(text(tx, ty, n.name, 'nd-lbl'));
      });
    }

    // ---- cotas
    if (opt.dims !== false) {
      const ux = Array.from(new Set(xs.map((v) => Math.round(v * 1000) / 1000))).sort((a, b) => a - b);
      const uy = Array.from(new Set(ys.map((v) => Math.round(v * 1000) / 1000))).sort((a, b) => a - b);
      const by = Y(ymin) + (opt.reactions ? 84 : 52);
      if (ux.length > 1) {
        ux.forEach((x) => { out.push('<line class="dim" x1="' + X(x) + '" y1="' + (by - 6) + '" x2="' + X(x) + '" y2="' + (by + 6) + '"/>'); });
        out.push('<line class="dim" x1="' + X(ux[0]) + '" y1="' + by + '" x2="' + X(ux[ux.length - 1]) + '" y2="' + by + '"/>');
        for (let i = 1; i < ux.length; i++) out.push(text((X(ux[i - 1]) + X(ux[i])) / 2, by - 4, f2(ux[i] - ux[i - 1]) + ' m', 'dim-lbl'));
      }
      const rx = X(xmax) + 60;
      if (uy.length > 1) {
        uy.forEach((y) => { out.push('<line class="dim" x1="' + (rx - 6) + '" y1="' + Y(y) + '" x2="' + (rx + 6) + '" y2="' + Y(y) + '"/>'); });
        out.push('<line class="dim" x1="' + rx + '" y1="' + Y(uy[0]) + '" x2="' + rx + '" y2="' + Y(uy[uy.length - 1]) + '"/>');
        for (let i = 1; i < uy.length; i++) { const my = (Y(uy[i - 1]) + Y(uy[i])) / 2; out.push(text(rx + 5, my + 4, f2(uy[i] - uy[i - 1]) + ' m', 'dim-lbl', 'start')); }
      }
    }

    if (opt.pick) {
      model.members.forEach((m, k) => {
        const a = model.nodes[m.i], b = model.nodes[m.j];
        out.push('<line class="st-hit" data-k="' + k + '" x1="' + X(a.x).toFixed(1) + '" y1="' + Y(a.y).toFixed(1) + '" x2="' + X(b.x).toFixed(1) + '" y2="' + Y(b.y).toFixed(1) + '"><title>' + RM.memberName(model, k) + '</title></line>');
      });
    }

    const title = opt.title ? '<text class="fig-title" x="12" y="22" text-anchor="start">' + esc(opt.title) + '</text>' : '';
    return '<svg class="fig" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(opt.title || 'Estrutura') + '">' + title + svg + out.join('') + '</svg>';
  };

  /* ---------- elemento de tensões ---------- */
  RM.drawElement = function (st, opt) {
    opt = opt || {};
    const W = 370, H = 300, cx = 170, cy = 150, h = 58;
    let s = '<svg class="fig" viewBox="0 0 ' + W + ' ' + H + '">';
    const rot = opt.angle || 0;
    s += '<g transform="rotate(' + (-rot) + ' ' + cx + ' ' + cy + ')">';
    s += '<rect class="el-sq" x="' + (cx - h) + '" y="' + (cy - h) + '" width="' + (2 * h) + '" height="' + (2 * h) + '"/>';
    const sx = st.sx, sy = st.sy, txy = st.txy, tyx = st.tyx === undefined ? st.txy : st.tyx;
    const n = (v) => f2(v);
    // σx (faces direita/esquerda)
    if (Math.abs(sx) > 1e-9) {
      const out = sx > 0;
      s += arrow(out ? cx + h + 4 : cx + h + 44, cy, out ? cx + h + 44 : cx + h + 6, cy, 'el-s', 8);
      s += arrow(out ? cx - h - 4 : cx - h - 44, cy, out ? cx - h - 44 : cx - h - 6, cy, 'el-s', 8);
      s += text(cx + h + 46, cy - 8, 'σx = ' + n(sx), 'el-lbl', 'start');
    }
    if (Math.abs(sy) > 1e-9) {
      const out = sy > 0;
      s += arrow(cx, out ? cy - h - 4 : cy - h - 44, cx, out ? cy - h - 44 : cy - h - 6, 'el-s', 8);
      s += arrow(cx, out ? cy + h + 4 : cy + h + 44, cx, out ? cy + h + 44 : cy + h + 6, 'el-s', 8);
      s += text(cx + 8, cy - h - 34, 'σy = ' + n(sy), 'el-lbl', 'start');
    }
    if (Math.abs(txy) > 1e-9) { // na face +x, τxy positivo aponta para +y
      const up = txy > 0;
      s += arrow(cx + h + 9, up ? cy + 36 : cy - 36, cx + h + 9, up ? cy - 36 : cy + 36, 'el-t', 7);
      s += arrow(cx - h - 9, up ? cy - 36 : cy + 36, cx - h - 9, up ? cy + 36 : cy - 36, 'el-t', 7);
      s += text(cx + h + 14, cy + 40, 'τxy = ' + n(txy), 'el-lbl t', 'start');
    }
    if (Math.abs(tyx) > 1e-9) { // na face +y, τyx positivo aponta para +x
      const rt = tyx > 0;
      s += arrow(rt ? cx - 36 : cx + 36, cy - h - 9, rt ? cx + 36 : cx - 36, cy - h - 9, 'el-t' + (st.wrongT ? ' wrong' : ''), 7);
      s += arrow(rt ? cx + 36 : cx - 36, cy + h + 9, rt ? cx - 36 : cx + 36, cy + h + 9, 'el-t' + (st.wrongT ? ' wrong' : ''), 7);
      s += text(cx - 40, cy + h + 30, 'τyx = ' + n(tyx), 'el-lbl t' + (st.wrongT ? ' wrong' : ''), 'end');
    }
    s += '</g>';
    if (rot) s += text(12, 20, 'girado ' + RM.fmt(rot, 1) + '°', 'el-lbl', 'start');
    s += '</svg>';
    return s;
  };

  /* ---------- círculo de Mohr ---------- */
  RM.drawMohr = function (sx, sy, txy, opt) {
    opt = opt || {};
    const r = RM.stress(sx, sy, txy);
    const c = opt.c !== undefined ? opt.c : r.c, R = opt.R !== undefined ? opt.R : r.R;
    // convenção da professora: τ positivo PARA CIMA, X = (σx; τxy), Y = (σy; −τxy)
    const W = 440, H = 340;
    const minS = Math.min(c - R, 0, sx, sy), maxS = Math.max(c + R, 0, sx, sy);
    const span = Math.max(maxS - minS, 2 * R, 1) * 1.3;
    const k = Math.min(300 / span, 250 / (2 * R || 1));
    const ox = (W - (maxS - minS) * k) / 2 - minS * k;
    const oy = H / 2;
    const Xs = (v) => ox + v * k, Yt = (v) => oy - v * k;
    const L = (x, y, t, anchor, dy) => text(x, y + (dy || 0), t, 'mohr-lbl', anchor || 'start');
    let s = '<svg class="fig" viewBox="0 0 ' + W + ' ' + H + '">';
    s += '<line class="ax" x1="8" y1="' + oy + '" x2="' + (W - 8) + '" y2="' + oy + '"/>';
    s += '<line class="ax" x1="' + Xs(0) + '" y1="8" x2="' + Xs(0) + '" y2="' + (H - 8) + '"/>';
    s += text(W - 12, oy - 6, 'σ', 'ax-lbl', 'end') + text(Xs(0) + 8, 20, 'τ (+ para cima)', 'ax-lbl', 'start');
    s += '<circle class="mohr' + (opt.wrong ? ' wrong' : '') + '" cx="' + Xs(c) + '" cy="' + oy + '" r="' + (R * k) + '"/>';
    s += '<line class="mohr-d" x1="' + Xs(c) + '" y1="' + Yt(R) + '" x2="' + Xs(c) + '" y2="' + Yt(-R) + '"/>';
    const pt = (x, y, cls) => '<circle class="' + cls + '" cx="' + Xs(x) + '" cy="' + Yt(y) + '" r="4"/>';
    const side = (x) => (Xs(x) > W - 130 ? 'end' : 'start'), dxs = (x) => (Xs(x) > W - 130 ? -7 : 7);
    if (opt.points !== false) {
      s += '<line class="mohr-d" x1="' + Xs(sx) + '" y1="' + Yt(txy) + '" x2="' + Xs(sy) + '" y2="' + Yt(-txy) + '"/>';
      s += pt(sx, txy, 'mohr-p') + L(Xs(sx) + dxs(sx), Yt(txy), 'X (' + f2(sx) + '; ' + f2(txy) + ')', side(sx), txy >= 0 ? -8 : 16);
      s += pt(sy, -txy, 'mohr-p') + L(Xs(sy) + dxs(sy), Yt(-txy), 'Y (' + f2(sy) + '; ' + f2(-txy) + ')', side(sy), -txy >= 0 ? -8 : 16);
      // ângulo 2θ entre CX e o eixo σ
      const a2 = Math.atan2(txy, sx - c);
      const rr = Math.min(28, R * k * 0.5);
      if (Math.abs(a2) > 0.03 && Math.abs(Math.abs(a2) - Math.PI) > 0.03) {
        const ref = Math.abs(a2) > Math.PI / 2 ? Math.PI : 0;
        const x1 = Xs(c) + rr * Math.cos(ref), y1 = oy, x2 = Xs(c) + rr * Math.cos(a2), y2 = oy - rr * Math.sin(a2);
        s += '<path class="mohr-arc" d="M ' + x1 + ' ' + y1 + ' A ' + rr + ' ' + rr + ' 0 0 ' + ((a2 > 0) === (ref === 0) ? 0 : 1) + ' ' + x2 + ' ' + y2 + '"/>';
        const am = (ref + ((ref === Math.PI && a2 < 0) ? a2 + 2 * Math.PI : a2)) / 2;
        s += L(Xs(c) + (rr + 14) * Math.cos(am), oy - (rr + 14) * Math.sin(am) + 4, '2θp = ' + f2(Math.abs((ref === 0 ? a2 : Math.PI - Math.abs(a2)) * 180 / Math.PI)) + '°', 'middle');
      }
    }
    s += pt(c + R, 0, 'mohr-q') + L(Xs(c + R) + 5, oy, 'A (' + f2(c + R) + '; 0)', Xs(c + R) > W - 110 ? 'end' : 'start', 16);
    s += pt(c - R, 0, 'mohr-q') + L(Xs(c - R) - 5, oy, 'B (' + f2(c - R) + '; 0)', Xs(c - R) < 110 ? 'start' : 'end', 16);
    s += '<circle class="mohr-c" cx="' + Xs(c) + '" cy="' + oy + '" r="3.5"/>' + L(Xs(c) + 5, oy, 'C (' + f2(c) + '; 0)', 'start', -6);
    s += pt(c, R, 'mohr-pt') + L(Xs(c) + 6, Yt(R), 'D (' + f2(c) + '; ' + f2(R) + ')', 'start', -4);
    s += pt(c, -R, 'mohr-pt') + L(Xs(c) + 6, Yt(-R), 'E (' + f2(c) + '; ' + f2(-R) + ')', 'start', 14);
    s += '</svg>';
    return s;
  };

  /* ---------- barra axial composta ---------- */
  RM.drawBar = function (bar) {
    // bar: {segs:[{name, L(mm), d(mm), mat}], loads:[{at:índice do topo do segmento, P(kN, + = para baixo/compressão)}]}
    const W = 320; let y = 40; const cx = 150;
    const total = bar.segs.reduce((a, s) => a + s.L, 0);
    const k = 260 / total;
    const maxD = Math.max.apply(null, bar.segs.map((s) => s.d));
    let s = '';
    const tops = [];
    bar.segs.forEach((sg) => {
      const w = 34 + 50 * (sg.d / maxD), h = sg.L * k;
      tops.push(y);
      s += '<rect class="bar-seg" x="' + (cx - w / 2) + '" y="' + y + '" width="' + w + '" height="' + h + '"/>';
      s += text(cx + w / 2 + 8, y + h / 2 + 4, sg.name + ': ' + sg.mat + ', ⌀' + sg.d + ' mm', 'el-lbl', 'start');
      s += text(cx - w / 2 - 8, y + h / 2 + 4, sg.L + ' mm', 'dim-lbl', 'end');
      y += h;
    });
    s += '<line class="st-sup thick" x1="' + (cx - 60) + '" y1="' + y + '" x2="' + (cx + 60) + '" y2="' + y + '"/>';
    for (let i = -56; i <= 56; i += 10) s += '<line class="st-sup" x1="' + (cx + i) + '" y1="' + y + '" x2="' + (cx + i - 6) + '" y2="' + (y + 8) + '"/>';
    bar.loads.forEach((ld) => {
      const ty = tops[ld.at];
      if (ld.at === 0) {
        s += arrow(cx, ty - 34, cx, ty - 3, 'ld-pt', 8) + text(cx + 6, ty - 22, f2(ld.P) + ' kN', 'ld-lbl', 'start');
      } else {
        const off = 34 + 50 * (bar.segs[ld.at].d / maxD) / 2;
        s += arrow(cx - off - 36, ty - 30, cx - off + 2, ty - 2, 'ld-pt', 8) + text(cx - off - 38, ty - 32, f2(ld.P) + ' kN (total)', 'ld-lbl', 'end');
        s += arrow(cx + off + 36, ty - 30, cx + off - 2, ty - 2, 'ld-pt', 8);
      }
    });
    const H = y + 24;
    return '<svg class="fig" viewBox="0 0 ' + W + ' ' + H + '">' + s + '</svg>';
  };
})(typeof window !== 'undefined' ? window : globalThis);
