'use client';
import {FormEvent,useEffect,useRef,useState} from 'react';
import Link from 'next/link';
import {createBrowserSupabase} from '@/lib/supabase/browser';
const client = () => createBrowserSupabase();
const slugify=(v:string)=>v.toLowerCase().trim().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
export default function Onboarding(){
 const [userId,setUserId]=useState<string|null>(null);const [email,setEmail]=useState('');const [password,setPassword]=useState('');const [msg,setMsg]=useState('');const [businesses,setBusinesses]=useState<any[]>([]);
 const activeId=useRef<string|null>(null);
 useEffect(()=>{
   const {data:{subscription}}=client().auth.onAuthStateChange((_event,session)=>{
     const id=session?.user.id??null;
     if(id===activeId.current)return;
     activeId.current=id;
     setBusinesses([]);setMsg('');setPassword('');setEmail('');setUserId(id);
   });
   return ()=>subscription.unsubscribe();
 },[]);
 useEffect(()=>{if(userId)void loadBusinesses(userId)},[userId]);
 async function loadBusinesses(id:string){const {data,error}=await client().from('business_users').select('business_id,role,businesses(id,name,slug)').eq('user_id',id).order('role');if(activeId.current!==id)return;if(error){setMsg('Unable to load your businesses. Please retry.');return}setBusinesses(data||[])}
 async function signIn(e:FormEvent){e.preventDefault();setMsg('Signing in...');const {data,error}=await client().auth.signInWithPassword({email:email.trim(),password});if(error){setMsg('Unable to sign in. Check your email and password, confirm your email if required, then try again.');return}setPassword('');setMsg('')}
 async function signUp(){const cleanEmail=email.trim();if(!cleanEmail||password.length<8){setMsg('Enter a valid email and a password of at least 8 characters.');return}setMsg('Creating account...');const configuredOrigin=(process.env.NEXT_PUBLIC_APP_URL||'').replace(/\/$/,'');const emailRedirectTo=(configuredOrigin||window.location.origin)+'/onboarding';const {data,error}=await client().auth.signUp({email:cleanEmail,password,options:{emailRedirectTo}});if(error){setMsg('Unable to create the account. Check the information and try again.');return}if(data.session){setPassword('');setMsg('Account created.')}else setMsg('If the address can be registered, check your email for a confirmation link, then sign in.')}
 async function createHive(e:FormEvent<HTMLFormElement>){e.preventDefault();if(!userId)return;const form=e.currentTarget;const f=new FormData(form);const name=String(f.get('hiveName')||'').trim();const businessId=String(f.get('businessId')||'');if((await client().auth.getUser()).data.user?.id!==userId){setMsg('Session changed. Refresh to continue.');return}if(!name||!businessId){setMsg('Hive name and founding business are required.');return}const {error}=await client().rpc('create_hive_with_founder',{p_name:name,p_slug:slugify(name)+'-'+crypto.randomUUID().slice(0,6),p_market_name:String(f.get('market')||'').trim(),p_business_id:businessId});if(error){setMsg("Could not create this Hive. Check your business access and try again.");return}setMsg('Hive created atomically with its founding member. It is ready for services and offers.');form.reset()}
 if(!userId)return <main style={{maxWidth:520,margin:'70px auto',padding:22}}><div className="eyebrow">HOME HIVE 360</div><h1 className="title">Founder / Member Access</h1><p className="sub">Sign in to build businesses and Hives.</p><form className="card" onSubmit={signIn}><div className="field"><label htmlFor="Email">Email</label><input id="Email" type="email" value={email} onChange={e=>setEmail(e.target.value)} required autoComplete="email"/></div><br/><div className="field"><label htmlFor="Password">Password</label><input id="Password" type="password" value={password} onChange={e=>setPassword(e.target.value)} minLength={8} required autoComplete="current-password"/></div><br/><div style={{display:'flex',gap:8}}><button className="btn" type="submit">Sign In</button><button className="btn secondary" type="button" onClick={signUp}>Create Account</button></div>{msg&&<p className="sub" style={{marginTop:15}}>{msg}</p>}<p className="label" style={{marginTop:18}}><Link href="/auth/forgot-password">Forgot password?</Link></p></form></main>;
 return <main style={{maxWidth:950,margin:'40px auto',padding:22}}><div className="eyebrow">HOME HIVE 360</div><h1 className="title">Member onboarding</h1><p className="sub">{businesses.length ? <Link href="/">Open member dashboard</Link> : 'Register your business to get started.'}</p>{msg&&<div className="card" style={{marginBottom:16}}>{msg}</div>}<div className="two"><Registration key={userId} userId={userId} refresh={()=>loadBusinesses(userId)}/><form className="card" onSubmit={createHive}><h2>2. Create Hive</h2><div className="field"><label>Hive name</label><input name="hiveName" required/></div><br/><div className="field"><label>Market</label><input name="market" placeholder="Golden Isles, Georgia" required/></div><br/><div className="field"><label>Founding business</label><select name="businessId" required><option value="">Select business</option>{businesses.map((x:any)=><option key={x.business_id} value={x.business_id}>{x.businesses?.name}</option>)}</select></div><br/><button className="btn">Create Hive</button></form></div><section className="section card"><div className="sectionHead"><b>Your Businesses</b><button className="btn secondary" onClick={async()=>{const {error}=await client().auth.signOut({scope:'local'});if(error)setMsg('Unable to confirm sign out. Please try again.')}}>Sign Out</button></div>{businesses.length?businesses.map((x:any)=><div key={x.business_id} style={{padding:'10px 0',borderBottom:'1px solid #e4eae4'}}><b>{x.businesses?.name}</b> <span className="badge">{x.role}</span></div>):<p className="sub">Create your first business above.</p>}</section></main>
}

