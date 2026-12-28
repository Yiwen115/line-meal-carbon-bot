'use strict';
const { predictNextMeal, evaluatePrediction, predictionText, plansText } = require('./prediction');

const ROLES = {
  '廚師': { clue: '你知道今天備餐量比平常多，廚房怕不夠吃', secret: '秘密任務，只能暗示不能直說，你懷疑飯麵份量固定太大', hint: '我只說一句，今天鍋子裡的量好像沒有跟人數一起變' },
  '學生': { clue: '你知道同學常說吃不完，但很少有人說是哪一類', secret: '秘密任務，只能暗示不能直說，你覺得大家先拿太多才吃不完', hint: '我只說一句，餐盤一開始就裝得很滿' },
  '農夫': { clue: '你知道食材從生產到餐桌都有成本，浪費不只在廚餘桶', secret: '秘密任務，只能暗示不能直說，你在意被丟掉的是能吃的部分', hint: '我只說一句，骨頭果皮跟能吃的剩食要分開看' },
  '餐廳老闆': { clue: '你知道售價與備餐壓力，備太少怕客訴，備太多會剩', secret: '秘密任務，只能暗示不能直說，你想試小份選項但怕沒人選', hint: '我只說一句，如果有小份可以選，事情可能不一樣' },
  '清運人員': { clue: '你知道剩食最後去向，分類混在一起最難處理', secret: '秘密任務，只能暗示不能直說，你看過湯醬把公斤灌大', hint: '我只說一句，秤之前記得先瀝乾，數字才準' },
};
const CATEGORIES = ['飯麵', '肉蛋', '蔬菜水果', '湯醬', '骨頭果皮'];
// 分帳原則，可食固體、液體、不可食分開算，湯醬不混進每人可食剩食，骨頭果皮不算浪費
const EDIBLE = ['飯麵', '肉蛋', '蔬菜水果'];
const LIQUID = ['湯醬'];
const INEDIBLE = ['骨頭果皮'];
const MENU_CLUES = {
  '雞腿飯': '今日菜單線索，雞腿飯，飯麵份量固定，肉蛋通常受歡迎，蔬菜水果要看今天好不好吃，先看菜單再投票，不要亂猜',
  '排骨飯': '今日菜單線索，排骨飯，骨頭會進骨頭果皮帳不算浪費，飯麵和蔬菜水果才是可食剩食重點，先看菜單再投票',
  '素食餐': '今日菜單線索，素食餐，肉蛋那格放豆製品和蛋，蔬菜水果種類多，要想哪一類最容易剩，先看菜單再投票',
};
const ROUND1_REASONS = ['供餐量太多', '份量固定太大', '菜色不喜歡', '吃不方便', '時間太趕', '證據不足無法判定'];
const ROUND2_EVIDENCE = ['供餐量證據', '公斤排序證據', '事件卡證據', '同學回饋證據', '證據不足無法判定'];
const CAUSES = ['供餐量太多', '份量固定太大', '菜色不喜歡', '吃不方便', '時間太趕', '湯醬太多'];
const SATIETY = ['吃很飽', '剛剛好', '有點餓', '吃不飽'];
const REPLAY = ['想再玩一次', '普通', '不想再玩'];
// 舊名稱只作輸入相容，畫面一律顯示小孩版名稱
const CATEGORY_ALIASES = { '主食': '飯麵', '蛋白質': '肉蛋', '不可食': '骨頭果皮' };
const EVENTS = [
  '路上事件，飯麵免費加大，很多人多拿了一份',
  '路上事件，有人臨時請假，備餐量沒有跟著改',
  '路上事件，廚房怕不夠，備餐比平常多',
  '路上事件，今天湯特別鹹，湯醬可能剩比較多',
  '路上事件，午休時間被壓縮，大家吃得比較趕',
];
const STATIONS = ['餐廳門口', '廚房後場', '秤重密室', '決策大廳', '下一餐之門'];
const ACTIONS = ['小份飯麵', '先少拿再加', '分享餐', '蔬菜水果小份', '湯醬另外裝'];
const WEIGH_FORMAT = '飯麵1.20 肉蛋0.30 蔬菜水果0.70 湯醬0.20 骨頭果皮0.40 人數30 供餐量18 菜單雞腿飯 來源學校午餐 日期2026-12-29';
const SOURCES = ['學校午餐', '學校餐廳', '校外餐廳', '便當', '自助餐', '家庭餐桌', '其他'];
// 教師場次登記，加入碼隔離不同班級場次，重啟清空屬原型限制
const classSessions = new Map();

