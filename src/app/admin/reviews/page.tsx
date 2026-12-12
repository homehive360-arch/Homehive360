'use client';
import {useEffect,useState,useRef} from 'react';
import {createBrowserSupabase} from '@/lib/supabase/browser';
import styles from './review.module.css';

type Row={user_id:string;name:string;category:string;territory:string;phone:string;website:string;
 review:'pending'|'approved'|'declined';submitted_at:string;paid:boolean;access_granted:boolean;note:string|null;decided_at:string|null};
const date=(v:string)=>new Date(v).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'});
const db=()=>createBrowserSupabase();

export default function Reviews(){
 const [rows,setRows]=useState<Row[]>([]),[filter,setFilter]=useState('pending'),[query,setQuery]=useState('');
 const [selected,select]=useState<Row|null>(null),[note,setNote]=useState(''),[checked,check]=useState(false);
 const [choice,choose]=useState(''),[busy,setBusy]=useState(true),[message,say]=useState('Checking access…');
 const sequence=useRef(0),account=useRef<string|null>(null);
 function close(){select(null);setNote('');check(false);choose('')}
 async function refresh(status=''){
   const ticket=++sequence.current;
   setBusy(true);say('Loading applications…');close();setRows([]);
   try{
     const {data,error}=await db().rpc('member_review_queue');
     if(ticket!==sequence.current)return;
     if(error||!Array.isArray(data))throw Error();
     setRows(data);say(status);
   }catch{if(ticket===sequence.current)say('Cannot load applications. Check your staff access and refresh.')}
   finally{if(ticket===sequence.current)setBusy(false)}
 }
 useEffect(()=>{
   void refresh();
   const {data}=db().auth.onAuthStateChange((event,session)=>{
     if(session&&!account.current)account.current=session.user.id;
     if(event==='SIGNED_OUT'||session&&account.current!==session.user.id){
       sequence.current++;close();setRows([]);window.location.replace('/onboarding');
     }
   });
   const recheck=()=>{if(!document.hidden)void db().rpc('can_review_members').then(({data})=>{if(data!==true)window.location.replace('/onboarding')})};
   document.addEventListener('visibilitychange',recheck);
   return ()=>{sequence.current++;data.subscription.unsubscribe();document.removeEventListener('visibilitychange',recheck)};
 },[]);
 async function decide(){
   if(!selected||!note.trim()||!checked||busy||!choice)return;
   setBusy(true);say('Recording decision…');
   try{
     const {data,error}=await db().rpc('decide_member_application',{p_applicant:selected.user_id,p_decision:choice,p_note:note.trim()});
     if(error)throw Error();
     await refresh(data===true?selected.name+' '+choice+'.':'Already reviewed or unavailable. Check the updated list.');
   }catch{await refresh('Decision could not be confirmed. Check the updated list before retrying.')}
 }
 const list=rows.filter(r=>(filter==='all'||r.review===filter)&&[r.name,r.category,r.territory].some(value=>value.toLowerCase().includes(query.trim().toLowerCase())));
 return <main className={styles.screen}>
   <div className={styles.wrap}>
    <header><strong>HOME HIVE 360</strong><button disabled={busy} onClick={async()=>{
      const {error}=await db().auth.signOut({scope:'local'});if(error)say('Sign out failed. Try again.');
    }}>Sign out</button></header>
    <h1>Application review</h1>
    <p>Check the business and its requested territory. Membership opens only after approval and confirmed payment.</p>
    <div role="status" aria-live="polite">{message}</div>
    {!selected ? <>
      <nav aria-label="Application status">{['pending','approved','declined','all'].map(f=>
       <button key={f} aria-pressed={filter===f} onClick={()=>setFilter(f)}>{f} · {rows.filter(r=>f==='all'||r.review===f).length}</button>)}</nav>
      <div className={styles.bar}><input type="search" aria-label="Search applications" placeholder="Business, service or ZIP code" value={query} onChange={e=>setQuery(e.target.value)}/>
      <button disabled={busy} onClick={()=>refresh()}>Refresh</button></div>
      {!busy&&!list.length&&<p>{query?'No matching applications.':'No applications in this view.'}</p>}
      {list.map(r=><article key={r.user_id}>
       <small>{date(r.submitted_at)} · {r.review} · {r.paid?'Payment confirmed':'Payment unconfirmed'}</small>
       <h2>{r.name}</h2><p>{r.category} · {r.territory}</p>
       <button aria-label={(r.review==='pending'?'Review ':'View decision for ')+r.name} onClick={()=>{say('');select(r)}}>{r.review==='pending'?'Review':'View decision'}</button>
      </article>)}
    </> : <article>
      <button disabled={busy} onClick={close}>← Applications</button>
      <h2>{selected.name}</h2>
      <dl>{Object.entries({'Service':selected.category,'Requested territory':selected.territory,'Phone':selected.phone,'Website':selected.website,'Submitted':date(selected.submitted_at),'Review':selected.review,'Payment':selected.paid?'Confirmed':'Unconfirmed','Member access':selected.access_granted?'Open':'Locked'}).map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v||'Not provided'}</dd></div>)}</dl>
      {selected.review==='pending'?<fieldset disabled={busy}>
       <p>Check for competing businesses in the requested area before approving. This check is manual.</p>
       <label><input type="checkbox" checked={checked} disabled={!!choice} onChange={e=>check(e.target.checked)}/> I reviewed the business and territory</label>
       <label>Internal decision note<textarea maxLength={500} rows={3} disabled={!!choice} value={note} onChange={e=>setNote(e.target.value)}/></label>
       {!choice?<nav>{['approved','declined'].map(c=><button key={c} disabled={!checked||!note.trim()} onClick={()=>choose(c)}>{c==='approved'?'Approve':'Decline'}</button>)}</nav>:
       <><p>Record {selected.name} as {choice} for {selected.territory}? This decision is final in this dashboard. Payment status will stay unchanged.</p>
       <nav><button onClick={()=>choose('')}>Cancel</button><button className={styles.confirm} onClick={decide}>{choice==='approved'?'Confirm approval':'Confirm decline'}</button></nav></>}
      </fieldset>:<><small>{selected.decided_at&&date(selected.decided_at)}</small><p>{selected.note}</p></>}
    </article>}
   </div>
 </main>
}
