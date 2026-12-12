// saasAuto — MVP vanilla, persistance localStorage (cle saasauto_v1)
// state = {vehicles:[{id,immat,marque,modele,annee,echeances:{technique,assurance,vignette,vidange}}],
//          contracts:[{id,vehicleId,client,debut,fin,prix}],
//          inspections:{[contractId]:{remise:Insp, retour:Insp}},
//          finances:[{id,vehicleId,type:'revenu'|'depense',label,amount,date}]}
// Insp = {zones:{[zoneId]:{status:'ok'|'bad'|null,sev:1|2|3|null,photos:[{ts,label}]}},
//         signatures:{client:bool,agent:bool},signedAt:null,km,fuel}
const KEY = 'saasauto_v1';
const ZONES = [
  {id:'pcav',label:'Pare-choc avant',desc:'Regardez à hauteur de plaque, traces de frottement et capteurs.',x:95,y:18,w:170,h:58},
  {id:'capot',label:'Capot',desc:'Rayures, impacts de gravillons, enfoncements.',x:95,y:82,w:170,h:72},
  {id:'avgg',label:'Avant gauche',desc:'Aile avant gauche, rétroviseur, roue avant.',x:18,y:160,w:72,h:110},
  {id:'avd',label:'Avant droit',desc:'Aile avant droite, rétroviseur, roue avant.',x:270,y:160,w:72,h:110},
  {id:'hab',label:'Habitacle',desc:'Sièges, tableau de bord, écran, rangements.',x:95,y:160,w:170,h:140},
  {id:'arr',label:'Latéraux arrière',desc:'Portes arrière, roues arrière, bas de caisse.',x:55,y:306,w:250,h:78},
  {id:'coffre',label:'Coffre',desc:'Hayon, lunette arrière, intérieur du coffre.',x:95,y:390,w:170,h:62},
  {id:'pcar',label:'Pare-choc arrière',desc:'Bas de pare-choc, échappement, plaque arrière.',x:95,y:458,w:170,h:50}];
const SEV_LABEL = {1:'Rayure',2:'Bosse',3:'Éclat / casse'};
const ECH_LABEL = {technique:'Visite technique',assurance:'Assurance',vignette:'Vignette',vidange:'Vidange'};
const $ = id => document.getElementById(id);
const pad2 = n => String(n).padStart(2,'0');
const uid = p => p + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2,7);
function isoLocal(d){ return d.getFullYear()+'-'+pad2(d.getMonth()+1)+'-'+pad2(d.getDate()); }
function isoPlus(days){ const d=new Date(); d.setDate(d.getDate()+days); return isoLocal(d); }
function parseISODate(s){ if(!s) return null; const p=s.split('-').map(Number); return new Date(p[0],p[1]-1,p[2]||1); }
function daysUntil(s){ const t=parseISODate(s); if(!t) return null; const n=new Date(); n.setHours(0,0,0,0); return Math.round((t-n)/86400000); }
function fmtDate(s){ const d=parseISODate(s); return d ? pad2(d.getDate())+'/'+pad2(d.getMonth()+1)+'/'+d.getFullYear() : (s||'—'); }
function fmtDateTime(iso){ if(!iso) return ''; const d=new Date(iso); return d.toLocaleString('fr-FR',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}); }
function fmtMoney(n){ return Number(n||0).toLocaleString('fr-FR',{minimumFractionDigits:2,maximumFractionDigits:2})+' €'; }
function esc(s){ return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }

