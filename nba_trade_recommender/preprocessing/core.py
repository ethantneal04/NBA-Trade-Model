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


def prepare(root=None):
    ROOT=root_path(root);BASE=ROOT/'nba_trade_recommender';CACHE=BASE/'preprocessing/sources'
    traditional=dict(FGM='fgm',FGA='fga',FGPCT='fg_pct',FG3M='fg3_m',FG3A='fg3_a',FG3PCT='fg3_pct',FTM='ftm',FTA='fta',FTPCT='ft_pct',OREB='oreb',DREB='dreb',AST='ast',TOV='tov',STL='stl',BLK='blk',BLKA='blka',PF='pf',PTS='pts',PFD='pfd',PMM='plus_minus')
    hustle_map=dict(CONTESTEDSHOTS='contested_shots',CONTESTEDSHOTS2PT='contested_shots_2_pt',CONTESTEDSHOTS3PT='contested_shots_3_pt',CHARGESDRAWN='charges_drawn',DEFLECTIONS='deflections',LOOSEBALLSRECOVERED='loose_balls_recovered',SCREENASSISTS='screen_assists',BOXOUTS='box_outs')
    metric_names=list(traditional)+list(hustle_map)
    features=[f'{m}_{i}' for m in metric_names for i in range(1,6)]
    idcols=[f'player_id_{i}' for i in range(1,6)]
    parts=[]
    for y in range(2016,2026):
        p=read_rds(ROOT/f'.nba_preprocessing_cache/sources/player_profiles/player_master_{y}.rds')
        p=p.loc[p.season_type.eq('Regular Season')&p.per_mode.eq('Totals')]
        parts.append(p[['season','player_id','player_name','min']+list(dict.fromkeys(traditional.values()))])
    player_totals=pd.concat(parts,ignore_index=True)
    assert not player_totals.duplicated(['season','player_id']).any()
    pg=pd.read_csv(ROOT/'data collection/datasets/nba_player_games_2010_2026.csv',usecols=['season','game_id','team_id','team_abbreviation','player_id'],dtype={'game_id':str})
    tg=pd.read_csv(ROOT/'data collection/datasets/nba_team_games_2010_2026.csv',usecols=['season','game_id','team_id','pts','opp_pts','game_date','game_elapsed_minutes'],dtype={'game_id':str})
    tg.game_date=pd.to_datetime(tg.game_date)
    season_dates=tg.groupby('season').game_date.agg(['min','max'])
    rates_by_year={};predictor_audit=[];missing_metrics=[]
    for y in range(2016,2026):
        p=player_totals.loc[player_totals.season==y].set_index('player_id')
        row=dict(prior_season=y,raw_players=len(p),minutes_eligible=int((p['min']>=50).sum()))
        path=CACHE/f'leaguehustlestatsplayer_regular-season_totals_{y}.parquet'
        if not path.exists():
            row.update(eligible_players=0,reliable=False,reason='hustle source unavailable');predictor_audit.append(row);continue
        h=pd.read_parquet(path)
        assert not h.player_id.duplicated().any() and set(h.season)=={y} and set(h.per_mode)=={'totals'}
        h=h.set_index('player_id').reindex(p.index)
        absent=[field for field in hustle_map.values() if field not in h or not np.isfinite(h[field]).any() or h[field].fillna(0).sum()==0]
        r=pd.DataFrame({m:p[field]/p['min'] for m,field in traditional.items()})
        for m,made,attempts,source in [('FGPCT','fgm','fga','fg_pct'),('FG3PCT','fg3_m','fg3_a','fg3_pct'),('FTPCT','ftm','fta','ft_pct')]:
            r[m]=np.divide(p[made],p[attempts],out=p[source].to_numpy(dtype=float).copy(),where=p[attempts].to_numpy()>0)
        for m,field in hustle_map.items():
            r[m]=h[field]/p['min'] if field in h else np.nan
            missing_metrics.append(dict(prior_season=y,metric=m,missing_among_minutes_eligible=int(((p['min']>=50)&~np.isfinite(r[m])).sum()),league_unavailable=field in absent))
        minute_ok=p['min']>=50;complete=np.isfinite(r).all(axis=1)
        eligible=minute_ok&complete
        completeness=float(complete[minute_ok].mean())
        reliable=not absent and completeness>=.95
        row.update(eligible_players=int(eligible.sum()),missing_predictor_players=int((minute_ok&~complete).sum()),complete_player_pct=100*completeness,reliable=reliable,reason='; '.join(absent) if absent else ('complete' if reliable else 'under 95% player completeness'))
        predictor_audit.append(row)
        if reliable: rates_by_year[y]=r.loc[eligible,metric_names]
    predictor_audit=pd.DataFrame(predictor_audit);missing_metrics=pd.DataFrame(missing_metrics)
    display(predictor_audit);display(missing_metrics.loc[missing_metrics.league_unavailable | (missing_metrics.missing_among_minutes_eligible>0)])
    coverage_rows=[];all_lineups={};cohorts={};X_by_year={};game_checks={};data_exclusions=[]
    for target in range(2017,2027):
        prior=target-1;path=CACHE/f'lineup_stats_regular_{target}.parquet'
        row=dict(target_season=target,prior_season=prior)
        prow=predictor_audit.set_index('prior_season').loc[prior]
        row.update(prior_players=int(prow.raw_players),eligible_players=int(prow.eligible_players),predictor_reliable=bool(prow.reliable),missing_predictor_players=int(prow.get('missing_predictor_players',0)))
        if not path.exists():
            row.update(qualifies=False,reason='lineup source unavailable');coverage_rows.append(row);continue
        s,check,good,parsed,valid_strings,uncounted=validated_lineup_source(path,target,tg,pg)
        valid_games=good.index[good['all'] & good['count'].eq(2)]
        expected=tg.loc[tg.season==target].copy()
        expected_games=expected.game_id.nunique();game_coverage=len(valid_games)/expected_games
        game_checks[target]=check
        s=s.loc[s.game_id.isin(valid_games)].copy()
        s['lineup_key']=s.lineup_team.map({k:'-'.join(map(str,v)) for k,v in parsed.items() if valid_strings[k]})
        s['plus_minus']=s.pts_team-s.pts_opp
        l=s.groupby(['team_id','team','lineup_key'],sort=True).agg(seconds=('secs_played','sum'),plus_minus=('plus_minus','sum'),possessions=('poss_team','sum')).reset_index()
        l['season']=target;l['minutes']=l.seconds/60
        if len(l):
            ids=l.lineup_key.str.split('-',expand=True).astype('int64');ids.columns=idcols;l=pd.concat([l,ids],axis=1)
        else:
            for col in idcols:l[col]=pd.Series(dtype=int)
        assert not l.duplicated(['season','team_id','lineup_key']).any()
        l['PMM']=np.divide(l.plus_minus,l.minutes,out=np.full(len(l),np.nan),where=l.minutes.to_numpy()>0);l['elite']=(l.plus_minus>0).astype(int)
        rates=rates_by_year.get(prior)
        l['eligible']=False if rates is None else l[idcols].isin(rates.index).all(axis=1)
        keep=l.eligible & (l.minutes>0);meta=l.loc[keep].set_index(['season','team_id','lineup_key']).sort_index()
        total_minutes=l.minutes.sum();eligible_minutes=meta.minutes.sum()
        represented=int(l.team_id.nunique())
        qualifies=bool(rates is not None and game_coverage>=.99 and represented==30 and len(meta.loc[meta.minutes>=25])>0)
        row.update(source_games=int(s.game_id.nunique()),expected_games=int(expected_games),validated_game_pct=100*game_coverage,excluded_games=int(expected_games-len(valid_games)),bad_score_sides=int((~check.scores_ok).sum()),bad_duration_sides=int((~check.duration_ok).sum()),invalid_stint_sides=int((~check.stints_ok.fillna(False)).sum()),noncounting_games=uncounted,raw_lineups=len(l),eligible_lineups=len(meta),eligible_25=int((meta.minutes>=25).sum()),positive_pct=100*meta.elite.mean() if len(meta) else np.nan,positive_25_pct=100*meta.loc[meta.minutes>=25].elite.mean() if (meta.minutes>=25).any() else np.nan,teams_source=represented,teams_eligible=meta.index.get_level_values('team_id').nunique(),lineup_minutes_covered_pct=100*eligible_minutes/total_minutes if total_minutes else np.nan,qualifies=qualifies,reason='eligible' if qualifies else ('prior metrics unavailable' if rates is None else 'source completeness rule failed'))
        coverage_rows.append(row);all_lineups[target]=l
        if qualifies:
            assert season_dates.loc[prior,'max']<season_dates.loc[target,'min']
            values=rates.reindex(meta[idcols].to_numpy().ravel()).to_numpy().reshape(len(meta),5,28)
            assert np.isfinite(values).all()
            sorted_values=np.sort(values,axis=1);assert (np.diff(sorted_values,axis=1)>=0).all()
            matrix=sorted_values.transpose(0,2,1).reshape(len(meta),140)
            X_by_year[target]=pd.DataFrame(matrix,index=meta.index,columns=features)
            meta['predictor_season']=prior;meta['source_end']=season_dates.loc[prior,'max'];cohorts[target]=meta
            assert np.array_equal(meta.elite,(meta.PMM>0).astype(int))
    coverage=pd.DataFrame(coverage_rows)
    display(coverage)
    years=sorted(cohorts)
    blocks=[]
    for y in years:
        if not blocks or y!=blocks[-1][-1]+1:blocks.append([y])
        else:blocks[-1].append(y)
    period=max(blocks,key=lambda b:(len(b),b[-1])) if blocks else []
    assert len(period)>=3,'Fewer than three defensible contiguous cohorts; no main walk-forward experiment possible.'
    eval_years=period[2:];reserved=eval_years[-1]
    assert all(season_dates.loc[period[i],'max']<season_dates.loc[period[i+1],'min'] for i in range(len(period)-1))

    mapping=pd.read_csv(ROOT/'data collection/datasets/nba_player_team_seasons_2010_2026.csv',usecols=['player_id','season','bref_name','bref_team_season_valid'])
    mapping=mapping.loc[mapping.bref_team_season_valid.eq(True)&mapping.bref_name.notna(),['player_id','season','bref_name']].drop_duplicates()
    bad_names=mapping.groupby(['season','bref_name']).player_id.transform('nunique')>1
    bad_ids=mapping.groupby(['season','player_id']).bref_name.transform('nunique')>1
    mapping_ambiguities=mapping.loc[bad_names|bad_ids].copy();mapping=mapping.loc[~(bad_names|bad_ids)]
    ADV=['RAPM','O_RAPM','D_RAPM','BPM','OBPM','DBPM','USG','TS','AST_PCT','THREE_PAR','OREB_PCT','DREB_PCT','AGE']
    profiles={};raw_impacts={};bpm_annual={};advanced={};metric_audit=[];source_audit=[]
    for year in range(2010,2027):
        pp=ROOT/f'.nba_preprocessing_cache/sources/player_profiles/player_master_{year}.rds'
        ip=ROOT/f'.nba_preprocessing_cache/sources/player_impact/impact_{year}.rds'
        bp=ROOT/f'.nba_preprocessing_cache/sources/bref_advanced/bref_advanced_{year}.rds'
        source_audit.append(dict(season=year,profile_cached=pp.exists(),impact_cached=ip.exists(),bref_cached=bp.exists(),used_as_predictor=2018<=year<=2025))
        if not 2018<=year<=2025:continue  # Later annual data never enter the modeling audit/join.
        p=read_rds(pp);p=p.loc[p.season_type.eq('Regular Season')&p.per_mode.eq('Totals')].copy()
        r=read_rds(ip);r=r.loc[r.season_type.eq('Regular Season')].copy()
        assert not p.player_id.duplicated().any() and not r.player_id.duplicated().any()
        assert set(p.season)=={year} and set(r.season)=={year}
        p=p.set_index('player_id');r=r.set_index('player_id');profiles[year]=p;raw_impacts[year]=r
        np.testing.assert_allclose(r.rapm,r.o_rapm+r.d_rapm,atol=1e-6,rtol=0)
        b=read_rds(bp);annual=[]
        for name,z in b.groupby('player',sort=False):
            total=z.loc[z.team.astype(str).str.strip().str.upper().isin(['TOT']+[f'{i}TM' for i in range(2,10)])]
            selected=total if len(total)==1 else (z if len(total)==0 and len(z)==1 else None)
            if selected is not None:
                v=selected.iloc[0];annual.append(dict(bref_name=name,BPM=pd.to_numeric(v.bpm,errors='coerce'),OBPM=pd.to_numeric(v.obpm,errors='coerce'),DBPM=pd.to_numeric(v.dbpm,errors='coerce'),source_team=v.team))
        cross=mapping.loc[mapping.season.eq(year)].merge(pd.DataFrame(annual),on='bref_name',validate='one_to_one')
        assert not cross.player_id.duplicated().any();bpm_annual[year]=cross.set_index('player_id')
        a=pd.DataFrame(index=p.index)
        for col,raw in [('RAPM','rapm'),('O_RAPM','o_rapm'),('D_RAPM','d_rapm')]:a[col]=r[raw].reindex(p.index)
        for col in ['BPM','OBPM','DBPM']:a[col]=bpm_annual[year][col].reindex(p.index)
        for col,raw in [('USG','adv_usg_pct'),('TS','adv_ts_pct'),('AST_PCT','adv_ast_pct'),('OREB_PCT','adv_oreb_pct'),('DREB_PCT','adv_dreb_pct'),('AGE','age')]:a[col]=p[raw]
        a['THREE_PAR']=np.where(p.fga>0,p.fg3_a/p.fga,np.nan)
        # Composition uses these original-player fields, not independently sorted ranks.
        a['FG3_PCT']=rates_by_year[year].FG3PCT.reindex(p.index);a['FG3A36']=36*rates_by_year[year].FG3A.reindex(p.index);a['PMM']=rates_by_year[year].PMM.reindex(p.index)
        a=a.reindex(columns=ADV+['FG3_PCT','FG3A36','PMM']);advanced[year]=a
        eligible=p.index.intersection(rates_by_year[year].index)
        for metric in ADV:
            v=a.loc[eligible,metric];metric_audit.append(dict(prior_season=year,metric=metric,eligible_players=len(eligible),measured=int(np.isfinite(v).sum()),missing=int((~np.isfinite(v)).sum()),minimum=v.min(),maximum=v.max()))
    metric_audit=pd.DataFrame(metric_audit);source_audit=pd.DataFrame(source_audit)
    prior=pd.read_csv(ROOT/'data collection/datasets/nba_player_stints_2010_2026.csv',usecols=['player_id','season','prior_bref_bpm']).drop_duplicates();prior.season=prior.season-1
    annual=pd.concat([f.assign(season=y).reset_index() for y,f in bpm_annual.items()])
    check=annual.merge(prior,on=['player_id','season'],how='inner');check=check.loc[np.isfinite(check.prior_bref_bpm)&np.isfinite(check.BPM)]
    np.testing.assert_allclose(check.BPM,check.prior_bref_bpm,atol=1e-10,rtol=0)
    show(source_audit);show(metric_audit);show(mapping_ambiguities)
    print('Annual BRef BPM verified against existing prior-season lookup:',len(check),'matches.')
    print('hoopR BPM is a distinct source and is not substituted for BRef BPM. No values imputed.')

    common={};advanced_tensors={};common_X0={};coverage_rows=[];missing_players=[]
    for year in period:
        a=advanced[year-1];meta=cohorts[year];ids=meta[idcols].to_numpy()
        raw=a.reindex(ids.ravel()).to_numpy().reshape(len(meta),5,len(a.columns))
        keep=np.isfinite(raw).all(axis=(1,2));f=meta.loc[keep].copy();common[year]=f;common_X0[year]=X_by_year[year].loc[keep]
        advanced_tensors[year]=raw[keep]
        assert season_dates.loc[year-1,'max']<season_dates.loc[year,'min']
        coverage_rows.append(dict(target=year,prior=year-1,original_observed=len(meta),common_observed=len(f),observed_loss=len(meta)-len(f),original_25=int((meta.minutes>=25).sum()),common_25=int((f.minutes>=25).sum()),common_minutes_fraction=f.minutes.sum()/meta.minutes.sum(),teams=f.index.get_level_values('team_id').nunique()))
        bad=a.loc[~np.isfinite(a).all(axis=1)]
        for pid,row in bad.iterrows():
            if pid in rates_by_year[year-1].index:missing_players.append(dict(prior=year-1,player_id=pid,missing_fields=','.join(a.columns[~np.isfinite(row)])))
    coverage_audit=pd.DataFrame(coverage_rows);show(coverage_audit);show(pd.DataFrame(missing_players))
    assert all(len(common[y].loc[common[y].minutes>=25])>0 for y in period)

    data={};audit=[]
    for year in period:
        s=pd.read_parquet(CACHE/f'lineup_stats_regular_{year}.parquet');s.game_id=s.game_id.astype(str).str.zfill(10);s=s.loc[s.game_id.str.startswith('002')].copy()
        tm=pg.loc[pg.season.eq(year),['team_abbreviation','team_id']].drop_duplicates().set_index('team_abbreviation').team_id;s['team_id']=s.team.map(tm).astype(int)
        parsed={v:'-'.join(map(str,sorted(map(int,re.findall(r'(?:^|, )(\d+) ',v))))) for v in s.lineup_team.unique()};s['lineup_key']=s.lineup_team.map(parsed)
        g=game_checks[year].groupby('game_id').valid_side.agg(['all','count']);valid=set(g.index[g['all']&g['count'].eq(2)]);s=s.loc[s.game_id.isin(valid)]
        s['margin']=s.pts_team-s.pts_opp
        z=s.groupby(['team_id','lineup_key']).agg(off_pts=('pts_team','sum'),def_pts=('pts_opp','sum'),off_poss=('poss_team','sum'),def_poss=('poss_opp','sum'),clock_seconds=('secs_played','sum'),margin=('margin','sum')).reset_index();z['season']=year;z=z.set_index(['season','team_id','lineup_key'])
        f=common[year].join(z,how='left');np.testing.assert_allclose(f.minutes*60,f.clock_seconds,atol=1e-8);np.testing.assert_array_equal(f.plus_minus,f.margin)
        defined=(f.off_poss>0)&(f.def_poss>0)
        f['net_rating']=100*(f.off_pts/f.off_poss-f.def_pts/f.def_poss);f['weight']=(f.off_poss+f.def_poss)/2
        a=advanced[year-1];values=a[['PMM','RAPM','BPM']].reindex(f[idcols].to_numpy().ravel()).to_numpy().reshape(len(f),5,3)
        for j,name in enumerate(['PMM','RAPM','BPM']):f['mean_'+name]=values[:,:,j].mean(axis=1)
        assert np.isfinite(values).all() and season_dates.loc[year-1,'max']<season_dates.loc[year,'min']
        audit.append(dict(season=year,prior=year-1,original_eligible=len(cohorts[year]),quality_complete=len(f),undefined_net_rating=int((~defined).sum()),eligible_defined=int(defined.sum()),eligible_25=int(((f.minutes>=25)&defined).sum()),undefined_at_25=int(((f.minutes>=25)&~defined).sum())))
        data[year]=f.loc[defined].copy()
    audit=pd.DataFrame(audit);show(audit)

    return locals()

