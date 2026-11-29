"""Local historical transaction inventory, strict game windows and rotation audit.

No collection, forecasts, roster scores or optimization. Dates use strict < and >;
same-day appearances are flagged, not allocated to either window.
"""
from pathlib import Path
from collections import Counter
import json,re,hashlib
import numpy as np
import pandas as pd
from .core import root_path,read_rds

def load_logs(root=None):
    root=root_path(root);folder=root/'data collection/datasets'
    p=pd.read_csv(folder/'nba_player_games_2010_2026.csv',dtype={'game_id':str},usecols=['player_id','team_id','season','game_id','game_date','minutes','pts'])
    t=pd.read_csv(folder/'nba_team_games_2010_2026.csv',dtype={'game_id':str})
    for f in [p,t]:f.game_date=pd.to_datetime(f.game_date)
    assert not p.duplicated(['player_id','season','game_id']).any()
    assert not t.duplicated(['team_id','season','game_id']).any()
    other=t[['game_id','team_id','pts','opp_pts','possessions_est']].rename(columns={'team_id':'opponent_id','pts':'opponent_points_check','opp_pts':'own_points_check','possessions_est':'opponent_possessions'})
    t=t.merge(other,on=['game_id','opponent_id'],validate='one_to_one')
    assert t.pts.eq(t.own_points_check).all() and t.opp_pts.eq(t.opponent_points_check).all()
    assert t.possessions_est.gt(0).all() and t.game_id.str.startswith('002').all()
    aligned=p.merge(t[['team_id','season','game_id','game_date']],on=['team_id','season','game_id'],how='left',suffixes=('','_team'),validate='many_to_one')
    assert aligned.game_date_team.notna().all() and aligned.game_date.eq(aligned.game_date_team).all()
    scored=p.groupby(['team_id','season','game_id']).pts.sum()
    np.testing.assert_allclose(scored.reindex(pd.MultiIndex.from_frame(t[['team_id','season','game_id']])).to_numpy(),t.pts,atol=1e-8)
    return p,t

def registry(root=None,logs=None):
    root=root_path(root);p,t=logs or load_logs(root)
    raw=pd.read_csv(root/'data collection/datasets/nba_traded_players_2016_2026.csv')
    a=raw.copy();a['player_id']=pd.to_numeric(a.nba_player_id,errors='coerce');a['origin']=a.from_team_id;a['destination']=a.to_team_id
    a['date']=pd.to_datetime(a.trade_date.astype(str).str[:10],errors='coerce');a['group_id']=a.date.dt.strftime('%Y-%m-%d')+':'+a.trade_group
    reason=np.full(len(a),'',dtype=object)
    def flag(bad,label):reason[np.asarray(bad)&(reason=='')]=label
    flag(a.player_id.isna()|a.player_id.le(0),'non_player_or_missing_id')
    flag(~a.player_id.isin(p.player_id.unique())|a.player_id.mod(1).ne(0),'unknown_player_id')
    flag(a.date.isna(),'invalid_date')
    teams=set(t.team_id);flag(~a.origin.isin(teams)|~a.destination.isin(teams)|a.origin.eq(a.destination),'invalid_team_route')
    flag(a.team_match_status.ne('description_and_ids_agree')|a.source_team_id.ne(a.destination),'source_direction_questionable')
    flag(raw.duplicated(),'exact_duplicate')
    label_dates=a.groupby('trade_group').date.transform('nunique')
    flag(a.trade_group.isna()|a.trade_group.astype(str).str.strip().eq('')|label_dates.gt(1),'questionable_group')
    counts=a.loc[reason==''].groupby(['player_id','date']).size()
    ambiguity=np.array([counts.get((pid,date),0)>1 for pid,date in zip(a.player_id,a.date)])
    flag(ambiguity,'ambiguous_same_day_legs');a['validation_status']=reason;a.loc[a.validation_status.eq(''),'validation_status']='valid'
    events=[];season_dates=t.groupby('season').game_date.agg(['min','max']).sort_values('min')
    for gid,g in a.groupby('group_id',sort=True):
        v=g.loc[g.validation_status.eq('valid')];assets=g.loc[g.validation_status.eq('non_player_or_missing_id')]
        identified=assets.description.fillna('').str.contains('draft consideration|draft pick|cash consideration|draft rights',case=False,regex=True)&assets.player_name.fillna('').str.strip().eq('')
        route=set(g.origin)|set(g.destination)
        partial=not (set(g.origin)==set(g.destination) and route.issubset(teams) and g.validation_status.isin(['valid','non_player_or_missing_id','exact_duplicate']).all())
        complete=not partial and identified.all() and len(route)>=2
        one=complete and len(route)==2 and len(v)==2 and v.player_id.nunique()==2 and v.origin.iloc[0]==v.destination.iloc[1] and v.origin.iloc[1]==v.destination.iloc[0]
        date=g.date.iloc[0];past=season_dates.loc[season_dates['min']<=date]
        season=int(past.index[-1]) if len(past) else None
        in_season=season is not None and date<=season_dates.loc[season,'max']
        events.append(dict(group_id=gid,date=date,complete=complete,one_for_one=one,season=season,in_season=in_season,teams=tuple(sorted(route&teams)),players=tuple(v.player_id.astype(int)),nonplayer_consideration=len(assets)>0,registry_rows=len(g)))
    events=pd.DataFrame(events)
    moves=pd.DataFrame(json.loads((root/'data collection/NBA_Player_Movement.json').read_text(encoding='utf-8'))['NBA_Player_Movement']['rows'])
    moves['date']=pd.to_datetime(moves.TRANSACTION_DATE.str[:10])
    keys=moves.loc[moves.Transaction_Type.str.lower().eq('trade')].apply(lambda r:r.date.strftime('%Y-%m-%d')+':'+r.GroupSort,axis=1)
    assert Counter(keys)==Counter(a.group_id)
    return dict(rows=a,events=events,movements=moves)


