// 광고 작업실 · 단계별 만들기 — 고르기만 하면 광고가 완성된다 (API 없음, 규칙만)
// 규칙: harness/brand.json + harness/studio_rules.json + projects/<폴더>/폴더.json · 그리기·검사: ../shared/adcore.js
'use strict';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const enc = p => p.split('/').map(encodeURIComponent).join('/');
const pad = n => String(n).padStart(2, '0');
const S = { imgCache: {}, ch: 'feed' };
const W = { step: 0, kind: null, fid: null, nid: null, iid: null, char: undefined, copy: 0, h1: 0, d1: 0, custom: {}, rows: {}, foot: null, human: {}, saved: null, newImgs: [], fit: 'fit', fy: null, style: null, concept: null, pair: null, bub: 0, tagi: 0, multi: [], adj: {}, season: null, ev: { on: false, type: 'sale', text: '', s: '', e: '' } };

(async function init() {
  [S.B, S.R] = await Promise.all(['brand', 'studio_rules'].map(n => getJSON(`harness/${n}.json`)));
  S.fontOK = await loadFonts();
  S.logo = recolor(await loadImg('harness/' + S.B.logo.file));
  $('#gnbLogo').src = $('#footLogo').src = S.logo.toDataURL();
  const list = await getJSON('api/projects');
  $('#project').innerHTML = list.map(p => `<option value="${esc(p.name)}">${esc(p.title || p.name)}</option>`).join('');
  $('#project').onchange = e => openProject(e.target.value).then(renderStep);
  await openProject(list[0].name);
  $('#chTabs').innerHTML = Object.entries(S.B.channels).map(([k, c]) => `<button data-k="${k}" class="${k === S.ch ? 'on' : ''}">${esc(c.name.split(' ').pop())}</button>`).join('');
  $('#chTabs').querySelectorAll('button').forEach(b => b.onclick = () => { S.ch = b.dataset.k; $('#chTabs').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); preview(); });
  $('#backBtn').onclick = () => go(-1); $('#nextBtn').onclick = () => go(1);
  { const sb = document.querySelector('.stepbar'); if (sb && window.ResizeObserver) new ResizeObserver(() => document.documentElement.style.setProperty('--stepbarh', sb.offsetHeight + 'px')).observe(sb); } // 단계 막대 실제 높이로 오른쪽 칸 위치를 맞춘다 (막대가 미리보기 윗부분을 덮지 않게)
  $('#checkBtn').onclick = () => { S.autoChecks = false; $('#checks').classList.toggle('hidden'); }; // 직접 열고 닫으면 그대로 둔다
  $('#archToggle').onclick = () => setArchive(false); $('#archShade').onclick = () => setArchive(false);
  setArchive(false); // 보관함은 늘 닫힌 채로 시작 (작업 화면만 보이게)
  $('#navArchive').onclick = e => { e.preventDefault(); setArchive($('#archive').classList.contains('folded')); };
  document.addEventListener('keydown', e => { // 단축키: ← 이전 · → 다음 · Esc 보관함 닫기 (글을 입력하는 중엔 쓰지 않는다)
    if (e.key === 'Escape' && !$('#archive').classList.contains('folded')) return setArchive(false);
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName) || e.altKey || e.ctrlKey || e.metaKey || !$('#archive').classList.contains('folded')) return;
    if (e.key === 'ArrowRight' && !$('#nextBtn').disabled && !$('#nextBtn').classList.contains('hidden')) { e.preventDefault(); go(1); }
    if (e.key === 'ArrowLeft' && !$('#backBtn').disabled) { e.preventDefault(); go(-1); } });
  $('#home').onclick = e => { e.preventDefault(); goHome(); };
  initAdj(); // 로고 = 처음으로 (고른 것 지우고 1단계)
  renderStep();
})().catch(e => { document.body.insertAdjacentHTML('afterbegin', `<p style="color:#ff7979;padding:20px">시작 실패: ${esc(e.message)}</p>`); throw e; });

async function getJSON(u, o) { const r = await fetch(u, o); const j = await r.json(); if (r.status >= 400) throw new Error(j.error || r.status); return j; }
function loadImg(src) { return new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('이미지 로드 실패')); i.src = src; }); }
const url = f => `projects/${encodeURIComponent(S.pname)}/${enc(f)}`;
async function projImg(f) { return S.imgCache[f] || (S.imgCache[f] = await loadImg(url(f))); }
async function loadFonts() { let ok = true; for (const [n, w] of [['HB', 'Black'], ['HX', 'Bold'], ['HL', 'SemiBold'], ['HM', 'Medium']]) { try { const f = new FontFace(n, `url(https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/static/woff2/Pretendard-${w}.woff2)`); await f.load(); document.fonts.add(f); } catch (e) { ok = false; } } return ok; }
function recolor(im) { const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0); const d = g.getImageData(0, 0, c.width, c.height), p = d.data; for (let i = 0; i < p.length; i += 4) if (!(p[i] > 150 && p[i + 1] > 100 && p[i + 2] < 120 && p[i] - p[i + 2] > 80)) p[i] = p[i + 1] = p[i + 2] = 255; g.putImageData(d, 0, 0); return c; }
async function openProject(name) {
  const j = await getJSON('api/project?name=' + encodeURIComponent(name)); S.pname = name; S.folder = j.folder; S.ads = j.ads || [];
  S.chars = await getJSON(`api/files?project=${encodeURIComponent(name)}&dir=${encodeURIComponent('에셋/캐릭터')}`).catch(() => []);
  S.cands = (await getJSON(`api/files?project=${encodeURIComponent(name)}&dir=${encodeURIComponent('에셋/후보')}`).catch(() => [])).map(c => c.file).filter(f => /(_style-.*|_화면캡처).(png|jpe?g|webp)$/i.test(f));
  S.pairs = (S.folder.assets || []).filter(a => a.beforeFile && a.doodleBox); // 낙서(전)·결과(후) 그림 쌍
  await Promise.all([...S.chars.map(c => c.file), ...S.cands, ...S.pairs.flatMap(a => [a.file, a.beforeFile])].map(f => projImg(f).catch(() => null))); renderHistory();
}
function pairBefore(a) { // 낙서 그림을 결과 그림 자리에 맞춘 캔버스 (정렬값은 폴더.json beforeAlign)
  const k = 'aligned:' + a.beforeFile; if (S.imgCache[k]) return S.imgCache[k];
  const raw = S.imgCache[a.beforeFile], t = a.beforeAlign || { s: 1, ox: 0, oy: 0 }; if (!raw) return null;
  const c = document.createElement('canvas'); c.width = a.w; c.height = a.h; const g = c.getContext('2d'); g.fillStyle = '#1a1a1a'; g.fillRect(0, 0, a.w, a.h); g.drawImage(raw, t.ox, t.oy, a.w * t.s, a.h * t.s);
  return (S.imgCache[k] = c);
}
const conceptById = id => S.R.concepts.find(c => c.id === id) || S.R.concepts[0];
const conceptOf = f => { const m = /_c-([a-z]+)/.exec(f || ''); return m ? m[1] : null; }; // 파일 이름 → 그 방식으로 그린 그림인지
const seasonOf = f => { const m = /_season-([a-z]+)/.exec(f || ''); return m ? m[1] : null; }; // 파일 이름 → 어느 시즌 그림인지
const seasonById = id => (S.R.seasons || []).find(s => s.id === id);
const seasonNow = (s, t = new Date()) => { const m = t.getMonth() + 1, nx = m % 12 + 1; return s.months.includes(m) || s.months.includes(nx); }; // 그 달이거나 한 달 앞 (미리 준비)
const curSeason = () => W.season && seasonById(W.season);
const evType = id => (S.R.eventTypes || []).find(t => t.id === id) || { label: '이벤트' };
const curEvent = () => W.ev && W.ev.on && W.ev.text.trim() ? { ...W.ev, label: evType(W.ev.type).label, text: W.ev.text.trim() } : null;
const evDate = E => { const f = x => x ? x.slice(5).replace('-', '.').replace(/^0/, '') : ''; return E.e ? (E.s ? `${f(E.s)} ~ ${f(E.e)}` : `~ ${f(E.e)}`) : ''; };
// 앞 단계(시즌·이벤트)가 고를 문구에 반영: 이벤트 줄(숫자 없을 때) → 시즌 문구 → 기본 문구 순. 맨 앞이 기본값이 된다
const extraL2 = () => { const E = curEvent(), SN = curSeason(); return [...(E && !/[0-9０-９%]/.test(E.text) ? [E.text] : []), ...(SN ? SN.l2s : [])]; };
const featL2 = f => [...extraL2(), ...f.l2s];
function copyPairs(kind, base) {
  if (kind === 'card') return [...extraL2().map(l => [base[0][0], l]), ...base];
  const E = curEvent(), SN = curSeason();
  return [...(E && !/[0-9０-９%]/.test(E.text) ? [[`${E.label} 진행 중`, E.text]] : []), ...(SN ? SN.titles : []), ...base];
}
const extraTag = (l1, l2) => { const E = curEvent(), SN = curSeason(); return E && (l2 === E.text) ? E.label : SN && (SN.l2s.includes(l2) || SN.titles.some(t => t[0] === l1 && t[1] === l2)) ? SN.name : ''; }; // 카드에 붙일 표시
const coverTags = () => { const SN = curSeason(), E = curEvent(); return [...(E ? [E.label] : []), ...(SN ? [SN.name] : []), ...S.R.cover.tags]; };
const whoOf = f => { const m = /_who-([^_.]+)/.exec(f || ''); return m ? m[1] : charName(f); }; // 그림 파일 → 누구(캐릭터·아이템·배경)
const SAMPLE = (id, who = '기사') => `shared/concept_samples/${id}_${who}.jpg`; // 방식 카드용 예시 그림 (이 방식 구도로, 캐릭터별로 미리 그려 둔 것)
// 지금 고른 내용(광고 종류·기능·소개)에 어울리는 그림 조건 → 썸네일·기본 그림이 늘 같은 캐릭터로 고정되지 않게
const thumbOf = (k = W.kind, fid = W.fid, iid = W.iid) => { const T = S.R.thumbs || {}; return (k === 'intro' ? T['intro:' + (iid || (S.R.intros[0] || {}).id)] : fid && T[fid]) || T['kind:' + k] || {}; };
function fitImg(t = thumbOf(), style = W.style) {
  const fs = o => (featOf(o.file) === W.fid ? 4 : 0) + (seasonOf(o.file) ? 0 : 2); // 이 기능 문구에 맞춰 그린 그림이 가장 먼저, 시즌 배경 그림은 나중 (맨 뒤 = pop)
  const L = allImgs().filter(o => !o.file.includes('_화면캡처') && (!conceptOf(o.file) || conceptOf(o.file) === W.concept) && (!featOf(o.file) || featOf(o.file) === W.fid)).sort((a, b) => fs(a) - fs(b)), /* 다른 기능 문구에 맞춰 그린 그림(표정 시트 등)은 그 기능일 때만 */ st = style || t.style, /* 다른 방식(컷인 등) 구도로 그린 그림은 그 방식일 때만 */ by = (w, s) => L.filter(o => (!w || whoOf(o.file) === w) && (!s || styleOf(o.file) === s));
  return ((t.who && (by(t.who, st).pop() || by(t.who).pop())) || (st && by(null, st).pop()) || L[0] || {}).file; // 같은 조건이면 가장 최근 그림
}
const pairById = id => S.pairs.find(a => a.id === id);
function quietDraft(patch) { // 썸네일용: W 를 잠깐 바꿔 그린 결과만 얻고 되돌린다 (검사·세부 조정 없이)
  const keep = { adj: W.adj }; for (const k in patch) keep[k] = W[k]; Object.assign(W, { adj: {}, ...patch });
  S.noChecks = true; try { return draft(); } finally { S.noChecks = false; Object.assign(W, keep); }
}

// ---------- 단계 ----------
const STEPS = [
  { id: 'kind', name: '광고 종류' }, { id: 'topic', name: '알릴 내용' }, { id: 'concept', name: '보여 주는 방식' }, { id: 'style', name: '그림 스타일' }, { id: 'char', name: '그림' }, { id: 'copy', name: '글' }, { id: 'adjust', name: '세부 조정' }, { id: 'done', name: '받기' }]; // 내용·그림 먼저 → 그 그림 위에 얹을 글 (글 카드가 고른 그림으로 바로 보인다)