def feature_bundle(prepared,years,target):
    env=dict(globals());env.update(prepared)
    exec("a_cols=list(advanced[2018].columns);a_idx={c:i for i,c in enumerate(a_cols)}\nCOMP=['usage_hhi','usage_sd','assist_hhi','shooter_count','high_usage_count','playmaker_count','two_way_shooter_count','usage_ts_cov','off_def_cov','off_impact_sd','def_impact_sd','defense_floor','assist_spacing_cov']\nADV_RANKS=[f'{m}_rank{i}' for m in ADV for i in range(1,6)]\ndef training_thresholds(years):\n    pieces=[]\n    for year in years:\n        train=common[year].loc[common[year].minutes>=25];ids=np.unique(train[idcols].to_numpy())\n        pieces.append(advanced[year-1].loc[ids])\n    v=pd.concat(pieces);volume=v.FG3A36.quantile(.6)\n    return dict(shoot_volume=volume,shoot_accuracy=v.loc[v.FG3A36>=volume,'FG3_PCT'].median(),high_usage=v.USG.quantile(.75),playmaker=v.AST_PCT.quantile(.75),defender=v.D_RAPM.median(),unique_player_seasons=len(v))\n\ndef composition(t,q):\n    get=lambda k:t[:,:,a_idx[k]]\n    u=get('USG');ass=get('AST_PCT');ts=get('TS');off=get('O_RAPM');defense=get('D_RAPM');spacing=get('FG3A36')\n    def cov(a,b):return ((a-a.mean(axis=1,keepdims=True))*(b-b.mean(axis=1,keepdims=True))).mean(axis=1)\n    uh=np.sum((u/u.sum(axis=1,keepdims=True))**2,axis=1)\n    ah=np.divide(np.sum(ass**2,axis=1),ass.sum(axis=1)**2,out=np.zeros(len(t)),where=ass.sum(axis=1)>0) # No-assist histories have concentration zero by definition.\n    shooter=(spacing>=q['shoot_volume'])&(get('FG3_PCT')>=q['shoot_accuracy'])\n    return np.column_stack([uh,u.std(axis=1),ah,shooter.sum(axis=1),(u>=q['high_usage']).sum(axis=1),(ass>=q['playmaker']).sum(axis=1),(shooter&(defense>=q['defender'])).sum(axis=1),cov(u,ts),cov(off,defense),off.std(axis=1),defense.std(axis=1),defense.min(axis=1),cov(ass,spacing)])\n\ndef feature_frames(years,target):\n    q=training_thresholds(years);frames={};quality={}\n    for year in years+[target]:\n        t=advanced_tensors[year];idx=common[year].index;orig=common_X0[year]\n        ranks=pd.DataFrame(np.sort(t[:,:,:len(ADV)],axis=1).transpose(0,2,1).reshape(len(t),65),index=idx,columns=ADV_RANKS)\n        comp=pd.DataFrame(composition(t,q),index=idx,columns=COMP)\n        frames[year]={'F0':orig,'F1':pd.concat([orig,ranks],axis=1),'F2':pd.concat([orig,comp],axis=1),'F3':pd.concat([orig,ranks,comp],axis=1)}\n        quality[year]=pd.DataFrame({name:t[:,:,a_idx[name]].mean(axis=1) for name in ['PMM','RAPM','BPM']},index=idx)\n        assert all(np.isfinite(f).all().all() for f in frames[year].values())\n    # Invariant to ordering whole players; joint features respond to reassigned skills.\n    test=advanced_tensors[target][:50]\n    np.testing.assert_allclose(composition(test,q),composition(test[:,::-1,:],q),atol=1e-12)\n    shuffled=test.copy();shuffled[:,:,a_idx['TS']]=shuffled[:,::-1,a_idx['TS']]\n    np.testing.assert_array_equal(np.sort(test[:,:,a_idx['TS']],axis=1),np.sort(shuffled[:,:,a_idx['TS']],axis=1))\n    assert np.any(abs(composition(test,q)[:,7]-composition(shuffled,q)[:,7])>1e-10)\n    return frames,quality,q\n\nprint('Feature dimensions:',dict(F0=140,F1=205,F2=153,F3=218))\n",env)
    return env['feature_frames'](years,target)

