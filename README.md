# Agentes Intrebu

La oficina de agentes de IA de Intrebu: una torre en pixel art (INTREBU HQ) con el equipo de agentes trabajando en sus pisos. Al hacer clic en un agente se abre su chat, con Claude como cerebro y ElevenLabs como voz.

![Torre INTREBU HQ](public/intrebu/torre.webp)

## Qué hace

- Muestra la torre de cinco plantas con los 15 agentes, cada uno con su nombre y su área.
- **Chat por agente:** Claude responde con el rol del agente. Tiene voz (ElevenLabs), dictado por micrófono, adjuntos de texto y atajos según sus habilidades.
- **⚙ Ajustes:** llaves de Claude, ElevenLabs y Composio, cada una con su prueba. Se guardan en el servidor, en `.data/config.json`, fuera de git.
- **En vivo:** lee las sesiones de Claude Code y hace aparecer en el estudio a cada subagente mientras trabaja.

## Arrancar en local

```bash
npm install
echo "CLAUDE_JSONL_DIR=$HOME/.claude/projects/<carpeta-del-proyecto>" > .env.local
npm run dev
```

Abre `http://localhost:3000/agentes-intrebu`, entra a **⚙ Ajustes** y guarda la llave de Claude.

`CLAUDE_JSONL_DIR` es la carpeta donde Claude Code guarda las sesiones del proyecto que quieres ver en vivo: la ruta del proyecto con `/` cambiado por `-` (por ejemplo `/Users/ana/web` → `-Users-ana-web`).

## Con Docker

Ajusta `CLAUDE_JSONL_DIR` en `docker-compose.yml` y ejecuta `docker compose up -d --build`.

## Seguridad

Las rutas `/api/config`, `/api/chat` y `/api/tts` no tienen login. Protégelas (por ejemplo con autenticación en el proxy) antes de publicar la web: cualquiera podría cambiar las llaves o gastar los créditos.

## Estructura

```
src/app/
├── agentes-intrebu/
│   ├── TowerCanvas.tsx   ← la torre y los personajes
│   ├── ChatModal.tsx     ← el chat de cada agente
│   ├── AjustesModal.tsx  ← las llaves de API y sus pruebas
│   ├── equipo.ts         ← quién es quién y dónde trabaja
│   └── fichas.ts         ← rol, voz y habilidades de cada agente
└── api/
    ├── agentes-intrebu/agents-stream/  ← sesiones de Claude Code en vivo
    ├── chat/    ← el cerebro (Claude)
    ├── tts/     ← la voz (ElevenLabs)
    └── config/  ← guardar y probar las llaves
```

## Créditos

- Sprites en pixel art basados en [pablodelucca/pixel-agents](https://github.com/pablodelucca/pixel-agents) (MIT).
- Hecho con Next.js, TypeScript y el SDK de Claude.

## Licencia

MIT — ver [LICENSE](LICENSE).
