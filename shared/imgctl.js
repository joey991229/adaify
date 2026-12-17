// 그림 조작판 (두 페이지 공통): 그림 바꾸기 · 맞춤(알맞게/전체 보기/꽉 채우기/흐리게 채우기 = 알맞게 + 빈 곳을 흐린 그림으로) · 보이는 곳(자동/위/가운데/아래)
// o = { files:[{file,name,src}], cur, none, fit, fy, onPick(file|null), onFit(mode), onFy(v), onNew() }
'use strict';
function imgCtl(box, o) {
  const e = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const FIT = [['fit', '알맞게'], ['full', '전체 보기'], ['fill', '꽉 채우기'], ['blur', '흐리게 채우기']], FY = [[null, '자동'], [0, '위'], [.5, '가운데'], [1, '아래']];
  const has = !!o.cur, fit = o.fit || 'fit', fy = o.fy ?? null;
  const cur = o.files.find(f => f.file === o.cur), open = !!imgCtl.open; // 그림 목록(라이브러리)은 처음엔 접어 둔다 — 지금 그림 한 장과 ‘다른 그림 N장’ 버튼만
  box.innerHTML = `<div class="ic-row"><span class="ic-l">그림</span><div class="ic-cur">${cur ? `<button class="ic-t on" data-tg title="${e(cur.name)}"><img src="${e(cur.src)}" alt="${e(cur.name)}"></button><span class="ic-name">${e(cur.name)}</span>` : `<span class="ic-name">${has ? '' : '그림 없음'}</span>`}<button class="ic-more" data-tg aria-expanded="${open}">${open ? '접기' : `다른 그림 ${o.files.length}장`} <i class="${open ? 'up' : ''}"></i></button></div></div>
    <div class="ic-lib ${open ? '' : 'hidden'}"><div class="ic-th">${o.files.map((f, i) => `<button class="ic-t ${f.file === o.cur ? 'on' : ''}" data-i="${i}" title="${e(f.name)}"><img src="${e(f.src)}" alt="${e(f.name)}" loading="lazy"></button>`).join('')}${o.none ? `<button class="ic-t txt ${has ? '' : 'on'}" data-none title="그림 없이">없이</button>` : ''}${o.onNew ? `<button class="ic-t txt" data-new title="새 그림 만들기">＋</button>` : ""}</div></div>
    <div class="ic-row ${has ? '' : 'dis'}"><span class="ic-l">맞춤</span><div class="seg">${FIT.map(([k, n]) => `<button data-fit="${k}" class="${fit === k ? 'on' : ''}">${n}</button>`).join('')}</div></div>
    <div class="ic-row ${has ? '' : 'dis'}"><span class="ic-l">보이는 곳</span><div class="seg">${FY.map(([k, n], i) => `<button data-fy="${i}" class="${fy === k ? 'on' : ''}">${n}</button>`).join('')}</div></div>`;
  box.querySelectorAll('[data-tg]').forEach(b => b.onclick = () => { imgCtl.open = !imgCtl.open; imgCtl(box, o); });
  box.querySelectorAll('[data-i]').forEach(b => b.onclick = () => o.onPick(o.files[+b.dataset.i].file));
  const nb = box.querySelector('[data-none]'); if (nb) nb.onclick = () => o.onPick(null);
  const nw = box.querySelector("[data-new]"); if (nw) nw.onclick = () => o.onNew();
  box.querySelectorAll('[data-fit]').forEach(b => b.onclick = () => has && o.onFit(b.dataset.fit));
  box.querySelectorAll('[data-fy]').forEach(b => b.onclick = () => has && o.onFy(FY[+b.dataset.fy][0]));
}
