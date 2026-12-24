// Local HTTP integration fixture for the proposed minimal native owner endpoint.
// Run from a clean, disposable npm-ci checkout with no .env files or credentials.
const assert = require('node:assert/strict');
const http = require('node:http');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { setTimeout: delay } = require('node:timers/promises');
const path = require('node:path');
const fs = require('node:fs');
const cwd = path.resolve(__dirname, '..');
assert(!fs.readdirSync(cwd).some(n => /^\.env(?:$|\.(?:local|development|production|test)(?:\.local)?$)/.test(n)), 'Use a disposable checkout without env files');
const id = n => '00000000-0000-4000-8000-' + String(n).padStart(12,'0');
const route = '/api/mobile/owner/commission';
const now = new Date();
const current = new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),1)).toISOString();
const previous = new Date(Date.parse(current)-1).toISOString();
const rows = [
  {price_pence:1000,platform_fee_pence:0,paid_at:current},
  {price_pence:350,platform_fee_pence:70,paid_at:current},
  ...Array.from({length:1000},()=>({price_pence:5,platform_fee_pence:1,paid_at:previous}))
];
let mode='normal', calls=[], child, errors=[];
const h = http.createServer((req,res)=>{
  const u = new URL(req.url,'http://127.0.0.1');
  function json(status, data) { res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify(data)); }
  try {
    assert.equal(req.method,'GET','No provider writes permitted');
    const auth=req.headers.authorization;
    calls.push(u.pathname);
    if(u.pathname==='/auth/v1/user') {
      assert.equal(req.headers.apikey,'fixture-public');
      if(!['Bearer fixture-owner','Bearer fixture-runner'].includes(auth))return json(401,{message:'Invalid token'});
      return json(200,{id:auth.endsWith('owner')?id(1):id(2),aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{role:'owner'}});
    }
    assert.equal(auth,'Bearer fixture-admin');
    if(u.pathname==='/rest/v1/site_admins') {
      assert.equal(u.searchParams.get('select'),'user_id');
      const owner=u.searchParams.get('user_id');
      assert([id(1),id(2)].some(x=>owner==='eq.'+x));
      if(mode==='access-error')return json(400,{message:'Fixture access error'});
      if(mode==='wrong-owner')return json(200,[{user_id:id(2)}]);
      return json(200,owner==='eq.'+id(1)?[{user_id:id(1)}]:[]);
    }
    if(u.pathname==='/rest/v1/bookings') {
      assert.equal(u.searchParams.get('select'),'price_pence,platform_fee_pence,paid_at');
      assert.equal(u.searchParams.get('payment_status'),'eq.paid');
      assert.equal(u.searchParams.get('paid_at'),'not.is.null');
      assert.equal(u.searchParams.get('order'),'paid_at.desc,id.asc');
      const offset=Number(u.searchParams.get('offset'));
      assert([0,1000].includes(offset));
      assert.equal(u.searchParams.get('limit'),'1000');
      if(mode==='second-error' && offset===1000)return json(400,{message:'Fixture page unavailable'});
      return json(200,mode==='empty'?[]:rows.slice(offset,offset+1000));
    }
    throw Error('Unexpected provider access '+u.pathname);
  }catch(err) {errors.push(err);json(500,{message:'Fixture rejected request'});}
});
async function launch(enabled) {
  const socket=http.createServer();socket.listen(0,'127.0.0.1');await once(socket,'listening');
  const port=socket.address().port;await new Promise(r=>socket.close(r));
  const base='http://127.0.0.1:'+port;
  child=spawn(process.execPath,[path.join(cwd,'node_modules/next/dist/bin/next'),'dev','--webpack','--hostname','127.0.0.1','--port',String(port)],{
    cwd, env:{PATH:process.env.PATH,HOME:process.env.HOME,CI:'1',NEXT_TELEMETRY_DISABLED:'1',REPPD_ACCOUNTS_ENABLED:'false',
      NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:'+h.address().port,NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'fixture-public',
      SUPABASE_SECRET_KEY:'fixture-admin', ...(enabled?{REPPD_NATIVE_OWNER_COMMISSION_ENABLED:'true'}:{})},
    stdio:['ignore','inherit','inherit']
  });
  const request=async(token,status,suffix='',method='GET')=>{
    const r=await fetch(base+route+suffix,{method,headers:token?{authorization:'Bearer '+token}:{},signal:AbortSignal.timeout(45000),redirect:'error'});
    assert.equal(r.status,status);
    if(method==='GET') {
      assert.match(r.headers.get('cache-control'),/no-store/);
      return r.json();
    }
  };
  for(let attempt=0;;attempt++) {
    try {await request(null,enabled?401:404);break;}
    catch(e){if(attempt===59||child.exitCode!==null)throw e;await delay(250);}
  }
  return request;
}
async function stop(){
  if(child&&child.exitCode===null){child.kill('SIGTERM');await once(child,'exit');}
  child=null;
}
async function main(){
  h.listen(0,'127.0.0.1');await once(h,'listening');
  let req=await launch(false);
  await req('fixture-owner',404);
  assert.deepEqual(calls,[]);console.log('PASS disabled route does not authenticate or query');
  await stop();
  req=await launch(true);
  await req(null,401);assert.deepEqual(calls,[]);
  await req('invalid',401);assert.deepEqual(calls,['/auth/v1/user']);
  calls=[];await req('fixture-runner',403,'?ownerId='+id(1));
  assert.deepEqual(calls,['/auth/v1/user','/rest/v1/site_admins']);
  console.log('PASS bearer and server-side owner authorization, untrusted query ignored');
  calls=[];mode='wrong-owner';await req('fixture-owner',403);
  assert.deepEqual(calls,['/auth/v1/user','/rest/v1/site_admins']);
  calls=[];mode='access-error';await req('fixture-owner',503);
  assert.deepEqual(calls,['/auth/v1/user','/rest/v1/site_admins']);
  console.log('PASS mismatched or unavailable owner check never reads bookings');
  calls=[];mode='normal';
  assert.deepEqual(await req('fixture-owner',200),{commission:{allTimePence:1270,monthPence:270,estimatedBookingCount:1}});
  assert.deepEqual(calls,['/auth/v1/user','/rest/v1/site_admins','/rest/v1/bookings','/rest/v1/bookings']);
  console.log('PASS paid-only commission, UTC month, legacy fee estimate and pagination; only aggregate returned');
  calls=[];mode='second-error';const failed=await req('fixture-owner',503);
  assert.equal(failed.commission,undefined);
  assert.deepEqual(calls,['/auth/v1/user','/rest/v1/site_admins','/rest/v1/bookings','/rest/v1/bookings']);
  console.log('PASS failed later page never returns partial total');
  mode='empty';assert.deepEqual(await req('fixture-owner',200),{commission:{allTimePence:0,monthPence:0,estimatedBookingCount:0}});
  calls=[];await req('fixture-owner',405,'','POST');assert.deepEqual(calls,[]);
  assert.deepEqual(errors,[]);console.log('PASS empty totals, no POST, no Stripe, invitations, identity lists or provider writes');
}
main().catch(e=>{console.error(e,errors);process.exitCode=1;}).finally(async()=>{await stop();h.closeAllConnections();h.close();});
