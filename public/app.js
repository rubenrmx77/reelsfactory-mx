'use strict';
/* ReelsFactory MX — flujo simple: UNA idea -> botón «Crear reel» -> vista previa -> descargar.
   Sin claves y sin costo. Los proyectos se guardan en IndexedDB en este dispositivo. */

const TEMPLATES = [
  { id:'curiosidades', name:'Curiosidades', emoji:'🧠', colors:['#0f172a','#7c3aed'], accent:'#facc15',
    hook:'¿Sabías esto?', titles:['El gancho','El dato','La explicación','El ejemplo','El cierre'] },
  { id:'futbol', name:'Fútbol', emoji:'⚽', colors:['#052e16','#16a34a'], accent:'#ffffff',
    hook:'Nadie habla de esto…', titles:['El gancho','La jugada','Lo que cambió','La polémica','El cierre'] },
  { id:'carros', name:'Carros y motos', emoji:'🏍️', colors:['#111827','#dc2626'], accent:'#fbbf24',
    hook:'Si tienes moto o carro, escucha esto…', titles:['El gancho','El dato','La causa','El consejo','El cierre'] },
  { id:'historias', name:'Historias', emoji:'🎭', colors:['#1e1b4b','#be185d'], accent:'#fde68a',
    hook:'Esta historia empieza mal…', titles:['El inicio','El conflicto','El giro','Lo que pasó','El final'] },
];

const $ = (s) => document.querySelector(s);
let current = null;
let busy = false;

/* ---------- Guardado local (sobrevive recargas) ----------
   Nunca debe bloquear el reel: si IndexedDB falla o se cuelga
   (pasa en algunos Android/navegadores), se sigue sin guardar. */
