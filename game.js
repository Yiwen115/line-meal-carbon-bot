'use strict';
const { predictNextMeal, evaluatePrediction, predictionText, plansText } = require('./prediction');

// 切實際版原則，不把廚餘倒出來分、不用分類秤
// 證據只有四種，餐盤拍照估比例、學生自評、整桶秤一次總重、供餐量記錄
// 照片比例和自評是估算線索，整桶總重才是實秤數字，兩者不混稱
const ROLES = {
  '廚師': { clue: '你知道今天備餐量比平常多，廚房怕不夠吃', secret: '秘密任務，只能暗示不能直說，你懷疑飯麵份量固定太大', hint: '我只說一句，今天鍋子裡的量好像沒有跟人數一起變' },
  '學生': { clue: '你知道同學常說吃不完，但很少有人說是哪一類', secret: '秘密任務，只能暗示不能直說，你覺得大家先拿太多才吃不完', hint: '我只說一句，餐盤一開始就裝得很滿' },
  '農夫': { clue: '你知道食材從生產到餐桌都有成本，浪費不只在廚餘桶', secret: '秘密任務，只能暗示不能直說，你在意被丟掉的是能吃的部分', hint: '我只說一句，餐盤照片看得出哪一類剩最多' },
  '餐廳老闆': { clue: '你知道售價與備餐壓力，備太少怕客訴，備太多會剩', secret: '秘密任務，只能暗示不能直說，你想試小份選項但怕沒人選', hint: '我只說一句，如果有小份可以選，事情可能不一樣' },
  '清運人員': { clue: '你知道廚餘桶最後整桶秤總重就好，不用倒出來分', secret: '秘密任務，只能暗示不能直說，你看過湯和骨頭讓總重變大', hint: '我只說一句，整桶總重含湯和骨頭，菜單不一樣不能亂比' },
};
const PHOTO_CATEGORIES = ['飯麵', '肉蛋', '蔬菜水果'];
const CATEGORY_ALIASES = { '主食': '飯麵', '蛋白質': '肉蛋' };
const PHOTO_SHARES = { '約四分之一': 0.25, '約三分之一': 0.33, '約一半': 0.5, '超過一半': 0.65 };
const SELF_RATINGS = ['幾乎吃光', '剩一點點', '剩約一半', '剩很多'];
const MENU_CLUES = {
  '雞腿飯': '今日菜單線索，雞腿飯，飯麵份量固定，肉蛋通常受歡迎，蔬菜水果要看今天好不好吃，先看菜單再投票，不要亂猜',
  '排骨飯': '今日菜單線索，排骨飯，骨頭會讓整桶總重變大，不代表浪費變多，餐盤照片看飯麵和蔬菜水果剩多少，先看菜單再投票',
  '素食餐': '今日菜單線索，素食餐，肉蛋那格看豆製品和蛋，蔬菜水果種類多，要想哪一類最容易剩，先看菜單再投票',
};
const ROUND1_REASONS = ['供餐量太多', '份量固定太大', '菜色不喜歡', '吃不方便', '時間太趕', '證據不足無法判定'];
const ROUND2_EVIDENCE = ['供餐量證據', '餐盤照片證據', '總桶重量證據', '事件卡證據', '學生自評證據', '證據不足無法判定'];
const CAUSES = ['供餐量太多', '份量固定太大', '菜色不喜歡', '吃不方便', '時間太趕', '先拿太多'];
const SATIETY = ['吃很飽', '剛剛好', '有點餓', '吃不飽'];
const REPLAY = ['想再玩一次', '普通', '不想再玩'];
const EVENTS = [
  '路上事件，飯麵免費加大，很多人多拿了一份',
  '路上事件，有人臨時請假，備餐量沒有跟著改',
  '路上事件，廚房怕不夠，備餐比平常多',
  '路上事件，今天菜色比較鹹，大家吃得比較慢',
  '路上事件，午休時間被壓縮，大家吃得比較趕',
];
const STATIONS = ['餐廳門口', '廚房後場', '餐盤證據室', '決策大廳', '下一餐之門'];
const ACTIONS = ['小份飯麵', '先少拿再加', '分享餐', '蔬菜水果小份', '湯另外裝'];
const SOURCES = ['學校午餐', '學校餐廳', '校外餐廳', '便當', '自助餐', '家庭餐桌', '其他'];
// FOODWISE 2.0，學生拍照、選擇、決策，AI教練依個人紀錄出情境挑戰
const SELF_REASONS = ['份量太多', '不喜歡這道菜', '時間不夠', '已經吃飽了', '吃起來不方便'];
const CHALLENGES = {
  '份量太多': ['下一餐先選小份', '先少拿，不夠再加', '打菜時說飯少一點'],
  '不喜歡這道菜': ['先吃一口再決定', '配喜歡的菜一起吃', '跟老師說想換烹調方式'],
  '時間不夠': ['先吃主菜再聊天', '午餐前先洗手排隊', '先吃最容易剩的那道'],
  '已經吃飽了': ['先少拿，不夠再加', '下一餐先選小份', '吃飽就停，不硬撐'],
  '吃起來不方便': ['請老師幫忙切小一點', '先處理難吃的部分', '跟同學分享大份的'],
  '供餐量太多': ['下一餐先選小份', '先少拿，不夠再加', '打菜時說飯少一點'],
  '份量固定太大': ['下一餐先選小份', '先少拿，不夠再加', '打菜時說飯少一點'],
  '菜色不喜歡': ['先吃一口再決定', '配喜歡的菜一起吃', '跟老師說想換烹調方式'],
  '吃不方便': ['請老師幫忙切小一點', '先處理難吃的部分', '跟同學分享大份的'],
  '時間太趕': ['先吃主菜再聊天', '午餐前先洗手排隊', '先吃最容易剩的那道'],
  '先拿太多': ['先少拿，不夠再加', '下一餐先選小份', '先看餐盤再決定拿多少'],
};
const classSessions = new Map();

function newSession() {
  return { state: 'idle', mode: 'line', group: null, role: null, roles: [], secret: null, event: null, vote: null, voteReason: null,
    classCode: null, isTeacher: false, source: null, nextSource: null,
    observation: null, nextObservation: null, people: null, supplyKg: null, menu: null, date: null,
    nextPeople: null, nextSupplyKg: null, nextMenu: null, nextDate: null,
    culprit: null, culprits: [], answers: [], commitment: null, badges: [],
    pendingObservation: null, pendingStage: null, obsDraft: null, obsStep: null, obsStage: 'first', qualityIssues: [], audit: [], updatedAt: null,
    manualTakeover: false, takeoverReason: null, awaitingTakeoverReason: false, failureReason: null,
    menuClue: null, answerRound: 0, causes: [], evidence: [], cannotJudge: false,
    satiety: null, replayWillingness: null, startedAt: null, completedAt: null, ending: null,
    mealHistory: [], prediction: null, predictionEvaluation: null, selectedPlan: null,
    fragments: [], monsterHp: null, searches: 0,
    selfReason: null, coachAdvice: null, challengeOptions: null, personalLedger: [] };
}
function qr(items) { return items.map(t => ({ type: 'action', action: { type: 'message', label: t.slice(0, 20), text: t } })); }
function msg(text, items) {
  const m = { type: 'text', text };
  if (items && items.length) m.quickReply = { items: qr(items.slice(0, 13)) };
  return [m];
}
function touch(s, action) {
  s.updatedAt = new Date().toISOString();
  if (action) s.audit.push({ at: s.updatedAt, action, mode: s.mode, group: s.group, role: s.role });
}
// 劇情層，線索碎片收集與浪費怪獸血條，讓每一步都是破案不是填表
const FRAGMENT_TOTAL = 8;
const ROLE_FRAGMENTS = {
  '廚師': '碎片，鍋邊的備餐單，量好像沒有跟人數一起變',
  '學生': '碎片，餐盤邊的抱怨聲，有人說一開始就裝太滿',
  '農夫': '碎片，田裡的收成單，能吃的被丟掉最可惜',
  '餐廳老闆': '碎片，櫃檯的小份價目表，還沒人敢推出來',
  '清運人員': '碎片，廚餘桶邊的秤，整桶秤一次就知道總重',
};
const SCENES = [
  '餐廳門口，地上有一串濕腳印，往廚房方向去，腳印旁掉了一粒飯',
  '廚房後場，備餐單被風吹到角落，上面的人數跟今天好像不一樣',
  '餐盤證據室，桌上只有一台相機和一台秤，不用把廚餘倒出來，怪獸在門外偷聽',
  '決策大廳，牆上掛著上一餐的餐盤照片，餐盤滿到看不見盤子邊',
  '下一餐之門，門縫透出飯菜香，浪費怪獸的肚子咕嚕叫了一聲',
];
function addFragment(s, id, text) {
  if (!Array.isArray(s.fragments)) s.fragments = [];
  if (!s.fragments.some(f => f.id === id)) s.fragments.push({ id, text });
  return s.fragments.length;
}
function fragmentsText(s) {
  const list = (s.fragments || []).map(f => f.text).join('\n');
  return `線索碎片 ${(s.fragments || []).length}/${FRAGMENT_TOTAL}${list ? '\n' + list : '，還沒收集到，開始解謎就會拿到第一片'}`;
}
function monsterHpFrom(perPersonKg) { return Math.max(5, Math.min(100, Math.round(perPersonKg * 1000))); }
function monsterBar(hp) {
  const filled = Math.max(0, Math.min(10, Math.round(hp / 10)));
  return '█'.repeat(filled) + '░'.repeat(10 - filled);
}
function monsterText(s) {
  if (s.monsterHp == null) return '浪費怪獸還躲在廚餘桶後面，秤完總桶才會現身';
  return `浪費怪獸血條 ${monsterBar(s.monsterHp)} HP${s.monsterHp}`;
}
function fmt(n) { return Number(n).toFixed(2); }
function pct(n) { return n == null ? '未算' : `${Math.round(n * 100)}%`; }

