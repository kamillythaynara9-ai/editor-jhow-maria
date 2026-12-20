/* Editor do filme Jhow & Maria — celular e computador.
   Os vídeos ficam no aparelho (arquivos abertos pelo navegador); o projeto guarda só as decisões de edição. */
(() => {
'use strict';
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const fmt = (t, f) => { t = Math.max(0, t || 0); const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + (f ? s.toFixed(1).padStart(4, '0') : String(Math.floor(s)).padStart(2, '0')); };
const toast = (m, ms = 3200) => { const t = $('toast'); t.textContent = m; t.style.display = 'block'; clearTimeout(toast.h); toast.h = setTimeout(() => t.style.display = 'none', ms); };
const once = (el, ev, ms = 5000) => new Promise(r => { let d = 0; const f = () => { if (!d) { d = 1; el.removeEventListener(ev, f); r(true); } }; el.addEventListener(ev, f); setTimeout(() => { if (!d) { d = 1; el.removeEventListener(ev, f); r(false); } }, ms); });
const mob = /Android|iPhone|iPad/i.test(navigator.userAgent);
const isDesk = () => matchMedia('(min-width:1000px)').matches;

/* ---------- específico deste filme ---------- */
const CH = [[1, 'Abertura'], [7, 'Preparação'], [21, 'O noivo'], [32, 'O vestido'], [44, 'A igreja'], [52, 'Chegada'], [67, 'A noiva chega'], [74, 'As entradas'], [114, 'A cerimônia'], [142, 'Os votos'], [158, 'A saída'], [172, 'Fim']];
const fnum = n => parseInt(String(n), 10) || 0;
const chapterOf = name => { const n = fnum(name); let c = CH[0][1]; for (const [s, t] of CH) if (n >= s) c = t; return c; };
const isSpeech = name => { const n = fnum(name); return n >= 114 && n <= 157; };
const MONT = window.JM_MONT || null;

/* ---------- ajustes e filtros ---------- */
const ADJ = [['exp', 'Exposição', -100, 100], ['con', 'Contraste', -100, 100], ['sat', 'Saturação', -100, 100], ['temp', 'Temperatura', -100, 100], ['tint', 'Tom', -100, 100],
  ['hi', 'Realces', -100, 100], ['sh', 'Sombras', -100, 100], ['lift', 'Desbotar', 0, 100], ['vig', 'Vinheta', 0, 100], ['sharp', 'Nitidez', 0, 100], ['grain', 'Granulado', 0, 100]];
const FILT = {
  nenhum: ['Original', {}], cinema: ['Cinema', { con: -15, sat: -12, temp: 15, sh: 15, vig: 35, grain: 25, lift: 5 }],
  suave: ['Suave', { exp: 12, con: -20, sat: -10, sh: 25, lift: 8 }], dourado: ['Dourado', { temp: 40, tint: -6, sat: 6, hi: -12, vig: 20 }],
  quente: ['Quente', { temp: 30, sat: 6 }], frio: ['Frio', { temp: -30, tint: 4 }], vivo: ['Vivo', { sat: 30, con: 12 }],
  vintage: ['Vintage', { temp: 22, sat: -30, con: -14, lift: 14, grain: 40, vig: 25 }], pb: ['Preto e branco', { sat: -100, con: 14 }],
};
// transições (nome, modo do shader, direção). Modo 0: corte; -1/-2: fade de cor; >0: usa o último quadro da cena anterior.
const TR = { corte: ['Nenhuma', 0], dissolver: ['Dissolver', 1], desfoque: ['Desfocar', 2], preto: ['Fade preto', -1], branco: ['Flash branco', -2],
  deslizarE: ['Deslizar ←', 3, [1, 0]], deslizarD: ['Deslizar →', 3, [-1, 0]], deslizarC: ['Deslizar ↑', 3, [0, -1]], deslizarB: ['Deslizar ↓', 3, [0, 1]],
  empurrarE: ['Empurrar ←', 4, [1, 0]], empurrarD: ['Empurrar →', 4, [-1, 0]], zoomIn: ['Zoom in', 5], zoomOut: ['Zoom out', 6], cortina: ['Cortina', 7],
  circulo: ['Círculo', 8], girar: ['Girar', 9], glitch: ['Glitch', 10] };
const TRANS = Object.entries(TR).map(([k, v]) => [k, v[0]]);
const TFONT = { elegante: ['Elegante', 'italic 400 ', 'Cardo, Georgia, serif', 1], moderna: ['Moderna', '600 ', 'Inter, system-ui, sans-serif', .9], manuscrita: ['Manuscrita', '400 ', '"Great Vibes", cursive', 1.45] };

/* ---------- estado ---------- */
const KEY = 'jm-editor-v2';
let P = { v: 2, clips: [], audio: [], texts: [] };
const files = new Map();     // nome -> {url, dur, thumb, kind}
let sel = null;              // {k:'c'|'t'|'a', id}
let pps = 12, nid = 1;
let T = 0, playing = false, idx = 0, cur = 0, advancing = false, prepIdx = -1, seekTok = 0, dirty = true;
let starts = [], total = 0;
const hist = [], redo = [];
const id = p => p + (nid++);
const newClip = (name, dur) => ({ id: id('c'), file: name, in: 0, out: dur, speed: 1, vol: 100, mute: false, voice: false, adj: {}, flt: { n: 'nenhum', a: 100 }, zoom: 100, px: 0, py: 0, tr: { t: 'corte', d: .6 }, fo: 0, stab: null });
const cdur = c => Math.max(0.04, (c.out - c.in) / c.speed);
const av = (c, k) => (c.adj[k] || 0) + ((FILT[c.flt.n] || FILT.nenhum)[1][k] || 0) * c.flt.a / 100;
function layout() { starts = []; let s = 0; for (const c of P.clips) { starts.push(s); s += cdur(c); } total = s; }
let touched = false, persistT = 0;
const persistSoon = () => { clearTimeout(persistT); persistT = setTimeout(persist, 400); };
function persist() { if (touched) P.t = Date.now(); scheduleCloud(); try { localStorage.setItem(KEY, JSON.stringify(P)); } catch (e) { if (!persist.w) { persist.w = 1; toast('Não deu para guardar a edição neste navegador. Use Projeto › Salvar projeto.'); } } }
function snap() { touched = true; hist.push(JSON.stringify(P)); if (hist.length > 80) hist.shift(); redo.length = 0; }
function commit() { layout(); persist(); renderTL(); dirty = true; ui(); }
function fixIds() { for (const x of [...P.clips, ...P.audio, ...P.texts]) { const n = +String(x.id).slice(1); if (n >= nid) nid = n + 1; } }
function load(j) {
  P = { v: 2, clips: (j.clips || []).map(c => Object.assign(newClip(c.file, c.out), c, { adj: c.adj || {}, flt: c.flt || { n: 'nenhum', a: 100 }, tr: c.tr || { t: 'corte', d: .6 } })), audio: j.audio || [], texts: j.texts || [], media: j.media || {}, t: j.t || 0 };
  fixIds();
}
function undo() { if (!hist.length) return; redo.push(JSON.stringify(P)); load(JSON.parse(hist.pop())); after(); }
function redoF() { if (!redo.length) return; hist.push(JSON.stringify(P)); load(JSON.parse(redo.pop())); after(); }
function after() { pause(); commit(); if (sel && !findSel()) sel = null; refreshSheet(); seek(Math.min(T, total)); }
window.claude?.hot?.snapshot?.(() => P);

/* ---------- arquivos ---------- */
const natural = (a, b) => a.name.localeCompare(b.name, 'pt', { numeric: true });
async function addVideos(list) {
  list = [...list];  // a lista do navegador é esvaziada logo depois
  const auds = [...list].filter(f => /^audio\//.test(f.type) || /\.(m4a|mp3|wav|aac)$/i.test(f.name));
  for (const f of auds) { const o = files.get(f.name); if (o) URL.revokeObjectURL(o.url); const url = URL.createObjectURL(f), a = new Audio(); a.preload = 'metadata'; a.src = url; await once(a, 'loadedmetadata', 8000); files.set(f.name, { url, dur: a.duration || 0, kind: 'a' }); }
  const vids = [...list].filter(f => /^video\//.test(f.type) || /\.(mp4|mov|webm|m4v)$/i.test(f.name)).sort(natural);
  if (!vids.length) { if (auds.length) { commit(); toast(auds.length + ' áudio(s) aberto(s).'); } else toast('Nenhum vídeo nessa seleção.'); return; }
  $('emptyNote').textContent = 'Lendo ' + vids.length + ' clipes…';
  for (const f of vids) { const o = files.get(f.name); if (o) URL.revokeObjectURL(o.url); files.set(f.name, { url: URL.createObjectURL(f), dur: 0, kind: 'v' }); }
  const q = vids.slice(); let done = 0;
  const work = async () => { const v = document.createElement('video'); v.preload = 'metadata'; v.muted = true;
    while (q.length) { const f = q.shift(), e = files.get(f.name); v.src = e.url; await once(v, 'loadedmetadata', 8000); e.dur = isFinite(v.duration) ? v.duration : 0;
      if (++done % 12 === 0) $('emptyNote').textContent = `Lendo clipes… ${done}/${vids.length}`; } };
  await Promise.all([work(), work(), work(), work()]);
  if (!P.clips.length) { snap(); P.clips = fromMontage() || vids.map(f => newClip(f.name, files.get(f.name).dur)); }
  else for (const c of P.clips) { const e = files.get(c.file); if (e && e.dur && c.out > e.dur + .01) c.out = e.dur; }
  $('empty').style.display = 'none';
  commit(); setScroll(); seek(T); thumbs();
  const miss = P.clips.filter(c => !files.has(c.file)).length;
  toast(miss ? `${vids.length} clipes abertos. ${miss} cenas não encontradas (listradas de vermelho).` : `${vids.length} clipes abertos.`);
}
function fromMontage() {
  if (!MONT) return null; const have = MONT.clips.filter(m => files.has(m.file)).length; if (have < MONT.clips.length * .6) return null;
  return MONT.clips.map(m => { const c = newClip(m.file, (files.get(m.file) || {}).dur || 5); if (m.vol != null) c.vol = m.vol; if (m.la) c.la = { ...m.la }; return c; });
}
async function autoLoad() {  // no site (Vercel) o filme já vem junto: clipes 720p na pasta clipes/
  let L = null; try { const r = await fetch('clipes/lista.json', { cache: 'no-cache' }); if (r.ok) L = await r.json(); } catch (_) {}
  if (!L || !Array.isArray(L.arquivos)) return false;
  $('emptyNote').textContent = 'Carregando o filme…';
  for (const x of L.arquivos) if (!files.has(x.n)) files.set(x.n, { url: 'clipes/' + encodeURIComponent(x.n), dur: x.d, kind: x.k || 'v', thumb: x.t || null, web: true });
  for (const x of L.arquivos) if (x.k === 'a') { try { const r = await fetch('clipes/' + encodeURIComponent(x.n)); if (r.ok) files.get(x.n).url = URL.createObjectURL(await r.blob()); } catch (_) {} }  // áudio inteiro na memória: pular para qualquer ponto funciona em todo celular
  if (!P.clips.length) P.clips = fromMontage() || [];
  $('empty').style.display = 'none'; commit(); setScroll(); seek(T);
  return true;
}
async function thumbs() {
  const v = document.createElement('video'); v.muted = true; v.preload = 'auto'; v.playsInline = true;
  const c = document.createElement('canvas'); c.width = 96; c.height = 54; const x = c.getContext('2d');
  for (const [name, e] of files) {
    if (e.kind !== 'v' || e.thumb) continue;
    v.src = e.url; if (!await once(v, 'loadeddata', 6000)) continue;
    v.currentTime = Math.min(1, e.dur / 2); if (!await once(v, 'seeked', 6000)) continue;
    x.drawImage(v, 0, 0, 96, 54); e.thumb = c.toDataURL('image/jpeg', .6);
    document.querySelectorAll(`.vc[data-f="${CSS.escape(name)}"]`).forEach(b => b.style.backgroundImage = `url(${e.thumb})`);
  }
}
/* arquivos que você adiciona ficam guardados neste aparelho (IndexedDB) para voltar depois */
const store = (() => { let p; const open = () => p || (p = new Promise((res, rej) => { const r = indexedDB.open('jm-editor', 1); r.onupgradeneeded = () => r.result.createObjectStore('f'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }));
  return { put: (k, v) => open().then(d => new Promise((res, rej) => { const t = d.transaction('f', 'readwrite'); t.objectStore('f').put(v, k); t.oncomplete = res; t.onerror = () => rej(t.error); })),
    all: () => open().then(d => new Promise((res, rej) => { const out = [], rq = d.transaction('f').objectStore('f').openCursor(); rq.onsuccess = () => { const c = rq.result; if (c) { out.push([c.key, c.value]); c.continue(); } else res(out); }; rq.onerror = () => rej(rq.error); })) }; })();
const keep = (name, blob, kind, dur) => store.put(name, { blob, kind, dur }).catch(() => {});
async function regImage(name, blob) {
  const url = URL.createObjectURL(blob), img = new Image(); img.src = url; await img.decode().catch(() => {});
  const c = document.createElement('canvas'); c.width = 96; c.height = 54; const x = c.getContext('2d'); const s = Math.max(96 / (img.naturalWidth || 96), 54 / (img.naturalHeight || 54));
  x.drawImage(img, (96 - img.naturalWidth * s) / 2, (54 - img.naturalHeight * s) / 2, img.naturalWidth * s, img.naturalHeight * s);
  files.set(name, { url, dur: 3600, kind: 'i', img, thumb: c.toDataURL('image/jpeg', .6) });
}
async function regVideo(name, blob) {
  const url = URL.createObjectURL(blob), v = document.createElement('video'); v.preload = 'metadata'; v.muted = true; v.src = url; await once(v, 'loadedmetadata', 8000);
  files.set(name, { url, dur: isFinite(v.duration) ? v.duration : 5, kind: 'v' });
}
const isImageFile = f => /^image\//.test(f.type) || /\.(jpe?g|png|webp|gif|heic)$/i.test(f.name);
function insertAt() { if (!P.clips.length) return 0; const [i] = locate(T); return i + 1; }
async function addMedia(list) {
  list = [...list].sort(natural); if (!list.length) return;
  toast('Adicionando ' + list.length + ' arquivo(s)…');
  const made = [];
  for (const f of list) {
    if (isImageFile(f)) { await regImage(f.name, f); keep(f.name, f, 'i', 3600); cloudMedia(f.name, f, 'i', 3600); const c = newClip(f.name, 3); c.kind = 'i'; made.push(c); }
    else { await regVideo(f.name, f); const e = files.get(f.name); keep(f.name, f, 'v', e.dur); cloudMedia(f.name, f, 'v', e.dur); made.push(newClip(f.name, e.dur)); }
  }
  snap(); const at = insertAt(); P.clips.splice(at, 0, ...made);
  $('empty').style.display = 'none'; sel = { k: 'c', id: made[0].id }; commit(); toolbar(); closeSheet(); layout(); seek(starts[at] + .01); thumbs();
  toast(made.length + ' cena(s) adicionada(s) depois da cena ' + at + '.');
}
async function freezeFrame() {
  if (!P.clips.length) return; const [i, l] = locate(T), c = P.clips[i];
  if (isImg(c)) { toast('Essa cena já é uma imagem parada.'); return; }
  const el = V[cur]; if (el.readyState < 2) { toast('Espere a imagem carregar e tente de novo.'); return; }
  const cn = document.createElement('canvas'); cn.width = el.videoWidth; cn.height = el.videoHeight; cn.getContext('2d').drawImage(el, 0, 0);
  const blob = await new Promise(r => cn.toBlob(r, 'image/jpeg', .92)); const name = 'quadro ' + Date.now() + '.jpg';
  await regImage(name, blob); keep(name, blob, 'i', 3600); cloudMedia(name, blob, 'i', 3600);
  snap(); const q = newClip(name, 2); q.kind = 'i'; q.adj = { ...c.adj }; q.flt = { ...c.flt }; q.zoom = c.zoom; q.px = c.px; q.py = c.py; q.vol = 0;
  let at = i + 1;
  if (l > .1 && l < cdur(c) - .1) { const s = c.in + l * c.speed, n = JSON.parse(JSON.stringify(c)); n.id = id('c'); n.in = s; n.tr = { t: 'corte', d: .6 }; c.out = s; c.fo = 0; P.clips.splice(i + 1, 0, n); }
  else if (l <= .1) at = i;
  P.clips.splice(at, 0, q); sel = { k: 'c', id: q.id }; commit(); toolbar(); layout(); seek(starts[at] + .01); toast('Quadro congelado por 2 s. Puxe a borda para mudar o tempo.');
}
async function restoreKept() {
  let all = []; try { all = await store.all(); } catch (_) { return; }
  for (const [name, v] of all) { if (files.has(name) || !v || !v.blob) continue;
    if (v.kind === 'i') await regImage(name, v.blob); else if (v.kind === 'a') { files.set(name, { url: URL.createObjectURL(v.blob), dur: v.dur || 60, kind: 'a' }); } else files.set(name, { url: URL.createObjectURL(v.blob), dur: v.dur || 5, kind: 'v' }); }
  if (all.length) { commit(); dirty = true; }
}
/* ---------- salvamento automático na nuvem (no Claude: banco do artefato + arquivos enviados) ---------- */
const cloud = { ref: null, assets: null, ready: false, busy: false, again: false, timer: 0 };
function setSave(t) { const el = $('saveSt'); if (el) el.textContent = t; }
async function initCloud() {
  if (!window.claude) { setSave('Salvo neste aparelho'); return; }
  setSave('Conectando…');
  try {
    const [db, us] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
    if (!db || !us) { setSave('Salvo neste aparelho'); return; }
    cloud.assets = await Promise.resolve(window.claude.use('assets')).catch(() => null);
    const uid = await us.id(); cloud.ref = db.doc('data/users/' + uid + '/projeto');
    const snapD = await Promise.race([cloud.ref.get(), new Promise((_, r) => setTimeout(() => r(new Error('tempo')), 10000))]);
    let remoteT = 0;
    if (snapD.exists) { const d = snapD.data() || {}; remoteT = d.t || 0; let j = null; try { j = JSON.parse(d.json); } catch (_) {}
      if (j && Array.isArray(j.clips) && j.clips.length && remoteT > (P.t || 0)) { load(j); pause(); layout(); renderTL(); toolbar(); refreshSheet(); seek(Math.min(T, total)); try { localStorage.setItem(KEY, JSON.stringify(P)); } catch (_) {} } }
    else if (snapD.metadata && snapD.metadata.fromCache) { setSave('Salvo neste aparelho'); return; }  // não sabemos o que há online: não sobrescrever
    cloud.ready = true; await restoreCloudMedia();
    if ((P.t || 0) > remoteT && P.clips.length) saveCloud(); else setSave('Salvo');
  } catch (e) { setSave('Salvo neste aparelho'); }
}
function scheduleCloud(ms = 1200) { if (!cloud.ref || !cloud.ready) return; setSave('Salvando…'); clearTimeout(cloud.timer); cloud.timer = setTimeout(saveCloud, ms); }
async function saveCloud() {
  if (!cloud.ready) return; if (cloud.busy) { cloud.again = true; return; } cloud.busy = true; clearTimeout(cloud.timer);
  try { await cloud.ref.set({ json: JSON.stringify(P), t: P.t || Date.now() }); setSave('Salvo'); }
  catch (e) { setSave('Salvo neste aparelho (sem internet?)'); }
  cloud.busy = false; if (cloud.again) { cloud.again = false; saveCloud(); }
}
async function cloudMedia(name, blob, kind, dur) {
  if (!cloud.assets || !cloud.ready) return;
  if (blob.size > 32 * 1048576) { toast('Esse arquivo é grande (mais de 32 MB): ficou guardado só neste aparelho.', 5000); return; }
  try { const a = await cloud.assets.upload(blob); P.media = P.media || {}; P.media[name] = { id: a.id, kind, dur }; persist(); }
  catch (e) { toast('Não deu para guardar esse arquivo online; ele ficou guardado neste aparelho.', 5000); }
}
async function restoreCloudMedia() {
  for (const [name, m] of Object.entries(P.media || {})) { if (files.has(name) || !m || !m.id) continue; const url = '/_blob/' + m.id;
    if (m.kind === 'i') { const img = new Image(); img.src = url; await img.decode().catch(() => {}); files.set(name, { url, dur: 3600, kind: 'i', img }); }
    else files.set(name, { url, dur: m.dur || 5, kind: m.kind || 'v' }); }
  renderTL(); dirty = true;
}
addEventListener('pagehide', () => { persist(); if (cloud.ready) saveCloud(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { persist(); if (cloud.ready) saveCloud(); } });
async function addMusic(list) {
  ensureAudio();
  for (const f of list) {
    const url = URL.createObjectURL(f), a = new Audio(); a.preload = 'metadata'; a.src = url; await once(a, 'loadedmetadata', 8000);
    files.set(f.name, { url, dur: a.duration || 60, kind: 'a' }); keep(f.name, f, 'a', a.duration || 60); cloudMedia(f.name, f, 'a', a.duration || 60);
    if (!P.audio.some(m => m.file === f.name)) { snap(); const m = { id: id('a'), file: f.name, start: +T.toFixed(2), in: 0, out: a.duration || 60, vol: 80, fi: 1, fo: 2, duck: true }; P.audio.push(m); sel = { k: 'a', id: m.id }; }
  }
  commit(); toolbar(); openPanel('som');
}

/* ---------- vídeo + WebGL ---------- */
const cv = $('cv'), cx = cv.getContext('2d');
const glc = document.createElement('canvas'); glc.width = 1280; glc.height = 720;
const gl = glc.getContext('webgl', { preserveDrawingBuffer: true, premultipliedAlpha: false });
const V = [mkV(), mkV()];
function mkV() { const v = document.createElement('video'); v.playsInline = true; v.setAttribute('playsinline', ''); v.preload = 'auto'; v.style.cssText = 'position:fixed;width:2px;height:2px;opacity:0;pointer-events:none;left:0;top:0'; document.body.appendChild(v); return v; }
let G = null;
function initGL() {
  if (!gl) { toast('Este navegador não tem WebGL; os ajustes de cor ficam desligados.'); return; }
  const vs = 'attribute vec2 a;varying vec2 v;void main(){v=a*.5+.5;gl_Position=vec4(a,0.,1.);}';
  const fs = `precision mediump float;varying vec2 v;uniform sampler2D A,B;uniform vec2 sc,of,px,dr;
uniform float e,cn,st,tp,tn,hi,sh,vg,sp,gr,lf,md,pr,fa,sd,ar;uniform vec3 fc;
float rn(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233))+sd)*43758.5453);}
bool inb(vec2 s){return s.x>=0.&&s.x<=1.&&s.y>=0.&&s.y<=1.;}
vec3 ga(vec2 s){if(!inb(s))return vec3(0.);vec2 q=(s-.5)/sc+.5+of;if(!inb(q))return vec3(0.);
vec3 c=texture2D(A,q).rgb;
if(sp>0.){vec3 b=(texture2D(A,q+vec2(px.x,0.)).rgb+texture2D(A,q-vec2(px.x,0.)).rgb+texture2D(A,q+vec2(0.,px.y)).rgb+texture2D(A,q-vec2(0.,px.y)).rgb)*.25;c+=(c-b)*sp;}
c*=e;float l=dot(c,vec3(.2126,.7152,.0722));
c+=sh*(1.-smoothstep(0.,.55,l))+hi*smoothstep(.45,1.,l);
c=(c-.5)*cn+.5;l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,st);
c.r+=tp;c.b-=tp;c.g+=tn;c.r-=tn*.5;c.b-=tn*.5;
c=c*(1.-lf)+lf;c*=1.-vg*smoothstep(.35,.85,distance(s,vec2(.5))*1.2);return clamp(c,0.,1.);}
vec3 gb(vec2 s){return inb(s)?texture2D(B,s).rgb:vec3(0.);}
vec3 bA(vec2 s,float r){return (ga(s)+ga(s+vec2(r,0.))+ga(s-vec2(r,0.))+ga(s+vec2(0.,r*ar))+ga(s-vec2(0.,r*ar)))*.2;}
vec3 bB(vec2 s,float r){return (gb(s)+gb(s+vec2(r,0.))+gb(s-vec2(r,0.))+gb(s+vec2(0.,r*ar))+gb(s-vec2(0.,r*ar)))*.2;}
void main(){vec3 c;float p=pr;int m=int(md+.5);
if(m==0||p>=1.)c=ga(v);
else if(m==1)c=mix(gb(v),ga(v),p);
else if(m==2){float r=.02*(1.-abs(2.*p-1.));c=mix(bB(v,r),bA(v,r),smoothstep(.25,.75,p));}
else if(m==3){vec2 a=v-dr*(1.-p);c=inb(a)?ga(a):gb(v);}
else if(m==4){vec2 a=v-dr*(1.-p),b=v+dr*p;c=inb(a)?ga(a):gb(b);}
else if(m==5){vec2 b=(v-.5)/(1.+p*1.2)+.5,a=(v-.5)/(1.25-.25*p)+.5;c=mix(gb(b),ga(a),smoothstep(.35,.9,p));}
else if(m==6){vec2 b=(v-.5)*(1.+p*2.5)+.5;c=inb(b)?mix(gb(b),ga(v),p*p):ga(v);}
else if(m==7){float k=smoothstep(v.x-.05,v.x+.05,p*1.1-.05);c=mix(gb(v),ga(v),k);}
else if(m==8){vec2 d=(v-.5)*vec2(ar,1.);float r=p*.75*max(ar,1.);c=mix(gb(v),ga(v),1.-smoothstep(r-.01,r+.01,length(d)));}
else if(m==9){float a=p*3.14159;vec2 d=(v-.5)*vec2(ar,1.);d=mat2(cos(a),-sin(a),sin(a),cos(a))*d/(1.-p*.85);c=mix(gb(d/vec2(ar,1.)+.5),ga(v),smoothstep(.4,1.,p));}
else{float o=(1.-p)*.035*step(.5,rn(vec2(floor(v.y*24.),floor(sd*3.))));c=vec3(ga(v+vec2(o,0.)).r,ga(v).g,ga(v-vec2(o,0.)).b);if(p<.35)c=mix(gb(v+vec2(o,0.)),c,p/.35);}
c+=(rn(v*vec2(913.,577.))-.5)*gr;c=clamp(c,0.,1.);c=mix(c,fc,fa);gl_FragColor=vec4(c,1.);}`;
  const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
  const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p); gl.useProgram(p);
  const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const a = gl.getAttribLocation(p, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
  const tex = () => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; };
  const tA = tex(), tB = tex(); gl.bindTexture(gl.TEXTURE_2D, tB); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, 1, 1, 0, gl.RGB, gl.UNSIGNED_BYTE, new Uint8Array(3));
  const U = {}; for (const n of ['A', 'B', 'sc', 'of', 'px', 'dr', 'e', 'cn', 'st', 'tp', 'tn', 'hi', 'sh', 'vg', 'sp', 'gr', 'lf', 'md', 'pr', 'fa', 'sd', 'ar', 'fc']) U[n] = gl.getUniformLocation(p, n);
  gl.uniform1i(U.A, 0); gl.uniform1i(U.B, 1);
  G = { tA, tB, U, bW: 0, bH: 0 };
}
function freezeToB() { if (!G) return; gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, G.tB); gl.copyTexImage2D(gl.TEXTURE_2D, 0, gl.RGB, 0, 0, glc.width, glc.height, 0); gl.activeTexture(gl.TEXTURE0); G.hasB = true; }
function stabAt(c, srcT) {
  const s = c.stab; if (!s || !s.on || !s.x) return [0, 0, 1];
  const f = (srcT - s.t0) * s.fps, i = Math.floor(f), k = f - i, n = s.x.length - 1;
  const g = a => a[clamp(i, 0, n)] * (1 - k) + a[clamp(i + 1, 0, n)] * k;
  return [g(s.x), g(s.y), s.z || 1.08];
}
function transAt(i, lt) { // [modo, progresso, direção, fade, cor do fade]
  const c = P.clips[i], d0 = cdur(c); let md = 0, pr = 1, dir = [0, 0], fa = 0, col = [0, 0, 0];
  const t = c.tr && TR[c.tr.t] ? c.tr : null;
  if (i > 0 && t && TR[t.t][1] > 0 && lt < t.d && G && G.hasB && G.bFor === c.id) { md = TR[t.t][1]; pr = clamp(lt / t.d, 0, 1); dir = TR[t.t][2] || [0, 0]; }
  if (t && (t.t === 'preto' || t.t === 'branco')) { const h = i > 0 ? t.d / 2 : t.d; if (lt < h && (i > 0 || t.t === 'preto')) { fa = 1 - lt / h; col = t.t === 'branco' ? [1, 1, 1] : [0, 0, 0]; } }
  const nx = P.clips[i + 1];
  if (nx && nx.tr && (nx.tr.t === 'preto' || nx.tr.t === 'branco')) { const h = nx.tr.d / 2, r = d0 - lt; if (r < h) { fa = Math.max(fa, 1 - r / h); col = nx.tr.t === 'branco' ? [1, 1, 1] : [0, 0, 0]; } }
  if (c.fo > 0 && d0 - lt < c.fo) { fa = Math.max(fa, 1 - (d0 - lt) / c.fo); col = [0, 0, 0]; }
  return [md, pr, dir, clamp(fa, 0, 1), col];
}
function draw() {
  const W = cv.width, H = cv.height, c = P.clips[idx], fe = c && files.get(c.file), img = isImg(c), el = img ? (fe && fe.img) : V[cur];
  cx.fillStyle = '#000';
  if (!c || !fe || !el || (img ? !el.complete : el.readyState < 2)) { if (!c) cx.fillRect(0, 0, W, H); return; }
  const lt = T - (starts[idx] || 0), [md, pr, dir, fa, col] = transAt(idx, lt);
  if (G) {
    if (glc.width !== W) { glc.width = W; glc.height = H; G.hasB = false; }
    gl.viewport(0, 0, W, H); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, G.tA);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, el); } catch (e) {}
    const vw = (img ? el.naturalWidth : el.videoWidth) || 16, vh = (img ? el.naturalHeight : el.videoHeight) || 9, va = vw / vh, ca = W / H;
    const [ox, oy, sz] = img ? [0, 0, 1] : stabAt(c, el.currentTime), z = (c.zoom / 100) * sz;
    const sx = (va > ca ? va / ca : 1) * z, sy = (va > ca ? 1 : ca / va) * z;
    const mx = (1 - 1 / sx) / 2, my = (1 - 1 / sy) / 2;
    const U = G.U, f = (k, m) => av(c, k) / 100 * m;
    gl.uniform2f(U.sc, sx, sy); gl.uniform2f(U.of, clamp(c.px / 100 * mx + ox, -mx, mx), clamp(-c.py / 100 * my - oy, -my, my)); gl.uniform2f(U.px, 1 / vw, 1 / vh);
    gl.uniform1f(U.e, Math.pow(2, f('exp', 1))); gl.uniform1f(U.cn, 1 + f('con', .8)); gl.uniform1f(U.st, 1 + f('sat', 1));
    gl.uniform1f(U.tp, f('temp', .1)); gl.uniform1f(U.tn, f('tint', .08)); gl.uniform1f(U.hi, f('hi', .35)); gl.uniform1f(U.sh, f('sh', .35));
    gl.uniform1f(U.vg, f('vig', .7)); gl.uniform1f(U.sp, f('sharp', 1.2)); gl.uniform1f(U.gr, f('grain', .12)); gl.uniform1f(U.lf, f('lift', .2));
    gl.uniform1f(U.md, md); gl.uniform1f(U.pr, pr); gl.uniform2f(U.dr, dir[0], dir[1]); gl.uniform1f(U.ar, W / H); gl.uniform1f(U.fa, fa); gl.uniform3f(U.fc, col[0], col[1], col[2]); gl.uniform1f(U.sd, (T * 37) % 100);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, G.tB); gl.activeTexture(gl.TEXTURE0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    cx.drawImage(glc, 0, 0);
  } else { cx.fillRect(0, 0, W, H); cx.drawImage(el, 0, 0, W, H); if (fa) { cx.fillStyle = `rgba(${col.map(x => x * 255)},${fa})`; cx.fillRect(0, 0, W, H); } }
  for (const t of P.texts) drawText(t, W, H);
}
function drawText(t, W, H) {
  const lt = T - t.start; if (lt < 0 || lt > t.dur || !t.text) return;
  const an = t.anim || 'fade', a = an === 'nenhuma' ? 1 : clamp(Math.min(lt / .5, (t.dur - lt) / .5), 0, 1);
  const [, w, fam, mul] = TFONT[t.font] || TFONT.elegante; const fs = Math.round(H * .055 * (t.size || 100) / 100 * mul);
  let y = t.pos === 'topo' ? H * .07 : t.pos === 'centro' ? H / 2 : H * .93; if (an === 'subir') y += (1 - a) * H * .03;
  cx.save(); cx.globalAlpha = a; cx.font = `${w}${fs}px ${fam}`; cx.textAlign = 'center'; cx.textBaseline = 'middle';
  cx.shadowColor = 'rgba(0,0,0,.65)'; cx.shadowBlur = fs * .3; cx.fillStyle = t.color || '#f2ebdd';
  const lines = String(t.text).split('\n'); lines.forEach((ln, k) => cx.fillText(ln, W / 2, y + (k - (lines.length - 1) / 2) * fs * 1.15));
  cx.restore();
}

