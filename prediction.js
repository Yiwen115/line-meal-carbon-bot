'use strict';
// 下一餐總廚餘量預測原型，純函式不碰網路
// 只用整桶總重、供餐量、人數與菜單，不假裝有分類秤重資料
// 歷史平均是基準，AI預測是可解釋的加權規則模型，不是生成式AI，也不是已驗證的機器學習成效
// 資料不足時明說低信心與示範假設，不把示範數字冒充實測成果

function round3(n) { return n == null || !Number.isFinite(n) ? null : Math.round(n * 1000) / 1000; }
function mean(xs) { return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null; }
function sd(xs) {
  if (xs.length < 2) return null;
  const m = mean(xs);
  return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1));
}
function recordTotalKg(r) {
  if (!r) return null;
  if (Number.isFinite(Number(r.totalKg)) && r.totalKg != null) return Number(r.totalKg);
  // 相容舊版分類紀錄，只取總和供遷移，正式新紀錄一律用整桶總重
  if (r.kg && typeof r.kg === 'object') {
    const vals = Object.values(r.kg).map(Number);
    if (vals.length && vals.every(Number.isFinite)) return vals.reduce((a, b) => a + b, 0);
  }
  return null;
}
function validRecord(r) {
  const totalKg = recordTotalKg(r);
  return r && Number(r.people) > 0 && totalKg != null && totalKg >= 0;
}
function normalizeRecord(r) {
  if (!validRecord(r)) return null;
  const totalKg = recordTotalKg(r);
  const people = Number(r.people);
  const supplyKg = Number(r.supplyKg) > 0 ? Number(r.supplyKg) : null;
  return {
    date: r.date || null, menu: r.menu || '未填菜單', source: r.source || null,
    people, supplyKg, totalKg,
    perPersonTotalKg: totalKg / people,
    leftoverRate: supplyKg ? totalKg / supplyKg : null,
    photoTaken: !!r.photoTaken, photoCategory: r.photoCategory || null,
    photoShare: r.photoShare == null ? null : Number(r.photoShare),
    selfRating: r.selfRating || null, satiety: r.satiety || null, demo: !!r.demo,
  };
}

// 依日期排序做擴展視窗回測，每次只用該餐以前資料預測該餐，避免資料洩漏
function backtest(records, options = {}) {
  const rows = records.map(normalizeRecord).filter(Boolean)
    .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
  const errors = { baseline: [], model: [] };
  const details = [];
  for (let i = 1; i < rows.length; i++) {
    const train = rows.slice(0, i), actual = rows[i];
    const p = predictNextMeal(train, {
      people: actual.people, supplyKg: actual.supplyKg, menu: actual.menu, date: actual.date,
    }, { ...options, skipBacktest: true });
    const baselineError = Math.abs(p.baseline.totalKg - actual.totalKg);
    const modelError = Math.abs(p.model.totalKg - actual.totalKg);
    errors.baseline.push(baselineError); errors.model.push(modelError);
    details.push({
      date: actual.date, menu: actual.menu, trainCount: train.length,
      actualTotalKg: round3(actual.totalKg),
      baselineTotalKg: p.baseline.totalKg, modelTotalKg: p.model.totalKg,
      baselineAbsoluteErrorKg: round3(baselineError), modelAbsoluteErrorKg: round3(modelError),
    });
  }
  const baselineMaeKg = errors.baseline.length ? round3(mean(errors.baseline)) : null;
  const modelMaeKg = errors.model.length ? round3(mean(errors.model)) : null;
  return {
    method: '依日期擴展視窗回測，只用過去餐次預測下一餐整桶總重',
    testCount: details.length, baselineMaeKg, modelMaeKg,
    better: baselineMaeKg == null ? null : modelMaeKg < baselineMaeKg ? 'AI加權模型' : modelMaeKg > baselineMaeKg ? '歷史平均基準' : '相同',
    details,
  };
}

function confidenceFor(records, rates) {
  const n = records.length;
  const m = mean(rates), s = sd(rates);
  const cv = m > 0 && s != null ? s / m : null;
  let level = '低', score = 0.25;
  if (n >= 10 && cv != null && cv <= 0.35) { level = '高'; score = 0.8; }
  else if (n >= 5 && (cv == null || cv <= 0.6)) { level = '中'; score = 0.58; }
  else if (n >= 3) { level = '中低'; score = 0.42; }
  return {
    level, score, dataCount: n, coefficientOfVariation: round3(cv),
    note: n < 3 ? '資料少於3餐，只能當初步估計，不能宣稱預測準確'
      : n < 10 ? '資料仍少，預測區間要一起看，累積餐次後再驗證'
      : '仍須用未參與訓練的餐次持續驗證',
  };
}

