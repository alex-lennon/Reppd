const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { spawn } = require("node:child_process");
// App/browser integration fixture. Use only a web export compiled for this
// loopback Supabase origin; never run an export configured for real accounts.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
if (!process.argv[2]) throw new Error('Pass the isolated Expo web export directory.');
const root = path.resolve(process.argv[2]);
const origin = "http://127.0.0.1:4761";
const backendOrigin = "http://127.0.0.1:4790";
const backendDir = process.env.REPPD_TRAINING_REQUESTS_BACKEND;
const requestDraftDir = process.env.REPPD_REQUEST_DRAFT_BACKEND;
const requestDraftOnly=process.env.REPPD_TEST_REQUEST_DRAFT_ONLY==="true";
assert(!requestDraftOnly || requestDraftDir,"A local request-draft API is required for focused QA");
assert(!(backendDir && requestDraftDir),'Use one backend fixture per run');
const responseDir=process.env.REPPD_REQUEST_RESPONSE_BACKEND;
const responseOnly=Boolean(responseDir);
const combinedCoachFlow=Boolean(responseDir&&requestDraftDir);
assert(!(responseDir&&backendDir),'Use one backend fixture per run');
assert(!combinedCoachFlow || (path.resolve(responseDir)===path.resolve(requestDraftDir) && !requestDraftOnly),
  'Combined QA requires one disposable backend containing both APIs');
const responseApiPath="/api/mobile/coach/request-response";
let responseRows,responseMode,responseCalls=0,responseWrites=0;
let combinedDraftEntry;
const draftApiPath="/api/mobile/coach/request-draft";
let requestDraftEntries, requestDraftMode, requestDraftWrites=0, requestDraftCalls=0;
let backend, trainingRow, trainingCalls = 0, unavailable = false, lostRequest = false, offerPrice = 5000;
const apiPath = "/api/mobile/training-requests";
const uuid = i => `00000000-0000-4000-8000-${String(i).padStart(12,"0")}`;
const user = { id:uuid(1), email:"runner@example.invalid", aud:"authenticated", role:"authenticated" };
const plan={id:uuid(20), title:"10K build", duration_weeks:4, coach_notes:"Keep easy days easy."};
const anotherPlan={...plan,id:uuid(83),title:"Another runner block",runner_id:uuid(84),request_id:uuid(33)};
function resetRequestDraftEntries(){
  requestDraftEntries=Object.fromEntries([[32,2,"First accepted request",4],[33,84,"Second accepted request",null],[34,134,"Third accepted request",6]].map(([n,runner,offer,weeks])=>[n,{id:uuid(n),athlete_id:user.id,runner_id:uuid(runner),runner_name:"Fixture Runner "+n,offer_name:offer,duration_weeks:weeks,status:"accepted",plan:n===34?null:{id:n===32?plan.id:anotherPlan.id,coach_id:user.id,runner_id:uuid(runner),request_id:uuid(n),status:n===32?"active":"draft",draft_approval_started_at:n===32?null:"2027-01-01T00:00:00Z"}}]));
}
function resetResponseRows(){
  const row=(id,runner,offer,weeks,price,note)=>({id:uuid(id),athlete_id:user.id,runner_id:uuid(runner),runner_name:"Fixture Runner",offer_name:offer,duration_weeks:weeks,price_pence:price,runner_note:note,status:"pending"});
  responseRows=[row(30,2,"Autumn training",4,45000,"Help with easy runs."),row(35,84,"Monthly fixture",null,3000,"Monthly note"),row(36,134,"Cancelled meanwhile",6,20000,"Other note")];
  responseMode=undefined;responseCalls=0;responseWrites=0;combinedDraftEntry=null;
  if(combinedCoachFlow)resetDraftFixture();
}
const date = min => new Date(Date.now()+min*60_000).toISOString();
const baseCall = {title:"Race planning",athlete_id:uuid(2),runner_id:user.id,athlete_name:"Fixture Athlete",runner_name:"Fixture Runner",status:"confirmed",payment_status:"paid",price_pence:3500};
const cards = [
  {...baseCall,id:uuid(51),starts_at:date(5),ends_at:date(35)},
  {...baseCall,id:uuid(52),title:"Later free call",price_pence:0,payment_status:"not_required",starts_at:date(50),ends_at:date(80)},
  {...baseCall,id:uuid(53),title:"Unpaid call",payment_status:"unpaid",starts_at:date(3),ends_at:date(25)},
  {...baseCall,id:uuid(54),title:"Cancelled call",status:"cancelled",starts_at:date(4),ends_at:date(25)},
  {...baseCall,id:uuid(55),title:"Past call",starts_at:date(-90),ends_at:date(-5)},
  {...baseCall,id:uuid(56),title:"Other user's call",runner_id:uuid(3),starts_at:date(4),ends_at:date(25)},
  {...baseCall,id:uuid(58),title:"Past hosted call",runner_id:uuid(3),athlete_id:user.id,starts_at:date(-90),ends_at:date(-5)},
];
const workout = (id,week,title) => ({id:uuid(id),plan_id:plan.id,week_number:week,day_of_week:0,time_of_day:"AM",title,details:"Easy running, 20 min.",status:"planned",runner_note:"",actual_distance_km:8,actual_duration_minutes:35,actual_pace:"4:22/km",coach_reply:week===1?"Good progress.":""});
let first, coachRows, coachPatches;
const noteEnabled = process.env.REPPD_TEST_NATIVE_COACH_NOTES === "true";
const noteFields="id,coach_id,runner_id,status,coach_notes";
let noteMode, notePatches=0, coachNote="Keep easy days easy.";
let previewMode, previewSessionReads=0;
const draftId=uuid(81), templateId=uuid(87);
const draftSelect="id,coach_id,runner_id,status,title,duration_weeks,starts_on,support_days,draft_revision,draft_approval_started_at";
let draftData, draftRows, draftMode, draftReads, draftSessionReads, draftWrites;
const templateSelect="id,coach_id,runner_id,status,title,duration_weeks";
const templateData={id:templateId,coach_id:user.id,runner_id:null,status:"template",title:"Reusable template",duration_weeks:2};
const templateRows=[{id:uuid(110),plan_id:templateId,week_number:1,day_of_week:0,time_of_day:"AM",title:"Reusable easy run",details:"15 min",runner_note:"Never copy this note",coach_reply:"Never copy this reply"},{id:uuid(111),plan_id:templateId,week_number:2,day_of_week:6,time_of_day:"PM",title:"Reusable long run",details:"45 min"}];
let templateMode, templateSessionReads=0;

function resetDraftFixture() {
  draftData={id:draftId,coach_id:user.id,runner_id:uuid(2),status:"draft",title:"Next block draft",duration_weeks:4,starts_on:"2027-01-04",support_days:14,draft_revision:7,draft_approval_started_at:null};
  draftRows=[{id:uuid(97),plan_id:draftId,week_number:1,day_of_week:1,time_of_day:"PM",title:"Draft saved intervals",details:"4 x 800m"},{id:uuid(98),plan_id:draftId,week_number:4,day_of_week:0,time_of_day:"AM",title:"Last week long run",details:"45 min"}];
  draftMode=undefined; draftReads=0; draftSessionReads=0; draftWrites=0; templateMode=undefined; templateSessionReads=0;
}
resetDraftFixture();

