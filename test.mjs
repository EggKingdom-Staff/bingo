import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import net from 'node:net';
test('full bingo lifecycle and persistence',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'bingo-test-'));
 const listener=net.createServer();await new Promise(r=>listener.listen(0,'127.0.0.1',r));const port=listener.address().port;await new Promise(r=>listener.close(r));
 let child,cookie='',token='',code;
 async function boot(){child=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:String(port),HOST:'127.0.0.1',DATA_DIR:dir,ADMIN_KEY:'test-key-123456789012345'},stdio:['ignore','pipe','inherit']});await new Promise((r,j)=>{child.stdout.once('data',r);child.once('exit',()=>j(new Error('server exited')))});}
 async function stop(){if(!child||child.exitCode!==null)return;await new Promise(r=>{child.once('exit',r);child.kill()})}
 async function call(p,data,admin=false,player=false){const h={'X-Bingo-Client':'1'};if(typeof admin==='string')h['X-Event-Host']=admin;else if(admin)h.Cookie=cookie;if(player)h['X-Player-Token']=token;if(data!==undefined)h['Content-Type']='application/json';const response=await fetch('http://127.0.0.1:'+port+p,{method:data===undefined?'GET':'POST',headers:h,body:data===undefined?undefined:JSON.stringify(data)});return {status:response.status,data:await response.json(),cookie:response.headers.get('set-cookie')}}
 const event=(a,d,admin=true,player=false)=>call('/api/event/'+code+'/'+a,d,admin,player);
 try{
 await boot();const cabinet=await fetch('http://127.0.0.1:'+port+'/cabinet.webp');assert.equal(cabinet.headers.get('content-type'),'image/webp');assert.equal(Buffer.from(await cabinet.arrayBuffer()).toString('ascii',8,12),'WEBP');const art=await fetch('http://127.0.0.1:'+port+'/theme-art.webp');assert.equal(art.status,200);assert.equal(art.headers.get('content-type'),'image/webp');assert.ok((await art.arrayBuffer()).byteLength>1000);assert.equal((await call('/api/events')).status,401);
 assert.equal((await call('/api/login',{key:'wrong'})).status,401);
 let r=await call('/api/login',{key:'test-key-123456789012345'});assert.equal(r.status,200);cookie=r.cookie.split(';')[0];
 r=await call('/api/events',{name:'Test',theme:'christmas'},true);assert.equal(r.status,201);code=r.data.code;assert.equal(r.data.theme,'christmas');
 assert.equal((await event('theme',{theme:'party'},false)).status,401);
 assert.equal((await event('theme',{theme:'invalid'})).status,400);
 for(const theme of ['party','afterparty','yearend','newyear','social','birthday','classic','christmas']){r=await event('theme',{theme});assert.equal(r.status,200);assert.equal(r.data.theme,theme)}
 r=await event('theme',{theme:'afterparty'});assert.equal(r.data.theme,'afterparty');
 r=await event('join',{name:'Player'},false);assert.equal(r.status,201);token=r.data.token;
 const card=r.data.state.me.card;assert.equal(card.length,25);assert.equal(card[12],0);assert.equal(new Set(card).size,25);for(let i=0;i<25;i++){if(i===12)continue;const col=i%5;assert.ok(card[i]>=col*20+1&&card[i]<=Math.min(99,(col+1)*20))}
 assert.equal((await event('join',{name:'Player'},false)).status,409);
 assert.equal((await event('draw',{},false)).status,401);
 const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j30sAAAAASUVORK5CYII=';
 r=await event('prize',{name:'Gift original',stock:2,image:png});assert.equal(r.status,200);const gift=r.data.prizes[0].id;
 assert.equal((await event('prize-edit',{prizeId:gift,name:'Gift',stock:1},false)).status,401);
 assert.equal((await event('prize-delete',{prizeId:gift},false)).status,401);
 r=await event('prize-edit',{prizeId:gift,name:'Gift',stock:1});assert.equal(r.status,200);assert.equal(r.data.prizes[0].name,'Gift');assert.equal(r.data.prizes[0].stock,1);const url=r.data.prizes[0].image;
 assert.ok(url.startsWith('/media/'));assert.ok(!JSON.stringify(r.data).includes('base64,'));
 const photo=await fetch('http://127.0.0.1:'+port+url);
 assert.equal(photo.headers.get('content-type'),'image/png');
 assert.equal(Buffer.from(await photo.arrayBuffer()).toString('base64'),png.split(',')[1]);
 r=await event('prize-edit',{prizeId:gift,name:'Gift',stock:1,image:png+'AAAA'});
 assert.notEqual(r.data.prizes[0].image,url);
 assert.equal((await fetch('http://127.0.0.1:'+port+url)).status,404);
 assert.equal((await event('prize-edit',{prizeId:gift,name:'Gift',stock:1,image:'https://bad.example'})).status,400);
 r=await event('prize-edit',{prizeId:gift,name:'Gift',stock:1,image:''});assert.equal(r.data.prizes[0].image,'');
 r=await event('prize',{name:'Other',stock:1});const other=r.data.prizes.find(p=>p.name==='Other').id;
 r=await event('prize',{name:'Delete me',stock:1});const temp=r.data.prizes.find(p=>p.name==='Delete me').id;
 r=await event('prize-delete',{prizeId:temp});assert.equal(r.status,200);assert.equal(r.data.prizes.some(p=>p.id===temp),false);
 assert.equal((await event('start',{})).status,200);
 assert.equal((await event('join',{name:'Late'},false)).status,409);
 for(let i=0;i<99;i++){r=await event('draw',{});assert.equal(r.status,200);assert.equal(new Set(r.data.draws).size,i+1);assert.equal(r.data.drawCount,i+1);assert.equal(r.data.maxNumber,99);assert.equal((await event('state',undefined,false,true)).data.drawCount,i+1)}
 assert.equal(r.data.winners.length,1);assert.deepEqual([...r.data.draws].sort((a,b)=>a-b),Array.from({length:99},(_,i)=>i+1));
 assert.equal((await event('draw',{})).status,409);
 assert.equal((await event('award',{prizeId:'missing'})).status,409);
 r=await event('award',{prizeId:gift});assert.equal(r.status,200);assert.equal(r.data.lastAward.winner,'Player');assert.equal(r.data.lastAward.prizeId,gift);assert.equal(r.data.lastAward.mode,'fixed');assert.equal(r.data.prizes.find(p=>p.id===other).awards.length,0);
 assert.equal((await event('prize-delete',{prizeId:gift})).status,409);
 assert.equal((await event('prize-edit',{prizeId:gift,name:'Gift',stock:0})).status,400);
 r=await event('prize-edit',{prizeId:gift,name:'Gift corrected',stock:2});assert.equal(r.status,200);assert.equal(r.data.lastAward.prize,'Gift corrected');assert.equal(r.data.prizes.find(p=>p.id===gift).awards.length,1);
 assert.equal((await event('award',{})).status,409);
 assert.equal((await event('finish',{})).status,200);
 await stop();await boot();
 r=await event('state',undefined,false,true);assert.equal(r.data.status,'finished');assert.equal(r.data.theme,'afterparty');assert.equal(r.data.me.card.length,25);assert.equal(r.data.draws.length,99);assert.equal(r.data.lastAward.prize,'Gift corrected');assert.equal(r.data.prizes.find(p=>p.id===gift).stock,2);
 const pub=await event('state',undefined,false,false);assert.equal(pub.data.me,null);assert.equal(pub.data.roster,undefined);assert.ok(!JSON.stringify(pub.data).includes(token));
 // Separate event with two eligible players and two prize types.
 r=await call('/api/login',{key:'test-key-123456789012345'});cookie=r.cookie.split(';')[0];
 code=(await call('/api/events',{name:'Slot'},true)).data.code;
 for(const name of ['A','B']){
  await event('join',{name},false);
  await event('prize',{name,stock:3});
 }
 await event('start',{});
 for(let i=0;i<99;i++){if((await event('draw',{})).data.winners.length===2)break}
 const responses=await Promise.all([event('award',{}),event('award',{})]);
 assert.deepEqual(responses.map(x=>x.status).sort(),[200,409]);
 const result=responses.find(x=>x.status===200).data;
 const a=result.lastAward;
 assert.equal(a.mode,'random');assert.ok(['rainbow','fire'].includes(a.effect));
 assert.equal(a.endsAt-a.startsAt,13100);assert.ok(result.serverNow<a.startsAt);
 assert.deepEqual((await event('state',undefined,false)).data.lastAward,a);
 assert.equal(result.prizes.flatMap(p=>p.awards).length,1);
 assert.equal(result.prizes.find(p=>p.id===a.prizeId).awards[0].name,a.winner);
 const originalCode=code;
 code=(await call('/api/events',{name:'Private host test'},true)).data.code;
 const share=mode=>event('host-link',{mode});
 const host=(await share('issue')).data.token;
 assert.match(host,/^[a-f0-9]{48}$/);
 assert.equal((await share('copy')).data.token,host);
 assert.equal((await call('/api/events',undefined,host)).status,401);
 assert.equal((await call('/api/events',{name:'Denied'},host)).status,401);
 assert.equal((await event('host-link',{mode:'rotate'},host)).status,403);
 assert.equal((await event('host-link',undefined,false)).status,403);
 assert.equal((await call('/api/event/'+originalCode+'/draw',{},host)).status,403);
 assert.equal((await call('/api/event/'+originalCode+'/state',undefined,host)).status,403);
 assert.equal((await event('prize',{name:'Special',stock:1},host)).status,200);
 assert.equal((await event('start',{},host)).status,200);
 assert.equal((await event('draw',{},host)).data.drawCount,1);
 assert.ok((await event('state',undefined,host)).data.roster);
 assert.ok(!JSON.stringify((await event('state',undefined,false)).data).includes(host));
 await stop();await boot();
 assert.equal((await event('state',undefined,host)).status,200);
 cookie=(await call('/api/login',{key:'test-key-123456789012345'})).cookie.split(';')[0];
 const replacement=(await share('rotate')).data.token;
 assert.notEqual(host,replacement);
 assert.equal((await event('state?since=3',undefined,host)).status,403);
 assert.equal((await event('draw',{},host)).status,403);
 assert.equal((await event('draw',{},replacement)).data.drawCount,2);
 assert.equal((await share('revoke')).data.active,false);
 assert.equal((await event('finish',{},replacement)).status,403);
 assert.equal((await event('finish',{})).status,200);
 assert.equal((await share('copy')).status,409);
 }finally{await stop();rmSync(dir,{recursive:true,force:true})}
});
