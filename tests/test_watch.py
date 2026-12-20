from datetime import datetime, timezone
import json
from pathlib import Path
import sqlite3
from tempfile import TemporaryDirectory
from unittest import TestCase
from zoneinfo import ZoneInfo
from studio import goofish, public_feed, watch_feed


class WatchTests(TestCase):
    def test_public_index_contains_only_comparison_fields(self):
        data = public_feed.initial()
        data["private"] = "not-public"
        result = watch_feed.project(data)
        self.assertGreater(len(result["cards"]), 100)
        self.assertEqual(set(result), {"cards", "fx", "version"})
        for card in result["cards"]:
            self.assertEqual(
                set(card),
                {"id", "title", "brand", "category", "season", "amount", "size", "observed", "pricing"},
            )
            self.assertNotIn("ids", card["pricing"])
        self.assertNotIn("not-public", json.dumps(result))

    def test_goofish_database_is_read_only_and_drops_profile_fields(self):
        now = datetime(2026, 12, 20, tzinfo=timezone.utc)
        with TemporaryDirectory() as tmp:
            path = Path(tmp) / "app.sqlite3"
            db = sqlite3.connect(path)
            db.execute(
                "CREATE TABLE price_snapshots(id INTEGER PRIMARY KEY,item_id TEXT,snapshot_time TEXT,price REAL,title TEXT,seller TEXT)"
            )
            db.executemany(
                "INSERT INTO price_snapshots VALUES(NULL,?,?,?,'Raf Simons','private')",
                [
                    ("123456", "2026-12-19T21:00:00", 3400),
                    ("123457", "2026-12-21T21:00:00", 3000),
                    ("abcdef", "2026-12-19T21:00:00", 3400),
                    ("123456", "2025-12-19T21:00:00", 3400),
                ],
            )
            db.commit()
            db.close()
            before = path.read_bytes()
            records = goofish.snapshots(path, now=now, zone=ZoneInfo("Asia/Shanghai"))
            self.assertEqual(path.read_bytes(), before)
            self.assertEqual(
                records,
                [
                    dict(
                        item_id="123456",
                        snapshot_time="2026-12-19T13:00:00+00:00",
                        price=3400,
                        title="Raf Simons",
                    )
                ],
            )
