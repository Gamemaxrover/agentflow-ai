const crypto=require('crypto');
const {neon}=require('@neondatabase/serverless');
const {sendGmail}=require('../mailer');
const sql=process.env.DATABASE_URL?neon(process.env.DATABASE_URL):null;
const PACKAGES=['Agent Starter','Listing Growth','Market Authority'];
const STATUSES=['Submitted','Reviewing','Waiting for materials','In production','Client review','Revision','Delivered'];
const clean=(v,n=500)=>String(v??'').trim().replace(/[\u0000-\u001f\u007f]/g,' ').slice(0,n);
const hashToken=t=>crypto.createHash('sha256').update(String(t)).digest('hex');
const newToken=()=>crypto.randomBytes(32).toString('base64url');
function isAdmin(req){const got=req.headers['x-admin-key']||(req.headers.authorization||'').replace(/^Bearer\s+/i,'');const want=process.env.ADMIN_KEY||'';if(!got||!want)return false;const a=Buffer.from(String(got)),b=Buffer.from(want);return a.length===b.length&&crypto.timingSafeEqual(a,b)}
const json=(res,code,data)=>res.status(code).json(data);
async function ensureTables(){
 if(!sql)throw Error('DATABASE_URL is not configured');
 await sql`CREATE TABLE IF NOT EXISTS project_intake_links(id TEXT PRIMARY KEY,token_hash TEXT NOT NULL UNIQUE,package_name TEXT NOT NULL,client_name TEXT,client_email TEXT,created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),expires_at TIMESTAMPTZ NOT NULL,submitted_at TIMESTAMPTZ)`;
 await sql`CREATE TABLE IF NOT EXISTS projects(id TEXT PRIMARY KEY,intake_link_id TEXT NOT NULL UNIQUE REFERENCES project_intake_links(id),client_name TEXT NOT NULL,client_email TEXT NOT NULL,client_phone TEXT,client_company TEXT,client_country TEXT,client_timezone TEXT,package_name TEXT NOT NULL,property_title TEXT NOT NULL,property_type TEXT NOT NULL,property_address TEXT,property_city TEXT,property_country TEXT NOT NULL,property_price TEXT,property_currency TEXT,bedrooms TEXT,bathrooms TEXT,area TEXT,property_description TEXT NOT NULL,property_features JSONB NOT NULL DEFAULT '[]'::jsonb,requested_services JSONB NOT NULL DEFAULT '[]'::jsonb,marketing_channels JSONB NOT NULL DEFAULT '[]'::jsonb,reference_links TEXT,brand_style TEXT,requested_deadline DATE,confirmed_deadline DATE,extra_notes TEXT,status TEXT NOT NULL DEFAULT 'Submitted',consent BOOLEAN NOT NULL DEFAULT FALSE,created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`;
 await sql`CREATE TABLE IF NOT EXISTS project_tasks(id TEXT PRIMARY KEY,project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,title TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'Todo',position INTEGER NOT NULL DEFAULT 0,created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`;
 await sql`CREATE TABLE IF NOT EXISTS project_files(id TEXT PRIMARY KEY,intake_link_id TEXT NOT NULL REFERENCES project_intake_links(id),project_id TEXT REFERENCES projects(id) ON DELETE CASCADE,pathname TEXT NOT NULL,original_name TEXT NOT NULL,content_type TEXT NOT NULL,size_bytes BIGINT NOT NULL DEFAULT 0,created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`;
 await sql`CREATE TABLE IF NOT EXISTS project_notification_outbox(id TEXT PRIMARY KEY,project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,channel TEXT NOT NULL CHECK(channel IN ('telegram','agent-email','client-email')),status TEXT NOT NULL DEFAULT 'Pending',attempts INTEGER NOT NULL DEFAULT 0,next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),locked_until TIMESTAMPTZ,delivered_at TIMESTAMPTZ,last_error TEXT,created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),UNIQUE(project_id,channel))`;
 await sql`CREATE INDEX IF NOT EXISTS project_notification_outbox_due_idx ON project_notification_outbox(status,next_attempt_at)`;
 await sql`ALTER TABLE project_intake_links ADD COLUMN IF NOT EXISTS upload_count INTEGER NOT NULL DEFAULT 0`
}
async function findLink(token){if(!token||String(token).length<30)return null;await ensureTables();const rows=await sql`SELECT id,package_name,client_name,client_email,expires_at,submitted_at FROM project_intake_links WHERE token_hash=${hashToken(token)} AND expires_at>NOW() LIMIT 1`;return rows.length&&!rows[0].submitted_at?rows[0]:null}
function tasksFor(pkg){
 if(pkg==='Market Authority')return ['Review brief and confirm scope','Verify facts and permissions for all ten listings','Organise property assets and brand guidelines','Prepare ten listing campaign kits','Prepare thirty social post drafts','Prepare twenty property descriptions','Configure inquiry qualification fields','Configure lead routing and agent assignment','Configure follow-up reminders and lead status tracking','Build campaign reporting view','Test automations and failure paths','Send previews for client approval','Complete revisions, training and handover'];
 if(pkg==='Listing Growth')return ['Review brief and confirm scope','Verify facts for all five listings','Organise property assets and brand materials','Prepare five listing campaign kits','Prepare fifteen social post drafts','Prepare ten property descriptions','Set up multi-listing lead tracker','Configure acknowledgement and follow-up reminders','Test inquiry capture and tracking','Send previews for approval','Complete revisions and handover'];
 return ['Review brief and confirm scope','Verify property facts and supplied permissions','Organise and review uploaded assets','Prepare property landing page','Prepare property descriptions','Prepare social media content','Configure inquiry capture','Test links, forms and mobile layout','Send preview for approval','Complete revisions and handover'];
}
async function deliverNotification({channel,...project}){
 const text=['New AgentFlow AI client project',`Project: ${project.property_title}`,`Client: ${project.client_name}`,`Email: ${project.client_email}`,`Package: ${project.package_name}`,`Location: ${project.property_city||''} ${project.property_country}`,`Requested deadline: ${project.requested_deadline||'Not specified'}`,`Project ID: ${project.id}`].join('\n');
 const recipient=process.env.AGENT_NOTIFICATION_EMAIL||process.env.GMAIL_USER;
 if(channel==='telegram'){
  const token=process.env.TELEGRAM_BOT_TOKEN,chat=process.env.TELEGRAM_CHAT_ID;
  if(!token||!chat)throw Error('Telegram notification is not configured.');
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),8000);
  try{
   const response=await fetch(`https://api.telegram.org/bot${token}/sendMessage`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({chat_id:chat,text,disable_web_page_preview:true}),signal:controller.signal});
   const result=await response.json();if(!response.ok||!result.ok)throw Error(result.description||'Telegram delivery failed.');
  }finally{clearTimeout(timeout)}
  return;
 }
 const isClientReceipt=channel==='client-email';
 const result=await sendGmail(isClientReceipt?{
  to:project.client_email,replyTo:recipient,subject:`We received your ${project.property_title} brief`,text:`Hi ${project.client_name},\n\nWe received your project brief and files. Our team will review the scope and confirm the delivery schedule before production begins.\n\nYour requested deadline (${project.requested_deadline||'not specified'}) is not yet a confirmed delivery commitment.\n\nProject reference: ${project.id}\n\nAgentFlow AI`
 }:{
  to:recipient,replyTo:project.client_email,subject:`New ${project.package_name} project: ${project.property_title}`,text
 });
 if(!result.delivered)throw Error(result.error||'Email notification is not configured.');
}
module.exports={sql,PACKAGES,STATUSES,clean,hashToken,newToken,isAdmin,json,ensureTables,findLink,tasksFor,deliverNotification};
