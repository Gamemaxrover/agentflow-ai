const {Readable}=require('node:stream');
const {get}=require('@vercel/blob');
const {sql,isAdmin,ensureTables,json,clean}=require('./_projects');
module.exports=async(req,res)=>{
 if(req.method!=='GET')return json(res,405,{error:'Method not allowed'});
 if(!isAdmin(req))return json(res,401,{error:'Admin authentication required'});
 try{
  await ensureTables();const id=clean(req.query?.id||new URL(req.url,'https://local.invalid').searchParams.get('id'),80);
  const rows=await sql`SELECT pathname,original_name,content_type FROM project_files WHERE id=${id} LIMIT 1`;
  if(!rows.length)return json(res,404,{error:'File not found'});
  const file=await get(rows[0].pathname,{access:'private'});
  if(!file||file.statusCode!==200)return json(res,404,{error:'Stored file not found'});
  res.setHeader('Content-Type',rows[0].content_type||file.blob.contentType||'application/octet-stream');
  res.setHeader('Content-Disposition',`attachment; filename*=UTF-8''${encodeURIComponent(rows[0].original_name)}`);
  res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Cache-Control','private, no-store');
  Readable.fromWeb(file.stream).pipe(res);
 }catch(e){console.error(e);return json(res,500,{error:'Unable to download file'})}
};