/* ---------- áudio ---------- */
let ac = null, master, monitor, VA = [], musEl = new Map(), recDest = null, voz = new Map();
function ensureAudio() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
  master = ac.createGain(); monitor = ac.createGain(); master.connect(monitor); monitor.connect(ac.destination);
  VA = V.map(v => { const s = ac.createMediaElementSource(v), hp = ac.createBiquadFilter(), pk = ac.createBiquadFilter(), cp = ac.createDynamicsCompressor(), g = ac.createGain();
    hp.type = 'highpass'; hp.frequency.value = 10; pk.type = 'peaking'; pk.frequency.value = 3000; pk.Q.value = 1; pk.gain.value = 0; cp.threshold.value = 0; cp.ratio.value = 1; g.gain.value = 0;
    s.connect(hp); hp.connect(pk); pk.connect(cp); cp.connect(g); g.connect(master); return { hp, pk, cp, g }; });
}
function vozFor(name) {
  if (!files.has(name)) { const alt = /\.mp3$/i.test(name) ? name.replace(/\.mp3$/i, '.m4a') : name.replace(/\.m4a$/i, '.mp3'); if (files.has(alt)) name = alt; }
  const e = files.get(name); if (!e) return null; let o = voz.get(name);
  if (!o || o.url !== e.url) { if (o) o.el.pause(); const el = new Audio(e.url); el.preload = 'auto'; o = { el, url: e.url, g: null }; voz.set(name, o); }
  if (ac && !o.g) { const s = ac.createMediaElementSource(o.el); o.g = ac.createGain(); o.g.gain.value = 0; s.connect(o.g); o.g.connect(master); }
  return o;
}
function musFor(m) {
  let o = musEl.get(m.id); const e = files.get(m.file); if (!e) return null;
  if (!o || o.url !== e.url) { if (o) o.el.pause(); const el = new Audio(e.url); el.preload = 'auto'; o = { el, url: e.url, g: null }; musEl.set(m.id, o); }
  if (ac && !o.g) { const s = ac.createMediaElementSource(o.el); o.g = ac.createGain(); o.g.gain.value = 0; s.connect(o.g); o.g.connect(master); }
  return o;
}
const fade = (lt, len, fi, fo) => Math.min(1, fi > 0 ? lt / fi : 1, fo > 0 ? (len - lt) / fo : 1);
function syncAudio() {
  const c = P.clips[idx];
  if (VA.length) {
    const n = VA[cur], o = VA[1 - cur]; o.g.gain.value = 0;
    if (c && playing && !isImg(c)) { const lt = T - starts[idx], [md, pr, , fa] = transAt(idx, lt);
      n.g.gain.value = c.mute ? 0 : (c.vol / 100) * (1 - fa) * (md ? .3 + .7 * pr : 1);
      n.hp.frequency.value = c.voice ? 90 : 10; n.pk.gain.value = c.voice ? 4 : 0; n.cp.threshold.value = c.voice ? -26 : 0; n.cp.ratio.value = c.voice ? 3 : 1;
    } else n.g.gain.value = 0;
  }
  const want = c && c.la && playing && !isImg(c) ? c.la : null;
  for (const [name, o] of voz) if (!want || want.f !== name) { if (!o.el.paused) o.el.pause(); }
  if (want) { const o = vozFor(want.f); if (o) { const el = V[cur], pos = want.a0 + (el.currentTime - want.s0) / (want.k || 1);
    const dft = pos - o.el.currentTime;
    if (o.el.paused) { o.el.currentTime = Math.max(0, pos); o.el.playbackRate = 1; o.el.play().catch(() => {}); }
    else if (Math.abs(dft) > .25) { o.el.currentTime = Math.max(0, pos); o.el.playbackRate = 1; }
    else o.el.playbackRate = 1 + clamp(dft * .8, -.06, .06);  // corrige aos poucos, sem pulo no som
    if (o.g) { const lt = T - starts[idx], [, , , fa] = transAt(idx, lt); o.g.gain.value = (want.v / 100) * (1 - fa); } } }
  const speech = c && ((c.la && c.la.v > 0) || (!c.mute && c.vol > 0 && isSpeech(c.file)));
  for (const m of P.audio) { const o = musFor(m); if (!o) continue; const len = m.out - m.in, lt = T - m.start, on = playing && lt >= 0 && lt < len;
    if (on) { const want = m.in + lt; if (o.el.paused) { o.el.currentTime = want; o.el.play().catch(() => {}); } else if (Math.abs(o.el.currentTime - want) > .35) o.el.currentTime = want;
      if (o.g) { const tgt = (m.vol / 100) * clamp(fade(lt, len, m.fi, m.fo), 0, 1) * (m.duck && speech ? .25 : 1); o.g.gain.setTargetAtTime(tgt, ac.currentTime, .08); } }
    else if (!o.el.paused) o.el.pause();
  }
}

