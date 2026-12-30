// Local HTTP fixture for the disabled mobile request-draft candidate.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const http=require('node:http');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const {setTimeout:delay}=require('node:timers/promises');
const cwd=path.resolve(__dirname,'..');
assert(!fs.readdirSync(cwd).some(n=>/^\.env(?:$|\.(?:local|development|production|test)(?:\.local)?$)/.test(n)), 'Use disposable checkout without env files');
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const [coach,runner,other,requestId,planId]=[1,2,3,11,21].map(id);
const accepted={id:requestId,athlete_id:coach,runner_id:runner,status:'accepted',offer_name:'8-week race prep',duration_weeks:8};
const expected={id:requestId,runnerId:runner,offerName:accepted.offer_name,requestedWeeks:8};
const inspect={action:'inspect',requestId};
const create={action:'create',requestId,runnerId:runner,offerName:accepted.offer_name,requestedWeeks:8,title:' Private fixture draft ',weeks:8,startsOn:'2027-01-04',supportDays:14};
const draft={id:planId,coach_id:coach,runner_id:runner,request_id:requestId,status:'draft',draft_approval_started_at:null};
let mode='normal',saved=null,calls=[],rpcCalls=0,child,errors=[];
const h=http.createServer(async(req,res)=>{
  const u=new URL(req.url,'http://127.0.0.1');
  const json=(status,data)=>{res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify(data));};
  try {
    const auth=req.headers.authorization;
    calls.push(u.pathname);
    if(u.pathname==='/auth/v1/user'){
      assert.equal(req.method,'GET');
      assert.equal(req.headers.apikey,'fixture-public');
      if(!['Bearer fixture-coach','Bearer fixture-runner','Bearer fixture-other'].includes(auth)) return json(401,{message:'Invalid token'});
      const uid=auth.endsWith('coach')?coach:auth.endsWith('runner')?runner:other;
      return json(200,{id:uid,aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{role:'athlete'}});
    }
    if(u.pathname==='/rest/v1/members'){
      assert.equal(req.method,'GET');assert.equal(u.searchParams.get('select'),'id,role');
      if(auth==='Bearer fixture-admin'){
        assert.equal(u.searchParams.get('id'),'eq.'+runner);
        if(mode==='runner-error')return json(400,{message:'Role check error'});
        return json(200,mode==='wrong-runner'?[{id:other,role:'runner'}]:[{id:runner,role:mode==='converted'?'athlete':'runner'}]);
      }
      const uid=auth.endsWith('coach')?coach:auth.endsWith('runner')?runner:other;
      assert.equal(u.searchParams.get('id'),'eq.'+uid);
      return json(200,[{id:uid,role:uid===runner?'runner':'athlete'}]);
    }
    if(u.pathname==='/rest/v1/training_plan_requests'){
      assert.equal(req.method,'GET');assert.equal(u.searchParams.get('select'),'id,athlete_id,runner_id,status,offer_name,duration_weeks');
      assert.equal(u.searchParams.get('id'),'eq.'+requestId);
      assert.equal(u.searchParams.get('status'),'eq.accepted');
      if(mode==='request-error')return json(400,{message:'Request lookup error'});
      if(auth==='Bearer fixture-other'){
        assert.equal(u.searchParams.get('athlete_id'),'eq.'+other);
        return json(200,[accepted]); // Deliberately return mismatched owner.
      }
      assert.equal(auth,'Bearer fixture-coach');assert.equal(u.searchParams.get('athlete_id'),'eq.'+coach);
      if(mode==='pending')return json(200,[{...accepted,status:'pending'}]);
      if(mode==='changed')return json(200,[{...accepted,offer_name:'Changed offer'}]);
      if(mode==='monthly')return json(200,[{...accepted,offer_name:'Monthly coaching',duration_weeks:null}]);
      return json(200,[accepted]);
    }
    if(u.pathname==='/rest/v1/training_plans'){
      assert.equal(req.method,'GET');assert.equal(auth,'Bearer fixture-coach');
      assert.equal(u.searchParams.get('select'),'id,coach_id,runner_id,request_id,status,draft_approval_started_at');
      assert.equal(u.searchParams.get('request_id'),'eq.'+requestId);
      assert.equal(u.searchParams.get('coach_id'),'eq.'+coach);assert.equal(u.searchParams.get('runner_id'),'eq.'+runner);
      if(mode==='linked-error')return json(400,{message:'Linked lookup error'});
      if(mode==='wrong-linked')return json(200,[{...draft,runner_id:other}]);
      return json(200,saved?[saved]:[]);
    }
    if(u.pathname==='/rest/v1/rpc/save_training_plan_from_request'){
      assert.equal(req.method,'POST');assert.equal(auth,'Bearer fixture-coach');
      assert.equal(u.searchParams.size,0);
      let body='';for await(const chunk of req) body+=chunk;
      assert.deepEqual(JSON.parse(body),{p_request_id:requestId,p_title:'Private fixture draft',p_weeks:8,p_starts_on:'2027-01-04',p_support_days:14,p_sessions:[]});
      rpcCalls++;
      assert.equal(saved,null);
      if(mode==='rpc-error')return json(400,{message:'Fixture error'});
      saved=mode==='race'?{...draft,status:'active'}:draft;
      if(mode==='lost')return json(400,{message:'Response lost after commit'});
      return json(200,mode==='wrong-id'?other:planId);
    }
    throw Error('Unexpected provider access '+u.pathname);
  }catch(e){errors.push(e);json(500,{message:'Fixture rejected request'});}
});
async function launch(enabled){
  const socket=http.createServer();socket.listen(0,'127.0.0.1');await once(socket,'listening');
  const port=socket.address().port;await new Promise(r=>socket.close(r));
  child=spawn(process.execPath,[path.join(cwd,'node_modules/next/dist/bin/next'),'dev','--webpack','--hostname','127.0.0.1','--port',String(port)],{
    cwd,env:{PATH:process.env.PATH,HOME:process.env.HOME,CI:'1',NEXT_TELEMETRY_DISABLED:'1',REPPD_ACCOUNTS_ENABLED:'false',
      NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:'+h.address().port,NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'fixture-public',SUPABASE_SECRET_KEY:'fixture-admin',
      ...(enabled?{REPPD_NATIVE_REQUEST_DRAFT_ENABLED:'true'}:{})},stdio:['ignore','inherit','inherit']});
  const req=async(token,status,input=inspect,method='POST')=>{
    const response=await fetch('http://127.0.0.1:'+port+'/api/mobile/coach/request-draft',{
      method,headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},
      ...(method==='POST'?{body:JSON.stringify(input)}:{}),redirect:'error',signal:AbortSignal.timeout(45000)});
    assert.equal(response.status,status);
    if(method==='POST'){assert.match(response.headers.get('cache-control'),/no-store/);return response.json();}
  };
  for(let attempt=0;;attempt++){
    try{await req(null,enabled?401:404);break;}catch(e){if(attempt===59||child.exitCode!==null)throw e;await delay(250);}
  }
  return req;
}
async function stop(){if(child&&child.exitCode===null){child.kill('SIGTERM');await once(child,'exit');}child=null;}
const reset=()=>{calls=[];rpcCalls=0;saved=null;mode='normal';};
async function main(){
  h.listen(0,'127.0.0.1');await once(h,'listening');
  let req=await launch(false);
  await req('fixture-coach',404,create);assert.deepEqual(calls,[]);await stop();
  console.log('PASS default-off route returns before auth or writes');
  req=await launch(true);
  await req(null,401);await req('invalid',401);
  await req('fixture-runner',403);await req('fixture-other',404);
  assert(!calls.includes('/rest/v1/training_plans'));assert.equal(rpcCalls,0);
  console.log('PASS bearer, current athlete role and exact accepted request ownership');
  reset();
  for(const v of [{...create,weeks:0},{...create,startsOn:'2027-01-05'},{...create,supportDays:366},{...create,title:' '},{...create,requestedWeeks:undefined}])
    await req('fixture-coach',400,v);
  for(const [m,status] of [['pending',404],['request-error',503],['converted',404],['wrong-runner',404],['runner-error',503],['changed',409],['linked-error',503],['wrong-linked',503]]){
    mode=m;await req('fixture-coach',status,create);
  }
  assert.equal(rpcCalls,0);assert.equal(saved,null);
  console.log('PASS malformed, stale, pending, converted, mismatched or unavailable rows cannot create');
  reset();
  assert.deepEqual(await req('fixture-coach',200),{request:expected,plan:null});assert.equal(rpcCalls,0);
  const link={id:planId,status:'draft',approvalStarted:false};
  assert.deepEqual(await req('fixture-coach',200,create),{request:expected,plan:link});assert.equal(rpcCalls,1);
  assert.deepEqual(await req('fixture-coach',200,{...create,title:'Do not replace existing draft'}),{request:expected,plan:link});
  saved={...draft,draft_approval_started_at:'2027-01-01T00:00:00Z'};
  assert.deepEqual(await req('fixture-coach',200),{request:expected,plan:{...link,approvalStarted:true}});
  saved={...draft,status:'completed'};assert.deepEqual(await req('fixture-coach',200,create),{request:expected,plan:{...link,status:'completed'}});
  assert.equal(rpcCalls,1);
  console.log('PASS inspect read only; exact empty private creation; existing linked draft, lock and completed plan never overwritten');
  reset();mode='race';
  assert.deepEqual(await req('fixture-coach',200,create),{request:expected,plan:{...link,status:'active'}});assert.equal(rpcCalls,1);
  reset();mode='lost';await req('fixture-coach',503,create);
  mode='normal';assert.deepEqual(await req('fixture-coach',200,create),{request:expected,plan:link});assert.equal(rpcCalls,1);
  reset();mode='wrong-id';await req('fixture-coach',503,create);assert.equal(rpcCalls,1);
  reset();mode='rpc-error';await req('fixture-coach',503,create);assert.equal(saved,null);
  console.log('PASS concurrent creation and uncertain responses reconcile, never report an unverified id');
  reset();mode='monthly';
  await req('fixture-coach',409,create);assert.equal(rpcCalls,0);
  const monthly={...expected,offerName:'Monthly coaching',requestedWeeks:null};
  assert.deepEqual(await req('fixture-coach',200),{request:monthly,plan:null});
  assert.deepEqual(await req('fixture-coach',200,{...create,offerName:monthly.offerName,requestedWeeks:null}),{request:monthly,plan:link});
  assert.equal(rpcCalls,1);
  console.log('PASS monthly request has null requested duration and explicit coach-chosen draft duration');

  calls=[];await req('fixture-coach',405,inspect,'GET');assert.deepEqual(calls,[]);
  assert.deepEqual(errors,[]);console.log('PASS no arbitrary provider writes, emails or payments');
}
main().catch(e=>{console.error(e,errors);process.exitCode=1;}).finally(async()=>{await stop();h.closeAllConnections();h.close();});