const previewPlans=[
  {...plan,coach_id:user.id,runner_id:uuid(2),status:"active",request_id:uuid(32)},
  {...plan,id:draftId,title:"Next block draft",coach_id:user.id,status:"draft"},
  {...plan,id:templateId,title:"Reusable template",coach_id:user.id,status:"template"},
];
let heldBookings, bookingError = false, profileIncomplete = false, accountMemberMode;
let paymentReadMode, paymentReadCount=0;
const paymentCards = [
  {...baseCall,id:uuid(91),title:"Eligible fixture payment",payment_status:"unpaid",starts_at:date(120),ends_at:date(150)},
  {...baseCall,id:uuid(92),title:"Cancelled paid booking",status:"cancelled",starts_at:date(120),ends_at:date(150)},
  {...baseCall,id:uuid(93),title:"Cancelled free booking",status:"cancelled",payment_status:"not_required",price_pence:0,starts_at:date(120),ends_at:date(150)},
  {...baseCall,id:uuid(94),title:"Requested unpaid booking",status:"requested",payment_status:"unpaid",starts_at:date(120),ends_at:date(150)},
  {...baseCall,id:uuid(95),title:"Past unpaid booking",payment_status:"unpaid",starts_at:date(-120),ends_at:date(-90)},
];
let requestSeen, approvalFilter, patches, failFirstSave, mode, failCoachLoad = false, failSecondCoachPlan = false, deletes = 0;
const athleteId = uuid(2), offerKey = uuid(90);
const second={...workout(62,2,"Unapproved workout"),coach_reply:"Private unpublished reply"};
const fourth=workout(64,4,"Week four strides");
const token = [JSON.stringify({alg:"HS256",typ:"JWT"}),JSON.stringify({sub:user.id,exp:Math.floor(Date.now()/1000)+3600}),"fixture"].map(s=>Buffer.from(s).toString("base64url")).join(".");
const failures=[];
const app = http.createServer(async(req,res)=>{
  try {
    const url=new URL(req.url,origin), name=url.pathname.split("/").pop();
    const json=(value,status=200)=>{res.writeHead(status,{"content-type":"application/json","cache-control":"no-store"});res.end(JSON.stringify(value));};
    if(url.pathname === "/auth/v1/token" && url.searchParams.get("grant_type") === "password") {
      assert.equal(req.method,"POST");
      let body=""; for await(const chunk of req) body+=chunk;
      const {email,password}=JSON.parse(body);
      assert.equal(email,user.email);
      if(password==="fixture-wrong") return json({error_code:"invalid_credentials",msg:"Invalid login credentials"},400);
      assert.equal(password,"fixture-password");
      return json({user,access_token:token,refresh_token:"fixture",token_type:"bearer",expires_in:3600});
    }
    if(url.pathname === "/auth/v1/signup") {
      assert.equal(req.method,"POST");
      let body=""; for await(const chunk of req) body+=chunk;
      const {email,password}=JSON.parse(body);
      assert.equal(email,user.email);
      assert.equal(password,"fixture-signup-password");
      assert.equal(new URL(url.searchParams.get("redirect_to")).searchParams.get("next"),"signup-confirmed");
      assert.equal(new URL(url.searchParams.get("redirect_to")).searchParams.has("returnTab"),false);
      return json({user,access_token:token,refresh_token:"fixture",token_type:"bearer",expires_in:3600});
    }
    if(url.pathname.startsWith("/auth/")) return json(user);
    if(url.pathname===responseApiPath){
      assert.ok(responseDir,"unexpected request-response call with flag off");
      assert.equal(req.method,"POST");assert.equal(req.headers.authorization,"Bearer "+token);assert.equal(url.searchParams.size,0);
      responseCalls++;
      let body="";for await(const chunk of req)body+=chunk;
      const input=JSON.parse(body);
      assert(!("runner_note" in input));
      const result=await fetch(backendOrigin+responseApiPath,{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body});
      const value=await result.json();
      if(responseMode==="lose" && input.action==="decide" && result.ok)return json({},503);
      if(responseMode==="mismatch" && result.ok)return json({request:{...value.request,runnerId:uuid(99)}});
      return json(value,result.status);
    }
    if (url.pathname === draftApiPath) {
      assert.ok(requestDraftDir,"unexpected request-draft call with flag off");
      assert.equal(req.method,"POST");
      assert.equal(req.headers.authorization,"Bearer "+token);
      assert.equal(url.searchParams.size,0);
      requestDraftCalls++;
      let body="";for await(const chunk of req) body+=chunk;
      const response=await fetch(backendOrigin+draftApiPath,{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body});
      const value=await response.json();
      if(requestDraftMode==="lose-create" && JSON.parse(body).action==="create" && response.ok) return json({},503);
      if(requestDraftMode==="mismatch" && response.ok) return json({...value,request:{...value.request,runnerId:uuid(99)}});
      return json(value,response.status);
    }
    if (url.pathname === apiPath) {
      assert.ok(backendDir, "unexpected request in default-off test");
      assert.equal(req.method, "POST");
      assert.equal(req.headers.authorization, "Bearer " + token);
      trainingCalls++;
      if (unavailable) return json({code:"WEB_ONLY"},404);
      if (lostRequest) { lostRequest = false; return json({},503); }
      let body = ""; for await (const chunk of req) body += chunk;
      const response = await fetch(backendOrigin + apiPath, {
        method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" }, body,
      });
      return json(await response.json(), response.status);
    }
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
        return json([{id:offerKey,name:"Marathon coaching",duration_weeks:8,price_pence:offerPrice}]);
      }
      if(name==="training_plan_offers") return json({monthly_price_pence:10000});
      if(name==="complete_my_profile") {
        assert.equal(req.method,"POST");
        let body=""; for await(const chunk of req) body+=chunk;
        assert.deepEqual(JSON.parse(body),{p_full_name:"Fixture runner",p_birth_date:"1995-01-01"});
        profileIncomplete=false;
        return json(null);
      }
      if(name==="members") {
        if(requestDraftDir && req.headers.authorization==="Bearer fixture-server") {
          assert.equal(url.searchParams.get("select"),"id,role");
          const id=url.searchParams.get("id").slice(3);
          assert.ok([uuid(2),uuid(84),uuid(34+100)].includes(id));
          return json([{id,role:"runner"}]);
        }
        assert.equal(url.searchParams.get("id"),"eq."+user.id);
        if (accountMemberMode === "unavailable") return json({message:"Fixture profile unavailable"},400);
        if (accountMemberMode === "wrong-account") return json({id:uuid(99),role:"athlete",full_name:"Unrelated private name"});
        return json({id:user.id,role:mode==="coach"?"athlete":"runner",full_name:"Fixture runner",date_of_birth:profileIncomplete ? null : "1995-01-01"});
      }
      if(name==="bookings"){
        requestSeen=url.searchParams;
        assert.equal(req.method, "GET");
        const id = url.searchParams.get("id");
        if (id) {
          if(url.searchParams.has("runner_id")) {
            // The payment screen must query the exact runner + booking only.
            assert.equal(url.searchParams.get("runner_id"),"eq."+user.id);
            assert.equal(url.searchParams.has("or"),false);
            paymentReadCount++;
            const data = [...cards,...paymentCards].find(card=>card.id===id.slice(3));
            if (paymentReadMode==="unavailable") return json({message:"Fixture payment read failed"},400);
            if (paymentReadMode==="wrong-id") return json({...paymentCards[0],id:uuid(99),title:"Private wrong booking"});
            if (paymentReadMode==="cancelled" && data) return json({...data,status:"cancelled"});
            return json(data??null);
          }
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
          return json([...cards.filter(card => card.runner_id === user.id), cards.find(c=>c.id===uuid(56)), cards.find(c=>c.id===uuid(58))]);
        }
        if (url.searchParams.has("athlete_id")) {
          assert.equal(url.searchParams.get("athlete_id"), "eq."+user.id);
          if (heldBookings) {
            const hold=heldBookings;
            heldBookings=undefined;
            hold.started();
            await hold.until;
            res.once("finish",hold.finished);
          }
          if (bookingError) return json({code:"FIXTURE",message:"Isolated bookings retry"},503);
          return json([{...baseCall,id:uuid(57),title:"Hosted booking",athlete_id:user.id,runner_id:athleteId,starts_at:date(8),ends_at:date(38)},cards.find(c=>c.id===uuid(51)),cards.find(c=>c.id===uuid(56))]);
        }
        return json(mode==="empty"?[]:cards);
      }
      if(name==="edit_training_plan_draft") {
        assert.equal(mode,"coach"); assert.equal(req.method,"POST");
        assert.equal(req.headers.authorization,"Bearer "+token);
        let body="";for await(const chunk of req) body+=chunk;
        const fields=JSON.parse(body); draftWrites++;
        assert.deepEqual(Object.keys(fields).sort(),["p_coach_id","p_plan_id","p_runner_id","p_revision","p_title","p_weeks","p_starts_on","p_support_days","p_sessions"].sort());
        assert.equal(fields.p_coach_id,user.id); assert.equal(fields.p_plan_id,draftId); assert.equal(fields.p_runner_id,draftData.runner_id);
        if(draftMode==="uncertain")return json({message:"Fixture unavailable"},400);
        if(fields.p_revision!==draftData.draft_revision || draftMode==="locked") return json(false);
        for(const session of fields.p_sessions) assert.deepEqual(Object.keys(session).sort(),["week_number","day_of_week","time_of_day","title","details"].sort());
        draftData={...draftData,title:fields.p_title,duration_weeks:fields.p_weeks,starts_on:fields.p_starts_on,support_days:fields.p_support_days,draft_revision:draftData.draft_revision+1};
        draftRows=fields.p_sessions.map((row,i)=>({...row,plan_id:draftId,id:uuid(100+i)}));
        return json(true);
      }
      if(name==="save_training_plan_coach_note"){
        assert.ok(noteEnabled,"unexpected coach note RPC when disabled");
        assert.equal(mode,"coach");
        assert.equal(req.method,"POST");
        assert.equal(url.searchParams.size,0);
        assert.equal(req.headers.authorization,"Bearer "+token);
        let body=""; for await(const chunk of req) body+=chunk;
        const fields=JSON.parse(body);
        assert.deepEqual(Object.keys(fields).sort(),["p_plan_id","p_coach_id","p_runner_id","p_previous","p_note"].sort());
        assert.equal(fields.p_plan_id,plan.id);
        assert.equal(fields.p_coach_id,user.id);
        assert.equal(fields.p_runner_id,athleteId);
        notePatches++;
        if(noteMode==="race") {coachNote="Changed between read and write."; return json(false);}
        assert.equal(fields.p_previous,coachNote);
        coachNote=fields.p_note;
        return json(true);
      }
      if(name==="respond_mobile_coach_training_request"){
        assert.ok(responseDir);assert.equal(req.method,"POST");assert.equal(req.headers.authorization,"Bearer fixture-server");
        let body="";for await(const chunk of req)body+=chunk;
        const p=JSON.parse(body),row=responseRows.find(r=>r.id===p.p_request_id);
        assert.ok(row);assert.deepEqual(p,{p_coach_id:user.id,p_request_id:row.id,p_runner_id:row.runner_id,p_offer_name:row.offer_name,p_requested_weeks:row.duration_weeks,p_price_pence:row.price_pence,p_decision:p.p_decision});
        assert(["accepted","declined"].includes(p.p_decision));
        if(row.status!=="pending")return json(false);
        responseWrites++;row.status=p.p_decision;return json(true);
      }
      if(name==="save_training_plan_from_request"){
        assert.ok(requestDraftDir);assert.equal(req.method,"POST");
        assert.equal(req.headers.authorization,"Bearer "+token);
        assert.equal(url.searchParams.size,0);
        let body=""; for await(const chunk of req)body+=chunk;
        const fields=JSON.parse(body);
        if(combinedCoachFlow){
          const row=responseRows[0];
          assert.equal(row.status,"accepted");
          assert.deepEqual(fields,{p_request_id:row.id,p_title:"Accepted request private draft",p_weeks:4,p_starts_on:"2027-01-04",p_support_days:28,p_sessions:[]});
          assert.equal(combinedDraftEntry,null);
          requestDraftWrites++;
          combinedDraftEntry={id:uuid(101),coach_id:user.id,runner_id:row.runner_id,request_id:row.id,status:"draft",draft_approval_started_at:null};
          draftData={...draftData,id:combinedDraftEntry.id,runner_id:row.runner_id,title:fields.p_title,duration_weeks:fields.p_weeks,starts_on:fields.p_starts_on,support_days:fields.p_support_days,draft_revision:0};
          draftRows=[];
          return json(combinedDraftEntry.id);
        }
        assert.deepEqual(fields,{p_request_id:uuid(34),p_title:"New private fixture draft",p_weeks:6,p_starts_on:"2027-01-04",p_support_days:28,p_sessions:[]});
        requestDraftWrites++;
        assert(!requestDraftEntries[34].plan);
        requestDraftEntries[34].plan={id:draftId,coach_id:user.id,runner_id:uuid(134),request_id:uuid(34),status:"draft",draft_approval_started_at:null};
        draftData={...draftData,runner_id:uuid(134),title:fields.p_title,duration_weeks:fields.p_weeks,starts_on:fields.p_starts_on,support_days:fields.p_support_days,draft_revision:0};
        draftRows=[];
        return json(draftId);
      }
      if(name==="training_plans"){
        if(requestDraftDir && url.searchParams.get("select")==="id,coach_id,runner_id,request_id,status,draft_approval_started_at"){
          assert.equal(url.searchParams.get("coach_id"),"eq."+user.id);
          if(combinedCoachFlow && url.searchParams.get("request_id")==="eq."+responseRows[0].id){
            assert.equal(url.searchParams.get("runner_id"),"eq."+responseRows[0].runner_id);
            return json(combinedDraftEntry?[combinedDraftEntry]:[]);
          }
          const entry=Object.values(requestDraftEntries).find(x=>"eq."+x.id===url.searchParams.get("request_id"));
          assert.ok(entry);assert.equal(url.searchParams.get("runner_id"),"eq."+entry.runner_id);
          return json(entry.plan?[entry.plan]:[]);
        }
        if(mode==="coach") {
          assert.equal(url.searchParams.get("coach_id"),"eq."+user.id);
          if(url.searchParams.get("select")===noteFields) {
            assert.ok(noteEnabled,"unexpected coach note read when disabled");
            const requested=url.searchParams.get("id");
            const row=requested==="eq."+plan.id ? {...plan,coach_id:user.id,runner_id:athleteId,status:"active",coach_notes:coachNote}
              : requested==="eq."+anotherPlan.id ? {...anotherPlan,coach_id:user.id,status:"active"} : null;
            assert.ok(row);
            assert.equal(url.searchParams.get("runner_id"),"eq."+row.runner_id);
            assert.equal(url.searchParams.get("status"),"eq.active");
            assert.equal(req.method,"GET");
            if(noteMode==="wrong-owner") return json({...row,coach_id:athleteId,coach_notes:"Private wrong coach note"});
            if(noteMode==="wrong-runner") return json({...row,runner_id:uuid(99),coach_notes:"Private wrong runner note"});
            return json(row);
          }
          if(url.searchParams.get("select")===templateSelect) {
            assert.equal(req.method,"GET");
            assert.equal(url.searchParams.get("status"),"eq.template");
            assert.equal(url.searchParams.get("runner_id"),"is.null");
            if(url.searchParams.has("id")) {
              assert.equal(url.searchParams.get("id"),"eq."+templateId);
              if(templateMode==="wrong-owner") return json({...templateData,coach_id:athleteId,title:"Other private template"});
              if(templateMode==="runner-plan") return json({...templateData,runner_id:athleteId,status:"draft"});
              return json(templateData);
            }
            assert.equal(url.searchParams.get("limit"),"50");
            return json(templateMode==="wrong-list"?[{...templateData,coach_id:athleteId,title:"Other private template"}]:[templateData]);
          }
          if (url.searchParams.has("id")) {
            assert.equal(req.method,"GET");
            if(url.searchParams.get("select")===draftSelect) {
              assert.equal(url.searchParams.get("status"),"eq.draft");
              if(url.searchParams.get("id")!=="eq."+draftData.id) return json(null);
              draftReads++;
              if(draftMode==="wrong-owner")return json({...draftData,coach_id:athleteId,title:"Private draft title"});
              if(draftMode==="locked")return json({...draftData,draft_approval_started_at:"2027-01-01T00:00:00Z"});
              if(draftMode==="changed-read" && draftReads%2===0)return json({...draftData,draft_revision:draftData.draft_revision+1});
              return json(draftData);
            }
            assert.equal(url.searchParams.get("select"),"id,coach_id,status,duration_weeks,title");
            const row=previewPlans.find(x=>"eq."+x.id===url.searchParams.get("id"));
            if (previewMode==="wrong-owner" && row) return json({...row,coach_id:athleteId,title:"Private plan title"});
            return json(row??null);
          }
          assert.equal(url.searchParams.get("status"),"in.(active,draft,template)");
          if (failCoachLoad) return json({code:"FIXTURE",message:"Isolated retry"},400);
          return json([{...plan,coach_id:user.id,runner_id:athleteId,status:"active",request_id:uuid(32)},{...anotherPlan,coach_id:user.id,status:"active"},previewPlans[1],previewPlans[2],{...plan,id:uuid(82),title:"Private other coach plan",coach_id:athleteId,status:"active"}]);
        }
        assert.equal(url.searchParams.get("runner_id"),"eq."+user.id);
        assert.equal(url.searchParams.get("status"),"eq.active");
        return json(mode==="empty"?[]:[plan]);
      }
      if(name==="training_plan_requests"){
        if (req.method === "POST" || req.method === "PATCH") {
          assert.ok(backendDir);
          assert.equal(req.headers.authorization, "Bearer fixture-server");
          let body = ""; for await (const chunk of req) body += chunk;
          const fields = JSON.parse(body);
          if (req.method === "POST") {
            assert.equal(fields.runner_id, user.id);
            assert.equal(fields.athlete_id, athleteId);
            assert.equal(fields.offer_key, offerKey);
            assert.equal(fields.price_pence, offerPrice);
            assert.deepEqual(fields.runner_note, "8-week build");
            if (trainingRow?.status === "pending") return json({code:"23505",message:"Pending exists"},409);
            trainingRow = {...fields, id:uuid(95), status:"pending"};
            return json([],201);
          }
          assert.equal(url.searchParams.get("runner_id"),"eq."+user.id);
          assert.equal(url.searchParams.get("status"),"eq.pending");
          assert.deepEqual(fields,{status:"cancelled"});
          if (!trainingRow || url.searchParams.get("id") !== "eq."+trainingRow.id || trainingRow.status !== "pending") return json([]);
          trainingRow.status = "cancelled";
          return json([{id:trainingRow.id}]);
        }
        if(mode==="coach") {
          assert.equal(url.searchParams.get("athlete_id"),"eq."+user.id);
          if(responseDir && url.searchParams.has("id") && url.searchParams.get("select")==="id,athlete_id,runner_id,offer_name,duration_weeks,price_pence,status"){
            assert.equal(url.searchParams.get("select"),"id,athlete_id,runner_id,offer_name,duration_weeks,price_pence,status");
            assert.equal(req.headers.authorization,"Bearer "+token);
            const row=responseRows.find(r=>"eq."+r.id===url.searchParams.get("id"));
            return json(row?[row]:[]);
          }
          if(responseDir && !url.searchParams.has("id")){
            assert.ok(url.searchParams.get("select").includes("runner_id,price_pence"));
            if(combinedCoachFlow) return json([...responseRows,{id:uuid(31),athlete_id:athleteId,offer_name:"Private other request",status:"pending"},...Object.values(requestDraftEntries).filter(row=>row.id!==uuid(34)).map(({plan,...row})=>row)]);
            return json([...responseRows,{id:uuid(31),athlete_id:athleteId,offer_name:"Private other request",status:"pending"},
              {id:uuid(32),athlete_id:user.id,runner_name:"Fixture Runner",offer_name:"First accepted request",status:"accepted"},
              {id:uuid(33),athlete_id:user.id,runner_name:"Other fixture runner",offer_name:"Second accepted request",status:"accepted"}]);
          }
          if(requestDraftDir && url.searchParams.has("id")){
            assert.equal(url.searchParams.get("select"),"id,athlete_id,runner_id,status,offer_name,duration_weeks");
            assert.equal(url.searchParams.get("status"),"eq.accepted");
            if(combinedCoachFlow){
              const row=responseRows.find(x=>"eq."+x.id===url.searchParams.get("id"));
              if(row) return json(row.status==="accepted" && requestDraftMode!=="stale"?[row]:[]);
            }
            const entry=Object.values(requestDraftEntries).find(x=>"eq."+x.id===url.searchParams.get("id"));
            assert.ok(entry);
            const {plan,...row}=entry;
            return json([{...row,status:requestDraftMode==="stale"?"pending":"accepted"}]);
          }
          if(responseDir && url.searchParams.has("id")) throw new Error("Unexpected coach response request lookup");
          if(requestDraftDir){
            return json([{id:uuid(30),athlete_id:user.id,runner_name:"Fixture Runner",offer_name:"Autumn training",runner_note:"Help with easy runs.",duration_weeks:4,status:"pending"},{id:uuid(31),athlete_id:athleteId,offer_name:"Private other request",status:"accepted"},...Object.values(requestDraftEntries).map(({plan,...row})=>row)]);
          }
          return json([{id:uuid(30),athlete_id:user.id,runner_name:"Fixture Runner",offer_name:"Autumn training",runner_note:"Help with easy runs.",duration_weeks:4,status:"pending"},{id:uuid(31),athlete_id:athleteId,offer_name:"Private other request",status:"accepted"},{id:uuid(32),athlete_id:user.id,runner_name:"Fixture Runner",offer_name:"First accepted request",status:"accepted"},{id:uuid(33),athlete_id:user.id,runner_name:"Other fixture runner",offer_name:"Second accepted request",status:"accepted"}]);
        }
        if (url.searchParams.has("offer_key")) return json(trainingRow?.status === "pending" ? {id:trainingRow.id} : null);
        if (trainingRow) return json([trainingRow]);
        return json(mode==="empty"?[]:[{id:uuid(25),athlete_name:"Fixture Athlete",offer_name:"Half marathon plan",status:"pending"}]);
      }
      if(name==="training_plan_email_sends"){
        if(url.searchParams.get("select")==="plan_id" && url.searchParams.get("plan_id")==="eq."+draftData.id){
          assert.equal(req.method,"GET");
          assert.equal(url.searchParams.get("limit"),"1");
          return json(draftMode==="shared"?[{plan_id:draftData.id}]:[]);
        }
        if (url.searchParams.has("week_number")) {
          assert.equal(mode,"coach");
          assert.equal(req.method,"GET");
          assert.equal(url.searchParams.get("plan_id"),"eq."+plan.id);
          assert.equal(url.searchParams.get("select"),"plan_id,week_number");
          return json(url.searchParams.get("week_number")==="eq.1"?{plan_id:plan.id,week_number:1}:null);
        }
        if(mode==="coach" && url.searchParams.get("plan_id")==="eq."+anotherPlan.id) {
          if(failSecondCoachPlan) return json({code:"FIXTURE",message:"Isolated second plan error"},503);
          return json([{week_number:2}]);
        }
        assert.equal(url.searchParams.get("plan_id"),"eq."+plan.id);
        return json(mode==="runner" ? [{week_number:1},{week_number:3},{week_number:4}] : [{week_number:1},{week_number:4}]);
      }
      if(name==="training_plan_sessions"){
        const requestedPlan=url.searchParams.get("plan_id");
        if(url.searchParams.get("select")==="id,plan_id,week_number,day_of_week,time_of_day,title,details") {
          assert.equal(mode,"coach");
          assert.equal(req.method,"GET");
          if(url.searchParams.get("limit")==="729") {
            if(requestedPlan==="eq."+templateId) {
              templateSessionReads++;
              assert.equal(url.searchParams.has("week_number"),false);
              assert.match(req.headers.prefer,/count=exact/);
              const rows=templateMode==="wrong-row"?[...templateRows,{...templateRows[0],plan_id:uuid(82)}]:templateRows;
              const count=rows.length+(templateMode==="truncated"?1:0);
              res.setHeader("Content-Range","0-"+(rows.length-1)+"/"+count);
              return json(rows);
            }
            assert.equal(requestedPlan,"eq."+draftData.id);
            assert.equal(url.searchParams.has("week_number"),false);
            assert.match(req.headers.prefer,/count=exact/);
            draftSessionReads++;
            let rows=draftRows;
            if(draftMode==="wrong-row")rows=[...rows,{...rows[0],plan_id:uuid(82)}];
            if(draftMode==="duplicate")rows=[...rows,{...rows[0],id:uuid(123)}];
            const count=rows.length+(draftMode==="truncated"?1:0);
            res.setHeader("Content-Range",rows.length?"0-"+(rows.length-1)+"/"+count:"*/"+count);
            return json(rows);
          }
          assert.equal(url.searchParams.get("limit"),"14");
          const selectedPlan=previewPlans.find(x=>"eq."+x.id===requestedPlan);
          assert.ok(selectedPlan,"preview exact owned plan");
          const week=Number(url.searchParams.get("week_number").slice(3));
          assert.ok(week>=1 && week<=4);
          previewSessionReads++;
          if(previewMode==="failed") return json({message:"Preview unavailable"},400);
          const title=selectedPlan.id===draftId?"Draft saved intervals":selectedPlan.id===templateId?"Template saved run":week===1?"Shared saved session":"Unshared saved session";
          const row={...workout(97,week,title),plan_id:selectedPlan.id,runner_note:"Private runner check-in",coach_reply:"Private coach reply",day_of_week:1,time_of_day:"PM"};
          return json([
            ...(week===2 && selectedPlan.id===draftId?[]:[row]),
            {...row,id:uuid(98),plan_id:uuid(82),title:"Other private saved workout"},
            {...row,id:uuid(99),week_number:week===1?2:1,title:"Wrong week saved workout"}
          ]);
        }
        assert.ok(requestedPlan==="eq."+plan.id || (mode==="coach" && requestedPlan==="eq."+anotherPlan.id));
        if(req.method==="PATCH"){
          if(mode==="coach") {
            assert.equal(req.headers.authorization,"Bearer "+token);
            const row=coachRows.find(row=>"eq."+row.id===url.searchParams.get("id"));
            assert.ok(row && [first.id,fourth.id,uuid(85)].includes(row.id));
            assert.equal(requestedPlan,"eq."+row.plan_id);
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
          assert.equal(approvalFilter,requestedPlan==="eq."+anotherPlan.id?"in.(2)":"in.(1,4)");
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
      else if (/^\/payment\/[^/]+$/.test(url.pathname)) file=path.join(root,"payment","[id].html");
      else if (/^\/athletes\/[^/]+$/.test(url.pathname)) file=path.join(root,"athletes","[id].html");
      else if (/^\/athletes\/training\/[^/]+$/.test(url.pathname)) file=path.join(root,"athletes","training","[id].html");
      else file=path.join(root,"index.html");
    }
    const type={".html":"text/html",".js":"text/javascript",".css":"text/css",".jpg":"image/jpeg",".png":"image/png"}[path.extname(file)]??"application/octet-stream";
    res.writeHead(200,{"content-type":type});fs.createReadStream(file).pipe(res);
  } catch(err) { failures.push(err); res.writeHead(400);res.end("Fixture assertion failed."); }
});
(async()=>{
  if(requestDraftDir)resetRequestDraftEntries();
  await new Promise(resolve=>app.listen(4761,"127.0.0.1",resolve));
  if (backendDir || requestDraftDir || responseDir) {
    backend = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", "4790"], {
      cwd: backendDir || requestDraftDir || responseDir,
      env: {...process.env, REPPD_ACCOUNTS_ENABLED:"true", NEXT_PUBLIC_SUPABASE_URL:origin, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:"fake-publishable",
        SUPABASE_SECRET_KEY:"fixture-server", REPPD_MOBILE_TRAINING_REQUESTS:backendDir?"true":"false", REPPD_NATIVE_REQUEST_DRAFT_ENABLED:requestDraftDir?"true":"false", REPPD_NATIVE_COACH_REQUEST_RESPONSE_ENABLED:responseDir?"true":"false",NEXT_TELEMETRY_DISABLED:"1"},
      stdio: "inherit",
    });
    for (let i = 0; i < 30; i++) {
      if (await fetch(backendOrigin + "/robots.txt").then(() => true, () => false)) break;
      if (i === 29 || backend.exitCode !== null) throw new Error("Backend did not start");
      await new Promise(r => setTimeout(r, 200));
    }
  }
  const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM});
  async function context(width, signedIn=true) {
    const ctx=await browser.newContext({viewport:{width,height:844}});
    await ctx.route("**/*",route=>route.request().url().startsWith(origin+"/")? route.continue():route.abort());
    // Capture attempted mail handoffs in memory: no real mail client or send.
    await ctx.addInitScript(() => {
      const original = window.open.bind(window);
      window.fixtureDrafts = [];
      window.open = (url, ...args) => {
        if (String(url).startsWith("mailto:")) {
          window.fixtureDrafts.push(String(url));
          if (window.fixtureMailUnavailable) throw new Error("Fixture mail unavailable");
          return null;
        }
        return original(url, ...args);
      };
    });
    if(signedIn)await ctx.addInitScript(({ token,user })=>localStorage.setItem("sb-127-auth-token",JSON.stringify({access_token:token,refresh_token:"fixture",expires_at:Math.floor(Date.now()/1000)+3600,token_type:"bearer",user})),{token,user});
    return ctx;
  }
  async function checkAccountHandoff(page, name, path) {
    const [popup] = await Promise.all([page.waitForEvent("popup"),page.getByRole("button",{name,exact:true}).click()]);
    await popup.waitForURL(origin+path);
    await popup.close();
    assert.equal(new URL(page.url()).pathname,"/account");
  }
  async function submitFixtureLogin(width, startPath, targetPath, checkRetry = false, incomplete = false, detour) {
    const guest = await context(width,false);
    try {
      const page=await guest.newPage();
      page.setDefaultTimeout(7500);
      page.on('pageerror',e=>failures.push(e));
      await page.goto(origin + startPath);
      if (!startPath.startsWith("/login")) await page.getByRole("button",{name:"Log in",exact:true}).click();
      await page.waitForURL(u=>u.pathname==="/login");
      if (detour === "signup" || detour === "signup-session") {
        await page.getByText("New to REPPD? Create an account ↗",{exact:true}).click();
        await page.waitForURL(u=>u.pathname==="/signup" && u.searchParams.get("returnTab")===targetPath.slice(1));
        if (detour === "signup") await page.getByText("Already have an account? Log in ↗",{exact:true}).click();
      }
      if (detour === "reset") {
        await page.getByText("Forgot your password? Reset it here ↗",{exact:true}).click();
        await page.waitForURL(u=>u.pathname==="/forgot-password" && u.searchParams.get("returnTab")===targetPath.slice(1));
        await page.getByText("Back to log in ↗",{exact:true}).click();
      }
      profileIncomplete=incomplete;
      if (detour === "signup-session") {
        await page.getByRole("textbox",{name:"Email address"}).fill(user.email);
        await page.getByLabel("Password · 12 characters minimum",{exact:true}).fill("fixture-signup-password");
        await page.getByRole("button",{name:"Create account",exact:true}).click();
      } else {
        if (detour) await page.waitForURL(u=>u.pathname==="/login" && u.searchParams.get("returnTab")===targetPath.slice(1));
        const email=page.getByRole("textbox",{name:"Email address"});
        const password=page.getByLabel("Password",{exact:true});
        const submit=page.getByRole("button",{name:"Log in",exact:true});
        await email.fill(user.email);
        if (checkRetry) {
          await password.fill("fixture-wrong");
          await submit.click();
          await page.getByText("Could not log in",{exact:true}).waitFor();
          assert.equal(await email.inputValue(),user.email);
        }
        await password.fill("fixture-password");
        await submit.click();
      }
      if (incomplete) {
        await page.waitForURL(u=>u.pathname==="/complete-profile");
        await page.getByLabel("Date of birth · YYYY-MM-DD",{exact:true}).fill("1995-01-01");
        await page.getByRole("button",{name:"SAVE & CONTINUE",exact:true}).click();
      }
      await page.waitForURL(origin+targetPath);
      if (targetPath==="/account") await page.getByText("Fixture runner",{exact:true}).waitFor();
      else if(targetPath==="/training-plans") await page.getByRole("heading",{name:"Training Plans",exact:true}).waitFor();
      else await page.getByText("Race planning",{exact:true}).waitFor();
    } finally { profileIncomplete=false; await guest.close(); }
  }
  async function checkAccountHelp(page) {
    await page.goto(origin + "/account");
    await page.getByRole("heading", { name: "Help and legal" }).waitFor();
    for (const [name, path] of [["Get help","/support"],["Safety","/safety"],["Privacy policy","/privacy"],["Terms of service","/terms"]]) {
      const [popup] = await Promise.all([page.waitForEvent("popup"),page.getByRole("link",{name,exact:true}).click()]);
      await popup.waitForURL(origin+path);
      await popup.close();
    }
    assert.equal(new URL(page.url()).pathname,"/account");
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  }
  try {
    if (!requestDraftOnly && !responseOnly) {
    for(const width of [320,390]){
      first=workout(61,1,"Easy run");
      patches=0;failFirstSave=true;mode="runner";
      const ctx=await context(width);
      const page=await ctx.newPage();page.setDefaultTimeout(7500);
      page.on('pageerror',e=>failures.push(e));
      await submitFixtureLogin(width,"/login","/account",true);
      await submitFixtureLogin(width,"/calls","/calls",false,false,"reset");
      await submitFixtureLogin(width,"/bookings","/bookings",false,true,"signup");
      await submitFixtureLogin(width,"/training-plans","/training-plans",false,true,"signup-session");
      await submitFixtureLogin(width,"/login?returnTab=https%3A%2F%2Fexample.invalid","/account");
      console.log(`PASS ${width}px: direct login opens Account; password-help and signup detours preserve tabs; immediate signup session returns after profile setup; external return ignored`);
      await checkAccountHelp(page);
      await checkAccountHandoff(page,"Settings on website","/settings");
      await checkAccountHandoff(page,"Account on website","/account");
      assert.equal(await page.getByRole("button",{name:"Athlete workspace on website",exact:true}).count(),0);
      mode="coach";
      await page.getByRole("button",{name:"Refresh account",exact:true}).click();
      await checkAccountHandoff(page,"Athlete workspace on website","/dashboard/athlete");
      accountMemberMode="wrong-account";
      await page.getByRole("button",{name:"Refresh account",exact:true}).click();
      await page.getByText("Account issue",{exact:true}).waitFor();
      assert.equal(await page.getByText("Unrelated private name",{exact:true}).count(),0);
      assert.equal(await page.getByText("Fixture runner",{exact:true}).count(),0);
      assert.equal(await page.getByRole("button",{name:"Athlete workspace on website",exact:true}).count(),0);
      accountMemberMode="unavailable";
      await page.getByRole("button",{name:"Try again",exact:true}).click();
      await page.getByText("Account issue",{exact:true}).waitFor();
      assert.equal(await page.getByRole("button",{name:"Athlete workspace on website",exact:true}).count(),0);
      mode="runner";
      accountMemberMode=undefined;
      await page.getByRole("button",{name:"Try again",exact:true}).click();
      await page.getByText("Runner account",{exact:true}).waitFor();
      assert.equal(await page.getByRole("button",{name:"Athlete workspace on website",exact:true}).count(),0);
      await page.getByText("Fixture runner",{exact:true}).waitFor();
      await page.getByRole("tab",{name:/Home/}).click();
      await page.waitForURL(origin+"/");
      mode="coach";
      await page.getByRole("tab",{name:/Account/}).click();
      await page.getByText("Athlete account",{exact:true}).waitFor();
      assert.equal(await page.getByRole("button",{name:"Athlete workspace on website",exact:true}).count(),1);
      mode="runner";
      const guest = await context(width,false);
      const guestPage = await guest.newPage();
      guestPage.setDefaultTimeout(7500);
      await checkAccountHelp(guestPage);
      await guestPage.getByRole("button", {name:"Log in",exact:true}).waitFor();
      assert.equal(await guestPage.getByRole("button", {name:"Delete account",exact:true}).count(),0);
      for (const name of ["Settings on website","Account on website","Athlete workspace on website"]) {
        assert.equal(await guestPage.getByRole("button",{name,exact:true}).count(),0);
      }
      await guest.close();
      console.log(`PASS ${width}px: Account support/legal links, scoped settings, role refresh, mismatched identity rejection and profile failure/retry`);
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
      await page.getByText("Race planning",{exact:true}).locator("..").getByRole("button",{name:"Booking details"}).waitFor();
      assert.equal(await page.getByText("Other user's call",{exact:true}).count(),0);
      assert.equal(await page.getByText("Past hosted call",{exact:true}).count(),0);
      accountMemberMode="wrong-account";
      await page.getByRole("button",{name:"REFRESH",exact:true}).click();
      await page.getByText("Bookings unavailable",{exact:true}).waitFor();
      assert.equal(await page.getByRole("button",{name:"Booking details",exact:true}).count(),0);
      assert.equal(await page.getByRole("button",{name:"BOOKED WITH YOU",exact:true}).count(),0);
      accountMemberMode=undefined;
      await page.getByRole("button",{name:"Try again",exact:true}).click();
      await page.getByText("Race planning",{exact:true}).locator("..").getByRole("button",{name:"Booking details"}).click();
      await page.waitForURL(origin+"/booking/"+uuid(51));
      await page.getByText("With Fixture Athlete",{exact:true}).filter({visible:true}).waitFor();
      await page.getByText(/Estimated refund if you cancel now: £25.00/).waitFor();
      await page.getByText(/A new time has been proposed/).waitFor();
      await page.getByText("Discuss race pacing.").waitFor();
      assert.equal(await page.getByRole("button",{name:"Join private video call"}).count(),1);
      assert.equal(await page.getByRole("button",{name:"Report an athlete no-show"}).count(),0);
      const [safetyPopup]=await Promise.all([page.waitForEvent("popup"),page.getByRole("button",{name:"Report a safety concern"}).click()]);
      await safetyPopup.waitForURL(origin+"/safety");await safetyPopup.close();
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
      assert.equal(await page.getByRole("button",{name:"Report an athlete no-show"}).count(),0);
      await page.goto(origin+"/booking/"+uuid(55));
      await page.getByRole("button",{name:"Report an athlete no-show"}).waitFor();
      assert.equal(await page.evaluate(()=>window.fixtureDrafts.length),0);
      await page.evaluate(()=>window.fixtureMailUnavailable=true);
      await page.getByRole("button",{name:"Report an athlete no-show"}).click();
      await page.getByText("Could not open the link. Try again or visit REPPD Support on the website.").waitFor();
      await page.evaluate(()=>window.fixtureMailUnavailable=false);
      await page.getByRole("button",{name:"Report an athlete no-show"}).click();
      const drafts=await page.evaluate(()=>window.fixtureDrafts);
      assert.equal(drafts.length,2);
      const draft=new URL(drafts[1]);
      assert.equal(draft.pathname,"alexlennon1500@gmail.com");
      assert.equal(draft.searchParams.get("subject"),"REPPD athlete no-show");
      assert.equal(draft.searchParams.get("body"),"Booking reference: "+uuid(55)+"\r\nScheduled time (UTC): "+cards.find(c=>c.id===uuid(55)).starts_at+"\r\n\r\nPlease review this missed call.\r\n\r\n");
      const [helpPopup]=await Promise.all([page.waitForEvent("popup"),page.getByRole("button",{name:"Get booking help on website"}).click()]);
      await helpPopup.waitForURL(origin+"/support");await helpPopup.close();
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      await page.goto(origin+"/booking/"+uuid(58));
      await page.getByRole("heading",{name:"Help with this booking"}).waitFor();
      assert.equal(await page.getByRole("button",{name:"Report an athlete no-show"}).count(),0);
      await page.goto(origin+"/booking/"+uuid(56));
      await page.getByText("Booking not available",{exact:true}).waitFor();
      assert.equal(await page.getByRole("button",{name:/Add to calendar/}).count(),0);
      assert.equal(await page.getByText("Other booking private notes",{exact:true}).count(),0);
      assert.equal(await page.getByRole("heading",{name:"Help with this booking"}).count(),0);
      console.log(`PASS ${width}px: booking support and safety links, no-show draft scope, failed mail handoff and retry; no email sent`);
      await page.goto(origin+"/booking/"+uuid(52));
      await page.getByText("£0.00 · Free session. No payment required.",{exact:true}).waitFor();
      assert.equal(await page.getByRole("button",{name:"Join private video call"}).count(),0);
      assert.equal(await page.getByRole("button",{name:"Cancel on website"}).count(),1);
      await page.getByRole("button",{name:"Back to bookings"}).click();
      // Exact scoped payment status: no fixture opens a Stripe sheet.
      await page.goto(origin+"/payment/"+uuid(91));
      await page.getByRole("button",{name:"CONTINUE TO PAYMENT",exact:true}).waitFor();
      assert.equal(await page.getByText("Eligible fixture payment",{exact:true}).count(),1);
      paymentReadMode="cancelled";
      await page.getByRole("button",{name:"CONTINUE TO PAYMENT",exact:true}).click();
      await page.getByText("This booking is no longer active.",{exact:true}).waitFor();
      assert.equal(await page.getByRole("button",{name:"CONTINUE TO PAYMENT",exact:true}).count(),0);
      paymentReadMode=undefined;
      for (const [id,title] of [[92,"Cancelled paid booking"],[93,"Cancelled free booking"]]) {
        await page.goto(origin+"/payment/"+uuid(id));
        await page.getByText("This booking is no longer active.",{exact:true}).waitFor();
        assert.equal(await page.getByText(title,{exact:true}).count(),1);
        assert.equal(await page.getByText("You’re booked in.",{exact:true}).count(),0);
      }
      for (const id of [94,95]) {
        await page.goto(origin+"/payment/"+uuid(id));
        await page.getByText("This booking cannot accept payment now.",{exact:true}).waitFor();
        assert.equal(await page.getByRole("button",{name:"CONTINUE TO PAYMENT",exact:true}).count(),0);
      }
      for (const id of [56,58]) {
        await page.goto(origin+"/payment/"+uuid(id));
        await page.getByText("Booking unavailable",{exact:true}).waitFor();
        assert.equal(await page.getByText("Other user's call",{exact:true}).count(),0);
        assert.equal(await page.getByText("Past hosted call",{exact:true}).count(),0);
      }
      paymentReadMode="wrong-id";
      await page.goto(origin+"/payment/"+uuid(91));
      await page.getByText("Booking unavailable",{exact:true}).waitFor();
      assert.equal(await page.getByText("Private wrong booking",{exact:true}).count(),0);
      paymentReadMode=undefined;
      await page.getByRole("button",{name:"REFRESH STATUS",exact:true}).click();
      await page.getByRole("button",{name:"CONTINUE TO PAYMENT",exact:true}).waitFor();
      paymentReadMode="unavailable";
      await page.getByRole("button",{name:"CHECK PAYMENT STATUS",exact:true}).click();
      await page.getByText("Booking unavailable",{exact:true}).waitFor();
      assert.equal(await page.getByText("Eligible fixture payment",{exact:true}).count(),0);
      assert.equal(await page.getByRole("button",{name:"CONTINUE TO PAYMENT",exact:true}).count(),0);
      paymentReadMode=undefined;
      await page.getByRole("button",{name:"REFRESH STATUS",exact:true}).click();
      await page.getByRole("button",{name:"CONTINUE TO PAYMENT",exact:true}).waitFor();
      assert.ok(paymentReadCount>0);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      console.log(`PASS ${width}px: exact runner payment reads, stale retry blocked, closed/expired/requested states, privacy and failed-refresh recovery`);
      await page.goto(origin+"/training-plans");
      await page.getByText("Awaiting coach response",{exact:false}).waitFor();
      if (!backendDir) {
        assert.equal(await page.getByRole("button",{name:"Cancel request",exact:true}).count(),0);
        const [requestFallback] = await Promise.all([page.waitForEvent("popup"),
          page.getByRole("button",{name:"Manage request on Reppd website"}).click()]);
        await requestFallback.waitForURL(origin+"/training-plans#training-requests");
        await requestFallback.close();
      }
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
    }
    mode="coach";
    for (const width of [320,390]) {
      if(!requestDraftOnly && !responseOnly){
      const bookingsCtx=await context(width);
      const bp=await bookingsCtx.newPage();
      bp.setDefaultTimeout(7500);
      let release;
      try {
        await bp.goto(origin+"/bookings");
        const hosted=bp.getByRole("button",{name:"BOOKED WITH YOU",exact:true});
        const byYou=bp.getByRole("button",{name:"BOOKED BY YOU",exact:true});
        const runnerCard=bp.getByText("Race planning",{exact:true});
        const coachCard=bp.getByText("Hosted booking",{exact:true});
        await runnerCard.waitFor();
        let started, finished;
        const startedRequest=new Promise(resolve=>{started=resolve;});
        const finishedRequest=new Promise(resolve=>{finished=resolve;});
        const until=new Promise(resolve=>{release=resolve;});
        heldBookings={started,finished,until};
        await hosted.click();
        await Promise.race([startedRequest, bp.waitForTimeout(6500).then(()=>{throw Error("Hosted bookings never started");})]);
        assert.equal(await runnerCard.count(),0);
        await byYou.click();
        await runnerCard.waitFor();
        release();
        await Promise.race([finishedRequest, bp.waitForTimeout(6500).then(()=>{throw Error("Hosted bookings never finished");})]);
        await bp.waitForLoadState("networkidle");
        assert.equal(await runnerCard.count(),1);
        assert.equal(await coachCard.count(),0);
        bookingError=true;
        await hosted.click();
        // PostgREST retries 503 GETs with 1s + 2s + 4s backoff.
        await bp.getByText("Bookings unavailable",{exact:true}).waitFor({timeout:15000});
        assert.equal(await runnerCard.count(),0);
        bookingError=false;
        await bp.getByRole("button",{name:"Try again",exact:true}).click();
        await coachCard.waitFor();
        assert.equal(await runnerCard.count(),0);
        assert.equal(await bp.getByText("Other user's call",{exact:true}).count(),0);
      } finally {
        release?.();
        heldBookings=undefined;
        bookingError=false;
        await bookingsCtx.close();
      }
      console.log(`PASS ${width}px: slow hosted bookings never replace runner bookings; hosted retry restores the right list`);
      }
      if(responseDir)resetResponseRows();
      failCoachLoad=true;
      if(requestDraftDir) {
        requestDraftCalls=0;requestDraftWrites=0;requestDraftMode=undefined;
        resetRequestDraftEntries();
      }
      const coach=await context(width);const cp=await coach.newPage();cp.setDefaultTimeout(9000);await cp.goto(origin+"/training-plans");
      cp.on("pageerror",e=>failures.push(e));
      coachPatches=0; notePatches=0; noteMode=undefined; coachNote="Keep easy days easy.";
      coachRows=[{...first,title:"Past checked run",coach_reply:"Nice work.",status:"completed"},{...second,title:"Unapproved private workout",status:"completed"},{...fourth,title:"Logged strides",status:"modified",runner_note:"Added one rep",actual_distance_km:0},{...fourth,id:uuid(75),title:"Unlogged session",runner_note:"",actual_distance_km:null,actual_duration_minutes:null,actual_pace:"",coach_reply:""},{...fourth,id:uuid(85),plan_id:anotherPlan.id,week_number:2,title:"Other runner intervals",status:"completed",coach_reply:""},{...fourth,id:uuid(86),plan_id:uuid(82),week_number:2,title:"Private other runner workout",status:"completed",coach_reply:""}];
      await cp.getByText("Coaching workspace unavailable",{exact:true}).waitFor();
      failCoachLoad=false;
      await cp.getByRole("button",{name:"Try again"}).click();
      await cp.getByText("Autumn training",{exact:true}).waitFor();
      await cp.getByText("Help with easy runs.",{exact:true}).waitFor();
      assert.equal(await cp.getByText("Private other request",{exact:true}).count(),0);
      assert.equal(await cp.getByText("Private other coach plan",{exact:true}).count(),0);
      const [requestPopup]=await Promise.all([cp.waitForEvent("popup"),cp.getByRole("button",{name:"Manage requests on website"}).click()]);
      await requestPopup.waitForURL(origin+"/dashboard/athlete/plans#training-requests");await requestPopup.close();
      const requestButton = title => cp.getByText(title,{exact:true}).locator("..").getByRole("button",{name:"Open accepted request on website"});
      assert.equal(await requestButton("Autumn training").count(),0);
      assert.equal(await cp.getByRole("button",{name:"Open accepted request on website"}).count(),requestDraftDir&&!combinedCoachFlow?3:2);
      for (const [title, id] of [["First accepted request",32],["Second accepted request",33]]) {
        const [popup] = await Promise.all([cp.waitForEvent("popup"),requestButton(title).click()]);
        await popup.waitForURL(origin+"/dashboard/athlete/plans?request="+uuid(id)+"#plan-builder");
        await popup.close();
      }
      const [draftPopup] = await Promise.all([cp.waitForEvent("popup"),cp.getByRole("button",{name:"Next block draft 4 weeks · Open draft on website",exact:true}).click()]);
      await draftPopup.waitForURL(origin+"/dashboard/athlete/plans?draft="+uuid(81)+"#plan-builder");
      await draftPopup.close();
      console.log(`PASS ${width}px: exact accepted request and draft website handoffs`);
      if(requestDraftDir&&!combinedCoachFlow){
        assert.equal(requestDraftCalls,0);
        const card=title=>cp.getByText(title,{exact:true}).locator("..");
        const review=title=>card(title).getByRole("button",{name:"Review request in app"});
        assert.equal(await review("Autumn training").count(),0);
        for(const title of ["First accepted request","Second accepted request"]){
          await review(title).click();
          await card(title).getByRole("button",{name:"Open linked plan on website"}).waitFor();
          assert.equal(await card(title).getByRole("button",{name:"Create private draft"}).count(),0);
          await card(title).getByRole("button",{name:"Close request review"}).click();
        }
        const third=card("Third accepted request");
        requestDraftMode="mismatch";await review("Third accepted request").click();
        await third.getByText(/Could not verify this request/).waitFor();
        const create=third.getByRole("button",{name:"Create private draft"});
        assert.equal(await create.isEnabled(),false);
        requestDraftMode=undefined;await third.getByRole("button",{name:"Check latest request"}).click();
        await create.waitFor();
        const title=third.getByRole("textbox",{name:"Request draft name"});
        const date=third.getByRole("textbox",{name:"Request draft start date"});
        assert.equal(await title.inputValue(),"Third accepted request");
        assert.equal(await cp.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
        assert.equal(await third.getByRole("textbox",{name:"Request draft duration"}).inputValue(),"6");
        await title.fill("New private fixture draft");
        await date.fill("2027-01-05");assert.equal(await create.isEnabled(),false);
        await date.fill("2027-01-04");assert.equal(await create.isEnabled(),true);
        assert.equal(requestDraftWrites,0);
        requestDraftMode="stale";await create.click();
        await third.getByText(/Your entries are still here/).waitFor();
        assert.equal(await title.inputValue(),"New private fixture draft");
        assert.equal(await create.isEnabled(),false);assert.equal(requestDraftWrites,0);
        requestDraftMode=undefined;await third.getByRole("button",{name:"Check latest request"}).click();
        await create.waitFor();await cp.waitForFunction(()=>Array.from(document.querySelectorAll('[role=button]')).some(x=>x.textContent.trim().toLowerCase()==="create private draft"&&x.getAttribute("aria-disabled")!=="true"));
        requestDraftMode="lose-create";await create.click();
        await third.getByText(/Your entries are still here/).waitFor();
        assert.equal(requestDraftWrites,1);assert.equal(await create.isEnabled(),false);
        requestDraftMode=undefined;await third.getByRole("button",{name:"Check latest request"}).click();
        await third.getByRole("button",{name:"Open linked draft in app"}).click();
        await cp.waitForURL("**/coach/draft/"+draftId);
        await cp.getByRole("textbox",{name:"Plan name"}).waitFor();
        assert.equal(await cp.getByRole("textbox",{name:"Plan name"}).inputValue(),"New private fixture draft");
        assert.equal(requestDraftWrites,1);
        resetDraftFixture();
        await cp.goto(origin+"/training-plans");
        await cp.getByText("Coaching workspace",{exact:true}).waitFor();
        console.log(`PASS ${width}px: exact accepted request prep, stale/lost response reconciliation and native draft entry through local API`);
      }else if(!combinedCoachFlow){
        assert.equal(await cp.getByRole("button",{name:"Review request in app"}).count(),0);
        assert.equal(requestDraftCalls,0);
      }
      if(responseDir){
        const card=title=>cp.getByText(title,{exact:true}).locator("..");
        const response=title=>card(title).getByRole("button",{name:"Review pending request"});
        assert.equal(await response("First accepted request").count(),0);
        assert.equal(responseCalls,0);
        const fixed=card("Autumn training");
        responseMode="mismatch";await response("Autumn training").click();
        await fixed.getByText(/Could not verify this request/).waitFor();
        assert.equal(await fixed.getByRole("button",{name:"Accept request",exact:true}).count(),0);
        responseMode=undefined;
        await fixed.getByRole("button",{name:"Check latest response status"}).click();
        await fixed.getByText("4 weeks · £450.00",{exact:true}).waitFor();
        await fixed.getByRole("button",{name:"Accept request",exact:true}).click();
        assert.equal(responseWrites,0);
        await fixed.getByRole("button",{name:"Back to response choices"}).click();
        await fixed.getByRole("button",{name:"Accept request",exact:true}).click();
        responseMode="lose";await fixed.getByRole("button",{name:"Confirm accept"}).click();
        await fixed.getByText(/Could not confirm your response/).waitFor();
        assert.equal(responseWrites,1);
        assert.equal(await fixed.getByRole("button",{name:"Confirm accept"}).count(),0);
        responseMode=undefined;await fixed.getByRole("button",{name:"Check latest response status"}).click();
        await fixed.getByRole("button",{name:"Open accepted request on website"}).waitFor();
        assert.equal(responseWrites,1);
        const [acceptedPopup]=await Promise.all([cp.waitForEvent("popup"),fixed.getByRole("button",{name:"Open accepted request on website"}).click()]);
        await acceptedPopup.waitForURL(origin+"/dashboard/athlete/plans?request="+uuid(30)+"#plan-builder");await acceptedPopup.close();
        const monthly=card("Monthly fixture");await response("Monthly fixture").click();
        await monthly.getByText("Monthly coaching · £30.00 / month",{exact:true}).waitFor();
        await monthly.getByRole("button",{name:"Decline request",exact:true}).click();
        assert.equal(responseWrites,1);
        await monthly.getByRole("button",{name:"Confirm decline"}).click();
        await monthly.getByText("Fixture Runner · Declined",{exact:true}).waitFor();
        assert.equal(responseWrites,2);
        const cancelled=card("Cancelled meanwhile");await response("Cancelled meanwhile").click();
        await cancelled.getByRole("button",{name:"Accept request",exact:true}).click();
        responseRows[2].status="cancelled";
        await cancelled.getByRole("button",{name:"Confirm accept"}).click();
        await cancelled.getByText(/Could not confirm your response/).waitFor();
        assert.equal(responseWrites,2);
        await cancelled.getByRole("button",{name:"Check latest response status"}).click();
        await cancelled.getByText("Fixture Runner · Cancelled · 6 weeks",{exact:true}).waitFor();
        assert.equal(responseWrites,2);
        assert.equal(await cp.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
        if(combinedCoachFlow){
          assert.equal(await monthly.getByRole("button",{name:"Review request in app"}).count(),0);
          assert.equal(await cancelled.getByRole("button",{name:"Review request in app"}).count(),0);
          assert.equal(requestDraftWrites,0);
          assert.equal(requestDraftCalls,0);
          await fixed.getByRole("button",{name:"Review request in app"}).click();
          const create=fixed.getByRole("button",{name:"Create private draft"});
          await create.waitFor();
          assert.equal(await fixed.getByRole("textbox",{name:"Request draft name"}).inputValue(),"Autumn training");
          assert.equal(await fixed.getByRole("textbox",{name:"Request draft duration"}).inputValue(),"4");
          await fixed.getByRole("textbox",{name:"Request draft name"}).fill("Accepted request private draft");
          await fixed.getByRole("textbox",{name:"Request draft start date"}).fill("2027-01-04");
          assert.equal(await create.isEnabled(),true);
          requestDraftMode="lose-create";await create.click();
          await fixed.getByText(/Your entries are still here/).waitFor();
          assert.equal(requestDraftWrites,1);
          assert.equal(await create.isEnabled(),false);
          requestDraftMode=undefined;
          await fixed.getByRole("button",{name:"Check latest request"}).click();
          await fixed.getByRole("button",{name:"Open linked draft in app"}).click();
          await cp.waitForURL("**/coach/draft/"+combinedDraftEntry.id);
          await cp.getByRole("textbox",{name:"Plan name"}).waitFor();
          assert.equal(await cp.getByRole("textbox",{name:"Plan name"}).inputValue(),"Accepted request private draft");
          assert.equal(requestDraftWrites,1);
          assert.equal(responseWrites,2);
          assert.equal(await cp.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
          console.log(`PASS ${width}px: accepted request to its exact private native draft; lost responses reconciled without duplicate writes or implicit creation`);
        }
        await coach.close();
        console.log(`PASS ${width}px: real API exact coach decisions, mismatch, lost response, monthly decline, cancel race and website handoff`);
        continue;
      }else{
        assert.equal(await cp.getByRole("button",{name:"Review pending request"}).count(),0);
        assert.equal(responseCalls,0);
      }
      if(requestDraftOnly){await coach.close();continue;}
      await cp.getByRole("button",{name:"View saved workouts: Next block draft",exact:true}).click();
      await cp.getByText("Draft saved intervals",{exact:true}).waitFor();
      await cp.getByText("Draft · not shared",{exact:true}).waitFor();
      assert.equal(await cp.getByText("Tuesday · PM",{exact:true}).count(),1);
      for(const text of ["Private runner check-in","Private coach reply","Other private saved workout","Wrong week saved workout"])
        assert.equal(await cp.getByText(text,{exact:true}).count(),0);
      assert.equal(await cp.getByRole("button",{name:"Previous week",exact:true}).isEnabled(),false);
      await cp.getByRole("button",{name:"Next week",exact:true}).click();
      await cp.getByText("No saved workouts in this week.",{exact:true}).waitFor();
      assert.equal(await cp.getByText("Draft saved intervals",{exact:true}).count(),0);
      previewMode="failed";
      await cp.getByRole("button",{name:"Previous week",exact:true}).click();
      await cp.getByText("Saved week unavailable",{exact:true}).waitFor();
      previewMode=undefined;
      await cp.getByRole("button",{name:"Retry saved week",exact:true}).click();
      await cp.getByText("Draft saved intervals",{exact:true}).waitFor();
      const [editPopup]=await Promise.all([cp.waitForEvent("popup"),cp.getByRole("button",{name:"Edit or share on website",exact:true}).click()]);
      await editPopup.waitForURL(origin+"/dashboard/athlete/plans?draft="+draftId+"#plan-builder");await editPopup.close();
      await cp.getByRole("button",{name:"Back from saved workouts",exact:true}).click();
      const priorReads=previewSessionReads;
      previewMode="wrong-owner";
      await cp.getByRole("button",{name:"View saved workouts: Reusable template",exact:true}).click();
      await cp.getByText("Saved week unavailable",{exact:true}).waitFor();
      assert.equal(previewSessionReads,priorReads);
      assert.equal(await cp.getByText("Private plan title",{exact:true}).count(),0);
      previewMode=undefined;
      await cp.getByRole("button",{name:"Retry saved week",exact:true}).click();
      await cp.getByText("Template saved run",{exact:true}).waitFor();
      await cp.getByText("Template · not shared",{exact:true}).waitFor();
      await cp.getByRole("button",{name:"Back from saved workouts",exact:true}).click();
      noteMode=noteEnabled?"wrong-owner":undefined;
      await cp.getByRole("button",{name:/10K build.*View check-ins/}).click();
      await cp.getByText("Logged strides",{exact:true}).waitFor();
      const noteDraft=cp.getByRole("textbox",{name:"General coach note",exact:true});
      const saveNote=cp.getByRole("button",{name:"Save coach note",exact:true});
      if (noteEnabled) {
        await cp.getByText("Could not load the latest coaching note.",{exact:true}).waitFor();
        assert.equal(await cp.getByText("Private wrong coach note").count(),0);
        noteMode="wrong-runner";
        await Promise.all([
          cp.waitForResponse(r=>new URL(r.url()).searchParams.get("select")===noteFields),
          cp.getByRole("button",{name:"Retry coach note"}).click()
        ]);
        await cp.getByText("Could not load the latest coaching note.",{exact:true}).waitFor();
        assert.equal(await cp.getByText("Private wrong runner note").count(),0);
        noteMode=undefined;
        await cp.getByRole("button",{name:"Retry coach note"}).click();
        await cp.getByText("Keep easy days easy.",{exact:true}).waitFor();
        await cp.getByRole("button",{name:"Edit coach note",exact:true}).click();
        assert.ok(await saveNote.isDisabled());
        await noteDraft.fill("Unsaved general note.");

      } else {
        assert.equal(await cp.getByRole("heading",{name:"General coach note",exact:true}).count(),0);
        assert.equal(await cp.getByRole("button",{name:"Edit coach note",exact:true}).count(),0);
      }
      await cp.getByRole("button",{name:"Reply",exact:true}).click();
      await cp.getByRole("textbox",{name:"Reply to runner"}).fill("Unsaved while reviewing the schedule.");
      await cp.getByRole("button",{name:/Past replies/}).click();
      await cp.getByText("Your reply: Nice work.",{exact:true}).waitFor();
      await cp.getByRole("button",{name:"View saved workouts",exact:true}).click();
      await cp.getByText("Shared saved session",{exact:true}).waitFor();
      await cp.getByText("Shared with runner",{exact:true}).waitFor();
      assert.equal(await cp.getByRole("textbox",{name:"Reply to runner"}).count(),0);
      assert.equal(await noteDraft.count(),0);
      assert.equal(await cp.getByText("Logged strides",{exact:true}).isVisible(),false);
      assert.equal(await cp.getByRole("button",{name:"Save reply",exact:true}).count(),0);
      await cp.getByRole("button",{name:"Next week",exact:true}).click();
      await cp.getByText("Unshared saved session",{exact:true}).waitFor();
      await cp.getByText("Not shared yet",{exact:true}).waitFor();
      assert.equal(await cp.getByText("Shared saved session",{exact:true}).count(),0);
      assert.equal(await cp.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      await cp.getByRole("button",{name:"Back from saved workouts",exact:true}).click();
      const scheduleDraft=cp.getByRole("textbox",{name:"Reply to runner"});
      await scheduleDraft.waitFor();
      assert.equal(await scheduleDraft.inputValue(),"Unsaved while reviewing the schedule.");
      await cp.getByText("Your reply: Nice work.",{exact:true}).waitFor();
      assert.equal(coachPatches,0);
      if (noteEnabled) {
        assert.equal(await noteDraft.inputValue(),"Unsaved general note.");
        assert.equal(notePatches,0);
        // A server-side edit before saving must not be overwritten.
        coachNote="Newer website note.";
        await saveNote.click();
        await cp.getByText(/Could not confirm the note was saved/).waitFor();
        assert.equal(await noteDraft.inputValue(),"Unsaved general note.");
        assert.equal(notePatches,0);
        assert.ok(await saveNote.isDisabled());
        await cp.getByRole("button",{name:"Reload latest coach note"}).click();
        await cp.getByRole("button",{name:"Keep editing note"}).click();
        assert.equal(await noteDraft.inputValue(),"Unsaved general note.");
        await cp.getByRole("button",{name:"Reload latest coach note"}).click();
        await cp.getByRole("button",{name:"Discard note and reload"}).click();
        await cp.getByText("Newer website note.",{exact:true}).waitFor();
        await cp.getByRole("button",{name:"Edit coach note",exact:true}).click();
        await noteDraft.fill("Race-safe local edit.");
        noteMode="race";
        await saveNote.click();
        await cp.getByText(/Could not confirm the note was saved/).waitFor();
        assert.equal(notePatches,1);
        assert.equal(coachNote,"Changed between read and write.");
        assert.equal(await noteDraft.inputValue(),"Race-safe local edit.");
        noteMode=undefined;
        await cp.getByRole("button",{name:"Reload latest coach note"}).click();
        await cp.getByRole("button",{name:"Discard note and reload"}).click();
        await cp.getByText("Changed between read and write.",{exact:true}).waitFor();
        await cp.getByRole("button",{name:"Edit coach note",exact:true}).click();
        await noteDraft.fill("  Recover between sessions.  ");
        await saveNote.click();
        await cp.getByText("Coach note saved.",{exact:true}).waitFor();
        assert.equal(coachNote,"Recover between sessions.");
        assert.equal(notePatches,2);
        await cp.getByRole("button",{name:"Edit coach note",exact:true}).click();
        await noteDraft.fill("");
        await saveNote.click();
        await cp.getByText("Coach note removed.",{exact:true}).waitFor();
        assert.equal(coachNote,"");
        assert.equal(notePatches,3);
        console.log(`PASS ${width}px: general coach note, exact ownership, preserved unsaved text, stale and racing edits, confirmed save and removal`);
      } else {
        assert.equal(notePatches,0);
        assert.equal(await noteDraft.count(),0);
        const [noteFallback]=await Promise.all([cp.waitForEvent("popup"),cp.getByRole("button",{name:"Manage this plan on website",exact:true}).click()]);
        await noteFallback.waitForURL(origin+"/dashboard/athlete/plans#plan-"+plan.id);
        await noteFallback.close();
        console.log(`PASS ${width}px: disabled native notes use existing website plan management, never read or update notes via new interface`);
      }
      await cp.getByRole("button",{name:"Cancel",exact:true}).click();
      await cp.getByRole("button",{name:"Back to coaching workspace",exact:true}).click();
      console.log(`PASS ${width}px: own draft/template and active saved weeks, absent approval, ownership mismatch, retry, exact draft handoff and preserved reply draft; no writes`);
      failSecondCoachPlan=true;
      await cp.getByRole("button",{name:"Open coach check-in inbox"}).click();
      await cp.getByText("Some check-ins could not be loaded",{exact:true}).waitFor({timeout:15000});
      await cp.getByText("Logged strides",{exact:true}).waitFor();
      assert.equal(await cp.getByText("Other runner intervals",{exact:true}).count(),0);
      const firstInboxCard=cp.getByText("Logged strides",{exact:true}).locator("..");
      await firstInboxCard.getByRole("button",{name:"Reply",exact:true}).click();
      await firstInboxCard.getByRole("textbox",{name:"Reply to runner"}).fill("Do not lose my draft.");
      failSecondCoachPlan=false;
      await cp.getByRole("button",{name:"Retry check-ins"}).click();
      await cp.getByText("Other runner intervals",{exact:true}).waitFor();
      await cp.getByRole("heading",{name:"Check-ins to reply to (2)"}).waitFor();
      assert.equal(await firstInboxCard.getByRole("textbox",{name:"Reply to runner"}).inputValue(),"Do not lose my draft.");
      assert.equal(await cp.getByText("Private other runner workout",{exact:true}).count(),0);
      assert.equal(await cp.getByText("Unapproved private workout",{exact:true}).count(),0);
      assert.equal(await cp.getByText("Unlogged session",{exact:true}).count(),0);
      await firstInboxCard.getByRole("button",{name:"Cancel",exact:true}).click();
      const secondInboxCard=cp.getByText("Other runner intervals",{exact:true}).locator("..");
      await secondInboxCard.getByRole("button",{name:"Reply",exact:true}).click();
      await secondInboxCard.getByRole("textbox",{name:"Reply to runner"}).fill("Great intervals.");
      await secondInboxCard.getByRole("button",{name:"Save reply"}).click();
      await secondInboxCard.getByText(/Your draft is still here/).waitFor();
      await secondInboxCard.getByRole("button",{name:"Save reply"}).click();
      await cp.getByText("Reply saved. View it in the plan’s past replies.",{exact:true}).waitFor();
      await cp.getByRole("heading",{name:"Check-ins to reply to (1)"}).waitFor();
      assert.equal(coachRows.find(row=>row.id===uuid(85)).coach_reply,"Great intervals.");
      assert.equal(coachRows.find(row=>row.id===fourth.id).coach_reply,"");
      await cp.getByRole("button",{name:"Back to coaching workspace"}).click();
      await cp.getByRole("button",{name:/Another runner block/}).click();
      await cp.getByRole("button",{name:/Past replies/}).click();
      await cp.getByText("Your reply: Great intervals.",{exact:true}).waitFor();
      await cp.getByRole("button",{name:"Back to coaching workspace"}).click();
      assert.equal(await cp.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      console.log(`PASS ${width}px: cross-plan inbox, partial retry preserves drafts, exact reply routing, no unapproved/private leakage`);
      coachPatches=0;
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
      await cp.getByRole("button",{name:"Back to coaching workspace",exact:true}).click();
      resetDraftFixture();
      await cp.getByRole("button",{name:"Edit draft in app: Next block draft",exact:true}).click();
      await cp.getByRole("heading",{name:"Edit runner draft"}).waitFor();
      const nameField=cp.getByRole("textbox",{name:"Plan name",exact:true});
      const saveDraft=cp.getByRole("button",{name:"Save private draft",exact:true});
      await nameField.waitFor();
      assert.equal(await nameField.inputValue(),"Next block draft");
      assert.ok(await saveDraft.isDisabled());
      await nameField.fill("Fixture updated block");
      await cp.getByRole("button",{name:"Back to coaching workspace",exact:true}).click();
      await cp.getByText("Discard unsaved edits?",{exact:true}).waitFor();
      await cp.getByRole("button",{name:"Keep editing",exact:true}).click();
      assert.equal(await nameField.inputValue(),"Fixture updated block");
      await cp.getByRole("textbox",{name:"Tuesday PM workout instructions"}).fill("5 x 800m");
      await cp.getByRole("button",{name:"Add Monday AM",exact:true}).click();
      await cp.getByRole("textbox",{name:"Monday AM workout title"}).fill("Easy run");
      await cp.getByRole("textbox",{name:"Monday AM workout instructions"}).fill("20 min");
      await cp.getByRole("textbox",{name:"Duration (weeks)"}).fill("2");
      const jumpField=cp.getByRole("textbox",{name:"Jump to week number",exact:true});
      const jumpButton=cp.getByRole("button",{name:"Go to week",exact:true});
      for (const bad of ["0","5","xx","1"]) {
        await jumpField.fill(bad);
        assert.ok(await jumpButton.isDisabled());
      }
      await jumpField.fill("4");
      await jumpButton.click();
      await cp.getByRole("heading",{name:"Week 4 of 4"}).waitFor();
      assert.equal(await cp.getByRole("textbox",{name:"Monday AM workout title"}).inputValue(),"Last week long run");
      assert.ok(await cp.getByRole("button",{name:"Add Tuesday AM",exact:true}).isDisabled());
      assert.equal(draftWrites,0);
      await jumpField.fill("1");
      await jumpButton.click();
      await cp.getByRole("heading",{name:"Week 1 of 4"}).waitFor();
      assert.equal(await cp.getByRole("textbox",{name:"Tuesday PM workout instructions"}).inputValue(),"5 x 800m");
      assert.equal(await jumpField.inputValue(),"");
      await saveDraft.click();
      await cp.getByText(/Check the workouts, including any beyond/).waitFor();
      assert.equal(draftWrites,0);
      await cp.getByRole("textbox",{name:"Duration (weeks)"}).fill("52");
      await jumpField.fill("53");
      assert.ok(await jumpButton.isDisabled());
      await jumpField.fill("52");
      await jumpButton.click();
      await cp.getByRole("heading",{name:"Week 52 of 52"}).waitFor();
      assert.ok(await cp.getByRole("button",{name:"Next week",exact:true}).isDisabled());
      assert.equal(draftWrites,0);
      await jumpField.fill("1");
      await jumpButton.click();
      await cp.getByRole("heading",{name:"Week 1 of 52"}).waitFor();
      await cp.getByRole("textbox",{name:"Duration (weeks)"}).fill("4");
      await cp.getByRole("button",{name:"Next week",exact:true}).click();
      await cp.getByRole("button",{name:"Previous week",exact:true}).click();
      assert.equal(await cp.getByRole("textbox",{name:"Tuesday PM workout instructions"}).inputValue(),"5 x 800m");
      // Another device changed the draft's revision after it was opened.
      draftData.draft_revision++;
      await saveDraft.click();
      await cp.getByText(/This draft changed or approval started/).waitFor();
      assert.equal(await nameField.inputValue(),"Fixture updated block");
      assert.ok(await saveDraft.isDisabled());
      assert.equal(draftWrites,1);
      assert.equal(draftRows.length,2);
      await cp.getByRole("button",{name:"Reload latest saved draft",exact:true}).click();
      await cp.getByRole("button",{name:"Keep editing",exact:true}).click();
      assert.equal(await nameField.inputValue(),"Fixture updated block");
      await cp.getByRole("button",{name:"Reload latest saved draft",exact:true}).click();
      await cp.getByRole("button",{name:"Discard changes and reload",exact:true}).click();
      await cp.waitForFunction(() => document.querySelector('input[aria-label="Plan name"]')?.value === "Next block draft");
      assert.equal(await nameField.inputValue(),"Next block draft");
      const copyTarget=cp.getByRole("textbox",{name:"Copy to week number"});
      const copyButton=cp.getByRole("button",{name:"Copy to empty week",exact:true});
      await copyTarget.fill("4");
      assert.ok(await copyButton.isDisabled());
      await copyTarget.fill("1");
      assert.ok(await copyButton.isDisabled());
      await copyTarget.fill("5");
      assert.ok(await copyButton.isDisabled());
      await cp.getByRole("textbox",{name:"Tuesday PM workout instructions"}).fill("5 x 800m");
      await copyTarget.fill("2");
      await copyButton.click();
      await cp.getByText(/Copied week 1 to week 2/).waitFor();
      await cp.getByRole("heading",{name:"Week 2 of 4"}).waitFor();
      assert.equal(draftWrites,1);
      assert.equal(draftRows.length,2);
      assert.equal(await cp.getByRole("textbox",{name:"Tuesday PM workout instructions"}).inputValue(),"5 x 800m");
      await copyTarget.fill("1");
      assert.ok(await copyButton.isDisabled());
      await cp.getByRole("button",{name:"Previous week",exact:true}).click();
      await nameField.fill("Fixture confirmed draft");
      await cp.getByRole("textbox",{name:"Tuesday PM workout instructions"}).fill("6 x 800m");
      await saveDraft.click();
      await cp.getByText("Draft saved",{exact:true}).waitFor();
      assert.equal(draftWrites,2);
      assert.equal(draftData.title,"Fixture confirmed draft");
      assert.equal(draftRows.length,3);
      assert.equal(draftRows.find(row=>row.week_number===2).details,"5 x 800m");
      assert.equal(draftRows.find(row=>row.week_number===4).title,"Last week long run");
      assert.equal(draftRows.find(row=>row.week_number===1).details,"6 x 800m");
      assert.equal(await cp.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      await cp.getByRole("button",{name:"Return to coaching workspace",exact:true}).click();
      resetDraftFixture();
      await cp.getByRole("button",{name:"Edit draft in app: Next block draft",exact:true}).click();
      await nameField.waitFor();
      await nameField.fill("Keep my unsaved name");
      const dateField=cp.getByRole("textbox",{name:"Start date",exact:true});
      const supportField=cp.getByRole("textbox",{name:"Support days",exact:true});
      await dateField.fill("2027-01-11");
      await supportField.fill("21");
      const chooseTemplate=cp.getByRole("button",{name:"Choose reusable template",exact:true});
      const reviewTemplate=cp.getByRole("button",{name:"Review template: Reusable template (2 weeks)",exact:true});
      const cancelImport=cp.getByRole("button",{name:"Cancel template import",exact:true});
      const replaceTemplate=cp.getByRole("button",{name:"Replace draft from template",exact:true});
      templateMode="wrong-list";
      await chooseTemplate.click();
      await cp.getByText(/Could not load reusable templates/).waitFor();
      assert.equal(await reviewTemplate.count(),0);
      assert.equal(await cp.getByText("Other private template").count(),0);
      await cancelImport.click();
      for (const invalid of ["wrong-owner","runner-plan","truncated","wrong-row"]) {
        templateMode=invalid;
        const reads=templateSessionReads;
        await chooseTemplate.click();
        await reviewTemplate.click();
        await cp.getByText(/Could not load every workout for this template/).waitFor();
        assert.equal(await nameField.inputValue(),"Keep my unsaved name");
        assert.equal(await replaceTemplate.count(),0);
        assert.equal(draftWrites,0);
        if(["wrong-owner","runner-plan"].includes(invalid)) assert.equal(templateSessionReads,reads);
        await cancelImport.click();
      }
      templateMode=undefined;
      await chooseTemplate.click();
      await reviewTemplate.click();
      await cp.getByText("Replace this draft’s workouts?",{exact:true}).waitFor();
      assert.equal(await nameField.inputValue(),"Keep my unsaved name");
      assert.ok(await saveDraft.isDisabled());
      assert.equal(draftWrites,0);
      await cancelImport.click();
      assert.equal(await nameField.inputValue(),"Keep my unsaved name");
      assert.equal(await cp.getByRole("textbox",{name:"Tuesday PM workout instructions"}).inputValue(),"4 x 800m");
      await chooseTemplate.click();
      await reviewTemplate.click();
      await replaceTemplate.click();
      assert.equal(await nameField.inputValue(),"Reusable template (copy)");
      assert.equal(await cp.getByRole("textbox",{name:"Duration (weeks)"}).inputValue(),"2");
      assert.equal(await dateField.inputValue(),"2027-01-11");
      assert.equal(await supportField.inputValue(),"21");
      assert.equal(await cp.getByRole("textbox",{name:"Monday AM workout instructions"}).inputValue(),"15 min");
      assert.equal(await cp.getByText("Never copy this note").count(),0);
      assert.equal(draftWrites,0);
      assert.equal(draftRows.length,2);
      await saveDraft.click();
      await cp.getByText("Draft saved",{exact:true}).waitFor();
      assert.equal(draftWrites,1);
      assert.equal(draftData.runner_id,athleteId);
      assert.equal(draftData.starts_on,"2027-01-11");
      assert.equal(draftData.support_days,21);
      assert.equal(draftData.title,"Reusable template (copy)");
      assert.equal(draftData.duration_weeks,2);
      assert.deepEqual(draftRows.map(({week_number,title,details})=>({week_number,title,details})),templateRows.map(({week_number,title,details})=>({week_number,title,details})));
      assert.equal(await cp.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      await cp.getByRole("button",{name:"Return to coaching workspace",exact:true}).click();
      console.log(`PASS ${width}px: reusable template import verifies owner and complete workout list, preserves edits on cancellation/failure, only explicit save replaces draft`);
      for(const invalid of ["wrong-owner","locked","shared","truncated","wrong-row","duplicate","changed-read"]) {
        resetDraftFixture(); draftMode=invalid;
        await cp.getByRole("button",{name:"Edit draft in app: Next block draft",exact:true}).click();
        await cp.getByText("Draft unavailable",{exact:true}).waitFor();
        assert.equal(await nameField.count(),0);
        assert.equal(draftWrites,0);
        if(["wrong-owner","locked","shared"].includes(invalid)) assert.equal(draftSessionReads,0);
        await cp.getByRole("button",{name:"Back to coaching workspace",exact:true}).click();
      }
      resetDraftFixture();
      await cp.getByRole("button",{name:"Edit draft in app: Next block draft",exact:true}).click();
      await nameField.waitFor();
      await nameField.fill("Unconfirmed draft");
      draftMode="uncertain";
      await saveDraft.click();
      await cp.getByText(/Could not confirm the save/).waitFor();
      assert.equal(await nameField.inputValue(),"Unconfirmed draft");
      assert.ok(await saveDraft.isDisabled());
      assert.equal(draftWrites,1);
      assert.equal(draftData.title,"Next block draft");
      resetDraftFixture();
      await coach.close();
      console.log(`PASS ${width}px: native draft validation, revision conflict, explicit recovery, successful exact save preserving later workouts, and unsafe snapshots rejected before editing`);
      console.log(`PASS ${width}px: native coach workspace, recovery, approved check-ins, reply create/edit/remove/retry and concurrent edit protection`);
    }
    if(requestDraftOnly||responseOnly){assert.deepEqual(failures,[]);return;}
    const guest=await context(390,false);const gp=await guest.newPage();await gp.goto(origin+"/calls");
    await gp.getByText("Sign in to view your calls",{exact:true}).waitFor();
    await gp.getByRole("tab",{name:/Training Plans/}).click();
    await gp.getByText("Sign in to view your plans",{exact:true}).waitFor();
    assert.equal(await gp.getByRole("button",{name:"Download week (.txt)",exact:true}).count(),0);
    await gp.goto(origin+"/booking/"+uuid(51));
    await gp.getByText("Sign in to view this booking",{exact:true}).waitFor();
    assert.equal(await gp.getByRole("heading",{name:"Help with this booking"}).count(),0);
    assert.equal(await gp.getByRole("button",{name:"Report an athlete no-show"}).count(),0);
    await gp.goto(origin+"/coach/draft/"+draftId);
    await gp.getByText("Draft unavailable",{exact:true}).waitFor();
    assert.equal(await gp.getByRole("textbox",{name:"Plan name"}).count(),0);
    await guest.close();
    mode="runner";
    const extras=await context(390);const xp=await extras.newPage();xp.setDefaultTimeout(9000);
    await xp.goto(origin+"/coach/draft/"+draftId);
    await xp.getByText("Draft unavailable",{exact:true}).waitFor();
    assert.equal(await xp.getByRole("textbox",{name:"Plan name"}).count(),0);
    assert.equal(draftSessionReads,0);
    assert.equal(draftWrites,0);
    await xp.goto(origin+"/athletes/"+athleteId);
    await xp.getByRole("button",{name:/Marathon coaching/}).click();
    await xp.getByRole("heading",{name:"Marathon coaching"}).waitFor();
    await xp.getByRole("button",{name:"Sample week",exact:true}).click();
    await xp.getByText(/Sunday: long run/).waitFor();
    if (backendDir) {
      for (const width of [320,390]) {
        offerPrice = 5000; trainingRow = null; trainingCalls = 0; unavailable = false; lostRequest = true;
        const requestCtx = await context(width);
        const page = await requestCtx.newPage(); page.setDefaultTimeout(10000);
        page.on("pageerror", e=>failures.push(e));
        const text = page.getByRole("textbox",{name:"Message to your coach"});
        const send = page.getByRole("button",{name:"Send training request"});
        const offerUrl = origin + "/athletes/training/" + athleteId + "?offer=" + offerKey;
        const openOffer = async () => {
          await page.goto(origin + "/athletes/" + athleteId);
          await page.getByRole("button",{name:/Marathon coaching/}).click();
          await page.waitForURL(offerUrl);
        };
        await openOffer();
        await text.fill("8-week build");
        await send.click();
        await page.getByText(/couldn’t confirm your request/).waitFor();
        assert.equal(await text.inputValue(),"8-week build");
        assert.equal(trainingCalls,1);
        assert.equal(trainingRow,null);
        offerPrice = 5500;
        await send.click();
        await page.getByText(/This offer changed/).waitFor();
        assert.equal(await send.isDisabled(),true);
        assert.equal(trainingRow,null);
        await page.getByRole("button",{name:"Reload offer"}).click();
        await page.getByText("£55 · 8 weeks",{exact:true}).waitFor();
        assert.equal(await text.inputValue(),"8-week build");
        await send.click();
        await page.getByText(/Request sent/).waitFor();
        assert.equal(trainingRow.status,"pending");
        await page.getByRole("button",{name:"View request"}).click();
        const cancel = page.getByRole("button",{name:"Cancel request",exact:true});
        const confirm = page.getByRole("button",{name:"Confirm cancellation",exact:true});
        await cancel.click();
        await page.getByRole("button",{name:"Keep request",exact:true}).click();
        assert.equal(trainingCalls,3);
        await cancel.click();
        trainingRow.status = "accepted";
        await confirm.click();
        await page.getByText(/may already have a response/).waitFor();
        await page.getByRole("button",{name:"Refresh training requests",exact:true}).click();
        await page.getByText(/Accepted/).filter({visible:true}).waitFor().catch(async e=>{ console.error(await page.locator("body").innerText()); throw e; });
        assert.equal(await cancel.count(),0);
        trainingRow.status = "pending";
        await page.reload();
        await cancel.click();
        await confirm.click();
        await page.getByText(/Cancelled/).filter({visible:true}).waitFor();
        assert.equal(trainingRow.status,"cancelled");
        assert.equal(await cancel.count(),0);
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
        await openOffer();
        await text.fill("Private unsent message");
        unavailable = true;
        await send.click();
        await page.getByText("Private unsent message",{exact:true}).waitFor();
        assert.equal(trainingRow.status,"cancelled");
        const [fallback] = await Promise.all([page.waitForEvent("popup"),page.getByRole("button",{name:"Request on Reppd website"}).click()]);
        await fallback.waitForURL(origin + "/fixture-athlete/training?offer=" + offerKey);
        assert.equal(new URL(fallback.url()).searchParams.has("note"),false);
        await fallback.close();
        assert.equal(trainingCalls,6);
        await requestCtx.close();
      }
      trainingRow = null; offerPrice = 5000;
      unavailable = true;
      await xp.getByRole("button",{name:"Send training request"}).click();
      console.log("PASS 320/390px: in-app requests against local backend; retry, offer change, cancel confirmation, conflict, and exact fallback");
    }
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
  } finally { await browser.close(); backend?.kill(); app.close(); }
})().catch(err=>{backend?.kill();console.error(err,failures);process.exit(1);});
