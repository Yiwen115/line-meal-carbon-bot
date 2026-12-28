'use strict';
// 下一餐剩食預測原型，純函式不碰網路
// 歷史平均是基準，AI預測是可解釋的加權規則模型，不是生成式AI，也不是已驗證的機器學習成效
// 資料不足時明說低信心與示範假設，不把示範數字冒充實測成果
const EDIBLE = ['飯麵', '肉蛋', '蔬菜水果'];
const ALL = [...EDIBLE, '湯醬', '骨頭果皮'];

function round3(n) { return n == null || !Number.isFinite(n) ? null : Math.round(n * 1000) / 1000; }
function mean(xs) { return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null; }
function sd(xs) {
  if (xs.length < 2) return null;
  const m = mean(xs);
  return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1));
}
function validRecord(r) {
  return r && Number(r.people) > 0 && Number(r.supplyKg) > 0 && r.kg && ALL.every(c => Number.isFinite(Number(r.kg[c])) && Number(r.kg[c]) >= 0);
}
function normalizeRecord(r) {
  if (!validRecord(r)) return null;
  const kg = {};
  for (const c of ALL) kg[c] = Number(r.kg[c]);
  return {
    date: r.date || null, menu: r.menu || '未填菜單', source: r.source || null,
    people: Number(r.people), supplyKg: Number(r.supplyKg), kg,
    satiety: r.satiety || null, demo: !!r.demo,
  };
}
function edibleKg(kg) { return EDIBLE.reduce((s, c) => s + Number(kg[c] || 0), 0); }
function perPersonCategory(record, category) { return record.kg[category] / record.people; }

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
    const actualEdible = edibleKg(actual.kg);
    const baselineError = Math.abs(p.baseline.edibleKg - actualEdible);
    const modelError = Math.abs(p.model.edibleKg - actualEdible);
    errors.baseline.push(baselineError); errors.model.push(modelError);
    details.push({
      date: actual.date, menu: actual.menu, trainCount: train.length,
      actualEdibleKg: round3(actualEdible),
      baselineEdibleKg: p.baseline.edibleKg, modelEdibleKg: p.model.edibleKg,
      baselineAbsoluteErrorKg: round3(baselineError), modelAbsoluteErrorKg: round3(modelError),
    });
  }
  const baselineMaeKg = errors.baseline.length ? round3(mean(errors.baseline)) : null;
  const modelMaeKg = errors.model.length ? round3(mean(errors.model)) : null;
  return {
    method: '依日期擴展視窗回測，只用過去餐次預測下一餐',
    testCount: details.length, baselineMaeKg, modelMaeKg,
    better: baselineMaeKg == null ? null : modelMaeKg < baselineMaeKg ? 'AI加權模型' : modelMaeKg > baselineMaeKg ? '歷史平均基準' : '相同',
    details,
  };
}

function confidenceFor(records, categoryRates) {
  const n = records.length;
  const cvValues = EDIBLE.map(c => {
    const xs = categoryRates[c], m = mean(xs), s = sd(xs);
    return m > 0 && s != null ? s / m : null;
  }).filter(v => v != null);
  const avgCv = cvValues.length ? mean(cvValues) : null;
  let level = '低', score = 0.25;
  if (n >= 10 && avgCv != null && avgCv <= 0.35) { level = '高'; score = 0.8; }
  else if (n >= 5 && (avgCv == null || avgCv <= 0.6)) { level = '中'; score = 0.58; }
  else if (n >= 3) { level = '中低'; score = 0.42; }
  return {
    level, score, dataCount: n, averageCoefficientOfVariation: round3(avgCv),
    note: n < 3 ? '資料少於3餐，只能當初步估計，不能宣稱預測準確'
      : n < 10 ? '資料仍少，預測區間要一起看，累積餐次後再驗證'
      : '仍須用未參與訓練的餐次持續驗證',
  };
}

