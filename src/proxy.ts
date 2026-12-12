import {createServerClient} from '@supabase/ssr';
import {NextRequest,NextResponse} from 'next/server';

export async function proxy(request:NextRequest){
 const deny=()=>NextResponse.redirect(new URL('/onboarding',request.url));
 const response=NextResponse.next();
 response.headers.set('Cache-Control','private, no-store');
 try {
   const db=createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,{
     cookies:{getAll:()=>request.cookies.getAll(),setAll:values=>{
       for(const {name,value,options} of values)response.cookies.set(name,value,options);
     }}
   });
   const {data:{user},error}=await db.auth.getUser();
   if(error||!user)return deny();
   if(request.nextUrl.pathname.startsWith('/admin/reviews')){
     const staff=await db.rpc('can_review_members');
     return !staff.error && staff.data===true ? response : deny();
   }
   const result=await db.from('member_applications').select('access_granted').eq('user_id',user.id).maybeSingle();
   return !result.error && result.data?.access_granted===true ? response : deny();
 }catch{return deny()}
}
export const config={matcher:['/admin/reviews/:path*','/','/hives/:path*','/businesses/:path*','/leads/:path*','/opportunities/:path*','/marketing/:path*','/analytics/:path*','/settings/:path*']};