def player_information(prepared,year):
    """Prior regular-season information only; never current annual statistics."""
    root=prepared['ROOT']
    if year in prepared['advanced']:
        a=prepared['advanced'][year].copy();p=prepared['profiles'][year]
    else:
        p=read_rds(root/f'.nba_preprocessing_cache/sources/player_profiles/player_master_{year}.rds')
        p=p.loc[p.season_type.eq('Regular Season')&p.per_mode.eq('Totals')].set_index('player_id')
        r=read_rds(root/f'.nba_preprocessing_cache/sources/player_impact/impact_{year}.rds')
        r=r.loc[r.season_type.eq('Regular Season')].set_index('player_id')
        mapped=mapped_completed_bpm(prepared,year)
        a=pd.DataFrame(index=p.index)
        for name,field in [('RAPM','rapm'),('O_RAPM','o_rapm'),('D_RAPM','d_rapm')]:a[name]=r[field].reindex(p.index)
        for name in ['BPM','OBPM','DBPM']:a[name]=pd.to_numeric(mapped[name],errors='coerce').reindex(p.index)
        for name,field in [('USG','adv_usg_pct'),('TS','adv_ts_pct'),('AST_PCT','adv_ast_pct'),('OREB_PCT','adv_oreb_pct'),('DREB_PCT','adv_dreb_pct'),('AGE','age')]:a[name]=p[field]
        a['PMM']=p.plus_minus/p['min'];a['FG3A36']=36*p.fg3_a/p['min'];a['THREE_PAR']=p.fg3_a/p.fga
        a['FG3_PCT']=np.where(p.fg3_a>0,p.fg3_m/p.fg3_a,p.fg3_pct)
    a['prior_minutes']=p['min'];a['turnover_rate_proxy']=p.tov/(p.fga+.44*p.fta+p.tov);a['NBA_turnover_pct']=p.adv_tm_tov_pct
    for field in ['stl','blk','oreb','dreb','ast','tov']:a[field+'_per36']=36*p[field]/p['min']
    path=prepared['CACHE']/f'leaguehustlestatsplayer_regular-season_totals_{year}.parquet'
    if path.exists():
        h=pd.read_parquet(path).set_index('player_id').reindex(a.index)
        for field in prepared['hustle_map'].values():
            a[field+'_per36']=36*h[field]/p['min'] if field in h and h[field].fillna(0).sum()!=0 else np.nan
    required=['PMM','RAPM','BPM','O_RAPM','D_RAPM','OBPM','DBPM','USG','TS','AST_PCT','THREE_PAR','FG3_PCT','OREB_PCT','DREB_PCT','AGE']
    a['quality_covered']=np.isfinite(a[['PMM','RAPM','BPM']]).all(axis=1)&a.prior_minutes.ge(50)
    a['skill_covered']=np.isfinite(a[required]).all(axis=1)&a.prior_minutes.ge(50)
    return a

def aggregate_team(g):
    pts=g.pts.sum();opp=g.opp_pts.sum();poss=g.possessions_est.sum();oposs=g.opponent_possessions.sum()
    ratio=lambda n,d:n/d if d else np.nan
    return dict(ortg=100*pts/poss,drtg=100*opp/oposs,net_rating=100*(pts/poss-opp/oposs),possessions=poss,three_point_attempt_rate=ratio(g.fg3a.sum(),g.fga.sum()),three_point_accuracy=ratio(g.fg3m.sum(),g.fg3a.sum()),assists_per100=100*g.ast.sum()/poss,turnovers_per100=100*g.tov.sum()/poss,offensive_rebound_pct=ratio(g.oreb.sum(),g.oreb.sum()+g.opp_dreb.sum()),defensive_rebound_pct=ratio(g.dreb.sum(),g.dreb.sum()+g.opp_oreb.sum()))