const optImg = k => ['notice', 'howto', 'cover'].includes(k); // 그림을 넣거나 뺄 수 있는 광고
const fillName = (s, f) => s.replace(/{name}/g, f.l1).replace(/{menu}/g, (f.path || '').split('→')[0].trim());
const skip = id => (id === 'adjust' && W.kind === 'search') || (id === 'concept' && !['feature', 'intro'].includes(W.kind)) || (id === 'style' && (W.concept === 'doodle' || W.kind === 'gallery')) || (id === 'topic' && ['card', 'gallery'].includes(W.kind)); // 공지는 정보 표 배치 그대로, 낙서는 그림 쌍이 정해져 있어 화풍 없음, 카드·모음은 그림이 곧 내용
const usesConcept = () => ['feature', 'intro'].includes(W.kind);
const curFeat = () => W.kind === 'feature' ? S.R.features.find(x => x.id === W.fid) : null;
const conceptOff = id => { const f = curFeat(); return !!(f && f.byConcept && f.byConcept[id] === false); }; // 이 기능엔 안 맞는 방식
const featScene = (f = curFeat()) => { if (!f || !f.byConcept || f.subjectKind || W.kind !== 'feature') return null; const v = f.byConcept[(usesConcept() && W.concept) || 'hero']; return v && typeof v === 'object' ? v : null; }; // 기능 × 방식 장면
const featOf = f => { const m = /_f-([a-z]+)/.exec(f || ''); return m ? m[1] : null; }; // 파일 이름 → 어느 기능 문구에 맞춰 그린 그림인지
const kindGrp = k => k === 'intro' ? 'feature' : k; /* 단계별 만들기: 소개(장점)는 ‘기능·장점 알리기’ 안에서 고른다 */
const fillWho = s => s.replace(/{who}/g, genWho());
const charName = f => f ? f.split('/').pop().replace(/\.\w+$/, '') : '';
function chosen(id) { // 단계마다 고른 것 (단계 표시줄에 작게)
  const T = S.R.templates;
  if (id === 'kind') return W.kind ? T[kindGrp(W.kind)].name : '';
  if (id === 'topic') return W.kind === 'notice' ? (S.R.notices.find(n => n.id === W.nid) || {}).tag || '' : W.kind === 'intro' ? (S.R.intros.find(x => x.id === W.iid) || {}).name || '' : ((f => f.name || f.l1)(S.R.features.find(f => f.id === W.fid) || {})) || '';
  if (id === 'concept') return W.concept ? conceptById(W.concept).name : '';
  if (id === 'style') return W.style ? styleById(W.style).name : '';
  if (id === 'char' && W.kind === 'gallery') return W.multi.length ? `${W.multi.length}장` : '';
  if (id === 'char' && W.concept === 'doodle' && usesConcept()) return W.pair ? `${pairById(W.pair).character} · ${pairById(W.pair).slot}` : '';
  if (id === 'char') return W.char === undefined ? '' : W.char === null ? '그림 없이' : /_(Figma|올림)/.test(W.char) ? '새 그림' : charName(W.char);
  if (id === 'copy') { const d = draft(); return d ? (d.vals.l2 || d.vals.h1 || '') : ''; }
  if (id === 'adjust') { const n = Object.keys(W.adj).reduce((a, k) => a + Object.keys(W.adj[k] || {}).length, 0); return n ? `${n}곳 바꿈` : ''; }
  return '';
}
function ready(id) {
  if (id === 'kind') return !!W.kind;
  if (id === 'topic') return W.kind === 'notice' ? !!W.nid : W.kind === 'intro' ? !!W.iid : !!W.fid;
  if (id === 'concept') return !!W.concept;
  if (id === 'style') return !!W.style;
  if (id === 'char' && W.kind === 'gallery') return W.multi.length >= 2;
  if (id === 'char' && W.concept === 'doodle' && usesConcept()) return !!W.pair;
  if (id === 'char') return W.char !== undefined && (optImg(W.kind) || !!W.char);
  if (id === 'copy') return !!draft(); // 규칙 위반이 있어도 막지 않는다 (확인 필요로 보여 주기만)
  return true;
}
function go(dir) {
  let s = W.step + dir; while (STEPS[s] && skip(STEPS[s].id)) s += dir;
  if (s < 0 || s >= STEPS.length) return;
  if (dir > 0 && !ready(STEPS[W.step].id)) return;
  W.step = s; renderStep(); window.scrollTo({ top: $('#stepper').offsetTop - 90, behavior: 'smooth' });
}
function renderStepper() {
  $('#stepper').innerHTML = STEPS.map((s, i) => { const c = chosen(s.id), done = i < W.step || (i > W.step && ready(s.id) && c);
    return `<li data-i="${i}" class="${i === W.step ? 'on' : ''} ${skip(s.id) ? 'skip' : ''} ${i < W.step ? 'done' : ''}"><b>${i + 1}</b>${s.name}${c && i !== W.step ? `<small>· ${esc(c)}</small>` : ''}</li>`; }).join('');
  $('#stepper').querySelectorAll('li.done').forEach(li => li.onclick = () => { W.step = +li.dataset.i; renderStep(); });
}
function renderStep() {
  const s = STEPS[W.step].id, body = $('#stepBody');
  renderStepper();
  $('#backBtn').disabled = W.step === 0;
  $('#nextBtn').classList.toggle('hidden', s === 'done');
  syncNext();
  ({ kind: stepKind, topic: stepTopic, concept: stepConcept, style: stepStyle, char: stepChar, copy: stepCopy, adjust: stepAdjust, done: stepDone })[s](body);
  if (s === 'topic' && W.kind && !['notice', 'search', 'howto'].includes(W.kind)) evBox(body);
  body.querySelectorAll('[data-bub]').forEach(b => b.onclick = () => { W.bub = +b.dataset.bub; delete W.custom.bubble; renderStep(); });
  preview(); paintImgCtl(); paintTools(); if (s === 'adjust') paintAdj();
}
function card(html, on, cls = '') { return `<button class="pick ${cls} ${on ? 'on' : ''}">${html}</button>`; }
function bindPicks(body, list, onPick) { body.querySelectorAll('.pick').forEach((b, i) => b.onclick = () => { onPick(list[i], i); renderStep(); }); }

// 1. 광고 종류
function stepKind(body) {
  $('#stepTitle').textContent = '어떤 광고를 만들까요?'; $('#stepLead').textContent = '차례대로 고르기만 하면 광고가 완성돼요. 먼저 광고 모양을 하나 골라 주세요.';
  const kinds = Object.keys(S.R.templates).filter(k => !S.R.templates[k].hideWizard);
  body.innerHTML = `<div class="grid g5">${kinds.map(k => card(`<canvas width="360" height="450"></canvas><h3>${esc(S.R.templates[k].name)}</h3><p>${esc(S.R.templates[k].desc)}</p>`, kindGrp(W.kind) === k)).join('')}</div>`;
  body.querySelectorAll('canvas').forEach((c, i) => { const k = kinds[i], d = sample(k); if (d) drawThumb(c, d, 'feed'); });
  bindPicks(body, kinds, k => { if (kindGrp(W.kind) !== k) Object.assign(W, { kind: k, fid: null, nid: null, iid: null, concept: null, pair: null, bub: 0, tagi: 0, char: undefined, multi: [], copy: 0, h1: 0, d1: 0, custom: {}, rows: {}, foot: null, human: {}, saved: null, adj: {} }); });
}
const imgEntry = f => ({ file: f, img: S.imgCache[f], pixel: styleOf(f) === '2d-pixel', label: styleById(styleOf(f)).name });
function sample(k) { // 카드 썸네일 = 실제 그리기 결과
  const f = S.R.features.find(x => x.id === 'face'), n = S.R.notices[0], im = (fid, iid) => S.imgCache[fitImg(thumbOf(k, fid, iid), null)] || null; // 종류마다 내용에 맞는 그림
  const cf = fitImg(thumbOf('card'), null), c0 = cf ? { file: cf } : null;
  const d = k === 'feature' ? { kind: k, vals: { l1: f.l1, l2: f.l2s[0], path: f.path }, img: im('face') }
    : k === 'notice' ? { kind: k, vals: { tag: n.tag, l1: n.titles[0][0], l2: n.titles[0][1], rows: [['기간', '2026.12.01 ~ 12.31'], ['대상', '게임을 만드는 누구나']], foot: n.foot }, img: null }
    : k === 'howto' ? { kind: k, vals: { tag: S.R.howto.tag, l1: fillName(S.R.howto.titles[0][0], f), l2: fillName(S.R.howto.titles[0][1], f), rows: S.R.howto.steps.map(r => [r[0], fillName(r[1], f)]), foot: '' }, img: null }
    : k === 'cover' ? { kind: k, vals: { tag: S.R.cover.tags[0], l1: fillName(S.R.cover.lines[0], f) }, img: im() }
    : k === 'poster' ? { kind: k, vals: { l1: S.R.features[0].l1, l2: S.R.features[0].l2s[0] }, img: im(S.R.features[0].id) }
    : k === 'card' ? { kind: k, vals: { tag: S.R.templates.card.tag, l1: c0 ? whoOf(c0.file) : '기사', l2: S.R.templates.card.titles[0][1] }, img: c0 && S.imgCache[c0.file] }
    : k === 'gallery' ? { kind: k, vals: { l1: S.R.templates.gallery.titles[0][0], l2: S.R.templates.gallery.titles[0][1] }, imgs: [...new Map(allImgs().filter(o => !o.file.includes('_화면캡처')).map(o => [whoOf(o.file), o.file])).values()].slice(0, 4).map(imgEntry) } // 서로 다른 캐릭터·아이템 넷
    : { kind: k, vals: { l1: S.R.intros[0].titles[0][0], l2: S.R.intros[0].titles[0][1], path: S.R.intros[0].path }, img: im(null, S.R.intros[0].id) };
  return d;
}

// 2. 내용 — 카드마다 그 기능·장점에 어울리는 그림(thumbs 표)으로 실제 광고 모습을 작게
const featCard = f => `<h3>${esc(f.name || f.l1)}</h3><p>${esc(f.desc || f.l2s[0])}</p>${f.path ? `<span class="path">${esc(f.path)}</span>` : ''}`; // 고르는 카드는 기능 이름 (광고 제목 l1 과 따로)
function topicThumbs(body, patches) {
  const cv = [...body.querySelectorAll('.pick.tp canvas')];
  patches.forEach((p, i) => { if (!cv[i]) return; const t = thumbOf(p.kind || W.kind, p.fid, p.iid), f = fitImg(t, W.style || null);
    const d = quietDraft({ ...p, char: optImg(p.kind || W.kind) ? (f || null) : f, copy: 0, custom: {}, concept: W.concept && conceptById(W.concept).kinds.includes(p.kind || W.kind) ? W.concept : null }); if (d) drawThumb(cv[i], d, 'feed'); });
}
function stepTopic(body) {
  if (W.kind === 'notice') {
    $('#stepTitle').textContent = '어떤 소식을 알릴까요?'; $('#stepLead').textContent = '날짜·장소는 뒤에서 적어요.';
    body.innerHTML = `<div class="grid g2">${S.R.notices.map(n => card(`<span class="path">${esc(n.tag)}</span><h3>${esc(n.titles[0][0])} ${esc(n.titles[0][1])}</h3><p>${esc(n.rows.map(r => r[0]).join(' · '))}</p>`, W.nid === n.id)).join('')}</div>`;
    return bindPicks(body, S.R.notices, n => { if (W.nid !== n.id) Object.assign(W, { nid: n.id, copy: 0, rows: {}, custom: {}, foot: null }); });
  }
  if (W.kind === 'feature' || W.kind === 'intro') { // 기능·장점 알리기: 기능 하나 또는 GameAIfy 장점 하나
    $('#stepTitle').textContent = '무엇을 알릴까요?'; $('#stepLead').textContent = '기능 하나, 또는 GameAIfy의 장점 하나를 골라 주세요.';
    const G = S.R.topicGroups || [{ id: 'char', name: 'GameAIfy 기능' }, { id: 'intro', name: 'GameAIfy 장점' }], I = S.R.intros.filter(x => !x.hideWizard);
    const inG = g => g.id === 'intro' ? I.map(x => ({ x })) : S.R.features.filter(f => (f.group || 'char') === g.id).map(f => ({ f })), all = G.flatMap(inG); // 묶음 순서 = 카드 순서
    const tc = (h, on) => card(`<canvas width="192" height="240"></canvas><div>${h}</div>`, on, 'tp');
    body.innerHTML = G.map(g => `<div class="sub2">${esc(g.name)}${g.lead ? `<small>${esc(g.lead)}</small>` : ''}</div><div class="grid g3">${inG(g).map(({ f, x }) => f ? tc(featCard(f), W.kind === 'feature' && W.fid === f.id) : tc(`<h3>${esc(x.name)}</h3><p>${esc(x.desc)}</p>`, W.kind === 'intro' && W.iid === x.id)).join('')}</div>`).join('');
    topicThumbs(body, all.map(({ f, x }) => f ? { kind: 'feature', fid: f.id, iid: null } : { kind: 'intro', iid: x.id, fid: null }));
    const fixC = k => (W.concept && !conceptById(W.concept).kinds.includes(k) ? { concept: null } : {}); // 낙서가 진짜로는 장점에만 있다
    return bindPicks(body, all, ({ f, x }) => {
      if (f && !(W.kind === 'feature' && W.fid === f.id)) { const kindChange = subjK() !== (f.subjectKind || ''); // 캐릭터 ↔ 아이템·배경이 바뀌면 고른 그림도 비운다
        Object.assign(W, { kind: 'feature', fid: f.id, iid: null, copy: 0, h1: 0, d1: 0, custom: {}, rows: {} }, fixC('feature'), kindChange ? { char: undefined, concept: W.concept === 'doodle' ? null : W.concept } : {}); }
      if (x && !(W.kind === 'intro' && W.iid === x.id)) Object.assign(W, { kind: 'intro', iid: x.id, fid: null, copy: 0, custom: {} }, fixC('intro'), isObj() ? { char: undefined } : {});
    });
  }
  const FL = W.kind === 'howto' ? S.R.features.filter(f => f.path) : S.R.features; // 따라 하기는 메뉴 길이 정해진 기능만 (메뉴를 지어내지 않게)
  $('#stepTitle').textContent = W.kind === 'howto' ? '어떤 기능의 사용법인가요?' : W.kind === 'cover' ? '어떤 기능 영상의 커버인가요?' : W.kind === 'poster' ? '어떤 기능을 그림으로 보여 줄까요?' : '어떤 기능을 알릴까요?';
  $('#stepLead').textContent = W.kind === 'howto' ? '사용 순서를 보여 줄 기능을 골라 주세요.' : W.kind === 'cover' ? '영상에서 소개하는 기능을 골라 주세요.' : W.kind === 'poster' ? '그림이 광고를 꽉 채우니, 그림으로 보여 주기 좋은 기능이 잘 어울려요.' : '광고에 크게 들어갈 기능을 골라 주세요.';
  body.innerHTML = `<div class="grid g3">${FL.map(f => card(`<canvas width="192" height="240"></canvas><div>${featCard(f)}</div>`, W.fid === f.id, 'tp')).join('')}</div>`;
  topicThumbs(body, FL.map(f => ({ fid: f.id })));
  bindPicks(body, FL, f => { if (W.fid !== f.id) { const kindChange = (S.R.features.find(x => x.id === W.fid) || {}).subjectKind !== f.subjectKind; // 캐릭터 ↔ 아이템이 바뀌면 고른 그림도 비운다
    Object.assign(W, { fid: f.id, copy: 0, h1: 0, d1: 0, custom: {}, rows: {} }, kindChange ? { char: undefined, concept: W.concept === 'doodle' ? null : W.concept } : {}); } });
}

// 알릴 내용 + 진행 중인 이벤트·할인 (선택): 사용자가 적은 실제 내용·기간만 배지로 붙는다 — 도구가 조건을 지어내지 않게
function evBox(body) {
  const E = W.ev, T = S.R.eventTypes || [];
  body.insertAdjacentHTML('beforeend', `<div class="sub2">진행 중인 이벤트·할인<small>있을 때만 켜세요 · 광고 모서리에 배지로 붙고, 문구·그림에도 반영돼요</small></div>
    <div class="evbox"><label class="sw"><input type="checkbox" id="evOn" ${E.on ? 'checked' : ''}><i></i> 이벤트·할인도 함께 알리기</label>
    ${E.on ? `<div class="evrow"><span class="evl">종류</span><div class="seg">${T.map(t => `<button type="button" data-evt="${t.id}" class="${E.type === t.id ? 'on' : ''}">${esc(t.label)}</button>`).join('')}</div></div>
    <div class="fields"><div class="field wide"><label>내용 <span class="cnt" id="evCnt"></span></label><input id="evText" maxlength="24" placeholder="예: 겨울 신규 가입 이벤트" value="${esc(E.text)}"></div>
    <div class="field"><label>시작 (비워도 돼요)</label><input type="date" data-evd="s" value="${esc(E.s)}"></div><div class="field"><label>끝 (꼭 적기)</label><input type="date" data-evd="e" value="${esc(E.e)}"></div></div>
    <p class="note">실제로 진행 중인 것만 적어 주세요. 할인율·금액은 실제 조건 그대로 쓰고, 끝나는 날짜가 없으면 검사에서 막아요. 숫자가 없는 내용은 글 단계의 문구 후보에도 나와요.</p>` : ''}</div>`);
  const cnt = () => { const c = $('#evCnt'); if (c) { const n = W.ev.text.replace(/\s/g, '').length; c.textContent = `${n}/16`; c.classList.toggle('over', n > 16); } };
  $('#evOn').onchange = e => { W.ev.on = e.target.checked; Object.assign(W, { copy: 0, tagi: 0, saved: null }); renderStep(); };
  body.querySelectorAll('[data-evt]').forEach(b => b.onclick = () => { W.ev.type = b.dataset.evt; W.saved = null; renderStep(); });
  const t = $('#evText'); if (t) t.oninput = () => { W.ev.text = t.value; W.copy = 0; W.saved = null; cnt(); live(); };
  body.querySelectorAll('[data-evd]').forEach(x => x.onchange = () => { W.ev[x.dataset.evd] = x.value; W.saved = null; live(); });
  cnt();
}