/* ---------- reprodução ---------- */
function locate(t) { for (let i = 0; i < P.clips.length; i++) if (t < starts[i] + cdur(P.clips[i])) return [i, t - starts[i]]; const n = P.clips.length - 1; return [Math.max(0, n), n >= 0 ? cdur(P.clips[n]) - .04 : 0]; }
const isImg = c => !!c && c.kind === 'i';
let imgAnchor = 0, imgLocal = 0;
async function loadEl(el, c, srcT) {
  const e = files.get(c.file); if (!e) return false;
  if (isImg(c)) return !!(e.img && e.img.complete);
  if (el._u !== e.url) { el.src = e.url; el._u = e.url; el._f = c.file; if (!await once(el, 'loadeddata', 12000)) return false; }
  el.currentTime = clamp(srcT, 0, Math.max(0, (e.dur || 1e9) - .03)); await once(el, 'seeked', 4000); return true;
}
let seekBusy = false, seekWant = null;
async function seek(t) {
  if (!P.clips.length) { dirty = true; return; }
  T = clamp(t, 0, Math.max(0, total - .01)); ui(); if (!drag || !drag.mode) setScroll();
  if (seekBusy) { seekWant = T; return; }
  seekBusy = true; const tok = ++seekTok;
  const [i, l] = locate(T); idx = i; const c = P.clips[i];
  if (G) G.hasB = false;
  if (isImg(c)) imgLocal = l; else await loadEl(V[cur], c, c.in + l * c.speed);
  seekBusy = false; prepIdx = -1; dirty = true; ui();
  if (seekWant != null) { const w = seekWant; seekWant = null; seek(w); }
  return tok;
}
async function play() {
  if (!P.clips.length) return; ensureAudio();
  if (T >= total - .05) T = 0;
  await seek(T); const c = P.clips[idx], el = V[cur];
  if (isImg(c)) { imgAnchor = performance.now() - imgLocal * 1000; playing = true; ui(); return; }
  el.playbackRate = c.speed; el.preservesPitch = true;
  playing = true; try { await el.play(); } catch (e) { playing = false; toast('Toque em play de novo para liberar o som.'); }
  ui();
}
function pause() { stopAt = 0; playing = false; V.forEach(v => v.pause()); for (const o of musEl.values()) o.el.pause(); for (const o of voz.values()) o.el.pause(); syncAudio(); ui(); }
async function prepare(n) { prepIdx = n; const c = P.clips[n]; if (!c || isImg(c)) return; if (!await loadEl(V[1 - cur], c, c.in)) prepIdx = -1; }
async function advance() {
  if (advancing) return; advancing = true;
  const n = idx + 1; V[cur].pause();
  if (n >= P.clips.length) { playing = false; T = total; advancing = false; ui(); syncAudio(); if (exp.on) endExport(); return; }
  const nx = P.clips[n]; if (nx.tr && TR[nx.tr.t] && TR[nx.tr.t][1] > 0) { freezeToB(); G && (G.bFor = nx.id); }
  if (isImg(nx)) { idx = n; prepIdx = -1; imgAnchor = performance.now(); advancing = false; return; }
  if (prepIdx !== n) await loadEl(V[1 - cur], nx, nx.in);
  cur = 1 - cur; idx = n; prepIdx = -1; const el = V[cur]; el.playbackRate = nx.speed;
  if (playing) await el.play().catch(() => {});
  advancing = false;
}
function tick() {
  if (playing && !advancing) { const c = P.clips[idx], el = V[cur];
    if (isImg(c)) { const lc = (performance.now() - imgAnchor) / 1000; T = starts[idx] + Math.max(0, lc);
      if (lc >= cdur(c)) advance(); else if (prepIdx !== idx + 1 && cdur(c) - lc < 3) prepare(idx + 1); }
    else if (c) { T = starts[idx] + Math.max(0, (el.currentTime - c.in) / c.speed);
      if (el.currentTime >= c.out - .03 || el.ended) advance();
      else if (prepIdx !== idx + 1 && (c.out - el.currentTime) / c.speed < 3) prepare(idx + 1); }
    syncAudio(); dirty = true; setScroll(); ui(); if (stopAt && T >= stopAt) { stopAt = 0; pause(); } }
  if (dirty) { dirty = playing; draw(); }
  requestAnimationFrame(tick);
}

