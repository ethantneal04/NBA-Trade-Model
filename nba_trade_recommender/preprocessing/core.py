from pathlib import Path
import re,json,hashlib
import numpy as np,pandas as pd,pyreadr
def root_path(start=None):
    p=Path(start or __file__).resolve()
    if p.is_file():p=p.parent
    for candidate in [p,*p.parents]:
        if (candidate/'data collection/datasets/nba_team_games_2010_2026.csv').is_file():return candidate
    raise FileNotFoundError(f'NBA data root not found from {p}; pass root= the existing project containing data collection/datasets')
def read_rds(path):
    if not Path(path).is_file():raise FileNotFoundError(f'Required cached RDS missing: {path}; use the existing project data root')
    return next(iter(pyreadr.read_r(str(path)).values()))
def display(*args):pass
show=display

def validated_lineup_source(path,target,tg,pg):
    """Shared existing regular-season score/clock/identity validation; no features."""
    s=pd.read_parquet(path)
    assert set(s.season)=={target} and set(s.season_type)=={'regular'}
    s['game_id']=s.game_id.astype(str).str.zfill(10)
    uncounted=int(s.loc[~s.game_id.str.startswith('002'),'game_id'].nunique())
    s=s.loc[s.game_id.str.startswith('002')].copy()
    assert not s.duplicated(['game_id','team','period','stint']).any()
    parsed={v:sorted(map(int,re.findall(r'(?:^|, )(\d+) ',v))) for v in s.lineup_team.unique()}
    valid_strings={k:len(v)==5 and len(set(v))==5 for k,v in parsed.items()}
    s['valid_ids']=s.lineup_team.map(valid_strings)
    map_team=pg.loc[pg.season==target,['team_abbreviation','team_id']].drop_duplicates().set_index('team_abbreviation').team_id
    s['team_id']=s.team.map(map_team)
    known_members=set(map(tuple,pg.loc[pg.season==target,['team_id','player_id']].drop_duplicates().to_numpy()))
    membership={ (team,text):pd.notna(map_team.get(team)) and valid_strings[text] and all((int(map_team[team]),pid) in known_members for pid in parsed[text]) for team,text in s[['team','lineup_team']].drop_duplicates().itertuples(index=False,name=None)}
    s['identity_ok']=[membership[(a,b)] for a,b in zip(s.team,s.lineup_team)]
    s['stint_ok']=s.valid_ids & s.identity_ok & np.isfinite(s.secs_played) & (s.secs_played>=0) & np.isfinite(s.pts_team) & np.isfinite(s.pts_opp)
    g=s.groupby(['game_id','team_id']).agg(seconds=('secs_played','sum'),max_period=('period','max'),pts_stint=('pts_team','sum'),opp_stint=('pts_opp','sum'),stints_ok=('stint_ok','all')).reset_index()
    expected=tg.loc[tg.season==target].copy()
    check=expected.merge(g,on=['game_id','team_id'],how='left',validate='one_to_one')
    check['scores_ok']=(check.pts==check.pts_stint)&(check.opp_pts==check.opp_stint)
    check['expected_seconds']=2880+300*(check.max_period-4)
    check['duration_ok']=np.isclose(check.seconds,check.expected_seconds,atol=1e-8,rtol=0) & (abs(check.expected_seconds-60*check.game_elapsed_minutes)<=1.000001)
    check['valid_side']=check.scores_ok & check.duration_ok & check.stints_ok.fillna(False)
    good=check.groupby('game_id').valid_side.agg(['all','count'])
    valid_games=good.index[good['all'] & good['count'].eq(2)]
    return s,check,good,parsed,valid_strings,uncounted
