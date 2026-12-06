# Agentes Pymia.Lat — notas para Claude Code

App Next.js que muestra la oficina de agentes de Pymia.Lat (torre PYMIA.LAT) en `/agentes-pymia`.

- **Torre y personajes:** `src/app/agentes-pymia/TowerCanvas.tsx`. El canvas ocupa toda la pantalla: `public/pymia/dubai-skyline.webp` de fondo y, al centro, `public/pymia/torre-real.webp` (1508×2195), cinco plantas realistas generadas con Nano Banana y apiladas. Las coordenadas son fracciones de la torre: los pisos están en `FLOOR_Y` y las zonas en `ZONES` (`equipo.ts`). Para cambiar una planta, regenérala con el mismo encuadre (caja recortada, de frente) y vuelve a medir sus zonas.
- **Catálogo (fuente única):** `src/data/catalogo-pymia.json` define a los 21 expertos de Pymia.Lat (más DIANA y MINERVA, la puerta de entrada, fuera del conteo), sus problemas y los equipos para problemas complejos. La web pymia.lat usa una copia idéntica: nombres, áreas y la cifra 21 se cambian solo ahí. `src/lib/catalogo.ts` lo lee; `equipo.ts` solo decide en qué piso trabaja cada uno (`LUGAR`), y `fichas.ts` y el chat toman de ahí el rol y el problema.
- **Equipo:** `equipo.ts` (nombre, área, lámina, zona) y `fichas.ts` (rol, voz de ElevenLabs y habilidades). Sus datos vienen de `AgentesIA/demo-agente-social/agentes.json`. No traigas las `instrucciones` de cada agente: el repositorio es público.
- **Chat:** `ChatModal.tsx` llama a `/api/chat` (SDK de Claude, streaming) y a `/api/tts` (ElevenLabs).
- **Vertex AI:** `src/lib/vertex.ts`. El cerebro es Claude en Vertex (`cerebro: "vertex"`, región `vertexRegion`, por defecto `global`) con la cuenta de servicio de `vertexKeyFile` (ruta en `.data/config.json`; el JSON nunca se copia al proyecto). Con Vertex, todos los agentes tienen las herramientas `generar_imagen` (Gemini 2.5 Flash Image) y `generar_video` (Veo 3.1 Fast, 720p, sin audio). Lo generado va a `.data/generados/` y lo sirve `/api/media/[nombre]`; en el chat llega como `[[imagen:url]]` / `[[video:url]]`.
- **Llaves:** `src/lib/config.ts` las guarda en `.data/config.json` (ignorado por git, permisos 600). Nunca las devuelvas enteras al navegador.
- **Sesiones en vivo:** `/api/agentes-pymia/agents-stream` lee los `.jsonl` de `CLAUDE_JSONL_DIR`.
- **Sprites:** `public/pymia/chars/char_0.png` a `char_5.png` (7 columnas × 3 filas; fila 0 de frente, 1 de espaldas, 2 de perfil).