function withTimeout(promise, ms, label) {
  return Promise.race([promise, new Promise((_, reject) =>
    setTimeout(() => reject(new Error(label || 'tiempo agotado')), ms))]);
}
function db() {
  return withTimeout(new Promise((resolve, reject) => {
    if (!window.indexedDB) { reject(new Error('sin IndexedDB')); return; }
    const req = indexedDB.open('reelsfactory-mx', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('projects', { keyPath:'id' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('IndexedDB bloqueado'));
  }), 2500, 'IndexedDB tardó demasiado');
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

async function persist() {
  if (!current) return;
  current.brand = $('#brand').value.trim() || 'EL RUBAS';
  current.updatedAt = Date.now();
  try {
    await saveProject(current);
    renderProjects();
  } catch { /* sin guardado en este teléfono: el reel sigue igual */ }
}

/* ---------- De una idea a escenas, automático ---------- */
function pickTemplate(idea) {
  const chosen = $('#template').value;
  if (chosen !== 'auto') return TEMPLATES.find((t) => t.id === chosen) || TEMPLATES[0];
  const s = idea.toLowerCase();
  if (/(moto|carro|coche|auto|llanta|motor|mec[aá]nic)/.test(s)) return TEMPLATES[2];
  if (/(f[uú]tbol|gol|chivas|am[eé]rica|cruz azul|partido|jugador)/.test(s)) return TEMPLATES[1];
  if (/(historia|cuento|pas[oó]|relato|terror|miedo)/.test(s)) return TEMPLATES[3];
  return TEMPLATES[0];
}

function cleanIdea(idea) {
  return idea.trim().replace(/\s+/g, ' ').replace(/[.\s]+$/, '');
}

function makeScript(idea, template, totalSeconds) {
  // Prompt corto o largo: el texto completo se guarda tal cual en el proyecto.
  // Para las escenas se usa un tema breve (primera frase / primeras palabras)
  // para que el texto en pantalla se lea bien en 15 segundos.
  const completa = cleanIdea(idea) || 'un dato curioso';
  const primeraFrase = completa.split(/(?<=[.!?])\s+/)[0].replace(/[.!?]+$/, '');
  const palabras = primeraFrase.split(' ');
  const tema = palabras.length > 10 ? palabras.slice(0, 10).join(' ') : primeraFrase;
  const temaFrase = tema.charAt(0).toLowerCase() + tema.slice(1);
  const texts = [
    `${template.hook} ${tema}.`,
    `Esto es lo que casi nadie te cuenta de ${temaFrase}.`,
    `La clave está en los detalles: por eso ${temaFrase} sorprende a todos.`,
    `Si lo aplicas o lo compartes, vas a ver la diferencia.`,
    `¿Cuál dato te sorprendió más? Comenta y sigue para más.`,
  ];
  const perScene = Math.max(3, Math.round(totalSeconds / texts.length));
  return texts.map((text, i) => ({ id:i + 1, title:template.titles[i], text, seconds:perScene }));
}

const templateOf = () => current
  ? (TEMPLATES.find((t) => t.id === current.templateId) || TEMPLATES[0])
  : pickTemplate($('#idea').value);

function renderScenes() {
  $('#scenes').innerHTML = current.scenes.map((s, i) => `
    <div class="scene"><h3>Escena ${i + 1} · ${s.title}</h3>
      <textarea data-scene="${i}" rows="3">${s.text}</textarea>
    </div>`).join('');
  document.querySelectorAll('[data-scene]').forEach((el) => el.addEventListener('input', () => {
    current.scenes[Number(el.dataset.scene)].text = el.value;
    persist();
    drawScene($('#preview').getContext('2d'), current.scenes[0], templateOf(), current.brand, 0, 0, current.scenes.length);
  }));
}

/* ---------- Dibujo vertical 720x1280 ---------- */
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

function drawScene(ctx, scene, template, brand, progress = 0, index = 0, total = 5) {
  const W = 720, H = 1280;
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, template.colors[0]); grad.addColorStop(1, template.colors[1]);
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
  drawSceneImage(ctx, template, index, progress);
  const scale = 1 + progress * 0.08;
  ctx.save(); ctx.translate(W / 2, H / 2); ctx.scale(scale, scale); ctx.translate(-W / 2, -H / 2);
  ctx.textAlign = 'center'; ctx.font = '220px system-ui';
  ctx.fillText(template.emoji, W / 2, 430);
  ctx.restore();
  ctx.fillStyle = template.accent; ctx.font = 'bold 44px system-ui'; ctx.textAlign = 'center';
  ctx.fillText(scene.title.toUpperCase(), W / 2, 560);
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 56px system-ui';
  wrap(ctx, scene.text, W / 2, 680, 620, 70);
  ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fillRect(40, H - 120, W - 80, 10);
  ctx.fillStyle = template.accent; ctx.fillRect(40, H - 120, (W - 80) * ((index + progress) / total), 10);
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 40px system-ui';
  ctx.fillText(brand || 'EL RUBAS', W / 2, H - 50);
}


/* Imagen de cada escena: ilustración generada en la app (sin costo, sin internet). */
function drawSceneImage(ctx, template, index, progress) {
  const W = 720, H = 1280;
  ctx.save();
  ctx.globalAlpha = 0.5;
  ctx.fillStyle = template.accent;
  const drift = progress * 60;
  if (index % 5 === 0) {           // sol y montañas
    ctx.beginPath(); ctx.arc(540 - drift, 250, 110, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 0.35; ctx.fillStyle = '#000000';
    ctx.beginPath(); ctx.moveTo(0, 520); ctx.lineTo(240, 300); ctx.lineTo(480, 520); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(300, 520); ctx.lineTo(540, 330); ctx.lineTo(720, 520); ctx.closePath(); ctx.fill();
  } else if (index % 5 === 1) {    // círculos
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.arc(90 + i * 115, 210 + (i % 2) * 130 - drift / 2, 46 + (i % 3) * 18, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (index % 5 === 2) {    // franjas diagonales
    ctx.rotate(-0.35);
    for (let i = -2; i < 9; i++) ctx.fillRect(i * 130 + drift, -200, 52, 900);
  } else if (index % 5 === 3) {    // ondas
    ctx.lineWidth = 26; ctx.strokeStyle = template.accent;
    for (let r = 0; r < 4; r++) {
      ctx.beginPath();
      for (let x = 0; x <= W; x += 20) {
        const y = 200 + r * 90 + Math.sin((x + drift * 4) / 70) * 34;
        x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  } else {                          // estrellas / destellos
    for (let i = 0; i < 26; i++) {
      const x = (i * 173) % W, y = 90 + ((i * 211) % 420);
      ctx.beginPath(); ctx.arc(x, y, 5 + (i % 4) * 3, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}

const setStatus = (t) => { $('#status').textContent = t; };

function speak(text) {
  try {
    if (!window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined') return;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'es-MX'; u.rate = 1.02;
    speechSynthesis.cancel(); speechSynthesis.speak(u);
  } catch { /* este navegador no tiene voz */ }
}


/* Música integrada: beat generado en la app, sin derechos y sin costo.
   En vista previa suena en el teléfono; al exportar se mezcla dentro del video. */
function startMusic(audioCtx, destination) {
  const master = audioCtx.createGain();
  master.gain.value = 0.16;
  master.connect(destination);
  const bassNotes = [110, 110, 130.81, 98]; // A2 A2 C3 G2
  let step = 0;
  const playStep = () => {
    const t = audioCtx.currentTime + 0.03;
    // bombo en cada tiempo
    const kick = audioCtx.createOscillator(); const kg = audioCtx.createGain();
    kick.frequency.setValueAtTime(150, t);
    kick.frequency.exponentialRampToValueAtTime(45, t + 0.16);
    kg.gain.setValueAtTime(0.9, t);
    kg.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    kick.connect(kg); kg.connect(master); kick.start(t); kick.stop(t + 0.2);
    // bajo
    const bass = audioCtx.createOscillator(); const bg = audioCtx.createGain();
    bass.type = 'triangle';
    bass.frequency.value = bassNotes[Math.floor(step / 2) % bassNotes.length];
    bg.gain.setValueAtTime(0.5, t);
    bg.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
    bass.connect(bg); bg.connect(master); bass.start(t); bass.stop(t + 0.36);
    // platillo en contratiempo
    if (step % 2 === 1) {
      const len = audioCtx.sampleRate * 0.05;
      const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const noise = audioCtx.createBufferSource(); noise.buffer = buf;
      const hp = audioCtx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 7000;
      const ng = audioCtx.createGain(); ng.gain.value = 0.25;
      noise.connect(hp); hp.connect(ng); ng.connect(master); noise.start(t);
    }
    step++;
  };
  playStep();
  const timer = setInterval(playStep, 375); // 160 BPM en corcheas
  return () => { clearInterval(timer); try { master.disconnect(); } catch { /* ya cerrado */ } };
}


/* Frase grabada de Rubén (voz-rubas.js): SOLO se reproduce si él toca
   «Escuchar mi voz». Nunca suena automática en la vista previa ni se mezcla
   en el video descargado, para que no repita la frase de fútbol en cada reel.
   No es clonación: no lee textos nuevos. */
async function prepareVoiceClip(audioCtx, destination) {
  try {
    const b64 = window.VOZ_RUBAS_MP3_BASE64;
    if (!b64) return null;
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const buffer = await withTimeout(audioCtx.decodeAudioData(bytes.buffer), 2000, 'audio tardó');
    return () => {
      const src = audioCtx.createBufferSource(); src.buffer = buffer;
      const g = audioCtx.createGain(); g.gain.value = 0.95;
      src.connect(g); g.connect(destination); src.start();
    };
  } catch { return null; }
}

async function playScenes(withVoice) {
  const ctx = $('#preview').getContext('2d');
  for (let i = 0; i < current.scenes.length; i++) {
    const s = current.scenes[i];
    if (withVoice) speak(s.text); // narra desde la primera escena
    // Dibuja ya la escena, aunque la animación falle o se pause.
    drawScene(ctx, s, templateOf(), current.brand, 0, i, current.scenes.length);
    const start = performance.now();
    await new Promise((resolve) => {
      let done = false;
      const finish = () => { if (!done) { done = true; resolve(); } };
      // Respaldo: si requestAnimationFrame se pausa, la escena avanza igual.
      setTimeout(finish, s.seconds * 1000 + 400);
      const tick = (now) => {
        if (done) return;
        const p = Math.min(1, (now - start) / (s.seconds * 1000));
        try { drawScene(ctx, s, templateOf(), current.brand, p, i, current.scenes.length); } catch { finish(); return; }
        if (p < 1) requestAnimationFrame(tick); else finish();
      };
      requestAnimationFrame(tick);
    });
  }
}

async function preview() {
  if (!current || busy) return;
  busy = true; setButtons();
  let stopMusic = null; let audioCtx = null;
  try {
    // Primero se ve el reel; el audio es extra y nunca lo bloquea.
    drawScene($('#preview').getContext('2d'), current.scenes[0], templateOf(), current.brand, 0, 0, current.scenes.length);
    try {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') await withTimeout(audioCtx.resume(), 1500, 'audio pausado').catch(() => {});
      stopMusic = startMusic(audioCtx, audioCtx.destination);
    } catch { /* sin música en este navegador: se ve igual */ }
    await playScenes(true);
    setStatus(`Así quedó: ${current.scenes.reduce((a, x) => a + x.seconds, 0)} segundos con imágenes, música y narración de cada escena. Descarga el video o el carrusel.`);
  } catch {
    setStatus('Tu reel está creado. Toca «Ver otra vez» o descarga el video.');
    try { drawScene($('#preview').getContext('2d'), current.scenes[0], templateOf(), current.brand, 0, 0, current.scenes.length); } catch { /* nada */ }
  } finally {
    if (stopMusic) stopMusic();
    if (audioCtx) { try { await withTimeout(audioCtx.close(), 1000, 'cerrar audio'); } catch { /* ya cerrado */ } }
    busy = false; setButtons();
  }
}

/* Botón opcional «Escuchar mi voz»: apagado por defecto. Solo este toque
   reproduce la frase grabada; nunca entra automática al reel. */
async function playMyVoice() {
  let audioCtx = null;
  try {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') await withTimeout(audioCtx.resume(), 1500, 'audio pausado').catch(() => {});
    const playClip = await prepareVoiceClip(audioCtx, audioCtx.destination);
    if (!playClip) { setStatus('No se pudo reproducir tu voz en este navegador.'); return; }
    playClip();
    setStatus('Escuchando tu voz grabada. No va automática en tus reels.');
    setTimeout(() => { try { audioCtx.close(); } catch { /* ya cerrado */ } }, 6000);
  } catch {
    setStatus('No se pudo reproducir tu voz en este navegador.');
    if (audioCtx) { try { audioCtx.close(); } catch { /* ya cerrado */ } }
  }
}

function setButtons() {
  ['btnCreate','btnExport','btnCarousel','btnPreview'].forEach((id) => { $('#' + id).disabled = busy; });
}

/* ---------- Descargar video / carrusel ---------- */
async function exportVideo() {
  if (!current || busy) return;
  const canvas = $('#preview'); const ctx = canvas.getContext('2d');
  let stream = canvas.captureStream(30);
  let stopMusic = null; let audioCtx = null;
  try {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const audioDest = audioCtx.createMediaStreamDestination();
    stopMusic = startMusic(audioCtx, audioDest);
    stream = new MediaStream([...stream.getVideoTracks(), ...audioDest.stream.getAudioTracks()]);
  } catch { /* exporta sin música si el navegador no deja */ }
  const mime = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm']
    .find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m));
  if (!mime) return setStatus('Este navegador no puede grabar video. Abre la app en Chrome de Android.');
  busy = true; setButtons();
  try {
    const rec = new MediaRecorder(stream, { mimeType:mime, videoBitsPerSecond:6_000_000 });
    const chunks = []; rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    const done = new Promise((r) => { rec.onstop = r; });
    rec.start(250); setStatus('Grabando tu reel con música… no cierres la app.');
    await playScenes(true);
    rec.stop(); await done;
    const ext = mime.includes('mp4') ? 'mp4' : 'webm';
    const blob = new Blob(chunks, { type:mime });
    current.videoBlob = blob; current.videoExt = ext; current.exportedAt = Date.now();
    showDownload(blob, `reel-${current.id}.${ext}`);
    persist(); // guardar en segundo plano, sin bloquear la descarga
    setStatus(`Listo: video ${ext.toUpperCase()} 720×1280. Toca el botón verde para descargarlo.`);
  } catch {
    setStatus('No se pudo grabar el video en este navegador. Prueba el carrusel o abre la app en Chrome.');
  } finally {
    if (stopMusic) stopMusic();
    if (audioCtx) { try { await withTimeout(audioCtx.close(), 1000, 'cerrar audio'); } catch { /* ya cerrado */ } }
    busy = false; setButtons();
  }
}

function showDownload(blob, name) {
  const url = URL.createObjectURL(blob);
  $('#downloads').innerHTML = `<a class="download" href="${url}" download="${name}">⬇ Descargar ${name}</a>`;
}

async function exportCarousel() {
  if (!current || busy) return;
  const canvas = document.createElement('canvas'); canvas.width = 720; canvas.height = 1280;
  const ctx = canvas.getContext('2d');
  $('#downloads').innerHTML = '';
  for (let i = 0; i < current.scenes.length; i++) {
    drawScene(ctx, current.scenes[i], templateOf(), current.brand, 0.5, i, current.scenes.length);
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
    const a = document.createElement('a');
    a.className = 'download'; a.href = URL.createObjectURL(blob);
    a.download = `carrusel-${i + 1}.png`; a.textContent = `⬇ Carrusel imagen ${i + 1}`;
    $('#downloads').appendChild(a);
  }
  setStatus('Carrusel listo: descarga cada imagen.');
}

/* ---------- Mis reels ---------- */
async function renderProjects() {
  let projects = [];
  try { projects = (await listProjects() || []).sort((a, b) => b.updatedAt - a.updatedAt); }
  catch { projects = []; }
  $('#projectList').innerHTML = projects.length ? projects.map((p) => `
    <div class="project"><strong>${p.idea || 'Sin título'}</strong><br>
    <small>${new Date(p.updatedAt).toLocaleString('es-MX')} · ${p.scenes.length} escenas${p.videoBlob ? ' · video guardado' : ''}</small><br>
    <button data-open="${p.id}">Abrir</button>
    ${p.videoBlob ? `<button data-dl="${p.id}">Descargar video</button>` : ''}
    <button data-del="${p.id}">Borrar</button></div>`).join('')
    : '<p>Todavía no hay reels. Escribe una idea y toca «Crear reel».</p>';
  document.querySelectorAll('[data-open]').forEach((b) => b.onclick = async () => {
    current = (await listProjects()).find((p) => p.id === b.dataset.open);
    $('#idea').value = current.idea; $('#brand').value = current.brand || 'EL RUBAS';
    $('#result').hidden = false; renderScenes();
    drawScene($('#preview').getContext('2d'), current.scenes[0], templateOf(), current.brand, 0, 0, current.scenes.length);
    setStatus('Reel abierto. Descarga el video o míralo otra vez.');
    window.scrollTo({ top:0, behavior:'smooth' });
  });
  document.querySelectorAll('[data-dl]').forEach((b) => b.onclick = async () => {
    const p = (await listProjects()).find((x) => x.id === b.dataset.dl);
    if (p && p.videoBlob) { $('#result').hidden = false; showDownload(p.videoBlob, `reel-${p.id}.${p.videoExt || 'webm'}`); }
  });
  document.querySelectorAll('[data-del]').forEach((b) => b.onclick = async () => { try { await deleteProject(b.dataset.del); } catch { /* nada */ } renderProjects(); });
}

/* ---------- Un solo botón ---------- */
async function createReel() {
  const idea = $('#idea').value.trim();
  if (!idea) {
    setStatus('✍️ Escribe tu idea con pocas palabras, por ejemplo: «curiosidades de motos».');
    $('#idea').focus();
    $('#idea').scrollIntoView({ behavior:'smooth', block:'center' });
    return;
  }
  if (busy) { setStatus('Espera, tu reel se está creando…'); return; }
  const template = pickTemplate(idea);
  current = {
    id: Date.now().toString(36), idea, brand: $('#brand').value.trim() || 'EL RUBAS',
    templateId: template.id,
    scenes: makeScript(idea, template, Number($('#duration').value) || 15),
    createdAt: Date.now(), updatedAt: Date.now(),
  };
  // Se muestra AL INSTANTE: vista previa visible y primera escena dibujada,
  // antes de guardar o de cualquier audio. Nada puede dejar la pantalla vacía.
  $('#result').hidden = false;
  $('#downloads').innerHTML = '';
  renderScenes();
  setStatus('🎬 Creando tu reel de 15 segundos…');
  drawScene($('#preview').getContext('2d'), current.scenes[0], template, current.brand, 0, 0, current.scenes.length);
  $('#result').scrollIntoView({ behavior:'smooth', block:'start' });
  persist(); // guardar en segundo plano; si falla, el reel sigue
  await preview();
}

window.addEventListener('error', () => {
  // Último respaldo: ningún error deja la app muda.
  busy = false;
  try { setButtons(); setStatus('Algo falló, pero tu reel sigue aquí. Toca «Crear reel» otra vez.'); } catch { /* nada */ }
});

function init() {
  $('#template').innerHTML = '<option value="auto" selected>Automático</option>' +
    TEMPLATES.map((t) => `<option value="${t.id}">${t.emoji} ${t.name}</option>`).join('');
  $('#btnCreate').onclick = createReel;
  document.querySelectorAll('[data-example]').forEach((b) => b.onclick = () => {
    $('#idea').value = b.dataset.example;
    $('#idea').focus();
    setStatus('Listo: toca «Crear reel».');
  });
  $('#btnPreview').onclick = preview;
  $('#btnMyVoice').onclick = playMyVoice;
  $('#btnExport').onclick = exportVideo;
  $('#btnCarousel').onclick = exportCarousel;
  $('#idea').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) createReel();
  });
  renderProjects();
}
init();
