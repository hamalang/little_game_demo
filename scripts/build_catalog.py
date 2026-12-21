#!/usr/bin/env python3
"""Validate individual game analyses and assemble the static site catalog."""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parents[1]
MARKET_ORDER = {"ios": 0, "google": 1, "steam": 2}
ANALYSIS_FIELDS = (
    "coreLoop",
    "onboarding",
    "progression",
    "monetization",
    "retention",
    "presentation",
    "audience",
    "evidenceBasis",
)
LIST_FIELDS = ("strengths", "risks")
REQUIRED_FIELDS = ("id", "market", "rank", "snapshotDate", "title", "developer", "storeUrl", "genre", "summary")


def read_json(path: Path):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as error:
        raise ValueError(f"Cannot read valid JSON from {path.relative_to(ROOT)}: {error}") from error


def valid_web_url(value: object) -> bool:
    if not isinstance(value, str):
        return False
    parsed = urlparse(value)
    return parsed.scheme in {"http", "https"} and bool(parsed.netloc)


def validate_game(game: object, path: Path, require_images: bool = False) -> list[str]:
    label = path.relative_to(ROOT).as_posix()
    errors: list[str] = []
    if not isinstance(game, dict):
        return [f"{label}: expected a JSON object"]
    for field in REQUIRED_FIELDS:
        if game.get(field) in (None, ""):
            errors.append(f"{label}: missing {field}")
    if game.get("market") not in MARKET_ORDER:
        errors.append(f"{label}: market must be one of {', '.join(MARKET_ORDER)}")
    if not isinstance(game.get("rank"), int) or game.get("rank", 0) < 1:
        errors.append(f"{label}: rank must be a positive integer")
    if not valid_web_url(game.get("storeUrl")):
        errors.append(f"{label}: storeUrl must be an HTTP(S) URL")
    analysis = game.get("analysis")
    if not isinstance(analysis, dict):
        errors.append(f"{label}: analysis must be an object")
    else:
        for field in ANALYSIS_FIELDS:
            minimum = 24 if field in {"coreLoop", "audience"} else 45
            if not isinstance(analysis.get(field), str) or len(analysis[field].strip()) < minimum:
                errors.append(f"{label}: analysis.{field} must be a substantive string ({minimum}+ characters)")
        for field in LIST_FIELDS:
            if not isinstance(analysis.get(field), list) or not analysis[field]:
                errors.append(f"{label}: analysis.{field} must be a non-empty list")
    feedback = game.get("feedback")
    if not isinstance(feedback, dict) or not isinstance(feedback.get("summary"), str):
        errors.append(f"{label}: feedback.summary is required")
    else:
        if not feedback.get("positiveThemes") or not feedback.get("negativeThemes"):
            errors.append(f"{label}: feedback must include positiveThemes and negativeThemes")
        sample = feedback.get("sample")
        if (not isinstance(sample, dict) or not isinstance(sample.get("sampleSize"), int)
                or sample.get("sampleSize", 0) < 1 or not sample.get("capturedAt") or not sample.get("method")):
            errors.append(f"{label}: feedback.sample needs a positive sampleSize, capturedAt, and method")
        feedback_sources = feedback.get("sources")
        if not isinstance(feedback_sources, list) or not feedback_sources:
            errors.append(f"{label}: feedback.sources must cite dated player feedback")
        else:
            for index, source in enumerate(feedback_sources, start=1):
                if not isinstance(source, dict):
                    errors.append(f"{label}: feedback.sources[{index}] must be an object")
                    continue
                if not valid_web_url(source.get("url")):
                    errors.append(f"{label}: feedback.sources[{index}].url must be an HTTP(S) URL")
                if not source.get("label") or not (source.get("date") or source.get("accessedAt")) or not source.get("supports"):
                    errors.append(f"{label}: feedback.sources[{index}] needs label, date, and supported themes")
    sources = game.get("sources")
    if not isinstance(sources, list) or len(sources) < 2:
        errors.append(f"{label}: include at least two cited sources")
    else:
        for index, source in enumerate(sources, start=1):
            if not isinstance(source, dict):
                errors.append(f"{label}: sources[{index}] must be an object")
                continue
            if not valid_web_url(source.get("url")):
                errors.append(f"{label}: sources[{index}].url must be an HTTP(S) URL")
            if not source.get("label") or not (source.get("date") or source.get("accessedAt")) or not source.get("supports"):
                errors.append(f"{label}: sources[{index}] needs label, date, and supported claims")
    artwork = game.get("artwork")
    if artwork is not None and (not isinstance(artwork, dict) or not valid_web_url(artwork.get("url")) or not valid_web_url(artwork.get("sourceUrl")) or not artwork.get("credit")):
        errors.append(f"{label}: artwork needs a direct url, sourceUrl, and credit")
    images = game.get("images")
    if require_images and (not isinstance(artwork, dict) or not artwork.get("url")):
        errors.append(f"{label}: complete catalog entries need sourced artwork")
    if require_images and (not isinstance(images, list) or len(images) < 2):
        errors.append(f"{label}: complete catalog entries need at least two sourced images")
    if isinstance(images, list):
        for index, image in enumerate(images, start=1):
            if (not isinstance(image, dict) or not valid_web_url(image.get("url"))
                    or not valid_web_url(image.get("sourceUrl")) or not image.get("credit")):
                errors.append(f"{label}: images[{index}] needs a direct url, sourceUrl, and credit")
    return errors


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--require-complete", action="store_true", help="require exactly 20 analyses per market")
    args = parser.parse_args()
    market_data = read_json(ROOT / "research" / "markets.json")
    cohort_data = read_json(ROOT / "research" / "cohort.json")
    expected_by_market = cohort_data.get("cohorts", {})
    paths = sorted((ROOT / "research" / "games").glob("*/*.json"))
    games = [read_json(path) for path in paths]
    errors = [message for game, path in zip(games, paths) for message in validate_game(game, path, args.require_complete)]
    ids = [game.get("id") for game in games if isinstance(game, dict)]
    if len(ids) != len(set(ids)):
        errors.append("research/games: duplicate game id found")
    ranks: set[tuple[str, int]] = set()
    counts = {market: 0 for market in MARKET_ORDER}
    for game in games:
        if not isinstance(game, dict):
            continue
        market = game.get("market")
        rank = game.get("rank")
        if market in counts:
            counts[market] += 1
        if isinstance(market, str) and isinstance(rank, int):
            key = (market, rank)
            if key in ranks:
                errors.append(f"research/games: duplicate source rank {market} #{rank}")
            ranks.add(key)
    expected = {item.get("id"): item for market_items in expected_by_market.values() for item in market_items}
    actual = {game.get("id"): game for game in games if isinstance(game, dict)}
    for game_id, game in actual.items():
        cohort_item = expected.get(game_id)
        if cohort_item is None:
            errors.append(f"{game_id}: analysis is not in the reviewed 60-game cohort")
            continue
        for field in ("rank", "title", "developer", "storeUrl"):
            if game.get(field) != cohort_item.get(field):
                errors.append(f"{game_id}: {field} does not match the canonical cohort record")
    if args.require_complete:
        for market in MARKET_ORDER:
            expected_items = expected_by_market.get(market, [])
            if len(expected_items) != 20:
                errors.append(f"research/cohort.json: expected 20 canonical {market} entries, found {len(expected_items)}")
            missing = [item.get("id") for item in expected_items if item.get("id") not in actual]
            if missing:
                errors.append(f"{market}: missing analyses: {', '.join(missing)}")
            if counts[market] != 20:
                errors.append(f"{market}: expected 20 analyses, found {counts[market]}")
    if errors:
        print("Catalog validation failed:")
        for message in errors:
            print("- " + message)
        return 1
    cohort_position = {item["id"]: index for items in expected_by_market.values() for index, item in enumerate(items, start=1)}
    for game in games:
        game["cohortPosition"] = cohort_position.get(game["id"])
    games.sort(key=lambda item: (MARKET_ORDER[item["market"]], item["cohortPosition"] or item["rank"], item["title"].casefold()))
    markets = market_data.get("markets", [])
    snapshot_dates = [market.get("snapshotDate", "") for market in markets]
    catalog = {
        "snapshotDate": max(snapshot_dates, default=market_data.get("snapshotDate", "")),
        "region": market_data.get("region", "United States"),
        "editions": sorted(set(snapshot_dates)),
        "markets": markets,
        "counts": counts,
        "games": games,
    }
    output = ROOT / "data" / "catalog.json"
    output.write_text(json.dumps(catalog, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Built {output.relative_to(ROOT)} with {len(games)} analyses: " + ", ".join(f"{market}={count}" for market, count in counts.items()))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
