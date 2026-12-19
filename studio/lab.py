"""An auditable sales ledger and point-in-time retrieval benchmark for the public desk."""
from collections import Counter, defaultdict
from datetime import date, datetime, timedelta
from functools import lru_cache
from math import exp, log, sqrt
import re
from statistics import median

from studio import market, pricing

# Four years allow a full year of replay with three years of context for every sale.
FIELDS = (
    "id",
    "title",
    "image",
    "season",
    "date",
    "amount",
    "size",
    "condition",
    "sold",
    "brand",
    "category",
    "seen",
)
METHODS = ("baseline", "rules", "neighbors")
STOP = set("the a an with in by for and of size is vintage archive rare authentic grail".split())


def ledger(feeds, rows, previous=()):
    """Accept normalized sold rows only. Preserve disappeared listings, not phantom sales."""
    anchor = max(raw["observed_at"][:10] for raw in feeds.values())
    start = (date.fromisoformat(anchor) - timedelta(days=4 * 365)).isoformat()
    records = {r["id"]: r for r in previous if start <= r["date"] <= anchor and r["sold"]}
    for uid, (seen, group, row) in rows.items():
        if records.get(uid, {}).get("seen", "") > seen:
            continue
        if not row["sold"]:
            records.pop(uid, None)
            continue
        if not start <= row["date"] <= seen[:10]:
            continue
        brand, category = market.classify(row["title"])
        if group != market.query_for(brand, category):
            continue
        records[uid] = dict(row, brand=brand, category=category, seen=seen)
    # Retain the latest observation of probable relistings within a product class.
    keep, covers = [], set()
    for r in sorted(records.values(), key=lambda r: (r["seen"], r["date"], r["id"]), reverse=True):
        key = (r["brand"], r["category"], r["image"], r["size"], r["amount"])
        if r["image"] and key in covers:
            continue
        covers.add(key)
        keep.append({k: r.get(k) for k in FIELDS})
    return keep


@lru_cache(maxsize=12000)
def features(title):
    normalized = re.sub(r"\b(?:5|five)[ -]?zip\b", "fivezip", title.lower())
    tokens = [w for w in re.findall(r"[a-z]{2,}|[\u4e00-\u9fff]{2,}", normalized) if w not in STOP]
    return frozenset(tokens + [" ".join(pair) for pair in zip(tokens, tokens[1:])])


def percentile(rows, q):
    ordered = sorted((r["amount"], w) for w, r in rows)
    threshold = sum(w for _, w in ordered) * q
    for price, weight in ordered:
        threshold -= weight
        if threshold <= 0:
            return price
    return ordered[-1][0]


def neighbors(item, pool, stamp):
    """Cosine overlap of binary TF-IDF vectors. IDF uses only earlier comparable sales."""
    tf = features(item["title"])
    docs = [features(r["title"]) for r in pool]
    df = Counter(t for doc in docs for t in doc)
    weights = {t: log((1 + len(docs)) / (1 + n)) ** 2 for t, n in df.items()}

    def norm(tokens):
        return sqrt(sum(weights.get(t, 0) for t in sorted(tokens))) or 1

    length = norm(tf)
    ranked = []
    for r, doc in zip(pool, docs):
        cosine = sum(weights[t] for t in sorted(tf & doc)) / (length * norm(doc))
        sim = cosine * 4
        for k, boost in [("season", 1.25), ("condition", 0.42), ("size", 0.24)]:
            if item.get(k) and item[k] == r.get(k):
                sim += boost
        age = (stamp - date.fromisoformat(r["date"])).days
        ranked.append((exp(min(sim, 3.5) - age / 900), r))
    ranked.sort(key=lambda v: (v[0], v[1]["date"], v[1]["id"]), reverse=True)
    top = ranked[:15]
    low, price, high = [percentile(top, q) for q in (0.25, 0.5, 0.75)]
    effective = sum(w for w, _ in top) ** 2 / sum(w * w for w, _ in top)
    return dict(
        price=price,
        low=low,
        high=high,
        count=len(top),
        ids=[r["id"] for _, r in top],
        effective=round(effective, 1),
        scope="相似成交 · 文本与属性",
        quality="可比样本" if effective >= 6 and len(top) >= 8 and low < high <= low * 2.5 else "仅供参考",
    )


