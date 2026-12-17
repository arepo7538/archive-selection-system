"""Shared public Grailed search settings. No user credentials."""
ALGOLIA_URL    = "https://mnrwefss2q-dsn.algolia.net/1/indexes/*/queries"
ALGOLIA_PARAMS = {
    "x-algolia-agent":        "Algolia for JavaScript (4.14.2); Browser (lite)",
    "x-algolia-api-key":      "c89dbaddf15fe70e1941a109bf7c2a3d",  # public_search_key from /api/config
    "x-algolia-application-id": "MNRWEFSS2Q",
}
HEADERS = {
    "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
                  "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    "Accept": "application/json",
}
