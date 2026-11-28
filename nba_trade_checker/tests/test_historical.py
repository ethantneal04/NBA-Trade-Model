from trade_checker import (HistoricalFinance,HistoricalPlayer,HistoricalTeam,
                           screen_historical_trade)

def test_legacy_salary_screen_pass_never_eligible():
    r=HistoricalFinance(2020,109_140_000,132_627_000,138_928_000)
    a=HistoricalPlayer('1','One','A','A',10_000_000,'matched_name_team_season')
    b=HistoricalPlayer('2','Two','B','B',12_000_000,'matched_name_team_season')
    result=screen_historical_trade(a,b,HistoricalTeam('A','A',110_000_000),
                                   HistoricalTeam('B','B',110_000_000),r)
    assert result['salary_screen']=='PASS'
    assert result['status']=='NEEDS_REVIEW'

def test_missing_contract_remains_unknown():
    r=HistoricalFinance(2020,109_140_000,132_627_000)
    a=HistoricalPlayer('1','One','A','A',None)
    b=HistoricalPlayer('2','Two','B','B',12_000_000,'matched_name_team_season')
    result=screen_historical_trade(a,b,HistoricalTeam('A','A',100_000_000),
                                   HistoricalTeam('B','B',100_000_000),r)
    assert result['salary_screen']=='UNKNOWN'
    assert result['status']=='NEEDS_REVIEW'

def test_2024_transition_not_misclassified():
    r=HistoricalFinance(2024,136_021_000,165_294_000,172_346_000,182_794_000)
    a=HistoricalPlayer('1','One','A','A',10_000_000,'matched_name_team_season')
    b=HistoricalPlayer('2','Two','B','B',12_000_000,'matched_name_team_season')
    result=screen_historical_trade(a,b,HistoricalTeam('A','A',150_000_000),
                                   HistoricalTeam('B','B',150_000_000),r)
    assert result['salary_screen']=='UNKNOWN'

def test_salary_screen_fail_is_not_certified_illegal():
    r=HistoricalFinance(2020,109_140_000,132_627_000)
    a=HistoricalPlayer('1','One','A','A',1_000_000,'matched_name_team_season')
    b=HistoricalPlayer('2','Two','B','B',25_000_000,'matched_name_team_season')
    result=screen_historical_trade(a,b,HistoricalTeam('A','A',110_000_000),
                                   HistoricalTeam('B','B',110_000_000),r)
    assert result['salary_screen']=='FAIL'
    assert result['status']=='NEEDS_REVIEW'
