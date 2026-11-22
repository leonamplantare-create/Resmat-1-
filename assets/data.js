/* Exercícios das listas, atividades e provas (geometria e cargas extraídas dos PDFs). */
(function (G) {
  const RM = G.RM;

  /* Construtor compacto:
     nodes:    [['A', x, y], ...]
     members:  [['A','B', {wx, wy}], ...]   (w = carga distribuída por metro, componentes globais)
     supports: [['A','pin'|'roller'|'fixed', 'y'|'x', lado], ...]
     loads:    [['A', Fx, Fy], ...]
     hinges:   ['C', ...]                    */
  RM.mk = function (type, nodes, members, supports, loads, hinges) {
    const idx = {};
    const N = nodes.map((n, i) => { idx[n[0]] = i; return { name: n[0], x: n[1], y: n[2] }; });
    const M = members.map((m) => {
      const o = { i: idx[m[0]], j: idx[m[1]] };
      if (m[2]) o.w = { x: m[2].wx || 0, y: m[2].wy || 0 };
      return o;
    });
    const S = supports.map((s) => ({ n: idx[s[0]], type: s[1], dir: s[2] || 'y', side: s[3] || null }));
    const L = (loads || []).map((l) => ({ n: idx[l[0]], Fx: l[1] || 0, Fy: l[2] || 0 }));
    const H = (hinges || []).map((h) => idx[h]);
    return { type, nodes: N, members: M, supports: S, loads: L, hinges: H };
  };
  const mk = RM.mk;

  RM.EXAMPLES = {
    viga: [
      {
        id: 'p3-viga', src: 'Prova 3EE 2026.1 (manhã e noite)', title: 'Viga Gerber da 3ª prova',
        desc: 'Balanço, rótula e dois tipos de carga distribuída: a viga que caiu nas duas turmas.',
        model: mk('beam',
          [['A', 0, 0], ['B', 1, 0], ['C', 3, 0], ['D', 4, 0], ['E', 6, 0], ['F', 7, 0]],
          [['A', 'B', { wy: -10 }], ['B', 'C', { wy: -10 }], ['C', 'D', { wy: -10 }], ['D', 'E', { wy: -20 }], ['E', 'F']],
          [['B', 'pin'], ['D', 'roller'], ['E', 'roller']],
          [['F', 0, -5]], ['C'])
      },
      {
        id: 'biap-q', src: 'Revisão (base)', title: 'Biapoiada com carga distribuída',
        desc: 'O caso base: V linear, M parabólico com Mmáx = qL²/8 no meio.',
        model: mk('beam', [['A', 0, 0], ['B', 6, 0]], [['A', 'B', { wy: -10 }]], [['A', 'pin'], ['B', 'roller']], [])
      },
      {
        id: 'biap-bal', src: 'Revisão (base)', title: 'Biapoiada com balanço e carga na ponta',
        desc: 'Carga distribuída no vão, carga concentrada na ponta do balanço: momento negativo no apoio.',
        model: mk('beam', [['A', 0, 0], ['B', 2, 0], ['C', 5, 0], ['D', 6.5, 0]],
          [['A', 'B', { wy: -8 }], ['B', 'C', { wy: -8 }], ['C', 'D']],
          [['A', 'pin'], ['C', 'roller']], [['B', 0, -12], ['D', 0, -6]])
      },
      {
        id: 'engaste', src: 'Revisão (base)', title: 'Viga engastada (balanço)',
        desc: 'Engaste com reação de momento: V e M máximos no engaste.',
        model: mk('beam', [['A', 0, 0], ['B', 2, 0], ['C', 3, 0]],
          [['A', 'B', { wy: -6 }], ['B', 'C']], [['A', 'fixed', 'y', 'left']], [['C', 0, -10]])
      }
    ],
    portico: [
      {
        id: 'p2m', src: 'Prova 2EE 2026.1 – manhã', title: 'Pórtico em “T” (manhã)',
        desc: 'Pilar com q horizontal de 3,20 kN/m que passa da viga; apoio fixo na ponta da viga.',
        model: mk('frame',
          [['A', 0, 0], ['B', 0, 2], ['C', 0, 2.9], ['D', 0.6, 2], ['E', 1.2, 2]],
          [['A', 'B', { wx: 3.2 }], ['B', 'C', { wx: 3.2 }], ['B', 'D'], ['D', 'E']],
          [['A', 'roller'], ['E', 'pin']], [['D', 0, -1]])
      },
      {
        id: 'p2n', src: 'Prova 2EE 2026.1 – noite', title: 'Pórtico em “T” (noite)',
        desc: 'Viga passa do pilar; q horizontal de 2,50 kN/m no pilar; cargas de 1 kN e 3 kN na ponta.',
        model: mk('frame',
          [['F', 0, 2], ['B', 1, 2], ['A', 1, 0], ['D', 2.2, 2], ['E', 2.8, 2]],
          [['F', 'B'], ['B', 'D'], ['D', 'E'], ['A', 'B', { wx: 2.5 }]],
          [['A', 'roller'], ['D', 'pin']], [['F', 3, -1]])
      },
      {
        id: 'l06-2', src: 'Lista 06 – Q02', title: 'Pórtico em “L” com q no pilar',
        desc: '20 kN/m horizontal no pilar + 15 kN no meio da viga. O mais parecido com a prova.',
        model: mk('frame', [['A', 0, 0], ['B', 0, 4], ['C', 3.8, 4], ['D', 7.6, 4]],
          [['A', 'B', { wx: 20 }], ['B', 'C'], ['C', 'D']],
          [['A', 'pin'], ['D', 'roller']], [['C', 0, -15]])
      },
      {
        id: 'l06-1', src: 'Lista 06 – Q01', title: 'Pórtico com balanço (q = 5 kN/m)',
        desc: 'Dois pilares de alturas diferentes, carga horizontal de 8 kN no topo.',
        model: mk('frame', [['A', 0, 0], ['B', 0, 4], ['C', 6, 4], ['D', 8, 4], ['E', 6, -1]],
          [['A', 'B'], ['B', 'C', { wy: -5 }], ['C', 'D', { wy: -5 }], ['E', 'C']],
          [['A', 'pin'], ['E', 'roller']], [['B', 8, 0]])
      },
      {
        id: 'l04-1', src: 'Lista 04 – Q01', title: 'Pórtico triarticulado',
        desc: 'Rótula no canto direito: a equação extra é ΣM = 0 na rótula.',
        model: mk('frame', [['A', 0, 0], ['B', 0, 2], ['C', 0, 4], ['D', 5, 4], ['E', 5, 0]],
          [['A', 'B'], ['B', 'C'], ['C', 'D', { wy: -15 }], ['E', 'D']],
          [['A', 'pin'], ['E', 'pin']], [['B', 10, 0], ['C', 20, 0]], ['D'])
      },
      {
        id: 'l04-2', src: 'Lista 04 – Q02', title: 'Pórtico com balanço (q = 20 kN/m)',
        desc: 'Viga com balanço de 2 m e pilares de 4 m e 5 m.',
        model: mk('frame', [['A', 0, 0], ['B', 0, 4], ['C', 6, 4], ['D', 8, 4], ['E', 6, -1]],
          [['A', 'B'], ['B', 'C', { wy: -20 }], ['C', 'D', { wy: -20 }], ['E', 'C']],
          [['A', 'pin'], ['E', 'roller']], [['B', 10, 0]])
      },
      {
        id: 'l04-3', src: 'Lista 04 – Q03', title: 'Pórtico com carga no pilar direito',
        desc: 'Igual à Q02 + 15 kN horizontal no meio do pilar direito.',
        model: mk('frame', [['A', 0, 0], ['B', 0, 4], ['C', 6, 4], ['D', 8, 4], ['E', 6, -1], ['F', 6, 1.5]],
          [['A', 'B'], ['B', 'C', { wy: -20 }], ['C', 'D', { wy: -20 }], ['E', 'F'], ['F', 'C']],
          [['A', 'pin'], ['E', 'roller']], [['B', 10, 0], ['F', 15, 0]])
      },
      {
        id: 'l04-4', src: 'Lista 04 – Q04', title: 'Pórtico com carga na ponta do balanço',
        desc: 'q só no vão, 15 kN na ponta e 20 kN horizontal no pilar.',
        model: mk('frame', [['A', 0, 0], ['B', 0, 1], ['C', 0, 4], ['D', 6, 4], ['E', 8, 4], ['F', 6, -1]],
          [['A', 'B'], ['B', 'C'], ['C', 'D', { wy: -20 }], ['D', 'E'], ['F', 'D']],
          [['A', 'pin'], ['F', 'roller']], [['B', 20, 0], ['E', 0, -15]])
      },
      {
        id: 'l04-5', src: 'Lista 04 – Q05', title: 'Pórtico com q horizontal + balanço',
        desc: '15 kN/m no pilar, 20 kN/m na viga, 10 kN no vão e 15 kN na ponta.',
        model: mk('frame', [['A', 0, 0], ['B', 0, 4], ['G', 1, 4], ['C', 6, 4], ['D', 8, 4], ['E', 6, -1]],
          [['A', 'B', { wx: 15 }], ['B', 'G', { wy: -20 }], ['G', 'C', { wy: -20 }], ['C', 'D'], ['E', 'C']],
          [['A', 'pin'], ['E', 'roller']], [['G', 0, -10], ['D', 0, -15]])
      },
      {
        id: 'a03-1', src: 'Atividade 03 – Q01', title: 'Pórtico com carga no apoio móvel',
        desc: 'q = 7 kN/m, 3,5 kN no vão e 3 kN horizontal no pé do pilar direito.',
        model: mk('frame', [['A', 0, 0], ['B', 0, 3], ['C', 3, 3], ['D', 4.5, 3], ['E', 6.5, 3], ['F', 4.5, 0]],
          [['A', 'B'], ['B', 'C', { wy: -7 }], ['C', 'D', { wy: -7 }], ['D', 'E', { wy: -7 }], ['F', 'D']],
          [['A', 'pin'], ['F', 'roller']], [['C', 0, -3.5], ['F', 3, 0]])
      },
      {
        id: 'a03-2', src: 'Atividade 03 – Q02', title: 'Pórtico com dois balanços',
        desc: 'Balanços dos dois lados, q de 3 e 5 kN/m e 2,5 kN no pilar direito.',
        model: mk('frame', [['G', 0, 3], ['B', 1, 3], ['A', 1, 0], ['D', 5.5, 3], ['E', 7.5, 3], ['F', 5.5, 1], ['H', 5.5, -1]],
          [['G', 'B', { wy: -3 }], ['B', 'D', { wy: -5 }], ['D', 'E', { wy: -5 }], ['A', 'B'], ['H', 'F'], ['F', 'D']],
          [['A', 'pin'], ['H', 'roller']], [['G', 0, -4], ['F', -2.5, 0]])
      }
    ],
    trelica: [
      {
        id: 'p3t', src: 'Prova 3EE 2026.1 (manhã e noite)', title: 'Treliça em balanço da 3ª prova',
        desc: 'Presa na parede (apoios C e E), cargas de 2,5 kN e 2 kN. Diagonal 4 × 2 m.',
        model: mk('truss', [['A', 0, 0], ['B', 2, 0], ['C', 4, 0], ['D', 2, 1], ['E', 4, 2]],
          [['A', 'B'], ['B', 'C'], ['A', 'D'], ['D', 'E'], ['B', 'D'], ['D', 'C'], ['C', 'E']],
          [['C', 'roller', 'x', 'right'], ['E', 'pin', 'y', 'up']], [['A', 0, -2.5], ['B', 0, -2]])
      },
      {
        id: 'p2mt', src: 'Prova 2EE 2026.1 – manhã', title: 'Treliça de triângulos equiláteros',
        desc: 'Barras de 0,80 m, cargas de 4 kN (→) e 3,5 kN (↓) no nó D.',
        model: mk('truss', [['A', 0, 0], ['B', 0.8, 0], ['C', 0.4, 0.4 * Math.sqrt(3)], ['D', 1.2, 0.4 * Math.sqrt(3)]],
          [['A', 'B'], ['A', 'C'], ['C', 'B'], ['C', 'D'], ['B', 'D']],
          [['A', 'pin'], ['B', 'roller']], [['D', 4, -3.5]])
      },
      {
        id: 'p2nt', src: 'Prova 2EE 2026.1 – noite', title: 'Treliça 3-4-5 (noite)',
        desc: 'Montante vertical ACD, diagonais de 1,25 m: sen = 0,8 e cos = 0,6.',
        model: mk('truss', [['A', 0, 0], ['B', 1.5, 0], ['D', 0, 1], ['C', 0, 2], ['E', 0.75, 1]],
          [['A', 'D'], ['D', 'C'], ['D', 'E'], ['C', 'E'], ['A', 'E'], ['E', 'B'], ['A', 'B']],
          [['A', 'pin'], ['B', 'roller']], [['C', 4.5, 0], ['E', 0, -3.5]])
      },
      {
        id: 'l06-5', src: 'Lista 06 – Q05', title: 'Treliça de dois triângulos',
        desc: '4 m de vão, 1,5 m de altura, 2 kN no nó superior direito.',
        model: mk('truss', [['A', 0, 0], ['B', 2, 0], ['C', 4, 0], ['D', 1, 1.5], ['E', 3, 1.5]],
          [['A', 'B'], ['B', 'C'], ['A', 'D'], ['D', 'B'], ['B', 'E'], ['E', 'C'], ['D', 'E']],
          [['A', 'pin'], ['C', 'roller']], [['E', 0, -2]])
      },
      {
        id: 'l06-3', src: 'Lista 06 – Q03', title: 'Treliça trapezoidal',
        desc: 'Vão de 9 m, altura de 4 m (triângulo 3-4-5), cargas de 8 kN e 6 kN.',
        model: mk('truss', [['A', 0, 0], ['B', 3, 0], ['C', 6, 0], ['D', 9, 0], ['E', 3, 4], ['F', 6, 4]],
          [['A', 'B'], ['B', 'C'], ['C', 'D'], ['A', 'E'], ['E', 'F'], ['F', 'D'], ['B', 'E'], ['C', 'F'], ['E', 'C']],
          [['A', 'pin'], ['D', 'roller']], [['E', 6, 0], ['B', 0, -8], ['C', 0, -8]])
      },
      {
        id: 'l06-4', src: 'Lista 06 – Q04', title: 'Treliça presa na parede',
        desc: 'Apoios A (fixo) e F (móvel horizontal) na parede; cargas de 1,4 e 2 kN.',
        model: mk('truss', [['A', 0, 0], ['B', 2, 0], ['C', 4, 0], ['D', 0, -2], ['E', 2, -2], ['F', 0, -4]],
          [['A', 'B'], ['B', 'C'], ['A', 'D'], ['D', 'F'], ['D', 'E'], ['B', 'E'], ['A', 'E'], ['C', 'E'], ['E', 'F']],
          [['A', 'pin', 'y', 'left'], ['F', 'roller', 'x', 'left']], [['B', 0, -1.4], ['C', 0, -2]])
      },
      {
        id: 'l05-1', src: 'Lista 05 – Q01', title: 'Treliça retangular (5 kN)',
        desc: 'Três painéis de 1 × 1 m, diagonais a 45°.',
        model: mk('truss', [['A', 0, 0], ['B', 1, 0], ['C', 2, 0], ['D', 3, 0], ['E', 0, 1], ['F', 1, 1], ['G', 2, 1], ['H', 3, 1]],
          [['A', 'B'], ['B', 'C'], ['C', 'D'], ['E', 'F'], ['F', 'G'], ['G', 'H'], ['A', 'E'], ['B', 'F'], ['C', 'G'], ['D', 'H'], ['A', 'F'], ['B', 'G'], ['C', 'H']],
          [['A', 'pin'], ['D', 'roller']], [['F', 0, -5]])
      },
      {
        id: 'l05-2', src: 'Lista 05 – Q02', title: 'Treliça retangular (cargas horizontais)',
        desc: 'Mesma geometria da Q01 com 7 kN → nos dois nós superiores das pontas.',
        model: mk('truss', [['A', 0, 0], ['B', 1, 0], ['C', 2, 0], ['D', 3, 0], ['E', 0, 1], ['F', 1, 1], ['G', 2, 1], ['H', 3, 1]],
          [['A', 'B'], ['B', 'C'], ['C', 'D'], ['E', 'F'], ['F', 'G'], ['G', 'H'], ['A', 'E'], ['B', 'F'], ['C', 'G'], ['D', 'H'], ['A', 'F'], ['B', 'G'], ['C', 'H']],
          [['A', 'pin'], ['D', 'roller']], [['E', 7, 0], ['F', 0, -5], ['H', 7, 0]])
      },
      {
        id: 'l05-3', src: 'Lista 05 – Q03', title: 'Treliça com apoio no banzo superior',
        desc: 'Apoio móvel no nó G (em cima) e carga de 7 kN na ponta inferior.',
        model: mk('truss', [['A', 0, 0], ['B', 1, 0], ['C', 2, 0], ['D', 3, 0], ['E', 0, 1], ['F', 1, 1], ['G', 2, 1], ['H', 3, 1]],
          [['A', 'B'], ['B', 'C'], ['C', 'D'], ['E', 'F'], ['F', 'G'], ['G', 'H'], ['A', 'E'], ['B', 'F'], ['C', 'G'], ['D', 'H'], ['A', 'F'], ['B', 'G'], ['C', 'H']],
          [['A', 'pin'], ['G', 'roller', 'y', 'up']], [['D', 0, -7]])
      },
      {
        id: 'l05-4', src: 'Lista 05 – Q04', title: 'Treliça em “L” (apoios embaixo)',
        desc: '10 nós e 17 barras, 10 kN horizontal. Bom para treinar barras nulas.',
        model: mk('truss', [['A', 0, 0], ['B', 1, 0], ['C', 2, 0], ['D', 0, 1], ['E', 1, 1], ['F', 2, 1], ['G', 1, 2], ['H', 2, 2], ['I', 1, 3], ['J', 2, 3]],
          [['A', 'B'], ['B', 'C'], ['D', 'E'], ['E', 'F'], ['A', 'D'], ['B', 'E'], ['C', 'F'], ['E', 'G'], ['F', 'H'], ['G', 'I'], ['H', 'J'], ['G', 'H'], ['I', 'J'], ['A', 'E'], ['E', 'C'], ['E', 'H'], ['I', 'H']],
          [['A', 'pin'], ['C', 'roller']], [['D', 10, 0]])
      },
      {
        id: 'l05-5', src: 'Lista 05 – Q05', title: 'Treliça em “L” (apoio no topo)',
        desc: 'Mesma treliça da Q04, mas o apoio móvel está no topo (reação horizontal).',
        model: mk('truss', [['A', 0, 0], ['B', 1, 0], ['C', 2, 0], ['D', 0, 1], ['E', 1, 1], ['F', 2, 1], ['G', 1, 2], ['H', 2, 2], ['I', 1, 3], ['J', 2, 3]],
          [['A', 'B'], ['B', 'C'], ['D', 'E'], ['E', 'F'], ['A', 'D'], ['B', 'E'], ['C', 'F'], ['E', 'G'], ['F', 'H'], ['G', 'I'], ['H', 'J'], ['G', 'H'], ['I', 'J'], ['A', 'E'], ['E', 'C'], ['E', 'H'], ['I', 'H']],
          [['A', 'pin'], ['J', 'roller', 'x', 'right']], [['D', 10, 0]])
      }
    ]
  };
})(typeof window !== 'undefined' ? window : globalThis);
