'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{setTimeout:delay}=require('node:timers/promises');
const cwd=path.resolve(__dirname,'..');
assert(!fs.readdirSync(cwd).some(n=>/^\.env(?:$|\.(?:local|development|production|test)(?:\.local)?$)/.test(n)),'Use disposable checkout with no environment files');
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const [coach,runner,other,templateId]=[1,2,3,21].map(id);
const workouts=[{week_number:1,day_of_week:0,time_of_day:'AM',title:'Easy',details:'30 min'}];
const input={action:'create',templateId,title:'Fixture template',weeks:4,startsOn:'2027-01-04',workouts};
const inspect={...input,action:'inspect'};
let calls=[],errors=[],writes=0,snapshot=null,mode='normal',rpcCalls=0,child;
const h=http.createServer(async(req,res)=>{
 const u=new URL(req.url,'http://127.0.0.1'),auth=req.headers.authorization;
 const json=(status,data)=>{res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify(data));};
 try{
  calls.push(u.pathname);
  assert.equal(req.headers.apikey,'fixture-public');
  if(u.pathname==='/auth/v1/user'){
   assert.equal(req.method,'GET');
   const userId={'Bearer fixture-coach':coach,'Bearer fixture-runner':runner,'Bearer fixture-other':other,'Bearer fixture-anon':coach}[auth];
   return userId?json(200,{id:userId,aud:'authenticated',role:'authenticated',is_anonymous:auth==='Bearer fixture-anon',user_metadata:{role:'athlete'}}):json(401,{message:'Invalid token'});
  }
  if(u.pathname==='/rest/v1/rpc/create_mobile_private_template'){
   assert.equal(req.method,'POST');assert.equal(u.searchParams.size,0);
   assert(['Bearer fixture-coach','Bearer fixture-runner','Bearer fixture-other'].includes(auth));
   let body='';for await(const c of req)body+=c;const p=JSON.parse(body);
   const caller=auth==='Bearer fixture-coach'?coach:auth==='Bearer fixture-runner'?runner:other;
   assert.equal(p.p_coach_id,caller);assert.equal(p.p_template_id,templateId);assert.equal(p.p_weeks,4);assert.equal(p.p_starts_on,'2027-01-04');assert.deepEqual(p.p_sessions,workouts);
   assert.deepEqual(Object.keys(p).sort(),['p_coach_id','p_create','p_sessions','p_starts_on','p_template_id','p_title','p_weeks']);
   rpcCalls++;
   if(caller===runner||mode==='converted')return json(200,'forbidden');
   if(mode==='rpc-error')return json(400,{message:'Unconfirmed'});
   if(mode==='unexpected-result')return json(200,{status:'saved'});
   const {p_create,...candidate}=p;
   if(snapshot&&snapshot.p_coach_id!==caller)return json(200,p_create?'conflict':'missing');
   if(!snapshot&& !p_create)return json(200,'missing');
   if(snapshot)return json(200,JSON.stringify(candidate)===JSON.stringify(snapshot)?'saved':'conflict');
   snapshot=candidate;writes++;
   return mode==='lost'?json(400,{message:'Lost response after commit'}):json(200,'saved');
  }
  throw Error('Unexpected provider call '+u.pathname);
 }catch(e){errors.push(e);json(500,{message:'Fixture rejected call'});}
});
async function launch(enabled){
 const socket=http.createServer();socket.listen(0,'127.0.0.1');await once(socket,'listening');const port=socket.address().port;await new Promise(r=>socket.close(r));
 child=spawn(process.execPath,[path.join(cwd,'node_modules/next/dist/bin/next'),'dev','--webpack','--hostname','127.0.0.1','--port',String(port)],{cwd,env:{PATH:process.env.PATH,HOME:process.env.HOME,CI:'1',NEXT_TELEMETRY_DISABLED:'1',REPPD_ACCOUNTS_ENABLED:'true',NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:'+h.address().port,NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'fixture-public',...(enabled?{REPPD_NATIVE_PRIVATE_TEMPLATE_ENABLED:'true'}:{})},stdio:['ignore','inherit','inherit']});
 const req=async(token,status,data=inspect)=>{
   const r=await fetch('http://127.0.0.1:'+port+'/api/mobile/coach/template',{method:'POST',headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},body:JSON.stringify(data),redirect:'error',signal:AbortSignal.timeout(15000)});
   assert.equal(r.status,status);assert.match(r.headers.get('cache-control'),/no-store/);return r.json();
 };
 for(let i=0;;i++){try{await req(null,enabled?401:404);break;}catch(e){if(i===59||child.exitCode!==null)throw e;await delay(250);}}
 return req;
}
async function stop(){if(child&&child.exitCode===null){child.kill('SIGTERM');await once(child,'exit');}child=null;}
(async()=>{
 h.listen(0,'127.0.0.1');await once(h,'listening');
 let req=await launch(false);await req('fixture-coach',404,input);assert.deepEqual(calls,[]);await stop();
 console.log('PASS default off: no auth or database calls');
 req=await launch(true);await req(null,401);await req('invalid',401);await req('fixture-anon',401);assert.equal(rpcCalls,0);
 for(const patch of [{action:'delete'},{templateId:'invalid'},{title:' '},{weeks:53},{startsOn:'2027-01-05'},{workouts:[...workouts,...workouts]},{workouts:[{...workouts[0],runner_note:'private'}]},{workouts:[{...workouts[0],week_number:5}]},{runnerId:runner},{coachId:other}]){
   await req('fixture-coach',400,{...input,...patch});
 }
 assert.equal(rpcCalls,0);await req('fixture-runner',403,input);mode='converted';await req('fixture-coach',403,input);mode='normal';assert.equal(writes,0);
 console.log('PASS auth, role and invalid or injected fields cannot create a template');
 assert.deepEqual(await req('fixture-coach',200),{status:'not_confirmed'});assert.equal(writes,0);
 mode='lost';await req('fixture-coach',503,input);assert.equal(writes,1);
 mode='normal';assert.deepEqual(await req('fixture-coach',200),{status:'saved',templateId});
 assert.deepEqual(await req('fixture-coach',200,input),{status:'saved',templateId});assert.equal(writes,1);
 await req('fixture-coach',409,{...input,title:'Do not overwrite'});
 assert.deepEqual(await req('fixture-other',200),{status:'not_confirmed'});await req('fixture-other',409,input);
 assert.equal(writes,1);assert.equal(snapshot.p_title,'Fixture template');
 mode='rpc-error';await req('fixture-coach',503);mode='unexpected-result';await req('fixture-coach',503);
 assert.equal(writes,1);assert.deepEqual(errors,[]);
 console.log('PASS exact bearer RPC, lost response reconciliation, idempotence, conflict and unexpected provider response');
})().catch(e=>{console.error(e,errors);process.exitCode=1;}).finally(async()=>{await stop();h.close();});
