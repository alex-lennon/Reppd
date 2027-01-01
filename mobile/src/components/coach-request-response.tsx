import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ActionButton } from '@/components/common';
import { respondToCoachRequest, type ReviewRequest, type RequestStatus, type RequestDecision } from '@/lib/coach-request-response';
import { colors, spacing } from '@/theme';

export function CoachRequestResponse({coachId,request,onStatus}:{coachId:string;request:ReviewRequest;onStatus:(status:RequestStatus)=>void}) {
  const [expanded,setExpanded]=useState(false);
  const [busy,setBusy]=useState(false);
  const [checked,setChecked]=useState(false);
  const [choice,setChoice]=useState<RequestDecision>();
  const [error,setError]=useState('');
  const pending=useRef<AbortController|null>(null);
  useEffect(()=>()=>{pending.current?.abort();pending.current=null;},[]);
  async function run(decision?:RequestDecision) {
    if(pending.current || decision && (!checked || choice!==decision))return;
    const ctrl=new AbortController();pending.current=ctrl;
    setExpanded(true);setBusy(true);setChecked(false);setChoice(undefined);setError('');
    try {
      const status=await respondToCoachRequest(coachId,request,ctrl.signal,decision);
      if(ctrl.signal.aborted)return;
      if(status==='pending')setChecked(true);
      else onStatus(status); // No optimistic status changes; only a verified fresh response.
    }catch(e){if(!ctrl.signal.aborted)setError(e instanceof Error?e.message:'Could not verify this request.');}
    finally{if(pending.current===ctrl){pending.current=null;setBusy(false);}}
  }
  return <View style={styles.stack}>
    {!expanded ? <ActionButton title="Review pending request" secondary onPress={()=>void run()} /> : <>
      {error?<Text accessibilityRole="alert" style={styles.copy}>{error}</Text>:null}
      {checked ? <>
        <Text style={styles.copy}>{request.requestedWeeks===null?'Monthly coaching':request.requestedWeeks+' weeks'} · £{(request.pricePence/100).toFixed(2)}{request.requestedWeeks===null?' / month':''}</Text>
        <Text style={styles.copy}>Respond to this request only. No plan is shared and no payment is taken.</Text>
        {choice ? <>
          <Text accessibilityRole="header" style={styles.copy}>{choice==='accepted'?'Accept this request?':'Decline this request?'}</Text>
          <ActionButton title={choice==='accepted'?'Confirm accept':'Confirm decline'} onPress={()=>void run(choice)} />
          <ActionButton title="Back to response choices" secondary onPress={()=>setChoice(undefined)} />
        </> : <>
          <ActionButton title="Accept request" onPress={()=>setChoice('accepted')} />
          <ActionButton title="Decline request" secondary onPress={()=>setChoice('declined')} />
        </>}
      </> : <ActionButton title="Check latest response status" secondary busy={busy} onPress={()=>void run()} />}
      <ActionButton title="Close response review" secondary disabled={busy} onPress={()=>{setExpanded(false);setChecked(false);setChoice(undefined);setError('');}}/>
    </>}
  </View>;
}
const styles=StyleSheet.create({stack:{gap:spacing.sm},copy:{color:colors.muted,fontSize:15,lineHeight:22}});
