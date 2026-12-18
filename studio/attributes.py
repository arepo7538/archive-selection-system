"""Fashionpedia 2020 global attribute IDs, matched only against seller titles.

Source: https://s3.amazonaws.com/ifashionist-dataset/annotations/attributes_val2020.json
These are text hints, not verified details or predictions from a segmentation model.
"""
import re

# Preserve ontology IDs across translations and seller spelling variants.
RULES = {
    16: ('连帽卫衣', r'hoodie|hoody'),
    17: ('西装夹克', r'blazer'),
    19: ('蓬松夹克', r'puffer'),
    20: ('机车夹克', r'biker|riders?|moto'),
    21: ('卡车夹克', r'trucker'),
    22: ('飞行夹克', r'bomber|ma-?1'),
    23: ('套头风衣', r'anorak'),
    29: ('运动夹克', r'track jacket'),
    30: ('防风夹克', r'windbreaker'),
    34: ('棒球夹克', r'varsity'),
    36: ('牛仔裤', r'jeans|denim pants'),
    40: ('工装裤', r'cargo (?:trousers|pants)|cargos'),
    80: ('派克大衣', r'parka'),
    81: ('风衣', r'trench(?:coat)?'),
    114: ('不对称', r'asymmetric(?:al)?'),
    125: ('靴型裤', r'boot[- ]?cut'),
    131: ('宽松', r'baggy'),
    132: ('阔腿', r'wide[- ]leg'),
    138: ('廓形加大', r'over[- ]?sized?'),
    156: ('无袖', r'sleeveless'),
    183: ('V 领', r'v[- ]?neck'),
    198: ('高翻领', r'turtle[- ]?neck'),
    206: ('插肩袖', r'raglan'),
    226: ('双排扣', r'double[- ]breasted'),
    229: ('拉链', r'zip(?:s|ped|[- ]?up)?'),
    290: ('麂皮', r'suede'),
    291: ('羊剪绒', r'shearling'),
    297: ('做旧', r'distress(?:ed)?'),
    298: ('水洗', r'washed|wash'),
    301: ('印花', r'print(?:ed)?'),
    303: ('绗缝', r'quilt(?:ed)?'),
    304: ('褶裥', r'pleat(?:ed|s)?'),
    321: ('迷彩', r'camo(?:uflage)?'),
    322: ('格纹', r'checks?|checked|plaid'),
    328: ('条纹', r'stripe[ds]?'),
    330: ('人字纹', r'herringbone'),
}
NAMES = {k: v[0] for k,v in RULES.items()}
PATTERNS = {k: re.compile(r'\b(?:'+v[1]+r')\b',re.I) for k,v in RULES.items()}


def match(title):
    return [k for k,pattern in PATTERNS.items() if pattern.search(title)]
