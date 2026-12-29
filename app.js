const $=s=>document.querySelector(s);
const money=n=>'₹'+Number(n||0).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
const KEY='kipal-medical-store-v1',DEVICE_KEY='kipal-device-id-v1',PENDING_KEY='kipal-sync-pending';
const SUPABASE_URL='https://gqdwsfvuywridudirjuz.supabase.co';
const SUPABASE_KEY='sb_publishable_6oVRJQ8jxS5AhrFXOgpBmQ_MNNaTWGN';
const client=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY);
let db=load(),activeId=null,deferredInstall=null,currentRole=null,currentDevice=getDeviceId(),syncChannel=null,syncBusy=false;
function load(){try{return JSON.parse(localStorage.getItem(KEY))||{customers:[]}}catch{return{customers:[]}}}
function getDeviceId(){let v=localStorage.getItem(DEVICE_KEY);if(!v){v=crypto.randomUUID();localStorage.setItem(DEVICE_KEY,v)}return v}
function setStatus(s){$('#syncStatus').textContent=s}
function id(){return Date.now().toString(36)+Math.random().toString(36).slice(2,7)}
function balance(c){return(c.transactions||[]).reduce((s,t)=>s+(t.type==='udhaar'?Number(t.amount):-Number(t.amount)),0)}
function totals(){let due=0,paid=0,bal=0;db.customers.forEach(c=>(c.transactions||[]).forEach(t=>{if(t.type==='udhaar')due+=Number(t.amount);else paid+=Number(t.amount)}));db.customers.forEach(c=>bal+=balance(c));return{due,paid,bal}}
function render(){const t=totals();$('#totalDue').textContent=money(t.due);$('#totalPaid').textContent=money(t.paid);$('#totalBalance').textContent=money(t.bal);const q=$('#search').value.trim().toLowerCase();const list=db.customers.filter(c=>[c.name,c.phone,c.village].some(v=>String(v||'').toLowerCase().includes(q)));$('#customers').innerHTML=list.length?list.map(c=>{const b=balance(c);return '<div class="customer"><div><strong>'+esc(c.name)+'</strong><small>'+(c.phone?esc(c.phone)+' · ':'')+(c.village?esc(c.village)+' · ':'')+(c.transactions||[]).length+' लेन-देन</small></div><div class="right"><div class="amount">'+money(b)+'</div><small>बकाया</small></div><div class="customer-actions"><button data-open="'+c.id+'">खाता खोलें</button><button class="danger admin-only" data-delete-card="'+c.id+'">डिलीट</button></div></div>'}).join(''):'<div class="empty">अभी कोई परिवार खाता नहीं है। पहला खाता जोड़ें।</div>';if(activeId)renderLedger();applyRole()}
function esc(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function applyRole(){document.querySelectorAll('.admin-only').forEach(x=>x.hidden=currentRole!=='admin')}
function mergeStoreData(remote,local){
  const result={customers:[]},map=new Map();
  for(const c of [...(remote?.customers||[]),...(local?.customers||[])]){
    if(!c||!c.id)continue;
    const previous=map.get(c.id);
    if(!previous){map.set(c.id,{...c,transactions:[...(c.transactions||[])]});continue}
    const tx=new Map();
    for(const t of [...(previous.transactions||[]),...(c.transactions||[])])if(t&&t.id)tx.set(t.id,t);
    map.set(c.id,{...previous,...c,transactions:[...tx.values()]});
  }
  result.customers=[...map.values()];
  return result;
}
async function persist(){
  localStorage.setItem(KEY,JSON.stringify(db));
  localStorage.setItem(PENDING_KEY,'1');
  render();
  if(!navigator.onLine){setStatus('ऑफलाइन — सेव है, इंटरनेट आते ही सिंक होगा');return}
  await syncPending();
}
async function syncPending(){
  if(syncBusy||!navigator.onLine)return;
  const {data:{session}}=await client.auth.getSession();
  if(!session){setStatus('लॉगिन आवश्यक');return}
  syncBusy=true;setStatus('डेटा सिंक हो रहा है…');
  try{
    const {data:remote,error:readError}=await client.from('shared_store').select('data,initialized').eq('id',1).single();
    if(readError)throw readError;
    if(remote.initialized)db=mergeStoreData(remote.data,db);
    localStorage.setItem(KEY,JSON.stringify(db));
    const {error}=await client.rpc('save_store_data',{p_data:db,p_device_id:currentDevice});
    if(error)throw error;
    localStorage.removeItem(PENDING_KEY);
    render();
    setStatus('सिंक पूरा · ऑनलाइन');
  }catch(e){setStatus('सिंक नहीं हुआ: '+(e.message||'जाँच करें'))}
  finally{syncBusy=false}
}
async function pullRemote(){
  const {data,error}=await client.from('shared_store').select('data,initialized,updated_at').eq('id',1).single();
  if(error)throw error;
  if(data.initialized){
    if(localStorage.getItem(PENDING_KEY)){
      db=mergeStoreData(data.data,db);
      localStorage.setItem(KEY,JSON.stringify(db));
      await syncPending();
    }else{
      db=data.data&&Array.isArray(data.data.customers)?data.data:{customers:[]};
      localStorage.setItem(KEY,JSON.stringify(db));
      render();
    }
  }else if(currentRole==='admin'&&db.customers.length){
    await syncPending();
  }else{
    db={customers:[]};localStorage.setItem(KEY,JSON.stringify(db));render();
  }
  setStatus('सिंक पूरा · ऑनलाइन');
}
function subscribe(){
  if(syncChannel)client.removeChannel(syncChannel);
  syncChannel=client.channel('shared-store-changes').on('postgres_changes',{event:'UPDATE',schema:'public',table:'shared_store',filter:'id=eq.1'},payload=>{
    if(!payload.new||!payload.new.initialized)return;
    if(localStorage.getItem(PENDING_KEY)){
      db=mergeStoreData(payload.new.data||{customers:[]},db);
      localStorage.setItem(KEY,JSON.stringify(db));
      syncPending();
    }else{
      db=payload.new.data||{customers:[]};
      localStorage.setItem(KEY,JSON.stringify(db));
      activeId=null;$('#ledgerPanel').hidden=true;render();
      setStatus('दूसरे डिवाइस से अपडेट मिला');
    }
  }).subscribe();
}
async function enterApp(session){
  if(!session)throw new Error('लॉगिन सत्र नहीं मिला। दोबारा लॉगिन करें।');
  $('#authPanel').hidden=true;
  $('#appArea').hidden=false;
  $('#role').value='admin';
  $('#role').disabled=true;
  $('#role').closest('label').hidden=true;
  try{
    const {data:device,error:deviceError}=await client.rpc('register_store_device',{p_device_id:currentDevice});
    if(deviceError)throw deviceError;
    currentRole='admin';
    const slot=device&&device[0]?device[0].slot:'?';
    $('#userRole').textContent='Admin (डिवाइस '+slot+')';
    applyRole();
    await pullRemote();
    subscribe();
    $('#authMessage').textContent='';
  }catch(error){
    $('#appArea').hidden=true;
    $('#authPanel').hidden=false;
    const message=error&&error.message?error.message:String(error);
    $('#authMessage').textContent='Gmail लॉगिन सफल है, लेकिन Admin डिवाइस सेटअप पूरा नहीं हुआ: '+message+'। Supabase में supabase-setup.sql चलाना आवश्यक हो सकता है।';
    throw error;
  }
}
client.auth.onAuthStateChange((event,session)=>{if(event==='SIGNED_OUT'){currentRole=null;$('#authPanel').hidden=false;$('#appArea').hidden=true;if(syncChannel){client.removeChannel(syncChannel);syncChannel=null}}});
$('#authForm').addEventListener('submit',async e=>{e.preventDefault();const email=$('#authEmail').value.trim().toLowerCase();if(!email){$('#authMessage').textContent='सही Gmail ID भरें।';return}const button=$('#loginBtn');button.disabled=true;$('#authMessage').textContent='लॉगिन हो रहा है…';try{const {data,error}=await client.auth.signInWithPassword({email,password:$('#authPassword').value});if(error)throw error;await enterApp(data.session)}catch(error){if(!$('#authMessage').textContent.startsWith('Gmail लॉगिन सफल'))$('#authMessage').textContent='लॉगिन नहीं हुआ: '+(error.message||String(error));}finally{button.disabled=false}});
const AUTH_COOLDOWN_KEY='kipal-auth-cooldown-until';
let authCooldownTimer=null;
function startAuthCooldown(seconds=60){
  const until=Date.now()+Math.max(1,seconds)*1000;
  localStorage.setItem(AUTH_COOLDOWN_KEY,String(until));
  const signup=$('#signupBtn'),resend=$('#resendEmailBtn');
  if(authCooldownTimer)clearInterval(authCooldownTimer);
  const tick=()=>{
    const left=Math.ceil((Number(localStorage.getItem(AUTH_COOLDOWN_KEY)||0)-Date.now())/1000);
    if(left<=0){
      clearInterval(authCooldownTimer);authCooldownTimer=null;
      localStorage.removeItem(AUTH_COOLDOWN_KEY);
      signup.disabled=false;signup.textContent='पहला Admin अकाउंट बनाएँ / Sign Up';
      resend.disabled=false;resend.textContent='सत्यापन ईमेल दोबारा भेजें';
      return;
    }
    signup.disabled=true;signup.textContent='कृपया '+left+' सेकंड रुकें';
    resend.disabled=true;resend.textContent='ईमेल दोबारा भेजें ('+left+' सेकंड)';
  };
  tick();authCooldownTimer=setInterval(tick,1000);
}
function authRateLimitSeconds(error){
  const message=String(error?.message||error||'');
  const match=message.match(/after\\s+(\\d+)\\s+seconds?/i);
  return match?Math.max(60,Number(match[1])+2):(/security purposes|rate.?limit|too many requests/i.test(message)?60:0);
}
$('#signupBtn').addEventListener('click',async()=>{const email=$('#authEmail').value.trim().toLowerCase(),password=$('#authPassword').value;if(!email||!email.includes('@')||password.length<6){$('#authMessage').textContent='सही Gmail ID और कम से कम 6 अक्षर का पासवर्ड भरें।';return}const button=$('#signupBtn');button.disabled=true;$('#authMessage').textContent='Admin अकाउंट बनाया जा रहा है…';try{const {data,error}=await client.auth.signUp({email,password});if(error)throw error;if(data.session){await enterApp(data.session)}else{$('#authMessage').textContent='अकाउंट बन गया। Gmail में सत्यापन लिंक देखें। ईमेल न मिले तो नीचे दोबारा भेजें दबाएँ।';$('#resendEmailBtn').hidden=false}}catch(error){const wait=authRateLimitSeconds(error);if(wait){startAuthCooldown(wait);$('#authMessage').textContent='Supabase की सुरक्षा के कारण कुछ देर रोक लगी है। कृपया '+wait+' सेकंड प्रतीक्षा करें; इस दौरान दोबारा क्लिक न करें।'}else{$('#authMessage').textContent='अकाउंट नहीं बना: '+(error.message||String(error))}}finally{if(!localStorage.getItem(AUTH_COOLDOWN_KEY))button.disabled=false}});
$('#resendEmailBtn').addEventListener('click',async()=>{const email=$('#authEmail').value.trim().toLowerCase();if(!email){$('#authMessage').textContent='पहले वही Gmail ID भरें जिससे अकाउंट बनाया था।';return}const button=$('#resendEmailBtn');button.disabled=true;$('#authMessage').textContent='सत्यापन ईमेल दोबारा भेजा जा रहा है…';try{const {error}=await client.auth.resend({type:'signup',email,options:{emailRedirectTo:window.location.origin+window.location.pathname}});if(error)throw error;$('#authMessage').textContent='सत्यापन ईमेल दोबारा भेज दिया गया। Gmail के Inbox, Spam और Promotions फ़ोल्डर देखें।';}catch(error){const wait=authRateLimitSeconds(error);if(wait){startAuthCooldown(wait);$('#authMessage').textContent='सुरक्षा सीमा के कारण ईमेल भेजने पर अस्थायी रोक है। '+wait+' सेकंड प्रतीक्षा करें, फिर एक बार प्रयास करें।'}else{$('#authMessage').textContent='ईमेल दोबारा नहीं भेजा गया: '+(error.message||String(error));}}finally{if(!localStorage.getItem(AUTH_COOLDOWN_KEY))button.disabled=false}});
if(Number(localStorage.getItem(AUTH_COOLDOWN_KEY)||0)>Date.now())startAuthCooldown(Math.ceil((Number(localStorage.getItem(AUTH_COOLDOWN_KEY))-Date.now())/1000));
$('#logoutBtn').addEventListener('click',async()=>{await client.auth.signOut()});
$('#customerForm').addEventListener('submit',e=>{e.preventDefault();const name=$('#customerName').value.trim();if(!name)return;db.customers.push({id:id(),name,phone:$('#customerPhone').value.trim(),village:$('#customerVillage').value.trim(),transactions:[]});$('#customerForm').reset();persist()});
$('#customers').addEventListener('click',e=>{const open=e.target.closest('[data-open]');if(open){activeId=open.dataset.open;$('#ledgerPanel').hidden=false;renderLedger();$('#ledgerPanel').scrollIntoView({behavior:'smooth',block:'start'});return}const del=e.target.closest('[data-delete-card]');if(del&&currentRole==='admin'){const c=db.customers.find(x=>x.id===del.dataset.deleteCard);if(c&&confirm('क्या '+c.name+' का पूरा खाता और इतिहास डिलीट करना चाहते हैं?')){db.customers=db.customers.filter(x=>x.id!==c.id);if(activeId===c.id){activeId=null;$('#ledgerPanel').hidden=true}persist()}}});
$('#search').addEventListener('input',render);
function current(){return db.customers.find(c=>c.id===activeId)}
function renderLedger(){const c=current();if(!c){activeId=null;$('#ledgerPanel').hidden=true;return}$('#ledgerTitle').textContent=c.name;$('#ledgerSubtitle').textContent=[c.phone,c.village].filter(Boolean).join(' · ')||'परिवार का संयुक्त खाता';$('#familyBalance').textContent=money(balance(c));const tx=[...(c.transactions||[])].reverse();$('#transactions').innerHTML=tx.length?tx.map(x=>'<div class="tx"><div><strong>'+(x.type==='udhaar'?'उधार':'जमा')+'</strong><small>'+esc(x.note||'कोई विवरण नहीं')+(x.village?' · गाँव: '+esc(x.village):'')+' · '+new Date(x.date).toLocaleString('hi-IN')+'</small></div><strong class="'+(x.type==='udhaar'?'positive':'negative')+'">'+(x.type==='udhaar'?'+':'−')+money(x.amount)+'</strong></div>').join(''):'<div class="empty">अभी कोई लेन-देन नहीं है।</div>'}
$('#transactionForm').addEventListener('submit',e=>{e.preventDefault();const c=current(),amount=Number($('#txAmount').value);if(!c||!Number.isFinite(amount)||amount<=0)return;c.transactions.push({id:id(),type:$('#txType').value,amount,note:$('#txNote').value.trim(),village:$('#txVillage').value.trim(),date:new Date().toISOString()});$('#transactionForm').reset();persist()});
$('#closeLedger').addEventListener('click',()=>{activeId=null;$('#ledgerPanel').hidden=true});
$('#deleteCustomer').addEventListener('click',()=>{const c=current();if(!c||currentRole!=='admin')return;if(confirm('क्या आप '+c.name+' का पूरा खाता और सभी उधार/जमा लेन-देन हमेशा के लिए डिलीट करना चाहते हैं?')){db.customers=db.customers.filter(x=>x.id!==activeId);activeId=null;$('#ledgerPanel').hidden=true;persist()}});
$('#backupBtn').addEventListener('click',()=>{const blob=new Blob([JSON.stringify({app:'KIPAL MEDICAL STORE',version:2,exportedAt:new Date().toISOString(),data:db},null,2)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='kipal-medical-store-backup.json';a.click();URL.revokeObjectURL(a.href)});
$('#restoreInput').addEventListener('change',async e=>{const f=e.target.files[0];if(!f)return;try{const x=JSON.parse(await f.text()),next=x.data||x;if(!Array.isArray(next.customers))throw Error('गलत फाइल');if(confirm('मौजूदा डेटा की जगह बैकअप डेटा लाएँ और दोनों डिवाइस पर सिंक करें?')){db=next;activeId=null;$('#ledgerPanel').hidden=true;await persist();alert('बैकअप सेव और सिंक के लिए भेज दिया गया।')}}catch{alert('यह सही बैकअप JSON फाइल नहीं है।')}e.target.value=''});
window.addEventListener('online',async()=>{if($('#appArea').hidden===false){try{await pullRemote();subscribe();if(localStorage.getItem(PENDING_KEY))await syncPending()}catch(e){setStatus('दोबारा सिंक नहीं हुआ: '+(e.message||'इंटरनेट जाँचें'))}}});
window.addEventListener('offline',()=>setStatus('ऑफलाइन — बदलाव डिवाइस में सेव, इंटरनेट आते ही सिंक होगा'));
document.addEventListener('visibilitychange',async()=>{if(document.visibilityState==='visible'&&navigator.onLine&&!$('#appArea').hidden){try{if(localStorage.getItem(PENDING_KEY))await syncPending();else await pullRemote()}catch(e){setStatus('सिंक जाँच नहीं हो सकी')}}});
setInterval(()=>{if(navigator.onLine&&!$('#appArea').hidden&&!syncBusy){if(localStorage.getItem(PENDING_KEY))syncPending();else pullRemote().catch(()=>{})}},15000);
let swRegistration=null,refreshingAfterUpdate=false;
function showUpdateButton(){const b=$('#updateBtn');if(b)b.hidden=false}
if('serviceWorker'in navigator){
  navigator.serviceWorker.addEventListener('controllerchange',()=>{
    if(refreshingAfterUpdate)return;
    refreshingAfterUpdate=true;
    window.location.reload();
  });
  window.addEventListener('load',async()=>{
    try{
      swRegistration=await navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'});
      const checkWaiting=()=>{
        if(swRegistration.waiting)swRegistration.waiting.postMessage({type:'SKIP_WAITING'});
      };
      checkWaiting();
      swRegistration.addEventListener('updatefound',()=>{
        const installing=swRegistration.installing;
        if(!installing)return;
        installing.addEventListener('statechange',()=>{
          if(installing.state==='installed'){
            installing.postMessage({type:'SKIP_WAITING'});
          }
        });
      });
      document.addEventListener('visibilitychange',()=>{
        if(document.visibilityState==='visible')swRegistration.update().catch(()=>{});
      });
      swRegistration.update().catch(()=>{});
    }catch(e){console.warn('App update check failed',e)}
  });
}
$('#updateBtn').addEventListener('click',()=>{
  if(swRegistration&&swRegistration.waiting){
    $('#updateBtn').textContent='अपडेट हो रहा है…';
    swRegistration.waiting.postMessage({type:'SKIP_WAITING'});
  }else if(swRegistration){
    swRegistration.update().then(()=>{
      if(swRegistration.waiting)showUpdateButton();
      else alert('आपका ऐप पहले से अपडेट है।');
    }).catch(()=>alert('अपडेट जाँच नहीं हो सकी। इंटरनेट जाँचें।'));
  }
});
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferredInstall=e;$('#installBtn').hidden=false});
$('#installBtn').addEventListener('click',async()=>{if(deferredInstall){deferredInstall.prompt();const choice=await deferredInstall.userChoice;deferredInstall=null;if(choice.outcome==='accepted')$('#installBtn').hidden=true;return}alert('Android: Chrome के ⋮ मेन्यू से Install app या Add to Home screen चुनें।')});
window.addEventListener('appinstalled',()=>{$('#installBtn').hidden=true;deferredInstall=null});
(async()=>{const {data:{session}}=await client.auth.getSession();if(session)await enterApp(session)})();