/* ---------- linha do tempo ---------- */
const tl = $('tl'), tlIn = $('tlIn');
const pad = () => tl.clientWidth / 2;
function setScroll() { const x = T * pps; if (Math.abs(tl.scrollLeft - x) > .5) tl.scrollLeft = x; }
tl.addEventListener('scroll', () => {
  if (Math.abs(tl.scrollLeft - T * pps) < 2) return;
  if (drag && drag.mode) return;
  if (playing) pause();
  seek(tl.scrollLeft / pps);
}, { passive: true });
function renderTL() {
  const p = pad(); tlIn.style.width = (p * 2 + total * pps) + 'px';
  const step = pps >= 50 ? 2 : pps >= 20 ? 5 : pps >= 8 ? 10 : pps >= 3 ? 30 : 60;
  let r = ''; for (let t = 0; t <= total; t += step) r += `<span class="tk" style="left:${p + t * pps}px">${fmt(t)}</span>`;
  let lastCh = ''; P.clips.forEach((c, i) => { const ch = chapterOf(c.file); if (ch !== lastCh) { lastCh = ch; r += `<span class="cm" style="left:${p + starts[i] * pps}px">${esc(ch)}</span>`; } });
  $('ruler').innerHTML = r;
  const S = (k, o) => sel && sel.k === k && sel.id === o.id ? ' sel' : '';
  $('trV').innerHTML = P.clips.map((c, i) => { const e = files.get(c.file), w = Math.max(4, cdur(c) * pps - 2);
    return `<div class="it vc${w < 60 ? ' nar' : ''}${e ? '' : ' miss'}${S('c', c)}" data-k="c" data-id="${c.id}" data-f="${esc(c.file)}" style="left:${p + starts[i] * pps}px;width:${w}px;${e && e.thumb ? `background-image:url(${e.thumb})` : ''}"><b class="hd l"></b><span>${i + 1}${c.speed !== 1 ? ' · ' + c.speed + 'x' : ''}${c.stab && c.stab.on ? ' · estab.' : ''}</span><b class="hd r"></b></div>`; }).join('');
  $('trT').innerHTML = P.texts.map(t => `<div class="it tx${S('t', t)}" data-k="t" data-id="${t.id}" style="left:${p + t.start * pps}px;width:${Math.max(8, t.dur * pps)}px"><b class="hd l"></b><span>${esc(t.text)}</span><b class="hd r"></b></div>`).join('');
  $('trJ').innerHTML = P.clips.map((c, i) => { if (!i || cdur(c) * pps < 26 || cdur(P.clips[i - 1]) * pps < 26) return ''; const on = c.tr && c.tr.t !== 'corte';
    return `<button class="jn${on ? ' on' : ''}" data-j="${c.id}" style="left:${p + starts[i] * pps - 12}px" aria-label="Transição antes da cena ${i + 1}" title="${on ? esc(TR[c.tr.t] ? TR[c.tr.t][0] : '') : 'Adicionar transição'}"><svg viewBox="0 0 24 24"><path d="M4 6h9v12H4zM11 6h9v12h-9z"/></svg></button>`; }).join('');
  $('trZ').innerHTML = P.clips.map((c, i) => !c.la ? '' : `<div class="it vz${(files.has(c.la.f) || files.has(c.la.f.replace(/\.mp3$/i, '.m4a'))) ? '' : ' miss'}${S('c', c)}" data-k="c" data-id="${c.id}" style="left:${p + starts[i] * pps}px;width:${Math.max(4, cdur(c) * pps - 2)}px"><span>voz${c.la.v !== 100 ? ' ' + c.la.v + '%' : ''}</span></div>`).join('');
  $('trA').innerHTML = P.audio.map(m => `<div class="it au${files.has(m.file) ? '' : ' miss'}${S('a', m)}" data-k="a" data-id="${m.id}" style="left:${p + m.start * pps}px;width:${Math.max(8, (m.out - m.in) * pps)}px"><b class="hd l"></b><span>♪ ${esc(m.file)}</span><b class="hd r"></b></div>`).join('');
  setScroll();
}
function ui() {
  $('tNow').textContent = fmt(T, 1); $('tTot').textContent = fmt(total);
  $('playIco').innerHTML = playing ? '<path d="M7 5h3v14H7zM14 5h3v14h-3z"/>' : '<path d="M7 4v16l13-8z"/>';
  $('bUndo').disabled = !hist.length; $('bRedo').disabled = !redo.length;
  const c = P.clips[idx]; $('chapNow').textContent = c ? chapterOf(c.file) + ' · cena ' + (idx + 1) : '';
}
function zoom(f) { pps = clamp(pps * f, 1, 120); renderTL(); }
$('zIn').onclick = () => zoom(1.5); $('zOut').onclick = () => zoom(1 / 1.5);
tl.addEventListener('wheel', e => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15); } }, { passive: false });
let pinch = null;
tl.addEventListener('touchstart', e => { if (e.touches.length === 2) { const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY); pinch = { d, p: pps }; cancelHold(); } }, { passive: true });
tl.addEventListener('touchmove', e => {
  if (pinch && e.touches.length === 2) { e.preventDefault(); const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY); pps = clamp(pinch.p * d / pinch.d, 1, 120); renderTL(); return; }
  if (drag && drag.mode) e.preventDefault();
}, { passive: false });
tl.addEventListener('touchend', e => { if (e.touches.length < 2) pinch = null; });

/* tocar, segurar e arrastar itens */
let drag = null, holdT = 0;
const findSel = () => !sel ? null : sel.k === 'c' ? P.clips.find(c => c.id === sel.id) : sel.k === 't' ? P.texts.find(t => t.id === sel.id) : P.audio.find(m => m.id === sel.id);
const objOf = (k, i) => (k === 'c' ? P.clips : k === 't' ? P.texts : P.audio).find(o => o.id === i);
function cancelHold() { clearTimeout(holdT); }
tl.addEventListener('pointerdown', e => {
  const it = e.target.closest('.it'); if (!it || pinch) return;
  const k = it.dataset.k, o = objOf(k, it.dataset.id); if (!o) return;
  const h = e.target.classList.contains('hd') ? (e.target.classList.contains('l') ? 'l' : 'r') : null;
  drag = { k, o, x0: e.clientX, y0: e.clientY, orig: JSON.parse(JSON.stringify(o)), h, mode: null, el: it, pid: e.pointerId, mouse: e.pointerType === 'mouse', isSel: sel && sel.id === o.id };
  if (h) { start('trim'); return; }
  holdT = setTimeout(() => { if (drag && !drag.mode) start('lift'); }, 380);
});
function start(mode) {
  const d = drag; if (!d) return; d.mode = mode; cancelHold(); snap(); pause();
  try { d.el.setPointerCapture(d.pid); } catch (_) {}
  if (mode === 'lift') { if (!(sel && sel.id === d.o.id)) { sel = { k: d.k, id: d.o.id }; renderTL(); d.el = tl.querySelector(`.it[data-id="${d.o.id}"]`); } d.el && d.el.classList.add('lift'); navigator.vibrate?.(15); }
}
addEventListener('pointermove', e => {
  const d = drag; if (!d) return;
  const dx = e.clientX - d.x0, dy = e.clientY - d.y0;
  if (!d.mode) { if (Math.hypot(dx, dy) > 8) { if (d.mouse && d.isSel) start('lift'); else { cancelHold(); drag = null; } } return; }
  const dt = dx / pps, o = d.o, g = d.orig;
  if (d.mode === 'trim') {
    if (d.k === 'c') { const dur = o.kind === 'i' ? 600 : (files.get(o.file) || {}).dur || g.out;
      if (d.h === 'l') o.in = clamp(g.in + dt * g.speed, 0, g.out - .1); else o.out = clamp(g.out + dt * g.speed, g.in + .1, dur); layout(); }
    else if (d.k === 't') { if (d.h === 'l') { const ns = clamp(g.start + dt, 0, g.start + g.dur - .3); o.dur = g.dur + (g.start - ns); o.start = ns; } else o.dur = Math.max(.3, g.dur + dt); }
    else { const dur = (files.get(o.file) || {}).dur || 1e9; if (d.h === 'l') { const ni = clamp(g.in + dt, 0, g.out - .3); o.start = Math.max(0, g.start + (ni - g.in)); o.in = ni; } else o.out = clamp(g.out + dt, g.in + .3, dur); }
    renderTL(); return;
  }
  // lift
  if (d.k !== 'c') { o.start = Math.max(0, +(g.start + dt).toFixed(2)); renderTL(); return; }
  if (d.el) d.el.style.transform = `translate(${dx}px,-6px)`;
  const r = tl.getBoundingClientRect(); if (e.clientX < r.left + 40) tl.scrollLeft -= 8; else if (e.clientX > r.right - 40) tl.scrollLeft += 8;
  const x = (e.clientX - r.left + tl.scrollLeft - pad()) / pps; let to = P.clips.length;
  for (let k = 0; k < P.clips.length; k++) if (x < starts[k] + cdur(P.clips[k]) / 2) { to = k; break; }
  d.to = to; const ins = $('ins'); ins.style.display = 'block'; ins.style.left = (pad() + (to < P.clips.length ? starts[to] : total) * pps - 1) + 'px';
});
addEventListener('pointerup', e => {
  const d = drag; cancelHold(); if (!d) return; drag = null; $('ins').style.display = 'none';
  if (!d.mode) { select(d.k, d.o.id); return; }  // toque simples
  if (d.mode === 'lift' && d.k === 'c' && d.to != null) { const i = P.clips.indexOf(d.o); P.clips.splice(i, 1); P.clips.splice(d.to > i ? d.to - 1 : d.to, 0, d.o); }
  commit(); refreshSheet();
  if (d.k === 'c') { const i = P.clips.indexOf(d.o); seek(starts[i] + (d.mode === 'trim' && d.h === 'r' ? cdur(d.o) - .05 : 0)); }
});
addEventListener('pointercancel', () => { if (drag && drag.mode) { commit(); } drag = null; cancelHold(); $('ins').style.display = 'none'; });
tl.addEventListener('click', e => { const j = e.target.closest('.jn'); if (j) { pause(); select('c', j.dataset.j); openPanel('transicao'); return; }
  if (!e.target.closest('.it') && sel) { sel = null; renderTL(); toolbar(); closeSheet(); } });

