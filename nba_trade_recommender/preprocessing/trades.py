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

def source_audit(root=None):
    root=root_path(root);p,t=load_logs(root);reg=registry(root,(p,t));rows=[]
    for label,f,keys in [('Player games',p,['player_id','season','game_id']),('Team games',t,['team_id','season','game_id']),('Trade registry',reg['rows'],['group_id','player_id','origin','destination'])]:
        d=dict(component=label,rows=len(f),duplicate_keys=int(f.duplicated(keys).sum()))
        for name in ['player_id','team_id','game_id','season']:
            if name in f:d['unique_'+name]=int(f[name].nunique())
        date=f['game_date'] if 'game_date' in f else f['date'];d.update(start=str(date.min().date()),end=str(date.max().date()))
        required=keys+([c for c in ['game_date','minutes','pts','opp_pts','possessions_est','fgm','fga','fg3m','fg3a','ast','tov','oreb','dreb','opp_oreb','opp_dreb'] if c in f and c not in keys])
        d['missing_required']=json.dumps(f[required].isna().sum().to_dict(),sort_keys=True)
        rows.append(d)
    return pd.DataFrame(rows),reg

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

def historical_population(prepared, require_prior=True):
    # Exact preservation of unique project snapshots, without archive dependency.
    assert all(hashlib.sha256((prepared["CACHE"]/name).read_bytes()).hexdigest()==digest for name,digest in RETAINED_SOURCE_HASHES.items())
    root=prepared['ROOT'];p,t=load_logs(root);reg=registry(root,(p,t));events=reg['events'];legs=reg['rows'];moves=reg['movements']
    profiles={y:player_information(prepared,y) for y in range(2016,2026)}
    stints={}
    for year in range(2017,2027):
        f=pd.read_parquet(prepared['CACHE']/f'lineup_stats_regular_{year}.parquet');f.game_id=f.game_id.astype(str).str.zfill(10)
        tm=prepared['pg'].loc[prepared['pg'].season.eq(year),['team_abbreviation','team_id']].drop_duplicates().set_index('team_abbreviation').team_id
        f['team_id']=f.team.map(tm)
        parsed={v:tuple(sorted(map(int,re.findall(r'(?:^|, )(\d+) ',v)))) for v in f.lineup_team.unique()}
        f['players']=f.lineup_team.map(parsed)
        checks=prepared['game_checks'][year];good=checks.groupby('game_id').valid_side.agg(['all','count'])
        f=f.loc[f.game_id.isin(good.index[good['all']&good['count'].eq(2)])]
        stints[year]=f
    exclusions=[];sides=[];rotations=[];outcomes=[];windows={};event_flags=[]
    for _,e in events.iterrows():
        reasons=[]
        if not e.one_for_one:reasons.append('not_verified_two_team_one_for_one')
        elif not e.in_season:reasons.append('offseason_or_outside_regular_season')
        elif int(e.season) not in stints:reasons.append('no_historical_lineup_source')
        if reasons:
            exclusions.append(dict(group_id=e.group_id,reason=';'.join(reasons)));continue
        year=int(e.season);prior=profiles[year-1];package=legs.loc[legs.group_id.eq(e.group_id)&legs.validation_status.eq('valid')]
        staged=[];er=[]
        for tid in e.teams:
            g=t.loc[t.team_id.eq(tid)&t.season.eq(year)].sort_values(['game_date','game_id'])
            pre=g.loc[g.game_date<e.date].tail(20);post=g.loc[g.game_date>e.date].head(20)
            incoming=int(package.loc[package.destination.eq(tid),'player_id'].iloc[0]);outgoing=int(package.loc[package.origin.eq(tid),'player_id'].iloc[0])
            if len(pre)!=20 or len(post)!=20:er.append('incomplete_20_game_windows');continue
            s=stints[year].loc[stints[year].team_id.eq(tid)&stints[year].game_id.isin(pre.game_id)]
            if set(s.game_id)!=set(pre.game_id):er.append('incomplete_validated_pretrade_lineup_games');continue
            assert s.pts_team.sum()==pre.pts.sum() and s.pts_opp.sum()==pre.opp_pts.sum()
            if require_prior and (incoming not in prior.index or outgoing not in prior.index or not prior.loc[[incoming,outgoing],'skill_covered'].all()):er.append('missing_or_insufficient_prior_incoming_outgoing_metrics');continue
            r=s.groupby('players').agg(seconds=('secs_played','sum'),off_poss=('poss_team','sum'),def_poss=('poss_opp','sum'),points_for=('pts_team','sum'),points_against=('pts_opp','sum')).reset_index()
            r=r.loc[r.seconds>0].copy();r['minutes']=r.seconds/60;r['possessions']=(r.off_poss+r.def_poss)/2
            r['quality_covered']=r.players.map(lambda ids:all(pid in prior.index and prior.loc[pid,'quality_covered'] for pid in ids))
            r['skill_covered']=r.players.map(lambda ids:all(pid in prior.index and prior.loc[pid,'skill_covered'] for pid in ids))
            total=s.secs_played.sum()/60;totalposs=(s.poss_team.sum()+s.poss_opp.sum())/2
            r['minute_share']=r.minutes/total;r['possession_share']=r.possessions/totalposs;r['contains_outgoing']=r.players.map(lambda ids:outgoing in ids)
            r['outgoing_core']=r.players.map(lambda ids:tuple(pid for pid in ids if pid!=outgoing) if outgoing in ids else None)
            r['group_id']=e.group_id;r['team_id']=tid;r['date']=e.date
            qualitymins=r.loc[r.quality_covered,'minutes'].sum()/total;skillmins=r.loc[r.skill_covered,'minutes'].sum()/total
            outmins=r.loc[r.contains_outgoing,'minutes'].sum();start=pre.game_date.min();end=post.game_date.max()
            nearby=legs.loc[~legs.group_id.eq(e.group_id)&legs.date.between(start,end)&(legs.origin.eq(tid)|legs.destination.eq(tid))]
            roster=moves.loc[moves.date.between(start,end)&moves.TEAM_ID.eq(tid)&~moves.GroupSort.eq(package.trade_group.iloc[0])]
            same_day=p.loc[p.game_date.eq(e.date)&p.player_id.isin([incoming,outgoing])]
            side=dict(group_id=e.group_id,season=year,prior_metric_season=year-1,prior_season_end=prepared['season_dates'].loc[year-1,'max'],trade_date=e.date,team_id=tid,incoming_id=incoming,outgoing_id=outgoing,nonplayer_consideration=e.nonplayer_consideration,pre_start=start,pre_end=pre.game_date.max(),post_start=post.game_date.min(),post_end=end,pre_games=20,post_games=20,total_rotation_minutes=total,total_rotation_possessions=totalposs,zero_duration_lineup_possessions=totalposs-r.possessions.sum(),zero_duration_points_for=s.pts_team.sum()-r.points_for.sum(),zero_duration_points_against=s.pts_opp.sum()-r.points_against.sum(),lineups=len(r),outgoing_lineups=int(r.contains_outgoing.sum()),outgoing_minutes=outmins,outgoing_court_time_share=outmins/total,outgoing_player_minute_share=outmins/(5*total),quality_minute_coverage=qualitymins,skill_minute_coverage=skillmins,quality_possession_coverage=r.loc[r.quality_covered,'possessions'].sum()/totalposs,skill_possession_coverage=r.loc[r.skill_covered,'possessions'].sum()/totalposs,same_day_appearances=len(same_day),prior_other_trade_events=nearby.loc[nearby.date<e.date].group_id.nunique(),prior_other_movement_records=int((roster.date<e.date).sum()),nearby_other_trade_events=nearby.group_id.nunique(),nearby_other_movement_records=len(roster),outgoing_zero_rotation=outmins==0,incoming_appeared_pre=bool(((p.player_id==incoming)&p.team_id.eq(tid)&p.game_id.isin(pre.game_id)).any()),outgoing_appeared_post=bool(((p.player_id==outgoing)&p.team_id.eq(tid)&p.game_id.isin(post.game_id)).any()))
            for field in ['PMM','RAPM','BPM']:side['incoming_prior_'+field]=prior[field].get(incoming,np.nan);side['outgoing_prior_'+field]=prior[field].get(outgoing,np.nan)
            result=dict(group_id=e.group_id,team_id=tid,incoming_post_games=int(((p.player_id==incoming)&p.team_id.eq(tid)&p.game_id.isin(post.game_id)).sum()),outgoing_post_games=int(((p.player_id==outgoing)&p.team_id.eq(tid)&p.game_id.isin(post.game_id)).sum()),**{'pre_'+k:v for k,v in aggregate_team(pre).items()},**{'post_'+k:v for k,v in aggregate_team(post).items()})
            windows[(e.group_id,tid)]=dict(pre=tuple(pre.game_id),post=tuple(post.game_id))
            staged.append((side,r,result))
        if er:
            exclusions.append(dict(group_id=e.group_id,reason=';'.join(sorted(set(er)))));continue
        assert len(staged)==2
        for side,r,result in staged:sides.append(side);rotations.append(r);outcomes.append(result)
    side=pd.DataFrame(sides);rotation=pd.concat(rotations,ignore_index=True);outcome=pd.DataFrame(outcomes);excluded=pd.DataFrame(exclusions)
    assert not side.duplicated(['group_id','team_id']).any() and side.groupby('group_id').size().eq(2).all()
    assert side.pre_end.lt(side.trade_date).all() and side.post_start.gt(side.trade_date).all()
    assert side.prior_season_end.lt(side.trade_date).all() and side.prior_metric_season.eq(side.season-1).all()
    for gid,g in side.groupby('group_id'):
        assert set(g.incoming_id)==set(g.outgoing_id)
    assert np.allclose(rotation.groupby(['group_id','team_id']).minute_share.sum(),1)
    summary=pd.DataFrame([dict(stage='Registry events',trades=len(events),team_sides=np.nan),dict(stage='Verified one-for-one',trades=int(events.one_for_one.sum()),team_sides=2*int(events.one_for_one.sum())),dict(stage='Verified in-season one-for-one',trades=int((events.one_for_one&events.in_season).sum()),team_sides=2*int((events.one_for_one&events.in_season).sum())),dict(stage='Final complete eligible events',trades=side.group_id.nunique(),team_sides=len(side))])
    # Pre-assessment inputs exclude every post-window or contamination diagnostic.
    drop=[c for c in side if c.startswith('post_') or c.startswith('nearby_') or c in ['outgoing_appeared_post','same_day_appearances']]
    pre_inputs=side.drop(columns=drop).merge(outcome[['group_id','team_id']+[c for c in outcome if c.startswith('pre_')]],on=['group_id','team_id'],validate='one_to_one')
    candidate=events.loc[events.one_for_one & events.in_season]
    src=candidate.loc[candidate.season.isin(stints)]
    badwindows=set(excluded.loc[excluded.reason.str.contains('incomplete_20_game_windows'),'group_id'])
    badpre=set(excluded.loc[excluded.reason.str.contains('incomplete_validated_pretrade_lineup_games'),'group_id'])
    complete=src.loc[~src.group_id.isin(badwindows)]
    lineups=complete.loc[~complete.group_id.isin(badpre)]
    extra=pd.DataFrame([dict(stage='In-season with lineup source',trades=len(src),team_sides=2*len(src)),dict(stage='Complete 20/20 windows with source',trades=len(complete),team_sides=2*len(complete)),dict(stage='Complete validated pretrade rotations',trades=len(lineups),team_sides=2*len(lineups))])
    summary=pd.concat([summary.iloc[:-1],extra,summary.iloc[-1:]],ignore_index=True)
    return dict(registry=reg,population=summary,sides=side,pre_inputs=pre_inputs,rotations=rotation,outcomes=outcome,excluded=excluded,windows=windows,player_information=profiles,season_counts=side.groupby('season').agg(trades=('group_id','nunique'),team_sides=('team_id','size')).reset_index())


# coverage only. No skill proxy replaces an impact rating.
def skill_coverage_audit(prepared, primary, profiles_only=False):
    root=prepared['ROOT']
    games=pd.read_csv(root/'data collection/datasets/nba_player_games_2010_2026.csv',dtype={'game_id':str})
    games.game_date=pd.to_datetime(games.game_date)
    assert not games.duplicated(['player_id','season','game_id']).any()
    expanded=historical_population(prepared,require_prior=False)
    assert primary['sides'].group_id.nunique()==46 and expanded['sides'].group_id.nunique()==54
    primary_ids=set(primary['sides'].group_id)
    extra_ids=set(expanded['sides'].group_id)-primary_ids
    expected=set(primary['excluded'].loc[primary['excluded'].reason.eq('missing_or_insufficient_prior_incoming_outgoing_metrics'),'group_id'])
    assert extra_ids==expected and len(extra_ids)==8
    # Derive observed individual +/- only from score-validated stint games.
    plus=[]
    for year in sorted(expanded['sides'].season.unique()):
        f=pd.read_parquet(prepared['CACHE']/f'lineup_stats_regular_{year}.parquet')
        f.game_id=f.game_id.astype(str).str.zfill(10)
        good=prepared['game_checks'][year].groupby('game_id').valid_side.agg(['all','count'])
        f=f.loc[f.game_id.isin(good.index[good['all']&good['count'].eq(2)])].copy()
        parsed={v:tuple(map(int,re.findall(r'(?:^|, )(\d+) ',v))) for v in f.lineup_team.unique()}
        assert all(len(v)==5 and len(set(v))==5 for v in parsed.values())
        f['player_id']=f.lineup_team.map(parsed);f['observed_pm']=f.pts_team-f.pts_opp
        z=f[['game_id','player_id','observed_pm']].explode('player_id').groupby(['game_id','player_id']).observed_pm.sum().reset_index()
        plus.append(z)
    pm=pd.concat(plus);assert not pm.duplicated(['game_id','player_id']).any()
    games=games.merge(pm,on=['game_id','player_id'],how='left',validate='one_to_one')
    rates=box_skill_rates
    attrs={'shooting_volume':['fg3a36','THREE_PAR'],'shooting_accuracy':['FG3_PCT'],'shooting_spacing':['fg3a36','THREE_PAR','FG3_PCT'],'scoring_efficiency':['TS'],'playmaking':['ast36'],'ball_security':['tov36'],'rebounding':['oreb36','dreb36'],'traditional_defense':['stl36','blk36'],'individual_plus_minus':['PMM'],'RAPM_quality':['RAPM'],'BPM_quality':['BPM'],'advanced_defensive_impact':['D_RAPM','DBPM']}
    # Availability of retained composition inputs; no new composition values/scores.
    comp={'usage_hhi':['USG'],'usage_sd':['USG'],'assist_hhi':['AST_PCT'],'shooter_count':['fg3a36','FG3_PCT'],'high_usage_count':['USG'],'playmaker_count':['AST_PCT'],'two_way_shooter_count':['fg3a36','FG3_PCT','D_RAPM'],'usage_ts_cov':['USG','TS'],'off_def_cov':['O_RAPM','D_RAPM'],'off_impact_sd':['O_RAPM'],'def_impact_sd':['D_RAPM'],'defense_floor':['D_RAPM'],'assist_spacing_cov':['AST_PCT','fg3a36']}
    attrs.update({'composition_'+k:v for k,v in comp.items()});attrs['core_descriptive_skills']=list(dict.fromkeys(k for a in ['shooting_spacing','scoring_efficiency','playmaking','ball_security','rebounding','traditional_defense'] for k in attrs[a]))
    annual=dict(prepared['profiles'])
    for y in [2016,2017]:
        raw=read_rds(root/f'.nba_preprocessing_cache/sources/player_profiles/player_master_{y}.rds')
        annual[y]=raw.loc[raw.season_type.eq('Regular Season')&raw.per_mode.eq('Totals')].set_index('player_id')
    records=[];missing=[];coverage=[];recover=[]
    for _,side in expanded['sides'].iterrows():
        gid=side.group_id;tid=side.team_id;year=int(side.season);date=side.trade_date
        rotation=expanded['rotations'].loc[lambda r:r.group_id.eq(gid)&r.team_id.eq(tid)]
        ids=sorted(set(pid for v in rotation.players for pid in v)|{side.incoming_id,side.outgoing_id})
        prior=expanded['player_information'][year-1]
        current=games.loc[games.season.eq(year)&games.game_date.lt(date)&games.player_id.isin(ids)&games.minutes.gt(0)]
        assert current.empty or current.game_date.max()<date
        current_groups={pid:z for pid,z in current.groupby('player_id')}
        for pid in ids:
            z=current_groups.get(pid,current.iloc[:0]);cr=rates(z);cm=z.minutes.sum()
            earlier=games.loc[games.player_id.eq(pid)&games.season.lt(year-1)&games.game_date.lt(date)&games.minutes.gt(0)]
            pr=prior.loc[pid] if pid in prior.index else pd.Series(dtype=float)
            # Raw prior box totals retain measured zero; zero denominators remain missing.
            previous=annual[year-1]
            row=previous.loc[pid] if pid in previous.index else pd.Series(dtype=float)
            m=row.get('min',0);pv=annual_box_skill_rates(row)
            impact={k:pr.get(k,np.nan) if m>=50 else np.nan for k in ['RAPM','O_RAPM','D_RAPM','BPM','OBPM','DBPM','USG','AST_PCT']}
            base=dict(group_id=gid,team_id=tid,player_id=pid,impact_source_season=year-1,annual_attribute_source_season=year-1,primary=gid in primary_ids,current_games=len(z),current_minutes=cm,current_last_date=z.game_date.max(),prior_season=year-1,prior_minutes=m,earlier_completed_games=len(earlier),earlier_latest_season=earlier.season.max(),incoming=pid==side.incoming_id,outgoing=pid==side.outgoing_id)
            if gid in primary_ids and (pid not in prior.index or not pr.get('skill_covered',False)):
                category='limited prior minutes' if pid in prior.index and m<50 else ('no earlier NBA appearances; rookie candidate' if earlier.empty and pid not in prior.index else 'returning/unavailable preceding-season profile')
                unavailable=lambda values:','.join(a for a,fields in attrs.items() if any(not np.isfinite(values.get(k,np.nan)) for k in fields))
                missing.append(dict(**base,category=category,missing_prior_metrics=','.join(k for k in prior.columns if k not in ['quality_covered','skill_covered'] and not np.isfinite(pr.get(k,np.nan))),current_missing_metrics=','.join(k for k,v in cr.items() if not np.isfinite(v)),current_unavailable_attributes=unavailable(dict(cr,**impact)),prior_unavailable_attributes=unavailable(dict(pv,**impact))))
            for rule,threshold in [('A',50)]+[(r,n) for r in ['B','C'] for n in [0,50,100,200]]:
                enough=cm>0 and cm>=threshold
                source='prior' if rule=='A' or (rule=='C' and not enough) else 'current'
                values=(pv if m>=50 else {k:np.nan for k in pv}) if source=='prior' else (cr if enough else {k:np.nan for k in cr})
                records.append(dict(**base,rule=rule,threshold=threshold,source=source,source_season=year-1 if source=='prior' else year,source_minutes=m if source=='prior' else cm,**values,**impact))
    profiles=pd.DataFrame(records);missing=pd.DataFrame(missing)
    assert len(missing)==323
    if profiles_only:return dict(profiles=profiles,missing=missing,expanded_audit=expanded,attributes=attrs)
    for (gid,tid,rule,threshold),f in profiles.groupby(['group_id','team_id','rule','threshold']):
        side=expanded['sides'].loc[lambda s:s.group_id.eq(gid)&s.team_id.eq(tid)].iloc[0]
        r=expanded['rotations'].loc[lambda r:r.group_id.eq(gid)&r.team_id.eq(tid)]
        rotation_ids=set(pid for v in r.players for pid in v);f=f.set_index('player_id')
        for attribute,fields in attrs.items():
            ok=np.isfinite(f[fields]).all(axis=1);lookup=ok.to_dict()
            lc=r.players.map(lambda v:all(lookup.get(pid,False) for pid in v));ac=r.contains_outgoing
            pm_covered=sum(row.minutes*sum(lookup.get(pid,False) for pid in row.players) for row in r.itertuples())/(5*side.total_rotation_minutes)
            coverage.append(dict(group_id=gid,team_id=tid,primary=gid in primary_ids,rule=rule,threshold=threshold,attribute=attribute,players=len(rotation_ids),covered_players=sum(lookup.get(pid,False) for pid in rotation_ids),player_minute_coverage=pm_covered,lineup_minute_coverage=r.loc[lc,'minutes'].sum()/side.total_rotation_minutes,lineup_possession_coverage=r.loc[lc,'possessions'].sum()/side.total_rotation_possessions,affected_minute_coverage=r.loc[lc&ac,'minutes'].sum()/r.loc[ac,'minutes'].sum() if ac.any() else np.nan,affected_possession_coverage=r.loc[lc&ac,'possessions'].sum()/r.loc[ac,'possessions'].sum() if ac.any() else np.nan,incoming_available=bool(lookup.get(side.incoming_id,False)),outgoing_available=bool(lookup.get(side.outgoing_id,False))))
    coverage=pd.DataFrame(coverage)
    summary=[]
    for (primary_flag,rule,threshold,attribute),g in coverage.groupby(['primary','rule','threshold','attribute']):
        both=g.assign(adequate=g.lineup_minute_coverage.ge(.9)&g.incoming_available&g.outgoing_available).groupby('group_id').adequate.all()
        summary.append(dict(population='primary46' if primary_flag else 'excluded8',rule=rule,threshold=threshold,attribute=attribute,individual_coverage=g.covered_players.sum()/g.players.sum(),**{c:g[c].mean() for c in ['player_minute_coverage','lineup_minute_coverage','lineup_possession_coverage','affected_minute_coverage','affected_possession_coverage']},incoming_available=int(g.incoming_available.sum()),outgoing_available=int(g.outgoing_available.sum()),both_sides_90_events=int(both.sum())))
    for (gid,rule,threshold,attribute),g in coverage.loc[~coverage.primary].groupby(['group_id','rule','threshold','attribute']):
        recover.append(dict(group_id=gid,rule=rule,threshold=threshold,attribute=attribute,both_alternatives_available=bool(g.incoming_available.all()&g.outgoing_available.all()),both_rotation_90=bool(g.lineup_minute_coverage.ge(.9).all())))
    return dict(profiles=profiles,missing=missing,coverage=coverage,summary=pd.DataFrame(summary),recoverable=pd.DataFrame(recover),expanded_audit=expanded,attributes=attrs)



