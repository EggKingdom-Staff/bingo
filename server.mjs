import http from 'node:http';
import { randomBytes, randomInt, timingSafeEqual, createHash } from 'node:crypto';
import { readFileSync, writeFileSync, renameSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const base=path.dirname(fileURLToPath(import.meta.url)), dir=process.env.DATA_DIR||path.join(base,'data');
const key=process.env.ADMIN_KEY;
if(!key||key.length<16){console.error('ADMIN_KEY must be at least 16 characters');process.exit(1)}
mkdirSync(dir,{recursive:true,mode:0o700});
const dbFile=path.join(dir,'events.json');
let db={events:{}};
try{db=JSON.parse(readFileSync(dbFile,'utf8'))}catch(e){if(e.code!=='ENOENT')throw e}
const save=()=>{writeFileSync(dbFile+'.tmp',JSON.stringify(db),{mode:0o600});renameSync(dbFile+'.tmp',dbFile)};
const token=()=>randomBytes(24).toString('hex'), digest=x=>createHash('sha256').update(String(x)).digest();
const equal=(a,b)=> timingSafeEqual(digest(a),digest(b));
const themes=new Set(['classic','christmas','party','afterparty','yearend','newyear','social','birthday']);
const sessions=new Map(), failures=new Map();
const shuffle=a=>{for(let i=a.length-1;i>0;i--){let j=randomInt(i+1);[a[i],a[j]]=[a[j],a[i]]}return a};
const MAX_NUMBER=99;
function newCard(){const cols=Array.from({length:5},(_,c)=>shuffle(Array.from({length:Math.min(20,MAX_NUMBER-c*20)},(_,i)=>c*20+i+1)).slice(0,5));return Array.from({length:5},(_,r)=>Array.from({length:5},(_,c)=>r===2&&c===2?0:cols[c][r])).flat()}
function lines(a,draws){const marked=n=>n===0||draws.includes(n);const out=[];for(let i=0;i<5;i++){out.push(Array.from({length:5},(_,j)=>i*5+j));out.push(Array.from({length:5},(_,j)=>j*5+i))}out.push([0,6,12,18,24],[4,8,12,16,20]);return out.map(l=>l.filter(i=>marked(a[i])).length)}
const fail=(status,error)=>{throw Object.assign(new Error(error),{status})};
function clean(x,n=60){if(typeof x!=='string'||!x.trim()||x.trim().length>n)fail(400,'入力内容を確認してください');return x.trim()}
const isAdmin=req=>{const t=(req.headers.cookie||'').match(/(?:^|; )bingo_admin=([a-f0-9]+)/)?.[1];return !!t&&(sessions.get(t)||0)>Date.now()};
function view(e,participant,admin=false){return {serverNow:Date.now(),code:e.code,name:e.name,theme:e.theme,status:e.status,maxNumber:MAX_NUMBER,drawCount:e.draws.length,draws:e.draws,players:e.players.length,winners:e.players.filter(p=>p.wonAt).map(p=>({id:p.id,name:p.name,wonAt:p.wonAt})),prizes:e.prizes.map(p=>({id:p.id,name:p.name,image:p.image?'/media/'+e.code+'/'+p.id+'/'+(p.photoVersion||'original'):'',stock:p.stock,awards:p.awards})),lastAward:e.lastAward||null,revision:e.revision,me:participant?{id:participant.id,name:participant.name,card:participant.card,wonAt:participant.wonAt}:null,...(admin?{roster:e.players.map(p=>({id:p.id,name:p.name,wonAt:p.wonAt}))}:{})}}
const update=e=>{e.revision++;save()};
function json(res,status,data,headers={}){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store',...headers});res.end(JSON.stringify(data))}
async function body(req){let chunks=[],size=0;for await(const b of req){size+=b.length;if(size>2_000_000)fail(413,'画像またはデータが大きすぎます');chunks.push(b)}try{return JSON.parse(Buffer.concat(chunks).toString()||'{}')}catch{fail(400,'不正なJSON')}}
const root=path.join(base,'public');
const files={'/':'index.html','/admin':'index.html','/host':'index.html','/join':'index.html','/play':'index.html','/obs':'index.html','/app.js':'app.js','/style.css':'style.css','/theme-art.webp':'theme-art.webp','/cabinet.webp':'cabinet.webp'};
http.createServer(async(req,res)=>{
 res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Frame-Options','SAMEORIGIN');res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'self'");
 try{
 const u=new URL(req.url,'http://localhost'),p=u.pathname,m=req.method,admin=!Object.hasOwn(req.headers,'x-event-host')&&isAdmin(req);
 const media=p.match(/^\/media\/([A-F0-9]{8})\/([a-f0-9]{12})\/(original|[a-f0-9]{16})$/);
 if(m==='GET'&&media){
  const item=db.events[media[1]]?.prizes.find(x=>x.id===media[2]);
  if(!item?.image||media[3] !== (item.photoVersion||'original'))fail(404,'画像が見つかりません');
  const [meta,bytes]=item.image.split(',');
  res.writeHead(200,{'Content-Type':meta.slice(5,-7),'Cache-Control':'private, max-age=86400, immutable'});
  return res.end(Buffer.from(bytes,'base64'));
 }
 if(m==='GET'&&files[p]){let f=files[p];res.writeHead(200,{'Content-Type':f.endsWith('.js')?'text/javascript; charset=utf-8':f.endsWith('.css')?'text/css; charset=utf-8':f.endsWith('.webp')?'image/webp':'text/html; charset=utf-8','Cache-Control':f.endsWith('.webp')?'public, max-age=86400':'no-cache'});return res.end(readFileSync(path.join(root,f)))}
 if(!p.startsWith('/api/'))fail(404,'見つかりません');
 if(m==='POST'&&req.headers['x-bingo-client']!=='1')fail(403,'リクエストが拒否されました');
 const data=m==='POST'?await body(req):{};
 if(m==='POST'&&p==='/api/login'){
   const ip=req.socket.remoteAddress, f=failures.get(ip)||{n:0,until:0};if(f.until>Date.now()&&f.n>=8)fail(429,'少し待ってから再試行してください');
   if(!equal(data.key,key)){failures.set(ip,{n:f.until>Date.now()?f.n+1:1,until:Date.now()+60000});fail(401,'管理キーが違います')}
   failures.delete(ip);for(const [t,x] of sessions)if(x<Date.now())sessions.delete(t);const t=token();sessions.set(t,Date.now()+86400000);
   return json(res,200,{ok:true},{'Set-Cookie':'bingo_admin='+t+'; HttpOnly; SameSite=Strict; Path=/; Max-Age=86400'+(process.env.SECURE_COOKIE==='1'?'; Secure':'')})
 }
 if(m==='POST'&&p==='/api/logout'){const t=(req.headers.cookie||'').match(/(?:^|; )bingo_admin=([a-f0-9]+)/)?.[1];sessions.delete(t);return json(res,200,{ok:true},{'Set-Cookie':'bingo_admin=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict'})}
 if(m==='GET'&&p==='/api/events'){if(!admin)fail(401,'管理者ログインが必要です');return json(res,200,Object.values(db.events).map(e=>({code:e.code,name:e.name,theme:e.theme,status:e.status,players:e.players.length})))}
 if(m==='POST'&&p==='/api/events'){if(!admin)fail(401,'管理者ログインが必要です');let code;do{code=randomBytes(4).toString('hex').toUpperCase()}while(db.events[code]);const name=clean(data.name);const e={code,name,theme:themes.has(data.theme)?data.theme:'classic',status:'lobby',draws:[],players:[],prizes:[],revision:0};db.events[code]=e;save();return json(res,201,view(e,null,true))}
 const match=p.match(/^\/api\/event\/([A-F0-9]{8})\/(state|join|start|draw|finish|prize|prize-edit|prize-delete|award|theme|host-link)$/);if(!match)fail(404,'見つかりません');
 const e=db.events[match[1]],action=match[2];if(!e)fail(404,'大会コードが見つかりません');
 if(action==='host-link'){
  if(!admin)fail(403,'全体管理者のみ操作できます');
  if(m==='GET')return json(res,200,{active:!!e.hostToken});
  if(m!=='POST')fail(405,'メソッドが違います');
  const mode=data.mode;
  if(!['issue','copy','rotate','revoke'].includes(mode))fail(400,'操作が無効です');
  if(mode==='copy'&&!e.hostToken)fail(409,'専用URLは無効です。再読み込みしてください');
  if(mode==='revoke')delete e.hostToken;
  else if(mode==='rotate'||!e.hostToken)e.hostToken=token();
  if(mode!=='copy')save();
  return json(res,200,{active:!!e.hostToken,token:e.hostToken});
 }
 const delegated=Object.hasOwn(req.headers,'x-event-host');
 if(delegated&&(!e.hostToken||!equal(req.headers['x-event-host'],e.hostToken)))fail(403,'この主催者URLは無効です');
 const operator=admin||delegated;
 const player=e.players.find(x=>x.token===req.headers['x-player-token']);
 if(m==='GET'&&action==='state'){if(u.searchParams.get('since')===String(e.revision))return json(res,200,{unchanged:true});return json(res,200,view(e,player,operator))}
 if(m!=='POST')fail(405,'メソッドが違います');
 if(action==='join'){
 if(e.status!=='lobby')fail(409,'受付は終了しました');if(player)return json(res,200,{token:player.token,state:view(e,player)});
 if(e.players.length>=500)fail(409,'参加上限に達しました');const name=clean(data.name,30);if(e.players.some(p=>p.name===name))fail(409,'同じ名前が使われています');
 const pl={id:randomBytes(6).toString('hex'),token:token(),name,card:newCard(),wonAt:null};e.players.push(pl);update(e);return json(res,201,{token:pl.token,state:view(e,pl)})
 }
 if(!operator)fail(401,'管理者ログインが必要です');
 if(action==='theme'){if(!themes.has(data.theme))fail(400,'テーマを選択してください');e.theme=data.theme}
 if(action==='start'){if(e.status!=='lobby')fail(409,'開始済みです');e.status='live'}
 if(action==='draw'){if(e.status!=='live')fail(409,'開催中のみ抽選できます');const remaining=Array.from({length:MAX_NUMBER},(_,i)=>i+1).filter(n=>!e.draws.includes(n));if(!remaining.length)fail(409,'全番号抽選済みです');e.draws.push(remaining[randomInt(remaining.length)]);for(const p of e.players)if(!p.wonAt&&lines(p.card,e.draws).includes(5))p.wonAt=e.draws.length}
 if(action==='finish'){if(e.status!=='live')fail(409,'開催中のみ終了できます');e.status='finished'}
 if(action==='prize'||action==='prize-edit'){
  const current=action==='prize-edit'?e.prizes.find(p=>p.id===data.prizeId):null;
  if(action==='prize-edit'&&!current)fail(404,'景品が見つかりません');
  if(action==='prize'&&e.prizes.length>=30)fail(409,'景品上限です');
  const stock=Number(data.stock),name=clean(data.name);
  if(!Number.isInteger(stock)||stock<1||stock>500)fail(400,'数量は1〜500');
  if(current&&stock<current.awards.length)fail(409,'数量を当選済み数より少なくできません');
  const image=data.image===undefined?(current?.image||''):data.image;
  if(typeof image!=='string'||(image&&!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(image))||image.length>700000)fail(400,'画像はPNG/JPEG/WebP、約500KB以下');
  if(current){if(current.image!==image)current.photoVersion=randomBytes(8).toString('hex');Object.assign(current,{name,image,stock});if(e.lastAward?.prizeId===current.id)e.lastAward.prize=name}
  else e.prizes.push({id:randomBytes(6).toString('hex'),name,image,stock,awards:[]})
 }
 if(action==='prize-delete'){
  const prize=e.prizes.find(p=>p.id===data.prizeId);if(!prize)fail(404,'景品が見つかりません');
  if(prize.awards.length)fail(409,'当選記録がある景品は削除できません');
  e.prizes=e.prizes.filter(p=>p.id!==prize.id);
 }
 if(action==='award'){
  if(e.lastAward?.endsAt>Date.now())fail(409,'景品演出が終わるまでお待ちください');
  if(e.status==='lobby')fail(409,'開始後に抽選してください');
  if(data.prizeId!==undefined&&typeof data.prizeId!=='string')fail(400,'景品指定が無効です');
  const available=e.prizes.filter(p=>p.awards.length<p.stock&&(!data.prizeId||p.id===data.prizeId));
  const awarded=new Set(e.prizes.flatMap(p=>p.awards.map(a=>a.id))),eligible=e.players.filter(p=>p.wonAt&&!awarded.has(p.id));
  if(!available.length||!eligible.length)fail(409,'抽選可能な景品または未当選のビンゴ達成者がいません');
  const prize=available[randomInt(available.length)],winner=eligible[randomInt(eligible.length)];
  const award={id:winner.id,name:winner.name};prize.awards.push(award);
  const startsAt=Date.now()+1600;
  e.lastAward={startsAt,endsAt:startsAt+13100,effect:randomInt(4)===0?'rainbow':'fire',prizeId:prize.id,prize:prize.name,winner:winner.name,serial:e.revision+1,mode:data.prizeId?'fixed':'random'}
 }
 update(e);return json(res,200,view(e,player,true));
 }catch(err){if(!err.status)console.error(err);if(!res.headersSent)json(res,err.status||500,{error:err.status?err.message:'サーバーエラー'});else res.end()}
}).listen(Number(process.env.PORT||8788),process.env.HOST||'127.0.0.1',()=>console.log('Bingo server ready'));
