#!/usr/bin/env bash
# UmbuLab — comando da VPS: umbulab [estado|registo|atualizar|telegram|reparar|parar|iniciar|remover]
set -euo pipefail
DIR=/opt/umbulab-agentes
NOME=umbulab-agentes
[ "$(id -u)" = 0 ] || exec sudo "$0" "$@"
valor() { [ -f "$DIR/.env" ] && sed -n "s/^$1=//p" "$DIR/.env" | head -n1 || true; }
vivo() { [ "$(docker inspect -f '{{.State.Running}}' $NOME 2>/dev/null)" = true ]; }
iniciar() {
  [ -s "$DIR/.env" ] || { echo 'Falta instalar. Use a linha do painel: Planta dos agentes > VPS.'; exit 1; }
  docker rm -f $NOME >/dev/null 2>&1 || true
  docker run -d --name $NOME --restart unless-stopped --init --user 1000:1000 --read-only --cap-drop ALL --security-opt no-new-privileges \
    --memory 256m --cpus 0.5 --pids-limit 64 --log-opt max-size=5m --log-opt max-file=2 --env-file "$DIR/.env" ${TELEGRAM_API:+-e TELEGRAM_API="$TELEGRAM_API"} \
    -v "$DIR/worker.mjs:/app/worker.mjs:ro" -v "$DIR/data:/data" \
    --health-cmd "node -e \"process.exit(Date.now()-require('fs').statSync('/data/alive').mtimeMs<600000?0:1)\"" --health-interval 2m --health-start-period 2m \
    node:22-alpine node /app/worker.mjs >/dev/null
}
case "${1:-estado}" in
  # A chave vai por entrada padrão, para não aparecer na lista de processos do curl.
  _bot) printf 'url = "%s/bot%s/getMe"\n' "${TELEGRAM_API:-https://api.telegram.org}" "$(printf '%s' "${2:-}" | tr -dc 'A-Za-z0-9:_-')" | curl -s -m 20 -K - | sed -n 's/.*"username":"\([A-Za-z0-9_]*\)".*/\1/p' ;;
  _vivo) vivo ;;
  _dono) grep -q '"owner":[0-9]' "$DIR/data/state.json" 2>/dev/null ;;
  estado|status)
    if vivo; then echo "Agentes: a trabalhar ($(docker inspect -f '{{.State.Health.Status}}' $NOME 2>/dev/null))"; else echo 'Agentes: parados. Escreva: umbulab iniciar'; fi
    "$0" _dono && echo 'Telegram: ligado' || echo 'Telegram: falta abrir o link. Escreva: umbulab telegram'
    docker logs --tail 5 $NOME 2>&1 || true
    echo; echo 'Comandos: umbulab estado | registo | atualizar | telegram | reparar | parar | iniciar | remover' ;;
  registo|logs) docker logs --tail 100 $NOME ;;
  iniciar) iniciar; echo 'Agentes ligados.' ;;
  parar) docker stop $NOME >/dev/null; echo 'Agentes parados. Para voltar: umbulab iniciar' ;;
  atualizar|reparar) curl -fsSL "$(valor SITE_URL)/agentes/instalar.sh" -o "$DIR/instalar.sh"; exec env UMBULAB_SITE="$(valor SITE_URL)" bash "$DIR/instalar.sh" ;;
  telegram)
    if [ "${2:-}" = trocar ]; then
      # Novo bot ou novo dono: esquece os dois e pede a chave outra vez.
      sed -i 's/^TELEGRAM_TOKEN=.*/TELEGRAM_TOKEN=/; s/^LINK_CODE=.*/LINK_CODE=/' "$DIR/.env"; docker stop $NOME >/dev/null 2>&1 || true; rm -f "$DIR/data/state.json"; exec "$0" reparar
    fi
    BOT="$("$0" _bot "$(valor TELEGRAM_TOKEN)")"; [ -n "$BOT" ] || { echo 'O Telegram não reconhece o bot. Escreva: umbulab telegram trocar'; exit 1; }
    "$0" _dono && echo "Ligado ao bot @$BOT. Para mudar de bot ou de dono: umbulab telegram trocar" || echo "Abra no celular: https://t.me/$BOT?start=$(valor LINK_CODE)" ;;
  remover)
    printf 'Apaga o programa e a ligação ao Telegram desta VPS. Os seus pedidos continuam no painel. Escreva SIM para continuar: '; read -r R </dev/tty
    [ "$R" = SIM ] || { echo 'Nada foi apagado.'; exit 0; }
    docker rm -f $NOME >/dev/null 2>&1 || true; rm -rf /opt/umbulab-agentes; rm -f /usr/local/bin/umbulab; echo 'Removido. Desligue também a VPS no painel.' ;;
  *) echo 'Não conheço esse comando. Escreva só: umbulab'; exit 1 ;;
esac
