#!/usr/bin/env bash
# Run on the Linux host as root. Never run with shell tracing enabled.
set +x
set -Eeuo pipefail
umask 077
dir=/opt/de-learn-sync
cfg=/opt/sqlka/Caddyfile
proxy=sqlcourse-caddy
api=de-learn-sync
net=de-learn-sync-private
owner=org.de-learn.role
host=sync.sqlka.ru
die() { printf 'СТОП. %s\n' "$*" >&2; exit 1; }
[[ $EUID == 0 && $(pwd -P) == "$dir" ]] || die "Нужны root и каталог $dir"
exec 9<.
flock -n 9 || die 'Другая операция ещё не завершена.'

# Read-only checks, including a comparison with the live Caddy admin API.
canonical() {
  python3 -c 'import sys,json,hashlib
print(hashlib.sha256(json.dumps(json.load(sys.stdin),sort_keys=True).encode()).hexdigest())'
}
sqlka_ok() {
  curl -fsS --noproxy '*' --max-time 10 --resolve sqlka.ru:443:127.0.0.1 \
    -o /dev/null https://sqlka.ru/
}
mounted() {
  docker exec "$proxy" cat /etc/caddy/Caddyfile | cmp -s - "$cfg"
}
same_live() {
  local live disk
  live=$(docker exec "$proxy" wget -q -T 5 -O - http://127.0.0.1:2019/config/ | canonical) || return 1
  disk=$(docker exec "$proxy" caddy adapt --config /etc/caddy/Caddyfile --adapter caddyfile | canonical) || return 1
  [[ $live == "$disk" ]]
}
preflight() {
  local need mount
  for need in docker openssl curl python3 cmp sha256sum; do
    command -v "$need" >/dev/null || die "Требуется $need"
  done
  [[ -f $cfg && ! -L $cfg ]] || die "Проверьте путь $cfg"
  mount=$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/etc/caddy/Caddyfile"}}{{.Type}} {{.Source}} {{.RW}}{{end}}{{end}}' "$proxy")
  [[ $mount == "bind $cfg false" ]] || die 'Неожиданное монтирование Caddyfile.'
  mounted || die 'В контейнере и на диске разные Caddyfile.'
  grep -Eq '^sqlka\.ru[[:space:]]*\{' "$cfg" || die 'Не найден основной блок sqlka.ru.'
  if grep -Eiq '^[[:space:]]*import[[:space:]]|\*\.sqlka\.ru' "$cfg"; then
    die 'Есть import или wildcard. Сначала вручную проверьте маршруты.'
  fi
  same_live || die 'Активная конфигурация Caddy отличается от файла или недоступна.'
}
check_dns() {
  python3 - <<'PY'
import socket, sys
def ips(name):
    return {row[4][0] for row in socket.getaddrinfo(name, 443, type=socket.SOCK_STREAM)}
try:
    main, sync = ips("sqlka.ru"), ips("sync.sqlka.ru")
except OSError:
    sys.exit("СТОП. Проверьте DNS для sqlka.ru и sync.sqlka.ru.")
if not sync or not sync.issubset(main):
    sys.exit("СТОП. Проверьте A и AAAA. Все адреса sync.sqlka.ru должны входить в адреса sqlka.ru.")
PY
}
check() {
  preflight
  sqlka_ok || die 'SQLka не отвечает штатно. Установка остановлена.'
  echo 'OK. SQLka доступна, конфигурация совпадает.'
}

# Device tokens are segregated from the shared key. The API never sees the key.
check_files() {
  [[ -f private/checksums && -f private/key && -f credentials/devices && -d data ]] ||
    die 'Файлы неполны. Восстановите из копии. Новые ключи не создавались.'
  sha256sum --status -c private/checksums || die 'Проверьте целостность ключей.'
}
init_files() {
  if [[ -e private || -e credentials || -e data ]]; then
    check_files
    return
  fi
  mkdir -m 700 private credentials data
  openssl rand -hex 32 >private/key
  openssl rand -hex 32 >credentials/devices
  openssl rand -hex 32 >>credentials/devices
  chown 10001:10001 data
  chown root:10001 credentials credentials/devices
  chmod 750 credentials
  chmod 440 credentials/devices
  sha256sum private/key credentials/devices >private/checksums
}
code() {
  check_files
  local line
  case "$1" in
    pc) line=1 ;;
    phone) line=2 ;;
    *) die 'Выберите pc или phone.' ;;
  esac
  printf '%s.%s\n' "$(sed -n "${line}p" credentials/devices)" "$(<private/key)"
}

