import { supabase } from '@/lib/supabase';
import { validRequest, sameRequest, type AcceptedRequest } from '@/lib/coach-request-draft';

export const nativeCoachRequestResponse = process.env.EXPO_PUBLIC_REPPD_NATIVE_COACH_REQUEST_RESPONSE === 'true';
const site = process.env.EXPO_PUBLIC_REPPD_SITE_URL;
export type RequestStatus = 'pending'|'accepted'|'declined'|'cancelled';
export type ReviewRequest = AcceptedRequest & {pricePence:number};
export type RequestDecision = 'accepted'|'declined';
const unavailable = 'Could not verify this request. Check the latest request before responding or reopen the workspace.';
const uncertain = 'Could not confirm your response. Check the latest request before trying again.';
export function validReview(request: ReviewRequest, coachId:string) {
  return validRequest(request,coachId) && Number.isInteger(request.pricePence) && request.pricePence>=1 && request.pricePence<=999999;
}
function endpoint() {
  if (!site) throw Error(unavailable);
  const u=new URL(site);
  if (![u.origin,u.origin+'/'].includes(site) || !(
    (u.protocol==='https:' && !['reppd.xyz','www.reppd.xyz'].includes(u.hostname)) ||
    (u.protocol==='http:' && ['127.0.0.1','localhost'].includes(u.hostname))
  )) throw Error(unavailable);
  return new URL('/api/mobile/coach/request-response',u).toString();
}
async function tokenFor(coachId:string) {
  const {data:{session},error}=await supabase.auth.getSession();
  if(error || session?.user.id!==coachId || !session.access_token) throw Error(unavailable);
  return session.access_token;
}
export async function respondToCoachRequest(coachId:string, expected:ReviewRequest, signal:AbortSignal, decision?:RequestDecision):Promise<RequestStatus> {
  if(!nativeCoachRequestResponse || !validReview(expected,coachId) || signal.aborted ||
    decision!==undefined && !['accepted','declined'].includes(decision))throw Error(unavailable);
  const url=endpoint();
  const ctrl=new AbortController(), cancel=()=>ctrl.abort();
  signal.addEventListener('abort',cancel,{once:true});
  const timer=setTimeout(cancel,12000);
  try {
    const token=await tokenFor(coachId);
    if(signal.aborted || ctrl.signal.aborted)throw Error(unavailable);
    const body=decision ? {action:'decide',requestId:expected.id,runnerId:expected.runnerId,
      offerName:expected.offerName,requestedWeeks:expected.requestedWeeks,pricePence:expected.pricePence,decision} :
      {action:'inspect',requestId:expected.id};
    const res=await fetch(url,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
      body:JSON.stringify(body),credentials:'omit',redirect:'error',cache:'no-store',signal:ctrl.signal});
    const value=(await res.json().catch(()=>null))?.request;
    if(!res.ok || !value || !validReview(value,coachId) || !sameRequest(expected,value) ||
      value.pricePence!==expected.pricePence || !['pending','accepted','declined','cancelled'].includes(value.status) ||
      decision && value.status!==decision)throw Error(unavailable);
    if(signal.aborted || ctrl.signal.aborted || await tokenFor(coachId)!==token || signal.aborted || ctrl.signal.aborted)
      throw Error(unavailable);
    return value.status;
  }catch{throw Error(decision?uncertain:unavailable);}
  finally{clearTimeout(timer);signal.removeEventListener('abort',cancel);}
}
