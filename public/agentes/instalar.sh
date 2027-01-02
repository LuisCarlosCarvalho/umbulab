#!/usr/bin/env bash
# UmbuLab — instala o programa dos agentes na VPS. Pode ser corrido de novo sem perder nada.
# Uso: curl -fsSL https://www.umbulab.com/agentes/instalar.sh | sudo bash -s -- CODIGO
set -euo pipefail

main() {
  local SITE="${UMBULAB_SITE:-https://www.umbulab.com}" DIR=/opt/umbulab-agentes CODE="${1:-}" N=0 TOTAL=7
  passo() { N=$((N + 1)); printf '\n\033[1;32m[%s/%s]\033[0m %s\n' "$N" "$TOTAL" "$1"; }
  ok() { printf '      ok: %s\n' "$1"; }
  parou() { printf '\n\033[1;33mParou:\033[0m %s\n' "$1" >&2; exit 1; }
  valor() { [ -f "$DIR/.env" ] && sed -n "s/^$1=//p" "$DIR/.env" | head -n1 || true; }

  printf '\n\033[1;32mUmbuLab\033[0m  Equipe de agentes na sua VPS\n'

  passo 'Conferir o computador'
  [ "$(id -u)" = 0 ] || parou 'escreva "sudo" antes de "bash" na linha de instalação.'
  [ -r /etc/os-release ] && . /etc/os-release
  case "${ID:-} ${ID_LIKE:-}" in *ubuntu*|*debian*) ok "${PRETTY_NAME:-Linux}" ;; *) command -v docker >/dev/null || parou 'este sistema não é Ubuntu nem Debian. Instale o Docker e corra a linha de novo.' ;; esac
  [ "$(df -Pm / | awk 'NR==2{print $4}')" -ge 1200 ] || parou 'há menos de 1,2 GB livres no disco.'
  [ -n "$CODE" ] || [ -n "$(valor WORKER_TOKEN)" ] || parou 'falta o código. Copie a linha completa em Planta dos agentes > VPS.'

  passo 'Preparar o Docker (não mexe nos seus outros programas)'
  command -v curl >/dev/null || { apt-get update -qq; apt-get install -y -qq curl ca-certificates >/dev/null; }
  if ! command -v docker >/dev/null; then
    echo '      A instalar o Docker. Demora 1 a 3 minutos.'
    export DEBIAN_FRONTEND=noninteractive
    apt-get update -qq && apt-get install -y -qq docker.io >/dev/null || parou 'não foi possível instalar o Docker.'
    systemctl enable --now docker >/dev/null 2>&1 || true
  fi
  docker info >/dev/null 2>&1 || parou 'o Docker está instalado mas não está a trabalhar. Escreva: systemctl start docker'
  ok "$(docker --version)"

  passo 'Baixar o programa'
  install -d -m 700 "$DIR"
  install -d -m 700 -o 1000 -g 1000 "$DIR/data"
  curl -fsSL "$SITE/agentes/worker.mjs" -o "$DIR/worker.novo" || parou 'o site não respondeu. Tente de novo daqui a pouco.'
  curl -fsSL "$SITE/agentes/umbulab.sh" -o "$DIR/umbulab.novo" || parou 'o site não respondeu. Tente de novo daqui a pouco.'
  head -n1 "$DIR/worker.novo" | grep -q 'UmbuLab' && head -n2 "$DIR/umbulab.novo" | grep -q 'UmbuLab' || parou 'o arquivo baixado não é o esperado.'
  docker pull -q node:22-alpine >/dev/null || parou 'não foi possível baixar a base do programa.'
  mv "$DIR/worker.novo" "$DIR/worker.mjs"; chmod 644 "$DIR/worker.mjs"
  mv "$DIR/umbulab.novo" "$DIR/umbulab"; chmod 755 "$DIR/umbulab"
  ln -sf "$DIR/umbulab" /usr/local/bin/umbulab
  ok 'programa no lugar'

  passo 'Ligar o seu bot do Telegram'
  local TG; TG="$(valor TELEGRAM_TOKEN)"
  local LINK; LINK="$(valor LINK_CODE)"
  local BOT=''
  [ -n "$TG" ] && BOT="$("$DIR/umbulab" _bot "$TG" || true)"
  if [ -n "$BOT" ]; then ok "bot @$BOT já ligado"; else
    { : </dev/tty; } 2>/dev/null || parou 'abra o terminal da VPS e cole a linha lá: é preciso escrever a chave do bot.'
    for _ in 1 2 3; do
      printf '      Cole a chave que o @BotFather lhe deu e carregue em Enter (não aparece no ecrã): '
      IFS= read -rs TG </dev/tty; echo; TG="$(printf '%s' "$TG" | tr -d '[:space:]')"
      BOT="$("$DIR/umbulab" _bot "$TG" || true)"
      [ -n "$BOT" ] && break
      echo '      O Telegram não reconheceu essa chave. Confira e tente de novo.'
    done
    [ -n "$BOT" ] || parou 'a chave do bot não foi aceite. Corra a mesma linha de novo.'
    ok "bot @$BOT"
  fi
  [ -n "$LINK" ] || LINK="$(head -c 18 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 16)"

  passo 'Ligar ao seu painel'
  local KEY; KEY="$(valor WORKER_TOKEN)"
  if [ -n "$CODE" ]; then
    case "$CODE" in *[!A-Za-z0-9-]*) parou 'o código tem caracteres inválidos.' ;; esac
    local R; R="$(curl -sS -m 30 -H 'content-type: application/json' -d "{\"code\":\"$CODE\"}" "$SITE/api/growth-os?action=worker_pair" || true)"
    local NEW; NEW="$(printf '%s' "$R" | sed -n 's/.*"token":"\(uw_[A-Za-z0-9_-]*\)".*/\1/p')"
    if [ -n "$NEW" ]; then KEY="$NEW"; elif [ -n "$KEY" ]; then echo '      aviso: código já usado ou expirado. Continuo com a ligação que já existia.'; else parou 'código inválido ou expirado. Crie uma linha nova no painel.'; fi
  fi
  (umask 077; printf 'SITE_URL=%s\nWORKER_TOKEN=%s\nTELEGRAM_TOKEN=%s\nLINK_CODE=%s\n' "$SITE" "$KEY" "$TG" "$LINK" >"$DIR/.env.novo")
  mv "$DIR/.env.novo" "$DIR/.env"
  ok 'painel ligado'

  passo 'Ligar os agentes'
  "$DIR/umbulab" iniciar >/dev/null || parou 'o programa não arrancou. Escreva: umbulab registo'
  sleep 4
  "$DIR/umbulab" _vivo || parou 'o programa arrancou e parou. Escreva: umbulab registo'
  ok 'a trabalhar, e volta sozinho se a VPS reiniciar'

  passo 'Falar com o Diretor'
  if "$DIR/umbulab" _dono; then ok 'o seu Telegram já está ligado'; else
    printf '\n      Abra este link no celular e carregue em "Iniciar":\n\n      \033[1mhttps://t.me/%s?start=%s\033[0m\n\n      Só o primeiro a abrir este link fica dono do bot. Não o partilhe.\n' "$BOT" "$LINK"
    printf '      À espera'
    for _ in $(seq 1 60); do "$DIR/umbulab" _dono && break; printf '.'; sleep 3; done; echo
    if "$DIR/umbulab" _dono; then ok 'Telegram ligado'; else echo '      aviso: ainda não abriu o link. Pode abri-lo mais tarde, continua a valer.'; fi
  fi
  printf '\n\033[1;32mPronto.\033[0m A sua equipe trabalha 24 horas. Para ver o estado, escreva: umbulab\n\n'
}
main "$@"
