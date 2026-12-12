'use client';
import {FormEvent,useEffect,useRef,useState} from 'react';
import Link from 'next/link';
import {createBrowserSupabase} from '@/lib/supabase/browser';
const client = () => createBrowserSupabase();
export default function Onboarding(){
 const [userId,setUserId]=useState<string|null>(null);const [email,setEmail]=useState('');const [password,setPassword]=useState('');const [msg,setMsg]=useState('');const [application,setApplication]=useState<{name:string;review:string;access_granted:boolean;payment_confirmed_at:string|null}|null|undefined>();
 const [staff,setStaff]=useState(false);
 const activeId=useRef<string|null>(null);
 useEffect(()=>{
   const {data:{subscription}}=client().auth.onAuthStateChange((_event,session)=>{
     const id=session?.user.id??null;
     if(id===activeId.current)return;
     activeId.current=id;
     setStaff(false);setApplication(undefined);setMsg('');setPassword('');setEmail('');setUserId(id);
   });
   return ()=>subscription.unsubscribe();
 },[]);
 useEffect(()=>{if(userId){void loadApplication(userId);void client().rpc('can_review_members').then(({data})=>{if(activeId.current===userId)setStaff(data===true)})}},[userId]);
 async function loadApplication(id:string){
   const {data,error}=await client().from('member_applications').select('name,review,access_granted,payment_confirmed_at').eq('user_id',id).maybeSingle();
   if(activeId.current!==id)return;
   if(error){setMsg('Could not check application status. Refresh to retry.');return}
   setApplication(data);
 }
 async function signIn(e:FormEvent){e.preventDefault();setMsg('Signing in...');const {data,error}=await client().auth.signInWithPassword({email:email.trim(),password});if(error){setMsg('Unable to sign in. Check your email and password, confirm your email if required, then try again.');return}setPassword('');setMsg('')}
 async function signUp(){const cleanEmail=email.trim();if(!cleanEmail||password.length<8){setMsg('Enter a valid email and a password of at least 8 characters.');return}setMsg('Creating account...');const configuredOrigin=(process.env.NEXT_PUBLIC_APP_URL||'').replace(/\/$/,'');const emailRedirectTo=(configuredOrigin||window.location.origin)+'/onboarding';const {data,error}=await client().auth.signUp({email:cleanEmail,password,options:{emailRedirectTo}});if(error){setMsg('Unable to create the account. Check the information and try again.');return}if(data.session){setPassword('');setMsg('Account created.')}else setMsg('If the address can be registered, check your email for a confirmation link, then sign in.')}
 if(!userId)return <main style={{maxWidth:520,margin:'70px auto',padding:22}}><div className="eyebrow">HOME HIVE 360</div><h1 className="title">Member applications</h1><p className="sub">Sign in to apply or check your status. Membership requires approval and payment.</p><form className="card" onSubmit={signIn}><div className="field"><label htmlFor="Email">Email</label><input id="Email" type="email" value={email} onChange={e=>setEmail(e.target.value)} required autoComplete="email"/></div><br/><div className="field"><label htmlFor="Password">Password</label><input id="Password" type="password" value={password} onChange={e=>setPassword(e.target.value)} minLength={8} required autoComplete="current-password"/></div><br/><div style={{display:'flex',gap:8}}><button className="btn" type="submit">Sign In</button><button className="btn secondary" type="button" onClick={signUp}>Create Account</button></div>{msg&&<p className="sub" style={{marginTop:15}}>{msg}</p>}<p className="label" style={{marginTop:18}}><Link href="/auth/forgot-password">Forgot password?</Link></p></form></main>;
 return <main style={{maxWidth:610,margin:'40px auto',padding:22}}>
 <div className="eyebrow">HOME HIVE 360</div><h1 className="title">Member application</h1>
 {msg&&<p role="status">{msg}</p>}
 {staff ? <section className="card"><h2>Staff access</h2><Link href="/admin/reviews" prefetch={false}>Review applications</Link></section> : application===undefined ? (!msg&&<p>Checking your application…</p>) : application ?
 <section className="card"><h2>{application.name}</h2>
 {application.access_granted ? <Link href="/">Open member dashboard</Link> :
 <p role="status">{application.review==='declined'?'Application declined. Contact Home Hive 360 for details.':application.review==='approved'?'Approved. Payment confirmation is required before access opens.':'Application received. Your business and territory are awaiting review.'}</p>}
 <button className="btn secondary" onClick={()=>loadApplication(userId)}>Refresh status</button></section>
 : <Registration key={userId} userId={userId} refresh={()=>loadApplication(userId)}/>}
 <button className="btn secondary" style={{marginTop:20}} onClick={async()=>{const {error}=await client().auth.signOut({scope:'local'});if(error)setMsg('Unable to confirm sign out. Please try again.')}}>Sign Out</button></main>
}