// 解析最後確認的修正文字，只改一格，不用整串格式
function parseConfirmPatch(text) {
  const p = text.match(/人數\s*[:：]?\s*([0-9]+)/);
  const supply = text.match(/供餐量\s*[:：]?\s*([0-9]+(?:\.[0-9]+)?)/);
  const menu = text.match(/菜單\s*[:：=]?\s*([^\s，,]+)/);
  const date = text.match(/日期\s*[:：]?\s*(\d{4}-\d{2}-\d{2})/);
  const source = text.match(/來源\s*[:：=]?\s*([^\s，,]+)/);
  return { people: p ? Number(p[1]) : null, supplyKg: supply ? Number(supply[1]) : null,
    menu: menu ? menu[1] : null, date: date ? date[1] : null, source: source ? source[1] : null };
}
// 資料品質檢查，errors 擋下不解鎖，warnings 是異常提醒，確認無誤後才接受
function validateObservation(obs, opts = {}) {
  const errors = [], warnings = [];
  if (obs.totalKg == null) errors.push('還沒秤整桶總重');
  else if (obs.totalKg < 0) errors.push('總桶公斤不能是負的');
  if (obs.people == null) errors.push('還沒填用餐人數');
  else if (obs.people === 0) errors.push('人數是0，沒辦法算每人公斤，請確認人數');
  if (obs.supplyKg != null && obs.supplyKg <= 0) errors.push('供餐量要是大於0的公斤數，不知道就選不知道供餐量');
  if (!obs.menu) errors.push('還沒填菜單');
  if (!obs.source) errors.push(`還沒填來源，例如來源${SOURCES[0]}`);
  if (!obs.date) errors.push('還沒填日期，格式日期2026-12-29');
  else if (Number.isNaN(Date.parse(obs.date))) errors.push('日期格式不正確，請用日期2026-12-29');
  if (opts.previousDate && obs.date && obs.date < opts.previousDate) {
    errors.push(`日期顛倒，下一餐日期${obs.date}比上一餐${opts.previousDate}還早，請確認`);
  }
  if (obs.totalKg != null && obs.totalKg >= 50) warnings.push(`整桶總重${obs.totalKg}公斤異常大，是不是單位打錯或多打一個0`);
  if (obs.supplyKg && obs.totalKg != null && obs.totalKg > obs.supplyKg) {
    warnings.push(`整桶總重${fmt(obs.totalKg)}公斤比供餐量${obs.supplyKg}公斤還多，可能是桶重沒扣或供餐量記錯，請確認`);
  }
  if (obs.people > 0 && obs.totalKg != null && obs.totalKg / obs.people > 2) {
    warnings.push(`每人總廚餘${fmt(obs.totalKg / obs.people)}公斤異常高，請確認人數與總重`);
  }
  if (obs.people > 500) warnings.push(`人數${obs.people}異常多，請確認是不是多打一個0`);
  // 自評和實秤差太多時提醒，不擋下，可能是自評不準或供餐量記錯
  if (obs.supplyKg && obs.totalKg != null && obs.selfRating) {
    const rate = obs.totalKg / obs.supplyKg;
    if (obs.selfRating === '幾乎吃光' && rate > 0.4) warnings.push(`自評幾乎吃光，但總桶佔供餐量${pct(rate)}，兩個證據差很多，請確認`);
    if (obs.selfRating === '剩很多' && rate < 0.05) warnings.push(`自評剩很多，但總桶只佔供餐量${pct(rate)}，兩個證據差很多，請確認`);
  }
  return { errors, warnings };
}
function observationText(obs) {
  if (!obs) return '還沒有觀察紀錄';
  const photo = obs.photoTaken
    ? `餐前照片${obs.photoBefore ? '已拍' : '未拍'}，餐後照片已拍，不拍臉，照片估${obs.photoCategory || '看不出來'}剩最多${obs.photoShare != null ? `，約佔剩食${pct(obs.photoShare)}，這是照片估算不是分類秤重，不換算成該類公斤` : '，比例看不出來'}`
    : `餐前照片${obs.photoBefore ? '已拍' : '未拍'}，餐後沒拍照，用學生自評當線索`;
  const supply = obs.supplyKg != null ? `供餐量${obs.supplyKg}公斤，總桶佔供餐量${pct(obs.leftoverRate)}` : '供餐量，不知道，已記錄不知道，不亂猜';
  return `${photo}\n學生自評，${obs.selfRating || '未填'}，自評原因${obs.selfReason || '未填'}\n整桶總重${fmt(obs.totalKg)}公斤，每人${fmt(obs.perPersonTotalKg)}公斤，整桶含湯和骨頭果皮\n${supply}`;
}
function stationIndex(s) {
  if (!s.group || !s.role) return 0;
  if (!s.vote) return 1;
  if (!s.observation) return 2;
  if (!s.commitment) return 3;
  return 4;
}
const OBS_STEP_LABELS = {
  photo_before: '餐前拍照', photo: '餐後拍照', photo_category: '看照片哪一類剩最多', photo_share: '照片估比例', self_reason: '自評剩食原因',
  self_rating: '學生自評剩多少', total_weight: '整桶秤總重', supply: '供餐量記錄', confirm: '最後確認',
};
function pendingTask(s) {
  switch (s.state) {
    case 'choose_group': return '未完成任務，選組別';
    case 'choose_role': return '未完成任務，選角色拿秘密任務';
    case 'choose_role_more': return '未完成任務，選兼任角色或點完成選角';
    case 'vote': return '未完成任務，投票猜哪一類剩最多';
    case 'await_observation': return '未完成任務，吃完點輸入秤重進餐盤證據室';
    case 'observation': return `未完成任務，餐盤證據，${OBS_STEP_LABELS[s.obsStep] || '觀察'}`;
    case 'confirm_anomaly': return '未完成任務，確認異常數據是否無誤';
    case 'answer': return `未完成任務，AI追問第${s.answerRound || 1}/3輪`;
    case 'satiety': return '未完成任務，回答飽足感';
    case 'replay': return '未完成任務，回答第二次意願';
    case 'commitment': return '未完成任務，選份量做法拿承諾卡';
    case 'await_next': return `未完成任務，下一餐再觀察驗證承諾，${s.commitment}`;
    case 'next_observation': return `未完成任務，下一餐餐盤證據，${OBS_STEP_LABELS[s.obsStep] || '觀察'}`;
    case 'done': return '五站已完成，可以看碳帳本或重新開始';
    default: return '還沒開始，點開始解謎進第一站';
  }
}
function progressText(s) {
  const idx = stationIndex(s);
  const kgText = s.observation
    ? `已秤整桶總重${fmt(s.observation.totalKg)}公斤，每人${fmt(s.observation.perPersonTotalKg)}公斤，照片估${s.observation.photoCategory || '看不出來'}剩最多，自評${s.observation.selfRating || '未填'}`
    : '還沒進餐盤證據室';
  return `目前進度，第${idx + 1}站${STATIONS[idx]}，線索碎片${(s.fragments || []).length}/${FRAGMENT_TOTAL}，${monsterText(s)}\n場次 ${s.classCode || '未加入'}，組別 ${s.group || '未選'}，角色 ${(s.roles && s.roles.length ? s.roles.join('兼') : s.role) || '未選'}，模式 ${s.mode === 'paper' ? '紙本代輸入' : 'LINE'}${s.manualTakeover ? '，教師人工接手中' : ''}\n${kgText}\n${pendingTask(s)}`;
}
function resumePrompt(s) {
  if ((s.state === 'observation' || s.state === 'next_observation') && s.obsDraft) return obsPrompt(s, progressText(s));
  const buttons = {
    choose_group: ['第1組', '第2組', '第3組', '第4組', '第5組', '第6組'],
    choose_role: Object.keys(ROLES), vote: [...PHOTO_CATEGORIES, '菜單雞腿飯', '菜單排骨飯', '菜單素食餐'], commitment: s.challengeOptions || ACTIONS,
    answer: s.answerRound === 1 ? ROUND1_REASONS : s.answerRound === 2 ? ROUND2_EVIDENCE : [...CAUSES, '證據不足無法判定', '選好了'],
    satiety: SATIETY, replay: REPLAY,
    confirm_anomaly: ['確認無誤', '重新輸入'],
    await_observation: ['輸入秤重', '我的線索', '碳帳本'],
    await_next: ['下一餐再秤', '碳帳本', 'AI預測下一餐'],
  }[s.state] || ['輸入秤重', '我的線索', '碳帳本', '下一餐再秤'];
  return msg(`${progressText(s)}\n\n接著做這一站，不用從頭開始`, buttons);
}
function mealRecord(s, stage) {
  const obs = stage === 'next' ? s.nextObservation : s.observation;
  return { date: obs.date, menu: obs.menu, source: obs.source, people: obs.people, supplyKg: obs.supplyKg,
    totalKg: obs.totalKg, photoTaken: obs.photoTaken, photoCategory: obs.photoCategory, photoShare: obs.photoShare,
    selfRating: obs.selfRating, selfReason: obs.selfReason || null, photoBefore: !!obs.photoBefore, satiety: stage === 'next' ? s.satiety : null };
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
  const ev = s.predictionEvaluation ? `\n預測驗證，實際整桶${s.predictionEvaluation.actualTotalKg.toFixed(2)}公斤，歷史平均誤差${s.predictionEvaluation.baselineAbsoluteErrorKg.toFixed(2)}公斤，AI誤差${s.predictionEvaluation.modelAbsoluteErrorKg.toFixed(2)}公斤` : '';
  return `\nAI預測下一餐整桶總重，${p.dataLabel}，資料${p.dataCount}餐，信心${p.confidence.level}，歷史平均${p.baseline.totalKg.toFixed(2)}公斤，AI預測${p.model.totalKg.toFixed(2)}公斤${bt}${s.selectedPlan ? `，已選${s.selectedPlan}方案` : ''}${ev}`;
}
function ledger(s) {
  if (!s.observation) return `碳帳本還沒有觀察紀錄\n${progressText(s)}\n\n${personalLedgerText(s)}`;
  const obs = s.observation;
  const next = s.nextObservation ? `\n下一餐整桶總重${fmt(s.nextObservation.totalKg)}公斤，每人${fmt(s.nextObservation.perPersonTotalKg)}公斤，照片估${s.nextObservation.photoCategory || '看不出來'}剩最多，自評${s.nextObservation.selfRating || '未填'}` : '';
  const causes = s.cannotJudge ? '證據不足無法判定，案件繼續調查' : (s.causes.length ? `多重真兇，${s.causes.join('、')}` : '');
  const extra = [s.satiety ? `飽足感${s.satiety}` : '', s.replayWillingness ? `第二次意願${s.replayWillingness}` : '', s.ending ? `結局${s.ending}` : ''].filter(Boolean).join('，');
  return `一餐碳帳本三欄帳，案件消失的午餐，線索碎片${(s.fragments || []).length}/${FRAGMENT_TOTAL}，${monsterText(s)}\n${s.group || ''} ${obs.date || ''} ${obs.menu || ''} 人數${obs.people}人\n\n看到多少\n${observationText(obs)}${next}\n不用把廚餘倒出來分，照片比例是估算，整桶總重是實秤\n\n為什麼剩\n${[causes, s.answers.join('，')].filter(Boolean).join('，') || '還沒推理，第三站回答追問後會寫進來'}${extra ? '\n' + extra : ''}\n\n下次改多少\n${s.commitment ? s.commitment : '還沒定案，第四站選份量做法後會寫進來'}\n\n${pendingTask(s)}${predictionSummary(s)}${s.coachAdvice ? '\nAI教練，' + s.coachAdvice : ''}\n\n${personalLedgerText(s)}\n碳排只在有可靠食材係數來源時才換算，整桶總重不能直接算碳排，沒來源只寫公斤`;
}
function clueText(s) {
  if (!s.role) return `還沒選角色，先點開始解謎選組別和角色\n${progressText(s)}`;
  const roles = s.roles && s.roles.length ? s.roles : [s.role];
  return `我的線索\n組別 ${s.group}\n角色 ${roles.join('兼')}\n${roles.map(r => `線索，${ROLES[r].clue}`).join('\n')}\n${s.secret}\n暗示句，${roles.map(r => ROLES[r].hint).join('，')}，把這句說給組員聽，不要直接講出秘密任務\n${s.event ? s.event + '\n' : ''}${fragmentsText(s)}\n${monsterText(s)}\n${progressText(s)}`;
}
function help() {
  return msg('歡迎來到FOODWISE一餐碳帳本剩食偵探2.0，五站大冒險\n案件，消失的午餐，學生不用倒廚餘、不用分類秤重，只做三件事，拍照、選擇、決策\n\n點開始解謎，選組別和角色，拿秘密任務\n先看今日菜單線索，再投票猜哪一類剩最多，飯麵、肉蛋、蔬菜水果\n餐前拍一張餐盤照片，吃完再拍一張，只拍餐盤不拍臉，機器人不下載保存照片\n看照片估哪一類剩最多、大約佔多少，再自評剩多少和為什麼剩，份量太多、不喜歡這道菜、時間不夠、已經吃飽了、吃起來不方便\n整桶總重由老師或組長秤一次就好，學生不用碰廚餘，供餐量不知道就選不知道\nAI教練會看你個人碳帳本的紀錄，給你下一餐的情境挑戰，接受挑戰就是承諾，下一餐再拍照驗證\n打個人碳帳本看學習歷程，打AI教練看專屬建議，打情境挑戰看這一餐的挑戰\n沒手機的組別由組長或老師打紙本代輸入\n\n圖文選單是快捷入口，不是跳關按鈕，還沒到那一站會提醒你先完成目前任務',
    ['開始解謎', '輸入秤重', '我的線索', '個人碳帳本', '下一餐再秤', 'AI教練', '情境挑戰']);
}
function gate(s, need) {
  return msg(`還不能跳關，${need}\n${progressText(s)}`, ['繼續解謎', '我的線索', '碳帳本']);
}
function roundPrompt(s, intro = '') {
  const obs = s.observation;
  const hit = obs.photoCategory && s.vote === obs.photoCategory;
  if (s.answerRound === 1) {
    return msg(`${intro ? intro + '\n\n' : ''}偵探審問室，嫌疑犯坐在燈下，AI追問第1/3輪，新線索，預測和照片的落差\n你投${s.vote}${s.voteReason ? `，理由是${s.voteReason}` : ''}，餐盤照片估${obs.photoCategory || '看不出來'}剩最多${obs.photoShare != null ? `，約佔剩食${pct(obs.photoShare)}` : ''}，學生自評${obs.selfRating}\n${obs.photoCategory ? (hit ? '猜中了也要說證據，照片只是估算' : '猜錯了，這就是落差') : '照片看不出來，不能硬指認'}\n為什麼會這樣，點一個原因或直接打一句，證據不足就選無法判定，不要硬猜`, ROUND1_REASONS);
  }
  if (s.answerRound === 2) {
    return msg(`${intro ? intro + '\n\n' : ''}審問繼續，證物一件件攤開，AI追問第2/3輪，新線索，供餐和總桶\n${obs.supplyKg != null ? `供餐量${obs.supplyKg}公斤，` : '供餐量不知道，'}人數${obs.people}人，整桶總重${fmt(obs.totalKg)}公斤，每人${fmt(obs.perPersonTotalKg)}公斤${obs.leftoverRate != null ? `，總桶佔供餐量${pct(obs.leftoverRate)}` : ''}\n整桶含湯和骨頭果皮，總重變大不一定是浪費變多\n${s.event}\n哪一個證據最能支持你的原因，證據不足就選無法判定`, ROUND2_EVIDENCE);
  }
  const picked = s.causes.length ? `已選${s.causes.join('、')}，可以再選或點選好了` : '真兇通常不只一個，選1到3個原因，選完點選好了';
  return msg(`${intro ? intro + '\n\n' : ''}審問最後一輪，怪獸在門外聽，AI追問第3/3輪，新線索，改善不能讓人吃不飽\n下一餐菜色和人數可能不同，整桶總重又含湯和骨頭，不能只比總公斤，要看每人總公斤、照片估比例、自評和飽足感\n${picked}，證據不足就選無法判定`, [...CAUSES, '證據不足無法判定', '選好了']);
}
function finalize(s) {
  const before = s.observation.perPersonTotalKg;
  const after = s.nextObservation.perPersonTotalKg;
  const hungry = s.satiety === '有點餓' || s.satiety === '吃不飽';
  const improved = after < before;
  const win = improved && !hungry && !s.cannotJudge;
  s.ending = s.cannotJudge ? '證據不足，案件需要繼續調查'
    : improved && hungry ? '剩食變少但有人沒吃飽，不能算成功'
    : improved ? '成功改善且維持飽足，真正的源頭減量者'
    : '找到問題但改善無效，下一輪換做法';
  addFragment(s, '下一餐驗證', '碎片，下一餐的餐盤照片和總桶重量，承諾有沒有做到寫在上面');
  if (win) s.monsterHp = 0; else s.monsterHp = monsterHpFrom(after);
  s.state = 'done'; s.completedAt = new Date().toISOString();
  if (win && !s.badges.includes('擊敗浪費怪獸')) s.badges.push('擊敗浪費怪獸');
  touch(s, '結案');
  const causes = s.cannotJudge ? '證據不足無法判定' : (s.causes.join('、') || s.culprit);
  return msg(`${win ? '浪費怪獸倒下，逃出成功' : '未破案，浪費怪獸還在，但拿到下一輪線索'}\n雙結局判定，${win ? '好結局，消失的午餐找回來了' : '未完結局，案件還沒結束，怪獸等你們下一輪'}\n結局，${s.ending}\n${monsterText(s)}\n每人整桶總廚餘 ${fmt(before)}公斤變${fmt(after)}公斤，整桶含湯和骨頭果皮，菜單不同要小心比較\n飽足感${s.satiety}，第二次意願${s.replayWillingness}，本組完成率5/5站，線索碎片${s.fragments.length}/${FRAGMENT_TOTAL}\n承諾做法 ${s.commitment}${predictionSummary(s)}\n徽章 ${s.badges.join('、')}\n\n偵探結案卡，可以截圖分享\n案件，消失的午餐，${s.group}，角色${s.role}\n投票指認${s.vote}${s.voteReason ? `，理由${s.voteReason}` : ''}，照片估${s.culprit}剩最多，多重真兇${causes}\n作戰做法${s.commitment}，每人總廚餘${fmt(before)}公斤變${fmt(after)}公斤，飽足感${s.satiety}\n${win ? '總量下降且沒人餓肚子，結案' : '下一輪換做法再試，這不是失敗，是下一條線索，請打失敗原因加一句，例失敗原因份量沒改到'}`,
    win ? ['碳帳本', 'AI預測下一餐', '低碳三方案', '重新開始'] : ['碳帳本', '失敗原因', 'AI預測下一餐', '重新開始']);
}
function buildObservation(d) {
  const totalKg = d.totalGrams / 1000;
  return {
    photoBefore: !!d.photoBefore, photoTaken: !!d.photoTaken, photoCategory: d.photoCategory || null, selfReason: d.selfReason || null,
    photoShare: d.photoShare == null ? null : d.photoShare,
    selfRating: d.selfRating || null,
    totalKg, totalGrams: d.totalGrams,
    people: d.people, supplyKg: d.supplyKg == null ? null : d.supplyKg,
    menu: d.menu, source: d.source, date: d.date,
    perPersonTotalKg: d.people ? totalKg / d.people : null,
    leftoverRate: d.supplyKg ? totalKg / d.supplyKg : null,
  };
}
function acceptObservation(s, obs, stage) {
  if (stage === 'next') {
    s.nextObservation = obs; s.nextPeople = obs.people; s.nextSupplyKg = obs.supplyKg;
    s.nextMenu = obs.menu; s.nextDate = obs.date; s.nextSource = obs.source;
    const before = s.observation.perPersonTotalKg;
    const after = obs.perPersonTotalKg;
    if (s.prediction && !s.prediction.demo) s.predictionEvaluation = evaluatePrediction(s.prediction, mealRecord(s, 'next'));
    if (!Array.isArray(s.mealHistory)) s.mealHistory = [];
    s.mealHistory.push(mealRecord(s, 'next'));
    recordPersonal(s, 'next', obs);
    s.state = 'satiety'; s.monsterHp = monsterHpFrom(after);
    touch(s, '下一餐再觀察');
    return msg(`下一餐之門打開，浪費怪獸衝出來，${after < before ? '牠的肚子明顯變小了，搖搖晃晃' : '牠的肚子沒有變小，還在得意'}\n${monsterText(s)}\n下一餐觀察完了，每人整桶總廚餘 ${fmt(before)}公斤變${fmt(after)}公斤\n${observationText(obs)}\n先回答飽足感，剩食變少但吃不飽不能算成功，大家吃得怎麼樣${s.predictionEvaluation ? `\n預測驗證，實際整桶${s.predictionEvaluation.actualTotalKg.toFixed(2)}公斤，歷史平均誤差${s.predictionEvaluation.baselineAbsoluteErrorKg.toFixed(2)}公斤，AI誤差${s.predictionEvaluation.modelAbsoluteErrorKg.toFixed(2)}公斤，單餐不能證明模型普遍較好` : ''}`, SATIETY);
  }
  s.selfReason = obs.selfReason || s.selfReason; recordPersonal(s, 'first', obs);
  s.observation = obs; s.people = obs.people; s.supplyKg = obs.supplyKg; s.menu = obs.menu; s.date = obs.date; s.source = obs.source;
  if (!Array.isArray(s.mealHistory)) s.mealHistory = [];
  s.mealHistory.push(mealRecord(s, 'first'));
  s.culprits = obs.photoCategory ? [obs.photoCategory] : [];
  s.culprit = obs.photoCategory || '看不出來';
  s.state = 'answer'; s.answerRound = 1; s.causes = []; s.evidence = []; s.cannotJudge = false;
  if (!s.badges.includes('餐盤證據解鎖')) s.badges.push('餐盤證據解鎖');
  addFragment(s, '餐盤證據', `碎片，餐盤照片和總桶重量，照片估${s.culprit}剩最多，整桶${fmt(obs.totalKg)}公斤`);
  s.monsterHp = monsterHpFrom(obs.perPersonTotalKg);
  touch(s, '餐盤證據');
  const hit = obs.photoCategory && s.vote === obs.photoCategory;
  return roundPrompt(s, `餐盤證據室的門轟一聲打開，浪費怪獸從廚餘桶後面跳出來，${monsterText(s)}，血條就是每人整桶總公斤，下一餐降下來才能打敗牠\n證據解鎖，拿到線索碎片${s.fragments.length}/${FRAGMENT_TOTAL}\n${observationText(obs)}\n來源${obs.source}，菜單${obs.menu}\n你投${s.vote}，${obs.photoCategory ? (hit ? '照片估的跟你投的一樣，猜中了' : '照片估的跟你投的不一樣，這就是落差') : '照片看不出來，不能硬說猜中或猜錯'}`);
}

