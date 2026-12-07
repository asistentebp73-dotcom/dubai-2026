#!/usr/bin/env bash
# Prepara un droplet nuevo de DigitalOcean (Ubuntu 24.04) para la oficina.
# Se corre UNA vez, desde tu computadora (Git Bash):
#
#   ssh root@IP_DEL_SERVIDOR 'bash -s' < deploy/preparar-servidor.sh
#
# Instala Docker, abre solo los puertos 22, 80 y 443, frena los intentos de
# entrar por SSH, activa las actualizaciones de seguridad automáticas, suma
# memoria de intercambio (para compilar) y crea las carpetas de la oficina.
set -euo pipefail

echo "▶ Actualizando el sistema…"
export DEBIAN_FRONTEND=noninteractive
apt-get update -q
apt-get upgrade -yq
apt-get install -yq ca-certificates curl ufw fail2ban unattended-upgrades

echo "▶ Actualizaciones de seguridad automáticas…"
dpkg-reconfigure -f noninteractive unattended-upgrades

echo "▶ Docker…"
if ! command -v docker >/dev/null; then
  curl -fsSL https://get.docker.com | sh
fi
systemctl enable --now docker

echo "▶ Firewall: solo SSH, HTTP y HTTPS…"
ufw default deny incoming
ufw default allow outgoing
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw allow 443/udp
ufw --force enable

echo "▶ SSH solo con llave (sin contraseña) y fail2ban…"
sed -i 's/^#\?PasswordAuthentication .*/PasswordAuthentication no/' /etc/ssh/sshd_config
mkdir -p /etc/ssh/sshd_config.d
echo "PasswordAuthentication no" > /etc/ssh/sshd_config.d/99-sin-clave.conf
systemctl reload ssh || systemctl reload sshd || true
systemctl enable --now fail2ban

echo "▶ Memoria de intercambio (2 GB) para compilar Next.js…"
if ! swapon --show | grep -q /swapfile; then
  fallocate -l 2G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  echo "/swapfile none swap sw 0 0" >> /etc/fstab
fi

echo "▶ Zona horaria de Argentina (el tope diario se reinicia a medianoche de acá)…"
timedatectl set-timezone America/Argentina/Buenos_Aires

echo "▶ Carpetas de la oficina…"
# app: el código (se reemplaza en cada actualización)
# datos: contraseña, llaves, publicaciones (nunca se pisan al actualizar)
# secretos: la cuenta de servicio de Google (solo lectura para el contenedor)
mkdir -p /opt/pymia/app /opt/pymia/datos /opt/pymia/secretos
# El contenedor corre con el usuario node (uid 1000).
chown -R 1000:1000 /opt/pymia/datos /opt/pymia/secretos
chmod 700 /opt/pymia/datos /opt/pymia/secretos

echo ""
echo "✔ Servidor listo. Siguiente paso, desde tu computadora:"
echo "   bash deploy/subir.sh IP_DEL_SERVIDOR --primera-vez"
