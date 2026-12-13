#!/usr/bin/env bash
set -euo pipefail
gitleaks_bin="${1:-gitleaks}"
hook="$(pwd)/.githooks/pre-commit"
dir="$(mktemp -d)"
trap 'rm -rf "$dir"' EXIT
cd "$dir"
git init -q
git config user.email test@example.invalid
git config user.name 'Prueba S01'
printf 'archivo inocuo\n' > limpio.txt
git add limpio.txt
git commit -qm inicial
sufijo="$(openssl rand -hex 24)"
printf 'api_key = "sk_live_%s"\n' "$sufijo" > prueba.txt
git add prueba.txt
mkdir -p .git/hooks
cp "$hook" .git/hooks/pre-commit
chmod +x .git/hooks/pre-commit
export PATH="$(dirname "$gitleaks_bin"):$PATH"
set +e
git commit -qm secreto > bloqueo.txt 2>&1
bloqueo=$?
set -e
if [ "$bloqueo" -eq 0 ]; then echo "El hook no bloqueó el commit"; exit 1; fi
set +e
"$gitleaks_bin" git --staged --redact=100 --no-banner > resultado.txt 2>&1
estado=$?
set -e
if [ "$estado" -ne 1 ]; then echo 'Falló la prueba de detección'; exit 1; fi
if grep -q "$sufijo" resultado.txt bloqueo.txt; then echo 'Falló la redacción'; exit 1; fi
git reset -q HEAD -- prueba.txt
if ! "$gitleaks_bin" git --staged --redact=100 --no-banner --log-level error; then echo 'Falló la prueba sin secreto'; exit 1; fi
echo 'Detección, bloqueo de commit y redacción verificados con dato ficticio.'