const blank = {name:'',category:'',website:'',phone:'',territory:''};
function Registration({userId,refresh}:{userId:string;refresh:()=>Promise<void>}) {
 const [fields,setFields]=useState(blank);
 const [revision,setRevision]=useState<string|null>(null);
 const [ready,setReady]=useState(false);
 const [busy,setBusy]=useState(false);
 const [note,setNote]=useState('Checking for a saved draft…');
 const table=()=>client().from('member_registration_drafts');
 useEffect(()=>{
   let active=true;
   async function load(){
     const {data,error}=await table().select('name,category,website,phone,territory,revision').eq('user_id',userId).maybeSingle();
     if(!active)return;
     if(error){setNote('Unable to load your draft. Refresh to retry.');return}
     if(data){
       const {name,category,website,phone,territory,revision}=data;
       setFields({name,category,website,phone,territory});setRevision(revision);
     }
     setReady(true);setNote(data?'Your saved draft is restored.':'Save a draft to resume after signing in again.');
   }
   load().catch(()=>{if(active)setNote('Could not load. Please refresh.')});
   return ()=>{active=false};
 },[userId]);
 async function save(){
   if(!ready||busy)return;
   setBusy(true);setNote('Saving…');
   try{
     const next={...fields,revision:crypto.randomUUID()};
     const query=revision?table().update(next).eq('user_id',userId).eq('revision',revision):table().insert({...next,user_id:userId});
     const {error,data}=await query.select('revision').maybeSingle();
     if(error||!data){setNote('Draft not saved. Check for changes on another device before retrying.');return}
     setRevision(data.revision);setNote('Draft saved to your account.');
   }catch{setNote('Could not confirm save. Check your connection.')}finally{setBusy(false)}
 }
 async function submitApplication(e:FormEvent<HTMLFormElement>){
   e.preventDefault();if(!ready||busy)return;
   const name=fields.name.trim(),category=fields.category.trim();
   if(!name||!category||!fields.territory.trim()){setNote('Enter a business name, service and territory.');return}
   setBusy(true);setNote('Submitting…');
   try{
     const db=client();
     const auth=await db.auth.getUser();
     if(auth.data.user?.id!==userId){setReady(false);setNote('Session changed. Refresh to sign in.');return}
     const {error}=await db.from('member_applications').insert({user_id:userId,name,category,website:fields.website.trim(),phone:fields.phone.trim(),territory:fields.territory.trim()});
     if(error && error.code!=='23505'){setNote('Unable to submit. Refresh to check your application before retrying.');return}
     setReady(false);setNote('Checking submission…');
     if(!error && revision)await table().delete().eq('user_id',userId).eq('revision',revision);
     await refresh();
   }catch{setReady(false);setNote('Refresh to check your application status.')}finally{setBusy(false)}
 }
 return <form className="card" onSubmit={submitApplication}><h2>Business details</h2><p>Review your details before submitting. Our team checks your service area. Access opens after approval and payment. Leave out tax IDs and payment details.</p><fieldset disabled={busy||!ready} style={{border:0,padding:0,margin:0}}><div className="field"><label htmlFor="Business">Business name</label><input id="Business" name="name" maxLength={200} value={fields.name} onChange={e=>{setFields({...fields,name:e.target.value});setNote('Unsaved changes')}} required/></div><br/><div className="field"><label htmlFor="Primary">Primary service category</label><input id="Primary" name="category" maxLength={150} value={fields.category} onChange={e=>{setFields({...fields,category:e.target.value});setNote('Unsaved changes')}} placeholder="HVAC, Plumbing, Roofing..." required/></div><br/><div className="field"><label htmlFor="territory">Service area or ZIP codes</label><input id="territory" required maxLength={500} value={fields.territory} onChange={e=>{setFields({...fields,territory:e.target.value});setNote("Unsaved changes")}}/></div><br/><div className="field"><label htmlFor="Phone">Phone</label><input id="Phone" name="phone" maxLength={40} value={fields.phone} onChange={e=>{setFields({...fields,phone:e.target.value});setNote('Unsaved changes')}} autoComplete="tel"/></div><br/><div className="field"><label htmlFor="Website">Website</label><input id="Website" name="website" maxLength={500} value={fields.website} onChange={e=>{setFields({...fields,website:e.target.value});setNote('Unsaved changes')}} type="url" pattern="https?://.+" title="Use a full http or https website address" placeholder="https://"/></div><br/><button type="button" className="btn secondary" onClick={save}>Save draft</button>{' '}<button className="btn">Submit application</button></fieldset><p role="status">{note}</p></form>;
}