function emptyInsp(){
  const zones={}; ZONES.forEach(z=>zones[z.id]={status:null,sev:null,photos:[]});
  return {zones, signatures:{client:false,agent:false}, signedAt:null, km:'', fuel:''};
}
function seed(){
  const vid='veh-demo';
  return {
    vehicles:[{id:vid,immat:'AA-123-AA',marque:'Peugeot',modele:'208',annee:2023,
      echeances:{technique:isoPlus(20),assurance:isoPlus(45),vignette:isoPlus(10),vidange:isoPlus(90)}}],
    contracts:[{id:'ctr-demo',vehicleId:vid,client:'S. Martin',debut:isoPlus(0),fin:isoPlus(7),prix:520}],
    inspections:{},
    finances:[
      {id:uid('fin'),vehicleId:vid,type:'revenu',label:'Location S. Martin',amount:520,date:isoPlus(0)},
      {id:uid('fin'),vehicleId:vid,type:'revenu',label:'Location week-end',amount:340,date:isoPlus(-3)},
      {id:uid('fin'),vehicleId:vid,type:'depense',label:'Carburant',amount:80,date:isoPlus(-2)},
      {id:uid('fin'),vehicleId:vid,type:'depense',label:'Entretien',amount:120,date:isoPlus(-10)}]
  };
}
let state;
function load(){
  try{ const raw=localStorage.getItem(KEY); if(raw){ const p=JSON.parse(raw);
    if(p && Array.isArray(p.vehicles) && Array.isArray(p.contracts)) return p; } }catch(e){}
  return seed();
}
function save(){ localStorage.setItem(KEY, JSON.stringify(state)); }
state = load();

const ui = {
  remise:{contractId:(state.contracts[0]||{}).id||null, zoneIdx:0, mode:'A'},
  retour:{contractId:(state.contracts[0]||{}).id||null, zoneIdx:0, mode:'A'}
};
function getInsp(contractId, kind){
  if(!contractId) return null;
  if(!state.inspections[contractId]) state.inspections[contractId]={remise:emptyInsp(),retour:emptyInsp()};
  if(!state.inspections[contractId][kind]) state.inspections[contractId][kind]=emptyInsp();
  return state.inspections[contractId][kind];
}
function vehLabel(v){ return v.immat+' — '+(v.marque||'')+' '+(v.modele||''); }
function toast(msg){ const t=$('toast'); t.textContent=msg; t.classList.remove('hidden'); clearTimeout(t._h); t._h=setTimeout(()=>t.classList.add('hidden'),2600); }

/* ---------- Alertes J-30 ---------- */
function renderAlerts(){
  const items=[];
  state.vehicles.forEach(v=>{
    Object.keys(ECH_LABEL).forEach(k=>{
      const d=daysUntil(v.echeances && v.echeances[k]);
      if(d!==null && d>=0 && d<=30) items.push({d,label:ECH_LABEL[k],date:v.echeances[k],immat:v.immat});
    });
  });
  items.sort((a,b)=>a.d-b.d);
  $('alerts').innerHTML = items.length
    ? items.map(a=>'<div class="alert" role="alert">⚠ '+esc(a.label)+' : J-'+a.d+' (dans '+a.d+' jour(s)) — '+esc(a.immat)+' — échéance le '+fmtDate(a.date)+'</div>').join('')
    : '<div class="no-alert">Aucune alerte dans les 30 prochains jours.</div>';
}

/* ---------- Véhicules & contrats ---------- */
function fillVehicleSelect(sel, selectedId){
  sel.innerHTML = state.vehicles.map(v=>'<option value="'+esc(v.id)+'">'+esc(vehLabel(v))+'</option>').join('');
  if(selectedId && state.vehicles.some(v=>v.id===selectedId)) sel.value=selectedId;
}
function renderVehicles(selectedId){
  $('veh-list').innerHTML = state.vehicles.map(v=>{
    const e=v.echeances||{};
    return '<li><strong>'+esc(vehLabel(v))+'</strong> ('+esc(v.annee||'—')+') — Technique: '+fmtDate(e.technique)+' · Assurance: '+fmtDate(e.assurance)+' · Vignette: '+fmtDate(e.vignette)+' · Vidange: '+fmtDate(e.vidange)+'</li>';
  }).join('') || '<li>Aucun véhicule.</li>';
  fillVehicleSelect($('contract-vehicle'), selectedId);
  fillVehicleSelect($('fin-vehicle'), selectedId);
}
function renderContracts(){
  $('contract-list').innerHTML = state.contracts.map(c=>{
    const v=state.vehicles.find(x=>x.id===c.vehicleId);
    return '<li><strong>'+esc(c.client)+'</strong> — '+(v?esc(v.immat):'?')+' · '+fmtDate(c.debut)+' → '+fmtDate(c.fin)+' · '+fmtMoney(c.prix)+'</li>';
  }).join('') || '<li>Aucun contrat.</li>';
}
$('veh-form').addEventListener('submit', e=>{
  e.preventDefault();
  const immat=$('veh-immat').value.trim(); if(!immat){ toast('Immatriculation requise'); return; }
  const v={id:uid('veh'),immat,marque:$('veh-marque').value.trim(),modele:$('veh-modele').value.trim(),
    annee:$('veh-annee').value?Number($('veh-annee').value):'',
    echeances:{technique:$('veh-technique').value,assurance:$('veh-assurance').value,vignette:$('veh-vignette').value,vidange:$('veh-vidange').value}};
  state.vehicles.push(v); save(); renderVehicles(v.id); renderAlerts(); renderRent();
  e.target.reset(); toast('Véhicule '+immat+' créé');
});
$('contract-form').addEventListener('submit', e=>{
  e.preventDefault();
  const client=$('contract-client').value.trim(); if(!client){ toast('Client requis'); return; }
  const c={id:uid('ctr'),vehicleId:$('contract-vehicle').value,client,
    debut:$('contract-debut').value||isoPlus(0),fin:$('contract-fin').value||isoPlus(7),
    prix:parseFloat($('contract-prix').value)||0};
  state.contracts.push(c); save(); renderContracts();
  ui.remise.contractId=c.id; ui.retour.contractId=c.id; ui.remise.zoneIdx=0; ui.retour.zoneIdx=0;
  getInsp(c.id,'remise'); getInsp(c.id,'retour'); save();
  renderPanel('remise'); renderPanel('retour'); renderNewDamages();
  e.target.reset(); toast('Contrat créé pour '+client);
});

