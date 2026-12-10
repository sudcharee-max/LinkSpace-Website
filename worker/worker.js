const SITE="https://sudcharee-max.github.io";
export default {async fetch(req,env){
 const origin=req.headers.get("Origin")||"";
 const cors={"Access-Control-Allow-Origin":SITE,"Access-Control-Allow-Methods":"GET,POST,OPTIONS","Access-Control-Allow-Headers":"Content-Type,Authorization","Vary":"Origin"};
 if(origin&&origin!==SITE)return reply({success:false,message:"Origin not allowed"},403);
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 const path=new URL(req.url).pathname;
 try{
  if(path==="/health")return reply({success:true,service:"LinkSpace API",status:"online"},200,cors);
  if(path==="/api/login"&&req.method==="POST"){
   const b=await req.json();
   if(!env.ADMIN_USERNAME||!env.ADMIN_PASSWORD||!env.SESSION_SECRET||!env.GAS_API_SECRET||!env.GAS_URL)return reply({success:false,message:"ระบบยังตั้งค่า Secrets ไม่ครบ"},503,cors);
   if(!equal(String(b.username||""),env.ADMIN_USERNAME)||!equal(String(b.password||""),env.ADMIN_PASSWORD))return reply({success:false,message:"ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง"},401,cors);
   const now=Math.floor(Date.now()/1000),payload=enc(JSON.stringify({sub:env.ADMIN_USERNAME,role:"admin",iat:now,exp:now+28800}));
   return reply({success:true,token:payload+"."+await sign(payload,env.SESSION_SECRET),expiresIn:28800,user:{username:env.ADMIN_USERNAME,role:"admin"}},200,cors);
  }
  if(path==="/api/me"&&req.method==="GET"){
   const u=await auth(req,env);if(!u)return reply({success:false,message:"กรุณาเข้าสู่ระบบใหม่"},401,cors);
   return reply({success:true,user:{username:u.sub,role:u.role},expiresAt:u.exp},200,cors);
  }
  if(path==="/api/data"&&req.method==="GET"){
   const result=await gas("getAppData",{},env);return reply(result,result.success===false?502:200,cors);
  }
  if(path==="/api/action"&&req.method==="POST"){
   const u=await auth(req,env);if(!u||u.role!=="admin")return reply({success:false,message:"ต้องเข้าสู่ระบบ Admin ก่อนดำเนินการ"},401,cors);
   const b=await req.json(),allowed=["saveLink","deleteLink","saveCategory","deleteCategory"];
   if(!allowed.includes(b.action))return reply({success:false,message:"ไม่อนุญาตคำสั่งนี้"},400,cors);
   const result=await gas(b.action,b.data||{},env);return reply(result,result.success?200:400,cors);
  }
  return reply({success:false,message:"Not found"},404,cors);
 }catch(e){return reply({success:false,message:String(e&&e.message||e).slice(0,240)},500,cors)}
}};
async function gas(action,data,env){
 if(!env.GAS_API_SECRET||!env.GAS_URL)throw new Error("ยังไม่ได้ตั้งค่า GAS_API_SECRET หรือ GAS_URL");
 const first=await fetch(env.GAS_URL,{method:"POST",redirect:"manual",headers:{"Content-Type":"application/json"},body:JSON.stringify({secret:env.GAS_API_SECRET,action,data})});
 let response=first;
 if([301,302,303,307,308].includes(first.status)){
  const location=first.headers.get("Location");if(!location)throw new Error("Apps Script redirect ไม่มี Location");
  for(let i=0;i<4;i++){response=await fetch(location,{method:"GET",redirect:"follow"});if(response.status!==404)break;await new Promise(r=>setTimeout(r,700))}
 }
 const raw=await response.text();if(!response.ok)throw new Error("Apps Script ตอบกลับ HTTP "+response.status);
 let result;try{result=JSON.parse(raw)}catch{throw new Error("Apps Script ตอบกลับไม่ใช่ JSON; ตรวจสอบ API Deployment")}
 if(result.success===false&&result.message==="Unauthorized")throw new Error("Shared secret ระหว่าง Worker กับ Apps Script ไม่ตรงกัน");
 return result;
}
async function auth(req,env){
 const h=req.headers.get("Authorization")||"",t=h.startsWith("Bearer ")?h.slice(7):"",p=t.split(".");
 if(p.length!==2||!env.SESSION_SECRET)return null;
 if(p[1]!==await sign(p[0],env.SESSION_SECRET))return null;
 try{const u=JSON.parse(dec(p[0]));if(u.role!=="admin"||u.sub!==env.ADMIN_USERNAME||u.exp<=Math.floor(Date.now()/1000))return null;return u}catch{return null}
}
async function sign(v,s){
 const k=await crypto.subtle.importKey("raw",new TextEncoder().encode(s),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 return encBytes(new Uint8Array(await crypto.subtle.sign("HMAC",k,new TextEncoder().encode(v))));
}
function enc(v){return encBytes(new TextEncoder().encode(v))}
function encBytes(a){let s="";for(const b of a)s+=String.fromCharCode(b);return btoa(s).replace(/=/g,"").replace(/\+/g,"-").replace(/\//g,"_")}
function dec(v){const q=v.replace(/-/g,"+").replace(/_/g,"/")+"=".repeat((4-v.length%4)%4);const b=atob(q);return new TextDecoder().decode(Uint8Array.from(b,c=>c.charCodeAt(0)))}
function equal(a,b){if(a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0}
function reply(v,status=200,extra={}){return new Response(JSON.stringify(v),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store",...extra}})}