// 3. 연출 — 같은 문구·그림을 어떤 장면으로 보여 줄지 (카드 그림 = 지금 고른 내용으로 실제로 그린 결과)
function stepConcept(body) {
  $('#stepTitle').textContent = '어떻게 보여 줄까요?'; $('#stepLead').textContent = '같은 내용도 보여 주는 방식에 따라 느낌이 달라요. 카드는 실제로 나올 모습이에요.';
  const L = S.R.concepts.filter(c => c.kinds.includes(W.kind) && (c.id !== 'doodle' || (S.pairs.length && !isObj())) && !(c.scene && isObj()) && !conceptOff(c.id)); // 사람 장면이 정해진 방식은 아이템·배경 그림엔 안 맞음 · 기능이 막은 방식(표정 변경 × 컷인처럼 문구를 증명 못 하는 것)도 숨김
  if (W.concept && !L.some(c => c.id === W.concept)) W.concept = (L[0] || {}).id;
  // 카드 = 이 방식으로 실제 나올 모습. 장면이 정해진 방식은 지금 그림이 그 구도가 아니면 미리 그려 둔 예시 그림으로 보여 준다
  const own = c => c.scene && W.char !== undefined && W.char && conceptOf(W.char) === c.id, useSample = c => c.scene && !own(c) && !allImgs().some(o => conceptOf(o.file) === c.id);
  body.innerHTML = `<div class="grid g4">${L.map(c => card(`<canvas width="300" height="375"></canvas><h3>${esc(c.name)}</h3><p>${esc(c.desc)}</p>${c.scene ? `<p class="note">${useSample(c) ? '예시 그림이에요 · 그림 단계에서 이 구도로 새로 그려요' : '이 구도로 그린 그림이 있어요'}</p>` : ''}`, W.concept === c.id)).join('')}</div>`;
  const cvs = [...body.querySelectorAll('.pick canvas')];
  const ds = L.map(c => quietDraft({ concept: c.id, pair: W.pair || (S.pairs[0] || {}).id, copy: c.id === W.concept ? W.copy : 0, custom: c.id === W.concept ? W.custom : {} }));
  // 예시 그림도 지금 내용의 캐릭터로 (마녀를 고른 내용이면 마녀 예시) — 그 캐릭터 예시가 없으면 기사 예시
  const load = u => S.imgCache[u] ? Promise.resolve(S.imgCache[u]) : loadImg(u).then(im => (S.imgCache[u] = im));
  Promise.all(L.map((c, i) => useSample(c) && ds[i] ? load(SAMPLE(c.id, whoOf(ds[i].imgFile))).catch(() => load(SAMPLE(c.id))).catch(() => null) : null)).then(sm => cvs.forEach((cv, i) => {
    const d = ds[i]; if (d && sm[i]) Object.assign(d, { img: sm[i], imgFile: sm[i].src, pixel: false, fy: null }); if (d) drawThumb(cv, d, 'feed'); }));
  bindPicks(body, L, c => { if (W.concept !== c.id) Object.assign(W, { concept: c.id, copy: (W.concept === 'doodle') !== (c.id === 'doodle') ? 0 : W.copy, custom: {}, pair: c.id === 'doodle' ? (W.pair || (S.pairs[0] || {}).id) : W.pair }); });
}

// 4. 화풍 — 고른 화풍이 그림 프롬프트의 {style} 자리에 들어간다
const styleById = id => S.R.image.styles.find(x => x.id === id) || S.R.image.styles.find(x => x.id === S.R.image.defaultStyle);
const styleOf = f => { const m = /_style-([a-z0-9-]+)/.exec(f || ''); return m ? m[1] : (S.folder.defaultStyle || S.R.image.defaultStyle); }; // 파일 이름 → 화풍
const allImgs = () => [...S.chars.map(c => ({ file: c.file, name: charName(c.file) })), ...[...new Set([...(S.cands || []), ...W.newImgs])].map(f => ({ file: f, name: f.includes('_화면캡처') ? '화면 캡처' : '새 그림' }))];
function styleImg(sid) { // 이 화풍으로 그린 그림 중 지금 내용(캐릭터·아이템·구도)에 가장 맞는 것 → 화풍 카드가 내 광고에서의 모습을 보여 주게
  const want = (W.char && whoOf(W.char)) || thumbOf().who, cc = usesConcept() ? W.concept : null;
  const L = allImgs().filter(o => !o.file.includes('_화면캡처') && styleOf(o.file) === sid);
  const sc = o => (fileK(o.file) === subjK() ? 8 : 0) + (whoOf(o.file) === want ? 4 : 0) + (conceptOf(o.file) ? (conceptOf(o.file) === cc ? 2 : -3) : 0) + (seasonOf(o.file) ? (seasonOf(o.file) === W.season ? 3 : -6) : 0);
  const best = L.map((o, i) => [sc(o), i, o.file]).sort((a, b) => b[0] - a[0] || b[1] - a[1])[0];
  return best ? best[2] : null;
}
function stepStyle(body) {
  $('#stepTitle').textContent = '어떤 그림 스타일이 좋을까요?'; $('#stepLead').textContent = '새로 만드는 그림이 이 스타일로 나와요.';
  const L = S.R.image.styles, n = id => allImgs().filter(o => styleOf(o.file) === id).length, pick = L.map(s => styleImg(s.id));
  body.innerHTML = `<div class="grid g3">${L.map((s, i) => card(`${pick[i] ? `<img src="${url(pick[i])}" alt="" class="${s.id === '2d-pixel' ? 'px' : ''}">` : `<div class="noimg">아직 이 스타일 그림이 없어요</div>`}<h3>${esc(s.name)}</h3><p>${esc(s.desc)}</p><small class="note">${!pick[i] ? '다음 단계에서 새로 만들어요' : fileK(pick[i]) !== subjK() ? `${esc(whoOf(pick[i]))} 그림으로 본 예시 · ${esc(isObj() ? SK[subjK()].who : '캐릭터')} 그림은 다음 단계에서 만들어요` : `${esc(whoOf(pick[i]))} · 이 스타일로 그린 그림` + (n(s.id) > 1 ? ` (모두 ${n(s.id)}장)` : '')}</small>`, W.style === s.id, 'st')).join('')}</div>`;

  bindPicks(body, L, s => { if (W.style !== s.id) { W.style = s.id; W.char = undefined; } });
}

// 5. 캐릭터 (+ 새 그림: Figma로 그리기 또는 파일 올리기). 낙서가 진짜로는 그림 쌍(낙서·결과)에서 고른다
function stepChar(body) {
  if (W.kind === 'gallery') { // 그림 모음: 2~4장을 눌러서 고른다 (고른 순서대로 칸에 들어감)
    const L = allImgs().filter(o => !o.file.includes('_화면캡처'));
    $('#stepTitle').textContent = '모음에 넣을 그림을 골라 주세요'; $('#stepLead').textContent = '2~4장을 눌러서 고르세요. 고른 순서대로 들어가요. 스타일이 서로 다르면 더 눈에 띄어요.';
    body.innerHTML = `<div class="grid g4">${L.map(o => { const k = W.multi.indexOf(o.file); return card(`<img src="${url(o.file)}" alt="">${k >= 0 ? `<b class="order">${k + 1}</b>` : ''}<span>${esc(o.name)}<small class="note"> · ${esc(styleById(styleOf(o.file)).name)}</small></span>`, k >= 0, 'img'); }).join('')}${card(`＋ 새 그림 만들기<br><small class="note">${esc(styleById(W.style).name)} 스타일로</small>`, false, 'new')}</div><div id="imgPanel" class="imgpanel hidden"></div>`;
    [...body.querySelectorAll('.pick:not(.new)')].forEach((b, i) => b.onclick = () => { const f = L[i].file, k = W.multi.indexOf(f); W.multi = k >= 0 ? W.multi.filter(x => x !== f) : [...W.multi, f].slice(-4); W.saved = null; renderStep(); });
    body.querySelector('.pick.new').onclick = openImagePanel; return;
  }
  if (W.concept === 'doodle' && usesConcept()) {
    $('#stepTitle').textContent = '어떤 그림으로 할까요?'; $('#stepLead').textContent = '노란 선 왼쪽은 낙서, 오른쪽은 완성된 게임 그림이에요.';
    body.innerHTML = `<div class="grid g3">${S.pairs.map(a => card(`<canvas width="300" height="375"></canvas><span>${esc(a.character)} · ${esc(a.slot)}</span>`, W.pair === a.id, 'img')).join('')}</div>`;
    body.querySelectorAll('.pick canvas').forEach((cv, i) => { const keep = W.pair; W.pair = S.pairs[i].id; const d = draft(); W.pair = keep; if (d) drawThumb(cv, d, 'feed'); });
    return bindPicks(body, S.pairs, a => { W.pair = a.id; W.saved = null; });
  }
  const st = styleById(W.style), all = allImgs(), isCap = o => o.file.includes('_화면캡처'), same = all.filter(o => isCap(o) ? W.kind === 'howto' : styleOf(o.file) === st.id && fileK(o.file) === subjK()), /* 이 스타일·대상으로 그린 그림 (크리스마스 배경 그림도 여기 함께) */ other = all.filter(o => !same.includes(o));
  $('#stepTitle').textContent = '어떤 그림을 넣을까요?';
  $('#stepLead').textContent = (W.kind === 'howto' ? 'GameAIfy 화면 캡처를 올리면 가장 좋아요. 그림 없이도 돼요.' : optImg(W.kind) ? '그림을 넣거나 빼도 돼요.' : isObj() ? `광고에 들어갈 ${SK[subjK()].who} 그림이에요.` : '광고에 들어갈 캐릭터 그림이에요.') + (same.length ? ' 마음에 드는 그림이 없으면 ‘＋ 새 그림 만들기’를 눌러 주세요.' : ` 아직 ‘${st.name}’ 그림이 없어요. 아래에서 새로 만들어 주세요.`) + (curSeason() && !same.some(o => seasonOf(o.file) === W.season) ? ` 아직 ${curSeason().name} 배경 그림이 없어요 — 새로 만들면 ${curSeason().name} 배경으로 그려요.` : '');
  const opts = [...same, ...other], tag = o => `<span>${esc(o.name)}<small class="note"> · ${esc(styleById(styleOf(o.file)).name)}</small></span>`;
  const none = optImg(W.kind) ? card('그림 없이', W.char === null, 'none') : '';
  body.innerHTML = `<div class="sub2">${esc(st.name)}</div><div class="grid g4">${same.map(o => card(`<img src="${url(o.file)}" alt="">${tag(o)}`, W.char === o.file, 'img')).join('')}${none}${W.kind === 'howto' ? card('＋ 화면 캡처 올리기<br><small class="note">GameAIfy 화면을 캡처한 그림</small><input type="file" accept="image/png,image/jpeg,image/webp" hidden>', false, 'cap') : ''}${card(`＋ 새 그림 만들기<br><small class="note">${esc(st.name)} 스타일로${curSeason() ? ` · ${esc(curSeason().name)} 배경` : ''}${curEvent() ? ` · ${esc(curEvent().label)} 연출` : ''}</small>`, false, 'new')}</div>
    <div id="imgPanel" class="imgpanel hidden"></div>
    ${other.length ? `<details class="edit" ${other.some(o => o.file === W.char) ? "open" : ""}><summary>다른 스타일 그림 ${other.length}장 더 보기</summary><div class="grid g4">${other.map(o => card(`<img src="${url(o.file)}" alt="">${tag(o)}`, W.char === o.file, 'img')).join('')}</div></details>` : ''}`;
  const picks = [...body.querySelectorAll('.pick:not(.none):not(.new):not(.cap)')];
  opts.forEach((o, i) => picks[i].onclick = () => { W.char = o.file; renderStep(); });
  const nb = body.querySelector('.pick.none'); if (nb) nb.onclick = () => { W.char = null; renderStep(); };
  body.querySelector('.pick.new').onclick = openImagePanel;
  const cap = body.querySelector('.pick.cap'); if (cap) { const inp = cap.querySelector('input'); cap.onclick = e => { if (e.target !== inp) inp.click(); }; inp.onchange = () => inp.files[0] && takeCapture(inp.files[0]); }
  if (!same.length && !optImg(W.kind)) openImagePanel();
}
// 캐릭터가 아닌 것을 그리는 기능: 아이템(object) · 배경(background). 틀·목록·파일 이름표가 따로 있다
const SK = { object: { prompt: 'objectPrompt', pool: 'objects', pre: 'obj_', who: '아이템', word: '아이템', check: '아이템이 또렷하고, 사람 캐릭터가 섞이지 않았다' },
  background: { prompt: 'bgPrompt', pool: 'backgrounds', pre: 'bg_', who: '배경', word: '장소', check: '사람 캐릭터 없이 장소만 보인다' } };
