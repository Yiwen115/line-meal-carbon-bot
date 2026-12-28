'use strict';
// 教師儀表板資料接口，純函式，輸入 sessions Map 或陣列，輸出彙總 JSON 與 CSV
const { CATEGORIES, EDIBLE, edibleTotal, accountTotals, pendingTask } = require('./game');

function round2(n) { return n == null ? null : Math.round(n * 100) / 100; }
function perPerson(kg, people) { return kg && people ? round2(edibleTotal(kg) / people) : null; }
function sessionRow(key, s) {
  const before = perPerson(s.weighing, s.people);
  const after = perPerson(s.nextWeighing, s.nextPeople);
  return {
    id: key, classCode: s.classCode || null, group: s.group, role: s.role, roles: s.roles || [], mode: s.mode, state: s.state,
    source: s.source || null, nextSource: s.nextSource || null, manualTakeover: !!s.manualTakeover,
    takeoverReason: s.takeoverReason || null, failureReason: s.failureReason || null, culprits: s.culprits || [],
    weighingGrams: s.weighingGrams || null, nextWeighingGrams: s.nextWeighingGrams || null,
    pendingTask: pendingTask(s), vote: s.vote, culprit: s.culprit,
    voteHit: s.vote && s.culprit ? s.vote === s.culprit : null,
    date: s.date, menu: s.menu, people: s.people, supplyKg: s.supplyKg,
    kg: s.weighing, edibleKg: s.weighing ? round2(edibleTotal(s.weighing)) : null,
    perPersonKg: before, commitment: s.commitment,
    nextDate: s.nextDate, nextMenu: s.nextMenu, nextPeople: s.nextPeople, nextSupplyKg: s.nextSupplyKg,
    nextKg: s.nextWeighing, nextPerPersonKg: after,
    improvementKg: before != null && after != null ? round2(before - after) : null,
    improved: before != null && after != null ? after < before : null,
    qualityIssues: s.qualityIssues || [], answers: s.answers || [], badges: s.badges || [],
    menuClue: s.menuClue || null, answerRound: s.answerRound || 0, causes: s.causes || [], evidence: s.evidence || [],
    cannotJudge: !!s.cannotJudge, satiety: s.satiety || null, replayWillingness: s.replayWillingness || null,
    ending: s.ending || null, startedAt: s.startedAt || null, completedAt: s.completedAt || null,
    completed: s.state === 'done',
    accounts: s.weighing ? { solidEdibleKg: round2(accountTotals(s.weighing, s.people).solidEdibleKg), liquidKg: round2(accountTotals(s.weighing, s.people).liquidKg), inedibleKg: round2(accountTotals(s.weighing, s.people).inedibleKg) } : null,
    nextAccounts: s.nextWeighing ? { solidEdibleKg: round2(accountTotals(s.nextWeighing, s.nextPeople).solidEdibleKg), liquidKg: round2(accountTotals(s.nextWeighing, s.nextPeople).liquidKg), inedibleKg: round2(accountTotals(s.nextWeighing, s.nextPeople).inedibleKg) } : null,
    audit: s.audit || [], updatedAt: s.updatedAt || null,
  };
}
function buildDashboard(sessions, classCode) {
  let entries = sessions instanceof Map ? [...sessions.entries()] : sessions.map((s, i) => [String(i), s]);
  // 權限隔離，帶加入碼只回該場次資料，不帶則回全部給持教師權杖者
  if (classCode) entries = entries.filter(([, s]) => s.classCode === classCode);
  const rows = entries.map(([k, s]) => sessionRow(k, s));
  const weighed = rows.filter(r => r.perPersonKg != null);
  const finished = rows.filter(r => r.improved != null);
  const withCommitment = rows.filter(r => r.commitment);
  const voteCount = {}, culpritCount = {}, causeCount = {}, satietyCount = {}, replayCount = {};
  for (const r of rows) {
    if (r.vote) voteCount[r.vote] = (voteCount[r.vote] || 0) + 1;
    for (const c of (r.culprits && r.culprits.length ? r.culprits : (r.culprit ? [r.culprit] : []))) culpritCount[c] = (culpritCount[c] || 0) + 1;
    for (const c of r.causes || []) causeCount[c] = (causeCount[c] || 0) + 1;
    if (r.cannotJudge) causeCount['證據不足無法判定'] = (causeCount['證據不足無法判定'] || 0) + 1;
    if (r.satiety) satietyCount[r.satiety] = (satietyCount[r.satiety] || 0) + 1;
    if (r.replayWillingness) replayCount[r.replayWillingness] = (replayCount[r.replayWillingness] || 0) + 1;
  }
  const started = rows.filter(r => r.group);
  const completedRows = rows.filter(r => r.completed);
  const replayRows = rows.filter(r => r.replayWillingness);
  const categoryTotals = {};
  for (const c of CATEGORIES) categoryTotals[c] = round2(rows.reduce((sum, r) => sum + ((r.kg && r.kg[c]) || 0), 0));
  return {
    generatedAt: new Date().toISOString(), classCode: classCode || null,
    summary: {
      sessions: rows.length,
      weighedGroups: weighed.length,
      avgPerPersonKg: weighed.length ? round2(weighed.reduce((a, r) => a + r.perPersonKg, 0) / weighed.length) : null,
      commitmentRate: withCommitment.length ? round2(finished.length / withCommitment.length) : null,
      improvedGroups: finished.filter(r => r.improved).length,
      finishedGroups: finished.length,
      paperModeSessions: rows.filter(r => r.mode === 'paper').length,
      startedGroups: started.length,
      completedGroups: completedRows.length,
      completionRate: started.length ? round2(completedRows.length / started.length) : null,
      replayWillingnessRate: replayRows.length ? round2(replayRows.filter(r => r.replayWillingness === '想再玩一次').length / replayRows.length) : null,
      cannotJudgeGroups: rows.filter(r => r.cannotJudge).length,
    },
    categoryTotals, voteCount, culpritCount, causeCount, satietyCount, replayCount,
    misconceptions: rows.filter(r => r.voteHit === false).map(r => ({ group: r.group, vote: r.vote, culprit: r.culprit })),
    rows,
  };
}
function csvCell(v) {
  if (v == null) return '';
  const text = Array.isArray(v) ? v.join('；') : String(v);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}