RETAINED_SOURCE_HASHES={'leaguehustlestatsplayer_regular-season_totals_2016.parquet': '7b24ef32707e95367ae13688911fd9297cb28f80bcd40b9379498ef10b4ded9d', 'leaguehustlestatsplayer_regular-season_totals_2017.parquet': 'fb402b603f27028f68ffb07a7862f8e55eeea85834973bf52ba4e5ca16f1bade', 'leaguehustlestatsplayer_regular-season_totals_2018.parquet': '947446470707df32c8cc79637c8b1b590cb78ae2070926b15cdecf235acdd35a', 'leaguehustlestatsplayer_regular-season_totals_2019.parquet': '3d47ff233468196b9a1b019116d046ba7b9326eb3425aa0bd760ec7e7106145a', 'leaguehustlestatsplayer_regular-season_totals_2020.parquet': '46319b7d6a307f68c7747c2e7d188c77c4c387e7c532f610d66a024ad84281a4', 'leaguehustlestatsplayer_regular-season_totals_2021.parquet': 'ed3283427bc06f11ceef09f0fd9069eb7b146d8d3778c25cfd6ea631aa74643b', 'leaguehustlestatsplayer_regular-season_totals_2022.parquet': '33102fedc3675421ad6d1556b1bc0295306f8f0db35bac15f0695261c8602530', 'leaguehustlestatsplayer_regular-season_totals_2023.parquet': 'd9021772d8fec3919c6ee3be321471d6d2378ac25b42704bb8402a5cc6bd173d', 'leaguehustlestatsplayer_regular-season_totals_2024.parquet': 'd25c53d3b88dad77f30e3c442b2bbda7004009ae73f4de6ce2f7cd51c6870a03', 'leaguehustlestatsplayer_regular-season_totals_2025.parquet': 'dc33358ec156acda83683c62bc69f35bdf8b509193c7f09733e6400301b003ac', 'lineup_stats_regular_2017.parquet': '616df99ca344f68d08f134d5449a8cdf130e38ec88c16c3201b9face2d82f70b', 'lineup_stats_regular_2018.parquet': '9e86aca93b3af2345049b5c1df76ddc60c635c30410388e067f5b067ffce9419', 'lineup_stats_regular_2019.parquet': 'f739e1beba3fe933b73df74ccbe8a5170b0a927b24a4dff8822b81e5d6a5823d', 'lineup_stats_regular_2020.parquet': '38261e88040d3a8c59a2a26f6266a308b3d7dad5a65f1a7391c2d0bff10960f4', 'lineup_stats_regular_2021.parquet': '5c2a8a42a701b796d0b4be36e7ba33bdeb1f8a1044246cf3895f43142347471f', 'lineup_stats_regular_2022.parquet': '48d4919b1e9ed5c7de302251a64a9d5f4c79e7f2f81b4f78b24bedaaaf75ddd9', 'lineup_stats_regular_2023.parquet': 'e99075847d7748db1ea414b888fc00cfb9ee7bb9727e58794ef2e7fccbe2efb7', 'lineup_stats_regular_2024.parquet': '325b2d18cdf09a0ba73bf51d32b62797bdb996bf82637c768b644d91d59c6420', 'lineup_stats_regular_2025.parquet': '3d4d1eaa57bb4585b7a9aaba2e77e0ad665d13d9e0b4b97d0859864f2d2b19b5', 'lineup_stats_regular_2026.parquet': 'f69e2fc10285738e35484152f0a1a562a4b9605d9ea55f1d087de582326acf27'}



# coverage only. No skill proxy replaces an impact rating.






LINEAR_ATTRIBUTES=['pts36','fg3a36','ast36','tov36','oreb36','dreb36','stl36','blk36','THREE_PAR','TS','PMM','RAPM','O_RAPM','D_RAPM','BPM','OBPM','DBPM']

def lineup_attributes(r,f):
    """Shared the earlier analysis/D feature definitions on fixed five-player identities."""
    linear=LINEAR_ATTRIBUTES
    fields=list(dict.fromkeys(linear+['FG3_PCT','source_minutes','TS_DENOMINATOR','FGA','FG3_ATTEMPTS']))
    player_rows=f[fields].to_numpy(dtype=float)
    player_rows[~np.isfinite(player_rows)]=np.nan
    indices=f.index.get_indexer(np.asarray(r.players.tolist(),dtype=int).ravel()).reshape(-1,5)
    assert (indices>=0).all()
    tensor=player_rows[indices]
    arr={c:tensor[:,:,j] for j,c in enumerate(fields)}
    v={'mean_'+c:arr[c].mean(axis=1) for c in linear}
    for c in ['THREE_PAR','ast36']:
        ranks=np.sort(arr[c],axis=1);ranks[~np.isfinite(arr[c]).all(axis=1),:]=np.nan
        v.update({c+'_rank'+str(j+1):ranks[:,j] for j in range(5)})
    def divide(a,b):
        return np.divide(a,b,out=np.full(np.shape(a),np.nan,dtype=float),where=np.isfinite(a)&np.isfinite(b)&(b>0))
    volume=arr['fg3a36'];accuracy=arr['FG3_PCT']
    makes=np.where(volume==0,0,volume*accuracy) # zero known attempts/makes; accuracy remains undefined
    denom36=36*arr['TS_DENOMINATOR']/arr['source_minutes']
    fga36=36*arr['FGA']/arr['source_minutes']
    v['lineup_three_point_pct']=divide(makes.sum(axis=1),volume.sum(axis=1))
    v['lineup_three_point_attempt_rate']=divide(volume.sum(axis=1),fga36.sum(axis=1))
    v['lineup_ts']=divide(arr['pts36'].sum(axis=1),denom36.sum(axis=1))
    v['scoring_hhi']=divide(np.square(arr['pts36']).sum(axis=1),arr['pts36'].sum(axis=1)**2)
    v['assist_hhi']=divide(np.square(arr['ast36']).sum(axis=1),arr['ast36'].sum(axis=1)**2)
    v['shooting_volume_sd']=volume.std(axis=1)
    v['assist_rate_sd']=arr['ast36'].std(axis=1)
    v['scoring_rate_min']=arr['pts36'].min(axis=1)
    v['scoring_rate_max']=arr['pts36'].max(axis=1)
    v['assist_shooting_cov']=((arr['ast36']-arr['ast36'].mean(axis=1,keepdims=True))*(volume-volume.mean(axis=1,keepdims=True))).mean(axis=1)
    attempts=arr['FG3_ATTEMPTS'];known=np.isfinite(attempts).all(axis=1)
    v['known_zero_attempt_players']=np.where(known,(attempts==0).sum(axis=1),np.nan)
    v['limited_attempt_players']=np.where(known,((attempts>0)&(attempts<50)).sum(axis=1),np.nan)
    v['zero_attempt_pair']=np.where(known,(attempts==0).sum(axis=1)>=2,np.nan)
    l=r[['group_id','team_id','players','minutes','possessions','minute_share','possession_share','contains_outgoing']].copy()
    for feature,values in v.items():l[feature]=values
    return l,indices








