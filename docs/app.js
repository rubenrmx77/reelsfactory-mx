'use strict';
/* ReelsFactory MX — fábrica de reels tipo Code Art.
   Persistencia: IndexedDB en el dispositivo (modo local) + Firebase/Firestore+Storage
   cuando el servidor entrega configuración en /api/config. Nunca guarda claves en el cliente. */

const TEMPLATES = [
  { id:'curiosidades', name:'Curiosidades', emoji:'🧠', colors:['#0f172a','#7c3aed'], accent:'#facc15',
    hook:'Esto casi nadie lo sabe…', scenes:['El dato que sorprende','La explicación simple','El ejemplo que lo prueba','El cierre que se comparte'] },
  { id:'futbol', name:'Fútbol', emoji:'⚽', colors:['#052e16','#16a34a'], accent:'#ffffff',
    hook:'Nadie habla de esto en el fútbol…', scenes:['La jugada','El error o acierto','Lo que cambió el partido','La polémica final'] },
  { id:'carros', name:'Carros y motos', emoji:'🏍️', colors:['#111827','#dc2626'], accent:'#fbbf24',
    hook:'Si tienes carro o moto, escucha esto…', scenes:['El problema','La causa real','La solución barata','El consejo final'] },
  { id:'historias', name:'Historias', emoji:'🎭', colors:['#1e1b4b','#be185d'], accent:'#fde68a',
    hook:'Esta historia empieza mal…', scenes:['El inicio','El conflicto','El giro','El final'] },
];

const $ = (s) => document.querySelector(s);
let current = null; // proyecto actual
let config = { firebaseConfigured:false, runpodConfigured:false, maxCostPerReelUsd:1.5, firebase:null };

