#!/usr/bin/env bash
# Trae a tu computadora una copia de los datos de la oficina (contraseña,
# llaves, publicaciones, newsletters). Desde Git Bash:
#
#   bash deploy/copia-de-seguridad.sh IP_DEL_SERVIDOR
#
# Queda en ~/pymia-copias/oficina-AAAA-MM-DD_HHMM.tar.gz, fuera del repositorio.
# Contiene llaves: guardala como guardarías una contraseña.
set -euo pipefail
IP="${1:?Uso: bash deploy/copia-de-seguridad.sh IP_DEL_SERVIDOR}"
DESTINO="$HOME/pymia-copias"
mkdir -p "$DESTINO"
ARCHIVO="$DESTINO/oficina-$(date +%Y-%m-%d_%H%M).tar.gz"
ssh -o ConnectTimeout=15 "root@$IP" "tar -czf - -C /opt/pymia/datos ." > "$ARCHIVO"
echo "✔ Copia guardada en $ARCHIVO ($(du -h "$ARCHIVO" | cut -f1))"