def box_skill_rates(z):
    total=z[['minutes','pts','fga','fg3a','fg3m','fta','oreb','dreb','ast','tov','stl','blk']].sum(min_count=max(1,len(z)))
    m=total.minutes
    ratio=lambda a,b:float(a/b) if pd.notna(b) and b>0 else np.nan
    r={k+'36':36*ratio(total[k],m) for k in ['pts','fg3a','ast','tov','oreb','dreb','stl','blk']}
    r.update(FG3_PCT=ratio(total.fg3m,total.fg3a),THREE_PAR=ratio(total.fg3a,total.fga),TS=ratio(total.pts,2*(total.fga+.44*total.fta)),PMM=ratio(z.observed_pm.sum(),m) if 'observed_pm' in z and len(z)>0 and z.observed_pm.notna().all() else np.nan)
    r.update(FG3_ATTEMPTS=total.fg3a,FGA=total.fga,FTA=total.fta,TS_DENOMINATOR=2*(total.fga+.44*total.fta))
    return r


def annual_box_skill_rates(row):
    m=row.get('min',0);ratio=lambda a,b:a/b if pd.notna(b) and b>0 else np.nan
    pv={k+'36':36*ratio(row.get(v,np.nan),m) for k,v in [('pts','pts'),('fg3a','fg3_a'),('ast','ast'),('tov','tov'),('oreb','oreb'),('dreb','dreb'),('stl','stl'),('blk','blk')]}
    pv.update(FG3_PCT=ratio(row.get('fg3_m',np.nan),row.get('fg3_a',np.nan)),THREE_PAR=ratio(row.get('fg3_a',np.nan),row.get('fga',np.nan)),TS=ratio(row.get('pts',np.nan),2*(row.get('fga',np.nan)+.44*row.get('fta',np.nan))),PMM=ratio(row.get('plus_minus',np.nan),m))
    pv.update(FG3_ATTEMPTS=row.get('fg3_a',np.nan),FGA=row.get('fga',np.nan),FTA=row.get('fta',np.nan),TS_DENOMINATOR=2*(row.get('fga',np.nan)+.44*row.get('fta',np.nan)))
    return pv


def team_performance_benchmarks(sides,logs):
    stronger={k:1 for k in ['three_point_attempt_rate','three_point_accuracy','ts','ortg','assists_per100','offensive_rebound_pct','defensive_rebound_pct','net_rating','opponent_turnovers_per100']}
    stronger.update(turnovers_per100=-1,drtg=-1,opponent_efg=-1,opponent_three_point_accuracy=-1)
    core=['three_point_attempt_rate','three_point_accuracy','ts','ortg','assists_per100','turnovers_per100','offensive_rebound_pct','defensive_rebound_pct','drtg','net_rating']
    league=[];window_records=[]
    for date,year in sides[['trade_date','season']].drop_duplicates().itertuples(index=False,name=None):
        for tid,g in logs.loc[logs.season.eq(year)&logs.game_date.lt(date)].groupby('team_id'):
            w=g.sort_values(['game_date','game_id']).tail(20)
            if len(w)!=20:continue
            assert w.game_date.max()<date and w.season.eq(year).all()
            ratio=lambda a,b:a/b if b>0 else np.nan
            metrics=aggregate_team(w)
            metrics.update(ts=ratio(w.pts.sum(),2*(w.fga.sum()+.44*w.fta.sum())),opponent_efg=ratio(w.opp_fgm.sum()+.5*w.opp_fg3m.sum(),w.opp_fga.sum()),opponent_three_point_accuracy=ratio(w.opp_fg3m.sum(),w.opp_fg3a.sum()),opponent_turnovers_per100=100*w.opp_tov.sum()/w.opponent_possessions.sum())
            league.append(dict(trade_date=date,season=year,team_id=tid,**{k:metrics[k] for k in stronger}))
            window_records.append(dict(trade_date=date,season=year,team_id=tid,start=w.game_date.min(),end=w.game_date.max(),games=tuple(w.game_id),n_games=len(w)))
    league=pd.DataFrame(league);windows=pd.DataFrame(window_records)
    ranks=[]
    for (date,year),g in league.groupby(['trade_date','season']):
        for metric,direction in stronger.items():
            valid=g.loc[np.isfinite(g[metric]),['team_id',metric]].copy();size=len(valid)
            valid['percentile']=100*((direction*valid[metric]).rank(method='average')-.5)/size
            for row in valid.itertuples(index=False,name=None):ranks.append(dict(trade_date=date,season=year,team_id=row[0],metric=metric,raw=row[1],percentile=row[2],benchmark_n=size,direction=direction))
    rankings=pd.DataFrame(ranks)
    benchmarks=rankings.groupby(['trade_date','season','metric']).agg(teams=('team_id','nunique'),minimum=('raw','min'),median=('raw','median'),maximum=('raw','max')).reset_index()
    return league,rankings,benchmarks,windows,core


