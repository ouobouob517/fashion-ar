// 參數化紙娃娃：依身形（肩/胸/腰/臀寬）即時畫出人物與衣服輪廓。
// renderDoll(opts) 回傳 SVG 字串。

const SKINS = ['#fbe3d2', '#f3cfb0', '#e5b28c', '#c98e65', '#9c6644', '#6b4430'];
const HAIR_COLORS = ['#1f1b1a', '#4a3226', '#8a5a3b', '#c9a06b', '#9a9a9a', '#b0465a'];
const PALETTE = ['#f4f1ec', '#d9d4cf', '#b9bcc2', '#5d6068', '#2b2d33', '#c9b49a', '#8a6a4f',
                 '#7a8b6f', '#3f5a7a', '#9fb8d6', '#c86b5a', '#e9c46a', '#b88a6a', '#6d4c7d'];
const PATTERNS = { solid: '素色', stripe: '直條紋', check: '格紋', dot: '點點' };
const EXTRAS = {
  hat: { none: '不戴', beanie: '毛帽', cap: '棒球帽' },
  glasses: { none: '不戴', round: '圓框眼鏡', square: '方框眼鏡' },
  bag: { none: '不背', cross: '斜背包', tote: '托特包' },
  shoes: { sneaker: '球鞋', boot: '短靴', loafer: '樂福鞋' },
};
const HAIR_STYLES = { short: '短髮', long: '長髮', bun: '包頭' };

let _dollSeq = 0;

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const f = (c) => Math.max(0, Math.min(255, Math.round(amt < 0 ? c * (1 + amt) : c + (255 - c) * amt)));
  return '#' + [f(r), f(g), f(b)].map((c) => c.toString(16).padStart(2, '0')).join('');
}
const lerp = (a, b, t) => a + (b - a) * Math.max(0, Math.min(1, t));
const smooth = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };

// 依節點做平滑插值
function knotFn(knots) {
  return (y) => {
    if (y <= knots[0][0]) return knots[0][1];
    for (let i = 1; i < knots.length; i++) {
      if (y <= knots[i][0]) {
        const [y0, v0] = knots[i - 1], [y1, v1] = knots[i];
        const t = (y - y0) / (y1 - y0);
        return v0 + (v1 - v0) * (1 - Math.cos(Math.PI * t)) / 2;
      }
    }
    return knots[knots.length - 1][1];
  };
}

function geometry(bodyId) {
  const b = BODIES[bodyId] || BODIES.H;
  const { S, C, W, Hp } = b;
  const cx = 150;
  const Y = { neck: 150, shoulder: 172, chest: 205, waist: 262, hip: 318, crotch: 350, knee: 462, ankle: 578 };
  const bw = knotFn([[138, 11], [148, 13], [158, S * 0.62], [166, S - 4], [174, S], [205, C], [262, W], [318, Hp], [350, Hp - 3]]);
  const legC = 21 + (Hp - 48) * 0.35;
  const legO = knotFn([[Y.hip, Hp], [Y.crotch + 12, Hp - 3], [Y.knee, legC + 14], [Y.ankle, legC + 9.5]]);
  const legI = knotFn([[Y.hip, 1.5], [Y.crotch, 1.5], [Y.crotch + 30, 4], [Y.knee, legC - 12], [Y.ankle, legC - 9]]);
  const arm = [
    [cx + S - 7, 174],
    [cx + Math.max(S + 3, W + 12, C + 7), 262],
    [cx + Math.max(S + 6, Hp + 11, W + 15), 334],
  ];
  return { b, S, C, W, Hp, cx, Y, bw, legC, legO, legI, arm };
}

