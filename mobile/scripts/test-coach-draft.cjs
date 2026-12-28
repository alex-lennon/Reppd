const assert = require('node:assert/strict');
const { test } = require('node:test');
const { copyDraftWeek, templateCopyTitle, validateDraftEdits } = require('../src/lib/coach-draft.ts');

const base={title:'10K build',duration_weeks:4,starts_on:'2027-01-04',support_days:14,workouts:[
  {week_number:1,day_of_week:0,time_of_day:'AM',title:'Easy',details:'20 min'},
  {week_number:4,day_of_week:6,time_of_day:'PM',title:'Long run',details:'45 min'},
]};
test('valid plan metadata, slot boundaries and empty drafts',()=>{
  assert.equal(validateDraftEdits(base),null);
  assert.equal(validateDraftEdits({...base,workouts:[],support_days:0}),null);
  const all=Array.from({length:728},(_,i)=>({week_number:Math.floor(i/14)+1,day_of_week:Math.floor(i%14/2),time_of_day:i%2?'PM':'AM',title:'Run',details:''}));
  assert.equal(validateDraftEdits({...base,duration_weeks:52,workouts:all,support_days:365}),null);
});
test('reject invalid dates, titles, duration and support period',()=>{
  for(const starts_on of ['2027-01-05','2027-02-30','2027-1-4','2027-13-01',''])assert.ok(validateDraftEdits({...base,starts_on}));
  for(const title of ['', ' ', 'a'.repeat(121)])assert.ok(validateDraftEdits({...base,title}));
  for(const duration_weeks of [0,53,1.5,NaN,2])assert.ok(validateDraftEdits({...base,duration_weeks}));
  for(const support_days of [-1,366,1.1,NaN])assert.ok(validateDraftEdits({...base,support_days}));
});
test('reject duplicate/malformed slots and nonblank workout requirements',()=>{
  const w=base.workouts[0];
  for(const bad of [{...w,week_number:0},{...w,day_of_week:7},{...w,time_of_day:'noon'},{...w,title:' '},{...w,title:'a'.repeat(121)},{...w,details:'a'.repeat(2001)},null])
    assert.ok(validateDraftEdits({...base,workouts:[bad]}));
  assert.ok(validateDraftEdits({...base,workouts:[w,{...w,title:'Another'}]}));
});

test('copy an entire local week without overwriting or changing the source',()=>{
  const source=[...base.workouts,{week_number:1,day_of_week:3,time_of_day:'PM',title:'Tempo',details:'30 min'}];
  const before=JSON.stringify(source);
  const copied=copyDraftWeek(source,4,1,2);
  assert.deepEqual(copied.slice(0,source.length),source);
  assert.deepEqual(copied.slice(source.length),source.filter(w=>w.week_number===1).map(w=>({...w,week_number:2})));
  assert.notEqual(copied.at(-1),source.at(-1));
  assert.equal(JSON.stringify(source),before);
  assert.equal(validateDraftEdits({...base,workouts:copied}),null);
  assert.equal(copyDraftWeek(copied,4,1,2),null);
});
test('copy refuses occupied, same, empty, invalid or out-of-duration weeks',()=>{
  for(const [duration,source,target] of [[4,1,4],[4,1,1],[4,2,3],[4,1,5],[2,4,1],[4,1,0],[4,1,2.5],[NaN,1,2],[53,1,2]])
    assert.equal(copyDraftWeek(base.workouts,duration,source,target),null);
  assert.equal(copyDraftWeek([{...base.workouts[0],title:''}],4,1,2),null);
  assert.equal(copyDraftWeek([base.workouts[0],base.workouts[0]],4,1,2),null);
});

test('template copy names stay within the stored length limit',()=>{
  assert.equal(templateCopyTitle('  Reusable template  '),'Reusable template (copy)');
  assert.equal(templateCopyTitle('x'.repeat(120)).length,120);
});
