// Prueba: el proyecto guardado sigue ahí al "reabrir" (leer de nuevo) y el MP4 es válido.
import { readFileSync, existsSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const project = JSON.parse(readFileSync('output/proyecto-demo.json', 'utf8'));
if (!project.scenes || project.scenes.length !== 4) throw new Error('Proyecto sin escenas');
if (!existsSync(project.video)) throw new Error('MP4 no existe: ' + project.video);
const probe = execFileSync('ffprobe', ['-v', 'error', '-show_entries',
  'format=duration,size', '-show_entries', 'stream=codec_name,width,height',
  '-of', 'default=noprint_wrappers=1', project.video], { encoding: 'utf8' });
console.log(probe);
if (!probe.includes('width=720') || !probe.includes('height=1280')) throw new Error('No es 720x1280');
console.log(`OK persistencia: proyecto "${project.idea}" reabierto, MP4 ${statSync(project.video).size} bytes`);