function predictNextMeal(inputRecords, target = {}, options = {}) {
  const records = (inputRecords || []).map(normalizeRecord).filter(Boolean)
    .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
  const people = Number(target.people) > 0 ? Number(target.people) : (records.length ? records[records.length - 1].people : 30);
  const supplyKg = Number(target.supplyKg) > 0 ? Number(target.supplyKg)
    : (records.length && records[records.length - 1].supplyKg ? records[records.length - 1].supplyKg : 18);
  const menu = target.menu || (records.length ? records[records.length - 1].menu : '示範菜單');
  const demo = !records.length || records.every(r => r.demo);
  // 沒有真實紀錄時用明確標示的示範資料展示介面，絕不混稱實測
  const usable = records.length ? records : [
    { date: '示範1', menu, people: 30, supplyKg: 18, totalKg: 2.8, demo: true },
    { date: '示範2', menu, people: 30, supplyKg: 18, totalKg: 2.6, demo: true },
    { date: '示範3', menu, people: 30, supplyKg: 17, totalKg: 3.0, demo: true },
  ].map(normalizeRecord);

  const rates = usable.map(r => r.perPersonTotalKg);
  const baselineTotal = round3(mean(rates) * people);
  let weighted = 0, weights = 0;
  usable.forEach((r, idx) => {
    const recency = 1 + idx / Math.max(1, usable.length);
    const sameMenu = r.menu === menu ? 1.6 : 1;
    const w = recency * sameMenu;
    weighted += r.perPersonTotalKg * w; weights += w;
  });
  const supplyPerPersonValues = usable.filter(r => r.supplyKg).map(r => r.supplyKg / r.people);
  const historicalSupplyPerPerson = supplyPerPersonValues.length ? mean(supplyPerPersonValues) : null;
  const targetSupplyPerPerson = supplyKg / people;
  const supplyRatio = historicalSupplyPerPerson > 0 ? targetSupplyPerPerson / historicalSupplyPerPerson : 1;
  const supplyAdjustment = Math.max(0.85, Math.min(1.15, 1 + (supplyRatio - 1) * 0.35));
  const modelRate = weights ? weighted / weights : 0;
  const modelTotal = round3(modelRate * people * supplyAdjustment);
  const spread = sd(rates);
  const halfWidthRate = spread == null ? modelRate * 0.5 : Math.max(spread * 1.28, modelRate * 0.15);
  const interval = {
    lowKg: round3(Math.max(0, (modelRate - halfWidthRate) * people * supplyAdjustment)),
    highKg: round3((modelRate + halfWidthRate) * people * supplyAdjustment),
    method: spread == null ? '只有1餐，示範用正負50%寬區間' : '歷史每人總公斤平均加減1.28倍標準差',
  };
  const reasons = [
    `歷史${usable.length}餐每人總廚餘平均${round3(mean(rates))}公斤`,
    usable.some(r => r.menu === menu) ? `含同菜單${menu}紀錄並提高權重` : `沒有同菜單${menu}紀錄，信心較低`,
    `每人供餐量調整係數${round3(supplyAdjustment)}`,
    '整桶總重含湯和骨頭果皮，菜單差異會影響比較',
  ];
  const confidence = confidenceFor(usable, rates);
  const result = {
    title: 'AI預測下一餐', demo, dataLabel: demo ? '示範資料，非實測成果' : '依已輸入的整桶總重紀錄估計',
    modelName: 'AI加權規則模型原型', baselineName: '歷史平均基準',
    target: { date: target.date || null, menu, people, supplyKg },
    dataCount: usable.length, sameMenuCount: usable.filter(r => r.menu === menu).length,
    confidence,
    baseline: { totalKg: baselineTotal, perPersonTotalKg: round3(baselineTotal / people) },
    model: { totalKg: modelTotal, perPersonTotalKg: round3(modelTotal / people), interval, reasons },
    note: '預測的是整桶總廚餘公斤，不是分類秤重，餐盤照片比例只作估算線索',
    backtest: options.skipBacktest ? null : backtest(records),
    warning: demo ? '目前是示範資料，數字只展示算法與介面，不能當競賽實測證據'
      : confidence.dataCount < 3 ? '真實資料少於3餐，預測只能初步參考' : '預測不是保證，下一餐要實際秤整桶總重驗證',
  };
  result.plans = lowCarbonPlans(result, options);
  return result;
}