def mapped_completed_bpm(prepared,year):
    root=prepared['ROOT']
    b=read_rds(root/f'.nba_preprocessing_cache/sources/bref_advanced/bref_advanced_{year}.rds')
    annual=[]
    for name,z in b.groupby('player'):
        total=z.loc[z.team.astype(str).str.upper().isin(['TOT']+[f'{i}TM' for i in range(2,10)])]
        selected=total if len(total)==1 else (z if len(z)==1 and len(total)==0 else None)
        if selected is not None:annual.append(dict(bref_name=name,BPM=selected.iloc[0].bpm,OBPM=selected.iloc[0].obpm,DBPM=selected.iloc[0].dbpm))
    mapped=prepared['mapping'].loc[prepared['mapping'].season.eq(year)].merge(pd.DataFrame(annual),on='bref_name',validate='one_to_one').set_index('player_id')
    return mapped

FROZEN_NEEDS_SPEC={'shooting_volume': ('fg3a36', 'mean_fg3a36', 'three_point_attempt_rate', 'three_volume_change', 1), 'shooting_accuracy': ('FG3_PCT', 'lineup_three_point_pct', 'three_point_accuracy', 'three_accuracy_change', 1), 'scoring_efficiency': ('TS', 'lineup_ts', 'ts', 'ts_change', 1), 'playmaking': ('ast36', 'mean_ast36', 'assists_per100', 'assist_change', 1), 'ball_security': ('tov36', 'mean_tov36', 'turnovers_per100', 'turnover_improvement', -1), 'offensive_rebounding': ('oreb36', 'mean_oreb36', 'offensive_rebound_pct', 'oreb_change', 1), 'defensive_rebounding': ('dreb36', 'mean_dreb36', 'defensive_rebound_pct', 'dreb_change', 1)}



def frozen_individual_rule(pairs,profiles,rankings):
    """Unchanged the earlier analysis seven-category individual rule; no outcome inputs."""
    eps=1e-10;rows=[];categories=[]
    profile_index=profiles.set_index(['group_id','team_id','player_id']).sort_index()
    for side in pairs.itertuples():
        f=profile_index.loc[(side.group_id,side.team_id)];inc=f.loc[side.incoming_id];out=f.loc[side.outgoing_id]
        score=[]
        for name,(stat,_,team_metric,_,direction) in FROZEN_NEEDS_SPEC.items():
            r=rankings.loc[rankings.trade_date.eq(side.trade_date)&rankings.team_id.eq(side.team_id)&rankings.metric.eq(team_metric)]
            assert len(r)==1
            rank=r.iloc[0];difference=inc[stat]-out[stat] if np.isfinite([inc[stat],out[stat]]).all() else np.nan
            signed=direction*difference;sign=(0. if abs(signed)<=eps else float(np.sign(signed))) if np.isfinite(signed) else np.nan
            weak=rank.percentile<50
            if weak and np.isfinite(sign):score.append(sign)
            categories.append(dict(group_id=side.group_id,team_id=side.team_id,attribute=name,statistic=stat,team_metric=team_metric,incoming=inc[stat],outgoing=out[stat],difference=difference,pretrade_percentile=rank.percentile,benchmark_n=rank.benchmark_n,weakness=weak,signed_direction=sign,used_in_alignment=bool(weak and np.isfinite(sign))))
        alignment=float(np.mean(score)) if score else np.nan
        bpm_difference=side.incoming_bpm-side.outgoing_bpm
        rows.append(dict(group_id=side.group_id,team_id=side.team_id,trade_date=side.trade_date,season=side.season,incoming_id=side.incoming_id,outgoing_id=side.outgoing_id,incoming_bpm=side.incoming_bpm,outgoing_bpm=side.outgoing_bpm,bpm_difference=bpm_difference,needs_alignment=alignment,defined_weak_categories=len(score),bpm_condition=bool(bpm_difference>=-eps),needs_condition=bool(np.isfinite(alignment) and alignment>eps),favorable=bool(bpm_difference>=-eps and np.isfinite(alignment) and alignment>eps),abstain_no_eligible_need=not len(score)))
    return pd.DataFrame(rows),pd.DataFrame(categories)