const subjK = () => ['feature', 'poster', 'cover'].includes(W.kind) ? (S.R.features.find(x => x.id === W.fid) || {}).subjectKind || '' : '';
const isObj = () => !!subjK();
const fileK = f => Object.keys(SK).find(k => (f || '').includes('_who-' + SK[k].who)) || '';
const isObjFile = f => fileK(f) === subjK() && !!fileK(f);
function genWho() { // 새로 그린 그림을 고른 상태면 파일 이름의 _who- 로 원래 캐릭터를 찾는다 (아이템·배경 기능이면 그 이름표)
  if (isObj()) return SK[subjK()].who;
  const f = W.char || fitImg() || (S.chars[0] || {}).file, m = /_who-([^_.]+)/.exec(f || ''), n = m ? m[1] : charName(f);
  return S.R.image.characterLooks[n] || S.chars.some(c => charName(c.file) === n) ? n : '기사';
}
function useNew(file) { // 새로 만든·올린 그림을 바로 고른 상태로 (모음은 칸 하나에 추가)
  W.newImgs.push(file); W.saved = null;
  if (W.kind === 'gallery') W.multi = [...W.multi.filter(x => x !== file), file].slice(-4); else W.char = file;
}
const lastV = {};
function pickScene(f) { // 기본 장면 + f.scenes 중 하나 (바로 앞과 같은 것은 피한다). studio/app.js 와 같다
  const a = [{ name: '기본', scene: f.scene }, ...(f.scenes || [])], k = 'scene_' + f.id, c = a.filter(x => x.name !== lastV[k]), p = c.length ? c : a, v = p[Math.floor(Math.random() * p.length)];
  lastV[k] = v.name; return v;
}
function byWord(a, hint) { // 글에 맞는 연출: 글 속 말(gamefeelWords)이 가리키는 연출만 남긴다. 없으면 전체에서 무작위
  const w = hint && (S.R.image.gamefeelWords || []).find(([re, key]) => new RegExp(re).test(hint) && a.some(x => x.includes(key))); return w ? a.filter(x => x.includes(w[1])) : a;
}
function vary(p, sk, hint) { // 구도·배경·재미 요소를 요청마다 무작위로 (바로 앞과 같은 것은 피한다). 아이템·배경이면 obj_·bg_ 목록이 있으면 그것을
  const X = sk && SK[sk], V = { ...(S.R.image.variety || {}), ...(X ? { [X.pool]: S.R.image[X.pool] } : {}) };
  return p.replace(/{(camera|place|twist|gamefeel|pool)}/g, (_, k0) => { const k = k0 === 'pool' ? (X ? X.pool : '') : X && V[X.pre + k0] ? X.pre + k0 : k0, a = k0 === 'gamefeel' ? byWord(V[k] || [''], hint) : V[k] || [''], c = a.filter(x => x !== lastV[k]), v = (c.length ? c : a)[Math.floor(Math.random() * (c.length ? c : a).length)]; lastV[k] = v; return v; });
}
function imagePrompt() {
  const I = S.R.image, who = genWho(), f = S.R.features.find(x => x.id === W.fid), n = S.R.notices.find(x => x.id === W.nid), T = S.R.templates[W.kind];
  const it = S.R.intros.find(x => x.id === W.iid) || S.R.intros[0];
  // 장면은 광고 내용에서: 기능별 scene(규칙 파일) + 광고가 말하는 것 + 연출·광고 종류에 맞는 구도(frame)
  const isF = !!f && ['feature', 'howto', 'cover', 'poster'].includes(W.kind), own = !isF && T.scene, CO = usesConcept() && W.concept && conceptById(W.concept), frame = (CO && CO.frame) || T.frame;
  // 그림의 뜻 = 고른 내용의 기본 문구 (글은 그림 다음 단계에서 고르지만, 돌아와 다시 그리면 고친 문구가 뜻이 된다)
  const dv = (draft() || {}).vals || {}, copy = [dv.l1, dv.l2].filter(Boolean).join(' ').replace(/[.。]+$/, '');
  const msg = isF ? `GameAIfy의 “${dv.l1 || f.l1}” 기능 — ${dv.l2 || f.l2s.join(' · ')}` : own ? (copy ? `${copy} (${T.msg})` : T.msg) : W.kind === 'intro' ? copy || it.titles[0].join(' ') : `${n.tag} 소식 — ${copy || n.titles[0].join(' ')}`;
  const action = `이 광고에 얹힐 글과 그 뜻(그림 안에 글자로 쓰지 말고 장면으로만 보여 줄 것): ‘${msg.replace(/[.。]+$/, '')}’. 이 글 옆에 놓였을 때 글이 말하는 것을 그림이 장면으로 보여 주게 — 글자 없이 그림만 봐도 이 말이 읽혀야 한다. 아래 장면의 핵심 장치를 그림 가운데에 크고 또렷하게 그린다.`;
  // 기능에 scenes(스프라이트 시트·포즈 모음·여러 장면 등)가 있으면 기본 장면과 섞어 무작위로 하나 — 등장인물(cast)도 그 장면 것을 쓴다
  // 보여 주는 방식에 장면이 있으면(전·후 비교·여러 모습·컷인) 그 장면이 구도를 정한다 — 기능 장면은 무엇을 보여 줄지(뜻)로만 남는다
  // 기능 × 방식 장면(byConcept): 그림이 문구를 증명하게 (표정 변경이면 같은 얼굴의 다른 표정이 보여야 한다). 있으면 방식 장면·기능 장면보다 먼저
  const FB = featScene(f), alt = isF && !isObj() && !FB && !(CO && CO.scene) ? pickScene(f) : null, base0 = isF ? f.scene : own ? T.scene : W.kind === 'intro' ? it.scene : n.scene;
  let scene = FB ? FB.scene : CO && CO.scene ? `${CO.scene}. 캐릭터의 동작·표정은 위 광고 글의 뜻에 맞게` : (alt ? alt.scene : base0) + (frame ? `. 구도: ${frame}` : '');
  const mood = (alt && alt.mood) || (isF ? f.mood || '당당하고 신비로운' : W.kind === 'notice' ? '밝고 설레는' : '당당하고 신비로운');
  const cast = (FB && FB.cast) || (CO && CO.cast) || (alt && alt.cast) || I.castDefault;
  const EVT = curEvent(); if (EVT) scene = `${scene}. 덧붙일 연출(${EVT.label} 소식): ${evType(EVT.type).scene}. 숫자·글자·가격표는 그리지 않는다`;
  const SN = W.season && seasonById(W.season); if (SN) scene = `${scene}. 시즌 테마(꼭 보이게): ${SN.scene}. 시즌은 배경·소품·빛으로만 보여 주고 캐릭터의 옷·색·얼굴은 그대로 둔다`;
  if (isObj()) { const X = SK[subjK()], w = X.word, j = (a, b) => w + ((w.charCodeAt(w.length - 1) - 0xac00) % 28 ? a : b); // 받침에 맞춰 이/가 · 은/는
    return vary(I[X.prompt].replace('{subject}', '{pool}').replace('{place}', SN ? SN.scene : '{place}'), subjK(), msg).replace('{style}', styleById(W.style).prompt).replace('{action}', action).replace('{scene}', scene.replace(/캐릭터가/g, j('이', '가')).replace(/캐릭터는/g, j('은', '는')).replace(/캐릭터와/g, j('과', '와')).replace(/캐릭터/g, w)).replace('{mood}', mood); }
  // 장면이 구도까지 정해 둔 경우(기능×방식 장면·방식 장면): 무작위 구도·게임 연출이 그 장면을 뒤집지 않게 (예: 표정 비교인데 ‘공중으로 뛰어오른 순간’이 섞이면 문구와 안 맞는 그림이 나온다)
  const fixed = FB || (CO && CO.scene), P0 = fixed ? I.prompt.replace('{camera}', '위 장면에 정한 구도와 배치를 그대로 따른다').replace('{gamefeel}', '위 장면의 배치·자세·표정을 바꾸지 않는 선에서 림라이트·빛줄기·반짝이는 파티클 정도로만') : I.prompt;
  return vary(SN ? P0.replace('{place}', SN.scene) : P0, null, msg) /* 시즌이면 무작위 배경 대신 시즌 배경 */.replace('{style}', styleById(W.style).prompt).replace('{subject}', I.characterLooks[who] || who).replace('{action}', action).replace('{scene}', scene).replace('{mood}', mood).replace('{cast}', cast);
}
function openImagePanel() { // 새 그림: Figma로 그리기 (Claude 앱이 열려 있을 때) · 안 되면 파일 올리기
  const p = $('#imgPanel'); p.classList.remove('hidden');
  p.innerHTML = `<div class="row"><button class="cta" id="fgGo">✦ 이미지 생성하기</button><span class="note" id="aiNote">고른 내용·방식·스타일에 맞춰 그려 줘요. Claude 앱이 열려 있어야 해요.</span></div>
    <label class="drop" id="dz">또는 갖고 있는 그림을 끌어다 놓거나 눌러서 고르세요<input type="file" accept="image/png,image/jpeg,image/webp"></label>`;
  p.querySelector('#fgGo').onclick = () => figmaDraw(p);
  const dz = p.querySelector('#dz'); dz.querySelector('input').onchange = e => e.target.files[0] && takeImage(e.target.files[0]);
  ['dragenter', 'dragover'].forEach(t => dz.addEventListener(t, e => { e.preventDefault(); dz.classList.add('over'); }));
  dz.addEventListener('dragleave', () => dz.classList.remove('over'));
  dz.addEventListener('drop', e => { e.preventDefault(); dz.classList.remove('over'); const f = [...e.dataTransfer.files].find(x => x.type.startsWith('image/')); if (f) takeImage(f); });
  p.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}
async function figmaDraw(row) { // Figma 다리: 요청을 남기고 Claude 앱이 그려 넣을 때까지 기다린다
  const b = row.querySelector('#fgGo'), n = row.querySelector('#aiNote'), t = new Date(); b.disabled = true;
  const st = W.style || S.R.image.defaultStyle, base = `${t.getFullYear()}${pad(t.getMonth() + 1)}${pad(t.getDate())}-${pad(t.getHours())}${pad(t.getMinutes())}${pad(t.getSeconds())}_Figma_who-${genWho()}${usesConcept() && W.concept && conceptById(W.concept).scene ? '_c-' + W.concept : ''}${featScene() ? '_f-' + W.fid : ''}${W.season ? '_season-' + W.season : ''}`; // 방식 표시: 다음에 이 방식을 고르면 이 그림이 먼저 나온다
  const fail = m => { b.disabled = false; n.textContent = `못 그렸어요 (${m}). 아래에 그림 파일을 올려 주세요.`; };
  try {
    const { id } = await getJSON(`api/figma/request?project=${encodeURIComponent(S.pname)}&name=${encodeURIComponent(st === '2d-pixel' ? base + '_원본' : `${base}_style-${st}`)}`, { method: 'POST', body: JSON.stringify({ prompt: imagePrompt(), style: styleById(st).name }) });
    for (let s = 0; s < 600; s += 2) { // 최대 10분
      n.textContent = `이미지 생성 중… (${s}초)`;
      await new Promise(r => setTimeout(r, 2000));
      const j = await getJSON(`api/figma/status?id=${id}`);
      if (j.status === 'error') return fail(j.error || '실패');
      if (j.status !== 'done') continue;
      let file = j.file;
      if (st === '2d-pixel') { n.textContent = '도트로 다듬는 중…'; file = (await getJSON(`api/gen/upload?project=${encodeURIComponent(S.pname)}&name=${encodeURIComponent(`${base}_style-${st}.png`)}`, { method: 'POST', body: await pixelate(await projImg(file)) })).file; }
      await projImg(file); useNew(file); return renderStep();
    }
    fail('10분 동안 응답이 없어요. Claude 앱이 열려 있는지 확인해 주세요');
  } catch (e) { fail(e.message); }
}
function paintImgCtl() { // 미리보기 옆에서 언제든 그림 바꾸기 · 맞춤 · 보이는 곳
  const d = draft(), box = $('#imgCtl');
  if (!d || d.kind === 'search' || d.kind === 'gallery') return box.classList.add('hidden');
  box.classList.remove('hidden');
  const set0 = o => { pushHist(); Object.assign(W, o, { saved: null }); renderStep(); };
  if (d.concept === 'doodle') return imgCtl(box, { files: S.pairs.map(a => ({ file: a.file, name: `${a.character} · ${a.slot}`, src: url(a.file) })), cur: d.imgFile, fit: W.fit, fy: W.fy,
    onPick: f => set0({ pair: (S.pairs.find(a => a.file === f) || {}).id }), onFit: v => set0({ fit: v }), onFy: v => set0({ fy: v }), onNew: null });
  const files = allImgs().sort((a, b) => (styleOf(b.file) === W.style) - (styleOf(a.file) === W.style)).map(o => ({ ...o, name: `${o.name} · ${styleById(styleOf(o.file)).name}`, src: url(o.file) }));
  const set = o => { pushHist(); Object.assign(W, o, { saved: null }); renderStep(); };
  imgCtl(box, { files, cur: d.imgFile, none: optImg(d.kind), fit: W.fit, fy: W.fy,
    onPick: f => set({ char: f }), onFit: v => set({ fit: v }), onFy: v => set({ fy: v }),
    onNew: () => { W.step = STEPS.findIndex(s => s.id === 'char'); renderStep(); openImagePanel(); } });
}
async function takeImage(file) {
  const ext = (file.name.split('.').pop() || 'png').toLowerCase().replace(/[^a-z0-9]/g, ''), t = new Date(), st = W.style || S.R.image.defaultStyle;
  const base = `${t.getFullYear()}${pad(t.getMonth() + 1)}${pad(t.getDate())}-${pad(t.getHours())}${pad(t.getMinutes())}${pad(t.getSeconds())}_올림_who-${genWho()}`;
  const up = (body, name) => getJSON(`api/gen/upload?project=${encodeURIComponent(S.pname)}&name=${encodeURIComponent(name)}`, { method: 'POST', body });
  let r;
  if (st === '2d-pixel') { // 원본은 따로 남기고, 코드가 진짜 저해상도 도트로 바꾼 그림을 쓴다
    await up(file, `${base}_원본.${ext}`);
    const u = URL.createObjectURL(file); try { r = await up(await pixelate(await loadImg(u)), `${base}_style-${st}.png`); } finally { URL.revokeObjectURL(u); }
  } else r = await up(file, `${base}_style-${st}.${ext}`);
  await projImg(r.file); useNew(r.file); renderStep();
}
async function takeCapture(file) { // 따라 하기: 실제 화면 캡처 (화풍 없음, 이름에 _화면캡처)
  const ext = (file.name.split('.').pop() || 'png').toLowerCase().replace(/[^a-z0-9]/g, ''), t = new Date();
  const name = `${t.getFullYear()}${pad(t.getMonth() + 1)}${pad(t.getDate())}-${pad(t.getHours())}${pad(t.getMinutes())}${pad(t.getSeconds())}_화면캡처.${ext}`;
  const r = await getJSON(`api/gen/upload?project=${encodeURIComponent(S.pname)}&name=${encodeURIComponent(name)}`, { method: 'POST', body: file });
  await projImg(r.file); useNew(r.file); renderStep();
}
// 도트 후처리: 가로 w픽셀로 줄이고(평균색) → 색을 colors개로 묶고(k-평균) → 네모 픽셀 그대로 다시 키운다
async function pixelate(img) { // 선명한 도트: 칸마다 평균색(흐려짐) 대신, 칸 안에서 가장 많이 쓰인 팔레트 색 하나로 — 외곽선·하이라이트가 뭉개지지 않는다
  const P = S.R.image.pixel, w = P.w, h = Math.round(w * img.naturalHeight / img.naturalWidth), k = P.colors, f = 4, W2 = w * f, H2 = h * f;
  const bg = document.createElement('canvas'); bg.width = W2; bg.height = H2; const gb = bg.getContext('2d', { willReadFrequently: true });
  gb.imageSmoothingQuality = 'high'; gb.drawImage(img, 0, 0, W2, H2);
  const p = gb.getImageData(0, 0, W2, H2).data, n = W2 * H2;
  // 색 묶기: 비슷한 색을 칸(5비트)으로 모으고, 칸마다 √개수 무게로 k-평균 → 어두운 배경이 색을 다 차지하지 않고 밝은 머리칼·빛도 제 색을 갖는다
  const bins = new Map();
  for (let i = 0; i < n; i++) { const key = (p[i * 4] >> 3) << 10 | (p[i * 4 + 1] >> 3) << 5 | (p[i * 4 + 2] >> 3); const b = bins.get(key) || [0, 0, 0, 0]; b[0] += p[i * 4]; b[1] += p[i * 4 + 1]; b[2] += p[i * 4 + 2]; b[3]++; bins.set(key, b); }
  const pts = [...bins.values()].map(b => [b[0] / b[3], b[1] / b[3], b[2] / b[3], Math.sqrt(b[3])]).sort((a, b) => (a[0] * .3 + a[1] * .59 + a[2] * .11) - (b[0] * .3 + b[1] * .59 + b[2] * .11));
  let cs = Array.from({ length: k }, (_, i) => pts[Math.floor((i + .5) * pts.length / k)].slice(0, 3)); // 밝기 순으로 고르게 시작
  const near = (r, gg, b) => { let best = 0, bd = 1e9; for (let c = 0; c < cs.length; c++) { const d = (r - cs[c][0]) ** 2 + (gg - cs[c][1]) ** 2 + (b - cs[c][2]) ** 2; if (d < bd) { bd = d; best = c; } } return best; };
  for (let it = 0; it < 10; it++) {
    const sum = cs.map(() => [0, 0, 0, 0]);
    for (const q of pts) { const s = sum[near(q[0], q[1], q[2])]; s[0] += q[0] * q[3]; s[1] += q[1] * q[3]; s[2] += q[2] * q[3]; s[3] += q[3]; }
    cs = cs.map((c, i) => sum[i][3] ? [sum[i][0] / sum[i][3], sum[i][1] / sum[i][3], sum[i][2] / sum[i][3]] : c);
  }
  const memo = new Map(), idx = (i) => { const key = (p[i * 4] >> 2) << 12 | (p[i * 4 + 1] >> 2) << 6 | (p[i * 4 + 2] >> 2); let v = memo.get(key); if (v === undefined) { v = near(p[i * 4], p[i * 4 + 1], p[i * 4 + 2]); memo.set(key, v); } return v; };
  const sm = document.createElement('canvas'); sm.width = w; sm.height = h; const g = sm.getContext('2d'), od = g.createImageData(w, h), q = od.data, cnt = new Uint16Array(k), lum = cs.map(c => c[0] * .3 + c[1] * .59 + c[2] * .11);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    cnt.fill(0); let best = 0;
    for (let yy = 0; yy < f; yy++) for (let xx = 0; xx < f; xx++) { const c = idx((y * f + yy) * W2 + x * f + xx); cnt[c] += (yy === 1 || yy === 2) && (xx === 1 || xx === 2) ? 8 : 1; } // 칸 가운데 색이 거의 정한다(표정·작은 디테일이 살아남음), 가장자리는 거들기만
    for (let c = 1; c < k; c++) if (cnt[c] > cnt[best]) best = c;    // 외곽선·눈 지키기: 칸의 1/4 넘게 차지한 훨씬 어두운 색이 있으면 그 색을 — 작게 줄여도 윤곽과 표정이 남는다
    let dk = best; for (let c = 0; c < k; c++) if (cnt[c] >= 8 && lum[c] < lum[dk]) dk = c;
    if (lum[best] - lum[dk] > 55) best = dk;
    const o = (y * w + x) * 4; q[o] = cs[best][0]; q[o + 1] = cs[best][1]; q[o + 2] = cs[best][2]; q[o + 3] = 255;
  }
  g.putImageData(od, 0, 0);
  const s = Math.ceil(1024 / w), out = document.createElement('canvas'); out.width = w * s; out.height = h * s;
  const o = out.getContext('2d'); o.imageSmoothingEnabled = false; o.drawImage(sm, 0, 0, out.width, out.height);
  return new Promise(ok => out.toBlob(ok, 'image/png'));
}

