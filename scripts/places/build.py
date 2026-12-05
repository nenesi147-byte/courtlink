"""Builds CourtLink's countries, states (or regions) and main cities from Natural Earth (public domain).

Usage: python3 -I build.py NE_DIR OUT_DIR
NE_DIR holds ne_10m_admin_1_states_provinces.geojson and ne_10m_populated_places.geojson
from github.com/nvkelso/natural-earth-vector (geojson folder). Needs shapely and pytz.
Writes places.json (for the database) and timezone_countries.json (for guessing a visitor's country).
"""
import collections
import json
import os
import re
import sys
import unicodedata

import pytz
from shapely.geometry import Point, shape
from shapely.ops import unary_union
from shapely.strtree import STRtree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from countries import COUNTRIES  # noqa: E402

NE, OUT = sys.argv[1], sys.argv[2]

# Countries whose Natural Earth states are too fine grained: group them into the level people use.
GROUP_BY = {'GB': 'geonunit', 'FR': 'region', 'IT': 'region', 'ES': 'region', 'PH': 'region', 'SI': 'region',
            'LV': 'region', 'UG': 'region', 'HU': 'region'}

# What each country calls its states.
LABELS = {
    'US': 'State', 'NG': 'State', 'DE': 'State', 'AT': 'State', 'MX': 'State', 'BR': 'State', 'VE': 'State', 'MY': 'State',
    'IN': 'State', 'AU': 'State', 'CA': 'Province', 'ZA': 'Province', 'AR': 'Province', 'CN': 'Province', 'ID': 'Province',
    'AO': 'Province', 'RW': 'Province', 'NL': 'Province', 'BE': 'Province', 'PK': 'Province', 'IR': 'Province',
    'TR': 'Province', 'KR': 'Province', 'PL': 'Province', 'PA': 'Province', 'DO': 'Province', 'CD': 'Province',
    'TH': 'Province', 'VN': 'Province', 'KE': 'Province', 'ZW': 'Province', 'KW': 'Governorate', 'JO': 'Governorate',
    'LB': 'Governorate', 'EG': 'Governorate', 'TN': 'Governorate', 'BH': 'Governorate', 'OM': 'Governorate',
    'GB': 'Nation', 'IE': 'County', 'LT': 'County', 'EE': 'County', 'HR': 'County', 'NO': 'County', 'SE': 'County',
    'TW': 'County', 'JP': 'Prefecture', 'CH': 'Canton', 'AE': 'Emirate', 'IL': 'District', 'PT': 'District',
    'RS': 'District', 'BS': 'District', 'CO': 'Department', 'UY': 'Department', 'BJ': 'Department', 'JM': 'Parish',
    'QA': 'Municipality', 'ME': 'Municipality',
}

# Prices are shown as the symbol followed by the number, like ₦1,500. At most 3 characters each.
CURRENCY = {
    'NG': '₦', 'GH': 'GH₵', 'KE': 'KSh', 'ZA': 'R', 'EG': 'E£', 'MA': 'MAD', 'SN': 'CFA', 'CM': 'CFA', 'CI': 'CFA',
    'AO': 'Kz', 'RW': 'RF', 'ET': 'Br', 'TN': 'DT', 'UG': 'USh', 'TZ': 'TSh', 'CD': 'FC', 'ML': 'CFA', 'BJ': 'CFA',
    'TG': 'CFA', 'ZW': 'US$', 'US': '$', 'CA': 'CA$', 'MX': 'MX$', 'PR': '$', 'DO': 'RD$', 'JM': 'J$', 'BS': 'B$',
    'BR': 'R$', 'AR': 'AR$', 'CO': 'COP', 'VE': 'Bs', 'CL': 'CLP', 'PE': 'S/', 'UY': '$U', 'PA': 'B/.', 'GB': '£',
    'IE': '€', 'FR': '€', 'DE': '€', 'ES': '€', 'IT': '€', 'PT': '€', 'NL': '€', 'BE': '€', 'CH': 'CHF', 'AT': '€',
    'GR': '€', 'TR': '₺', 'RS': 'RSD', 'HR': '€', 'SI': '€', 'BA': 'KM', 'ME': '€', 'LT': '€', 'LV': '€', 'EE': '€',
    'PL': 'zł', 'CZ': 'Kč', 'HU': 'Ft', 'SE': 'kr', 'DK': 'kr', 'NO': 'kr', 'FI': '€', 'UA': '₴', 'RU': '₽',
    'SA': 'SAR', 'AE': 'AED', 'QA': 'QAR', 'KW': 'KD', 'BH': 'BD', 'OM': 'OMR', 'JO': 'JD', 'LB': 'LBP', 'IL': '₪',
    'IR': 'IRR', 'CN': '¥', 'JP': '¥', 'KR': '₩', 'TW': 'NT$', 'PH': '₱', 'IN': '₹', 'ID': 'Rp', 'MY': 'RM',
    'SG': 'S$', 'TH': '฿', 'VN': '₫', 'PK': 'Rs', 'AU': 'A$', 'NZ': 'NZ$',
}

