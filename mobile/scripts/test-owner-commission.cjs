// Use only loopback-configured Expo web exports and the isolated API candidate.
// No production credentials, provider writes or real accounts.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { setTimeout: delay } = require('node:timers/promises');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
assert(process.argv[2], 'Pass the isolated Expo export');
const root = path.resolve(process.argv[2]);
const origin = 'http://127.0.0.1:4761', backendOrigin = 'http://127.0.0.1:4790';
const backendDir = process.env.REPPD_OWNER_COMMISSION_BACKEND;
if (backendDir) assert(!fs.readdirSync(backendDir).some(n => /^\.env(?:$|\.(?:local|development|production|test)(?:\.local)?$)/.test(n)), 'Use a disposable backend without env files');
const api = '/api/mobile/owner/commission';
const makeUser = (n, name) => ({id:'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),email:name+'@example.invalid',aud:'authenticated',role:'authenticated'});
const owner = makeUser(1,'owner'), runner = makeUser(2,'runner');
const token = user => [JSON.stringify({alg:'HS256',typ:'JWT'}),JSON.stringify({sub:user.id,exp:Math.floor(Date.now()/1000)+3600}),'fixture'].map(x=>Buffer.from(x).toString('base64url')).join('.');
const session = user => ({user,access_token:token(user),refresh_token:'fixture',expires_at:Math.floor(Date.now()/1000)+3600,expires_in:3600,token_type:'bearer'});
const now=new Date();
const month = new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),1)).toISOString();
const prev = new Date(Date.parse(month)-1).toISOString();
// Tokens must stay stable throughout the run.
const tokens = new Map([owner,runner].map(u=>[u.id,token(u)]));
const stableSession = user => ({...session(user),access_token:tokens.get(user.id)});
const lookup = auth => [owner,runner].find(u=>auth==='Bearer '+tokens.get(u.id));
let backend, browser, mode='normal', calls=0, held, release, errors=[];
const app=http.createServer(async(req,res)=>{
  const url=new URL(req.url,origin);
  function json(value,status=200){if(!res.destroyed){res.writeHead(status,{'content-type':'application/json','cache-control':'no-store'});res.end(JSON.stringify(value));}}
  try{
    const user=lookup(req.headers.authorization);
    if(url.pathname==='/auth/v1/token'&&url.searchParams.get('grant_type')==='password'){
      assert.equal(req.method,'POST');let body='';for await(const part of req)body+=part;
      const input=JSON.parse(body);const found=[owner,runner].find(u=>u.email===input.email);
      assert(found);assert.equal(input.password,'fixture-password');return json(stableSession(found));
    }
    if(url.pathname==='/auth/v1/logout'){assert(user);assert.equal(req.method,'POST');res.writeHead(204);return res.end();}
    if(url.pathname==='/auth/v1/user'){assert.equal(req.method,'GET');return user&&mode!=='auth-error'?json(user):json({message:'Fixture sign-in unavailable'},401);}
    if(url.pathname==='/rest/v1/members'){
      assert(user);assert.equal(req.method,'GET');assert.equal(url.searchParams.get('id'),'eq.'+user.id);
      return json({id:user.id,full_name:user===owner?'Fixture owner':'Fixture runner',role:'runner',date_of_birth:'1995-01-01'});
    }
    if(url.pathname===api){
      assert(backendDir,'No owner endpoint requests allowed when flag off');
      assert.equal(req.method,'GET');assert(user);assert.equal(req.headers.cookie,undefined);assert.equal(url.search,'');
      calls++;
      const response=await fetch(backendOrigin+api,{headers:{Authorization:req.headers.authorization}});
      let value=await response.json();
      if(user===owner&&mode==='malformed')value={commission:{allTimePence:-2,monthPence:10,estimatedBookingCount:0}};
      if(user===owner&&mode==='hold'){
        await new Promise(resolve=>{release=resolve;held=true;});
      }
      return json(value,response.status);
    }
    if(url.pathname==='/rest/v1/site_admins'){
      assert.equal(req.method,'GET');assert.equal(req.headers.authorization,'Bearer fixture-server');
      const requested=url.searchParams.get('user_id');
      if(requested==='eq.'+owner.id&&mode!=='deny')return json([{user_id:owner.id}]);
      assert([owner,runner].some(u=>requested==='eq.'+u.id));return json([]);
    }
    if(url.pathname==='/rest/v1/bookings'){
      assert.equal(req.method,'GET');assert.equal(req.headers.authorization,'Bearer fixture-server');
      assert.equal(url.searchParams.get('select'),'price_pence,platform_fee_pence,paid_at');
      if(mode==='fail')return json({message:'Fixture read failed'},400);
      return json([{price_pence:10000,platform_fee_pence:2000,paid_at:month},{price_pence:10000,platform_fee_pence:0,paid_at:prev}]);
    }
    if(url.pathname.startsWith('/rest/')||url.pathname.startsWith('/api/')||url.pathname.startsWith('/auth/'))throw Error('Unexpected fixture call '+url.pathname);
    let file=path.resolve(root,'.'+url.pathname);
    assert(file===root||file.startsWith(root+path.sep));
    if(!fs.existsSync(file)||!fs.statSync(file).isFile())file=fs.existsSync(file+'.html')?file+'.html':path.join(root,'index.html');
    res.writeHead(200,{'content-type':{'.html':'text/html','.js':'text/javascript','.css':'text/css','.jpg':'image/jpeg','.png':'image/png'}[path.extname(file)]||'application/octet-stream'});
    fs.createReadStream(file).pipe(res);
  }catch(err){errors.push(err);json({error:'Fixture rejected request'},400);}
});
async function main(){
  app.listen(4761,'127.0.0.1');await once(app,'listening');
  if(backendDir){
    backend=spawn(process.execPath,['node_modules/next/dist/bin/next','dev','--webpack','--hostname','127.0.0.1','--port','4790'],{
      cwd:backendDir,env:{PATH:process.env.PATH,HOME:process.env.HOME,CI:'1',NEXT_TELEMETRY_DISABLED:'1',REPPD_ACCOUNTS_ENABLED:'false',
        NEXT_PUBLIC_SUPABASE_URL:origin,NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'fixture-public',SUPABASE_SECRET_KEY:'fixture-server',
        REPPD_NATIVE_OWNER_COMMISSION_ENABLED:'true'},stdio:'inherit'});
    for(let i=0;;i++){try{const r=await fetch(backendOrigin+api,{signal:AbortSignal.timeout(30000)});assert.equal(r.status,401);break;}catch(e){if(i===50||backend.exitCode!==null)throw e;await delay(250);}}
  }
  browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM});
  for(const width of [320,390]){
    held=false;mode='normal';
    const ctx=await browser.newContext({viewport:{width,height:844}});
    try{
      await ctx.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
      await ctx.addInitScript(({session})=>{if(!sessionStorage.getItem('initialized')){sessionStorage.setItem('initialized','1');localStorage.setItem('sb-127-auth-token',JSON.stringify(session));}},{session:stableSession(owner)});
      const page=await ctx.newPage();page.setDefaultTimeout(15000);page.on('pageerror',e=>errors.push(e));
      await page.goto(origin+'/account');
      await page.getByText('Fixture owner',{exact:true}).waitFor();
      const heading=page.getByRole('heading',{name:'Commission earned',exact:true});
      const refresh=page.getByRole('button',{name:'Refresh commission',exact:true});
      if(!backendDir){
        await page.getByRole('button',{name:'Refresh account',exact:true}).click();
        await page.getByText('Fixture owner',{exact:true}).waitFor();
        assert.equal(await heading.count(),0);assert.equal(calls,0);
        console.log('PASS '+width+'px flag-off sends no owner request');
        continue;
      }
      await heading.waitFor();
      await page.getByText('£40.00',{exact:true}).waitFor();
      await page.getByText('£20.00',{exact:true}).waitFor();
      await page.getByText(/Includes estimated commission/).waitFor();
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      mode='fail';await refresh.click();await page.getByText('Commission unavailable',{exact:true}).waitFor();
      assert.equal(await page.getByText('£40.00',{exact:true}).count(),0);
      mode='malformed';await page.getByRole('button',{name:'Retry commission',exact:true}).click();await page.getByText('Commission unavailable',{exact:true}).waitFor();
      assert.equal(await heading.count(),0);
      mode='normal';await page.getByRole('button',{name:'Retry commission',exact:true}).click();await heading.waitFor();
      mode='deny';const denied=page.waitForResponse(r=>r.url()===origin+api&&r.status()===403);await refresh.click();await denied;await heading.waitFor({state:'hidden'});
      assert.equal(await page.getByText('£40.00',{exact:true}).count(),0);
      mode='normal';await page.getByRole('button',{name:'Refresh account',exact:true}).click();await heading.waitFor();
      mode='auth-error';const expired=page.waitForResponse(r=>r.url()===origin+api&&r.status()===401);await refresh.click();await expired;await heading.waitFor({state:'hidden'});
      assert.equal(await page.getByText('£40.00',{exact:true}).count(),0);
      mode='normal';await page.getByRole('button',{name:'Refresh account',exact:true}).click();await heading.waitFor();
      mode='hold';await refresh.click();
      for(let i=0;!held;i++){if(i>100)throw Error('Owner response was not held');await delay(50);}
      assert.equal(await page.getByText('£40.00',{exact:true}).count(),0);
      await page.getByRole('button',{name:'Log out',exact:true}).click();
      await page.getByRole('button',{name:'Log in',exact:true}).click();
      await page.getByLabel('Email address',{exact:true}).fill(runner.email);
      await page.getByLabel('Password',{exact:true}).fill('fixture-password');
      await page.getByRole('button',{name:'Log in',exact:true}).click();
      await page.getByText('Fixture runner',{exact:true}).waitFor();
      mode='normal';release?.();release=null;
      // Rechecking a nonowner must neither display totals nor offer owner access.
      const check=page.waitForResponse(r=>r.url()===origin+api&&r.status()===403);
      await page.getByRole('button',{name:'Refresh account',exact:true}).click();await check;
      assert.equal(await heading.count(),0);
      assert.equal(await page.getByText('£40.00',{exact:true}).count(),0);
      assert.equal(await page.getByRole('button',{name:'Manage REPPD on website',exact:true}).count(),0);
      console.log('PASS '+width+'px real local API totals, errors, revocation, account switch with late response, nonowner hidden');
    }finally{release?.();release=null;await ctx.close();}
  }
  assert.deepEqual(errors,[]);
}
main().catch(err=>{console.error(err,errors);process.exitCode=1;}).finally(async()=>{release?.();await browser?.close();backend?.kill();app.closeAllConnections();app.close();});
