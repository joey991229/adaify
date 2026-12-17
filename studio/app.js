// 광고 작업실 (대화형) — 한 줄 의도 → 시안 3개 → 말로 고치기 → 저장
// 규칙: harness/brand.json(회사) + harness/studio_rules.json(틀·문구 후보·대화 명령·자동 고침) + projects/<폴더>/폴더.json
// 원칙: 그림은 폴더 이미지(AI 생성물), 글자·로고·AI 표시·배치는 코드. 대화는 '바꿀 수 있는 값'만 바꾼다.
'use strict';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const enc = p => p.split('/').map(encodeURIComponent).join('/');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pad = n => String(n).padStart(2, '0');
const S = { drafts: [], cur: -1, ch: 'feed', log: [], imgCache: {} };

(async function init() {
  [S.B, S.R] = await Promise.all(['brand', 'studio_rules'].map(n => getJSON(`harness/${n}.json`)));
  S.fontOK = await loadFonts();
  try { const st = await getJSON('api/gen/status'); S.claudeOK = st.anthropic; } catch (e) { S.claudeOK = false; }
  const raw = await loadImg('harness/' + S.B.logo.file); S.logo = recolor(raw);
  $('#gnbLogo').src = $('#footLogo').src = S.logo.toDataURL();
  const list = await getJSON('api/projects');
  $('#project').innerHTML = list.map(p => `<option value="${esc(p.name)}">${esc(p.title || p.name)}</option>`).join('');
  $('#project').onchange = e => openProject(e.target.value);
  await openProject(list[0].name);
  $('#heroChips').innerHTML = S.R.examples.map(x => `<button type="button">${esc(x)}</button>`).join('');
  $('#heroChips').querySelectorAll('button').forEach(b => b.onclick = () => { $('#heroInput').value = b.textContent; send($('#heroInput').value); });
  $('#heroForm').onsubmit = e => { e.preventDefault(); send($('#heroInput').value); };
  $('#chatForm').onsubmit = e => { e.preventDefault(); const t = $('#chatInput').value; $('#chatInput').value = ''; send(t); };
  for (const id of ['#heroInput', '#chatInput']) $(id).onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); e.target.form.requestSubmit(); } };
  $('#home').onclick = e => { e.preventDefault(); show('hero'); };
  $('#navMake').onclick = () => show(S.drafts.length ? 'studio' : 'hero');
  $('#navArchive').onclick = () => show('archive');
  $('#rulesBtn').onclick = showRules;
  $('#checkBtn').onclick = () => $('#checkPanel').classList.toggle('hidden');
  $('#saveBtn').onclick = openSave;
  $('#saveGo').onclick = save; initAdj();
  buildKinds();
  // 이미지: Figma로 그리기 · 안 되면 끌어다 놓기
  $('#newImgBtn').onclick = () => generateImage();
  $('#imgFile').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) takeImage(f); };
  const dz = $('#drop'); ['dragenter', 'dragover'].forEach(t => dz.addEventListener(t, e => { e.preventDefault(); dz.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(t => dz.addEventListener(t, () => dz.classList.remove('over')));
  dz.addEventListener('drop', e => { e.preventDefault(); const f = [...(e.dataTransfer.files || [])].find(x => x.type.startsWith('image/')); if (f) takeImage(f); });
  // 시연용 링크: ?q=의도 한 줄 → 열자마자 그 대화를 시작
  const q = new URLSearchParams(location.search).get('q'); if (q) { $('#heroInput').value = q; send(q); }
})().catch(e => { document.body.insertAdjacentHTML('afterbegin', `<p style="color:#ff7979;padding:20px">시작 실패: ${esc(e.message)}</p>`); throw e; });

async function getJSON(u, o) { const r = await fetch(u, o); const j = await r.json(); if (r.status >= 400) throw new Error(j.error || r.status); return j; }
function loadImg(src) { return new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('이미지 로드 실패')); i.src = src; }); }
async function projImg(f) { const u = `projects/${encodeURIComponent(S.pname)}/${enc(f)}`; return S.imgCache[u] || (S.imgCache[u] = await loadImg(u)); }
async function loadFonts() {
  let ok = true;
  for (const [n, w] of [['HB', 'Black'], ['HX', 'Bold'], ['HL', 'SemiBold'], ['HM', 'Medium']]) { try { const f = new FontFace(n, `url(https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/static/woff2/Pretendard-${w}.woff2)`); await f.load(); document.fonts.add(f); } catch (e) { ok = false; } }
  return ok;
}
function recolor(im) { // 로고 글자 흰색, 번개 노랑 그대로 (사이트 GNB 로고)
  const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height), p = d.data;
  for (let i = 0; i < p.length; i += 4) if (!(p[i] > 150 && p[i + 1] > 100 && p[i + 2] < 120 && p[i] - p[i + 2] > 80)) p[i] = p[i + 1] = p[i + 2] = 255;
  g.putImageData(d, 0, 0); return c;
}
async function openProject(name) {
  const j = await getJSON('api/project?name=' + encodeURIComponent(name));
  S.pname = name; S.folder = j.folder; S.ads = j.ads || [];
  S.chars = await getJSON(`api/files?project=${encodeURIComponent(name)}&dir=${encodeURIComponent('에셋/캐릭터')}`).catch(() => []);
  renderHistory();
}
function show(which) {
  for (const id of ['hero', 'studio', 'archive']) $('#' + id).classList.toggle('hidden', id !== which);
  document.body.classList.toggle('chatting', which === 'studio');
  $('#navMake').classList.toggle('on', which !== 'archive'); $('#navArchive').classList.toggle('on', which === 'archive');
}

// ---------- 첫 화면: 할 수 있는 것 3가지 (썸네일 = 실제 render 결과) ----------
async function buildKinds() {
  const ex = S.R.examples;
  $('#kinds').innerHTML = Object.entries(S.R.templates).filter(([, t]) => !t.wizardOnly).map(([k, t], i) => `<button class="kcard" data-i="${i}"><canvas width="432" height="540"></canvas><h3>${esc(t.name)}</h3><p>${esc(t.desc)}</p><span class="ex">“${esc(ex[i])}”</span></button>`).join('');
  const cards = [...document.querySelectorAll('.kcard')];
  cards.forEach(b => b.onclick = () => { $('#heroInput').value = ex[+b.dataset.i]; send(ex[+b.dataset.i]); });
  for (const b of cards) { const d = (await makeDrafts(understand(ex[+b.dataset.i])))[0]; drawThumb(b.querySelector('canvas'), d, 'feed'); }
}

// ---------- 대화 ----------
function addMsg(who, html) {
  const m = document.createElement('div'); m.className = 'msg ' + who;
  m.innerHTML = who === 'bot' ? `<div class="who"><i></i>애드파이<span class="eng">${S.claudeOK ? ' · Claude' : ' · 규칙'}</span></div>${html}` : esc(html);
  $('#thread').appendChild(m); $('#thread').scrollTop = 1e9; return m;
}
async function send(text) {
  text = (text || '').trim(); if (!text) return;
  show('studio'); addMsg('user', text); S.log.push({ who: 'user', text });
  const curD = S.drafts[S.cur];
  if (curD && curD.kind !== 'search' && /(새|다른)\s*(이미지|그림)|이미지\s*(를\s*)?(생성|만들|새로)|그림\s*(을\s*)?(그려|만들|새로)/.test(text) && !/(이미지|그림)\s*(을|를)?\s*(빼|없이|없애)/.test(text))
    return generateImage();
  if (S.claudeOK) { // Claude가 읽고 쓰고, 검사·자동 고침은 코드가 그대로
    const wait = addMsg('bot', `<span class="note">Claude가 ${S.drafts.length ? '고치는' : '시안을 쓰는'} 중… (보통 5~15초)</span>`);
    try { const r = await claudeTurn(text); wait.remove(); return applyClaude(r, text); }
    catch (e) { wait.remove(); bot(`<span class="note">Claude 연결 실패(${esc(e.message)}) → 규칙으로 해석할게요.</span>`, 'Claude 실패'); }
  }
  return rulesTurn(text);
}
function rulesTurn(text) {
  const cur = S.drafts[S.cur], refine = cur && matchRefine(text);
  // 새 광고처럼 보이고, 걸린 게 날짜·캐릭터·'새로'뿐이면 고치기가 아니라 새 광고
  const weak = refine && Object.keys(refine).every(k => ['date', 'setChar'].includes(k)); // '다른 시안'은 언제나 같은 광고의 새 시안
  if (refine && !(weak && looksNew(text))) return applyRefine(cur, refine, text);
  if (!cur || looksNew(text)) return newAd(text);
  bot(`이 말은 아직 못 알아들었어요. 이렇게 말해 보세요:<div class="hint">“더 짧게” · “다른 캐릭터” · “둘째 줄 ‘내 캐릭터 그대로’” · “다른 시안” · 새 광고는 “○○ 기능 알리고 싶어”</div>`, '(못 알아들음)');
}
function bot(html, plain) { S.log.push({ who: 'bot', text: plain || html.replace(/<[^>]+>/g, ' ') }); return addMsg('bot', html); }

