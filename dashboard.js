'use strict';
// 教師儀表板資料接口，純函式，輸入 sessions Map 或陣列，輸出彙總 JSON 與 CSV
// 切實際版欄位，餐盤拍照估比例、學生自評、整桶總重、供餐量，沒有分類秤重欄位
const { pendingTask } = require('./game');

function round2(n) { return n == null ? null : Math.round(n * 100) / 100; }
function obsRow(obs) {
  if (!obs) return null;
  return {
    photoBefore: !!obs.photoBefore, photoTaken: !!obs.photoTaken, selfReason: obs.selfReason || null, photoCategory: obs.photoCategory || null,
    photoShare: obs.photoShare == null ? null : round2(obs.photoShare),
    selfRating: obs.selfRating || null,
    totalKg: round2(obs.totalKg), totalGrams: obs.totalGrams,
    perPersonTotalKg: round2(obs.perPersonTotalKg),
    leftoverRate: obs.leftoverRate == null ? null : round2(obs.leftoverRate),
    people: obs.people, supplyKg: obs.supplyKg, menu: obs.menu, source: obs.source, date: obs.date,
  };
}
function sessionRow(key, s) {
  const before = s.observation ? s.observation.perPersonTotalKg : null;
  const after = s.nextObservation ? s.nextObservation.perPersonTotalKg : null;
  return {
    id: key, classCode: s.classCode || null, group: s.group, role: s.role, roles: s.roles || [], mode: s.mode, state: s.state,
    source: s.source || null, nextSource: s.nextSource || null, manualTakeover: !!s.manualTakeover,
    takeoverReason: s.takeoverReason || null, failureReason: s.failureReason || null, culprits: s.culprits || [],
    pendingTask: pendingTask(s), vote: s.vote, voteReason: s.voteReason || null, culprit: s.culprit,
    voteHit: s.vote && s.observation && s.observation.photoCategory ? s.vote === s.observation.photoCategory : null,
    date: s.date, menu: s.menu, people: s.people, supplyKg: s.supplyKg,
    observation: obsRow(s.observation),
    totalKg: s.observation ? round2(s.observation.totalKg) : null,
    perPersonTotalKg: before == null ? null : round2(before),
    commitment: s.commitment,
    nextDate: s.nextDate, nextMenu: s.nextMenu, nextPeople: s.nextPeople, nextSupplyKg: s.nextSupplyKg,
    nextObservation: obsRow(s.nextObservation),
    nextTotalKg: s.nextObservation ? round2(s.nextObservation.totalKg) : null,
    nextPerPersonTotalKg: after == null ? null : round2(after),
    improvementKg: before != null && after != null ? round2(before - after) : null,
    improved: before != null && after != null ? after < before : null,
    qualityIssues: s.qualityIssues || [], answers: s.answers || [], badges: s.badges || [],
    fragments: (s.fragments || []).length, monsterHp: s.monsterHp == null ? null : s.monsterHp,
    menuClue: s.menuClue || null, answerRound: s.answerRound || 0, causes: s.causes || [], evidence: s.evidence || [],
    cannotJudge: !!s.cannotJudge, satiety: s.satiety || null, replayWillingness: s.replayWillingness || null,
    ending: s.ending || null, startedAt: s.startedAt || null, completedAt: s.completedAt || null,
    completed: s.state === 'done',
    mealHistoryCount: Array.isArray(s.mealHistory) ? s.mealHistory.length : 0,
    prediction: s.prediction ? {
      demo: !!s.prediction.demo, dataLabel: s.prediction.dataLabel, dataCount: s.prediction.dataCount,
      sameMenuCount: s.prediction.sameMenuCount, confidence: s.prediction.confidence,
      target: s.prediction.target, baseline: s.prediction.baseline, model: s.prediction.model,
      backtest: s.prediction.backtest, plans: s.prediction.plans, warning: s.prediction.warning,
    } : null,
    selfReason: s.selfReason || null, coachAdvice: s.coachAdvice || null, challengeOptions: s.challengeOptions || null,
    personalLedger: s.personalLedger || [], personalLedgerCount: (s.personalLedger || []).length,
    selectedPlan: s.selectedPlan || null,
    predictionEvaluation: s.predictionEvaluation || null,
    audit: s.audit || [], updatedAt: s.updatedAt || null,
  };
}
function buildDashboard(sessions, classCode) {
  let entries = sessions instanceof Map ? [...sessions.entries()] : sessions.map((s, i) => [String(i), s]);
  if (classCode) entries = entries.filter(([, s]) => s.classCode === classCode);
  const rows = entries.map(([k, s]) => sessionRow(k, s));
  const observed = rows.filter(r => r.perPersonTotalKg != null);
  const finished = rows.filter(r => r.improved != null);
  const withCommitment = rows.filter(r => r.commitment);
  const voteCount = {}, photoCategoryCount = {}, causeCount = {}, satietyCount = {}, replayCount = {}, selfRatingCount = {}, selfReasonCount = {};
  for (const r of rows) {
    if (r.vote) voteCount[r.vote] = (voteCount[r.vote] || 0) + 1;
    if (r.observation && r.observation.photoCategory) photoCategoryCount[r.observation.photoCategory] = (photoCategoryCount[r.observation.photoCategory] || 0) + 1;
    if (r.observation && r.observation.selfRating) selfRatingCount[r.observation.selfRating] = (selfRatingCount[r.observation.selfRating] || 0) + 1;
    for (const c of r.causes || []) causeCount[c] = (causeCount[c] || 0) + 1;
    if (r.cannotJudge) causeCount['證據不足無法判定'] = (causeCount['證據不足無法判定'] || 0) + 1;
    if (r.selfReason) selfReasonCount[r.selfReason] = (selfReasonCount[r.selfReason] || 0) + 1;
    if (r.satiety) satietyCount[r.satiety] = (satietyCount[r.satiety] || 0) + 1;
    if (r.replayWillingness) replayCount[r.replayWillingness] = (replayCount[r.replayWillingness] || 0) + 1;
  }
  const predictionRows = rows.filter(r => r.prediction && !r.prediction.demo);
  const backtestRows = predictionRows.filter(r => r.prediction.backtest && r.prediction.backtest.testCount);
  const evaluationRows = rows.filter(r => r.predictionEvaluation);
  const started = rows.filter(r => r.group);
  const completedRows = rows.filter(r => r.completed);
  const replayRows = rows.filter(r => r.replayWillingness);
  return {
    generatedAt: new Date().toISOString(), classCode: classCode || null,
    summary: {
      sessions: rows.length,
      observedGroups: observed.length,
      photoGroups: rows.filter(r => r.observation && r.observation.photoTaken).length,
      avgPerPersonTotalKg: observed.length ? round2(observed.reduce((a, r) => a + r.perPersonTotalKg, 0) / observed.length) : null,
      commitmentRate: withCommitment.length ? round2(finished.length / withCommitment.length) : null,
      improvedGroups: finished.filter(r => r.improved).length,
      finishedGroups: finished.length,
      paperModeSessions: rows.filter(r => r.mode === 'paper').length,
      startedGroups: started.length,
      completedGroups: completedRows.length,
      completionRate: started.length ? round2(completedRows.length / started.length) : null,
      replayWillingnessRate: replayRows.length ? round2(replayRows.filter(r => r.replayWillingness === '想再玩一次').length / replayRows.length) : null,
      cannotJudgeGroups: rows.filter(r => r.cannotJudge).length,
      predictionGroups: predictionRows.length,
      demoPredictionGroups: rows.filter(r => r.prediction && r.prediction.demo).length,
      selectedPlanCounts: rows.reduce((acc, r) => { if (r.selectedPlan) acc[r.selectedPlan] = (acc[r.selectedPlan] || 0) + 1; return acc; }, {}),
      backtestBaselineMaeKg: backtestRows.length ? round2(backtestRows.reduce((a, r) => a + r.prediction.backtest.baselineMaeKg, 0) / backtestRows.length) : null,
      backtestModelMaeKg: backtestRows.length ? round2(backtestRows.reduce((a, r) => a + r.prediction.backtest.modelMaeKg, 0) / backtestRows.length) : null,
      predictionEvaluationGroups: evaluationRows.length,
      evaluationBaselineMaeKg: evaluationRows.length ? round2(evaluationRows.reduce((a, r) => a + r.predictionEvaluation.baselineAbsoluteErrorKg, 0) / evaluationRows.length) : null,
      evaluationModelMaeKg: evaluationRows.length ? round2(evaluationRows.reduce((a, r) => a + r.predictionEvaluation.modelAbsoluteErrorKg, 0) / evaluationRows.length) : null,
    },
    voteCount, photoCategoryCount, selfRatingCount, selfReasonCount, causeCount, satietyCount, replayCount,
    misconceptions: rows.filter(r => r.voteHit === false).map(r => ({ group: r.group, vote: r.vote, photoCategory: r.observation ? r.observation.photoCategory : null })),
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
  const header = ['場次加入碼', '組別', '角色', '模式', '狀態', '未完成任務', '投票預測', '投票理由', '照片估剩最多', '來源', '日期', '菜單', '人數', '供餐量公斤',
    '餐前拍照', '餐後拍照', '照片估比例', '學生自評', '自評原因', 'AI教練建議', '個人碳帳本筆數', '整桶總重公斤', '每人總廚餘公斤', '總桶佔供餐量比例', '多重真兇', '證據不足無法判定', '承諾做法',
    '下一餐日期', '下一餐菜單', '下一餐人數', '下一餐供餐量公斤', '下一餐餐盤拍照', '下一餐照片估剩最多', '下一餐照片估比例', '下一餐學生自評', '下一餐整桶總重公斤',
    '下一餐每人總廚餘公斤', '每人改善公斤', '是否改善', '歷史餐次筆數', '預測資料標示', '預測資料筆數', '預測信心', '歷史平均預測整桶公斤', 'AI預測整桶公斤', 'AI預測區間低公斤', 'AI預測區間高公斤', '回測歷史平均MAE公斤', '回測AI MAE公斤', '回測餐數', '已選低碳方案', 'A原菜單預估整桶公斤', 'B惜食改善預估整桶公斤', 'C低碳菜單預估整桶公斤', '實際整桶公斤', '歷史平均絕對誤差公斤', 'AI絕對誤差公斤', '飽足感', '第二次意願', '結局', '是否完成', '失敗原因', '人工接手', '接手原因', '品質提醒', '更新時間'];
  const lines = rows.map(r => [
    r.classCode, r.group, r.role, r.mode === 'paper' ? '紙本代輸入' : 'LINE', r.state, r.pendingTask, r.vote, r.voteReason,
    r.observation ? r.observation.photoCategory : null, r.source, r.date, r.menu, r.people, r.supplyKg,
    r.observation ? (r.observation.photoBefore ? '有拍' : '沒拍') : null,
    r.observation ? (r.observation.photoTaken ? '有拍' : '沒拍') : null,
    r.observation ? r.observation.photoShare : null,
    r.observation ? r.observation.selfRating : null, r.selfReason, r.coachAdvice, r.personalLedgerCount,
    r.totalKg, r.perPersonTotalKg, r.observation ? r.observation.leftoverRate : null,
    r.cannotJudge ? '證據不足無法判定' : r.causes, r.cannotJudge ? '是' : '否', r.commitment,
    r.nextDate, r.nextMenu, r.nextPeople, r.nextSupplyKg,
    r.nextObservation ? (r.nextObservation.photoTaken ? '有拍' : '沒拍') : null,
    r.nextObservation ? r.nextObservation.photoCategory : null,
    r.nextObservation ? r.nextObservation.photoShare : null,
    r.nextObservation ? r.nextObservation.selfRating : null,
    r.nextTotalKg, r.nextPerPersonTotalKg, r.improvementKg, r.improved == null ? '' : (r.improved ? '是' : '否'),
    r.mealHistoryCount, r.prediction ? r.prediction.dataLabel : null, r.prediction ? r.prediction.dataCount : null,
    r.prediction ? r.prediction.confidence.level : null, r.prediction ? r.prediction.baseline.totalKg : null,
    r.prediction ? r.prediction.model.totalKg : null,
    r.prediction ? r.prediction.model.interval.lowKg : null,
    r.prediction ? r.prediction.model.interval.highKg : null,
    r.prediction && r.prediction.backtest ? r.prediction.backtest.baselineMaeKg : null,
    r.prediction && r.prediction.backtest ? r.prediction.backtest.modelMaeKg : null,
    r.prediction && r.prediction.backtest ? r.prediction.backtest.testCount : null,
    r.selectedPlan,
    ...(r.prediction ? r.prediction.plans.map(plan => plan.predictedTotalKg) : [null, null, null]),
    r.predictionEvaluation ? r.predictionEvaluation.actualTotalKg : null,
    r.predictionEvaluation ? r.predictionEvaluation.baselineAbsoluteErrorKg : null,
    r.predictionEvaluation ? r.predictionEvaluation.modelAbsoluteErrorKg : null, r.satiety, r.replayWillingness, r.ending, r.completed ? '是' : '否', r.failureReason, r.manualTakeover ? '是' : '否', r.takeoverReason,
    r.qualityIssues, r.updatedAt,
  ].map(csvCell).join(','));
  return '\uFEFF' + [header.join(','), ...lines].join('\n') + '\n';
}
module.exports = { buildDashboard, toCSV, sessionRow };