owned_api() {
  [[ $(docker inspect --type container -f '{{index .Config.Labels "org.de-learn.role"}}' "$api") == progress ]] ||
    die "Имя $api уже занято другим контейнером."
}
owned_net() {
  local props name
  props=$(docker network inspect -f '{{index .Labels "org.de-learn.role"}} {{.Driver}} {{.Internal}}' "$net")
  [[ $props == 'progress bridge true' ]] || die "Неожиданная сеть $net."
  members=$(docker network inspect -f '{{range .Containers}}{{println .Name}}{{end}}' "$net")
  while IFS= read -r name; do
    [[ -z $name || $name == "$api" || $name == "$proxy" ]] || die "Посторонний контейнер в $net"
  done <<<"$members"
}
connected() { grep -Fxq "$proxy" <<<"$members"; }
health() {
  docker exec "$1" wget -q -T 4 -O - "http://$2:8787/health" | grep -q '"ok":true'
}
prepare() {
  check
  [[ -f api.mjs && -s sync.caddy ]] || die 'Нужны api.mjs и sync.caddy.'
  chmod 700 "$dir"
  chmod 644 api.mjs
  init_files
  if ! docker network inspect "$net" >/dev/null 2>&1; then
    docker network create --driver bridge --internal --label "$owner=progress" "$net" >/dev/null
  fi
  owned_net
  if docker inspect --type container "$api" >/dev/null 2>&1; then
    owned_api
    if [[ $(docker inspect -f '{{.State.Running}}' "$api") != true ]]; then
      docker start "$api" >/dev/null
    fi
  else
    docker run -d --name "$api" --label "$owner=progress" --network "$net" \
      --user 10001:10001 --read-only --cap-drop ALL --security-opt no-new-privileges \
      --cpus 0.25 --memory 128m --memory-swap 128m --pids-limit 48 \
      --log-opt max-size=2m --log-opt max-file=2 --log-driver json-file \
      --restart unless-stopped \
      --mount "type=bind,src=$dir/api.mjs,dst=/app/api.mjs,readonly" \
      --mount "type=bind,src=$dir/credentials,dst=/run/secrets,readonly" \
      --mount "type=bind,src=$dir/data,dst=/data" \
      node:24-alpine node /app/api.mjs >/dev/null
  fi
  sleep 2
  health "$api" 127.0.0.1 || die 'Нет ответа от API. Проверьте docker logs --tail 20 de-learn-sync.'
  echo 'OK. API готов. Порты на хосте не открывались.'
}
attach() {
  owned_api
  owned_net
  health "$api" 127.0.0.1 || die 'Сначала выполните prepare.'
  if ! connected; then
    local route
    route=$(docker exec "$proxy" cat /proc/net/route | awk '$2=="00000000" {print $1,$3,$7}')
    docker network connect "$net" "$proxy"
    attached=1
    [[ $route == "$(docker exec "$proxy" cat /proc/net/route | awk '$2=="00000000" {print $1,$3,$7}')" ]] ||
      die 'Изменился основной маршрут Caddy. Отключаю добавленную сеть.'
  fi
  health "$proxy" "$api" || die 'Caddy не видит API.'
}
reload() {
  docker exec "$proxy" caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile
}
validate() {
  docker exec -i "$proxy" caddy validate --config - --adapter caddyfile <"$1"
}

