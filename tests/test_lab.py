"""Public archive reproducibility checks. No network, models, local database or secrets."""
from datetime import date, datetime, timedelta, timezone
from unittest import TestCase
from unittest.mock import patch

from studio import analysis, lab, public_feed

NOW = datetime(2026, 12, 19, 12, tzinfo=timezone.utc)
TODAY = NOW.date()
GROUP = "Vetements bomber"
FEEDS = {GROUP: dict(observed_at=NOW.isoformat())}


def listing(uid, days=1, amount=100, **updates):
    row = dict(
        id=str(uid),
        title="Vetements Bomber",
        amount=amount,
        date=(TODAY - timedelta(days=days)).isoformat(),
        sold=True,
        image="photo" + str(uid),
        season="",
        condition="is_used",
        size="M",
    )
    return {**row, **updates}


def sample(rows):
    return dict(brand="Vetements", category="Bomber", observed=TODAY.isoformat(), rows=rows)


class LabTests(TestCase):
    def test_capture_removes_unknown_fields_future_and_probable_reposts(self):
        def batch(*rows):
            return {r["id"]: (NOW.isoformat(), GROUP, r) for r in rows}

        rows = batch(
            listing(1, seller="private"),
            listing(2, image="photo1"),
            listing(3, days=-1),
            listing(4, days=1600),
            listing(5, sold=False),
        )
        history = lab.ledger(FEEDS, rows)
        self.assertEqual(len(history), 1)
        self.assertNotIn("seller", history[0])
        self.assertEqual(history, lab.ledger(FEEDS, {}, history))
        self.assertEqual([], lab.ledger(FEEDS, batch(listing(history[0]["id"], sold=False)), history))

    def test_all_methods_exclude_same_day_future_photos_and_self(self):
        prior = [listing(n, days=20 + n) for n in range(5)]
        item = listing(7, days=5, amount=600)
        rows = prior + [
            listing(8, days=5, amount=800),
            listing(9, days=2, amount=700),
            listing(10, days=8, image="photo7", amount=900),
            item,
        ]
        before = TODAY - timedelta(days=6)
        for name in ["rules", "neighbors"]:
            a = lab.predict(item, sample(rows), before, name)
            b = lab.predict(dict(item, amount=4), sample(rows), before, name)
            self.assertEqual(a, b)
            self.assertEqual(a["price"], 100)
            self.assertEqual(set(a["ids"]), {str(n) for n in range(5)})
        observed = []

        def log_candidates(r, pool, stamp):
            self.assertTrue(all(s["date"] < r["date"] and s["image"] != r["image"] for s in pool))
            if r["id"] == "7":
                observed.extend(s["id"] for s in pool)
            return {"price": 100}

        with patch.object(lab, "neighbors", side_effect=log_candidates):
            bench, groups = lab.replay({GROUP: sample(rows)}, TODAY)
        self.assertCountEqual(observed, [str(n) for n in range(5)])
        self.assertEqual(bench["chosen"], "rules")
        self.assertIsNone(groups[GROUP]["mdape"])

    def test_no_prices_on_inadequate_samples(self):
        for pool in [[], [listing(n) for n in range(4)], [listing(n, 400 + n) for n in range(12)]]:
            self.assertIsNone(lab.predict(listing(100), sample(pool), TODAY, "neighbors")["price"])
        result, groups = lab.replay({}, TODAY)
        self.assertFalse(groups)
        self.assertEqual(result["test"]["metrics"], {})

    def test_disjoint_time_windows_and_release_gate(self):
        # Enough records on both sides. Neighbours improve selection data but fail later.
        rows = [listing(n, days=380 - n * 4) for n in range(95)]

        def evaluate(period, expect):
            def candidate(r, pool, stamp):
                return dict(
                    price=period if date.fromisoformat(r["date"]) > TODAY - timedelta(days=180) else 100
                )

            with patch.object(lab, "neighbors", side_effect=candidate), patch.object(
                lab.pricing, "forecast", return_value=dict(price=150)
            ):
                bench, groups = lab.replay({GROUP: sample(rows)}, TODAY)
            self.assertEqual(bench["nominee"], "neighbors")
            self.assertEqual(bench["chosen"], expect)
            self.assertTrue(
                all(bench["split"] < d <= bench["end"] for d, _, _ in groups[GROUP]["replay"])
            )
            self.assertEqual(bench["valid"]["total"] + bench["test"]["total"], 89)

        evaluate(200, "rules")
        for r in rows:
            r["amount"] = 120 if int(r["id"]) % 2 else 100

        def known_pattern(r, pool, stamp):
            return dict(price=120 if int(r["id"]) % 2 else 100)

        with patch.object(lab, "neighbors", side_effect=known_pattern), patch.object(
            lab.pricing, "forecast", return_value=dict(price=150)
        ):
            self.assertEqual(lab.replay({GROUP: sample(rows)}, TODAY)[0]["chosen"], "neighbors")

    def test_freeze_once_and_resolve_only_on_a_later_sale(self):
        card = dict(id="7", observed=NOW.isoformat(), pricing=dict(price=120, method="rules"))
        first = lab.freeze({}, [card, dict(card, id="8", pricing=dict(price=None))], NOW)
        card["pricing"]["price"] = 900
        self.assertEqual(first, lab.freeze(first, [card], NOW + timedelta(hours=1)))
        self.assertFalse(lab.freeze({}, [card], NOW + timedelta(hours=3)))
        self.assertFalse(lab.freeze(first, [], NOW + timedelta(days=181)))
        self.assertEqual(lab.prospective(first, {})["resolved"], 0)
        self.assertEqual(lab.prospective(first, {"7": ["", 100, "2026-12-19"]})["resolved"], 0)
        self.assertEqual(
            lab.prospective(first, {"7": ["", 100, "2026-12-20"]}),
            dict(frozen=1, resolved=1, mae=20, mdape=None),
        )

    def test_evidence_only_admits_known_ids_and_server_prices(self):
        card = dict(id="7", amount=100)
        request = dict(action="analysis", listing="7", question="value", nonce=2, amount=1)
        self.assertEqual(analysis.requested(request, 1, [card]), (2, card, "value"))
        for update in [dict(question="untrusted"), dict(listing="8"), dict(nonce=1), dict(nonce=True)]:
            self.assertIsNone(analysis.requested({**request, **update}, 1, [card]))

    def test_card_sale_ids_and_tally_reconcile(self):
        data = public_feed.compile_market(public_feed.initial())
        self.assertEqual(len(data["cards"]), data["quality"]["active"])
        self.assertEqual(len(data["sales"]), data["quality"]["sold"])
        for c in data["cards"]:
            self.assertNotIn(c["id"], data["sales"])
            for uid in c["pricing"]["ids"]:
                self.assertEqual(data["sales"][uid][4:], [c["brand"], c["category"]])
        self.assertEqual(
            sum(g["tested"] for g in data["validation"].values()), data["benchmark"]["test"]["tested"]
        )
