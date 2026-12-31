import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { ActionButton } from '@/components/common';
import { nextMonday, requestDraft, validBasics, type AcceptedRequest, type LinkedPlan } from '@/lib/coach-request-draft';
import { colors, spacing } from '@/theme';

export function CoachRequestDraft({coachId,request,openDraft,openWebsite}:{
  coachId:string; request:AcceptedRequest; openDraft:(id:string)=>void; openWebsite:()=>void;
}) {
  const [expanded,setExpanded]=useState(false);
  const [busy,setBusy]=useState(false);
  const [checked,setChecked]=useState(false);
  const [linked,setLinked]=useState<LinkedPlan|null>(null);
  const [error,setError]=useState('');
  const [title,setTitle]=useState(request.offerName);
  const [weeks,setWeeks]=useState(request.requestedWeeks === null ? '' : String(request.requestedWeeks));
  const [startsOn,setStartsOn]=useState(nextMonday);
  const [support,setSupport]=useState('28');
  const pending=useRef<AbortController|null>(null);
  useEffect(()=>()=>{pending.current?.abort();pending.current=null;},[]);
  const basics={title,weeks:/^\d+$/.test(weeks)?Number(weeks):NaN,startsOn,supportDays:/^\d+$/.test(support)?Number(support):NaN};
  const invalid=validBasics(basics);
  async function run(save=false) {
    if(pending.current || save && (!checked || linked || invalid))return;
    const ctrl=new AbortController();pending.current=ctrl;
    setExpanded(true);setBusy(true);setChecked(false);setError('');
    try{
      const result=await requestDraft(coachId,request,ctrl.signal,save?basics:undefined);
      if(ctrl.signal.aborted)return;
      setLinked(result.plan);setChecked(true);
    }catch(e){
      if(!ctrl.signal.aborted)setError(e instanceof Error?e.message:'Could not verify this request.');
    }finally{
      if(pending.current===ctrl){pending.current=null;setBusy(false);}
    }
  }
  const editable=!busy && checked;
  return <View style={styles.stack}>
    {!expanded ? <ActionButton title="Review request in app" secondary onPress={()=>void run()} /> : <>
      {error?<Text accessibilityRole="alert" style={styles.copy}>{error}</Text>:null}
      {linked && checked ? <>
        <Text accessibilityLiveRegion="polite" style={styles.copy}>This request already has a linked {linked.status==='draft'?'draft':'plan'}. Opening it won't overwrite anything.</Text>
        {linked.status==='draft' && !linked.approvalStarted ? <ActionButton title="Open linked draft in app" onPress={()=>openDraft(linked.id)} />:
          <ActionButton title="Open linked plan on website" onPress={openWebsite} />}
      </> : <>
        {checked || error ? <>
          <Text style={styles.copy}>Create an empty, private draft for this accepted request. No workouts, approvals, emails or charges are sent.</Text>
          <Text style={styles.copy}>Plan name</Text>
          <TextInput accessibilityLabel="Request draft name" style={styles.input} value={title} onChangeText={setTitle} maxLength={120} editable={editable}/>
          <Text style={styles.copy}>Duration (weeks)</Text>
          <TextInput accessibilityLabel="Request draft duration" style={styles.input} value={weeks} onChangeText={setWeeks} keyboardType="number-pad" maxLength={2} editable={editable}/>
          <Text style={styles.copy}>Monday start date (YYYY-MM-DD)</Text>
          <TextInput accessibilityLabel="Request draft start date" style={styles.input} value={startsOn} onChangeText={setStartsOn} maxLength={10} editable={editable}/>
          <Text style={styles.copy}>Support days</Text>
          <TextInput accessibilityLabel="Request draft support days" style={styles.input} value={support} onChangeText={setSupport} keyboardType="number-pad" maxLength={3} editable={editable}/>
          {checked && invalid?<Text style={styles.copy}>{invalid}</Text>:null}
          <ActionButton title="Create private draft" disabled={!checked || Boolean(invalid)} busy={busy} onPress={()=>void run(true)} />
        </>:null}
        {!checked && <ActionButton title="Check latest request" secondary busy={busy} onPress={()=>void run()} />}
      </>}
      <ActionButton title="Close request review" secondary disabled={busy} onPress={()=>{setExpanded(false);setChecked(false);setLinked(null);setError('');}}/>
    </>}
  </View>;
}
const styles=StyleSheet.create({
  stack:{gap:spacing.sm},
  copy:{color:colors.muted,fontSize:15,lineHeight:22},
  input:{color:colors.ink,borderWidth:1,borderColor:colors.line,borderRadius:8,fontSize:16,padding:spacing.sm,minHeight:46}
});
