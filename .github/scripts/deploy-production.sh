#!/usr/bin/env bash

set -Eeuo pipefail

release_id="${1:-}"
deploy_root="${HOME}/deployments"
incoming_archive="${deploy_root}/incoming/${release_id}.tar.gz"
release_root="${deploy_root}/releases/${release_id}"
web_root="${HOME}/public_html"
api_root="${web_root}/api"
backup_root="${HOME}/deployment-backups"

if [[ ! "${release_id}" =~ ^[0-9a-f]{40}$ ]]; then
  echo "Identificador de despliegue no valido" >&2
  exit 2
fi

case "${incoming_archive}" in
  "${HOME}"/deployments/incoming/*.tar.gz) ;;
  *) echo "Ruta de archivo insegura" >&2; exit 2 ;;
esac

case "${release_root}" in
  "${HOME}"/deployments/releases/*) ;;
  *) echo "Ruta de release insegura" >&2; exit 2 ;;
esac

test -f "${incoming_archive}"
test -d "${web_root}"
test -f "${api_root}/artisan"

mkdir -p "${deploy_root}/releases" "${backup_root}"
mkdir "${release_root}"
tar -xzf "${incoming_archive}" -C "${release_root}"

test -f "${release_root}/frontend/index.html"
test -f "${release_root}/backend/artisan"
test -f "${release_root}/backend/vendor/autoload.php"
test ! -e "${release_root}/backend/.env"

timestamp="$(date -u +%Y%m%dT%H%M%SZ)"
backup_file="${backup_root}/${timestamp}-${release_id}.tar.gz"

umask 077
tar -czf "${backup_file}" -C "${web_root}" .

app_was_lowered=0
restore_application() {
  if [[ "${app_was_lowered}" -eq 1 ]]; then
    (cd "${api_root}" && php artisan up) || true
  fi
}
trap restore_application EXIT

cd "${api_root}"
php artisan down --retry=60 || true
app_was_lowered=1
cd "${HOME}"

# El paquete nunca contiene .env ni storage, por lo que los datos y secretos
# propios del servidor se conservan. Se superpone el codigo sin ejecutar
# migraciones automaticamente.
cp -a "${release_root}/backend/." "${api_root}/"

# Primero se publican los assets con hash y al final index.html. Asi el HTML
# nuevo nunca apunta a archivos que aun no existen.
find "${release_root}/frontend" -mindepth 1 -maxdepth 1 ! -name index.html \
  -exec cp -a {} "${web_root}/" \;
cp -a "${release_root}/frontend/index.html" "${web_root}/index.html"

chmod -R u+rwX "${api_root}/storage" "${api_root}/bootstrap/cache"

# Una aplicacion en produccion no debe revelar trazas ni configuracion interna.
if grep -Eq '^APP_DEBUG=(true|1|yes|on)$' "${api_root}/.env"; then
  cp -p "${api_root}/.env" "${api_root}/.env.before-debug-hardening"
  sed -i 's/^APP_DEBUG=.*/APP_DEBUG=false/' "${api_root}/.env"
fi

cd "${api_root}"
php artisan optimize:clear
php artisan up
app_was_lowered=0
cd "${HOME}"

printf '%s\n' "${release_id}" > "${deploy_root}/current-release"
rm -f "${incoming_archive}"

curl --fail --silent --show-error --retry 5 --retry-delay 3 \
  --max-time 20 https://saunavidasalud.com/ > /dev/null

# Conserva respaldos por 30 dias. La ruta esta fija y aislada de public_html.
find "${backup_root}" -maxdepth 1 -type f -name '*.tar.gz' -mtime +30 -delete

echo "Despliegue ${release_id} completado"