/* ---------- seleção, ferramentas e painéis ---------- */
function select(k, i) {
  sel = { k, id: i }; renderTL(); toolbar();
  if (k === 'c') { const n = P.clips.findIndex(c => c.id === i); if (n >= 0 && !(T >= starts[n] && T < starts[n] + cdur(P.clips[n]))) seek(starts[n] + .01); }
  if (isDesk()) openPanel(k === 'c' ? 'ajustar' : k === 't' ? 'texto' : 'som');
}
const IC = {
  cut: '<path d="M6 3v18M18 3 8.5 13.5M18 21l-9.5-10.5"/><circle cx="6" cy="6" r="0"/>', speed: '<path d="M12 21a9 9 0 1 1 9-9"/><path d="m12 12 5-4"/>',
  vol: '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 9a4 4 0 0 1 0 6"/>', adj: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
  filt: '<circle cx="9" cy="10" r="5"/><circle cx="15" cy="10" r="5"/><circle cx="12" cy="15" r="5"/>', stab: '<rect x="4" y="6" width="16" height="12" rx="2"/><path d="M12 9v6M9 12h6"/>',
  crop: '<path d="M6 2v16h16M2 6h16v16"/>', trans: '<path d="M4 5h7v14H4zM13 5h7v14h-7z"/>', dup: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M4 16V4h12"/>',
  left: '<path d="m15 18-6-6 6-6"/>', right: '<path d="m9 18 6-6-6-6"/>', del: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  back: '<path d="m15 18-6-6 6-6"/>', text: '<path d="M5 6V4h14v2M12 4v16M9 20h6"/>', music: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>', chap: '<path d="M4 6h16M4 12h16M4 18h10"/>', ai: '<path d="M12 3l2.2 5.8L20 11l-5.8 2.2L12 19l-2.2-5.8L4 11l5.8-2.2z"/>',
  plus: '<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>', freeze: '<path d="M12 2v20M4.9 7l14.2 10M4.9 17 19.1 7"/>',
  proj: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>', mute: '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="m17 9 4 6M21 9l-4 6"/>',
};
const tb = (a, label, ic, cls = '') => `<button class="tool ${cls}" data-a="${a}"><svg viewBox="0 0 24 24">${IC[ic]}</svg>${label}</button>`;
function toolbar() {
  let h;
  if (!sel) h = tb('adicionar', 'Adicionar', 'plus') + tb('editar', 'Editar', 'edit') + tb('dividir', 'Dividir', 'cut') + tb('audio', 'Áudio', 'music') + tb('addtexto', 'Texto', 'text') + tb('filtrosTodos', 'Filtros', 'filt') + tb('ajustarTodos', 'Ajustar', 'adj') + tb('capitulos', 'Capítulos', 'chap') + tb('claude', 'Claude', 'ai') + tb('projeto', 'Projeto', 'proj');
  else if (sel.k === 'c') h = tb('voltar', 'Voltar', 'back', 'back') + tb('dividir', 'Dividir', 'cut') + tb('velocidade', 'Velocidade', 'speed') + tb('som', 'Volume', 'vol') + tb('ajustar', 'Ajustar', 'adj') + tb('filtros', 'Filtros', 'filt') + tb('estabilizar', 'Estabilizar', 'stab') + tb('enquadrar', 'Enquadrar', 'crop') + tb('transicao', 'Transição', 'trans') + tb('congelar', 'Congelar', 'freeze') + tb('duplicar', 'Duplicar', 'dup') + tb('esq', 'Mover', 'left') + tb('dir', 'Mover', 'right') + tb('claude', 'Claude', 'ai') + tb('apagar', 'Apagar', 'del', 'danger');
  else if (sel.k === 't') h = tb('voltar', 'Voltar', 'back', 'back') + tb('texto', 'Editar', 'text') + tb('duplicar', 'Duplicar', 'dup') + tb('apagar', 'Apagar', 'del', 'danger');
  else h = tb('voltar', 'Voltar', 'back', 'back') + tb('som', 'Volume', 'vol') + tb('dividirA', 'Dividir', 'cut') + tb('audio', 'Músicas', 'music') + tb('apagar', 'Apagar', 'del', 'danger');
  $('tools').innerHTML = h;
}
$('tools').addEventListener('click', e => { const b = e.target.closest('.tool'); if (b) act(b.dataset.a); });
function act(a) {
  const o = findSel();
  switch (a) {
    case 'voltar': sel = null; renderTL(); toolbar(); closeSheet(); break;
    case 'editar': { if (!P.clips.length) return; const [i] = locate(T); select('c', P.clips[i].id); if (!isDesk()) openPanel('ajustar'); break; }
    case 'dividir': split(); break;
    case 'dividirA': splitAudio(); break;
    case 'congelar': freezeFrame(); break;
    case 'duplicar': dup(); break;
    case 'apagar': del(); break;
    case 'esq': move(-1); break; case 'dir': move(1); break;
    case 'addtexto': { snap(); const t = { id: id('t'), start: +T.toFixed(2), dur: 4, text: 'Jhow & Maria', font: 'elegante', size: 100, pos: 'centro', color: '#f2ebdd', anim: 'fade' }; P.texts.push(t); sel = { k: 't', id: t.id }; commit(); toolbar(); openPanel('texto'); break; }
    default: openPanel(a);
  }
}