def transaction_identity(date, player_a, team_a, player_b, team_b):
    """Orientation-invariant native-ID/directional transaction identity."""
    legs=sorted([(int(player_a),int(team_a),int(team_b)),(int(player_b),int(team_b),int(team_a))])
    route='|'.join(f'{p}:{origin}>{destination}' for p,origin,destination in legs)
    return pd.Timestamp(date).strftime('%Y-%m-%d')+'|'+route,route








TEAM_OUTCOME_SPEC={'net_change': ('net_rating', 1), 'ortg_change': ('ortg', 1), 'defense_improvement': ('drtg', -1), 'three_volume_change': ('three_point_attempt_rate', 1), 'three_accuracy_change': ('three_point_accuracy', 1), 'ts_change': ('ts', 1), 'assist_change': ('assists_per100', 1), 'turnover_improvement': ('turnovers_per100', -1), 'oreb_change': ('offensive_rebound_pct', 1), 'dreb_change': ('defensive_rebound_pct', 1)}




def team_window_changes(logs,windows):
    """Existing the earlier analysis aggregate-rating/skill changes on specified regular-season IDs."""
    rows=[]
    for w in windows.itertuples():
        values={}
        for period in ['pre','post']:
            ids=getattr(w,period+'_game_ids')
            g=logs.loc[logs.team_id.eq(w.team_id)&logs.game_id.isin(ids)]
            assert len(g)==20 and not g.game_id.duplicated().any()
            assert (g.game_date.lt(w.trade_date) if period=='pre' else g.game_date.gt(w.trade_date)).all()
            v=aggregate_team(g);den=2*(g.fga.sum()+.44*g.fta.sum());v['ts']=g.pts.sum()/den if den>0 else np.nan
            values.update({period+'_'+k:x for k,x in v.items()})
        for name,(metric,direction) in TEAM_OUTCOME_SPEC.items():values[name]=direction*(values['post_'+metric]-values['pre_'+metric])
        rows.append(dict(group_id=w.group_id,team_id=w.team_id,**values))
    return pd.DataFrame(rows)


def consolidated_trade_registry(prepared,logs=None):
    """161 inherited/the earlier analysis events; one documented effective-date correction in memory."""
    pg,t=logs or load_logs(prepared['ROOT']);reg=registry(prepared['ROOT'],(pg,t));records=[]
    for e in reg['events'].loc[lambda f:f.one_for_one].itertuples():
        g=reg['rows'].loc[lambda f:f.group_id.eq(e.group_id)&f.validation_status.eq('valid')]
        a,b=g.iloc[0],g.iloc[1]
        key,_=transaction_identity(e.date,a.player_id,a.origin,b.player_id,b.origin)
        records.append(dict(group_id=e.group_id,trade_date=e.date,source_date=e.date,player_a_id=int(a.player_id),
                            player_b_id=int(b.player_id),team_a_id=int(a.origin),team_b_id=int(b.origin),
                            player_a=a.player_name,player_b=b.player_name,nonplayer_consideration=e.nonplayer_consideration,
                            provenance='inherited 116',source_canonical_key=key,date_note=''))
    additions=pd.read_csv(prepared['ROOT']/'data collection/datasets/nba_additional_verified_one_for_one_trades.csv',keep_default_na=False)
    for e in additions.itertuples():
        records.append(dict(group_id=e.group_id,trade_date=pd.Timestamp(e.trade_date),source_date=pd.Timestamp(e.trade_date),
                            player_a_id=int(e.player_a_id),player_b_id=int(e.player_b_id),team_a_id=int(e.team_a_id),team_b_id=int(e.team_b_id),
                            player_a=e.player_a,player_b=e.player_b,nonplayer_consideration=bool(e.nonplayer_consideration),
                            provenance='verified sample expansion addition',source_canonical_key=e.canonical_key,date_note=''))
    events=pd.DataFrame(records)
    rubio=events.apply(lambda r:{r.player_a_id,r.player_b_id}=={201937,1627752} and r.source_date==pd.Timestamp('2021-08-02'),axis=1)
    assert rubio.sum()==1
    events.loc[rubio,'trade_date']=pd.Timestamp('2021-08-03')
    events.loc[rubio,'date_note']='Effective date Aug 3 per official Cavs and Wolves releases inspected in verified sample expansion; original Aug 2 source/group ID retained. Cavs: /cavaliers/releases/rubio-trade-210803'
    ranges=t.groupby('season').game_date.agg(['min','max']);inside=[]
    for date in events.trade_date:
        past=ranges.loc[ranges['min']<=date];year=int(past.index[-1]) if len(past) else None
        inside.append(year is not None and date<=ranges.loc[year,'max'])
    events['in_season']=inside
    events['canonical_key']=[transaction_identity(r.trade_date,r.player_a_id,r.team_a_id,r.player_b_id,r.team_b_id)[0] for r in events.itertuples()]
    assert len(events)==161 and events.in_season.sum()==83 and (~events.in_season).sum()==78
    assert not events.group_id.duplicated().any() and not events.canonical_key.duplicated().any()
    return events,reg














