"""The retention check in web/: every text in both languages, a complete offline copy, nothing from or to outside."""
import re
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WEB = ROOT / "web"
sys.path.insert(0, str(ROOT / "tools"))

import build_site  # noqa: E402

WORDS = (WEB / "text.js").read_text(encoding="utf-8")
PAGE = (WEB / "index.html").read_text(encoding="utf-8")
CODE = "".join(p.read_text(encoding="utf-8") for p in [WEB / "app.js", *(WEB / "ws").glob("*.js")])


def dictionary(lang):
    body = WORDS.split(f"\n  {lang}: {{", 1)[1].split("\n  },", 1)[0]
    return dict(re.findall(r'(?:^|[\s,{])(\w+): "((?:[^"\\]|\\.)*)"', body))


class Words(unittest.TestCase):
    def test_the_two_languages_have_the_same_keys_and_figures(self):
        en, it = dictionary("en"), dictionary("it")
        self.assertGreater(len(en), 250)
        self.assertEqual(set(en), set(it))
        for k in en:
            self.assertEqual(set(re.findall(r"\{\w+\}", en[k])), set(re.findall(r"\{\w+\}", it[k])), k)

    def test_every_key_used_exists_and_every_key_is_used(self):
        en = dictionary("en")
        used = set(re.findall(r'data-i18n="(\w+)"', PAGE))
        used |= {k for a in re.findall(r'data-i18n-attr="([^"]+)"', PAGE) for k in re.findall(r":(\w+)", a)}
        used |= set(re.findall(r'\bt\("(\w+)"', CODE))
        self.assertEqual(sorted(used - set(en)), [])
        quoted = set(re.findall(r'"(\w+)"', CODE)) | used
        built = tuple(set(re.findall(r"`(\w+_)\$\{", CODE)))                    # t(`s_${...}`)
        ends = {f"{k}Sub" for k in quoted}
        self.assertEqual(sorted(k for k in en if k not in quoted | ends and not k.startswith(built)), [])


class Site(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.site = Path(cls.tmp.name) / "site"
        build_site.build(cls.site)

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def test_the_offline_copy_holds_every_file(self):
        listed = set(re.findall(r'"([\w./-]+\.\w+)"', (WEB / "sw.js").read_text(encoding="utf-8")))
        tool = self.site / "tool"
        files = {p.relative_to(tool).as_posix() for p in tool.rglob("*.*") if p.is_file() and p.suffix != ".txt"}
        self.assertEqual(sorted(files - {"sw.js"} - listed), [])
        self.assertEqual(sorted(listed - files), [])

    def test_the_sample_is_the_committed_one(self):
        self.assertEqual((self.site / "tool" / "sample_employees.csv").read_bytes(), (ROOT / "data" / "tool_sample.csv").read_bytes())

    def test_nothing_comes_from_or_goes_outside(self):
        self.assertIsNone(re.search(r'<(?:script|link|img)[^>]+(?:src|href)="https?:', PAGE))
        self.assertIn("connect-src 'self'", PAGE)
        for js in WEB.rglob("*.js"):
            self.assertIsNone(re.search(r"fetch\(\s*[\"'`]https?:|sendBeacon|XMLHttpRequest|WebSocket", js.read_text(encoding="utf-8")), js.name)


if __name__ == "__main__":
    unittest.main()