def needs_profiles(prepared, primary, skill_audit):
    """the earlier analysis: date-specific descriptive performance and personnel; no outcomes."""
    sides=primary['sides'];rotations=primary['rotations']
    assert sides.group_id.nunique()==46 and len(sides)==92
    _,logs=load_logs(prepared['ROOT'])
    league,rankings,benchmarks,windows,core=team_performance_benchmarks(sides,logs)
    team=sides[['group_id','trade_date','season','team_id']].merge(rankings,on=['trade_date','season','team_id'],validate='many_to_many')
    assert not team.duplicated(['group_id','team_id','metric']).any()
    observed=sides[['group_id','trade_date','season','team_id']].merge(league,on=['trade_date','season','team_id'],validate='many_to_one')
    # Reuse the existing pre-window definition; never consult posttrade fields.
    reference=primary['pre_inputs'].set_index(['group_id','team_id'])
    for c in ['net_rating','ortg','drtg','three_point_attempt_rate','three_point_accuracy','assists_per100','turnovers_per100','offensive_rebound_pct','defensive_rebound_pct']:
        np.testing.assert_allclose(observed.set_index(['group_id','team_id'])[c].sort_index(),reference['pre_'+c].sort_index(),atol=1e-10)
    profiles=skill_audit['profiles'].query("primary and rule=='C' and threshold==100").copy()
    assert not profiles.duplicated(['group_id','team_id','player_id']).any()
    ratio=lambda a,b:float(a/b) if np.isfinite(b) and b>0 and np.isfinite(a) else np.nan
    definitions={};lineups=[];summaries=[];player_summaries=[]
    linear=LINEAR_ATTRIBUTES
    for c in linear:definitions['mean_'+c]='Five-player arithmetic mean of '+c+'; linear in player attributes'
    for c in ['THREE_PAR','ast36']:
        for rank in range(1,6):definitions[c+'_rank'+str(rank)]='Ascending order statistic '+str(rank)+' of '+c
    definitions.update(lineup_three_point_pct='sum individual 3PM per36 / sum individual 3PA per36; equal player exposure',lineup_three_point_attempt_rate='sum individual 3PA per36 / sum individual FGA per36',lineup_ts='sum individual PTS per36 / sum individual 2*(FGA+.44*FTA) per36',scoring_hhi='sum PTS36^2 / (sum PTS36)^2; adapted concentration, not usage HHI',assist_hhi='sum AST36^2 / (sum AST36)^2; adapted concentration, not AST% HHI',shooting_volume_sd='Population SD of individual 3PA36',assist_rate_sd='Population SD of individual AST36',scoring_rate_min='Minimum PTS36',scoring_rate_max='Maximum PTS36',assist_shooting_cov='Population covariance of AST36 and 3PA36',known_zero_attempt_players='Count of players with measured zero 3PA in their selected profile',limited_attempt_players='Count with 1-49 selected-profile 3PA; evidence flag, not shooter class',zero_attempt_pair='Indicator: at least two measured zero-attempt players; not a benefit score')
    # The 50-attempt marker describes evidence only; no accuracy/volume shooter cutoff.
    profile_index=profiles.set_index(['group_id','team_id','player_id']).sort_index()
    for (gid,tid),r in rotations.groupby(['group_id','team_id'],sort=False):
        side=sides.loc[sides.group_id.eq(gid)&sides.team_id.eq(tid)].iloc[0]
        f=profile_index.loc[(gid,tid)]
        l,indices=lineup_attributes(r,f)
        lineups.extend(l.to_dict('records'))
        for feature in definitions:
            ok=np.isfinite(l[feature]);wm=l.minute_share;wp=l.possession_share
            cm=wm.loc[ok].sum();cp=wp.loc[ok].sum();contrib=(wm.loc[ok]*l.loc[ok,feature]).sum();pcontrib=(wp.loc[ok]*l.loc[ok,feature]).sum()
            affected=l.contains_outgoing;am=wm.loc[affected].sum();ap=wp.loc[affected].sum()
            values=l.loc[ok,feature].to_numpy();weights=wm.loc[ok].to_numpy()
            def quantile(q):
                if len(values)==0 or weights.sum()==0:return np.nan
                idx=np.argsort(values,kind='stable');return float(values[idx][np.searchsorted(np.cumsum(weights[idx])/weights.sum(),q,side='left')])
            summaries.append(dict(group_id=gid,team_id=tid,feature=feature,observed_contribution=contrib if cm>0 else np.nan,covered_mean=ratio(contrib,cm),minute_coverage=cm,missing_minute_share=1-cm,observed_possession_contribution=pcontrib if cp>0 else np.nan,covered_possession_mean=ratio(pcontrib,cp),possession_coverage=cp,missing_possession_share=1-cp,affected_minute_coverage=ratio(wm.loc[ok&affected].sum(),am),affected_possession_coverage=ratio(wp.loc[ok&affected].sum(),ap),weighted_p10=quantile(.1),weighted_median=quantile(.5),weighted_p90=quantile(.9)))
            if feature.startswith('mean_'):
                c=feature[5:];weights=np.zeros(len(f))
                np.add.at(weights,indices[ok].ravel(),np.repeat(wm.loc[ok].to_numpy()/5,5))
                values=f[c].to_numpy(float);positive=weights>0
                direct=np.dot(weights[positive],values[positive])
                np.testing.assert_allclose(direct,contrib,atol=1e-10)
        # Player aggregation allows available players in otherwise incomplete lineups.
        weights=np.zeros(len(f))
        np.add.at(weights,indices.ravel(),np.repeat(r.minute_share.to_numpy()/5,5))
        for c in linear:
            values=f[c].to_numpy(float);known=np.isfinite(values);coverage=weights[known].sum();contrib=np.dot(weights[known],values[known])
            player_summaries.append(dict(group_id=gid,team_id=tid,attribute=c,observed_contribution=contrib if coverage>0 else np.nan,player_minute_coverage=coverage,covered_player_mean=ratio(contrib,coverage),missing_share=1-coverage))
    lineup=pd.DataFrame(lineups);summary=pd.DataFrame(summaries);player_summary=pd.DataFrame(player_summaries)
    assert len(lineup)==len(rotations)==15375
    assert summary.minute_coverage.between(-1e-10,1+1e-10).all()
    assert not summary.duplicated(['group_id','team_id','feature']).any()
    coverage_summary=summary.groupby('feature').agg(mean_minute_coverage=('minute_coverage','mean'),minimum_minute_coverage=('minute_coverage','min'),mean_possession_coverage=('possession_coverage','mean'),mean_affected_coverage=('affected_minute_coverage','mean'),sides_90=('minute_coverage',lambda x:int(x.ge(.9).sum()))).reset_index()
    correspondence={'lineup_three_point_attempt_rate':'three_point_attempt_rate','lineup_three_point_pct':'three_point_accuracy','lineup_ts':'ts','mean_ast36':'assists_per100','mean_tov36':'turnovers_per100','mean_oreb36':'offensive_rebound_pct','mean_dreb36':'defensive_rebound_pct'}
    relations=[];comparison=[]
    for feature,metric in correspondence.items():
        a=summary.loc[summary.feature.eq(feature)].merge(team.loc[team.metric.eq(metric),['group_id','team_id','trade_date','raw','percentile']],on=['group_id','team_id'],validate='one_to_one')
        a=a.loc[np.isfinite(a.covered_mean)&np.isfinite(a.raw)].copy()
        a['same_scale_difference']=a.raw-a.covered_mean if feature in ['lineup_three_point_attempt_rate','lineup_three_point_pct','lineup_ts'] else np.nan
        comparison.append(a.assign(metric=metric))
        for sample,sel in [('all available covered summaries',a),('at least 90% lineup minute coverage',a.loc[a.minute_coverage.ge(.9)])]:
            pearson=sel.covered_mean.corr(sel.raw,method='pearson') if len(sel)>=3 else np.nan
            spearman=sel.covered_mean.corr(sel.raw,method='spearman') if len(sel)>=3 else np.nan
            relations.append(dict(feature=feature,team_metric=metric,sample=sample,team_sides=len(sel),trade_events=sel.group_id.nunique(),unique_team_dates=len(sel[['trade_date','team_id']].drop_duplicates()),pearson=pearson,spearman=spearman))
    needs=team.loc[team.metric.isin(core)].sort_values(['group_id','team_id','percentile','metric']).copy()
    needs['within_team_rank']=needs.groupby(['group_id','team_id']).percentile.rank(method='min')
    quality=profiles.loc[profiles.incoming|profiles.outgoing,['group_id','team_id','player_id','incoming','outgoing','source','source_season','source_minutes','FG3_ATTEMPTS','pts36','fg3a36','FG3_PCT','THREE_PAR','TS','ast36','tov36','oreb36','dreb36','stl36','blk36','PMM','impact_source_season','RAPM','O_RAPM','D_RAPM','BPM','OBPM','DBPM']].copy()
    assert len(quality)==184 and np.isfinite(quality[['RAPM','O_RAPM','D_RAPM','BPM','OBPM','DBPM']]).all().all()
    # Verify source-rate/exposure compatibility before pooling mixed-period profiles.
    # Measured zero attempts must not supply an invented accuracy percentage.
    known=np.isfinite(profiles[['fg3a36','FG3_ATTEMPTS','source_minutes']]).all(axis=1)&profiles.source_minutes.gt(0)
    np.testing.assert_allclose(profiles.loc[known,'fg3a36'],36*profiles.loc[known,'FG3_ATTEMPTS']/profiles.loc[known,'source_minutes'],atol=1e-10)
    assert profiles.loc[profiles.FG3_ATTEMPTS.eq(0),'FG3_PCT'].isna().all()
    denom=36*profiles.TS_DENOMINATOR/profiles.source_minutes
    known=np.isfinite(profiles[['pts36','TS']]).all(axis=1)&denom.gt(0)
    np.testing.assert_allclose(profiles.loc[known,'TS'],profiles.loc[known,'pts36']/denom.loc[known],atol=1e-10)
    assert np.isnan(ratio(0,0))
    h=lineup.scoring_hhi.dropna();assert h.between(.2-1e-10,1+1e-10).all()
    h=lineup.assist_hhi.dropna();assert h.between(.2-1e-10,1+1e-10).all()
    assert windows.end.lt(windows.trade_date).all() and windows.n_games.eq(20).all()
    configurations=[]
    for (gid,tid),g in lineup.groupby(['group_id','team_id']):
        known=g.known_zero_attempt_players.notna()
        for label,mask in [('zero nonattempt players',g.known_zero_attempt_players.eq(0)),('one nonattempt player',g.known_zero_attempt_players.eq(1)),('two or more nonattempt players',g.known_zero_attempt_players.ge(2)),('unknown shooting volume',~known)]:
            configurations.append(dict(group_id=gid,team_id=tid,configuration=label,minute_share=g.loc[mask,'minute_share'].sum(),possession_share=g.loc[mask,'possession_share'].sum()))
    configurations=pd.DataFrame(configurations)
    np.testing.assert_allclose(configurations.groupby(['group_id','team_id']).minute_share.sum(),1,atol=1e-10)
    evidence=[]
    for (gid,tid),g in lineup.groupby(['group_id','team_id']):
        evidence.append(dict(group_id=gid,team_id=tid,known_zero_attempt_present=g.loc[g.known_zero_attempt_players.ge(1),'minute_share'].sum(),limited_attempt_present=g.loc[g.limited_attempt_players.ge(1),'minute_share'].sum(),missing_attempt_evidence=g.loc[g.limited_attempt_players.isna(),'minute_share'].sum()))
    evidence=pd.DataFrame(evidence)
    # Shared team-date windows are expected across multiple trade-event records.
    return dict(shot_evidence=evidence,configurations=configurations,league=league,rankings=rankings,benchmarks=benchmarks,benchmark_windows=windows,team=team,needs=needs,lineups=lineup,rotation=summary,player_rotation=player_summary,coverage=coverage_summary,relationships=pd.DataFrame(relations),comparison=pd.concat(comparison,ignore_index=True),exchange_players=quality,profiles=profiles,definitions=definitions,core_metrics=core)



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



