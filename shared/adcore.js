// 광고 작업실 공통 코어: 자동 고침 · 그리기 · 검사 (studio/app.js 에서 그대로 옮김 — 두 페이지가 같은 광고를 그린다)
// 필요한 전역: S.B(brand.json) S.R(studio_rules.json) S.logo(흰 로고 캔버스) S.folder S.fontOK, esc()
'use strict';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// ---------- 세부 조정 (빌더): 그림 확대·이동·밝기·반전, 글 크기·이동·색·그림자, 요소 숨기기. d.adj 로 받고 그리는 동안만 AJ 에 ----------
// 위치(dx, dy)는 칸·화면 크기에 대한 비율이라 크기(채널)가 달라도 같은 느낌으로 옮겨진다. 색은 브랜드 색 안에서만 고른다
let AJ = null;
// 부분(컴포넌트)마다 따로: 그림(확대·위치·색 + 빈 곳 흐림·어둡기·가장자리 부드럽기) · 제목(크기·위치·줄 간격·둘째 줄 크기·정렬·색·그림자) · 로고 · 길 안내 알약 · 소개 한 줄 · 이름표 · 이벤트 배지(각각 크기 s·위치 dx,dy)
const PART0 = { s: 1, dx: 0, dy: 0 };
const AJ0 = { img: { zoom: 1, dx: 0, dy: 0, bright: 100, contrast: 100, sat: 100, flip: false, blur: 100, fillDark: 50, soft: 100 }, text: { scale: 1, dx: 0, dy: 0, color: 'brand', shadow: true, gap: 1, l2: 1, align: 'auto' },
  logo: { ...PART0 }, path: { ...PART0 }, sub: { ...PART0 }, tag: { ...PART0 }, badge: { ...PART0 }, hide: { logo: false, path: false, sub: false, tag: false } };
function adjOf(d) { const a = (d && d.adj) || {}, o = {}; for (const k in AJ0) o[k] = { ...AJ0[k], ...(a[k] || {}) }; return o; }
function cT(g, L, k, b) { // 부분 k 를 그 상자 가운데 기준으로 키우고(s) 옮긴다(dx·dy = 화면 비율). 그리는 동안만 — 끝나면 g.restore()
  const c = AJ && AJ[k]; if (!c || !b || (c.s === 1 && !c.dx && !c.dy)) return false; const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
  g.save(); g.translate(cx + c.dx * L.W, cy + c.dy * L.H); g.scale(c.s, c.s); g.translate(-cx, -cy); return true; }
function cB(L, k, b) { const c = AJ && AJ[k]; if (!c || !b) return b; const cx = b.x + b.w / 2 + c.dx * L.W, cy = b.y + b.h / 2 + c.dy * L.H, w = b.w * c.s, h = b.h * c.s; return { ...b, x: cx - w / 2, y: cy - h / 2, w, h }; } // 옮긴 뒤 상자 (끌기·검사용)
function flipImg(img) { if (img._flip) return img._flip; const c = document.createElement('canvas'); c.width = img.naturalWidth || img.width; c.height = img.naturalHeight || img.height; const g = c.getContext('2d'); g.translate(c.width, 0); g.scale(-1, 1); g.drawImage(img, 0, 0); return img._flip = c; }
const imgFilter = A => A && (A.bright !== 100 || A.contrast !== 100 || A.sat !== 100) ? `brightness(${A.bright}%) contrast(${A.contrast}%) saturate(${A.sat}%)` : '';
function tOn(g) { const T = AJ && AJ.text; if (!T || (!T.dx && !T.dy)) return false; g.save(); g.translate(T.dx * g.canvas.width, T.dy * g.canvas.height); return true; } // 글 덩어리 옮기기 (그리는 동안만)
// ---------- 자동 고침: 브랜드 규칙에 걸리는 말을 바꾸고 알린다 ----------
function autofix(d) {
  const A = S.R.autofix, fixes = [], keys = Object.keys(d.vals).filter(k => typeof d.vals[k] === 'string');
  for (const k of keys) {
    let v = d.vals[k]; const v0 = v;
    for (const [from, to] of Object.entries(A.replace)) v = v.replace(new RegExp(from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), to);
    for (const p of A.remove) v = v.replace(new RegExp(p, 'gi'), '');
    v = v.replace(/\s{2,}/g, ' ').replace(/\s+([,.!])/g, '$1').trim();
    if (v !== v0) { fixes.push({ field: k, from: v0, to: v }); d.vals[k] = v; }
  }
  return fixes;
}
const fixHtml = fx => fx.length ? `<div class="fix"><b>브랜드 규칙으로 고쳤어요</b>${fx.map(f => `<br><del>${esc(f.from)}</del> → <ins>${esc(f.to || '(뺌)')}</ins>`).join('')}</div>` : '';

