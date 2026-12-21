#!/usr/bin/env python3
"""Fill game art from the public store metadata APIs and pages."""

from __future__ import annotations

import argparse
import html
import json
import re
import time
import urllib.parse
import urllib.request
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
USER_AGENT = "LittleGameDemoResearch/1.0 (+https://github.com/hamalang/little_game_demo)"


def fetch(url: str) -> bytes:
    request = urllib.request.Request(
        url,
        headers={
            "User-Agent": USER_AGENT,
            "Accept": "application/json,text/html,*/*",
        },
    )
    with urllib.request.urlopen(request, timeout=25) as response:
        return response.read()


class MetaImages(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.og_image: str | None = None
        self.images: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        values = {key.lower(): value or "" for key, value in attrs}
        if tag.lower() == "meta":
            prop = (values.get("property") or values.get("name") or "").lower()
            if prop == "og:image" and values.get("content"):
                self.og_image = values["content"]
        if tag.lower() == "img":
            for key in ("src", "data-src", "data-lazy-src"):
                if values.get(key):
                    self.images.append(values[key])
            if values.get("srcset"):
                self.images.extend(part.strip().split()[0] for part in values["srcset"].split(",") if part.strip())


def google_page_images(store_url: str) -> tuple[str | None, list[str]]:
    parts = urllib.parse.urlsplit(store_url)
    query = urllib.parse.parse_qs(parts.query)
    query.update({"hl": ["en_US"], "gl": ["US"]})
    url = urllib.parse.urlunsplit((parts.scheme, parts.netloc, parts.path, urllib.parse.urlencode(query, doseq=True), parts.fragment))
    page = fetch(url).decode("utf-8", "replace")
    parser = MetaImages()
    parser.feed(page)
    raw_images = [parser.og_image or "", *parser.images]
    # Store pages also keep some screenshot URLs in embedded JSON rather than img tags.
    raw_images.extend(re.findall(r"""https?://play-lh\.googleusercontent\.com/[^"'<>\s]+""", page))
    normalized: list[str] = []
    for value in raw_images:
        value = html.unescape(value).replace(r"\u003d", "=").replace(r"\u0026", "&")
        value = value.rstrip("\\.,)")
        if value.startswith("//"):
            value = "https:" + value
        parsed = urllib.parse.urlparse(value)
        if parsed.scheme == "https" and parsed.netloc.endswith("googleusercontent.com") and value not in normalized:
            normalized.append(value)
    icon = parser.og_image if parser.og_image in normalized else (normalized[0] if normalized else None)
    def asset_key(value: str) -> str:
        parsed = urllib.parse.urlsplit(value)
        return parsed.netloc + parsed.path.split("=", 1)[0]

    icon_key = asset_key(icon) if icon else None
    screenshot_by_asset: dict[str, tuple[int, str]] = {}
    for value in normalized:
        if value == icon or asset_key(value) == icon_key:
            continue
        dimensions = re.search(r"=w(\d+)-h(\d+)", value)
        if not dimensions:
            continue
        width, height = (int(part) for part in dimensions.groups())
        if not ((width >= 300 and height >= 200) or (width >= 200 and height >= 300)):
            continue
        key = asset_key(value)
        area = width * height
        if key not in screenshot_by_asset or area > screenshot_by_asset[key][0]:
            screenshot_by_asset[key] = (area, value)
    screenshots = [value for _, value in sorted(screenshot_by_asset.values(), reverse=True)[:6]]
    if not screenshots:
        screenshots = [value for value in normalized if value != icon and asset_key(value) != icon_key]
    return icon, screenshots


def store_art(game: dict) -> tuple[dict | None, list[dict]]:
    market = game.get("market")
    store_url = game.get("storeUrl", "")
    developer = game.get("developer", "")
    title = game.get("title", "This game")
    if market == "ios":
        match = re.search(r"/id(\d+)", store_url)
        if not match:
            raise ValueError("App Store URL has no numeric app id")
        payload = json.loads(fetch(f"https://itunes.apple.com/lookup?id={match.group(1)}&country=us"))
        results = payload.get("results", [])
        if not results:
            raise ValueError("Apple returned no store result")
        item = results[0]
        icon = item.get("artworkUrl512") or item.get("artworkUrl100")
        screens = item.get("screenshotUrls", [])
        credit = f"{item.get('artistName') or developer} / Apple App Store"
        return (
            {"url": icon, "sourceUrl": store_url, "credit": credit, "alt": f"{title} 商店图标"} if icon else None,
            [
                {"url": image, "sourceUrl": store_url, "credit": credit, "caption": f"{title} 的 App Store 游戏画面 {index}"}
                for index, image in enumerate(screens[:6], start=1)
            ],
        )
    if market == "google":
        icon, screens = google_page_images(store_url)
        credit = f"{developer} / Google Play"
        artwork = {"url": icon, "sourceUrl": store_url, "credit": credit, "alt": f"{title} 商店图标"} if icon else None
        images = [
            {"url": image, "sourceUrl": store_url, "credit": credit, "caption": f"{title} 的 Google Play 商店展示画面 {index}"}
            for index, image in enumerate(screens[:6], start=1)
        ]
        if not images and icon:
            images = [{"url": icon, "sourceUrl": store_url, "credit": credit, "caption": f"{title} 的 Google Play 商店图标"}]
        return artwork, images
    if market == "steam":
        match = re.search(r"/app/(\d+)", store_url)
        if not match:
            raise ValueError("Steam URL has no numeric app id")
        app_id = match.group(1)
        payload = json.loads(fetch(f"https://store.steampowered.com/api/appdetails?appids={app_id}&cc=us&l=en"))
        item = payload.get(app_id, {}).get("data")
        if not isinstance(item, dict):
            raise ValueError("Steam returned no store result")
        credit = f"{item.get('publishers', [developer])[0] if item.get('publishers') else developer} / Steam Store"
        icon = item.get("header_image")
        screens = [entry.get("path_full") for entry in item.get("screenshots", []) if entry.get("path_full")]
        artwork = {"url": icon, "sourceUrl": store_url, "credit": credit, "alt": f"{title} Steam 商店图"} if icon else None
        images = [
            {"url": image, "sourceUrl": store_url, "credit": credit, "caption": f"{title} 的 Steam 游戏画面 {index}"}
            for index, image in enumerate(screens[:6], start=1)
        ]
        if not images and icon:
            images = [{"url": icon, "sourceUrl": store_url, "credit": credit, "caption": f"{title} 的 Steam 商店图"}]
        return artwork, images
    raise ValueError(f"Unsupported market: {market}")


def merge_images(game: dict, artwork: dict | None, images: list[dict], refresh: bool) -> bool:
    changed = False
    if refresh or not isinstance(game.get("artwork"), dict) or not game["artwork"].get("url"):
        if artwork and game.get("artwork") != artwork:
            game["artwork"] = artwork
            changed = True
    existing = game.get("images", []) if not refresh else []
    if not isinstance(existing, list):
        existing = []
    seen = {item.get("url") for item in existing if isinstance(item, dict)}
    merged = existing[:]
    for item in images:
        if item.get("url") and item["url"] not in seen:
            merged.append(item)
            seen.add(item["url"])
    if merged != game.get("images", []):
        game["images"] = merged
        changed = True
    return changed


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--write", action="store_true", help="write enriched fields into analysis files")
    parser.add_argument("--refresh", action="store_true", help="replace existing store image metadata")
    parser.add_argument("--require-all", action="store_true", help="fail unless every file has sourced artwork and two images")
    parser.add_argument("--limit", type=int, help="process only the first N files")
    args = parser.parse_args()
    paths = sorted((ROOT / "research" / "games").glob("*/*.json"))
    if args.limit:
        paths = paths[: args.limit]
    failures: list[str] = []
    changed_count = 0
    for path in paths:
        try:
            game = json.loads(path.read_text(encoding="utf-8"))
            has_art = isinstance(game.get("artwork"), dict) and bool(game["artwork"].get("url"))
            has_images = isinstance(game.get("images"), list) and len(game["images"]) >= 2
            if has_art and has_images and not args.refresh:
                continue
            artwork, images = store_art(game)
            changed = merge_images(game, artwork, images, args.refresh)
            if changed and args.write:
                path.write_text(json.dumps(game, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
                changed_count += 1
                print(f"updated {path.relative_to(ROOT)} (artwork; {len(game.get('images', []))} images)")
            elif changed:
                print(f"would update {path.relative_to(ROOT)} (artwork; {len(game.get('images', []))} images)")
            time.sleep(0.2)
        except Exception as error:  # Each store can rate-limit independently.
            failures.append(f"{path.relative_to(ROOT)}: {error}")
            print(f"warning {path.relative_to(ROOT)}: {error}")
    if args.require_all:
        for path in sorted((ROOT / "research" / "games").glob("*/*.json")):
            try:
                game = json.loads(path.read_text(encoding="utf-8"))
            except json.JSONDecodeError as error:
                failures.append(f"{path.relative_to(ROOT)}: invalid JSON after enrichment: {error}")
                continue
            art = game.get("artwork")
            images = game.get("images", [])
            if not isinstance(art, dict) or not art.get("url") or not art.get("sourceUrl") or not art.get("credit"):
                failures.append(f"{path.relative_to(ROOT)}: missing sourced artwork")
            if not isinstance(images, list) or len(images) < 2:
                failures.append(f"{path.relative_to(ROOT)}: expected at least two sourced images")
            elif any(not isinstance(image, dict) or not image.get("url") or not image.get("sourceUrl") or not image.get("credit") for image in images):
                failures.append(f"{path.relative_to(ROOT)}: every image needs url, sourceUrl, and credit")
    print(f"Processed {len(paths)} game files; updated {changed_count}.")
    if failures:
        print("Image enrichment checks failed:")
        for failure in failures:
            print("- " + failure)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
