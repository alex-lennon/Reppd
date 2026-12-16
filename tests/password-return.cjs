// Run against a production Next build configured with the loopback fake backend.
const assert = require("node:assert/strict");
const http = require("node:http");
const { spawn } = require("node:child_process");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const app = "http://127.0.0.1:4782";
const db = "http://127.0.0.1:4781";
const email = "fixture@example.invalid";
const tokenHash = "synthetic_recovery_token_0000000000000000";
const callback = app + "/auth/callback?next=/update-password";
const user = { id:"00000000-0000-4000-8000-000000000002", email, aud:"authenticated", role:"authenticated", app_metadata:{}, user_metadata:{} };
const b64 = v => Buffer.from(JSON.stringify(v)).toString("base64url");
const token = `${b64({alg:"HS256",typ:"JWT"})}.${b64({sub:user.id,exp:Math.floor(Date.now()/1000)+3600})}.fixture`;
let resetRequests = 0, updates = 0, logins = 0;
const problems = [];
const fixture = http.createServer(async (req,res) => {
  const url=new URL(req.url,db);
  const json=(value,status=200)=>{res.writeHead(status,{"content-type":"application/json"});res.end(JSON.stringify(value));};
  try {
    const body=async()=>{let text="";for await (const chunk of req) text+=chunk;return JSON.parse(text);};
    if(url.pathname==="/auth/v1/token" && url.searchParams.get("grant_type")==="password") {
      assert.equal(req.method,"POST");
      const values=await body();
      assert.equal(values.email,email);
      assert.equal(values.password,"Synthetic-test-password-1");
      logins++;
      return json({access_token:token,refresh_token:"test-only",token_type:"bearer",expires_in:3600,user});
    }
    if(url.pathname==="/auth/v1/recover") {
      assert.equal(req.method,"POST");
      assert.equal(url.searchParams.get("redirect_to"),callback);
      assert.equal((await body()).email,email);
      resetRequests++;
      return json({});
    }
    if(url.pathname==="/auth/v1/verify") {
      const values=await body();
      assert.equal(values.token_hash,tokenHash);
      assert.equal(values.type,"recovery");
      return json({access_token:token,refresh_token:"test-only",token_type:"bearer",expires_in:3600,user});
    }
    if(url.pathname==="/auth/v1/user") {
      assert.equal(req.headers.authorization,"Bearer "+token);
      if(req.method==="PUT") {
        assert.equal((await body()).password,"Synthetic-test-password-1");
        updates++;
      }
      return json(user);
    }
    if(url.pathname==="/auth/v1/logout") return json({});
    if(url.pathname==="/auth/v1/.well-known/jwks.json") return json({keys:[]});
    if(url.pathname==="/rest/v1/members" && url.searchParams.get("id")==="eq."+user.id) {
      assert.equal(req.headers.authorization,"Bearer "+token);
      const profile={id:user.id,full_name:"Fixture Runner",role:"runner",bio:null,date_of_birth:"1990-01-01"};
      return json(req.headers.accept?.includes("vnd.pgrst.object+json")?profile:[profile]);
    }
    if(url.pathname.startsWith("/rest/")) return json([]);
    throw Error("Unexpected fixture route " + url.pathname);
  } catch(e) {problems.push(e);return json({message:"Fixture assertion failed"},400);}
});
(async()=>{
  await new Promise(resolve=>fixture.listen(4781,"127.0.0.1",resolve));
  const child=spawn(process.execPath,["node_modules/next/dist/bin/next","start","--hostname","127.0.0.1","--port","4782"],{
    env:{...process.env,REPPD_ACCOUNTS_ENABLED:"true",NEXT_PUBLIC_SUPABASE_URL:db,NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:"fake-publishable",REPPD_SITE_URL:app,NEXT_TELEMETRY_DISABLED:"1"},stdio:["ignore","pipe","pipe"]});
  let serverLog="", browser;
  for(const stream of [child.stdout,child.stderr]) stream.on("data",chunk=>{serverLog+=chunk;});
  try {
    for(let i=0;i<50;i++){
      if(await fetch(app+"/robots.txt").then(()=>true,()=>false)) break;
      if(i===49||child.exitCode!==null) throw Error("Next did not start");
      await new Promise(r=>setTimeout(r,200));
    }
    browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM});
    for(const width of [390,1440]){
      const ctx=await browser.newContext({viewport:{width,height:860}});
      await ctx.route("**/*",route=>route.request().url().startsWith(app+"/")?route.continue():route.abort());
      const page=await ctx.newPage();
      page.setDefaultTimeout(12000);
      page.on("pageerror",e=>problems.push(e));
      await page.goto(app+"/");
      const heading=page.getByRole("heading",{level:1,name:"Find an athlete"});
      await heading.waitFor();
      assert.equal(await heading.evaluate(el=>getComputedStyle(el).clip),"rect(0px, 0px, 0px, 0px)");
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      await page.getByRole("navigation",{name:"Main navigation"}).getByRole("link",{name:"Account",exact:true}).click();
      await page.getByRole("link",{name:"Log in",exact:true}).first().click();
      await page.getByRole("button",{name:"Log in",exact:true}).click();
      const forgot=page.getByRole("link",{name:"Forgot password?"});
      await forgot.click();
      await page.waitForURL(u=>u.pathname==="/forgot-password"&&u.searchParams.get("next")==="/account");
      await page.getByRole("link",{name:/Back to login/}).click();
      await page.waitForURL(u=>u.pathname==="/login"&&u.searchParams.get("next")==="/account");
      await page.getByRole("button",{name:"Log in",exact:true}).click();
      await forgot.click();
      await page.waitForURL(u=>u.pathname==="/forgot-password");
      await page.waitForLoadState("networkidle");
      await page.getByRole("textbox",{name:"Email",exact:true}).fill(email);
      await page.getByRole("button",{name:"Send reset link"}).click();
      await page.getByRole("status").getByText(/If an account exists/).waitFor();
      const cookie=(await ctx.cookies()).find(c=>c.name==="reppd_password_return");
      assert.equal(decodeURIComponent(cookie.value),"/account");
      assert.equal(cookie.httpOnly,true);
      const recovery=new URL("/auth/recovery",app);
      recovery.search=new URLSearchParams({token_hash:tokenHash,type:"recovery",redirect_to:callback});
      await page.goto(recovery.toString());
      await page.getByRole("button",{name:"Continue to reset password"}).click();
      await page.waitForURL(u=>u.pathname==="/update-password");
      await page.waitForLoadState("networkidle");
      await page.getByLabel("New password",{exact:true}).fill("Synthetic-test-password-1");
      await page.getByRole("button",{name:"Update password"}).click();
      await page.waitForURL(u=>u.pathname==="/login"&&u.searchParams.get("password")==="updated"&&u.searchParams.get("next")==="/account");
      assert.equal((await ctx.cookies()).some(c=>c.name==="reppd_password_return"),false);
      await page.goto(app+"/forgot-password?next="+encodeURIComponent("https://example.invalid/other"));
      assert.equal(await page.getByRole("link",{name:/Back to login/}).getAttribute("href"),"/login?next=%2F");
      await page.goto(app+"/");
      await page.getByRole("navigation",{name:"Main navigation"}).getByRole("link",{name:"Training plans",exact:true}).click();
      const wants=(path,next="/training-plans")=>u=>u.pathname===path&&u.searchParams.get("next")===next;
      await page.waitForURL(wants("/login"));
      await page.getByRole("link",{name:"Create account",exact:true}).click();
      await page.waitForURL(wants("/signup"));
      assert.equal(await page.locator('input[name="next"]').inputValue(),"/training-plans");
      await page.getByRole("link",{name:"Log in",exact:true}).click();
      await page.waitForURL(wants("/login"));
      await page.getByRole("button",{name:"Log in",exact:true}).click();
      assert.equal(await page.getByRole("link",{name:"Forgot password?"}).getAttribute("href"),"/forgot-password?next=%2Ftraining-plans");
      await page.waitForLoadState("networkidle");
      await page.getByLabel("Email",{exact:true}).fill(email);
      await page.getByLabel("Password",{exact:true}).fill("Synthetic-test-password-1");
      await page.getByRole("button",{name:"Log in",exact:true}).click();
      await page.waitForURL(u=>u.pathname==="/training-plans");
      await page.getByRole("heading",{name:"No training plan yet"}).waitFor();
      await page.goto(app+"/signup?next="+encodeURIComponent("/training-plans/../settings"));
      assert.equal(await page.locator('input[name="next"]').inputValue(),"/");
      await ctx.close();
      console.log(`PASS ${width}px: Account return through reset and Back; Training Plans login/signup return; unsafe targets rejected`);
    }
    assert.equal(resetRequests,2);assert.equal(updates,2);assert.equal(logins,2);assert.deepEqual(problems,[]);
    console.log("PASS: only loopback recovery, password updates and login; no real emails, account changes or data writes");
  }catch(error){console.error(serverLog);throw error;}finally{await browser?.close();child.kill();fixture.closeAllConnections();fixture.close();}
})().catch(error=>{console.error(error,problems);process.exitCode=1;});