def replacement_pairs(prepared):
    from itertools import combinations
    from collections import defaultdict,Counter
    env=dict(globals());env.update(prepared);env.update(combinations=combinations,defaultdict=defaultdict,Counter=Counter)
    exec("MINUTES=[5,10,15,25,50,100];pair_records=[]\nfor year in period:\n    f=data[year].loc[data[year].minutes>=5];groups=defaultdict(list)\n    for idx,row in f.iterrows():\n        ids=tuple(sorted(int(row[c]) for c in idcols))\n        assert len(ids)==5 and len(set(ids))==5\n        for alt in ids:groups[(int(idx[1]),tuple(p for p in ids if p!=alt))].append((alt,idx,row))\n    for (tid,core),members in groups.items():\n        for left,right in combinations(sorted(members,key=lambda v:v[0]),2):\n            a,ia,ra=left;b,ib,rb=right;assert a<b\n            aid=tuple(sorted(int(ra[c]) for c in idcols));bid=tuple(sorted(int(rb[c]) for c in idcols))\n            assert set(aid)&set(bid)==set(core) and set(aid)-set(bid)=={a} and set(bid)-set(aid)=={b}\n            quality=advanced[year-1].loc[[a,b],['PMM','RAPM','BPM']]\n            r=dict(season=year,team_id=tid,core=core,alternative_A=a,alternative_B=b,lineup_A=aid,lineup_B=bid,key_A=ia,key_B=ib,core_key=(year,tid,core),alternative_pair=(a,b),minimum_minutes=min(ra.minutes,rb.minutes),minutes_A=ra.minutes,minutes_B=rb.minutes,off_poss_A=ra.off_poss,def_poss_A=ra.def_poss,possessions_A=ra.weight,off_poss_B=rb.off_poss,def_poss_B=rb.def_poss,possessions_B=rb.weight,net_A=ra.net_rating,net_B=rb.net_rating,net_difference=rb.net_rating-ra.net_rating)\n            for metric in ['PMM','RAPM','BPM']:r[metric+'_A']=quality.loc[a,metric];r[metric+'_B']=quality.loc[b,metric];r[metric+'_difference']=quality.loc[b,metric]-quality.loc[a,metric]\n            pair_records.append(r)\nmatched_pairs=pd.DataFrame(pair_records)\nassert not matched_pairs.duplicated(['season','team_id','lineup_A','lineup_B']).any()\nassert np.isfinite(matched_pairs[['net_difference','PMM_difference','RAPM_difference','BPM_difference']]).all().all()\nnp.testing.assert_allclose(matched_pairs.net_difference,matched_pairs.net_B-matched_pairs.net_A,atol=1e-10)\nprint('All unordered pairs constructed once, deterministic player-ID orientation; differences and four-ID intersections validated.')\n",env)
    return env['matched_pairs']