// ---------- 이미지: 틀은 잠긴 프롬프트, 장면만 대화에 맞춰. 그림은 Figma AI로, 검사는 코드가 ----------
function imageBrief(d) { // { subject, scene, mood } — 장면은 Claude가 쓴 것 또는 규칙 파일의 기능·소개·공지별 scene
  if (d.brief && d.brief.subject) return { subject: d.brief.subject, scene: d.brief.action, mood: d.brief.mood }; // 등장인물은 광고 내용에 맞게 — 여러 명·스프라이트 장면도 그대로 쓴다
  const who = d.imgFile ? ((/_who-([^_.]+)/.exec(d.imgFile) || [])[1] || d.imgFile.split('/').pop().replace(/\.\w+$/, '')) : (S.chars[0] || { name: '기사' }).name.replace(/\.\w+$/, '');
  const f = S.R.features.find(x => x.id === d.fid);
  if (d.kind === 'intro') return { subject: who, scene: (S.R.intros.find(x => x.id === d.iid) || S.R.intros[0]).scene, mood: '당당하고 신비로운' };
  if (d.kind === 'feature') return { subject: who, scene: f && f.scene ? f.scene : `‘${d.vals.l1}’ 기능을 눈으로 보여 주는 장면`, mood: (f && f.mood) || '당당하고 신비로운' };
  const n = S.R.notices.find(x => x.tag === d.vals.tag);
  return { subject: who, scene: n && n.scene ? n.scene : '행사장에서 반갑게 맞이하는 모습', mood: '밝고 설레는' };
}
const lastV = {};
function pickScene(f) { // 기본 장면 + f.scenes 중 하나 (바로 앞과 같은 것은 피한다). wizard/app.js 와 같다
  const a = [{ name: '기본', scene: f.scene }, ...(f.scenes || [])], k = 'scene_' + f.id, c = a.filter(x => x.name !== lastV[k]), p = c.length ? c : a, v = p[Math.floor(Math.random() * p.length)];
  lastV[k] = v.name; return v;
}
// 캐릭터가 아닌 것을 그리는 기능: 아이템(object) · 배경(background) — wizard/app.js 의 SK 와 같다
const SK = { object: { prompt: 'objectPrompt', pool: 'objects', pre: 'obj_', who: '아이템', word: '아이템' }, background: { prompt: 'bgPrompt', pool: 'backgrounds', pre: 'bg_', who: '배경', word: '장소' } };
const subjOf = d => d.kind === 'feature' ? (S.R.features.find(x => x.id === d.fid) || {}).subjectKind || '' : '';
function byWord(a, hint) { // 글에 맞는 연출: 글 속 말(gamefeelWords)이 가리키는 연출만 남긴다. 없으면 전체에서 무작위
  const w = hint && (S.R.image.gamefeelWords || []).find(([re, key]) => new RegExp(re).test(hint) && a.some(x => x.includes(key))); return w ? a.filter(x => x.includes(w[1])) : a;
}
function vary(p, sk, hint) { // 구도·배경·재미 요소를 요청마다 무작위로 (바로 앞과 같은 것은 피한다). 아이템·배경이면 obj_·bg_ 목록을
  const X = sk && SK[sk], V = { ...(S.R.image.variety || {}), ...(X ? { [X.pool]: S.R.image[X.pool] } : {}) };
  return p.replace(/{(camera|place|twist|gamefeel|pool)}/g, (_, k0) => { const k = k0 === 'pool' ? (X ? X.pool : '') : X && V[X.pre + k0] ? X.pre + k0 : k0, a = k0 === 'gamefeel' ? byWord(V[k] || [''], hint) : V[k] || [''], c = a.filter(x => x !== lastV[k]), v = (c.length ? c : a)[Math.floor(Math.random() * (c.length ? c : a).length)]; lastV[k] = v; return v; });
}
function imagePrompt(d) { // 광고가 말하는 것(지금 문구)을 맨 앞에, 장면은 그 말을 보여 주는 장치로
  const I = S.R.image, b = imageBrief(d), look = I.characterLooks[b.subject.trim()];
  const subject = look || b.subject, f = S.R.features.find(x => x.id === d.fid);
  const msg = d.kind === 'feature' && f ? `GameAIfy의 “${f.l1}” 기능 — ${d.vals.l2}` : `${d.vals.tag ? d.vals.tag + ' 소식 — ' : ''}${d.vals.l1} ${d.vals.l2}`;
  const action = `이 광고의 뜻(그림 안에 글자로 쓰지 말고 장면으로만 보여 줄 것): ‘${msg.replace(/[.。]+$/, '')}’. 글자 없이 그림만 봐도 이 말이 읽혀야 한다. 아래 장면의 핵심 장치를 그림 가운데에 크고 또렷하게 그린다.`;
  const st = I.styles.find(x => x.id === ((S.folder || {}).defaultStyle || I.defaultStyle)) || I.styles[0]; // 대화형은 폴더 기본 화풍
  if (subjOf(d)) { const X = SK[subjOf(d)], w = X.word, j = (a, c) => w + ((w.charCodeAt(w.length - 1) - 0xac00) % 28 ? a : c);
    return vary(I[X.prompt].replace('{subject}', '{pool}'), subjOf(d), msg).replace('{style}', st.prompt).replace('{action}', action).replace('{scene}', (f.scene || b.scene).replace(/캐릭터가/g, j('이', '가')).replace(/캐릭터는/g, j('은', '는')).replace(/캐릭터와/g, j('과', '와')).replace(/캐릭터/g, w)).replace('{mood}', f.mood || b.mood); }
  // 기능에 scenes(스프라이트 시트·포즈 모음 등)가 있고 Claude가 장면을 따로 안 썼으면, 기본 장면과 섞어 무작위로 하나
  // 기능에 byConcept(문구에 맞춘 정해진 장면, 예: 표정 변경 = 같은 얼굴 셋)이 있으면 그것을 쓰고, 무작위 구도·연출이 장면을 흐트러뜨리지 않게 중립 문장으로 (wizard/app.js featScene 와 같다)
  const FB = featScene(d), alt = d.kind === 'feature' && f && !d.brief && !FB ? pickScene(f) : null;
  const P0 = FB ? I.prompt.replace('{camera}', '위 장면에 정한 구도와 배치를 그대로 따른다').replace('{gamefeel}', '위 장면의 배치·자세·표정을 바꾸지 않는 선에서 림라이트·빛줄기·반짝이는 파티클 정도로만') : I.prompt;
  return vary(P0, null, msg).replace('{style}', st.prompt).replace('{subject}', subject).replace('{action}', action).replace('{scene}', FB ? FB.scene : alt ? alt.scene : b.scene).replace('{mood}', (FB && FB.mood) || (alt && alt.mood) || b.mood).replace('{cast}', (FB && FB.cast) || (alt && alt.cast) || I.castDefault);
}
function featScene(d) { // 대화형은 보여 주는 방식을 고르지 않으므로 기본(hero) 장면. Claude가 장면을 따로 썼으면 그것을 따른다
  const f = d.kind === 'feature' && !d.brief ? S.R.features.find(x => x.id === d.fid) : null;
  const v = f && f.byConcept && !f.subjectKind ? f.byConcept.hero : null; return v && typeof v === 'object' ? v : null;
}
// 새 이미지: Figma로 그리기 (작업실은 요청만 남기고 Claude 앱이 Figma AI로 그려 넣는다). 안 되면 파일 올리기
async function generateImage() {
  const d = S.drafts[S.cur]; if (!d || d.kind === 'search') return;
  const prompt = imagePrompt(d), t = new Date(), st = (S.folder || {}).defaultStyle || S.R.image.defaultStyle;
  const name = `${t.getFullYear()}${pad(t.getMonth() + 1)}${pad(t.getDate())}-${pad(t.getHours())}${pad(t.getMinutes())}${pad(t.getSeconds())}_Figma${subjOf(d) ? '_who-' + SK[subjOf(d)].who : S.R.image.characterLooks[imageBrief(d).subject.trim()] ?'_who-' + imageBrief(d).subject.trim() : ''}${featScene(d) ? '_f-' + d.fid : ''}_style-${st}`;
  const wait = addMsg('bot', `<span class="note" id="fgNote">이미지 생성 중…</span><details class="note"><summary>쓰는 프롬프트 보기</summary><pre style="white-space:pre-wrap">${esc(prompt)}</pre></details>`);
  $('#newImgBtn').disabled = true;
  const fail = m => { wait.remove(); bot(`그리지 못했어요(${esc(m)}). 아래에 그림 파일을 올려 주시면 이 광고에 넣을게요.`, '이미지 생성 실패'); openImagePanel(); };
  try {
    const { id } = await getJSON(`api/figma/request?project=${encodeURIComponent(S.pname)}&name=${encodeURIComponent(name)}`, { method: 'POST', body: JSON.stringify({ prompt, style: st }) });
    let j = {};
    for (let s = 0; s < 600 && j.status !== 'done' && j.status !== 'error'; s += 2) {
      await new Promise(r => setTimeout(r, 2000)); j = await getJSON(`api/figma/status?id=${id}`);
      const n = wait.querySelector('#fgNote'); if (n) n.textContent = `이미지 생성 중… (${s + 2}초)`;
    }
    if (j.status !== 'done') fail(j.error || '10분 동안 응답이 없어요. Claude 앱이 열려 있는지 확인해 주세요');
    else { wait.remove(); S.log.push({ who: 'bot', text: `Figma(${j.model})로 이미지 생성` }); await applyImageFile(j.file, 'Figma AI로 그림'); }
  } catch (e) { fail(e.message); }
  $('#newImgBtn').disabled = false;
}
function openImagePanel() { // 파일 올리기 (Figma로 못 그렸을 때)
  const d = S.drafts[S.cur]; if (!d || d.kind === 'search') return;
  $('#imgPanel').classList.remove('hidden'); $('#imgPanel').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}
async function takeImage(file) {
  const cur = S.drafts[S.cur]; if (!cur) return;
  const ext = (file.name.split('.').pop() || 'png').toLowerCase().replace(/[^a-z0-9]/g, ''), t = new Date();
  const name = `${t.getFullYear()}${pad(t.getMonth() + 1)}${pad(t.getDate())}-${pad(t.getHours())}${pad(t.getMinutes())}${pad(t.getSeconds())}_올림_style-${(S.folder || {}).defaultStyle || S.R.image.defaultStyle}.${ext}`;
  addMsg('user', `🖼 ${file.name}`); S.log.push({ who: 'user', text: `이미지 올림: ${file.name}` });
  const r = await getJSON(`api/gen/upload?project=${encodeURIComponent(S.pname)}&name=${encodeURIComponent(name)}`, { method: 'POST', body: file });
  return applyImageFile(r.file, "직접 올림");
}
async function applyImageFile(file, source, extraHtml = '') {
  const cur = S.drafts[S.cur]; if (!cur) return;
  const d = { ...cur, vals: JSON.parse(JSON.stringify(cur.vals)), imgFile: file, edited: true, uploaded: true, source };
  d.img = await projImg(file); d.charIdx = -1; d.fixes = autofix(d); d.checks = runChecks(d);
  const ic = d.checks.find(c => c.name === '이미지 크기·비율'), gi = S.drafts.length; S.drafts.push(d);
  const m = bot(`새 이미지를 넣었어요 (${esc(source)}) · ${ic ? ic.detail : `${d.img.naturalWidth}×${d.img.naturalHeight}`}${extraHtml}<div class="drafts" style="grid-template-columns:1fr 2fr"><button class="draft" data-i="${gi}"><canvas width="400" height="500"></canvas><div class="dl">새 이미지<b></b></div></button><div></div></div><div class="hint">글자·로고가 그림에 들어갔는지는 저장할 때 한 번 더 확인해 주세요. 마음에 안 들면 “새 이미지 만들어 줘”라고 다시 말하면 돼요.</div>`, `새 이미지 ${file}`);
  const b = m.querySelector('.draft'); paintDraftCard(b, d); b.onclick = () => select(gi); select(gi);
  $('#imgPanel').classList.add('hidden');
}