def predict(item, sample, asof, method):
    stamp = min(asof, date.fromisoformat(sample["observed"]))
    result = pricing.forecast(sample, item, today=stamp)
    if method == "rules" or result["price"] is None:
        return dict(result, method="rules")
    cutoff = (stamp - timedelta(days=pricing.WINDOW)).isoformat()
    pool = [
        r
        for r in sample["rows"]
        if r["sold"]
        and cutoff <= r["date"] <= stamp.isoformat()
        and r["id"] != item["id"]
        and (not item["image"] or r["image"] != item["image"])
    ]
    if method == "neighbors":
        matched = neighbors(item, pool, stamp)
        # No borrowing weaker confidence from a second model on poorly matched icons.
        if result["quality"] == "仅供参考":
            matched["quality"] = "仅供参考"
        result.update(
            matched, latest=max(r["date"] for r in pool if r["id"] in matched["ids"]), trend=None
        )
    return dict(result, method=method)


def metrics(rows):
    if not rows:
        return {}
    return {
        name: dict(
            mae=round(sum(abs(r[2] - r[idx]) for r in rows) / len(rows), 2),
            mdape=round(median(abs(r[idx] / r[2] - 1) for r in rows) * 100, 1),
        )
        for idx, name in enumerate(METHODS, 3)
    }


def replay(samples, end):
    """Prior half-year for model choice, then a frozen strategy on the last 180 days."""
    start, split = [(end - timedelta(days=n)).isoformat() for n in (360, 180)]
    valid, test = [], []
    counts = Counter()
    bygroup = defaultdict(list)
    for group, sample in samples.items():
        for r in sample["rows"]:
            if not start < r["date"] <= end.isoformat():
                continue
            day = date.fromisoformat(r["date"]) - timedelta(days=1)
            phase = "valid" if r["date"] <= split else "test"
            counts[phase] += 1
            base = pricing.forecast(sample, r, today=day)
            if base["price"] is None:
                continue
            lower = (day - timedelta(days=pricing.WINDOW)).isoformat()
            pool = [
                s
                for s in sample["rows"]
                if lower <= s["date"] < r["date"]
                and s["id"] != r["id"]
                and (not r["image"] or s["image"] != r["image"])
            ]
            simple = median(
                s["amount"] for s in sorted(pool, key=lambda x: x["date"], reverse=True)[:30]
            )
            near = neighbors(r, pool, day)
            row = [r["date"], r["id"], r["amount"], simple, base["price"], near["price"]]
            (valid if phase == "valid" else test).append(row)
            if phase == "test":
                bygroup[group].append(row)
    scores = metrics(valid)
    chosen = "rules"
    if (
        len(valid) >= 30
        and scores["neighbors"]["mdape"] < scores["rules"]["mdape"]
        and scores["neighbors"]["mae"] <= scores["rules"]["mae"]
    ):
        chosen = "neighbors"
    # The second period is a release gate, not an independent estimate of live performance.
    nominee = chosen
    holdout = metrics(test)
    if nominee == "neighbors" and (
        len(test) < 30
        or any(
            holdout[nominee][m] >= holdout[ref][m]
            for ref in ("baseline", "rules")
            for m in ("mdape", "mae")
        )
    ):
        chosen = "rules"
    idx = 3 + METHODS.index(chosen)
    groups = {}
    for key, rows in bygroup.items():
        chart = sorted([r[0], r[2], r[idx]] for r in rows)
        groups[key] = dict(
            tested=len(chart),
            replay=chart,
            mdape=metrics(rows)[chosen]["mdape"] if len(rows) >= 10 else None,
        )
    return (
        dict(
            start=start,
            split=split,
            end=end.isoformat(),
            chosen=chosen,
            nominee=nominee,
            valid=dict(total=counts["valid"], tested=len(valid), metrics=scores),
            test=dict(total=counts["test"], tested=len(test), metrics=holdout),
        ),
        groups,
    )


def freeze(previous, cards, now):
    """One immutable estimate per ID per 180-day window. No backfilling stale feeds."""
    since = (now.date() - timedelta(days=180)).isoformat()
    forecasts = {
        uid: p for uid, p in previous.items() if since <= p["at"][:10] <= now.date().isoformat()
    }
    for card in cards:
        f = card["pricing"]
        if f["price"] is None or card["id"] in forecasts:
            continue
        lag = now - datetime.fromisoformat(card["observed"])
        if timedelta(0) <= lag <= timedelta(hours=2):
            forecasts[card["id"]] = dict(at=now.isoformat(), price=f["price"], method=f["method"])
    return forecasts


def prospective(forecasts, sales):
    """Only an explicit later sale for this ID can resolve a forecast. Exclude same-day sales."""
    resolved = []
    for uid, p in forecasts.items():
        r = sales.get(uid)
        if r and p["at"][:10] < r[2]:
            resolved.append((p["price"], r[1]))
    return dict(
        frozen=len(forecasts),
        resolved=len(resolved),
        mae=round(sum(abs(p - y) for p, y in resolved) / len(resolved), 2) if resolved else None,
        mdape=round(100 * median(abs(p / y - 1) for p, y in resolved), 1)
        if len(resolved) >= 10
        else None,
    )
