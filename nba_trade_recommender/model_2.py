"""Model 2: minutes-weighted prior BPM trade ranking; no fitted scoring models.
The incoming player receives their historical regulation-normalized minutes.
Role fields, IQR scaling, closest-half selection and priorities reuse the existing
simulator. Allocation operates on marginal player minutes, not joint lineups;
therefore joint-lineup feasibility restrictions are not imposed. Limits remain
240 player-minutes and 0..48 per player. Unknown BPM is never replaced by zero.
"""
from pathlib import Path
import numpy as np
import pandas as pd
from scipy.stats import spearmanr,kendalltau
if __package__:
    from .model_1 import initialize_model_1,run_historical_validation as model_1_validation
    from .lineup_simulator import LineupSimulator
else:
    from model_1 import initialize_model_1,run_historical_validation as model_1_validation
    from lineup_simulator import LineupSimulator
SIMULATIONS=("Model 2",)
DEFAULT_SIMULATION="Model 2"
MIN_COVERAGE=.85

class Model2:
    def __init__(self,model_1=None,root=None):
        self.engine=model_1 if model_1 is not None else initialize_model_1(root=root)
        self.snapshots={self.engine.as_of_date:self.engine}
        self.rotations={}
        self.team_labels=self.engine.data.player_games[["season","team_id","team_abbreviation"]].drop_duplicates(["season","team_id"]).set_index(["season","team_id"]).team_abbreviation.to_dict()

    def snapshot(self,date):
        date=pd.Timestamp(date)
        if date not in self.snapshots:self.snapshots[date]=self.engine.at(date)
        return self.snapshots[date]

    def rotation(self,e,team):
        key=(e.as_of_date,team)
        if key not in self.rotations:
            g=e.data.team_games.loc[e.data.team_games.season.eq(e.season)&e.data.team_games.team_id.eq(team)&e.data.team_games.game_date.lt(e.as_of_date)].sort_values(["game_date","game_id"]).tail(20)
            if len(g)!=20:raise ValueError("Incomplete pre-trade 20-game team window")
            p=e.data.player_games.loc[e.data.player_games.team_id.eq(team)&e.data.player_games.game_id.isin(g.game_id)]
            minutes=p.groupby("player_id").minutes.sum().loc[lambda s:s.gt(0)]
            expected=5*g.game_elapsed_minutes.sum()
            if abs(minutes.sum()/expected-1)>.001:raise ValueError("Incomplete pre-trade player-minute coverage")
            minutes=240*minutes/minutes.sum()
            if minutes.max()>48+1e-6:raise ValueError("Pre-trade rotation exceeds player-minute constraint")
            self.rotations[key]=minutes
        return self.rotations[key].copy()

    @staticmethod
    def quality(e,minutes):
        bpm=pd.Series({int(pid):e.player_profile(int(pid))["BPM"] for pid in minutes.index})
        known=np.isfinite(bpm)
        covered=float(minutes.loc[known].sum()/minutes.sum())
        score=float(np.average(bpm.loc[known],weights=minutes.loc[known])) if known.any() and minutes.loc[known].sum()>0 else np.nan
        table=pd.DataFrame(dict(player_id=minutes.index,player=[e.data.names[int(pid)] for pid in minutes.index],MPG=minutes.values,BPM=bpm.values,measured_BPM=known.values))
        return score,covered,table

    def assess_trade(self,team,outgoing,partner,incoming,simulation=None,as_of_date=None):
        method=simulation or DEFAULT_SIMULATION
        if method not in SIMULATIONS:raise ValueError("Use Model 2")
        e=self.snapshot(as_of_date if as_of_date is not None else self.engine.as_of_date)
        ta,pa,tb,pb=e._trade_ids(team,outgoing,partner,incoming)
        labels=dict(team=self.team_labels.get((e.season,ta),str(ta)),trading_partner=self.team_labels.get((e.season,tb),str(tb)))
        try:
            before=self.rotation(e,ta)
            if pb in before.index:raise ValueError("Incoming player already in focal rotation")
            old=float(before.get(pa,0.));after=before.drop(pa,errors="ignore");after.loc[pb]=old
            target=old;warnings=[]
            history=LineupSimulator(engine=e).source_role(pb,tb)
            if not history["available"]:raise ValueError("Missing incoming pre-trade source minutes")
            target=float(history["regulation_minutes"])
            if not 0<=target<=48:raise ValueError("Invalid incoming target minutes")
            gap=target-old
            if abs(gap)>1e-10:
                fields=["fg3a36","ast36","oreb36","dreb36"]
                scales=e.pre_date_player_scales().loc[fields,"IQR"].to_numpy(float)
                ref=e.player_profile(pb if gap>0 else pa)
                v=np.array([ref[f] for f in fields])
                if not np.isfinite(scales).all() or not np.isfinite(v).all():raise ValueError("Missing role reference/scales")
                distances={}
                for pid in after.index:
                    if pid==pb:continue
                    p=e.player_profile(int(pid));x=np.array([p[f] for f in fields])
                    if np.isfinite(x).all():distances[int(pid)]=float(np.linalg.norm((x-v)/scales))
                if len(distances)<2:raise ValueError("Fewer than two known role-compatible rotation players")
                candidates=sorted(distances,key=lambda pid:(distances[pid],-after[pid],pid))[:max(2,int(np.ceil(len(distances)/2)))]
                remaining=abs(gap)
                for pid in candidates:
                    amount=min(remaining,float(after[pid] if gap>0 else 48-after[pid]))
                    after[pid]+= -amount if gap>0 else amount
                    after[pb]+= amount if gap>0 else -amount
                    remaining-=amount
                    if remaining<1e-10:break
                if remaining>1e-7:warnings.append("Closest feasible target under role-compatible player capacities")
            assert abs(after.sum()-240)<1e-6 and after.between(-1e-8,48+1e-8).all()
            pre,pre_cov,pre_table=self.quality(e,before)
            post,post_cov,post_table=self.quality(e,after)
            supported=pre_cov>=MIN_COVERAGE-1e-10 and post_cov>=MIN_COVERAGE-1e-10
            return dict(**labels,status="supported" if supported else "excluded",reason="" if supported else f"BPM coverage below {MIN_COVERAGE:.0%}",simulation=method,
                as_of_date=e.as_of_date,team_id=ta,outgoing_id=pa,incoming_id=pb,partner_id=tb,
                outgoing_player=e.data.names[pa],incoming_player=e.data.names[pb],
                pre_quality=pre if supported else np.nan,post_quality=post if supported else np.nan,
                predicted_change=post-pre if supported else np.nan,pre_coverage=pre_cov,post_coverage=post_cov,
                before_rotation=pre_table,after_rotation=post_table,target_minutes=target,achieved_minutes=float(after[pb]),warnings=warnings)
        except ValueError as exc:
            return dict(**labels,status="excluded",reason=str(exc),simulation=method,team_id=ta,outgoing_id=pa,incoming_id=pb,partner_id=tb,
                        outgoing_player=e.data.names[pa],incoming_player=e.data.names[pb],pre_quality=np.nan,post_quality=np.nan,predicted_change=np.nan)

    def assess_handoff(self,handoff,simulation=None):
        return self.assess_trade(*handoff["simulation_args"],simulation=simulation,as_of_date=handoff["as_of_date"])

    def rank_recommendations(self,recommendations,simulation=None):
        if pd.Timestamp(recommendations["as_of_date"])!=self.engine.as_of_date:raise ValueError("Recommendation snapshot mismatch")
        rows=[];details={}
        for r in recommendations["candidates"].itertuples():
            result=self.assess_trade(r.team_id,r.outgoing_id,r.other_team_id,r.incoming_id,simulation)
            details[r.group_id]=result
            rows.append({k:v for k,v in result.items() if k not in ["before_rotation","after_rotation"]}|dict(candidate_id=r.group_id))
        table=pd.DataFrame(rows)
        if len(table):
            table=table.sort_values(["predicted_change","candidate_id"],ascending=[False,True],na_position="last").reset_index(drop=True)
            table["rank"]=table.predicted_change.rank(method="min",ascending=False).astype("Int64")
        return dict(model="Model 2",as_of_date=self.engine.as_of_date,simulation=simulation or DEFAULT_SIMULATION,ranked=table,unscorable=table.loc[table.status.ne("supported")].copy() if len(table) else table.copy(),details=details)


