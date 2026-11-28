"""Generate historical NBA one-for-one trade *candidates* using local CSVs.

For 2016-2026 uses player-season salaries, approximate team payrolls, and
season-specific tax/apron thresholds. All trade-screened results still require
review: data is not a verified trade-date salary cap ledger.

Run from repository root:
 python nba_trade_checker/generate_random_trades.py --season 2020 --count 10
"""
from __future__ import annotations
import argparse
import csv
import json
import math
import random
from collections import defaultdict, Counter
from datetime import date
from pathlib import Path
from trade_checker import (HistoricalFinance, HistoricalPlayer, HistoricalTeam,
                           screen_historical_trade)

STINTS='nba_player_stints_2010_2026.csv'
SEASONS='nba_player_team_seasons_2010_2026.csv'
SALARIES='player_salaries_historical.csv'
PAYROLLS='team_payrolls_historical.csv'
CAPS='cap_tax_aprons_historical.csv'
TEAM_NAMES={
 'ATL':'Atlanta Hawks','BOS':'Boston Celtics','BKN':'Brooklyn Nets',
 'CHA':'Charlotte Hornets','CHI':'Chicago Bulls','CLE':'Cleveland Cavaliers',
 'DAL':'Dallas Mavericks','DEN':'Denver Nuggets','DET':'Detroit Pistons',
 'GSW':'Golden State Warriors','HOU':'Houston Rockets','IND':'Indiana Pacers',
 'LAC':'Los Angeles Clippers','LAL':'Los Angeles Lakers','MEM':'Memphis Grizzlies',
 'MIA':'Miami Heat','MIL':'Milwaukee Bucks','MIN':'Minnesota Timberwolves',
 'NOP':'New Orleans Pelicans','NYK':'New York Knicks','OKC':'Oklahoma City Thunder',
 'ORL':'Orlando Magic','PHI':'Philadelphia 76ers','PHX':'Phoenix Suns',
 'POR':'Portland Trail Blazers','SAC':'Sacramento Kings','SAS':'San Antonio Spurs',
 'TOR':'Toronto Raptors','UTA':'Utah Jazz','WAS':'Washington Wizards',
}

def rows(path):
    with path.open(encoding='utf-8-sig',newline='') as f:
        yield from csv.DictReader(f)

def required_folder(path,required):
    return path.is_dir() and all((path/name).is_file() for name in required)

def locate_data(explicit):
    required=(STINTS,SEASONS)
    script_dir=Path(__file__).resolve().parent
    dirs=([explicit] if explicit else [script_dir.parent/'data collection'/'datasets',
         script_dir.parent.parent/'data collection'/'datasets',Path.cwd()/'data collection'/'datasets',
         Path.cwd(),Path.home()/'Downloads'])
    for d in dirs:
        if d and required_folder(d,required):
            return d
    raise FileNotFoundError('Cannot find historical NBA CSVs. Use --data-dir PATH.')

def locate_finance(explicit,data_dir):
    script_dir=Path(__file__).resolve().parent
    dirs=([explicit] if explicit else [data_dir/'finance',data_dir,
          script_dir.parent/'data collection'/'datasets'/'finance',
          Path.cwd()/'data collection'/'datasets'/'finance',Path.cwd(),Path.home()/'Downloads'])
    required=(SALARIES,PAYROLLS,CAPS)
    for d in dirs:
        if d and required_folder(d,required): return d
    raise FileNotFoundError('Cannot find three *_historical.csv financial files. Use --finance-dir PATH.')

def integer(value):
    if value in (None,''):return None
    return int(value)

def number(value):
    try:
        v=float(value)
        return v if math.isfinite(v) else None
    except (TypeError,ValueError):return None

