"""Historical NBA salary data ingestion and conservative ID matching.

Run: python collect_historical_finances.py --repo-root PATH
Dependencies: Python 3.10+ standard library only. Requires Internet for first download.

Source: Mr-Bridge/nba-salary-cap-contracts-2016-2026 (HoopsHype snapshot).
Season identifiers are END years in output (2016 => 2015-16).
Outputs are research snapshots, NOT official dated NBA cap/contract ledger.
"""
from __future__ import annotations

import argparse
import csv
import json
import re
import unicodedata
from collections import Counter, defaultdict
from datetime import date, datetime, timezone
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

REPO = 'Mr-Bridge/nba-salary-cap-contracts-2016-2026'
URL = f'https://huggingface.co/datasets/{REPO}/resolve/main'
FILES = ('player_salaries.csv', 'team_payrolls.csv', 'cap_tax_aprons.csv')
TEAM_NAMES = {
    'ATL':'Atlanta Hawks', 'BOS':'Boston Celtics', 'BKN':'Brooklyn Nets',
    'CHA':'Charlotte Hornets', 'CHI':'Chicago Bulls', 'CLE':'Cleveland Cavaliers',
    'DAL':'Dallas Mavericks', 'DEN':'Denver Nuggets', 'DET':'Detroit Pistons',
    'GSW':'Golden State Warriors', 'HOU':'Houston Rockets', 'IND':'Indiana Pacers',
    'LAC':'Los Angeles Clippers', 'LAL':'Los Angeles Lakers', 'MEM':'Memphis Grizzlies',
    'MIA':'Miami Heat', 'MIL':'Milwaukee Bucks', 'MIN':'Minnesota Timberwolves',
    'NOP':'New Orleans Pelicans', 'NYK':'New York Knicks', 'OKC':'Oklahoma City Thunder',
    'ORL':'Orlando Magic', 'PHI':'Philadelphia 76ers', 'PHX':'Phoenix Suns',
    'POR':'Portland Trail Blazers', 'SAC':'Sacramento Kings', 'SAS':'San Antonio Spurs',
    'TOR':'Toronto Raptors', 'UTA':'Utah Jazz', 'WAS':'Washington Wizards',
}
TEAM_ALIASES = {
    'la clippers': 'Los Angeles Clippers', 'los angeles clippers':'Los Angeles Clippers',
    'new jersey nets':'Brooklyn Nets', 'charlotte bobcats':'Charlotte Hornets',
    'new orleans hornets':'New Orleans Pelicans', 'new orleans oklahoma city hornets':'New Orleans Pelicans',
    'seattle supersonics':'Oklahoma City Thunder', 'phoenix suns':'Phoenix Suns',
}

def norm(s):
    s = unicodedata.normalize('NFKD', s or '')
    s = ''.join(c for c in s if not unicodedata.combining(c))
    s = s.casefold().replace('’', "'")
    return re.sub(r'[^a-z0-9]+', '', s)

def normalized_team(s):
    key = (s or '').strip().casefold()
    return norm(TEAM_ALIASES.get(key, s))

def csv_load(path):
    with path.open(newline='', encoding='utf-8-sig') as f:
        return list(csv.DictReader(f))

def csv_save(path, rows, fields):
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open('w', newline='', encoding='utf-8') as f:
        w = csv.DictWriter(f, fieldnames=fields, extrasaction='ignore')
        w.writeheader()
        w.writerows(rows)

def download(name, cache, refresh=False):
    target = cache / name
    if target.exists() and target.stat().st_size and not refresh:
        return target
    cache.mkdir(parents=True, exist_ok=True)
    url = f'{URL}/{name}'
    try:
        req = Request(url, headers={'User-Agent': 'NBA-Trade-Model-Research/1.0'})
        with urlopen(req, timeout=60) as response:
            data = response.read()
        if not data or b'<!DOCTYPE html' in data[:200]:
            raise ValueError('Received an empty or HTML response instead of CSV')
        target.write_bytes(data)
    except (HTTPError, URLError, TimeoutError, ValueError) as e:
        raise RuntimeError(f'Could not download {url}: {e}. Download the CSV manually '
                           f'from {REPO} and save it at {target}') from e
    return target

def season_end(row):
    # Hugging Face 'season_year' is starting season year, e.g. 2015 for 2015-16.
    v = str(row.get('season', '')).strip()
    if re.fullmatch(r'\d{4}-\d{2}', v):
        return int(v[:4]) + 1
    v = str(row.get('season_year', '')).strip()
    return int(float(v)) + 1 if v else None

def choose_player_name(row):
    return row.get('player') or row.get('player_name') or ''

