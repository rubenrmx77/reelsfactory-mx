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
  const completa = cleanIdea(idea) || 'un dato curioso';
  const primeraFrase = completa.split(/(?<=[.!?])\s+/)[0].replace(/[.!?]+$/, '');
  const palabras = primeraFrase.split(' ');
  const tema = palabras.length > 10 ? palabras.slice(0, 10).join(' ') : primeraFrase;
  const temaFrase = tema.charAt(0).toLowerCase() + tema.slice(1);
  const perScene = Math.max(3, Math.round(totalSeconds / 5));
  let scenes;
  if (/(moto|motocicleta)/i.test(completa)) {
    scenes = [
      { title:'¿Sabías esto?', icon:'🏍️', tag:'🏁 DATO CURIOSO',
        text:'¿Sabías esto de las motos? La última te va a sorprender.' },
      { title:'La primera moto', icon:'🪵', tag:'🪵 ERA DE MADERA',
        stat:{ from:1800, value:1885, label:'AÑO DE LA PRIMERA MOTO' },
        text:'La primera moto era de madera y corría solo 12 kilómetros por hora.' },
      { title:'Antes vs hoy', icon:'⚡', tag:'⚖️ COMPARACIÓN',
        compare:{ leftIcon:'🪵', leftLabel:'1885', leftValue:'12 km/h', leftBar:0.12,
                  rightIcon:'🏍️', rightLabel:'Kawasaki H2R', rightValue:'400+ km/h', rightBar:1 },
        text:'Hoy una Kawasaki H2R supera los 400 kilómetros por hora en pruebas.' },
      { title:'El casco salva', icon:'⛑️', tag:'🛡️ SEGURIDAD', zoom:true,
        text:'Un casco bien ajustado reduce muchísimo el riesgo de morir en un choque.' },
      { title:'Tu turno', icon:'💬', tag:'❤️ 💬 ↗', cierre:true,
        text:'¿Cuál dato te sorprendió más? Comenta y sigue para más.' },
    ];
  } else {
    const numero = (completa.match(/\d+/) || [])[0];
    scenes = [
      { title:'El gancho', icon:template.emoji, tag:'🔥 DATO CURIOSO',
        text:`${template.hook} ${tema}.` },
      { title:'El dato', icon:'🔢', tag:'📌 EL DATO',
        stat:{ from:0, value:Number(numero) || 3, label:numero ? 'EL NÚMERO CLAVE' : 'DATOS QUE VIENEN' },
        text:`Esto es lo que casi nadie te cuenta de ${temaFrase}.` },
      { title:'La clave', icon:'🔍', tag:'🔍 EL DETALLE', zoom:true,
        text:`La clave está en los detalles: por eso ${temaFrase} sorprende a todos.` },
      { title:'El ejemplo', icon:'💡', tag:'💡 EJEMPLO',
        text:'Si lo aplicas o lo compartes, vas a ver la diferencia.' },
      { title:'Tu turno', icon:'💬', tag:'❤️ 💬 ↗', cierre:true,
        text:'¿Cuál dato te sorprendió más? Comenta y sigue para más.' },
    ];
  }
  return scenes.map((sc, i) => ({ id:i + 1, seconds:perScene, ...sc }));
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

/* ---------- Dibujo vertical 720x1280: INFOGRAFÍA ANIMADA ----------
   Estilo del video de referencia: fondo oscuro con foco, objeto central
   grande, subtítulos karaoke palabra por palabra, contadores animados,
   comparaciones lado a lado, etiquetas y cierre con pregunta. */
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
let karaoke = { scene:-1, word:-1 }; // lo actualiza la voz (onboundary) si el teléfono lo reporta

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function pill(ctx, text, cx, y, accent) {
  ctx.font = 'bold 30px system-ui';
  const w = ctx.measureText(text).width + 44;
  ctx.fillStyle = accent; rr(ctx, cx - w / 2, y - 34, w, 52, 26); ctx.fill();
  ctx.fillStyle = '#111111'; ctx.textAlign = 'center'; ctx.fillText(text, cx, y + 3);
}

/* Subtítulos karaoke: palabra actual resaltada, dichas en blanco,
   las que vienen atenuadas; números y palabras clave en color acento. */