/* ---------- Rentabilité ---------- */
function renderRent(){
  let total=0;
  $('rent-body').innerHTML = state.vehicles.map(v=>{
    let rev=0, dep=0;
    state.finances.filter(f=>f.vehicleId===v.id).forEach(f=>{ if(f.type==='revenu') rev+=Number(f.amount)||0; else dep+=Number(f.amount)||0; });
    const net=rev-dep; total+=net;
    return '<tr data-vehicle-id="'+esc(v.id)+'"><td>'+esc(vehLabel(v))+'</td><td>'+fmtMoney(rev)+'</td><td>'+fmtMoney(dep)+'</td><td class="net">'+fmtMoney(net)+'</td></tr>';
  }).join('') || '<tr><td colspan="4">Aucun véhicule</td></tr>';
  $('rent-total').textContent='Total net (tous véhicules) : '+fmtMoney(total);
}
$('fin-form').addEventListener('submit', e=>{
  e.preventDefault();
  const amount=parseFloat($('fin-amount').value);
  if(isNaN(amount)){ toast('Montant requis'); return; }
  const type=$('fin-type').value;
  state.finances.push({id:uid('fin'),vehicleId:$('fin-vehicle').value,type,
    label:$('fin-label').value.trim()||(type==='revenu'?'Revenu':'Dépense'),amount,date:$('fin-date').value||isoPlus(0)});
  save(); renderRent();
  $('fin-label').value=''; $('fin-amount').value=''; $('fin-date').value='';
  toast((type==='revenu'?'Revenu':'Dépense')+' de '+fmtMoney(amount)+' ajouté');
});

