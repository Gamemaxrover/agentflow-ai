const crypto=require('crypto');
const {head}=require('@vercel/blob');
const {sql,STATUSES,clean,isAdmin,json,ensureTables,findLink,tasksFor,hashToken}=require('./_projects');
module.exports=async(req,res)=>{
 if(!sql)return json(res,503,{error:'DATABASE_URL is not configured.'});
 try{
  await ensureTables();
  if(req.method==='GET'&&isAdmin(req)){
   const rows=await sql`SELECT p.*,COALESCE((SELECT json_agg(json_build_object('id',t.id,'title',t.title,'status',t.status,'position',t.position) ORDER BY t.position) FROM project_tasks t WHERE t.project_id=p.id),'[]'::json) AS tasks,COALESCE((SELECT json_agg(json_build_object('id',f.id,'originalName',f.original_name,'contentType',f.content_type,'sizeBytes',f.size_bytes) ORDER BY f.created_at) FROM project_files f WHERE f.project_id=p.id),'[]'::json) AS files FROM projects p ORDER BY p.created_at DESC LIMIT 100`;
   return json(res,200,{ok:true,projects:rows});
  }
  if(req.method==='GET'){
   const token=req.query?.token||new URL(req.url,'https://agentflow.invalid').searchParams.get('token'),link=await findLink(token);
   if(!link)return json(res,404,{error:'This link is invalid, expired or already submitted. Contact AgentFlow AI.'});
   return json(res,200,{ok:true,package:link.package_name,clientName:link.client_name,clientEmail:link.client_email,expiresAt:link.expires_at,linkId:link.id});
  }
  if(req.method==='POST'){
   const b=req.body||{},link=await findLink(b.token);
   if(!link)return json(res,410,{error:'This link is invalid, expired or already submitted.'});
   const name=clean(b.clientName||link.client_name,120),email=clean(b.clientEmail||link.client_email,180).toLowerCase(),title=clean(b.propertyTitle,180),type=clean(b.propertyType,60),country=clean(b.propertyCountry,100),description=clean(b.propertyDescription,4000),deadline=clean(b.requestedDeadline,10);
  if(!name||!/^\S+@\S+\.\S+$/.test(email)||!title||!type||!country||!description||b.consent!==true)return json(res,400,{error:'Complete all required fields and confirm consent.'});
   if(deadline&&!/^\d{4}-\d{2}-\d{2}$/.test(deadline))return json(res,400,{error:'Invalid requested deadline.'});
   const id=crypto.randomUUID(),arr=(v,n=20)=>Array.isArray(v)?v.slice(0,n).map(x=>clean(x,120)).filter(Boolean):[];
   const project={id,property_title:title,client_name:name,client_email:email,package_name:link.package_name,property_city:clean(b.propertyCity,100),property_country:country,requested_deadline:deadline||null};
  if(b.uploadedFiles!==undefined&&!Array.isArray(b.uploadedFiles))return json(res,400,{error:'Invalid uploaded files.'});
  const uploads=b.uploadedFiles||[];
  if(uploads.length>15)return json(res,400,{error:'A maximum of 15 files can be submitted.'});
  if(uploads.length&&!process.env.BLOB_READ_WRITE_TOKEN)return json(res,503,{error:'File storage is not configured.'});
  const allowedTypes=new Set(['image/jpeg','image/png','image/webp','image/avif','application/pdf','video/mp4','video/quicktime','video/webm']);
  const files=[],seenPaths=new Set();let totalSize=0;
  for(const upload of uploads){
   const pathname=typeof upload?.pathname==='string'?upload.pathname:'';
   if(!pathname.startsWith(`agentflow-projects/${link.id}/`)||pathname.length>500||seenPaths.has(pathname))return json(res,400,{error:'An uploaded file is invalid.'});
   seenPaths.add(pathname);
   let metadata;
   try{metadata=await head(pathname)}catch(e){console.error('Unable to verify uploaded Blob:',e.message);return json(res,400,{error:'One or more uploaded files could not be verified.'})}
   if(!metadata||metadata.pathname!==pathname||!allowedTypes.has(String(metadata.contentType).toLowerCase())||!Number.isSafeInteger(metadata.size)||metadata.size<0||metadata.size>50*1024*1024)return json(res,400,{error:'An uploaded file has invalid stored metadata.'});
   totalSize+=metadata.size;
   if(totalSize>500*1024*1024)return json(res,400,{error:'The total uploaded file size cannot exceed 500 MB.'});
   files.push({id:crypto.randomUUID(),pathname:metadata.pathname,originalName:clean(upload.originalName,220)||'uploaded-file',contentType:metadata.contentType,sizeBytes:metadata.size});
  }
   const tasks=tasksFor(link.package_name).map((title,index)=>({id:crypto.randomUUID(),title,position:index+1}));
  const notificationChannels=[];
  if(process.env.TELEGRAM_BOT_TOKEN&&process.env.TELEGRAM_CHAT_ID)notificationChannels.push('telegram');
  if(process.env.GMAIL_USER&&process.env.GMAIL_APP_PASSWORD)notificationChannels.push('agent-email','client-email');
   const results=await sql.transaction(tx=>[
    tx`WITH claimed_link AS (
     UPDATE project_intake_links SET submitted_at=NOW()
     WHERE id=${link.id} AND token_hash=${hashToken(b.token)} AND expires_at>NOW() AND submitted_at IS NULL
     RETURNING id
    )
    INSERT INTO projects(id,intake_link_id,client_name,client_email,client_phone,client_company,client_country,client_timezone,package_name,property_title,property_type,property_address,property_city,property_country,property_price,property_currency,bedrooms,bathrooms,area,property_description,property_features,requested_services,marketing_channels,reference_links,brand_style,requested_deadline,extra_notes,status,consent)
    SELECT ${id},claimed_link.id,${name},${email},${clean(b.clientPhone,40)},${clean(b.clientCompany,160)},${clean(b.clientCountry,100)},${clean(b.clientTimezone,100)},${link.package_name},${title},${type},${clean(b.propertyAddress,240)},${project.property_city},${country},${clean(b.propertyPrice,60)},${clean(b.propertyCurrency,8)},${clean(b.bedrooms,20)},${clean(b.bathrooms,20)},${clean(b.area,40)},${description},${JSON.stringify(arr(b.propertyFeatures,30))}::jsonb,${JSON.stringify(arr(b.requestedServices))}::jsonb,${JSON.stringify(arr(b.marketingChannels))}::jsonb,${clean(b.referenceLinks,1200)},${clean(b.brandStyle,500)},${deadline||null},${clean(b.extraNotes,3000)},'Submitted',TRUE
    FROM claimed_link RETURNING id`,
    ...tasks.map(task=>tx`INSERT INTO project_tasks(id,project_id,title,position)
     SELECT ${task.id},${id},${task.title},${task.position} WHERE EXISTS(SELECT 1 FROM projects WHERE id=${id})`),
    ...files.map(file=>tx`INSERT INTO project_files(id,intake_link_id,project_id,pathname,original_name,content_type,size_bytes)
     SELECT ${file.id},${link.id},${id},${file.pathname},${file.originalName},${file.contentType},${file.sizeBytes} WHERE EXISTS(SELECT 1 FROM projects WHERE id=${id})`),
    ...notificationChannels.map(channel=>tx`INSERT INTO project_notification_outbox(id,project_id,channel)
     SELECT ${crypto.randomUUID()},${id},${channel} WHERE EXISTS(SELECT 1 FROM projects WHERE id=${id})`)
   ]);
   if(!results[0].length)return json(res,410,{error:'This link is invalid, expired or already submitted.'});
   return json(res,201,{ok:true,projectId:id,status:'Submitted',notifications:{queued:notificationChannels.length}});
  }
  if(req.method==='PATCH'){
   if(!isAdmin(req))return json(res,401,{error:'Admin authentication required.'});
   const b=req.body||{};
   if(b.taskId){await sql`UPDATE project_tasks SET status=${b.taskStatus==='Done'?'Done':'Todo'},updated_at=NOW() WHERE id=${clean(b.taskId,80)}`;return json(res,200,{ok:true})}
   const id=clean(b.projectId,80),status=clean(b.status,40),due=b.confirmedDeadline?clean(b.confirmedDeadline,10):null;
   if(!id||!STATUSES.includes(status))return json(res,400,{error:'Invalid project or status.'});
   if(due&&!/^\d{4}-\d{2}-\d{2}$/.test(due))return json(res,400,{error:'Invalid confirmed deadline.'});
   await sql`UPDATE projects SET status=${status},confirmed_deadline=${due},updated_at=NOW() WHERE id=${id}`;
   return json(res,200,{ok:true});
  }
  return json(res,405,{error:'Method not allowed.'});
 }catch(e){console.error(e);return json(res,500,{error:'Project operation failed.'})}
};