/* ---------- IndexedDB (persistencia local real, sobrevive recargas) ---------- */
function db() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('reelsfactory-mx', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('projects', { keyPath:'id' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function store(mode, fn) {
  const d = await db();
  return new Promise((resolve, reject) => {
    const tx = d.transaction('projects', mode);
    const req = fn(tx.objectStore('projects'));
    tx.oncomplete = () => resolve(req && req.result);
    tx.onerror = () => reject(tx.error);
  });
}
const saveProject = (p) => store('readwrite', (s) => s.put(p));
const listProjects = () => store('readonly', (s) => s.getAll());
const deleteProject = (id) => store('readwrite', (s) => s.delete(id));

/* ---------- Firebase (opcional, se activa solo con configuración del servidor) ---------- */
async function maybeInitFirebase() {
  try {
    const r = await fetch('/api/config');
    if (r.ok) config = await r.json();
  } catch { /* modo local */ }
  $('#maxCost').value = config.maxCostPerReelUsd;
  if (config.firebaseConfigured && config.firebase) {
    $('#modeBadge').textContent = 'Modo nube: Firebase conectado, tus proyectos se guardan también en Firestore/Storage.';
    // Carga diferida del SDK modular de Firebase desde CDN oficial.
    const { initializeApp } = await import('https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js');
    const { getFirestore, doc, setDoc } = await import('https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js');
    const app = initializeApp(config.firebase);
    const fs = getFirestore(app);
    window.__rfSaveCloud = async (p) => setDoc(doc(fs, 'projects', p.id), { ...p, videoBlob: undefined, updatedAt: Date.now() });
  } else {
    $('#modeBadge').textContent = 'Modo local: tus proyectos se guardan en este teléfono/navegador y sobreviven recargas. Conecta Firebase para nube.';
  }
}

/* ---------- Guion por escenas ---------- */
function makeScript(idea, template) {
  const tema = idea.trim() || 'un dato curioso';
  const texts = [
    `${template.hook} ${tema}.`,
    `Primero entiende esto: ${template.scenes[1].toLowerCase()} de ${tema}.`,
    `Y aquí viene lo bueno: ${template.scenes[2].toLowerCase()}.`,
    `Por eso ${tema} no es como te lo contaron. Sígueme para más.`,
  ];
  return texts.map((text, i) => ({ id: i + 1, title: template.scenes[i], text, seconds: 4 }));
}

function renderScenes() {
  $('#scenes').innerHTML = current.scenes.map((s, i) => `
    <div class="scene"><h3>Escena ${i + 1} · ${s.title}</h3>
      <textarea data-scene="${i}" rows="3">${s.text}</textarea>
      <label>Segundos <input data-seconds="${i}" type="number" min="2" max="10" value="${s.seconds}"></label>
    </div>`).join('');
  document.querySelectorAll('[data-scene]').forEach((el) => el.addEventListener('input', () => {
    current.scenes[Number(el.dataset.scene)].text = el.value; persist();
  }));
  document.querySelectorAll('[data-seconds]').forEach((el) => el.addEventListener('input', () => {
    current.scenes[Number(el.dataset.seconds)].seconds = Number(el.value) || 4; persist(); updateCost();
  }));
}

async function persist() {
  if (!current) return;
  current.brand = $('#brand').value;
  current.updatedAt = Date.now();
  await saveProject(current);
  if (window.__rfSaveCloud) { try { await window.__rfSaveCloud(current); } catch (e) { console.warn('Firebase:', e); } }
  renderProjects();
}

function updateCost() {
  const useRunpod = $('#useRunpod').checked;
  const scenes = current ? current.scenes.length : 4;
  const est = useRunpod ? scenes * 0.05 : 0; // estimado imagen IA por escena
  const max = Number($('#maxCost').value) || 0;
  $('#costText').innerHTML = useRunpod
    ? `Estimado con RunPod: <strong>$${est.toFixed(2)} USD</strong> (${scenes} imágenes). Tope: $${max.toFixed(2)}.`
    : 'Con imágenes de plantilla y voz del teléfono: <strong>$0.00 USD</strong>.';
  return { est, max };
}

/* ---------- Dibujo de escena (plantilla Code Art) ---------- */
function wrap(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(' '); let line = ''; let yy = y;
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (ctx.measureText(test).width > maxWidth && line) { ctx.fillText(line, x, yy); line = w; yy += lineHeight; }
    else line = test;
  }
  if (line) ctx.fillText(line, x, yy);
  return yy;
}
function drawScene(ctx, scene, template, brand, progress = 0, index = 0, total = 4) {
  const W = 720, H = 1280;
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, template.colors[0]); grad.addColorStop(1, template.colors[1]);
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
  // zoom suave (movimiento tipo Code Art)
  const scale = 1 + progress * 0.08;
  ctx.save(); ctx.translate(W / 2, H / 2); ctx.scale(scale, scale); ctx.translate(-W / 2, -H / 2);
  ctx.textAlign = 'center';
  ctx.font = '220px system-ui'; ctx.fillText(template.emoji, W / 2, 430);
  ctx.restore();
  ctx.fillStyle = template.accent; ctx.font = 'bold 44px system-ui'; ctx.textAlign = 'center';
  ctx.fillText(scene.title.toUpperCase(), W / 2, 560);
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 58px system-ui';
  wrap(ctx, scene.text, W / 2, 680, 620, 72);
  // barra de progreso + marca
  ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fillRect(40, H - 120, W - 80, 10);
  ctx.fillStyle = template.accent; ctx.fillRect(40, H - 120, (W - 80) * ((index + progress) / total), 10);
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 40px system-ui';
  ctx.fillText(brand || 'REELSFACTORY MX', W / 2, H - 50);
}
const templateOf = () => TEMPLATES.find((t) => t.id === $('#template').value) || TEMPLATES[0];

/* ---------- Vista previa con voz del teléfono ---------- */
async function preview() {
  if (!current) return setStatus('Primero crea el guion.');
  const ctx = $('#preview').getContext('2d');
  for (let i = 0; i < current.scenes.length; i++) {
    const s = current.scenes[i];
    speak(s.text);
    const start = performance.now();
    await new Promise((resolve) => {
      const tick = (now) => {
        const p = Math.min(1, (now - start) / (s.seconds * 1000));
        drawScene(ctx, s, templateOf(), $('#brand').value, p, i, current.scenes.length);
        if (p < 1) requestAnimationFrame(tick); else resolve();
      };
      requestAnimationFrame(tick);
    });
  }
  setStatus('Vista previa terminada. Si te gusta, exporta el video.');
}
function speak(text) {
  try {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'es-MX'; u.rate = 1.02;
    speechSynthesis.cancel(); speechSynthesis.speak(u);
  } catch { /* sin voz en este navegador */ }
}
const setStatus = (t) => { $('#status').textContent = t; };

/* ---------- Exportar video (MediaRecorder: MP4 si el navegador lo soporta, si no WebM) ---------- */
async function exportVideo() {
  if (!current) return setStatus('Primero crea el guion.');
  const { est, max } = updateCost();
  if (est > max) return setStatus(`El estimado $${est.toFixed(2)} pasa tu tope $${max.toFixed(2)}. No se generó nada.`);
  if ($('#useRunpod').checked && !config.runpodConfigured) {
    return setStatus('RunPod no está conectado en el servidor. Exporto con plantilla ($0) o conecta RUNPOD_API_KEY en Secrets.');
  }
  const canvas = $('#preview'); const ctx = canvas.getContext('2d');
  const stream = canvas.captureStream(30);
  const mime = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm']
    .find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m));
  if (!mime) return setStatus('Este navegador no puede grabar video. Usa Chrome en Android o el render local con FFmpeg (ver README).');
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 6_000_000 });
  const chunks = []; rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const done = new Promise((r) => { rec.onstop = r; });
  rec.start(250); setStatus('Grabando tu reel… no cierres la app.');
  for (let i = 0; i < current.scenes.length; i++) {
    const s = current.scenes[i]; speak(s.text);
    const start = performance.now();
    await new Promise((resolve) => {
      const tick = (now) => {
        const p = Math.min(1, (now - start) / (s.seconds * 1000));
        drawScene(ctx, s, templateOf(), $('#brand').value, p, i, current.scenes.length);
        if (p < 1) requestAnimationFrame(tick); else resolve();
      };
      requestAnimationFrame(tick);
    });
  }
  rec.stop(); await done;
  const ext = mime.includes('mp4') ? 'mp4' : 'webm';
  const blob = new Blob(chunks, { type: mime });
  current.videoBlob = blob; current.videoExt = ext; current.exportedAt = Date.now();
  await persist();
  showDownload(blob, `reel-${current.id}.${ext}`);
  setStatus(`Listo: video ${ext.toUpperCase()} 720×1280 guardado en Mis reels.`);
}
function showDownload(blob, name) {
  const url = URL.createObjectURL(blob);
  const html = `<a class="download" href="${url}" download="${name}">⬇ Descargar ${name}</a>`;
  $('#downloads').innerHTML = html; $('#downloadList').innerHTML = html;
}

