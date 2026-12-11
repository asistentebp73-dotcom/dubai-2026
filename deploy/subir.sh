#!/usr/bin/env bash
# Sube la oficina al servidor y la (re)arranca. Desde tu computadora, en Git Bash:
#
#   bash deploy/subir.sh IP_DEL_SERVIDOR --primera-vez   ← la primera vez (lleva tus datos y la llave de Google)
#   bash deploy/subir.sh IP_DEL_SERVIDOR                 ← cada actualización (solo el código)
#
# Opciones:
#   --dominio otro.dominio   (por defecto oficina.pymia.lat)
#   --pisar-datos            con --primera-vez, reemplaza los datos que ya haya en el servidor
#
# Sube el último commit (no los cambios sin commitear). Los datos del servidor
# (/opt/pymia/datos) nunca se tocan en una actualización: desde que la oficina
# vive allá, lo que produce el equipo queda allá.
set -euo pipefail
cd "$(dirname "$0")/.."

IP="${1:-}"
[ -z "$IP" ] && { echo "Uso: bash deploy/subir.sh IP_DEL_SERVIDOR [--primera-vez] [--dominio X] [--pisar-datos]"; exit 1; }
shift
PRIMERA=0; PISAR=0; DOMINIO="oficina.pymia.lat"
while [ $# -gt 0 ]; do
  case "$1" in
    --primera-vez) PRIMERA=1 ;;
    --pisar-datos) PISAR=1 ;;
    --dominio) DOMINIO="$2"; shift ;;
    *) echo "Opción desconocida: $1"; exit 1 ;;
  esac
  shift
done
SSH="ssh -o ConnectTimeout=15 root@$IP"

echo "▶ Conectando con $IP…"
$SSH "test -d /opt/pymia/datos" || { echo "✘ El servidor no está preparado. Corré primero: ssh root@$IP 'bash -s' < deploy/preparar-servidor.sh"; exit 1; }

if [ -n "$(git status --porcelain -- . ':!next-env.d.ts')" ]; then
  echo "⚠ Hay cambios sin commitear: se sube el último commit ($(git log -1 --format='%h %s'))."
fi

if [ "$PRIMERA" = 1 ]; then
  if $SSH "test -f /opt/pymia/datos/acceso.json" && [ "$PISAR" = 0 ]; then
    echo "✘ El servidor ya tiene datos de la oficina. Para reemplazarlos con los de esta computadora, agregá --pisar-datos."
    exit 1
  fi
  [ -f .data/acceso.json ] || { echo "✘ No hay contraseña local. Creala con: npm run clave"; exit 1; }

  echo "▶ Subiendo tus datos (contraseña, llaves, publicaciones)…"
  TMP="$(mktemp -d)"
  trap 'rm -rf "$TMP"' EXIT
  cp -r .data/. "$TMP/"
  # En el servidor, la cuenta de servicio de Google está en /secretos/vertex.json.
  LLAVE="$(node -e "process.stdout.write(require('./.data/config.json').vertexKeyFile||'')")"
  if [ -n "$LLAVE" ]; then
    node -e "const f=process.argv[1],c=JSON.parse(require('fs').readFileSync(f,'utf8'));c.vertexKeyFile='/secretos/vertex.json';require('fs').writeFileSync(f,JSON.stringify(c,null,2))" "$TMP/config.json"
  fi
  tar -czf - -C "$TMP" . | $SSH "rm -rf /opt/pymia/datos/* && tar -xzf - -C /opt/pymia/datos && chown -R 1000:1000 /opt/pymia/datos && chmod -R go-rwx /opt/pymia/datos"

  if [ -n "$LLAVE" ]; then
    [ -f "$LLAVE" ] || { echo "✘ No encuentro la cuenta de servicio en $LLAVE"; exit 1; }
    echo "▶ Subiendo la cuenta de servicio de Google (solo al servidor, nunca al repositorio)…"
    $SSH "cat > /opt/pymia/secretos/vertex.json && chown 1000:1000 /opt/pymia/secretos/vertex.json && chmod 600 /opt/pymia/secretos/vertex.json" < "$LLAVE"
  fi
fi

echo "▶ Subiendo el código ($(git log -1 --format='%h'))…"
git archive --format=tar.gz HEAD | $SSH "rm -rf /opt/pymia/app.nueva && mkdir -p /opt/pymia/app.nueva && tar -xzf - -C /opt/pymia/app.nueva"
$SSH "echo 'DOMINIO=$DOMINIO' > /opt/pymia/app.nueva/deploy/.env && rm -rf /opt/pymia/app.vieja && { [ -d /opt/pymia/app ] && mv /opt/pymia/app /opt/pymia/app.vieja || true; } && mv /opt/pymia/app.nueva /opt/pymia/app"

echo "▶ Compilando y arrancando (la primera vez tarda unos minutos)…"
$SSH "cd /opt/pymia/app && docker compose -f deploy/docker-compose.prod.yml up -d --build && docker image prune -f >/dev/null"

echo "▶ Comprobando https://$DOMINIO …"
for i in $(seq 1 30); do
  codigo="$(curl -s -o /dev/null -w '%{http_code}' --resolve "$DOMINIO:443:$IP" "https://$DOMINIO/login" || true)"
  [ "$codigo" = 200 ] && break
  sleep 4
done
if [ "$codigo" = 200 ]; then
  echo "✔ Oficina en línea: https://$DOMINIO/agentes-pymia"
  real="$(nslookup "$DOMINIO" 2>/dev/null | awk '/^Address/ {a=$2} END {print a}')"
  if [ "$real" != "$IP" ]; then echo "⚠ El DNS de $DOMINIO todavía no apunta a $IP (ver deploy/LEEME.md, paso 2)."; fi
else
  echo "✘ No respondió con HTTPS (código $codigo). Si el DNS de $DOMINIO todavía no apunta a $IP, Caddy no puede sacar el certificado:"
  echo "   revisá el paso 2 de deploy/LEEME.md y volvé a correr este script. Registros: ssh root@$IP 'cd /opt/pymia/app && docker compose -f deploy/docker-compose.prod.yml logs --tail 50'"
  exit 1
fi