// ---------- Claude: 정해진 JSON 틀로만 답하게 하고, 답은 코드가 다시 검사 ----------
function claudeSystem() { // 고정 지시문 + 이 폴더의 목록 (요청마다 같아서 캐시됨)
  const R = S.R, ctx = {
    features: R.features.map(f => ({ id: f.id, 기능: f.l1, 길: f.path, 예시_둘째줄: f.l2s })),
    intros: R.intros.map(x => ({ id: x.id, 방향: x.name, 설명: x.desc, 예시_제목: x.titles, 길: x.path })),
    notices: R.notices.map(n => ({ id: n.id, 머리말: n.tag, 예시_제목: n.titles[0], 정보_항목: n.rows.map(r => r[0]), 주최: n.foot })),
    characters: S.chars.map(c => c.name.replace(/\.\w+$/, '')),
    금지어: [...S.B.bannedWords, ...((S.folder.rules || {}).extraBannedWords || [])],
    오늘: new Date().toISOString().slice(0, 10)
  };
  return R.claude.system + '\n\n목록(JSON):\n' + JSON.stringify(ctx);
}
function claudeSchema() {
  const s = { type: 'string' }, R = S.R;
  const draft = { type: 'object', additionalProperties: false, required: ['l1', 'l2', 'path', 'tag', 'rows', 'foot', 'h1', 'h2', 'd1'],
    properties: { l1: s, l2: s, path: s, tag: s, foot: s, h1: s, h2: s, d1: s,
      rows: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['k', 'v'], properties: { k: s, v: s } } } } };
  return { type: 'object', additionalProperties: false, required: ['action', 'kind', 'feature_id', 'notice_id', 'intro_id', 'character', 'image', 'image_brief', 'drafts', 'ignored', 'reply'],
    properties: { image_brief: { type: 'object', additionalProperties: false, required: ['subject', 'action', 'mood'], properties: { subject: s, action: s, mood: s } }, action: { type: 'string', enum: ['new', 'edit', 'unclear'] }, kind: { type: 'string', enum: Object.keys(R.templates).filter(k => !R.templates[k].wizardOnly) },
      feature_id: { type: 'string', enum: ['', ...R.features.map(f => f.id)] }, notice_id: { type: 'string', enum: ['', ...R.notices.map(n => n.id)] }, intro_id: { type: 'string', enum: ['', ...R.intros.map(x => x.id)] },
      character: { type: 'string', enum: ['', ...S.chars.map(c => c.name.replace(/\.\w+$/, ''))] }, image: { type: 'string', enum: ['keep', 'character', 'none'] },
      drafts: { type: 'array', items: draft }, reply: s,
      ignored: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['text', 'reason'], properties: { text: s, reason: s } } } } };
}
async function claudeTurn(text) {
  const C = S.R.claude, cur = S.drafts[S.cur];
  const state = cur ? `지금 보고 있는 시안: ${JSON.stringify({ kind: cur.kind, feature_id: cur.fid || '', notice_id: cur.nid || '', intro_id: cur.iid || '', character: cur.imgFile ? cur.imgFile.split('/').pop().replace(/\.\w+$/, '') : '', values: cur.vals })}` : '지금 보고 있는 시안: 없음';
  const recent = S.log.slice(-9, -1).map(m => `${m.who === 'user' ? '사용자' : '작업실'}: ${m.text}`).join('\n');
  const body = { model: C.model, max_tokens: C.max_tokens, fallbacks: 'default',
    output_config: { effort: C.effort, format: { type: 'json_schema', schema: claudeSchema() } },
    system: [{ type: 'text', text: claudeSystem(), cache_control: { type: 'ephemeral' } }],
    messages: [{ role: 'user', content: `${recent ? '최근 대화:\n' + recent + '\n\n' : ''}${state}\n\n사용자의 새 말: ${text}` }] };
  const r = await fetch('api/claude', { method: 'POST', body: JSON.stringify(body) }), j = await r.json();
  if (r.status >= 400 || j.ok === false) throw new Error(j.error || r.status);
  if (j.stop_reason === 'refusal') throw new Error('Claude가 이 요청을 거절함');
  if (j.stop_reason === 'max_tokens') throw new Error('답이 잘림');
  const t = (j.content || []).filter(b => b.type === 'text').map(b => b.text).join('');
  return { ...JSON.parse(t), model: j.model };
}
async function applyClaude(r, text) {
  const cur = S.drafts[S.cur], R = S.R;
  const charFile = r.character ? (S.chars.find(c => c.name.replace(/\.\w+$/, '') === r.character) || {}).file : null;
  const ign = (r.ignored || []).length ? `<div class="hint">반영 안 함: ${r.ignored.map(x => `‘${esc(x.text)}’ — ${esc(x.reason)}`).join(' · ')}</div>` : '';
  const toVals = (kind, d) => kind === 'feature' || kind === 'intro' ? { l1: d.l1, l2: d.l2, path: d.path } : kind === 'notice' ? { tag: d.tag, l1: d.l1, l2: d.l2, rows: (d.rows || []).slice(0, 4).map(x => [x.k, x.v]), foot: d.foot } : { h1: d.h1, h2: d.h2, d1: d.d1 };
  const finish = async d => { d.img = d.imgFile ? await projImg(d.imgFile) : null; d.charIdx = d.imgFile ? S.chars.findIndex(c => c.file === d.imgFile) : -1; d.fixes = autofix(d); d.checks = runChecks(d); return d; };
  if (r.action === 'unclear' || !(r.drafts || []).length) return bot(`${esc(r.reply)}${ign}`, r.reply);
  if (r.action === 'edit' && cur && cur.kind === r.kind) { // 말한 부분만 바뀐 한 장
    const d = await finish({ ...cur, vals: toVals(r.kind, r.drafts[0]), edited: true, brief: r.image_brief || cur.brief,
      imgFile: r.image === 'none' ? null : charFile || (r.image === 'character' && !cur.imgFile ? S.chars[0].file : cur.imgFile) });
    // 답 문장이 비어 오면, 무엇이 바뀌었는지 코드가 직접 적는다
    const label = { l1: '첫 줄', l2: '둘째 줄', path: '길 안내', tag: '머리말', foot: '주최', h1: '제목', h2: '둘째 제목', d1: '설명', rows: '정보 표' };
    const diff = Object.keys(d.vals).filter(k => JSON.stringify(d.vals[k]) !== JSON.stringify(cur.vals[k])).map(k => k === 'rows' ? '정보 표를 고쳤어요' : d.vals[k] ? `${label[k]} → ‘${d.vals[k]}’` : `${label[k]}을(를) 뺐어요`);
    if (d.imgFile !== cur.imgFile) diff.push(d.imgFile ? `캐릭터 → ${d.imgFile.split('/').pop().replace(/\.\w+$/, '')}` : '이미지를 뺐어요');
    if (!String(r.reply || '').trim()) r.reply = diff.join(' · ') || '바뀐 곳이 없어요. 어디를 고칠지 조금 더 알려 주세요.';
    const gi = S.drafts.length; S.drafts.push(d);
    const m = bot(`${esc(r.reply)}<div class="drafts" style="grid-template-columns:1fr 2fr"><button class="draft" data-i="${gi}">${d.kind === 'search' ? '<div class="ta"></div>' : '<canvas width="400" height="500"></canvas>'}<div class="dl">수정본<b></b></div></button><div></div></div>${fixHtml(d.fixes)}${ign}`, r.reply);
    const b = m.querySelector('.draft'); paintDraftCard(b, d); b.onclick = () => select(gi); return select(gi);
  }
  // 새 광고: 시안 3개 (캐릭터 지정이 없으면 시안마다 다른 캐릭터)
  S.logStart = S.log.length - 1;
  const ds = [];
  for (const [i, x] of r.drafts.slice(0, 3).entries()) {
    const img = r.kind === 'search' ? null : r.kind === 'notice' ? (r.image === 'character' || charFile ? (charFile || S.chars[i % S.chars.length].file) : null) : (charFile || S.chars[i % S.chars.length].file);
    ds.push(await finish({ kind: r.kind, fid: r.feature_id || (r.kind === 'feature' ? 'sprite' : ''), nid: r.notice_id || (r.kind === 'notice' ? 'contest' : ''), iid: r.intro_id || (r.kind === 'intro' ? R.intros[0].id : ''), vals: toVals(r.kind, x), imgFile: img, v: i, brief: r.image_brief }));
  }
  const T = R.templates[r.kind], f = R.features.find(x => x.id === r.feature_id), n = R.notices.find(x => x.id === r.notice_id), it = R.intros.find(x => x.id === r.intro_id);
  const chips = [T.name, f && f.l1, n && n.tag, it && it.name, r.character].filter(Boolean).map(c => `<span>${esc(c)}</span>`).join('');
  const gi = S.drafts.length; S.drafts.push(...ds);
  const m = bot(`${esc(r.reply)}<div class="understood">${chips}</div><div class="drafts">${ds.map((d, i) => `<button class="draft" data-i="${gi + i}">${d.kind === 'search' ? '<div class="ta"></div>' : '<canvas width="400" height="500"></canvas>'}<div class="dl">시안 ${i + 1}<b></b></div></button>`).join('')}</div>${fixHtml(ds.flatMap(d => d.fixes))}${ign}`, r.reply);
  m.querySelectorAll('.draft').forEach(b => { paintDraftCard(b, S.drafts[+b.dataset.i]); b.onclick = () => select(+b.dataset.i); });
  select(gi);
}
const looksNew = t => Object.values(S.R.templates).some(x => x.keywords.some(k => t.includes(k))) || S.R.features.some(f => f.keywords.some(k => t.includes(k)));

