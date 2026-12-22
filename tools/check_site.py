"""Every link inside the assembled site leads to a file that is in it. Run by pages.yml before publishing:
python3 tools/check_site.py site"""
from __future__ import annotations

import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlsplit


class Links(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.found: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        self.found += [value for name, value in attrs if name in ("href", "src") and value]


def broken(site: Path) -> list[str]:
    site = site.resolve()
    out = []
    for page in sorted(site.rglob("*.html")):
        parser = Links()
        parser.feed(page.read_text(encoding="utf-8"))
        for link in parser.found:
            parts = urlsplit(link)
            if parts.scheme or parts.netloc or not parts.path:
                continue
            target = (page.parent / unquote(parts.path)).resolve()
            if target.is_dir():
                target /= "index.html"
            if not target.is_relative_to(site) or not target.is_file():
                out.append(f"{page.relative_to(site)} -> {link}")
    return out


if __name__ == "__main__":
    missing = broken(Path(sys.argv[1] if len(sys.argv) > 1 else "site"))
    print("\n".join(missing) or "every link inside the site resolves")
    sys.exit(1 if missing else 0)