function predictNextMeal(inputRecords, target = {}, options = {}) {
  const records = (inputRecords || []).map(normalizeRecord).filter(Boolean)
    .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
  const people = Number(target.people) > 0 ? Number(target.people) : (records.length ? records[records.length - 1].people : 30);
  const supplyKg = Number(target.supplyKg) > 0 ? Number(target.supplyKg) : (records.length ? records[records.length - 1].supplyKg : 18);
  const menu = target.menu || (records.length ? records[records.length - 1].menu : '示範菜單');
  const demo = !records.length || records.every(r => r.demo);
  // 沒有真實紀錄時用明確標示的示範資料展示介面，絕不混稱實測
  const usable = records.length ? records : [
    { date: '示範1', menu, people: 30, supplyKg: 18, demo: true, kg: { '飯麵': 1.2, '肉蛋': 0.3, '蔬菜水果': 0.7, '湯醬': 0.2, '骨頭果皮': 0.4 } },
    { date: '示範2', menu, people: 30, supplyKg: 18, demo: true, kg: { '飯麵': 1.0, '肉蛋': 0.35, '蔬菜水果': 0.8, '湯醬': 0.25, '骨頭果皮': 0.35 } },
    { date: '示範3', menu, people: 30, supplyKg: 17, demo: true, kg: { '飯麵': 1.4, '肉蛋': 0.25, '蔬菜水果': 0.6, '湯醬': 0.15, '骨頭果皮': 0.45 } },
  ].map(normalizeRecord);

  const categoryRates = {}, baselineKg = {}, modelKg = {}, intervals = {}, reasons = {};
  const targetSupplyPerPerson = supplyKg / people;
  usable.forEach((r, idx) => { r._index = idx; });
  for (const c of ALL) {
    const rates = usable.map(r => perPersonCategory(r, c));
    categoryRates[c] = rates;
    baselineKg[c] = round3(mean(rates) * people);
    // 加權模型，同菜單與較近期紀錄權重較高，再依每人供餐量小幅調整，調整幅度限制避免亂放大
    let weighted = 0, weights = 0;
    usable.forEach((r, idx) => {
      const recency = 1 + idx / Math.max(1, usable.length);
      const sameMenu = r.menu === menu ? 1.6 : 1;
      const w = recency * sameMenu;
      weighted += perPersonCategory(r, c) * w; weights += w;
    });
    const historicalSupplyPerPerson = mean(usable.map(r => r.supplyKg / r.people));
    const supplyRatio = historicalSupplyPerPerson > 0 ? targetSupplyPerPerson / historicalSupplyPerPerson : 1;
    const supplyAdjustment = Math.max(0.85, Math.min(1.15, 1 + (supplyRatio - 1) * 0.35));
    const modelRate = weights ? weighted / weights : 0;
    modelKg[c] = round3(modelRate * people * supplyAdjustment);
    const spread = sd(rates);
    const halfWidthRate = spread == null ? modelRate * 0.5 : Math.max(spread * 1.28, modelRate * 0.15);
    intervals[c] = {
      lowKg: round3(Math.max(0, (modelRate - halfWidthRate) * people * supplyAdjustment)),
      highKg: round3((modelRate + halfWidthRate) * people * supplyAdjustment),
      method: spread == null ? '只有1餐，示範用正負50%寬區間' : '歷史每人公斤平均加減1.28倍標準差',
    };
    reasons[c] = [
      `歷史${usable.length}餐每人平均${round3(mean(rates))}公斤`,
      usable.some(r => r.menu === menu) ? `含同菜單${menu}紀錄並提高權重` : `沒有同菜單${menu}紀錄，信心較低`,
      `每人供餐量調整係數${round3(supplyAdjustment)}`,
    ];
  }
  const baselineEdible = round3(EDIBLE.reduce((s, c) => s + baselineKg[c], 0));
  const modelEdible = round3(EDIBLE.reduce((s, c) => s + modelKg[c], 0));
  const confidence = confidenceFor(usable, categoryRates);
  const result = {
    title: 'AI預測下一餐', demo, dataLabel: demo ? '示範資料，非實測成果' : '依已輸入的真實秤重紀錄估計',
    modelName: 'AI加權規則模型原型', baselineName: '歷史平均基準',
    target: { date: target.date || null, menu, people, supplyKg },
    dataCount: usable.length, sameMenuCount: usable.filter(r => r.menu === menu).length,
    confidence,
    baseline: { kg: baselineKg, edibleKg: baselineEdible, perPersonEdibleKg: round3(baselineEdible / people) },
    model: { kg: modelKg, edibleKg: modelEdible, perPersonEdibleKg: round3(modelEdible / people), intervals, reasons },
    accounts: {
      edibleKg: modelEdible, liquidKg: modelKg['湯醬'], inedibleKg: modelKg['骨頭果皮'],
      note: '可食、液體湯醬、不可食骨頭果皮分帳，後兩者不混進每人可食剩食',
    },
    backtest: options.skipBacktest ? null : backtest(records),
    warning: demo ? '目前是示範資料，數字只展示算法與介面，不能當競賽實測證據'
      : confidence.dataCount < 3 ? '真實資料少於3餐，預測只能初步參考' : '預測不是保證，下一餐要實際秤重驗證',
  };
  result.plans = lowCarbonPlans(result, options);
  return result;
}