function newSession() {
  return { state: 'idle', mode: 'line', group: null, role: null, roles: [], secret: null, event: null, vote: null, predictionReason: null,
    classCode: null, isTeacher: false, source: null, nextSource: null,
    weighing: null, weighingGrams: null, people: null, supplyKg: null, menu: null, date: null, culprit: null, culprits: [], answers: [], commitment: null,
    nextWeighing: null, nextWeighingGrams: null, nextPeople: null, nextSupplyKg: null, nextMenu: null, nextDate: null, badges: [],
    pendingWeighing: null, pendingStage: null, weighDraft: null, weighStep: 0, weighStage: 'first', qualityIssues: [], audit: [], updatedAt: null,
    manualTakeover: false, takeoverReason: null, awaitingTakeoverReason: false, failureReason: null,
    menuClue: null, answerRound: 0, causes: [], evidence: [], cannotJudge: false,
    satiety: null, replayWillingness: null, startedAt: null, completedAt: null, ending: null,
    mealHistory: [], prediction: null, predictionEvaluation: null, selectedPlan: null };
}
function qr(items) { return items.map(t => ({ type: 'action', action: { type: 'message', label: t.slice(0, 20), text: t } })); }
function msg(text, items) {
  const m = { type: 'text', text };
  if (items && items.length) m.quickReply = { items: qr(items) };
  return [m];
}
function touch(s, action) {
  s.updatedAt = new Date().toISOString();
  if (action) s.audit.push({ at: s.updatedAt, action, mode: s.mode, group: s.group, role: s.role });
}
// 解析秤重文字，回傳五分類、人數、供餐量、菜單、日期與缺漏清單，缺漏不直接丟棄，方便品質檢查逐項提示
function parseWeighing(text) {
  const kg = {}, grams = {}, missing = [];
  for (const c of CATEGORIES) {
    const names = [c, ...Object.keys(CATEGORY_ALIASES).filter(k => CATEGORY_ALIASES[k] === c)];
    const m = text.match(new RegExp('(?:' + names.join('|') + ')' + '\\s*[:：]?\\s*([0-9]+(?:\\.[0-9]+)?)\\s*(公克|克|g|公斤|kg)?', 'i'));
    if (!m) missing.push(c);
    else {
      // 內部一律以整數公克儲存，避免浮點誤差，顯示再換公斤
      const isGram = m[2] && /公克|克|^g$/i.test(m[2]);
      grams[c] = Math.round(isGram ? Number(m[1]) : Number(m[1]) * 1000);
      kg[c] = grams[c] / 1000;
    }
  }
  const p = text.match(/人數\s*[:：]?\s*([0-9]+)/);
  const supply = text.match(/供餐量\s*[:：]?\s*([0-9]+(?:\.[0-9]+)?)/);
  const menu = text.match(/菜單\s*[:：=]?\s*([^\s，,]+)/);
  const date = text.match(/日期\s*[:：]?\s*(\d{4}-\d{2}-\d{2})/);
  const source = text.match(/來源\s*[:：=]?\s*([^\s，,]+)/);
  return { kg, grams, missing, people: p ? Number(p[1]) : null, supplyKg: supply ? Number(supply[1]) : null,
    menu: menu ? menu[1] : null, date: date ? date[1] : null, source: source ? source[1] : null };
}
// 資料品質檢查，errors 擋下不解鎖，warnings 是異常提醒，確認無誤後才接受
function validateWeighing(parsed, opts = {}) {
  const errors = [], warnings = [];
  if (parsed.missing.length) errors.push(`五分類還缺${parsed.missing.join('、')}`);
  if (parsed.people == null) errors.push('還沒填用餐人數');
  else if (parsed.people === 0) errors.push('人數是0，沒辦法算每人公斤，請確認人數');
  if (parsed.supplyKg == null) errors.push('還沒填供餐量公斤');
  else if (parsed.supplyKg <= 0) errors.push('供餐量要是大於0的公斤數');
  if (!parsed.menu) errors.push('還沒填菜單');
  if (!parsed.source) errors.push(`還沒填剩食來源，例如來源${SOURCES[0]}`);
  if (!parsed.date) errors.push('還沒填日期，格式日期2026-12-29');
  else if (Number.isNaN(Date.parse(parsed.date))) errors.push('日期格式不正確，請用日期2026-12-29');
  if (opts.previousDate && parsed.date && parsed.date < opts.previousDate) {
    errors.push(`日期顛倒，下一餐日期${parsed.date}比上一餐${opts.previousDate}還早，請確認`);
  }
  if (!parsed.missing.length) {
    for (const c of CATEGORIES) {
      if (parsed.kg[c] >= 50) warnings.push(`${c}${parsed.kg[c]}公斤異常大，是不是單位打錯或多打一個0`);
    }
    const total = CATEGORIES.reduce((sum, c) => sum + parsed.kg[c], 0);
    if (parsed.supplyKg && total > parsed.supplyKg) warnings.push(`剩食合計${total.toFixed(2)}公斤比供餐量${parsed.supplyKg}公斤還多，請確認`);
    if (parsed.people > 0 && edibleTotal(parsed.kg) / parsed.people > 2) {
      warnings.push(`每人可食剩食${(edibleTotal(parsed.kg) / parsed.people).toFixed(2)}公斤異常高，請確認人數與公斤`);
    }
  }
  if (parsed.people > 500) warnings.push(`人數${parsed.people}異常多，請確認是不是多打一個0`);
  return { errors, warnings };
}
function sortedEdible(kg) { return EDIBLE.slice().sort((a, b) => kg[b] - kg[a]); }
function edibleTotal(kg) { return EDIBLE.reduce((s, c) => s + (kg[c] || 0), 0); }
function accountTotals(kg, people) {
  const solid = edibleTotal(kg), liquid = LIQUID.reduce((s, c) => s + (kg[c] || 0), 0), inedible = INEDIBLE.reduce((s, c) => s + (kg[c] || 0), 0);
  return { solidEdibleKg: solid, liquidKg: liquid, inedibleKg: inedible, perPersonSolidKg: people ? solid / people : null };
}
function accountText(kg, people) {
  const a = accountTotals(kg, people);
  return `可食帳 ${fmt(a.solidEdibleKg)}公斤，每人${people ? fmt(a.perPersonSolidKg) : '未算'}公斤\n液體帳湯醬 ${fmt(a.liquidKg)}公斤，液體分開算不混進可食\n不可食帳骨頭果皮 ${fmt(a.inedibleKg)}公斤，不算浪費`;
}
function fmt(n) { return Number(n).toFixed(2); }
function stationIndex(s) {
  if (!s.group || !s.role) return 0;
  if (!s.vote) return 1;
  if (!s.weighing) return 2;
  if (!s.commitment) return 3;
  return 4;
}
function pendingTask(s) {
  switch (s.state) {
    case 'choose_group': return '未完成任務，選組別';
    case 'choose_role': return '未完成任務，選角色拿秘密任務';
    case 'choose_role_more': return '未完成任務，選兼任角色或點完成選角';
    case 'vote': return '未完成任務，投票猜哪一類剩最多';
    case 'weighing': return `未完成任務，${(s.weighStep||0)>=5?'秤重最後確認人數供餐量菜單來源日期':`秤重第${(s.weighStep||0)+1}/5步，${WEIGH_STEPS[s.weighStep||0].label}`}`;
    case 'confirm_anomaly': return '未完成任務，確認異常數據是否無誤';
    case 'answer': return `未完成任務，AI追問第${s.answerRound || 1}/3輪`;
    case 'satiety': return '未完成任務，回答飽足感';
    case 'replay': return '未完成任務，回答第二次意願';
    case 'commitment': return '未完成任務，選份量做法拿承諾卡';
    case 'await_next': return `未完成任務，下一餐再秤驗證承諾，${s.commitment}`;
    case 'next_weighing': return `未完成任務，${(s.weighStep||0)>=5?'下一餐秤重最後確認':'下一餐秤重第'+((s.weighStep||0)+1)+'/5步'}`;
    case 'done': return '五站已完成，可以看碳帳本或重新開始';
    default: return '還沒開始，點開始解謎進第一站';
  }
}
function progressText(s) {
  const idx = stationIndex(s);
  const kgText = s.weighing ? `已秤可食剩食${fmt(edibleTotal(s.weighing))}公斤，液體湯醬${fmt(s.weighing['湯醬'])}公斤另記${s.people ? `，每人${fmt(edibleTotal(s.weighing) / s.people)}公斤` : ''}` : '還沒秤重';
  return `目前進度，第${idx + 1}站${STATIONS[idx]}\n場次 ${s.classCode || '未加入'}，組別 ${s.group || '未選'}，角色 ${(s.roles && s.roles.length ? s.roles.join('兼') : s.role) || '未選'}，模式 ${s.mode === 'paper' ? '紙本代輸入' : 'LINE'}${s.manualTakeover ? '，教師人工接手中' : ''}\n${kgText}\n${pendingTask(s)}`;
}
function resumePrompt(s) {
  if((s.state==='weighing'||s.state==='next_weighing')&&s.weighDraft) return stepPrompt(s,progressText(s));
  const buttons = {
    choose_group: ['第1組', '第2組', '第3組', '第4組', '第5組', '第6組'],
    choose_role: Object.keys(ROLES), vote: [...EDIBLE, '菜單雞腿飯', '菜單排骨飯', '菜單素食餐'], commitment: ACTIONS,
    answer: s.answerRound === 1 ? ROUND1_REASONS : s.answerRound === 2 ? ROUND2_EVIDENCE : [...CAUSES, '證據不足無法判定', '選好了'],
    satiety: SATIETY, replay: REPLAY,
    confirm_anomaly: ['確認無誤', '重新輸入'],
  }[s.state] || ['輸入秤重', '我的線索', '碳帳本', '下一餐再秤'];
  return msg(`${progressText(s)}\n\n接著做這一站，不用從頭開始`, buttons);
}
function mealRecord(s, stage) {
  return stage === 'next'
    ? { date: s.nextDate, menu: s.nextMenu, source: s.nextSource, people: s.nextPeople, supplyKg: s.nextSupplyKg, kg: s.nextWeighing, satiety: s.satiety }
    : { date: s.date, menu: s.menu, source: s.source, people: s.people, supplyKg: s.supplyKg, kg: s.weighing };
}
function ensurePrediction(s, demoOnly = false) {
  const history = demoOnly ? [] : (s.mealHistory || []);
  s.prediction = predictNextMeal(history, {
    menu: s.nextMenu || s.menu || '雞腿飯',
    people: s.nextPeople || s.people || 30,
    supplyKg: s.nextSupplyKg || s.supplyKg || 18,
  });
  return s.prediction;
}
function predictionSummary(s) {
  if (!s.prediction) return '';
  const p = s.prediction;
  const bt = p.backtest && p.backtest.testCount ? `，回測MAE歷史平均${p.backtest.baselineMaeKg.toFixed(2)}公斤、AI${p.backtest.modelMaeKg.toFixed(2)}公斤` : '，回測MAE資料不足';
  const ev = s.predictionEvaluation ? `\n預測驗證，實際可食${s.predictionEvaluation.actualEdibleKg.toFixed(2)}公斤，歷史平均誤差${s.predictionEvaluation.baselineAbsoluteErrorKg.toFixed(2)}公斤，AI誤差${s.predictionEvaluation.modelAbsoluteErrorKg.toFixed(2)}公斤` : '';
  return `\nAI預測下一餐，${p.dataLabel}，資料${p.dataCount}餐，信心${p.confidence.level}，歷史平均可食${p.baseline.edibleKg.toFixed(2)}公斤，AI預測${p.model.edibleKg.toFixed(2)}公斤${bt}${s.selectedPlan ? `，已選${s.selectedPlan}方案` : ''}${ev}`;
}
function ledger(s) {
  if (!s.weighing) return `碳帳本還沒有秤重\n${progressText(s)}`;
  const kg = s.weighing, order = sortedEdible(kg);
  const lines = CATEGORIES.map(c => `${c} ${fmt(kg[c])}公斤${c === '骨頭果皮' ? '，不可食帳不算浪費' : c === '湯醬' ? '，液體帳分開算' : '，可食帳'}`).join('\n');
  const next = s.nextWeighing ? `\n下一餐每人可食剩食 ${fmt(edibleTotal(s.nextWeighing) / s.nextPeople)}公斤，液體湯醬${fmt(s.nextWeighing['湯醬'])}公斤另記，不可食骨頭果皮${fmt(s.nextWeighing['骨頭果皮'])}公斤另記` : '';
  const causes = s.cannotJudge ? '證據不足無法判定，案件繼續調查' : (s.causes.length ? `多重真兇，${s.causes.join('、')}` : '');
  const extra = [s.satiety ? `飽足感${s.satiety}` : '', s.replayWillingness ? `第二次意願${s.replayWillingness}` : '', s.ending ? `結局${s.ending}` : ''].filter(Boolean).join('，');
  return `一餐碳帳本三欄帳\n${s.group || ''} ${s.date || ''} ${s.menu || ''} 人數${s.people} 供餐量${s.supplyKg}公斤\n\n秤到多少公斤\n${lines}\n${accountText(kg, s.people)}${next}\n可食排序密碼 ${order.join('大於')}\n\n為什麼剩\n${[causes, s.answers.join('，')].filter(Boolean).join('，') || '還沒推理，第三站回答追問後會寫進來'}${extra ? '\n' + extra : ''}\n\n下次改多少\n${s.commitment ? s.commitment : '還沒定案，第四站選份量做法後會寫進來'}\n\n${pendingTask(s)}${predictionSummary(s)}\n碳排只在有可靠係數來源時以教學估算區間換算，沒來源只寫公斤`;
}
function clueText(s) {
  if (!s.role) return `還沒選角色，先點開始解謎選組別和角色\n${progressText(s)}`;
  const roles = s.roles && s.roles.length ? s.roles : [s.role];
  return `我的線索\n組別 ${s.group}\n角色 ${roles.join('兼')}\n${roles.map(r => `線索，${ROLES[r].clue}`).join('\n')}\n${s.secret}\n暗示句，${roles.map(r => ROLES[r].hint).join('，')}\n${s.event ? s.event + '\n' : ''}${progressText(s)}`;
}
function help() {
  return msg('歡迎來到一餐碳帳本剩食偵探，五站大冒險\n\n點開始解謎，選組別和角色\n先看今日菜單線索，再投票猜哪一類可食剩食剩最多，飯麵、肉蛋、蔬菜水果\n吃完一步一步秤5類，飯麵放飯和麵，肉蛋放肉和蛋，蔬菜水果放菜和水果，湯醬是液體帳先瀝乾分開算，骨頭果皮是不可食帳放不能吃的，骨頭果皮不算浪費\n秤完公布多重真兇，AI只追問3輪，每輪給新線索，證據不足可以選無法判定，選份量做法拿承諾卡，打AI預測下一餐看歷史平均基準、預測區間、資料筆數與信心，打低碳三方案比較A原菜單、B惜食改善、C低碳菜單，示範資料會明標示範，下一餐再秤並回答飽足感和第二次意願\n沒手機的組別由組長或老師打紙本代輸入\n\n圖文選單是快捷入口，不是跳關按鈕，還沒到那一站會提醒你先完成目前任務',
    ['開始解謎', '輸入秤重', '我的線索', '碳帳本', '下一餐再秤', 'AI預測下一餐', '低碳三方案']);
}
function gate(s, need) {
  return msg(`還不能跳關，${need}\n${progressText(s)}`, ['繼續解謎', '我的線索', '碳帳本']);
}
function roundPrompt(s, intro = '') {
  const kg = s.weighing, hit = s.culprits.includes(s.vote);
  if (s.answerRound === 1) {
    return msg(`${intro ? intro + '\n\n' : ''}AI追問第1/3輪，新線索，預測和實際的落差\n你投${s.vote}，實際可食真兇是${s.culprit}，${fmt(kg[s.culprits[0]])}公斤，${hit ? '猜中了也要說證據' : '猜錯了，這就是落差'}\n為什麼會這樣，點一個原因或直接打一句，證據不足就選無法判定，不要硬猜`, ROUND1_REASONS);
  }
  if (s.answerRound === 2) {
    return msg(`${intro ? intro + '\n\n' : ''}AI追問第2/3輪，新線索，供餐和事件\n供餐量${s.supplyKg}公斤，人數${s.people}人，每人可食剩食${fmt(edibleTotal(kg) / s.people)}公斤，液體湯醬${fmt(kg['湯醬'])}公斤另記，不可食骨頭果皮${fmt(kg['骨頭果皮'])}公斤另記\n${s.event}\n哪一個證據最能支持你的原因，證據不足就選無法判定`, ROUND2_EVIDENCE);
  }
  const picked = s.causes.length ? `已選${s.causes.join('、')}，可以再選或點選好了` : '真兇通常不只一個，選1到3個原因，選完點選好了';
  return msg(`${intro ? intro + '\n\n' : ''}AI追問第3/3輪，新線索，改善不能讓人吃不飽\n下一餐菜色和人數可能不同，不能只比總公斤，要看每人可食剩食，也要看飽足感\n${picked}，證據不足就選無法判定`, [...CAUSES, '證據不足無法判定', '選好了']);
}
function finalize(s) {
  const before = edibleTotal(s.weighing) / s.people;
  const after = edibleTotal(s.nextWeighing) / s.nextPeople;
  const hungry = s.satiety === '有點餓' || s.satiety === '吃不飽';
  const improved = after < before;
  const win = improved && !hungry && !s.cannotJudge;
  s.ending = s.cannotJudge ? '證據不足，案件需要繼續調查'
    : improved && hungry ? '剩食變少但有人沒吃飽，不能算成功'
    : improved ? '成功改善且維持飽足，真正的源頭減量者'
    : '找到問題但改善無效，下一輪換做法';
  s.state = 'done'; s.completedAt = new Date().toISOString();
  if (win && !s.badges.includes('擊敗浪費怪獸')) s.badges.push('擊敗浪費怪獸');
  touch(s, '結案');
  const causes = s.cannotJudge ? '證據不足無法判定' : (s.causes.join('、') || s.culprit);
  return msg(`${win ? '浪費怪獸倒下，逃出成功' : '未破案，浪費怪獸還在，但拿到下一輪線索'}\n結局，${s.ending}\n每人可食剩食 ${fmt(before)}公斤變${fmt(after)}公斤，液體湯醬和不可食骨頭果皮分帳不混算\n飽足感${s.satiety}，第二次意願${s.replayWillingness}，本組完成率5/5站\n承諾做法 ${s.commitment}${predictionSummary(s)}\n徽章 ${s.badges.join('、')}\n\n偵探結案卡\n${s.group}真兇分類${s.culprit}，多重真兇${causes}，下次改${s.commitment}，${win ? '公斤下降且沒人餓肚子，結案' : '下一輪換做法再試，這不是失敗，是下一條線索，請打失敗原因加一句，例失敗原因份量沒改到'}`,
    win ? ['碳帳本', 'AI預測下一餐', '低碳三方案', '重新開始'] : ['碳帳本', '失敗原因', 'AI預測下一餐', '重新開始']);
}
function acceptWeighing(s, parsed, stage) {
  if (stage === 'next') {
    s.nextWeighing = parsed.kg; s.nextWeighingGrams = parsed.grams; s.nextPeople = parsed.people; s.nextSupplyKg = parsed.supplyKg;
    s.nextMenu = parsed.menu; s.nextDate = parsed.date; s.nextSource = parsed.source;
    const before = edibleTotal(s.weighing) / s.people;
    const after = edibleTotal(parsed.kg) / parsed.people;
    if (s.prediction && !s.prediction.demo) s.predictionEvaluation = evaluatePrediction(s.prediction, mealRecord(s, 'next'));
    if (!Array.isArray(s.mealHistory)) s.mealHistory = [];
    s.mealHistory.push(mealRecord(s, 'next'));
    s.state = 'satiety';
    touch(s, '下一餐再秤');
    return msg(`下一餐秤完了，每人可食剩食 ${fmt(before)}公斤變${fmt(after)}公斤\n${accountText(parsed.kg, parsed.people)}\n先回答飽足感，剩食變少但吃不飽不能算成功，大家吃得怎麼樣${s.predictionEvaluation ? `\n預測驗證，實際可食${s.predictionEvaluation.actualEdibleKg.toFixed(2)}公斤，歷史平均誤差${s.predictionEvaluation.baselineAbsoluteErrorKg.toFixed(2)}公斤，AI誤差${s.predictionEvaluation.modelAbsoluteErrorKg.toFixed(2)}公斤，單餐不能證明模型普遍較好` : ''}`, SATIETY);
  }
  s.weighing = parsed.kg; s.weighingGrams = parsed.grams; s.people = parsed.people; s.supplyKg = parsed.supplyKg; s.menu = parsed.menu; s.date = parsed.date; s.source = parsed.source;
  if (!Array.isArray(s.mealHistory)) s.mealHistory = [];
  s.mealHistory.push(mealRecord(s, 'first'));
  const order = sortedEdible(parsed.kg);
  const maxGrams = Math.max(...EDIBLE.map(c => parsed.grams[c]));
  s.culprits = EDIBLE.filter(c => parsed.grams[c] === maxGrams);
  s.culprit = s.culprits.join('、'); s.state = 'answer'; s.answerRound = 1; s.causes = []; s.evidence = []; s.cannotJudge = false; if (!s.badges.includes('秤重解鎖')) s.badges.push('秤重解鎖');
  touch(s, '輸入秤重');
  const hit = s.culprits.includes(s.vote);
  const tie = s.culprits.length > 1;
  return roundPrompt(s, `秤重密室解鎖，可食排序密碼 ${order.join('大於')}\n${tie ? `真兇並列，${s.culprit}同為${fmt(parsed.kg[s.culprits[0]])}公斤，重量相同不硬分高下` : `真兇分類是${s.culprit}，${fmt(parsed.kg[s.culprit])}公斤`}，真兇通常不只一個原因，後面選多重真兇\n來源${s.source}，菜單${s.menu}\n你投${s.vote}，${hit ? '猜中了' : '猜錯了，這就是落差'}\n${accountText(parsed.kg, parsed.people)}`);
}
function submitWeighing(s, text, stage) {
  const parsed = parseWeighing(text);
  const { errors, warnings } = validateWeighing(parsed, { previousDate: stage === 'next' ? s.date : null });
  s.qualityIssues = [...errors, ...warnings];
  if (errors.length) {
    touch(s, '秤重品質檢查未過');
    return msg(`資料還不能解鎖，先補齊或修正\n${errors.map(e => `，${e}`).join('\n')}`);
  }
  if (warnings.length) {
    s.pendingWeighing = parsed; s.pendingStage = stage; s.state = 'confirm_anomaly';
    touch(s, '秤重異常提醒');
    return msg(`異常數據提醒，先不要直接計算\n${warnings.map(w => `，${w}`).join('\n')}\n\n數字真的沒打錯就點確認無誤，打錯就點重新輸入再打一次`, ['確認無誤', '重新輸入']);
  }
  return acceptWeighing(s, parsed, stage);
}