/* ---------- Carrusel ---------- */
async function exportCarousel() {
  if (!current) return setStatus('Primero crea el guion.');
  const canvas = document.createElement('canvas'); canvas.width = 720; canvas.height = 1280;
  const ctx = canvas.getContext('2d');
  $('#downloads').innerHTML = '';
  for (let i = 0; i < current.scenes.length; i++) {
    drawScene(ctx, current.scenes[i], templateOf(), $('#brand').value, 0.5, i, current.scenes.length);
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
    const a = document.createElement('a');
    a.className = 'download'; a.href = URL.createObjectURL(blob);
    a.download = `carrusel-${i + 1}.png`; a.textContent = `⬇ Carrusel imagen ${i + 1}`;
    $('#downloads').appendChild(a);
  }
  setStatus('Carrusel listo para descargar.');
}

/* ---------- Lista de proyectos ---------- */
async function renderProjects() {
  const projects = (await listProjects() || []).sort((a, b) => b.updatedAt - a.updatedAt);
  $('#projectList').innerHTML = projects.length ? projects.map((p) => `
    <div class="project"><strong>${p.idea || 'Sin título'}</strong><br>
    <small>${new Date(p.updatedAt).toLocaleString('es-MX')} · ${p.scenes.length} escenas ${p.videoBlob ? '· video guardado' : ''}</small><br>
    <button data-open="${p.id}">Abrir</button>
    ${p.videoBlob ? `<button data-dl="${p.id}">Descargar video</button>` : ''}
    <button data-del="${p.id}">Borrar</button></div>`).join('')
    : '<p>Todavía no hay reels. Crea el primero en «Nuevo reel».</p>';
  document.querySelectorAll('[data-open]').forEach((b) => b.onclick = async () => {
    current = (await listProjects()).find((p) => p.id === b.dataset.open);
    $('#idea').value = current.idea; $('#brand').value = current.brand || 'EL RUBAS';
    $('#template').value = current.templateId; renderScenes(); updateCost();
    drawScene($('#preview').getContext('2d'), current.scenes[0], templateOf(), current.brand, 0, 0, current.scenes.length);
    document.querySelector('[data-tab="nuevo"]').click();
  });
  document.querySelectorAll('[data-dl]').forEach((b) => b.onclick = async () => {
    const p = (await listProjects()).find((x) => x.id === b.dataset.dl);
    if (p && p.videoBlob) showDownload(p.videoBlob, `reel-${p.id}.${p.videoExt || 'webm'}`);
    document.querySelector('[data-tab="descargar"]').click();
  });
  document.querySelectorAll('[data-del]').forEach((b) => b.onclick = async () => { await deleteProject(b.dataset.del); renderProjects(); });
}