def directional_metrics(frame):
    """Strict positive changes improve; zeros are non-improvements, with no tuning."""
    predicted=frame.predicted_change.gt(0)
    actual=frame.actual_elo_change.gt(0)
    tp=int((predicted&actual).sum());fp=int((predicted&~actual).sum())
    tn=int((~predicted&~actual).sum());fn=int((~predicted&actual).sum());n=len(frame)
    divide=lambda a,b:float(a/b) if b else np.nan
    baseline=divide(tp+fn,n)
    return dict(N=n,actual_improvements=tp+fn,predicted_improvements=tp+fp,
                correct_improvements=tp,incorrect_improvements=fp,missed_improvements=fn,
                correct_non_improvements=tn,accuracy=divide(tp+tn,n),precision=divide(tp,tp+fp),
                recall=divide(tp,tp+fn),F1=divide(2*tp,2*tp+fp+fn),specificity=divide(tn,tn+fp),
                unconditional_improvement_rate=baseline,majority_baseline_accuracy=divide(max(tp+fn,tn+fp),n),
                precision_lift_pp=100*(divide(tp,tp+fp)-baseline))


def run_historical_validation(model=None,root=None):
    model=model or Model2(root=root)
    ref=model_1_validation(model.engine)
    eligible=ref["observations"].loc[lambda f:f.incoming_MPG.gt(0)]
    assert len(eligible)==99
    rows=[];details={}
    for r in eligible.itertuples():
        partner=int(ref["windows"].loc[lambda f:f.group_id.eq(r.group_id)&f.team_id.ne(r.team_id)].team_id.iloc[0])
        for method in SIMULATIONS:
            result=model.assess_trade(r.team_id,r.outgoing_id,partner,r.incoming_id,method,r.trade_date)
            details[(r.group_id,r.team_id,method)]=result
            rows.append({k:v for k,v in result.items() if k not in ["before_rotation","after_rotation"]}|dict(group_id=r.group_id,trade_date=r.trade_date,actual_elo_change=r.elo_change,model1_recommended=bool(r.favorable)))
    observations=pd.DataFrame(rows)
    supported=observations.status.eq("supported")
    observations["predicted_improvement"]=observations.predicted_change.gt(0).where(supported).astype("boolean")
    observations["actual_improvement"]=observations.actual_elo_change.gt(0)
    predicted=observations.predicted_improvement.fillna(False).astype(bool)
    actual=observations.actual_improvement
    observations["directional_outcome"]=np.select([supported&predicted&actual,supported&predicted&~actual,
          supported&~predicted&~actual,supported&~predicted&actual],["TP","FP","TN","FN"],default="Unavailable")
    counts=observations.groupby(["group_id","team_id"]).status.apply(lambda s:s.eq("supported").all())
    common=set(counts.index[counts])
    observations["common"]=list(zip(observations.group_id,observations.team_id));observations["common"]=observations.common.map(lambda k:k in common)
    tables=[];directional=[];ranked=[]
    for population in ["Available","Common"]:
        for method in SIMULATIONS:
            f=observations.loc[observations.simulation.eq(method)&observations.status.eq("supported")&(observations.common if population=="Common" else True)].copy()
            directional.append(dict(population=population,simulation=method,**directional_metrics(f)))
            rho=p=tau=pt=np.nan
            if len(f)>=3 and f.predicted_change.nunique()>1 and f.actual_elo_change.nunique()>1:
                rho,p=spearmanr(f.predicted_change,f.actual_elo_change);tau,pt=kendalltau(f.predicted_change,f.actual_elo_change)
            tables.append(dict(population=population,simulation=method,N=len(f),Spearman=rho,Spearman_p=p,Kendall=tau,Kendall_p=pt))
            f["population"]=population;f["predicted_rank"]=f.predicted_change.rank(method="average",ascending=False);f["actual_rank"]=f.actual_elo_change.rank(method="average",ascending=False)
            ranked.append(f)
    return dict(comparison=pd.DataFrame(directional),directional_comparison=pd.DataFrame(directional),
                ranking_comparison=pd.DataFrame(tables),observations=observations,
                ranked_observations=pd.concat(ranked,ignore_index=True),details=details,
                exclusions=observations.loc[observations.status.ne("supported")].groupby(["simulation","reason"]).size().rename("N").reset_index(),
                initial_N=99,common_N=len(common),model=model,model1_validation=ref)


