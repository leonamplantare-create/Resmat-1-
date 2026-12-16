/* Calculadora flutuante, folha de fórmulas por assunto e rascunho (todas as páginas). */
(function (G) {
  const RM = G.RM;

  /* ================= calculadora (sem eval) ================= */
  const FN = {
    sqrt: Math.sqrt, raiz: Math.sqrt, '√': Math.sqrt,
    sin: (x) => Math.sin(x * Math.PI / 180), sen: (x) => Math.sin(x * Math.PI / 180),
    cos: (x) => Math.cos(x * Math.PI / 180),
    tan: (x) => Math.tan(x * Math.PI / 180), tg: (x) => Math.tan(x * Math.PI / 180),
    asin: (x) => Math.asin(x) * 180 / Math.PI, arcsen: (x) => Math.asin(x) * 180 / Math.PI,
    acos: (x) => Math.acos(x) * 180 / Math.PI, arccos: (x) => Math.acos(x) * 180 / Math.PI,
    atan: (x) => Math.atan(x) * 180 / Math.PI, arctg: (x) => Math.atan(x) * 180 / Math.PI,
    log: Math.log10, ln: Math.log, abs: Math.abs
  };
  const vars = { pi: Math.PI, 'π': Math.PI, ans: 0 };
  try { Object.assign(vars, JSON.parse(localStorage.getItem('rm-calc-vars') || '{}')); } catch (e) { /* ok */ }

  function tokenize(s) {
    s = s.replace(/[−–]/g, '-').replace(/×|·/g, '*').replace(/÷/g, '/').replace(/²/g, '^2').replace(/³/g, '^3').replace(/⁴/g, '^4');
    const t = [];
    let i = 0;
    while (i < s.length) {
      const c = s[i];
      if (/\s/.test(c)) { i++; continue; }
      const num = s.slice(i).match(/^(\d+[.,]?\d*|[.,]\d+)([eE][+-]?\d+)?/);
      if (num) { t.push({ k: 'n', v: Number(num[1].replace(',', '.') + (num[2] || '')) }); i += num[0].length; continue; }
      if (c === '√') { t.push({ k: 'id', v: '√' }); i++; continue; }
      const id = s.slice(i).match(/^([A-Za-zÀ-ÿ_π][A-Za-zÀ-ÿ_0-9]*)/);
      if (id) { t.push({ k: 'id', v: id[1].toLowerCase() }); i += id[0].length; continue; }
      if ('+-*/^()%'.includes(c)) { t.push({ k: 'op', v: c }); i++; continue; }
      throw new Error('Não entendi o símbolo “' + c + '”');
    }
    return t;
  }
  function evaluate(src) {
    const t = tokenize(src);
    let p = 0;
    const peek = () => t[p], eat = (v) => { if (t[p] && t[p].v === v) { p++; return true; } return false; };
    const startsFactor = (x) => x && (x.k === 'n' || x.k === 'id' || (x.k === 'op' && x.v === '('));
    function expr() { let v = term(); for (;;) { if (eat('+')) v += term(); else if (eat('-')) v -= term(); else return v; } }
    function term() {
      let v = unary();
      for (;;) {
        if (eat('*')) v *= unary();
        else if (eat('/')) v /= unary();
        else if (startsFactor(peek())) v *= unary(); // multiplicação implícita: 2pi, 3(4+1)
        else return v;
      }
    }
    function unary() { if (eat('-')) return -unary(); if (eat('+')) return unary(); return power(); }
    function power() { const b = postfix(); if (eat('^')) return Math.pow(b, unary()); return b; }
    function postfix() { let v = atom(); while (eat('%')) v /= 100; return v; }
    function atom() {
      const x = t[p++];
      if (!x) throw new Error('Expressão incompleta');
      if (x.k === 'n') return x.v;
      if (x.k === 'op' && x.v === '(') { const v = expr(); if (!eat(')')) throw new Error('Falta fechar parêntese'); return v; }
      if (x.k === 'id') {
        if (FN[x.v]) { const arg = (peek() && peek().v === '(') ? atom() : unary(); return FN[x.v](arg); }
        if (x.v in vars) return vars[x.v];
        throw new Error('Variável “' + x.v + '” não definida');
      }
      throw new Error('Expressão inválida');
    }
    const v = expr();
    if (p < t.length) throw new Error('Sobrou “' + t[p].v + '” no fim');
    if (!isFinite(v)) throw new Error('Resultado inválido (divisão por zero?)');
    return v;
  }
  function fmtCalc(v) {
    if (v === 0) return '0';
    const a = Math.abs(v);
    let s = (a >= 1e9 || a < 1e-5) ? v.toExponential(6).replace(/\.?0+e/, 'e') : String(Number(v.toPrecision(10)));
    return s.replace('.', ',');
  }
  RM.calc = {
    eval: evaluate, fmt: fmtCalc,
    run(line) { // aceita "nome = expressão"
      const m = line.match(/^\s*([A-Za-z_][A-Za-z_0-9]*)\s*=(?!=)(.+)$/);
      const name = m ? m[1].toLowerCase() : null;
      if (name && (FN[name] || name === 'pi' || name === 'ans')) throw new Error('Nome reservado: ' + name);
      const v = evaluate(m ? m[2] : line);
      vars.ans = v;
      if (name) { vars[name] = v; try { const o = {}; Object.keys(vars).forEach((k) => { if (!['pi', 'π', 'ans'].includes(k)) o[k] = vars[k]; }); localStorage.setItem('rm-calc-vars', JSON.stringify(o)); } catch (e) { /* ok */ } }
      return { v, name };
    }
  };

  // campos de resposta aceitam contas: "=255/0,09/1000" ou "255/0,09/1000"
  const baseParse = RM.parse;
  RM.parse = function (s) {
    const v = baseParse(s);
    if (!isNaN(v)) return v;
    if (s === null || s === undefined) return NaN;
    const str = String(s).trim().replace(/^=/, '');
    if (!/[-+*/×÷^()a-zπ√]/i.test(str)) return NaN;
    try { return evaluate(str); } catch (e) { return NaN; }
  };

  /* ================= fórmulas ================= */
  const eq = (s) => '<div class="eq">' + s + '</div>';
  const FORM = {
    reacoes: { t: 'Reações de apoio', h:
      eq('ΣFx = 0 &nbsp;·&nbsp; ΣFy = 0 &nbsp;·&nbsp; ΣM = 0 (anti-horário +)') +
      '<ul class="tight"><li>Apoio móvel: 1 reação · fixo: 2 · engaste: 3.</li>' +
      '<li>Faça ΣM no apoio que tem mais incógnitas (elas somem).</li>' +
      '<li>Momento de força = força × distância perpendicular. Força ↑ à direita do ponto ⇒ +; força ↓ à direita ⇒ −.</li>' +
      '<li>Força horizontal: braço = distância vertical. Força → acima do ponto ⇒ horário (−).</li></ul>' +
      eq('Carga uniforme: R = q·L, no meio (L/2)') +
      eq('Carga triangular: R = q·L/2, a L/3 do lado maior') +
      '<p class="small">Trapezoidal = retângulo + triângulo. Resultante = área da carga, no centroide dela. Confira: soma das reações = soma das cargas.</p>' },
    viga: { t: 'Vigas: V, M e momento máximo', h:
      '<ul class="tight"><li>Ande da esquerda para a direita. Força ↑ faz V subir; força ↓ faz V descer.</li>' +
      '<li>Carga uniforme q: V cai q por metro (reta). Sem carga: V constante.</li>' +
      '<li>M muda a <b>área do diagrama de V</b>: M<sub>fim</sub> = M<sub>início</sub> + área de V.</li>' +
      '<li>M positivo = viga “sorrindo” (tracionada embaixo). Ponta livre e rótula: M = 0.</li></ul>' +
      eq('Trecho com q (x medido do início do trecho): M(x) = M₀ + V₀·x − q·x²/2') +
      eq('V = 0 em x₀ = V₀ / q &nbsp;⇒&nbsp; M<sub>máx</sub> = M₀ + V₀² / (2q)') +
      '<p class="small">V₀ = cortante <b>logo depois</b> do início do trecho (já com a reação dali).</p>' +
      eq('Biapoiada só com q: M<sub>máx</sub> = qL²/8 (no meio) · carga P no meio: PL/4') +
      eq('Balanço de comprimento a: M<sub>apoio</sub> = −P·a (carga na ponta) ou −q·a²/2') +
      '<p class="small"><b>Parábola “pendurada”</b>: num vão com q e momentos M₁ e M₂ nos apoios, ligue M₁ a M₂ com uma reta e pendure qL²/8 no meio.</p>' +
      '<p class="small"><b>Gerber</b>: separe na rótula; resolva primeiro a parte que não para em pé sozinha; passe a força da rótula invertida para a outra parte. Confira M = 0 na rótula.</p>' +
      '<p class="small">“Momento máximo” na prova: compare os picos dos vãos (V = 0) com os momentos nos apoios e responda o maior em módulo.</p>' },
    portico: { t: 'Pórticos', h:
      '<ul class="tight"><li>Reações: mesmas 3 equações (ΣFx, ΣFy, ΣM).</li>' +
      '<li>Em cada barra, “ande” do 1º nó para o 2º: V e M como na viga.</li>' +
      '<li><b>N</b> = soma das forças na direção da barra, de um lado do corte. Pilar: N ≈ reação vertical do pé (comprimido se a reação sobe).</li>' +
      '<li><b>No canto</b> (nó rígido) o momento que chega por uma barra continua na outra, com o mesmo valor.</li>' +
      '<li>Carga horizontal no pilar: V do pilar = reação horizontal; M cresce linearmente com a altura.</li></ul>' +
      eq('M no canto = (força horizontal) × (altura) ± (força vertical) × (braço)') },
    trelica: { t: 'Treliças (nós e seções)', h:
      eq('Isostática: 2·n = b + r (n nós, b barras, r reações)') +
      '<ol class="tight"><li>Reações.</li><li>Barras desconhecidas desenhadas <b>saindo do nó</b> (tração). Resultado + = tração, − = compressão.</li>' +
      '<li>cos e sen <b>com sinal</b>, olhando do nó para a outra ponta: direita +, esquerda −, cima +, baixo −.</li>' +
      '<li>Comece pela equação com <b>1 incógnita</b> (ΣFy se a outra barra é horizontal).</li>' +
      '<li>Barra já calculada entra com o sinal que deu (ex.: (−1,25)·(−0,6)).</li></ol>' +
      eq('Componentes: Fx = N·cos θ · Fy = N·sen θ &nbsp;|&nbsp; cos = Δx/L · sen = Δy/L · L = √(Δx² + Δy²)') +
      '<p class="small">3-4-5: sen 0,8 / cos 0,6 · 45°: 0,707 · 60°: sen 0,866 / cos 0,5.</p>' +
      '<p class="small"><b>Seções (Ritter)</b>: corte 3 barras e faça ΣM no ponto onde 2 delas se cruzam ⇒ sai a 3ª direto.</p>' +
      '<p class="small"><b>Barra nula</b>: nó sem carga e sem apoio com 2 barras não alinhadas ⇒ ambas 0; com 3 barras e 2 alinhadas ⇒ a 3ª é 0.</p>' +
      '<p class="small"><b>Sinais de cabeça</b>: biapoiada com carga ↓ ⇒ banzo de cima comprime, de baixo traciona (balanço: inverte). Diagonal que sai do apoio até o topo costuma comprimir.</p>' },
    axial: { t: 'Tensão e deformação (axial)', h:
      eq('σ = N / A') + eq('ε = σ / E &nbsp;(sem unidade: × 100 = %, × 1000 = ‰)') + eq('δ = ε · L = N·L / (E·A) &nbsp;(unidade de comprimento)') +
      '<ul class="tight"><li>N &gt; 0 (tração) ⇒ alongamento; N &lt; 0 (compressão) ⇒ encurtamento.</li>' +
      '<li>σ e E na <b>mesma unidade</b> antes de dividir.</li>' +
      '<li>Barra inclinada: L = √(Δx² + Δy²).</li>' +
      '<li>Barra com trechos: δ<sub>total</sub> = Σ N<sub>i</sub>·L<sub>i</sub> / (E<sub>i</sub>·A<sub>i</sub>).</li></ul>' },
    sapata: { t: 'Pilar, placa e sapata', h:
      eq('Pilar: σ = P / A<sub>pilar</sub>') + eq('Placa: σ = P / (lado × lado)') +
      eq('Peso da sapata por m²: q = γ · t') + eq('Área da sapata: A = P / (σ<sub>adm,solo</sub> − γ·t) &nbsp;⇒&nbsp; lado = √A') +
      '<p class="small">kN/m² = kPa; ÷ 1000 = MPa. Compare com o limite (escoamento do aço, admissível do solo).</p>' },
    mohr: { t: 'Estado plano e círculo de Mohr', h:
      eq('Centro: C = (σx + σy) / 2') + eq('Raio: R = √[ ((σx − σy)/2)² + τxy² ]') +
      eq('σ<sub>máx</sub> = C + R · σ<sub>mín</sub> = C − R · τ<sub>máx</sub> = R (com σ = C)') +
      eq('tg 2θp1 = 2·τxy / (σx − σy) · θp2 = θp1 + 90°') +
      eq('Planos de τmáx: θc = θp ± 45° (tg 2θc = −(σx − σy) / 2τxy)') +
      '<ul class="tight"><li>Convenção da professora: X = (σx ; τxy) e Y = (σy ; −τxy), τ positivo para cima.</li>' +
      '<li>No círculo o ângulo aparece dobrado (2θ).</li>' +
      '<li>Tração +, compressão −. Só carga axial (τ = 0): C = R = σx/2, τmáx = |σx|/2 a 45°.</li></ul>' },
    inercia: { t: 'Centroide e momento de inércia', h:
      eq('x̄ = Σ(A·x) / ΣA · ȳ = Σ(A·y) / ΣA') +
      eq('Ix = Σ (Ixc + A·dy²) com dy = y<sub>peça</sub> − ȳ · Iy = Σ (Iyc + A·dx²)') +
      '<table class="tbl small"><tr><th>Peça</th><th>Área</th><th>Centroide</th><th>Ixc</th><th>Iyc</th></tr>' +
      '<tr><td>Retângulo b × h</td><td>b·h</td><td>b/2 ; h/2</td><td>b·h³/12</td><td>h·b³/12</td></tr>' +
      '<tr><td>Triângulo retângulo</td><td>b·h/2</td><td>b/3 ; h/3 (do ângulo reto)</td><td>b·h³/36</td><td>h·b³/36</td></tr>' +
      '<tr><td>Círculo (raio r)</td><td>π·r²</td><td>centro</td><td>π·r⁴/4</td><td>π·r⁴/4</td></tr></table>' +
      '<ul class="tight"><li><b>Furo / recorte</b>: área e momentos com sinal −.</li>' +
      '<li>Peça centrada no eixo (furo concêntrico): d = 0 ⇒ não tem A·d².</li>' +
      '<li>O d é sempre até o centroide da <b>seção inteira</b> (ȳ), não até a origem.</li>' +
      '<li>Confira x̄ e ȳ por simetria antes de calcular.</li></ul>' },
    unidades: { t: 'Unidades (onde se perde ponto)', h:
      '<ul class="tight"><li>1 cm² = 10⁻⁴ m² · 1 mm² = 10⁻⁶ m²</li><li>kN/m² = kPa · 1 MPa = 1000 kPa · 1 GPa = 1000 MPa</li>' +
      '<li>1 cm⁴ = 10⁻⁸ m⁴</li><li>δ em m × 1000 = mm · ε × 100 = % · ε × 1000 = ‰</li></ul>' }
  };
  const ORDER = ['reacoes', 'viga', 'portico', 'trelica', 'axial', 'sapata', 'mohr', 'inercia', 'unidades'];
  const BYKIND = {
    viga: ['viga', 'reacoes'], vigacalc: ['viga', 'reacoes'],
    portico: ['portico', 'viga', 'reacoes'], porticocalc: ['portico', 'viga', 'reacoes'],
    trelica: ['trelica', 'reacoes'], trelcalc: ['trelica', 'reacoes'],
    trelax: ['trelica', 'axial', 'unidades'], axial: ['axial', 'unidades'],
    sapata: ['sapata', 'axial', 'unidades'], tensao: ['mohr'], mohr: ['mohr'], inercia: ['inercia']
  };
  const BYPAGE = { 'vigas.html': 'viga', 'porticos.html': 'portico', 'trelicas.html': 'trelica', 'tensoes.html': 'mohr', 'secoes.html': 'inercia' };
  RM.FORMULAS = FORM;
  RM.formulaBox = function (kind) {
    const keys = BYKIND[kind];
    if (!keys) return '';
    return '<details class="fml"><summary>📐 Fórmulas desta questão</summary>' +
      keys.map((k) => '<div class="fml-sec"><div class="eq-t">' + FORM[k].t + '</div>' + FORM[k].h + '</div>').join('') + '</details>';
  };

  /* ================= painel flutuante ================= */
  RM.initTools = function (page) {
    if (document.getElementById('rmDock')) return;
    const dock = document.createElement('div');
    dock.id = 'rmDock';
    dock.innerHTML =
      '<div class="dock-btns"><button class="btn sm" data-open="calc" title="Calculadora (Alt+C)">🧮 Calculadora</button><button class="btn sm" data-open="form" title="Fórmulas (Alt+F)">📐 Fórmulas</button></div>' +
      '<div class="dock-panel hide" id="rmPanel">' +
      '<div class="dock-head"><div class="dock-tabs"><button data-tab="calc">Calculadora</button><button data-tab="form">Fórmulas</button><button data-tab="note">Rascunho</button></div><button class="dock-x" title="Fechar">✕</button></div>' +
      '<div class="dock-body" data-body="calc">' +
      '<div class="calc-hist" id="cHist"></div>' +
      '<input id="cIn" type="text" autocomplete="off" spellcheck="false" placeholder="ex.: 255/(63,28e-4)/1000  ou  a = 3,5">' +
      '<div class="calc-keys">' + ['√(', '^2', '^', '(', ')', 'π', 'sen(', 'cos(', 'tg(', 'arctg(', 'e-4', 'ans'].map((k) => '<button data-k="' + k + '">' + k.replace('(', '') + '</button>').join('') + '</div>' +
      '<p class="small muted" style="margin:6px 0 0">Enter calcula · ↑ repete a última · vírgula ou ponto · ângulos em graus · <b>x = …</b> guarda variável · clique no resultado para copiar. Nos campos de resposta você também pode digitar a conta (ex.: <code>6,72/33,6e-4/1000</code>).</p>' +
      '<div id="cVars" class="small muted"></div></div>' +
      '<div class="dock-body hide" data-body="form"><select id="fSel">' + ORDER.map((k) => '<option value="' + k + '">' + FORM[k].t + '</option>').join('') + '<option value="all">Tudo</option></select><div id="fOut"></div></div>' +
      '<div class="dock-body hide" data-body="note"><textarea id="nTxt" rows="14" placeholder="Rascunho: anote valores, listinha de barras, etc. (fica salvo neste navegador)"></textarea><button class="btn sm" id="nClr">Limpar rascunho</button></div>' +
      '</div>';
    document.body.appendChild(dock);
    const $ = (s) => dock.querySelector(s);
    const panel = $('#rmPanel');
    const store = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* ok */ } };
    const read = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };

    function tab(name) {
      dock.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === name));
      dock.querySelectorAll('[data-body]').forEach((b) => b.classList.toggle('hide', b.dataset.body !== name));
      store('rm-dock-tab', name);
      if (name === 'calc') setTimeout(() => $('#cIn').focus(), 0);
    }
    function open(name) { panel.classList.remove('hide'); dock.classList.add('open'); store('rm-dock-open', '1'); tab(name || read('rm-dock-tab') || 'calc'); }
    function close() { panel.classList.add('hide'); dock.classList.remove('open'); store('rm-dock-open', ''); }
    dock.querySelectorAll('[data-open]').forEach((b) => { b.onclick = () => (dock.classList.contains('open') && (read('rm-dock-tab') === b.dataset.open) ? close() : open(b.dataset.open)); });
    dock.querySelectorAll('[data-tab]').forEach((b) => { b.onclick = () => tab(b.dataset.tab); });
    $('.dock-x').onclick = close;
    document.addEventListener('keydown', (e) => {
      if (e.altKey && (e.key === 'c' || e.key === 'C')) { e.preventDefault(); open('calc'); }
      if (e.altKey && (e.key === 'f' || e.key === 'F')) { e.preventDefault(); open('form'); }
    });

    // calculadora
    const hist = [];
    let back = -1;
    try { JSON.parse(read('rm-calc-hist') || '[]').forEach((h) => hist.push(h)); } catch (e) { /* ok */ }
    const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    function drawHist() {
      $('#cHist').innerHTML = hist.slice(-40).map((h) => '<div class="ch' + (h.err ? ' err' : '') + '"><span class="ce">' + esc(h.e) + '</span>' +
        (h.err ? '<span class="cr">' + esc(h.err) + '</span>' : '<button class="cr" data-v="' + esc(h.r) + '" title="Copiar">= ' + esc(h.r) + '</button>') + '</div>').join('') || '<div class="small muted">As contas aparecem aqui.</div>';
      $('#cHist').scrollTop = 1e6;
      $('#cHist').querySelectorAll('[data-v]').forEach((b) => { b.onclick = () => { const v = b.dataset.v; if (navigator.clipboard) navigator.clipboard.writeText(v).then(() => RM.toast && RM.toast('Copiado: ' + v), () => {}); const inp = $('#cIn'); inp.value += v; inp.focus(); }; });
      const vs = Object.keys(vars).filter((k) => !['pi', 'π'].includes(k));
      $('#cVars').innerHTML = vs.length ? 'Variáveis: ' + vs.map((k) => k + ' = ' + fmtCalc(vars[k])).join(' · ') + ' <a href="#" id="cVclr">limpar</a>' : '';
      const vc = $('#cVclr'); if (vc) vc.onclick = (e) => { e.preventDefault(); Object.keys(vars).forEach((k) => { if (!['pi', 'π'].includes(k)) delete vars[k]; }); vars.ans = 0; store('rm-calc-vars', '{}'); hist.length = 0; store('rm-calc-hist', '[]'); drawHist(); };
    }
    $('#cIn').addEventListener('keydown', (e) => {
      const inp = e.target;
      if (e.key === 'Enter') {
        const line = inp.value.trim(); if (!line) return;
        try { const r = RM.calc.run(line); hist.push({ e: line, r: fmtCalc(r.v) }); }
        catch (err) { hist.push({ e: line, err: err.message }); }
        while (hist.length > 60) hist.shift();
        store('rm-calc-hist', JSON.stringify(hist));
        inp.value = ''; back = -1; drawHist();
      } else if (e.key === 'ArrowUp') {
        const ok = hist.filter((h) => !h.err); if (!ok.length) return;
        back = Math.min(back + 1, ok.length - 1); inp.value = ok[ok.length - 1 - back].e; e.preventDefault();
      } else if (e.key === 'Escape') close();
    });
    dock.querySelectorAll('[data-k]').forEach((b) => { b.onclick = () => { const inp = $('#cIn'); inp.value += b.dataset.k; inp.focus(); }; });
    drawHist();

    // fórmulas
    const fsel = $('#fSel');
    const showF = () => { const k = fsel.value; $('#fOut').innerHTML = (k === 'all' ? ORDER : [k]).map((x) => '<div class="fml-sec"><div class="eq-t">' + FORM[x].t + '</div>' + FORM[x].h + '</div>').join(''); store('rm-dock-form', k); };
    fsel.value = BYPAGE[page] || read('rm-dock-form') || 'reacoes';
    fsel.onchange = showF; showF();

    // rascunho
    const nt = $('#nTxt');
    nt.value = read('rm-notes') || '';
    nt.oninput = () => store('rm-notes', nt.value);
    $('#nClr').onclick = () => { nt.value = ''; store('rm-notes', ''); };

    if (read('rm-dock-open')) open();
  };
})(window);