# Single-file bind mount. Keep the inode and never replace someone else's edits.
attached=0
changing=0
keep=0
on_exit() {
  local rc=$?
  trap - EXIT
  set +e
  if (( changing )); then
    echo "Сбой переключения. Проверяю возможность отката. Резервная копия в $release" >&2
    if cmp -s "$after" "$cfg" && mounted; then
      if cat "$before" >"$cfg" && mounted && reload && same_live; then
        echo 'Предыдущая конфигурация восстановлена.' >&2
        if [[ $before == "$release/before" ]]; then rm -- private/active; fi
      else
        echo 'Не удалось завершить откат. Проверьте Caddyfile вручную.' >&2
        keep=1
      fi
    else
      echo 'Обнаружено постороннее изменение или неполная запись. Проверьте Caddyfile вручную.' >&2
      keep=1
    fi
  fi
  if (( attached && !keep )); then docker network disconnect "$net" "$proxy"; fi
  exit "$rc"
}
trap on_exit EXIT
trap 'exit 1' INT TERM HUP
switch_route() {
  before=$1
  after=$2
  validate "$after"
  preflight
  cmp -s "$before" "$cfg" || die 'Caddyfile изменился. Переключение отменено.'
  if [[ $after == "$release/after" ]]; then printf '%s\n' "$release" >private/active; fi
  changing=1
  if [[ $after == "$release/after" ]]; then
    cat "$release/addition" >>"$cfg"
  else
    # The previous file is an exact prefix, including its original final newline.
    truncate -s "$(stat -c %s "$after")" "$cfg"
  fi
  cmp -s "$after" "$cfg" && mounted || die 'Не удалось проверить записанный Caddyfile.'
  reload
  same_live || die 'Проверка применённой конфигурации не прошла.'
  sqlka_ok || die 'SQLka не ответила после изменения.'
  changing=0
  keep=1
}
active_copy() {
  [[ -f private/active ]] || die 'Нет записи об установленном маршруте.'
  release=$(<private/active)
  [[ $release =~ ^private/caddy-[a-zA-Z0-9.-]+$ && -s $release/before && -s $release/after ]] ||
    die 'Проверьте сохранённые копии Caddyfile.'
  sha256sum --status -c "$release/checksums" || die 'Резервная копия изменилась.'
}
publish() {
  check
  check_files
  if grep -Fiq "$host" "$cfg"; then
    die 'Маршрут уже есть. Используйте status или reconnect.'
  fi
  [[ ! -f private/active ]] || die 'Есть предыдущая установка. Проверьте status или выполните rollback.'
  [[ -s sync.caddy ]] || die 'Нет sync.caddy.'
  check_dns
  release=$(mktemp -d "private/caddy-$(date -u +%Y%m%dT%H%M%SZ).XXXXXX")
  cp -- "$cfg" "$release/before"
  { printf '\n'; cat sync.caddy; printf '\n'; } >"$release/addition"
  cat "$release/before" "$release/addition" >"$release/after"
  sha256sum "$release/before" "$release/after" >"$release/checksums"
  attach
  switch_route "$release/before" "$release/after"
  echo "OK. Caddy применил маршрут без перезапуска. Копия $dir/$release/before"
  echo 'После выпуска TLS-сертификата выполните bash manage.sh status.'
}
reconnect() {
  check
  check_files
  active_copy
  cmp -s "$release/after" "$cfg" || die 'С момента установки изменился Caddyfile. Проверьте его вручную.'
  attach
  sqlka_ok
  keep=1
  echo 'OK. Caddy видит API.'
}
status() {
  check
  check_dns
  owned_api
  owned_net
  connected || die 'Проверьте подключение через reconnect.'
  health "$proxy" "$api" || die 'Caddy не видит API.'
  curl -fsS --noproxy '*' --resolve "$host:443:127.0.0.1" --max-time 10 "https://$host/health" | grep -q '"ok":true' ||
    die 'Проверьте DNS и сертификат sync.sqlka.ru. Для первого выпуска нужно время.'
  [[ $(curl -sS --noproxy '*' --resolve "$host:443:127.0.0.1" -o /dev/null --max-time 10 -w '%{http_code}' "https://$host/v1/today") == 401 ]] ||
    die 'Неожиданный ответ API без авторизации.'
  echo 'OK. Сайт и HTTPS API доступны. Без ключа запрос отклонён (401).'
}
rollback() {
  preflight
  owned_api
  owned_net
  if [[ -f private/active ]]; then
    active_copy
    if ! cmp -s "$release/before" "$cfg"; then
      switch_route "$release/after" "$release/before"
    fi
    rm -- private/active
  fi
  if grep -Fiq "$host" "$cfg"; then die 'Маршрут ещё используется, проверьте Caddyfile.'; fi
  if connected; then docker network disconnect "$net" "$proxy"; fi
  docker stop "$api" >/dev/null
  echo 'OK. Сервис синхронизации остановлен. Данные, ключи и копии сохранены.'
}
case "${1:-}" in
  check) check ;;
  prepare) prepare ;;
  publish) publish ;;
  reconnect) reconnect ;;
  status) status ;;
  rollback) rollback ;;
  code) code "${2:-}" ;;
  *) die 'bash manage.sh check | prepare | publish | status | code pc | code phone | reconnect | rollback' ;;
esac