// 觀察流程，一步一個證據，拍照、自評、整桶總重、供餐量、最後確認
const OBS_DEFAULTS = { people: 30, menu: '雞腿飯', source: '學校午餐' };
const CONFIRM_BUTTONS = ['就這樣確認', '5人小組', '10人', '30人學校午餐', '來源便當', '來源自助餐', '菜單排骨飯', '菜單素食餐', '日期今天', '日期昨天', '上一步', '取消觀察'];
function todayTaipei(offset = 0) { const d = new Date(Date.now() + offset * 86400000); return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d); }
function obsPrompt(s, intro = '') {
  const d = s.obsDraft;
  const head = intro ? intro + '\n\n' : '';
  switch (s.obsStep) {
    case 'photo_before':
      return msg(`${head}第三站餐盤證據室，餐前先拍一張餐盤照片\n只拍餐盤不拍臉，機器人不下載保存照片，只記有沒有拍，餐前餐後兩張並排才看得出消失了多少\n可以直接傳照片給我，或拍好點餐前拍好了，沒辦法拍照就點跳過餐前拍照`, ['餐前拍好了', '跳過餐前拍照', '取消觀察']);
    case 'photo':
      return msg(`${head}吃完了，拍一張餐後照片\n只拍餐盤不拍臉，拍完照常倒廚餘，不用把廚餘倒出來分，也不用分類秤\n可以直接傳照片給我，或拍好點已拍餐盤照，機器人不下載保存照片，只記有沒有拍\n沒辦法拍照就點沒拍照用自評`, ['已拍餐盤照', '沒拍照用自評', '取消觀察']);
    case 'self_reason':
      return msg(`${head}自評原因時間，偵探不罵人，只找模式\n這一餐為什麼會剩，點最接近的，AI教練會依你的紀錄出下一餐情境挑戰`, [...SELF_REASONS, '上一步', '取消觀察']);
    case 'photo_category':
      return msg(`${head}照片證據到手，偵探放大照片看\n看餐盤照片，哪一類剩最多，估就好不用秤，看不出來就選看不出來`, [...PHOTO_CATEGORIES, '看不出來', '上一步', '取消觀察']);
    case 'photo_share':
      return msg(`${head}照片估${d.photoCategory}剩最多\n它大約佔餐盤剩食多少，估比例就好，這是估算不是秤重`, [...Object.keys(PHOTO_SHARES), '看不出來', '上一步', '取消觀察']);
    case 'self_rating':
      return msg(`${head}換學生自己說，證詞時間\n你們這組餐盤大概剩多少，點最接近的，不用打字`, [...SELF_RATINGS, '上一步', '取消觀察']);
    case 'total_weight':
      return msg(`${head}最後一個實秤數字，整桶總重\n廚餘桶不用倒出來，老師或組長把整桶放上秤，扣掉桶重，報公斤數就好\n直接打數字或點按鈕，範例2.8，也可以打2800公克`, ['1公斤', '2公斤', '2.8公斤', '5公斤', '還沒秤總桶', '上一步', '取消觀察']);
    case 'supply':
      return msg(`${head}供餐量記錄，廚房今天總共供了多少公斤\n知道就打數字或點按鈕，範例18，不知道就點不知道供餐量，不亂猜，之後還能在確認頁改`, ['3公斤', '6公斤', '18公斤', '不知道供餐量', '上一步', '取消觀察']);
    case 'confirm': {
      const obs = buildObservation(d);
      return msg(`${head}證據都到齊了，最後確認這一餐的資料\n${observationText(obs)}\n人數${d.people}人，菜單${d.menu}，來源${d.source}，日期${d.date}\n沒問題點就這樣確認，不對點按鈕改，或直接打要改的那格，例人數5、供餐量18、菜單排骨飯、來源便當、日期2026-12-29`, CONFIRM_BUTTONS);
    }
    default:
      return msg(`${head}${pendingTask(s)}`, ['繼續解謎', '碳帳本']);
  }
}
function startObservation(s, stage, intro) {
  s.state = stage === 'next' ? 'next_observation' : 'observation';
  s.obsStage = stage; s.obsStep = 'photo_before';
  s.obsDraft = stage === 'next' && s.people
    ? { people: s.people, menu: s.menu, source: s.source, date: todayTaipei(), photoBefore: false, photoTaken: false, photoCategory: null, photoShare: null, selfRating: null, selfReason: null, totalGrams: null, supplyKg: null }
    : { ...OBS_DEFAULTS, menu: s.menu || OBS_DEFAULTS.menu, date: todayTaipei(), photoBefore: false, photoTaken: false, photoCategory: null, photoShare: null, selfRating: null, selfReason: null, totalGrams: null, supplyKg: null };
  return obsPrompt(s, intro);
}
function finishObservation(s) {
  const obs = buildObservation(s.obsDraft);
  const { errors, warnings } = validateObservation(obs, { previousDate: s.obsStage === 'next' ? s.date : null });
  s.qualityIssues = [...errors, ...warnings];
  if (errors.length) {
    s.obsStep = 'confirm';
    return obsPrompt(s, `先修正，${errors.join('，')}`);
  }
  if (warnings.length) {
    s.pendingObservation = obs; s.pendingStage = s.obsStage; s.state = 'confirm_anomaly';
    touch(s, '觀察異常提醒');
    return msg(`異常數據提醒，先不要直接計算\n${warnings.map(w => `，${w}`).join('\n')}\n\n數字真的沒打錯就點確認無誤，打錯就點重新輸入重新觀察`, ['確認無誤', '重新輸入']);
  }
  const stage = s.obsStage; s.obsDraft = null; s.obsStep = null;
  return acceptObservation(s, obs, stage);
}
function handleConfirm(s, text) {
  const d = s.obsDraft;
  if (['就這樣確認', '確認', '就這樣'].includes(text)) { touch(s, '觀察最後確認'); return finishObservation(s); }
  const presets = {
    '5人小組': { people: 5 }, '10人': { people: 10 },
    '30人學校午餐': { people: 30, source: '學校午餐' },
    '來源便當': { source: '便當' }, '來源自助餐': { source: '自助餐' },
    '菜單排骨飯': { menu: '排骨飯' }, '菜單素食餐': { menu: '素食餐' },
    '日期今天': { date: todayTaipei() }, '日期昨天': { date: todayTaipei(-1) },
  };
  if (presets[text]) { Object.assign(d, presets[text]); touch(s, '觀察預設按鈕'); return obsPrompt(s, '好，已改好，確認一下'); }
  const p = parseConfirmPatch(text); let changed = false;
  if (p.people != null) { d.people = p.people; changed = true; }
  if (p.supplyKg != null) { d.supplyKg = p.supplyKg; changed = true; }
  if (p.menu) { d.menu = p.menu; changed = true; }
  if (p.source) { d.source = p.source; changed = true; }
  if (p.date) { d.date = p.date; changed = true; }
  if (text === '今天') { d.date = todayTaipei(); changed = true; }
  if (text === '昨天') { d.date = todayTaipei(-1); changed = true; }
  if (text === '不知道供餐量') { d.supplyKg = null; changed = true; }
  if (changed) { touch(s, '觀察確認修正'); return obsPrompt(s, '好，已改好，確認一下'); }
  return obsPrompt(s, '沒看懂要改哪格，點就這樣確認，或打人數5、供餐量18、菜單排骨飯、來源便當、日期2026-12-29');
}
function previousObsStep(s) {
  const d = s.obsDraft;
  switch (s.obsStep) {
    case 'photo': return 'photo_before';
    case 'photo_category': return 'photo';
    case 'photo_share': return 'photo_category';
    case 'self_rating': return d.photoTaken ? (d.photoCategory ? 'photo_share' : 'photo_category') : 'photo';
    case 'self_reason': return 'self_rating';
    case 'total_weight': return 'self_reason';
    case 'supply': return 'total_weight';
    case 'confirm': return 'supply';
    default: return 'photo';
  }
}
function parseKgInput(text) {
  const num = text.match(/^([0-9]+(?:\.[0-9]+)?)\s*(公克|克|g|公斤|kg)?$/i);
  if (!num) return null;
  const isGram = num[2] && /公克|克|^g$/i.test(num[2]);
  return Math.round(isGram ? Number(num[1]) : Number(num[1]) * 1000);
}
function handleObsStep(s, text) {
  if (!s.obsDraft) return startObservation(s, s.state === 'next_observation' ? 'next' : 'first', '一步一個證據，不用打一長串');
  const d = s.obsDraft;
  if (text === '取消觀察' || text === '取消秤重') {
    s.obsDraft = null; s.obsStep = null;
    s.state = s.obsStage === 'next' ? 'await_next' : 'await_observation';
    return msg('已取消觀察，進度保留，吃完準備好再點輸入秤重，不用倒廚餘也不用分類秤', ['輸入秤重', '我的線索', '碳帳本']);
  }
  if (text === '上一步') { s.obsStep = previousObsStep(s); return obsPrompt(s, '回到上一步，重新選這一格'); }
  switch (s.obsStep) {
    case 'photo_before': {
      if (text === '餐前拍好了' || text === '已拍餐盤照' || text === '餐盤照片' || text === '已拍照') {
        d.photoBefore = true; s.obsStep = 'photo'; touch(s, '餐前拍照');
        return obsPrompt(s, '喀嚓，餐前證據入袋，吃完再拍一張餐後照，兩張並排找腳印');
      }
      if (text === '跳過餐前拍照' || text === '沒拍照用自評' || text === '沒拍照') {
        d.photoBefore = false; s.obsStep = 'photo'; touch(s, '跳過餐前拍照');
        return obsPrompt(s, '沒關係，餐後照加自評也能破案');
      }
      return obsPrompt(s, '先拍餐前餐盤照傳給我，或點餐前拍好了，沒辦法拍照點跳過餐前拍照');
    }
    case 'photo': {
      if (text === '已拍餐盤照' || text === '餐盤照片' || text === '已拍照') {
        d.photoTaken = true; s.obsStep = 'photo_category'; touch(s, '餐盤拍照');
        return obsPrompt(s, '喀嚓，餐盤照片證據到手，怪獸的腳印旁邊多了一張照片');
      }
      if (text === '沒拍照用自評' || text === '沒拍照') {
        d.photoTaken = false; d.photoCategory = null; d.photoShare = null; s.obsStep = 'self_rating'; touch(s, '沒拍照用自評');
        return obsPrompt(s, '沒關係，沒照片也能破案，學生自評也是證詞');
      }
      return obsPrompt(s, '先拍餐盤照傳給我，或點已拍餐盤照，沒辦法拍照點沒拍照用自評');
    }
    case 'photo_category': {
      const cat = CATEGORY_ALIASES[text] || text;
      if (text === '看不出來') {
        d.photoCategory = null; d.photoShare = null; s.obsStep = 'self_rating'; touch(s, '照片看不出來');
        return obsPrompt(s, '照片看不出來就老實說，偵探不硬指認');
      }
      if (!PHOTO_CATEGORIES.includes(cat)) return obsPrompt(s, '點照片裡剩最多的那一類，飯麵、肉蛋、蔬菜水果，或看不出來');
      d.photoCategory = cat; s.obsStep = 'photo_share'; touch(s, '照片估類別');
      return obsPrompt(s, `照片裡${cat}最明顯，嫌疑犯先圈起來`);
    }
    case 'photo_share': {
      if (text === '看不出來') {
        d.photoShare = null; s.obsStep = 'self_rating'; touch(s, '照片比例看不出來');
        return obsPrompt(s, '比例看不出來就先記類別，不亂估數字');
      }
      if (!(text in PHOTO_SHARES)) return obsPrompt(s, '點照片估比例，約四分之一、約三分之一、約一半、超過一半，或看不出來');
      d.photoShare = PHOTO_SHARES[text]; s.obsStep = 'self_rating'; touch(s, '照片估比例');
      return obsPrompt(s, `照片估${d.photoCategory}約佔剩食${pct(d.photoShare)}，這是估算線索，等等用整桶總重對照`);
    }
    case 'self_rating': {
      if (!SELF_RATINGS.includes(text)) return obsPrompt(s, '點學生自評，幾乎吃光、剩一點點、剩約一半、剩很多');
      d.selfRating = text; s.obsStep = 'self_reason'; touch(s, '學生自評');
      return obsPrompt(s, `證詞記下了，學生自評${text}，怪獸在門外豎起耳朵`);
    }
    case 'self_reason': {
      if (!SELF_REASONS.includes(text)) return obsPrompt(s, '點自評原因，份量太多、不喜歡這道菜、時間不夠、已經吃飽了、吃起來不方便');
      d.selfReason = text; s.selfReason = text; s.obsStep = 'total_weight'; touch(s, '自評原因');
      return obsPrompt(s, `原因記下了，${text}，AI教練的筆記本翻開了`);
    }
    case 'total_weight': {
      if (text === '還沒秤總桶') {
        return obsPrompt(s, '先請老師或組長把整桶放上秤，扣掉桶重再報數字，進度會記住，秤好回來打公斤數就好，不用倒出來分');
      }
      const grams = parseKgInput(text);
      if (grams == null) return obsPrompt(s, '這一步只要打整桶總重公斤數，範例2.8，也可以打2800公克');
      d.totalGrams = grams; s.obsStep = 'supply'; touch(s, '整桶總重');
      return obsPrompt(s, `秤的數字跳了一下，整桶總重${fmt(grams / 1000)}公斤記下了，這是實秤數字`);
    }
    case 'supply': {
      if (text === '不知道供餐量') {
        d.supplyKg = null; s.obsStep = 'confirm'; touch(s, '供餐量不知道');
        return obsPrompt(s, '供餐量不知道就老實記不知道，偵探不亂猜');
      }
      const grams = parseKgInput(text);
      if (grams == null || grams <= 0) return obsPrompt(s, '打供餐量公斤數，範例18，不知道就點不知道供餐量');
      d.supplyKg = grams / 1000; s.obsStep = 'confirm'; touch(s, '供餐量記錄');
      return obsPrompt(s, `供餐量${d.supplyKg}公斤記下了，備餐單上的數字到手`);
    }
    case 'confirm':
      return handleConfirm(s, text);
    default:
      return obsPrompt(s);
  }
}