/* painéis */
let panel = null;
function openPanel(name) { panel = name; refreshSheet(); $('sheet').classList.add('on'); if (!isDesk()) $('scrim').classList.add('on'); }
function closeSheet() { panel = null; $('sheet').classList.remove('on'); $('scrim').classList.remove('on'); if (isDesk()) refreshSheet(); }
$('shX').onclick = closeSheet; $('scrim').onclick = closeSheet;
const sl = (k, label, min, max, step, v, unit = '') => `<div class="sl"><label for="s_${k}">${label}</label><input type="range" id="s_${k}" data-k="${k}" min="${min}" max="${max}" step="${step}" value="${v}"><output id="o_${k}">${(+v).toFixed(step < 1 ? (step < .1 ? 2 : 1) : 0)}${unit}</output></div>`;
const chips = (name, opts, curV) => `<div class="chips">${opts.map(([v, l]) => `<button class="chip${String(v) === String(curV) ? ' on' : ''}" data-c="${name}" data-v="${v}">${l}</button>`).join('')}</div>`;
function refreshSheet() {
  const o = findSel(), B = $('shB'); let t = '', h = '';
  const need = (k) => { if (!o || sel.k !== k) { t = 'Editar'; h = '<p class="note">Toque numa cena da linha do tempo (ou em Editar) para mexer nela.</p>'; return false; } return true; };
  switch (panel) {
    case 'ajustar': if (!need('c')) break; t = 'Ajustar';
      h = ADJ.map(([k, l, a, b]) => sl(k, l, a, b, 1, o.adj[k] || 0)).join('') + `<div class="btns"><button data-b="zeraAdj">Zerar</button><button data-b="adjTodas">Usar em todas as cenas</button><button data-b="adjCap">Usar no capítulo</button></div><p class="note">Os ajustes somam com o filtro escolhido.</p>`; break;
    case 'ajustarTodos': t = 'Ajustar o filme todo';
      h = `<p class="note">Mexe em todas as cenas de uma vez (soma ao que cada uma já tem).</p>` + ADJ.map(([k, l, a, b]) => sl('g_' + k, l, a, b, 1, 0)).join('') + `<div class="btns"><button class="pri" data-b="aplicaGlobal">Aplicar em todas</button></div>`; break;
    case 'filtros': case 'filtrosTodos': { const all = panel === 'filtrosTodos' || !o || sel.k !== 'c'; const cf = all ? (P.clips[idx] || { flt: { n: 'nenhum', a: 100 } }).flt : o.flt;
      t = all ? 'Filtros do filme' : 'Filtro da cena';
      h = `<div class="grid">${Object.entries(FILT).map(([k, [l]]) => `<button class="fl${cf.n === k ? ' on' : ''}" data-flt="${k}"><canvas width="160" height="90" data-prev="${k}"></canvas>${l}</button>`).join('')}</div>` + sl('fa', 'Intensidade', 0, 100, 1, cf.a, '%') +
        `<div class="btns">${all ? '<p class="note">Aqui o filtro vai para todas as cenas.</p>' : '<button data-b="fltTodas">Usar em todas as cenas</button><button data-b="fltCap">Usar no capítulo</button>'}</div>`; break; }
    case 'velocidade': if (!need('c')) break; t = 'Velocidade';
      h = chips('speed', [[.25, '0,25x'], [.5, '0,5x'], [.75, '0,75x'], [1, '1x'], [1.25, '1,25x'], [1.5, '1,5x'], [2, '2x']], o.speed) + sl('speed', 'Velocidade', .25, 2, .05, o.speed, 'x') + `<p class="note">Abaixo de 1x fica em câmera lenta. Duração na tela: <b id="vdur">${cdur(o).toFixed(1)} s</b>.</p>`; break;
    case 'som': if (!o) { t = 'Volume'; h = '<p class="note">Selecione uma cena ou música.</p>'; break; }
      if (sel.k === 'c') { t = 'Som da cena'; h = (o.la ? sl('lav', 'Voz da cerimônia', 0, 200, 1, o.la.v, '%') + `<p class="note">A voz fica presa a esta cena: se você cortar, dividir ou mudar a cena de lugar, ela vai junto e continua no tempo certo.</p>` : '') + sl('vol', o.la ? 'Som original' : 'Volume', 0, 200, 1, o.vol, '%') + `<label class="ck"><input type="checkbox" data-ck="mute" ${o.mute ? 'checked' : ''}> Sem som nesta cena</label><label class="ck"><input type="checkbox" data-ck="voice" ${o.voice ? 'checked' : ''}> Voz mais clara (tira o grave e destaca a fala)</label><div class="btns"><button data-b="volTodas">Usar este volume em todas</button></div>`; }
      else if (sel.k === 'a') { t = 'Música'; h = `<p class="note">${esc(o.file)}</p>` + sl('vol', 'Volume', 0, 150, 1, o.vol, '%') + sl('start', 'Começa em', 0, Math.max(10, total), .1, o.start, 's') + sl('fi', 'Fade entrada', 0, 8, .1, o.fi, 's') + sl('fo', 'Fade saída', 0, 8, .1, o.fo, 's') +
        `<label class="ck"><input type="checkbox" data-ck="duck" ${o.duck ? 'checked' : ''}> Abaixar nas falas (cerimônia e votos)</label><div class="btns"><button data-b="mHere">Começar no cursor</button><button data-b="mEnd">Ir até o fim do filme</button></div>`; }
      else h = '<p class="note">Texto não tem som.</p>'; break;
    case 'estabilizar': if (!need('c')) break; t = 'Estabilizar';
      if (isImg(o)) { h = '<p class="note">Esta cena é uma imagem parada: não precisa estabilizar.</p>'; break; }
      h = `<p class="note">Analisa o movimento da cena e segura a imagem, com um leve zoom para esconder as bordas. Leva alguns segundos por cena.</p><div class="btns"><button class="pri" data-b="stab">${o.stab && o.stab.x ? 'Analisar de novo' : 'Estabilizar esta cena'}</button>${o.stab && o.stab.x ? `<button data-b="stabOff">${o.stab.on ? 'Desligar' : 'Ligar'}</button>` : ''}</div>` +
        (o.stab && o.stab.x ? sl('stz', 'Zoom extra', 100, 125, 1, Math.round((o.stab.z || 1.08) * 100), '%') : '') + `<div class="prog" id="stProg" style="display:none"><i></i></div><p class="note" id="stTxt"></p>`; break;
    case 'enquadrar': if (!need('c')) break; t = 'Enquadrar';
      h = sl('zoom', 'Zoom', 100, 200, 1, o.zoom, '%') + sl('px', 'Horizontal', -100, 100, 1, o.px) + sl('py', 'Vertical', -100, 100, 1, o.py) + `<div class="btns"><button data-b="zeraEnq">Centralizar</button></div><p class="note">Dê zoom primeiro; depois mova para os lados ou para cima e baixo.</p>`; break;
    case 'transicao': if (!need('c')) break; t = 'Transição de entrada';
      { const n = P.clips.indexOf(o); t = n ? `Transição · cena ${n} → ${n + 1}` : 'Transição de abertura';
      h = (n ? '' : '<p class="note">Esta é a primeira cena: só o fade preto faz efeito aqui.</p>') + `<div class="grid tg">${TRANS.map(([k, l]) => `<button class="fl tgi${o.tr.t === k ? ' on' : ''}" data-c="tr" data-v="${k}"><i class="tgv tv-${k}"></i>${l}</button>`).join('')}</div>` +
        sl('trd', 'Duração', .2, 2, .1, o.tr.d, 's') + `<div class="btns"><button class="pri" data-b="trVer">Ver a transição</button><button data-b="trTodas">Usar em todas as cenas</button></div>` + sl('fo', 'Escurecer no fim', 0, 3, .1, o.fo, 's'); } break;
    case 'texto': if (!o || sel.k !== 't') { t = 'Texto'; h = '<p class="note">Toque em Texto na barra para criar um.</p>'; break; } t = 'Texto';
      h = `<textarea id="txIn" rows="2" data-tx="text">${esc(o.text)}</textarea>` + chips('font', Object.entries(TFONT).map(([k, v]) => [k, v[0]]), o.font) + chips('pos', [['topo', 'Em cima'], ['centro', 'No meio'], ['baixo', 'Embaixo']], o.pos) +
        chips('anim', [['fade', 'Aparecer'], ['subir', 'Subir'], ['nenhuma', 'Sem animação']], o.anim) + chips('color', [['#f2ebdd', 'Marfim'], ['#ffffff', 'Branco'], ['#d6b46a', 'Dourado'], ['#111111', 'Preto']], o.color) +
        sl('size', 'Tamanho', 50, 250, 1, o.size, '%') + sl('dur', 'Duração', .5, 20, .1, o.dur, 's') + `<div class="btns"><button data-b="tHere">Começar no cursor</button></div>`; break;
    case 'adicionar': t = 'Adicionar';
      h = `<div class="list">
        <button data-b="addV"><span><b>Vídeo ou foto</b><br><small class="note">Entra logo depois da cena onde está o cursor.</small></span><span>＋</span></button>
        <button data-b="addMus"><span><b>Música ou áudio</b><br><small class="note">Começa onde está o cursor.</small></span><span>＋</span></button>
        <button data-b="congela"><span><b>Congelar quadro</b><br><small class="note">Para a imagem atual por 2 segundos.</small></span><span>＋</span></button>
        <button data-b="addTexto"><span><b>Texto</b><br><small class="note">Título ou legenda por cima do vídeo.</small></span><span>＋</span></button></div>
        <p class="note">O que você adiciona fica guardado neste aparelho. No outro aparelho, adicione de novo ou use Projeto › Escolher arquivos.</p>`; break;
    case 'audio': t = 'Áudio';
      h = `<div class="btns"><button class="pri" data-b="addMus">Adicionar música</button></div><div class="list">${P.audio.map(m => `<button data-selA="${m.id}"><span>♪ ${esc(m.file)}</span><span>${fmt(m.start)} · ${m.vol}%</span></button>`).join('') || '<p class="note">Nenhuma música ainda. Ela entra onde o cursor estiver.</p>'}</div><p class="note">Dica: deixe "Abaixar nas falas" ligado para a música não cobrir os votos.</p>`; break;
    case 'capitulos': t = 'Capítulos';
      h = `<div class="list">${CH.map(([, n]) => { const i = P.clips.findIndex(c => chapterOf(c.file) === n); return i < 0 ? '' : `<button data-go="${starts[i]}"><span>${n}</span><span>${fmt(starts[i])}</span></button>`; }).join('')}</div>`; break;
    case 'claude': t = 'Pedir ao Claude'; h = claudeHTML(); break;
    case 'projeto': t = 'Projeto';
      h = `<div class="btns"><button class="pri" data-b="openDir">Abrir pasta de clipes</button><button data-b="openFiles">Escolher arquivos</button></div>
        <div class="btns"><button data-b="saveProj">Salvar projeto</button><button data-b="openProj">Abrir projeto</button></div>
        ${[...files.values()].some(f => f.web) ? '<p class="note">O filme já abre sozinho neste site, em qualidade HD (720p). Para exportar em Full HD no computador, abra a pasta com os clipes originais: o editor troca pelos arquivos de melhor qualidade, sem mudar a edição.</p>' : ''}
        <p class="note">A edição fica guardada sozinha neste aparelho. Para continuar em outro (celular ↔ computador), salve o projeto, abra-o lá e abra a pasta de clipes daquele aparelho: os nomes dos arquivos são os mesmos.</p>
        <p class="note">${P.clips.length} cenas · ${fmt(total)} · ${P.texts.length} textos · ${P.audio.length} músicas · ${P.clips.filter(c => !files.has(c.file)).length} cenas sem arquivo aberto</p>
        ${MONT ? `<div class="btns"><button data-b="mont">${montArm ? 'Toque de novo: troca a edição atual' : 'Carregar a montagem do filme (com as vozes)'}</button></div>` : ''}
        <div class="btns"><button data-b="reset">${resetArm ? 'Toque de novo para confirmar' : 'Recomeçar do zero'}</button></div>
        <p class="note">Atalhos no computador: Espaço play/pausa · S dividir · Delete apagar · Ctrl+Z/Ctrl+Y · ← → 1 s (Shift: 1 quadro) · Ctrl+roda do mouse: zoom.</p>`; break;
    case 'exportar': t = 'Exportar'; h = exportHTML(); break;
    default: t = 'Editar'; h = '<p class="note">Toque numa cena, texto ou música na linha do tempo para editar. Arraste a linha do tempo para andar pelo filme; segure uma cena para mudá-la de lugar.</p>';
  }
  $('shT').textContent = t; B.innerHTML = h;
  B.querySelectorAll('canvas[data-prev]').forEach(previewFilter);
}
let resetArm = false, montArm = false;
/* mudanças pelos controles */
let editing = false;
$('shB').addEventListener('input', e => {
  const el = e.target, o = findSel(); if (!editing) { snap(); editing = true; }
  const k = el.dataset.k;
  if (k) { const v = +el.value; const out = $('o_' + k); if (out) out.textContent = v.toFixed(+el.step < 1 ? (+el.step < .1 ? 2 : 1) : 0) + (out.textContent.match(/[a-z%]+$/) || [''])[0];
    if (k.startsWith('g_')) return;
    if (k === 'fa') { const tgt = panel === 'filtrosTodos' || !o || sel.k !== 'c' ? P.clips : [o]; tgt.forEach(c => c.flt.a = v); }
    else if (!o) return;
    else if (panel === 'ajustar') o.adj[k] = v;
    else if (k === 'trd') o.tr.d = v;
    else if (k === 'stz') o.stab.z = v / 100;
    else if (k === 'lav') o.la.v = v;
    else o[k] = v;
    if (k === 'speed' && sel.k === 'c') { if (P.clips[idx] === o) V[cur].playbackRate = v; const vd = $('vdur'); if (vd) vd.textContent = cdur(o).toFixed(1) + ' s'; }
    layout(); dirty = true; renderSoon(); persistSoon(); return; }
  if (el.dataset.tx && o) { o.text = el.value; dirty = true; renderSoon(); persistSoon(); }
});
$('shB').addEventListener('change', e => { editing = false; if (e.target.dataset.ck) { const o = findSel(); if (!o) return; snap(); o[e.target.dataset.ck] = e.target.checked; } commit(); });
let rsf = 0; const renderSoon = () => { cancelAnimationFrame(rsf); rsf = requestAnimationFrame(() => { renderTL(); ui(); }); };
$('shB').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const o = findSel();
  if (b.dataset.c === 'res') return;
  if (b.dataset.c) { if (!o && b.dataset.c !== 'speed') return; snap(); const v = b.dataset.v, k = b.dataset.c;
    if (k === 'speed') { o.speed = +v; if (P.clips[idx] === o) V[cur].playbackRate = +v; } else if (k === 'tr') o.tr.t = v; else o[k] = v;
    commit(); refreshSheet(); if (k === 'tr' && v !== 'corte') previewTrans(o); return; }
  if (b.dataset.flt) { snap(); const n = b.dataset.flt; const tgt = panel === 'filtrosTodos' || !o || sel.k !== 'c' ? P.clips : [o]; tgt.forEach(c => c.flt.n = n); commit(); refreshSheet(); return; }
  if (b.dataset.go != null) { pause(); seek(+b.dataset.go + .01); if (!isDesk()) closeSheet(); return; }
  if (b.dataset.sela) { select('a', b.dataset.sela); openPanel('som'); return; }
  const chapOf = c => chapterOf(c.file), same = c => chapOf(c) === chapOf(o);
  switch (b.dataset.b) {
    case 'zeraAdj': snap(); o.adj = {}; commit(); refreshSheet(); break;
    case 'adjTodas': snap(); P.clips.forEach(c => c.adj = { ...o.adj }); commit(); toast('Ajustes usados em todas as cenas.'); break;
    case 'adjCap': snap(); P.clips.filter(same).forEach(c => c.adj = { ...o.adj }); commit(); toast('Ajustes usados no capítulo ' + chapOf(o) + '.'); break;
    case 'aplicaGlobal': { snap(); const d = {}; ADJ.forEach(([k]) => { const v = +$('s_g_' + k).value; if (v) d[k] = v; });
      P.clips.forEach(c => { for (const k in d) c.adj[k] = clamp((c.adj[k] || 0) + d[k], -100, 100); }); commit(); refreshSheet(); toast('Aplicado no filme todo.'); break; }
    case 'fltTodas': snap(); P.clips.forEach(c => c.flt = { ...o.flt }); commit(); toast('Filtro em todas as cenas.'); break;
    case 'fltCap': snap(); P.clips.filter(same).forEach(c => c.flt = { ...o.flt }); commit(); toast('Filtro no capítulo ' + chapOf(o) + '.'); break;
    case 'volTodas': snap(); P.clips.forEach(c => c.vol = o.vol); commit(); break;
    case 'trVer': previewTrans(o); break;
    case 'trTodas': snap(); P.clips.forEach((c, i) => { if (i) c.tr = { ...o.tr }; }); commit(); toast('Transição em todas as cenas.'); break;
    case 'zeraEnq': snap(); Object.assign(o, { zoom: 100, px: 0, py: 0 }); commit(); refreshSheet(); break;
    case 'stab': stabilize(o); break;
    case 'stabOff': snap(); o.stab.on = !o.stab.on; commit(); refreshSheet(); break;
    case 'mHere': snap(); o.start = +T.toFixed(2); commit(); refreshSheet(); break;
    case 'mEnd': { snap(); const dd = (files.get(o.file) || {}).dur || o.out; o.out = clamp(o.in + (total - o.start), o.in + .5, dd); commit(); refreshSheet(); break; }
    case 'tHere': snap(); o.start = +T.toFixed(2); commit(); break;
    case 'addMus': $('inMus').click(); break;
    case 'addV': $('inAdd').click(); break;
    case 'congela': closeSheet(); freezeFrame(); break;
    case 'addTexto': act('addtexto'); break;
    case 'openDir': (mob ? $('inFiles') : $('inDir')).click(); break; case 'openFiles': $('inFiles').click(); break;
    case 'saveProj': saveFile('projeto Jhow e Maria.json', new Blob([JSON.stringify(P)], { type: 'application/json' })).then(ok => ok && toast('Projeto salvo.')); break;
    case 'openProj': $('inProj').click(); break;
    case 'reset': if (!resetArm) { resetArm = true; refreshSheet(); setTimeout(() => { resetArm = false; }, 4000); break; }
      resetArm = false; snap(); P = { v: 2, clips: [...files.entries()].filter(([, e]) => e.kind === 'v').sort((a, b) => a[0].localeCompare(b[0], 'pt', { numeric: true })).map(([n, e]) => newClip(n, e.dur)), audio: [], texts: [] }; sel = null; after(); toolbar(); break;
    case 'mont': { if (!montArm) { montArm = true; refreshSheet(); setTimeout(() => { montArm = false; }, 4000); break; }
      montArm = false; const m = fromMontage(); if (!m) { toast('Abra primeiro a pasta de clipes da versão cinematográfica.'); break; }
      snap(); P = { v: 2, clips: m, audio: P.audio, texts: P.texts }; sel = null; after(); toolbar(); toast('Montagem carregada.' + (files.has('000 vozes da cerimonia.mp3') || files.has('000 vozes da cerimonia.m4a') ? '' : ' Falta abrir o arquivo 000 vozes da cerimonia.mp3.')); break; }
    case 'ask': askClaude(); break; case 'stopAsk': askCtl?.abort(); break;
    case 'undoAsk': undo(); break;
    case 'expGo': startExport(); break; case 'expStop': exp.cancel = true; pause(); endExport(); break;
    case 'expSave': if (exp.blob) saveFile(exp.name, exp.blob).then(ok => ok && toast('Filme salvo.')); break;
    case 'senha': try { localStorage.setItem('jm-senha', $('pwIn').value); } catch (_) {} toast('Senha guardada.'); break;
  }
});
let stopAt = 0;
async function previewTrans(c) { const i = P.clips.indexOf(c); if (i < 0) return; pause(); await seek(Math.max(0, starts[i] - 1.2)); stopAt = starts[i] + (c.tr ? c.tr.d : .6) + .9; play(); }
function previewFilter(c) {
  const k = c.dataset.prev, x = c.getContext('2d'), el = V[cur], src = P.clips[idx];
  x.fillStyle = '#222'; x.fillRect(0, 0, 160, 90);
  if (!src || el.readyState < 2) return;
  const f = FILT[k][1], fl = [];
  if (f.exp) fl.push(`brightness(${Math.pow(2, f.exp / 100)})`); if (f.con) fl.push(`contrast(${1 + f.con / 100 * .8})`); if (f.sat) fl.push(`saturate(${1 + f.sat / 100})`); if (f.temp) fl.push(`sepia(${Math.max(0, f.temp) / 100 * .6})`);
  x.filter = fl.join(' ') || 'none'; x.drawImage(el, 0, 0, 160, 90); x.filter = 'none';
  if (f.temp < 0) { x.fillStyle = `rgba(60,140,255,${-f.temp / 300})`; x.fillRect(0, 0, 160, 90); }
}

/* ---------- ações de edição ---------- */
function split() {
  if (!P.clips.length) return; const [i, l] = locate(T), c = P.clips[i];
  if (l < .1 || l > cdur(c) - .1) { toast('Coloque o cursor no meio de uma cena para dividir.'); return; }
  snap(); const s = c.in + l * c.speed, n = JSON.parse(JSON.stringify(c)); n.id = id('c'); n.in = s; n.tr = { t: 'corte', d: .6 }; c.out = s; c.fo = 0;
  P.clips.splice(i + 1, 0, n); sel = { k: 'c', id: n.id }; commit(); toolbar(); refreshSheet(); toast('Cena dividida.');
}
function splitAudio() { const m = findSel(); if (!m || sel.k !== 'a') return; const lt = T - m.start; if (lt < .3 || lt > m.out - m.in - .3) { toast('Coloque o cursor sobre a música.'); return; }
  snap(); const n = { ...m, id: id('a'), start: +T.toFixed(2), in: m.in + lt, fi: .3 }; m.out = m.in + lt; m.fo = .3; P.audio.push(n); sel = { k: 'a', id: n.id }; commit(); }
