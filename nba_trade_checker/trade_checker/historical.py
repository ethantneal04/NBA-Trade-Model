"""Season-aware, conservative historical trade *salary screen*.

Uses public season-summary salary/payroll tables, NOT date-specific cap sheets.
NEVER returns ELIGIBLE on these sources alone. The estimate is informative;
it is not a substitute for a complete historical CBA or trade-date accounting.

The existing check_trade() in checker.py remains the separate verified-data
2026-27 implementation. No changes to that interface are required.
"""
from __future__ import annotations
from dataclasses import dataclass
from fractions import Fraction

@dataclass(frozen=True)
class HistoricalFinance:
    season_end_year: int
    cap: int
    tax: int
    first_apron: int | None = None
    second_apron: int | None = None

@dataclass(frozen=True)
class HistoricalPlayer:
    player_id: str
    name: str
    team_id: str
    team: str
    salary: int | None
    salary_match_status: str = 'unmatched'

@dataclass(frozen=True)
class HistoricalTeam:
    team_id: str
    name: str
    payroll: int | None


def _legacy_match(outgoing: int, incoming: int, post_payroll: int | None,
                  tax: int, season_end_year: int) -> dict:
    # Based on 2011 and 2017 CBA non-taxpayer/taxpayer trade exception
    # formulae. This omits cap room, existing TPEs, BYC and special rules.
    if post_payroll is None:
        return {'method':'legacy_threshold_unknown', 'passes_estimate':None,
                'estimated_max_incoming':None}
    taxpayer = post_payroll > tax  # only a proxy: snapshot payroll != team salary
    if taxpayer:
        max_incoming = (outgoing * 125) // 100 + 100_000
        method='legacy_taxpayer_125pct_plus_100k'
    else:
        factor = 150 if season_end_year <= 2017 else 175
        expanded = min((outgoing * factor)//100 + 100_000, outgoing+5_000_000)
        max_incoming = max(expanded, (outgoing*125)//100+100_000)
        method=f'legacy_nontaxpayer_{factor}pct_band'
    return {'method':method, 'estimated_max_incoming':max_incoming,
            'passes_estimate':incoming <= max_incoming,
            'estimated_taxpayer':taxpayer}


def _modern_match(outgoing:int,incoming:int,post_payroll:int|None,
                  rules:HistoricalFinance)->dict:
    if post_payroll is None or rules.first_apron is None:
        return {'method':'modern_apron_unknown','passes_estimate':None,
                'estimated_max_incoming':None}
    # 2023-24 had transitional matching provisions. Don't apply the
    # fully-phased-in 2024-25+ formula to that season.
    if rules.season_end_year == 2024:
        return {'method':'2023_24_transition_not_implemented',
                'passes_estimate':None,'estimated_max_incoming':None}
    allowance=250_000 if post_payroll<=rules.first_apron else 0
    standard=outgoing+allowance
    if post_payroll <= rules.first_apron:
        reference_cap = 136_021_000
        flat = Fraction(7_500_000 * rules.cap,reference_cap)
        expanded=max(min(Fraction(2*outgoing+allowance),Fraction(outgoing)+flat),
                     Fraction(5*outgoing,4)+allowance)
        maximum=max(Fraction(standard),expanded)
        method='modern_standard_or_expanded_proxy'
    else:
        maximum=Fraction(standard)
        method='modern_standard_only_proxy'
    return {'method':method,'estimated_max_incoming':int(maximum),
            'passes_estimate':Fraction(incoming)<=maximum,
            'estimated_above_first_apron':post_payroll>rules.first_apron}


def screen_historical_trade(a:HistoricalPlayer,b:HistoricalPlayer,
                            team_a:HistoricalTeam,team_b:HistoricalTeam,
                            rules:HistoricalFinance)->dict:
    """Check approximate salary match for both sides; always require review.

    Historical tables are annual snapshots and cannot prove trade-date legality.
    The only possible statuses are INELIGIBLE (invalid structure, not a CBA
    determination) and NEEDS_REVIEW. ``salary_screen`` can be PASS, FAIL, UNKNOWN.
    """
    errors=[]
    if a.player_id==b.player_id or a.team_id==b.team_id:
        errors.append('Same player/team cannot form a two-team player swap')
    if a.team_id!=team_a.team_id or b.team_id!=team_b.team_id:
        errors.append('Player and team IDs disagree')
    results={}
    notes=['Historical season-end salaries/payrolls are not trade-date verified.',
           'No signing moratoria, consent, existing trade exceptions or special contract treatment verified.',
           'Salary matching is an approximation; failure may be legal using cap room or other exceptions.',
           'Do not interpret this as NBA trade eligibility.']
    for team, outgoing, incoming in ((team_a,a,b),(team_b,b,a)):
        if (outgoing.salary is None or incoming.salary is None or team.payroll is None
            or outgoing.salary_match_status!='matched_name_team_season'
            or incoming.salary_match_status!='matched_name_team_season'):
            results[team.team_id]={'method':'unverified_salary_or_payroll',
                                   'passes_estimate':None,'estimated_max_incoming':None}
            continue
        post=team.payroll-outgoing.salary+incoming.salary
        if rules.season_end_year<=2023:
            estimate=_legacy_match(outgoing.salary,incoming.salary,post,rules.tax,rules.season_end_year)
        else:
            estimate=_modern_match(outgoing.salary,incoming.salary,post,rules)
        results[team.team_id]={**estimate,'snapshot_payroll':team.payroll,
                               'estimated_post_swap_payroll':post,
                               'outgoing_salary':outgoing.salary,'incoming_salary':incoming.salary}
    states=[x['passes_estimate'] for x in results.values()]
    screen='FAIL' if False in states else ('UNKNOWN' if None in states else 'PASS')
    return {'status':'INELIGIBLE' if errors else 'NEEDS_REVIEW',
            'salary_screen':screen,'season_end_year':rules.season_end_year,
            'team_checks':results,'failures':errors,'notes':notes}
