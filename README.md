# Agentes Pymia.Lat

La oficina de agentes de IA de Pymia.Lat: una torre realista en Dubái (PYMIA.LAT) con el equipo de agentes trabajando en sus pisos. Al hacer clic en un agente, sube en ascensor a tu oficina y ahí se abre su chat, con Claude como cerebro y ElevenLabs como voz.

![Torre PYMIA.LAT](public/pymia/torre-real.webp)

## Qué hace

- Muestra la torre: tu oficina arriba y cinco plantas con los 23 agentes (DIANA, MINERVA y los 21 expertos), cada uno con su nombre y su área.
- **Chat por agente:** Claude responde con el rol del agente. Tiene voz (ElevenLabs), dictado por micrófono, adjuntos de texto y atajos según sus habilidades.
- **⚙ Ajustes:** llaves de Claude, ElevenLabs y Composio, cada una con su prueba. Se guardan en el servidor, en `.data/config.json`, fuera de git.
- **🏠 Home office:** un community manager (HERMES) y seis especialistas en redes (LinkedIn, Instagram, TikTok, YouTube, Facebook, X) que reportan a ATHENA. Arman el plan semanal, escriben cada pieza con investigación y fuentes, pasan un chequeo de datos independiente y la rúbrica de HERMES antes de llegar al dueño. También redactan los newsletters de LinkedIn.
- **📥 Bandeja:** lo que los agentes escalan al dueño (solo urgencias o temas relevantes).
- **En vivo:** lee las sesiones de Claude Code y hace aparecer en el estudio a cada subagente mientras trabaja.

## Arrancar en local

```bash
npm install
npm run clave   # crea la contraseña de la oficina (mínimo 10 caracteres)
echo "CLAUDE_JSONL_DIR=$HOME/.claude/projects/<carpeta-del-proyecto>" > .env.local
npm run dev
```

Abre `http://localhost:3000`, entra con tu contraseña, abre **⚙ Ajustes** y guarda la llave de Claude.

`CLAUDE_JSONL_DIR` es la carpeta donde Claude Code guarda las sesiones del proyecto que quieres ver en vivo: la ruta del proyecto con `/` cambiado por `-` (por ejemplo `/Users/ana/web` → `-Users-ana-web`).

## Voz con ElevenLabs

1. En **⚙ Ajustes → ElevenLabs**, guarda tu llave (con permiso para *Agents* y *Text to Speech*).
2. En **👥 Voz de cada agente**, elige para cada uno:
   - **Voz (🔊):** con la que lee sus respuestas del chat.
   - **Agente en vivo (📞):** el agente de ElevenLabs con el que se habla por micrófono. Elige uno de tu cuenta o pulsa **CREAR**: se abre el chat del agente con el panel **⚙ VOZ** para crearlo desde aquí (voz, primer mensaje e instrucciones).
3. En el chat del agente aparece **📞 LLAMAR**. La transcripción de la llamada queda escrita en el chat.

Las voces y agentes elegidos se guardan en `.data/config.json`, junto a las llaves: cada persona configura los suyos.

## Con Docker

Ajusta `CLAUDE_JSONL_DIR` en `docker-compose.yml` y ejecuta `docker compose up -d --build`.

## Seguridad

Toda la oficina pide contraseña: las páginas, la API (llaves, chat, voz) y las imágenes generadas. Sin sesión, las páginas llevan a `/login` y la API responde 401.

- La contraseña se crea o se cambia solo desde la consola del servidor: `npm run clave`. Cambiarla cierra todas las sesiones abiertas.
- Se guarda como hash scrypt en `.data/acceso.json`, fuera de git.
- La sesión dura 30 días, en una cookie firmada que el navegador no puede leer.
- Cinco intentos fallidos desde la misma IP la bloquean 15 minutos.
- Publícala siempre con HTTPS: en producción la cookie solo viaja cifrada.

## Estructura

```
src/app/
├── agentes-pymia/
│   ├── TowerCanvas.tsx   ← la torre y los personajes
│   ├── ChatModal.tsx     ← el chat de cada agente
│   ├── AjustesModal.tsx  ← las llaves de API y sus pruebas
│   ├── HomeOffice.tsx    ← equipo de redes, plan, publicaciones, newsletters
│   ├── Bandeja.tsx       ← lo que se escala al dueño
│   ├── equipo.ts         ← quién es quién y dónde trabaja
│   └── fichas.ts         ← rol, voz y habilidades de cada agente
└── api/
    ├── agentes-pymia/agents-stream/  ← sesiones de Claude Code en vivo
    ├── chat/    ← el cerebro (Claude)
    ├── tts/     ← la voz (ElevenLabs)
    └── config/  ← guardar y probar las llaves
```

## Créditos

- Hecho con Next.js, TypeScript y el SDK de Claude.

## Licencia

MIT — ver [LICENSE](LICENSE).

La torre, las personas y el skyline de Dubái son imágenes generadas con IA (Gemini 2.5 Flash Image en Vertex AI).