def historical_game_venues(root,logs):
    """Cached home/away designations plus essential, documented neutral-site calendar.

    Calendar metadata only was checked externally in the earlier analysis; no scores collected.
    Temporary hometown/relocated home arenas retain the designated home sign.
    """
    schedules=[]
    for year in sorted(logs.season.unique()):
        s=read_rds(Path(root)/f'.nba_preprocessing_cache/sources/schedule/schedule_{year}.rds')
        s=s.loc[s.game_id.isin(logs.game_id),['game_id','game_date','home_team_id','away_team_id','home_team_abbreviation','away_team_abbreviation']].copy()
        schedules.append(s)
    schedule=pd.concat(schedules,ignore_index=True);schedule.game_date=pd.to_datetime(schedule.game_date)
    assert not schedule.game_id.duplicated().any() and set(schedule.game_id)==set(logs.game_id)
    # Date + actual pair, not date alone: two international games occurred Jan 12, 2017.
    calendar=[('2011-03-04','TOR','NJN'),('2011-03-05','TOR','NJN'),('2013-01-17','NYK','DET'),
              ('2014-01-16','BKN','ATL'),('2014-11-12','HOU','MIN'),('2015-01-15','NYK','MIL'),
              ('2015-12-03','BOS','SAC'),('2016-01-14','TOR','ORL'),('2017-01-12','IND','DEN'),
              ('2017-01-12','DAL','PHX'),('2017-01-14','SAS','PHX'),('2017-12-07','OKC','BKN'),
              ('2017-12-09','MIA','BKN'),('2018-01-11','BOS','PHI'),('2018-12-13','CHI','ORL'),
              ('2018-12-15','UTA','ORL'),('2019-01-17','NYK','WAS'),('2019-12-12','DAL','DET'),
              ('2019-12-14','SAS','PHX'),('2020-01-24','MIL','CHA'),('2022-12-17','MIA','SAS'),
              ('2023-01-19','CHI','DET'),('2023-11-09','ORL','ATL'),('2024-01-11','BKN','CLE'),
              ('2024-11-02','MIA','WAS'),('2025-01-23','SAS','IND'),('2025-01-25','SAS','IND'),
              ('2025-11-01','DAL','DET'),('2026-01-15','MEM','ORL'),('2026-01-18','MEM','ORL')]
    global_source='https://en.wikipedia.org/wiki/NBA_Global_Games#List_of_regular_season_games'
    records=[]
    for date,a,b in calendar:
        pair={a,b};day=schedule.loc[schedule.game_date.eq(pd.Timestamp(date))]
        match=day.loc[day.apply(lambda r:{r.home_team_abbreviation,r.away_team_abbreviation}==pair,axis=1)]
        assert len(match)==1,(date,a,b,len(match))
        records.append(dict(game_id=match.iloc[0].game_id,neutral_reason='International regular-season venue',venue_source=global_source))
    bubble=schedule.loc[schedule.game_date.between('2020-07-30','2020-08-14')]
    assert len(bubble)==88
    for r in bubble.itertuples():records.append(dict(game_id=r.game_id,neutral_reason='Orlando restart campus',venue_source='https://pr.nba.com/nba-announces-game-and-national-television-schedules-for-seeding-games-to-restart-2019-20-season'))
    for date,source in [('2023-12-07','https://www.nba.com/news/nba-starting-5-dec-7-2023'),
                        ('2024-12-14','https://www.nba.com/news/starting-5-dec-14-emirates-nba-cup-semifinals-tip-off-today'),
                        ('2025-12-13','https://cdn.nba.com/manage/2026/10/2026-27-NBA-Guide_v2.pdf')]:
        g=schedule.loc[schedule.game_date.eq(pd.Timestamp(date))];assert len(g)==2
        for r in g.itertuples():records.append(dict(game_id=r.game_id,neutral_reason='NBA Cup semifinal, Las Vegas',venue_source=source))
    neutral=pd.DataFrame(records);assert not neutral.game_id.duplicated().any()
    schedule=schedule.merge(neutral,on='game_id',how='left',validate='one_to_one');schedule['neutral']=schedule.neutral_reason.notna()
    f=logs.merge(schedule.drop(columns='game_date'),on='game_id',validate='many_to_one')
    assert ((f.team_id.eq(f.home_team_id)&f.opponent_id.eq(f.away_team_id))|(f.team_id.eq(f.away_team_id)&f.opponent_id.eq(f.home_team_id))).all()
    f['venue_sign']=np.where(f.neutral,0,np.where(f.team_id.eq(f.home_team_id),1,-1))
    return f,schedule


