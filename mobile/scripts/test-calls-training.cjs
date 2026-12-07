const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
// App/browser integration fixture. Use only a web export compiled for this
// loopback Supabase origin; never run an export configured for real accounts.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
if (!process.argv[2]) throw new Error('Pass the isolated Expo web export directory.');
const root = path.resolve(process.argv[2]);
const origin = "http://127.0.0.1:4761";
const uuid = i => `00000000-0000-4000-8000-${String(i).padStart(12,"0")}`;
const user = { id:uuid(1), email:"runner@example.invalid", aud:"authenticated", role:"authenticated" };
const plan={id:uuid(20), title:"10K build", duration_weeks:4, coach_notes:"Keep easy days easy."};
const date = min => new Date(Date.now()+min*60_000).toISOString();
const baseCall = {title:"Race planning",athlete_id:uuid(2),runner_id:user.id,athlete_name:"Fixture Athlete",runner_name:"Fixture Runner",status:"confirmed",payment_status:"paid",price_pence:3500};
const cards = [
  {...baseCall,id:uuid(51),starts_at:date(5),ends_at:date(35)},
  {...baseCall,id:uuid(52),title:"Later free call",price_pence:0,payment_status:"not_required",starts_at:date(50),ends_at:date(80)},
  {...baseCall,id:uuid(53),title:"Unpaid call",payment_status:"unpaid",starts_at:date(3),ends_at:date(25)},
  {...baseCall,id:uuid(54),title:"Cancelled call",status:"cancelled",starts_at:date(4),ends_at:date(25)},
  {...baseCall,id:uuid(55),title:"Past call",starts_at:date(-90),ends_at:date(-5)},
  {...baseCall,id:uuid(56),title:"Other user's call",runner_id:uuid(3),starts_at:date(4),ends_at:date(25)},
];
const workout = (id,week,title) => ({id:uuid(id),plan_id:plan.id,week_number:week,day_of_week:0,time_of_day:"AM",title,details:"Easy running, 20 min.",status:"planned",runner_note:"",actual_distance_km:8,actual_duration_minutes:35,actual_pace:"4:22/km",coach_reply:week===1?"Good progress.":""});
let first, coachRows, coachPatches;
let requestSeen, approvalFilter, patches, failFirstSave, mode, failCoachLoad = false, deletes = 0;
const athleteId = uuid(2), offerKey = uuid(90);
const second={...workout(62,2,"Unapproved workout"),coach_reply:"Private unpublished reply"};
const fourth=workout(64,4,"Week four strides");
const token = [JSON.stringify({alg:"HS256",typ:"JWT"}),JSON.stringify({sub:user.id,exp:Math.floor(Date.now()/1000)+3600}),"fixture"].map(s=>Buffer.from(s).toString("base64url")).join(".");
const failures=[];
const app = http.createServer(async(req,res)=>{
  try {
    const url=new URL(req.url,origin), name=url.pathname.split("/").pop();
    const json=(value,status=200)=>{res.writeHead(status,{"content-type":"application/json"});res.end(JSON.stringify(value));};
    if(url.pathname.startsWith("/auth/")) return json(user);
    if(url.pathname === "/api/mobile/account/delete") {
      assert.equal(req.method, "POST");
      assert.equal(req.headers.authorization, "Bearer " + token);
      let body="";for await(const chunk of req)body+=chunk;
      assert.deepEqual(JSON.parse(body),{confirm:"delete"});
      deletes++;
      return deletes===1 ? json({error:"Fixture service unavailable"},503) : json({deleted:true});
    }
    if (/^\/bookings\/[^/]+\/(manage|calendar)$/.test(url.pathname) || url.pathname === "/login" && url.searchParams.has("next"))
      return json({ fixture: true });
    if(url.pathname === "/dashboard/athlete/plans") return json({fixture:true});
    if(url.pathname === "/fixture-athlete/training") return json({offer:url.searchParams.get("offer")});
    if(url.pathname.startsWith("/rest/")){
      if(name==="athlete_profiles") {
        assert.equal(url.searchParams.get("status"),"eq.approved");
        return json([{athlete_id:athleteId,slug:"fixture-athlete",display_name:"Fixture Athlete",location:"UK",headline:"Endurance",bio:"Coach",events:[],achievements:[],photo_path:null}]);
      }
      if(name==="session_types") return json([]);
      if(name==="training_plan_products") {
        assert.equal(url.searchParams.get("athlete_id"),"eq."+athleteId);
        return json([{id:offerKey,name:"Marathon coaching",duration_weeks:8,price_pence:5000}]);
      }
      if(name==="training_plan_offers") return json({monthly_price_pence:10000});
      if(name==="members") {
        assert.equal(url.searchParams.get("id"),"eq."+user.id);
        return json({id:user.id,role:mode==="coach"?"athlete":"runner",full_name:"Fixture runner"});
      }
      if(name==="bookings"){
        requestSeen=url.searchParams;
        assert.equal(req.method, "GET");
        const id = url.searchParams.get("id");
        if (id) {
          assert.match(url.searchParams.get("or"), /runner_id.*athlete_id/);
          const data = cards.find(card => card.id === id.slice(3));
          // Intentionally return an unrelated participant row to assert that the
          // app rejects it, independent of the production server's participant rules.
          if (!data) return json(null);
          return json({...data, created_at:date(-120), notes:data.id === uuid(56) ? "Other booking private notes" : "Discuss race pacing.",
            reschedule_starts_at: data.id === uuid(51) ? date(40) : null,
            reschedule_requested_by:data.id === uuid(51) ? athleteId : null,
            refunded_amount_pence:data.id === uuid(54) ? 2500 : null,
            payment_status:data.id === uuid(54) ? "refunded" : data.payment_status});
        }
        if (url.searchParams.has("runner_id")) {
          assert.equal(url.searchParams.get("runner_id"), "eq."+user.id);
          return json(cards.filter(card => card.runner_id === user.id));
        }
        return json(mode==="empty"?[]:cards);
      }
      if(name==="training_plans"){
        if(mode==="coach") {
          assert.equal(url.searchParams.get("coach_id"),"eq."+user.id);
          assert.equal(url.searchParams.get("status"),"in.(active,draft,template)");
          if (failCoachLoad) return json({code:"FIXTURE",message:"Isolated retry"},400);
          return json([{...plan,coach_id:user.id,runner_id:athleteId,status:"active"},{...plan,id:uuid(81),title:"Next block draft",coach_id:user.id,status:"draft"},{...plan,id:uuid(82),title:"Private other coach plan",coach_id:athleteId,status:"active"}]);
        }
        assert.equal(url.searchParams.get("runner_id"),"eq."+user.id);
        assert.equal(url.searchParams.get("status"),"eq.active");
        return json(mode==="empty"?[]:[plan]);
      }
      if(name==="training_plan_requests"){
        if(mode==="coach") {
          assert.equal(url.searchParams.get("athlete_id"),"eq."+user.id);
          return json([{id:uuid(30),athlete_id:user.id,runner_name:"Fixture Runner",offer_name:"Autumn training",runner_note:"Help with easy runs.",duration_weeks:4,status:"pending"},{id:uuid(31),athlete_id:athleteId,offer_name:"Private other request",status:"pending"}]);
        }
        if (url.searchParams.has("offer_key")) return json(null);
        return json(mode==="empty"?[]:[{id:uuid(25),athlete_name:"Fixture Athlete",offer_name:"Half marathon plan",status:"pending"}]);
      }
      if(name==="training_plan_email_sends"){
        assert.equal(url.searchParams.get("plan_id"),"eq."+plan.id);
        return json(mode==="runner" ? [{week_number:1},{week_number:3},{week_number:4}] : [{week_number:1},{week_number:4}]);
      }
      if(name==="training_plan_sessions"){
        assert.equal(url.searchParams.get("plan_id"),"eq."+plan.id);
        if(req.method==="PATCH"){
          if(mode==="coach") {
            assert.equal(req.headers.authorization,"Bearer "+token);
            const row=coachRows.find(row=>"eq."+row.id===url.searchParams.get("id"));
            assert.ok(row && [first.id,fourth.id].includes(row.id));
            assert.equal(url.searchParams.get("week_number"),"eq."+row.week_number);
            assert.equal(url.searchParams.get("coach_reply"),"eq."+row.coach_reply);
            let body="";for await(const chunk of req)body+=chunk;
            const fields=JSON.parse(body);
            assert.deepEqual(Object.keys(fields),["coach_reply"]);
            coachPatches++;
            if(coachPatches===1) return json({code:"FIXTURE",message:"Temporary test error"},400);
            Object.assign(row,fields);
            return json(row);
          }
          assert.equal(url.searchParams.get("id"),"eq."+first.id);
          assert.equal(url.searchParams.get("week_number"),"eq.1");
          let body="";for await(const chunk of req)body+=chunk;
          const fields=JSON.parse(body);
          assert.deepEqual(fields,{status:"modified",runner_note:"Felt good",actual_distance_km:9.5,actual_duration_minutes:38,actual_pace:"4:00/km"});
          patches++;
          if(failFirstSave) {
            failFirstSave=false;
            return json({code:"FIXTURE",message:"Temporary test error"},400);
          }
          first={...first,...fields};
          return json(first);
        }
        approvalFilter=url.searchParams.get("week_number");
        if(mode==="coach") {
          assert.equal(approvalFilter,"in.(1,4)");
          return json(coachRows);
        }
        return json([first,second,fourth]);
      }
      throw Error("Unexpected API request "+url.pathname);
    }
    if(url.pathname.startsWith("/video/")) return json({fixture:true,path:url.pathname});
    let file=path.resolve(root,"."+url.pathname);
    if (!file.startsWith(root+path.sep) && file!==root) return json({error:"Not found"},404);
    if(!fs.existsSync(file)||!fs.statSync(file).isFile()){
      if(fs.existsSync(file+".html"))file+=".html";
      else if (/^\/booking\/[^/]+$/.test(url.pathname)) file=path.join(root,"booking","[id].html");
      else file=path.join(root,"index.html");
    }
    const type={".html":"text/html",".js":"text/javascript",".css":"text/css",".jpg":"image/jpeg",".png":"image/png"}[path.extname(file)]??"application/octet-stream";
    res.writeHead(200,{"content-type":type});fs.createReadStream(file).pipe(res);
  } catch(err) { failures.push(err); res.writeHead(400);res.end("Fixture assertion failed."); }
});
(async()=>{
  await new Promise(resolve=>app.listen(4761,"127.0.0.1",resolve));
  const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM});
  async function context(width, signedIn=true) {
    const ctx=await browser.newContext({viewport:{width,height:844}});
    await ctx.route("**/*",route=>route.request().url().startsWith(origin+"/")? route.continue():route.abort());
    if(signedIn)await ctx.addInitScript(({ token,user })=>localStorage.setItem("sb-127-auth-token",JSON.stringify({access_token:token,refresh_token:"fixture",expires_at:Math.floor(Date.now()/1000)+3600,token_type:"bearer",user})),{token,user});
    return ctx;
  }
  try {
    for(const width of [320,390]){
      first=workout(61,1,"Easy run");
      patches=0;failFirstSave=true;mode="runner";
      const ctx=await context(width);
      const page=await ctx.newPage();page.setDefaultTimeout(7500);
      page.on('pageerror',e=>failures.push(e));
      await page.goto(origin+"/calls");
      await page.getByText("Race planning",{exact:true}).waitFor();
      await page.getByText("Later free call",{exact:true}).waitFor();
      await page.getByText(/^Join from /).waitFor();
      assert.equal(await page.getByRole("button",{name:"Join private video call"}).count(),1);
      for(const text of ["Unpaid call","Cancelled call","Past call","Other user's call"]) assert.equal(await page.getByText(text,{exact:true}).count(),0);
      assert.equal(requestSeen.get("status"),"eq.confirmed");
      assert.match(requestSeen.get("ends_at"),/^gt\./);
      assert.match(requestSeen.getAll("or").join(),/runner_id.*athlete_id/);
      assert.match(requestSeen.getAll("or").join(),/payment_status.eq.paid/);
      const [popup]=await Promise.all([page.waitForEvent("popup"),page.getByRole("button",{name:"Join private video call"}).click()]);
      await popup.waitForURL(origin+"/video/"+uuid(51));await popup.close();
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);

      await page.getByRole("tab",{name:/Bookings/}).click();
      await page.getByText("Sessions you booked",{exact:true}).waitFor();
      await page.getByText("Race planning",{exact:true}).locator("..").getByRole("button",{name:"Booking details"}).click();
      await page.waitForURL(origin+"/booking/"+uuid(51));
      await page.getByText("With Fixture Athlete",{exact:true}).filter({visible:true}).waitFor();
      await page.getByText(/Estimated refund if you cancel now: £25.00/).waitFor();
      await page.getByText(/A new time has been proposed/).waitFor();
      await page.getByText("Discuss race pacing.").waitFor();
      assert.equal(await page.getByRole("button",{name:"Join private video call"}).count(),1);
      const [managePopup]=await Promise.all([page.waitForEvent("popup"),page.getByRole("button",{name:"Reschedule or cancel on website"}).click()]);
      await managePopup.waitForURL(origin+"/bookings/"+uuid(51)+"/manage");await managePopup.close();
      const [loginPopup]=await Promise.all([page.waitForEvent("popup"),page.getByRole("button",{name:"Log in to web bookings"}).click()]);
      await loginPopup.waitForURL(url=>url.pathname==="/login"&&url.searchParams.get("next")==="/bookings");await loginPopup.close();
      const [calendarPopup]=await Promise.all([page.waitForEvent("popup"),page.getByRole("button",{name:"Add to calendar on website"}).click()]);
      await calendarPopup.waitForURL(origin+"/bookings/"+uuid(51)+"/calendar");await calendarPopup.close();
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      await page.getByRole("button",{name:"Back to bookings"}).click();
      await page.getByText("Cancelled call",{exact:true}).locator("..").getByRole("button",{name:"Booking details"}).click();
      await page.getByText("Refund issued: £25.00",{exact:true}).waitFor();
      assert.equal(await page.getByRole("button",{name:/Add to calendar/}).count(),0);
      assert.equal(await page.getByRole("button",{name:/Cancel on website/}).count(),0);
      await page.goto(origin+"/booking/"+uuid(56));
      await page.getByText("Booking not available",{exact:true}).waitFor();
      assert.equal(await page.getByRole("button",{name:/Add to calendar/}).count(),0);
      assert.equal(await page.getByText("Other booking private notes",{exact:true}).count(),0);
      await page.goto(origin+"/booking/"+uuid(52));
      await page.getByText("£0.00 · Free session. No payment required.",{exact:true}).waitFor();
      assert.equal(await page.getByRole("button",{name:"Join private video call"}).count(),0);
      assert.equal(await page.getByRole("button",{name:"Cancel on website"}).count(),1);
      await page.getByRole("button",{name:"Back to bookings"}).click();
      await page.getByRole("tab",{name:/Training Plans/}).click();
      await page.getByText("Awaiting coach response",{exact:false}).waitFor();
      await page.getByRole("button",{name:/10K build/}).click();
      const nextWorkout = page.getByRole("button",{name:"Go to next workout",exact:true});
      await nextWorkout.waitFor();
      const downloadWeek = page.getByRole("button",{name:"Download week (.txt)",exact:true});
      async function readWeekDownload(week) {
        const [file] = await Promise.all([page.waitForEvent("download"), downloadWeek.click()]);
        assert.equal(file.suggestedFilename(), `reppd-10k-build-week-${week}.txt`);
        return fs.readFileSync(await file.path(),"utf8");
      }
      assert.equal(await readWeekDownload(1),"10K build · Week 1\n\nMonday AM: Easy run\nEasy running, 20 min.\n");
      await page.getByRole("button",{name:"Week 3",exact:true}).click();
      await page.getByText("No workouts in this week.",{exact:true}).waitFor();
      assert.equal(await downloadWeek.count(),0);
      await page.getByRole("button",{name:"Week 4",exact:true}).click();
      assert.equal(await readWeekDownload(4),"10K build · Week 4\n\nMonday AM: Week four strides\nEasy running, 20 min.\n");
      await page.getByRole("button",{name:"Coach replies (1)",exact:true}).click();
      await page.getByText("Good progress.",{exact:true}).waitFor();
      assert.equal(await page.getByText("Private unpublished reply",{exact:true}).count(),0);
      await page.getByRole("button",{name:"Open workout: Easy run",exact:true}).click();
      await page.getByRole("heading",{name:"Easy run",exact:true}).waitFor();
      await page.getByRole("button",{name:/Monday.*Easy run/}).waitFor();
      assert.equal(await page.getByRole("button",{name:/Monday.*Week four strides/}).count(),0);
      await page.getByRole("button",{name:"Close workout",exact:true}).click();
      await page.getByRole("button",{name:"Week 4",exact:true}).click();
      await nextWorkout.click();
      await page.getByRole("heading",{name:"Easy run",exact:true}).waitFor();
      await page.getByText("Good progress.",{exact:true}).waitFor();
      assert.equal(approvalFilter,"in.(1,3,4)");
      assert.equal(await page.getByRole("button",{name:"Week 2"}).count(),0);
      assert.equal(await page.getByText("Unapproved workout",{exact:true}).count(),0);
      await page.getByRole("radio",{name:"Modified"}).click();
      await page.getByRole("textbox",{name:"Note for your coach"}).fill("Felt good");
      assert.equal(await page.getByRole("textbox",{name:"Distance (km)"}).inputValue(),"8");
      await page.getByRole("textbox",{name:"Duration (minutes)"}).fill("0");
      await page.getByRole("button",{name:"Save workout check-in"}).click();
      await page.getByText(/duration between/).waitFor();
      assert.equal(patches,0);
      await page.getByRole("textbox",{name:"Distance (km)"}).fill("9.5");
      await page.getByRole("textbox",{name:"Duration (minutes)"}).fill("38");
      await page.getByRole("textbox",{name:"Average pace"}).fill("4:00/km");
      await page.getByRole("button",{name:"Save workout check-in"}).click();
      await page.getByText(/Your note is still here/).waitFor();
      assert.equal(await page.getByRole("textbox",{name:"Note for your coach"}).inputValue(),"Felt good");
      await page.getByRole("button",{name:"Save workout check-in"}).click();
      await page.getByText("Workout check-in saved.").waitFor();
      assert.equal(first.status,"modified");assert.equal(first.actual_distance_km,9.5);
      assert.equal(patches,2);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      await page.getByText(/Week four strides · Week 4/).waitFor();
      await page.getByRole("heading",{name:"Easy run",exact:true}).waitFor();
      await nextWorkout.click();
      await page.getByRole("heading",{name:"Week four strides",exact:true}).waitFor();
      await page.getByRole("button",{name:/Monday.*Week four strides/}).waitFor();
      assert.equal(await page.getByRole("button",{name:/Monday.*Easy run/}).count(),0);
      await ctx.close();
      console.log(`PASS ${width}px: native screens render in phone harness; settled Calls, private booking detail, exact management/calendar handoffs, approved weeks, next-workout and previous-reply jumps, check-in retry/advance, no overflow`);
    }
    mode="empty";
    const empty=await context(390);const ep=await empty.newPage();await ep.goto(origin+"/calls");
    await ep.getByText("No upcoming calls",{exact:true}).waitFor();
    await ep.getByRole("tab",{name:/Training Plans/}).click();
    await ep.getByText("No training plan yet",{exact:true}).waitFor();await empty.close();
    mode="coach";
    for (const width of [320,390]) {
      failCoachLoad=true;
      const coach=await context(width);const cp=await coach.newPage();cp.setDefaultTimeout(9000);await cp.goto(origin+"/training-plans");
      cp.on("pageerror",e=>failures.push(e));
      coachPatches=0;
      coachRows=[{...first,title:"Past checked run",coach_reply:"Nice work.",status:"completed"},{...second,title:"Unapproved private workout",status:"completed"},{...fourth,title:"Logged strides",status:"modified",runner_note:"Added one rep",actual_distance_km:0},{...fourth,id:uuid(75),title:"Unlogged session",runner_note:"",actual_distance_km:null,actual_duration_minutes:null,actual_pace:"",coach_reply:""}];
      await cp.getByText("Coaching workspace unavailable",{exact:true}).waitFor();
      failCoachLoad=false;
      await cp.getByRole("button",{name:"Try again"}).click();
      await cp.getByText("Autumn training",{exact:true}).waitFor();
      await cp.getByText("Help with easy runs.",{exact:true}).waitFor();
      assert.equal(await cp.getByText("Private other request",{exact:true}).count(),0);
      assert.equal(await cp.getByText("Private other coach plan",{exact:true}).count(),0);
      const [requestPopup]=await Promise.all([cp.waitForEvent("popup"),cp.getByRole("button",{name:"Manage requests on website"}).click()]);
      await requestPopup.waitForURL(origin+"/dashboard/athlete/plans#training-requests");await requestPopup.close();
      await cp.getByRole("button",{name:/10K build/}).click();
      await cp.getByText("Logged strides",{exact:true}).waitFor();
      await cp.getByText(/Runner note: Added one rep/).waitFor();
      assert.equal(await cp.getByText("Unapproved private workout",{exact:true}).count(),0);
      assert.equal(await cp.getByText("Unlogged session",{exact:true}).count(),0);
      await cp.getByRole("button",{name:/Past replies/}).click();
      await cp.getByText("Your reply: Nice work.",{exact:true}).waitFor();
      await cp.getByRole("button",{name:"Reply",exact:true}).click();
      const draft=cp.getByRole("textbox",{name:"Reply to runner"});
      const save=cp.getByRole("button",{name:"Save reply"});
      assert.ok(await save.isDisabled());
      await draft.fill("  Recover well.  ");
      await save.click();
      await cp.getByText(/Your draft is still here/).waitFor();
      assert.equal(await draft.inputValue(),"  Recover well.  ");
      await save.click();
      await cp.getByText("Your reply: Recover well.",{exact:true}).waitFor();
      assert.equal(coachPatches,2);
      const pastCard=cp.getByText("Past checked run",{exact:true}).locator("..");
      await pastCard.getByRole("button",{name:"Edit reply"}).click();
      await draft.fill("Reduce the pace.");
      await save.click();
      await cp.getByText("Your reply: Reduce the pace.",{exact:true}).waitFor();
      await pastCard.getByRole("button",{name:"Edit reply"}).click();
      await draft.fill("Stale draft.");
      coachRows[0].coach_reply="Another device saved a reply.";
      await save.click();
      await cp.getByText(/This check-in changed/).waitFor();
      assert.equal(await draft.inputValue(),"Stale draft.");
      assert.equal(coachPatches,3);
      await pastCard.getByRole("button",{name:"Cancel",exact:true}).click();
      const loggedCard=cp.getByText("Logged strides",{exact:true}).locator("..");
      await loggedCard.getByRole("button",{name:"Edit reply"}).click();
      await draft.fill("");
      await save.click();
      await cp.getByText("Reply removed.",{exact:true}).waitFor();
      assert.equal(coachRows[2].coach_reply,"");
      assert.equal(coachRows[2].runner_note,"Added one rep");
      assert.equal(coachPatches,4);
      const [replyPopup]=await Promise.all([cp.waitForEvent("popup"),cp.getByRole("button",{name:"View all check-ins on website"}).click()]);
      await replyPopup.waitForURL(origin+"/dashboard/athlete/plans#check-ins");await replyPopup.close();
      assert.equal(await cp.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      await coach.close();
      console.log(`PASS ${width}px: native coach workspace, recovery, approved check-ins, reply create/edit/remove/retry and concurrent edit protection`);
    }
    const guest=await context(390,false);const gp=await guest.newPage();await gp.goto(origin+"/calls");
    await gp.getByText("Sign in to view your calls",{exact:true}).waitFor();
    await gp.getByRole("tab",{name:/Training Plans/}).click();
    await gp.getByText("Sign in to view your plans",{exact:true}).waitFor();
    assert.equal(await gp.getByRole("button",{name:"Download week (.txt)",exact:true}).count(),0);
    await gp.goto(origin+"/booking/"+uuid(51));
    await gp.getByText("Sign in to view this booking",{exact:true}).waitFor(); await guest.close();
    mode="runner";
    const extras=await context(390);const xp=await extras.newPage();xp.setDefaultTimeout(9000);
    await xp.goto(origin+"/athletes/"+athleteId);
    await xp.getByRole("button",{name:/Marathon coaching/}).click();
    await xp.getByRole("heading",{name:"Marathon coaching"}).waitFor();
    await xp.getByRole("button",{name:"Sample week",exact:true}).click();
    await xp.getByText(/Sunday: long run/).waitFor();
    const [offerPopup]=await Promise.all([xp.waitForEvent("popup"),xp.getByRole("button",{name:"Request on Reppd website"}).click()]);
    await offerPopup.waitForURL(origin+"/fixture-athlete/training?offer="+offerKey);await offerPopup.close();
    console.log("PASS: native athlete offer, sample week, exact website request handoff");
    await xp.goto(origin+"/account");
    await xp.getByRole("button",{name:"Delete account",exact:true}).click();
    const submit=xp.getByRole("button",{name:"Permanently delete my account"});
    await submit.waitFor();
    assert.equal(await submit.isDisabled(),true);
    await xp.getByRole("button",{name:"Keep my account"}).click();
    await xp.getByRole("button",{name:"Delete account",exact:true}).click();
    await submit.waitFor();
    assert.equal(deletes,0);
    await xp.getByRole("textbox",{name:"Type DELETE to confirm"}).fill("DELETE");
    await submit.click();
    await xp.getByText("Fixture service unavailable",{exact:true}).waitFor();
    await submit.click();
    await xp.getByRole("button",{name:"Log in",exact:true}).waitFor();
    assert.equal(deletes,2);
    await extras.close();
    console.log("PASS: native deletion confirmation, cancel, mock error and success; no real deletion");
    assert.deepEqual(failures,[]);
    console.log("PASS: empty Calls and Plans, athlete context, and signed-out screens");
  } finally { await browser.close(); app.close(); }
})().catch(err=>{console.error(err,failures);process.exit(1);});
