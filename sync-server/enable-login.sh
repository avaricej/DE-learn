#!/usr/bin/env bash
# Add password login to an existing de-learn-sync v1-v3 installation only.
set +x
set -Eeuo pipefail
umask 077
die(){ echo "СТОП. $*" >&2; exit 1; }
root=/opt/de-learn-sync
name=de-learn-sync
src=$(cd -- "$(dirname -- "$0")" && pwd -P)
[[ $EUID == 0 && $(pwd -P) == "$root" && $src == "$root/auto-v4" ]] || die 'Проверь папку и права.'
exec 9<.
flock -n 9 || die 'Сейчас идёт другая операция.'
[[ -f api.mjs && ! -L api.mjs && -f private/checksums && -f credentials/devices && -d data ]] || die 'Сначала установи сервис синхронизации.'
sha256sum --status -c private/checksums || die 'Проверь ключи сервиса.'
[[ $(docker inspect -f '{{index .Config.Labels "org.de-learn.role"}} {{.State.Running}}' "$name") == 'progress true' ]] || die 'Не найден работающий сервис синхронизации.'
mount=$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/app/api.mjs"}}{{.Source}} {{.RW}}{{end}}{{end}}' "$name")
[[ "$mount" == "$root/api.mjs false" ]] || die 'Неожиданное подключение API.'
docker exec "$name" cat /app/api.mjs | cmp -s - api.mjs || die 'Разные версии на диске и в контейнере.'
image=$(docker inspect -f '{{.Image}}' "$name")
origin='https://avaricej.github.io'
probe(){
  curl -fsS --noproxy '*' --max-time 8 --resolve sync.sqlka.ru:443:127.0.0.1 \
    -H "Origin: $origin" "https://sync.sqlka.ru/$1"
}
active(){
  probe health | grep -q '"ok":true' &&
  probe v1/login | grep -q '"v":1' &&
  [[ $(curl -sS --noproxy '*' --max-time 8 --resolve sync.sqlka.ru:443:127.0.0.1 \
    -o /dev/null -w '%{http_code}' https://sync.sqlka.ru/v1/today) == 401 ]]
}
if cmp -s "$src/api.mjs" api.mjs && [[ -f credentials/login.json ]]; then
  active || die 'Уже установлено. Проверь bash manage.sh status.'
  echo 'OK. Вход по паролю уже включён.'
  exit 0
fi
echo '7ac8f7701b919939cec708c27afba914faa5115023a9223e72b017adb46f9df6  api.mjs' | sha256sum --check --status - || die 'Версия API отличается. Изменений нет.'
[[ ! -e credentials/login.json && ! -L credentials/login.json ]] || die 'Файл входа уже существует.'
probe health | grep -q '"ok":true' || die 'Нет ответа от сервиса синхронизации.'
state=$(mktemp -d private/auto-XXXXXXXX)
cp -p -- api.mjs "$state/before.mjs"
curl -fsS --max-time 45 --max-filesize 4000000 \
  'https://avaricej.github.io/DE-learn/today/lessons.dat' -o "$state/lessons.dat"
nodebox(){
  docker run --rm -i --user 10001:10001 --network none --read-only --cap-drop ALL \
    --security-opt no-new-privileges --memory 128m --memory-swap 128m --cpus 0.5 --pids-limit 40 \
    --log-driver none "$image" node "$@"
}
nodebox --input-type=module --check <"$src/api.mjs"
unset pass
IFS= read -rs -p 'Введи текущий пароль DE-learn и нажми Enter (символы не видны): ' pass </dev/tty
printf '\n' >/dev/tty
[[ -n $pass ]] || die 'Пароль не введён.'
{ printf '%s\n' "$pass"; cat private/key "$state/lessons.dat"; } |
  nodebox --input-type=module -e "$(<"$src/enroll.mjs")" enroll setup >"$state/login.json"
unset pass
[[ -s "$state/login.json" ]] || die 'Не удалось подготовить вход.'
docker exec "$name" node /app/api.mjs backup "before-$(basename "$state").sqlite" >/dev/null
cmp -s "$state/before.mjs" api.mjs || die 'API изменился. Установка отменена.'
recover(){
  local rc=$?
  trap - EXIT INT TERM HUP
  if (( rc != 0 )); then
    echo "Сбой. Восстанавливаю предыдущий API из $state/before.mjs" >&2
    if cat "$state/before.mjs" >api.mjs && cmp -s "$state/before.mjs" api.mjs; then
      if [[ -f credentials/login.json ]] && cmp -s credentials/login.json "$state/login.json"; then
        mv -- credentials/login.json "$state/failed-login.json"
      fi
      docker restart -t 8 "$name" >/dev/null || echo 'Проверь контейнер de-learn-sync.' >&2
    else
      echo 'Проверь файл api.mjs и его резервную копию.' >&2
    fi
  fi
  exit "$rc"
}
trap recover EXIT
trap 'exit 1' INT TERM HUP
install -o root -g 10001 -m 0440 "$state/login.json" credentials/login.json
# In-place copy preserves the inode of the read-only single-file bind mount.
cat "$src/api.mjs" >api.mjs
cmp -s "$src/api.mjs" api.mjs
docker restart -t 8 "$name" >/dev/null
sleep 2
active || die 'Проверка API после перезапуска не пройдена.'
trap - EXIT INT TERM HUP
echo 'OK. Вход по паролю включён. Прогресс без входа закрыт.'
echo "Предыдущий API и резервная копия базы: $state/before.mjs и data/before-$(basename "$state").sqlite"