def load_players(data_dir,season,min_games):
    latest={}; totals=defaultdict(int)
    for row in rows(data_dir/STINTS):
        if int(row['season'])!=season:continue
        pid=row['player_id'];totals[pid]+=int(row.get('gp') or 0)
        key=(row.get('last_game',''),int(row.get('stint_index') or 0))
        if pid not in latest or key>latest[pid][0]:latest[pid]=(key,row)
    seasons={}
    for row in rows(data_dir/SEASONS):
        if int(row['season'])==season:
            seasons[(row['player_id'],row['team_id'])]=row
    players=[]
    for pid,(_,stint) in latest.items():
        if totals[pid]<min_games:continue
        details=seasons.get((pid,stint['team_id']),{})
        abbrev=stint['team_abbreviation']
        if abbrev not in TEAM_NAMES:continue
        players.append({
            'player_id':pid,'name':details.get('player_name') or stint.get('bref_name') or pid,
            'team_id':stint['team_id'],'team':abbrev,'team_name':TEAM_NAMES[abbrev],
            'bpm':number(details.get('bref_bpm')),'per':number(details.get('bref_per')),
            'games':totals[pid], 'last_game':stint.get('last_game')})
    return players

def load_financials(finance_dir,season):
    cap_rows=[r for r in rows(finance_dir/CAPS) if int(r['season_end_year'])==season]
    if len(cap_rows)!=1:
        raise ValueError(f'Exactly one cap/tax record required for season ending {season}; found {len(cap_rows)}')
    c=cap_rows[0]
    rules=HistoricalFinance(season_end_year=season,cap=int(c['salary_cap']),
        tax=int(c['luxury_tax_line']),first_apron=integer(c['first_apron']),
        second_apron=integer(c['second_apron']))
    salary_records=defaultdict(list)
    for r in rows(finance_dir/SALARIES):
        if int(r['season_end_year'])!=season:continue
        if r['match_status']!='matched_name_team_season' or not r['nba_player_id']:continue
        salary_records[(r['nba_player_id'],r['source_team'])].append(r)
    payrolls={}
    for r in rows(finance_dir/PAYROLLS):
        if int(r['season_end_year'])!=season:continue
        if r['team'] in payrolls:raise ValueError('Duplicate team payroll: '+r['team'])
        payrolls[r['team']]=integer(r['payroll'])
    return rules,salary_records,payrolls

def attach_salaries(players,salary_records):
    matched=0
    for p in players:
        records=salary_records.get((p['player_id'],p['team_name']),[])
        # Strict unique NBA ID + team + season mapping; never guess a mismatch.
        if len(records)==1 and integer(records[0]['salary_usd']) is not None:
            p['salary']=int(records[0]['salary_usd'])
            p['salary_match_status']='matched_name_team_season'
            matched+=1
        else:
            p['salary']=None
            p['salary_match_status']='unmatched_or_ambiguous'
    return matched

def describe_player(p):
    return {'player_id':p['player_id'],'name':p['name'],'team':p['team'],
            'team_id':p['team_id'],'2025_26_or_historical_last_game':p['last_game'],
            'season_games':p['games'],'bpm':p['bpm'],'per':p['per'],
            'salary_usd':p['salary'],'salary_match_status':p['salary_match_status']}

def generate(players,rules,payrolls,count,seed,team,max_bpm_gap,screen):
    rng=random.Random(seed)
    chosen=[];eligible_seen=0
    counts=Counter(); team=team.upper() if team else None
    for index,a in enumerate(players):
        for b in players[index+1:]:
            if a['team_id']==b['team_id']:continue
            if team and team not in (a['team'],b['team'],a['team_id'],b['team_id']):continue
            if max_bpm_gap is not None:
                if a['bpm'] is None or b['bpm'] is None or abs(a['bpm']-b['bpm'])>max_bpm_gap:continue
            counts['candidate_pairs']+=1
            pa=HistoricalPlayer(a['player_id'],a['name'],a['team_id'],a['team'],
                                a['salary'],a['salary_match_status'])
            pb=HistoricalPlayer(b['player_id'],b['name'],b['team_id'],b['team'],
                                b['salary'],b['salary_match_status'])
            ta=HistoricalTeam(a['team_id'],a['team_name'],payrolls.get(a['team_name']))
            tb=HistoricalTeam(b['team_id'],b['team_name'],payrolls.get(b['team_name']))
            result=screen_historical_trade(pa,pb,ta,tb,rules)
            counts['screen_'+result['salary_screen'].lower()]+=1
            if screen!='all' and screen!=result['salary_screen'].lower():continue
            eligible_seen+=1
            rec={'player_a':describe_player(a),'player_b':describe_player(b),
                 'bpm_gap':round(abs(a['bpm']-b['bpm']),3) if a['bpm'] is not None and b['bpm'] is not None else None,
                 'eligibility':result}
            if len(chosen)<count: chosen.append(rec)
            else:
                k=rng.randrange(eligible_seen)
                if k<count:chosen[k]=rec
    rng.shuffle(chosen)
    return chosen,dict(counts),eligible_seen

