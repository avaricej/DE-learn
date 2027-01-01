"""Read-only Caddy preflight. Only a dedicated host may be added or removed."""
import json
import re
import subprocess
import sys
from copy import deepcopy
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


def verify_input(live, preview):
    # Caddy file_server automatically hides the input config. For "-" the
    # adapter records a different source name. Only that entry may differ.
    if live == preview:
        return
    def handlers(doc):
        def visit(row):
            for item in row.get("handle", []):
                if item.get("handler") == "file_server":
                    yield item
                elif item.get("handler") == "subroute":
                    for child in item.get("routes", []):
                        yield from visit(child)
        for _, row in routes(doc):
            yield from visit(row)

    copy = deepcopy(preview)
    for original, sample in zip(handlers(live), handlers(copy)):
        disk, pipe = original.get("hide", []), sample.get("hide", [])
        if len(disk) != len(pipe):
            continue
        for i, (a, b) in enumerate(zip(disk, pipe)):
            if a == "/etc/caddy/Caddyfile" and b.rsplit("/", 1)[-1] in ("-", "Caddyfile"):
                pipe[i] = a
    require(live == copy, "Действующие настройки отличаются от предварительной проверки.")


def route_groups(doc):
    # Caddy assigns group0, group1, ... while parsing. Preserve each partition
    # of mutually exclusive routes, even when the generated IDs are different.
    names = {}

    def visit(row):
        name = row.get("group")
        if isinstance(name, str) and re.fullmatch(r"group[0-9]+", name):
            row["group"] = names.setdefault(name, len(names))
        for handler in row.get("handle", []):
            if handler.get("handler") == "subroute":
                for child in handler.get("routes", []):
                    visit(child)
    for _, row in routes(doc):
        visit(row)


def check_tls(before, after):
    # A new HTTPS name may join one existing certificate policy. Never allow
    # changes to the issuers, other sites or the priority of the policies.
    def policies(doc):
        return doc["apps"].get("tls", {}).get("automation", {}).get("policies", [])
    changed = False
    for old, new in zip(policies(before), policies(after)):
        was = old.get("subjects", [])
        now = new.get("subjects", [])
        if was != now:
            require(not changed and was and HOST not in was and sorted(was + [HOST]) == sorted(now),
                    "Список адресов TLS изменился помимо добавления sync.sqlka.ru.")
            new["subjects"] = was
            changed = True


def verify_delta(before, after, single):
    """Compare entire adapted configs, including routes hidden behind imports."""
    before, after = deepcopy(before), deepcopy(after)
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
    route_groups(before)
    route_groups(after)
    check_tls(before, after)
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
    verify_input(live, before if current == base else after)
    verify_delta(before, after, adapt(block))
    print("OK. Существующие маршруты сохранены, sync.sqlka.ru проверен отдельно.")


if __name__ == "__main__":
    try:
        check()
    except (OSError, KeyError, TypeError, ValueError, AttributeError, subprocess.SubprocessError):
        sys.exit("СТОП. Не удалось сравнить маршруты Caddy. Проверьте доступность Caddy и его конфигурацию.")