// 6. 문구 (그림 다음)
function stepCopy(body) {
  if (W.kind === 'search') {
    const f = S.R.features.find(x => x.id === W.fid);
    $('#stepTitle').textContent = '검색광고 문구를 골라 주세요'; $('#stepLead').textContent = '제목 하나, 설명 하나를 고르면 돼요. Google 검색 결과에 이렇게 보여요.';
    body.innerHTML = `<div class="sub2">제목</div><div class="grid g3">${f.search.h1s.map((h, i) => card(`<div class="ta"><div class="t">${esc(h)}</div></div>`, W.h1 === i && !W.custom.h1, 'copy')).join('')}</div>
      <div class="sub2">설명</div><div class="grid g2" id="dgrid">${f.search.d1s.map((d, i) => card(`<div class="ta"><div class="d">${esc(d)}</div></div>`, W.d1 === i && !W.custom.d1, 'copy')).join('')}</div>${editBox(['h1', 'd1'])}${fixBox()}`;
    const ps = [...body.querySelectorAll('.pick')], n = f.search.h1s.length;
    ps.forEach((b, i) => b.onclick = () => { if (i < n) { W.h1 = i; delete W.custom.h1; } else { W.d1 = i - n; delete W.custom.d1; } renderStep(); });
    return bindEdit(body);
  }
  if (W.kind === 'howto') { // 따라 하기: 제목 고르기 + 단계 줄 고치기
    const f = S.R.features.find(x => x.id === W.fid), H = S.R.howto;
    $('#stepTitle').textContent = '제목을 고르고 순서를 확인해 주세요'; $('#stepLead').textContent = `‘${f.path}’ 순서로 만들었어요. 실제 화면과 다르면 고쳐 주세요.`;
    body.innerHTML = `<div class="grid g3">${H.titles.map((t, i) => card(`<canvas width="300" height="375"></canvas><div class="ct">${esc(fillName(t[0], f))} ${esc(fillName(t[1], f))}</div>`, W.copy === i && !W.custom.l1 && !W.custom.l2, 'copy')).join('')}</div>
      <div class="sub2">순서</div><div class="fields">${H.steps.map((r, i) => `<div class="field wide"><label>${esc(r[0])}</label><input data-row="${i}" placeholder="${esc(fillName(r[1], f))}" value="${esc(W.rows[i] ?? fillName(r[1], f))}"></div>`).join('')}</div>${editBox(['tag', 'l1', 'l2'])}${fixBox()}`;
    body.querySelectorAll('.pick canvas').forEach((c, i) => drawThumb(c, { ...draft(), vals: { ...draft().vals, l1: fillName(H.titles[i][0], f), l2: fillName(H.titles[i][1], f) } }, 'feed'));
    bindPicks(body, H.titles, (_, i) => { W.copy = i; delete W.custom.l1; delete W.custom.l2; });
    body.querySelectorAll('[data-row]').forEach(x => x.oninput = () => { W.rows[x.dataset.row] = x.value; live(); });
    return bindEdit(body);
  }
  if (W.kind === 'cover') { // 영상 커버: 한 줄 + 머리말
    const f = S.R.features.find(x => x.id === W.fid), CV = S.R.cover;
    $('#stepTitle').textContent = '표지에 크게 넣을 한 줄을 골라 주세요'; $('#stepLead').textContent = '위에 작은 글을 하나 더 달 수 있어요.';
    body.innerHTML = `<div class="grid g4">${CV.lines.map((l, i) => card(`<canvas width="300" height="533"></canvas><div class="ct">${esc(fillName(l, f))}</div>`, W.copy === i && !W.custom.l1, 'copy')).join('')}</div>
      <div class="sub2">위에 다는 작은 글${curSeason() || curEvent() ? '<small>앞에서 적은 이벤트가 맨 앞에 있어요</small>' : ''}</div><div class="bubs tags">${coverTags().map((t, i) => `<button type="button" data-tagi="${i}" class="${W.tagi === i && W.custom.tag == null ? 'on' : ''}">${esc(t || '없음')}</button>`).join('')}</div>${editBox(['tag', 'l1'])}${fixBox()}`;
    body.querySelectorAll('.pick canvas').forEach((c, i) => drawThumb(c, { ...draft(), vals: { ...draft().vals, l1: fillName(CV.lines[i], f) } }, 'shorts'));
    bindPicks(body, CV.lines, (_, i) => { W.copy = i; delete W.custom.l1; });
    body.querySelectorAll('[data-tagi]').forEach(b => b.onclick = () => { W.tagi = +b.dataset.tagi; delete W.custom.tag; renderStep(); });
    return bindEdit(body);
  }
  if (['poster', 'card', 'gallery'].includes(W.kind)) { // 그림 중심: 두 줄 고르기 (포스터는 기능의 둘째 줄, 카드·모음은 규칙 파일 titles)
    const f = S.R.features.find(x => x.id === W.fid), T = S.R.templates[W.kind];
    const TT = W.kind === 'poster' ? featL2(f).map(l => [f.l1, l]) : copyPairs(W.kind, T.titles).map(t => [fillWho(t[0]), t[1]]), xb = (a, b) => { const x = extraTag(a, b); return x ? `<b class="now">${esc(x)}</b>` : ''; }; 
    $('#stepTitle').textContent = '광고에 넣을 글을 골라 주세요';
    $('#stepLead').textContent = W.kind === 'card' ? '카드 이름판에 들어갈 글과 아래 한 줄이에요. 이름은 직접 고칠 수 있어요.' : '그림이 주인공이라 글은 짧게 들어가요. 고르면 미리보기에 바로 보여요.';
    body.innerHTML = `<div class="grid g3">${TT.map(t => card(`<canvas width="300" height="375"></canvas><div class="ct">${xb(t[0], t[1])}${esc(t[0])} ${esc(t[1])}</div>`, W.copy === TT.indexOf(t) && !W.custom.l1 && !W.custom.l2, 'copy')).join('')}</div>${editBox(W.kind === 'card' ? ['tag', 'l1', 'l2'] : ['l1', 'l2'])}${fixBox()}`;
    body.querySelectorAll('.pick canvas').forEach((c, i) => { const d0 = draft(); drawThumb(c, { ...d0, event: d0.event && { ...d0.event, dup: TT[i][1] === d0.vals.ev }, vals: { ...d0.vals, l1: TT[i][0], l2: TT[i][1] } }, 'feed'); });
    bindPicks(body, TT, (_, i) => { W.copy = i; delete W.custom.l1; delete W.custom.l2; });
    return bindEdit(body);
  }
  if (W.kind === 'intro') {
    const it0 = S.R.intros.find(x => x.id === W.iid), it1 = W.concept === 'doodle' ? { ...it0, name: '낙서가 진짜로', titles: conceptById('doodle').titles } : it0, it = { ...it1, titles: copyPairs('intro', it1.titles) }; const xb = (a, b) => { const x = extraTag(a, b); return x ? `<b class="now">${esc(x)}</b>` : ''; }; 
    $('#stepTitle').textContent = '광고에 넣을 글을 골라 주세요'; $('#stepLead').textContent = '고르면 오른쪽 미리보기에 바로 보여요.';
    body.innerHTML = `<div class="grid g3">${it.titles.map((t, i) => card(`<canvas width="300" height="375"></canvas><div class="ct">${xb(t[0], t[1])}${esc(t[0])} ${esc(t[1])}</div>`, W.copy === i && !W.custom.l1 && !W.custom.l2, 'copy')).join('')}</div>${bubbleBox()}${editBox(['l1', 'l2', 'path', ...(W.concept === 'bubble' ? ['bubble'] : [])])}${fixBox()}`;
    body.querySelectorAll('.pick canvas').forEach((c, i) => { const d0 = draft(); drawThumb(c, { ...d0, event: d0.event && { ...d0.event, dup: it.titles[i][1] === d0.vals.ev }, vals: { ...d0.vals, l1: it.titles[i][0], l2: it.titles[i][1], path: it.path } }, 'feed'); });
    bindPicks(body, it.titles, (_, i) => { W.copy = i; delete W.custom.l1; delete W.custom.l2; });
    return bindEdit(body);
  }
  if (W.kind === 'feature') {
    const f = S.R.features.find(x => x.id === W.fid), L2 = featL2(f); const xb = (a, b) => { const x = extraTag(a, b); return x ? `<b class="now">${esc(x)}</b>` : ''; }; 
    $('#stepTitle').textContent = '광고에 넣을 글을 골라 주세요'; $('#stepLead').textContent = `‘${f.l1}’ 아래에 들어가는 한 줄이에요. 고르면 미리보기에 바로 보여요.` + (extraL2().length ? ' 앞에서 적은 이벤트 문구가 맨 앞에 있어요.' : '');
    body.innerHTML = `<div class="grid g3">${L2.map((l, i) => card(`<canvas width="300" height="375"></canvas><div class="ct">${xb(f.l1, l)}${esc(l)}</div>`, W.copy === i && !W.custom.l2, 'copy')).join('')}</div>${bubbleBox()}${editBox(['l1', 'l2', 'path', ...(W.concept === 'bubble' ? ['bubble'] : [])])}${fixBox()}`;
    body.querySelectorAll('.pick canvas').forEach((c, i) => { const d0 = draft(); drawThumb(c, { ...d0, event: d0.event && { ...d0.event, dup: L2[i] === d0.vals.ev }, vals: { ...d0.vals, l1: f.l1, l2: L2[i], path: f.path } }, 'feed'); });
    bindPicks(body, L2, (_, i) => { W.copy = i; delete W.custom.l2; });
    return bindEdit(body);
  }
  const n = S.R.notices.find(x => x.id === W.nid);
  $('#stepTitle').textContent = '제목을 고르고 날짜·장소를 적어 주세요'; $('#stepLead').textContent = '날짜나 금액은 아래 칸에 적어요.';
  body.innerHTML = `<div class="grid g3">${n.titles.map((t, i) => card(`<canvas width="300" height="375"></canvas><div class="ct">${esc(t[0])} ${esc(t[1])}</div>`, W.copy === i && !W.custom.l1 && !W.custom.l2, 'copy')).join('')}</div>
    <div class="sub2">날짜·장소</div><div class="fields">${n.rows.map((r, i) => r[0] === n.dateKey
      ? `<div class="field"><label>${esc(r[0])} 시작</label><input type="date" data-date="s" value="${esc((W.rows.dates || {}).s || '')}"></div><div class="field"><label>${esc(r[0])} 끝 (하루면 비워 두기)</label><input type="date" data-date="e" value="${esc((W.rows.dates || {}).e || '')}"></div>`
      : `<div class="field wide"><label>${esc(r[0])}</label><input data-row="${i}" placeholder="${esc(r[1])}" value="${esc(W.rows[i] || '')}"></div>`).join('')}
      <div class="field wide"><label>주최·문의 (선택)</label><input data-foot value="${esc(W.foot ?? n.foot)}"></div></div>${editBox(['tag', 'l1', 'l2'])}${fixBox()}`;
  body.querySelectorAll('.pick canvas').forEach((c, i) => drawThumb(c, { ...draft(), vals: { ...draft().vals, l1: n.titles[i][0], l2: n.titles[i][1] } }, 'feed'));
  bindPicks(body, n.titles, (_, i) => { W.copy = i; delete W.custom.l1; delete W.custom.l2; });
  body.querySelectorAll('[data-row]').forEach(x => x.oninput = () => { W.rows[x.dataset.row] = x.value; live(); });
  body.querySelectorAll('[data-date]').forEach(x => x.oninput = () => { W.rows.dates = { ...(W.rows.dates || {}), [x.dataset.date]: x.value }; live(); });
  body.querySelector('[data-foot]').oninput = e => { W.foot = e.target.value; live(); };
  bindEdit(body);
}
const LABEL = { l1: '첫 줄', l2: '둘째 줄', path: '아래 작은 글', tag: '위 작은 글', h1: '제목', d1: '설명', bubble: '말풍선' };
function editBox(keys) { // 고른 문구를 조금 고치고 싶을 때만
  const d = draft(); const lim = S.R.templates[W.kind].limits;
  return `<details class="edit" ${keys.some(k => W.custom[k] != null) ? 'open' : ''}><summary>글 직접 고치기</summary><div class="fields">${keys.map(k => `<div class="field ${k === 'd1' ? 'wide' : ''}"><label>${LABEL[k]} <span class="cnt" data-cnt="${k}">${lim[k] ? `${String(d.vals[k] || '').replace(/\s/g, '').length}/${lim[k]}` : ''}</span></label><input data-edit="${k}" value="${esc(W.custom[k] ?? d.raw[k] ?? '')}"></div>`).join('')}</div></details>`;
}
function bindEdit(body) { body.querySelectorAll('[data-edit]').forEach(x => x.oninput = () => { const k = x.dataset.edit; W.custom[k] = x.value; if (x.value === draft().raw[k]) delete W.custom[k]; live(); }); }
function fixBox() { return '<div id="fixBox"></div>'; }
function bubbleBox() { // 말풍선 한마디 연출일 때만: 캐릭터가 할 말 고르기
  if (W.concept !== 'bubble') return '';
  return `<div class="sub2">말풍선</div><div class="bubs">${conceptById('bubble').bubbles.map((b, i) => `<button type="button" data-bub="${i}" class="${W.bub === i && W.custom.bubble == null ? 'on' : ''}">${esc(b)}</button>`).join('')}</div>`;
}
function live() { // 칸을 고칠 때: 다시 그리지 않고 미리보기·검사·표시만 갱신 (입력 커서 유지)
  const d = draft(), lim = S.R.templates[W.kind].limits;
  document.querySelectorAll('[data-cnt]').forEach(c => { const k = c.dataset.cnt, n = String(d.vals[k] || '').replace(/\s/g, '').length; if (lim[k]) { c.textContent = `${n}/${lim[k]}`; c.classList.toggle('over', n > lim[k]); } });
  const fb = $('#fixBox'); if (fb) fb.innerHTML = d.fixes.length ? `<div class="fix"><b>GameAIfy 규칙에 맞게 자동으로 고쳤어요</b>${d.fixes.map(f => `<br><del>${esc(f.from)}</del> → <ins>${esc(f.to || '(뺌)')}</ins>`).join('')}</div>` : '';
  syncNext(); renderStepper(); preview();
}

