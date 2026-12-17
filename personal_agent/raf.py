"""Conservative namesake and season clues. Neither certifies an original garment."""
import re

BRAND = 'Raf Simons'
NAME = re.compile(r'(?<![a-z])raf[\s.-]*simons(?![a-z])|拉夫[ ·•]*(?:西蒙斯|西蒙兹)', re.I)
OTHER = re.compile(
    r'(?<![a-z])(?:redux|mmxxii|re[- ]?issue|re[- ]?edition|replica|reprint|repro|bootleg|inspired|style|'
    r'prada|dior|calvin klein|205w39nyc|jil sander|adidas|fred perry|eastpak|'
    r'raf\s*(?:by|x)\s*raf|simons\s+(?:x|by|for)|raf\s+simons\s+archive[s]?\s+redux)(?![a-z])'
    r'|复刻|再版|副线|支线|致敬|联名|同款|平替|仿款|风格|普拉达|迪奥|吉尔桑德|阿迪达斯', re.I)
COLLECTIONS = {
    'AW01': 'Riot! Riot! Riot!', 'SS02': 'Fear Generation', 'AW02': 'Virginia Creeper',
    'SS03': 'Consumed', 'AW03': 'Closer', 'AW04': 'Waves',
    'SS05': 'History of the World', 'AW05': 'History of My World',
}
NAMES = {key: re.compile(r'(?<![a-z])' + (r'riot(?:[\s!.,-]+riot){2}' if key == 'AW01'
         else re.escape(title).replace(r'\ ', r'\s+')) + r'(?![a-z])', re.I)
         for key, title in COLLECTIONS.items()}
SEASON = re.compile(r'(?<![a-z])([saf])\s*[/.-]?\s*([sw])\s*[\x27’.-]?\s*((?:19|20)?\d{2})(?!\d)', re.I)


def season_hint(title, *, names=True):
    """Return one consistent seller-attributed season, or nothing for unknown/conflicting text."""
    seasons = {key for key, pattern in NAMES.items() if names and pattern.search(title)}
    for a, b, digits in SEASON.findall(title.lower()):
        if a+b in ('ss', 'aw', 'fw'):
            seasons.add(('SS' if a == 's' else 'AW') + digits[-2:])
    for digits, code in re.findall(r'(?<![0-9/-])((?:19|20)?\d{2})(aw|fw|ss)(?![a-z])', title.lower()):
        seasons.add(('SS' if code == 'ss' else 'AW') + digits[-2:])
    for year, cn in re.findall(r'(?<!\d)((?:19|20)?\d{2})年?\s*(春夏|秋冬)', title):
        seasons.add(('SS' if cn == '春夏' else 'AW') + year[-2:])
    return next(iter(seasons)) if len(seasons) == 1 else ''


def early_season(title):
    hint = season_hint(title)
    if OTHER.search(title) or re.search(r'\bcloser with nylon\b', title, re.I) or re.search(r'(?<!\d)20(?:0[7-9]|[1-9]\d)(?!\d)', title):
        return ''
    if hint and (95 <= int(hint[2:]) <= 99 or int(hint[2:]) <= 5):
        return hint
    return ''