// FOODWISE 2.0 核心，AI教練個人化、情境挑戰、個人碳帳本
function coachFor(s) {
  const history = s.personalLedger || [];
  const counts = {};
  for (const r of history) if (r.reason) counts[r.reason] = (counts[r.reason] || 0) + 1;
  const current = s.selfReason || (s.causes && s.causes[0]) || null;
  if (current && !(history.length && history[history.length - 1].reason === current && history[history.length - 1].date === s.date)) {
    counts[current] = (counts[current] || 0) + 1;
  }
  const top = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
  const repeated = top && top[1] >= 2;
  const reason = repeated ? top[0] : (current || '份量太多');
  s.challengeOptions = CHALLENGES[reason] || CHALLENGES['份量太多'];
  s.coachAdvice = repeated
    ? `偵探，你已經${top[1]}次遇到「${reason}」了，這不是巧合，是你的決策模式，下一餐先改變選擇，再用餐前餐後照片驗證`
    : `這一餐照片估${s.culprit || '還沒調查'}剩最多，你自評原因是「${reason}」，下一餐用一個情境挑戰驗證你的判斷`;
  return s.coachAdvice;
}
function recordPersonal(s, stage, obs) {
  if (!Array.isArray(s.personalLedger)) s.personalLedger = [];
  if (stage === 'first') {
    s.personalLedger.push({ date: obs.date, menu: obs.menu, selfRating: obs.selfRating, category: obs.photoCategory, reason: obs.selfReason, challenge: null, nextSelfRating: null, satiety: null });
  } else {
    const last = s.personalLedger[s.personalLedger.length - 1];
    if (last) { last.challenge = s.commitment; last.nextSelfRating = obs.selfRating; }
  }
}
function personalLedgerText(s) {
  const rows = (s.personalLedger || []).map((r, i) => `第${i + 1}餐 ${r.date} ${r.menu}，自評${r.selfRating || '未填'}，剩下最多${r.category || '看不出來'}，原因${r.reason || '未填'}，挑戰${r.challenge || '未選'}${r.nextSelfRating ? `，下一餐自評${r.nextSelfRating}` : ''}${r.satiety ? `，飽足感${r.satiety}` : ''}`).join('\n');
  return `個人碳帳本，FOODWISE 2.0學習歷程\n${rows || '還沒有紀錄，完成一餐調查就會寫進來'}${s.coachAdvice ? '\nAI教練，' + s.coachAdvice : ''}`;
}
function handlePhoto(s) {
  if ((s.state === 'observation' || s.state === 'next_observation') && (s.obsStep === 'photo_before' || s.obsStep === 'photo')) {
    return handleObsStep(s, '餐盤照片');
  }
  return msg('餐盤照片收到了，機器人不下載保存照片\n要進案件證據，先完成投票，再點輸入秤重進餐盤證據室，只拍餐盤不拍臉', ['繼續解謎', '輸入秤重', '使用說明']);
}

