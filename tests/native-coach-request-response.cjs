'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const http=require('node:http');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const {setTimeout:delay}=require('node:timers/promises');
const cwd=path.resolve(__dirname,'..');
assert(!fs.readdirSync(cwd).some(n=>/^\.env(?:$|\.(?:local|development|production|test)(?:\.local)?$)/.test(n)),'Use a disposable checkout without environment files');
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const [coach,runner,other,requestId]=[1,2,3,21].map(id);
const initial={id:requestId,athlete_id:coach,runner_id:runner,offer_name:'Fixture plan',duration_weeks:8,price_pence:6000,status:'pending'};
const view={id:requestId,runnerId:runner,offerName:initial.offer_name,requestedWeeks:8,pricePence:6000,status:'pending'};
const inspect={action:'inspect',requestId};
const decide={action:'decide',requestId,runnerId:runner,offerName:initial.offer_name,requestedWeeks:8,pricePence:6000,decision:'accepted'};
let row,mode,reads,roleReads,rpcCalls,writes,calls=[],errors=[],child;
function reset(){row={...initial};mode='normal';reads=roleReads=rpcCalls=writes=0;calls=[];}
reset();
const h=http.createServer(async(req,res)=>{
 let u=new URL(req.url,'http://127.0.0.1');
 const json=(status,data)=>{res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify(data));};
 try{
  const auth=req.headers.authorization;calls.push(u.pathname);
  if(u.pathname==='/auth/v1/user'){
    assert.equal(req.method,'GET');assert.equal(req.headers.apikey,'fixture-public');
    if(!['Bearer fixture-coach','Bearer fixture-runner','Bearer fixture-other','Bearer fixture-anon'].includes(auth))return json(401,{message:'Invalid token'});
    const userId=auth.endsWith('coach')||auth.endsWith('anon')?coach:auth.endsWith('runner')?runner:other;
    return json(200,{id:userId,aud:'authenticated',role:'authenticated',is_anonymous:auth.endsWith('anon'),user_metadata:{role:'athlete'}});
  }
  if(u.pathname==='/rest/v1/members'){
    assert.equal(req.method,'GET');assert.equal(u.searchParams.get('select'),'id,role');roleReads++;
    const userId=auth==='Bearer fixture-coach'?coach:auth==='Bearer fixture-runner'?runner:other;
    assert.equal(u.searchParams.get('id'),'eq.'+userId);
    if(mode==='role-error')return json(400,{message:'Role check unavailable'});
    return json(200,[{id:mode==='wrong-role-id'?other:userId,role:userId===runner||mode==='converted'||mode==='role-revoked'&&roleReads>1?'runner':'athlete'}]);
  }
  if(u.pathname==='/rest/v1/training_plan_requests'){
    assert.equal(req.method,'GET');assert.equal(u.searchParams.get('select'),'id,athlete_id,runner_id,offer_name,duration_weeks,price_pence,status');
    assert.equal(u.searchParams.get('id'),'eq.'+requestId);
    const expected=auth==='Bearer fixture-coach'?coach:other;assert.equal(u.searchParams.get('athlete_id'),'eq.'+expected);
    reads++;
    if(mode==='read-error'||mode==='after-read-error'&&reads>1)return json(400,{message:'Request check unavailable'});
    if(mode==='missing')return json(200,[]);
    if(mode==='changed-offer')return json(200,[{...row,offer_name:'Other offer'}]);
    if(mode==='wrong-id')return json(200,[{...row,id:other}]);
    if(mode==='wrong-owner'||expected!==coach)return json(200,[{...row,athlete_id:expected===other?coach:other}]);
    if(mode==='wrong-status')return json(200,[{...row,status:'unknown'}]);
    return json(200,[row]);
  }
  if(u.pathname==='/rest/v1/rpc/respond_mobile_coach_training_request'){
    assert.equal(req.method,'POST');assert.equal(auth,'Bearer fixture-admin');assert.equal(u.searchParams.size,0);
    let body='';for await(const chunk of req)body+=chunk;const fields=JSON.parse(body);
    assert.deepEqual(fields,{p_coach_id:coach,p_request_id:requestId,p_runner_id:runner,p_offer_name:row.offer_name,p_requested_weeks:row.duration_weeks,p_price_pence:row.price_pence,p_decision:mode==='decline'?'declined':'accepted'});
    rpcCalls++;
    if(mode==='rpc-error')return json(400,{message:'No confirmed status'});
    if(mode==='race-cancel'){row.status='cancelled';return json(200,false);}
    if(mode==='race-role')return json(200,false);
    assert.equal(row.status,'pending');row.status=fields.p_decision;writes++;
    if(mode==='lost-response')return json(400,{message:'Response lost after commit'});
    return json(200,true);
  }
  throw Error('Unexpected provider call '+u.pathname);
 }catch(e){errors.push(e);json(500,{message:'Fixture rejected call'});}
});
async function launch(enabled){
 const socket=http.createServer();socket.listen(0,'127.0.0.1');await once(socket,'listening');const port=socket.address().port;await new Promise(r=>socket.close(r));
 child=spawn(process.execPath,[path.join(cwd,'node_modules/next/dist/bin/next'),'dev','--webpack','--hostname','127.0.0.1','--port',String(port)],{
  cwd,env:{PATH:process.env.PATH,HOME:process.env.HOME,CI:'1',NEXT_TELEMETRY_DISABLED:'1',REPPD_ACCOUNTS_ENABLED:'true',
  NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:'+h.address().port,NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'fixture-public',SUPABASE_SECRET_KEY:'fixture-admin',
  ...(enabled?{REPPD_NATIVE_COACH_REQUEST_RESPONSE_ENABLED:'true'}:{})},stdio:['ignore','inherit','inherit']});
 const req=async(token,status,input=inspect)=>{
  const r=await fetch('http://127.0.0.1:'+port+'/api/mobile/coach/request-response',{method:'POST',headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},body:JSON.stringify(input),redirect:'error',signal:AbortSignal.timeout(15000)});
  assert.equal(r.status,status);assert.match(r.headers.get('cache-control'),/no-store/);return r.json();
 };
 for(let i=0;;i++){try{await req(null,enabled?401:404);break;}catch(e){if(i===59||child.exitCode!==null)throw e;await delay(250);}}
 return req;
}
async function stop(){if(child&&child.exitCode===null){child.kill('SIGTERM');await once(child,'exit');}child=null;}
async function main(){
 h.listen(0,'127.0.0.1');await once(h,'listening');
 let req=await launch(false);await req('fixture-coach',404,decide);assert.deepEqual(calls,[]);await stop();
 console.log('PASS default-off route stops before auth or mutations');
 req=await launch(true);await req(null,401);await req('invalid',401);await req('fixture-anon',401);await req('fixture-runner',403);await req('fixture-other',404);assert.equal(rpcCalls,0);
 console.log('PASS valid bearer, real current role and exact request ownership; anonymous denied');
 reset();
 for(const fields of [{decision:'cancelled'},{runnerId:coach},{requestedWeeks:undefined},{pricePence:0},{offerName:' '},{requestId:'invalid'},{action:'delete'}]){
   await req('fixture-coach',400,{...decide,...fields});
 }
 for(const [m,status] of [['converted',403],['wrong-role-id',403],['role-error',503],['wrong-id',404],['wrong-owner',404],['wrong-status',404],['missing',404],['changed-offer',409],['read-error',503]]){
   mode=m; await req('fixture-coach',status,decide);
 }
 mode='normal';await req('fixture-coach',409,{...decide,pricePence:5000});assert.equal(rpcCalls,0);assert.equal(writes,0);
 console.log('PASS invalid, stale, mismatched and unavailable requests cannot mutate');
 reset();assert.deepEqual(await req('fixture-coach',200),{request:view});assert.equal(rpcCalls,0);
 assert.deepEqual(await req('fixture-coach',200,decide),{request:{...view,status:'accepted'}});
 assert.equal(writes,1);await req('fixture-coach',409,decide);await req('fixture-coach',409,{...decide,decision:'declined'});assert.equal(rpcCalls,1);
 assert.deepEqual(await req('fixture-coach',200),{request:{...view,status:'accepted'}});
 console.log('PASS inspect read-only, exact acceptance and duplicate or contrary decisions blocked');
 reset();row.duration_weeks=null;row.offer_name='Monthly';mode='decline';
 assert.deepEqual(await req('fixture-coach',200,{...decide,offerName:'Monthly',requestedWeeks:null,decision:'declined'}),{request:{...view,offerName:'Monthly',requestedWeeks:null,status:'declined'}});
 assert.equal(writes,1);
 console.log('PASS exact monthly decline');
 for(const [m,status,expectedWrites] of [['race-cancel',409,0],['race-role',409,0],['rpc-error',503,0],['lost-response',503,1],['after-read-error',503,1],['role-revoked',403,1]]){
  reset();mode=m;await req('fixture-coach',status,decide);assert.equal(writes,expectedWrites);assert.equal(rpcCalls,1);
  mode='normal';const saved=await req('fixture-coach',200);
  assert.equal(saved.request.status,expectedWrites?'accepted':m==='race-cancel'?'cancelled':'pending');assert.equal(rpcCalls,1);
 }
 console.log('PASS competing cancellation/role change and uncertain writes resolve only by fresh inspect');
 assert.deepEqual(errors,[]);await stop();
}
main().catch(e=>{console.error(e,errors);process.exitCode=1;}).finally(async()=>{await stop();h.close();});