/* ---------- État des lieux (composant commun remise/retour) ---------- */
const SHORT={avgg:'Avant G',avd:'Avant D',arr:'Arrière lat.',pcar:'Pare-choc arr.',pcav:'Pare-choc av.'};
function svgCars(insp, curIdx, mini){
  const body='<rect x="70" y="10" width="220" height="500" rx="70" fill="#fff" stroke="#94a3b8" stroke-width="3"/>';
  const zones=ZONES.map((z,i)=>{
    const s=insp.zones[z.id]||{status:null}; const sel=i===curIdx;
    const cls=['zone',s.status==='ok'?'done':s.status==='bad'?'bad':'',sel?'sel':''].join(' ');
    const mark=s.status==='bad'?' ⚠':s.status==='ok'?' ✓':'';
    return '<g class="'+cls+'" data-zone="'+z.id+'"><rect x="'+z.x+'" y="'+z.y+'" width="'+z.w+'" height="'+z.h+'" rx="14"/><text x="'+(z.x+z.w/2)+'" y="'+(z.y+z.h/2+4)+'" text-anchor="middle">'+esc(SHORT[z.id]||z.label)+mark+'</text></g>';
  }).join('');
  return '<svg class="'+(mini?'mini':'car')+'" viewBox="0 0 360 520" role="group" aria-label="Schéma véhicule cliquable">'+body+zones+'</svg>';
}
function panelHTML(kind){
  const pfx = kind==='remise' ? '' : 'ret-';
  const idAttr = name => ' id="'+pfx+name+'"';
  return ''
  +'<label>Contrat <select class="insp-contract" id="'+(kind==='remise'?'remise-contract':'retour-contract')+'">'
  + state.contracts.map(c=>'<option value="'+esc(c.id)+'">'+esc(c.client)+' — '+(state.vehicles.find(v=>v.id===c.vehicleId)?.immat||'?')+'</option>').join('')
  +'</select></label>'
  +'<div class="mode-switch" role="group" aria-label="Mode d\'affichage">'
  +'<button type="button" class="mode-btn" data-mode="A">A · Schéma</button>'
  +'<button type="button" class="mode-btn" data-mode="B">B · Guidé</button></div>'
  +'<div class="signed-banner"></div>'
  +'<div class="carwrap"></div>'
  +'<div class="dots"></div>'
  +'<h3 class="zone-title"'+idAttr('zone-title')+'></h3>'
  +'<p class="zone-sub"></p>'
  +'<div class="seg"><button type="button" class="btn-ok"'+idAttr('btn-ok')+'>✓ RAS</button>'
  +'<button type="button" class="btn-bad"'+idAttr('btn-bad')+'>⚠ Dommage</button></div>'
  +'<div class="chips sev-chips">'
  +'<button type="button" class="sev-btn" data-sev="1">Rayure</button>'
  +'<button type="button" class="sev-btn" data-sev="2">Bosse</button>'
  +'<button type="button" class="sev-btn" data-sev="3">Éclat / casse</button></div>'
  +'<div class="photos-row"><button type="button" class="btn-photo"'+idAttr('btn-photo')+'>📷 Photo démo horodatée</button>'
  +'<label class="photo-file-label">📁 Photo réelle<input type="file" class="photo-file" accept="image/*" capture="environment"></label></div>'
  +'<ul class="photo-list"></ul>'
  +'<div class="meta-inputs"><label>Kilométrage <input class="insp-km" placeholder="ex. 45210"></label>'
  +'<label>Carburant <input class="insp-fuel" placeholder="ex. 3/4"></label></div>'
  +'<div class="navrow"><button type="button" class="btn-prev">← Précédent</button>'
  +'<button type="button" class="btn-next pri"'+idAttr('btn-next')+'>Zone suivante →</button></div>'
  +'<button type="button" class="btn-sign cta"'+idAttr('btn-sign')+'>Signer l\'état des lieux</button>';
}
function renderPanel(kind){
  const panel=document.querySelector('.insp-panel[data-kind="'+kind+'"]'); if(!panel) return;
  const u=ui[kind];
  if(!u.contractId || !state.contracts.some(c=>c.id===u.contractId)) u.contractId=(state.contracts[0]||{}).id||null;
  if(!u.contractId){ panel.innerHTML='<p>Créez d\'abord un véhicule et un contrat.</p>'; return; }
  const insp=getInsp(u.contractId,kind); save();
  const wasEmpty = !panel.querySelector('.insp-contract');
  if(wasEmpty) panel.innerHTML=panelHTML(kind);
  const sel=panel.querySelector('.insp-contract');
  if(sel.options.length !== state.contracts.length) panel.innerHTML=panelHTML(kind);
  const sel2=panel.querySelector('.insp-contract'); sel2.value=u.contractId;
  panel.querySelectorAll('.mode-btn').forEach(b=>b.classList.toggle('on', b.dataset.mode===u.mode));
  const z=ZONES[u.zoneIdx], s=insp.zones[z.id];
  panel.querySelector('.carwrap').innerHTML = svgCars(insp,u.zoneIdx, u.mode==='B');
  panel.querySelector('.dots').innerHTML = u.mode==='B' ? ZONES.map((x,i)=>'<i class="'+(insp.zones[x.id].status?'done':i===u.zoneIdx?'cur':'')+'"></i>').join('') : '';
  panel.querySelector('.zone-title').textContent=z.label;
  panel.querySelector('.zone-sub').textContent='Zone '+(u.zoneIdx+1)+'/8 · '+z.desc+(s.status==='bad'?' · Dommage'+(s.sev?' ('+SEV_LABEL[s.sev]+')':'')+' signalé':s.status==='ok'?' · RAS':' · Touchez RAS ou Dommage');
  const ok=panel.querySelector('.btn-ok'), bad=panel.querySelector('.btn-bad');
  ok.className='btn-ok'+(s.status==='ok'?' on-ok':''); bad.className='btn-bad'+(s.status==='bad'?' on-bad':'');
  panel.querySelectorAll('.sev-btn').forEach(b=>b.classList.toggle('on', +b.dataset.sev===s.sev));
  panel.querySelector('.photo-list').innerHTML=(s.photos||[]).map(p=>'<li>📷 '+esc(p.label)+' — '+esc(fmtDateTime(p.ts))+' (horodatée)</li>').join('');
  const km=panel.querySelector('.insp-km'), fuel=panel.querySelector('.insp-fuel');
  if(document.activeElement!==km) km.value=insp.km||'';
  if(document.activeElement!==fuel) fuel.value=insp.fuel||'';
  panel.querySelector('.btn-next').textContent = u.zoneIdx===7 ? 'Dernière zone ✓' : 'Zone suivante →';
  panel.querySelector('.signed-banner').innerHTML = insp.signedAt
    ? '<div class="signed-status">État des lieux signé le '+esc(fmtDateTime(insp.signedAt))+'</div>' : '';
}
function mutatePanel(kind, fn){ const u=ui[kind]; const insp=getInsp(u.contractId,kind); if(!insp) return; fn(insp); save(); renderPanel(kind); renderNewDamages(); }
document.querySelectorAll('.insp-panel').forEach(panel=>{
  panel.addEventListener('click', e=>{
    const kind=panel.dataset.kind, u=ui[kind];
    const zoneEl=e.target.closest('[data-zone]');
    if(zoneEl){ u.zoneIdx=ZONES.findIndex(z=>z.id===zoneEl.dataset.zone); renderPanel(kind); return; }
    if(e.target.closest('.mode-btn')){ u.mode=e.target.closest('.mode-btn').dataset.mode; renderPanel(kind); return; }
    const insp=getInsp(u.contractId,kind); if(!insp) return;
    const zid=ZONES[u.zoneIdx].id;
    if(e.target.closest('.btn-ok')) mutatePanel(kind,i=>{ i.zones[zid].status='ok'; i.zones[zid].sev=null; });
    else if(e.target.closest('.btn-bad')) mutatePanel(kind,i=>{ i.zones[zid].status='bad'; if(!i.zones[zid].sev) i.zones[zid].sev=1; });
    else if(e.target.closest('.sev-btn')) mutatePanel(kind,i=>{ i.zones[zid].status='bad'; i.zones[zid].sev=+e.target.closest('.sev-btn').dataset.sev; });
    else if(e.target.closest('.btn-photo')) mutatePanel(kind,i=>{ i.zones[zid].photos.push({ts:new Date().toISOString(),label:'Photo démo horodatée'}); });
    else if(e.target.closest('.btn-next')){ u.zoneIdx=Math.min(7,u.zoneIdx+1); renderPanel(kind); }
    else if(e.target.closest('.btn-prev')){ u.zoneIdx=Math.max(0,u.zoneIdx-1); renderPanel(kind); }
    else if(e.target.closest('.btn-sign')) openSig(kind);
  });
  panel.addEventListener('change', e=>{
    const kind=panel.dataset.kind, u=ui[kind];
    if(e.target.classList.contains('insp-contract')){
      u.contractId=e.target.value; u.zoneIdx=0; renderPanel(kind); renderNewDamages(); return;
    }
    const insp=getInsp(u.contractId,kind); if(!insp) return;
    if(e.target.classList.contains('insp-km')){ insp.km=e.target.value; save(); }
    if(e.target.classList.contains('insp-fuel')){ insp.fuel=e.target.value; save(); }
    if(e.target.classList.contains('photo-file') && e.target.files && e.target.files[0]){
      const f=e.target.files[0], zid=ZONES[u.zoneIdx].id;
      mutatePanel(kind,i=>{ i.zones[zid].photos.push({ts:new Date().toISOString(),label:f.name}); });
    }
  });
});