def historical_replacements(primary, personnel):
    """the earlier analysis: actual reciprocal exchanges on fixed pretrade rotations only."""
    sides=primary['sides'].copy();features=list(personnel['definitions'])
    profiles=personnel['profiles'];profile_index=profiles.set_index(['group_id','team_id','player_id']).sort_index()
    before_all=[];after_all=[];changes=[];quality=[];skills=[];flags=[];needs=[]
    quality_fields=['RAPM','O_RAPM','D_RAPM','BPM','OBPM','DBPM']
    skill_fields=['pts36','fg3a36','FG3_PCT','THREE_PAR','TS','ast36','tov36','oreb36','dreb36','stl36','blk36','PMM']
    mapping={'mean_fg3a36':('three_point_attempt_rate','fg3a36',1),'lineup_three_point_attempt_rate':('three_point_attempt_rate','THREE_PAR',1),'lineup_three_point_pct':('three_point_accuracy','FG3_PCT',1),'lineup_ts':('ts','TS',1),'mean_ast36':('assists_per100','ast36',1),'mean_tov36':('turnovers_per100','tov36',-1),'mean_oreb36':('offensive_rebound_pct','oreb36',1),'mean_dreb36':('defensive_rebound_pct','dreb36',1)}
    for gid,g in sides.groupby('group_id'):
        assert len(g)==2 and set(g.incoming_id)==set(g.outgoing_id)
        assert g.prior_season_end.lt(g.trade_date).all()
    for _,side in sides.iterrows():
        gid=side.group_id;tid=side.team_id;incoming=int(side.incoming_id);outgoing=int(side.outgoing_id)
        r=primary['rotations'].loc[lambda f:f.group_id.eq(gid)&f.team_id.eq(tid)].copy().reset_index(drop=True)
        f=profile_index.loc[(gid,tid)];inc=f.loc[incoming];out=f.loc[outgoing]
        assert profiles.loc[profiles.group_id.eq(gid)&profiles.team_id.eq(tid)&profiles.source.eq('current')&profiles.current_games.gt(0),'current_last_date'].lt(side.trade_date).all()
        assert f.impact_source_season.eq(side.season-1).all()
        assert f.loc[f.source.eq('prior'),'source_season'].eq(side.season-1).all() and f.loc[f.source.eq('current'),'source_season'].eq(side.season).all()
        affected=r.contains_outgoing.to_numpy(bool);wm=r.minute_share.to_numpy();wp=r.possession_share.to_numpy()
        simulated=r.copy();new_ids=[]
        for ids,hit in zip(r.players,affected):
            assert len(ids)==len(set(ids))==5
            if hit:
                assert outgoing in ids and incoming not in ids
                new=tuple(sorted(incoming if pid==outgoing else pid for pid in ids))
                assert set(ids)-set(new)=={outgoing} and set(new)-set(ids)=={incoming}
            else:new=ids
            assert len(new)==len(set(new))==5;new_ids.append(new)
        simulated['players']=new_ids
        b,_=lineup_attributes(r,f);a,_=lineup_attributes(simulated,f)
        original=personnel['lineups'].loc[lambda x:x.group_id.eq(gid)&x.team_id.eq(tid)].reset_index(drop=True)
        np.testing.assert_allclose(b[features],original[features],atol=1e-10,equal_nan=True)
        assert b.players.tolist()==original.players.tolist()
        pd.testing.assert_frame_equal(b.loc[~affected].reset_index(drop=True),a.loc[~affected].reset_index(drop=True),check_exact=True)
        for c in ['minutes','possessions','minute_share','possession_share']:
            np.testing.assert_array_equal(b[c],a[c])
        reverse=simulated.copy();reverse['players']=[tuple(sorted(outgoing if pid==incoming else pid for pid in ids)) if hit else ids for ids,hit in zip(simulated.players,affected)]
        restored,_=lineup_attributes(reverse,f)
        assert restored.players.tolist()==b.players.tolist()
        np.testing.assert_allclose(restored[features],b[features],atol=1e-10,equal_nan=True)
        share=wm[affected].sum();pshare=wp[affected].sum()
        np.testing.assert_allclose(share,side.outgoing_court_time_share,atol=1e-10)
        flags.append(dict(group_id=gid,team_id=tid,trade_date=side.trade_date,season=side.season,nonplayer_consideration=side.nonplayer_consideration,incoming_id=incoming,outgoing_id=outgoing,informative=bool(share>0),affected_lineups=int(affected.sum()),court_time_share=share,possession_share=pshare,incoming_source=inc.source,incoming_source_season=inc.source_season,incoming_minutes=inc.source_minutes,incoming_fallback=inc.source=='prior',incoming_under200_minutes=inc.source_minutes<200,incoming_three_attempts=inc.FG3_ATTEMPTS,incoming_limited_three_attempts=bool(0<inc.FG3_ATTEMPTS<50),incoming_zero_attempts=bool(inc.FG3_ATTEMPTS==0)))
        for c in quality_fields:
            assert np.isfinite([inc[c],out[c]]).all()
            d=inc[c]-out[c]
            quality.append(dict(group_id=gid,team_id=tid,metric=c,incoming=inc[c],outgoing=out[c],player_difference=d,court_time_share=share,summed_index_change=share*d,mean_index_change=share*d/5,possession_summed_index_change=pshare*d,possession_mean_index_change=pshare*d/5))
        for c in skill_fields:
            skills.append(dict(group_id=gid,team_id=tid,metric=c,incoming=inc[c],outgoing=out[c],player_difference=inc[c]-out[c] if np.isfinite([inc[c],out[c]]).all() else np.nan,incoming_source=inc.source,outgoing_source=out.source,incoming_minutes=inc.source_minutes,outgoing_minutes=out.source_minutes,incoming_attempts=inc.FG3_ATTEMPTS,outgoing_attempts=out.FG3_ATTEMPTS))
        b['lineup_index']=np.arange(len(b));a['lineup_index']=b.lineup_index
        before_all.append(b);after_all.append(a)
        for feature in features:
            bv=b[feature].to_numpy(float);av=a[feature].to_numpy(float)
            paired=np.isfinite(bv)&np.isfinite(av)
            delta=np.full(len(b),np.nan);delta[~affected]=0;delta[affected&paired]=av[affected&paired]-bv[affected&paired]
            direct=np.nan
            if feature.startswith('mean_'):
                c=feature[5:]
                if np.isfinite([inc[c],out[c]]).all():
                    direct=(inc[c]-out[c])/5
                    np.testing.assert_allclose(delta[affected&paired],direct,atol=1e-10)
                    # Missing unchanged teammates do not prevent this additive identity.
                    delta[affected]=direct
            if feature in ['known_zero_attempt_players','limited_attempt_players'] and np.isfinite([inc.FG3_ATTEMPTS,out.FG3_ATTEMPTS]).all():
                indicator=(lambda x:float(x==0)) if feature=='known_zero_attempt_players' else (lambda x:float(0<x<50))
                direct=indicator(inc.FG3_ATTEMPTS)-indicator(out.FG3_ATTEMPTS)
                np.testing.assert_allclose(delta[affected&paired],direct,atol=1e-10)
                delta[affected]=direct
            known=np.isfinite(delta)
            if np.isfinite(direct):
                np.testing.assert_allclose(np.dot(wm[known],delta[known]),share*direct,atol=1e-10)
                np.testing.assert_allclose(np.dot(wp[known],delta[known]),pshare*direct,atol=1e-10)
            a[feature+'_change']=delta
            def weighted(w):
                absolute_coverage=w[paired].sum();change_coverage=w[known].sum()
                numerator=np.dot(w[known],delta[known]);before=np.dot(w[paired],bv[paired]);after=np.dot(w[paired],av[paired])
                div=lambda x,y:x/y if y>0 else np.nan
                # Absolute summaries use the SAME population; additive unknown levels
                # can still have identifiable changes outside that population.
                before_mean=div(before,absolute_coverage);after_mean=div(after,absolute_coverage)
                absolute_delta=after_mean-before_mean
                relative=absolute_delta/before_mean if feature not in ['assist_shooting_cov','mean_PMM','mean_RAPM','mean_O_RAPM','mean_D_RAPM','mean_BPM','mean_OBPM','mean_DBPM'] and np.isfinite(before_mean) and before_mean>0 else np.nan
                result=dict(before_available_share=w[np.isfinite(bv)].sum(),after_available_share=w[np.isfinite(av)].sum(),availability_share_change=w[np.isfinite(av)].sum()-w[np.isfinite(bv)].sum(),before_contribution=before if absolute_coverage>0 else np.nan,after_contribution=after if absolute_coverage>0 else np.nan,before_paired_mean=before_mean,after_paired_mean=after_mean,paired_absolute_change=absolute_delta,relative_paired_change=relative,absolute_paired_coverage=absolute_coverage,missing_absolute_share=1-absolute_coverage,identified_change_contribution=numerator if known.any() else np.nan,change_coverage=change_coverage,unknown_change_share=1-change_coverage,covered_change_mean=div(numerator,change_coverage),affected_paired_coverage=div(w[paired&affected].sum(),w[affected].sum()))
                for q in [.1,.5,.9]:
                    if absolute_coverage>0:
                        def quantile(values):
                            x=values[paired];ww=w[paired];order=np.argsort(x,kind='stable');return x[order][np.searchsorted(np.cumsum(ww[order])/ww.sum(),q)]
                        qb=quantile(bv);qa=quantile(av)
                    else:qb=qa=np.nan
                    tag=str(int(q*100));result['before_p'+tag]=qb;result['after_p'+tag]=qa;result['p'+tag+'_shift']=qa-qb
                return result
            minute=weighted(wm);possession=weighted(wp)
            if not affected.any():
                assert np.equal(delta,0).all() and minute['identified_change_contribution']==0
            changes.append(dict(group_id=gid,team_id=tid,feature=feature,informative=bool(share>0),affected_minute_share=share,affected_possession_share=pshare,direct_pair_feature_difference=direct,**minute,**{'possession_'+k:v for k,v in possession.items()}))
    before=pd.concat(before_all,ignore_index=True);after=pd.concat(after_all,ignore_index=True)
    flags=pd.DataFrame(flags);quality=pd.DataFrame(quality);skills=pd.DataFrame(skills);changes=pd.DataFrame(changes)
    for metric in quality_fields:
        q=quality.loc[quality.metric.eq(metric)].merge(changes.loc[changes.feature.eq('mean_'+metric),['group_id','team_id','identified_change_contribution','possession_identified_change_contribution']],on=['group_id','team_id'],validate='one_to_one')
        np.testing.assert_allclose(q.summed_index_change,5*q.identified_change_contribution,atol=1e-10)
        np.testing.assert_allclose(q.possession_summed_index_change,5*q.possession_identified_change_contribution,atol=1e-10)
    for (_,metric),g in quality.groupby(['group_id','metric']):
        np.testing.assert_allclose(g.player_difference.sum(),0,atol=1e-10)
    for (_,metric),g in skills.groupby(['group_id','metric']):
        assert g.player_difference.notna().sum() in [0,2]
        if g.player_difference.notna().all():np.testing.assert_allclose(g.player_difference.sum(),0,atol=1e-10)
    eligibility=flags.groupby('group_id').agg(informative_sides=('informative','sum')).reset_index();eligibility['bilateral_informative']=eligibility.informative_sides.eq(2)
    flags=flags.merge(eligibility[['group_id','bilateral_informative']],on='group_id',validate='many_to_one')
    assert len(flags)==92 and flags.group_id.nunique()==46 and int((~flags.informative).sum())==13
    assert len(before)==len(after)==15375 and int(before.contains_outgoing.sum())==4416
    for feature,(metric,stat,direction) in mapping.items():
        rows=changes.loc[changes.feature.eq(feature)].merge(personnel['team'].loc[lambda x:x.metric.eq(metric),['group_id','team_id','percentile','raw','benchmark_n']],on=['group_id','team_id'],validate='one_to_one').merge(skills.loc[skills.metric.eq(stat),['group_id','team_id','incoming','outgoing','player_difference']],on=['group_id','team_id'],validate='one_to_one')
        rows['team_metric']=metric;rows['player_statistic']=stat;rows['team_below_median']=rows.percentile.lt(50)
        rows['conventional_direction']=direction
        rows['favorable_on_identified_component']=rows.identified_change_contribution*direction>1e-10
        rows['fully_identified_change']=rows.unknown_change_share.abs().le(1e-10)
        rows['direction_status']=np.where(~rows.informative,'uninformative: zero fixed exposure',np.where(~rows.fully_identified_change,'partial identified component; affected remainder unknown',np.where(rows.identified_change_contribution*direction>1e-10,'conventionally favorable',np.where(rows.identified_change_contribution*direction< -1e-10,'conventionally unfavorable','no identified change'))))
        rows['interpretation']='Descriptive direction only; not an outcome forecast or combined benefit'
        needs.append(rows)
    needs=pd.concat(needs,ignore_index=True)
    # Steals/blocks and concentration remain unmapped to broad defensive performance.
    representation_a=quality.pivot(index=['group_id','team_id'],columns='metric',values='player_difference').reset_index()
    representation_b=skills.pivot(index=['group_id','team_id'],columns='metric',values='player_difference').reset_index()
    def summarize(frame):return frame.groupby('feature').agg(team_sides=('team_id','size'),mean_change=('identified_change_contribution','mean'),median_change=('identified_change_contribution','median'),minimum_change=('identified_change_contribution','min'),maximum_change=('identified_change_contribution','max'),mean_absolute_pair_coverage=('absolute_paired_coverage','mean'),mean_change_coverage=('change_coverage','mean'),minimum_change_coverage=('change_coverage','min'),mean_unknown_affected_share=('unknown_change_share','mean')).reset_index()
    bilateral=set(eligibility.loc[eligibility.bilateral_informative,'group_id'])
    populations={'all92':summarize(changes),'informative':summarize(changes.loc[changes.informative]),'bilateral_informative':summarize(changes.loc[changes.group_id.isin(bilateral)])}
    distribution=populations['all92']
    # Select first/median/last by date. Add the earliest pretrade quality/skill
    # conflict if needed, keeping at most three examples. No observed outcomes.
    order=flags[['group_id','trade_date']].drop_duplicates().sort_values(['trade_date','group_id'])
    examples=order.iloc[[0,len(order)//2,len(order)-1]].group_id.tolist()
    conflicts=quality.loc[quality.metric.eq('RAPM'),['group_id','team_id','player_difference']].merge(skills.loc[skills.metric.eq('TS'),['group_id','team_id','player_difference']],on=['group_id','team_id'],suffixes=('_RAPM','_TS'))
    conflicts['quality_skill_conflict']=conflicts.player_difference_RAPM*conflicts.player_difference_TS<0
    candidates=set(conflicts.loc[conflicts.quality_skill_conflict,'group_id'])
    if candidates and not candidates.intersection(examples):examples[1]=order.loc[order.group_id.isin(candidates)].iloc[0].group_id
    return dict(population_summaries=populations,sides=flags,eligibility=eligibility,before_lineups=before,after_lineups=after,affected_before=before.loc[before.contains_outgoing].copy(),affected_after=after.loc[after.contains_outgoing].copy(),quality=quality,skills=skills,changes=changes,needs=needs,pretrade_team_needs=personnel['team'].copy(),coverage=distribution,conflicts=conflicts,example_ids=examples,representations=dict(A=representation_a,B=dict(skill_differences=representation_b,team_needs=personnel['team'].copy()),C=changes.copy()))



def historical_outcome_validation(primary, personnel, simulations, replicates=2000, seed=20261126):
    """the earlier analysis frozen historical associations; no coefficient fitting or tuning."""
    eps=1e-10
    sides=primary['sides'].copy();base=simulations['sides'].copy()
    _,team_logs=load_logs()
    outcomes=primary['outcomes'].copy()
    ts=[]
    for row in sides.itertuples():
        window=primary['windows'][(row.group_id,row.team_id)];values={}
        for period in ['pre','post']:
            g=team_logs.loc[team_logs.team_id.eq(row.team_id)&team_logs.game_id.isin(window[period])]
            assert len(g)==20
            assert (g.game_date.lt(row.trade_date) if period=='pre' else g.game_date.gt(row.trade_date)).all()
            values[period+'_ts']=g.pts.sum()/(2*(g.fga.sum()+.44*g.fta.sum()))
            check=aggregate_team(g)
            for k,v in check.items():np.testing.assert_allclose(v,outcomes.loc[outcomes.group_id.eq(row.group_id)&outcomes.team_id.eq(row.team_id),period+'_'+k].iloc[0],atol=eps)
        ts.append(dict(group_id=row.group_id,team_id=row.team_id,**values))
    outcomes=outcomes.merge(pd.DataFrame(ts),on=['group_id','team_id'],validate='one_to_one')
    outcome_map=TEAM_OUTCOME_SPEC
    for name,(metric,direction) in outcome_map.items():outcomes[name]=direction*(outcomes['post_'+metric]-outcomes['pre_'+metric])
    meta=['group_id','team_id','nearby_other_trade_events','nearby_other_movement_records','prior_other_trade_events','same_day_appearances','outgoing_zero_rotation','quality_minute_coverage','skill_minute_coverage']
    base=base.merge(sides[meta],on=['group_id','team_id'],validate='one_to_one').merge(outcomes,on=['group_id','team_id'],validate='one_to_one')
    populations={'full':base,'informative':base.loc[base.informative],'bilateral':base.loc[base.bilateral_informative]}
    assert [(len(v),v.group_id.nunique()) for v in populations.values()]==[(92,46),(79,44),(70,35)]
    def divide(a,b):return np.divide(a,b,out=np.full(np.broadcast_shapes(np.shape(a),np.shape(b)),np.nan),where=np.asarray(b)>0)
    def weights(frame,cluster):
        return historical_bootstrap_weights(frame,cluster,replicates,seed)
    def bootstrap_ranks(x,w):
        order=np.argsort(x,kind='stable');_,inverse=np.unique(x,return_inverse=True)
        ends=np.r_[np.flatnonzero(np.diff(x[order])!=0),len(x)-1]
        cum=np.cumsum(w[:,order],axis=1);hi=cum[:,ends];lo=np.column_stack([np.zeros(len(w)),hi[:,:-1]])
        return ((lo+hi)/2)[:,inverse]
    def corr(x,y,w,spearman=False):
        a=bootstrap_ranks(x,w) if spearman else np.broadcast_to(x,w.shape)
        b=bootstrap_ranks(y,w) if spearman else np.broadcast_to(y,w.shape)
        mx=divide((w*a).sum(axis=1),w.sum(axis=1));my=divide((w*b).sum(axis=1),w.sum(axis=1))
        aa=a-mx[:,None];bb=b-my[:,None]
        denom=np.sqrt((w*aa**2).sum(axis=1)*(w*bb**2).sum(axis=1))
        return np.clip(divide((w*aa*bb).sum(axis=1),denom),-1,1)
    # Validate weighted bootstrap rank calculations against an independent
    # explicit duplicated-sample implementation, including ties and zero weights.
    from scipy.stats import spearmanr,pearsonr
    toy_x=np.array([0.,0.,1.,2.,2.,4.]);toy_y=np.array([3.,1.,1.,2.,4.,0.]);toy_w=np.array([[2.,0.,1.,3.,1.,2.]])
    repeated=np.repeat(np.arange(len(toy_x)),toy_w[0].astype(int))
    np.testing.assert_allclose(corr(toy_x,toy_y,toy_w)[0],pearsonr(toy_x[repeated],toy_y[repeated])[0],atol=eps)
    np.testing.assert_allclose(corr(toy_x,toy_y,toy_w,True)[0],spearmanr(toy_x[repeated],toy_y[repeated])[0],atol=eps)
    clustered=weights(base,'group_id')
    for _,g in base.groupby('group_id'):
        positions=base.index.get_indexer(g.index)
        np.testing.assert_array_equal(clustered[:,positions[0]],clustered[:,positions[1]])
    def interval(x):
        x=np.asarray(x);x=x[np.isfinite(x)]
        return tuple(np.quantile(x,[.025,.975])) if len(x) else (np.nan,np.nan)
    def evaluate(frame,x,y,uncertainty=True):
        g=frame.loc[np.isfinite(frame[x])&np.isfinite(frame[y])].copy();n=len(g);events=g.group_id.nunique()
        out=dict(population_n=len(frame),n=n,eligible_fraction=n/len(frame) if len(frame) else np.nan,events=events,two_sided_events=int(g.groupby('group_id').size().eq(2).sum()),seasons=g.season.nunique())
        if not n:return out
        xv=g[x].to_numpy(float);yv=g[y].to_numpy(float);xv=np.where(abs(xv)<=eps,0.,xv);yv=np.where(abs(yv)<=eps,0.,yv);sx=np.where(abs(xv)<=eps,0,np.sign(xv));sy=np.where(abs(yv)<=eps,0,np.sign(yv))
        we=weights(g,'group_id') if uncertainty and events>=3 else np.empty((0,n));ws=weights(g,'season') if uncertainty and g.season.nunique()>=3 else np.empty((0,n))
        w=np.concatenate([np.ones((1,n)),we,ws]);fav=sx>0;unfav=sx<0;eligible=(sx!=0)&(sy!=0)
        mean=lambda mask:divide((w[:,mask]*yv[mask]).sum(axis=1),w[:,mask].sum(axis=1))
        stats=dict(pearson=corr(xv,yv,w),spearman=corr(xv,yv,w,True),accuracy=divide((w[:,eligible]*(sx[eligible]==sy[eligible])).sum(axis=1),w[:,eligible].sum(axis=1)),three_way_accuracy=divide((w*(sx==sy)).sum(axis=1),w.sum(axis=1)),mean_favorable=mean(fav),mean_unfavorable=mean(unfav),mean_zero=mean(sx==0),mean_actual=mean(np.ones(n,bool)))
        stats['favorable_contrast']=stats['mean_favorable']-stats['mean_unfavorable']
        stats['always_improve_on_decisions']=divide((w[:,eligible]*(sy[eligible]>0)).sum(axis=1),w[:,eligible].sum(axis=1))
        stats['always_decline_on_decisions']=divide((w[:,eligible]*(sy[eligible]<0)).sum(axis=1),w[:,eligible].sum(axis=1))
        stats['accuracy_minus_always_improve']=stats['accuracy']-stats['always_improve_on_decisions']
        out.update(favorable_n=int(fav.sum()),unfavorable_n=int(unfav.sum()),zero_forecast_n=int((sx==0).sum()),tied_outcome_n=int((sy==0).sum()),directional_n=int(eligible.sum()),recommendation_coverage=float(fav.mean()),decision_coverage=float((sx!=0).mean()),recommendation_population_coverage=float(fav.sum()/len(frame)),decision_population_coverage=float((sx!=0).sum()/len(frame)))
        for k,v in stats.items():
            out[k]=float(v[0]);lo,hi=interval(v[1:1+len(we)]);out[k+'_lo']=lo;out[k+'_hi']=hi
            lo,hi=interval(v[1+len(we):]);out[k+'_season_lo']=lo;out[k+'_season_hi']=hi
        return out
    def paired(frame,x,z,y):
        g=frame.loc[np.isfinite(frame[x])&np.isfinite(frame[z])&np.isfinite(frame[y])];n=len(g)
        out=dict(n=n,events=g.group_id.nunique())
        if n<3:return out
        we=weights(g,'group_id');ws=weights(g,'season') if g.season.nunique()>=3 else np.empty((0,n))
        w=np.vstack([np.ones((1,n)),we,ws]);xx=g[x].to_numpy(float);zz=g[z].to_numpy(float);yy=g[y].to_numpy(float);xx=np.where(abs(xx)<=eps,0.,xx);zz=np.where(abs(zz)<=eps,0.,zz);yy=np.where(abs(yy)<=eps,0.,yy)
        for label,ranked in [('pearson',False),('spearman',True)]:
            a=corr(xx,yy,w,ranked);b=corr(zz,yy,w,ranked);d=b-a
            out.update({label+'_individual':a[0],label+'_rotation':b[0],label+'_difference':d[0],label+'_difference_lo':interval(d[1:1+len(we)])[0],label+'_difference_hi':interval(d[1:1+len(we)])[1],label+'_difference_season_lo':interval(d[1+len(we):])[0],label+'_difference_season_hi':interval(d[1+len(we):])[1]})
        sx=np.sign(np.where(abs(xx)<=eps,0,xx));sz=np.sign(np.where(abs(zz)<=eps,0,zz));sy=np.sign(np.where(abs(yy)<=eps,0,yy));mask=(sx!=0)&(sz!=0)&(sy!=0)
        d=divide((w[:,mask]*((sz[mask]==sy[mask]).astype(float)-(sx[mask]==sy[mask]).astype(float))).sum(axis=1),w[:,mask].sum(axis=1))
        out.update(paired_directional_n=int(mask.sum()),accuracy_difference=d[0],accuracy_difference_lo=interval(d[1:1+len(we)])[0],accuracy_difference_hi=interval(d[1:1+len(we)])[1])
        return out
    summary=[]
    for pop,g in populations.items():
        for outcome in outcome_map:
            v=g[outcome];summary.append(dict(population=pop,outcome=outcome,n=len(g),events=g.group_id.nunique(),mean=v.mean(),median=v.median(),minimum=v.min(),maximum=v.max(),improved=int(v.gt(eps).sum()),declined=int(v.lt(-eps).sum()),tied=int(v.abs().le(eps).sum())))
    bilateral_outcomes=base.groupby('group_id').net_change.agg(lambda x:int((x>eps).sum())).rename('improving_sides').reset_index()
    quality_map={'RAPM':'net_change','BPM':'net_change','O_RAPM':'ortg_change','OBPM':'ortg_change','D_RAPM':'defense_improvement','DBPM':'defense_improvement'}
    quality_frames={};h1=[];quality_pairs=[];benchmarks=[]
    for pop,g in populations.items():
        for metric,outcome in quality_map.items():
            q=g.merge(simulations['quality'].loc[lambda f:f.metric.eq(metric),['group_id','team_id','player_difference','summed_index_change']],on=['group_id','team_id'],validate='one_to_one');quality_frames[(pop,metric)]=q
            for method,x in [('individual','player_difference'),('rotation','summed_index_change')]:h1.append(dict(population=pop,metric=metric,method=method,outcome=outcome,**evaluate(q,x,outcome)))
            quality_pairs.append(dict(population=pop,metric=metric,outcome=outcome,**paired(q,'player_difference','summed_index_change',outcome)))
        for outcome in ['net_change','ortg_change','defense_improvement']:
            for label,val in [('always_improve',1.),('always_decline',-1.),('zero_change',0.)]:
                q=g.assign(benchmark_score=val);benchmarks.append(dict(population=pop,outcome=outcome,method=label,zero_mae=float(g[outcome].abs().mean()) if val==0 else np.nan,zero_rmse=float(np.sqrt(np.mean(g[outcome]**2))) if val==0 else np.nan,**evaluate(q,'benchmark_score',outcome)))
    specs=FROZEN_NEEDS_SPEC
    attribute_frames=[];h2=[];h2groups=[];h2contrasts=[];rotation=[]
    for attribute,(stat,feature,team_metric,outcome,direction) in specs.items():
        skill=simulations['skills'].loc[lambda f:f.metric.eq(stat),['group_id','team_id','incoming','outgoing','player_difference']]
        change=simulations['changes'].loc[lambda f:f.feature.eq(feature),['group_id','team_id','identified_change_contribution','change_coverage','unknown_change_share']]
        rank=personnel['team'].loc[lambda f:f.metric.eq(team_metric),['group_id','team_id','percentile']]
        a=base.merge(skill,on=['group_id','team_id'],validate='one_to_one').merge(change,on=['group_id','team_id'],validate='one_to_one').merge(rank,on=['group_id','team_id'],validate='one_to_one')
        a['individual_score']=direction*a.player_difference;a['rotation_score']=direction*a.identified_change_contribution
        a.loc[a.change_coverage<.9-eps,'rotation_score']=np.nan
        a['attribute']=attribute;a['weakness']=a.percentile<50;a['individual_direction']=np.where(a.individual_score.abs()<=eps,0,np.sign(a.individual_score));a['rotation_direction']=np.where(a.rotation_score.abs()<=eps,0,np.sign(a.rotation_score))
        a['group']=np.where(a.weakness,np.where(a.individual_score>eps,'A weakness addressed','B weakness not addressed'),np.where(a.individual_score>eps,'C strength improved','D strength not improved'))
        a.loc[~np.isfinite(a.individual_score),'group']='undefined skill comparison'
        a['outcome_name']=outcome;attribute_frames.append(a)
        for pop,g0 in populations.items():
            keys=pd.MultiIndex.from_frame(g0[['group_id','team_id']]);g=a.loc[pd.MultiIndex.from_frame(a[['group_id','team_id']]).isin(keys)]
            h2.append(dict(population=pop,attribute=attribute,outcome=outcome,**evaluate(g,'individual_score',outcome)))
            for group,z in g.loc[np.isfinite(g.individual_score)].groupby('group'):
                z=z.assign(always=1.);statout=evaluate(z,'always',outcome)
                draw=weights(z,'group_id') if z.group_id.nunique()>=3 else np.empty((0,len(z)))
                success=divide((draw*z[outcome].gt(eps).to_numpy()).sum(axis=1),draw.sum(axis=1))
                success_lo,success_hi=interval(success)
                h2groups.append(dict(population=pop,attribute=attribute,group=group,n=len(z),events=z.group_id.nunique(),actual_attribute_mean=z[outcome].mean(),actual_attribute_median=z[outcome].median(),attribute_improved_rate=z[outcome].gt(eps).mean(),success_lo=success_lo,success_hi=success_hi,attribute_ties=int(z[outcome].abs().le(eps).sum()),net_mean=z.net_change.mean(),net_median=z.net_change.median(),mean_pre_percentile=z.percentile.mean(),mean_pre_net=z.pre_net_rating.mean(),mean_lo=statout.get('mean_favorable_lo',np.nan),mean_hi=statout.get('mean_favorable_hi',np.nan)))
            weak=g.loc[g.weakness&np.isfinite(g.individual_score)].assign(addressed_score=lambda z:np.where(z.individual_score>eps,1.,-1.))
            for y in [outcome,'net_change']:h2contrasts.append(dict(population=pop,attribute=attribute,outcome=y,**evaluate(weak,'addressed_score',y)))
            for y in [outcome,'net_change']:rotation.append(dict(population=pop,attribute=attribute,outcome=y,**paired(g,'individual_score','rotation_score',y)))
    attributes=pd.concat(attribute_frames,ignore_index=True)
    alignment=[]
    for (gid,tid),g in attributes.groupby(['group_id','team_id']):
        row=dict(group_id=gid,team_id=tid)
        for label,col in [('individual','individual_direction'),('rotation','rotation_direction')]:
            eligible=g.weakness&np.isfinite(g[col]);row[label+'_denominator']=int(eligible.sum());row[label+'_alignment']=g.loc[eligible,col].mean() if eligible.any() else np.nan
        common=g.weakness&np.isfinite(g.individual_direction)&np.isfinite(g.rotation_direction)
        row['matched_denominator']=int(common.sum());row['individual_alignment_matched']=g.loc[common,'individual_direction'].mean() if common.any() else np.nan;row['rotation_alignment_matched']=g.loc[common,'rotation_direction'].mean() if common.any() else np.nan
        alignment.append(row)
    aligned=base.merge(pd.DataFrame(alignment),on=['group_id','team_id'],validate='one_to_one')
    for metric in ['RAPM','BPM']:
        aligned=aligned.merge(simulations['quality'].loc[lambda f:f.metric.eq(metric),['group_id','team_id','player_difference']].rename(columns={'player_difference':metric}),on=['group_id','team_id'],validate='one_to_one')
    ranks=personnel['team'].loc[lambda f:f.metric.eq('net_rating'),['group_id','team_id','percentile']].rename(columns={'percentile':'pre_net_percentile'})
    aligned=aligned.merge(ranks,on=['group_id','team_id'],validate='one_to_one');aligned['rtm_score']=50-aligned.pre_net_percentile
    overall=[];alignment_pairs=[];comparisons=[];combinations=[];combination_contrasts=[];disagreement=[];bilateral=[]
    for pop,g0 in populations.items():
        keys=pd.MultiIndex.from_frame(g0[['group_id','team_id']]);g=aligned.loc[pd.MultiIndex.from_frame(aligned[['group_id','team_id']]).isin(keys)]
        for method in ['RAPM','BPM','individual_alignment','rotation_alignment','rtm_score']:overall.append(dict(population=pop,sample='own available',method=method,**evaluate(g,method,'net_change')))
        common=g.loc[np.isfinite(g[['RAPM','BPM','individual_alignment']]).all(axis=1)]
        for method in ['RAPM','BPM','individual_alignment','rtm_score']:overall.append(dict(population=pop,sample='quality-needs matched',method=method,**evaluate(common,method,'net_change')))
        for metric in ['RAPM','BPM']:comparisons.append(dict(population=pop,comparison='needs minus '+metric,**paired(common,metric,'individual_alignment','net_change')))
        alignment_pairs.append(dict(population=pop,comparison='rotation minus individual, identical need categories',**paired(g,'individual_alignment_matched','rotation_alignment_matched','net_change')))
        for metric in ['RAPM','BPM']:
            c=common.copy();c['quality_nonnegative']=c[metric]>=-eps;c['needs_positive']=c.individual_alignment>eps
            c['conditions']=np.select([c.quality_nonnegative&c.needs_positive,c.quality_nonnegative, c.needs_positive],['both conditions','quality only','needs only'],default='neither')
            for (qd,nd),z in c.assign(quality_direction=np.sign(c[metric]),needs_direction=np.sign(c.individual_alignment)).groupby(['quality_direction','needs_direction']):
                disagreement.append(dict(population=pop,quality_metric=metric,quality_direction=qd,needs_direction=nd,team_sides=len(z),events=z.group_id.nunique(),mean_net=z.net_change.mean()))
            for other in ['quality only','needs only']:
                z=c.loc[c.conditions.isin(['both conditions',other])].assign(comparison_score=lambda f:np.where(f.conditions.eq('both conditions'),1.,-1.))
                combination_contrasts.append(dict(population=pop,quality_metric=metric,comparison='both conditions minus '+other,**evaluate(z,'comparison_score','net_change')))
            for label,z in c.groupby('conditions'):
                z=z.assign(always=1.);v=evaluate(z,'always','net_change');combinations.append(dict(population=pop,quality_metric=metric,conditions=label,n=len(z),events=z.group_id.nunique(),mean_net=z.net_change.mean(),median_net=z.net_change.median(),mean_pre_net=z.pre_net_rating.mean(),mean_pre_net_percentile=z.pre_net_percentile.mean(),improved_rate=z.net_change.gt(eps).mean(),mean_net_lo=v.get('mean_favorable_lo',np.nan),mean_net_hi=v.get('mean_favorable_hi',np.nan)))
            for criterion in ['quality_strict_positive','quality_nonnegative','needs_positive','quality_nonnegative_and_needs_positive']:
                d=c.assign(favorable=(c[metric]>eps) if criterion=='quality_strict_positive' else c.quality_nonnegative if criterion=='quality_nonnegative' else c.needs_positive if criterion=='needs_positive' else c.quality_nonnegative&c.needs_positive)
                for both in [True,False]:
                    events=d.groupby('group_id').filter(lambda z:len(z)==2 and bool(z.favorable.all())==both)
                    ev=events.groupby('group_id').net_change.agg(lambda x:bool((x>eps).all()))
                    if len(ev)>=3:
                        rng=np.random.default_rng(seed);draw=rng.choice(ev.astype(float),size=(replicates,len(ev)),replace=True).mean(axis=1);lo,hi=interval(draw)
                    else:lo=hi=np.nan
                    bilateral.append(dict(population=pop,quality_metric=metric,criterion=criterion,both_assessed_favorable=both,events=len(ev),both_actually_improved=int(ev.sum()),observed_both_improved_rate=ev.mean() if len(ev) else np.nan,rate_lo=lo,rate_hi=hi))
    nonlinear=[]
    nonlinear_specs={'lineup_three_point_pct':('FG3_PCT','three_accuracy_change'),'lineup_ts':('TS','ts_change'),'THREE_PAR_rank1':('THREE_PAR','three_volume_change'),'THREE_PAR_rank2':('THREE_PAR','three_volume_change'),'shooting_volume_sd':('fg3a36','three_volume_change'),'scoring_hhi':('pts36','net_change'),'assist_hhi':('ast36','assist_change')}
    nonlinear_frames=[]
    for feature,(stat,outcome) in nonlinear_specs.items():
        c=simulations['changes'].loc[lambda f:f.feature.eq(feature),['group_id','team_id','identified_change_contribution','change_coverage']].rename(columns={'identified_change_contribution':'composition_change'})
        z=base.merge(c,on=['group_id','team_id']).merge(simulations['skills'].loc[lambda f:f.metric.eq(stat),['group_id','team_id','player_difference']],on=['group_id','team_id'])
        aggregate='mean_'+stat
        c=simulations['changes'].loc[lambda f:f.feature.eq(aggregate),['group_id','team_id','identified_change_contribution']].rename(columns={'identified_change_contribution':'aggregate_change'})
        z=z.merge(c,on=['group_id','team_id'],how='left',validate='one_to_one');z=z.loc[z.change_coverage.ge(.9-eps)].copy();z['feature']=feature;nonlinear_frames.append(z)
        for pop,g0 in populations.items():
            keys=pd.MultiIndex.from_frame(g0[['group_id','team_id']]);g=z.loc[pd.MultiIndex.from_frame(z[['group_id','team_id']]).isin(keys)]
            for target in list(dict.fromkeys([outcome,'net_change'])):
                for comparator in ['player_difference','aggregate_change']:nonlinear.append(dict(population=pop,feature=feature,outcome=target,comparator=comparator,**{k:v for k,v in paired(g,comparator,'composition_change',target).items() if not k.startswith('accuracy') and k!='paired_directional_n'}))
    # Pre-performance / change coupling and season, influence, exposure/coverage sensitivities.
    rtm=[];seasonal=[];sensitivities=[];influence=[]
    for pop,g0 in populations.items():
        rtm.append(dict(population=pop,comparison='pre NetRtg vs change',**evaluate(g0,'pre_net_rating','net_change')))
    sensitivity_masks={'all46':np.ones(len(aligned),bool),'omit_exposed_2026':aligned.season.ne(2026),'exposed_2026_only':aligned.season.eq(2026),'positive_outgoing_exposure':aligned.informative,'bilateral_informative':aligned.bilateral_informative,'court_share_at_least_10pct':aligned.court_time_share.ge(.10),'incoming_no_fallback_and_at_least200min':~aligned.incoming_fallback&~aligned.incoming_under200_minutes,'no_nearby_other_trades':aligned.nearby_other_trade_events.eq(0),'no_other_recorded_movements':aligned.nearby_other_movement_records.eq(0)}
    for label,mask in sensitivity_masks.items():
        g=aligned.loc[mask]
        for method in ['RAPM','BPM','individual_alignment','rotation_alignment']:sensitivities.append(dict(sensitivity=label,method=method,**evaluate(g,method,'net_change')))
    for feature,z in zip(nonlinear_specs,nonlinear_frames):
        g=z.loc[z.change_coverage.ge(1-eps)]
        y=nonlinear_specs[feature][1];sensitivities.append(dict(sensitivity='fully identified nonlinear '+feature,method=feature,**{k:v for k,v in evaluate(g,'composition_change',y).items() if k in ['n','events','pearson','spearman','pearson_lo','pearson_hi','spearman_lo','spearman_hi']}))
    for season,g in aligned.groupby('season'):
        for method in ['RAPM','BPM','individual_alignment','rotation_alignment']:seasonal.append(dict(season=season,method=method,**evaluate(g,method,'net_change',False)))
    for method in ['RAPM','BPM','individual_alignment','rotation_alignment']:
        reference=evaluate(aligned,method,'net_change',False)
        for gid in aligned.group_id.unique():
            v=evaluate(aligned.loc[aligned.group_id.ne(gid)],method,'net_change',False)
            influence.append(dict(method=method,omitted_event=gid,n=v.get('n'),spearman=v.get('spearman'),spearman_shift=v.get('spearman',np.nan)-reference.get('spearman',np.nan),accuracy=v.get('accuracy'),mean_favorable=v.get('mean_favorable')))
    missing=[]
    for attribute,g in attributes.groupby('attribute'):missing.append(dict(attribute=attribute,rows=len(g),undefined_individual=int(g.individual_score.isna().sum()),undefined_rotation=int(g.rotation_score.isna().sum()),partial_rotation=int(g.unknown_change_share.gt(eps).sum())))
    flag_summary=[]
    for c in ['nearby_other_trade_events','nearby_other_movement_records','same_day_appearances','incoming_fallback','incoming_under200_minutes','nonplayer_consideration']:
        flag_summary.append(dict(flag=c,team_sides=int(base[c].gt(0).sum()),events=base.loc[base[c].gt(0),'group_id'].nunique()))
    assert set(base.group_id)==set(simulations['sides'].group_id) and len(base)==92
    # Sign invariance of positively weighted arithmetic attributes is algebra, not chemistry.
    for attribute in ['shooting_volume','playmaking','ball_security','offensive_rebounding','defensive_rebounding']:
        g=attributes.loc[attributes.attribute.eq(attribute)&attributes.informative]
        np.testing.assert_array_equal(g.individual_direction,g.rotation_direction)
    return dict(base=base,outcomes=outcomes,outcome_summary=pd.DataFrame(summary),bilateral_outcomes=bilateral_outcomes,h1=pd.DataFrame(h1),quality_pairs=pd.DataFrame(quality_pairs),benchmarks=pd.DataFrame(benchmarks),attributes=attributes,h2=pd.DataFrame(h2),h2_groups=pd.DataFrame(h2groups),h2_weakness_contrasts=pd.DataFrame(h2contrasts),rotation=pd.DataFrame(rotation),alignment=aligned,overall=pd.DataFrame(overall),quality_needs_comparisons=pd.DataFrame(comparisons),alignment_pairs=pd.DataFrame(alignment_pairs),quality_needs_groups=pd.DataFrame(combinations),combination_contrasts=pd.DataFrame(combination_contrasts),disagreement=pd.DataFrame(disagreement),bilateral=pd.DataFrame(bilateral),nonlinear=pd.DataFrame(nonlinear),nonlinear_frames=dict(zip(nonlinear_specs,nonlinear_frames)),regression_to_mean=pd.DataFrame(rtm),sensitivities=pd.DataFrame(sensitivities),seasonal=pd.DataFrame(seasonal),influence=pd.DataFrame(influence),missingness=pd.DataFrame(missing),flags=pd.DataFrame(flag_summary),protocol=dict(seed=seed,bootstrap_replicates=replicates,tolerance=eps,example_ids=list(simulations['example_ids']),interpretation='Historical association; no fitted coefficients, causal claims or prospective validation'))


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


def expanded_validation_feasibility(prepared,original,original_skill_audit,original_personnel):
    """the earlier analysis: eligibility, predate assessments and prior exposure ONLY.

    New post windows are selected from date/ID columns. No post performance
    statistic or outcome association is constructed here.
    """
    root=prepared['ROOT'];pg,t=load_logs(root);reg=registry(root,(pg,t));events=reg['events'];legs=reg['rows'];eps=1e-10
    original_ids=set(original['sides'].group_id);assert len(original_ids)==46
    # Reconstruct the unchanged original  assessment independently of
    # expanded eligibility; no original outcomes enter the reference calculation.
    ref_pairs=original['sides'][['group_id','team_id','trade_date','season','incoming_id','outgoing_id']].copy()
    ref_profiles=original_skill_audit['profiles'].query("primary and rule=='C' and threshold==100").copy()
    refidx=ref_profiles.set_index(['group_id','team_id','player_id'])
    ref_pairs['incoming_bpm']=[refidx.loc[(r.group_id,r.team_id,r.incoming_id),'BPM'] for r in ref_pairs.itertuples()]
    ref_pairs['outgoing_bpm']=[refidx.loc[(r.group_id,r.team_id,r.outgoing_id),'BPM'] for r in ref_pairs.itertuples()]
    reference,categories_reference=frozen_individual_rule(ref_pairs,ref_profiles,original_personnel['rankings'])
    # Data-only copy of the retained  vectorized alignment calculation.
    old_rows=[]
    for attribute,(stat,_,metric,_,direction) in FROZEN_NEEDS_SPEC.items():
        a=[]
        for r in ref_pairs.itertuples():
            inc=refidx.loc[(r.group_id,r.team_id,r.incoming_id),stat];out=refidx.loc[(r.group_id,r.team_id,r.outgoing_id),stat]
            a.append(dict(group_id=r.group_id,team_id=r.team_id,individual_score=direction*(inc-out)))
        a=pd.DataFrame(a).merge(original_personnel['team'].loc[lambda f:f.metric.eq(metric),['group_id','team_id','percentile']],on=['group_id','team_id'],validate='one_to_one')
        a['weakness']=a.percentile<50;a['individual_direction']=np.where(a.individual_score.abs()<=eps,0,np.sign(a.individual_score));old_rows.append(a)
    old=pd.concat(old_rows)
    old=old.loc[old.weakness&np.isfinite(old.individual_direction)].groupby(['group_id','team_id']).individual_direction.mean()
    np.testing.assert_allclose(reference.set_index(['group_id','team_id']).needs_alignment.sort_index(),old.sort_index(),atol=eps)
    original_favorable=set(reference.loc[reference.favorable,['group_id','team_id']].itertuples(index=False,name=None))
    assert len(original_favorable)==24 and len({x[0] for x in original_favorable})==23
    # Same validated NBA-ID/BRef mapping, same immediate prior season and >=50 minutes.
    annual=dict(prepared['profiles']);bpm={}
    for year in range(2010,2026):
        path=root/f'.nba_preprocessing_cache/sources/player_profiles/player_master_{year}.rds'
        if year not in annual and path.exists():
            p=read_rds(path);annual[year]=p.loc[p.season_type.eq('Regular Season')&p.per_mode.eq('Totals')].set_index('player_id')
        bp=root/f'.nba_preprocessing_cache/sources/bref_advanced/bref_advanced_{year}.rds'
        if bp.exists():bpm[year]=mapped_completed_bpm(prepared,year)
    for year,a in prepared['bpm_annual'].items():
        common=a.index.intersection(bpm[year].index)
        np.testing.assert_allclose(pd.to_numeric(bpm[year].loc[common,'BPM']),a.loc[common,'BPM'],atol=eps)
    all_player_games=pd.read_csv(root/'data collection/datasets/nba_player_games_2010_2026.csv',dtype={'game_id':str})
    all_player_games.game_date=pd.to_datetime(all_player_games.game_date)
    date_only=t[['team_id','season','game_id','game_date']].copy()
    stage_rows=[];candidate_sides=[];profile_rows=[];exclusions=[];window_records=[];optional=[]
    candidates=events.loc[events.one_for_one&events.in_season].copy()
    old_info={};last_dates=t.groupby('season').game_date.max()
    complete_ids=set();legacy_bpm_ids=set()
    for e in candidates.itertuples():
        year=int(e.season);package=legs.loc[legs.group_id.eq(e.group_id)&legs.validation_status.eq('valid')]
        staged=[];window_ok=True
        for tid in e.teams:
            dates=date_only.loc[date_only.team_id.eq(tid)&date_only.season.eq(year)].sort_values(['game_date','game_id'])
            pre=dates.loc[dates.game_date<e.date].tail(20);post=dates.loc[dates.game_date>e.date].head(20)
            if len(pre)!=20 or len(post)!=20:window_ok=False
            incoming=int(package.loc[package.destination.eq(tid),'player_id'].iloc[0]);outgoing=int(package.loc[package.origin.eq(tid),'player_id'].iloc[0])
            staged.append((tid,incoming,outgoing,pre,post))
        if not window_ok:
            exclusions.append(dict(group_id=e.group_id,stage='complete 20/20 windows',reason='at least one participant lacks complete strict same-season date windows'));continue
        complete_ids.add(e.group_id)
        for tid,incoming,outgoing,pre,post in staged:
            assert pre.game_date.max()<e.date<post.game_date.min()
            window_records.append(dict(group_id=e.group_id,team_id=tid,season=year,trade_date=e.date,pre_game_ids=tuple(pre.game_id),post_game_ids=tuple(post.game_id),pre_start=pre.game_date.min(),pre_end=pre.game_date.max(),post_start=post.game_date.min(),post_end=post.game_date.max(),pre_n=20,post_n=20))
        players=set(package.player_id.astype(int))
        legacy=all(any(pid in f.index and np.isfinite(pd.to_numeric(f.loc[pid,'BPM'],errors='coerce')) for y,f in bpm.items() if y<year) for pid in players)
        if legacy:legacy_bpm_ids.add(e.group_id)
        prior=annual.get(year-1,pd.DataFrame());prior_bpm=bpm.get(year-1,pd.DataFrame())
        missing=[]
        for pid in players:
            if pid not in prior.index or prior.loc[pid,'min']<50:missing.append(str(pid)+': absent prior profile / below 50 prior minutes')
            if pid not in prior_bpm.index or not np.isfinite(pd.to_numeric(prior_bpm.loc[pid,'BPM'],errors='coerce')):missing.append(str(pid)+': unavailable immediate prior BRef BPM')
        if missing:
            exclusions.append(dict(group_id=e.group_id,stage='prior BPM and exposure',reason='; '.join(missing)));continue
        assert last_dates.loc[year-1]<e.date
        if year-1 not in old_info:
            try:old_info[year-1]=player_information(prepared,year-1)
            except (FileNotFoundError,KeyError):old_info[year-1]=pd.DataFrame()
        oi=old_info[year-1]
        rapm_cols=['RAPM','O_RAPM','D_RAPM']
        rapm_ok=all(pid in oi.index and np.isfinite(oi.loc[pid,rapm_cols].to_numpy(dtype=float)).all() for pid in players)
        joint_ok=all(pid in oi.index and bool(oi.loc[pid,'skill_covered']) for pid in players)
        source_ok=year in prepared['game_checks'];rotation_ok=source_ok
        for tid,incoming,outgoing,pre,post in staged:
            if source_ok:
                checks=prepared['game_checks'][year].groupby('game_id').valid_side.agg(['all','count']);good=set(checks.index[checks['all']&checks['count'].eq(2)])
                valid_games=len(set(pre.game_id)&good);rotation_ok=rotation_ok and valid_games==20
            else:valid_games=0
            optional.append(dict(group_id=e.group_id,team_id=tid,lineup_source=source_ok,validated_pre_games=valid_games,validated_pre_rotation=valid_games==20,original_paper_cohort=year in prepared['period']))
            for pid in [incoming,outgoing]:
                current=all_player_games.loc[all_player_games.player_id.eq(pid)&all_player_games.season.eq(year)&all_player_games.game_date.lt(e.date)&all_player_games.minutes.gt(0)]
                assert current.empty or current.game_date.max()<e.date
                cm=current.minutes.sum();priorrow=prior.loc[pid];pm=priorrow['min']
                enough=cm>=100 and cm>0;values=box_skill_rates(current) if enough else annual_box_skill_rates(priorrow)
                # Prior >=50 has already been checked for the frozen BPM gate.
                profile_rows.append(dict(group_id=e.group_id,team_id=tid,player_id=pid,source='current' if enough else 'prior',source_season=year if enough else year-1,source_minutes=cm if enough else pm,current_games=len(current),current_minutes=cm,current_last_date=current.game_date.max(),prior_minutes=pm,prior_bpm_season=year-1,prior_season_end=last_dates.loc[year-1],BPM=pd.to_numeric(prior_bpm.loc[pid,'BPM']),**values))
            candidate_sides.append(dict(group_id=e.group_id,team_id=tid,trade_date=e.date,season=year,incoming_id=incoming,outgoing_id=outgoing,incoming_bpm=float(prior_bpm.loc[incoming,'BPM']),outgoing_bpm=float(prior_bpm.loc[outgoing,'BPM']),nonplayer_consideration=e.nonplayer_consideration,original=e.group_id in original_ids))
        stage_rows.append(dict(group_id=e.group_id,lineup_source_both=source_ok,validated_rotations_both=rotation_ok,rapm_pair_available=rapm_ok,old_joint_features=joint_ok))
    pairs=pd.DataFrame(candidate_sides);profiles=pd.DataFrame(profile_rows);gates=pd.DataFrame(stage_rows)
    assert not profiles.duplicated(['group_id','team_id','player_id']).any()
    league,rankings,benchmarks,bench_windows,_=team_performance_benchmarks(pairs,t)
    assessments,categories=frozen_individual_rule(pairs,profiles,rankings)
    assessments=assessments.merge(pairs[['group_id','team_id','nonplayer_consideration','original']],on=['group_id','team_id'],validate='one_to_one')
    # Partial category missingness causes exclusions/abstentions under the frozen
    # rule, never a new joint all-metrics gate. Both sides remain represented.
    sufficient=set()
    for gid,g in profiles.groupby('group_id'):
        used=[v[0] for v in FROZEN_NEEDS_SPEC.values()]
        if np.isfinite(g[used]).any(axis=1).all():sufficient.add(gid)
    valid_bench=set(assessments.group_id)
    final_ids=set(pairs.group_id)&sufficient&valid_bench
    assessments=assessments.loc[assessments.group_id.isin(final_ids)].copy()
    pairs=pairs.loc[pairs.group_id.isin(final_ids)].copy();profiles=profiles.loc[profiles.group_id.isin(final_ids)].copy();categories=categories.loc[categories.group_id.isin(final_ids)].copy()
    original_check=assessments.loc[assessments.original].set_index(['group_id','team_id']).sort_index()
    ref=reference.set_index(['group_id','team_id']).sort_index()
    assert set(assessments.loc[assessments.original,'group_id'])==original_ids
    np.testing.assert_allclose(original_check[['bpm_difference','needs_alignment']],ref[['bpm_difference','needs_alignment']],atol=eps)
    actual_original_keys=set(assessments.loc[assessments.original&assessments.favorable,['group_id','team_id']].itertuples(index=False,name=None))
    assert actual_original_keys==original_favorable
    # Also confirm every used raw original skill value against the retained
    # original pipeline, not merely the final recommendation count.
    orig_profiles=profiles.loc[profiles.group_id.isin(original_ids)].set_index(['group_id','team_id','player_id']).sort_index()
    columns=list(dict.fromkeys([v[0] for v in FROZEN_NEEDS_SPEC.values()]))
    np.testing.assert_allclose(orig_profiles[columns],refidx.reindex(orig_profiles.index)[columns],atol=eps,equal_nan=True)
    new_ids=final_ids-original_ids
    recovery=gates.loc[gates.group_id.isin(new_ids)].copy()
    for label,col in [('removed_lineup_source_gate','lineup_source_both'),('removed_rotation_gate','validated_rotations_both'),('removed_RAPM_gate','rapm_pair_available'),('removed_joint_feature_gate','old_joint_features')]:recovery[label]=~recovery[col]
    old_pass=gates.loc[gates.lineup_source_both&gates.validated_rotations_both&gates.old_joint_features,'group_id']
    assert set(old_pass)==original_ids
    stages=[('Registry verified one-for-one',int(events.one_for_one.sum())),('In-season one-for-one',len(candidates)),('Complete strict 20/20 date windows',len(complete_ids)),('Immediate prior BPM + >=50 prior minutes',gates.group_id.nunique()),('Sufficient individual skill information',len(sufficient)),('Valid date-specific needs benchmarks',len(valid_bench&sufficient)),('Final frozen-rule eligible events',len(final_ids))]
    funnel=pd.DataFrame([dict(stage=k,trade_events=v,team_sides=2*v) for k,v in stages])
    # Prior exposure is established by replaying OLD eligibility only, never
    # recomputing or displaying the newly admitted events' outcome values.
    report=(root/'trade_net_rating_impact/README.md').read_text(encoding='utf-8')
    old_count_line=next(line for line in report.splitlines() if line.startswith('| One-for-one swaps | In-season |'))
    cells=[x.strip() for x in old_count_line.split('|')];assert int(cells[3])==len(complete_ids)==56 and int(cells[4])==112
    assert len(legacy_bpm_ids)==54
    source=(root/'trade_net_rating_impact/observed_net_rating_changes.R').read_text(encoding='utf-8')
    assert 'g$game_date>e$date' in source and "events <- audit$events[audit$events$complete" in source
    exposure=[]
    for gid in sorted(final_ids):
        original_flag=gid in original_ids
        exposure.append(dict(group_id=gid,classification='Original historical outcome validation development/exploratory' if original_flag else 'Additional observation with previously examined outcomes',outcome_validation_results=original_flag,earlier_net_rating_windows=gid in complete_ids,direct_BPM_comparison=gid in legacy_bpm_ids,earlier_player_transition_membership='not individually established',earlier_roster_team_model_membership='not individually established',independence='not an independent test',evidence='Retained executed trade-window analysis report covers all 56 eligible in-season swaps; identical date/route/window membership replayed on unchanged sources. historical BPM comparison covers the 54 with any available completed BPM.'))
    exposure=pd.DataFrame(exposure)
    # Opportunities: counts of dates/identities only, no scoring or outcomes.
    season_counts=assessments.groupby('season').agg(events=('group_id','nunique'),team_sides=('team_id','size'),favorable_sides=('favorable','sum')).reset_index()
    season_counts['original_events']=season_counts.season.map(pairs.loc[pairs.original].groupby('season').group_id.nunique()).fillna(0).astype(int)
    offseason=events.loc[events.one_for_one&~events.in_season];off_rows=[]
    for e in offseason.itertuples():
        year=int(e.season);complete=True
        for tid in e.teams:
            pre=date_only.loc[date_only.team_id.eq(tid)&date_only.season.eq(year)&date_only.game_date.lt(e.date)]
            after=date_only.loc[date_only.team_id.eq(tid)&date_only.season.eq(year+1)&date_only.game_date.gt(e.date)]
            complete=complete and len(pre)>=20 and len(after)>=20
        off_rows.append(dict(group_id=e.group_id,complete_crossseason_windows=complete))
    offseason_audit=pd.DataFrame(off_rows)
    positive=all_player_games.loc[all_player_games.minutes.gt(0),['player_id','team_id','season','game_id','game_date']].sort_values(['player_id','game_date','game_id'])
    positive['previous_team']=positive.groupby('player_id').team_id.shift();positive['previous_season']=positive.groupby('player_id').season.shift();positive['previous_date']=positive.groupby('player_id').game_date.shift()
    transitions=positive.loc[positive.previous_team.notna()&positive.team_id.ne(positive.previous_team)].copy()
    transitions['same_season']=transitions.season.eq(transitions.previous_season)
    earlier=transitions.loc[transitions.season.le(2015)].copy()
    signing_rows=reg['movements'].loc[reg['movements'].Transaction_Type.eq('Signing')].copy();signing_candidates=[]
    histories={pid:g for pid,g in positive.groupby('player_id')}
    season_range=t.groupby('season').game_date.agg(['min','max'])
    for m in signing_rows.itertuples():
        if not np.isfinite(m.PLAYER_ID) or not np.isfinite(m.TEAM_ID) or m.PLAYER_ID not in histories:continue
        h=histories[m.PLAYER_ID];past=h.loc[h.game_date.lt(m.date)]
        if past.empty or int(past.iloc[-1].team_id)==int(m.TEAM_ID):continue
        prior_team=int(past.iloc[-1].team_id)
        years=season_range.index[(season_range['min']<=m.date)&(season_range['max']>=m.date)]
        complete=False
        if len(years)==1:
            d=date_only.loc[date_only.team_id.eq(m.TEAM_ID)&date_only.season.eq(years[0])]
            complete=int(d.game_date.lt(m.date).sum())>=20 and int(d.game_date.gt(m.date).sum())>=20
        signing_candidates.append(dict(player_id=int(m.PLAYER_ID),date=m.date,destination=int(m.TEAM_ID),last_observed_team=prior_team,last_observed_date=past.iloc[-1].game_date,complete_destination_20_20=complete))
    signings=pd.DataFrame(signing_candidates).drop_duplicates(['player_id','date','destination'])
    source_coverage=t.groupby('season').agg(team_rows=('team_id','size'),teams=('team_id','nunique'),games=('game_id','nunique'),first=('game_date','min'),last=('game_date','max')).reset_index()
    source_coverage['registry_inseason_one_for_one']=source_coverage.season.map(candidates.groupby('season').group_id.nunique()).fillna(0).astype(int)
    source_coverage['prior_BPM_cache_exists']=source_coverage.season.map(lambda y:(root/f'.nba_preprocessing_cache/sources/bref_advanced/bref_advanced_{y-1}.rds').exists())
    assert not any(c in assessments for c in ['net_change','post_net_rating','observed_change'])
    assert assessments.groupby('group_id').size().eq(2).all()
    return dict(funnel=funnel,pairs=pairs,profiles=profiles,assessments=assessments,categories=categories,benchmarks=benchmarks,benchmark_windows=bench_windows,windows=pd.DataFrame(window_records),exclusions=pd.DataFrame(exclusions),original_reference=reference,original_favorable_keys=sorted(original_favorable),new_events=sorted(new_ids),recovery=recovery,optional_lineup=pd.DataFrame(optional).loc[lambda f:f.group_id.isin(final_ids)],exposure=exposure,season_counts=season_counts,source_coverage=source_coverage,offseason=offseason_audit,earlier_appearance_changes=earlier,signing_candidates=signings,opportunities=dict(raw_signing_records=len(signing_rows),appearance_supported_new_team_signings=len(signings),signing_candidates_complete_windows=int(signings.complete_destination_20_20.sum()) if len(signings) else 0,verified_offseason_swaps=len(offseason),offseason_complete_crossseason=int(offseason_audit.complete_crossseason_windows.sum()),earlier_inseason_appearance_changes=int(earlier.same_season.sum()),earlier_season_boundary_appearance_changes=int((~earlier.same_season).sum()),earlier_seasons_with_prior_BPM=source_coverage.loc[source_coverage.season.le(2015)&source_coverage.prior_BPM_cache_exists,'season'].tolist(),raw_trade_source_rows=len(reg['rows']),movement_trade_rows=int(reg['movements'].Transaction_Type.eq('Trade').sum()),movement_date_end=str(reg['movements'].date.max().date())),limits='No new outcome values/associations; exposure unknown for individual older player/roster-model memberships, but prior net-rating/BPM outcome analysis membership confirmed. Appearance changes/signings are NOT verified swaps or independent validation.')


def transaction_identity(date, player_a, team_a, player_b, team_b):
    """Orientation-invariant native-ID/directional transaction identity."""
    legs=sorted([(int(player_a),int(team_a),int(team_b)),(int(player_b),int(team_b),int(team_a))])
    route='|'.join(f'{p}:{origin}>{destination}' for p,origin,destination in legs)
    return pd.Timestamp(date).strftime('%Y-%m-%d')+'|'+route,route


def transaction_name_maps(root=None):
    """Resolve candidate names against cached NBA profiles; never fuzzy-match IDs."""
    import unicodedata
    root=root_path(root)
    def normalize(s):
        return re.sub('[^a-z0-9]','',unicodedata.normalize('NFKD',str(s)).encode('ascii','ignore').decode().lower())
    aliases={'camjohnson':'cameronjohnson','marcusmorris':'marcusmorrissr','kevinknox':'kevinknoxii',
             'lucrichardmbahamoute':'lucmbahamoute','louisamundson':'louamundson','reggiebullock':'reggiebullockjr'}
    names={}
    for path in sorted((root/'.nba_preprocessing_cache/sources/player_profiles').glob('player_master_*.rds')):
        f=read_rds(path)
        for pid,name in f[['player_id','player_name']].drop_duplicates().itertuples(index=False,name=None):
            names.setdefault(normalize(name),set()).add(int(pid))
    def resolve(name):
        key=normalize(name);ids=names.get(aliases.get(key,key),set())
        if len(ids)!=1:raise ValueError(f'Unresolved or ambiguous native NBA identity: {name}: {ids}')
        return next(iter(ids))
    # Historical aliases retain the native franchise identifiers used in game logs.
    teams=dict(ATL=1610612737,BOS=1610612738,CLE=1610612739,NOH=1610612740,NOP=1610612740,
               CHI=1610612741,DAL=1610612742,DEN=1610612743,GSW=1610612744,HOU=1610612745,
               LAC=1610612746,LAL=1610612747,MIA=1610612748,MIL=1610612749,MIN=1610612750,
               NJN=1610612751,BKN=1610612751,BRK=1610612751,NYK=1610612752,ORL=1610612753,
               IND=1610612754,PHI=1610612755,PHX=1610612756,POR=1610612757,SAC=1610612758,
               SAS=1610612759,OKC=1610612760,TOR=1610612761,UTA=1610612762,MEM=1610612763,
               WAS=1610612764,DET=1610612765,CHA=1610612766,CHO=1610612766)
    return resolve,teams


def reconcile_transaction_candidates(root=None):
    """Reconcile the untouched discovery CSV, without interpreting it as verified."""
    root=root_path(root);reg=registry(root);resolve,teams=transaction_name_maps(root)
    candidate=pd.read_csv(root/'data collection/nba_one_for_one_trades_2010_2026_curated (1).csv',keep_default_na=False)
    existing=[]
    for e in reg['events'].loc[lambda f:f.one_for_one].itertuples():
        g=reg['rows'].loc[lambda f:f.group_id.eq(e.group_id)&f.validation_status.eq('valid')]
        x,y=g.iloc[0],g.iloc[1]
        key,route=transaction_identity(e.date,x.player_id,x.origin,y.player_id,y.origin)
        existing.append(dict(group_id=e.group_id,canonical_key=key,route_key=route,date=e.date))
    existing=pd.DataFrame(existing);assert len(existing)==116 and not existing.canonical_key.duplicated().any()
    rows=[]
    for i,r in candidate.iterrows():
        pa,pb=resolve(r.player_a_to_team_b),resolve(r.player_b_to_team_a);ta,tb=teams[r.team_a],teams[r.team_b]
        key,route=transaction_identity(r.trade_date,pa,ta,pb,tb)
        exact=existing.loc[existing.canonical_key.eq(key)];same=existing.loc[existing.route_key.eq(route)]
        matched=exact if len(exact) else same
        assert len(matched)<=1
        rows.append(dict(candidate_row=i,**r.to_dict(),player_a_id=pa,player_b_id=pb,team_a_id=ta,team_b_id=tb,
                         canonical_key=key,route_key=route,existing_group_id=matched.group_id.iloc[0] if len(matched) else '',
                         existing_date=matched.date.iloc[0] if len(matched) else pd.NaT,
                         status='existing verified exact' if len(exact) else 'existing verified date discrepancy' if len(same) else 'requires external verification'))
    result=pd.DataFrame(rows);result['duplicate_candidate']=result.canonical_key.duplicated(keep='first')
    return dict(candidates=result,existing=existing,registry=reg)


def assess_additional_verified_trades(prepared,additional,eligibility_audit_results):
    """Frozen the earlier analysis eligibility on sourced additions; new post data are dates/IDs ONLY."""
    root=prepared['ROOT'];pg,logs=load_logs(root)
    # Read only fields used by the original current-season skill-rate helper.
    use=['player_id','season','game_date','minutes','pts','fga','fgm','fg3m','fg3a','fta','ftm','ast','tov','oreb','dreb','stl','blk']
    current=pd.read_csv(root/'data collection/datasets/nba_player_games_2010_2026.csv',usecols=use)
    current.game_date=pd.to_datetime(current.game_date)
    dates=logs[['team_id','season','game_id','game_date']].copy();ranges=dates.groupby('season').game_date.agg(['min','max'])
    original=registry(root,(pg,logs));old=original['events'].loc[lambda f:f.one_for_one]
    assert len(old)==116
    oldkeys=set()
    for e in old.itertuples():
        v=original['rows'].loc[lambda f:f.group_id.eq(e.group_id)&f.validation_status.eq('valid')]
        oldkeys.add(transaction_identity(e.date,v.player_id.iloc[0],v.origin.iloc[0],v.player_id.iloc[1],v.origin.iloc[1])[0])
    assert not additional.canonical_key.duplicated().any() and not (set(additional.canonical_key)&oldkeys)
    assert not additional.group_id.isin(old.group_id).any()
    annual={};bpm={};event_rows=[];sides=[];profiles=[];windows=[];excluded=[];optional=[];complete=set();bpm_pass=set();skills_pass=set()
    for e in additional.itertuples():
        date=pd.Timestamp(e.trade_date);past=ranges.loc[ranges['min']<=date]
        year=int(past.index[-1]) if len(past) else None;inside=year is not None and date<=ranges.loc[year,'max']
        event_rows.append(dict(group_id=e.group_id,trade_date=date,season=year,in_season=inside,canonical_key=e.canonical_key,candidate_row=e.candidate_row,nonplayer_consideration=e.nonplayer_consideration))
        if not inside:
            excluded.append(dict(group_id=e.group_id,stage='in-season',reason='offseason/outside regular season; no offseason assessment'));continue
        staged=[]
        for tid,inc,out in [(e.team_a_id,e.player_b_id,e.player_a_id),(e.team_b_id,e.player_a_id,e.player_b_id)]:
            g=dates.loc[dates.team_id.eq(tid)&dates.season.eq(year)].sort_values(['game_date','game_id'])
            pre=g.loc[g.game_date.lt(date)].tail(20);post=g.loc[g.game_date.gt(date)].head(20)
            staged.append((int(tid),int(inc),int(out),pre,post))
        if any(len(pre)!=20 or len(post)!=20 for _,_,_,pre,post in staged):
            counts='; '.join(f'{tid}: {len(pre)} pre / {len(post)} post' for tid,_,_,pre,post in staged)
            excluded.append(dict(group_id=e.group_id,stage='complete 20/20 windows',reason=counts));continue
        complete.add(e.group_id)
        for tid,inc,out,pre,post in staged:
            assert pre.game_date.max()<date<post.game_date.min()
            assert not pre.game_id.duplicated().any() and not post.game_id.duplicated().any()
            windows.append(dict(group_id=e.group_id,team_id=tid,season=year,trade_date=date,pre_game_ids=tuple(pre.game_id),post_game_ids=tuple(post.game_id),pre_end=pre.game_date.max(),post_start=post.game_date.min()))
        prior_year=year-1
        if prior_year not in annual:
            path=root/f'.nba_preprocessing_cache/sources/player_profiles/player_master_{prior_year}.rds'
            f=read_rds(path) if path.exists() else pd.DataFrame()
            annual[prior_year]=f.loc[f.season_type.eq('Regular Season')&f.per_mode.eq('Totals')].set_index('player_id') if len(f) else f
            path=root/f'.nba_preprocessing_cache/sources/bref_advanced/bref_advanced_{prior_year}.rds'
            bpm[prior_year]=mapped_completed_bpm(prepared,prior_year) if path.exists() else pd.DataFrame()
        prior=annual[prior_year];rating=bpm[prior_year];missing=[]
        for pid in [int(e.player_a_id),int(e.player_b_id)]:
            if pid not in prior.index or not np.isfinite(prior.loc[pid,'min']) or prior.loc[pid,'min']<50:missing.append(f'{pid}: fewer than 50 immediate-prior minutes / absent prior profile')
            if pid not in rating.index or not np.isfinite(pd.to_numeric(rating.loc[pid,'BPM'],errors='coerce')):missing.append(f'{pid}: no immediate-prior BRef BPM')
        if missing:
            excluded.append(dict(group_id=e.group_id,stage='prior BPM and exposure',reason='; '.join(missing)));continue
        assert ranges.loc[prior_year,'max']<date;bpm_pass.add(e.group_id)
        staged_profiles=[];staged_sides=[]
        for tid,inc,out,pre,post in staged:
            for pid in [inc,out]:
                g=current.loc[current.player_id.eq(pid)&current.season.eq(year)&current.game_date.lt(date)&current.minutes.gt(0)]
                cm=g.minutes.sum();p=prior.loc[pid];use_current=cm>=100 and cm>0
                values=box_skill_rates(g) if use_current else annual_box_skill_rates(p)
                assert g.empty or g.game_date.max()<date
                staged_profiles.append(dict(group_id=e.group_id,team_id=tid,player_id=pid,source='current' if use_current else 'prior',source_season=year if use_current else prior_year,source_minutes=cm if use_current else p['min'],current_last_date=g.game_date.max(),prior_season_end=ranges.loc[prior_year,'max'],prior_bpm_season=prior_year,BPM=float(rating.loc[pid,'BPM']),**values))
            staged_sides.append(dict(group_id=e.group_id,team_id=tid,trade_date=date,season=year,incoming_id=inc,outgoing_id=out,incoming_bpm=float(rating.loc[inc,'BPM']),outgoing_bpm=float(rating.loc[out,'BPM']),nonplayer_consideration=bool(e.nonplayer_consideration)))
            valid=0
            if year in prepared['game_checks']:
                check=prepared['game_checks'][year].groupby('game_id').valid_side.agg(['all','count'])
                good=set(check.index[check['all']&check['count'].eq(2)]);valid=len(set(pre.game_id)&good)
            optional.append(dict(group_id=e.group_id,team_id=tid,lineup_source=year in prepared['game_checks'],validated_pre_games=valid,validated_pre_rotation=valid==20,original_paper_cohort=year in prepared['period']))
        used=list(dict.fromkeys(v[0] for v in FROZEN_NEEDS_SPEC.values()))
        if not np.isfinite(pd.DataFrame(staged_profiles)[used]).any(axis=1).all():
            excluded.append(dict(group_id=e.group_id,stage='individual skills',reason='at least one exchanged profile has no defined supported skills'));continue
        skills_pass.add(e.group_id);sides.extend(staged_sides);profiles.extend(staged_profiles)
    events=pd.DataFrame(event_rows);pairs=pd.DataFrame(sides);profile=pd.DataFrame(profiles)
    league,rankings,benchmarks,benchmark_windows,_=team_performance_benchmarks(pairs,logs)
    needed={v[2] for v in FROZEN_NEEDS_SPEC.values()};valid=set()
    for gid,g in pairs.groupby('group_id'):
        good=True
        for r in g.itertuples():
            q=rankings.loc[rankings.trade_date.eq(r.trade_date)&rankings.team_id.eq(r.team_id)&rankings.metric.isin(needed)]
            good=good and len(q)==7 and q.metric.nunique()==7 and np.isfinite(q.percentile).all()
        if good:valid.add(gid)
        else:excluded.append(dict(group_id=gid,stage='needs benchmark',reason='missing comparable date-specific seven-category team benchmark'))
    pairs=pairs.loc[pairs.group_id.isin(valid)].copy();profile=profile.loc[profile.group_id.isin(valid)].copy()
    assessment,categories=frozen_individual_rule(pairs,profile,rankings)
    assessment=assessment.merge(pairs[['group_id','team_id','nonplayer_consideration']],on=['group_id','team_id'],validate='one_to_one')
    assessment['original']=False
    assert assessment.groupby('group_id').size().eq(2).all()
    assert not profile.duplicated(['group_id','team_id','player_id']).any()
    assert profile.prior_bpm_season.eq(profile.source_season.where(profile.source.eq('prior'),profile.source_season-1)).all()
    assert not set(assessment.columns)&{'net_change','post_net_rating','observed_change','improved'}
    combined=pd.concat([eligibility_audit_results['assessments'].assign(population='eligibility expansion'),assessment.assign(population='verified sample expansion additional')],ignore_index=True)
    assert not combined.duplicated(['group_id','team_id']).any()
    original_keys=set(combined.loc[combined.group_id.isin(eligibility_audit_results['original_reference'].group_id)&combined.favorable,['group_id','team_id']].itertuples(index=False,name=None))
    assert original_keys==set(eligibility_audit_results['original_favorable_keys'])
    funnel=pd.DataFrame([dict(stage=name,additional_events=count,additional_sides=2*count) for name,count in [('Externally verified additions',len(events)),('In-season',int(events.in_season.sum())),('Complete strict date windows',len(complete)),('Prior BPM and >=50 minutes',len(bpm_pass)),('Sufficient individual skills',len(skills_pass)),('Valid needs benchmarks / final',len(valid))]])
    seasons=combined.groupby('season').agg(eligible_events=('group_id','nunique'),team_sides=('team_id','size'),favorable_sides=('favorable','sum')).reset_index()
    seasons['additional_events']=seasons.season.map(assessment.groupby('season').group_id.nunique()).fillna(0).astype(int)
    seasons['additional_favorable_sides']=seasons.season.map(assessment.groupby('season').favorable.sum()).fillna(0).astype(int)
    return dict(events=events,pairs=pairs,profiles=profile,assessments=assessment,categories=categories,combined=combined,exclusions=pd.DataFrame(excluded),windows=pd.DataFrame(windows),benchmark_windows=benchmark_windows,rankings=rankings,benchmarks=benchmarks,optional_lineup=pd.DataFrame(optional).loc[lambda f:f.group_id.isin(valid)],funnel=funnel,season_counts=seasons,verified_total=116+len(events),inseason_total=int(old.in_season.sum()+events.in_season.sum()))


TEAM_OUTCOME_SPEC={'net_change': ('net_rating', 1), 'ortg_change': ('ortg', 1), 'defense_improvement': ('drtg', -1), 'three_volume_change': ('three_point_attempt_rate', 1), 'three_accuracy_change': ('three_point_accuracy', 1), 'ts_change': ('ts', 1), 'assist_change': ('assists_per100', 1), 'turnover_improvement': ('turnovers_per100', -1), 'oreb_change': ('offensive_rebound_pct', 1), 'dreb_change': ('defensive_rebound_pct', 1)}


def historical_bootstrap_weights(frame,cluster,replicates=2000,seed=20261126):
    """Retained the earlier analysis multinomial cluster bootstrap, with both trade sides together."""
    labels=frame[cluster].astype(str);codes,unique=pd.factorize(labels,sort=True);k=len(unique)
    if k==0:return np.empty((replicates,0))
    rng=np.random.default_rng(seed+(cluster=='season'))
    draws=rng.multinomial(k,np.full(k,1/k),size=replicates)
    return draws[:,codes]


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


def offseason_assessment_inputs(prepared,verified_expansion_results):
    """Freeze offseason eligibility/predictors. Post data are restricted to game IDs/dates."""
    root=prepared['ROOT'];pg,logs=load_logs(root);events,reg=consolidated_trade_registry(prepared,(pg,logs))
    assert len(verified_expansion_results['combined'])==132 and verified_expansion_results['combined'].group_id.nunique()==66 and verified_expansion_results['combined'].favorable.sum()==37
    date_only=logs[['team_id','season','game_id','game_date']].copy();ranges=date_only.groupby('season').game_date.agg(['min','max'])
    schedules={};season_rows=[]
    for year in ranges.index:
        path=root/f'.nba_preprocessing_cache/sources/schedule/schedule_{year}.rds'
        f=read_rds(path);f.game_date=pd.to_datetime(f.game_date);schedules[int(year)]=f
        regular=f.loc[f.season_type.eq('regular-season')]
        assert regular.game_date.min()==ranges.loc[year,'min'] and regular.game_date.max()==ranges.loc[year,'max']
        playoff=f.loc[f.season_type.isin(['playoffs','play-in'])];preseason=f.loc[f.season_type.eq('preseason')]
        season_rows.append(dict(season=int(year),regular_start=ranges.loc[year,'min'],regular_end=ranges.loc[year,'max'],postseason_end=playoff.game_date.max(),preseason_start=preseason.game_date.min(),preseason_end=preseason.game_date.max()))
    boundaries=pd.DataFrame(season_rows).set_index('season');annual={};bpm={};pairs=[];profiles=[];windows=[];audit=[];excluded=[];complete_ids=set();prior_ids=set();skill_ids=set()
    for e in events.loc[~events.in_season].itertuples():
        completed=ranges.loc[ranges['max']<e.trade_date]
        assert len(completed)
        year=int(completed.index[-1]);upcoming=year+1;next_start=ranges.loc[upcoming,'min'] if upcoming in ranges.index else pd.NaT
        assert ranges.loc[year,'max']<e.trade_date and (pd.isna(next_start) or e.trade_date<next_start)
        postseason_end=boundaries.loc[year,'postseason_end']
        phase='postseason period' if pd.notna(postseason_end) and e.trade_date<=postseason_end else 'between seasons'
        during_preseason=upcoming in boundaries.index and pd.notna(boundaries.loc[upcoming,'preseason_start']) and boundaries.loc[upcoming,'preseason_start']<=e.trade_date<=boundaries.loc[upcoming,'preseason_end']
        record=dict(group_id=e.group_id,trade_date=e.trade_date,source_date=e.source_date,completed_season=year,upcoming_season=upcoming,
                    regular_end=ranges.loc[year,'max'],upcoming_regular_start=next_start,transaction_period=phase,during_upcoming_preseason=bool(during_preseason),
                    player_a=e.player_a,player_b=e.player_b,player_a_id=e.player_a_id,player_b_id=e.player_b_id,team_a_id=e.team_a_id,team_b_id=e.team_b_id,
                    nonplayer_consideration=e.nonplayer_consideration,provenance=e.provenance,date_note=e.date_note)
        staged=[]
        for tid,inc,out in [(e.team_a_id,e.player_b_id,e.player_a_id),(e.team_b_id,e.player_a_id,e.player_b_id)]:
            pre=date_only.loc[date_only.team_id.eq(tid)&date_only.season.eq(year)].sort_values(['game_date','game_id']).tail(20)
            post=date_only.loc[date_only.team_id.eq(tid)&date_only.season.eq(upcoming)].sort_values(['game_date','game_id']).head(20)
            staged.append((tid,inc,out,pre,post))
        window_ok=all(len(pre)==20 and len(post)==20 for _,_,_,pre,post in staged)
        record.update(complete_windows=window_ok,prior_BPM_exposure=False,sufficient_skills=False,valid_benchmarks=False)
        if not window_ok:
            excluded.append(dict(group_id=e.group_id,stage='complete windows',reason='; '.join(f'{tid}: completed {year} pre={len(pre)}, upcoming {upcoming} post={len(post)}' for tid,_,_,pre,post in staged)))
            audit.append(record);continue
        complete_ids.add(e.group_id)
        if year not in annual:
            pp=root/f'.nba_preprocessing_cache/sources/player_profiles/player_master_{year}.rds';bp=root/f'.nba_preprocessing_cache/sources/bref_advanced/bref_advanced_{year}.rds'
            f=read_rds(pp) if pp.exists() else pd.DataFrame()
            annual[year]=f.loc[f.season_type.eq('Regular Season')&f.per_mode.eq('Totals')].set_index('player_id') if len(f) else f
            bpm[year]=mapped_completed_bpm(prepared,year) if bp.exists() else pd.DataFrame()
        prior=annual[year];rating=bpm[year];missing=[]
        for pid in [e.player_a_id,e.player_b_id]:
            if pid not in prior.index or not np.isfinite(prior.loc[pid,'min']) or prior.loc[pid,'min']<50:missing.append(f'{pid}: absent completed-season profile / fewer than 50 minutes in {year}')
            if pid not in rating.index or not np.isfinite(pd.to_numeric(rating.loc[pid,'BPM'],errors='coerce')):missing.append(f'{pid}: no BRef BPM for completed season {year}')
        if missing:
            excluded.append(dict(group_id=e.group_id,stage='completed BPM/exposure',reason='; '.join(missing)));audit.append(record);continue
        prior_ids.add(e.group_id);record['prior_BPM_exposure']=True;temp=[]
        for tid,inc,out,pre,post in staged:
            assert pre.game_date.max()<e.trade_date<post.game_date.min()
            for pid in [inc,out]:
                row=prior.loc[pid]
                temp.append(dict(group_id=e.group_id,team_id=tid,player_id=pid,source='completed season',source_season=year,source_minutes=float(row['min']),prior_bpm_season=year,prior_season_end=ranges.loc[year,'max'],BPM=float(rating.loc[pid,'BPM']),**annual_box_skill_rates(row)))
        used=list(dict.fromkeys(v[0] for v in FROZEN_NEEDS_SPEC.values()))
        if not np.isfinite(pd.DataFrame(temp)[used]).any(axis=1).all():
            excluded.append(dict(group_id=e.group_id,stage='completed skills',reason='at least one player has no defined supported skill comparisons'));audit.append(record);continue
        skill_ids.add(e.group_id);record['sufficient_skills']=True;profiles.extend(temp)
        for tid,inc,out,pre,post in staged:
            pairs.append(dict(group_id=e.group_id,team_id=tid,trade_date=e.trade_date,season=year,incoming_id=inc,outgoing_id=out,incoming_bpm=float(rating.loc[inc,'BPM']),outgoing_bpm=float(rating.loc[out,'BPM']),nonplayer_consideration=e.nonplayer_consideration))
            windows.append(dict(group_id=e.group_id,team_id=tid,trade_date=e.trade_date,season=upcoming,information_season=year,pre_game_ids=tuple(pre.game_id),post_game_ids=tuple(post.game_id),pre_end=pre.game_date.max(),post_start=post.game_date.min()))
        audit.append(record)
    pairs=pd.DataFrame(pairs);profiles=pd.DataFrame(profiles);windows=pd.DataFrame(windows);audit=pd.DataFrame(audit)
    league,rankings,benchmarks,benchmark_windows,_=team_performance_benchmarks(pairs,logs)
    needed={v[2] for v in FROZEN_NEEDS_SPEC.values()};valid=set()
    for gid,g in pairs.groupby('group_id'):
        good=True
        for r in g.itertuples():
            q=rankings.loc[rankings.trade_date.eq(r.trade_date)&rankings.team_id.eq(r.team_id)&rankings.metric.isin(needed)]
            good=good and len(q)==7 and q.metric.nunique()==7 and np.isfinite(q.percentile).all()
        if good:valid.add(gid)
        else:excluded.append(dict(group_id=gid,stage='league needs',reason='missing final-20 league-relative category benchmarks'))
    pairs=pairs.loc[pairs.group_id.isin(valid)].copy();profiles=profiles.loc[profiles.group_id.isin(valid)].copy();windows=windows.loc[windows.group_id.isin(valid)].copy()
    assessment,categories=frozen_individual_rule(pairs,profiles,rankings)
    assessment=assessment.rename(columns={'season':'information_season'});assessment['season']=assessment.information_season+1
    assessment['population']='Offseason';assessment['original']=False
    assessment=assessment.merge(pairs[['group_id','team_id','nonplayer_consideration']],on=['group_id','team_id'],validate='one_to_one')
    audit['valid_benchmarks']=audit.group_id.isin(valid);audit['eligible']=audit.group_id.isin(valid)
    # Exposure classification is established before reading new outcome values.
    legacy=reg['events'].set_index('group_id');exposure=[]
    for e in audit.itertuples():
        old=e.group_id in legacy.index
        seen=old and bool(legacy.loc[e.group_id,'complete']) and len(legacy.loc[e.group_id,'players'])>0 and e.complete_windows
        potentially=not old and e.trade_date<reg['rows'].date.min()
        label='Previously examined' if seen else 'Potentially unexamined' if potentially else 'Unknown exposure'
        exposure.append(dict(group_id=e.group_id,exposure=label,evidence='Earlier trade-window analysis complete-package cross-season net-rating population' if seen else 'Predates old registry and dated primary populations; no earlier trade-specific evaluation identified, broad descriptive exposure possible' if potentially else 'No confirmed earlier complete-window trade evaluation; player/descriptive exposure unresolved'))
    exposure=pd.DataFrame(exposure);assessment=assessment.merge(exposure,on='group_id',validate='many_to_one')
    inseason=verified_expansion_results['combined'].copy();inseason['population']='In-season'
    original_ids=set(verified_expansion_results['combined'].loc[verified_expansion_results['combined'].original,'group_id'])
    in_exposure=verified_expansion_results['exposure'].set_index('group_id').classification.to_dict()
    def in_label(gid):
        if gid in original_ids:return 'Original historical outcome validation exploratory'
        value=in_exposure.get(gid,'Previously examined additional observation')
        return 'Potentially unexamined' if value.startswith('Potentially') else 'Unknown exposure' if value.startswith('Unknown') else 'Previously examined'
    inseason['exposure']=inseason.group_id.map(in_label)
    in_windows=verified_expansion_results['windows'].loc[lambda f:f.group_id.isin(inseason.group_id)].copy()
    # stores only additions' windows;  has the original windows.
    # The caller supplies that retained frame rather than reconstructing it from outcomes.
    funnel=pd.DataFrame([dict(stage=name,events=count,team_sides=2*count) for name,count in [('Outside-regular-season one-for-one events',78),('Both teams have complete final/first 20 date windows',len(complete_ids)),('Both players have completed-season BPM and >=50 minutes',len(prior_ids)),('Sufficient completed-season skills',len(skill_ids)),('Valid final-20 league needs / eligible',len(valid))]])
    assert len(assessment)==2*len(valid) and assessment.groupby('group_id').size().eq(2).all()
    assert profiles.source_season.eq(profiles.prior_bpm_season).all() and profiles.source_minutes.ge(50).all()
    assert benchmark_windows.end.lt(benchmark_windows.trade_date).all()
    assert not set(assessment)&{'net_change','post_net_rating','continuity','returning_share'}
    frames=[assessment,profiles,categories,windows[['group_id','team_id','pre_game_ids','post_game_ids']]]
    def digest():return hashlib.sha256(''.join(f.sort_values(['group_id','team_id']).to_json(orient='split',date_format='iso',double_precision=15) for f in frames).encode()).hexdigest()
    frozen_digest=digest()
    return dict(registry=events,raw_registry=reg,boundaries=boundaries,audit=audit,exclusions=pd.DataFrame(excluded),funnel=funnel,
                pairs=pairs,profiles=profiles,assessments=assessment,categories=categories,windows=windows,rankings=rankings,benchmarks=benchmarks,
                benchmark_windows=benchmark_windows,league=league,exposure=exposure,inseason=inseason,addition_inseason_windows=in_windows,
                frozen_digest=frozen_digest,frozen_frames=frames,freeze_rule='No newly recovered post outcome values or continuity used; only post game IDs/dates establish completeness.')


def window_dependence(frame,windows):
    """Join distinct event sides sharing identical team windows into bootstrap components."""
    lookup=windows.set_index(['group_id','team_id']);f=frame.copy();keys=[]
    for r in f.itertuples():
        w=lookup.loc[(r.group_id,r.team_id)]
        key=str(int(r.team_id))+'|'+','.join(map(str,w.pre_game_ids))+'|'+','.join(map(str,w.post_game_ids));keys.append(key)
    f['team_window_key']=keys;parent={gid:gid for gid in f.group_id.unique()}
    def find(x):
        while parent[x]!=x:parent[x]=parent[parent[x]];x=parent[x]
        return x
    for _,g in f.groupby('team_window_key'):
        ids=sorted(g.group_id.unique())
        for gid in ids[1:]:
            a,b=find(ids[0]),find(gid)
            if a!=b:parent[max(a,b)]=min(a,b)
    f['dependency_cluster']=f.group_id.map(lambda gid:find(gid))
    f['window_frequency']=f.groupby(['population','team_window_key']).team_id.transform('size')
    f['unique_window_weight']=1/f.window_frequency
    assert f.groupby('group_id').dependency_cluster.nunique().eq(1).all()
    assert f.groupby('team_window_key').dependency_cluster.nunique().eq(1).all()
    return f


def retrospective_offseason_continuity(prepared,inputs,logs,player_games):
    """Post-freeze appearance/ledger diagnostics, never recommendation predictors."""
    events=inputs['registry'];raw=inputs['raw_registry'];bounds=inputs['boundaries'];pg=player_games
    # Complete raw packages include broader trades; supplied verified additions
    # repair incomplete raw packages without double counting their group IDs.
    broad={r.group_id:dict(group_id=r.group_id,date=r.date,teams=set(r.teams)) for r in raw['events'].itertuples() if r.complete and len(r.players)>0}
    legs=[]
    for r in raw['rows'].loc[lambda f:f.validation_status.eq('valid')].itertuples():
        if r.group_id in broad:legs.append(dict(group_id=r.group_id,date=r.date,player_id=int(r.player_id),origin=int(r.origin),destination=int(r.destination)))
    for r in events.itertuples():
        broad[r.group_id]=dict(group_id=r.group_id,date=r.trade_date,teams={r.team_a_id,r.team_b_id})
    overlay=set(events.group_id)
    legs=[r for r in legs if r['group_id'] not in overlay]
    for r in events.itertuples():
        for pid,a,b in [(r.player_a_id,r.team_a_id,r.team_b_id),(r.player_b_id,r.team_b_id,r.team_a_id)]:legs.append(dict(group_id=r.group_id,date=r.trade_date,player_id=pid,origin=a,destination=b))
    legs=pd.DataFrame(legs);moves=raw['movements'];rows=[];waiver_types=sorted(set(moves.Transaction_Type.dropna().astype(str))&{'Waiving','Waived','Waive','Release','Releasing'})
    meta=inputs['audit'].set_index('group_id');window_index=inputs['windows'].set_index(['group_id','team_id'])
    for r in inputs['assessments'].itertuples():
        m=meta.loc[r.group_id];start=m.regular_end;end=m.upcoming_regular_start;w=window_index.loc[(r.group_id,r.team_id)]
        before=pg.loc[pg.team_id.eq(r.team_id)&pg.season.eq(r.information_season)]
        prior=before.groupby('player_id').minutes.sum();ids=set(prior.index[prior.gt(0)])
        after=pg.loc[pg.team_id.eq(r.team_id)&pg.game_id.isin(w.post_game_ids)&pg.minutes.gt(0)]
        returning=ids&set(after.player_id);total=float(prior.sum());retained=float(prior.reindex(list(returning)).sum())
        nonout=prior.drop(index=r.outgoing_id,errors='ignore');nonout_ids=set(nonout.index[nonout.gt(0)])
        adjusted=float(nonout.reindex(list(nonout_ids&set(after.player_id))).sum()/nonout.sum()) if nonout.sum()>0 else np.nan
        known=[x for x in broad.values() if x['group_id']!=r.group_id and r.team_id in x['teams'] and start<x['date']<end]
        focal={r.incoming_id,r.outgoing_id};l=legs.loc[legs.date.gt(start)&legs.date.lt(end)]
        arrivals=set(l.loc[l.destination.eq(r.team_id),'player_id'])-focal;departures=set(l.loc[l.origin.eq(r.team_id),'player_id'])-focal
        mm=moves.loc[moves.TEAM_ID.eq(r.team_id)&moves.date.gt(start)&moves.date.lt(end)&moves.PLAYER_ID.notna()&moves.PLAYER_ID.gt(0)]
        # A recorded signing of a prior appearance player may be a re-signing,
        # not a new arrival. Do not count it as roster turnover.
        sign=set(mm.loc[mm.Transaction_Type.eq('Signing'),'PLAYER_ID'].astype(int))-focal-ids
        waive=set(mm.loc[mm.Transaction_Type.isin(waiver_types),'PLAYER_ID'].astype(int))-focal
        post_ids=set(after.player_id);appearance_arrivals=post_ids-ids-focal;appearance_departures=ids-post_ids-focal
        share=retained/total if total>0 else np.nan
        assert 0<=share<=1+1e-10 and (not np.isfinite(adjusted) or 0<=adjusted<=1+1e-10)
        group='<60%' if adjusted<.6 else '60%-<80%' if adjusted<.8 else '>=80%' if np.isfinite(adjusted) else 'undefined'
        rows.append(dict(group_id=r.group_id,team_id=r.team_id,season=r.season,prior_team_minutes=total,returning_prior_minutes=retained,
                         returning_share=share,returning_excluding_outgoing_share=adjusted,continuity_group=group,
                         outgoing_prior_team_minutes=float(prior.get(r.outgoing_id,0)),prior_appearance_players=len(ids),post20_appearance_players=len(post_ids),
                         other_appearance_arrivals=len(appearance_arrivals),other_appearance_departures=len(appearance_departures),
                         additional_verified_trade_events=len(known),other_verified_trade_arrivals=len(arrivals),other_verified_trade_departures=len(departures),
                         other_signing_record_players=len(sign),other_waiver_record_players=len(waive),other_record_arrivals=len(arrivals|sign),other_record_departures=len(departures|waive),
                         movement_calendar_covered=bool(moves.date.min()<=start and moves.date.max()>=end),waiver_record_types=','.join(waiver_types),
                         interpretation='Retrospective appearances/record lower bounds, not contractual roster membership or a pretrade feature'))
    return pd.DataFrame(rows)


def descriptive_rule_statistics(frame,weights,focus=None):
    """Point/bootstrap summaries; positive outcomes use the retained 1e-10 tolerance."""
    n=len(frame);focus=np.ones(n,bool) if focus is None else np.asarray(focus,bool)
    w=weights*focus;fav=frame.favorable.to_numpy(bool);y=frame.net_change.to_numpy(float);positive=y>1e-10
    divide=lambda a,b:np.divide(a,b,out=np.full(np.broadcast_shapes(np.shape(a),np.shape(b)),np.nan),where=np.asarray(b)>0)
    mean=lambda mask:divide((w[:,mask]*y[mask]).sum(axis=1),w[:,mask].sum(axis=1))
    rate=lambda mask:divide((w[:,mask]*positive[mask]).sum(axis=1),w[:,mask].sum(axis=1))
    order=np.argsort(y,kind='stable')
    def median(mask):
        ww=w[:,order]*mask[order];tot=ww.sum(axis=1);cum=np.cumsum(ww,axis=1);index=(cum>=tot[:,None]/2).argmax(axis=1)
        val=y[order][index].astype(float);val[tot==0]=np.nan
        # Midpoint of the two middle values reproduces the ordinary even-N median.
        for i in range(len(ww)):
            if tot[i]>0 and abs(cum[i,index[i]]-tot[i]/2)<=1e-10:
                nxt=np.flatnonzero(ww[i]>0);nxt=nxt[nxt>index[i]]
                if len(nxt):val[i]=(val[i]+y[order][nxt[0]])/2
        return val
    all_mask=np.ones(n,bool);fav_rate=rate(fav);other_rate=rate(~fav);all_rate=rate(all_mask)
    fav_mean=mean(fav);other_mean=mean(~fav)
    return dict(recommendation_coverage=divide(w[:,fav].sum(axis=1),w.sum(axis=1)),favorable_improvement_rate=fav_rate,
                mean_favorable_net_change=fav_mean,median_favorable_net_change=median(fav),unconditional_improvement_rate=all_rate,
                nonfavorable_improvement_rate=other_rate,mean_nonfavorable_net_change=other_mean,
                improvement_advantage_unconditional=fav_rate-all_rate,improvement_advantage_nonfavorable=fav_rate-other_rate,
                mean_net_advantage_nonfavorable=fav_mean-other_mean,mean_all_net_change=mean(all_mask),median_all_net_change=median(all_mask))


def rule_population_summary(frame,label,focus=None,replicates=2000,seed=20261126,unique_windows=False,season_weights=None):
    """Event-only, event/shared-window component, and season-block uncertainty."""
    focus=np.ones(len(frame),bool) if focus is None else np.asarray(focus,bool);g=frame.loc[focus]
    base=frame.unique_window_weight.to_numpy(float) if unique_windows else np.ones(len(frame))
    draws={};out=dict(population=label,events=g.group_id.nunique(),team_sides=len(g),favorable_assessments=int(g.favorable.sum()),
                      favorable_events=g.loc[g.favorable,'group_id'].nunique(),positive_favorable_assessments=int((g.favorable&g.net_change.gt(1e-10)).sum()),
                      abstentions=int(g.abstain_no_eligible_need.sum()),unique_team_windows=g.team_window_key.nunique(),dependency_clusters=g.dependency_cluster.nunique(),
                      seasons=g.season.nunique(),weighted=unique_windows,effective_team_window_weight=float(base[focus].sum()))
    point=descriptive_rule_statistics(frame,base[None,:],focus)
    for name,v in point.items():out[name]=float(v[0])
    for method,col,offset in [('event','group_id',0),('component','dependency_cluster',11),('season','season',0)]:
        if method=='season' and season_weights is not None:w=season_weights
        else:w=historical_bootstrap_weights(frame,col,replicates,seed+offset)
        # All sides of each event must share every bootstrap multiplicity.
        for _,e in frame.groupby('group_id'):
            positions=frame.index.get_indexer(e.index)
            if len(positions)==2:np.testing.assert_array_equal(w[:,positions[0]],w[:,positions[1]])
        stats=descriptive_rule_statistics(frame,w*base,focus);draws[method]=stats
        clusters=g[col].nunique()
        for name,v in stats.items():
            finite=v[np.isfinite(v)];sufficient=clusters>=3
            if name in ['favorable_improvement_rate','mean_favorable_net_change','median_favorable_net_change','improvement_advantage_unconditional','improvement_advantage_nonfavorable','mean_net_advantage_nonfavorable']:
                sufficient=sufficient and out['favorable_events']>=3
            if name in ['nonfavorable_improvement_rate','mean_nonfavorable_net_change','improvement_advantage_nonfavorable','mean_net_advantage_nonfavorable']:
                sufficient=sufficient and g.loc[~g.favorable,'group_id'].nunique()>=3
            interval=np.quantile(finite,[.025,.975]) if sufficient and len(finite) else [np.nan,np.nan]
            out[name+'_'+method+'_lo']=float(interval[0]);out[name+'_'+method+'_hi']=float(interval[1]);out[name+'_'+method+'_valid']=len(finite)
    return out,draws


def offseason_historical_comparison(prepared,eligibility_audit_results,verified_expansion_results,inputs,replicates=2000,seed=20261126):
    """Descriptive validation after the assessment freeze; no fitted model or causal effect."""
    def digest():return hashlib.sha256(''.join(f.sort_values(['group_id','team_id']).to_json(orient='split',date_format='iso',double_precision=15) for f in inputs['frozen_frames']).encode()).hexdigest()
    assert digest()==inputs['frozen_digest'];_,logs=load_logs(prepared['ROOT'])
    iw=pd.concat([eligibility_audit_results['windows'].loc[lambda f:f.group_id.isin(inputs['inseason'].group_id)],inputs['addition_inseason_windows']],ignore_index=True)
    assert not iw.duplicated(['group_id','team_id']).any() and len(iw)==132
    windows=pd.concat([iw,inputs['windows']],ignore_index=True)
    predictions=pd.concat([inputs['inseason'],inputs['assessments']],ignore_index=True)
    assert not predictions.duplicated(['group_id','team_id']).any()
    # This is the first join of newly recovered post-performance values.
    outcomes=team_window_changes(logs,windows)
    full=predictions.merge(outcomes,on=['group_id','team_id'],validate='one_to_one')
    full['outcome_exposure_after_offseason_validation_results']='Examined in offseason comparison; no longer an unexamined validation case'
    full=window_dependence(full,windows).reset_index(drop=True)
    full['assessment_group']=np.select([full.abstain_no_eligible_need,full.bpm_condition&full.needs_condition,full.bpm_condition,full.needs_condition],['Abstain: no eligible need','Both conditions','BPM only','Needs only'],default='Neither')
    # Additional and original outcomes use exactly the same aggregate estimator.
    prior=verified_expansion_results['combined'].loc[verified_expansion_results['combined'].original,['group_id','team_id']].merge(full,on=['group_id','team_id'],validate='one_to_one')
    fav=prior.loc[prior.favorable];assert len(fav)==24 and fav.net_change.gt(1e-10).sum()==17
    np.testing.assert_allclose(fav.net_change.mean(),1.979,atol=.00051)
    pg=pd.read_csv(prepared['ROOT']/'data collection/datasets/nba_player_games_2010_2026.csv',usecols=['player_id','team_id','season','game_id','game_date','minutes'],dtype={'game_id':str});pg.game_date=pd.to_datetime(pg.game_date)
    continuity=retrospective_offseason_continuity(prepared,inputs,logs,pg)
    full=full.merge(continuity,on=['group_id','team_id','season'],how='left',validate='one_to_one')
    assert digest()==inputs['frozen_digest']
    # Joint season draws preserve dependence between in/offseason historical periods.
    season_draws=historical_bootstrap_weights(full,'season',replicates,seed)
    main=[];all_draws={};sensitivity=[];cohorts=[];conditions=[];secondary=[];continuity_groups=[]
    for pop in ['In-season','Offseason']:
        mask=full.population.eq(pop).to_numpy();g=full.loc[mask].reset_index(drop=True);sw=season_draws[:,mask];offset=0 if pop=='In-season' else 100
        row,draws=rule_population_summary(g,pop,replicates=replicates,seed=seed+offset,season_weights=sw);main.append(row);all_draws[pop]=draws
        row,_=rule_population_summary(g,pop+' - unique team windows',replicates=replicates,seed=seed+offset,unique_windows=True,season_weights=sw);sensitivity.append(row)
        for label in g.exposure.unique():
            row,_=rule_population_summary(g,pop+' / '+label,g.exposure.eq(label),replicates,seed+offset,season_weights=sw);cohorts.append(row)
        for label in ['Both conditions','BPM only','Needs only','Neither','Abstain: no eligible need']:
            row,_=rule_population_summary(g,pop+' / '+label,g.assessment_group.eq(label),replicates,seed+offset,season_weights=sw);conditions.append(row)
        w=historical_bootstrap_weights(g,'dependency_cluster',replicates,seed+offset+11)
        for name in TEAM_OUTCOME_SPEC:
            y=g[name].to_numpy(float);fav=g.favorable.to_numpy(bool)
            a=float(np.mean(y[fav])) if fav.any() else np.nan;b=float(np.mean(y[~fav])) if (~fav).any() else np.nan
            def means(mask):
                den=w[:,mask].sum(axis=1);return np.divide((w[:,mask]*y[mask]).sum(axis=1),den,out=np.full(replicates,np.nan),where=den>0)
            contrast=means(fav)-means(~fav);finite=contrast[np.isfinite(contrast)];lo,hi=np.quantile(finite,[.025,.975]) if len(finite) else [np.nan,np.nan]
            secondary.append(dict(population=pop,outcome=name,mean_favorable=a,mean_nonfavorable=b,contrast=a-b,component_lo=lo,component_hi=hi))
        if pop=='Offseason':
            for label in ['<60%','60%-<80%','>=80%']:
                row,_=rule_population_summary(g,label,g.continuity_group.eq(label),replicates,seed+offset,season_weights=sw);continuity_groups.append(row)
    differences=[]
    for metric in ['favorable_improvement_rate','improvement_advantage_unconditional','improvement_advantage_nonfavorable','mean_net_advantage_nonfavorable']:
        point=main[1][metric]-main[0][metric];row=dict(contrast='Offseason minus in-season',metric=metric,difference=point)
        for method in ['event','component','season']:
            delta=all_draws['Offseason'][method][metric]-all_draws['In-season'][method][metric];finite=delta[np.isfinite(delta)]
            lo,hi=np.quantile(finite,[.025,.975]) if len(finite) else [np.nan,np.nan];row.update({method+'_lo':float(lo),method+'_hi':float(hi),method+'_valid':len(finite)})
        differences.append(row)
    # Component draws preserve every duplicate team outcome, in addition to both event sides.
    for pop in ['In-season','Offseason']:
        g=full.loc[full.population.eq(pop)].reset_index(drop=True);w=historical_bootstrap_weights(g,'dependency_cluster',replicates,seed)
        for _,z in g.groupby('team_window_key'):
            positions=g.index.get_indexer(z.index)
            for pos in positions[1:]:np.testing.assert_array_equal(w[:,positions[0]],w[:,pos])
    return dict(inputs=inputs,observations=full,outcomes=outcomes,windows=windows,continuity=continuity,primary=pd.DataFrame(main),
                unique_window_sensitivity=pd.DataFrame(sensitivity),exposure_summary=pd.DataFrame(cohorts),condition_groups=pd.DataFrame(conditions),
                secondary_outcomes=pd.DataFrame(secondary),population_differences=pd.DataFrame(differences),continuity_groups=pd.DataFrame(continuity_groups),
                continuity_distribution=continuity[['returning_share','returning_excluding_outgoing_share','additional_verified_trade_events','other_appearance_arrivals','other_appearance_departures','other_record_arrivals','other_record_departures']].describe(percentiles=[.1,.25,.5,.75,.9]).T,
                season_counts=full.groupby(['population','season']).agg(events=('group_id','nunique'),team_sides=('team_id','size'),favorable_sides=('favorable','sum')).reset_index(),
                dependence=full.groupby('population').agg(events=('group_id','nunique'),team_sides=('team_id','size'),unique_team_windows=('team_window_key','nunique'),dependency_clusters=('dependency_cluster','nunique'),max_window_repetitions=('window_frequency','max')).reset_index(),
                protocol=dict(replicates=replicates,seed=seed,primary='event/shared-window connected-component bootstrap',sensitivity='event-only; inverse team-window weights; joint outcome-season blocks',no_fitted_model=True,no_causal_interpretation=True,frozen_digest=inputs['frozen_digest']))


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


def adjusted_rule_statistics(frame,weights,focus=None):
    """Existing summaries plus strictly positive rates and nonfavorable median."""
    focus=np.ones(len(frame),bool) if focus is None else np.asarray(focus,bool)
    result=descriptive_rule_statistics(frame,weights,focus)
    reversed_frame=frame.copy();reversed_frame['favorable']=~frame.favorable
    result['median_nonfavorable_net_change']=descriptive_rule_statistics(reversed_frame,weights,focus)['median_favorable_net_change']
    w=weights*focus;fav=frame.favorable.to_numpy(bool);pos=frame.net_change.to_numpy()>0
    def rate(mask):
        den=w[:,mask].sum(axis=1)
        return np.divide((w[:,mask]*pos[mask]).sum(axis=1),den,out=np.full(len(w),np.nan),where=den>0)
    a=rate(fav);b=rate(~fav);c=rate(np.ones(len(frame),bool))
    result.update(favorable_improvement_rate=a,nonfavorable_improvement_rate=b,unconditional_improvement_rate=c,
                  improvement_advantage_unconditional=a-c,improvement_advantage_nonfavorable=a-b)
    return result


def adjusted_rule_evaluation(observations,replicates=2000,seed=20261126):
    """Paired predefined outcomes; shared bootstrap draws across Y0/Y1/Y2."""
    f=observations.reset_index(drop=True);weights={'component':historical_bootstrap_weights(f,'dependency_cluster',replicates,seed+11),
                                                 'event':historical_bootstrap_weights(f,'group_id',replicates,seed),
                                                 'season':historical_bootstrap_weights(f,'season',replicates,seed)}
    summary=[];subsets=[];conditions=[];seasons=[];sensitivities=[];paired=[];draws={}
    def summarize(g,y,label,focus,weighted=False):
        g=g.copy();g['net_change']=g[y+'_change'];m=np.asarray(focus,bool);selected=g.loc[m];base=g.unique_window_weight.to_numpy() if weighted else np.ones(len(g))
        result=dict(outcome=y,subset=label,events=selected.group_id.nunique(),team_sides=len(selected),favorable_assessments=int(selected.favorable.sum()),
                    successful_favorable=int((selected.favorable&selected.net_change.gt(0)).sum()),abstentions=int(selected.abstain_no_eligible_need.sum()))
        point=adjusted_rule_statistics(g,base[None,:],m);samples={}
        for metric,v in point.items():result[metric]=float(v[0])
        for method,w in weights.items():
            sample=adjusted_rule_statistics(g,w*base,m);samples[method]=sample
            for metric,v in sample.items():
                finite=v[np.isfinite(v)];ok=selected[{'event':'group_id','component':'dependency_cluster','season':'season'}[method]].nunique()>=3
                if 'favorable' in metric and not metric.startswith('nonfavorable') and not metric.startswith('median_nonfavorable'):
                    ok=ok and selected.loc[selected.favorable,'group_id'].nunique()>=3
                if 'nonfavorable' in metric:ok=ok and selected.loc[~selected.favorable,'group_id'].nunique()>=3
                ci=np.quantile(finite,[.025,.975]) if ok and len(finite) else [np.nan,np.nan]
                result[metric+'_'+method+'_lo']=float(ci[0]);result[metric+'_'+method+'_hi']=float(ci[1])
        return result,samples
    all_mask=np.ones(len(f),bool)
    for y in ['Y0','Y1','Y2']:
        row,samples=summarize(f,y,'All 66 in-season events',all_mask);summary.append(row);draws[y]=samples
        row,_=summarize(f,y,'Inverse team-window-frequency weights',all_mask,True);sensitivities.append(row)
        for label in f.exposure.unique():
            row,_=summarize(f,y,label,f.exposure.eq(label));subsets.append(row)
        # User-requested merged additional category retains the detailed labels above.
        row,_=summarize(f,y,'Other additional historical observations',~f.exposure.isin(['Original historical outcome validation exploratory','Potentially unexamined']));subsets.append(row)
        for label,g in f.groupby('assessment_group',sort=False):
            values=g[y+'_change'];conditions.append(dict(outcome=y,assessment_group=label,events=g.group_id.nunique(),team_sides=len(g),improved=int(values.gt(0).sum()),improvement_rate=float(values.gt(0).mean()),mean_change=float(values.mean()),median_change=float(values.median())))
        for season,g in f.groupby('season'):
            fav=g.loc[g.favorable,y+'_change'];other=g.loc[~g.favorable,y+'_change']
            seasons.append(dict(outcome=y,season=season,events=g.group_id.nunique(),team_sides=len(g),favorable_sides=len(fav),favorable_rate=float(fav.gt(0).mean()) if len(fav) else np.nan,unconditional_rate=float(g[y+'_change'].gt(0).mean()),nonfavorable_rate=float(other.gt(0).mean()) if len(other) else np.nan,mean_favorable=float(fav.mean()),mean_advantage=float(fav.mean()-other.mean())))
    for y in ['Y1','Y2']:
        for metric in ['favorable_improvement_rate','improvement_advantage_unconditional','improvement_advantage_nonfavorable','mean_net_advantage_nonfavorable']:
            row=dict(comparison=y+' minus Y0',metric=metric,difference=summary[['Y0','Y1','Y2'].index(y)][metric]-summary[0][metric])
            for method in weights:
                delta=draws[y][method][metric]-draws['Y0'][method][metric];lo,hi=np.nanquantile(delta,[.025,.975]);row[method+'_lo']=float(lo);row[method+'_hi']=float(hi)
            paired.append(row)
    flips=[]
    for y in ['Y1','Y2']:
        for label,mask in [('All',all_mask),('Favorable',f.favorable),('Non-favorable',~f.favorable)]:
            g=f.loc[mask];before=g.Y0_change.gt(0);after=g[y+'_change'].gt(0)
            flips.append(dict(outcome=y,group=label,team_sides=len(g),decline_to_improvement=int((~before&after).sum()),improvement_to_decline=int((before&~after).sum()),unchanged=int(before.eq(after).sum()),raw_zero=int(g.Y0_change.eq(0).sum()),adjusted_zero=int(g[y+'_change'].eq(0).sum())))
    return dict(primary=pd.DataFrame(summary),subsets=pd.DataFrame(subsets),conditions=pd.DataFrame(conditions),seasons=pd.DataFrame(seasons),
                sensitivity=pd.DataFrame(sensitivities),paired_differences=pd.DataFrame(paired),classification_changes=pd.DataFrame(flips),bootstrap_weights=weights)