// 지금 고른 것 → 광고 한 장 (자동 고침 + 검사까지)
function draft() {
  if (!W.kind) return null;
  let raw;
  if (W.kind === 'feature') { const f = S.R.features.find(x => x.id === W.fid); if (!f) return null; raw = { l1: f.l1, l2: featL2(f)[W.copy] || f.l2s[0], path: f.path }; }
  else if (W.kind === 'intro') { const it = S.R.intros.find(x => x.id === W.iid); if (!it) return null; const t = copyPairs('intro', W.concept === 'doodle' ? conceptById('doodle').titles : it.titles)[W.copy] || it.titles[0]; raw = { l1: t[0], l2: t[1], path: it.path }; }
  else if (W.kind === 'howto') { const f = S.R.features.find(x => x.id === W.fid); if (!f) return null; const H = S.R.howto, t = H.titles[W.copy] || H.titles[0];
    raw = { tag: H.tag, l1: fillName(t[0], f), l2: fillName(t[1], f), rows: H.steps.map((r, i) => [r[0], W.rows[i] ?? fillName(r[1], f)]), foot: '' }; }
  else if (W.kind === 'cover') { const f = S.R.features.find(x => x.id === W.fid); if (!f) return null; const CV = S.R.cover; raw = { tag: coverTags()[W.tagi] ?? '', l1: fillName(CV.lines[W.copy] || CV.lines[0], f) }; }
  else if (W.kind === 'poster') { const f = S.R.features.find(x => x.id === W.fid); if (!f) return null; raw = { l1: f.l1, l2: featL2(f)[W.copy] || f.l2s[0] }; }
  else if (W.kind === 'card' || W.kind === 'gallery') { const T = S.R.templates[W.kind], t = copyPairs(W.kind, T.titles)[W.copy] || T.titles[0]; raw = { ...(W.kind === 'card' ? { tag: T.tag } : {}), l1: fillWho(t[0]), l2: t[1] }; }
  else if (W.kind === 'search') { const f = S.R.features.find(x => x.id === W.fid); if (!f) return null; raw = { h1: f.search.h1s[W.h1], h2: '', d1: f.search.d1s[W.d1] }; }
  else { const n = S.R.notices.find(x => x.id === W.nid); if (!n) return null; const t = n.titles[W.copy];
    const ds = W.rows.dates || {}, fmt = s => s ? s.replace(/-/g, '.') : '', dateTxt = ds.s ? fmt(ds.s) + (ds.e && ds.e !== ds.s ? ' ~ ' + (ds.e.slice(0, 4) === ds.s.slice(0, 4) ? ds.e.slice(5).replace('-', '.') : fmt(ds.e)) : '') : '';
    raw = { tag: n.tag, l1: t[0], l2: t[1], rows: n.rows.map((r, i) => [r[0], r[0] === n.dateKey ? (dateTxt || r[1]) : (W.rows[i] || r[1])]), foot: W.foot ?? n.foot }; }
  const cc = usesConcept() ? W.concept : null, CO = cc && conceptById(cc), pair = cc === 'doodle' && (pairById(W.pair) || S.pairs[0]);
  if (cc === 'bubble') raw.bubble = CO.bubbles[W.bub] || CO.bubbles[0];
  const EV = curEvent(); if (EV && !['search', 'howto'].includes(W.kind)) raw.ev = EV.text; // 이벤트 배지 글 (자동 고침을 같이 받는다)
  const vals = { ...raw }; for (const [k, v] of Object.entries(W.custom)) if (v != null && (k !== 'bubble' || cc === 'bubble')) vals[k] = v;
  const imgFile = pair ? pair.file : W.kind === 'search' ? null : W.kind === 'gallery' ? W.multi[0] || null : (W.char === undefined ? (!optImg(W.kind) ? ((CO && CO.scene && allImgs().find(o => conceptOf(o.file) === cc)) || {}).file || fitImg() : null) : W.char); // 이 방식으로 그린 그림이 있으면 그것부터
  const SN = W.season && seasonById(W.season), d = { kind: W.kind, fid: W.fid, nid: W.nid, concept: cc, season: SN ? SN.id : null, seasonDeco: SN ? SN.deco : null, event: EV && raw.ev != null ? { label: EV.label, date: evDate(EV), dup: vals.l2 === vals.ev || vals.l1 === vals.ev } : null, raw, vals, imgFile, img: imgFile ? S.imgCache[imgFile] : null, fit: W.fit, fy: W.fy, adj: W.adj, pixel: !pair && !!imgFile && styleOf(imgFile) === '2d-pixel' };
  if (pair) { const b = pair.doodleBox; Object.assign(d, { before: pairBefore(pair), splitU: (b[0] + b[2] * .75) / pair.w, knobV: (b[1] + b[3] / 2) / pair.h, focusV: (b[1] + b[3] / 2) / pair.h, labels: CO.labels }); }
  if (cc === 'select' && imgFile) d.fileLabel = whoOf(imgFile) + '.png'; // 새로 그린 그림도 긴 파일 이름 대신 캐릭터 이름으로
  if (cc === 'beforeafter') d.labels = CO.labels;
  if (W.kind === 'gallery') d.imgs = W.multi.filter(f => S.imgCache[f]).map(imgEntry);
  d.fixes = autofix(d); d.checks = S.noChecks ? [] : runChecks(d); // 카드 썸네일용은 검사 생략 (4개 크기 렌더가 무거움)
  if (pair) d.checks.push(ck('그림 쌍', d.before ? 'PASS' : 'WARN', d.before ? `${pair.character} · ${pair.slot} (낙서·결과)` : '낙서 그림을 못 불러옴'));
  else if (W.kind === 'gallery') { /* 모음은 스타일이 섞여도 된다 */ }
  else if (imgFile && W.style && !imgFile.includes('_화면캡처') && styleOf(imgFile) !== W.style) d.checks.push(ck('그림 스타일', 'WARN', `고른 스타일은 ${styleById(W.style).name}, 그림은 ${styleById(styleOf(imgFile)).name}`));
  else if (imgFile && W.style && !pair && !imgFile.includes('_화면캡처')) d.checks.push(ck('그림 스타일', 'PASS', styleById(W.style).name));
  if (EV && raw.ev != null && !S.noChecks) { const t0 = new Date(), today = `${t0.getFullYear()}-${pad(t0.getMonth() + 1)}-${pad(t0.getDate())}`, bw = [...S.B.bannedWords, ...((S.folder.rules || {}).extraBannedWords || [])].filter(w => vals.ev.includes(w));
    d.checks.push(ck('이벤트 기간', !EV.e ? 'FAIL' : EV.e < today ? 'FAIL' : EV.s && EV.s > EV.e ? 'FAIL' : 'PASS', !EV.e ? '끝나는 날짜를 적어 주세요 — 기간 없는 할인·이벤트는 올리지 않아요' : EV.e < today ? '이미 끝난 이벤트예요' : EV.s && EV.s > EV.e ? '시작이 끝보다 늦어요' : evDate(EV)));
    if (bw.length) d.checks.push(ck('이벤트 금지어', 'FAIL', `‘${bw.join('’, ‘')}’`));
    if (/[0-9０-９%]/.test(vals.ev)) d.checks.push(ck('이벤트 숫자', 'WARN', '할인율·금액은 실제 조건과 같은지 꼭 확인 (받기 단계에서 체크)'));
    if (String(vals.ev).replace(/\s/g, '').length > 16) d.checks.push(ck('이벤트 글자 수', 'WARN', `${String(vals.ev).replace(/\s/g, '').length}자 / 16 — 배지가 작아져요`)); }
  if (SN && !S.noChecks) { const mm = SN.months.map(x => x + '월').join('·');
    d.checks.push(ck('시즌 시기', seasonNow(SN) ? 'PASS' : 'WARN', seasonNow(SN) ? `${SN.name} 시즌 (${mm})` : `지금은 ${SN.name} 시즌이 아니에요 (보통 ${mm}) — 올리는 날짜를 확인해 주세요`));
    if (imgFile && !imgFile.includes('_화면캡처') && seasonOf(imgFile) !== SN.id) d.checks.push(ck('시즌 그림', 'WARN', `그림이 ${SN.name} 배경이 아니에요 — 그림 단계에서 새로 만들면 ${SN.name} 배경으로 그려요`)); }
  return d;
}

// 미리보기
function preview() {
  const d = draft(), cv = $('#cv'), isS = W.kind === 'search';
  cv.classList.toggle('hidden', isS); $('#textAd').classList.toggle('hidden', !isS); $('#chTabs').classList.toggle('hidden', isS);
  if (!d) { const c = S.B.channels[S.ch]; cv.width = c.w; cv.height = c.h; const g = cv.getContext('2d'); g.fillStyle = '#1a1a1a'; g.fillRect(0, 0, c.w, c.h); g.fillStyle = '#5b5b60'; g.font = `${c.w * 0.045}px HM, sans-serif`; g.textAlign = 'center'; g.fillText('고르면 여기에 바로 그려져요', c.w / 2, c.h / 2); $('#checkBtn').textContent = '검사 —'; $('#checkBtn').className = 'score'; $('#checks').innerHTML = ''; return; }
  if (isS) $('#textAd').innerHTML = `<div class="sp">스폰서</div><div class="url">www.gameaify.com/</div><div class="t">${esc([d.vals.h1, d.vals.h2].filter(Boolean).join(' | '))}</div><div class="d">${esc(d.vals.d1)}</div>`;
  else { const c = S.B.channels[S.ch]; cv.width = c.w; cv.height = c.h; S.lastL = render(cv.getContext('2d'), c, d); S.lastD = d; }
  paintParts();
  const fails = d.checks.filter(c => c.st === 'FAIL'), ok = d.checks.filter(c => c.st === 'PASS' || c.st === 'FIX').length;
  $('#checkBtn').textContent = fails.length ? `확인 필요 ${fails.length}개` : `브랜드 규칙 ${ok}/${d.checks.length} 통과`; $('#checkBtn').className = 'score ' + (fails.length ? 'warn' : 'ok');
  $('#checks').innerHTML = d.checks.map(c => `<li><span class="badge ${c.st}">${{ PASS: '통과', FIX: '고침', WARN: '주의', FAIL: '확인' }[c.st]}</span><span class="t">${esc(c.name)}<span class="d">${esc(c.detail)}</span></span></li>`).join('');
  if (fails.length) { if ($('#checks').classList.contains('hidden')) S.autoChecks = true; $('#checks').classList.remove('hidden'); } // 확인할 게 생기면 저절로 열고,
  else if (S.autoChecks) { S.autoChecks = false; $('#checks').classList.add('hidden'); } // 다 고쳐지면 저절로 연 목록은 다시 접는다 (오른쪽 칸이 길어져 미리보기가 밀리지 않게)
}