// 의도 한 줄 → 무엇을 만들지 (규칙 해석. LLM 자리: 같은 결과 형식만 지키면 교체 가능)
function understand(text) {
  const T = S.R.templates, score = k => T[k].keywords.filter(w => text.includes(w)).length;
  let kind = score('intro') > 0 && score('intro') >= score('feature') && score('intro') >= score('notice') ? 'intro' : score('notice') > 0 && score('notice') >= score('feature') ? 'notice' : 'feature';
  const best = (list) => { let b = null; list.forEach(x => { const h = x.keywords.filter(w => text.includes(w)); if (h.length && (!b || h.length > b.h.length)) b = { x, h }; }); return b; };
  const u = { kind, text, hits: [] };
  if (kind === 'intro') { const b = best(S.R.intros); u.intro = (b || { x: S.R.intros[0] }).x; if (b) u.hits.push(...b.h); }
  else if (kind === 'notice') { const b = best(S.R.notices); u.notice = (b || { x: S.R.notices[0] }).x; if (b) u.hits.push(...b.h); u.date = parseDates(text); }
  else { const b = best(S.R.features); u.feature = b ? b.x : null; if (b) u.hits.push(...b.h); }
  u.char = findChar(text);
  return u;
}
function findChar(text) {
  const alias = { '뿔 보스': '뿔 보스', '보스': '뿔 보스', '모험가 소녀': '모험가 소녀', '소녀': '모험가 소녀', '모험가': '모험가 소녀', '기사': '기사', '마녀': '마녀' };
  const k = Object.keys(alias).find(a => text.includes(a)); if (!k) return null;
  return S.chars.find(c => c.name.replace(/\.\w+$/, '') === alias[k]) || null;
}
function parseDates(text) { // "12월 1일부터 31일까지" · "12/5~12/7" → 2026.12.01 ~ 12.31
  const y = new Date().getFullYear(), out = [], re = /(\d{1,2})\s*월\s*(\d{1,2})\s*일|(\d{1,2})[./](\d{1,2})/g; let m, last = 0;
  while ((m = re.exec(text))) { out.push([+(m[1] || m[3]), +(m[2] || m[4])]); last = re.lastIndex; }
  if (out.length === 1) { const d2 = /(\d{1,2})\s*일/.exec(text.slice(last)); if (d2) out.push([out[0][0], +d2[1]]); }
  if (!out.length) return '';
  const f = ([mo, d]) => `${pad(mo)}.${pad(d)}`;
  return out.length > 1 ? `${y}.${f(out[0])} ~ ${f(out[1])}` : `${y}.${f(out[0])}`;
}
async function newAd(text) {
  S.logStart = S.log.length - 1; // 리포트에는 이 광고가 시작된 말부터
  const u = understand(text), T = S.R.templates[u.kind];
  const drafts = await makeDrafts(u);
  const gi = S.drafts.length; S.drafts.push(...drafts); S.cur = gi;
  const chips = [`<span>${esc(T.name)}</span>`];
  if (u.kind === 'intro') chips.push(`<span>${esc(u.intro.name)}</span>`);
  else if (u.kind !== 'notice') chips.push(u.feature ? `<span>${esc(u.feature.l1)}</span>` : `<span class="off">기능을 못 찾아 「2D 에셋」으로</span>`);
  else { chips.push(`<span>${esc(u.notice.tag)}</span>`); chips.push(u.date ? `<span>${esc(u.date)}</span>` : `<span class="off">날짜 없음 → 말해 주세요</span>`); }
  if (u.kind !== 'search') chips.push(u.char ? `<span>${esc(u.char.name.replace(/\.\w+$/, ''))}</span>` : `<span class="off">캐릭터 자동</span>`);
  const fixes = drafts.flatMap(d => d.fixes);
  const m = bot(`이렇게 이해했어요.<div class="understood">${chips.join('')}</div>시안 3개를 만들었어요. 하나를 고르면 오른쪽에서 크게 보여요.
    <div class="drafts">${drafts.map((d, i) => `<button class="draft" data-i="${gi + i}">${d.kind === 'search' ? '<div class="ta"></div>' : '<canvas width="400" height="500"></canvas>'}<div class="dl">시안 ${i + 1}<b></b></div></button>`).join('')}</div>${fixHtml(fixes)}`,
    `이해: ${T.name} ${u.feature ? u.feature.l1 : ''} 시안 3개`);
  m.querySelectorAll('.draft').forEach(b => { const d = S.drafts[+b.dataset.i]; paintDraftCard(b, d); b.onclick = () => select(+b.dataset.i); });
  select(gi); quickChips();
}
function paintDraftCard(b, d) {
  if (d.kind === 'search') b.querySelector('.ta').innerHTML = `<div class="t">${esc(d.vals.h1)}</div>${esc(d.vals.d1)}`; else drawThumb(b.querySelector('canvas'), d, 'feed');
  const sc = d.checks.filter(c => c.st === 'PASS' || c.st === 'FIX').length; b.querySelector('b').textContent = d.checks.some(c => c.st === 'FAIL') ? '확인 필요' : `규칙 ${sc}/${d.checks.length}`;
}
async function makeDrafts(u) {
  const out = [];
  for (let i = 0; i < 3; i++) { const j = i + (u.offset || 0); // 다른 시안: 시작점을 밀어 새 조합
    let d;
    if (u.kind === 'feature') { const f = u.feature || S.R.features.find(x => x.id === 'sprite'); const ch = u.char || S.chars[j % S.chars.length]; d = { kind: 'feature', fid: f.id, vals: { l1: f.l1, l2: f.l2s[j % f.l2s.length], path: f.path }, imgFile: ch && ch.file }; }
    else if (u.kind === 'notice') { const n = u.notice, t = n.titles[j % n.titles.length], rows = n.rows.map(r => [...r]); if (u.date && n.dateKey) { const r = rows.find(r => r[0] === n.dateKey); if (r) r[1] = u.date; }
      const ch = i === 1 ? (u.char || S.chars[0]) : null; d = { kind: 'notice', nid: n.id, vals: { tag: n.tag, l1: t[0], l2: t[1], rows, foot: n.foot }, imgFile: ch && ch.file }; }
    else { const it = u.intro, t = it.titles[j % it.titles.length], ch = u.char || S.chars[j % S.chars.length]; d = { kind: 'intro', iid: it.id, vals: { l1: t[0], l2: t[1], path: it.path }, imgFile: ch && ch.file }; }
    d.img = d.imgFile ? await projImg(d.imgFile) : null; d.charIdx = d.imgFile ? S.chars.findIndex(c => c.file === d.imgFile) : -1; d.v = i;
    d.fixes = autofix(d); d.checks = runChecks(d); out.push(d);
  }
  return out;
}
function quickChips() {
  const d = S.drafts[S.cur], q = d.kind === 'feature' || d.kind === 'intro' ? ['새 이미지 만들기', '더 짧게', '다른 캐릭터', d.vals.path ? '길 안내 빼기' : null, '다른 시안']
    : d.kind === 'notice' ? ['새 이미지 만들기', d.img ? '이미지 빼기' : '이미지 넣기', '다른 시안', '12월 5일부터 7일까지'] : ['더 짧게', '다른 시안'];
  $('#quick').innerHTML = q.filter(Boolean).map(x => `<button type="button">${esc(x)}</button>`).join('');
  $('#quick').querySelectorAll('button').forEach(b => b.onclick = () => send(b.textContent));
}
function select(i) {
  S.cur = i; document.querySelectorAll('.draft').forEach(b => b.classList.toggle('on', +b.dataset.i === i));
  const d = S.drafts[i], T = S.R.templates[d.kind];
  $('#draftTitle').textContent = `${T.name} · 시안 ${d.v + 1}${d.edited ? ' · 수정본' : ''}`;
  $('#draftMeta').textContent = d.kind === 'search' ? 'Google 검색 광고 미리보기' : `${d.imgFile ? '이미지 ' + d.imgFile.split('/').pop() : '이미지 없음'} · 채널 4개가 같이 저장돼요`;
  paintWork(); quickChips();
}

// 말로 고치기: 규칙 파일의 refine 패턴만
function matchRefine(t) {
  const R = S.R.refine, hit = {};
  for (const [k, p] of Object.entries(R)) { if (k.startsWith('_')) continue; const m = new RegExp(p).exec(t); if (m) hit[k] = m; }
  const ch = findChar(t), date = parseDates(t);
  if (ch && !looksNew(t)) hit.setChar = ch;
  if (date && S.drafts[S.cur] && S.drafts[S.cur].kind === 'notice') hit.date = date;
  return Object.keys(hit).length ? hit : null;
}
async function applyRefine(d0, h, text) {
  const d = { ...d0, vals: JSON.parse(JSON.stringify(d0.vals)) }, did = [], f = S.R.features.find(x => x.id === d.fid), n = S.R.notices.find(x => x.id === d.nid);
  if (h.again) { S.againN = (S.againN || 0) + 1; const u = { kind: d.kind, feature: f, notice: n, intro: S.R.intros.find(x => x.id === d.iid) || S.R.intros[0], char: null, date: '', offset: S.againN }; const ds = await makeDrafts(u); ds.forEach((x, i) => x.v = i); return newAdFrom(ds, '다른 시안 3개예요.'); }
  if (h.setCopy) { d.vals[d.kind === 'search' ? 'h1' : 'l1'] = h.setCopy[2].trim(); if (d.kind !== 'search') d.vals.l2 = h.setCopy[3].trim(); else d.vals.d1 = h.setCopy[3].trim(); did.push('문구를 바꿨어요'); }
  if (h.setLine1) { d.vals[d.kind === 'search' ? 'h1' : 'l1'] = h.setLine1[3].trim(); did.push(`첫 줄 → ‘${h.setLine1[3].trim()}’`); }
  if (h.setLine2) { d.vals[d.kind === 'search' ? 'd1' : 'l2'] = h.setLine2[3].trim(); did.push(`둘째 줄 → ‘${h.setLine2[3].trim()}’`); }
  if (h.shorter) {
    if (d.kind === 'feature' && f) { const s = [...f.l2s].sort((a, b) => a.length - b.length).find(x => x.length < d.vals.l2.length) || [...f.l2s].sort((a, b) => a.length - b.length)[0]; d.vals.l2 = s; if (d.vals.path) d.vals.path = ''; did.push(`더 짧게: ‘${s}’` + (d0.vals.path ? ', 길 안내도 뺐어요' : '')); }
    else if (d.kind === 'intro') { const it = S.R.intros.find(x => x.id === d.iid) || S.R.intros[0], t = [...it.titles].sort((a, b) => (a[0] + a[1]).length - (b[0] + b[1]).length)[0]; d.vals.l1 = t[0]; d.vals.l2 = t[1]; did.push(`더 짧게: ‘${t[0]} ${t[1]}’`); }
    else if (d.kind === 'notice') { d.vals.rows = d.vals.rows.slice(0, 2); did.push('정보 줄을 두 줄로 줄였어요'); }
  }
  if (h.noPath && (d.kind === 'feature' || d.kind === 'intro')) { d.vals.path = ''; did.push('길 안내를 뺐어요'); }
  if (h.noImage && d.kind === 'notice') { d.imgFile = null; did.push('이미지를 뺐어요'); }
  if (h.withImage && d.kind === 'notice') { const c = S.chars[0]; d.imgFile = c.file; did.push('캐릭터 이미지를 넣었어요'); }
  if ((h.otherChar || h.setChar) && d.kind !== 'search') {
    const c = h.setChar || S.chars[(Math.max(d.charIdx, 0) + 1) % S.chars.length]; d.imgFile = c.file; did.push(`캐릭터 → ${c.name.replace(/\.\w+$/, '')}`);
  }
  if (h.date && n && n.dateKey) { const r = d.vals.rows.find(r => r[0] === n.dateKey); if (r) { r[1] = h.date; did.push(`${n.dateKey} → ${h.date}`); } }
  if (!did.length) return bot('그건 이 광고 틀에서 바꿀 수 없는 부분이에요. 바꿀 수 있는 것: 문구 · 캐릭터 · 길 안내 · 날짜 · 이미지 넣기/빼기', '(바꿀 수 없음)');
  d.img = d.imgFile ? await projImg(d.imgFile) : null; d.charIdx = d.imgFile ? S.chars.findIndex(c => c.file === d.imgFile) : -1; d.edited = true;
  d.fixes = autofix(d); d.checks = runChecks(d);
  const gi = S.drafts.length; S.drafts.push(d);
  const m = bot(`${did.map(esc).join(' · ')}<div class="drafts" style="grid-template-columns:1fr 2fr"><button class="draft" data-i="${gi}">${d.kind === 'search' ? '<div class="ta"></div>' : '<canvas width="400" height="500"></canvas>'}<div class="dl">수정본<b></b></div></button><div></div></div>${fixHtml(d.fixes)}`, did.join(' · '));
  const b = m.querySelector('.draft'); paintDraftCard(b, d); b.onclick = () => select(gi); select(gi);
}
async function newAdFrom(ds, msg) {
  const gi = S.drafts.length; S.drafts.push(...ds);
  const m = bot(`${esc(msg)}<div class="drafts">${ds.map((d, i) => `<button class="draft" data-i="${gi + i}">${d.kind === 'search' ? '<div class="ta"></div>' : '<canvas width="400" height="500"></canvas>'}<div class="dl">시안 ${i + 1}<b></b></div></button>`).join('')}</div>`, msg);
  m.querySelectorAll('.draft').forEach(b => { paintDraftCard(b, S.drafts[+b.dataset.i]); b.onclick = () => select(+b.dataset.i); }); select(gi);
}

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

