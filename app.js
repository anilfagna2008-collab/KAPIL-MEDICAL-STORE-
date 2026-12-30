const $=s=>document.querySelector(s);
const money=n=>'₹'+Number(n||0).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
const KEY='kipal-medical-store-v1';
let db=load(),activeId=null,currentRole='admin',deferredInstall=null,swRegistration=null,refreshingAfterUpdate=false;
function load(){try{const x=JSON.parse(localStorage.getItem(KEY));return x&&Array.isArray(x.customers)?x:{customers:[]}}catch{return{customers:[]}}}
function id(){return Date.now().toString(36)+Math.random().toString(36).slice(2,7)}
function balance(c){return(c.transactions||[]).reduce((s,t)=>s+(t.type==='udhaar'?Number(t.amount):-Number(t.amount)),0)}
function totals(){let due=0,paid=0,bal=0;db.customers.forEach(c=>(c.transactions||[]).forEach(t=>{if(t.type==='udhaar')due+=Number(t.amount);else paid+=Number(t.amount)}));db.customers.forEach(c=>bal+=balance(c));return{due,paid,bal}}
function esc(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function applyRole(){document.querySelectorAll('.admin-only').forEach(x=>x.hidden=currentRole!=='admin')}
function persist(){localStorage.setItem(KEY,JSON.stringify(db));render()}
function render(){
 const t=totals();$('#totalDue').textContent=money(t.due);$('#totalPaid').textContent=money(t.paid);$('#totalBalance').textContent=money(t.bal);
 const q=$('#search').value.trim().toLowerCase();
 const list=db.customers.filter(c=>[c.name,c.phone,c.village].some(v=>String(v||'').toLowerCase().includes(q)));
 $('#customers').innerHTML=list.length?list.map(c=>'<div class="customer"><div><strong>'+esc(c.name)+'</strong><small>'+(c.phone?esc(c.phone)+' · ':'')+(c.village?esc(c.village)+' · ':'')+(c.transactions||[]).length+' लेन-देन</small></div><div class="right"><div class="amount">'+money(balance(c))+'</div><small>बकाया</small></div><div class="customer-actions"><button data-open="'+c.id+'">खाता खोलें</button><button class="danger admin-only" data-delete-card="'+c.id+'">डिलीट</button></div></div>').join(''):'<div class="empty">अभी कोई परिवार खाता नहीं है। पहला खाता जोड़ें।</div>';
 if(activeId)renderLedger();applyRole();
}
function current(){return db.customers.find(c=>c.id===activeId)}
function renderLedger(){
 const c=current();if(!c){activeId=null;$('#ledgerPanel').hidden=true;return}
 $('#ledgerTitle').textContent=c.name;$('#ledgerSubtitle').textContent=[c.phone,c.village].filter(Boolean).join(' · ')||'परिवार का संयुक्त खाता';$('#familyBalance').textContent=money(balance(c));
 const tx=[...(c.transactions||[])].reverse();
 $('#transactions').innerHTML=tx.length?tx.map(x=>'<div class="tx"><div><strong>'+(x.type==='udhaar'?'उधार':'जमा')+'</strong><small>'+esc(x.takenBy?'दवा लेने वाला: '+x.takenBy:'')+(x.note?' · '+esc(x.note):'')+(x.village?' · गाँव: '+esc(x.village):'')+' · तारीख: '+new Date(x.date).toLocaleDateString('hi-IN',{day:'2-digit',month:'2-digit',year:'numeric'})+' · समय: '+new Date(x.date).toLocaleTimeString('hi-IN',{hour:'2-digit',minute:'2-digit'})+'</small></div><strong class="'+(x.type==='udhaar'?'positive':'negative')+'">'+(x.type==='udhaar'?'+':'−')+money(x.amount)+'</strong></div>').join(''):'<div class="empty">अभी कोई लेन-देन नहीं है।</div>';
}
$('#role').addEventListener('change',e=>{currentRole=e.target.value;applyRole()});
$('#customerForm').addEventListener('submit',e=>{e.preventDefault();const name=$('#customerName').value.trim();if(!name)return;db.customers.push({id:id(),name,phone:$('#customerPhone').value.trim(),village:$('#customerVillage').value.trim(),transactions:[]});$('#customerForm').reset();persist()});
$('#customers').addEventListener('click',e=>{
 const open=e.target.closest('[data-open]');if(open){activeId=open.dataset.open;$('#ledgerPanel').hidden=false;renderLedger();$('#ledgerPanel').scrollIntoView({behavior:'smooth',block:'start'});return}
 const del=e.target.closest('[data-delete-card]');if(del&&currentRole==='admin'){const c=db.customers.find(x=>x.id===del.dataset.deleteCard);if(c&&confirm('क्या '+c.name+' का पूरा खाता और इतिहास डिलीट करना चाहते हैं?')){db.customers=db.customers.filter(x=>x.id!==c.id);if(activeId===c.id){activeId=null;$('#ledgerPanel').hidden=true}persist()}}
});
$('#search').addEventListener('input',render);
$('#transactionForm').addEventListener('submit',e=>{e.preventDefault();const c=current(),amount=Number($('#txAmount').value);if(!c||!Number.isFinite(amount)||amount<=0)return;c.transactions.push({id:id(),type:$('#txType').value,amount,note:$('#txNote').value.trim(),takenBy:$('#txTakenBy').value.trim(),village:$('#txVillage').value.trim(),date:new Date().toISOString()});$('#transactionForm').reset();persist()});
$('#closeLedger').addEventListener('click',()=>{activeId=null;$('#ledgerPanel').hidden=true});
$('#deleteCustomer').addEventListener('click',()=>{const c=current();if(!c||currentRole!=='admin')return;if(confirm('क्या आप '+c.name+' का पूरा खाता और सभी उधार/जमा लेन-देन डिलीट करना चाहते हैं?')){db.customers=db.customers.filter(x=>x.id!==activeId);activeId=null;$('#ledgerPanel').hidden=true;persist()}});
$('#backupBtn').addEventListener('click',()=>{const blob=new Blob([JSON.stringify({app:'KIPAL MEDICAL STORE',version:3,exportedAt:new Date().toISOString(),data:db},null,2)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='kipal-medical-store-backup.json';a.click();URL.revokeObjectURL(a.href)});
$('#restoreInput').addEventListener('change',async e=>{const f=e.target.files[0];if(!f)return;try{const x=JSON.parse(await f.text()),next=x.data||x;if(!Array.isArray(next.customers))throw Error('गलत फाइल');if(confirm('बैकअप डेटा इस मोबाइल में सेव करें?')){db=next;activeId=null;$('#ledgerPanel').hidden=true;persist();alert('बैकअप इस मोबाइल में सेव हो गया।')}}catch{alert('यह सही बैकअप JSON फाइल नहीं है।')}e.target.value=''});
function showUpdateButton(){const b=$('#updateBtn');if(b)b.hidden=false}
if('serviceWorker'in navigator){
 navigator.serviceWorker.addEventListener('controllerchange',()=>{if(refreshingAfterUpdate)return;refreshingAfterUpdate=true;window.location.reload()});
 window.addEventListener('load',async()=>{
  try{
   swRegistration=await navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'});
   if(swRegistration.waiting)swRegistration.waiting.postMessage({type:'SKIP_WAITING'});
   swRegistration.addEventListener('updatefound',()=>{const installing=swRegistration.installing;if(!installing)return;installing.addEventListener('statechange',()=>{if(installing.state==='installed')installing.postMessage({type:'SKIP_WAITING'})})});
   document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')swRegistration.update().catch(()=>{})});
   swRegistration.update().catch(()=>{});
  }catch(e){console.warn('App update check failed',e)}
 });
}
$('#updateBtn').addEventListener('click',()=>{
 if(swRegistration&&swRegistration.waiting){$('#updateBtn').textContent='अपडेट हो रहा है…';swRegistration.waiting.postMessage({type:'SKIP_WAITING'})}
 else if(swRegistration){swRegistration.update().then(()=>{if(swRegistration.waiting)showUpdateButton();else alert('आपका ऐप पहले से अपडेट है।')}).catch(()=>alert('अपडेट जाँच नहीं हो सकी। इंटरनेट जाँचें।'))}
});
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferredInstall=e;$('#installBtn').hidden=false});
$('#installBtn').addEventListener('click',async()=>{if(deferredInstall){deferredInstall.prompt();const choice=await deferredInstall.userChoice;deferredInstall=null;if(choice.outcome==='accepted')$('#installBtn').hidden=true;return}alert('Android: Chrome के ⋮ मेन्यू से Install app या Add to Home screen चुनें।')});
window.addEventListener('appinstalled',()=>{$('#installBtn').hidden=true;deferredInstall=null});
render();