// 三方案是決策情境比較，改善比例是待驗證的示範假設，不是已證明的減量成效
function lowCarbonPlans(prediction, options = {}) {
  const base = prediction.model.totalKg;
  const people = prediction.target.people;
  const coefficients = options.carbonCoefficients || null;
  const make = (id, name, action, factor, assumption, checks) => {
    const total = round3(base * factor);
    return {
      id, name, action, assumption, assumptionLabel: '示範假設，待實際執行後秤整桶總重驗證',
      predictedTotalKg: total,
      predictedPerPersonTotalKg: round3(total / people),
      changeFromAKg: round3(total - base),
      carbonKgCO2e: null,
      carbonNote: coefficients
        ? '整桶總重不能直接套食材係數，須有食材重量與係數來源才能算碳排'
        : '尚無可靠係數來源，只比較公斤，不宣稱減碳公斤數',
      checks,
    };
  };
  return [
    make('A', '原菜單', '維持原菜單與原供餐方式，當作比較基準', 1, '不調整', ['營養', '成本', '飽足感', '整桶總重']),
    make('B', '惜食改善', '先少拿再加、飯麵與蔬菜水果小份，保留適量續餐', 0.9, '假設整桶總廚餘減少10%', ['不能讓學生吃不飽', '續餐是否方便', '供餐人力', '整桶總重']),
    make('C', '低碳菜單', '與營養師確認後，測試當季食材或較低碳蛋白質替代並保留份量選擇', 0.85, '假設整桶總廚餘減少15%', ['營養是否足夠', '成本', '學生接受度', '碳排係數來源', '飽足感']),
  ];
}

function evaluatePrediction(prediction, actualRecord) {
  const actual = normalizeRecord(actualRecord);
  if (!prediction || !actual) return null;
  const actualTotalKg = round3(actual.totalKg);
  const baselineAbsoluteErrorKg = round3(Math.abs(prediction.baseline.totalKg - actualTotalKg));
  const modelAbsoluteErrorKg = round3(Math.abs(prediction.model.totalKg - actualTotalKg));
  return {
    date: actual.date, menu: actual.menu, people: actual.people, supplyKg: actual.supplyKg,
    actualTotalKg, baselineTotalKg: prediction.baseline.totalKg, modelTotalKg: prediction.model.totalKg,
    baselineAbsoluteErrorKg, modelAbsoluteErrorKg,
    better: modelAbsoluteErrorKg < baselineAbsoluteErrorKg ? 'AI加權模型' : modelAbsoluteErrorKg > baselineAbsoluteErrorKg ? '歷史平均基準' : '相同',
    note: '單餐誤差不能證明模型普遍較好，要累積多餐算MAE',
  };
}

function predictionText(p) {
  const bt = p.backtest && p.backtest.testCount
    ? `回測MAE，歷史平均${p.backtest.baselineMaeKg.toFixed(2)}公斤，AI加權模型${p.backtest.modelMaeKg.toFixed(2)}公斤，測試${p.backtest.testCount}餐，較好的是${p.backtest.better}`
    : '回測MAE，資料不足，至少要2餐才能開始依日期回測';
  return `AI預測下一餐，${p.dataLabel}\n下一餐菜單${p.target.menu}，人數${p.target.people}人，供餐量${p.target.supplyKg}公斤\n資料筆數${p.dataCount}餐，同菜單${p.sameMenuCount}餐，信心${p.confidence.level}，${p.confidence.note}\n\n整桶總廚餘，歷史平均${p.baseline.totalKg.toFixed(2)}公斤，AI預測${p.model.totalKg.toFixed(2)}公斤，區間${p.model.interval.lowKg.toFixed(2)}到${p.model.interval.highKg.toFixed(2)}公斤\n每人總廚餘，歷史平均${p.baseline.perPersonTotalKg.toFixed(2)}公斤，AI預測${p.model.perPersonTotalKg.toFixed(2)}公斤\n${p.note}\n${bt}\n${p.warning}`;
}
function plansText(p) {
  const lines = p.plans.map(plan => `${plan.id} ${plan.name}，${plan.action}\n預估整桶總廚餘${plan.predictedTotalKg.toFixed(2)}公斤，每人${plan.predictedPerPersonTotalKg.toFixed(2)}公斤，較A${plan.changeFromAKg > 0 ? '+' : ''}${plan.changeFromAKg.toFixed(2)}公斤\n${plan.assumptionLabel}，${plan.assumption}\n碳排，${plan.carbonNote}\n要檢查，${plan.checks.join('、')}`).join('\n\n');
  return `低碳三方案比較，${p.dataLabel}\n先選方案再實際執行，下一餐秤整桶總重驗證，不能只看模擬就宣稱有效\n\n${lines}`;
}

module.exports = { normalizeRecord, predictNextMeal, lowCarbonPlans, backtest, evaluatePrediction, predictionText, plansText, recordTotalKg };
