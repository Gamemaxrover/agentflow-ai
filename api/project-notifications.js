const {sql,isAdmin,json,ensureTables,deliverNotification,clean}=require('./_projects');

function authorized(request){
 const secret=process.env.CRON_SECRET||'';
 const authorization=request.headers.authorization||'';
 const token=authorization.replace(/^Bearer\s+/i,'');
 if(secret&&token===secret)return true;
 return isAdmin(request);
}

module.exports=async function handler(request,response){
 if(request.method!=='GET')return json(response,405,{error:'Method not allowed.'});
 if(!authorized(request))return json(response,401,{error:'Admin or cron authentication required.'});
 if(!sql)return json(response,503,{error:'DATABASE_URL is not configured.'});

 try{
  await ensureTables();
  const jobs=await sql`WITH due AS (
   SELECT id FROM project_notification_outbox
   WHERE (status='Pending' AND next_attempt_at<=NOW()) OR (status='Processing' AND locked_until<=NOW())
   ORDER BY next_attempt_at,created_at
   FOR UPDATE SKIP LOCKED LIMIT 5
  ), claimed AS (
   UPDATE project_notification_outbox AS outbox SET status='Processing',locked_until=NOW()+INTERVAL '2 minutes',updated_at=NOW()
   FROM due WHERE outbox.id=due.id
   RETURNING outbox.id,outbox.project_id,outbox.channel
  )
  SELECT claimed.id AS notification_id,claimed.channel,projects.* FROM claimed
  JOIN projects ON projects.id=claimed.project_id`;
  const counts={attempted:jobs.length,delivered:0,retrying:0,failed:0};
  await Promise.all(jobs.map(async job=>{
   try{
    await deliverNotification({...job,id:job.id});
    await sql`UPDATE project_notification_outbox SET status='Delivered',delivered_at=NOW(),locked_until=NULL,last_error=NULL,updated_at=NOW() WHERE id=${job.notification_id}`;
    counts.delivered++;
   }catch(error){
    const rows=await sql`UPDATE project_notification_outbox SET attempts=attempts+1,status=CASE WHEN attempts+1>=5 THEN 'Failed' ELSE 'Pending' END,next_attempt_at=NOW()+LEAST(60,5*POWER(2,attempts))::double precision*INTERVAL '1 minute',locked_until=NULL,last_error=${clean(error.message,500)},updated_at=NOW() WHERE id=${job.notification_id} RETURNING status`;
    if(rows[0]?.status==='Failed')counts.failed++;else counts.retrying++;
   }
  }));
  return json(response,200,{ok:true,...counts});
 }catch(error){
  console.error('Project notification worker failed:',error.message);
  return json(response,500,{error:'Could not process project notifications.'});
 }
};