def run_combined_validation(results=None,model=None,root=None):
    """Validation-only conjunction; never changes production recommendations.

    Pass fresh standalone results to reuse their simulations and Elo outcomes.
    Coverage abstentions remain separate from nonpositive quality predictions.
    """
    results=results if results is not None else run_historical_validation(model,root)
    all_sides=results["observations"].copy()
    eligible=all_sides.status.eq("supported")
    f=all_sides.loc[eligible].copy()
    rows=[]
    masks={"Model 1":f.model1_recommended,"Model 2":f.predicted_change.gt(0),
           "Combined":f.model1_recommended&f.predicted_change.gt(0)}
    for name,mask in masks.items():
        temp=f.copy();temp["predicted_change"]=np.where(mask,1.,0.)
        metrics=directional_metrics(temp)
        rows.append(dict(approach=name,**metrics,recommendation_coverage=metrics["predicted_improvements"]/len(f)))
    actual=all_sides.actual_elo_change.gt(0)
    positive=all_sides.predicted_change.gt(0)
    m1=all_sides.model1_recommended
    unknown=~eligible&m1
    operational=[]
    for name,mask,abstain in [("Model 1",m1,pd.Series(False,index=all_sides.index)),
                             ("Model 2",eligible&positive,~eligible),
                             ("Combined",eligible&m1&positive,unknown)]:
        tp=int((mask&actual).sum());count=int(mask.sum())
        operational.append(dict(approach=name,N=len(all_sides),actual_improvements=int(actual.sum()),
            recommended=count,correct=tp,incorrect=count-tp,missed_improvements=int(actual.sum())-tp,
            recall=tp/actual.sum(),coverage_abstentions=int(abstain.sum()),successful_coverage_abstentions=int((abstain&actual).sum())))
    ranking=[];ranked=[]
    for name,mask in [("Scorable Model 1 recommendations",f.model1_recommended),
                      ("Combined positive recommendations",f.model1_recommended&f.predicted_change.gt(0))]:
        g=f.loc[mask].copy();rho=p=tau=pt=np.nan
        if len(g)>=3 and g.predicted_change.nunique()>1 and g.actual_elo_change.nunique()>1:
            rho,p=spearmanr(g.predicted_change,g.actual_elo_change);tau,pt=kendalltau(g.predicted_change,g.actual_elo_change)
        ranking.append(dict(recommendation_set=name,N=len(g),Spearman=rho,Spearman_p=p,Kendall=tau,Kendall_p=pt))
        g["recommendation_set"]=name;g["predicted_rank"]=g.predicted_change.rank(method="average",ascending=False)
        g["actual_rank"]=g.actual_elo_change.rank(method="average",ascending=False)
        ranked.append(g.sort_values("predicted_change",ascending=False))
    removed=eligible&m1&~positive
    return dict(comparison=pd.DataFrame(rows),operational=pd.DataFrame(operational),
        ranking=pd.DataFrame(ranking),ranked_observations=pd.concat(ranked,ignore_index=True),
        unscorable_model1=all_sides.loc[unknown].copy(),
        removed_negative=all_sides.loc[removed].copy(),
        missed_decomposition=dict(model1_rejected=int((~m1&actual).sum()),
            coverage_abstained=int((unknown&actual).sum()),negative_model2=int((removed&actual).sum())))