/* ---------- Nouveaux dommages (retour vs remise) ---------- */
function renderNewDamages(){
  const cid=ui.retour.contractId; const box=$('new-damages'); if(!box) return;
  if(!cid){ box.innerHTML='<p>Aucun contrat sélectionné au retour.</p>'; return; }
  const rem=getInsp(cid,'remise'), ret=getInsp(cid,'retour');
  const items=[];
  ZONES.forEach(z=>{
    const r=rem.zones[z.id], t=ret.zones[z.id];
    if(t.status==='bad' && (!r || r.status!=='bad' || (t.sev||0)>(r.sev||0)))
      items.push(z.label+' — '+(SEV_LABEL[t.sev]||'Dommage')+(r && r.status==='bad'?' (sévérité augmentée)':' (nouveau)'));
  });
  box.innerHTML = items.length ? '<ul>'+items.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>'
    : '<p>Aucun nouveau dommage pour le moment.</p>';
}

/* ---------- Signature (client puis agent) ---------- */
let sigKind=null, sigStep='client';
const padEl=$('sig-pad'), pctx=padEl.getContext('2d');
pctx.lineWidth=3; pctx.lineCap='round'; pctx.strokeStyle='#0f172a';
let drawing=false;
function padPos(e){ const r=padEl.getBoundingClientRect(); return [(e.clientX-r.left)*padEl.width/r.width,(e.clientY-r.top)*padEl.height/r.height]; }
padEl.addEventListener('pointerdown',e=>{ drawing=true; pctx.beginPath(); const[x,y]=padPos(e); pctx.moveTo(x,y); padEl.setPointerCapture(e.pointerId); });
padEl.addEventListener('pointermove',e=>{ if(!drawing) return; const[x,y]=padPos(e); pctx.lineTo(x,y); pctx.stroke(); });
padEl.addEventListener('pointerup',()=>drawing=false);
padEl.addEventListener('pointercancel',()=>drawing=false);
function clearPad(){ pctx.clearRect(0,0,padEl.width,padEl.height); }
function updateSigUI(){
  const c=state.contracts.find(x=>x.id===ui[sigKind].contractId);
  $('sig-title').textContent = sigStep==='client' ? 'Signature du client' : 'Signature de l’agent';
  $('sig-who').textContent = sigStep==='client'
    ? 'Client : '+(c?c.client:'')+' — signez dans le cadre ci-dessous.'
    : 'Agent — signez dans le cadre ci-dessous pour valider l’état des lieux.';
}
function openSig(kind){
  sigKind=kind; sigStep='client'; updateSigUI(); clearPad();
  $('sig-modal').classList.remove('hidden');
}
$('sig-clear').addEventListener('click', clearPad);
$('sig-cancel').addEventListener('click', ()=>{ $('sig-modal').classList.add('hidden'); });
$('sig-ok').addEventListener('click', ()=>{
  const insp=getInsp(ui[sigKind].contractId, sigKind); if(!insp) return;
  if(sigStep==='client'){ insp.signatures.client=true; sigStep='agent'; save(); updateSigUI(); clearPad(); return; }
  insp.signatures.agent=true; insp.signedAt=new Date().toISOString(); save();
  $('sig-modal').classList.add('hidden');
  renderPanel(sigKind); renderNewDamages();
  toast('État des lieux signé et horodaté');
});

/* ---------- Init / reset ---------- */
function renderAll(){
  renderAlerts(); renderVehicles(); renderContracts(); renderRent();
  ['remise','retour'].forEach(kind=>{
    const panel=document.querySelector('.insp-panel[data-kind="'+kind+'"]');
    panel.innerHTML=panelHTML(kind); renderPanel(kind);
  });
  renderNewDamages();
}
$('reset-data').addEventListener('click', ()=>{
  localStorage.removeItem(KEY); state=seed(); save();
  ui.remise={contractId:(state.contracts[0]||{}).id||null,zoneIdx:0,mode:'A'};
  ui.retour={contractId:(state.contracts[0]||{}).id||null,zoneIdx:0,mode:'A'};
  renderAll(); toast('Données démo réinitialisées');
});
save(); renderAll();