const blank = {name:'',category:'',website:'',phone:''};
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
     const {data,error}=await table().select('name,category,website,phone,revision').eq('user_id',userId).maybeSingle();
     if(!active)return;
     if(error){setNote('Unable to load your draft. Refresh to retry.');return}
     if(data){
       const {name,category,website,phone,revision}=data;
       setFields({name,category,website,phone});setRevision(revision);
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
 async function createBusiness(e:FormEvent<HTMLFormElement>){
   e.preventDefault();if(!ready||busy)return;
   const name=fields.name.trim(),category=fields.category.trim();
   if(!name||!category){setNote('Enter a business name and service.');return}
   setBusy(true);setNote('Registering…');
   try{
     const db=client();
     const auth=await db.auth.getUser();
     if(auth.data.user?.id!==userId){setReady(false);setNote('Session changed. Refresh to sign in.');return}
     const {error}=await db.rpc('create_business_with_owner_and_service',{p_name:name,p_slug:slugify(name)+'-'+crypto.randomUUID().slice(0,8),p_category:category,p_phone:fields.phone.trim(),p_website_url:fields.website.trim()});
     if(error){setNote('Registration failed. Check your business details.');return}
     setReady(false);setNote('Business registered.');setFields(blank);
     await refresh();
     if(revision){
       const result=await table().delete().eq('user_id',userId).eq('revision',revision).select('user_id');
       if(result.error||!result.data?.length)setNote('Business registered. A saved draft may remain. Do not submit again.');
     }
   }catch{setReady(false);setNote('Check your businesses after refreshing before attempting registration again.')}finally{setBusy(false)}
 }
 return <form className="card" onSubmit={createBusiness}><h2>Register your business</h2><fieldset disabled={busy||!ready} style={{border:0,padding:0,margin:0}}><div className="field"><label htmlFor="Business">Business name</label><input id="Business" name="name" maxLength={200} value={fields.name} onChange={e=>{setFields({...fields,name:e.target.value});setNote('Unsaved changes')}} required/></div><br/><div className="field"><label htmlFor="Primary">Primary service category</label><input id="Primary" name="category" maxLength={150} value={fields.category} onChange={e=>{setFields({...fields,category:e.target.value});setNote('Unsaved changes')}} placeholder="HVAC, Plumbing, Roofing..." required/></div><br/><div className="field"><label htmlFor="Phone">Phone</label><input id="Phone" name="phone" maxLength={40} value={fields.phone} onChange={e=>{setFields({...fields,phone:e.target.value});setNote('Unsaved changes')}} autoComplete="tel"/></div><br/><div className="field"><label htmlFor="Website">Website</label><input id="Website" name="website" maxLength={500} value={fields.website} onChange={e=>{setFields({...fields,website:e.target.value});setNote('Unsaved changes')}} type="url" pattern="https?://.+" title="Use a full http or https website address" placeholder="https://"/></div><br/><button type="button" className="btn secondary" onClick={save}>Save draft</button>{' '}<button className="btn">Create Business</button></fieldset><p role="status">{note}</p></form>;
}