// ---------- 세부 조정 (부분별): shared/adcore.js 와 같은 값 이름. d.adj 로 받고 그리는 동안만 AJ 에 ----------
let AJ = null;
const PART0 = { s: 1, dx: 0, dy: 0 };
const AJ0 = { img: { zoom: 1, dx: 0, dy: 0, bright: 100, contrast: 100, sat: 100, flip: false, blur: 100, fillDark: 50, soft: 100 }, text: { scale: 1, dx: 0, dy: 0, color: 'brand', gap: 1, l2: 1, align: 'auto' },
  logo: { ...PART0 }, path: { ...PART0 }, sub: { ...PART0 }, hide: { logo: false, path: false, sub: false } };
function adjOf(d) { const a = (d && d.adj) || {}, o = {}; for (const k in AJ0) o[k] = { ...AJ0[k], ...(a[k] || {}) }; return o; }
function flipImg(img) { if (img._flip) return img._flip; const c = document.createElement('canvas'); c.width = img.naturalWidth || img.width; c.height = img.naturalHeight || img.height; const g = c.getContext('2d'); g.translate(c.width, 0); g.scale(-1, 1); g.drawImage(img, 0, 0); return img._flip = c; }
const imgFilter = A => A && (A.bright !== 100 || A.contrast !== 100 || A.sat !== 100) ? `brightness(${A.bright}%) contrast(${A.contrast}%) saturate(${A.sat}%)` : '';
function tOn(g) { const T = AJ && AJ.text; if (!T || (!T.dx && !T.dy)) return false; g.save(); g.translate(T.dx * g.canvas.width, T.dy * g.canvas.height); return true; }
function cT(g, L, k, b) { const c = AJ && AJ[k]; if (!c || !b || (c.s === 1 && !c.dx && !c.dy)) return false; const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
  g.save(); g.translate(cx + c.dx * L.W, cy + c.dy * L.H); g.scale(c.s, c.s); g.translate(-cx, -cy); return true; }
function cB(L, k, b) { const c = AJ && AJ[k]; if (!c || !b) return b; const cx = b.x + b.w / 2 + c.dx * L.W, cy = b.y + b.h / 2 + c.dy * L.H, w = b.w * c.s, h = b.h * c.s; return { ...b, x: cx - w / 2, y: cy - h / 2, w, h }; }
function title2(g, L, lines, x, y, fs, al, col) { // 제목 두 줄 (줄 간격 gap · 둘째 줄 크기 l2 · 정렬 align)
  const T = AJ ? AJ.text : AJ0.text, A = T.align;
  if (col && A && A !== 'auto') { al = A; x = A === 'left' ? col.x0 : A === 'right' ? col.x1 : (col.x0 + col.x1) / 2; }
  const gp = fs * 1.18 * T.gap, f2 = fs * T.l2, two = !!lines[1];
  g.font = `${fs}px HB, sans-serif`; const w1 = g.measureText(lines[0] || '').width; g.font = `${f2}px HB, sans-serif`; const w2 = two ? g.measureText(lines[1]).width : 0, tw = Math.max(w1, w2);
  const tb = { x: al === 'center' ? x - tw / 2 : al === 'right' ? x - tw : x, y, w: tw, h: two ? gp + f2 * 1.12 : fs * 1.2, fs };
  return { tb, draw() { g.textAlign = al; g.font = `${fs}px HB, sans-serif`; grad(g, lines[0] || '', x, y, al); if (two) { g.font = `${f2}px HB, sans-serif`; g.fillStyle = S.B.colors.white; g.fillText(lines[1], x, y + gp); } g.textAlign = 'left'; } };
}
// ---------- 그리기 (모든 채널·시안·썸네일이 이 함수 하나) ----------
function render(g, ch, d, opt = {}) {
  const W = ch.w, H = ch.h, C = S.B.colors, sf = ch.safe, m = Math.min(W, H);
  const safe = { x: W * sf.left, y: H * sf.top, w: W * (1 - sf.left - sf.right), h: H * (1 - sf.top - sf.bottom) };
  const L = { W, H, safe, m, wide: ch.layout === 'split' }, prevAJ = AJ; AJ = adjOf(d);
  g.save(); g.textBaseline = 'top'; g.textAlign = 'left'; g.fillStyle = C.black; g.fillRect(0, 0, W, H);
  try { if (d.kind === 'notice') drawNotice(g, d, L); else drawFeature(g, d, L); } finally { L.imgBox = AJ.imgBox; const T = AJ.text; if (L.textBox && (T.dx || T.dy)) L.textBox = { ...L.textBox, x: L.textBox.x + T.dx * W, y: L.textBox.y + T.dy * H }; AJ = prevAJ; } // 기능 소개 · GameAIfy 소개는 같은 히어로 배치
  const mk = Math.max(15, m * 0.017); g.font = `${mk}px HM, sans-serif`; g.textAlign = 'left';
  g.fillStyle = 'rgba(0,0,0,.55)'; g.fillText(S.B.aiMark, safe.x + 1, safe.y + safe.h - mk + 1); g.fillStyle = C.dim; g.fillText(S.B.aiMark, safe.x, safe.y + safe.h - mk);
  g.restore(); return L;
}
function cover(g, img, b, fx = .5, fy = .3) { const iw = img.naturalWidth, ih = img.naturalHeight, s = Math.max(b.w / iw, b.h / ih), sw = b.w / s, sh = b.h / s; g.drawImage(img, clamp(iw * fx - sw / 2, 0, iw - sw), clamp(ih * fy - sh / 2, 0, ih - sh), sw, sh, b.x, b.y, b.w, b.h); }
function place(g, d, b, fy0 = .3) {
  const AI = AJ ? AJ.img : AJ0.img, img = AI.flip ? flipImg(d.img) : d.img, flt = imgFilter(AI), NW = img.naturalWidth || img.width, NH = img.naturalHeight || img.height, ix = NW * .04, iy = NH * .04, iw = NW - ix * 2, ih = NH - iy * 2, sc = Math.max(b.w / iw, b.h / ih), sn = Math.min(b.w / iw, b.h / ih);
  const mode = d.fit || 'fit', s = mode === 'fill' ? sc : mode === 'full' ? sn : Math.min(sc, sn * 1.3); let dw = iw * s, dh = ih * s;
  let x = b.x + (b.w - dw) * .5, y = b.y + (b.h - dh) * (d.fy ?? fy0); const bg = '#1a1a1a';
  if (AJ) AJ.imgBox = b;
  if (AI.zoom !== 1 || AI.dx || AI.dy) { const cx = x + dw / 2, cy = y + dh / 2; dw *= AI.zoom; dh *= AI.zoom; x = cx - dw / 2 + AI.dx * b.w; y = cy - dh / 2 + AI.dy * b.h; } // 세부 조정: 확대·이동
  g.save(); g.beginPath(); g.rect(b.x, b.y, b.w, b.h); g.clip(); g.fillStyle = bg; g.fillRect(b.x, b.y, b.w, b.h);
  const gapX = dw < b.w - 1, gapY = dh < b.h - 1;
  if (gapX || gapY) { // 빈 곳: shared/adcore.js place() 와 같다 — 그림 가장자리 색을 은은한 빛으로 깔고, 그림은 비네트처럼 부드럽게 바탕으로 사라지게
    if (mode === 'blur') { // ‘흐리게 채우기’: shared/adcore.js 와 같다
      const cs = Math.max(b.w / iw, b.h / ih) * 1.08, cw = iw * cs, ch2 = ih * cs; g.filter = `blur(${Math.round(Math.max(b.w, b.h) * .03 * AI.blur / 100)}px) brightness(${AI.fillDark / 100}) saturate(1.1)`;
      g.drawImage(img, ix, iy, iw, ih, b.x + (b.w - cw) / 2, b.y + (b.h - ch2) / 2, cw, ch2); g.filter = 'none';
    } else {
    const [er, eg, eb] = edgeTone(img), cx = x + dw / 2, cy = y + dh / 2, R = Math.hypot(b.w, b.h) * .55, rg = g.createRadialGradient(cx, cy, Math.min(dw, dh) * .2, cx, cy, R);
    rg.addColorStop(0, `rgba(${er},${eg},${eb},${Math.min(1, .55 * AI.fillDark / 50)})`); rg.addColorStop(1, `rgba(${er},${eg},${eb},0)`); g.fillStyle = rg; g.fillRect(b.x, b.y, b.w, b.h); }
    const off = document.createElement('canvas'); off.width = Math.ceil(dw); off.height = Math.ceil(dh); const o = off.getContext('2d'); if (flt) o.filter = flt; o.drawImage(img, ix, iy, iw, ih, 0, 0, dw, dh); o.filter = 'none'; o.globalCompositeOperation = 'destination-in';
    const mask = (horiz, f) => { const gr = horiz ? o.createLinearGradient(0, 0, dw, 0) : o.createLinearGradient(0, 0, 0, dh);
      [[0, 0], [.2, .04], [.45, .22], [.7, .6], [1, 1]].forEach(([t, a]) => { gr.addColorStop(f * t, `rgba(0,0,0,${a})`); gr.addColorStop(1 - f * t, `rgba(0,0,0,${a})`); }); o.fillStyle = gr; o.fillRect(0, 0, dw, dh); };
    const sk = AI.soft / 100; if (gapX) mask(true, clamp((b.w - dw) / b.w * .9 * sk, .16 * sk, Math.min(.5, .34 * Math.max(1, sk)))); if (gapY) mask(false, clamp((b.h - dh) / b.h * .9 * sk, .12 * sk, Math.min(.5, .26 * Math.max(1, sk))));
    g.drawImage(off, x, y);
  } else { if (flt) g.filter = flt; g.drawImage(img, ix, iy, iw, ih, x, y, dw, dh); g.filter = 'none'; } // 가장자리 4%는 버린다 (생성 그림에 자주 생기는 테두리 선)
  g.restore();
}
function edgeTone(img) { // 그림 가장자리 띠의 평균 색 (어둡게 눌러서). shared/adcore.js 와 같다
  if (img._et) return img._et;
  try { const w = 32, h = 48, c = document.createElement('canvas'); c.width = w; c.height = h; const q = c.getContext('2d', { willReadFrequently: true }); q.drawImage(img, 0, 0, w, h);
    const p = q.getImageData(0, 0, w, h).data; let r = 0, G = 0, B = 0, n = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { if (x > 3 && x < w - 4 && y > 4 && y < h - 5) continue; const i = (y * w + x) * 4; r += p[i]; G += p[i + 1]; B += p[i + 2]; n++; }
    return img._et = [Math.round(r / n * .7), Math.round(G / n * .7), Math.round(B / n * .7)];
  } catch (e) { return img._et = [26, 26, 26]; }
}
function fit(g, lines, size, maxW) { const k = AJ ? AJ.text.scale : 1; size *= k; maxW *= Math.max(1, k); g.font = `${size}px HB, sans-serif`; const w = Math.max(1, ...lines.map(l => g.measureText(l).width)); return w > maxW ? size * maxW / w : size; }
function grad(g, t, x, y, align) { const tc = AJ && AJ.text.color; if (tc === 'white' || tc === 'yellow') { g.fillStyle = tc === 'white' ? '#ffffff' : '#fad41c'; g.fillText(t, x, y); return; } const w = g.measureText(t).width, x0 = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x, gr = g.createLinearGradient(x0, 0, x0 + w, 0); gr.addColorStop(0, '#fad41c'); gr.addColorStop(1, '#ff7979'); g.fillStyle = gr; g.fillText(t, x, y); }
function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function logo(g, L, x, y, w) { const h = w * S.logo.height / S.logo.width, b = { x, y, w, h }; if (AJ && AJ.hide.logo) L.logoHidden = true; else { const t = cT(g, L, 'logo', b); g.drawImage(S.logo, x, y, w, h); if (t) g.restore(); } L.logo = b; L.logoAt = cB(L, 'logo', b); return L.logo; }
function fadeL(g, x, W, H) { const gr = g.createLinearGradient(x, 0, x + W * 0.12, 0); gr.addColorStop(0, '#1a1a1a'); gr.addColorStop(1, 'rgba(26,26,26,0)'); g.fillStyle = gr; g.fillRect(x, 0, W * 0.12, H); }
function fitStr(g, s, w) { if (g.measureText(s).width <= w) return s; while (s && g.measureText(s + '…').width > w) s = s.slice(0, -1); return s + '…'; }