# Cities CourtLink already has, with their neighbourhood lists and map settings. They keep their ids.
EXISTING = {('NG', 'Abuja'): 'abuja', ('NG', 'Lagos'): 'lagos'}

MAX_CITIES_PER_STATE = 15

# English names for grouped regions that Natural Earth keeps in the local language.
GROUP_NAMES = {
    'Lombardia': 'Lombardy', 'Piemonte': 'Piedmont', 'Toscana': 'Tuscany', 'Sardegna': 'Sardinia',
    "Valle d'Aosta": 'Aosta Valley', 'Cataluña': 'Catalonia', 'País Vasco': 'Basque Country',
    'Islas Baleares': 'Balearic Islands', 'Canary Is.': 'Canary Islands', 'Valenciana': 'Valencia',
    'Foral de Navarra': 'Navarre', 'Andalucía': 'Andalusia', 'Aragón': 'Aragon',
}
SUFFIXES = (' State', ' Prefecture')
STATE_RENAMES = {'Free Hanseatic Bremen': 'Bremen'}
# States that share a name with another in the same country (a city and the area around it).
ID_RENAMES = {
    'US-DC': 'District of Columbia', 'AR-C': 'Buenos Aires City', 'AR-B': 'Buenos Aires Province',
    'HR-21': 'City of Zagreb', 'HR-01': 'Zagreb County', 'IE-TA': 'North Tipperary',
    'IE-TA-south-tipperary': 'South Tipperary', 'PE-LIM': 'Lima Region', 'PE-LIM-lima-province': 'Lima Province',
    'RU-ALT': 'Altai Krai', 'RU-MOS': 'Moscow Oblast', 'TW-CYQ': 'Chiayi County', 'TW-CYI': 'Chiayi City',
    'TW-HSQ': 'Hsinchu County', 'TW-HSZ': 'Hsinchu City', 'UA-30': 'Kyiv City', 'UA-32': 'Kyiv Oblast',
}


def state_name(p):
    name = (p.get('name_en') or p.get('name') or '').strip()
    for suffix in SUFFIXES:
        if name.endswith(suffix) and len(name) > len(suffix) + 2:
            name = name[: -len(suffix)]
    return STATE_RENAMES.get(name, name) or p['adm1_code']
SKIP_CLASSES = ('station', 'historic', 'park')


def slug(text):
    text = unicodedata.normalize('NFKD', text).encode('ascii', 'ignore').decode()
    return re.sub(r'[^a-z0-9]+', '-', text.lower()).strip('-') or 'x'


def fix_bounds(b):
    """[west, south, east, north], rounded. A box wider than half the world crosses the 180° line: flip it."""
    w, s, e, n = b
    return [round(w, 4), round(s, 4), round(e, 4), round(n, 4)]


def geom_bounds(geom):
    w, s, e, n = geom.bounds
    if e - w > 180:
        # Crosses the 180° line (Alaska, Chukotka, Fiji). Shift the western half east by 360°.
        xs = []
        for g in getattr(geom, 'geoms', [geom]):
            gw, gs, ge, gn = g.bounds
            xs.append((gw + 360 if gw < 0 else gw, ge + 360 if ge < 0 else ge))
        w = min(x[0] for x in xs)
        e = max(x[1] for x in xs)
    return fix_bounds([w, s, e, n])


# Countries whose far territories would make the map zoom out too far.
BBOX_OVERRIDES = {'US': [-125.0, 24.4, -66.9, 49.5]}


def main_bounds(geom, capital):
    """The box around the country's main land: the capital's piece, plus big pieces near it."""
    parts = list(getattr(geom, 'geoms', [geom]))
    home = min(parts, key=lambda g: g.distance(capital))
    biggest = max(g.area for g in parts)
    keep = [g for g in parts if g is home or (g.area >= 0.1 * biggest and g.distance(home) < 15)]
    return geom_bounds(unary_union(keep))


