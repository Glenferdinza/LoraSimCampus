"""Model kampus: PDR, RSSI, dan SNR dari ringkasan drive test LoRa di sebuah kampus.

Data: 26 link x 6 SF, jarak 24,7 sampai 288 m, 17 dBm, BW 125 kHz, CR 4/5, 915 MHz.
Tidak ada nama lokasi atau koordinat di file data. Dibuat oleh tools/build_campus_data.py.
"""

import json
import math
import os
from functools import lru_cache

PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data", "campus_links.json")


@lru_cache(maxsize=1)
def data():
    with open(PATH, encoding="utf-8") as f:
        return json.load(f)


def rentang():
    d = [r["jarak_m"] for r in data()["links"]]
    return min(d), max(d)


def bobot(jarak, links, h):
    """Bobot Gauss pada ln(jarak): link yang jaraknya mirip lebih berpengaruh."""
    x = [-0.5 * ((math.log(jarak) - math.log(r["jarak_m"])) / h) ** 2 for r in links]
    m = max(x)
    return [math.exp(v - m) for v in x]


def links_sf(sf):
    return [r for r in data()["links"] if r["sf"] == sf]


def pilih_link(jarak, sf, rng):
    links = links_sf(sf)
    return rng.choices(links, weights=bobot(jarak, links, data()["bandwidth"]))[0]


def pdr_harapan(jarak, sf, links=None, h=None):
    links = links_sf(sf) if links is None else links
    w = bobot(jarak, links, h or data()["bandwidth"])
    return sum(a * r["pdr"] for a, r in zip(w, links)) / sum(w)