// 對稱軀幹：從 y0 到 y1，半寬 wfn(y)
function torsoPath(g, y0, y1, wfn, open) {
  const step = 3, R = [], L = [];
  for (let y = y0; y <= y1 + 0.01; y += step) {
    const w = wfn(y);
    R.push([g.cx + w, y]);
    L.push([g.cx - w, y]);
  }
  if (!open) {
    const pts = R.concat(L.reverse());
    return 'M' + pts.map((p) => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join('L') + 'Z';
  }
  // 前開襟：兩片，中間留縫 open(y)
  const side = (sgn) => {
    const o = [], i = [];
    for (let y = y0; y <= y1 + 0.01; y += step) {
      o.push([g.cx + sgn * wfn(y), y]);
      i.push([g.cx + sgn * open(y), y]);
    }
    const pts = o.concat(i.reverse());
    return 'M' + pts.map((p) => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join('L') + 'Z';
  };
  return side(1) + side(-1);
}

// 一條腿（含左右鏡像）：outer(y)、inner(y) 為距中心的距離
function legsPath(g, y0, y1, outer, inner) {
  const one = (sgn) => {
    const o = [], i = [];
    for (let y = y0; y <= y1 + 0.01; y += 3) {
      o.push([g.cx + sgn * outer(y), y]);
      i.push([g.cx + sgn * Math.max(1, inner(y)), y]);
    }
    const pts = o.concat(i.reverse());
    return 'M' + pts.map((p) => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join('L') + 'Z';
  };
  return one(1) + one(-1);
}

// 沿手臂中心線長出袖子/手臂（左右鏡像），t1 為長度比例（0~1），widths 為肩/肘/腕半寬
function armPath(g, t1, widths, shift = 0) {
  const P = g.arm.map((p, i) => [p[0] + (i === 0 ? shift : shift * 0.4), p[1]]);
  const samples = [];
  const N = 24;
  for (let k = 0; k <= N; k++) {
    const t = (k / N) * t1;
    const seg = t < 0.5 ? 0 : 1, lt = t < 0.5 ? t / 0.5 : (t - 0.5) / 0.5;
    const a = P[seg], c = P[seg + 1];
    const x = lerp(a[0], c[0], lt), y = lerp(a[1], c[1], lt);
    const w = t < 0.5 ? lerp(widths[0], widths[1], t / 0.5) : lerp(widths[1], widths[2], (t - 0.5) / 0.5);
    const dx = c[0] - a[0], dy = c[1] - a[1], len = Math.hypot(dx, dy);
    samples.push({ x, y, nx: -dy / len, ny: dx / len, w });
  }
  const one = (sgn) => {
    const L = samples.map((s) => [s.x + s.nx * s.w, s.y + s.ny * s.w]);
    const R = samples.map((s) => [s.x - s.nx * s.w, s.y - s.ny * s.w]).reverse();
    const pts = L.concat(R).map((p) => [sgn > 0 ? p[0] : 2 * g.cx - p[0], p[1]]);
    return 'M' + pts.map((p) => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join('L') + 'Z';
  };
  const cap = (sgn) => {
    const x = sgn > 0 ? P[0][0] : 2 * g.cx - P[0][0];
    return `M${x - widths[0]},${P[0][1]}a${widths[0]},${widths[0]} 0 1 1 ${widths[0] * 2},0a${widths[0]},${widths[0]} 0 1 1 ${-widths[0] * 2},0Z`;
  };
  const end = samples[samples.length - 1];
  return { d: one(1) + one(-1) + cap(1) + cap(-1), end: { x: end.x, y: end.y, w: end.w, nx: end.nx, ny: end.ny } };
}

function cuffPath(g, end, h) {
  // 袖口/褲口：在末端畫一段短帶
  const one = (sgn) => {
    const ex = sgn > 0 ? end.x : 2 * g.cx - end.x;
    return `M${ex - end.w},${end.y - h}h${end.w * 2}v${h}h${-end.w * 2}Z`;
  };
  return one(1) + one(-1);
}

// ---------- 衣服 ----------
// 每件回傳 { svg, outer(y) | null, hem, waist }
function garmentDefs() {
  return {
    base_top(g, f, st) {
      const w = (y) => g.bw(y) + 1.5;
      const sl = armPath(g, 0.32, [11, 10, 9]);
      return { svg: `<path d="${sl.d}" fill="${f}" ${st}/><path d="${torsoPath(g, 147, 300, w)}" fill="${f}" ${st}/>`,
               outer: w, hem: 300 };
    },
    base_bottom(g, f, st) {
      const w = (y) => g.bw(y) + 2;
      const o = (y) => g.legO(y) + 2, i = (y) => g.legI(y) - 2;
      return { svg: `<path d="${legsPath(g, g.Y.hip, 385, o, i)}" fill="${f}" ${st}/><path d="${torsoPath(g, 270, 352, w)}" fill="${f}" ${st}/>`,
               outer: w, waist: 270 };
    },
    t1(g, f, st, dk) {
      const w = (y) => g.bw(y) + 3;
      const sl = armPath(g, 1, [12.5, 10, 8.5]);
      return { svg: `<path d="${sl.d}" fill="${f}" ${st}/><path d="${torsoPath(g, 146, 312, w)}" fill="${f}" ${st}/>
        <path d="M${g.cx - 14},148 Q${g.cx},162 ${g.cx + 14},148" fill="none" stroke="${dk}" stroke-width="2"/>`,
        outer: w, hem: 312, tuckable: true };
    },
    t2(g, f, st, dk) {
      const box = Math.max(g.S, g.C, g.W) + 8;
      const w = (y) => Math.max(g.bw(y) + 6, box * smooth((y - 156) / 22));
      const sl = armPath(g, 1, [15, 13, 12]);
      const hood = `<path d="M${g.cx - 30},162 Q${g.cx - 34},128 ${g.cx},124 Q${g.cx + 34},128 ${g.cx + 30},162 Z" fill="${f}" ${st}/>`;
      return { svg: `${hood}<path d="${sl.d}" fill="${f}" ${st}/><path d="${cuffPath(g, sl.end, 10)}" fill="${dk}" opacity=".35"/>
        <path d="${torsoPath(g, 146, 274, w)}" fill="${f}" ${st}/>
        <rect x="${g.cx - box}" y="262" width="${box * 2}" height="12" fill="${dk}" opacity=".25"/>
        <path d="M${g.cx - 7},156v40M${g.cx + 7},156v38" stroke="${dk}" stroke-width="1.6"/>`,
        outer: w, hem: 274 };
    },
    t3(g, f, st, dk) {
      const top = Math.max(g.S, g.C) + 7, bot = Math.max(g.S, g.C, g.W, g.Hp) + 13;
      const w = (y) => y < 178 ? Math.max(g.bw(y) + 7, top * smooth((y - 156) / 22)) : lerp(top, bot, (y - 178) / 220);
      const sl = armPath(g, 1, [15, 14, 13]);
      const hood = `<path d="M${g.cx - 30},162 Q${g.cx - 34},128 ${g.cx},124 Q${g.cx + 34},128 ${g.cx + 30},162 Z" fill="${f}" ${st}/>`;
      return { svg: `${hood}<path d="${sl.d}" fill="${f}" ${st}/><path d="${cuffPath(g, sl.end, 10)}" fill="${dk}" opacity=".3"/>
        <path d="${torsoPath(g, 146, 405, w)}" fill="${f}" ${st}/>
        <path d="M${g.cx - 30},300h60l8,40h-76Z" fill="none" stroke="${dk}" stroke-width="1.4"/>
        <path d="M${g.cx - 7},156v40M${g.cx + 7},156v38" stroke="${dk}" stroke-width="1.6"/>`,
        outer: w, hem: 405 };
    },
    x1(g, f, st, dk) {
      const w = (y) => g.bw(y) + 2 - 8 * Math.exp(-(((y - 268) / 24) ** 2));
      const sl = armPath(g, 1, [12, 9.5, 8]);
      let wr = '';
      for (let y = 240; y <= 300; y += 9) {
        const ww = w(y);
        wr += `M${g.cx - ww + 2},${y} Q${g.cx},${y + 7} ${g.cx + ww - 2},${y - 2}`;
      }
      return { svg: `<path d="${sl.d}" fill="${f}" ${st}/><path d="${torsoPath(g, 146, 318, w)}" fill="${f}" ${st}/>
        <path d="${wr}" fill="none" stroke="${dk}" stroke-width="1.6"/>
        <path d="M${g.cx - 14},148 Q${g.cx},162 ${g.cx + 14},148" fill="none" stroke="${dk}" stroke-width="2"/>`,
        outer: w, hem: 318, tuckable: true };
    },
    x3(g, f, st, dk) {
      const w = (y) => g.bw(y) + 3;
      const sl = armPath(g, 0.42, [14, 12, 11]);
      const px = g.S + 14;
      const puff = (sgn) => `<ellipse cx="${g.cx + sgn * px}" cy="168" rx="32" ry="25" fill="${f}" ${st}/>
        <path d="M${g.cx + sgn * (px - 20)},152 q${sgn * 10},16 0,32 M${g.cx + sgn * px},145 v46 M${g.cx + sgn * (px + 20)},152 q${-sgn * 10},16 0,32" fill="none" stroke="${dk}" stroke-width="1.3"/>`;
      return { svg: `<path d="${sl.d}" fill="${f}" ${st}/><path d="${torsoPath(g, 146, 292, w)}" fill="${f}" ${st}/>${puff(1)}${puff(-1)}`,
        outer: (y) => (y > 145 && y < 193 ? Math.max(w(y), px + 32 * Math.sqrt(Math.max(0, 1 - ((y - 168) / 25) ** 2))) : w(y)),
        hem: 292, tuckable: true };
    },
    p1(g, f, st, dk) {
      const w = (y) => g.bw(y) + 3;
      const o = (y) => Math.max(g.legO(y) + 3, g.legC + 19), i = (y) => Math.min(g.legI(y) - 3, g.legC - 19);
      return { svg: `<path d="${legsPath(g, g.Y.hip - 4, 580, o, i)}" fill="${f}" ${st}/><path d="${torsoPath(g, 266, 356, w)}" fill="${f}" ${st}/>
        <rect x="${g.cx - w(270)}" y="266" width="${w(270) * 2}" height="8" fill="${dk}" opacity=".25"/>
        <path d="M${g.cx},274v52" stroke="${dk}" stroke-width="1.3"/>`,
        outer: w, waist: 266 };
    },
    p2(g, f, st, dk) {
      const w = (y) => g.bw(y) + 3;
      const o = (y) => Math.max(g.legO(y) + 5, lerp(g.Hp, g.legC + 31, (y - g.Y.hip) / 120));
      const i = (y) => Math.min(g.legI(y) - 4, g.legC - 30);
      const pl = (sgn) => `M${g.cx + sgn * (g.legC + 2)},262 L${g.cx + sgn * (g.legC + 3)},586`;
      return { svg: `<path d="${legsPath(g, g.Y.hip - 4, 588, o, i)}" fill="${f}" ${st}/><path d="${torsoPath(g, 252, 356, w)}" fill="${f}" ${st}/>
        <rect x="${g.cx - w(256)}" y="252" width="${w(256) * 2}" height="9" fill="${dk}" opacity=".25"/>
        <path d="${pl(1)}${pl(-1)}" stroke="${dk}" stroke-width="1.2" opacity=".7"/>`,
        outer: w, waist: 252 };
    },
    p3(g, f, st, dk) {
      const bulge = (y) => 17 * Math.sin(Math.PI * Math.max(0, Math.min(1, (y - 300) / 270)));
      const w = (y) => g.bw(y) + 4 + (y > 290 ? 6 * smooth((y - 290) / 40) : 0);
      const o = (y) => y > 545 ? lerp(g.legO(545) + 4 + bulge(545), g.legC + 11, (y - 545) / 25) : g.legO(y) + 4 + bulge(y);
      const i = (y) => y > 545 ? lerp(g.legI(545) - 3 - bulge(545) * 0.5, g.legC - 11, (y - 545) / 25) : g.legI(y) - 3 - bulge(y) * 0.5;
      const cuff = (sgn) => `M${g.cx + sgn * (g.legC - 11)},566h${sgn * 22}v12h${-sgn * 22}Z`;
      return { svg: `<path d="${legsPath(g, g.Y.hip - 4, 578, o, i)}" fill="${f}" ${st}/><path d="${torsoPath(g, 268, 358, w)}" fill="${f}" ${st}/>
        <rect x="${g.cx - w(272)}" y="268" width="${w(272) * 2}" height="8" fill="${dk}" opacity=".25"/>
        <path d="${cuff(1)}${cuff(-1)}" fill="${dk}" opacity=".35"/>`,
        outer: (y) => Math.max(w(y), y > g.Y.hip ? o(y) : 0), waist: 268 };
    },
    x2(g, f, st, dk) {
      const w = (y) => g.bw(y) + 1.5;
      const o = (y) => g.legO(y) + 1.5, i = (y) => g.legI(y) - 1.5;
      return { svg: `<path d="${legsPath(g, g.Y.hip - 4, 576, o, i)}" fill="${f}" ${st}/><path d="${torsoPath(g, 308, 354, w)}" fill="${f}" ${st}/>
        <rect x="${g.cx - w(312)}" y="308" width="${w(312) * 2}" height="7" fill="${dk}" opacity=".45"/>`,
        outer: w, waist: 308 };
    },
    j1(g, f, st, dk) {
      const wide = g.S + 15, low = Math.max(g.C, g.W, g.Hp) + 7;
      const w = (y) => y < 180 ? Math.max(g.bw(y) + 5, wide * smooth((y - 150) / 26)) : Math.max(g.bw(y) + 6, lerp(wide, low, (y - 180) / 50));
      const open = (y) => y < 246 ? lerp(15, 1.5, (y - 146) / 100) : 1.5;
      const sl = armPath(g, 1, [17, 13, 11.5], 10);
      const lap = (sgn) => `M${g.cx + sgn * 15},150 L${g.cx + sgn * 31},176 L${g.cx + sgn * 22},182 L${g.cx + sgn * 2},246 Z`;
      return { svg: `<path d="${sl.d}" fill="${f}" ${st}/><path d="${torsoPath(g, 146, 336, w, open)}" fill="${f}" ${st}/>
        <path d="${lap(1)}${lap(-1)}" fill="${dk}" opacity=".3"/>
        <path d="M${g.cx - wide + 6},160 L${g.cx - wide - 2},180 M${g.cx + wide - 6},160 L${g.cx + wide + 2},180" stroke="${dk}" stroke-width="1.4"/>
        <circle cx="${g.cx + 4}" cy="262" r="3.5" fill="${dk}"/>`,
        outer: w };
    },
    j2(g, f, st, dk) {
      const w = (y) => g.bw(y) + 6 + (y < 230 ? 3 * smooth((y - 170) / 30) : 0) - 2 * Math.exp(-(((y - 262) / 12) ** 2));
      const sl = armPath(g, 1, [14, 12, 10.5]);
      return { svg: `<path d="${sl.d}" fill="${f}" ${st}/><path d="${cuffPath(g, sl.end, 10)}" fill="${dk}" opacity=".3"/>
        <path d="${torsoPath(g, 140, 294, w)}" fill="${f}" ${st}/>
        <rect x="${g.cx - w(262)}" y="256" width="${w(262) * 2}" height="11" fill="${dk}" opacity=".3"/>
        <rect x="${g.cx - w(290)}" y="284" width="${w(290) * 2}" height="10" fill="${dk}" opacity=".2"/>
        <path d="M${g.cx},144v150" stroke="${dk}" stroke-width="1.6"/>
        <path d="M${g.cx - 17},140h34v10h-34Z" fill="${dk}" opacity=".25"/>`,
        outer: w };
    },
    c1(g, f, st, dk) {
      const K = Math.max(g.S, g.C, g.W, g.Hp) + 8;
      const w = (y) => y < 182 ? Math.max(g.bw(y) + 6, K * smooth((y - 150) / 30)) : K;
      const open = (y) => y < 244 ? lerp(15, 3, (y - 146) / 98) : 3;
      const sl = armPath(g, 1, [15, 13.5, 12.5]);
      const lap = (sgn) => `M${g.cx + sgn * 15},150 L${g.cx + sgn * 32},180 L${g.cx + sgn * 24},186 L${g.cx + sgn * 3},244 Z`;
      return { svg: `<path d="${sl.d}" fill="${f}" ${st}/><path d="${torsoPath(g, 146, 492, w, open)}" fill="${f}" ${st}/>
        <path d="${lap(1)}${lap(-1)}" fill="${dk}" opacity=".3"/>
        <path d="M${g.cx - K + 12},330h24M${g.cx + K - 36},330h24" stroke="${dk}" stroke-width="1.6"/>`,
        outer: w };
    },
    c2(g, f, st, dk) {
      const top = Math.max(g.S, g.C) + 7, cin = g.W + 9, K = Math.max(g.Hp, g.C, g.W) + 9;
      const w = (y) => {
        if (y < 182) return Math.max(g.bw(y) + 6, top * smooth((y - 150) / 30));
        if (y < 262) return Math.max(g.bw(y) + 6, lerp(top, cin, smooth((y - 182) / 80)));
        return lerp(cin, K, smooth((y - 262) / 32));
      };
      const sl = armPath(g, 1, [15, 13.5, 12.5]);
      const bw = w(262) + 2;
      const lap = (sgn) => `M${g.cx + sgn * 15},150 L${g.cx + sgn * 30},178 L${g.cx + sgn * 2},240 Z`;
      return { svg: `<path d="${sl.d}" fill="${f}" ${st}/><path d="${torsoPath(g, 146, 488, w)}" fill="${f}" ${st}/>
        <path d="${lap(1)}${lap(-1)}" fill="${dk}" opacity=".3"/>
        <path d="M${g.cx + 3},240V488" stroke="${dk}" stroke-width="1.4"/>
        <rect x="${g.cx - bw}" y="256" width="${bw * 2}" height="12" rx="2" fill="${shade(f, -0.25)}" ${st}/>
        <rect x="${g.cx - 9}" y="253" width="18" height="18" rx="2" fill="none" stroke="${dk}" stroke-width="2.4"/>
        <path d="M${g.cx + 6},268 l6,42 l8,-2 l-4,-40Z" fill="${shade(f, -0.25)}" ${st}/>`,
        outer: w };
    },
    a1(g, f, st, dk, ctx) {
      const bw = (ctx.waistW || g.W) + 2;
      return { svg: `<rect x="${g.cx - bw}" y="257" width="${bw * 2}" height="9" rx="2" fill="${f}" ${st}/>
        <rect x="${g.cx - 7}" y="254" width="14" height="15" rx="2" fill="none" stroke="#c9a54a" stroke-width="2.6"/>`, outer: null };
    },
    a2(g, f, st, dk) {
      const strip = (x0, y0, x1, y1, wd) => `M${x0 - wd},${y0} L${x0 + wd},${y0} L${x1 + wd},${y1} L${x1 - wd},${y1} Z`;
      const fr = (x, y) => { let s = ''; for (let k = -9; k <= 9; k += 4.5) s += `M${x + k},${y}v8`; return s; };
      return { svg: `<path d="M${g.cx - 26},150 Q${g.cx},128 ${g.cx + 26},150 Q${g.cx + 28},168 ${g.cx},170 Q${g.cx - 28},168 ${g.cx - 26},150Z" fill="${f}" ${st}/>
        <path d="${strip(g.cx - 14, 160, g.cx - 18, 350, 11)}" fill="${f}" ${st}/>
        <path d="${strip(g.cx + 12, 162, g.cx + 15, 332, 11)}" fill="${shade(f, -0.08)}" ${st}/>
        <path d="${fr(g.cx - 18, 350)}${fr(g.cx + 15, 332)}" stroke="${dk}" stroke-width="1.6"/>`, outer: null };
    },
  };
}

const LAYER = { bottom: 1, top: 2, outer: 3, belt: 4, scarf: 5 };

function patternDef(id, color, pattern) {
  const dk = shade(color, -0.22);
  if (pattern === 'stripe')
    return `<pattern id="${id}" width="9" height="9" patternUnits="userSpaceOnUse"><rect width="9" height="9" fill="${color}"/><rect width="3" height="9" fill="${dk}"/></pattern>`;
  if (pattern === 'check')
    return `<pattern id="${id}" width="14" height="14" patternUnits="userSpaceOnUse"><rect width="14" height="14" fill="${color}"/><rect width="14" height="4" fill="${dk}" opacity=".6"/><rect width="4" height="14" fill="${dk}" opacity=".6"/></pattern>`;
  if (pattern === 'dot')
    return `<pattern id="${id}" width="10" height="10" patternUnits="userSpaceOnUse"><rect width="10" height="10" fill="${color}"/><circle cx="5" cy="5" r="1.8" fill="${dk}"/></pattern>`;
  return '';
}

// wear: [{ id, color?, pattern? }]，順序不重要，會依部位自動分層
function renderDoll(opts = {}) {
  const seq = ++_dollSeq;
  const g = geometry(opts.body || 'H');
  const skin = opts.skin || SKINS[1];
  const skinDk = shade(skin, -0.2);
  const hair = opts.hairColor || HAIR_COLORS[0];
  const ex = Object.assign({ hat: 'none', glasses: 'none', bag: 'none', shoes: 'sneaker' }, opts.extras || {});
  const defs = [];
  const G = garmentDefs();

  const wear = (opts.wear || []).filter((w) => ITEMS[w.id]);
  const hasTop = wear.some((w) => ITEMS[w.id].slot === 'top' || (ITEMS[w.id].slot === 'outer' && ['c1', 'c2'].includes(w.id)));
  const hasBottom = wear.some((w) => ITEMS[w.id].slot === 'bottom');
  const list = [];
  if (!hasBottom) list.push({ id: 'base_bottom', slot: 'bottom', color: '#e9e6e1', base: true });
  if (!hasTop) list.push({ id: 'base_top', slot: 'top', color: '#fbfaf8', base: true });
  wear.forEach((w) => list.push({ id: w.id, slot: ITEMS[w.id].slot, color: w.color || ITEMS[w.id].color, pattern: w.pattern || 'solid' }));

  // 上衣是否紮進褲子
  const topW = list.find((w) => w.slot === 'top');
  const botW = list.find((w) => w.slot === 'bottom');
  const tuck = topW && botW && G[topW.id] && ['t1', 'x1', 'x3', 'base_top'].includes(topW.id)
    && ({ p1: 266, p2: 252, p3: 268, base_bottom: 270 }[botW.id] || 999) < 300;
  const order = (w) => {
    let l = LAYER[w.slot] * 10;
    if (tuck && w.slot === 'top') l = 5;
    return l;
  };
  list.sort((a, b) => order(a) - order(b));

  let clothes = '';
  const outers = [];
  const ctx = { waistW: g.W };
  list.forEach((w, i) => {
    let fill = w.color;
    if (w.pattern && w.pattern !== 'solid') {
      const pid = `pt${seq}_${i}`;
      defs.push(patternDef(pid, w.color, w.pattern));
      fill = `url(#${pid})`;
    }
    const dk = shade(w.color, -0.35);
    const st = `stroke="${dk}" stroke-width="1.6" stroke-linejoin="round"`;
    if (w.slot === 'belt') ctx.waistW = Math.max(g.W, ...outers.map((fn) => fn(262)));
    const r = G[w.id](g, fill, st, dk, ctx);
    clothes += `<g class="cloth ${w.base ? 'base' : ''}" data-id="${w.id}">${r.svg}</g>`;
    if (r.outer) outers.push(r.outer);
  });

  // 身體
  const sk = `fill="${skin}" stroke="${skinDk}" stroke-width="1.5"`;
  const arms = armPath(g, 1, [10, 8.5, 6.8]);
  const hand = (sgn) => { const x = sgn > 0 ? arms.end.x : 2 * g.cx - arms.end.x; return `<ellipse cx="${x}" cy="${arms.end.y + 9}" rx="8" ry="10" ${sk}/>`; };
  const legs = legsPath(g, g.Y.hip, g.Y.ankle + 2, g.legO, g.legI);
  const body = `<path d="${arms.d}" ${sk}/>${hand(1)}${hand(-1)}
    <path d="${legs}" ${sk}/>
    <rect x="${g.cx - 11}" y="118" width="22" height="36" ${sk}/>
    <path d="${torsoPath(g, 146, 352, g.bw)}" ${sk}/>`;

  // 鞋
  const shoeCol = { sneaker: '#f7f7f7', boot: '#5a4032', loafer: '#2e2a28' }[ex.shoes] || '#f7f7f7';
  const shoe = (sgn) => {
    const x = g.cx + sgn * g.legC;
    const top = ex.shoes === 'boot' ? 548 : 574;
    return `<path d="M${x - 11},${top} L${x + 11},${top} L${x + 12},592 Q${x + sgn * 22},594 ${x + sgn * 22},600 L${x - sgn * 13},600 Q${x - sgn * 14},592 ${x - 11},590 Z" fill="${shoeCol}" stroke="${shade(shoeCol, -0.4)}" stroke-width="1.5"/>
      ${ex.shoes === 'sneaker' ? `<path d="M${x - 13},596h${sgn > 0 ? 35 : -35}" stroke="#bbb" stroke-width="3"/>` : ''}`;
  };
  const shoes = shoe(1) + shoe(-1);

  // 頭與頭髮
  const hx = g.cx, hy = 88;
  let hairBack = '', hairFront = '';
  const hs = `fill="${hair}" stroke="${shade(hair, -0.3)}" stroke-width="1.2"`;
  if (opts.hairStyle === 'long') hairBack = `<path d="M${hx - 46},80 Q${hx - 50},40 ${hx},38 Q${hx + 50},40 ${hx + 46},80 L${hx + 50},200 Q${hx},214 ${hx - 50},200 Z" ${hs}/>`;
  else if (opts.hairStyle === 'bun') hairBack = `<circle cx="${hx}" cy="36" r="20" ${hs}/><ellipse cx="${hx}" cy="80" rx="46" ry="44" ${hs}/>`;
  else hairBack = `<ellipse cx="${hx}" cy="82" rx="46" ry="46" ${hs}/>`;
  hairFront = `<path d="M${hx - 44},${hy + 6} Q${hx - 48},40 ${hx},40 Q${hx + 48},40 ${hx + 44},${hy + 6} L${hx + 38},${hy - 8} L${hx + 28},${hy} L${hx + 20},${hy - 16} L${hx + 8},${hy - 4} L${hx - 4},${hy - 18} L${hx - 14},${hy - 4} L${hx - 25},${hy - 14} L${hx - 36},${hy - 2} Z" ${hs}/>
    <path d="M${hx + 14},52 q8,-4 14,2 M${hx - 22},54 q6,-5 12,-2" stroke="#fff" stroke-width="2.2" opacity=".5" fill="none"/>`;
  if (opts.hairStyle === 'long') hairFront += `<path d="M${hx - 44},${hy} Q${hx - 50},${hy + 40} ${hx - 40},${hy + 60} L${hx - 34},${hy + 10}Z M${hx + 44},${hy} Q${hx + 50},${hy + 40} ${hx + 40},${hy + 60} L${hx + 34},${hy + 10}Z" ${hs}/>`;
  const face = `<ellipse cx="${hx - 41}" cy="${hy + 10}" rx="6" ry="9" ${sk}/><ellipse cx="${hx + 41}" cy="${hy + 10}" rx="6" ry="9" ${sk}/>
    <ellipse cx="${hx}" cy="${hy}" rx="41" ry="43" ${sk}/>
    <ellipse cx="${hx - 15}" cy="${hy + 10}" rx="5.5" ry="7" fill="#3a2a26"/><ellipse cx="${hx + 15}" cy="${hy + 10}" rx="5.5" ry="7" fill="#3a2a26"/>
    <circle cx="${hx - 13}" cy="${hy + 7}" r="2" fill="#fff"/><circle cx="${hx + 17}" cy="${hy + 7}" r="2" fill="#fff"/>
    <ellipse cx="${hx - 25}" cy="${hy + 22}" rx="7" ry="4" fill="#f08c8c" opacity=".35"/><ellipse cx="${hx + 25}" cy="${hy + 22}" rx="7" ry="4" fill="#f08c8c" opacity=".35"/>
    <path d="M${hx - 5},${hy + 27} Q${hx},${hy + 31} ${hx + 5},${hy + 27}" stroke="#8a4b45" stroke-width="2" fill="none" stroke-linecap="round"/>`;
  let acc = '';
  if (ex.glasses !== 'none') {
    const gl = ex.glasses === 'round'
      ? `<circle cx="${hx - 15}" cy="${hy + 10}" r="11"/><circle cx="${hx + 15}" cy="${hy + 10}" r="11"/>`
      : `<rect x="${hx - 27}" y="${hy + 1}" width="23" height="17" rx="3"/><rect x="${hx + 4}" y="${hy + 1}" width="23" height="17" rx="3"/>`;
    acc += `<g fill="rgba(255,255,255,.15)" stroke="#2b2b2b" stroke-width="2.2">${gl}<path d="M${hx - 4},${hy + 9}h8"/></g>`;
  }
  if (ex.hat === 'beanie') acc += `<path d="M${hx - 47},${hy - 14} Q${hx - 46},26 ${hx},24 Q${hx + 46},26 ${hx + 47},${hy - 14} Z" fill="#c86b5a" stroke="#8d4337" stroke-width="1.5"/><rect x="${hx - 49}" y="${hy - 24}" width="98" height="14" rx="5" fill="#b35d4d" stroke="#8d4337" stroke-width="1.5"/><circle cx="${hx}" cy="22" r="9" fill="#c86b5a" stroke="#8d4337"/>`;
  if (ex.hat === 'cap') acc += `<path d="M${hx - 45},${hy - 12} Q${hx - 44},30 ${hx},30 Q${hx + 44},30 ${hx + 45},${hy - 12} Z" fill="#3f5a7a" stroke="#253a52" stroke-width="1.5"/><path d="M${hx - 10},${hy - 14} Q${hx + 40},${hy - 24} ${hx + 70},${hy - 8} L${hx + 44},${hy - 6}Z" fill="#334c69" stroke="#253a52" stroke-width="1.5"/>`;
  let bag = '';
  if (ex.bag === 'cross') {
    const bx = g.cx - Math.max(g.Hp, g.W) - 6;
    bag = `<path d="M${g.cx + g.S - 10},160 L${bx + 12},300" stroke="#5a4032" stroke-width="4"/><rect x="${bx - 14}" y="294" width="34" height="26" rx="5" fill="#7a5a43" stroke="#4c3527" stroke-width="1.5"/>`;
  } else if (ex.bag === 'tote') {
    const tx = 2 * g.cx - arms.end.x;
    bag = `<path d="M${tx - 10},${arms.end.y + 30} Q${tx},${arms.end.y - 2} ${tx + 10},${arms.end.y + 30}" stroke="#a88a62" stroke-width="3" fill="none"/><rect x="${tx - 22}" y="${arms.end.y + 28}" width="44" height="46" rx="3" fill="#e4d3b4" stroke="#a88a62" stroke-width="1.5"/>`;
  }

  // 輪廓尺
  let guides = '';
  const sil = silhouetteFrom(g, outers);
  renderDoll.lastSil = sil;
  if (opts.guides) {
    const line = (y, w, label) => `<g><line x1="${g.cx - w}" y1="${y}" x2="${g.cx + w}" y2="${y}" stroke="#e5484d" stroke-width="2.2" stroke-dasharray="6 4"/>
      <circle cx="${g.cx - w}" cy="${y}" r="3" fill="#e5484d"/><circle cx="${g.cx + w}" cy="${y}" r="3" fill="#e5484d"/>
      <text x="${g.cx + w + 8}" y="${y + 4}" font-size="13" fill="#e5484d" font-weight="700">${label}</text></g>`;
    guides = line(g.Y.shoulder, sil.shoulder, '肩') + line(g.Y.waist, sil.waist, '腰') + line(g.Y.hip, sil.hip, '臀');
  }

  const svg = `<svg class="doll" viewBox="0 0 300 610" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${g.b.name}身形試穿">
    <defs>${defs.join('')}</defs>
    <ellipse cx="150" cy="602" rx="80" ry="7" fill="rgba(0,0,0,.08)"/>
    <g class="hair-back">${hairBack}</g>
    ${body}${shoes}${clothes}${bag}
    <g class="head">${face}${hairFront}${acc}</g>
    ${guides}
  </svg>`;
  return svg;
}

function silhouetteFrom(g, outers) {
  const at = (y) => Math.max(g.bw(y), ...outers.map((fn) => fn(y)));
  return { shoulder: Math.round(Math.max(at(g.Y.shoulder), at(g.Y.shoulder - 6))), waist: Math.round(at(g.Y.waist)), hip: Math.round(at(g.Y.hip)) };
}
