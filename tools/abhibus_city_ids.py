"""Print AbhiBus city IDs from the routes.json bundled in the AbhiBus APK.

Usage:
  unzip -p base.apk assets/routes.json > routes.json
  python3 tools/abhibus_city_ids.py routes.json Hyderabad Bangalore Goa

Each route looks like {"rn": "Hyderabad-Bangalore", "rv": "3-7"}: names and IDs
joined by "-". With no city names, prints every city and its ID as CSV.
"""
import collections
import json
import sys


def city_ids(path):
    with open(path, encoding="utf-8") as f:
        routes = json.load(f)["routesList"]
    ids = collections.defaultdict(collections.Counter)
    for r in routes:
        names, values = r["rn"].split("-"), r["rv"].split("-")
        if len(names) == 2 and len(values) == 2:
            for name, value in zip(names, values):
                ids[name.strip()][value] += 1
    # A name can map to more than one ID in rare cases; keep the most used.
    return {name: int(c.most_common(1)[0][0]) for name, c in ids.items()}


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    ids = city_ids(sys.argv[1])
    wanted = sys.argv[2:]
    if wanted:
        lower = {k.lower(): (k, v) for k, v in ids.items()}
        for w in wanted:
            print(w, lower.get(w.lower(), ("?", "not found")))
    else:
        print("city,abhibus_id")
        for name, value in sorted(ids.items()):
            print(f"{name},{value}")


if __name__ == "__main__":
    main()