def main():
    p=argparse.ArgumentParser(description='Generate historical salary-screened NBA one-for-one candidates')
    p.add_argument('--season',type=int,default=2020,help='Season ending year, 2016-2026 (2020 = 2019-20)')
    p.add_argument('--data-dir',type=Path)
    p.add_argument('--finance-dir',type=Path)
    p.add_argument('--team',help='Optional abbreviation, e.g. GSW')
    p.add_argument('--count',type=int,default=10)
    p.add_argument('--seed',type=int,default=42)
    p.add_argument('--min-games',type=int,default=10)
    p.add_argument('--max-bpm-gap',type=float,default=3.0,
                   help='BPM difference filter; negative disables')
    p.add_argument('--screen',choices=('pass','fail','unknown','all'),default='pass',
                   help='Approximate salary screen; PASS does NOT mean CBA eligible')
    p.add_argument('--output',type=Path,default=Path(__file__).with_name('generated_trades.json'))
    args=p.parse_args()
    if not 2016<=args.season<=2026:p.error('Historical finance data covers seasons ending 2016-2026 only')
    if args.count<1 or args.min_games<1:p.error('--count and --min-games must be positive')
    data_dir=locate_data(args.data_dir)
    finance_dir=locate_finance(args.finance_dir,data_dir)
    players=load_players(data_dir,args.season,args.min_games)
    rules,salary_records,payrolls=load_financials(finance_dir,args.season)
    matched=attach_salaries(players,salary_records)
    chosen,counts,qualifying=generate(players,rules,payrolls,args.count,args.seed,args.team,
                                     None if args.max_bpm_gap<0 else args.max_bpm_gap,args.screen)
    output={'status':'HISTORICAL_APPROXIMATE_SCREEN_ONLY',
            'generated_on':date.today().isoformat(),'season_end_year':args.season,
            'candidate_pool_players':len(players),'players_with_matched_salaries':matched,
            'screen_filter':args.screen,'counts':counts,'qualifying_pairs':qualifying,
            'returned':len(chosen),'eligible_trades':[],
            'needs_review_trades':chosen,
            'caveats':['Season-level data are not trade-date roster/cap states.',
              'Only the last observed player team during the season is used.',
              'No future season information used for this historical season, but season-end information can leak later games if evaluating midseason.',
              'Historical salary formulae are approximate, not exhaustive legal tests.',
              'PASS means plausible by a limited salary screen, never NBA eligible.']}
    args.output.parent.mkdir(parents=True,exist_ok=True)
    args.output.write_text(json.dumps(output,indent=2,allow_nan=False)+'\n',encoding='utf-8')
    print(f'Season {args.season}: {len(players)} players, {matched} salary matches, {counts.get("candidate_pairs",0)} candidate pairs')
    print(f'Salary screen counts: PASS={counts.get("screen_pass",0)} FAIL={counts.get("screen_fail",0)} UNKNOWN={counts.get("screen_unknown",0)}')
    print(f'Exported {len(chosen)} {args.screen} screened trades to {args.output} (NEEDS_REVIEW, not certified eligible)')
    if chosen:print('Example:',chosen[0]['player_a']['name'],'<->',chosen[0]['player_b']['name'])
    return 0

if __name__=='__main__':raise SystemExit(main())
