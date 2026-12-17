// Render local de prueba SIN gastar: genera un reel MP4 720x1280 con FFmpeg.
// Uso: node scripts/render-demo.mjs [salida.mp4]
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { dirname } from 'node:path';

const out = process.argv[2] || 'output/reel-demo.mp4';
mkdirSync(dirname(out), { recursive: true });
mkdirSync('output', { recursive: true });

const scenes = [
  { title: 'CURIOSIDADES', text: 'Esto casi nadie lo sabe', c1: '0x0f172a', c2: '0x7c3aed' },
  { title: 'EL DATO', text: 'La turbina de un avion gira miles de veces por minuto', c1: '0x7c3aed', c2: '0xbe185d' },
  { title: 'LA EXPLICACION', text: 'El aire entra, se comprime y sale con fuerza', c1: '0xbe185d', c2: '0xdc2626' },
  { title: 'EL CIERRE', text: 'Sigueme para mas datos que si importan', c1: '0xdc2626', c2: '0x0f172a' },
];
const font = ['/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
  '/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf'].find((f) => existsSync(f)) || '';
const esc = (t) => t.replace(/:/g, '\\:').replace(/'/g, "\\'");

const inputs = [];
const filters = [];
scenes.forEach((s, i) => {
  inputs.push('-f', 'lavfi', '-t', '3', '-i',
    `gradients=s=720x1280:c0=${s.c1}:c1=${s.c2}:x0=0:y0=0:x1=0:y1=1280:r=30:d=3`);
  const title = font ? `drawtext=fontfile=${font}:text='${esc(s.title)}':fontsize=54:fontcolor=0xfacc15:x=(w-text_w)/2:y=420,` : '';
  const body = font ? `drawtext=fontfile=${font}:text='${esc(s.text)}':fontsize=46:fontcolor=white:x=(w-text_w)/2:y=560,` : '';
  const brand = font ? `drawtext=fontfile=${font}:text='EL RUBAS':fontsize=40:fontcolor=white:x=(w-text_w)/2:y=1180,` : '';
  filters.push(`[${i}:v]${title}${body}${brand}format=yuv420p[v${i}]`);
});
const concat = scenes.map((_, i) => `[v${i}]`).join('') + `concat=n=${scenes.length}:v=1:a=0[vout]`;

execFileSync('ffmpeg', ['-y', ...inputs,
  '-f', 'lavfi', '-t', String(scenes.length * 3), '-i', 'sine=frequency=220:sample_rate=44100',
  '-filter_complex', [...filters, concat].join(';'),
  '-map', '[vout]', '-map', `${scenes.length}:a`,
  '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23',
  '-c:a', 'aac', '-b:a', '96k', '-shortest', '-movflags', '+faststart', out],
  { stdio: 'inherit' });

// Guarda el proyecto de ejemplo para probar persistencia al reabrir.
writeFileSync('output/proyecto-demo.json', JSON.stringify({
  id: 'demo', idea: 'Por qué la turbina de un avión no se cae',
  templateId: 'curiosidades', scenes, video: out, savedAt: new Date().toISOString(),
}, null, 2));
console.log(`OK reel demo: ${out}`);
