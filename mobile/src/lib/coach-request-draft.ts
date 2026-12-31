import { supabase } from '@/lib/supabase';
import { validateDraftEdits } from '@/lib/coach-draft';
import { bookingIdPattern as uuid } from '@/lib/bookings';

export const nativeRequestDraft = process.env.EXPO_PUBLIC_REPPD_NATIVE_REQUEST_DRAFT === 'true';
const site = process.env.EXPO_PUBLIC_REPPD_SITE_URL;
export type AcceptedRequest = { id: string; runnerId: string; offerName: string; requestedWeeks: number | null };
export type LinkedPlan = { id: string; status: 'draft' | 'active' | 'completed'; approvalStarted: boolean };
export type RequestDraftResult = { request: AcceptedRequest; plan: LinkedPlan | null };
export type DraftBasics = { title: string; weeks: number; startsOn: string; supportDays: number };
const unavailable = 'Could not verify this request. Check the latest request before continuing.';
const unconfirmed = 'Could not confirm the draft. Your entries are still here. Check the latest request before trying again.';

export function validRequest(r: AcceptedRequest, coachId: string) {
  return typeof coachId === 'string' && uuid.test(coachId) && typeof r.id === 'string' && uuid.test(r.id) && typeof r.runnerId === 'string' && uuid.test(r.runnerId) && r.runnerId !== coachId &&
    typeof r.offerName === 'string' && !!r.offerName.trim() && r.offerName.length <= 80 &&
    (r.requestedWeeks === null || Number.isInteger(r.requestedWeeks) && r.requestedWeeks >= 1 && r.requestedWeeks <= 52);
}
export function sameRequest(a: AcceptedRequest, b: AcceptedRequest) {
  return a.id === b.id && a.runnerId === b.runnerId && a.offerName === b.offerName && a.requestedWeeks === b.requestedWeeks;
}
export function nextMonday(now = new Date()) {
  const d = new Date(now);
  d.setDate(d.getDate() + ((8 - d.getDay()) % 7 || 7));
  return [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-');
}
export function validBasics(b: DraftBasics) {
  return validateDraftEdits({title:b.title,duration_weeks:b.weeks,starts_on:b.startsOn,support_days:b.supportDays,workouts:[]});
}
function endpoint() {
  // Unreleased endpoint: no implicit live host, credentials, path, redirect or production fallback.
  if (!site) throw Error(unavailable);
  const u = new URL(site);
  if (![u.origin, u.origin+'/'].includes(site) || !(
    (u.protocol === 'https:' && !['reppd.xyz','www.reppd.xyz'].includes(u.hostname)) ||
    (u.protocol === 'http:' && ['127.0.0.1','localhost'].includes(u.hostname))
  )) throw Error(unavailable);
  return new URL('/api/mobile/coach/request-draft',u).toString();
}
async function currentToken(coachId: string) {
  const {data:{session},error} = await supabase.auth.getSession();
  if (error || session?.user.id !== coachId || !session.access_token) throw Error(unavailable);
  return session.access_token;
}
export async function requestDraft(coachId: string, expected: AcceptedRequest, signal: AbortSignal, basics?: DraftBasics): Promise<RequestDraftResult> {
  if (!nativeRequestDraft || !validRequest(expected,coachId) || signal.aborted || basics && validBasics(basics)) throw Error(unavailable);
  const url = endpoint();
  const ctrl = new AbortController();
  const cancel = () => ctrl.abort();
  signal.addEventListener('abort',cancel,{once:true});
  const timer = setTimeout(cancel,12000);
  try {
    const token = await currentToken(coachId);
    if (signal.aborted || ctrl.signal.aborted) throw Error(unavailable);
    const body = basics ? {action:'create',requestId:expected.id,runnerId:expected.runnerId,
      offerName:expected.offerName,requestedWeeks:expected.requestedWeeks,title:basics.title.trim(),
      weeks:basics.weeks,startsOn:basics.startsOn,supportDays:basics.supportDays} :
      {action:'inspect',requestId:expected.id};
    const res = await fetch(url,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
      body:JSON.stringify(body),credentials:'omit',redirect:'error',cache:'no-store',signal:ctrl.signal});
    const value = await res.json().catch(() => null);
    if (!res.ok || !value?.request || !sameRequest(expected,value.request) || !validRequest(value.request,coachId)) throw Error(unavailable);
    const p = value.plan;
    if (p !== null && (!p || typeof p.id !== 'string' || !uuid.test(p.id) ||
      !['draft','active','completed'].includes(p.status) || typeof p.approvalStarted !== 'boolean')) throw Error(unavailable);
    if (basics && p === null) throw Error(unconfirmed);
    if (ctrl.signal.aborted || signal.aborted || await currentToken(coachId) !== token || ctrl.signal.aborted || signal.aborted) throw Error(unavailable);
    return {request:expected,plan:p === null ? null : {id:p.id,status:p.status,approvalStarted:p.approvalStarted}};
  } catch {
    throw Error(basics ? unconfirmed : unavailable);
  } finally {
    clearTimeout(timer); signal.removeEventListener('abort',cancel);
  }
}
