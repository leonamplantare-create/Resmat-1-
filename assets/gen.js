/* Geradores de exercícios aleatórios no estilo das listas e provas. */
(function (G) {
  const RM = G.RM;
  const mk = RM.mk;
  const letters = 'ABCDEFGHIJKLMNOP';

  // constrói viga a partir de "estações" ao longo de x
  function beamFrom(stations, spans, supports, loads, hingesAt) {
    // stations: [x0, x1, ...]; spans: [{wy}] por trecho; supports: [[xIndex,'pin'|'roller'|'fixed', side]]; loads: [[xIndex, Fy]]
    const nodes = stations.map((x, i) => [letters[i], x, 0]);
    const members = spans.map((sp, i) => [letters[i], letters[i + 1], sp && sp.wy ? { wy: sp.wy } : null]);
    const S = supports.map((s) => [letters[s[0]], s[1], 'y', s[2]]);
    const L = loads.map((l) => [letters[l[0]], 0, l[1]]);
    const H = (hingesAt || []).map((i) => letters[i]);
    return mk('beam', nodes, members, S, L, H);
  }

  const GEN = {};

  GEN.viga = {
    templates: {
      gerber: 'Viga Gerber (como a do 3EE)',
      balanco: 'Biapoiada com balanço',
      engaste: 'Viga engastada',
      biapoiada: 'Biapoiada com cargas',
      dupla: 'Dois balanços (estilo Final)'
    },
    make(rng, tpl) {
      tpl = tpl || rng.pick(['gerber', 'gerber', 'balanco', 'biapoiada', 'engaste', 'dupla']);
      let model, title;
      if (tpl === 'dupla') {
        const c = rng.pick([1, 1.5, 2, 2.5, 3, 3.5]), L = rng.pick([4, 5, 6, 8, 9, 10, 12]), d = rng.pick([1, 1.5, 2, 2.5, 3, 4.5]);
        const q = rng.pick([1.25, 1.5, 1.75, 2, 2.5, 3, 5, 10]), P = rng.pick([2, 3, 4, 4.2, 5, 6, 8, 10]);
        const st = rng.pick(['m', 'n', 'pp', 'q']);
        const mem = [['C', 'A', st === 'n' || st === 'q' ? { wy: -q } : null], ['A', 'B', { wy: -q }], ['B', 'D', st === 'm' || st === 'q' ? { wy: -q } : null]];
        const loads = st === 'm' ? [['C', 0, -P]] : st === 'n' ? [['D', 0, -P]] : st === 'pp' ? [['C', 0, -P], ['D', 0, -rng.pick([2, 3, 5, 6])]] : (rng.chance(0.5) ? [['D', 0, -P]] : []);
        model = mk('beam', [['C', 0, 0], ['A', c, 0], ['B', c + L, 0], ['D', c + L + d, 0]], mem, [['A', 'pin'], ['B', 'roller']], loads);
        title = 'Viga biapoiada com dois balanços';
        return { model, title };
      }
      if (tpl === 'gerber') {
        const a = rng.pick([1, 1, 1.5]), b = rng.pick([2, 2.5, 3]), c = rng.pick([1, 1.5]), d = rng.pick([2, 2.5, 3]), e = rng.pick([1, 1.5]);
        const q1 = rng.pick([5, 10, 10, 15]), q2 = rng.pick([10, 15, 20, 20]);
        const P = rng.pick([5, 5, 10]);
        const st = [0, a, a + b, a + b + c, a + b + c + d, a + b + c + d + e];
        const leftQ = rng.chance(0.7);
        const spans = [leftQ ? { wy: -q1 } : null, { wy: -q1 }, { wy: -q1 }, { wy: -q2 }, rng.chance(0.25) ? { wy: -q1 } : null];
        const loads = [[5, -P]];
        if (!leftQ) loads.push([0, -rng.pick([5, 10])]);
        model = beamFrom(st, spans, [[1, 'pin'], [3, 'roller'], [4, 'roller']], loads, [2]);
        title = 'Viga Gerber com rótula em C';
      } else if (tpl === 'balanco') {
        const L1 = rng.pick([4, 5, 6]), L2 = rng.pick([1, 1.5, 2]);
        const q = rng.pick([5, 8, 10, 12, 15]), P = rng.pick([5, 10, 15]);
        const mid = rng.chance(0.5);
        if (mid) {
          const a = L1 / 2;
          model = beamFrom([0, a, L1, L1 + L2], [{ wy: -q }, { wy: -q }, null], [[0, 'pin'], [2, 'roller']], [[1, -rng.pick([10, 12, 20])], [3, -P]]);
        } else {
          model = beamFrom([0, L1, L1 + L2], [{ wy: -q }, null], [[0, 'pin'], [1, 'roller']], [[2, -P]]);
        }
        title = 'Viga biapoiada com balanço';
      } else if (tpl === 'engaste') {
        const L1 = rng.pick([1.5, 2, 2.5]), L2 = rng.pick([1, 1.5]);
        model = beamFrom([0, L1, L1 + L2], [{ wy: -rng.pick([4, 6, 8, 10]) }, null], [[0, 'fixed', 'left']], [[2, -rng.pick([5, 8, 10])]]);
        title = 'Viga engastada';
      } else {
        const a = rng.pick([1.5, 2, 2.5]), b = rng.pick([1.5, 2, 3]), c = rng.pick([1, 1.5, 2]);
        const q = rng.pick([5, 10, 15]);
        model = beamFrom([0, a, a + b, a + b + c], [{ wy: -q }, { wy: -q }, rng.chance(0.5) ? { wy: -q } : null], [[0, 'pin'], [3, 'roller']], [[1, -rng.pick([10, 15, 20])], [2, -rng.pick([5, 10])]]);
        title = 'Viga biapoiada com carga distribuída e concentradas';
      }
      return { model, title };
    }
  };

  GEN.portico = {
    templates: {
      t2m: 'Pórtico em “T” (estilo 2EE manhã)',
      t2n: 'Pórtico em “T” (estilo 2EE noite)',
      l: 'Pórtico em “L” (Lista 06 Q02)',
      portal: 'Pórtico com balanço (Listas 04/06)'
    },
    make(rng, tpl) {
      tpl = tpl || rng.pick(['t2m', 't2n', 'l', 'portal']);
      let model, title;
      if (tpl === 't2m') {
        const h = rng.pick([2, 2.5, 3]), h2 = rng.pick([0, 0.5, 0.9, 1]), a = rng.pick([0.6, 0.8, 1, 1.2]);
        const q = rng.pick([2, 2.5, 3.2, 4]), P = rng.pick([1, 2, 3]);
        const nodes = [['A', 0, 0], ['B', 0, h], ['D', a, h], ['E', 2 * a, h]];
        const mem = [['A', 'B', { wx: q }], ['B', 'D'], ['D', 'E']];
        if (h2 > 0) { nodes.push(['C', 0, h + h2]); mem.push(['B', 'C', { wx: q }]); }
        model = mk('frame', nodes, mem, [['A', 'roller'], ['E', 'pin']], [['D', 0, -P]]);
        title = 'Pórtico em T: pilar com q horizontal, apoio fixo na viga';
      } else if (tpl === 't2n') {
        const a = rng.pick([0.8, 1, 1.2]), b = rng.pick([1.2, 1.5, 2]), c = rng.pick([0, 0.5, 0.6]), h = rng.pick([1.5, 2, 2.5]);
        const q = rng.pick([2, 2.5, 3]), P = rng.pick([1, 2]), H = rng.pick([2, 3, 4]);
        const nodes = [['F', 0, h], ['B', a, h], ['A', a, 0], ['D', a + b, h]];
        const mem = [['F', 'B'], ['B', 'D'], ['A', 'B', { wx: q }]];
        if (c > 0) { nodes.push(['E', a + b + c, h]); mem.push(['D', 'E']); }
        model = mk('frame', nodes, mem, [['A', 'roller'], ['D', 'pin']], [['F', H, -P]]);
        title = 'Pórtico em T: viga passa do pilar';
      } else if (tpl === 'l') {
        const h = rng.pick([3, 4]), L = rng.pick([4, 5, 6, 7.6]);
        const q = rng.pick([5, 10, 15, 20]), P = rng.pick([10, 15, 20]);
        model = mk('frame', [['A', 0, 0], ['B', 0, h], ['C', L / 2, h], ['D', L, h]],
          [['A', 'B', { wx: q }], ['B', 'C'], ['C', 'D']], [['A', 'pin'], ['D', 'roller']], [['C', 0, -P]]);
        title = 'Pórtico em L com q horizontal no pilar';
      } else {
        const h1 = rng.pick([3, 4]), h2 = h1 + rng.pick([0, 1]), L = rng.pick([4, 5, 6]), c = rng.pick([1, 1.5, 2]);
        const q = rng.pick([5, 10, 15, 20]), H = rng.pick([5, 8, 10]);
        const tipP = rng.chance(0.5) ? rng.pick([5, 10, 15]) : 0;
        const loads = [['B', H, 0]];
        if (tipP) loads.push(['D', 0, -tipP]);
        model = mk('frame', [['A', 0, 0], ['B', 0, h1], ['C', L, h1], ['D', L + c, h1], ['E', L, h1 - h2]],
          [['A', 'B'], ['B', 'C', { wy: -q }], ['C', 'D', tipP ? null : { wy: -q }], ['E', 'C']],
          [['A', 'pin'], ['E', 'roller']], loads);
        title = 'Pórtico com balanço';
      }
      return { model, title };
    }
  };

  GEN.trelica = {
    templates: {
      parede: 'Treliça em balanço (estilo 3EE)',
      equi: 'Triângulos equiláteros (2EE manhã)',
      t345: 'Treliça 3-4-5 com montante (2EE noite)',
      dois: 'Dois triângulos (Lista 06 Q05)',
      pratt: 'Retangular 1 × 1 m (Lista 05)',
      final: 'Treliça em “W” (Final 2026.1)'
    },
    make(rng, tpl) {
      tpl = tpl || rng.pick(['parede', 'parede', 'equi', 't345', 'dois', 'pratt', 'final']);
      let model, title;
      if (tpl === 'final') {
        const a = rng.pick([1.5, 2, 2, 2.5, 3]), h = rng.chance(0.5) ? a : rng.pick([1.5, 2, 2.5, 3]);
        const H = rng.pick([0, 2, 3, 3, 4, 5]) * (rng.chance(0.8) ? 1 : -1), V = rng.pick([4, 6, 8, 8, 10, 12]);
        const loads = [[rng.pick(['D', 'D', 'E']), H, 0], ['C', 0, -V]];
        if (rng.chance(0.3)) loads.push([rng.pick(['D', 'E']), 0, -rng.pick([2, 3, 4])]);
        const flip = rng.chance(0.3);
        model = mk('truss', [['A', 0, 0], ['D', a, h], ['C', 2 * a, 0], ['E', 3 * a, h], ['B', 4 * a, 0]],
          [['A', 'D'], ['D', 'C'], ['C', 'E'], ['E', 'B'], ['D', 'E'], ['A', 'C'], ['C', 'B']],
          [['A', flip ? 'pin' : 'roller'], ['B', flip ? 'roller' : 'pin']], loads.filter((l) => l[1] || l[2]));
        title = 'Treliça em “W” (como a da Final)';
        return { model, title };
      }
      if (tpl === 'parede') {
        const a = rng.pick([1.5, 2, 2.5]), h = rng.pick([1.5, 2, 3]);
        const P1 = rng.pick([1.5, 2, 2.5, 3]), P2 = rng.pick([1, 2, 3]);
        model = mk('truss', [['A', 0, 0], ['B', a, 0], ['C', 2 * a, 0], ['D', a, h / 2], ['E', 2 * a, h]],
          [['A', 'B'], ['B', 'C'], ['A', 'D'], ['D', 'E'], ['B', 'D'], ['D', 'C'], ['C', 'E']],
          [['C', 'roller', 'x', 'right'], ['E', 'pin', 'y', 'up']], [['A', 0, -P1], ['B', 0, -P2]]);
        title = 'Treliça em balanço presa na parede';
      } else if (tpl === 'equi') {
        const sd = rng.pick([0.8, 1, 1.2, 2]), hh = sd * Math.sqrt(3) / 2;
        const H = rng.pick([2, 3, 4]), V = rng.pick([2, 3, 3.5, 4]);
        model = mk('truss', [['A', 0, 0], ['B', sd, 0], ['C', sd / 2, hh], ['D', 1.5 * sd, hh]],
          [['A', 'B'], ['A', 'C'], ['C', 'B'], ['C', 'D'], ['B', 'D']], [['A', 'pin'], ['B', 'roller']], [['D', H, -V]]);
        title = 'Treliça de triângulos equiláteros';
      } else if (tpl === 't345') {
        const k = rng.pick([1, 1.2, 2]);
        const H = rng.pick([3, 4, 4.5, 5]), V = rng.pick([2, 3, 3.5]);
        model = mk('truss', [['A', 0, 0], ['B', 1.5 * k, 0], ['D', 0, 1 * k], ['C', 0, 2 * k], ['E', 0.75 * k, 1 * k]],
          [['A', 'D'], ['D', 'C'], ['D', 'E'], ['C', 'E'], ['A', 'E'], ['E', 'B'], ['A', 'B']],
          [['A', 'pin'], ['B', 'roller']], [['C', H, 0], ['E', 0, -V]]);
        title = 'Treliça com montante vertical (3-4-5)';
      } else if (tpl === 'dois') {
        const a = rng.pick([2, 3]), h = rng.pick([1.5, 2]);
        const at = rng.pick(['D', 'E', 'B']), P = rng.pick([2, 4, 6]);
        const loads = [[at, 0, -P]];
        if (rng.chance(0.4)) loads.push(['D', rng.pick([2, 3]), 0]);
        model = mk('truss', [['A', 0, 0], ['B', a, 0], ['C', 2 * a, 0], ['D', a / 2, h], ['E', 1.5 * a, h]],
          [['A', 'B'], ['B', 'C'], ['A', 'D'], ['D', 'B'], ['B', 'E'], ['E', 'C'], ['D', 'E']],
          [['A', 'pin'], ['C', 'roller']], loads);
        title = 'Treliça de dois triângulos';
      } else {
        const loads = [[rng.pick(['F', 'G']), 0, -rng.pick([4, 5, 6])]];
        if (rng.chance(0.5)) loads.push(['E', rng.pick([3, 5, 7]), 0]);
        model = mk('truss', [['A', 0, 0], ['B', 1, 0], ['C', 2, 0], ['D', 3, 0], ['E', 0, 1], ['F', 1, 1], ['G', 2, 1], ['H', 3, 1]],
          [['A', 'B'], ['B', 'C'], ['C', 'D'], ['E', 'F'], ['F', 'G'], ['G', 'H'], ['A', 'E'], ['B', 'F'], ['C', 'G'], ['D', 'H'], ['A', 'F'], ['B', 'G'], ['C', 'H']],
          [['A', 'pin'], ['D', 'roller']], loads);
        title = 'Treliça retangular de 3 painéis';
      }
      return { model, title };
    }
  };

  RM.GEN = GEN;
  RM.generate = function (kind, seed, tpl) {
    for (let tries = 0; tries < 20; tries++) {
      const rng = RM.rng(seed + tries * 7919);
      const g = GEN[kind].make(rng, tpl);
      try { g.sol = RM.solve(g.model); g.seed = seed + tries * 7919; return g; } catch (e) { /* tenta de novo */ }
    }
    throw new Error('Não consegui gerar a estrutura.');
  };
})(typeof window !== 'undefined' ? window : globalThis);
