"""Offline fixture tests, no Docker, network or user configuration."""
import copy
import unittest
from routes import inspect_source, verify_delta, verify_input, HOST


def route(host, handler="reverse_proxy"):
    return {"match": [{"host": [host]}], "handle": [{"handler": handler}], "terminal": True}


def config(*rows):
    return {"apps": {"http": {"servers": {"srv0": {"listen": [":443"], "routes": list(rows)}}}}}


class RoutesTest(unittest.TestCase):
    def setUp(self):
        self.site = route("sqlka.ru")
        self.extra = route("panel.example.net")
        self.new = route(HOST)
        self.single = config(self.new)

    def test_literal_import_and_dedicated_route(self):
        inspect_source("sqlka.ru {\n}\nimport /config/a/panel.caddy")
        verify_delta(config(self.site, self.extra), config(self.site, self.new, self.extra), self.single)

    def test_autohide_only_in_previews(self):
        def page(hidden):
            first = route("sqlka.ru", "file_server")
            first["handle"][0]["hide"] = [hidden, "/private"]
            return config(first)
        real = page("/etc/caddy/Caddyfile")
        stream = page("/srv/-")
        verify_input(real, stream)
        self.assertEqual(stream, page("/srv/-"))
        with self.assertRaises(SystemExit):
            verify_input(real, page("/secret"))
        with self.assertRaises(SystemExit):
            verify_input(page("/private/other"), stream)

    def protected(self, ids, hosts, *rest):
        rows = [{"group": "group" + str(i), "handle": [{"handler": "static_response"}]} for i in ids]
        first = route("sqlka.ru")
        first["handle"] = [{"handler": "subroute", "routes": rows}]
        doc = config(first, self.extra, *rest)
        doc["apps"]["tls"] = {"automation": {"policies": [{"subjects": hosts, "issuers": [{}]}]}}
        return doc

    def test_allow_group_renaming_and_tls_name(self):
        old = self.protected([1, 1, 2], ["sqlka.ru", "panel.example.net"])
        new = self.protected([2, 2, 3], [HOST, "panel.example.net", "sqlka.ru"], self.new)
        verify_delta(old, new, self.single)

    def test_refuse_group_split_merger_or_tls_changes(self):
        other = self.protected([1, 1, 2], ["sqlka.ru", HOST], self.new)
        other["apps"]["tls"]["automation"]["policies"][0]["issuers"] = []
        for new in (self.protected([0, 1, 2], ["sqlka.ru"], self.new),
                    self.protected([1, 1, 1], ["sqlka.ru"], self.new),
                    self.protected([1, 1, 2], [HOST], self.new),
                    self.protected([1, 1, 2], ["another.net", "sqlka.ru", HOST], self.new), other):
            with self.subTest(new=new), self.assertRaises(SystemExit):
                verify_delta(self.protected([1, 1, 2], ["sqlka.ru"]), new, self.single)

    def test_no_ambiguous_import(self):
        for name in ("relative.caddy", "/config/*.caddy", "/config/../extra.caddy",
                     "/config/a.caddy arg", "snippet"):
            with self.subTest(name=name), self.assertRaises(SystemExit):
                inspect_source("  import " + name)

    def test_refuse_existing_or_ambiguous_hosts(self):
        for extra in (route(HOST), route("SYNC.SQLKA.RU."), route("*.sqlka.ru"),
                      route("{env.SITE}"), {"handle": []}, {"match": [{"path": ["/"]}]}):
            with self.subTest(extra=extra), self.assertRaises(SystemExit):
                verify_delta(config(self.site, extra), config(self.site, extra, self.new), self.single)

    def test_refuse_other_changes(self):
        more = copy.deepcopy(config(self.site, self.extra, self.new))
        more["apps"]["http"]["servers"]["srv0"]["listen"] = [":444"]
        for after in (more, config(self.site, self.new), config(self.extra, self.site, self.new),
                      config(self.site, self.extra, self.new, self.new),
                      config(self.site, self.extra, route(HOST, "other")),
                      config(self.site, route("panel.example.net", "static_response"), self.new)):
            with self.subTest(after=after), self.assertRaises(SystemExit):
                verify_delta(config(self.site, self.extra), after, self.single)


if __name__ == "__main__":
    unittest.main()
