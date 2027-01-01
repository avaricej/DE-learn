"""Read-only Caddy preflight. Only a dedicated host may be added or removed."""
import json
import re
import subprocess
import sys
from pathlib import Path

HOST = "sync.sqlka.ru"
CFG = Path("/opt/sqlka/Caddyfile")
CONTAINER = "sqlcourse-caddy"


def require(ok, message):
    if not ok:
        raise SystemExit("СТОП. " + message)


def inspect_source(text):
    # A preview from stdin cannot resolve relative imports the same way as a file.
    for line in text.splitlines():
        if re.match(r"^\s*import\s", line, re.I):
            require(re.fullmatch(r"\s*import\s+/config/(?:[\w-]+/)*[\w-]+\.caddy\s*(?:#.*)?", line),
                    "Нужен прямой import файла .caddy из /config/ без шаблона и аргументов.")


def routes(config):
    for server in config["apps"]["http"]["servers"].values():
        for route in server.get("routes", []):
            yield server, route


def verify_delta(before, after, single):
    """Compare entire adapted configs, including routes hidden behind imports."""
    for _, route in routes(before):
        match = route.get("match")
        require(match, "Общий маршрут без имени сайта. Проверьте Caddy вручную.")
        for matcher in match:
            names = matcher.get("host")
            require(names and all(re.fullmatch(r"[\w.-]+", name) for name in names),
                    "Общий маршрут или шаблон хоста. Проверьте Caddy вручную.")
            require(all(name.rstrip(".").lower() != HOST for name in names),
                    "Адрес sync.sqlka.ru уже занят в действующей конфигурации.")
    expected = [route for _, route in routes(single)]
    require(len(expected) == 1 and expected[0].get("match") == [{"host": [HOST]}],
            "Проверьте файл sync.caddy.")
    matches = [(server, route) for server, route in routes(after) if route == expected[0]]
    require(len(matches) == 1, "У нового адреса не получился отдельный маршрут.")
    server, route = matches[0]
    server["routes"].remove(route)
    require(after == before, "Изменились другие настройки Caddy. Подключение отменено.")


def read_json(*args, data=None):
    result = subprocess.run(["docker", "exec", "-i", CONTAINER, *args], input=data,
                            stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                            timeout=15, check=True)
    return json.loads(result.stdout)


def adapt(data):
    return read_json("caddy", "adapt", "--config", "-", "--adapter", "caddyfile", data=data)


def check():
    current = CFG.read_bytes()
    block = Path("sync.caddy").read_bytes()
    suffix = b"\n" + block + b"\n"
    base = current
    if current.endswith(suffix):
        require(Path("private/active").is_file(), "Маршрут найден без записи об установке.")
        base = current[:-len(suffix)]
    inspect_source(base.decode("utf-8"))
    before = adapt(base)
    after = adapt(base + suffix)
    live = read_json("wget", "-q", "-T", "5", "-O", "-", "http://127.0.0.1:2019/config/", data=b"")
    require(live == (before if current == base else after),
            "Действующие настройки отличаются от предварительной проверки.")
    verify_delta(before, after, adapt(block))
    print("OK. Существующие маршруты сохранены, sync.sqlka.ru проверен отдельно.")


if __name__ == "__main__":
    try:
        check()
    except (OSError, KeyError, TypeError, ValueError, AttributeError, subprocess.SubprocessError):
        sys.exit("СТОП. Не удалось сравнить маршруты Caddy. Проверьте доступность Caddy и его конфигурацию.")
