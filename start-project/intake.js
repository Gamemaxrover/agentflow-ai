import { upload } from 'https://esm.sh/@vercel/blob@2.3.0/client';
const form=document.getElementById('project-form'),status=document.getElementById('form-status'),summary=document.getElementById('package-summary'),filesInput=document.getElementById('project-files'),uploadList=document.getElementById('upload-list'),submit=document.getElementById('submit-project');
const token=new URLSearchParams(location.search).get('token');let linkInfo=null;
const checked=name=>[...form.querySelectorAll(`[name="${name}"]:checked`)].map(x=>x.value);
function message(text,error=false){status.textContent=text;status.style.color=error?'#a12828':'#167044'}
async function init(){
 if(!token)throw Error('This link has no secure token. Ask AgentFlow AI for a new link.');
 const r=await fetch(`/api/projects?token=${encodeURIComponent(token)}`,{cache:'no-store'}),d=await r.json();if(!r.ok)throw Error(d.error||'Link unavailable');
 linkInfo=d;summary.textContent=`${d.package} · Prepared for ${d.clientName||'your project'}`;
 form.clientName.value=d.clientName||'';form.clientEmail.value=d.clientEmail||'';form.clientName.readOnly=!!d.clientName;form.clientEmail.readOnly=!!d.clientEmail;
 form.clientTimezone.value=Intl.DateTimeFormat().resolvedOptions().timeZone||'';form.hidden=false;
}
filesInput.addEventListener('change',()=>{uploadList.replaceChildren();[...filesInput.files].forEach(f=>{const li=document.createElement('li');li.textContent=`${f.name} · ${(f.size/1048576).toFixed(1)} MB`;uploadList.append(li)});if(filesInput.files.length>15)message('Choose no more than 15 files.',true)});
form.addEventListener('submit',async e=>{
 e.preventDefault();if(!form.reportValidity())return;const selected=[...filesInput.files];if(selected.length>15)return message('Choose no more than 15 files.',true);if(selected.some(f=>f.size>50*1024*1024))return message('Each file must be 50 MB or smaller.',true);if(selected.reduce((n,f)=>n+f.size,0)>500*1024*1024)return message('The total upload size must be 500 MB or less.',true);
 submit.disabled=true;submit.textContent='Uploading and submitting…';message('Uploading your files securely. Please keep this page open.');
 try{
  const uploaded=[];
  for(const file of selected){
   const path=`agentflow-projects/${linkInfo.linkId}/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g,'_')}`;
   const blob=await upload(path,file,{access:'private',handleUploadUrl:'/api/project-upload',clientPayload:JSON.stringify({token}),multipart:file.size>100*1024*1024});
   uploaded.push({pathname:blob.pathname,originalName:file.name,contentType:file.type||'application/octet-stream',sizeBytes:file.size});
   const li=[...uploadList.children].find(x=>x.textContent.startsWith(file.name));if(li)li.textContent=`${file.name} · uploaded`;
  }
  const data=Object.fromEntries(new FormData(form).entries());
  data.token=token;data.propertyFeatures=(data.propertyFeatures||'').split('\n').map(x=>x.trim()).filter(Boolean);
  data.requestedServices=checked('requestedServices');data.marketingChannels=checked('marketingChannels');data.uploadedFiles=uploaded;
  data.consent=form.elements.consent.checked;data.clientTimezone=data.clientTimezone||data.clientTimezone2||'';
  const r=await fetch('/api/projects',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}),result=await r.json();
  if(!r.ok)throw Error(result.error||'Project submission failed.');
  form.hidden=true;document.getElementById('success').hidden=false;document.getElementById('project-reference').textContent=`Project reference: ${result.projectId}`;scrollTo({top:0,behavior:'smooth'});
 }catch(err){message(err.message||'Submission failed. Please try again.',true);submit.disabled=false;submit.textContent='Submit project brief'}
});
init().catch(e=>{summary.textContent=e.message;summary.style.background='#7b2525'});