function drawKaraoke(ctx, text, progress, index, accent, startY) {
  const words = text.split(/\s+/).filter(Boolean);
  const current = (karaoke.scene === index && karaoke.word >= 0)
    ? Math.min(words.length - 1, karaoke.word)
    : Math.min(words.length - 1, Math.floor(progress * words.length));
  ctx.font = 'bold 54px system-ui';
  const space = ctx.measureText(' ').width, maxW = 630, lineH = 70;
  const lines = [[]]; let lineW = 0;
  words.forEach((w, i) => {
    const ww = ctx.measureText(w).width;
    if (lineW && lineW + space + ww > maxW) { lines.push([]); lineW = 0; }
    lines[lines.length - 1].push({ w, i, ww });
    lineW += (lineW ? space : 0) + ww;
  });
  lines.forEach((line, li) => {
    const totalW = line.reduce((a, x) => a + x.ww, 0) + space * (line.length - 1);
    let x = 360 - totalW / 2;
    const y = startY + li * lineH;
    line.forEach(({ w, i, ww }) => {
      const esClave = /\d/.test(w) || w.length >= 9;
      if (i === current) {
        ctx.fillStyle = accent; rr(ctx, x - 8, y - 46, ww + 16, 62, 14); ctx.fill();
        ctx.fillStyle = '#111111';
      } else if (i < current) ctx.fillStyle = esClave ? accent : '#ffffff';
      else ctx.fillStyle = esClave ? 'rgba(250,204,21,.55)' : 'rgba(255,255,255,.45)';
      ctx.textAlign = 'left'; ctx.fillText(w, x, y);
      x += ww + space;
    });
  });
  return startY + lines.length * lineH;
}