// 三方案是決策情境比較，改善比例是待驗證的示範假設，不是已證明的減量成效
function lowCarbonPlans(prediction, options = {}) {
  const base = prediction.model.edibleKg;
  const people = prediction.target.people;
  const coefficients = options.carbonCoefficients || null;
  function carbonFor(kgByCategory) {
    if (!coefficients) return null;
    let total = 0;
    for (const c of EDIBLE) {
      const factor = Number(coefficients[c]);
      if (!Number.isFinite(factor)) return null;
      total += kgByCategory[c] * factor;
    }
    return round3(total);
  }
  const aKg = { ...prediction.model.kg };
  const bKg = { ...aKg, '飯麵': round3(aKg['飯麵'] * 0.85), '蔬菜水果': round3(aKg['蔬菜水果'] * 0.9) };
  const cKg = { ...aKg, '飯麵': round3(aKg['飯麵'] * 0.9), '肉蛋': round3(aKg['肉蛋'] * 0.8), '蔬菜水果': round3(aKg['蔬菜水果'] * 0.9) };
  const make = (id, name, action, kg, assumption, checks) => {
    const edible = round3(EDIBLE.reduce((s, c) => s + kg[c], 0));
    return {
      id, name, action, assumption, assumptionLabel: '示範假設，待實際執行後秤重驗證',
      predictedKg: kg, predictedEdibleKg: edible,
      predictedPerPersonEdibleKg: round3(edible / people),
      changeFromAKg: round3(edible - base),
      carbonKgCO2e: carbonFor(kg),
      carbonNote: coefficients ? '依輸入係數計算，須另標來源、年份與邊界' : '尚無可靠係數來源，只比較公斤，不宣稱減碳公斤數',
      checks,
    };
  };
  return [
    make('A', '原菜單', '維持原菜單與原供餐方式，當作比較基準', aKg, '不調整', ['營養', '成本', '飽足感', '實際剩食']),
    make('B', '惜食改善', '先少拿再加、飯麵與蔬菜水果小份，保留適量續餐', bKg, '假設飯麵剩食減少15%、蔬菜水果減少10%', ['不能讓學生吃不飽', '續餐是否方便', '供餐人力', '實際剩食']),
    make('C', '低碳菜單', '與營養師確認後，測試當季食材或較低碳蛋白質替代並保留份量選擇', cKg, '假設飯麵與蔬菜水果剩食各減少10%、肉蛋剩食減少20%', ['營養是否足夠', '成本', '學生接受度', '碳排係數來源', '飽足感']),
  ];
}

function evaluatePrediction(prediction, actualRecord) {
  const actual = normalizeRecord(actualRecord);
  if (!prediction || !actual) return null;
  const actualEdibleKg = round3(edibleKg(actual.kg));
  const baselineAbsoluteErrorKg = round3(Math.abs(prediction.baseline.edibleKg - actualEdibleKg));
  const modelAbsoluteErrorKg = round3(Math.abs(prediction.model.edibleKg - actualEdibleKg));
  return {
    date: actual.date, menu: actual.menu, people: actual.people, supplyKg: actual.supplyKg,
    actualEdibleKg, baselineEdibleKg: prediction.baseline.edibleKg, modelEdibleKg: prediction.model.edibleKg,
    baselineAbsoluteErrorKg, modelAbsoluteErrorKg,
    better: modelAbsoluteErrorKg < baselineAbsoluteErrorKg ? 'AI加權模型' : modelAbsoluteErrorKg > baselineAbsoluteErrorKg ? '歷史平均基準' : '相同',
    note: '單餐誤差不能證明模型普遍較好，要累積多餐算MAE',
  };
}

function predictionText(p) {
  const lines = ALL.map(c => `${c} 歷史平均${p.baseline.kg[c].toFixed(2)}公斤，AI預測${p.model.kg[c].toFixed(2)}公斤，區間${p.model.intervals[c].lowKg.toFixed(2)}到${p.model.intervals[c].highKg.toFixed(2)}公斤`).join('\n');
  const bt = p.backtest && p.backtest.testCount
    ? `回測MAE，歷史平均${p.backtest.baselineMaeKg.toFixed(2)}公斤，AI加權模型${p.backtest.modelMaeKg.toFixed(2)}公斤，測試${p.backtest.testCount}餐，較好的是${p.backtest.better}`
    : '回測MAE，資料不足，至少要2餐才能開始依日期回測';
  return `AI預測下一餐，${p.dataLabel}\n下一餐菜單${p.target.menu}，人數${p.target.people}人，供餐量${p.target.supplyKg}公斤\n資料筆數${p.dataCount}餐，同菜單${p.sameMenuCount}餐，信心${p.confidence.level}，${p.confidence.note}\n\n${lines}\n\n可食剩食合計，歷史平均${p.baseline.edibleKg.toFixed(2)}公斤，AI預測${p.model.edibleKg.toFixed(2)}公斤，每人${p.model.perPersonEdibleKg.toFixed(2)}公斤\n液體湯醬與不可食骨頭果皮分帳，不混進可食\n${bt}\n${p.warning}`;
}
function plansText(p) {
  const lines = p.plans.map(plan => `${plan.id} ${plan.name}，${plan.action}\n預估可食剩食${plan.predictedEdibleKg.toFixed(2)}公斤，每人${plan.predictedPerPersonEdibleKg.toFixed(2)}公斤，較A${plan.changeFromAKg > 0 ? '+' : ''}${plan.changeFromAKg.toFixed(2)}公斤\n${plan.assumptionLabel}，${plan.assumption}\n碳排，${plan.carbonKgCO2e == null ? plan.carbonNote : plan.carbonKgCO2e.toFixed(2) + '公斤CO2e，' + plan.carbonNote}\n要檢查，${plan.checks.join('、')}`).join('\n\n');
  return `低碳三方案比較，${p.dataLabel}\n先選方案再實際執行與秤重，不能只看模擬就宣稱有效\n\n${lines}`;
}

module.exports = { EDIBLE, ALL, normalizeRecord, predictNextMeal, lowCarbonPlans, backtest, evaluatePrediction, predictionText, plansText, edibleKg };