function drawFeature(g, d, L) { // 사이트 히어로 문법: 로고 → 노랑→코랄 첫 줄 + 흰 둘째 줄 → 캐릭터 한 명 → 알약 길 안내
  const { W, H, safe, m, wide } = L, v = d.vals, lines = [v.l1 || '', v.l2 || ''], C = S.B.colors;
  if (wide) {
    if (d.img) { const ia = { x: W * .46, y: 0, w: W * .54, h: H }; place(g, d, ia, .35); fadeL(g, ia.x, W, H); }
    logo(g, L, safe.x, safe.y, W * .12);
    const fs = fit(g, lines, H * .1, W * .4 - safe.x), y0 = H * .36, R = title2(g, L, lines, safe.x, y0, fs, 'left', { x0: safe.x, x1: W * .42 }), mv = tOn(g);
    R.draw(); if (mv) g.restore(); L.textBox = R.tb;
    pill(g, L, v.path, safe.x, y0 + R.tb.h + fs * .3, 'left'); return;
  }
  const lw = m * .24, mx = safe.x + safe.w / 2, lg = logo(g, L, mx - lw / 2, safe.y, lw);
  const fs = fit(g, lines, W * .088, safe.w * .96), y0 = lg.y + lg.h + m * .06, top = y0 + fs * 2.45, ia = { x: 0, y: top, w: W, h: H - top };
  if (d.img) {
    place(g, d, ia, .3);
    const gt = g.createLinearGradient(0, top, 0, top + ia.h * .22); gt.addColorStop(0, C.black); gt.addColorStop(1, 'rgba(26,26,26,0)'); g.fillStyle = gt; g.fillRect(0, top - 1, W, ia.h * .22 + 1);
    const f0 = H - ia.h * .5, gb = g.createLinearGradient(0, f0, 0, H); gb.addColorStop(0, 'rgba(26,26,26,0)'); gb.addColorStop(.55, 'rgba(26,26,26,.9)'); gb.addColorStop(1, 'rgba(26,26,26,.97)'); g.fillStyle = gb; g.fillRect(0, f0, W, H - f0);
  }
  { const R = title2(g, L, lines, mx, y0, fs, 'center', { x0: safe.x, x1: safe.x + safe.w }), mv = tOn(g); R.draw(); if (mv) g.restore(); L.textBox = R.tb; }
  pill(g, L, v.path, mx, safe.y + safe.h - m * .13, 'center');
}
function pill(g, L, path, x, y, align) { // 사이트 GNB 활성 메뉴와 같은 알약 + 서브 문구
  const m = L.m, pf = m * .032;
  if (AJ && AJ.hide.path) path = '';
  if (path) { g.font = `${pf}px HX, sans-serif`; const w = g.measureText(path).width + pf * 1.8, h = pf * 1.9, x0 = align === 'center' ? x - w / 2 : x, b = { x: x0, y, w, h }, t = cT(g, L, 'path', b);
    g.fillStyle = '#1a1a1a'; rr(g, x0, y, w, h, h / 2); g.fill(); g.fillStyle = 'rgba(250,212,28,.14)'; rr(g, x0, y, w, h, h / 2); g.fill();
    g.fillStyle = S.B.colors.yellow; g.fillText(path, x0 + pf * .9, y + (h - pf) / 2); if (t) g.restore(); L.pathBox = cB(L, 'path', b); }
  if (AJ && AJ.hide.sub) return;
  const sf = m * .026, st = S.B.endCard.sub, sy = y + (path ? pf * 2.6 : 0); g.font = `${sf}px HM, sans-serif`; const sw = g.measureText(st).width, sb = { x: align === 'center' ? x - sw / 2 : x, y: sy, w: sw, h: sf * 1.3 }, t2 = cT(g, L, 'sub', sb);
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
function drawThumb(c, d, ch) {
  const g = c.getContext('2d');
  if (d.kind === 'search') { g.fillStyle = '#0a0a0a'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#fff'; rr(g, 20, c.height * .36, c.width - 40, c.height * .3, 12); g.fill();
    g.fillStyle = '#202124'; g.font = '700 13px HX, sans-serif'; g.fillText('스폰서', 40, c.height * .36 + 20); g.fillStyle = '#1a0dab'; g.font = '20px HL, sans-serif'; g.fillText(fitStr(g, d.vals.h1, c.width - 80), 40, c.height * .36 + 50);
    g.fillStyle = '#4d5156'; g.font = '13px HM, sans-serif'; g.fillText(fitStr(g, d.vals.d1, c.width - 80), 40, c.height * .36 + 84); return; }
  const C = S.B.channels[ch], off = document.createElement('canvas'); off.width = C.w; off.height = C.h; render(off.getContext('2d'), C, d);
  const s = Math.min(c.width / C.w, c.height / C.h); g.fillStyle = '#0a0a0a'; g.fillRect(0, 0, c.width, c.height); g.drawImage(off, (c.width - C.w * s) / 2, (c.height - C.h * s) / 2, C.w * s, C.h * s);
}
function paintWork() {
  const d = S.drafts[S.cur]; if (!d) return;
  const isS = d.kind === 'search'; $('#cv').classList.toggle('hidden', isS); $('#textAd').classList.toggle('hidden', !isS); $('#chRow').classList.toggle('hidden', isS);
  $('#imgBar').classList.toggle('hidden', isS); if (isS) $('#imgPanel').classList.add('hidden');
  $('#imgName').textContent = d.imgFile ? `이미지: ${d.imgFile.split('/').pop()}${d.uploaded ? ` (${d.source || '올린 그림'})` : ' (폴더 예시)'}` : '이미지 없음';

  $('#imgCtl').classList.toggle('hidden', isS);
  if (!isS) { // 그림 바꾸기 · 맞춤 · 보이는 곳: 지금 시안을 그 자리에서 바꾼다
    const all = [...S.chars.map(c => c.file), ...S.drafts.filter(x => x.uploaded && x.imgFile).map(x => x.imgFile)].filter((f, i, a) => a.indexOf(f) === i);
    const files = all.map(f => ({ file: f, name: f.split('/').pop().replace(/\.\w+$/, ''), src: `projects/${encodeURIComponent(S.pname)}/${enc(f)}` }));
    const redo = () => { d.checks = runChecks(d); d.edited = true; select(S.cur); document.querySelectorAll(`.draft[data-i="${S.cur}"]`).forEach(b => paintDraftCard(b, d)); };
    imgCtl($('#imgCtl'), { files, cur: d.imgFile, none: d.kind === 'notice', fit: d.fit, fy: d.fy,
      onPick: async f => { d.imgFile = f; d.img = f ? await projImg(f) : null; d.charIdx = -1; redo(); },
      onFit: v => { d.fit = v; redo(); }, onFy: v => { d.fy = v; redo(); }, onNew: () => $('#newImgBtn').click() });
  }
  if (isS) $('#textAd').innerHTML = `<div class="sp">스폰서</div><div class="url">www.gameaify.com/</div><div class="t">${esc([d.vals.h1, d.vals.h2].filter(Boolean).join(' | '))}</div><div class="d">${esc(d.vals.d1)}</div>`;
  else {
    const C = S.B.channels[S.ch], cv = $('#cv'); cv.width = C.w; cv.height = C.h; S.lastL = render(cv.getContext('2d'), C, d);
    $('#chRow').innerHTML = Object.entries(S.B.channels).map(([k, c]) => `<button class="chb ${k === S.ch ? 'on' : ''}" data-k="${k}"><canvas width="${Math.round(c.w / c.h * 84)}" height="84"></canvas>${esc(c.name)}</button>`).join('');
    $('#chRow').querySelectorAll('.chb').forEach(b => { drawThumb(b.querySelector('canvas'), d, b.dataset.k); b.onclick = () => { S.ch = b.dataset.k; paintWork(); }; });
  }
  if (!isS) paintAdj(); $('#adjBox').classList.toggle('hidden', isS); $('#toolHint').classList.toggle('hidden', isS);
  const fails = d.checks.filter(c => c.st === 'FAIL'), ok = d.checks.filter(c => c.st === 'PASS' || c.st === 'FIX').length;
  $('#checkBtn').textContent = fails.length ? `확인 필요 ${fails.length}개` : `브랜드 규칙 ${ok}/${d.checks.length} 통과`;
  $('#checkBtn').className = 'score ' + (fails.length ? 'warn' : 'ok');
  $('#checks').innerHTML = d.checks.map(c => `<li><span class="badge ${c.st}">${{ PASS: '통과', FIX: '고침', WARN: '주의', FAIL: '확인' }[c.st]}</span><span class="t">${esc(c.name)}<span class="d">${esc(c.detail)}</span></span></li>`).join('');
  $('#saveBtn').disabled = false; $('#saveBtn').title = fails.length ? '규칙과 다른 점이 있어도 저장돼요 (리포트에 남아요)' : ''; // 규칙 위반은 막지 않는다
  if (fails.length) $('#checkPanel').classList.remove('hidden');
}

// ---------- 세부 조정 (부분별) — 단계별 작업실과 같은 값(d.adj). 슬라이더·끌기 동안은 미리보기만, 손을 떼면 검사까지 ----------
const ADJ = { tab: 'img' };
const curD = () => S.drafts[S.cur];
const AV = (grp, k) => { const a = (curD() && curD().adj) || {}; return (a[grp] || {})[k] ?? AJ0[grp][k]; };
function setAV(grp, k, v) { const d = curD(); const a = { ...(d.adj || {}) }; a[grp] = { ...(a[grp] || {}), [k]: v }; if (v === AJ0[grp][k]) { delete a[grp][k]; if (!Object.keys(a[grp]).length) delete a[grp]; } d.adj = a; }
let rafQ = 0; const quickSoon = () => { if (!rafQ) rafQ = requestAnimationFrame(() => { rafQ = 0; const d = curD(); if (!d || d.kind === 'search') return; const C = S.B.channels[S.ch], cv = $('#cv'); S.lastL = render(cv.getContext('2d'), C, d); }); };
function commitAdj() { const d = curD(); d.checks = runChecks(d); d.edited = true; select(S.cur); document.querySelectorAll(`.draft[data-i="${S.cur}"]`).forEach(b => paintDraftCard(b, d)); }
function paintAdj() {
  const d = curD(); if (!d) return; const T = ADJ.tab, L0 = S.lastL || {}, changed = !!(d.adj && Object.keys(d.adj).length);
  $('#adjDot').classList.toggle('hidden', !changed); $('#adjReset').disabled = !changed;
  $('#adjBox').querySelectorAll('[data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === T));
  const sl = (grp, k, label, min, max, step, unit, mul = 1) => { const v = AV(grp, k); return `<label class="sl"><span>${label}</span><input type="range" data-g="${grp}" data-k="${k}" data-mul="${mul}" min="${min}" max="${max}" step="${step}" value="${Math.round(v * mul * 100) / 100}"><output>${Math.round(v * mul)}${unit}</output><button class="rz" data-rz="${grp}.${k}" title="처음대로" ${v === AJ0[grp][k] ? 'disabled' : ''}>⟲</button></label>`; };
  const sw = (grp, k, label, inv) => { const v = AV(grp, k); return `<label class="ajsw"><input type="checkbox" data-g="${grp}" data-k="${k}" data-inv="${inv ? 1 : 0}" ${(inv ? !v : v) ? 'checked' : ''}><i></i><span>${label}</span></label>`; };
  const seg = (grp, k, label, opts) => `<div class="sl"><span>${label}</span><div class="seg">${opts.map(([v, n]) => `<button data-sg="${grp}.${k}" data-v="${v}" class="${AV(grp, k) === v ? 'on' : ''}">${n}</button>`).join('')}</div></div>`;
  const part = (k, label, note = '') => sw('hide', k, label + ' 보이기', true) + sl(k, 's', '크기', 50, 200, 1, '%', 100) + sl(k, 'dx', '좌우 위치', -50, 50, 1, '', 100) + sl(k, 'dy', '위아래 위치', -50, 50, 1, '', 100) + (note ? `<p class="note">${note}</p>` : '');
  let h = '';
  if (T === 'img') h = !d.img ? '<p class="note">이 시안에는 그림이 없어요. 위에서 그림을 먼저 골라 주세요.</p>' :
    '<b class="adjh">자리·크기</b>' + sl('img', 'zoom', '확대', 50, 250, 1, '%', 100) + sl('img', 'dx', '좌우 위치', -50, 50, 1, '', 100) + sl('img', 'dy', '위아래 위치', -50, 50, 1, '', 100) + sw('img', 'flip', '좌우 반전') +
    '<b class="adjh">색</b>' + sl('img', 'bright', '밝기', 50, 150, 1, '%') + sl('img', 'contrast', '대비', 50, 150, 1, '%') + sl('img', 'sat', '채도', 0, 200, 1, '%') +
    '<b class="adjh">그림이 안 닿는 빈 곳</b>' + sl('img', 'soft', '가장자리 부드럽게', 40, 250, 1, '%') + sl('img', 'fillDark', '빈 곳 밝기', 10, 100, 1, '%') + sl('img', 'blur', '흐림 정도', 0, 300, 1, '%') +
    `<p class="note">${d.fit === 'blur' ? '‘흐리게 채우기’라서 빈 곳에 같은 그림이 흐리게 깔려요.' : '흐림 정도는 맞춤에서 ‘흐리게 채우기’를 골랐을 때 쓰여요.'} 그림이 칸을 꽉 채우면 빈 곳 설정은 보이지 않아요.</p>`;
  if (T === 'text') h = '<b class="adjh">크기</b>' + sl('text', 'scale', '글 크기', 60, 160, 1, '%', 100) + sl('text', 'l2', '둘째 줄 크기', 50, 130, 1, '%', 100) + sl('text', 'gap', '줄 간격', 80, 160, 1, '%', 100) +
    '<b class="adjh">배치</b>' + seg('text', 'align', '정렬', [['auto', '자동'], ['left', '왼쪽'], ['center', '가운데'], ['right', '오른쪽']]) + sl('text', 'dx', '좌우 위치', -40, 40, 1, '', 100) + sl('text', 'dy', '위아래 위치', -40, 40, 1, '', 100) +
    '<b class="adjh">모양</b>' + seg('text', 'color', '첫 줄 색', [['brand', '노랑→코랄'], ['yellow', '노랑'], ['white', '흰색']]);
  if (T === 'logo') h = part('logo', 'GameAIfy 로고', AV('hide', 'logo') ? '⚠ 로고를 숨기면 브랜드 검사에서 ‘확인 필요’로 표시돼요.' : '');
  if (T === 'path') h = L0.pathBox || AV('hide', 'path') ? part('path', '메뉴 길 안내 알약') : '<p class="note">이 시안에는 길 안내 알약이 없어요.</p>';
  if (T === 'sub') h = L0.subBox || AV('hide', 'sub') ? part('sub', '아래 한 줄 소개', 'AI 생성 표시는 브랜드 규칙이라 옮기거나 숨길 수 없어요.') : '<p class="note">이 시안에는 소개 줄이 없어요.</p>';
  const body = $('#adjBody'); body.innerHTML = h;
  body.querySelectorAll('input[type=range]').forEach(r => { const out = r.parentNode.querySelector('output'), mul = +r.dataset.mul, unit = out.textContent.replace(/^-?\d+/, '');
    r.oninput = () => { setAV(r.dataset.g, r.dataset.k, +r.value / mul); out.textContent = Math.round(+r.value) + unit; quickSoon(); };
    r.onchange = () => commitAdj(); });
  body.querySelectorAll('input[type=checkbox]').forEach(c => c.onchange = () => { setAV(c.dataset.g, c.dataset.k, c.dataset.inv === '1' ? !c.checked : c.checked); commitAdj(); });
  body.querySelectorAll('[data-rz]').forEach(b => b.onclick = e => { e.preventDefault(); const [g, k] = b.dataset.rz.split('.'); setAV(g, k, AJ0[g][k]); commitAdj(); });
  body.querySelectorAll('[data-sg]').forEach(b => b.onclick = () => { const [g, k] = b.dataset.sg.split('.'); setAV(g, k, b.dataset.v); commitAdj(); });
}
function initAdj() {
  $('#adjBox').querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { ADJ.tab = b.dataset.tab; paintAdj(); });
  $('#adjReset').onclick = e => { e.preventDefault(); e.stopPropagation(); const d = curD(); if (!d) return; d.adj = {}; commitAdj(); };
  const cv = $('#cv'), sel = $('#selBox'), toC = e => { const r = cv.getBoundingClientRect(), k = cv.width / r.width; return [(e.clientX - r.left) * k, (e.clientY - r.top) * k, k, r]; };
  const NAME = { text: '제목', logo: '로고', path: '길 안내', sub: '소개 줄' };
  const boxesOf = () => { const L = S.lastL || {}, o = []; if (L.pathBox) o.push(['path', L.pathBox]); if (L.subBox) o.push(['sub', L.subBox]); if (L.logoAt && !L.logoHidden) o.push(['logo', L.logoAt]); if (L.textBox) o.push(['text', L.textBox]); return o; };
  const hit = (x, y) => { const p = S.lastL ? S.lastL.m * .015 : 0; return boxesOf().find(([, b]) => x >= b.x - p && x <= b.x + b.w + p && y >= b.y - p && y <= b.y + b.h + p) || null; };
  const ok = () => { const d = curD(); return d && d.kind !== 'search'; }, canImg = () => ok() && !!curD().img;
  const showSel = (bx, e) => { if (!bx) return sel.classList.add('hidden'); const [, , k, r] = toC(e), pr = $('#pvbox').getBoundingClientRect();
    Object.assign(sel.style, { left: (r.left - pr.left + bx.x / k) + 'px', top: (r.top - pr.top + bx.y / k) + 'px', width: bx.w / k + 'px', height: bx.h / k + 'px' }); sel.classList.remove('hidden'); };
  const openTab = k => { if (!$('#adjBox').open) $('#adjBox').open = true; if (ADJ.tab !== k) { ADJ.tab = k; paintAdj(); } };
  let drag = null;
  cv.addEventListener('pointerdown', e => { if (!ok()) return; const [x, y] = toC(e), h = hit(x, y), what = h ? h[0] : canImg() ? 'img' : null; if (!what) return;
    openTab(what); drag = { what, x, y, dx: AV(what, 'dx'), dy: AV(what, 'dy'), box: what === 'img' ? (S.lastL.imgBox || { w: cv.width, h: cv.height }) : { w: cv.width, h: cv.height }, moved: false }; try { cv.setPointerCapture(e.pointerId); } catch (_) {} cv.classList.add('dragging'); });
  cv.addEventListener('pointermove', e => { if (!ok()) return; const [x, y] = toC(e);
    if (!drag) { const h = hit(x, y); cv.style.cursor = h || canImg() ? 'move' : 'default'; showSel(h && h[1], e); $('#toolHint').textContent = h ? `${NAME[h[0]]}: 끌어 옮겨요 · 두 번 누르면 처음 자리로` : canImg() ? '그림을 끌어 옮기고, 휠로 확대해요' : '미리보기에서 로고·제목·알약을 눌러 고르고 끌어 옮길 수 있어요'; return; }
    drag.moved = true; const lim = drag.what === 'text' ? .4 : .5; setAV(drag.what, 'dx', clamp(drag.dx + (x - drag.x) / drag.box.w, -lim, lim)); setAV(drag.what, 'dy', clamp(drag.dy + (y - drag.y) / drag.box.h, -lim, lim)); quickSoon();
    if (drag.what !== 'img') requestAnimationFrame(() => { const f = drag && boxesOf().find(([k]) => k === drag.what); showSel(f && f[1], e); }); });
  const end = () => { if (!drag) return; const m = drag.moved; drag = null; cv.classList.remove('dragging'); if (m) commitAdj(); };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end); cv.addEventListener('pointerleave', () => { if (!drag) sel.classList.add('hidden'); });
  let wheelT = 0; cv.addEventListener('wheel', e => { if (!canImg()) return; e.preventDefault(); clearTimeout(wheelT); wheelT = setTimeout(commitAdj, 350);
    setAV('img', 'zoom', clamp(Math.round((AV('img', 'zoom') * (e.deltaY < 0 ? 1.05 : 1 / 1.05)) * 100) / 100, .5, 2.5)); quickSoon(); }, { passive: false });
  cv.addEventListener('dblclick', e => { if (!ok()) return; const [x, y] = toC(e), h = hit(x, y); if (h) { setAV(h[0], 'dx', 0); setAV(h[0], 'dy', 0); } else { setAV('img', 'dx', 0); setAV('img', 'dy', 0); setAV('img', 'zoom', 1); } commitAdj(); });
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
  const need = d.kind === 'search' ? ['h1', 'd1'] : ['l1', 'l2'], empty = need.filter(k => !String(v[k] || '').trim());
  out.push(ck('빈 칸', empty.length ? 'FAIL' : 'PASS', empty.length ? empty.join(', ') + ' 비어 있음' : '필수 문구 있음'));
  if (d.kind === 'feature' || d.kind === 'intro') out.push(ck('캐릭터 이미지', d.imgFile ? 'PASS' : 'FAIL', d.imgFile ? d.imgFile.split('/').pop() : '결과 캐릭터 한 명이 필요해요'));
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

// ---------- 저장 ----------
function openSave() {
  const d = S.drafts[S.cur], T = S.R.templates[d.kind];
  const fl = d.checks.filter(c => c.st === 'FAIL'); $('#saveNote').innerHTML = fl.length ? `<div class="fix"><b>규칙과 다른 점 ${fl.length}개</b> — 막지는 않아요. 그대로 저장되고 리포트에 남아요.${fl.map(c => `<br>· ${esc(c.name)}: ${esc(c.detail)}`).join('')}</div>` : '';
  $('#humanList').innerHTML = T.humanChecks.map((h, i) => `<li><label><input type="checkbox" data-i="${i}"> ${esc(h)}</label></li>`).join('');
  $('#saveChannels').innerHTML = d.kind === 'search' ? '<span class="note">검색광고 문구는 텍스트 파일로 저장돼요.</span>' : Object.entries(S.B.channels).map(([k, c]) => `<label><input type="checkbox" data-k="${k}" checked> ${esc(c.name)}</label>`).join('');
  const upd = () => { $('#saveGo').disabled = [...$('#humanList').querySelectorAll('input')].some(x => !x.checked); };
  $('#humanList').querySelectorAll('input').forEach(x => x.onchange = upd); upd(); $('#saveDlg').showModal();
}
function bytes(url) { const s = atob(url.split(',')[1]); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
async function save() {
  const d = S.drafts[S.cur], T = S.R.templates[d.kind], t = new Date();
  const id = `${t.getFullYear()}${pad(t.getMonth() + 1)}${pad(t.getDate())}-${pad(t.getHours())}${pad(t.getMinutes())}${pad(t.getSeconds())}_대화_${T.short}`;
  const base = `api/save?project=${encodeURIComponent(S.pname)}&ad=${encodeURIComponent(id)}&file=`, files = [];
  $('#saveGo').disabled = true; $('#saveGo').textContent = '저장 중…';
  try {
    if (d.kind === 'search') { await fetch(base + encodeURIComponent('검색광고.txt'), { method: 'POST', body: `제목 1: ${d.vals.h1}\n제목 2: ${d.vals.h2 || ''}\n설명: ${d.vals.d1}\n최종 URL: https://www.gameaify.com/\n` }); files.push('검색광고.txt'); }
    else for (const x of $('#saveChannels').querySelectorAll('input:checked')) { const ch = S.B.channels[x.dataset.k], c = document.createElement('canvas'); c.width = ch.w; c.height = ch.h; render(c.getContext('2d'), ch, d); await fetch(base + `${x.dataset.k}.png`, { method: 'POST', body: bytes(c.toDataURL('image/png')) }); files.push(`${x.dataset.k}.png`); }
    const th = document.createElement('canvas'); th.width = 540; th.height = 675; drawThumb(th, d, 'feed'); await fetch(base + 'thumb.jpg', { method: 'POST', body: bytes(th.toDataURL('image/jpeg', .88)) });
    const human = T.humanChecks.map(h => ({ check: h, ok: true }));
    const rep = { id, mode: 'image', template: T.name, project: S.folder.title, values: d.vals, image: d.imgFile || null, imageFit: d.imgFile ? { fit: d.fit || 'fit', fy: d.fy ?? null } : null, adjust: d.adj && Object.keys(d.adj).length ? d.adj : undefined, autoFixes: d.fixes, autoChecks: d.checks, humanChecks: human, conversation: S.log.slice(S.logStart || 0), files, savedAt: new Date().toISOString() };
    await fetch(base + encodeURIComponent('검수리포트.json'), { method: 'POST', body: JSON.stringify(rep, null, 2) });
    await fetch(base + encodeURIComponent('검수리포트.md'), { method: 'POST', body: reportMd(rep) });
    $('#saveDlg').close(); await openProject(S.pname);
    const link = f => `<a href="projects/${encodeURIComponent(S.pname)}/광고/${encodeURIComponent(id)}/${encodeURIComponent(f)}" target="_blank" style="color:#fad41c">${esc(f)}</a>`;
    bot(`저장했어요 → 보관함 · ${files.map(link).join(' · ')} · ${link('검수리포트.md')}<div class="hint">대화 기록과 자동으로 고친 내용도 리포트에 같이 남았어요.</div>`, '저장 ' + id);
  } catch (e) { bot('저장 실패: ' + esc(e.message)); }
  $('#saveGo').textContent = '저장';
}
function reportMd(r) {
  const lab = { PASS: '✅', FIX: '🟨 고침', WARN: '⚠', FAIL: '❌' };
  return `# 검수 리포트 · ${r.id}\n\n- 틀: ${r.template}\n- 폴더: ${r.project}\n- 문구: ${Object.entries(r.values).map(([k, v]) => `${k}=${Array.isArray(v) ? v.map(x => x.join(' ')).join(' / ') : v}`).join(' · ')}\n- 이미지: ${r.image || '없음'}\n- 저장: ${r.savedAt}\n\n## 자동으로 고친 것\n` +
    (r.autoFixes.length ? r.autoFixes.map(f => `- ${f.field}: ‘${f.from}’ → ‘${f.to}’`).join('\n') : '- 없음') + `\n\n## 자동 검사\n` + r.autoChecks.map(c => `- ${lab[c.st]} **${c.name}** — ${c.detail}`).join('\n') +
    `\n\n## 사람 확인\n` + r.humanChecks.map(h => `- ☑ ${h.check}`).join('\n') + `\n\n## 대화\n` + r.conversation.map(m => `- ${m.who === 'user' ? '🙋' : '🤖'} ${m.text.replace(/\s+/g, ' ').trim()}`).join('\n') + '\n';
}

// ---------- 보관함 · 규칙 ----------
function renderHistory() {
  const base = `projects/${encodeURIComponent(S.pname)}/광고/`;
  $('#history').innerHTML = !S.ads.length ? '<div class="empty">아직 없음. 저장하면 여기 쌓여요.</div>' : S.ads.map(a => {
    const r = a.report || {}, v = r.values || {}, title = v.l1 ? `${v.l1} ${v.l2 || ''}` : v.h1 || (r.copy || []).join(' '), outs = a.files.filter(f => /\.(png|mp4|txt)$/.test(f));
    return `<div class="ad"><img src="${base}${encodeURIComponent(a.id)}/thumb.jpg" alt="" onerror="this.style.visibility='hidden'"><div><b>${esc(title)}</b><br><span class="note">${esc(r.template || (r.mode === 'image' ? '이미지' : '영상'))}</span><br>
      ${outs.map(f => `<a href="${base}${encodeURIComponent(a.id)}/${encodeURIComponent(f)}" target="_blank">${esc(f.replace(/\.\w+$/, ''))}</a>`).join('')}<a href="${base}${encodeURIComponent(a.id)}/${encodeURIComponent('검수리포트.md')}" target="_blank">리포트</a></div></div>`;
  }).join('');
}
function showRules() {
  const B = S.B, R = S.R;
  $('#rulesBody').innerHTML = `<table class="rtable">
    <tr><th>색</th><td>${Object.entries(B.colors).map(([k, c]) => `<span class="sw" style="background:${c}"></span>${k} ${c}`).join(' &nbsp; ')} · 제목 첫 줄 노랑→코랄</td></tr>
    <tr><th>글꼴·로고</th><td>Pretendard (사이트와 같음) · 로고 위, 흰 글자 + 노란 번개 · AI 표시 ‘${esc(B.aiMark)}’ 모든 이미지</td></tr>
    <tr><th>틀</th><td>${Object.values(R.templates).map(t => `<b>${esc(t.name)}</b> — ${esc(t.basis)}`).join('<br>')}</td></tr>
    <tr><th>금지어</th><td>${B.bannedWords.map(w => `<span class="tagw">${esc(w)}</span>`).join('')}</td></tr>
    <tr><th>자동으로 고침</th><td>${Object.entries(R.autofix.replace).map(([a, b]) => `${esc(a)} → ${esc(b)}`).join(' · ')}<br>뺌: 싸게·단가·사람 대체·“몇 분 만에”·“몇 배”</td></tr>
    <tr><th>말로 고칠 수 있는 것</th><td>문구 · 짧게 · 캐릭터 · 길 안내 · 날짜 · 이미지 넣기/빼기 · 다른 시안</td></tr>
    <tr><th>채널</th><td>${Object.values(B.channels).map(c => `${c.name} ${c.w}×${c.h}`).join(' · ')} — 한 번에 같이 저장</td></tr></table>
    <p class="note">규칙 파일: harness/brand.json · harness/studio_rules.json · 근거: GameAIfy_광고이미지_분석_v0.1.md</p>`;
  $('#rules').showModal();
}