// ---------- 그리기 (모든 채널·시안·썸네일이 이 함수 하나) ----------
function render(g, ch, d, opt = {}) {
  const W = ch.w, H = ch.h, C = S.B.colors, sf = ch.safe, m = Math.min(W, H);
  const safe = { x: W * sf.left, y: H * sf.top, w: W * (1 - sf.left - sf.right), h: H * (1 - sf.top - sf.bottom) };
  const L = { W, H, safe, m, wide: ch.layout === 'split' }, prevAJ = AJ;
  AJ = adjOf(d); AJ.main = d.img; AJ.before = d.before;
  g.save(); g.textBaseline = 'top'; g.textAlign = 'left'; g.fillStyle = C.black; g.fillRect(0, 0, W, H);
  const draw = { notice: drawNotice, howto: drawNotice, cover: drawCover, poster: drawPoster, card: drawCard, gallery: drawGallery }[d.kind] || drawFeature;
  try { draw(g, d, L); if (d.event && d.vals.ev) eventBadge(g, L, d); if (d.seasonDeco) seasonDeco(g, L, d.seasonDeco); } finally { L.imgBox = AJ.imgBox; AJ = prevAJ; } // 기능·소개 = 히어로 배치, 공지·따라 하기 = 표 배치, 커버 = 큰 로고, 포스터·카드·모음 = 그림 중심
  const mk = Math.max(15, m * 0.017); g.font = `${mk}px HM, sans-serif`; g.textAlign = 'left';
  g.fillStyle = 'rgba(0,0,0,.55)'; g.fillText(S.B.aiMark, safe.x + 1, safe.y + safe.h - mk + 1); g.fillStyle = C.dim; g.fillText(S.B.aiMark, safe.x, safe.y + safe.h - mk);
  const T = adjOf(d).text; if (L.textBox && (T.dx || T.dy)) L.textBox = { ...L.textBox, x: L.textBox.x + T.dx * W, y: L.textBox.y + T.dy * H }; // 옮긴 글 자리 (검사·끌기용)
  g.restore(); return L;
}
// 이벤트·할인 배지: 사용자가 적은 종류·내용·기간 그대로 (지어내지 않음). 오른쪽 위 → 글·로고와 겹치면 왼쪽 위 → 오른쪽 아래
function eventBadge(g, L, d) {
  const { W, H, m, safe } = L, u = m / 1080, E = d.event, txt = E.dup ? '' : d.vals.ev, Y = S.B.colors.yellow || '#fad41c';
  // 1) 크기 1배로 재 본다 (줄: 종류 알약 / 내용 / 기간). 문구 둘째 줄이 이미 이벤트 내용이면 내용 줄은 빼고 작게
  const fl = 26 * u, ft = 34 * u, fd = 24 * u, px = 24 * u, py = 18 * u, gap = 8 * u;
  g.save(); g.textBaseline = 'top';
  g.font = `${fl}px HX, sans-serif`; const lw = g.measureText(E.label).width + 26 * u;
  g.font = `${ft}px HB, sans-serif`; const tw = txt ? g.measureText(txt).width : 0;
  g.font = `${fd}px HM, sans-serif`; const dw = E.date ? g.measureText(E.date).width : 0;
  const one = !txt; // 내용 없이: [종류] 기간 한 줄
  const bw0 = one ? lw + (dw ? gap * 1.5 + dw : 0) + px * 2 : Math.max(tw, lw, dw) + px * 2, bh0 = one ? fl * 1.3 + py * 2 : py * 2 + fl * 1.3 + gap + ft * 1.15 + (E.date ? gap + fd * 1.2 : 0);
  // 2) 빈 자리를 찾는다: 로고 옆 위쪽 모서리 → 글 위 반대쪽 모서리 → 알약 위 오른쪽. 자리에 맞게 줄이되 너무 작아지면 다음 자리
  const tb = L.textBox, lg = L.logo, pb = L.pathBox, sub = pb ? { x: pb.x, y: pb.y, w: Math.max(pb.w, W * .5), h: pb.h * 2.6 } : null, busy = [tb, lg, sub].filter(Boolean), m8 = 16 * u;
  const ov = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  const topLim = Math.min(...[tb, pb].filter(Boolean).map(b => b.y), safe.y + safe.h) - m8;
  const R = [
    { x: lg ? Math.max(lg.x + lg.w + m8, safe.x + safe.w * .5) : safe.x + safe.w * .5, y: safe.y, r: safe.x + safe.w, b: topLim, al: 'r' },
    { x: safe.x, y: safe.y, r: lg ? Math.min(lg.x - m8, safe.x + safe.w * .5) : safe.x + safe.w * .5, b: topLim, al: 'l' },
    { x: safe.x + safe.w * .5, y: safe.y, r: safe.x + safe.w, b: (pb ? pb.y : safe.y + safe.h * .8) - m8, al: 'r', low: true }];
  let box = null;
  for (const r of R) { const k = Math.min(1, (r.r - r.x) / bw0, (r.b - r.y) / bh0); if (k < .6) continue;
    const w = bw0 * k, h = bh0 * k, x = r.al === 'r' ? r.r - w : r.x, y = r.low ? r.b - h : r.y, b = { x, y, w, h, k };
    if (!busy.some(o => ov(b, o))) { box = b; break; } }
  if (!box) { const k = .6; box = { w: bw0 * k, h: bh0 * k, x: safe.x + safe.w - bw0 * k, y: safe.y, k }; }
  // 3) 그리기
  const bc = AJ ? AJ.badge : PART0; if (bc.s !== 1 || bc.dx || bc.dy) { const nb = cB(L, 'badge', box); box = { ...nb, k: box.k * bc.s }; } // 세부 조정: 배지 크기·위치
  const k = box.k; g.translate(box.x, box.y); g.scale(k, k);
  g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 24 * u; g.shadowOffsetY = 6 * u; g.fillStyle = Y; rr(g, 0, 0, bw0, bh0, 20 * u); g.fill(); g.shadowColor = 'transparent';
  let y = py; g.fillStyle = '#1a1a1a'; rr(g, px, y, lw, fl * 1.3, fl * .65); g.fill(); g.fillStyle = Y; g.font = `${fl}px HX, sans-serif`; g.fillText(E.label, px + 13 * u, y + fl * .15);
  if (one) { if (E.date) { g.fillStyle = '#1a1a1a'; g.font = `${fd}px HX, sans-serif`; g.fillText(E.date, px + lw + gap * 1.5, y + (fl * 1.3 - fd) / 2); } }
  else { y += fl * 1.3 + gap; g.fillStyle = '#1a1a1a'; g.font = `${ft}px HB, sans-serif`; g.fillText(txt, px, y); y += ft * 1.15 + gap;
    if (E.date) { g.fillStyle = 'rgba(26,26,26,.8)'; g.font = `${fd}px HM, sans-serif`; g.fillText(E.date, px, y); } }
  g.restore(); L.evBox = { x: box.x, y: box.y, w: box.w, h: box.h };
}
// 시즌 장식: 그림 위에 작은 입자만 (글자 없음). 같은 광고는 늘 같은 자리(씨앗 고정), 글·로고 자리는 비켜 가고 가장자리·위쪽에 몰린다
function seasonDeco(g, L, type) {
  const { W, H, m } = L, u = m / 1080; let sd = 9137 + W * 7 + H; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  const pad = 18 * u, avoid = [L.textBox, L.logo, L.evBox].filter(Boolean).map(b => ({ x: b.x - pad * 2, y: b.y - pad, w: b.w + pad * 4, h: b.h + pad * 2 }));
  const hit = (x, y) => avoid.some(b => x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h);
  const N = { xmas: 70, snow: 70, petal: 34, leaf: 26, spark: 22, lantern: 9, halloween: 34, bubble: 30, confetti: 44 }[type] || 30;
  g.save();
  for (let i = 0, k = 0; i < N && k < N * 6; k++) {
    const ex = rnd(), x = (ex < .5 ? Math.pow(ex * 2, 1.6) / 2 : 1 - Math.pow((1 - ex) * 2, 1.6) / 2) * W, y = Math.pow(rnd(), 1.35) * H * .84; /* 아래쪽 AI 표시·문구 자리는 비운다 */ // 가장자리·위로 몰림
    if (hit(x, y) || (Math.abs(x - W / 2) < W * .22 && y > H * .3 && y < H * .8 && rnd() < .8)) continue; // 가운데 주인공 자리도 대부분 비운다
    i++; const r = (.6 + rnd()) * u, a = .45 + rnd() * .45, rot = rnd() * Math.PI * 2;
    g.save(); g.translate(x, y); g.rotate(rot); g.globalAlpha = a;
    if (type === 'xmas' && i % 3 === 0) { const rr = r * 7, c = ['#e8453c', '#3cb371', '#fad41c'][i % 3 === 0 ? (i / 3) % 3 : 0]; g.fillStyle = c; g.shadowColor = c; g.shadowBlur = rr * 2.5; g.beginPath(); g.arc(0, 0, rr, 0, 7); g.fill(); }
    else if (type === 'snow' || type === 'xmas') { const rr = r * (3 + rnd() * 6); g.shadowColor = 'rgba(255,255,255,.8)'; g.shadowBlur = rr * 1.5; g.fillStyle = '#fff'; g.beginPath(); g.arc(0, 0, rr, 0, 7); g.fill(); }
    else if (type === 'petal') { const rr = r * 11; g.fillStyle = rnd() < .5 ? '#f8c3d4' : '#f4a7bf'; g.beginPath(); g.ellipse(0, 0, rr, rr * .55, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.ellipse(-rr * .25, -rr * .12, rr * .4, rr * .18, 0, 0, 7); g.fill(); }
    else if (type === 'leaf') { const rr = r * 15; g.fillStyle = ['#e2702e', '#c9452b', '#e9a23b'][i % 3]; g.beginPath(); g.moveTo(-rr, 0); g.quadraticCurveTo(0, -rr * .7, rr, 0); g.quadraticCurveTo(0, rr * .7, -rr, 0); g.fill(); g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = u * 1.5; g.beginPath(); g.moveTo(-rr * .9, 0); g.lineTo(rr * .9, 0); g.stroke(); }
    else if (type === 'spark') { const rr = r * 13; g.fillStyle = '#fad41c'; g.shadowColor = '#fad41c'; g.shadowBlur = rr; g.beginPath(); for (let j = 0; j < 8; j++) { const q = j % 2 ? rr * .22 : rr; g.lineTo(Math.cos(j * Math.PI / 4) * q, Math.sin(j * Math.PI / 4) * q); } g.closePath(); g.fill(); }
    else if (type === 'lantern') { const rr = r * 26, gr = g.createRadialGradient(0, 0, 0, 0, 0, rr * 1.8); gr.addColorStop(0, 'rgba(255,190,90,.9)'); gr.addColorStop(.35, 'rgba(240,120,50,.55)'); gr.addColorStop(1, 'rgba(240,120,50,0)'); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, rr * 1.8, 0, 7); g.fill(); g.fillStyle = 'rgba(255,220,150,.85)'; g.beginPath(); g.ellipse(0, 0, rr * .55, rr * .7, 0, 0, 7); g.fill(); }
    else if (type === 'halloween') { const rr = r * 9; if (i % 3 === 0) { const rb = rr * 1.8; g.scale(1.8, 1.8); g.fillStyle = 'rgba(12,6,20,.95)'; g.strokeStyle = 'rgba(155,108,242,.6)'; g.lineWidth = u; g.beginPath(); g.moveTo(-rr * 2, 0); g.quadraticCurveTo(-rr, -rr, 0, 0); g.quadraticCurveTo(rr, -rr, rr * 2, 0); g.quadraticCurveTo(rr, -rr * .2, 0, rr * .5); g.quadraticCurveTo(-rr, -rr * .2, -rr * 2, 0); g.fill(); g.stroke(); } else { g.fillStyle = i % 2 ? '#f08a24' : '#9b6cf2'; g.shadowColor = g.fillStyle; g.shadowBlur = rr * 2; g.beginPath(); g.arc(0, 0, rr * .45, 0, 7); g.fill(); } }
    else if (type === 'bubble') { const rr = r * (6 + rnd() * 10); g.strokeStyle = 'rgba(190,240,255,.9)'; g.lineWidth = u * 2; g.beginPath(); g.arc(0, 0, rr, 0, 7); g.stroke(); g.fillStyle = 'rgba(255,255,255,.7)'; g.beginPath(); g.arc(-rr * .35, -rr * .35, rr * .2, 0, 7); g.fill(); }
    else { const rr = r * 9; g.fillStyle = ['#fad41c', '#ff7a59', '#5ad1ff', '#8be38b', '#ffffff'][i % 5]; g.fillRect(-rr, -rr * .4, rr * 2, rr * .8); }
    g.restore();
  }
  g.restore();
}
function cover(g, img, b, fx = .5, fy = .3) { const iw = img.naturalWidth, ih = img.naturalHeight, s = Math.max(b.w / iw, b.h / ih), sw = b.w / s, sh = b.h / s; g.drawImage(img, clamp(iw * fx - sw / 2, 0, iw - sw), clamp(ih * fy - sh / 2, 0, ih - sh), sw, sh, b.x, b.y, b.w, b.h); }
function subj(img) { // 그림에서 주인공(캐릭터·아이템·장소의 핵심)이 있는 상자를 비율 좌표로 — 밝고·채도 높고·또렷한(윤곽이 많은) 곳. 그림마다 한 번만 계산
  if (img._sb) return img._sb;
  const NW = img.naturalWidth || img.width, NH = img.naturalHeight || img.height, w = 64, h = Math.max(8, Math.round(64 * NH / NW)), def = { u0: .15, u1: .85, v0: .12, v1: .9 };
  try {
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, w, h);
    const p = g.getImageData(0, 0, w, h).data, Lm = new Float32Array(w * h), sc = new Float32Array(w * h), e0 = Math.round(w * .04), f0 = Math.round(h * .04), sv = [];
    for (let i = 0; i < w * h; i++) { const r = p[i * 4], G = p[i * 4 + 1], B = p[i * 4 + 2]; Lm[i] = (.3 * r + .59 * G + .11 * B) / 255; sc[i] = (Math.max(r, G, B) - Math.min(r, G, B)) / 255; }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (x < e0 || x >= w - e0 || y < f0 || y >= h - f0) { sc[i] = -1; continue; }
      const ed = Math.abs(Lm[i] - Lm[i - 1]) + Math.abs(Lm[i] - Lm[i + 1]) + Math.abs(Lm[i] - Lm[i - w]) + Math.abs(Lm[i] - Lm[i + w]); sc[i] = Lm[i] * (.4 + sc[i]) + ed * 1.5; sv.push(sc[i]); }
    sv.sort((a, b) => a - b); const base = sv[Math.floor(sv.length * .55)], col = new Float32Array(w), row = new Float32Array(h); let tot = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = Math.max(0, sc[y * w + x] - base); col[x] += v; row[y] += v; tot += v; }
    if (!tot) return img._sb = def;
    const q = (a, t) => { let s = 0; for (let i = 0; i < a.length; i++) { s += a[i]; if (s >= t * tot) return i; } return a.length - 1; };
    return img._sb = { u0: clamp(q(col, .05) / w - .04, 0, 1), u1: clamp((q(col, .95) + 1) / w + .04, 0, 1), v0: clamp(q(row, .04) / h - .05, 0, 1), v1: clamp((q(row, .97) + 1) / h + .03, 0, 1) };
  } catch (e) { return img._sb = def; }
}
function edgeTone(img) { // 그림 가장자리 띠의 평균 색 (어둡게 눌러서) — 빈 곳에 은은한 빛으로 깔 색. 그림마다 한 번만
  if (img._et) return img._et;
  try { const w = 32, h = 48, c = document.createElement('canvas'); c.width = w; c.height = h; const q = c.getContext('2d', { willReadFrequently: true }); q.drawImage(img, 0, 0, w, h);
    const p = q.getImageData(0, 0, w, h).data; let r = 0, G = 0, B = 0, n = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { if (x > 3 && x < w - 4 && y > 4 && y < h - 5) continue; const i = (y * w + x) * 4; r += p[i]; G += p[i + 1]; B += p[i + 2]; n++; }
    const k = .7; return img._et = [Math.round(r / n * k), Math.round(G / n * k), Math.round(B / n * k)];
  } catch (e) { return img._et = [26, 26, 26]; }
}
function place(g, d, b, fy0 = .3, aim) { // aim = 글자를 피해 주인공이 들어갈 자리 (없으면 칸 전체). 자동이면 주인공 상자가 aim 안에 들어오게 크기·위치를 맞춘다
  const AI = AJ && d.img && (d.img === AJ.main || d.img === AJ.before) ? AJ.img : null, img = AI && AI.flip ? flipImg(d.img) : d.img, flt = imgFilter(AI), NW = img.naturalWidth || img.width, NH = img.naturalHeight || img.height, ix = NW * .04, iy = NH * .04, iw = NW - ix * 2, ih = NH - iy * 2, sc = Math.max(b.w / iw, b.h / ih), sn = Math.min(b.w / iw, b.h / ih);
  const sb = subj(img), A = aim || b, bx0 = sb.u0 * NW - ix, bx1 = sb.u1 * NW - ix, by0 = sb.v0 * NH - iy, by1 = by0 + (sb.v1 - sb.v0) * NH * (A.head || (A.h / A.w < .9 ? .82 : 1)); // 납작한 자리면 발끝 쪽은 조금 잘려도 머리 쪽을 지킨다
  const grp = sb.u1 - sb.u0 > .8 && b.w / b.h < 1.3; // 인물이 그림 양옆 끝까지 퍼진 장면(여럿 나란히·전후 비교) — 옆을 비우면 끝에 걸친 인물이 잘려 보이니 칸 가로를 꽉 채운다
  const mode = d.fit || 'fit', s = mode === 'fill' ? sc : mode === 'full' ? sn : Math.max(clamp(Math.min(A.w / (bx1 - bx0), A.h / (by1 - by0)), sn * .7, sc), grp ? b.w / iw : 0); let dw = iw * s, dh = ih * s;
  const pos = (lo, len, dl, want) => clamp(want, lo + Math.min(0, len - dl) - len * .25, lo + Math.max(0, len - dl) + len * .25); // 주인공(여러 명이면 무리 전체)이 글 피한 자리에 온전히 오도록 — 칸 끝이 최대 1/4까지 비어도 된다 (빈 곳은 비네트로 자연스럽게 채움)
  let x = pos(b.x, b.w, dw, A.x + A.w / 2 - (bx0 + bx1) / 2 * s); const bg = '#1a1a1a';
  let y = d.fy != null ? b.y + (b.h - dh) * d.fy : pos(b.y, b.h, dh, (by1 - by0) * s > A.h ? (grp ? A.y - by0 * s * .55 + (A.h / 2 - (by0 + by1) / 2 * s) * .45 : A.y - by0 * s) : A.y + A.h / 2 - (by0 + by1) / 2 * s); // 주인공이 자리보다 크면 머리 쪽부터 보이게
  if (d.focusV != null && d.fy == null && dh > b.h) y = clamp(b.y + b.h * (d.focusAt ?? .42) - (d.focusV * NH - iy) / ih * dh, b.y + b.h - dh, b.y); // 보여 줄 곳(낙서 자리)을 칸의 정해진 높이에
  if (AI) AJ.imgBox = b;
  if (AI && (AI.zoom !== 1 || AI.dx || AI.dy)) { const cx = x + dw / 2, cy = y + dh / 2; dw *= AI.zoom; dh *= AI.zoom; x = cx - dw / 2 + AI.dx * b.w; y = cy - dh / 2 + AI.dy * b.h; } // 세부 조정: 확대·이동 (가운데 기준)
  g.save(); g.beginPath(); g.rect(b.x, b.y, b.w, b.h); g.clip(); g.fillStyle = bg; g.fillRect(b.x, b.y, b.w, b.h);
  const gapX = dw < b.w - 1, gapY = dh < b.h - 1;
  if (gapX || gapY) { // 빈 곳: 그림을 늘이거나 흐리게 번지게 하지 않는다(뭉개진 띠가 부자연스러움). 브랜드 바탕(#1a1a1a) 위에 그림 가장자리 색을 은은한 빛으로만 깔고, 그림은 비네트처럼 길고 부드럽게 바탕으로 사라지게
    if (mode === 'blur') { // ‘흐리게 채우기’(사용자가 고를 때만): 같은 그림을 칸에 꽉 차게 크게 깔고 흐리게·어둡게 — 예전 방식
      const FP = (AJ && AJ.img) || AJ0.img, cs = Math.max(b.w / iw, b.h / ih) * 1.08, cw = iw * cs, ch2 = ih * cs; g.filter = `blur(${Math.round(Math.max(b.w, b.h) * .03 * FP.blur / 100)}px) brightness(${FP.fillDark / 100}) saturate(1.1)`; // 세부 조정: 흐림 정도·밝기
      g.drawImage(img, ix, iy, iw, ih, b.x + (b.w - cw) / 2, b.y + (b.h - ch2) / 2, cw, ch2); g.filter = 'none';
    } else {
    const [er, eg, eb] = edgeTone(img), cx = x + dw / 2, cy = y + dh / 2, R = Math.hypot(b.w, b.h) * .55, rg = g.createRadialGradient(cx, cy, Math.min(dw, dh) * .2, cx, cy, R);
    const gl = .55 * ((AJ && AJ.img) || AJ0.img).fillDark / 50; rg.addColorStop(0, `rgba(${er},${eg},${eb},${Math.min(1, gl)})`); rg.addColorStop(1, `rgba(${er},${eg},${eb},0)`); g.fillStyle = rg; g.fillRect(b.x, b.y, b.w, b.h); }
    const off = document.createElement('canvas'); off.width = Math.ceil(dw); off.height = Math.ceil(dh); const o = off.getContext('2d'); o.imageSmoothingEnabled = !d.pixel; if (flt) o.filter = flt; o.drawImage(img, ix, iy, iw, ih, 0, 0, dw, dh); o.filter = 'none'; o.globalCompositeOperation = 'destination-in';
    // 빈 곳이 보이는 변만, 그 변에서 주인공 상자까지의 여백 안에서만 지운다 — 주인공(옆 인물 포함)은 흐려지지 않고, 변마다 따로 부드러운 곡선으로 사라져 네모난 경계가 안 보이게
    const kx = dw / iw, ky = dh / ih, sx0 = (sb.u0 * NW - ix) * kx, sx1 = dw - (sb.u1 * NW - ix) * kx, sy0 = (sb.v0 * NH - iy) * ky, sy1 = dh - (sb.v1 * NH - iy) * ky; // 세부 조정 확대가 들어가도 맞게
    const sk = ((AJ && AJ.img) || AJ0.img).soft / 100, side = (k, room, dim) => { const L = clamp(room * 1.2 * sk, dim * .13 * sk, dim * .3 * Math.max(1, sk)), gr = k === 'l' ? o.createLinearGradient(0, 0, L, 0) : k === 'r' ? o.createLinearGradient(dw, 0, dw - L, 0) : k === 't' ? o.createLinearGradient(0, 0, 0, L) : o.createLinearGradient(0, dh, 0, dh - L);
      [[0, 0], [.15, .05], [.35, .25], [.6, .62], [.8, .88], [1, 1]].forEach(([t, a]) => gr.addColorStop(t, `rgba(0,0,0,${a})`)); o.fillStyle = gr; o.fillRect(0, 0, dw, dh); };
    if (x > b.x + 1) side('l', sx0, dw); if (x + dw < b.x + b.w - 1) side('r', sx1, dw);
    if (y > b.y + 1) side('t', sy0, dh); if (y + dh < b.y + b.h - 1) side('b', sy1, dh);
    g.drawImage(off, x, y);
  } else { g.imageSmoothingEnabled = !d.pixel; if (flt) g.filter = flt; g.drawImage(img, ix, iy, iw, ih, x, y, dw, dh); g.filter = 'none'; g.imageSmoothingEnabled = true; } // 가장자리 4%는 버린다 (생성 그림에 자주 생기는 테두리 선)
  g.restore(); return { x, y, dw, dh, ix, iy, iw, ih, NW, NH, at: (u, v) => [x + (u * NW - ix) / iw * dw, y + (v * NH - iy) / ih * dh] }; // at: 원본 그림의 비율 좌표 → 광고 위 좌표
}
function fit(g, lines, size, maxW) { const k = AJ ? AJ.text.scale : 1; size *= k; maxW *= Math.max(1, k); g.font = `${size}px HB, sans-serif`; const w = Math.max(1, ...lines.map(l => g.measureText(l).width)); return w > maxW ? size * maxW / w : size; }
function title2(g, L, lines, x, y, fs, al, col) { // 제목 두 줄 (세부 조정: 줄 간격 gap · 둘째 줄 크기 l2 · 정렬 align). col = 정렬을 바꿀 때 쓰는 글 칸 {x0, x1}
  const T = AJ ? AJ.text : AJ0.text, A = T.align;
  if (col && A && A !== 'auto') { al = A; x = A === 'left' ? col.x0 : A === 'right' ? col.x1 : (col.x0 + col.x1) / 2; }
  const gp = fs * 1.18 * T.gap, f2 = fs * T.l2, two = !!lines[1];
  g.font = `${fs}px HB, sans-serif`; const w1 = g.measureText(lines[0] || '').width; g.font = `${f2}px HB, sans-serif`; const w2 = two ? g.measureText(lines[1]).width : 0, tw = Math.max(w1, w2);
  const tb = { x: al === 'center' ? x - tw / 2 : al === 'right' ? x - tw : x, y, w: tw, h: two ? gp + f2 * 1.12 : fs * 1.2, fs };
  return { tb, al, x, draw() { g.textAlign = al; g.font = `${fs}px HB, sans-serif`; grad(g, lines[0] || '', x, y, al); if (two) { g.font = `${f2}px HB, sans-serif`; g.fillStyle = S.B.colors.white; g.fillText(lines[1], x, y + gp); } g.textAlign = 'left'; } };
}
function grad(g, t, x, y, align) { const tc = AJ && AJ.text.color; if (tc === 'white' || tc === 'yellow') { g.fillStyle = tc === 'white' ? '#ffffff' : '#fad41c'; g.fillText(t, x, y); return; } const w = g.measureText(t).width, x0 = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x, gr = g.createLinearGradient(x0, 0, x0 + w, 0); gr.addColorStop(0, '#fad41c'); gr.addColorStop(1, '#ff7979'); g.fillStyle = gr; g.fillText(t, x, y); }
function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function logo(g, L, x, y, w) { const h = w * S.logo.height / S.logo.width, b = { x, y, w, h }; if (AJ && AJ.hide.logo) L.logoHidden = true; else { const t = cT(g, L, 'logo', b); g.drawImage(S.logo, x, y, w, h); if (t) g.restore(); } L.logo = b; L.logoAt = cB(L, 'logo', b); return L.logo; } // L.logo = 원래 자리(배치 계산용), L.logoAt = 옮긴 자리
function fadeL(g, x, W, H) { const gr = g.createLinearGradient(x, 0, x + W * 0.12, 0); gr.addColorStop(0, '#1a1a1a'); gr.addColorStop(1, 'rgba(26,26,26,0)'); g.fillStyle = gr; g.fillRect(x, 0, W * 0.12, H); }
function fitStr(g, s, w) { if (g.measureText(s).width <= w) return s; while (s && g.measureText(s + '…').width > w) s = s.slice(0, -1); return s + '…'; }

