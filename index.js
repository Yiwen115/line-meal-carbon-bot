const express=require('express');
const crypto=require('crypto');
const app=express();
const SECRET=process.env.LINE_CHANNEL_SECRET||'';
const TOKEN=process.env.LINE_CHANNEL_ACCESS_TOKEN||'';
const users=new Map();
function state(id){if(!users.has(id))users.set(id,{records:[],clues:0,awaiting:false});return users.get(id);}
app.get('/health',(req,res)=>res.json({ok:true,service:'meal-carbon-line-bot'}));
app.get('/',(req,res)=>res.send('一餐碳帳本剩食偵探')); 
async function reply(token,text){if(!TOKEN||!token)return;await fetch('https://api.line.me/v2/bot/message/reply',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+TOKEN},body:JSON.stringify({replyToken:token,messages:[{type:'text',text}]})});}
function handle(id,raw){
 const s=state(id);const t=(raw||'').trim();
 if(t==='開始解謎'){s.clues+=1;return '🕵️ 剩食偵探出動！\n第一條線索：吃完後把剩食秤一秤。\n點「輸入秤重」，再輸入克數（例如 85），我來幫你記進碳帳本。';}
 if(t==='輸入秤重'){s.awaiting=true;return '⚖️ 請輸入這一餐的剩食重量（克），例如：85';}
 if(t==='我的線索'){return '🔎 你已蒐集 '+s.clues+' 條線索，已記錄 '+s.records.length+' 次秤重。'+(s.records.length?'\n最近一次：'+s.records[s.records.length-1].grams+' 克。':'\n先點「開始解謎」吧！');}
 if(t==='碳帳本'){const g=s.records.reduce((a,r)=>a+r.grams,0);const c=(g*2.5/1000).toFixed(2);return '📒 碳帳本\n累計剩食：'+g+' 克\n估計碳排：約 '+c+' kg CO2e\n（以每公斤剩食約 2.5 kg CO2e 粗估）\n下一餐少剩一點，就是最好的破案！';}
 if(t==='下一餐再秤'){s.awaiting=true;return '🍽️ 好，下一餐吃完再來秤！到時候直接輸入克數即可，我會接著記。';}
 const m=t.match(/^(\d+(?:\.\d+)?)\s*(g|克)?$/i);
 if(m){const grams=parseFloat(m[1]);s.records.push({grams,at:new Date().toISOString()});s.awaiting=false;s.clues+=1;const c=(grams*2.5).toFixed(0);return '✅ 已記錄剩食 '+grams+' 克，估計約 '+c+' g CO2e。\n線索 +1！點「碳帳本」看累計，或「下一餐再秤」繼續挑戰。';}
 return '🕵️ 我是剩食偵探！可用下方選單：開始解謎、輸入秤重、我的線索、碳帳本、下一餐再秤。';
}
app.post('/webhook',express.raw({type:'*/*'}),async(req,res)=>{
 try{
  const sig=req.get('x-line-signature')||'';
  if(SECRET){const hash=crypto.createHmac('sha256',SECRET).update(req.body).digest('base64');if(hash!==sig)return res.status(401).send('bad signature');}
  const body=JSON.parse(req.body.toString('utf8')||'{}');
  for(const ev of body.events||[]){
   if(ev.type==='follow')await reply(ev.replyToken,'👋 歡迎加入「一餐碳帳本剩食偵探」！點下方「開始解謎」，一起把剩食變線索、把碳排記下來。');
   else if(ev.type==='message'&&ev.message&&ev.message.type==='text')await reply(ev.replyToken,handle(ev.source&&ev.source.userId||'anon',ev.message.text));
  }
  res.status(200).send('OK');
 }catch(e){console.error(e);res.status(200).send('OK');}
});
const port=process.env.PORT||3000;
app.listen(port,()=>console.log('listening on '+port));
const path=require('path');const {Resvg}=require('@resvg/resvg-js');
function png2(res,file){try{const dir='node_modules/@fontsource/noto-sans-tc/files';const fonts=fs.readdirSync(dir).filter(f=>f.includes('-900-normal.woff2')).map(f=>path.join(dir,f));const svg=fs.readFileSync(file,'utf8');const r=new Resvg(svg,{font:{fontFiles:fonts,loadSystemFonts:false,defaultFontFamily:'Noto Sans TC'}});res.type('png').send(r.render().asPng());}catch(e){res.status(500).send(String(e&&e.stack||e));}}
app.get('/richmenu2.png',(req,res)=>png2(res,'richmenu.svg'));
app.get('/avatar2.png',(req,res)=>png2(res,'avatar.svg'));
const fs=require('fs');
function png3(res,file){try{const dir='node_modules/@fontsource/noto-sans-tc/files';const fonts=fs.readdirSync(dir).filter(f=>f.endsWith('-900-normal.woff2')).map(f=>path.join(dir,f));let svg=fs.readFileSync(file,'utf8').replace(/Noto Sans TC,Microsoft JhengHei,sans-serif/g,'sans-serif');const r=new Resvg(svg,{font:{fontFiles:fonts,loadSystemFonts:false,defaultFontFamily:'sans-serif',sansSerifFamily:'sans-serif'}});res.type('png').send(r.render().asPng());}catch(e){res.status(500).send(String(e&&e.stack||e));}}
app.get('/richmenu3.png',(req,res)=>png3(res,'richmenu.svg'));
app.get('/avatar3.png',(req,res)=>png3(res,'avatar.svg'));
function png4(res,file){try{const dir='node_modules/@fontsource/noto-sans-tc/files';const fonts=fs.readdirSync(dir).filter(f=>f.endsWith('-900-normal.woff')).map(f=>path.join(dir,f));let svg=fs.readFileSync(file,'utf8');const r=new Resvg(svg,{font:{fontFiles:fonts,loadSystemFonts:false,defaultFontFamily:'Noto Sans TC'}});res.type('png').send(r.render().asPng());}catch(e){res.status(500).send(String(e&&e.stack||e));}}
app.get('/richmenu4.png',(req,res)=>png4(res,'richmenu.svg'));
app.get('/avatar4.png',(req,res)=>png4(res,'avatar.svg'));
function png5(res,file){try{const svg=fs.readFileSync(file,'utf8');const r=new Resvg(svg,{font:{fontFiles:['NotoSansTC.ttf'],loadSystemFonts:false,defaultFontFamily:'Noto Sans TC'}});res.type('png').send(r.render().asPng());}catch(e){res.status(500).send(String(e&&e.stack||e));}}
app.get('/richmenu5.png',(req,res)=>png5(res,'richmenu.svg'));
app.get('/avatar5.png',(req,res)=>png5(res,'avatar.svg'));