function drawCompare(ctx, cmp, progress, accent) {
  const p = easeOut(Math.min(1, progress * 1.4));
  const cols = [
    { x:55, icon:cmp.leftIcon, label:cmp.leftLabel, value:cmp.leftValue, bar:cmp.leftBar },
    { x:385, icon:cmp.rightIcon, label:cmp.rightLabel, value:cmp.rightValue, bar:cmp.rightBar },
  ];
  cols.forEach((c, i) => {
    ctx.fillStyle = 'rgba(255,255,255,.08)'; rr(ctx, c.x, 500, 280, 330, 28); ctx.fill();
    ctx.strokeStyle = i ? accent : 'rgba(255,255,255,.35)'; ctx.lineWidth = i ? 5 : 2;
    rr(ctx, c.x, 500, 280, 330, 28); ctx.stroke();
    ctx.textAlign = 'center'; ctx.font = '110px system-ui';
    ctx.fillText(c.icon, c.x + 140, 640);
    ctx.fillStyle = '#ffffff'; ctx.font = 'bold 36px system-ui';
    ctx.fillText(c.label, c.x + 140, 700);
    ctx.fillStyle = accent; ctx.font = 'bold 44px system-ui';
    ctx.fillText(c.value, c.x + 140, 752);
    ctx.fillStyle = 'rgba(255,255,255,.18)'; rr(ctx, c.x + 30, 782, 220, 22, 11); ctx.fill();
    ctx.fillStyle = accent; rr(ctx, c.x + 30, 782, Math.max(22, 220 * c.bar * p), 22, 11); ctx.fill();
  });
  ctx.fillStyle = accent; ctx.beginPath(); ctx.arc(360, 665, 42, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#111111'; ctx.font = 'bold 34px system-ui'; ctx.textAlign = 'center';
  ctx.fillText('VS', 360, 677);
}

function drawScene(ctx, scene, template, brand, progress = 0, index = 0, total = 5) {
  const W = 720, H = 1280, accent = template.accent === '#ffffff' ? '#facc15' : template.accent;
  const p = Math.max(0, Math.min(1, progress));
  // Fondo oscuro con foco central y viñeta
  const bg = ctx.createRadialGradient(W/2, 470, 80, W/2, 560, 900);
  bg.addColorStop(0, '#2b2b33'); bg.addColorStop(0.45, '#141419'); bg.addColorStop(1, '#050507');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  const foco = ctx.createRadialGradient(W/2, 450, 40, W/2, 450, 380);
  foco.addColorStop(0, 'rgba(255,240,200,.28)'); foco.addColorStop(1, 'rgba(255,240,200,0)');
  ctx.fillStyle = foco; ctx.fillRect(0, 0, W, H);
  // Piso / sombra del objeto
  ctx.fillStyle = 'rgba(0,0,0,.55)';
  ctx.beginPath(); ctx.ellipse(W/2, scene.compare ? 470 : 620, 230, 42, 0, 0, Math.PI * 2); ctx.fill();
  // Segmentos de progreso arriba (estilo historias)
  for (let i = 0; i < total; i++) {
    ctx.fillStyle = 'rgba(255,255,255,.25)'; rr(ctx, 36 + i * ((W - 72) / total), 34, (W - 72) / total - 10, 9, 5); ctx.fill();
    const fill = i < index ? 1 : i === index ? p : 0;
    if (fill > 0) { ctx.fillStyle = accent; rr(ctx, 36 + i * ((W - 72) / total), 34, ((W - 72) / total - 10) * fill, 9, 5); ctx.fill(); }
  }
  if (scene.tag) pill(ctx, scene.tag, W/2, 112, accent);
  ctx.fillStyle = accent; ctx.font = 'bold 46px system-ui'; ctx.textAlign = 'center';
  ctx.fillText((scene.title || '').toUpperCase(), W/2, 196);
  // Objeto central grande con entrada y zoom a detalle
  const entrada = easeOut(Math.min(1, p * 3));
  const zoom = scene.zoom ? 1 + p * 0.35 : 1 + p * 0.08;
  const iconY = scene.compare ? 420 : 480;
  ctx.save();
  ctx.translate(W/2, iconY); ctx.scale(entrada * zoom, entrada * zoom);
  ctx.shadowColor = 'rgba(255,220,120,.55)'; ctx.shadowBlur = 60;
  ctx.font = scene.compare ? '190px system-ui' : '300px system-ui'; ctx.textAlign = 'center';
  ctx.fillText(scene.icon || template.emoji, 0, scene.compare ? 70 : 110);
  ctx.restore();
  if (scene.zoom) { // lupa sobre el detalle
    ctx.strokeStyle = accent; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.arc(W/2 + 130, iconY - 40, 86, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(W/2 + 192, iconY + 22); ctx.lineTo(W/2 + 262, iconY + 96); ctx.stroke();
  }
  let karaokeY = 900;
  if (scene.compare) { drawCompare(ctx, scene.compare, p, accent); karaokeY = 920; }
  if (scene.stat) { // contador animado
    const v = Math.round(scene.stat.from + (scene.stat.value - scene.stat.from) * easeOut(Math.min(1, p * 1.5)));
    ctx.fillStyle = accent; ctx.font = 'bold 130px system-ui'; ctx.textAlign = 'center';
    ctx.fillText(String(v), W/2, 770);
    ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.font = 'bold 32px system-ui';
    ctx.fillText(scene.stat.label, W/2, 822);
    karaokeY = 920;
  }
  if (scene.cierre) {
    ctx.font = '64px system-ui'; ctx.textAlign = 'center';
    ctx.fillText('❤️  💬  ↗️', W/2, 800);
    karaokeY = 900;
  }
  drawKaraoke(ctx, scene.text, p, index, accent, karaokeY);
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 40px system-ui'; ctx.textAlign = 'center';
  ctx.fillText(brand || 'EL RUBAS', W/2, H - 48);
}

const setStatus = (t) => { $('#status').textContent = t; };

function speak(text, sceneIndex = -1) {
  try {
    if (!window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined') return;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'es-MX'; u.rate = 1.02;
    karaoke = { scene: sceneIndex, word: 0 };
    u.onboundary = (e) => { // sincroniza el karaoke con la voz real si el teléfono lo reporta
      if (typeof e.charIndex === 'number') {
        karaoke = { scene: sceneIndex, word: text.slice(0, e.charIndex).split(/\s+/).filter(Boolean).length };
      }
    };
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


async function playScenes(withVoice) {
  const ctx = $('#preview').getContext('2d');
  for (let i = 0; i < current.scenes.length; i++) {
    const s = current.scenes[i];
    if (withVoice) speak(s.text, i); // narra desde la primera escena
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
  $('#btnExport').onclick = exportVideo;
  $('#btnCarousel').onclick = exportCarousel;
  $('#idea').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) createReel();
  });
  renderProjects();
}
init();
