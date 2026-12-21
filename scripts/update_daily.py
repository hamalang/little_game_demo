#!/usr/bin/env python3
"""Capture daily positions and engagement signals for the researched cohorts."""

from __future__ import annotations

import argparse
import html
import json
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
USER_AGENT = "LittleGameDemoResearch/1.0 (+https://github.com/hamalang/little_game_demo)"
APPLE_FEED = "https://itunes.apple.com/us/rss/topfreeapplications/limit=100/genre=6014/json"
GOOGLE_CHART = "https://www.appbrain.com/stats/google-play-rankings/top_free/casual/us"
STEAM_PLAYERS = "https://api.steampowered.com/ISteamUserStats/GetNumberOfCurrentPlayers/v1/?appid="


def fetch(url: str) -> bytes:
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/json,text/html,*/*"})
    last_error: Exception | None = None
    for attempt in range(3):
        try:
            with urllib.request.urlopen(request, timeout=25) as response:
                return response.read()
        except (urllib.error.URLError, TimeoutError) as error:
            last_error = error
            if attempt < 2:
                time.sleep(1.5 * (attempt + 1))
    raise RuntimeError(f"Could not fetch {url}: {last_error}")


def fetch_json(url: str) -> dict:
    return json.loads(fetch(url).decode("utf-8"))


def store_key(game: dict) -> str | None:
    market = game.get("market")
    store_url = game.get("storeUrl", "")
    if market == "ios":
        match = re.search(r"/id(\d+)", store_url)
        return match.group(1) if match else None
    if market == "google":
        return urllib.parse.parse_qs(urllib.parse.urlparse(store_url).query).get("id", [None])[0]
    if market == "steam":
        match = re.search(r"/app/(\d+)", store_url)
        return match.group(1) if match else None
    return None


def apple_ranks() -> dict[str, int]:
    feed = fetch_json(APPLE_FEED).get("feed", {})
    result: dict[str, int] = {}
    for rank, entry in enumerate(feed.get("entry", []), start=1):
        app_id = entry.get("id", {}).get("attributes", {}).get("im:id")
        if app_id:
            result[str(app_id)] = rank
    if not result:
        raise RuntimeError("Apple returned an empty Top Free Games feed")
    return result


def clean_html(value: str) -> str:
    value = re.sub(r"<[^>]*>", " ", value)
    return " ".join(html.unescape(value).split())


def google_ranks() -> dict[str, int]:
    page = fetch(GOOGLE_CHART).decode("utf-8", "replace")
    result: dict[str, int] = {}
    rows = re.findall(r"<tr\b[^>]*>(.*?)</tr>", page, flags=re.IGNORECASE | re.DOTALL)
    for row in rows:
        rank_match = re.search(r'class="ranking-rank"[^>]*>\s*(\d+)', row, flags=re.IGNORECASE)
        package_match = re.search(r'href="/app/[^"/]+/([^"/?]+)', row, flags=re.IGNORECASE)
        if rank_match and package_match:
            result[html.unescape(package_match.group(1))] = int(rank_match.group(1))
    if not result:
        raise RuntimeError("AppBrain chart markup changed or returned an empty ranking")
    return result


def steam_current_players(app_ids: list[str]) -> dict[str, int | None]:
    values: dict[str, int | None] = {}
    for app_id in app_ids:
        if not app_id:
            continue
        try:
            response = fetch_json(STEAM_PLAYERS + urllib.parse.quote(app_id))
            player_count = response.get("response", {}).get("player_count")
            values[app_id] = int(player_count) if player_count is not None else None
        except (RuntimeError, json.JSONDecodeError, ValueError):
            values[app_id] = None
        time.sleep(0.15)
    return values


def current_positions(games: list[dict]) -> tuple[list[dict], dict]:
    apple = apple_ranks()
    google = google_ranks()
    steam_games = [game for game in games if game.get("market") == "steam"]
    steam_ids = [store_key(game) for game in steam_games]
    player_counts = steam_current_players([app_id for app_id in steam_ids if app_id])
    ordered_players = sorted(
        ((player_counts.get(app_id), app_id) for app_id in steam_ids if app_id and player_counts.get(app_id) is not None),
        key=lambda item: item[0],
        reverse=True,
    )
    cohort_rank = {app_id: index for index, (_, app_id) in enumerate(ordered_players, start=1)}
    previous: dict[str, int | None] = {}
    entries: list[dict] = []
    for game in games:
        market = game["market"]
        app_id = store_key(game)
        if market == "ios":
            current = apple.get(app_id) if app_id else None
            kind = "appleChartRank"
        elif market == "google":
            current = google.get(app_id) if app_id else None
            kind = "googleChartRank"
        else:
            current = cohort_rank.get(app_id) if app_id else None
            kind = "cohortRank"
        previous[str(game["id"])] = current
        item = {
            "id": game["id"],
            "title": game["title"],
            "market": market,
            "sourceRank": game["rank"],
            "currentRank": current,
            "rankMeasure": kind,
        }
        if market == "steam":
            item["currentPlayers"] = player_counts.get(app_id) if app_id else None
        entries.append(item)
    return entries, {"appleEntries": len(apple), "googleEntries": len(google), "steamPlayersResponded": sum(value is not None for value in player_counts.values())}


def make_report(catalog: dict, games: list[dict], report_date: str, generated_at: str, previous_report: dict | None) -> dict:
    entries, metrics = current_positions(games)
    by_market = {market: [item for item in entries if item["market"] == market] for market in ("ios", "google", "steam")}
    signals: list[dict] = []
    for market in ("ios", "google"):
        in_chart = [item for item in by_market[market] if item["currentRank"] is not None]
        label = MARKET_LABELS[market]
        signals.append({"label": label, "text": f"研究样本中 {len(in_chart)} / {len(by_market[market])} 款出现在当前前 100 名榜单。"})
    steam_live = [item for item in by_market["steam"] if item.get("currentPlayers") is not None]
    if steam_live:
        leader = max(steam_live, key=lambda item: item["currentPlayers"])
        signals.append({"label": "STEAM", "text": f"跟踪的 Steam 休闲样本共有 {len(steam_live)} 款返回在线人数；当前领先为 {leader['title']}（{leader['currentPlayers']:,} 人）。"})
    all_titles: dict[str, set[str]] = {}
    for game in games:
        key = re.sub(r"[^a-z0-9]+", "", str(game.get("title", "")).casefold())
        if key:
            all_titles.setdefault(key, set()).add(game["market"])
    cross_store = sum(1 for markets in all_titles.values() if len(markets) > 1)
    signals.append({"label": "CROSS MARKET", "text": f"{cross_store} 个游戏名称在不止一个市场的研究样本中出现。"})
    movement_summary = ""
    changelog: list[dict] = []
    previous_date = previous_report.get("date") if previous_report else None
    if previous_report and previous_date and previous_date != report_date:
        prior = {item.get("id"): item.get("currentRank") for item in previous_report.get("rankings", [])}
        movers: list[tuple[int, dict]] = []
        for item in entries:
            old = prior.get(item["id"])
            new = item["currentRank"]
            if isinstance(old, int) and isinstance(new, int):
                item["previousRank"] = old
                item["movement"] = old - new
                if item["movement"] > 0:
                    movers.append((item["movement"], item))
                if item["movement"]:
                    direction = "上升" if item["movement"] > 0 else "下降"
                    text = f"{item['title']} 在本市场榜单{direction} {abs(item['movement'])} 位（#{old} → #{new}）。"
                    changelog.append({"id": item["id"], "title": item["title"], "market": item["market"], "text": text})
            else:
                item["previousRank"] = old
                item["movement"] = None
                if old is None and isinstance(new, int):
                    changelog.append({"id": item["id"], "title": item["title"], "market": item["market"], "text": f"{item['title']} 进入本次可见榜单（当前 #{new}）。"})
                elif isinstance(old, int) and new is None:
                    changelog.append({"id": item["id"], "title": item["title"], "market": item["market"], "text": f"{item['title']} 已不在本次返回的榜单范围内。"})
        if movers:
            amount, item = max(movers, key=lambda entry: entry[0])
            movement_summary = f"自上一份存档以来，榜单内最大上升来自 {item['title']}，提升 {amount} 位。"
            signals.append({"label": "BIGGEST MOVE", "text": movement_summary})
        else:
            movement_summary = "本次与上一份存档相比，没有研究样本出现可计算的上升名次。"
    else:
        for item in entries:
            item["previousRank"] = None
            item["movement"] = None
        changelog.append({"title": "首次记录", "market": "ALL", "text": "建立当前跟踪样本的名次与在线人数基线；下一期起可比较变化。"})
    summary_parts = [
        f"本期跟踪固定研究队列中的 {len(games)} 款游戏：App Store 与 Google Play 按各自公开榜单顺序回查样本，Steam 按该固定样本的实时在线人数排序。",
        f"Apple 当前榜单返回 {metrics['appleEntries']} 条记录，Google Play 返回 {metrics['googleEntries']} 条记录；Steam 当前在线人数成功读取 {metrics['steamPlayersResponded']} / {len(by_market['steam'])} 款。",
        "当前深度分析覆盖 " + "、".join(f"{market} {catalog.get('counts', {}).get(market, 0)}/20" for market in ("ios", "google", "steam")) + " 款；每日排名监控独立使用完整 60 款固定队列。",
    ]
    if movement_summary:
        summary_parts.append(movement_summary)
    return {
        "date": report_date,
        "generatedAt": generated_at,
        "title": "休闲游戏每日榜单观察",
        "summary": " ".join(summary_parts),
        "signals": signals,
        "changelog": sorted(changelog, key=lambda item: (item.get("market", ""), item.get("title", "")))[:100],
        "metrics": metrics,
        "coverage": {
            "cohort": {market: len(by_market[market]) for market in ("ios", "google", "steam")},
            "deepAnalyses": {market: catalog.get("counts", {}).get(market, 0) for market in ("ios", "google", "steam")},
        },
        "sources": [
            {"label": "Apple App Store Top Free Games RSS", "url": APPLE_FEED, "market": "ios"},
            {"label": "AppBrain Google Play Top Free Casual", "url": GOOGLE_CHART, "market": "google"},
            {"label": "Steam current player count API", "url": "https://partner.steamgames.com/doc/webapi/ISteamUserStats#GetNumberOfCurrentPlayers", "market": "steam"},
        ],
        "methodology": {
            "ios": "当前 Apple US Top Free Games 排名；回查完整固定研究队列。缺失表示未出现在返回的前 100 条中。",
            "google": "当前 AppBrain US Top Free Casual 排名；回查完整固定研究队列。",
            "steam": "Steam 官方 API 当前在线人数；名次仅在本项目固定研究队列内部计算，不代表全站 Casual 榜单名次。",
        },
        "rankings": entries,
    }


MARKET_LABELS = {"ios": "APP STORE", "google": "GOOGLE PLAY", "steam": "STEAM"}


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--date", help="UTC report date, YYYY-MM-DD; defaults to today")
    parser.add_argument("--dry-run", action="store_true", help="fetch sources and print the report without writing files")
    args = parser.parse_args()
    catalog_path = ROOT / "data" / "catalog.json"
    catalog = json.loads(catalog_path.read_text(encoding="utf-8"))
    cohort = json.loads((ROOT / "research" / "cohort.json").read_text(encoding="utf-8")).get("cohorts", {})
    games = [{**game, "market": market} for market in MARKET_LABELS for game in cohort.get(market, [])]
    counts = {market: sum(game.get("market") == market for game in games) for market in MARKET_LABELS}
    incomplete = {market: count for market, count in counts.items() if count != 20}
    if incomplete:
        raise SystemExit("Daily refresh requires the canonical 20-game cohort per market; found " + ", ".join(f"{market}={count}" for market, count in counts.items()))
    report_date = args.date or datetime.now(timezone.utc).date().isoformat()
    generated_at = datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")
    index_path = ROOT / "data" / "reports" / "index.json"
    archive = json.loads(index_path.read_text(encoding="utf-8")) if index_path.exists() else {"reports": []}
    prior_entry = next((entry for entry in archive.get("reports", []) if entry.get("date") < report_date), None)
    prior_report = None
    if prior_entry:
        prior_report = json.loads((index_path.parent / prior_entry["file"]).read_text(encoding="utf-8"))
    report = make_report(catalog, games, report_date, generated_at, prior_report)
    if args.dry_run:
        json.dump(report, sys.stdout, ensure_ascii=False, indent=2)
        print()
        return 0
    report_dir = ROOT / "data" / "reports"
    report_file = report_date + ".json"
    (report_dir / report_file).write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    reports = [item for item in archive.get("reports", []) if item.get("date") != report_date]
    reports.append({"date": report_date, "file": report_file})
    reports.sort(key=lambda item: item.get("date", ""), reverse=True)
    archive["reports"] = reports
    index_path.write_text(json.dumps(archive, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {report_file}; archive now contains {len(reports)} dated reports")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
