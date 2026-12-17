(function () { 'use strict';
// 애드파이 웹 빌더: 서버 대신 data + 브라우저 메모리. 창을 닫거나 새로고침하면 보관함에 담은 것은 사라진다.
const MEM = new Map(), MEMU = new Map();
const dec = u => String(u).replace(/^(\.\/)+/, '').split('?')[0].split('/').map(s => { try { return decodeURIComponent(s); } catch (e) { return s; } }).join('/');
const memKey = u => { try { const x = new URL(u, location.href); if (x.origin !== location.origin && x.protocol !== 'file:') return null; const base = location.href.replace(/[^/]*([?#].*)?$/, ''); return x.href.startsWith(base) ? dec(x.href.slice(base.length)) : null; } catch (e) { return null; } };
window.MEMURL = u => { const k = memKey(u); if (!k || !MEM.has(k)) return u; if (!MEMU.has(k)) MEMU.set(k, URL.createObjectURL(MEM.get(k))); return MEMU.get(k); };
const DATA = fetch('data.json').then(r => r.json());
const CL = window.claude && window.claude.use ? window.claude : null; // claude.ai 안에서만 있다
const cap = (n, ms) => !CL ? Promise.resolve(null) : Promise.race([CL.use(n).catch(() => null), new Promise(r => setTimeout(() => r(null), ms))]);
const SAMPLE = cap('sample', 15000), DL = cap('downloads', 15000);
// 그림 주소: 메모리에 있는 것(저장·올린 것)은 blob 주소로 바꿔 읽는다
const srcD = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
Object.defineProperty(HTMLImageElement.prototype, 'src', { configurable: true, get() { return srcD.get.call(this); }, set(v) { srcD.set.call(this, window.MEMURL(v)); } });
new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) if (n.querySelectorAll) for (const i of [n, ...n.querySelectorAll('img')]) if (i.tagName === 'IMG') { const a = i.getAttribute('src'); if (a && !/^(blob|data):/.test(a)) { const u = window.MEMURL(a); if (u !== a) i.setAttribute('src', u); } } }).observe(document.documentElement, { childList: true, subtree: true });
// 파일 받기: claude.ai 안이면 downloads 기능 → 안 되면 그림을 크게 띄워 오른쪽 클릭(길게 누르기)으로 저장. 파일로 열면 바로 받기
let q = Promise.resolve();
const ext = n => (n.split('.').pop() || '').toLowerCase();
function overlay(items) {
  let o = document.getElementById('dlv'); if (!o) { o = document.createElement('div'); o.id = 'dlv'; document.body.appendChild(o);
    const st = document.createElement('style'); st.textContent = '#dlv{position:fixed;inset:0;z-index:9999;background:rgba(10,10,12,.92);overflow:auto;padding:24px;color:#fff;font-family:inherit}#dlv .h{display:flex;justify-content:space-between;align-items:center;gap:12px;max-width:1100px;margin:0 auto 14px}#dlv .g{display:flex;flex-wrap:wrap;gap:16px;max-width:1100px;margin:0 auto}#dlv figure{margin:0;flex:1 1 300px;max-width:520px}#dlv img{width:100%;border-radius:8px;background:#222}#dlv pre{white-space:pre-wrap;background:#222;padding:12px;border-radius:8px}#dlv figcaption{font-size:13px;color:#adadb5;margin-top:6px}#dlv button{background:#fad41c;color:#1a1a1a;border:0;border-radius:8px;padding:10px 16px;font-weight:700;cursor:pointer;font:inherit}'; document.head.appendChild(st); o.dataset.n = '0'; }
  if (!o.querySelector('.g')) o.innerHTML = '<div class="h"><b>오른쪽 클릭(폰은 길게 누르기)으로 저장하세요</b><button type="button">닫기</button></div><div class="g"></div>';
  o.querySelector('button').onclick = () => o.remove();
  for (const it of items) { const f = document.createElement('figure'), c = document.createElement('figcaption'); c.textContent = it.name;
    if (it.blob.type.startsWith('image/') || /^(png|jpe?g|webp)$/.test(ext(it.name))) { const i = document.createElement('img'); i.alt = it.name; i.src = URL.createObjectURL(it.blob); f.appendChild(i); }
    else { const p = document.createElement('pre'); it.blob.text().then(t => p.textContent = t); f.appendChild(p); }
    f.appendChild(c); o.querySelector('.g').appendChild(f); }
}
window.SAVEFILE = (href, name) => { q = q.then(async () => {
  const k = memKey(href), blob = k && MEM.has(k) ? MEM.get(k) : await (await fetch(href)).blob();
  if (!CL) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); return; }
  const dl = await DL;
  if (dl) { try { await dl.save({ filename: name, data: blob }); return; } catch (e) { if (e && e.code === 'declined') return; if (e && e.code === 'rate_limited') { await new Promise(r => setTimeout(r, 1500)); try { await dl.save({ filename: name, data: blob }); return; } catch (e2) {} } } }
  overlay([{ name, blob }]);
}).catch(() => {}); return q; };
document.addEventListener('click', e => { // 보관함·저장 끝 링크: 새 창·내려받기 대신 SAVEFILE
  const a = e.target.closest && e.target.closest('a[href]'); if (!a) return; const k = memKey(a.getAttribute('href'));
  if (!k || !k.startsWith('projects/')) return; e.preventDefault(); window.SAVEFILE(a.getAttribute('href'), a.getAttribute('download') || k.split('/').pop());
}, true);
// Claude 부르기: 보는 사람의 Claude (claude.ai 안, 처음 한 번 허락)
async function askClaude(body) {
  const s = await SAMPLE; if (!s) throw new Error('여기서는 Claude를 부를 수 없어요');
  const sys = (body.system || []).map(x => x.text || x).join('\n'), sch = body.output_config && body.output_config.format && body.output_config.format.schema;
  const msg = (body.messages || []).map(m => typeof m.content === 'string' ? m.content : (m.content || []).map(c => c.text || '').join('')).join('\n\n');
  const input = `${sys}\n\n---\n${msg}\n\n---\n답은 아래 JSON 스키마에 정확히 맞는 JSON 하나만, 다른 말 없이 써 주세요.\n${JSON.stringify(sch)}`;
  const v = await s.json(input, { modelTier: 'default', cache: false });
  return { content: [{ type: 'text', text: JSON.stringify(v) }], stop_reason: 'end_turn', model: 'Claude' };
}
const _fetch = window.fetch.bind(window);
const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json' } });
const blobOf = (b, n) => b instanceof Blob ? b : new Blob([b], { type: /\.png$/.test(n) ? 'image/png' : /\.jpe?g$/.test(n) ? 'image/jpeg' : /\.json$/.test(n) ? 'application/json' : 'text/plain' });
const newAds = [], newCands = [];
window.fetch = async (u, o = {}) => {
  const us = typeof u === 'string' ? u : u && u.url || '';
  if (!/^(\.\/)?api\//.test(us)) { const k = memKey(us); return k && MEM.has(k) ? new Response(MEM.get(k)) : _fetch(u, o); }
  const url = new URL(us, location.href), qs = url.searchParams, p = url.pathname.replace(/^.*\/api\//, ''), D = await DATA;
  try {
    if (p === 'projects') return J(D.projects.map(x => ({ ...x, ads: x.ads + newAds.length })));
    if (p === 'project') return J({ ...D.project, ads: [...newAds.slice().reverse(), ...D.project.ads] });
    if (p === 'files') { const d = qs.get('dir'); return J([...(D.files[d] || []), ...(d === '에셋/후보' ? newCands : [])]); }
    if (p === 'save') {
      const ad = qs.get('ad'), f = qs.get('file'); MEM.set(`projects/${qs.get('project')}/광고/${ad}/${f}`, blobOf(o.body, f));
      let a = newAds.find(x => x.id === ad); if (!a) newAds.push(a = { id: ad, files: [], report: null });
      a.files.push(f); if (f === '검수리포트.json') a.report = JSON.parse(o.body); return J({ ok: true });
    }
    if (p === 'gen/upload') { const file = `에셋/후보/${qs.get('name')}`; MEM.set(`projects/${qs.get('project')}/${file}`, blobOf(o.body, file)); newCands.push({ name: qs.get('name'), file }); return J({ ok: true, file }); }
    if (p === 'gen/status') return J({ anthropic: !!(await SAMPLE) });
    if (p === 'claude') return J(await askClaude(JSON.parse(o.body)));
    return J({ ok: false, error: '이 빌더에서는 새 그림을 그리지 않아요. 그림 파일을 올려 주세요' }, 400);
  } catch (e) { return J({ ok: false, error: e.message || String(e.code || e) }, 500); }
};
})();