// Pure state machine, rng injectable for tests. Returns array of LINE messages.
function handle(s, rawText, rng = Math.random) {
  const text = String(rawText || '').trim();
  if (text === '重新開始') {
    const mode = s.mode, classCode = s.classCode, mealHistory = s.mealHistory || [], personalLedger = s.personalLedger || []; Object.assign(s, newSession(), { mode, classCode, mealHistory, personalLedger });
    return msg('已重新開始，點開始解謎進入第一站餐廳門口', ['開始解謎']);
  }
  if (text === '使用說明' || text === '說明') return help();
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
  if (text === '教師接手' || text === '人工接手') {
    s.manualTakeover = true; s.awaitingTakeoverReason = true; touch(s, '人工接手');
    return msg('已人工接手，機器人暫停自動解謎流程，進度與證據都保留\n請打一句接手原因，例學生卡關或數據要人工確認，打完我記錄下來');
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
  const failMatch = text.match(/^(?:失敗原因|未改善原因)\s*[:：]?\s*(.+)$/);
  if (failMatch) {
    s.failureReason = failMatch[1].trim(); touch(s, '失敗原因');
    return msg(`失敗原因已記錄，${s.failureReason}\n這會進教師儀表板，下一輪先改這一件事`, ['碳帳本', '重新開始']);
  }
  if (text === '失敗原因') return msg('請打失敗原因加一句，例失敗原因份量沒改到或失敗原因人數變少');
  if (text === '紙本代輸入' || text === '代輸入模式') {
    s.mode = 'paper'; touch(s, '開啟紙本代輸入');
    if (s.state === 'idle' || s.state === 'done') {
      Object.assign(s, newSession(), { mode: 'paper', classCode: s.classCode, mealHistory: s.mealHistory || [], personalLedger: s.personalLedger || [], state: 'choose_group', startedAt: new Date().toISOString() });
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
  if (text === '搜查現場' || text === '搜查') {
    s.searches = (s.searches || 0) + 1; touch(s, '搜查現場');
    const scene = SCENES[stationIndex(s)];
    return msg(`搜查現場\n${scene}\n${s.role ? `你的暗示句，${(s.roles && s.roles.length ? s.roles : [s.role]).map(r => ROLES[r].hint).join('，')}，說給組員聽看看` : '先選角色，每個人看到的線索不一樣'}\n${fragmentsText(s)}\n${pendingTask(s)}`, ['繼續解謎', '我的線索', '說出暗示句']);
  }
  if (text === '查看證物袋' || text === '證物袋') {
    touch(s, '查看證物袋');
    return msg(`證物袋\n${fragmentsText(s)}\n${s.vote ? `投票指認，${s.vote}${s.voteReason ? `，理由${s.voteReason}` : ''}` : '還沒投票指認真兇'}\n${s.observation ? observationText(s.observation) + '\n' : ''}${s.event ? s.event + '\n' : ''}${monsterText(s)}\n${pendingTask(s)}`, ['繼續解謎', '我的線索', '搜查現場']);
  }
  if (text === '說出暗示句') {
    if (!s.role) return gate(s, '還沒選角色，先完成第一站拿到秘密任務');
    touch(s, '說出暗示句');
    return msg(`你清清喉嚨，對組員說，${(s.roles && s.roles.length ? s.roles : [s.role]).map(r => ROLES[r].hint).join('，')}\n組員聽懂了嗎，秘密任務不能直接講出來，只能這樣暗示\n${pendingTask(s)}`, ['繼續解謎', '搜查現場', '我的線索']);
  }
  if (text === '怪獸圖鑑') {
    return msg(`浪費怪獸圖鑑\n牠吃的是能吃卻被剩下的食物，飯麵、肉蛋、蔬菜水果，餐盤照片看得出哪一類剩最多\n整桶總重含湯和骨頭果皮，總重變大不一定是牠變大，要跟供餐量、人數和菜單一起看\n弱點，下一餐每人整桶總公斤降下來，而且沒人吃不飽\n${monsterText(s)}`, ['繼續解謎', '搜查現場', '碳帳本']);
  }
  if (text === '我的線索') return msg(clueText(s), ['繼續解謎', '搜查現場', '說出暗示句', '碳帳本']);
  if (text === '碳帳本' || text === '個人碳帳本') return msg(ledger(s), ['繼續解謎', 'AI教練', '情境挑戰', '下一餐再秤']);
  if (text === 'AI教練') {
    if (!s.observation && !(s.personalLedger || []).length) return msg('AI教練還沒看過你的紀錄，先完成一餐調查，拍餐前餐後照、自評原因，我再依你的模式給建議', ['開始解謎', '個人碳帳本']);
    return msg(`AI教練個人化建議\n${coachFor(s)}\n你的情境挑戰選項，${s.challengeOptions.join('、')}`, ['情境挑戰', '個人碳帳本', '繼續解謎']);
  }
  if (text === '情境挑戰') {
    if (s.state === 'commitment') return msg(`情境挑戰，AI教練依你的紀錄出題\n${s.coachAdvice || coachFor(s)}\n選一個下一餐做得到的挑戰，接受就是承諾`, s.challengeOptions || ACTIONS);
    if (!s.observation) return msg('情境挑戰還沒解鎖，先完成餐盤調查和自評原因，AI教練才知道你的模式', ['開始解謎', '個人碳帳本']);
    return msg(`情境挑戰選項，${(s.challengeOptions || coachFor(s) && s.challengeOptions).join('、')}\n${s.coachAdvice}`, ['AI教練', '個人碳帳本', '繼續解謎']);
  }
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
    return msg(`已選${plan.id} ${plan.name}，${plan.action}\n預估整桶總廚餘${plan.predictedTotalKg.toFixed(2)}公斤，${plan.assumptionLabel}\n下一餐實際執行後秤整桶總重，才知道有沒有效`, ['下一餐再秤', '碳帳本', '低碳三方案']);
  }
  if (text === '開始解謎') {
    if (s.state !== 'idle' && s.state !== 'done') {
      return msg(`你已經在冒險中了，進度有記住，不用重來\n${progressText(s)}`, ['繼續解謎', '重新開始']);
    }
    const mode = s.mode, classCode = s.classCode, mealHistory = s.mealHistory || [], personalLedger = s.personalLedger || [];
    Object.assign(s, newSession(), { mode, classCode, mealHistory, personalLedger, state: 'choose_group', startedAt: new Date().toISOString() });
    addFragment(s, '怪獸腳印', '碎片，廚餘桶邊的濕腳印，旁邊掉了一粒飯');
    return msg('案件，消失的午餐\n中午12點07分，餐廳的午餐有一部分不見了，廚餘桶邊留著浪費怪獸的腳印，牠來過\n你們是剩食偵探，要收集8片線索碎片，投票抓真兇，拍餐盤照、秤整桶總重拿證據，不用倒廚餘，下一餐打敗怪獸\n拿到第一片碎片，廚餘桶邊的濕腳印，1/8\n\n第一站餐廳門口，先選你們偵探小隊的組別', ['第1組', '第2組', '第3組', '第4組', '第5組', '第6組']);
  }
  if (text === '輸入秤重' || text === '輸入觀察' || text === '餐盤證據') {
    if (!s.role) return gate(s, '還沒選組別和角色，先完成第一站');
    if (!s.vote) return gate(s, '還沒投票預測，先完成第二站廚房後場投票，預測留下來才能跟照片估計比落差');
    if (s.observation && s.state !== 'observation') return gate(s, '這一餐已經觀察過了，先完成推理和承諾卡，下一餐用下一餐再秤');
    if (s.state === 'observation' && s.obsDraft) return obsPrompt(s, '證據收集到一半了，接著做，不用重來');
    return startObservation(s, 'first', '第三站餐盤證據室，不用倒廚餘，不用分類秤，一步一個證據');
  }
  if (text === '下一餐再秤' || text === '下一餐再觀察' || text === '下一餐驗證') {
    if (!s.commitment) return gate(s, '還沒有待驗證的承諾卡，先完成前四站拿到承諾卡');
    if (s.state === 'done') return gate(s, '這一輪已經結案，要再玩一輪請重新開始');
    if (s.state === 'next_observation' && s.obsDraft) return obsPrompt(s, '下一餐證據收集到一半了，接著做，不用重來');
    return startObservation(s, 'next', `第五站下一餐之門，決戰時刻，你們的承諾是${s.commitment}，${monsterText(s)}，同樣拍餐盤照、自評、秤整桶總重，秤完就知道怪獸倒不倒`);
  }
  if (text === '餐盤照片') return handlePhoto(s);
  if (s.state === 'confirm_anomaly') {
    if (text === '確認無誤') {
      const obs = s.pendingObservation, stage = s.pendingStage;
      s.pendingObservation = null; s.pendingStage = null; s.obsDraft = null; s.obsStep = null;
      touch(s, '異常數據確認無誤');
      return acceptObservation(s, obs, stage);
    }
    if (text === '重新輸入') {
      const stage = s.pendingStage;
      s.pendingObservation = null; s.pendingStage = null;
      return startObservation(s, stage, '好，重新觀察一次，檢查總桶公斤、人數和供餐量');
    }
    return msg('先確認異常數據，點確認無誤或重新輸入', ['確認無誤', '重新輸入']);
  }

  switch (s.state) {
    case 'choose_group': {
      if (!/^第[1-9]組$/.test(text)) return msg('請點組別按鈕', ['第1組', '第2組', '第3組', '第4組', '第5組', '第6組']);
      s.group = text; s.state = 'choose_role'; touch(s, '選組別');
      return msg(`${text}偵探小隊集合，隊長先點名\n再選你的角色，每人線索和秘密任務都不一樣，選完不要直接念出來`, Object.keys(ROLES));
    }
    case 'choose_role': {
      const picked = text.split('兼').map(x => x.trim()).filter(Boolean);
      if (!picked.length || picked.some(r => !ROLES[r])) return msg('請點角色按鈕，人數不足可以打廚師兼學生', Object.keys(ROLES));
      s.roles = [...new Set(picked)]; s.role = s.roles.join('兼');
      s.secret = s.roles.map(r => ROLES[r].secret).join('\n');
      addFragment(s, '角色證詞', ROLE_FRAGMENTS[s.roles[0]]);
      s.state = 'choose_role_more'; touch(s, '選角色');
      const rest = Object.keys(ROLES).filter(r => !s.roles.includes(r));
      return msg(`信封拆開，你是${s.role}\n${s.roles.map(r => `線索，${ROLES[r].clue}`).join('\n')}\n${s.secret}\n拿到線索碎片${s.fragments.length}/${FRAGMENT_TOTAL}，${s.roles.map(r => ROLE_FRAGMENTS[r]).join('，')}\n\n人數不足還可以兼任其他角色，選好了點完成選角`, [...rest, '完成選角']);
    }
    case 'choose_role_more': {
      if (text === '完成選角') {
        s.event = EVENTS[Math.floor(rng() * EVENTS.length)];
        s.state = 'vote'; if (!s.menu) s.menu = '雞腿飯'; s.menuClue = MENU_CLUES[s.menu] || `今日菜單線索，${s.menu}，先看菜單再投票`;
        addFragment(s, '事件卡', '碎片，路上撿到的事件卡，' + s.event.replace(/^路上事件，/, ''));
        addFragment(s, '菜單線索', '碎片，今日菜單，' + s.menu);
        touch(s, '完成選角');
        return msg(`路上突然翻出一張事件卡\n${s.event}\n這張卡會影響今天的剩食，審問時記得拿出來當證據，拿到線索碎片${s.fragments.length}/${FRAGMENT_TOTAL}\n\n第二站廚房後場，嫌疑犯排排站，先看菜單線索再投票抓真兇\n${s.menuClue}\n菜單不對先點菜單按鈕換，看完指認哪一類剩最多，可以點按鈕，也可以直接打飯麵，因為份量太多了`, [...PHOTO_CATEGORIES, '菜單雞腿飯', '菜單排骨飯', '菜單素食餐']);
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
        return msg(`${s.menuClue}\n看完菜單再投票，哪一類剩最多`, [...PHOTO_CATEGORIES, '菜單雞腿飯', '菜單排骨飯', '菜單素食餐']);
      }
      const voteMatch = text.match(/^(飯麵|肉蛋|蔬菜水果|主食|蛋白質)\s*(?:，|,|。)?\s*(?:因為|理由是?)?\s*(.*)$/);
      const vote = voteMatch ? (CATEGORY_ALIASES[voteMatch[1]] || voteMatch[1]) : (CATEGORY_ALIASES[text] || text);
      if (!PHOTO_CATEGORIES.includes(vote)) return msg('請先看菜單線索，再投票選一類，飯麵、肉蛋或蔬菜水果，也可以打飯麵，因為份量太多了', [...PHOTO_CATEGORIES, '菜單雞腿飯', '菜單排骨飯', '菜單素食餐']);
      s.vote = vote; s.voteReason = voteMatch && voteMatch[2] ? voteMatch[2].trim() : null;
      s.badges.push('完成預測'); touch(s, '投票預測');
      return startObservation(s, 'first', `指認完成，你投${vote}最可疑${s.voteReason ? `，理由是${s.voteReason}，偵探筆記記下了` : '，記住了'}，吃完進餐盤證據室，不用倒廚餘`);
    }
    case 'await_observation':
      return gate(s, '投票完成了，吃完點輸入秤重進餐盤證據室，拍餐盤照、自評、秤整桶總重');
    case 'observation':
    case 'next_observation':
      return handleObsStep(s, text);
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
      if (s.answerRound < 3) { const said = text; s.answerRound++; return roundPrompt(s, cannot ? '你說證據不足，偵探不硬指認，這也是正確的判斷' : `你剛說${said}，偵探筆記記下了，嫌疑犯的表情變了`); }
      addFragment(s, '推理證詞', '碎片，審問筆錄，' + (s.cannotJudge ? '證據不足無法判定' : s.causes.join('、')));
      s.state = 'commitment'; if (!s.badges.includes('完成推理')) s.badges.push('完成推理');
      const causes = s.cannotJudge ? '證據不足無法判定，先選保守做法下一餐再查' : `多重真兇，${s.causes.join('、')}`;
      coachFor(s);
      return msg(`三輪追問結束，推理寫進碳帳本了，拿到線索碎片${s.fragments.length}/${FRAGMENT_TOTAL}\n第四站決策大廳，AI教練上場，${s.coachAdvice}\n照片估${s.culprit}剩最多，${causes}，自評原因${s.selfReason || '未填'}\n情境挑戰，選一個下一餐做得到又不會讓人吃不飽的，接受挑戰就是承諾`, s.challengeOptions);
    }
    case 'satiety': {
      if (!SATIETY.includes(text)) return msg('點飽足感按鈕，大家吃得怎麼樣', SATIETY);
      s.satiety = text; s.state = 'replay'; touch(s, '飽足感');
      if ((s.personalLedger || []).length) s.personalLedger[s.personalLedger.length - 1].satiety = text;
      return msg(`飽足感記下了，${text}\n最後一題，第二次意願，下次還想再玩一次嗎`, REPLAY);
    }
    case 'replay': {
      if (!REPLAY.includes(text)) return msg('點第二次意願按鈕，下次還想再玩嗎', REPLAY);
      s.replayWillingness = text; touch(s, '第二次意願');
      return finalize(s);
    }
    case 'commitment': {
      const action = { '小份主食': '小份飯麵', '蔬菜小份': '蔬菜水果小份' }[text] || text;
      const options = [...new Set([...(s.challengeOptions || []), ...ACTIONS])];
      if (!options.includes(action)) return msg('請點一個情境挑戰', s.challengeOptions || ACTIONS);
      s.commitment = action; s.state = 'await_next'; s.badges.push('拿到承諾卡'); ensurePrediction(s);
      addFragment(s, '承諾卡', '碎片，作戰承諾卡，' + action); touch(s, '承諾卡');
      return msg(`承諾卡，情境挑戰接受，作戰計畫定案，拿到線索碎片${s.fragments.length}/${FRAGMENT_TOTAL}\n${s.group} ${s.role}\n照片估${s.culprit}剩最多\n多重真兇 ${s.cannotJudge ? '證據不足無法判定' : s.causes.join('、')}，自評原因${s.selfReason || '未填'}\nAI教練，${s.coachAdvice || ''}\n挑戰 ${action}\n${monsterText(s)}，下一餐同樣拍餐盤照、自評、秤整桶總重，每人總公斤有降又沒人吃不飽才打得贏浪費怪獸${predictionSummary(s)}\n\n到下一餐時點下一餐再秤，也可以先看低碳三方案`, ['碳帳本', '下一餐再秤', 'AI預測下一餐', '低碳三方案']);
    }
    case 'await_next':
      return gate(s, '承諾卡拿到了，下一餐吃完點下一餐再秤驗證，拍餐盤照、自評、秤整桶總重');
    default:
      return help();
  }
}

module.exports = { ROLES, ROLE_FRAGMENTS, SCENES, FRAGMENT_TOTAL, addFragment, fragmentsText, monsterText,
  PHOTO_CATEGORIES, PHOTO_SHARES, SELF_RATINGS, MENU_CLUES, ROUND1_REASONS, ROUND2_EVIDENCE, CAUSES, SATIETY, REPLAY,
  CATEGORY_ALIASES, EVENTS, STATIONS, ACTIONS, SOURCES, OBS_STEP_LABELS, CONFIRM_BUTTONS, classSessions, newSession, handle,
  parseConfirmPatch, validateObservation, buildObservation, observationText, ensurePrediction, predictionSummary, mealRecord,
  todayTaipei, ledger, personalLedgerText, coachFor, handlePhoto, SELF_REASONS, CHALLENGES, progressText, pendingTask, help };
