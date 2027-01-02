#!/usr/bin/env bash
# UmbuLab — comando da VPS: umbulab [estado|registo|atualizar|automatico|telegram|reparar|parar|iniciar|remover]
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
    "$0" _dono && echo 'Telegram: ligado' || echo 'Telegram: por ligar (opcional). Escreva: umbulab telegram'
    docker logs --tail 5 $NOME 2>&1 || true
    echo; echo 'Comandos: umbulab estado | registo | atualizar | automatico | telegram | reparar | parar | iniciar | remover' ;;
  registo|logs) docker logs --tail 100 $NOME ;;
  iniciar) iniciar; echo 'Agentes ligados.' ;;
  parar) docker stop $NOME >/dev/null; echo 'Agentes parados. Para voltar: umbulab iniciar' ;;
  atualizar|reparar) curl -fsSL "$(valor SITE_URL)/agentes/instalar.sh" -o "$DIR/instalar.sh"; exec env UMBULAB_SITE="$(valor SITE_URL)" bash "$DIR/instalar.sh" ;;
  telegram)
    [ -s "$DIR/.env" ] || { echo 'Falta instalar. Use a linha do painel: Planta dos agentes > VPS.'; exit 1; }
    if [ "${2:-}" = trocar ]; then
      # Novo bot ou novo dono: esquece os dois e pede a chave outra vez.
      sed -i "s/^TELEGRAM_TOKEN=.*/TELEGRAM_TOKEN=/; s/^LINK_CODE=.*/LINK_CODE=$(head -c 18 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 16)/" "$DIR/.env"; docker stop $NOME >/dev/null 2>&1 || true; rm -f "$DIR/data/state.json"
    fi
    TG="$(valor TELEGRAM_TOKEN)"; BOT=''
    if [ -n "$TG" ]; then BOT="$("$0" _bot "$TG")"; [ -n "$BOT" ] || { echo 'O Telegram não reconhece o bot. Escreva: umbulab telegram trocar'; exit 1; }
    else
      { : </dev/tty; } 2>/dev/null || { echo 'Abra o terminal da VPS e escreva lá: umbulab telegram'; exit 1; }
      echo 'No Telegram, abra @BotFather, envie /newbot e copie a chave que ele devolve.'
      for _ in 1 2 3; do
        printf 'Cole a chave e carregue em Enter (não aparece no ecrã): '
        IFS= read -rs TG </dev/tty; echo; TG="$(printf '%s' "$TG" | tr -dc 'A-Za-z0-9:_-')"
        BOT="$("$0" _bot "$TG" || true)"; [ -n "$BOT" ] && break
        echo 'O Telegram não reconheceu essa chave. Confira e tente de novo.'
      done
      [ -n "$BOT" ] || { echo 'Nada mudou. Escreva umbulab telegram para tentar de novo.'; iniciar; exit 1; }
      # printf é interno da bash: a chave não passa pela lista de processos.
      (umask 077; { grep -v '^TELEGRAM_TOKEN=' "$DIR/.env"; printf 'TELEGRAM_TOKEN=%s\n' "$TG"; } >"$DIR/.env.novo"); mv "$DIR/.env.novo" "$DIR/.env"
      iniciar
    fi
    if "$0" _dono; then echo "Ligado ao bot @$BOT. Para mudar de bot ou de dono: umbulab telegram trocar"; exit 0; fi
    printf '\nAbra este link no celular e carregue em "Iniciar":\n\n  https://t.me/%s?start=%s\n\nSó o primeiro a abrir este link fica dono do bot. Não o partilhe.\nÀ espera' "$BOT" "$(valor LINK_CODE)"
    for _ in $(seq 1 60); do "$0" _dono && break; printf '.'; sleep 3; done; echo
    "$0" _dono && echo 'Telegram ligado. Envie /empresa para apresentar o seu negócio.' || echo 'Ainda não abriu o link. Pode abri-lo mais tarde, continua a valer.' ;;
  automatico)
    case "${2:-}" in
      desligar) rm -f /etc/cron.d/umbulab-agentes; touch "$DIR/sem-automatico"; echo 'Atualização automática desligada.' ;;
      ligar) [ -d /etc/cron.d ] || { echo 'Este sistema não tem cron.'; exit 1; }; rm -f "$DIR/sem-automatico"; printf '17 4 * * * root %s/umbulab _noite >/dev/null 2>&1\n' "$DIR" >/etc/cron.d/umbulab-agentes; chmod 644 /etc/cron.d/umbulab-agentes; echo 'Atualiza-se sozinho todas as noites, às 4:17.' ;;
      *) [ -f /etc/cron.d/umbulab-agentes ] && echo 'Ligada. Para desligar: umbulab automatico desligar' || echo 'Desligada. Para ligar: umbulab automatico ligar' ;;
    esac ;;
  # Só troca o programa dos agentes (isolado, sem root). Se a versão nova não arrancar, volta à anterior.
  _noite)
    curl -fsSL -m 60 "$(valor SITE_URL)/agentes/worker.mjs" -o "$DIR/worker.novo" || exit 0
    if cmp -s "$DIR/worker.novo" "$DIR/worker.mjs"; then rm -f "$DIR/worker.novo"; echo 'Já está na versão mais recente.'; exit 0; fi
    chmod 644 "$DIR/worker.novo"
    head -n1 "$DIR/worker.novo" | grep -q 'UmbuLab' && docker run --rm --network none -v "$DIR/worker.novo:/t/worker.mjs:ro" node:22-alpine node --check /t/worker.mjs >/dev/null 2>&1 || { rm -f "$DIR/worker.novo"; echo 'Versão nova recusada: arquivo inválido.'; exit 1; }
    cp -p "$DIR/worker.mjs" "$DIR/worker.anterior"; mv "$DIR/worker.novo" "$DIR/worker.mjs"; iniciar; sleep 15
    if vivo && [ "$(docker inspect -f '{{.RestartCount}}' $NOME)" = 0 ]; then echo 'Atualizado.'; else cp -p "$DIR/worker.anterior" "$DIR/worker.mjs"; iniciar; echo 'A versão nova não arrancou. Voltei à anterior.'; exit 1; fi ;;
  remover)
    printf 'Apaga o programa e a ligação ao Telegram desta VPS. Os seus pedidos continuam no painel. Escreva SIM para continuar: '; read -r R </dev/tty
    [ "$R" = SIM ] || { echo 'Nada foi apagado.'; exit 0; }
    docker rm -f $NOME >/dev/null 2>&1 || true; rm -f /usr/local/bin/umbulab /etc/cron.d/umbulab-agentes; rm -rf /opt/umbulab-agentes; echo 'Removido. Desligue também a VPS no painel.' ;;
  *) echo 'Não conheço esse comando. Escreva só: umbulab'; exit 1 ;;
esac
