const {handleUpload}=require('@vercel/blob/client');
const {sql,findLink,json}=require('./_projects');
module.exports=async(req,res)=>{
 if(req.method!=='POST')return json(res,405,{error:'Method not allowed.'});
 if(!process.env.BLOB_READ_WRITE_TOKEN)return json(res,503,{error:'Connect a private Vercel Blob store and enable BLOB_READ_WRITE_TOKEN.'});
 try{
  const result=await handleUpload({body:req.body||{},request:req,onBeforeGenerateToken:async(pathname,clientPayload)=>{
   let p;try{p=JSON.parse(clientPayload||'{}')}catch(_){throw Error('Invalid intake token')}
   const link=await findLink(p.token);if(!link)throw Error('Project link is invalid or expired');
   if(!String(pathname).startsWith(`agentflow-projects/${link.id}/`))throw Error('Upload path is not allowed');
   const reserved=await sql`UPDATE project_intake_links SET upload_count=upload_count+1 WHERE id=${link.id} AND upload_count<15 AND submitted_at IS NULL RETURNING id`;
   if(!reserved.length)throw Error('This project link has reached its 15-file upload limit.');
   return {allowedContentTypes:['image/jpeg','image/png','image/webp','image/avif','application/pdf','video/mp4','video/quicktime','video/webm'],maximumSizeInBytes:50*1024*1024,addRandomSuffix:true,tokenPayload:JSON.stringify({linkId:link.id})};
  }});
  return json(res,200,result);
 }catch(e){console.error(e);return json(res,400,{error:e.message||'Upload authorization failed'})}
};
