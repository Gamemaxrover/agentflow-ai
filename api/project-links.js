const crypto=require('crypto');
const {sql,PACKAGES,clean,newToken,hashToken,isAdmin,json,ensureTables}=require('./_projects');
module.exports=async(req,res)=>{
 if(req.method!=='POST')return json(res,405,{error:'Method not allowed.'});
 if(!isAdmin(req))return json(res,401,{error:'Admin authentication required.'});
 try{
  await ensureTables();const b=req.body||{},pkg=clean(b.package,40),name=clean(b.clientName,120),email=clean(b.clientEmail,180).toLowerCase();
  if(!PACKAGES.includes(pkg))return json(res,400,{error:'Choose a valid package.'});
    if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return json(res,400,{error:'Enter a valid client email.'});
  const id=crypto.randomUUID(),token=newToken(),days=Math.min(30,Math.max(1,Number(b.expiresInDays)||14)),expires=new Date(Date.now()+days*86400000).toISOString();
  await sql`INSERT INTO project_intake_links(id,token_hash,package_name,client_name,client_email,expires_at) VALUES(${id},${hashToken(token)},${pkg},${name},${email},${expires})`;
  return json(res,201,{ok:true,link:`/start-project/?token=${token}`,package:pkg,expiresAt:expires});
 }catch(e){console.error(e);return json(res,500,{error:'Could not create project link.'})}
};
