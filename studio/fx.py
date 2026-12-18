"""Daily ECB reference rates, in units of each currency per euro."""
from datetime import date
from http.client import HTTPException
from math import isfinite
from urllib.request import urlopen
from xml.etree import ElementTree

URL = 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml'
UNITS = ('USD', 'JPY', 'CNY')


def checked(record, today):
    if not isinstance(record, dict):
        return None
    try:
        day = date.fromisoformat(record['date'])
        if not 0 <= (today - day).days <= 7:
            return None
        rates = {key: float(record[key]) for key in UNITS if type(record[key]) in (int, float, str)}
        if len(rates) == len(UNITS) and all(isfinite(rate) and rate > 0 for rate in rates.values()):
            return dict(date=day.isoformat(), **rates)
    except (KeyError, TypeError, ValueError, OverflowError):
        pass
    return None


def daily():
    with urlopen(URL, timeout=6) as response:
        root = ElementTree.fromstring(response.read(64_000))
    day = root.find('.//{*}Cube[@time]')
    if day is None:
        return None
    rates = {row.get('currency'): row.get('rate') for row in day if row.get('currency') in UNITS}
    return dict(date=day.get('time'), **rates)


def update(previous, now):
    today = now.date()
    last = checked(previous, today)
    if last and last['date'] == today.isoformat():
        return last
    try:
        current = checked(daily(), today)
        if current and (not last or current['date'] >= last['date']):
            return current
    except (OSError, HTTPException, ElementTree.ParseError, ValueError, LookupError):
        pass
    print('::warning::ECB daily rates unavailable. Keeping valid previous rates only.')
    return last
