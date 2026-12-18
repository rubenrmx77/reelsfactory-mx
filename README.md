# 🎬 ReelsFactory MX

Fábrica de reels verticales **9:16 (720×1280)** para YouTube Shorts, TikTok y Facebook, estilo Code Art: no grabas con cámara ni editas a mano. La app arma el video con plantillas, textos grandes, voz, subtítulos y movimientos.

Código abierto, tuyo, guardado en GitHub. Nada depende de Google AI Studio.

## Cómo se usa (paso a paso)

1. Abre la app en tu teléfono.
2. En **Nuevo reel**, escribe tu marca y elige plantilla: Curiosidades, Fútbol, Carros/motos o Historias.
3. Escribe la idea. Ejemplo: «Por qué la turbina de un avión no se cae».
4. Pulsa **Crear guion por escenas**. La app divide el tema en 4 escenas editables.
5. Revisa el **costo estimado**. Con plantilla y voz del teléfono cuesta **$0.00**. Si activas RunPod, ves el estimado antes y hay un tope de gasto por reel (por defecto $1.50 USD). Nada se genera con costo sin tu aprobación.
6. Pulsa **Vista previa** para verlo y escucharlo.
7. Pulsa **Exportar video 720×1280** y luego **Descargar**. También puedes exportar **carrusel** de imágenes.
8. Todo queda en **Mis reels**: al recargar o cerrar y abrir, tus proyectos y videos siguen ahí.

## Dónde se guardan tus cosas (que no se pierdan)

- **Modo local (ya funciona):** proyectos y videos se guardan en IndexedDB del teléfono/navegador. Sobreviven recargas. Ojo: si borras los datos del navegador, se borran; por eso existe el modo nube.
- **Modo nube (recomendado):** Firebase **Firestore** guarda los proyectos y **Storage** guarda los MP4 de forma permanente, con URL de descarga. Nada vive solo en un disco temporal.

### Conectar Firebase (una sola vez)

1. Entra a [Firebase Console](https://console.firebase.google.com), crea un proyecto (plan gratuito Spark alcanza para empezar).
2. Activa **Firestore Database** y **Storage**.
3. En «Configuración del proyecto → Tus apps → Web», registra la app y copia los valores.
4. Ponlos como variables de entorno en tu servidor (ver `.env.example`): `FIREBASE_API_KEY`, `FIREBASE_AUTH_DOMAIN`, `FIREBASE_PROJECT_ID`, `FIREBASE_STORAGE_BUCKET`, `FIREBASE_MESSAGING_SENDER_ID`, `FIREBASE_APP_ID`.
5. Reglas mínimas de Firestore para uso personal (ajústalas con autenticación antes de abrirlo al público):

```text
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /projects/{id} { allow read, write: if request.auth != null; }
  }
}
```

Nunca pegues claves en el chat ni las subas a GitHub. El archivo `.env` está en `.gitignore`.

### Conectar RunPod (opcional)

RunPod es solo el motor para imágenes o clips con IA. La app funciona sin él a costo $0.

1. Crea tu clave en RunPod Console → Settings → API Keys.
2. Guárdala **solo** como variable de entorno/Secret del servidor: `RUNPOD_API_KEY` (y `RUNPOD_IMAGE_ENDPOINT_ID` si usas endpoint propio).
3. El servidor nunca expone la clave al navegador; solo informa si está configurada.
4. Control de gasto: `MAX_COST_PER_REEL_USD=1.50`. Si el estimado pasa el tope, la app no genera nada.

## Probar en tu computadora o servidor

```bash
npm start          # abre http://localhost:3000
npm run render:demo  # genera output/reel-demo.mp4 (720×1280) sin gastar, con FFmpeg
npm test             # verifica que el proyecto guardado se reabre y el MP4 es válido
```

Requisitos para el render local: Node 18+ y FFmpeg.

## Desplegar para usarlo desde el teléfono

### GitHub Pages (gratis, ya preparado)

La carpeta `docs/` trae la versión estática lista. Para activarla una sola vez:

1. En GitHub abre el repositorio → **Settings → Pages**.
2. En **Build and deployment → Source** elige **Deploy from a branch**.
3. Elige rama **main** y carpeta **/docs**, y pulsa **Save**.
4. En unos minutos la app queda en: https://rubenrmx77.github.io/reelsfactory-mx/

En GitHub Pages la app guarda en el teléfono (IndexedDB) a costo $0. Para guardado permanente en la nube se conecta Firebase como se explica arriba.

Otras opciones, el código es el mismo:

- **Firebase Hosting + Firestore/Storage** (todo en un solo lugar).
- **Cloud Run** con este servidor Node (`npm start`, puerto por `PORT`).
- Cualquier VPS barato con Node y HTTPS.

Importante: para grabar video en el navegador (MediaRecorder) la página debe servirse por **HTTPS** o `localhost`. En Chrome Android exporta MP4; en navegadores sin MP4 exporta WebM y el render con FFmpeg da el MP4 final.

## Estructura

```text
docs/              Versión estática para GitHub Pages (gratis)
public/            App móvil (Nuevo reel, Mis reels, Plantillas, Descargar)
server.mjs         Servidor mínimo + /api/config (sin exponer claves)
scripts/           Render demo con FFmpeg y prueba de persistencia
examples/          Proyecto de ejemplo
.env.example       Variables de entorno (Firebase, RunPod, tope de gasto)
```

## Costos reales

- Construcción y código: $0 (es tuyo, en GitHub).
- Reel con plantilla + voz del teléfono: $0.
- Reel con imágenes IA de RunPod: estimado visible antes de generar, con tope configurable.
- Firebase plan gratuito alcanza para empezar; si crece, pago por uso.