// 7. 받기 — 확인할 것 체크 → 받을 크기 고르기 → 내려받기 (보관함에도 같이 저장)
const chSize = c => `${c.w}×${c.h}`;
const pickedCh = () => Object.keys(S.B.channels).filter(k => (W.ratios || {})[k] !== false);
function stepDone(body) {
  const d = draft(), T = S.R.templates[W.kind];
  $('#stepTitle').textContent = '다 됐어요!'; $('#stepLead').textContent = d.kind === 'search' ? '검색광고 글을 확인하고 내려받으세요.' : '확인할 것을 체크하고, 필요한 크기만 골라 내려받으세요.';
  const human = [...T.humanChecks, ...(d.event ? ['이벤트·할인 내용과 기간이 실제와 같다 (지어낸 조건 없음)'] : []), ...(d.concept ? conceptById(d.concept).humanChecks || [] : [])].map(h => isObj() && h === '나오는 캐릭터가 광고 내용과 맞다' ? SK[subjK()].check : h).filter(h => !(h.includes('넣었다면') && h.includes('그림 안에') && !d.imgFile) && !(d.concept === 'doodle' && (h.includes('고른 그림 스타일') || h.startsWith('그림 안에 글자'))));
  const fails = d.checks.filter(c => c.st === 'FAIL');
  body.innerHTML = `<div class="sub2">① 한 번만 확인해 주세요</div><ul class="checks human">${human.map((h, i) => `<li><label style="display:flex;gap:10px"><input type="checkbox" data-h="${i}" ${W.human[i] ? 'checked' : ''}> ${esc(h)}</label></li>`).join('')}</ul>
    ${fails.length ? `<div class="fix"><b>GameAIfy 규칙과 다른 점 ${fails.length}개</b> — 그래도 받을 수 있어요. 기록에 남겨 둘게요.${fails.map(c => `<br>· ${esc(c.name)}: ${esc(c.detail)}`).join('')}</div>` : ''}
    ${d.kind === 'search' ? `<div class="sub2">② 검색광고 글</div><div class="textad">${$('#textAd').innerHTML}</div>`
      : `<div class="sub2">② 받을 크기를 골라 주세요 <small class="note">눌러서 켜고 끄기</small></div><div class="chans pickch">${Object.entries(S.B.channels).map(([k, c]) => `<figure data-ch="${k}" class="${pickedCh().includes(k) ? 'on' : ''}"><canvas width="${c.w}" height="${c.h}" data-k="${k}"></canvas><figcaption><span class="tick"></span>${esc(c.name)}<small class="note">${chSize(c)}</small></figcaption></figure>`).join('')}</div>`}
    <div class="nav" style="justify-content:flex-end;align-items:center;gap:12px"><span class="note" id="dlNote"></span><button id="saveBtn" class="cta solid">내려받기</button></div><div id="doneBox"></div>`;
  body.querySelectorAll('canvas[data-k]').forEach(c => render(c.getContext('2d'), S.B.channels[c.dataset.k], d));
  const upd = () => { const left = human.filter((_, i) => !W.human[i]).length, n = d.kind === 'search' ? 1 : pickedCh().length;
    $('#saveBtn').disabled = !!left || !n; $('#saveBtn').textContent = left ? `확인 ${left}개 남음` : !n ? '크기를 골라 주세요' : d.kind === 'search' ? '내려받기' : `${n}개 내려받기`;
    $('#dlNote').textContent = left || !n ? '' : '보관함에도 같이 저장돼요'; };
  body.querySelectorAll('[data-h]').forEach(x => x.onchange = () => { W.human[x.dataset.h] = x.checked; upd(); });
  body.querySelectorAll('[data-ch]').forEach(f => f.onclick = () => { W.ratios = { ...(W.ratios || {}), [f.dataset.ch]: !f.classList.contains('on') }; f.classList.toggle('on'); upd(); });
  $('#saveBtn').onclick = () => save(d, human); upd();
  if (W.saved) showSaved();
}
function bytes(u) { const s = atob(u.split(',')[1]); const a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; }
function dlName(d, k) { const T = S.R.templates[d.kind], c = S.B.channels[k]; return `GameAIfy_${T.short}_${(c.name.match(/\d+:\d+/) || [k])[0].replace(':', 'x')}.png`; }
function downloadFile(href, name) { return window.SAVEFILE(href, name);  const a = document.createElement('a'); a.href = href; a.download = name; document.body.appendChild(a); a.click(); a.remove(); }
async function save(d, human) {
  const T = S.R.templates[d.kind], t = new Date();
  const id = `${t.getFullYear()}${pad(t.getMonth() + 1)}${pad(t.getDate())}-${pad(t.getHours())}${pad(t.getMinutes())}${pad(t.getSeconds())}_단계_${T.short}`;
  const base = `api/save?project=${encodeURIComponent(S.pname)}&ad=${encodeURIComponent(id)}&file=`, files = [], dls = [];
  $('#saveBtn').disabled = true; $('#saveBtn').textContent = '만드는 중…';
  try {
    if (d.kind === 'search') { const txt = `제목 1: ${d.vals.h1}\n제목 2: ${d.vals.h2 || ''}\n설명: ${d.vals.d1}\n최종 URL: https://www.gameaify.com/\n`; await fetch(base + encodeURIComponent('검색광고.txt'), { method: 'POST', body: txt }); files.push('검색광고.txt'); dls.push({ file: '검색광고.txt', name: 'GameAIfy_검색광고.txt', href: URL.createObjectURL(new Blob([txt], { type: 'text/plain' })) }); }
    else for (const k of pickedCh()) { const ch = S.B.channels[k], c = document.createElement('canvas'); c.width = ch.w; c.height = ch.h; render(c.getContext('2d'), ch, d); const u = c.toDataURL('image/png'); await fetch(base + `${k}.png`, { method: 'POST', body: bytes(u) }); files.push(`${k}.png`); dls.push({ file: `${k}.png`, name: dlName(d, k), href: u, label: ch.name }); }
    const th = document.createElement('canvas'); th.width = 540; th.height = 675; drawThumb(th, d, 'feed'); await fetch(base + 'thumb.jpg', { method: 'POST', body: bytes(th.toDataURL('image/jpeg', .88)) });
    const choices = STEPS.filter(s => s.id !== 'done' && !skip(s.id)).map(s => ({ step: s.name, choice: chosen(s.id) }));
    const rep = { id, mode: 'image', template: T.name, project: S.folder.title, values: d.vals, adjust: Object.keys(W.adj).length ? W.adj : undefined, image: d.imgs ? d.imgs.map(x => x.file) : d.imgFile || null, imageFit: d.imgFile ? { fit: d.fit, fy: d.fy } : null, choices, autoFixes: d.fixes, autoChecks: d.checks, humanChecks: human.map(h => ({ check: h, ok: true })), files, savedAt: new Date().toISOString() };
    const lab = { PASS: '✅', FIX: '🟨 고침', WARN: '⚠', FAIL: '❌' };
    const md = `# 검수 리포트 · ${id}\n\n- 만든 방법: 단계별 선택\n- 광고 종류: ${T.name}\n- 폴더: ${rep.project}\n- 그림: ${rep.image || '없음'}\n- 받은 크기: ${files.join(', ')}\n- 저장: ${rep.savedAt}\n\n## 고른 것\n${choices.map(c => `- ${c.step}: ${c.choice}`).join('\n')}\n\n## 글\n${Object.entries(d.vals).filter(([, v]) => v && v.length).map(([k, v]) => `- ${k}: ${Array.isArray(v) ? v.map(x => x.join(' ')).join(' / ') : v}`).join('\n')}\n\n## 자동으로 고친 것\n${d.fixes.length ? d.fixes.map(f => `- ${f.field}: ‘${f.from}’ → ‘${f.to}’`).join('\n') : '- 없음'}\n\n## 자동 검사\n${d.checks.map(c => `- ${lab[c.st]} **${c.name}** — ${c.detail}`).join('\n')}\n\n## 사람 확인\n${human.map(h => `- ☑ ${h}`).join('\n')}\n`;
    await fetch(base + encodeURIComponent('검수리포트.json'), { method: 'POST', body: JSON.stringify(rep, null, 2) });
    await fetch(base + encodeURIComponent('검수리포트.md'), { method: 'POST', body: md });
    for (const x of dls) { downloadFile(x.href, x.name); await new Promise(r => setTimeout(r, 400)); }
    W.saved = { id, files, dls }; await openProject(S.pname); renderStep();
  } catch (e) { $('#saveBtn').disabled = false; $('#saveBtn').textContent = '다시 시도'; $('#dlNote').textContent = '받지 못했어요: ' + e.message; }
}
function showSaved() {
  const b = `projects/${encodeURIComponent(S.pname)}/광고/${encodeURIComponent(W.saved.id)}/`;
  $('#saveBtn').disabled = true; $('#saveBtn').textContent = '받았어요'; $('#dlNote').textContent = '';
  $('#doneBox').innerHTML = `<div class="done"><b>내려받았어요</b> · 보관함에도 저장했어요<br><span class="note">안 받아졌다면 하나씩 눌러 주세요:</span><br>${W.saved.files.map(f => { const x = (W.saved.dls || []).find(o => o.file === f); return `<a href="${b}${encodeURIComponent(f)}" download="${esc(x ? x.name : f)}">${esc(x && x.label ? x.label : f)}</a>`; }).join('')}<br><button class="btn" id="again" style="margin-top:10px">＋ 새 광고 만들기</button></div>`;
  $('#again').onclick = goHome;
}
function goHome() { // 처음으로: 고른 것을 지우고 1단계, 맨 위로
  Object.assign(W, { step: 0, kind: null, fid: null, nid: null, iid: null, concept: null, pair: null, bub: 0, char: undefined, multi: [], copy: 0, h1: 0, d1: 0, custom: {}, rows: {}, foot: null, human: {}, saved: null, adj: {}, season: null, ev: { on: false, type: 'sale', text: '', s: '', e: '' } }); HIST.past = []; HIST.fut = []; renderStep(); window.scrollTo({ top: 0, behavior: 'smooth' });
}
function setArchive(open) { // 보관함 서랍 열기·닫기
  $('#archive').classList.toggle('folded', !open); $('#archShade').classList.toggle('hidden', !open); $('#navArchive').classList.toggle('on', open);
  document.body.classList.toggle('noscroll', open); if (open) $('#archToggle').focus();
}
function syncNext() { // 다음 버튼 + 왜 못 넘어가는지 한 줄 (오류 예방: 막힌 이유를 바로 보여 준다)
  const id = STEPS[W.step].id, ok = ready(id), b = $('#nextBtn'); b.disabled = !ok;
  const why = { kind: '광고 종류를 하나 골라 주세요', topic: '알릴 내용을 하나 골라 주세요', concept: '보여 주는 방식을 하나 골라 주세요', style: '그림 스타일을 하나 골라 주세요', char: W.kind === 'gallery' ? '그림을 2장 이상 골라 주세요' : '그림을 하나 고르거나 새로 만들어 주세요', copy: '글을 하나 골라 주세요' }[id];
  $('#navHint').textContent = ok || id === 'done' ? (W.step < STEPS.length - 1 ? `${W.step + 1} / ${STEPS.length} 단계 · → 키로 넘어가요` : '') : why || '';
}
function renderHistory() {
  const base = `projects/${encodeURIComponent(S.pname)}/광고/`;
  if ($('#archCount')) $('#archCount').textContent = S.ads.length ? `${S.ads.length}개` : '';
  if ($('#navCount')) $('#navCount').textContent = S.ads.length || '';
  $('#history').innerHTML = !S.ads.length ? '<div class="empty">아직 없음</div>' : S.ads.slice(0, 24).map(a => { const r = a.report || {}, v = r.values || {}, title = v.l1 ? `${v.l1} ${v.l2 || ''}` : v.h1 || (r.copy || []).join(' ');
    return `<div class="ad"><img src="${base}${encodeURIComponent(a.id)}/thumb.jpg" alt="" onerror="this.style.visibility='hidden'"><div><b>${esc(title)}</b><br><span class="note">${esc(r.template || '영상')}</span><br>${a.files.filter(f => /\.(png|mp4|txt)$/.test(f)).map(f => `<a href="${base}${encodeURIComponent(a.id)}/${encodeURIComponent(f)}" target="_blank">${esc(f.replace(/\.\w+$/, ''))}</a>`).join('')}</div></div>`; }).join('');
}

// 7. 세부 조정 — 부분(컴포넌트)을 골라 크기·위치·색을 다듬는다. 미리보기에는 고를 수 있는 부분이 점선으로 보인다
const PARTS = [
  { k: 'text', name: '제목', what: '크기 · 줄 간격 · 정렬 · 색', tip: '광고 제목 두 줄이에요. 미리보기에서 제목을 끌어 옮길 수도 있어요.' },
  { k: 'img', name: '그림', what: '확대 · 위치 · 밝기 · 빈 곳', tip: '그림 위를 끌면 옮겨지고, 휠로 확대돼요.' },
  { k: 'logo', name: '로고', what: '크기 · 위치 · 보이기', tip: 'GameAIfy 로고예요. 숨기면 검사에서 ‘확인 필요’로 표시돼요.' },
  { k: 'path', name: '길 안내', what: '메뉴 알약 크기 · 위치', tip: '‘AI 도구 → 기능’처럼 메뉴 길을 알려 주는 알약이에요.' },
  { k: 'sub', name: '소개 줄', what: '아래 한 줄 크기 · 위치', tip: '맨 아래 한 줄 소개예요. AI 생성 표시는 옮기거나 숨길 수 없어요.' },
  { k: 'tag', name: '이름표', what: '전·후 이름표 크기 · 위치', tip: '그림 위 이름표예요. 둘이 함께 움직여요.' },
  { k: 'badge', name: '이벤트 배지', what: '배지 크기 · 위치', tip: '진행 중인 이벤트 배지예요. 옮겨서 겹치면 검사에서 알려 줘요.' }];
function boxesOf() { const L = S.lastL || {}, o = []; if (L.evBox) o.push(['badge', L.evBox]); (L.tagBoxes || []).forEach(b => o.push(['tag', b])); if (L.pathBox) o.push(['path', L.pathBox]); if (L.subBox) o.push(['sub', L.subBox]); if (L.logoAt && !L.logoHidden) o.push(['logo', L.logoAt]); if (L.textBox) o.push(['text', L.textBox]); return o; }
function partsAvail(d) { const L = S.lastL || {}, hasImg = !!(d && (d.img || (d.imgs && d.imgs.length)));
  return PARTS.filter(p => p.k === 'text' || p.k === 'logo' || (p.k === 'img' && hasImg) || (p.k === 'path' && (L.pathBox || AV('hide', 'path'))) || (p.k === 'sub' && (L.subBox || AV('hide', 'sub'))) || (p.k === 'tag' && ((L.tagBoxes || []).length || AV('hide', 'tag'))) || (p.k === 'badge' && L.evBox)); }
const partChanged = k => !!(W.adj[k] && Object.keys(W.adj[k]).length) || !!(W.adj.hide && W.adj.hide[k]);
function paintParts() { // 세부 조정 단계: 미리보기 위에 고를 수 있는 부분을 점선 상자 + 이름으로 (고른 부분은 노란 실선)
  const box = $('#partBoxes'); if (!box) return; const on = STEPS[W.step].id === 'adjust' && S.lastL && W.kind !== 'search';
  if (!on) { box.innerHTML = ''; return; }
  const cv = $('#cv'), r = cv.getBoundingClientRect(), pr = $('#pvbox').getBoundingClientRect(), k = r.width / cv.width, seen = {};
  box.innerHTML = boxesOf().map(([n, b]) => { const first = !seen[n]; seen[n] = 1; const P = PARTS.find(p => p.k === n);
    return `<div class="pbx ${n === ADJ.tab ? 'on' : ''} ${n === 'sub' ? 'lb' : ''}" style="left:${r.left - pr.left + b.x * k - 3}px;top:${r.top - pr.top + b.y * k - 3}px;width:${b.w * k + 6}px;height:${b.h * k + 6}px">${first ? `<span>${P.name}</span>` : ''}</div>`; }).join('');
}
function stepAdjust(body) {
  $('#stepTitle').textContent = '마지막으로 다듬어 볼까요?';
  $('#stepLead').textContent = '바꿀 부분을 고르고 크기·위치·색을 조정해요. 오른쪽 미리보기의 점선 상자를 눌러 고르거나 끌어서 옮겨도 돼요. 안 바꿔도 되니 그대로 ‘다음’을 눌러도 괜찮아요.';
  body.innerHTML = `<div class="sub2">① 바꿀 부분 고르기</div><div id="partPick" class="partpick"></div>
    <div class="sub2">② 조정하기</div>
    <div class="adjpanel"><div class="adjph"><div><b id="partName"></b><span id="partDesc" class="note"></span></div><span class="sp"></span><button class="btn line sm" data-act="undo" title="되돌리기 (Ctrl+Z)">↶ 되돌리기</button><button class="btn line sm" data-act="reset">모두 처음대로</button></div>
    <div id="adjBody"></div><p class="note adjnote">네 가지 크기(9:16·4:5·1:1·16:9)에 함께 적용돼요. 색은 브랜드 색 안에서만 골라요.</p></div>`;
  body.querySelector('[data-act="undo"]').onclick = undo;
  body.querySelector('[data-act="reset"]').onclick = () => { pushHist(); W.adj = {}; W.saved = null; commit(); renderStepper(); };
}