/* ---------- Arranque ---------- */
function init() {
  $('#template').innerHTML = TEMPLATES.map((t) => `<option value="${t.id}">${t.emoji} ${t.name}</option>`).join('');
  $('#templateList').innerHTML = TEMPLATES.map((t) => `
    <div class="templateCard"><h3>${t.emoji} ${t.name}</h3><p>${t.hook}</p><p class="hint">${t.scenes.join(' → ')}</p></div>`).join('');
  document.querySelectorAll('.tabs button').forEach((b) => b.onclick = () => {
    document.querySelectorAll('.tabs button').forEach((x) => x.classList.toggle('active', x === b));
    document.querySelectorAll('.tab').forEach((x) => x.classList.toggle('active', x.id === 'tab-' + b.dataset.tab));
    if (b.dataset.tab === 'mis') renderProjects();
  });
  $('#btnScript').onclick = async () => {
    const template = templateOf();
    current = {
      id: Date.now().toString(36), idea: $('#idea').value, brand: $('#brand').value,
      templateId: template.id, scenes: makeScript($('#idea').value, template),
      createdAt: Date.now(), updatedAt: Date.now(),
    };
    renderScenes(); updateCost(); await persist();
    drawScene($('#preview').getContext('2d'), current.scenes[0], template, current.brand, 0, 0, current.scenes.length);
    setStatus('Guion creado y guardado. Edita las escenas si quieres y dale vista previa.');
  };
  $('#btnPreview').onclick = preview;
  $('#btnExport').onclick = exportVideo;
  $('#btnCarousel').onclick = exportCarousel;
  $('#useRunpod').onchange = updateCost;
  $('#maxCost').oninput = updateCost;
  drawScene($('#preview').getContext('2d'),
    { title: 'Tu reel aquí', text: 'Escribe una idea y crea tu primer reel.' },
    TEMPLATES[0], 'EL RUBAS', 0, 0, 4);
  maybeInitFirebase().then(renderProjects);
}
init();