def validation_figures(results,directory):
    import matplotlib
    matplotlib.use("Agg",force=True)
    import matplotlib.pyplot as plt
    directory=Path(directory);directory.mkdir(parents=True,exist_ok=True)
    r=results["directional_comparison"].loc[lambda f:f.population.eq("Available")].iloc[0]
    matrix=np.array([[r.correct_non_improvements,r.incorrect_improvements],[r.missed_improvements,r.correct_improvements]],dtype=int)
    fig,ax=plt.subplots(figsize=(5,4));ax.imshow(matrix,cmap="Blues",vmin=0,vmax=r.N)
    for i in range(2):
        for j in range(2):ax.text(j,i,str(matrix[i,j]),ha="center",va="center",fontsize=17)
    ax.set_xticks([0,1],["No improvement","Improvement"]);ax.set_yticks([0,1],["No improvement","Improvement"])
    ax.set(title=f"Model 2: directional validation, N={int(r.N)}",xlabel="Predicted",ylabel="Actual Elo")
    fig.tight_layout();fig.savefig(directory/"model_2_directional_confusion.png",dpi=160);plt.close(fig)
    f=results["ranked_observations"].loc[lambda x:x.population.eq("Available")]
    fig,ax=plt.subplots(figsize=(5,4));ax.scatter(f.predicted_rank,f.actual_rank,alpha=.7)
    ax.set(title=f"Model 2: predicted versus actual ranks, N={len(f)}",xlabel="Predicted quality-change rank",ylabel="Actual Elo-change rank")
    fig.tight_layout();fig.savefig(directory/"model_2_rank_scatter.png",dpi=160);plt.close(fig)

if __name__=="__main__":
    import argparse,sys
    if hasattr(sys.stdout,"reconfigure"):sys.stdout.reconfigure(encoding="utf-8")
    parser=argparse.ArgumentParser();parser.add_argument("--root",type=Path);parser.add_argument("--figures",type=Path)
    args=parser.parse_args();r=run_historical_validation(root=args.root)
    print("Primary: directional improvement")
    print(r["directional_comparison"].loc[lambda f:f.population.eq("Available")].fillna("Unavailable").to_string(index=False))
    print("Secondary: ranking")
    print(r["ranking_comparison"].loc[lambda f:f.population.eq("Available")].fillna("Unavailable").to_string(index=False))
    print("Individual historical outcomes (TP/FP/TN/FN; unavailable predictions are excluded)")
    columns=["simulation","trade_date","team_id","outgoing_player","incoming_player","pre_quality","post_quality","predicted_change","actual_elo_change","predicted_improvement","actual_improvement","directional_outcome","status","reason"]
    print(r["observations"][columns].to_string(index=False))
    print(r["observations"].groupby(["simulation","status","reason"]).size().to_string())
    if args.figures:validation_figures(r,args.figures)