// ---------- 세부 조정 (빌더) — 미리캔버스·디자인 툴처럼: 끌어 옮기기 · 휠 확대 · 슬라이더 · 되돌리기 ----------
// 값은 W.adj = { img:{zoom,dx,dy,bright,contrast,sat,flip,blur,fillDark,soft}, text:{scale,dx,dy,color,shadow,gap,l2,align}, logo·path·sub·tag·badge:{s,dx,dy}, hide:{logo,path,sub,tag} } → draft().adj → adcore render (부분마다 따로)
const HIST = { past: [], fut: [] }, ADJ = { tab: 'text' };
const snapW = () => JSON.stringify({ adj: W.adj, fit: W.fit, fy: W.fy, char: W.char === undefined ? '__u' : W.char, custom: W.custom });
function pushHist() { const s = snapW(); if (HIST.past[HIST.past.length - 1] !== s) HIST.past.push(s); if (HIST.past.length > 80) HIST.past.shift(); HIST.fut = []; paintTools(); }
function restoreW(s) { const o = JSON.parse(s); Object.assign(W, { adj: o.adj || {}, fit: o.fit, fy: o.fy, char: o.char === '__u' ? undefined : o.char, custom: o.custom || {}, saved: null }); renderStep(); }
function undo() { if (!HIST.past.length) return; HIST.fut.push(snapW()); restoreW(HIST.past.pop()); }
function redo() { if (!HIST.fut.length) return; HIST.past.push(snapW()); restoreW(HIST.fut.pop()); }
const AV = (grp, k) => ((W.adj[grp] || {})[k] ?? AJ0[grp][k]);
function setAV(grp, k, v) { W.adj = { ...W.adj, [grp]: { ...(W.adj[grp] || {}), [k]: v } }; if (v === AJ0[grp][k]) { delete W.adj[grp][k]; if (!Object.keys(W.adj[grp]).length) delete W.adj[grp]; } W.saved = null; }
function quick() { // 끌거나 슬라이더를 움직이는 동안: 검사 없이 미리보기만 다시 그림 (빠르게)
  const d = S.lastD; if (!d || W.kind === 'search') return; d.adj = W.adj; const c = S.B.channels[S.ch], cv = $('#cv'); S.lastL = render(cv.getContext('2d'), c, d); paintParts(); }
let rafQ = 0; const quickSoon = () => { if (!rafQ) rafQ = requestAnimationFrame(() => { rafQ = 0; quick(); }); };
function commit() { preview(); paintAdj(); paintTools(); renderStepper(); } // 손을 뗐을 때: 검사·표시까지
function paintTools() {
  const on = !!draft() && W.kind !== 'search', inAdj = STEPS[W.step].id === 'adjust'; $('#tools').classList.toggle('hidden', !on);
  $('#adjGo').classList.toggle('hidden', !on || inAdj || STEPS[W.step].id === 'done'); $('#adjGo').classList.toggle('changed', !!Object.keys(W.adj).length);
  $('#undoBtn').disabled = !HIST.past.length; $('#redoBtn').disabled = !HIST.fut.length; $('#adjReset').disabled = !Object.keys(W.adj).length;
  document.querySelectorAll('[data-act="undo"]').forEach(b => b.disabled = !HIST.past.length); document.querySelectorAll('[data-act="reset"]').forEach(b => b.disabled = !Object.keys(W.adj).length);
}
function paintAdj() {
  const d = draft(); if (!d || !$('#adjBody')) return; const hasImg = !!d.img || !!(d.imgs && d.imgs.length);
  const avail = partsAvail(d); if (!avail.some(p => p.k === ADJ.tab)) ADJ.tab = avail[0] ? avail[0].k : 'text'; const T = ADJ.tab, P = PARTS.find(p => p.k === T);
  $('#partPick').innerHTML = avail.map(p => `<button class="part ${p.k === T ? 'on' : ''} ${partChanged(p.k) ? 'changed' : ''}" data-tab="${p.k}"><b>${p.name}</b><small>${p.what}</small><i class="cdot" title="바꾼 것이 있어요"></i></button>`).join('');
  $('#partPick').querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { ADJ.tab = b.dataset.tab; paintAdj(); paintParts(); });
  $('#partName').textContent = P.name; $('#partDesc').textContent = P.tip;
  const sl = (grp, k, label, min, max, step, unit, mul = 1) => { const v = AV(grp, k); return `<label class="sl"><span>${label}</span><input type="range" data-g="${grp}" data-k="${k}" data-mul="${mul}" min="${min}" max="${max}" step="${step}" value="${Math.round(v * mul * 100) / 100}"><output>${Math.round(v * mul)}${unit}</output><button class="rz" data-rz="${grp}.${k}" title="처음대로" ${v === AJ0[grp][k] ? 'disabled' : ''}>⟲</button></label>`; };
  const sw = (grp, k, label, inv) => { const v = AV(grp, k); return `<label class="sw"><input type="checkbox" data-g="${grp}" data-k="${k}" data-inv="${inv ? 1 : 0}" ${(inv ? !v : v) ? 'checked' : ''}><i></i><span>${label}</span></label>`; };
  const seg = (grp, k, label, opts) => `<div class="sl"><span>${label}</span><div class="seg">${opts.map(([v, n]) => `<button data-sg="${grp}.${k}" data-v="${v}" class="${AV(grp, k) === v ? 'on' : ''}">${n}</button>`).join('')}</div></div>`;
  const part = (k, label, hideK, note = '') => sw('hide', hideK, label + ' 보이기', true) + sl(k, 's', '크기', 50, 200, 1, '%', 100) + sl(k, 'dx', '좌우 위치', -50, 50, 1, '', 100) + sl(k, 'dy', '위아래 위치', -50, 50, 1, '', 100) + (note ? `<p class="note">${note}</p>` : '');
  const L0 = S.lastL || {}, has = { tag: !!(L0.tagBoxes && L0.tagBoxes.length), badge: !!L0.evBox, path: !!L0.pathBox, sub: !!L0.subBox };
  let h = '';
  if (T === 'img') h = !hasImg ? '<p class="note">고른 그림이 없어요. 그림 단계에서 먼저 골라 주세요.</p>' : W.kind === 'gallery' ? '<p class="note">그림 모음은 칸마다 그림이 꽉 차게 들어가요. 밝기만 바꿀 수 있어요.</p>' + sl('img', 'bright', '밝기', 50, 150, 1, '%') :
    '<b class="adjh">자리·크기</b>' + sl('img', 'zoom', '확대', 50, 250, 1, '%', 100) + sl('img', 'dx', '좌우 위치', -50, 50, 1, '', 100) + sl('img', 'dy', '위아래 위치', -50, 50, 1, '', 100) + sw('img', 'flip', '좌우 반전') +
    '<b class="adjh">색</b>' + sl('img', 'bright', '밝기', 50, 150, 1, '%') + sl('img', 'contrast', '대비', 50, 150, 1, '%') + sl('img', 'sat', '채도', 0, 200, 1, '%') +
    '<b class="adjh">그림이 안 닿는 빈 곳</b>' + sl('img', 'soft', '가장자리 부드럽게', 40, 250, 1, '%') + sl('img', 'fillDark', '빈 곳 밝기', 10, 100, 1, '%') + sl('img', 'blur', '흐림 정도', 0, 300, 1, '%') +
    `<p class="note">${W.fit === 'blur' ? '‘흐리게 채우기’라서 빈 곳에 같은 그림이 흐리게 깔려요.' : '흐림 정도는 맞춤에서 ‘흐리게 채우기’를 골랐을 때 쓰여요.'} 그림이 칸을 꽉 채우면 빈 곳 설정은 보이지 않아요.</p>`;
  if (T === 'text') h = '<b class="adjh">크기</b>' + sl('text', 'scale', '글 크기', 60, 160, 1, '%', 100) + sl('text', 'l2', '둘째 줄 크기', 50, 130, 1, '%', 100) + sl('text', 'gap', '줄 간격', 80, 160, 1, '%', 100) +
    '<b class="adjh">배치</b>' + seg('text', 'align', '정렬', [['auto', '자동'], ['left', '왼쪽'], ['center', '가운데'], ['right', '오른쪽']]) + sl('text', 'dx', '좌우 위치', -40, 40, 1, '', 100) + sl('text', 'dy', '위아래 위치', -40, 40, 1, '', 100) +
    '<b class="adjh">모양</b>' + seg('text', 'color', '첫 줄 색', [['brand', '노랑→코랄'], ['yellow', '노랑'], ['white', '흰색']]) + sw('text', 'shadow', '글 뒤 그림자 (그림 위에서 잘 읽히게)');
  if (T === 'logo') h = part('logo', 'GameAIfy 로고', 'logo', AV('hide', 'logo') ? '⚠ 로고를 숨기면 브랜드 검사에서 ‘확인 필요’로 표시돼요.' : '');
  if (T === 'path') h = has.path || AV('hide', 'path') ? part('path', '메뉴 길 안내 알약', 'path') : '<p class="note">이 배치에는 길 안내 알약이 없어요.</p>';
  if (T === 'sub') h = has.sub || AV('hide', 'sub') ? part('sub', '아래 한 줄 소개', 'sub', 'AI 생성 표시는 브랜드 규칙이라 옮기거나 숨길 수 없어요.') : '<p class="note">이 배치에는 소개 줄이 없어요.</p>';
  if (T === 'tag') h = has.tag || AV('hide', 'tag') ? part('tag', '그림 이름표 (전·후 등)', 'tag') : '<p class="note">이름표는 ‘전·후 비교’, ‘낙서가 진짜로’ 연출에서만 나와요.</p>';
  if (T === 'badge') h = has.badge ? sl('badge', 's', '크기', 50, 200, 1, '%', 100) + sl('badge', 'dx', '좌우 위치', -50, 50, 1, '', 100) + sl('badge', 'dy', '위아래 위치', -50, 50, 1, '', 100) + '<p class="note">배지는 처음에 글·로고를 피한 빈 자리에 놓여요. 옮겨서 겹치면 검사에서 알려 줘요.</p>' : '<p class="note">이벤트를 켜면 배지가 나와요 (‘글’ 단계의 이벤트).</p>';
  const body = $('#adjBody'); body.innerHTML = h;
  body.querySelectorAll('input[type=range]').forEach(r => { const out = r.parentNode.querySelector('output'), mul = +r.dataset.mul, unit = out.textContent.replace(/^-?\d+/, '');
    r.onpointerdown = r.onkeydown = () => { if (!r._h) { pushHist(); r._h = 1; } };
    r.oninput = () => { setAV(r.dataset.g, r.dataset.k, +r.value / mul); out.textContent = Math.round(+r.value) + unit; quickSoon(); };
    r.onchange = () => { r._h = 0; commit(); }; });
  body.querySelectorAll('input[type=checkbox]').forEach(c => c.onchange = () => { pushHist(); const inv = c.dataset.inv === '1'; setAV(c.dataset.g, c.dataset.k, inv ? !c.checked : c.checked); commit(); });
  body.querySelectorAll('[data-rz]').forEach(b => b.onclick = e => { e.preventDefault(); pushHist(); const [g, k] = b.dataset.rz.split('.'); setAV(g, k, AJ0[g][k]); commit(); });
  body.querySelectorAll('[data-sg]').forEach(b => b.onclick = () => { pushHist(); const [g, k] = b.dataset.sg.split('.'); setAV(g, k, b.dataset.v); commit(); });
}
function initAdj() {
  $('#adjGo').onclick = () => { const i = STEPS.findIndex(s => s.id === 'adjust'); if (!draft()) return; W.step = i; renderStep(); window.scrollTo({ top: $('#stepper').offsetTop - 90, behavior: 'smooth' }); };
  window.addEventListener('resize', paintParts);
  $('#undoBtn').onclick = undo; $('#redoBtn').onclick = redo;
  $('#adjReset').onclick = () => { pushHist(); W.adj = {}; W.saved = null; commit(); };
  document.addEventListener('keydown', e => { if (!(e.ctrlKey || e.metaKey) || /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName) && document.activeElement.type !== 'range') return;
    const k = e.key.toLowerCase(); if (k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); } else if ((k === 'z' && e.shiftKey) || k === 'y') { e.preventDefault(); redo(); } });
  // 미리보기에서 바로: 글 위를 끌면 글, 그 밖은 그림을 옮긴다 · 휠 = 그림 확대 · 두 번 누르면 그 요소를 처음대로
  const cv = $('#cv'), sel = $('#selBox'), toC = e => { const r = cv.getBoundingClientRect(), k = cv.width / r.width; return [(e.clientX - r.left) * k, (e.clientY - r.top) * k, k, r]; };
  const NAME = Object.fromEntries(PARTS.map(p => [p.k, p.name]));
  const hit = (x, y) => { const p = S.lastL ? S.lastL.m * .015 : 0; const f = boxesOf().find(([, b]) => x >= b.x - p && x <= b.x + b.w + p && y >= b.y - p && y <= b.y + b.h + p); return f ? f : null; }; // 앞에 있는 것부터 (배지 → 이름표 → 알약 → 소개 → 로고 → 제목)
  const canImg = () => { const d = S.lastD; return d && d.img && W.kind !== 'gallery'; };
  const showSel = (bx, e) => { if (!bx) return sel.classList.add('hidden'); const [, , k, r] = toC(e), pr = $('#pvbox').getBoundingClientRect();
    Object.assign(sel.style, { left: (r.left - pr.left + bx.x / k) + 'px', top: (r.top - pr.top + bx.y / k) + 'px', width: bx.w / k + 'px', height: bx.h / k + 'px' }); sel.classList.remove('hidden'); };
  const openTab = k => { if (ADJ.tab !== k) { ADJ.tab = k; paintAdj(); paintParts(); } };
  let drag = null;
  cv.addEventListener('pointerdown', e => { if (W.kind === 'search' || !S.lastD) return; const [x, y] = toC(e), h = hit(x, y), what = h ? h[0] : canImg() ? 'img' : null; if (!what) return;
    openTab(what); pushHist(); drag = { what, x, y, dx: AV(what, 'dx'), dy: AV(what, 'dy'), box: what === 'img' ? (S.lastL.imgBox || { w: cv.width, h: cv.height }) : { w: cv.width, h: cv.height } }; try { cv.setPointerCapture(e.pointerId); } catch (_) {} cv.classList.add('dragging'); });
  cv.addEventListener('pointermove', e => { const [x, y] = toC(e);
    if (!drag) { const h = hit(x, y); cv.style.cursor = h || canImg() ? 'move' : 'default'; showSel(h && h[1], e); $('#toolHint').textContent = h ? `${NAME[h[0]]}: 끌어 옮겨요 · 두 번 누르면 처음 자리로${STEPS[W.step].id === 'adjust' ? '' : ' · 7단계에서 더 자세히'}` : canImg() ? '그림을 끌어 옮기고, 휠로 확대해요' : '미리보기를 끌어 옮기고, 휠로 확대해요'; return; }
    const lim = drag.what === 'text' ? .4 : .5; setAV(drag.what, 'dx', clamp(drag.dx + (x - drag.x) / drag.box.w, -lim, lim)); setAV(drag.what, 'dy', clamp(drag.dy + (y - drag.y) / drag.box.h, -lim, lim)); quickSoon();
    if (drag.what !== 'img') requestAnimationFrame(() => { const f = boxesOf().find(([k]) => k === drag?.what); showSel(f && f[1], e); }); });
  const end = () => { if (!drag) return; drag = null; cv.classList.remove('dragging'); commit(); };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end); cv.addEventListener('pointerleave', () => { if (!drag) sel.classList.add('hidden'); });
  let wheelT = 0; cv.addEventListener('wheel', e => { if (!canImg()) return; e.preventDefault(); if (!wheelT) pushHist(); clearTimeout(wheelT); wheelT = setTimeout(() => { wheelT = 0; commit(); }, 350);
    setAV('img', 'zoom', clamp(Math.round((AV('img', 'zoom') * (e.deltaY < 0 ? 1.05 : 1 / 1.05)) * 100) / 100, .5, 2.5)); quickSoon(); }, { passive: false });
  cv.addEventListener('dblclick', e => { const [x, y] = toC(e), h = hit(x, y); pushHist(); if (h) { setAV(h[0], 'dx', 0); setAV(h[0], 'dy', 0); } else { setAV('img', 'dx', 0); setAV('img', 'dy', 0); setAV('img', 'zoom', 1); } commit(); });
}
