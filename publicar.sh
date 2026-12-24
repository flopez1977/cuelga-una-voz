#!/bin/bash
# Publica web/ en la rama gh-pages, encima de lo que haya (GitHub añade commits propios al tocar el dominio).
set -e; cd "$(dirname "$0")"
git diff --quiet HEAD -- web || { echo "Hay cambios sin commit en web/"; exit 1; }
git fetch -q origin gh-pages
c=$(git commit-tree "HEAD:web" -p FETCH_HEAD -m "Publica $(git rev-parse --short HEAD)")
git push -q origin "$c:refs/heads/gh-pages" && echo "Publicado"