function dup() { const o = findSel(); if (!o) return; snap(); const n = JSON.parse(JSON.stringify(o)); n.id = id(sel.k);
  if (sel.k === 'c') P.clips.splice(P.clips.indexOf(o) + 1, 0, n); else if (sel.k === 't') { n.start = o.start + o.dur; P.texts.push(n); } else { n.start = o.start + (o.out - o.in); P.audio.push(n); }
  sel = { k: sel.k, id: n.id }; commit(); }
function del() {
  const o = findSel(); if (!o) return; snap(); pause();
  if (sel.k === 'c') { const i = P.clips.indexOf(o); P.clips.splice(i, 1); const nx = P.clips[Math.min(i, P.clips.length - 1)]; sel = nx ? { k: 'c', id: nx.id } : null; }
  else if (sel.k === 't') { P.texts = P.texts.filter(t => t !== o); sel = null; }
  else { P.audio = P.audio.filter(m => m !== o); const me = musEl.get(o.id); if (me) me.el.pause(); sel = null; }
  commit(); toolbar(); refreshSheet(); seek(Math.min(T, total)); toast('Apagado. Use desfazer se precisar.');
}
function move(dir) { const o = findSel(); if (!o || sel.k !== 'c') return; const i = P.clips.indexOf(o), j = i + dir; if (j < 0 || j >= P.clips.length) return; snap(); P.clips.splice(i, 1); P.clips.splice(j, 0, o); commit(); seek(starts[j] + .01); }

/* ---------- estabilizar ---------- */
async function stabilize(c) {
  const e = files.get(c.file); if (!e) { toast('Abra o arquivo desta cena primeiro.'); return; }
  const prog = $('stProg'), txt = $('stTxt'); if (prog) prog.style.display = 'block';
  const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.src = e.url; v.style.cssText = 'position:fixed;width:2px;height:2px;opacity:0;left:0;top:0'; document.body.appendChild(v);
  await once(v, 'loadeddata', 8000);
  const W = 192, H = 108, cn = document.createElement('canvas'); cn.width = W; cn.height = H; const x = cn.getContext('2d', { willReadFrequently: true });
  const FPS = 15, t0 = c.in, t1 = c.out, n = Math.max(2, Math.ceil((t1 - t0) * FPS));
  const gray = () => { x.drawImage(v, 0, 0, W, H); const d = x.getImageData(0, 0, W, H).data, g = new Float32Array(W * H); for (let i = 0; i < W * H; i++) g[i] = d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11; return g; };
  const R = 8, sad = (a, b, dx, dy) => { let s = 0; for (let y = 16; y < H - 16; y += 2) for (let xx = 20; xx < W - 20; xx += 2) s += Math.abs(b[(y + dy) * W + xx + dx] - a[y * W + xx]); return s; };
  let prev = null, px = 0, py = 0; const rx = [], ry = [];
  for (let k = 0; k < n; k++) {
    v.currentTime = Math.min(t1 - .01, t0 + k / FPS); await once(v, 'seeked', 4000);
    const g = gray();
    if (prev) { let best = 1e18, bx = 0, by = 0; const cost = {};
      for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) { const s = sad(prev, g, dx, dy); cost[dx + ',' + dy] = s; if (s < best) { best = s; bx = dx; by = dy; } }
      const sub = (a, b0, c0) => { const den = a - 2 * b0 + c0; return den > 0 ? clamp((a - c0) / (2 * den), -.5, .5) : 0; };
      const fx = Math.abs(bx) < R ? sub(cost[(bx - 1) + ',' + by], best, cost[(bx + 1) + ',' + by]) : 0, fy = Math.abs(by) < R ? sub(cost[bx + ',' + (by - 1)], best, cost[bx + ',' + (by + 1)]) : 0;
      px += bx + fx; py += by + fy; }
    rx.push(px); ry.push(py); prev = g;
    if (k % 5 === 0) { const p = $('stProg'); if (p) p.firstChild.style.width = (k / n * 100) + '%'; const tt = $('stTxt'); if (tt) tt.textContent = `Analisando… ${Math.round(k / n * 100)}%`; await new Promise(r => setTimeout(r, 0)); }
  }
  v.remove();
  const smooth = a => { const r = Math.round(FPS * .8), o = []; for (let i = 0; i < a.length; i++) { let s = 0, w = 0; for (let j = -r; j <= r; j++) { const q = clamp(i + j, 0, a.length - 1), ww = 1 - Math.abs(j) / (r + 1); s += a[q] * ww; w += ww; } o.push(s / w); } return o; };
  const sx = smooth(rx), sy = smooth(ry), cx2 = rx.map((p, i) => +((p - sx[i]) / W).toFixed(4)), cy2 = ry.map((p, i) => +((p - sy[i]) / H).toFixed(4));
  const mx = Math.max(...cx2.map(Math.abs), ...cy2.map(Math.abs));
  snap(); c.stab = { on: true, t0, fps: FPS, x: cx2, y: cy2, z: +clamp(1 + mx * 2.2 + .02, 1.04, 1.25).toFixed(2) };
  commit(); refreshSheet(); seek(T); toast('Cena estabilizada.');
}

/* ---------- Claude ---------- */
let sampleFn = null, askCtl = null; const chatLog = [];
Promise.resolve(window.claude?.use?.('sample')).then(s => { sampleFn = s || null; }).catch(() => {});
function claudeHTML() {
  const local = !window.claude;
  return `<div class="chat">${chatLog.map(m => `<div class="msg ${m.r}">${esc(m.t)}${m.n ? `<small>${esc(m.n)}</small>` : ''}</div>`).join('') || '<p class="note">Peça em português o que quer mudar. Exemplos: "deixa o capítulo das entradas mais claro e quente", "câmera lenta nas cenas 80 a 90", "coloca o texto Os votos no começo dos votos", "olha essa cena e melhora a cor".</p>'}</div>
  <textarea id="askIn" rows="3" placeholder="O que você quer que o Claude faça?"></textarea>
  <label class="ck"><input type="checkbox" id="askImg" checked> Mostrar a cena atual para o Claude</label>
  <div class="btns"><button class="pri" data-b="ask" id="askBtn">Enviar</button><button data-b="stopAsk">Parar</button>${chatLog.some(m => m.did) ? '<button data-b="undoAsk">Desfazer a última mudança</button>' : ''}</div>
  ${local ? `<p class="note">Nesta versão (fora do Claude) o assistente usa a chave do Claude configurada no site. Se pedir senha, digite aqui:</p><input type="password" id="pwIn" placeholder="Senha do editor"><div class="btns"><button data-b="senha">Guardar senha</button></div>` : ''}`;
}
function summary() {
  return P.clips.map((c, i) => { const a = ADJ.map(([k]) => c.adj[k] ? `${k}=${c.adj[k]}` : '').filter(Boolean).join(' ');
    return `${i + 1}|${chapterOf(c.file)}|${c.file}|${cdur(c).toFixed(1)}s|vel ${c.speed}|vol ${c.vol}${c.mute ? ' mudo' : ''}|filtro ${c.flt.n} ${c.flt.a}%${a ? '|' + a : ''}${c.tr.t !== 'corte' ? '|trans ' + c.tr.t : ''}${c.stab && c.stab.on ? '|estab' : ''}${c.la ? '|voz ' + c.la.v + '%' : ''}`; }).join('\n');
}
function buildPrompt(msg, withImg) {
  const [i] = locate(T), s = sel && sel.k === 'c' ? P.clips.findIndex(c => c.id === sel.id) + 1 : null;
  return `Você é o assistente dentro de um editor de vídeo do filme de casamento de Jhow e Maria. Responda SOMENTE com um JSON: {"resposta": "texto curto em português para a pessoa", "acoes": [ ... ]}.
Ações possíveis (use só estas; "alvo" pode ser "selecionada", "todas", {"capitulo":"Nome"}, {"cenas":[n,...]} ou {"de":n,"ate":m}; números de cena começam em 1):
{"op":"ajustar","alvo":ALVO,"valores":{"exp":-100..100,"con":-100..100,"sat":-100..100,"temp":-100..100,"tint":-100..100,"hi":-100..100,"sh":-100..100,"lift":0..100,"vig":0..100,"sharp":0..100,"grain":0..100},"somar":true|false}
{"op":"filtro","alvo":ALVO,"nome":"nenhum|cinema|suave|dourado|quente|frio|vivo|vintage|pb","intensidade":0..100}
{"op":"velocidade","alvo":ALVO,"valor":0.25..2}
{"op":"volume","alvo":ALVO,"valor":0..200,"voz":0..200,"mudo":true|false,"voz_clara":true|false}  ("valor" = som original da cena; "voz" = voz da cerimônia ligada à cena)
{"op":"aparar","cena":n,"tirar_inicio":segundos,"tirar_fim":segundos}
{"op":"dividir","tempo":segundos_no_filme}
{"op":"apagar","alvo":ALVO}
{"op":"mover","cena":n,"para":m}
{"op":"transicao","alvo":ALVO,"tipo":"${Object.keys(TR).join('|')}","duracao":0.2..2}  (a transição entra ANTES da cena alvo)
{"op":"enquadrar","alvo":ALVO,"zoom":100..200,"x":-100..100,"y":-100..100}
{"op":"estabilizar","alvo":ALVO}
{"op":"texto","inicio":segundos,"duracao":segundos,"texto":"...","estilo":"elegante|moderna|manuscrita","posicao":"topo|centro|baixo"}
{"op":"musica","volume":0..150,"abaixar_nas_falas":true|false}
{"op":"ir","tempo":segundos}
Se o pedido não precisar de mudança, devolva "acoes": []. Mudanças suaves de cor costumam ficar entre 5 e 30. Não invente cenas que não existem.
Estado: cursor em ${T.toFixed(1)}s (cena ${i + 1}); cena selecionada: ${s || 'nenhuma'}; duração total ${total.toFixed(1)}s.
Capítulos: ${CH.map(c => c[1]).join(', ')}.
Textos: ${P.texts.map(t => `"${t.text}" ${t.start.toFixed(1)}s+${t.dur}s`).join('; ') || 'nenhum'}. Músicas: ${P.audio.map(m => `${m.file} em ${m.start}s vol ${m.vol}`).join('; ') || 'nenhuma'}.
Cenas (n|capítulo|arquivo|duração|velocidade|volume|filtro|ajustes):
${summary()}
${withImg ? 'A imagem anexada é o quadro atual da cena ' + (i + 1) + '.' : ''}
Pedido: ${msg}`;
}
async function frameBlob() { const c = document.createElement('canvas'); c.width = 768; c.height = 432; c.getContext('2d').drawImage(cv, 0, 0, 768, 432); return await new Promise(r => c.toBlob(r, 'image/jpeg', .8)); }
async function askClaude() {
  const inp = $('askIn'), msg = inp && inp.value.trim(); if (!msg) return;
  const withImg = !$('askImg') || $('askImg').checked, prompt = buildPrompt(msg, withImg);
  chatLog.push({ r: 'u', t: msg }); chatLog.push({ r: 'c', t: 'Pensando…' }); refreshSheet();
  const last = chatLog[chatLog.length - 1]; askCtl = new AbortController();
  try {
    let j;
    if (window.claude) {
      const s = sampleFn || await window.claude.use('sample'); if (!s) throw { code: 'sem_claude' };
      const opts = { signal: askCtl.signal, cache: false }; if (withImg) { const lim = await s.limits().catch(() => null); if (lim && lim.images) opts.images = [await frameBlob()]; }
      j = await s.json(prompt, opts);
    } else {
      let img = null; if (withImg) { const b = await frameBlob(); img = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(String(fr.result).split(',')[1]); fr.readAsDataURL(b); }); }
      let pw = ''; try { pw = localStorage.getItem('jm-senha') || ''; } catch (_) {}
      const r = await fetch('/api/claude', { method: 'POST', headers: { 'content-type': 'application/json', 'x-senha': pw }, body: JSON.stringify({ prompt, image: img }), signal: askCtl.signal });
      if (r.status === 501) throw { code: 'sem_chave' }; if (r.status === 401) throw { code: 'senha' };
      const d = await r.json(); if (!r.ok) throw { code: 'upstream', message: d.error };
      const tx = d.text || ''; const a = tx.indexOf('{'), z = tx.lastIndexOf('}'); j = JSON.parse(tx.slice(a, z + 1));
    }
    const done = applyActions(j.acoes || []);
    last.t = String(j.resposta || 'Pronto.'); last.n = done ? `${done} mudança(s) feita(s). Dá para desfazer.` : ''; last.did = done > 0;
  } catch (e) {
    const c = e && e.code;
    last.t = c === 'cancelled' ? 'Parei.' : c === 'not_granted' ? 'O Claude não foi liberado nesta página.' : c === 'rate_limited' ? 'Muitos pedidos agora. Tente daqui a pouco.' :
      c === 'sem_chave' ? 'O assistente ainda não está ligado neste site (falta a chave do Claude na Vercel). Abra o editor pelo link do Claude para usar o assistente.' :
      c === 'senha' ? 'Senha errada ou faltando. Digite a senha do editor abaixo.' : c === 'sem_claude' ? 'O Claude não está disponível aqui.' : 'Não deu certo desta vez. Tente de novo com um pedido mais curto.';
  }
  refreshSheet();
}
function resolveAlvo(a) {
  const L = P.clips; if (!a || a === 'selecionada') { const o = findSel(); return o && sel.k === 'c' ? [o] : [L[locate(T)[0]]].filter(Boolean); }
  if (a === 'todas') return L.slice();
  if (a.capitulo) { const n = String(a.capitulo).toLowerCase(); return L.filter(c => chapterOf(c.file).toLowerCase() === n || chapterOf(c.file).toLowerCase().includes(n)); }
  if (a.cenas) return a.cenas.map(n => L[n - 1]).filter(Boolean);
  if (a.de) return L.slice(a.de - 1, a.ate || a.de);
  return [];
}
function applyActions(list) {
  if (!Array.isArray(list) || !list.length) return 0; snap(); let n = 0; const stabQ = [];
  for (const x of list) { try {
    const tg = resolveAlvo(x.alvo);
    switch (x.op) {
      case 'ajustar': tg.forEach(c => { for (const [k, v] of Object.entries(x.valores || {})) { const d = ADJ.find(a => a[0] === k); if (!d) continue; c.adj[k] = clamp((x.somar ? (c.adj[k] || 0) : 0) + +v, d[2], d[3]); } }); n++; break;
      case 'filtro': if (FILT[x.nome]) { tg.forEach(c => c.flt = { n: x.nome, a: clamp(+x.intensidade || 100, 0, 100) }); n++; } break;
      case 'velocidade': tg.forEach(c => c.speed = clamp(+x.valor, .25, 2)); n++; break;
      case 'volume': tg.forEach(c => { if (x.valor != null) c.vol = clamp(+x.valor, 0, 200); if (x.mudo != null) c.mute = !!x.mudo; if (x.voz_clara != null) c.voice = !!x.voz_clara; if (x.voz != null && c.la) c.la.v = clamp(+x.voz, 0, 200); }); n++; break;
      case 'aparar': { const c = P.clips[x.cena - 1]; if (c) { c.in = clamp(c.in + (+x.tirar_inicio || 0) * c.speed, 0, c.out - .2); c.out = clamp(c.out - (+x.tirar_fim || 0) * c.speed, c.in + .2, c.out); n++; } break; }
      case 'dividir': layout(); T = clamp(+x.tempo, 0, total); split(); n++; break;
      case 'apagar': P.clips = P.clips.filter(c => !tg.includes(c)); n++; break;
      case 'mover': { const i = x.cena - 1, j = x.para - 1; if (P.clips[i] && j >= 0 && j < P.clips.length) { const [c] = P.clips.splice(i, 1); P.clips.splice(j, 0, c); n++; } break; }
      case 'transicao': tg.forEach(c => c.tr = { t: TR[x.tipo] ? x.tipo : 'dissolver', d: clamp(+x.duracao || .6, .2, 2) }); n++; break;
      case 'enquadrar': tg.forEach(c => { if (x.zoom != null) c.zoom = clamp(+x.zoom, 100, 200); if (x.x != null) c.px = clamp(+x.x, -100, 100); if (x.y != null) c.py = clamp(+x.y, -100, 100); }); n++; break;
      case 'estabilizar': stabQ.push(...tg); n++; break;
      case 'texto': P.texts.push({ id: id('t'), start: +x.inicio || 0, dur: +x.duracao || 4, text: String(x.texto || ''), font: TFONT[x.estilo] ? x.estilo : 'elegante', size: 100, pos: ['topo', 'centro', 'baixo'].includes(x.posicao) ? x.posicao : 'baixo', color: '#f2ebdd', anim: 'fade' }); n++; break;
      case 'musica': P.audio.forEach(m => { if (x.volume != null) m.vol = clamp(+x.volume, 0, 150); if (x.abaixar_nas_falas != null) m.duck = !!x.abaixar_nas_falas; }); n++; break;
      case 'ir': T = clamp(+x.tempo, 0, total); n++; break;
    } } catch (_) {} }
  commit(); seek(T);
  (async () => { for (const c of stabQ.slice(0, 12)) await stabilize(c); })();
  return n;
}

