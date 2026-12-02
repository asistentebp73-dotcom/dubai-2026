# Agentes Intrebu — notas para Claude Code

App Next.js que muestra la oficina de agentes de Intrebu (torre INTREBU HQ) en `/agentes-intrebu`.

- **Torre y personajes:** `src/app/agentes-intrebu/TowerCanvas.tsx`. Las coordenadas son fracciones del fondo `public/intrebu/torre.webp` (1376×956). Los pisos están en `FLOOR_Y` y las zonas en `ZONES` (`equipo.ts`).
- **Equipo:** `equipo.ts` (nombre, área, lámina, zona) y `fichas.ts` (rol, voz de ElevenLabs y habilidades). Sus datos vienen de `AgentesIA/demo-agente-social/agentes.json`. No traigas las `instrucciones` de cada agente: el repositorio es público.
- **Chat:** `ChatModal.tsx` llama a `/api/chat` (SDK de Claude, streaming) y a `/api/tts` (ElevenLabs).
- **Llaves:** `src/lib/config.ts` las guarda en `.data/config.json` (ignorado por git, permisos 600). Nunca las devuelvas enteras al navegador.
- **Sesiones en vivo:** `/api/agentes-intrebu/agents-stream` lee los `.jsonl` de `CLAUDE_JSONL_DIR`.
- **Sprites:** `public/intrebu/chars/char_0.png` a `char_5.png` (7 columnas × 3 filas; fila 0 de frente, 1 de espaldas, 2 de perfil).