function drawFeature(g, d, L) { // 사이트 히어로 문법: 로고 → 노랑→코랄 첫 줄 + 흰 둘째 줄 → 캐릭터 한 명 → 알약 길 안내
  const { W, H, safe, m, wide } = L, v = d.vals, lines = [v.l1 || '', v.l2 || ''], C = S.B.colors;
  const cc = d.concept || 'hero';
  if (wide) {
    if (d.img) { const ia = { x: W * .46, y: 0, w: W * .54, h: H };
      if (cc === 'window') drawWindow(g, d, { x: ia.x + m * .02, y: safe.y, w: W - safe.x - ia.x - m * .02, h: safe.h }, L);
      else { const P = artBase(g, d, ia, .35, L, { x: ia.x + W * .05, y: safe.y, w: ia.w - W * .08, h: safe.h }); fadeL(g, ia.x, W, H); artOver(g, d, P, ia, L); } }
    logo(g, L, safe.x, safe.y, W * .12);
    const fs = fit(g, lines, H * .1, W * .4 - safe.x), y0 = H * .36, R = title2(g, L, lines, safe.x, y0, fs, 'left', { x0: safe.x, x1: W * .42 }), mv = tOn(g);
    R.draw(); if (mv) g.restore(); L.textBox = R.tb;
    pill(g, L, v.path, safe.x, y0 + R.tb.h + fs * .3, 'left'); return;
  }
  const lw = m * .24, mx = safe.x + safe.w / 2, lg = logo(g, L, mx - lw / 2, safe.y, lw);
  const fs = fit(g, lines, W * .088, safe.w * .96), y0 = lg.y + lg.h + m * .06, top = y0 + fs * 2.45, ia = { x: 0, y: top, w: W, h: H - top };
  if (d.img && cc === 'window') { const wh = safe.y + safe.h - m * .17 - top, ww = Math.min(safe.w, wh * (H / W < 1.1 ? 1.35 : .82)); drawWindow(g, d, { x: safe.x + (safe.w - ww) / 2, y: top + m * .01, w: ww, h: wh }, L); }
  else if (d.img) {
    // 그림은 화면 전체에 깔고(제목 뒤까지), 주인공(얼굴)은 제목 아래부터 — 몸·배경은 글 뒤로 흘러도 된다. 글은 뒤 어둠·그림자로 읽히게
    const P = artBase(g, d, { x: 0, y: 0, w: W, h: H }, .3, L, { x: safe.x, y: y0 + fs * 2.3, w: safe.w, h: safe.y + safe.h - m * .05 - y0 - fs * 2.3 });
    vfade(g, 0, 0, lg.y + lg.h + m * .08, W, .7, 0); // 로고 자리만 살짝 어둡게
    const f0 = H * .74, gb = g.createLinearGradient(0, f0, 0, H); gb.addColorStop(0, 'rgba(26,26,26,0)'); gb.addColorStop(.6, 'rgba(26,26,26,.72)'); gb.addColorStop(1, 'rgba(26,26,26,.9)'); g.fillStyle = gb; g.fillRect(0, f0, W, H - f0); // 알약·문구 자리
    artOver(g, d, P, ia, L);
  }
  const col = { x0: safe.x, x1: safe.x + safe.w };
  if (d.img && cc !== 'window') { twoLines(g, L, lines, mx, y0, fs, 'center', col); logo(g, L, mx - lw / 2, safe.y, lw); } // 로고는 그림 위에 다시 또렷하게
  else { const R = title2(g, L, lines, mx, y0, fs, 'center', col), mv = tOn(g); R.draw(); if (mv) g.restore(); L.textBox = R.tb; }
  pill(g, L, v.path, mx, safe.y + safe.h - m * .13, 'center');
}
function drawCover(g, d, L) { // 영상 커버: 회사 인스타 커버 문법 — 검정 바탕, 가운데 큰 로고, 아래 굵은 한 줄 (캐릭터는 뒤에 어둡게)
  const { W, H, safe, m, wide } = L, v = d.vals, C = S.B.colors;
  if (d.img) {
    const ia = wide ? { x: W * .5, y: 0, w: W * .5, h: H } : { x: 0, y: H * .3, w: W, h: H * .7 };
    place(g, d, ia, .25); if (wide) fadeL(g, ia.x, W, H);
    g.fillStyle = 'rgba(26,26,26,.5)'; g.fillRect(ia.x, ia.y, ia.w, ia.h);
    const gt = g.createLinearGradient(0, ia.y, 0, ia.y + ia.h * .35); gt.addColorStop(0, C.black); gt.addColorStop(1, 'rgba(26,26,26,0)'); g.fillStyle = gt; g.fillRect(ia.x, ia.y - 1, ia.w, ia.h * .35 + 1);
  }
  const cx = wide ? safe.x + W * .22 : safe.x + safe.w / 2, colW = wide ? W * .44 : safe.w;
  const lw = Math.min(colW * .82, m * .62), lh = lw * S.logo.height / S.logo.width, block = lh + m * .07 + (v.tag ? m * .095 : 0) + m * .11; // 로고+머리말+한 줄 덩어리를 안전영역 가운데보다 조금 위에
  const lg = logo(g, L, cx - lw / 2, safe.y + Math.max(0, safe.h - block) * (wide ? .45 : .38), lw);
  let y = lg.y + lg.h + m * .07;
  if (v.tag) { const tf = m * .032; g.font = `${tf}px HX, sans-serif`; const w = g.measureText(v.tag).width + tf * 1.8, h = tf * 1.9;
    g.strokeStyle = C.yellow; g.lineWidth = Math.max(2, m * .002); rr(g, cx - w / 2, y, w, h, h / 2); g.stroke(); g.fillStyle = C.yellow; g.fillText(v.tag, cx - w / 2 + tf * .9, y + (h - tf) / 2); y += h + m * .035; }
  const fs = fit(g, [v.l1 || ''], m * .09, colW * .96); g.font = `${fs}px HB, sans-serif`; g.textAlign = 'center'; const mv = tOn(g); grad(g, v.l1 || '', cx, y, 'center'); if (mv) g.restore(); g.textAlign = 'left';
  const tw = g.measureText(v.l1 || '').width; L.textBox = { x: cx - tw / 2, y, w: tw, h: fs * 1.2, fs };
}
// ---------- 연출 (studio_rules.json concepts): 같은 문구·그림을 다른 장면으로 ----------
function artBase(g, d, ia, fy, L, aim) { // 그림 깔기. 낙서가 진짜로 = 같은 장면의 낙서(전)·결과(후)를 노란 선으로 반반
  const P = place(g, d, ia, fy, aim);
  if (d.concept === 'doodle' && d.before) {
    const sx = Math.max(ia.x + ia.w * .12, Math.min(ia.x + ia.w * .88, P.at(d.splitU ?? .5, 0)[0]));
    g.save(); g.beginPath(); g.rect(ia.x, ia.y, sx - ia.x, ia.h); g.clip(); place(g, { ...d, img: d.before }, ia, fy, aim); g.restore();
    P.split = sx;
  }
  return P;
}
function artOver(g, d, P, ia, L) { // 그림 위에 얹는 것 (그라데이션보다 위)
  const m = L.m, Y = S.B.colors.yellow, c = d.concept;
  const tag = (t, x, y, align = 'center', fill = 'rgba(26,26,26,.85)', col = Y) => { const f = m * .026; g.font = `${f}px HX, sans-serif`; const w = g.measureText(t).width + f * 1.6, h = f * 1.8, x0 = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x, bx = { x: x0, y, w, h };
    if (AJ && AJ.hide.tag) return bx; const tr = cT(g, L, 'tag', bx); // 세부 조정: 이름표(전·후 등) 크기·위치·숨기기 — 이름표끼리 함께 움직인다
    g.fillStyle = fill; rr(g, x0, y, w, h, h / 2); g.fill(); g.fillStyle = col; g.fillText(t, x0 + f * .8, y + (h - f) / 2); if (tr) g.restore(); (L.tagBoxes = L.tagBoxes || []).push(cB(L, 'tag', bx)); return bx; };
  if (c === 'doodle' && P.split) {
    const sx = P.split, top = ia.y + ia.h * .08, bot = Math.min(ia.y + ia.h, L.H) - ia.h * .2, lw = Math.max(3, m * .005);
    g.fillStyle = Y; g.fillRect(sx - lw / 2, top, lw, bot - top);
    const ky = P.at(0, d.knobV ?? .5)[1], ky2 = Math.max(top + m * .05, Math.min(bot - m * .05, ky)), r = m * .032;
    g.beginPath(); g.arc(sx, ky2, r, 0, Math.PI * 2); g.fill(); g.fillStyle = '#1a1a1a'; g.font = `${r}px HX, sans-serif`; g.textAlign = 'center'; g.fillText('◀▶', sx, ky2 - r * .48); g.textAlign = 'left';
    const lb = d.labels || ['낙서', '게임 아트'], ly = ky2 + r * 1.6;
    tag(lb[0], sx - r * .6, ly, 'right', 'rgba(26,26,26,.85)', '#d2d2d6'); tag(lb[1], sx + r * .6, ly, 'left');
  }
  if (c === 'beforeafter') { // 전·후 비교: 그림 왼쪽 반·오른쪽 반 아래에 이름표 (그림 자체가 가운데 빛줄기로 나뉘어 있다)
    const lb = d.labels || ['원래 모습', 'GameAIfy로'], y = Math.max(ia.y + m * .05, L.safe.y + L.safe.h - m * (L.wide ? .1 : .26)), cx = ia.x + ia.w / 2, gap = Math.min(ia.w * .25, m * .3);
    tag(lb[0], cx - gap, y, 'center', 'rgba(26,26,26,.85)', '#d2d2d6'); tag(lb[1], cx + gap, y, 'center');
  }
  if (c === 'cutin') { // 필살기 컷인: 그림을 비스듬히 가로지르는 노란 선 두 줄 + 흰 속도선 몇 가닥
    const vis = Math.min(ia.h, L.H - ia.y), k = Math.min(ia.w * .12, vis * .08), y0 = ia.y + vis * .06 + k, y1 = Math.min(ia.y + vis * .86, L.wide ? 1e9 : L.safe.y + L.safe.h - m * .2 - k), /* 아래 선은 길 안내 알약 위로 */ /* 얼굴 쪽을 피해 위·아래 가장자리로 */ lw = Math.max(2, m * .004);
    g.save(); g.beginPath(); g.rect(ia.x, ia.y, ia.w, Math.min(ia.h, L.H - ia.y)); g.clip();
    g.strokeStyle = Y; g.lineWidth = lw; g.shadowColor = Y; g.shadowBlur = m * .02;
    const Ly = (yy, x) => yy + k - (x - ia.x) * 2 * k / ia.w, seg = (yy, a, b) => { g.beginPath(); g.moveTo(ia.x + ia.w * a, Ly(yy, ia.x + ia.w * a)); g.lineTo(ia.x + ia.w * b, Ly(yy, ia.x + ia.w * b)); g.stroke(); };
    for (const yy of [y0, y1]) { seg(yy, -.05, .2); seg(yy, .8, 1.05); } // 가운데(얼굴·주인공 자리)는 비우고 양옆에서만 — 그림 속 띠를 이어 받는 느낌
    g.shadowBlur = 0; g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = lw * .6;
    for (let i = 0; i < 8; i++) { const yy = y0 + (y1 - y0) * (i + .5) / 8, a = i % 2 ? .84 : .01; seg(yy, a, a + .13 + (i % 3) * .02); }
    g.restore();
  }
  if (c === 'select') { // 편집 툴에서 캐릭터를 고른 것처럼: 노란 점선 상자 + 손잡이 8개 + 파일 이름
    const b = d.box || [.2, .1, .8, .96], [x0, y0] = P.at(b[0], b[1]), [x1, y1] = P.at(b[2], b[3]);
    const X0 = Math.max(ia.x + m * .03, x0), Y0 = Math.max(ia.y + m * .02 + (d.fileLabel ? m * .045 : 0), y0), X1 = Math.min(ia.x + ia.w - m * .03, x1), Y1 = Math.min(ia.y + ia.h - m * .03, L.H - L.m * .2, y1);
    const lw = Math.max(2, m * .0035); g.strokeStyle = Y; g.lineWidth = lw; g.setLineDash([m * .018, m * .012]); g.strokeRect(X0, Y0, X1 - X0, Y1 - Y0); g.setLineDash([]);
    const hs = m * .016; g.fillStyle = '#1a1a1a';
    for (const [hx, hy] of [[X0, Y0], [(X0 + X1) / 2, Y0], [X1, Y0], [X0, (Y0 + Y1) / 2], [X1, (Y0 + Y1) / 2], [X0, Y1], [(X0 + X1) / 2, Y1], [X1, Y1]]) { g.fillRect(hx - hs / 2, hy - hs / 2, hs, hs); g.strokeRect(hx - hs / 2, hy - hs / 2, hs, hs); }
    if (d.fileLabel) { const f = m * .024; g.font = `${f}px HX, sans-serif`; const w = g.measureText(d.fileLabel).width + f * 1.4; g.fillStyle = Y; g.fillRect(X0, Y0 - f * 1.7, w, f * 1.7); g.fillStyle = '#1a1a1a'; g.fillText(d.fileLabel, X0 + f * .7, Y0 - f * 1.35); }
  }
  if (c === 'bubble' && d.vals.bubble) { // 캐릭터가 하는 한마디
    const f = m * .042, [hx, hy] = P.at(.6, .2); g.font = `${f}px HX, sans-serif`;
    const t = d.vals.bubble, w = g.measureText(t).width + f * 1.6, h = f * 2;
    let bx = Math.min(hx + m * .02, L.W - L.safe.x * .6 - w), by = Math.max(ia.y + m * .02, hy - h - m * .06); bx = Math.max(ia.x + m * .02, bx);
    g.fillStyle = '#fff'; rr(g, bx, by, w, h, h * .45); g.fill();
    g.beginPath(); g.moveTo(bx + w * .22, by + h - 1); g.lineTo(bx + w * .12, by + h + f * .8); g.lineTo(bx + w * .4, by + h - 1); g.closePath(); g.fill();
    g.fillStyle = '#1a1a1a'; g.fillText(t, bx + f * .8, by + (h - f) / 2);
  }
}
function drawWindow(g, d, b, L) { // 작업 화면 속: GameAIfy 작업 창(예시 그림) 안에서 결과가 나온 장면. 메뉴 이름은 규칙 파일의 실제 길 안내만 쓴다
  const m = L.m, Y = S.B.colors.yellow, r = m * .018, bar = m * .055;
  g.save(); g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = m * .04; g.fillStyle = '#141414'; rr(g, b.x, b.y, b.w, b.h, r); g.fill(); g.restore();
  g.strokeStyle = '#373533'; g.lineWidth = 2; rr(g, b.x, b.y, b.w, b.h, r); g.stroke();
  g.fillStyle = '#232323'; g.save(); rr(g, b.x, b.y, b.w, b.h, r); g.clip(); g.fillRect(b.x, b.y, b.w, bar); g.restore();
  ['#ff7979', '#fad41c', '#68dc89'].forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.arc(b.x + bar * (.55 + i * .42), b.y + bar / 2, bar * .13, 0, Math.PI * 2); g.fill(); });
  const f = bar * .36; g.font = `${f}px HM, sans-serif`; g.fillStyle = '#adadb5'; g.textAlign = 'center'; g.fillText(fitStr(g, 'GameAIfy' + (d.vals.path && d.vals.path !== 'gameaify.com' ? ' · ' + d.vals.path : ''), b.w * .6), b.x + b.w / 2, b.y + (bar - f) / 2); g.textAlign = 'left';
  const inner = { x: b.x + m * .015, y: b.y + bar + m * .015, w: b.w - m * .03, h: b.h - bar - m * .03 - m * .075 };
  g.save(); rr(g, inner.x, inner.y, inner.w, inner.h, r * .6); g.clip(); place(g, { ...d, fit: d.fit || 'fit' }, inner, .3); g.restore();
  g.strokeStyle = Y; g.lineWidth = Math.max(2, m * .003); rr(g, inner.x, inner.y, inner.w, inner.h, r * .6); g.stroke();
  const bf = m * .026, bt = '생성 완료', bw = (g.font = `${bf}px HX, sans-serif`, g.measureText(bt).width + bf * 2), bh = bf * 1.9, by = inner.y + inner.h + (m * .075 - bh) / 2;
  g.fillStyle = '#2a2a2d'; rr(g, inner.x, by, inner.w * .55, bh, bh / 2); g.fill(); g.fillStyle = '#8c8c92'; g.font = `${bf}px HM, sans-serif`; g.fillText(fitStr(g, d.vals.l2 || '', inner.w * .5), inner.x + bf * .8, by + (bh - bf) / 2);
  g.fillStyle = Y; rr(g, inner.x + inner.w - bw, by, bw, bh, bh / 2); g.fill(); g.fillStyle = '#1a1a1a'; g.font = `${bf}px HX, sans-serif`; g.fillText(bt, inner.x + inner.w - bw + bf, by + (bh - bf) / 2);
}
function pill(g, L, path, x, y, align) { // 사이트 GNB 활성 메뉴와 같은 알약 + 서브 문구
  const m = L.m, pf = m * .032;
  if (AJ && AJ.hide.path) path = '';
  if (path) { g.font = `${pf}px HX, sans-serif`; const w = g.measureText(path).width + pf * 1.8, h = pf * 1.9, x0 = align === 'center' ? x - w / 2 : x, b = { x: x0, y, w, h }, t = cT(g, L, 'path', b);
    g.fillStyle = '#1a1a1a'; rr(g, x0, y, w, h, h / 2); g.fill(); g.fillStyle = 'rgba(250,212,28,.14)'; rr(g, x0, y, w, h, h / 2); g.fill();
    g.fillStyle = S.B.colors.yellow; g.fillText(path, x0 + pf * .9, y + (h - pf) / 2); if (t) g.restore(); L.pathBox = cB(L, 'path', b); }
  if (AJ && AJ.hide.sub) return;
  const sf = m * .026, st = S.B.endCard.sub, sy = y + (path ? pf * 2.6 : 0); g.font = `${sf}px HM, sans-serif`; const sw = g.measureText(st).width, sb = { x: align === 'center' ? x - sw / 2 : align === 'right' ? x - sw : x, y: sy, w: sw, h: sf * 1.3 }, t2 = cT(g, L, 'sub', sb);
  g.fillStyle = '#adadb5'; g.textAlign = align; g.fillText(st, x, sy); g.textAlign = 'left'; if (t2) g.restore(); L.subBox = cB(L, 'sub', sb);
}
function drawNotice(g, d, L) { // 회사 공지 카드를 브랜드 규칙으로: 알약 머리말 · 그라데이션 제목 · 정보 표
  const { W, H, safe, m, wide } = L, v = d.vals, C = S.B.colors, lines = [v.l1 || '', v.l2 || ''], rows = (v.rows || []).filter(r => r[0]).slice(0, 4);
  const colW = wide ? W * .5 : safe.w, cx = wide ? safe.x : safe.x + safe.w / 2, al = wide ? 'left' : 'center';
  if (wide && d.img) { const ia = { x: W * .55, y: 0, w: W * .45, h: H }; place(g, d, ia, .35); fadeL(g, ia.x, W, H); }
  const lw = wide ? W * .11 : m * .22, lg = logo(g, L, wide ? safe.x : cx - lw / 2, safe.y, lw);
  let y = lg.y + lg.h + m * .06; const tf = m * .03, rf = m * .03, rh = rf * 2.2, fs = fit(g, lines, wide ? H * .085 : W * .08, colW * .96);
  const total = (v.tag ? tf * 1.9 + m * .035 : 0) + fs * 2.4 + m * .04 + (rows.length ? rows.length * rh + rf * .8 : 0);
  if (!d.img || wide) y += Math.max(0, (safe.y + safe.h - m * .08 - y - total) / 2) * .8;
  if (v.tag) { g.font = `${tf}px HX, sans-serif`; const w = g.measureText(v.tag).width + tf * 1.8, h = tf * 1.9, x0 = al === 'center' ? cx - w / 2 : cx;
    g.strokeStyle = C.yellow; g.lineWidth = Math.max(2, m * .002); rr(g, x0, y, w, h, h / 2); g.stroke(); g.fillStyle = C.yellow; g.fillText(v.tag, x0 + tf * .9, y + (h - tf) / 2); y += h + m * .035; }
  const R = title2(g, L, lines, cx, y, fs, al, wide ? { x0: safe.x, x1: safe.x + colW } : { x0: safe.x, x1: safe.x + safe.w }), mv = tOn(g); R.draw(); if (mv) g.restore();
  L.textBox = R.tb; y += R.tb.h + fs * .1 + m * .04;
  if (rows.length) { const bw = wide ? colW : safe.w, bh = rows.length * rh + rf * .8;
    g.fillStyle = '#141414'; rr(g, safe.x, y, bw, bh, m * .012); g.fill(); g.strokeStyle = '#373533'; g.lineWidth = 2; g.stroke();
    rows.forEach((r, i) => { const ry = y + rf * .4 + i * rh + (rh - rf) / 2; g.font = `${rf}px HL, sans-serif`; g.fillStyle = '#adadb5'; g.fillText(r[0], safe.x + rf, ry);
      g.font = `${rf}px HX, sans-serif`; g.fillStyle = C.white; g.fillText(fitStr(g, r[1] || '', bw - rf * 7), safe.x + rf * 6, ry); if (i) { g.fillStyle = '#2a2a2a'; g.fillRect(safe.x + rf, y + rf * .4 + i * rh, bw - rf * 2, 1.5); } });
    L.rowsBox = { x: safe.x, y, w: bw, h: bh }; y += bh + m * .03; }
  if (!wide && d.img) { const ia = { x: safe.x, y, w: safe.w, h: Math.max(0, safe.y + safe.h - m * .08 - y) }; if (ia.h > m * .12) { g.save(); rr(g, ia.x, ia.y, ia.w, ia.h, m * .012); g.clip(); place(g, d, ia, .3); g.restore(); } }
  if (v.foot) { const ff = m * .022; g.font = `${ff}px HM, sans-serif`; g.fillStyle = '#98989f'; g.textAlign = 'right'; g.fillText(v.foot, safe.x + safe.w, safe.y + safe.h - ff); g.textAlign = 'left'; }
}
// ---------- 그림 중심 광고 ----------
function scrim(g, b, a = .62) { // 글자 뒤 부드러운 어둠 (가장자리 없이 번지는 타원) — 그림 위 글자 가독성용. 그림 전체를 덮지 않고 글자 둘레만
  const cx = b.x + b.w / 2, cy = b.y + b.h / 2, rx = b.w * .62 + b.h * .45, ry = b.h * 1.05;
  g.save(); g.translate(cx, cy); g.scale(1, ry / rx); const gr = g.createRadialGradient(0, 0, 0, 0, 0, rx);
  gr.addColorStop(0, `rgba(14,14,14,${a})`); gr.addColorStop(.55, `rgba(14,14,14,${a * .72})`); gr.addColorStop(1, 'rgba(14,14,14,0)'); g.fillStyle = gr; g.fillRect(-rx, -rx, rx * 2, rx * 2); g.restore();
}
function twoLines(g, L, lines, x, y, fs, al, col) { // 노랑→코랄 첫 줄 + 흰 둘째 줄 (그림 위라 뒤에 어둠 + 그림자)
  const R = title2(g, L, lines, x, y, fs, al, col), tb = R.tb;
  const mv = tOn(g), sh = !AJ || AJ.text.shadow; if (sh) scrim(g, tb); g.save(); if (sh) { g.shadowColor = 'rgba(0,0,0,.85)'; g.shadowBlur = fs * .35; g.shadowOffsetY = fs * .04; }
  R.draw(); g.restore(); if (mv) g.restore();
  L.textBox = tb;
}
function vfade(g, x, y0, y1, w, a0, a1) { const gr = g.createLinearGradient(0, y0, 0, y1); gr.addColorStop(0, `rgba(26,26,26,${a0})`); gr.addColorStop(1, `rgba(26,26,26,${a1})`); g.fillStyle = gr; g.fillRect(x, Math.min(y0, y1), w, Math.abs(y1 - y0)); }
function drawPoster(g, d, L) { // 그림 포스터: 그림이 화면을 꽉 채우고, 로고는 위·글은 아래에 짧게
  const { W, H, safe, m, wide } = L, v = d.vals, lines = [v.l1 || '', v.l2 || ''];
  if (d.img) place(g, d, wide ? { x: W * .22, y: 0, w: W * .78, h: H } : { x: 0, y: 0, w: W, h: H }, .3, wide ? { x: W * .4, y: safe.y, w: W * .57, h: safe.h, head: .75 } : { x: safe.x, y: safe.y + m * .12, w: safe.w, h: safe.y + safe.h - m * .075 - W * .09 * 2.3 - safe.y - m * .12, head: .6 }); // head: 주인공 위쪽 60%(얼굴·상반신)만 글 위 자리에 맞춘다 — 아래쪽은 글 뒤로 흘러도 된다 // 주인공은 로고 아래 ~ 글 둘째 줄 위 (글이 몸 아래쪽에 조금 얹혀도 된다)
  vfade(g, 0, 0, H * .18, W, .6, 0);
  if (wide) { const gr = g.createLinearGradient(W * .22, 0, W * .5, 0); gr.addColorStop(0, 'rgba(26,26,26,1)'); gr.addColorStop(1, 'rgba(26,26,26,0)'); g.fillStyle = gr; g.fillRect(W * .22, 0, W * .28, H); } // 그림 왼쪽 끝만 바탕으로 녹이고, 글은 뒤 어둠(scrim)으로 읽히게
  else vfade(g, 0, H * .7, H, W, 0, .75);
  logo(g, L, wide ? safe.x : safe.x + safe.w / 2 - m * .11, safe.y, wide ? W * .11 : m * .22);
  const colW = wide ? W * .42 - safe.x : safe.w * .96, fs = fit(g, lines, wide ? H * .1 : W * .09, colW), y0 = safe.y + safe.h - m * .075 - fs * 2.3;
  twoLines(g, L, lines, wide ? safe.x : safe.x + safe.w / 2, y0, fs, wide ? 'left' : 'center', wide ? { x0: safe.x, x1: W * .42 } : { x0: safe.x, x1: safe.x + safe.w });
}
function drawCard(g, d, L) { // 캐릭터 카드: 게임 카드처럼 테두리 안에 캐릭터 · 아래 이름판(첫 줄) · 카드 밖에 둘째 줄
  const { W, H, safe, m, wide } = L, v = d.vals, C = S.B.colors;
  let cb, lg;
  if (wide) { const ch = safe.h, cw = ch * 2 / 3; cb = { x: safe.x + safe.w - cw - W * .04, y: safe.y, w: cw, h: ch }; lg = logo(g, L, safe.x, safe.y, W * .11); }
  else { lg = logo(g, L, safe.x + safe.w / 2 - m * .1, safe.y, m * .2);
    const f2 = m * .045, top = lg.y + lg.h + m * .045, bot = safe.y + safe.h - m * .07 - f2 * 1.5, ah = bot - top; let cw = Math.min(safe.w * .86, ah * 2 / 3), ch = cw * 1.5; if (ch > ah) { ch = ah; cw = ah * 2 / 3; }
    cb = { x: safe.x + (safe.w - cw) / 2, y: top, w: cw, h: ch }; }
  const r = cb.w * .05, bw = Math.max(3, cb.w * .012);
  g.save(); g.shadowColor = 'rgba(250,212,28,.35)'; g.shadowBlur = m * .06; g.fillStyle = '#141414'; rr(g, cb.x, cb.y, cb.w, cb.h, r); g.fill(); g.restore();
  g.save(); rr(g, cb.x, cb.y, cb.w, cb.h, r); g.clip(); if (d.img) place(g, { ...d, fit: d.fit === 'full' ? 'full' : 'fill' }, cb, .3, { x: cb.x, y: cb.y + cb.h * .08, w: cb.w, h: cb.h * .7 }); // 이름판 위로
  vfade(g, cb.x, cb.y + cb.h * .62, cb.y + cb.h, cb.w, 0, .95); g.restore();
  const gb = g.createLinearGradient(cb.x, cb.y, cb.x + cb.w, cb.y + cb.h); gb.addColorStop(0, C.yellow); gb.addColorStop(1, '#ff7979'); g.strokeStyle = gb; g.lineWidth = bw; rr(g, cb.x, cb.y, cb.w, cb.h, r); g.stroke();
  g.strokeStyle = 'rgba(250,212,28,.35)'; g.lineWidth = Math.max(1.5, bw * .35); rr(g, cb.x + bw * 2.2, cb.y + bw * 2.2, cb.w - bw * 4.4, cb.h - bw * 4.4, r * .7); g.stroke();
  if (v.tag) { const tf = cb.w * .045; g.font = `${tf}px HX, sans-serif`; const w = g.measureText(v.tag).width + tf * 1.6, h = tf * 1.8, x0 = cb.x + bw * 4, y0 = cb.y + bw * 4;
    g.fillStyle = 'rgba(26,26,26,.85)'; rr(g, x0, y0, w, h, h / 2); g.fill(); g.fillStyle = C.yellow; g.fillText(v.tag, x0 + tf * .8, y0 + (h - tf) / 2); }
  const nf = fit(g, [v.l1 || ''], cb.w * .13, cb.w * .8), ny = cb.y + cb.h - bw * 4 - nf * 1.35; g.font = `${nf}px HB, sans-serif`; g.textAlign = 'center'; const mv = tOn(g); grad(g, v.l1 || '', cb.x + cb.w / 2, ny, 'center'); if (mv) g.restore(); g.textAlign = 'left';
  const nw = g.measureText(v.l1 || '').width; L.textBox = { x: cb.x + cb.w / 2 - nw / 2, y: ny, w: nw, h: nf * 1.2, fs: nf };
  if (wide) { const colW = cb.x - safe.x - W * .05, fs = fit(g, [v.l2 || ''], H * .075, colW); g.font = `${fs}px HB, sans-serif`; g.fillStyle = C.white; const y = safe.y + safe.h * .42; g.fillText(v.l2 || '', safe.x, y);
    g.font = `${m * .03}px HM, sans-serif`; g.fillStyle = '#adadb5'; g.fillText(S.B.endCard.sub, safe.x, y + fs * 1.5); }
  else { const fs = fit(g, [v.l2 || ''], m * .05, safe.w * .96); g.font = `${fs}px HX, sans-serif`; g.fillStyle = C.white; g.textAlign = 'center'; g.fillText(v.l2 || '', safe.x + safe.w / 2, cb.y + cb.h + m * .03); g.textAlign = 'left'; }
}
function drawGallery(g, d, L) { // 그림 모음: 제목 + 그림 2~4장 칸 (칸마다 스타일 이름)
  const { W, H, safe, m, wide } = L, v = d.vals, lines = [v.l1 || '', v.l2 || ''], C = S.B.colors, imgs = (d.imgs || []).filter(x => x.img).slice(0, 4);
  let area;
  if (wide) { logo(g, L, safe.x, safe.y, W * .11); const fs = fit(g, lines, H * .09, W * .36 - safe.x); twoLines(g, L, lines, safe.x, H * .38, fs, 'left'); area = { x: W * .4, y: safe.y, w: safe.x + safe.w - W * .4, h: safe.h - m * .04 }; }
  else { const lg = logo(g, L, safe.x + safe.w / 2 - m * .11, safe.y, m * .22), fs = fit(g, lines, W * .08, safe.w * .96), y0 = lg.y + lg.h + m * .05;
    twoLines(g, L, lines, safe.x + safe.w / 2, y0, fs, 'center'); const top = y0 + fs * 2.4 + m * .02; area = { x: safe.x, y: top, w: safe.w, h: safe.y + safe.h - m * .06 - top }; }
  const n = imgs.length; if (!n) return;
  const gap = m * .018; let best = null;
  for (let cols = 1; cols <= n; cols++) { const rows = Math.ceil(n / cols), cw = (area.w - gap * (cols - 1)) / cols, chh = (area.h - gap * (rows - 1)) / rows, tw = Math.min(cw, chh * 2 / 3), th = tw * 1.5;
    if (!best || tw * th > best.tw * best.th) best = { cols, rows, tw, th }; }
  const { cols, rows, tw: tW, th: tH } = best, gw = cols * tW + gap * (cols - 1), gh = rows * tH + gap * (rows - 1), gx = area.x + (area.w - gw) / 2, gy = area.y + (area.h - gh) / 2, r = tW * .04;
  imgs.forEach((it, i) => { const row = Math.floor(i / cols), inRow = Math.min(cols, n - row * cols), rx = gx + (gw - (inRow * tW + gap * (inRow - 1))) / 2, b = { x: rx + (i % cols) * (tW + gap), y: gy + row * (tH + gap), w: tW, h: tH };
    g.save(); rr(g, b.x, b.y, b.w, b.h, r); g.clip(); place(g, { img: it.img, pixel: it.pixel, fit: 'fill' }, b, .3, { ...b, h: b.h * .8 }); vfade(g, b.x, b.y + b.h * .75, b.y + b.h, b.w, 0, .85); g.restore();
    g.strokeStyle = i === 0 ? C.yellow : '#373533'; g.lineWidth = Math.max(2, m * .003); rr(g, b.x, b.y, b.w, b.h, r); g.stroke();
    if (it.label) { const f = Math.max(m * .018, tW * .07); g.font = `${f}px HX, sans-serif`; const t = fitStr(g, it.label, tW * .8), w = g.measureText(t).width + f * 1.4, h = f * 1.7;
      g.fillStyle = 'rgba(26,26,26,.85)'; rr(g, b.x + (b.w - w) / 2, b.y + b.h - h - tW * .05, w, h, h / 2); g.fill(); g.fillStyle = C.yellow; g.fillText(t, b.x + (b.w - w) / 2 + f * .7, b.y + b.h - h - tW * .05 + (h - f) / 2); } });
}
function drawThumb(c, d, ch) {
  const g = c.getContext('2d');
  if (d.kind === 'search') { g.fillStyle = '#0a0a0a'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#fff'; rr(g, 20, c.height * .36, c.width - 40, c.height * .3, 12); g.fill();
    g.fillStyle = '#202124'; g.font = '700 13px HX, sans-serif'; g.fillText('스폰서', 40, c.height * .36 + 20); g.fillStyle = '#1a0dab'; g.font = '20px HL, sans-serif'; g.fillText(fitStr(g, d.vals.h1, c.width - 80), 40, c.height * .36 + 50);
    g.fillStyle = '#4d5156'; g.font = '13px HM, sans-serif'; g.fillText(fitStr(g, d.vals.d1, c.width - 80), 40, c.height * .36 + 84); return; }
  const C = S.B.channels[ch], off = document.createElement('canvas'); off.width = C.w; off.height = C.h; render(off.getContext('2d'), C, d);
  const s = Math.min(c.width / C.w, c.height / C.h); g.fillStyle = '#0a0a0a'; g.fillRect(0, 0, c.width, c.height); g.drawImage(off, (c.width - C.w * s) / 2, (c.height - C.h * s) / 2, C.w * s, C.h * s);
}
// ---------- 검사 (코드가 판정) ----------
const tw = s => [...String(s || '')].reduce((n, c) => n + (/[ᄀ-ᇿ　-鿿가-힯＀-￯]/.test(c) ? 2 : 1), 0);
const ck = (name, st, detail) => ({ name, st, detail });
function runChecks(d) {
  const B = S.B, T = S.R.templates[d.kind], v = d.vals, out = [], lim = T.limits;
  const headKeys = Object.keys(lim), head = headKeys.map(k => v[k] || '').join(' '), all = head + ' ' + (v.rows || []).flat().join(' ');
  const banned = [...B.bannedWords, ...((S.folder.rules || {}).extraBannedWords || [])].filter(w => all.toLowerCase().includes(w.toLowerCase()));
  out.push(ck('금지어', banned.length ? 'FAIL' : d.fixes.length ? 'FIX' : 'PASS', banned.length ? `‘${banned.join('’, ‘')}’` : d.fixes.length ? `${d.fixes.length}곳 자동으로 고침` : `회사 ${B.bannedWords.length}개 + 폴더 규칙`));
  const plain = S.R.allowTerms.reduce((s, t) => s.replace(new RegExp('(^|[^A-Za-z0-9])' + t.replace(/[.]/g, '\\.') + '(?=[^A-Za-z0-9]|$)', 'gi'), '$1'), head); // 제품 용어(2D·AI 등)는 빼고 검사
  out.push(ck('숫자·비교', /[0-9０-９%]/.test(plain) ? 'FAIL' : 'PASS', /[0-9０-９%]/.test(plain) ? '제목·문구에 숫자 (날짜·금액은 정보 표에)' : d.kind === 'notice' ? '숫자는 정보 표에만' : '숫자 없음'));
  for (const [w, why] of Object.entries(S.R.warnWords)) if (all.includes(w)) out.push(ck(`‘${w}’`, 'WARN', why));
  const latin = /[A-Za-z]/.test(plain);
  out.push(ck('한글', latin ? 'WARN' : 'PASS', latin ? '영어가 섞여 있음' : '한글 (GameAIfy·AI·2D 같은 제품 용어 예외)'));
  const over = headKeys.filter(k => (d.kind === 'search' ? tw(v[k]) : String(v[k] || '').replace(/\s/g, '').length) > lim[k]);
  out.push(ck('글자 수', over.length ? (d.kind === 'search' ? 'FAIL' : 'WARN') : 'PASS', over.length ? over.map(k => `${k} ${d.kind === 'search' ? tw(v[k]) + '칸' : String(v[k]).replace(/\s/g, '').length + '자'} / ${lim[k]}`).join(' · ') : (d.kind === 'search' ? '제목 30칸 · 설명 90칸 안' : '줄마다 기준 안')));
  const need = d.kind === 'search' ? ['h1', 'd1'] : d.kind === 'cover' ? ['l1'] : ['l1', 'l2'], empty = need.filter(k => !String(v[k] || '').trim());
  out.push(ck('빈 칸', empty.length ? 'FAIL' : 'PASS', empty.length ? empty.join(', ') + ' 비어 있음' : '필수 문구 있음'));
  if (d.kind === 'gallery') out.push(ck('그림 장수', (d.imgs || []).length >= 2 ? 'PASS' : 'FAIL', (d.imgs || []).length >= 2 ? `${d.imgs.length}장` : '그림을 2장 이상 골라 주세요'));
  if (['feature', 'intro', 'poster', 'card'].includes(d.kind)) out.push(ck('캐릭터 이미지', d.imgFile ? 'PASS' : 'FAIL', d.imgFile ? d.imgFile.split('/').pop() : '결과 캐릭터 한 명이 필요해요'));
  if (d.img) { const IC = S.R.image.check, w = d.img.naturalWidth, h = d.img.naturalHeight, ok = Math.abs(w / h - IC.ratio) <= IC.ratioTol, big = w >= IC.minWidth;
    out.push(ck('이미지 크기·비율', ok && big ? 'PASS' : 'WARN', `${w}×${h}` + (ok ? ' · 세로 2:3' : ' · 2:3이 아니라 채널마다 잘리는 부분이 커요') + (big ? '' : ` · 가로 ${IC.minWidth}px보다 작아 흐릿할 수 있어요`))); }
  if (d.kind === 'notice' && (v.rows || []).some(r => /적어 주세요|작품 이름|이벤트 내용|행사장 이름|부스 번호/.test(r[1]))) out.push(ck('정보 표', 'WARN', '아직 예시 값인 줄이 있어요 (날짜·이름을 말해 주세요)'));
  if (d.kind !== 'search') {
    out.push(ck('글꼴·색·로고·AI 표시', S.fontOK ? 'PASS' : 'FAIL', S.fontOK ? `Pretendard · #1a1a1a · #fad41c · 로고 위 · ‘${B.aiMark}’ (코드로)` : 'Pretendard 없음'));
    const c = document.createElement('canvas'), g = c.getContext('2d'), bad = [];
    for (const [k, ch] of Object.entries(B.channels)) {
      c.width = ch.w; c.height = ch.h; const L = render(g, ch, d), m = Math.min(ch.w, ch.h);
      const inS = [L.textBox, L.logoHidden ? null : (L.logoAt || L.logo), L.rowsBox, L.pathBox].filter(Boolean).every(r => r.x >= L.safe.x - 1 && r.y >= L.safe.y - 1 && r.x + r.w <= L.safe.x + L.safe.w + 1 && r.y + r.h <= L.safe.y + L.safe.h + 1);
      if (!inS) bad.push(`${ch.name} 안전영역 밖`); if (L.logoHidden) bad.push(`${ch.name} 로고 숨김`); else if ((L.logoAt || L.logo).w < m * B.logo.minWidthRatio) bad.push(`${ch.name} 로고 작음`); if (L.textBox.fs < m * .045) bad.push(`${ch.name} 글자 작아짐`);
    }
    const hard = bad.filter(b => !b.includes('글자'));
    out.push(ck('채널 4개 배치', hard.length ? 'FAIL' : bad.length ? 'WARN' : 'PASS', bad.length ? bad.join(' · ') : '쇼츠·피드·정사각·16:9 모두 안전영역 안, 로고 최소 크기 이상'));
  }
  return out;
}