def merge_player_salaries(stints, salaries):
    # Index all historical team-season player appearances. Never match on name alone.
    candidates = defaultdict(set)
    names = defaultdict(set)
    for r in stints:
        try:
            year = int(r['season'])
        except (ValueError, KeyError):
            continue
        n = norm(r.get('bref_name') or '')
        t = norm(TEAM_NAMES.get(r.get('team_abbreviation', ''), ''))
        if n and t:
            candidates[(year, n, t)].add(r['player_id'])
            names[(year, n)].add(r['player_id'])
    results = []
    statuses = Counter()
    for r in salaries:
        y = season_end(r)
        if not y or not 2010 <= y <= 2026:
            continue
        name = choose_player_name(r)
        ids = candidates.get((y, norm(name), normalized_team(r.get('team'))), set())
        if len(ids) == 1:
            status = 'matched_name_team_season'
            nba_id = next(iter(ids))
        elif len(ids) > 1:
            status = 'ambiguous_multiple_nba_ids'
            nba_id = ''
        elif len(names.get((y, norm(name)), set())) == 1:
            # Do not auto-join when a player changed teams; keep for audit.
            status = 'name_matches_but_team_differs'
            nba_id = ''
        else:
            status = 'unmatched'
            nba_id = ''
        statuses[status] += 1
        results.append({
            'season_end_year': y, 'nba_player_id': nba_id,
            'source_player_id': r.get('player_id',''), 'player_name': name,
            'source_team': r.get('team',''), 'salary_usd': r.get('salary',''),
            'team_option': r.get('team_option',''), 'player_option': r.get('player_option',''),
            'two_way': r.get('two_way',''), 'terminated': r.get('terminated',''),
            'match_status':status, 'salary_source':'Mr-Bridge/HoopsHype snapshot 2026-07-07',
            'dated_trade_salary_verified': 'false'
        })
    return results, statuses

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--repo-root', type=Path, default=Path(__file__).resolve().parent)
    p.add_argument('--start', type=int, default=2016)
    p.add_argument('--end', type=int, default=2026)
    p.add_argument('--refresh', action='store_true')
    args = p.parse_args()
    if args.start > args.end:
        p.error('--start must be <= --end')
    root = args.repo_root.resolve()
    dataset = root / 'data collection' / 'datasets'
    stints_path = dataset / 'nba_player_stints_2010_2026.csv'
    if not stints_path.is_file():
        p.error(f'Missing historical stints: {stints_path}. Specify --repo-root as your NBA-Trade-Model folder.')
    cache = dataset / 'finance_sources'
    paths = {name: download(name, cache, args.refresh) for name in FILES}
    stints = csv_load(stints_path)
    salaries = csv_load(paths['player_salaries.csv'])
    payrolls = csv_load(paths['team_payrolls.csv'])
    caps = csv_load(paths['cap_tax_aprons.csv'])
    matches, statuses = merge_player_salaries(stints, salaries)
    matches = [r for r in matches if args.start <= r['season_end_year'] <= args.end]
    out = dataset / 'finance'
    csv_save(out / 'player_salaries_historical.csv', matches, [
        'season_end_year','nba_player_id','source_player_id','player_name','source_team',
        'salary_usd','team_option','player_option','two_way','terminated',
        'match_status','salary_source','dated_trade_salary_verified'])
    # Keep source payroll and cap-table columns intact. Source may contain projected years.
    def filtered(rows):
        return [dict(r, season_end_year=season_end(r)) for r in rows
                if season_end(r) and args.start <= season_end(r) <= args.end]
    for name, rows in [('team_payrolls_historical.csv', filtered(payrolls)),
                       ('cap_tax_aprons_historical.csv', filtered(caps))]:
        fields = list(dict.fromkeys(['season_end_year'] + list(rows[0]) if rows else ['season_end_year']))
        csv_save(out / name, rows, fields)
    overview = {'source_repo':REPO, 'source_snapshot':'2026-07-07',
                'created_utc': datetime.now(timezone.utc).isoformat(),
                'years_requested':[args.start,args.end],
                'historical_player_rows':len(matches),
                'player_matching':dict(Counter(r['match_status'] for r in matches)),
                'team_payroll_rows':len(filtered(payrolls)), 'cap_rows':len(filtered(caps)),
                'limitations': [
                    'Values are public-source snapshots, not date-specific verified NBA salary ledgers.',
                    'Player IDs only attached when name+team+season uniquely match source stints.',
                    'Team payroll is not equivalent to NBA apron salary or trade-date payroll.',
                    'Pre-2015-16 seasons are not provided by this source.',
                    'Do not set checker verified=true based only on these outputs.'
                ]}
    (out / 'collection_report.json').write_text(json.dumps(overview,indent=2)+'\n',encoding='utf-8')
    print(json.dumps(overview, indent=2))
    print('Saved files to:', out)

if __name__ == '__main__':
    main()