def percentile_bounds(points, pad=0.15):
    lngs = sorted(p[0] for p in points)
    lats = sorted(p[1] for p in points)
    k = max(0, int(len(points) * 0.04))
    w, e = lngs[k], lngs[-1 - k]
    s, n = lats[k], lats[-1 - k]
    dx, dy = max(e - w, 0.5) * pad, max(n - s, 0.5) * pad
    return fix_bounds([w - dx, s - dy, e + dx, n + dy])


def main():
    a1 = json.load(open(f'{NE}/ne_10m_admin_1_states_provinces.geojson'))['features']
    pp = json.load(open(f'{NE}/ne_10m_populated_places.geojson'))['features']
    by_iso3 = {iso3: (iso2, name) for iso2, iso3, name in COUNTRIES}

    # ---- States ----
    groups = collections.defaultdict(list)  # (cc, key) -> features
    for f in a1:
        p = f['properties']
        if p['adm0_a3'] not in by_iso3:
            continue
        cc = by_iso3[p['adm0_a3']][0]
        if cc == 'SI' and p['type_en'] == 'Statistical Region':
            continue
        field = GROUP_BY.get(cc)
        key = (p.get(field) if field else None) or p['name'] or p['adm1_code']
        groups[(cc, key)].append(f)

    states = []
    used_ids = set()
    for (cc, key), feats in groups.items():
        geom = unary_union([shape(f['geometry']).buffer(0) for f in feats])
        if len(feats) == 1 and not GROUP_BY.get(cc):
            p = feats[0]['properties']
            iso = p.get('iso_3166_2') or ''
            sid = iso if re.fullmatch(r'[A-Z]{2}-[A-Z0-9]{1,3}', iso) else f"{cc}-{slug(p['adm1_code'])}"
            center = [round(p['longitude'], 4), round(p['latitude'], 4)] if p.get('longitude') is not None else None
        else:
            sid = f'{cc}-{slug(key)}'
            center = None
        if sid in used_ids:
            sid = f'{sid}-{slug(key)}'
        used_ids.add(sid)
        rp = geom.representative_point()
        if len(feats) == 1 and not GROUP_BY.get(cc):
            shown = state_name(feats[0]['properties'])
        else:
            shown = GROUP_NAMES.get(key.strip(), key.strip())
        states.append({
            'id': sid, 'country': cc, 'name': ID_RENAMES.get(sid, shown), 'geom': geom,
            'center': center or [round(rp.x, 4), round(rp.y, 4)], 'bbox': geom_bounds(geom),
        })

    # Crimea and Sevastopol are listed under Ukraine, as recognised by the United Nations.
    for st in states:
        if st['id'] in ('UA-43', 'UA-40'):
            st['country'] = 'UA'

    tree = STRtree([s['geom'] for s in states])

    def state_for(cc, lng, lat):
        pt = Point(lng, lat)
        best = None
        for i in tree.query(pt):
            s = states[i]
            if s['geom'].contains(pt):
                return s
        # Coastal cities can sit just outside the simplified outline: take the nearest state in the country.
        for i in tree.query(pt.buffer(0.5)):
            s = states[i]
            if s['country'] == cc:
                d = s['geom'].distance(pt)
                if best is None or d < best[0]:
                    best = (d, s)
        return best[1] if best else None

    # ---- Cities ----
    by_state = collections.defaultdict(list)
    for f in pp:
        p = f['properties']
        if p['ADM0_A3'] not in by_iso3 and p.get('SOV_A3') not in by_iso3:
            continue
        iso3 = p['ADM0_A3'] if p['ADM0_A3'] in by_iso3 else p['SOV_A3']
        cc = by_iso3[iso3][0]
        cls = (p['FEATURECLA'] or '').lower()
        if any(word in cls for word in SKIP_CLASSES):
            continue
        lng, lat = p['LONGITUDE'], p['LATITUDE']
        st = state_for(cc, lng, lat)
        if not st:
            continue
        cc = st['country']
        by_state[st['id']].append({
            'name': p['NAME'], 'lng': round(lng, 5), 'lat': round(lat, 5), 'pop': int(p['POP_MAX'] or 0),
            'national_capital': cls == 'admin-0 capital', 'capital': 'capital' in cls,
            'tz': p['TIMEZONE'], 'country': cc,
        })

    cities = []
    city_ids = set()
    for st in states:
        cands = by_state.get(st['id'], [])
        # One entry per name: keep the biggest.
        seen = {}
        for c in cands:
            k = c['name'].lower()
            if k not in seen or c['pop'] > seen[k]['pop']:
                seen[k] = c
        cands = list(seen.values())
        keep = [c for c in cands if c['capital'] or c['pop'] >= 100000 or (st['country'], c['name']) in EXISTING]
        if not keep:
            keep = sorted(cands, key=lambda c: -c['pop'])[:2]
        keep.sort(key=lambda c: (not c['national_capital'], not c['capital'], -c['pop']))
        keep = keep[:MAX_CITIES_PER_STATE]
        for c in keep:
            cid = EXISTING.get((st['country'], c['name']))
            if not cid:
                cid = f"{st['country'].lower()}-{slug(c['name'])}"
                if cid in city_ids:
                    cid = f"{cid}-{slug(st['name'])}"
            city_ids.add(cid)
            cities.append({**c, 'id': cid, 'region': st['id']})

    # Time zones: drop any that don't belong to the country (the source has a few mistakes),
    # then fill gaps from the nearest city in the same country.
    for c in cities:
        if c['tz'] not in pytz.country_timezones.get(c['country'], []):
            c['tz'] = None
    for c in cities:
        if not c['tz']:
            same = [o for o in cities if o['country'] == c['country'] and o['tz']]
            if same:
                c['tz'] = min(same, key=lambda o: (o['lng'] - c['lng']) ** 2 + (o['lat'] - c['lat']) ** 2)['tz']
            else:
                c['tz'] = pytz.country_timezones[c['country']][0]
    tz_state = collections.defaultdict(collections.Counter)
    tz_country = collections.defaultdict(collections.Counter)
    for c in cities:
        if c['tz']:
            tz_state[c['region']][c['tz']] += 1
            tz_country[c['country']][c['tz']] += 1
    for c in cities:
        if not c['tz']:
            c['tz'] = (tz_state[c['region']] or tz_country[c['country']]).most_common(1)[0][0]

    # Each state's time zone: the most common among its cities, or the nearest city in the country.
    for st in states:
        if tz_state[st['id']]:
            st['tz'] = tz_state[st['id']].most_common(1)[0][0]
        else:
            same = [c for c in cities if c['country'] == st['country']]
            cx, cy = st['center']
            st['tz'] = min(same, key=lambda c: (c['lng'] - cx) ** 2 + (c['lat'] - cy) ** 2)['tz'] if same else 'UTC'

    # ---- Countries ----
    countries = []
    for i, (cc, iso3, name) in enumerate(COUNTRIES):
        cs = [c for c in cities if c['country'] == cc]
        ss = [s for s in states if s['country'] == cc]
        if not ss:
            print('no states for', cc, file=sys.stderr)
            continue
        cap = next((c for c in cs if c['national_capital']), None) or max(cs, key=lambda c: c['pop'])
        bbox = BBOX_OVERRIDES.get(cc) or main_bounds(unary_union([s['geom'] for s in ss]), Point(cap['lng'], cap['lat']))
        countries.append({
            'code': cc, 'name': name, 'region_label': LABELS.get(cc, 'Region'), 'currency': CURRENCY[cc],
            'center': [cap['lng'], cap['lat']], 'bbox': bbox,
        })

    # Visitors start in the country their device's time zone belongs to (no location is used).
    tz_guess = {}
    tz_count = collections.defaultdict(collections.Counter)
    for c in cities:
        tz_count[c['tz']][c['country']] += 1
    for tz, cnt in tz_count.items():
        tz_guess[tz] = cnt.most_common(1)[0][0]

    out = {
        'countries': countries,
        'regions': [{k: s[k] for k in ('id', 'country', 'name', 'center', 'bbox', 'tz')} for s in states],
        'cities': [{'id': c['id'], 'country': c['country'], 'region': c['region'], 'name': c['name'], 'lng': c['lng'],
                    'lat': c['lat'], 'pop': c['pop'], 'capital': c['capital'], 'tz': c['tz']} for c in cities],
    }
    json.dump(out, open(f'{OUT}/places.json', 'w'), ensure_ascii=False)
    json.dump(dict(sorted(tz_guess.items())), open(f'{OUT}/timezone_countries.json', 'w'), indent=0)

    print('countries', len(countries), 'states', len(states), 'cities', len(cities))
    per = collections.Counter(c['country'] for c in cities)
    print('cities per country:', dict(per.most_common()))
    empty = [s['id'] for s in states if not by_state.get(s['id'])]
    print('states with no cities:', len(empty), empty[:40])


main()
