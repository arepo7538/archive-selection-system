"""Project only the public Grailed fields needed for a local cross-market comparison."""
import json
from pathlib import Path
import sys

from studio import public_feed


def project(snapshot):
    board = public_feed.compile_market(snapshot)
    cards = []
    for item in board["cards"]:
        row = {
            key: item[key]
            for key in ("id", "title", "brand", "category", "size", "season", "amount", "observed")
        }
        row["pricing"] = {
            key: item["pricing"].get(key)
            for key in ("price", "quality", "scope", "count", "low", "latest")
        }
        cards.append(row)
    return {"version": 1, "fx": snapshot.get("fx"), "cards": cards}


if __name__ == "__main__":
    data = project(public_feed.decode(Path(sys.argv[1]).read_text()))
    if not data["cards"]:
        raise ValueError("Refusing an empty monitor index")
    Path(sys.argv[2]).write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n")
