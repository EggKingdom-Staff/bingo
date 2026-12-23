const app=document.querySelector('#app'), toast=document.querySelector('#toast'), params=new URLSearchParams(location.search), page=location.pathname==='/host'?'/admin':location.pathname;
document.body.dataset.theme='classic';
const motionReduced=()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches;
document.body.classList.add(page.slice(1)||'home');
let editingPrizeId='', selectedPrizeId='';
let code=(params.get('code')||'').toUpperCase(), state=null, busy=false, polling=false, timer, noticeTimer, rolling=0;
const delegated=location.pathname==='/host';
const hostStorage='bingo-host-'+code;
let hostToken='';
if(delegated){
 const supplied=location.hash.slice(1);
 history.replaceState(null,'',location.pathname+location.search);
 if(supplied)sessionStorage.setItem(hostStorage,supplied);
 hostToken=sessionStorage.getItem(hostStorage)||'';
 document.querySelector('header').hidden=true;
}
function endHost(message){
 clearInterval(timer);hostToken='';sessionStorage.removeItem(hostStorage);
 app.innerHTML='<div class="center panel"><h2>'+esc(message)+'</h2><p>再度操作するには、有効な主催者専用URLを開いてください。</p></div>';
}
function shareControls(active){
 const box=document.querySelector('#host-share');
 box.innerHTML='<div><h2>この大会の主催者URL</h2><small>リンクを知る人はこの大会の進行・終了・景品編集ができます。参加者には送らないでください。</small></div><div class="row">'+
 (active?'<button data-share="copy">専用URLをコピー</button><button data-share="rotate">再発行</button><button class="danger" data-share="revoke">無効化</button>':'<button data-share="issue">専用URLを発行・コピー</button>')+'</div>';
}
document.addEventListener('click',async ev=>{
 const mode=ev.target.closest('[data-share]')?.dataset.share;
 if(!mode||delegated||busy)return;
 if(['rotate','revoke'].includes(mode)&&!confirm('現在のURLと、そのURLで開いている主催者画面を無効にします。続けますか？'))return;
 busy=true;
 try{
  const result=await api(endpoint('host-link'),{mode});
  shareControls(result.active);
  if(!result.token){notify('主催者URLを無効にしました');return}
  const url=link('/host')+'#'+result.token;
  try{await navigator.clipboard.writeText(url);notify('主催者専用URLをコピーしました')}
  catch{window.prompt('主催者専用URLをコピーしてください',url)}
 }catch(err){notify(err.message)}finally{busy=false}
});
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const playerToken=()=>localStorage.getItem('bingo-player-'+code)||'';
const themes=[
 ['classic','EGK STANDARD','標準'],
 ['party','PARTY NIGHT','パーティー・懇親会'],
 ['afterparty','AFTER PARTY','大会打ち上げ'],
 ['yearend','YEAR END','忘年会'],
 ['newyear','NEW YEAR','新年会'],
 ['social','SOCIAL CLUB','交流会・歓迎会'],
 ['birthday','BIRTHDAY','誕生日会'],
 ['christmas','CHRISTMAS','クリスマス']
];
const themeName=id=>(themes.find(t=>t[0]===id)||themes[0])[1];
const themePicker=(selected='classic')=>'<fieldset class="theme-field"><legend>イベントテーマ</legend><div class="theme-picker">'+themes.map(([id,name,desc])=>'<label class="theme-option" data-theme="'+id+'"><input type="radio" name="theme" value="'+id+'" '+(id===selected?'checked':'')+'><span class="theme-sample" aria-hidden="true"></span><strong>'+name+'</strong><small>'+desc+'</small></label>').join('')+'</div></fieldset>';
function celebrate(title,subtitle){const layer=document.createElement('div');layer.className='celebration';layer.setAttribute('role','status');layer.innerHTML='<div class="confetti" aria-hidden="true">'+Array.from({length:24},(_,i)=>'<i class="confetti-'+i+'"></i>').join('')+'</div><div class="celebration-message"><b>'+esc(title)+'</b><span>'+esc(subtitle)+'</span></div>';document.body.append(layer);setTimeout(()=>layer.remove(),3000)}
const statusText=s=>({lobby:'受付中',live:'開催中',finished:'終了'})[s]||s;
function notify(msg){toast.textContent=msg;toast.style.display='block';clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>toast.style.display='none',3800)}
async function api(url,data){const h={'X-Bingo-Client':'1','X-Player-Token':playerToken()};if(delegated)h['X-Event-Host']=hostToken;if(data!==undefined)h['Content-Type']='application/json';const r=await fetch(url,{credentials:delegated?'omit':'same-origin',method:data===undefined?'GET':'POST',cache:'no-store',headers:h,body:data===undefined?undefined:JSON.stringify(data)});const j=await r.json();if(!r.ok)throw Object.assign(new Error(j.error),{status:r.status});return j}
const total=s=>Number(s.maxNumber)||99;
const count=s=>s.draws.length;
const endpoint=action=>'/api/event/'+code+'/'+action;
const link=(path)=>location.origin+path+'?code='+code;
const btn=(action,label,cls='',disabled=false)=>'<button data-action="'+action+'" class="'+cls+'" '+(disabled?'disabled':'')+'>'+label+'</button>';
function top(s){return '<div class="top event-top"><div class="event-art" aria-hidden="true"></div><div class="glints" aria-hidden="true"></div><div class="stack"><span class="label">'+themeName(s.theme)+'</span><h1>'+esc(s.name)+'</h1></div><div class="row"><span class="status">'+statusText(s.status)+'</span><span class="muted">'+s.players+' 人参加</span><div class="draw-count" aria-live="polite"><span>抽選済み</span><strong>'+count(s)+' <small>/ '+total(s)+'</small></strong><progress max="'+total(s)+'" value="'+count(s)+'"></progress></div></div></div>'}
function balls(s){return '<div class="numbers">'+Array.from({length:total(s)},(_,i)=>{let n=i+1;return '<div class="number '+(s.draws.includes(n)?'hit ':'')+(s.draws.at(-1)===n?'last':'')+'">'+n+'</div>'}).join('')+'</div>'}
function lastBall(s){return '<div class="panel draw-panel"><div class="between"><span class="label">DRAW NUMBER</span><span class="draw-ordinal">第 '+count(s)+' 回</span></div><div class="ball-wrap"><div class="draw-wheel" aria-hidden="true"></div><div class="ball" id="ball">'+(s.draws.at(-1)||'—')+'</div></div><div class="muted">直近の番号：'+(s.draws.slice(-5).reverse().join(' / ')||'未抽選')+'</div></div>'}
function winners(s){return '<div class="list">'+(s.winners.length?s.winners.map(p=>'<div class="item"><span class="item-name">'+esc(p.name)+'</span><span class="won">BINGO</span><small>'+p.wonAt+'回目</small></div>').join(''):'<div class="empty">まだ達成者はいません</div>')+'</div>'}
function image(p,cls=''){return p?.image?'<img decoding="async" class="'+cls+'" src="'+esc(p.image)+'" alt="">':''}
function prizes(s){return '<div class="list">'+(s.prizes.length?s.prizes.map(p=>'<div class="item">'+image(p)+'<div class="item-name"><strong>'+esc(p.name)+'</strong><div class="muted">残り '+(p.stock-p.awards.length)+' / '+p.stock+'</div><div class="muted">'+p.awards.map(a=>esc(a.name)).join('、')+'</div></div></div>').join(''):'<div class="empty">景品は未登録です</div>')+'</div>'}
function prizeSelector(s){
 const items=s.prizes,selected=items.find(p=>p.id===selectedPrizeId);
 if(selectedPrizeId&&!selected)selectedPrizeId='';
 return '<label>抽選する景品<select id="award-prize"><option value="">全景品からランダム</option>'+items.map(p=>'<option value="'+esc(p.id)+'" '+(p.id===selectedPrizeId?'selected':'')+'>'+esc(p.name)+'（残り '+(p.stock-p.awards.length)+'）</option>').join('')+'</select></label>';
}
function canAward(s){return s.status!=='lobby'&&s.prizes.some(p=>p.awards.length<p.stock&&(!selectedPrizeId||p.id===selectedPrizeId))&&s.winners.some(w=>!s.prizes.some(p=>p.awards.some(a=>a.id===w.id)))}
function prizeManager(s){
 return '<div class="list">'+(s.prizes.length?s.prizes.map(p=>'<div class="item manage-prize">'+(image(p)||'<div class="prize-placeholder" aria-hidden="true">◇</div>')+'<div class="item-name"><strong>'+esc(p.name)+'</strong><small>総数 '+p.stock+' / 当選 '+p.awards.length+' / 残り '+(p.stock-p.awards.length)+'</small>'+(p.awards.length?'<small>当選者：'+p.awards.map(a=>esc(a.name)).join('、')+'</small>':'')+'</div><div class="prize-actions"><button type="button" data-prize-edit="'+esc(p.id)+'">編集</button><button type="button" class="danger" data-prize-delete="'+esc(p.id)+'" '+(p.awards.length?'disabled title="当選済み景品は削除できません"':'')+'>削除</button></div></div>').join(''):'<div class="empty">景品は未登録です</div>')+'</div>';
}
function editPrize(p=null,scroll=false){
 const f=document.querySelector('#prize');if(!f)return;
 editingPrizeId=p?.id||'';f.reset();f.elements.name.value=p?.name||'';f.elements.stock.value=p?.stock||1;f.elements.stock.min=Math.max(1,p?.awards.length||0);
 document.querySelector('#prize-form-title').textContent=p?'景品を編集':'景品を追加';
 document.querySelector('#prize-submit').textContent=p?'変更を保存':'景品を追加';
 document.querySelector('#prize-cancel').hidden=!p;
 document.querySelector('#prize-current-image').innerHTML=p?.image?image(p,'prize-image')+'<span>現在の写真</span>':'';
 document.querySelector('#prize-remove-wrap').hidden=!p?.image;
 document.querySelector('#prize-availability').textContent=p?'当選済み '+p.awards.length+' 個 ／ 残り '+(p.stock-p.awards.length)+' 個':'';
 if(scroll){f.scrollIntoView({behavior:motionReduced()?'instant':'smooth',block:'center'});f.elements.name.focus({preventScroll:true})}
}
function award(s){const a=s.lastAward,p=s.prizes.find(p=>p.id===a?.prizeId);return '<div class="slot" id="award">'+(a?image(p,'prize-image')+'<div class="label">PRIZE WINNER</div><h2>'+esc(a.winner)+'</h2><strong>'+esc(a.prize)+'</strong>':'<span class="muted">景品抽選待ち</span>')+'</div>'}
function markedCard(s){const m=s.me;return '<div class="bcard">'+[...'BINGO'].map(v=>'<div class="letter">'+v+'</div>').join('')+m.card.map(n=>'<div class="cell '+(n===0||s.draws.includes(n)?'marked ':'')+(n===0?'free':'')+'">'+(n===0?'FREE':n)+'</div>').join('')+'</div>'}
function render(s,old){
 // Keep the controls and focus stable while guests join.
 if(old&&s.status==='lobby'&&old.status==='lobby'&&s.players!==old.players&&s.theme===old.theme&&
    JSON.stringify(s.prizes)===JSON.stringify(old.prizes)&&s.me?.id===old.me?.id&&!!s.roster===!!old.roster){
  const guests=document.querySelector('.event-top .row>.muted');
  if(guests){
   guests.textContent=s.players+' 人参加';
   if(page!=='/admin')return;
   const list=document.querySelector('#roster');
   if(list&&s.roster){list.previousElementSibling.textContent='参加者 ('+s.players+')';
    list.insertAdjacentHTML('beforeend',s.roster.slice(old.players).map(p=>'<div class="item">'+esc(p.name)+'</div>').join(''));return}
  }
 }

 document.body.dataset.theme=themes.some(t=>t[0]===s.theme)?s.theme:'classic';
 if(page==='/admin'){
  const manager=document.querySelector('#prize-manager');if(manager&&(!old||JSON.stringify(s.prizes)!==JSON.stringify(old.prizes))){manager.innerHTML=prizeManager(s);if(editingPrizeId&&!s.prizes.some(p=>p.id===editingPrizeId))editPrize()}
  const picker=document.querySelector('#theme-area');if(picker&&(!old||s.theme!==old.theme))picker.innerHTML=themePicker(s.theme);
  document.querySelector('#dynamic').innerHTML=top(s)+'<div class="columns"><div class="stack">'+lastBall(s)+'<div class="panel controls"><h2>抽選操作</h2><div class="row">'+btn('start','受付終了・開始','primary',s.status!=='lobby')+btn('draw','数字を抽選','primary',s.status!=='live'||count(s)>=total(s))+btn('finish','大会終了','danger',s.status!=='live')+'</div>'+prizeSelector(s)+'<div class="row">'+btn('award','景品スロットを回す','primary',!canAward(s))+'</div>'+award(s)+'</div></div><div class="stack"><div class="panel"><h2>抽選ボード</h2>'+balls(s)+'</div><div class="two"><div class="panel"><h2>ビンゴ達成者 ('+s.winners.length+')</h2>'+winners(s)+'</div><div class="panel"><div class="between"><h2>景品一覧</h2><a class="muted" href="#prize-management">編集</a></div>'+prizes(s)+'</div></div><div class="panel"><h2>参加者 ('+s.players+')</h2><div class="list" id="roster">'+(s.roster||[]).map(p=>'<div class="item"><span>'+esc(p.name)+'</span>'+(p.wonAt?'<span class="won">BINGO</span>':'')+'</div>').join('')+'</div></div></div></div>';
 }else if(page==='/obs'){
  app.innerHTML=top(s)+'<div class="columns">'+lastBall(s)+'<div class="panel"><h2>DRAW BOARD</h2>'+balls(s)+'</div></div><div class="panel">'+award(s)+'</div><div class="between"><span class="muted">BINGO WINNERS</span><strong>'+s.winners.length+' 人</strong></div>';
 }else if(page==='/play'){
  if(!s.me){app.innerHTML='<div class="center panel"><h2>参加登録が必要です</h2><a class="primary" href="/join?code='+code+'">参加登録へ</a></div>';return}
  const line=[...Array.from({length:5},(_,i)=>Array.from({length:5},(_,j)=>i*5+j)),...Array.from({length:5},(_,i)=>Array.from({length:5},(_,j)=>j*5+i)),[0,6,12,18,24],[4,8,12,16,20]],max=Math.max(...line.map(l=>l.filter(i=>s.me.card[i]===0||s.draws.includes(s.me.card[i])).length));
  app.innerHTML=top(s)+'<div class="columns"><div class="stack">'+lastBall(s)+'<div class="panel">'+award(s)+'</div><div class="panel"><h2>景品</h2>'+prizes(s)+'</div></div><div class="stack"><div class="panel"><div class="between"><h2>'+esc(s.me.name)+' のカード</h2><span class="'+(max>=4?'won':'muted')+'">'+(s.me.wonAt?'BINGO!':max===4?'REACH!':s.status==='lobby'?'開始待ち':'自動マーク')+'</span></div>'+markedCard(s)+'</div><div class="panel"><h2>抽選済み番号</h2>'+balls(s)+'</div></div></div>';
 }
 if(old&&old.draws.length<s.draws.length){
  clearTimeout(rolling);const el=document.querySelector('#ball'),panel=el?.closest('.draw-panel');
  const complete=()=>{if(el){el.textContent=s.draws.at(-1);el.classList.add('pulse')}panel?.classList.remove('rolling');panel?.classList.add('revealed');document.querySelector('.draw-count')?.classList.add('count-pop');if(s.me?.wonAt&&!old.me?.wonAt)celebrate('BINGO!',s.me.name+' さん、おめでとう！');else if(page==='/obs'&&s.winners.length>old.winners.length)celebrate('BINGO!',s.winners.slice(old.winners.length).map(w=>w.name).join('・'))};
  if(el&&!motionReduced()){panel?.classList.add('rolling');let tick=0;const delays=[45,45,45,48,50,53,58,64,72,83,99,115,135,155,190,230,260];const spin=()=>{if(!el.isConnected)return;if(tick>=delays.length){complete();return}el.textContent=String(Math.floor(Math.random()*total(s))+1);rolling=setTimeout(spin,delays[tick++])};spin()}else complete()
 }
 if(s.lastAward&&old?.lastAward?.serial!==s.lastAward.serial)showPrizeStage(s);
}
// All screens replay one server-selected prize. Timings are offsets from startsAt.
// Brief bursts on the cabinet edges. Only transform and opacity change in flight.
function shower(stage,side,amount,rainbow){
 if(!stage.isConnected||motionReduced()||!stage.animate)return;
 const origin=stage.querySelector(side?' .emitter.right':'.emitter.left');
 const colors=rainbow?['#f99cff','#81ecff','#ffeb8e','#a6ffcd','#ff9879']:['#fff5c7','#ffba40','#ff7040','#ffdf78'];
 const size=stage.querySelector('.cabinet').offsetWidth;
 for(let i=0;i<amount;i++){
  const spark=document.createElement('i');
  const angle=(i*2.4+side)*1.1, speed=size*(.15+.32*((i*13)%29)/29);
  const dx=speed*Math.cos(angle)*(side?1:-1),dy=speed*Math.sin(angle)-size*.32;
  const frames=[0,.25,.5,.75,1].map(t=>({
   transform:'translate3d('+dx*t+'px,'+(dy*t+size*.58*t*t)+'px,0) rotate('+(angle*60+t*520)+'deg) scale('+(1-t*.6)+')',
   opacity:t===1?0:1,backgroundColor:colors[i%colors.length]
  }));
  origin.append(spark);
  const flight=spark.animate(frames,{duration:1050+(i%7)*95,delay:(i%6)*35,easing:'linear'});
  flight.onfinish=()=>spark.remove();
 }
}
function showPrizeStage(s){
 const a=s.lastAward;
 if(!a?.startsAt||a.endsAt<=s.serverNow)return;
 const prize=s.prizes.find(p=>p.id===a.prizeId);
 if(!prize)return;
 const reduced=motionReduced(),elapsed=s.serverNow-a.startsAt,life=a.endsAt-a.startsAt;
 const pool=s.prizes.filter(p=>p.id===prize.id||(a.mode==='random'&&p.stock>p.awards.length));
 const symbols=['7','★','BAR','♛'];
 function reel(i){
  const faces=Array.from({length:8},(_,n)=>{
   const item=n===0?prize:pool[(a.serial+i+n)%pool.length];
   const content=n%2?'<em>'+symbols[((n-1)/2+i)%4]+'</em>':image(item)||'<strong>'+esc(item.name)+'</strong>';
   return '<div class="facet">'+content+'</div>';
  });
  return '<div class="drum"><div class="cylinder">'+faces.join('')+'</div></div>';
 }
 const stage=document.createElement('section');
 stage.className='jackpot '+(a.effect==='rainbow'?'rainbow':'fire');
 stage.setAttribute('role','status');
 stage.innerHTML='<div class="aura" aria-hidden="true"></div><div class="cabinet"><div class="crown-light" aria-hidden="true"></div><div class="rim-lights" aria-hidden="true"></div><div class="emitter left" aria-hidden="true"></div><div class="emitter right" aria-hidden="true"></div><div class="lcd"><span>PRIZE DRAW</span><b>景品抽選</b></div><div class="drums">'+[0,1,2].map(reel).join('')+'</div><div class="handle"></div><div class="switches"><i></i><i></i><i></i></div><div class="rail"></div><div class="rail right"></div></div><div class="receipt" hidden>'+image(prize)+'<div><b>'+esc(a.winner)+' さん</b><span>'+esc(a.prize)+'</span></div></div>';
 document.querySelector('.jackpot')?.remove();
 document.body.append(stage);app.inert=true;
 const get=q=>stage.querySelector(q),lcd=get('.lcd b'),sub=get('.lcd span');
 const drums=stage.querySelectorAll('.cylinder'),buttons=stage.querySelectorAll('.switches i');
 function at(ms,fn){
  if(ms<=elapsed)fn();
  else setTimeout(()=>{if(stage.isConnected)fn()},ms-elapsed);
 }
 function stop(i){
  buttons[i].classList.add('pressed');
  drums[i].parentElement.classList.add('landed');
 }
 const stops=[3150,4500,8120];
 const burst=(ms,side,n)=>{if(!reduced&&elapsed<ms+160)at(ms,()=>shower(stage,side,n,a.effect==='rainbow'&&ms>=4500))};
 const amount=window.innerWidth<760?12:24;
 burst(3150,0,8);burst(4500,1,12);
 for(const side of [0,1]){
  burst(5300,side,amount/2);burst(8120,side,amount);burst(9050,side,amount);
 }
 if(!reduced){
  at(0,()=>{stage.classList.add('lit');lcd.textContent='READY'});
  at(650,()=>get('.handle').classList.add('pull'));
  at(1050,()=>{
   lcd.textContent='SPIN';sub.textContent='景品抽選';
   drums.forEach((drum,i)=>{
    const duration=stops[i]-1050;
    if(elapsed>=stops[i]||!drum.animate)return;
    const turns=[5,8,15][i];
    const animation=drum.animate([
     {transform:'rotateX(-135deg)',offset:0,easing:'ease-in'},
     {transform:'rotateX(0deg)',offset:180/duration},
     {transform:'rotateX('+((turns-1)*360)+'deg)',offset:1-650/duration,easing:'cubic-bezier(.12,.56,.32,1)'},
     {transform:'rotateX('+(turns*360+4)+'deg)',offset:1-85/duration},
     {transform:'rotateX('+(turns*360)+'deg)'}
    ],{duration,fill:'forwards'});
    animation.currentTime=Math.max(0,elapsed-1050);
   });
  });
  at(stops[0],()=>{stop(0);stage.classList.add('first-lock');lcd.textContent='1st STOP'});
  at(stops[1],()=>{stop(1);lcd.textContent='REACH';sub.textContent='リーチ';stage.classList.add('reach')});
  at(5800,()=>{sub.textContent='FINAL REEL';lcd.textContent='最後の１本'});
  at(7450,()=>{stage.classList.add('focus-reel');lcd.textContent='…'});
 }else stage.classList.add('still');
 at(Math.min(stops[2],life-3400),()=>{
  [0,1,2].forEach(stop);stage.classList.remove('focus-reel');stage.classList.add('win');
  lcd.textContent=a.winner;sub.textContent='当選おめでとう！';
 });
 at(Math.min(8940,life-3000),()=>{get('.receipt').hidden=false;stage.classList.add('paid')});
 if(!reduced)at(life-450,()=>stage.classList.add('outro'));
 at(life,()=>{stage.remove();app.inert=false});
}
function accept(s){if(delegated&&!hostToken)return;if(state&&s.revision<state.revision)return;if(state?.revision===s.revision&&!!state.me===!!s.me&&count(state)===count(s)&&total(state)===total(s))return;const old=state;render(s,old);state=s}
async function poll(){if(busy||polling)return;polling=true;try{const s=await api(endpoint('state')+(state?'?since='+state.revision:''));if(!s.unchanged)accept(s)}catch(e){if(delegated&&[403,404].includes(e.status)){endHost(e.message);return}if(!state){const target=page==='/admin'?document.querySelector('#dynamic'):app;if(target)target.innerHTML='<div class="center panel"><h2>'+esc(e.message)+'</h2><span class="muted">再接続しています</span></div>'}else notify('接続を再試行しています')}finally{polling=false}}
function begin(){
 if(!navigator.connection?.saveData){const cabinet=new Image();cabinet.src='/cabinet.webp'}

 const refresh=()=>{if(page==='/obs'||!document.hidden)poll()};
 document.addEventListener('visibilitychange',refresh);
 window.addEventListener('online',refresh);poll();timer=setInterval(refresh,1500)
}
async function adminHome(){
 try{const items=await api('/api/events');app.innerHTML='<div class="top"><h1>大会管理</h1>'+btn('logout','ログアウト')+'</div><div class="columns"><div class="panel creation"><h2>新規大会</h2><form id="create"><label>大会名<input name="name" maxlength="60" required placeholder="例　EGK 忘年会"></label>'+themePicker()+'<button class="primary">大会を作成</button></form></div><div class="panel"><h2>大会一覧</h2><div class="list">'+(items.length?items.map(s=>'<a class="item" href="/admin?code='+s.code+'"><strong class="item-name">'+esc(s.name)+'</strong><small>'+themeName(s.theme)+' / '+statusText(s.status)+' / '+s.players+'人</small></a>').join(''):'<div class="empty">大会がありません</div>')+'</div></div></div>'}
 catch(e){app.innerHTML='<div class="center panel"><div class="cover" aria-hidden="true"></div><h1>主催者ログイン</h1><form id="login"><label>管理キー<input name="key" type="password" autocomplete="current-password" required></label><button class="primary">ログイン</button></form></div>'}
}
async function adminEvent(){
 if(!/^[A-F0-9]{8}$/.test(code)||(delegated&&!/^[a-f0-9]{48}$/.test(hostToken))){app.innerHTML='<div class="center panel">URLが無効です。リンク全体を開いてください。</div>';return}
 try{
 const access=delegated?await api(endpoint('state')):await api(endpoint('host-link'));
 const bar=delegated?'<span>この大会の主催者</span>'+btn('leave-host','退出'):'<a class="muted" href="/admin">← 大会一覧</a>'+btn('logout','ログアウト');
 app.innerHTML='<div class="between">'+bar+'</div>'+ (delegated?'':'<section class="panel" id="host-share"></section>')+'<div class="panel"><div class="between"><span class="event-code">'+code+'</span><div class="row"><button data-copy="join">参加URLをコピー</button><button data-copy="obs">OBS URLをコピー</button><a class="primary" href="/obs?code='+code+'" target="_blank" rel="noopener">配信画面</a></div></div></div><div id="dynamic"></div><div class="panel theme-settings"><h2>イベントテーマ変更</h2><form id="theme"><div id="theme-area"></div><button class="primary">テーマを適用</button></form></div><section class="panel" id="prize-management"><h2>景品管理</h2><div class="two prize-management-columns"><div><h3>登録済み景品</h3><div id="prize-manager" class="stack"></div></div><div class="prize-editor"><h3 id="prize-form-title">景品を追加</h3><form id="prize"><label>景品名<input name="name" maxlength="60" required></label><label>総数量（当選済みを含む）<input name="stock" type="number" min="1" max="500" value="1" required></label><small id="prize-availability"></small><label>景品写真（任意）<input name="image" type="file" accept="image/png,image/jpeg,image/webp"></label><div id="prize-current-image" class="prize-current-image"></div><label id="prize-remove-wrap" class="check-row" hidden><input type="checkbox" name="removeImage">現在の写真を削除する</label><div class="row"><button id="prize-submit" class="primary">景品を追加</button><button id="prize-cancel" type="button" data-prize-cancel="1" hidden>編集を中止</button></div></form></div></div></section>';
 if(delegated)accept(access);else shareControls(access.active);
 begin()
 }catch(err){
  if(delegated){if(err.status===403)return endHost(err.message);app.textContent=err.message;return}
  if(err.status===403)location.href='/admin';else app.textContent=err.message
 }
}
function readImage(f){return new Promise((ok,no)=>{if(!f?.size)return ok('');if(!['image/png','image/jpeg','image/webp'].includes(f.type)||f.size>500000)return no(new Error('画像はPNG/JPEG/WebP、500KB以下にしてください'));const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=no;r.readAsDataURL(f)})}
document.addEventListener('submit',async e=>{e.preventDefault();if(busy)return;const f=e.target,d=new FormData(f),button=f.querySelector('button');busy=true;if(button)button.disabled=true;try{if(f.id==='login'){await api('/api/login',{key:d.get('key')});await adminHome()}if(f.id==='create'){const s=await api('/api/events',{name:d.get('name'),theme:d.get('theme')});location.href='/admin?code='+s.code}if(f.id==='join'){code=String(d.get('code')).trim().toUpperCase();if(!/^[A-F0-9]{8}$/.test(code))throw new Error('8桁の大会コードを入力してください');const token=playerToken();if(token){const s=await api(endpoint('state'));if(s.me){location.href='/play?code='+code;return}}const r=await api(endpoint('join'),{name:d.get('name')});localStorage.setItem('bingo-player-'+code,r.token);location.href='/play?code='+code}if(f.id==='theme'){accept(await api(endpoint('theme'),{theme:d.get('theme')}));notify('テーマを変更しました')}if(f.id==='prize'){const mode=editingPrizeId?'prize-edit':'prize';const payload={name:d.get('name'),stock:Number(d.get('stock'))};if(editingPrizeId)payload.prizeId=editingPrizeId;const file=d.get('image');if(file?.size&&d.get('removeImage'))throw new Error('写真の差し替えと削除は同時に選択できません');if(file?.size)payload.image=await readImage(file);else if(d.get('removeImage'))payload.image='';accept(await api(endpoint(mode),payload));editPrize();notify(mode==='prize-edit'?'景品を更新しました':'景品を登録しました')}}catch(err){notify(err.message)}finally{busy=false;if(button)button.disabled=false}});
document.addEventListener('change',e=>{if(e.target.id==='award-prize'){selectedPrizeId=e.target.value;const button=document.querySelector('[data-action=award]');if(button&&state)button.disabled=!canAward(state)}});
document.addEventListener('click',async e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.prizeCancel){if(!busy)editPrize();return}if(b.dataset.prizeEdit){if(!busy){const p=state?.prizes.find(p=>p.id===b.dataset.prizeEdit);if(p)editPrize(p,true)}return}if(b.dataset.prizeDelete){if(busy)return;const p=state?.prizes.find(p=>p.id===b.dataset.prizeDelete);if(!p||!confirm('「'+p.name+'」を削除しますか？'))return;busy=true;b.disabled=true;try{accept(await api(endpoint('prize-delete'),{prizeId:p.id}));notify('景品を削除しました')}catch(err){notify(err.message)}finally{busy=false;b.disabled=false}return}if(b.dataset.copy){const url=link('/'+b.dataset.copy);try{await navigator.clipboard.writeText(url);notify('URLをコピーしました')}catch{window.prompt('URLをコピーしてください',url)}return}const action=b.dataset.action;if(action==='leave-host'){endHost('退出しました');return}if(!action||busy)return;if(action==='start'&&!confirm('参加受付を締め切って開始しますか？'))return;if(action==='finish'&&!confirm('大会を終了しますか？ 数字抽選は再開できません。'))return;busy=true;b.disabled=true;try{if(action==='logout'){await api('/api/logout',{});location.href='/admin';return}accept(await api(endpoint(action),action==='award'?{prizeId:selectedPrizeId}:{}));if(action==='draw')await new Promise(r=>setTimeout(r,2100))}catch(err){notify(err.message)}finally{busy=false;b.disabled=false}});
if(page==='/join'&&/^[A-F0-9]{8}$/.test(code)){
 api(endpoint('state')).then(s=>{
  if(s.me){location.replace('/play?code='+code);return}
  document.body.dataset.theme=s.theme;
  document.querySelector('.center h1').textContent=s.name;
 }).catch(e=>notify(e.message))
}
if(page==='/'){app.innerHTML='<section class="hero"><div class="hero-art" aria-hidden="true"></div><span class="label">EGG KINGDOM</span><h1><span>BINGO</span></h1><p>大会コードを入力して、あなたのカードを受け取ろう。</p><div class="row"><a class="primary" href="/join">ビンゴに参加</a><a class="primary secondary" href="/admin">主催者画面</a></div></section>'}
else if(page==='/join'){app.innerHTML='<div class="center panel"><div class="cover" aria-hidden="true"></div><h1>ビンゴに参加</h1><form id="join"><label>大会コード<input name="code" maxlength="8" required value="'+esc(code)+'" placeholder="A1B2C3D4"></label><label>表示名<input name="name" maxlength="30" required placeholder="表示名"></label><button class="primary">参加する</button></form><small>同じブラウザでは発行済みカードを再利用できます。</small></div>'}
else if(page==='/admin'){(code||delegated)?adminEvent():adminHome()}
else if(page==='/play'||page==='/obs'){if(page==='/play')document.body.classList.add('play');if(page==='/obs')document.body.classList.add('obs');if(/^[A-F0-9]{8}$/.test(code))begin();else app.innerHTML='<div class="center panel"><h2>大会コードが必要です</h2><a href="/join">参加画面へ</a></div>'}