def chronological_adjusted_efficiency(venue_logs,team_prior_games=20,home_prior_games=200,carry=.5,initial_home=3.):
    """One prespecified regularized SRS-style rating, strictly before each date.

    One independent game row; weights possessions/100. Team coefficients are
    points/100, centered over the league. Prior = carry * preceding completed
    season strength. Home prior = preceding season home estimate, initially 3.
    No trade labels or recommendation fields are accepted by this function.
    """
    from scipy.linalg import solve
    teams=sorted(venue_logs.team_id.unique());index={t:i for i,t in enumerate(teams)};k=len(teams)
    prior=np.zeros(k);prior_home=float(initial_home);rows=[];season_summary=[];previous_end=pd.NaT
    for season,g in venue_logs.groupby('season',sort=True):
        penalty=np.r_[np.full(k,float(team_prior_games)),float(home_prior_games)]
        a=np.diag(penalty);b=penalty*np.r_[carry*prior,prior_home]
        last_date=previous_end;ngames=0
        for date,batch in g.groupby('game_date',sort=True):
            beta=solve(a,b,assume_a='pos');beta[:k]-=beta[:k].mean()
            assert abs(beta[:k].mean())<1e-12
            assert pd.isna(last_date) or last_date<date
            for r in batch.itertuples():
                raw=100*(r.pts/r.possessions_est-r.opp_pts/r.opponent_possessions)
                opp=beta[index[r.opponent_id]];venue=r.venue_sign*beta[k]
                rows.append(dict(game_id=r.game_id,team_id=r.team_id,opponent_id=r.opponent_id,season=season,game_date=date,
                                 possessions=r.possessions_est,raw_game_net_rating=raw,pregame_own_strength=beta[index[r.team_id]],
                                 pregame_opponent_strength=opp,pregame_home_advantage=beta[k],venue_sign=r.venue_sign,neutral=r.neutral,
                                 venue_advantage=venue,opponent_adjusted_net_rating=raw+opp,opponent_venue_adjusted_net_rating=raw+opp-venue,
                                 training_latest_date=last_date,current_season_training_games=ngames,prior_season_end=previous_end))
            # Only after recording all pregame estimates do today's results enter.
            games=batch.loc[batch.team_id.eq(batch.home_team_id)]
            assert len(games)*2==len(batch)
            for r in games.itertuples():
                x=np.zeros(k+1);x[index[r.team_id]]=1;x[index[r.opponent_id]]=-1;x[k]=r.venue_sign
                weight=r.possessions_est/100; margin=100*(r.pts-r.opp_pts)/r.possessions_est
                a+=weight*np.outer(x,x);b+=weight*x*margin
            ngames+=len(games);last_date=date
        final=solve(a,b,assume_a='pos');final[:k]-=final[:k].mean();prior=final[:k];prior_home=final[k];previous_end=last_date
        season_summary.append(dict(season=season,games=ngames,final_home_advantage=prior_home,minimum_team_strength=float(prior.min()),maximum_team_strength=float(prior.max()),final_training_date=last_date))
    f=pd.DataFrame(rows)
    assert f.training_latest_date.isna().eq(f.current_season_training_games.eq(0)&f.season.eq(f.season.min())).all()
    assert (f.training_latest_date.isna()|f.training_latest_date.lt(f.game_date)).all()
    return f,pd.DataFrame(season_summary)


def adjusted_trade_windows(logs,game_ratings,windows):
    """Same frozen windows and estimator; possession-weighted additive corrections."""
    raw=team_window_changes(logs,windows);lookup=game_ratings.set_index(['team_id','game_id']);rows=[]
    for w in windows.itertuples():
        row=dict(group_id=w.group_id,team_id=w.team_id)
        for period in ['pre','post']:
            ids=getattr(w,period+'_game_ids');g=lookup.loc[[(w.team_id,x) for x in ids]]
            assert len(g)==20 and g.season.nunique()==1
            weights=g.possessions.to_numpy();average=lambda c:float(np.average(g[c],weights=weights))
            row.update({period+'_opponent_strength':average('pregame_opponent_strength'),period+'_venue_advantage':average('venue_advantage'),
                        period+'_home_games':int(g.venue_sign.eq(1).sum()),period+'_away_games':int(g.venue_sign.eq(-1).sum()),period+'_neutral_games':int(g.venue_sign.eq(0).sum()),
                        period+'_game_raw_weighted':average('raw_game_net_rating'),period+'_Y1':average('opponent_adjusted_net_rating'),period+'_Y2':average('opponent_venue_adjusted_net_rating')})
        for metric in ['opponent_strength','venue_advantage','Y1','Y2']:row[metric+'_change']=row['post_'+metric]-row['pre_'+metric]
        rows.append(row)
    f=raw.merge(pd.DataFrame(rows),on=['group_id','team_id'],validate='one_to_one');f['Y0_change']=f.net_change
    for period in ['pre','post']:np.testing.assert_allclose(f[period+'_net_rating'],f[period+'_game_raw_weighted'],atol=1e-11)
    np.testing.assert_allclose(f.Y1_change,f.Y0_change+f.opponent_strength_change,atol=1e-11)
    np.testing.assert_allclose(f.Y2_change,f.Y1_change-f.venue_advantage_change,atol=1e-11)
    return f
