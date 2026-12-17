"""Brand spellings shared by the personal desk and public listing filters."""
from personal_agent import raf

EXPLORE = {
    'Helmut Lang': r'(?<![a-z])helmut[\s.-]*lang(?![a-z])|海尔穆特[ ·]*朗',
    'Maison Margiela': r'(?<![a-z])(?:(?:maison|martin)[\s.-]*){0,2}margiela(?![a-z])|马吉拉',
    'Undercover': r'(?<![a-z])undercover(?![a-z])|高桥盾',
}
ROUTES = {'helmut': 'Helmut Lang', 'raf': raf.BRAND, 'margiela': 'Maison Margiela',
          'undercover': 'Undercover', 'balenciaga': 'Balenciaga', 'vetements': 'Vetements'}