function toCSV(sessions, classCode) {
  const { rows } = buildDashboard(sessions, classCode);
  const header = ['場次加入碼', '組別', '角色', '模式', '狀態', '未完成任務', '投票預測', '真兇分類', '剩食來源', '日期', '菜單', '人數', '供餐量公斤',
    ...CATEGORIES.map(c => `${c}公斤`), '可食帳公斤', '液體帳湯醬公斤', '不可食帳骨頭果皮公斤', '每人可食公斤', '多重真兇', '證據不足無法判定', '承諾做法',
    '下一餐日期', '下一餐菜單', '下一餐人數', '下一餐供餐量公斤', ...CATEGORIES.map(c => `下一餐${c}公斤`),
    '下一餐每人可食公斤', '每人改善公斤', '是否改善', '飽足感', '第二次意願', '結局', '是否完成', '失敗原因', '人工接手', '接手原因', '品質提醒', '更新時間'];
  const lines = rows.map(r => [
    r.classCode, r.group, r.role, r.mode === 'paper' ? '紙本代輸入' : 'LINE', r.state, r.pendingTask, r.vote, r.culprit, r.source,
    r.date, r.menu, r.people, r.supplyKg,
    ...CATEGORIES.map(c => r.kg ? r.kg[c] : null), r.accounts ? r.accounts.solidEdibleKg : null, r.accounts ? r.accounts.liquidKg : null, r.accounts ? r.accounts.inedibleKg : null, r.perPersonKg, r.cannotJudge ? '證據不足無法判定' : r.causes, r.cannotJudge ? '是' : '否', r.commitment,
    r.nextDate, r.nextMenu, r.nextPeople, r.nextSupplyKg,
    ...CATEGORIES.map(c => r.nextKg ? r.nextKg[c] : null),
    r.nextPerPersonKg, r.improvementKg, r.improved == null ? '' : (r.improved ? '是' : '否'), r.satiety, r.replayWillingness, r.ending, r.completed ? '是' : '否', r.failureReason, r.manualTakeover ? '是' : '否', r.takeoverReason,
    r.qualityIssues, r.updatedAt,
  ].map(csvCell).join(','));
  return '\uFEFF' + [header.join(','), ...lines].join('\n') + '\n';
}
module.exports = { buildDashboard, toCSV, sessionRow, EDIBLE };
