"""Read a public board.json on stdin to reproduce sample and evaluation counts."""
import json
import sys

from studio import public_feed


def audit(snapshot):
    data = public_feed.board(snapshot)
    cards = data["cards"]
    return dict(
        quality=dict(
            data["quality"],
            brands=len({i["brand"] for i in cards}),
            indexed=sum(bool(c["vector"]) for c in cards),
            comparable=sum(c["pricing"]["quality"] == "可比样本" for c in cards),
        ),
        benchmark=data["benchmark"],
        observed=data["sources"],
        failed=data["failed"],
        groups={g: {"tested": r["tested"], "mdape": r["mdape"]} for g, r in data["validation"].items()},
    )


if __name__ == "__main__":
    print(json.dumps(audit(public_feed.decode(sys.stdin.read())), ensure_ascii=False, indent=2))