const WEIGH_STEPS=[
 {key:'飯麵',label:'飯麵剩多少公斤，飯、麵、麵包放這裡',example:'1.2',buttons:['0公斤','0.5公斤','1公斤','1.2公斤','2公斤']},
 {key:'肉蛋',label:'肉蛋剩多少公斤，肉、蛋放這裡',example:'0.3',buttons:['0公斤','0.3公斤','0.5公斤','1公斤']},
 {key:'蔬菜水果',label:'蔬菜水果剩多少公斤，菜和水果放這裡',example:'0.7',buttons:['0公斤','0.5公斤','0.7公斤','1公斤']},
 {key:'湯醬',label:'湯醬剩多少公斤，湯和醬汁先瀝乾再秤',example:'0.2',buttons:['0公斤','0.2公斤','0.5公斤','1公斤']},
 {key:'骨頭果皮',label:'骨頭果皮剩多少公斤，不能吃的放這裡，不算浪費',example:'0.4',buttons:['0公斤','0.4公斤','0.5公斤','1公斤']},
];
// 人數、供餐量、菜單、來源、日期不逐格問，五分類填完在最後確認用預設加快速按鈕一次搞定
const WEIGH_DEFAULTS={people:30,supplyKg:18,menu:'雞腿飯',source:'學校午餐'};
const CONFIRM_BUTTONS=['就這樣確認','5人小組','10人','30人學校午餐','來源便當','來源自助餐','菜單排骨飯','菜單素食餐','日期今天','日期昨天','上一步','取消秤重'];
function todayTaipei(offset=0){const d=new Date(Date.now()+offset*86400000);return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit'}).format(d);}
function confirmPrompt(s,intro=''){
 const d=s.weighDraft;
 return msg(`${intro?intro+'\n\n':''}五分類填完了，最後確認這一餐的資料\n人數${d.people}人，供餐量${d.supplyKg}公斤，菜單${d.menu}，來源${d.source}，日期${d.date}\n沒問題點就這樣確認，不對點按鈕改，或直接打要改的那格，例人數5、供餐量3、菜單排骨飯、來源便當、日期2026-12-29`,CONFIRM_BUTTONS);
}
function stepPrompt(s,intro=''){
 if(s.weighStep>=WEIGH_STEPS.length) return confirmPrompt(s,intro);
 const step=WEIGH_STEPS[s.weighStep];
 return msg(`${intro?intro+'\n\n':''}第${s.weighStep+1}/5步，${step.label}？\n直接打數字或點按鈕，範例${step.example}，也可以打700公克，沒剩打0`,
  [...step.buttons,...(s.weighStep>0?['上一步']:[]),'取消秤重']);
}
function startWeighing(s,stage,intro){
 s.state=stage==='next'?'next_weighing':'weighing';s.weighStage=stage;s.weighStep=0;
 // 下一餐沿用上一餐人數、供餐量、菜單、來源當預設，日期預設今天，最後確認可改
 s.weighDraft=stage==='next'&&s.people
  ?{people:s.people,supplyKg:s.supplyKg,menu:s.menu,source:s.source,date:todayTaipei()}
  :{...WEIGH_DEFAULTS,menu:s.menu||WEIGH_DEFAULTS.menu,date:todayTaipei()};
 return stepPrompt(s,intro);
}
function finishWizard(s){
 const d=s.weighDraft,kg={},grams={};
 for(const c of CATEGORIES){grams[c]=d[c+'Grams'];kg[c]=grams[c]/1000;}
 const parsed={kg,grams,missing:[],people:d.people,supplyKg:d.supplyKg,menu:d.menu,source:d.source,date:d.date||todayTaipei()};
 const {errors,warnings}=validateWeighing(parsed,{previousDate:s.weighStage==='next'?s.date:null});
 s.qualityIssues=[...errors,...warnings];
 if(errors.length){ // 回到最後確認修正，例日期顛倒、人數0
   s.weighStep=WEIGH_STEPS.length;
   return confirmPrompt(s,`先修正，${errors.join('，')}`);
 }
 if(warnings.length){s.pendingWeighing=parsed;s.pendingStage=s.weighStage;s.state='confirm_anomaly';touch(s,'秤重異常提醒');
   return msg(`異常數據提醒，先不要直接計算\n${warnings.map(w=>`，${w}`).join('\n')}\n\n數字真的沒打錯就點確認無誤，打錯就點重新輸入一步一步重填`,['確認無誤','重新輸入']);}
 const stage=s.weighStage;s.weighDraft=null;s.weighStep=0;
 return acceptWeighing(s,parsed,stage);
}
function handleConfirm(s,text){
 const d=s.weighDraft;
 if(['就這樣確認','確認','就這樣'].includes(text)){touch(s,'秤重最後確認');return finishWizard(s);}
 const presets={
  '5人小組':{people:5,supplyKg:3},'10人':{people:10,supplyKg:6},
  '30人學校午餐':{people:30,supplyKg:18,source:'學校午餐'},
  '來源便當':{source:'便當'},'來源自助餐':{source:'自助餐'},
  '菜單排骨飯':{menu:'排骨飯'},'菜單素食餐':{menu:'素食餐'},
  '日期今天':{date:todayTaipei()},'日期昨天':{date:todayTaipei(-1)},
 };
 if(presets[text]){Object.assign(d,presets[text]);touch(s,'秤重預設按鈕');return confirmPrompt(s,'好，已改好，確認一下');}
 // 只打要改的那格，不用整串格式
 const p=parseWeighing(text);let changed=false;
 if(p.people!=null){d.people=p.people;changed=true;}
 if(p.supplyKg!=null){d.supplyKg=p.supplyKg;changed=true;}
 if(p.menu){d.menu=p.menu;changed=true;}
 if(p.source){d.source=p.source;changed=true;}
 if(p.date){d.date=p.date;changed=true;}
 if(text==='今天'){d.date=todayTaipei();changed=true;}
 if(text==='昨天'){d.date=todayTaipei(-1);changed=true;}
 if(changed){touch(s,'秤重確認修正');return confirmPrompt(s,'好，已改好，確認一下');}
 return confirmPrompt(s,'沒看懂要改哪格，點就這樣確認，或打人數5、供餐量3、菜單排骨飯、來源便當、日期2026-12-29');
}
function handleWeighStep(s,text){
 if(!s.weighDraft) return startWeighing(s,s.state==='next_weighing'?'next':'first','一步一步填，不用打一長串');
 if(text==='取消秤重'){s.weighDraft=null;s.weighStep=0;s.state=s.weighStage==='next'?'await_next':'vote';return msg('已取消秤重，進度保留，準備好再點輸入秤重',['輸入秤重','我的線索','碳帳本']);}
 if(text==='上一步'){if(s.weighStep>0)s.weighStep--;return stepPrompt(s,'回到上一步，重新填這一格');}
 if(s.weighStep>=WEIGH_STEPS.length) return handleConfirm(s,text);
 const step=WEIGH_STEPS[s.weighStep];const d=s.weighDraft;
 const num=text.match(/^([0-9]+(?:\.[0-9]+)?)\s*(公克|克|g|公斤|kg|人)?$/i);
 if(!num)return msg(`這一步只要打${step.key}公斤數，範例${step.example}，沒剩打0`,[...step.buttons,...(s.weighStep>0?['上一步']:[]),'取消秤重']);
 const isGram=num[2]&&/公克|克|^g$/i.test(num[2]);
 d[step.key+'Grams']=Math.round(isGram?Number(num[1]):Number(num[1])*1000);
 touch(s,'秤重步驟'+step.key);
 s.weighStep++;
 const filled=fmt(d[step.key+'Grams']/1000)+'公斤';
 if(s.weighStep>=WEIGH_STEPS.length) return confirmPrompt(s,`好，${step.key}記下${filled}`);
 return stepPrompt(s,`好，${step.key}記下${filled}`);
}

// Pure state machine, rng injectable for tests. Returns array of LINE messages.
function handle(s, rawText, rng = Math.random) {
  const text = String(rawText || '').trim();
  if (text === '重新開始') {
    const mode = s.mode, classCode = s.classCode, mealHistory = s.mealHistory || []; Object.assign(s, newSession(), { mode, classCode, mealHistory });
    return msg('已重新開始，點開始解謎進入第一站餐廳門口', ['開始解謎']);
  }
  if (text === '使用說明' || text === '說明') return help();
  // 教師場次加入碼，學生加入同一場次，儀表板以加入碼隔離不同班級
  if (text === '建立場次' || text === '教師建立場次') {
    let code; do { code = String(Math.floor(100000 + rng() * 900000)); } while (classSessions.has(code));
    classSessions.set(code, { createdAt: new Date().toISOString() });
    s.classCode = code; s.isTeacher = true; touch(s, '建立場次');
    return msg(`場次已建立，加入碼${code}\n學生打加入場次${code}就能進同一場，教師儀表板用這個加入碼只看本場資料`, ['開始解謎', '紙本代輸入']);
  }
  const joinMatch = text.match(/^加入場次\s*(\d{6})$/);
  if (joinMatch) {
    if (!classSessions.has(joinMatch[1])) return msg('這個加入碼找不到場次，請跟老師確認六位數字有沒有打錯');
    s.classCode = joinMatch[1]; touch(s, '加入場次');
    return msg(`已加入場次${s.classCode}，資料只會進這一場的教師儀表板\n${progressText(s)}`, ['開始解謎', '繼續解謎']);
  }
  // 人工接手，教師接手後機器人暫停自動流程，只記錄與查詢
  if (text === '教師接手' || text === '人工接手') {
    s.manualTakeover = true; s.awaitingTakeoverReason = true; touch(s, '人工接手');
    return msg('已人工接手，機器人暫停自動解謎流程，進度與公斤都保留\n請打一句接手原因，例學生卡關或數據要人工確認，打完我記錄下來');
  }
  if (s.awaitingTakeoverReason) {
    s.awaitingTakeoverReason = false; s.takeoverReason = text.replace(/^接手原因\s*[:：]?\s*/, ''); touch(s, '接手原因');
    return msg(`接手原因已記錄，${text}\n處理完打結束接手，學生就能從原進度繼續`, ['結束接手', '碳帳本', '目前進度']);
  }
  if (text === '結束接手' || text === '結束人工接手') {
    s.manualTakeover = false; touch(s, '結束人工接手');
    return msg(`已結束人工接手，回到自動流程\n${progressText(s)}`, ['繼續解謎', '碳帳本']);
  }
  if (s.manualTakeover && !['碳帳本', '我的線索', '目前進度', '使用說明', '說明'].includes(text)) {
    touch(s, '接手中訊息');
    return msg(`教師人工接手中，機器人先不自動回流程，訊息已記錄\n${progressText(s)}`, ['結束接手', '碳帳本']);
  }
  // 失敗原因，未改善或卡關時記錄，供教師儀表板分析
  const failMatch = text.match(/^(?:失敗原因|未改善原因)\s*[:：]?\s*(.+)$/);
  if (failMatch) {
    s.failureReason = failMatch[1].trim(); touch(s, '失敗原因');
    return msg(`失敗原因已記錄，${s.failureReason}\n這會進教師儀表板，下一輪先改這一件事`, ['碳帳本', '重新開始']);
  }
  if (text === '失敗原因') return msg('請打失敗原因加一句，例失敗原因份量沒改到或失敗原因人數變少');
  if (text === '紙本代輸入' || text === '代輸入模式') {
    s.mode = 'paper'; touch(s, '開啟紙本代輸入');
    if (s.state === 'idle' || s.state === 'done') {
      Object.assign(s, newSession(), { mode: 'paper', classCode: s.classCode, mealHistory: s.mealHistory || [], state: 'choose_group', startedAt: new Date().toISOString() });
      return msg('紙本代輸入模式，學生用紙本角色卡玩，組長或老師在這裡代輸入，資料會同步進教師儀表板\n先選組別', ['第1組', '第2組', '第3組', '第4組', '第5組', '第6組']);
    }
    return msg(`已切換紙本代輸入模式，後面輸入的資料會標記代輸入\n${progressText(s)}`, ['繼續解謎', '碳帳本']);
  }
  if (text === '結束代輸入' || text === 'LINE模式') {
    s.mode = 'line'; touch(s, '結束紙本代輸入');
    return msg(`已回到LINE模式\n${progressText(s)}`, ['繼續解謎', '碳帳本']);
  }
  if (text === '繼續解謎' || text === '目前進度') {
    if (s.state === 'idle') return gate(s, '還沒開始，先點開始解謎');
    return resumePrompt(s);
  }
  if (text === '我的線索') return msg(clueText(s), ['繼續解謎', '輸入秤重', '碳帳本']);
  if (text === '碳帳本') return msg(ledger(s), ['繼續解謎', '輸入秤重', '下一餐再秤', 'AI預測下一餐', '低碳三方案']);
  if (text === 'AI預測下一餐' || text === '預測下一餐' || text === 'AI預測示範') {
    const p = ensurePrediction(s, text === 'AI預測示範');
    touch(s, 'AI預測下一餐');
    return msg(predictionText(p), ['低碳三方案', '碳帳本', '繼續解謎']);
  }
  if (text === '低碳三方案' || text === '三方案') {
    const p = s.prediction || ensurePrediction(s);
    touch(s, '低碳三方案');
    return msg(plansText(p), ['選A方案', '選B方案', '選C方案', 'AI預測下一餐', '碳帳本']);
  }
  const planMatch = text.match(/^選([ABC])方案$/);
  if (planMatch) {
    if (!s.prediction) ensurePrediction(s);
    s.selectedPlan = planMatch[1]; touch(s, '選低碳方案');
    const plan = s.prediction.plans.find(x => x.id === s.selectedPlan);
    return msg(`已選${plan.id} ${plan.name}，${plan.action}\n預估可食剩食${plan.predictedEdibleKg.toFixed(2)}公斤，${plan.assumptionLabel}\n下一餐實際執行後再秤，才知道有沒有效`, ['下一餐再秤', '碳帳本', '低碳三方案']);
  }
  if (text === '開始解謎') {
    if (s.state !== 'idle' && s.state !== 'done') {
      return msg(`你已經在冒險中了，進度有記住，不用重來\n${progressText(s)}`, ['繼續解謎', '重新開始']);
    }
    const mode = s.mode, classCode = s.classCode, mealHistory = s.mealHistory || [];
    Object.assign(s, newSession(), { mode, classCode, mealHistory, state: 'choose_group', startedAt: new Date().toISOString() });
    return msg('第一站餐廳門口，先選組別', ['第1組', '第2組', '第3組', '第4組', '第5組', '第6組']);
  }
  if (text === '輸入秤重') {
    if (!s.role) return gate(s, '還沒選組別和角色，先完成第一站');
    if (!s.vote) return gate(s, '還沒投票預測，先完成第二站廚房後場投票，預測留下來才能跟實際公斤比落差');
    if (s.weighing && s.state !== 'weighing') return gate(s, '這一餐已經秤過了，先完成推理和承諾卡，下一餐用下一餐再秤');
    return startWeighing(s,'first','第三站秤重密室，一步一步填，不用打一長串');
  }
  if (text === '下一餐再秤') {
    if (!s.commitment) return gate(s, '還沒有待驗證的承諾卡，先完成前四站拿到承諾卡');
    if (s.state === 'done') return gate(s, '這一輪已經結案，要再玩一輪請重新開始');
    return startWeighing(s,'next',`第五站下一餐之門，你們的承諾是${s.commitment}，一步一步填，分類標準跟上一餐一樣`);
  }
  if (s.state === 'confirm_anomaly') {
    if (text === '確認無誤') {
      const parsed = s.pendingWeighing, stage = s.pendingStage;
      s.pendingWeighing = null; s.pendingStage = null;
      touch(s, '異常數據確認無誤');
      return acceptWeighing(s, parsed, stage);
    }
    if (text === '重新輸入') {
      const stage = s.pendingStage;
      s.pendingWeighing = null; s.pendingStage = null;
      return startWeighing(s,stage,'好，一步一步重新填，檢查單位和人數');
    }
    return msg('先確認異常數據，點確認無誤或重新輸入', ['確認無誤', '重新輸入']);
  }

  switch (s.state) {
    case 'choose_group': {
      if (!/^第[1-9]組$/.test(text)) return msg('請點組別按鈕', ['第1組', '第2組', '第3組', '第4組', '第5組', '第6組']);
      s.group = text; s.state = 'choose_role'; touch(s, '選組別');
      return msg(`${text}，再選你的角色，每人線索不一樣`, Object.keys(ROLES));
    }
    case 'choose_role': {
      // 人數不足五人可兼任，打廚師兼學生一次選兩個，或選完再點兼任角色
      const picked = text.split('兼').map(x => x.trim()).filter(Boolean);
      if (!picked.length || picked.some(r => !ROLES[r])) return msg('請點角色按鈕，人數不足可以打廚師兼學生', Object.keys(ROLES));
      s.roles = [...new Set(picked)]; s.role = s.roles.join('兼');
      s.secret = s.roles.map(r => ROLES[r].secret).join('\n');
      s.state = 'choose_role_more'; touch(s, '選角色');
      const rest = Object.keys(ROLES).filter(r => !s.roles.includes(r));
      return msg(`你是${s.role}\n${s.roles.map(r => `線索，${ROLES[r].clue}`).join('\n')}\n${s.secret}\n\n人數不足還可以兼任其他角色，選好了點完成選角`, [...rest, '完成選角']);
    }
    case 'choose_role_more': {
      if (text === '完成選角') {
        s.event = EVENTS[Math.floor(rng() * EVENTS.length)];
        s.state = 'vote'; if (!s.menu) s.menu = '雞腿飯'; s.menuClue = MENU_CLUES[s.menu] || `今日菜單線索，${s.menu}，先看菜單再投票`;
        touch(s, '完成選角');
        return msg(`${s.event}\n\n第二站廚房後場，先看菜單線索再投票\n${s.menuClue}\n菜單不對先點菜單按鈕換，看完再投哪一類可食剩食剩最多`, [...EDIBLE, '菜單雞腿飯', '菜單排骨飯', '菜單素食餐']);
      }
      if (!ROLES[text] || s.roles.includes(text)) {
        const rest = Object.keys(ROLES).filter(r => !s.roles.includes(r));
        return msg('請點要兼任的角色，或點完成選角', [...rest, '完成選角']);
      }
      s.roles.push(text); s.role = s.roles.join('兼');
      s.secret = s.roles.map(r => ROLES[r].secret).join('\n');
      touch(s, '角色兼任');
      const rest = Object.keys(ROLES).filter(r => !s.roles.includes(r));
      return msg(`已兼任${text}，現在是${s.role}\n線索，${ROLES[text].clue}\n${ROLES[text].secret}`, [...rest, '完成選角']);
    }
    case 'vote': {
      const menuPick = text.match(/^菜單(.+)$/);
      if (menuPick && MENU_CLUES[menuPick[1]]) {
        s.menu = menuPick[1]; s.menuClue = MENU_CLUES[s.menu]; touch(s, '菜單線索');
        return msg(`${s.menuClue}\n看完菜單再投票，哪一類可食剩食剩最多`, [...EDIBLE, '菜單雞腿飯', '菜單排骨飯', '菜單素食餐']);
      }
      const vote = CATEGORY_ALIASES[text] || text;
      if (!EDIBLE.includes(vote)) return msg('請先看菜單線索，再投票選一類可食剩食，飯麵、肉蛋或蔬菜水果，湯醬是液體帳不參加投票', [...EDIBLE, '菜單雞腿飯', '菜單排骨飯', '菜單素食餐']);
      s.vote = vote; s.state = 'weighing'; s.badges.push('完成預測'); touch(s, '投票預測');
      return startWeighing(s,'first',`你投${vote}最可疑，記住了，吃完去秤，一步一步填`);
    }
    case 'weighing':
      return handleWeighStep(s, text);
    case 'answer': {
      const cannot = text === '證據不足無法判定' || text === '無法判定';
      if (s.answerRound === 3 && !cannot && text !== '選好了') {
        if (!CAUSES.includes(text)) return roundPrompt(s, '點原因按鈕選多重真兇，或選證據不足無法判定');
        if (!s.causes.includes(text)) s.causes.push(text);
        touch(s, '多重真兇');
        return roundPrompt(s, `已選${s.causes.join('、')}`);
      }
      if (s.answerRound === 3 && text === '選好了' && !s.causes.length && !s.cannotJudge) {
        return roundPrompt(s, '先選至少一個原因，或選證據不足無法判定');
      }
      if (!cannot && text !== '選好了' && text.length < 2) return roundPrompt(s, '點按鈕或打一句，不要只寫口號');
      if (cannot) { s.cannotJudge = true; s.causes = []; }
      if (text !== '選好了') s.answers.push(`第${s.answerRound}輪，${text}`);
      if (s.answerRound === 2 && !cannot) s.evidence.push(text);
      touch(s, `AI追問第${s.answerRound}輪`);
      if (s.answerRound < 3) { s.answerRound++; return roundPrompt(s); }
      s.state = 'commitment'; if (!s.badges.includes('完成推理')) s.badges.push('完成推理');
      const causes = s.cannotJudge ? '證據不足無法判定，先選保守做法下一餐再查' : `多重真兇，${s.causes.join('、')}`;
      return msg(`三輪追問結束，推理寫進碳帳本了\n第四站決策大廳，真兇分類是${s.culprit}，${causes}\n下次份量怎麼改，選一個全組做得到又不會讓人吃不飽的`, ACTIONS);
    }
    case 'satiety': {
      if (!SATIETY.includes(text)) return msg('點飽足感按鈕，大家吃得怎麼樣', SATIETY);
      s.satiety = text; s.state = 'replay'; touch(s, '飽足感');
      return msg(`飽足感記下了，${text}\n最後一題，第二次意願，下次還想再玩一次嗎`, REPLAY);
    }
    case 'replay': {
      if (!REPLAY.includes(text)) return msg('點第二次意願按鈕，下次還想再玩嗎', REPLAY);
      s.replayWillingness = text; touch(s, '第二次意願');
      return finalize(s);
    }
    case 'commitment': {
      const action = { '小份主食': '小份飯麵', '蔬菜小份': '蔬菜水果小份' }[text] || text;
      if (!ACTIONS.includes(action)) return msg('請點一個份量做法', ACTIONS);
      s.commitment = action; s.state = 'await_next'; s.badges.push('拿到承諾卡'); ensurePrediction(s); touch(s, '承諾卡');
      return msg(`承諾卡\n${s.group} ${s.role}\n真兇分類 ${s.culprit}\n多重真兇 ${s.cannotJudge ? '證據不足無法判定' : s.causes.join('、')}\n下次改 ${action}\n下一餐再秤，每人可食公斤有降又沒人吃不飽才打得贏浪費怪獸${predictionSummary(s)}\n\n到下一餐時點下一餐再秤，也可以先看低碳三方案`, ['碳帳本', '下一餐再秤', 'AI預測下一餐', '低碳三方案']);
    }
    case 'next_weighing':
      return handleWeighStep(s, text);
    case 'await_next':
      return gate(s, '承諾卡拿到了，下一餐吃完點下一餐再秤驗證');
    default:
      return help();
  }
}

module.exports = { ROLES, CATEGORIES, EDIBLE, LIQUID, INEDIBLE, MENU_CLUES, ROUND1_REASONS, ROUND2_EVIDENCE, CAUSES, SATIETY, REPLAY, CATEGORY_ALIASES, EVENTS, STATIONS, ACTIONS, WEIGH_FORMAT, SOURCES, classSessions, newSession, handle,
  parseWeighing, validateWeighing, ensurePrediction, predictionSummary, mealRecord, WEIGH_STEPS, WEIGH_DEFAULTS, CONFIRM_BUTTONS, todayTaipei, sortedEdible, edibleTotal, accountTotals, ledger, progressText, pendingTask, help };
