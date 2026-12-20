"""Read only price history from Usagi-org/ai-goofish-monitor's public SQLite schema."""
import argparse
from contextlib import closing
from datetime import datetime, timedelta, timezone
import json
from pathlib import Path
import re
import sqlite3
from zoneinfo import ZoneInfo


def snapshots(path, *, now, zone):
    """Naive upstream times are local to the machine that collected them."""
    cutoff = now - timedelta(days=90)
    result = []
    with closing(sqlite3.connect(path.resolve(strict=True).as_uri() + "?mode=ro", uri=True)) as db:
        db.execute("PRAGMA query_only=ON")
        db.execute("PRAGMA trusted_schema=OFF")
        if not db.execute(
            "SELECT 1 FROM sqlite_master WHERE type='table' AND name='price_snapshots'"
        ).fetchone():
            raise ValueError("未找到 ai-goofish-monitor 的 price_snapshots 表")
        rows = db.execute(
            "SELECT item_id, snapshot_time, title, price FROM price_snapshots "
            "ORDER BY snapshot_time DESC, id DESC LIMIT 6000"
        )
        for uid, stamp, title, price in rows:
            if (
                not re.fullmatch(r"\d{5,22}", str(uid))
                or not isinstance(title, str)
                or not title.strip()
            ):
                continue
            try:
                at = datetime.fromisoformat(stamp.replace("Z", "+00:00"))
                if not at.tzinfo:
                    at = at.replace(tzinfo=zone)
                amount = float(price)
            except (TypeError, AttributeError, ValueError):
                continue
            if cutoff <= at <= now and 20 <= amount <= 1_000_000:
                result.append(
                    dict(
                        item_id=str(uid),
                        title=title[:260],
                        price=amount,
                        snapshot_time=at.astimezone(timezone.utc).isoformat(),
                    )
                )
    return result[::-1]


def main():
    parser = argparse.ArgumentParser(description="只读导出闲鱼监控历史，供 Archive 本机扩展导入")
    parser.add_argument("db", type=Path)
    parser.add_argument("--timezone", default="Asia/Shanghai")
    parser.add_argument("--out", type=Path, default=Path("data/goofish-history.json"))
    args = parser.parse_args()
    rows = snapshots(args.db, now=datetime.now(timezone.utc), zone=ZoneInfo(args.timezone))
    args.out.parent.mkdir(parents=True, exist_ok=True)
    if args.out.resolve() == args.db.resolve() or args.out.suffix.lower() != ".json":
        raise ValueError("请选择独立的 .json 输出文件")
    with args.out.open("x", encoding="utf-8") as file:
        json.dump(rows, file, ensure_ascii=False)
    print(f"已导出 {len(rows)} 条价格记录至 {args.out}")


if __name__ == "__main__":
    main()