/* ---------- salvar arquivos ---------- */
let dl = null; Promise.resolve(window.claude?.use?.('downloads')).then(d => { dl = d || null; }).catch(() => {});
async function saveFile(name, blob) {
  if (window.claude) {
    if (!dl) { toast('Salvar arquivos não está disponível nesta tela. Abra pelo navegador do computador.'); return false; }
    try { await dl.save({ filename: name, data: blob }); return true; }
    catch (e) { toast(e && e.code === 'declined' ? 'Salvamento cancelado.' : e && e.code === 'host_unavailable' ? 'Este app não salva arquivos: abra no navegador.' : 'Não foi possível salvar agora.'); return false; }
  }
  try { const f = new File([blob], name, { type: blob.type });
    if (/iPhone|iPad/i.test(navigator.userAgent) && navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], title: name }); return true; }
  } catch (e) { if (e && e.name === 'AbortError') return false; }
  const u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); return true;
}

/* ---------- exportar ---------- */
const exp = { on: false, cancel: false, rec: null, chunks: [], blob: null, name: '', timer: 0, lock: null };
function exportHTML() {
  if (exp.on) return `<div class="prog"><i id="expBar"></i></div><p class="note" id="expTxt">Preparando…</p><div class="btns"><button data-b="expStop">Cancelar</button></div><p class="note">Deixe a tela ligada e esta página aberta até terminar.</p>`;
  if (exp.blob) return `<p class="note">${esc(exp.name)} · ${(exp.blob.size / 1048576).toFixed(0)} MB.</p><div class="btns"><button class="pri" data-b="expSave">Salvar o filme</button><button data-b="expGo">Exportar de novo</button></div>`;
  return `<p class="note">O filme é gravado tocando do começo ao fim: leva o mesmo tempo que ele dura (${fmt(total)}). Deixe a tela ligada e a página aberta.</p>
    ${chips('res', [['1080', 'Full HD 1080p'], ['720', 'HD 720p (menor)']], exp.res || '1080')}
    <label class="ck"><input type="checkbox" id="expHear"> Ouvir o som enquanto exporta</label>
    <div class="btns"><button class="pri" data-b="expGo">Começar a exportar</button></div>`;
}
$('shB').addEventListener('click', e => { const b = e.target.closest('[data-c="res"]'); if (b) { exp.res = b.dataset.v; refreshSheet(); } }, true);
async function startExport() {
  if (!P.clips.length) { toast('Abra os clipes primeiro.'); return; }
  ensureAudio(); if (!ac || !window.MediaRecorder || !cv.captureStream) { toast('Este navegador não grava vídeo. Use o Chrome.'); return; }
  const types = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  const mime = types.find(t => MediaRecorder.isTypeSupported(t)) || '';
  const hd = (exp.res || '1080') === '1080'; cv.width = hd ? 1920 : 1280; cv.height = hd ? 1080 : 720;
  const hear = $('expHear') && $('expHear').checked;
  recDest = ac.createMediaStreamDestination(); master.connect(recDest); monitor.gain.value = hear ? 1 : 0;
  const st = cv.captureStream(30); recDest.stream.getAudioTracks().forEach(t => st.addTrack(t));
  exp.chunks = []; exp.blob = null; exp.cancel = false; exp.on = true; exp.name = 'Filme Jhow e Maria.' + (mime.startsWith('video/mp4') ? 'mp4' : 'webm');
  exp.rec = new MediaRecorder(st, { mimeType: mime || undefined, videoBitsPerSecond: hd ? 16e6 : 8e6, audioBitsPerSecond: 192000 });
  exp.rec.ondataavailable = e => e.data.size && exp.chunks.push(e.data);
  exp.rec.onstop = () => { exp.on = false; clearInterval(exp.timer); try { master.disconnect(recDest); } catch (_) {} monitor.gain.value = 1; cv.width = 1280; cv.height = 720; exp.lock?.release?.().catch?.(() => {});
    if (exp.cancel) { exp.blob = null; toast('Exportação cancelada.'); } else { exp.blob = new Blob(exp.chunks, { type: exp.rec.mimeType || 'video/mp4' }); toast('Filme pronto!'); }
    panel = 'exportar'; refreshSheet(); seek(T); };
  try { exp.lock = await navigator.wakeLock?.request('screen'); } catch (_) {}
  sel = null; toolbar(); renderTL(); refreshSheet();
  T = 0; await seek(0); exp.rec.start(1000);
  exp.timer = setInterval(() => { const b = $('expBar'); if (b) b.style.width = (T / total * 100).toFixed(1) + '%'; const t = $('expTxt'); if (t) t.textContent = `${fmt(T)} de ${fmt(total)} · faltam ${fmt(total - T)}`; }, 500);
  await play();
}
function endExport() { if (exp.rec && exp.rec.state !== 'inactive') setTimeout(() => exp.rec.stop(), 400); }

/* ---------- topo, teclado, arquivos ---------- */
$('bPlay').onclick = () => playing ? pause() : play();
$('bUndo').onclick = undo; $('bRedo').onclick = redoF;
$('bExport').onclick = () => { pause(); openPanel('exportar'); };
$('bProj').onclick = () => openPanel('projeto');
$('bFull').onclick = () => { const s = $('stage'); (document.fullscreenElement ? document.exitFullscreen() : (s.requestFullscreen || s.webkitRequestFullscreen).call(s))?.catch?.(() => toast('Tela cheia não disponível aqui.')); };
$('bOpenDir').onclick = () => (mob ? $('inFiles') : $('inDir')).click(); $('bOpenFiles').onclick = () => $('inFiles').click();
if (mob) $('bOpenDir').textContent = 'Abrir clipes';
$('inDir').onchange = e => { addVideos(e.target.files); e.target.value = ''; };
$('inFiles').onchange = e => { addVideos(e.target.files); e.target.value = ''; };
$('inMus').onchange = e => { addMusic([...e.target.files]); e.target.value = ''; };
$('inAdd').onchange = e => { const l = [...e.target.files]; e.target.value = ''; addMedia(l); };
$('inProj').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try { const j = JSON.parse(await f.text()); if (!Array.isArray(j.clips)) throw 0; snap(); load(j); after(); toast('Projeto aberto.'); } catch (_) { toast('Esse arquivo não é um projeto deste editor.'); } };
addEventListener('keydown', e => {
  if (e.target.matches('input[type=text],input[type=password],textarea,select') || exp.on) return;
  if (e.target.tagName === 'BUTTON' && e.key === ' ') e.target.blur();
  const k = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); e.shiftKey ? redoF() : undo(); return; }
  if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); redoF(); return; }
  if (e.target.matches('input[type=range]') && k.startsWith('arrow')) return;
  if (k === ' ') { e.preventDefault(); playing ? pause() : play(); }
  else if (k === 's') split();
  else if (k === 'delete' || k === 'backspace') { e.preventDefault(); del(); }
  else if (k === '+' || k === '=') zoom(1.5); else if (k === '-') zoom(1 / 1.5);
  else if (k === 'arrowright' || k === 'arrowleft') { e.preventDefault(); pause(); seek(T + (k === 'arrowright' ? 1 : -1) * (e.shiftKey ? 1 / 24 : 1)); setScroll(); }
});
addEventListener('resize', () => renderTL());

/* ---------- início ---------- */
function boot(d) {
  let j = d && Array.isArray(d.clips) && d.clips.length ? d : null;
  if (!j) try { j = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (_) {}
  if (!j) try { const o = JSON.parse(localStorage.getItem('jm-editor-v1') || 'null'); if (o && o.clips) { // edição da primeira versão
    j = { clips: o.clips.map(c => ({ ...c, adj: { exp: c.br || 0, con: c.ct || 0, sat: c.sat || 0, temp: c.warm || 0 }, fo: c.fo || 0, tr: { t: c.fi ? 'preto' : 'corte', d: Math.max(.2, c.fi || .6) } })),
      audio: (o.music || []).map(m => ({ ...m, duck: true })), texts: [] }; let s = 0; o.clips.forEach(c => { if (c.txt) j.texts.push({ id: 't' + (nid++), start: s, dur: Math.min(4, (c.out - c.in) / c.speed), text: c.txt, font: 'elegante', size: 100, pos: 'baixo', color: '#f2ebdd', anim: 'fade' }); s += (c.out - c.in) / c.speed; }); } } catch (_) {}
  if (j && j.clips && j.clips.length) { load(j); $('emptyNote').textContent = `Sua edição está guardada (${j.clips.length} cenas). Abra os mesmos clipes para continuar.`; }
  try { initGL(); } catch (e) { G = null; console.warn(e); }
  try { ['italic 40px Cardo', '600 40px Inter', '40px "Great Vibes"'].forEach(f => document.fonts.load(f).then(() => { dirty = true; })); } catch (_) {}
  layout(); renderTL(); toolbar(); ui(); if (isDesk()) refreshSheet();
  requestAnimationFrame(tick);
  (async () => { await autoLoad(); await restoreKept(); await initCloud(); const miss = P.clips.filter(c => !files.has(c.file)).length + P.audio.filter(m => !files.has(m.file)).length;
    if (miss && files.size) toast(miss + ' item(ns) sem arquivo neste aparelho. Use Adicionar ou Projeto › Escolher arquivos.', 6000); })();
}
window.__jmDebug = () => ({ T, idx, file: P.clips[idx] && P.clips[idx].file, src: V[cur].currentTime, la: P.clips[idx] && P.clips[idx].la, voz: [...voz].map(([n, o]) => [n, o.el.currentTime, o.el.paused]), n: P.clips.length });
window.claude?.hot?.ready ? window.claude.hot.ready(boot) : boot(window.claude?.hot?.data ?? {});
})();
