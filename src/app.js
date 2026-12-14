'use strict';
/* ---------- helpers ---------- */
const $=(s)=>document.querySelector(s);
function h(tag,props,...kids){const e=document.createElement(tag);props=props||{};
  for(const[k,v]of Object.entries(props)){if(v==null||v===false||k==='value'||k==='checked')continue;
    if(k==='class')e.className=v;else if(k.startsWith('on'))e.addEventListener(k.slice(2).toLowerCase(),v);else if(v===true)e.setAttribute(k,'');else e.setAttribute(k,v)}
  kids.flat(9).forEach(c=>{if(c==null||c===false)return;e.append(c.nodeType?c:document.createTextNode(String(c)))});
  if('value'in props&&props.value!=null)e.value=props.value;if('checked'in props)e.checked=!!props.checked;return e}
const LS={get(k){try{return localStorage.getItem(k)}catch(e){return null}},set(k,v){try{localStorage.setItem(k,v)}catch(e){}},del(k){try{localStorage.removeItem(k)}catch(e){}}};
const SS={get(k){try{return sessionStorage.getItem(k)}catch(e){return null}},set(k,v){try{sessionStorage.setItem(k,v)}catch(e){}},del(k){try{sessionStorage.removeItem(k)}catch(e){}}};
const S={lang:LS.get('lang')||'en',settings:null,lib:[],plans:[],ins:[],trash:[],audit:[],members:[],me:null,lists:{id:'lists',customers:[]}};
const L=(en,ar)=>S.lang==='ar'?ar:en;
const THEME_KEY='aql-theme';
function applyTheme(){document.documentElement.dataset.theme=LS.get(THEME_KEY)||'light'}
function themeButton(){return h('button',{class:'btn ghost s',type:'button',onClick:()=>{const n=(LS.get(THEME_KEY)||'light')==='dark'?'light':'dark';LS.set(THEME_KEY,n);applyTheme();render()}},(LS.get(THEME_KEY)||'light')==='dark'?'☀️':'🌙 '+L('Dark mode','الوضع الداكن'))}
function voiceButton(target){return h('button',{type:'button',class:'btn s voice-btn',onClick:()=>{const SR=window.SpeechRecognition||window.webkitSpeechRecognition;if(!SR){alert(L('Voice input is not supported in this browser. Try Chrome and allow microphone access.','الإملاء الصوتي غير مدعوم في هذا المتصفح. جرّب Chrome واسمح باستخدام الميكروفون.'));return}const r=new SR();r.lang=S.lang==='ar'?'ar-EG':'en-US';r.interimResults=false;r.onresult=e=>{const text=e.results[0][0].transcript;target.value+=(target.value?' ':'')+text;target.dispatchEvent(new Event('input',{bubbles:true}))};r.onerror=()=>alert(L('Microphone error. Check browser permission.','حدث خطأ بالميكروفون. راجع أذونات المتصفح.'));r.start()}},'🎙 '+L('Speak','تحدث'))}

const uid=(n=5)=>Math.random().toString(36).slice(2,2+n);
const nowLocal=()=>{const d=new Date();d.setMinutes(d.getMinutes()-d.getTimezoneOffset());return d.toISOString().slice(0,16)};
const insId=()=>{const d=new Date(),p=x=>String(x).padStart(2,'0');return`INS-${String(d.getFullYear()).slice(2)}${p(d.getMonth()+1)}${p(d.getDate())}-${uid().toUpperCase()}`};
const norm=s=>String(s||'').toLowerCase().replace(/[^a-z0-9\u0600-\u06ff]/g,'');
const num=v=>Number(v)||0;
const EDIT=['draft','in_progress'];
const SEV=['critical','major','minor'];
const GT=['jacket','trousers','vest','shorts','suit'],SINGLE=['jacket','trousers','vest','shorts'];
const gL={jacket:['Jacket','جاكيت'],trousers:['Trousers','بنطلون'],vest:['Vest','فيست'],shorts:['Shorts','شورت'],suit:['Suit','بدلة'],both:['Suit','بدلة']};
const gName=t=>L(...(gL[t]||[t||'',t||'']));
const garmentsOf=t=>(t==='suit'||t==='both')?['jacket','trousers']:[t];
const pack=i=>num(i.orderQty)>0&&num(i.actualQty)>0?Math.round(num(i.actualQty)/num(i.orderQty)*100)+'%':'';
function migratePhotos(o){if(!o.defPhotos){o.defPhotos=[];(o.defs||[]).forEach(d=>{(d.photos||[]).forEach(p=>o.defPhotos.push({p,defId:d.id}));d.photos=[]})}return o}
function mapDefPhotos(i){const gs=garmentsOf(i.garmentType),defs=(i.defs||[]).filter(d=>gs.includes(d.garment)),seq=[];defs.forEach(d=>{const n=Math.max(0,num(d.pieces));for(let k=0;k<n;k++)seq.push(d)});let k=0;
  return(i.defPhotos||[]).map(ph=>{const d=ph.defId?defs.find(x=>x.id===ph.defId):(seq[k++]||null);return{p:ph.p,name:d?defNm(d):'',sev:d?d.severity:'',auto:!ph.defId,defId:d?d.id:''}})}
function padPages(arr,min){const pages=Math.max(num(min),Math.ceil(arr.length/15));return arr.concat(Array(pages*15-arr.length).fill(null))}
const sevL={critical:['Critical','حرج'],major:['Major','رئيسي'],minor:['Minor','ثانوي']};
const stL=s=>({draft:L('Draft','مسودة'),in_progress:L('In progress','قيد التنفيذ'),pending_review:L('Pending review','بانتظار المراجعة'),approved:L('Approved','معتمد'),rejected:L('Rejected','مرفوض')})[s]||s;
/* ---------- storage (IndexedDB, this device only) ---------- */
const DB={db:null,
  open(){return new Promise((res,rej)=>{const r=indexedDB.open('aql-inspection',3);r.onupgradeneeded=()=>{['kv','library','plans','inspections','comparisons','cmpfiles','files','filedata'].forEach(s=>{if(!r.result.objectStoreNames.contains(s))r.result.createObjectStore(s,{keyPath:'id'})})};r.onsuccess=()=>{this.db=r.result;res()};r.onerror=()=>rej(r.error)})},
  tx(s,m,f){return new Promise((res,rej)=>{const t=this.db.transaction(s,m);let r;try{r=f(t.objectStore(s))}catch(e){return rej(e)}t.oncomplete=()=>res(r&&r.result);t.onerror=()=>rej(t.error);t.onabort=()=>rej(t.error)})},
  all(s){return this.tx(s,'readonly',st=>st.getAll())},get(s,id){return this.tx(s,'readonly',st=>st.get(id))},keys(s){return this.tx(s,'readonly',st=>st.getAllKeys())},rev:0,own:0,noTomb:false,noKick:false,noDirty:false,
  dirty:(()=>{try{return new Map(Object.entries(JSON.parse(localStorage.getItem('aql-dirty-v1')||'{}')))}catch(e){return new Map()}})(),
  markDirty(s,id){const k=s+'/'+id;this.dirty.set(k,(this.dirty.get(k)||0)+1);clearTimeout(this._dt);this._dt=setTimeout(()=>this.saveDirty(),300)},
  saveDirty(){try{localStorage.setItem('aql-dirty-v1',JSON.stringify(Object.fromEntries(this.dirty)))}catch(e){}},

  put(s,o){DB.rev++;if(!DB.noDirty&&o&&(s==='inspections'||s==='library'||s==='plans'||(s==='kv'&&(o.id==='settings'||o.id==='lists'||String(o.id).startsWith('inspset_')||String(o.id).startsWith('cust_')||String(o.id).startsWith('dlm_')||String(o.id).startsWith('ship_')||String(o.id).startsWith('ualesson_')||String(o.id).startsWith('shiplayout_')))))DB.markDirty(s,o.id);if(!DB.noKick&&(s==='inspections'||s==='library'||s==='plans'||(s==='kv'&&o&&(o.id==='settings'||o.id==='lists'||String(o.id).startsWith('inspset_')||String(o.id).startsWith('cust_')||String(o.id).startsWith('dlm_')||String(o.id).startsWith('ship_')||String(o.id).startsWith('ualesson_')||String(o.id).startsWith('shiplayout_')))))cloudKick();return this.tx(s,'readwrite',st=>st.put(o))},clear(s){return this.tx(s,'readwrite',st=>st.clear())},del(s,id){DB.rev++;if(!DB.noKick&&['library','plans','inspections'].includes(s))cloudKick();return this.tx(s,'readwrite',st=>st.delete(id)).then(async r=>{if(!DB.noTomb&&['library','plans','inspections'].includes(s)){try{const m=(await DB.get('kv','syncmeta'))||{id:'syncmeta',ws:'',h:{},s:{},tomb:{},aud:{}};m.tomb=m.tomb||{};m.tomb[s+'/'+id]=Date.now();await DB.put('kv',m)}catch(e){}}return r})}};
const DEPTS=[['Cutting','القص'],['Front Preparation','تجهيز الأمام'],['Sleeve Preparation','تجهيز الأكمام'],['Lining Preparation','تجهيز البطانة'],['Assembly','التجميع'],['Pressing','الكي'],['Packing','التعبئة']];
const defSettings=()=>({id:'settings',platformName:'MEYAR',factoryName:'ALPHA OMEGA EGYPT',inspectorName:'',jacket:DEPTS.map(([en,ar])=>({id:'d_'+uid(6),en,ar,active:true})),trousers:[],vest:[],shorts:[],minDefPages:2,minItemPages:0});
async function loadAll(){S.lib=await DB.all('library');S.plans=await DB.all('plans');const allIns=(await DB.all('inspections')).sort((a,b)=>b.createdAt-a.createdAt),lim=Date.now()-30*864e5,keepIns=[];
  for(const x of allIns){if(x.deletedAt&&x.deletedAt<lim){try{await DB.del('inspections',x.id)}catch(e){}}else keepIns.push(x)}
  S.ins=keepIns.filter(x=>!x.deletedAt);S.trash=keepIns.filter(x=>x.deletedAt);S.ins.forEach(migratePhotos);
  const kv=await DB.all('kv');S.settings=kv.find(x=>x.id==='settings');if(!S.settings){S.settings=defSettings();await DB.put('kv',S.settings)}else if(S.settings.platformName!=='MEYAR'){S.settings.platformName='MEYAR';await DB.put('kv',S.settings)}
  S.inspSets={};kv.forEach(x=>{if(String(x.id).startsWith('inspset_'))S.inspSets[x.id]=x});
  S.audit=(kv.find(x=>x.id==='audit')||{items:[]}).items;SINGLE.forEach(g=>{S.settings[g]=S.settings[g]||[]});
  S.members=(kv.find(x=>x.id==='members')||{items:[]}).items;S.lists=kv.find(x=>x.id==='lists')||{id:'lists',customers:[]};await custMigrate(kv);S.dlm=new Map(kv.filter(x=>String(x.id).startsWith('dlm_')).map(x=>[x.ins,x]));S.ship=kv.filter(x=>String(x.id).startsWith('ship_'));S.lessons=kv.filter(x=>String(x.id).startsWith('ualesson_'));S.shipLayouts=kv.filter(x=>String(x.id).startsWith('shiplayout_'));
  S.me=S.members.find(m=>m.active&&m.id===(SS.get('meId')||LS.get('meId')))||null;await seedDefaults(kv)}
const DEF_LOGO="data:image/jpeg;base64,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",DEF_AVATAR="data:image/jpeg;base64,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";
const Z14=[[2,8,'A',2,[0,1],[0,1],[0,1]],[9,15,'B',3,[0,1],[0,1],[0,1]],[16,25,'C',5,[0,1],[0,1],[0,1]],[26,50,'D',8,[0,1],[1,2],[1,2]],[51,90,'E',13,[1,2],[1,2],[2,3]],[91,150,'F',20,[1,2],[2,3],[3,4]],[151,280,'G',32,[2,3],[3,4],[5,6]],[281,500,'H',50,[3,4],[5,6],[7,8]],[501,1200,'J',80,[5,6],[7,8],[10,11]],[1201,3200,'K',125,[7,8],[10,11],[14,15]],[3201,10000,'L',200,[10,11],[14,15],[21,22]],[10001,35000,'M',315,[14,15],[21,22],[21,22]]];
function z14Plan(){return{id:'plan_'+uid(6),name:'Alpha Omega – ANSI/ASQ Z1.4 single sampling (Critical 0, Major 2.5, Minor 4.0)',active:true,current:1,versions:{1:{version:1,countBasis:'pieces',verified:true,effectiveDate:'',createdAt:Date.now(),
  procedure:'Sampling inspection based on ANSI/ ASQC Z1.4 ( formerly known as MIL- STD - 105E ), Single Sampling plans for normal inspection, General Inspection Level II, with AQL: Critical ( Not Allowed ), Major ( 2.5 ), Minor ( 4.0 ).',
  rows:Z14.map(([a,b,c,n,m,mi])=>({lotMin:a,lotMax:b,codeLetter:c,sampleSize:n,critical:{aql:'0',ac:0,re:1},major:{aql:'2.5',ac:m[0],re:m[1]},minor:{aql:'4.0',ac:mi[0],re:mi[1]}}))}}}}
const SEEDDEF=[["D001", "Wrong Size / Measurement Error", "خطأ في المقاس", "critical", ["jacket", "trousers", "vest", "shorts"]], ["D002", "Wrong Style / Model", "موديل غلط", "critical", ["jacket", "trousers", "vest", "shorts"]], ["D003", "Wrong Fabric / Color", "قماش أو لون غلط", "critical", ["jacket", "trousers", "vest", "shorts"]], ["D004", "Open Seam", "خياطة مفتوحة", "major", ["jacket", "trousers", "vest", "shorts"]], ["D005", "Broken Stitches", "خيوط مقطوعة", "major", ["jacket", "trousers", "vest", "shorts"]], ["D006", "Uneven Stitching", "خياطة غير منتظمة", "major", ["jacket", "trousers", "vest", "shorts"]], ["D007", "Puckering", "تجعد في الخياطة", "major", ["jacket", "trousers", "vest", "shorts"]], ["D008", "Collar Misalignment", "كولر غير مستوي", "major", ["jacket", "vest"]], ["D009", "Collar Shape Defect", "شكل الكولر معيب", "major", ["jacket", "vest"]], ["D010", "Lapel Misalignment", "لابيل غير مستوي", "major", ["jacket", "vest"]], ["D011", "Lapel Shape Defect", "شكل اللابيل معيب", "major", ["jacket", "vest"]], ["D012", "Sleeve Length Variation", "تفاوت في طول الكم", "major", ["jacket", "vest"]], ["D013", "Sleeve Width Variation", "تفاوت في عرض الكم", "major", ["jacket", "vest"]], ["D014", "Open Sleeve Armhole", "فتحة الكم مفتوحة", "major", ["jacket", "vest"]], ["D015", "Shoulder Width Variation", "تفاوت في عرض الكتف", "major", ["jacket", "vest"]], ["D016", "Chest Width Variation", "تفاوت في عرض الصدر", "major", ["jacket", "vest"]], ["D017", "Back Length Variation", "تفاوت في طول الظهر", "major", ["jacket", "vest"]], ["D018", "Lining Defect", "عيب في البطانة", "major", ["jacket", "vest"]], ["D019", "Lining Misalignment", "بطانة غير مستوية", "major", ["jacket", "vest"]], ["D020", "Pocket Misalignment", "جيب غير مستوي", "major", ["jacket", "trousers", "vest", "shorts"]], ["D021", "Pocket Shape Defect", "شكل الجيب معيب", "major", ["jacket", "trousers", "vest", "shorts"]], ["D022", "Chest Pocket Defect", "عيب في جيب الصدر", "major", ["jacket", "vest"]], ["D023", "Loose Button", "زرار مفكوك", "major", ["jacket", "trousers", "vest", "shorts"]], ["D024", "Missing Button", "زرار ناقص", "major", ["jacket", "trousers", "vest", "shorts"]], ["D025", "Button Hole Defect", "عيب في فتحة الزرار", "major", ["jacket", "vest"]], ["D026", "Open Button Hole", "فتحة زرار مفتوحة", "major", ["jacket", "vest"]], ["D027", "Padding Visible", "حشو ظاهر", "major", ["jacket", "vest"]], ["D028", "Shoulder Pad Misalignment", "وتد الكتف غير مستوي", "major", ["jacket", "vest"]], ["D029", "Thread Trimming", "خيوط زيادة", "minor", ["jacket", "trousers", "vest", "shorts"]], ["D030", "Dust / Dirt", "غبار / اتساخ", "minor", ["jacket", "trousers", "vest", "shorts"]], ["D031", "Stain", "بقعة", "minor", ["jacket", "trousers", "vest", "shorts"]], ["D032", "Oil Stain", "بقعة زيت", "minor", ["jacket", "trousers", "vest", "shorts"]], ["D033", "Iron Mark", "أثر المكواة", "minor", ["jacket", "trousers", "vest", "shorts"]], ["D034", "Pen Mark", "أثر قلم", "minor", ["jacket", "trousers", "vest", "shorts"]], ["D035", "Needle Mark", "أثر إبرة", "minor", ["jacket", "trousers", "vest", "shorts"]], ["D036", "Improper Folding", "طي غير صحيح", "minor", ["jacket", "trousers", "vest", "shorts"]], ["D037", "Wrong Label", "لافتة غلط", "minor", ["jacket", "trousers", "vest", "shorts"]], ["D038", "Wrong Tag / Sticker", "تاج أو ستيكر غلط", "minor", ["jacket", "trousers", "vest", "shorts"]], ["D039", "Waistband Misalignment", "حزام غير مستوي", "major", ["trousers", "shorts"]], ["D040", "Waistband Width Variation", "تفاوت في عرض الحزام", "major", ["trousers", "shorts"]], ["D041", "Leg Length Variation", "تفاوت في طول الرجل", "major", ["trousers", "shorts"]], ["D042", "Leg Width Variation", "تفاوت في عرض الرجل", "major", ["trousers", "shorts"]], ["D043", "Zipper Length Variation", "تفاوت في طول السحاب", "major", ["trousers", "shorts"]], ["D044", "Faulty Zipper", "سحاب معيب", "major", ["trousers", "shorts"]], ["D045", "Misaligned Zipper", "سحاب غير مستوي", "major", ["trousers", "shorts"]], ["D046", "Button Problem", "مشكلة في الزرار", "major", ["trousers", "shorts"]], ["D047", "Uneven Belt Loops", "لوبات حزام غير منتظمة", "major", ["trousers", "shorts"]], ["D048", "Loops Slanted", "لوبات مائلة", "major", ["trousers", "shorts"]], ["D049", "Open Hem", "حاشية مفتوحة", "major", ["trousers", "shorts"]], ["D050", "Color shading", "اختلاف لون", "major", ["jacket", "trousers", "vest", "shorts"]], ["D051", "Loose stitching", "خياطه مفكوكه", "major", ["jacket", "trousers", "vest", "shorts"]], ["D052", "Open Side Seam", "فك في الجنب", "major", ["jacket", "trousers", "vest", "shorts"]], ["D053", "Open Stitch Button Hole", "فك في العروة", "major", ["jacket", "trousers", "vest", "shorts"]], ["D054", "Cut Fabric", "قطع في القماش", "major", ["jacket", "trousers", "vest", "shorts"]], ["D055", "Open Seam Sleeve", "فتح خياطة الكم", "major", ["jacket"]], ["D056", "Open Seam Sleeve Hem", "فتح خياطة حاشية الكم", "major", ["jacket"]]];
async function seedDefaults(kv){if(kv.find(x=>x.id==='seeded'&&x.v>=3))return;
  const old=S.plans.length===1&&S.plans[0].current===1&&S.plans[0].versions[1].rows.length===1;
  if(!S.plans.length||old){const p=z14Plan();if(old)p.id=S.plans[0].id;await DB.put('plans',p)}
  const used=new Set(S.ins.flatMap(i=>(i.defs||[]).map(d=>d.defectId)));
  for(const id of['OSS','OSA','CUT','OSB','OSH','BTN','SHD','THR','DST','STN','IRN']){const x=S.lib.find(l=>l.id===id);if(x&&!used.has(id)&&!(x.photos&&x.photos.length))await DB.del('library',id)}
  const have=new Set((await DB.all('library')).map(l=>norm(l.nameEn)));
  for(const [code,en,ar,sv,g] of SEEDDEF){if(have.has(norm(en)))continue;await DB.put('library',{id:code,code,nameEn:en,nameAr:ar,descEn:'',descAr:'',severity:sv,garments:[...g],active:true,photos:[],createdAt:Date.now(),updatedAt:0})}
  await DB.put('kv',{id:'seeded',v:3});S.plans=await DB.all('plans');S.lib=await DB.all('library')}
async function audit(action,rec,meta){S.audit.unshift({at:Date.now(),by:(S.me&&S.me.name)||'-',action,rec,meta:meta||{}});S.audit=S.audit.slice(0,500);await DB.put('kv',{id:'audit',items:S.audit})}
/* ---------- AQL engine (pure) ---------- */
function evaluate(plan,lot,counts){
  if(!plan)return{status:'no_plan',authoritative:false,result:null};
  const row=plan.rows.find(r=>lot>=r.lotMin&&lot<=r.lotMax);if(!row)return{status:'no_range',authoritative:false,result:null};
  const cats={};for(const c of SEV){const l=row[c],f=counts[c];cats[c]={aql:l.aql,ac:l.ac,re:l.re,found:f,result:f<=l.ac?'pass':f>=l.re?'fail':null}}
  const rs=SEV.map(c=>cats[c].result);const result=rs.includes('fail')?'fail':rs.every(r=>r==='pass')?'pass':null;
  return{status:'ok',authoritative:!!plan.verified,sampleSize:row.sampleSize,codeLetter:row.codeLetter,cats,result}}
function validateRows(rows){const e=[];const s=[...rows].sort((a,b)=>a.lotMin-b.lotMin);
  s.forEach((r,i)=>{if(![r.lotMin,r.lotMax,r.sampleSize].every(Number.isInteger)||r.lotMin<1||r.lotMax<r.lotMin||r.sampleSize<1)e.push(`Row ${i+1}: invalid lot range / sample size`);
    if(i&&r.lotMin<=s[i-1].lotMax)e.push(`Row ${i+1}: overlaps previous range`);
    for(const c of SEV){const l=r[c];if(!Number.isInteger(l.ac)||!Number.isInteger(l.re)||l.ac<0||l.re!==l.ac+1)e.push(`Row ${i+1} ${c}: Re must equal Ac + 1 (single sampling)`)}});return e}
const activePlan=()=>{const p=S.plans.find(x=>x.active&&x.current);if(!p)return null;const v=p.versions[p.current];return{id:p.id,name:p.name,version:p.current,...v}};
/* ---------- state / router ---------- */
let D=null,dirty=false,errs=[],okMsg='',busy=false,DN='',LE=null,PE=null;
const NAV=[['#/','📊','Manager Panel','لوحة المدير'],['#/new','➕','AQL Inspection','فحص AQL'],['#/line','🧵','Line Inspection','فحص خط'],['#/sample','🧪','Sample Inspection','فحص عينات'],['#/library','📚','Defect Library','مكتبة العيوب'],['#/archive','🗂','Inspection Archive','أرشيف الفحوصات'],['#/reports','📄','Reports','التقارير'],['#/monthly','📅','Monthly Quality Report','تقرير الجودة الشهري'],['#/cmpcust','📈','Customer Comparison','مقارنة العملاء'],['#/charts','🥧','Pie Charts','الرسوم الدائرية'],['#/uncle','🧓','Uncle Aziz','عم عزيز'],['#/ship','🚚','Shipping Plan','خطة الشحن'],['#/compare','⚖️','Customer vs Factory Report','مقارنة تقرير العميل بالمصنع'],['#/inspset','🛠','Inspection Settings','إعدادات الفحص'],['#/settings','⚙️','General Settings','الإعدادات العامة'],['#/customers','🏢','Customers','العملاء'],['#/aql','🛠','AQL Plans','خطط AQL'],['#/cloud','☁️','My Cloud','سحابتي']],
  NAV_IN_SETTINGS=['#/customers','#/aql','#/cloud'];

let ROUTE=(location.hash&&location.hash.startsWith('#/'))?location.hash:'#/';
let SCROLL_TO_TOP=false;
const ROUTE_SCROLL=new Map();
function captureScrollState(){
  const items=[];document.querySelectorAll('#view *').forEach((el)=>{
    const st=getComputedStyle(el),scrollable=(el.scrollHeight>el.clientHeight+2)&&(/auto|scroll/.test(st.overflowY)||el.classList.contains('liblist'));
    if(scrollable){const cls=[...el.classList].sort().join('.');const same=[...document.querySelectorAll('#view *')].filter(x=>[...x.classList].sort().join('.')===cls);items.push({cls,index:same.indexOf(el),top:el.scrollTop,left:el.scrollLeft})}
  });
  return{windowY:window.scrollY,windowX:window.scrollX,items};
}
function restoreScrollState(snap){if(!snap)return;requestAnimationFrame(()=>{
  window.scrollTo(snap.windowX||0,snap.windowY||0);
  (snap.items||[]).forEach(it=>{const els=[...document.querySelectorAll('#view *')].filter(x=>[...x.classList].sort().join('.')===it.cls);const el=els[it.index];if(el){el.scrollTop=it.top;el.scrollLeft=it.left}});
});}
/* ---- keep user input when switching language (v24) ---- */
let VS={};const keepView=(k,init)=>VS[k]||(VS[k]=init);
const langFields=()=>[...document.querySelectorAll('#app input,#app select,#app textarea')].filter(e=>!['file','button','submit','password'].includes(e.type));
const langSnap=()=>langFields().map(e=>({t:e.tagName+':'+(e.type||''),v:e.value,c:e.checked}));
const langRestore=snap=>{const els=langFields();if(els.length!==snap.length||els.some((e,i)=>e.tagName+':'+(e.type||'')!==snap[i].t))return;
  const live=!['new','i'].includes(ROUTE.split('/')[1]||'');
  els.forEach((e,i)=>{const o=snap[i];if(e.type==='checkbox'||e.type==='radio'){if(e.checked!==o.c){e.checked=o.c;if(live)e.dispatchEvent(new Event('change',{bubbles:true}))}}
    else if(e.value!==o.v){e.value=o.v;if(live){e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))}}})};
function switchLang(){const snap=langSnap();S.lang=S.lang==='en'?'ar':'en';LS.set('lang',S.lang);render();langRestore(snap)}
function go(x){if(x===ROUTE)return;
  if(dirty&&!confirm(L('You have unsaved changes. Leave without saving?','لديك تغييرات غير محفوظة. المغادرة دون حفظ؟')))return;
  ROUTE_SCROLL.set(ROUTE,captureScrollState());dirty=false;ROUTE=x;SCROLL_TO_TOP=true;
  try{history.pushState({meyar:true,route:x,from:ROUTE},'',x)}catch(e){}
  route();
}
function syncRouteFromHistory(){const x=(location.hash&&location.hash.startsWith('#/'))?location.hash:'#/';if(x===ROUTE)return;
  if(dirty&&!confirm(L('You have unsaved changes. Leave without saving?','لديك تغييرات غير محفوظة. المغادرة دون حفظ؟'))){try{history.pushState({meyar:true,route:ROUTE},'',ROUTE)}catch(e){}return}
  dirty=false;ROUTE=x;route();restoreScrollState(ROUTE_SCROLL.get(x));
}
try{history.replaceState({meyar:true,route:ROUTE,from:null},'',ROUTE)}catch(e){}
window.addEventListener('popstate',syncRouteFromHistory);
window.addEventListener('hashchange',syncRouteFromHistory);
document.addEventListener('click',e=>{const a=e.target.closest&&e.target.closest('a[href^="#/"]');if(a){e.preventDefault();go(a.getAttribute('href'))}});
function newIns(kind='aql'){const o=spApplyPick({id:insId(),inspectionKind:kind,createdAt:Date.now(),status:'draft',orderNo:'',customer:'',model:'',color:'',garmentType:'jacket',orderQty:'',lotSize:'',sampleSize:'',date:nowLocal(),notes:'',comment:'',poCustomer:'',item:'',style:'',salesOrder:'',actualQty:'',packingPct:'',startCode:'',endCode:'',rows:[],props:{},secs:{},defs:[],itemPhotos:[],defPhotos:[],measOn:false,meas:{},measSamples:'',measSizes:'',createdBy:S.me?S.me.id:'',inspectorName:S.me?S.me.name:'',result:null,decisionNote:'',aql:null,history:[]});if(UA_INS_SEED){Object.assign(o,UA_INS_SEED);UA_INS_SEED=null}return o}
const MGRNAV=['#/','#/aql','#/settings','#/monthly','#/compare','#/cmpcust'],isMgr=()=>!!(S.me&&['manager','owner'].includes(S.me.role)),mine=i=>!!S.me&&(i.createdBy===S.me.id||(!i.createdBy&&i.inspectorName===S.me.name));
async function route(){VS={};document.title='MEYAR';const parts=ROUTE.split('/');const a=parts[1]||'',b=parts.slice(2).join('/');if(a!=='customers'){CUS_V=null;CI_E=null}
  if(S.me&&!isMgr()&&['','aql','settings','compare','monthly','cmpcust'].includes(a)){ROUTE='#/new';return route()}
  if(isMgr()&&NAV_IN_SETTINGS.includes('#/'+a)){SET_OPEN=a;ROUTE='#/settings';return route()}
  if(a==='files'){ROUTE='#/archive';return route()}
  if(a==='new'||a==='line'||a==='sample'){D=newIns(a==='new'?'aql':a);dirty=false;errs=[];okMsg=''}
  else if(a==='i'){const f=S.ins.find(i=>i.id===b);D=f&&(isMgr()||mine(f))?structuredClone(f):null;if(D&&D.garmentType==='both')D.garmentType='suit';dirty=false;errs=[];okMsg='';DN=''}
  render()}
window.addEventListener('hashchange',()=>{if(location.hash&&location.hash!==ROUTE)go(location.hash)});
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=''}});
/* live update of the derived parts (packing %, AQL sample, AQL columns, totals, result) WITHOUT touching inputs, so typing is never interrupted */
let liveT=null;function softRender(){clearTimeout(liveT);liveT=setTimeout(liveUpdate,250)}
function liveUpdate(){if(!D||!EDIT.includes(D.status)||!(ROUTE.startsWith('#/new')||ROUTE.startsWith('#/line')||ROUTE.startsWith('#/sample')||ROUTE.startsWith('#/i/')))return;
  const fresh=vIns();fresh.querySelectorAll('[data-live]').forEach(n=>{const k=n.getAttribute('data-live'),old=document.querySelector('#view [data-live="'+k+'"]');if(!old||old.contains(document.activeElement))return;old.replaceWith(n)})}
/* ---------- shared widgets ---------- */
const bars=(items,max=5)=>{const t=items.slice(0,max);const m=Math.max(1,...t.map(i=>i.value));return t.length?h('div',{class:'bars'},t.map(i=>h('div',{class:'bar'},h('span',{},i.label),h('div',{class:'bt'},h('i',{style:`width:${i.value/m*100}%`})),h('b',{},i.value)))):h('p',{class:'hint'},L('No data.','لا توجد بيانات.'))};
function rank(rows,key,f){const m={};rows.forEach(r=>{const k=key(r);if(k)m[k]=(m[k]||0)+num(r[f])});return Object.entries(m).map(([label,value])=>({label,value})).sort((a,b)=>b.value-a.value)}
const libOf=id=>S.lib.find(x=>x.id===id);
const defName=d=>{const l=libOf(d.defectId);const en=l?l.nameEn:d.nameEn,ar=l?l.nameAr:d.nameAr;return String(S.lang==='ar'?(ar||en):(en||'')).trim()||d.defectId};
const fld=(label,get,set,attrs)=>h('label',{},label,h('input',Object.assign({},attrs,{value:get()??'',onInput:e=>{set(e.target.value)}})));
function compress(file,max=1280){return new Promise((res,rej)=>{const u=URL.createObjectURL(file),im=new Image();im.onload=()=>{const r=Math.min(1,max/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=Math.round(im.width*r);c.height=Math.round(im.height*r);const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(im,0,0,c.width,c.height);URL.revokeObjectURL(u);res(c.toDataURL('image/jpeg',.8))};im.onerror=()=>rej(new Error('img'));im.src=u})}
function pickOne(cb){const i=document.createElement('input');i.type='file';i.accept='image/*';i.onchange=async()=>{const f=i.files[0];if(!f)return;try{cb(await compress(f,500))}catch(e){alert(L('Could not read image.','تعذرت قراءة الصورة.'))}};i.click()}
function photoStampDate(d,fmt){const p=n=>String(n).padStart(2,'0');if(fmt==='us')return `${p(d.getMonth()+1)}/${p(d.getDate())}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;if(fmt==='iso')return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;return `${p(d.getDate())}/${p(d.getMonth()+1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`}
/* The stamp is still burned into the picture, but its text and the pixels it covers are also kept inside the JPEG file (invisible COM segment).
   That lets crop/rotate take the stamp off, change the picture, and draw the SAME stamp again — so cropping never cuts the stamp. */
const STAMP_TAG='AQLSTAMP1:';
function jpegSetMeta(url,meta){try{const enc=new TextEncoder().encode(STAMP_TAG+JSON.stringify(meta));if(enc.length>65000)return url;const bin=atob(url.slice(url.indexOf(',')+1)),n=bin.length;
  if(bin.charCodeAt(0)!==0xFF||bin.charCodeAt(1)!==0xD8)return url;const out=new Uint8Array(n+enc.length+4),len=enc.length+2;out[0]=0xFF;out[1]=0xD8;out[2]=0xFF;out[3]=0xFE;out[4]=len>>8;out[5]=len&255;out.set(enc,6);
  for(let k=2;k<n;k++)out[6+enc.length+k-2]=bin.charCodeAt(k);let b='';for(let k=0;k<out.length;k+=0x8000)b+=String.fromCharCode.apply(null,out.subarray(k,k+0x8000));return 'data:image/jpeg;base64,'+btoa(b)}catch(e){return url}}
function jpegGetMeta(url){try{if(typeof url!=='string'||!/^data:image\/jpe?g;base64,/i.test(url))return null;const i=url.indexOf(',')+1,bin=atob(url.slice(i,i+4*Math.ceil(70000/3))),b=Uint8Array.from(bin,ch=>ch.charCodeAt(0));let p=2;
  while(p+4<=b.length&&b[p]===0xFF){const m=b[p+1];if(m===0xDA)break;const len=(b[p+2]<<8)|b[p+3];if(m===0xFE){const t=new TextDecoder().decode(b.subarray(p+4,p+2+len));if(t.startsWith(STAMP_TAG))return JSON.parse(t.slice(STAMP_TAG.length))}p+=2+len}return null}catch(e){return null}}
function drawStamp(c,lines,pos){const x=c.getContext('2d');x.setTransform(1,0,0,1,0,0);const scale=Math.max(1,Math.min(c.width,c.height)/720),pad=Math.round(12*scale),font=Math.max(13,Math.round(Math.min(c.width,c.height)*.027));x.font=`600 ${font}px Arial`;
  const lineH=Math.round(font*1.42),w=Math.ceil(Math.max(...lines.map(t=>x.measureText(t).width))+pad*2),hh=Math.ceil(lineH*lines.length+pad*1.5),left=Math.round(pos.endsWith('l')?pad:c.width-w-pad),top=Math.round(pos.startsWith('t')?pad:c.height-hh-pad);
  const pc=document.createElement('canvas');pc.width=w;pc.height=hh;pc.getContext('2d').drawImage(c,left,top,w,hh,0,0,w,hh);
  x.fillStyle='rgba(0,0,0,.68)';x.fillRect(left,top,w,hh);x.fillStyle='#fff';x.textBaseline='top';lines.forEach((t,i)=>x.fillText(t,left+pad,top+pad*.65+i*lineH));
  return{rect:{x:left,y:top,w,h:hh},patch:pc.toDataURL('image/jpeg',.9)}}
const stampedUrl=(c,lines,pos)=>{const r=drawStamp(c,lines,pos);return jpegSetMeta(c.toDataURL('image/jpeg',.9),{v:1,lines,pos,W:c.width,H:c.height,rect:r.rect,patch:r.patch})};
function unstampCanvas(c,meta){return new Promise(res=>{const im=new Image();im.onload=()=>{c.getContext('2d').drawImage(im,meta.rect.x,meta.rect.y);res(c)};im.onerror=()=>res(c);im.src=meta.patch})}
function stampPhoto(data){const cfg=S.settings||{};if(cfg.photoStampEnabled===false)return data;return new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>{try{const c=document.createElement('canvas');c.width=im.naturalWidth;c.height=im.naturalHeight;c.getContext('2d').drawImage(im,0,0);
  const lines=['AQL INSPECTION',photoStampDate(new Date(),cfg.photoStampFormat||'eu')];if(cfg.photoStampInspector!==false&&(S.me?.name||S.settings?.inspectorName))lines.push(`${L('Inspector','المفتش')}: ${S.me?.name||S.settings.inspectorName}`);if(cfg.photoStampOrder!==false&&D?.orderNo)lines.push(`${L('Order','الطلبية')}: ${D.orderNo}`);
  resolve(stampedUrl(c,lines,cfg.photoStampPosition||'br'))}catch(e){reject(e)}};im.onerror=()=>reject(new Error('stamp'));im.src=data})}
function pickPhotos(cam,add){const i=document.createElement('input');i.type='file';i.accept='image/*';if(cam)i.capture='environment';i.multiple=!cam;
  i.onchange=async()=>{for(const f of i.files){if(!f.type.startsWith('image/')){alert(L('Only images are allowed.','يُسمح بالصور فقط.'));continue}
    if(f.size>20*1024*1024){alert(L('Image larger than 20 MB.','الصورة أكبر من 20 ميجابايت.'));continue}
    try{const compressed=await compress(f);add(await stampPhoto(compressed))}catch(e){alert(L('Could not read or stamp image.','تعذرت قراءة الصورة أو إضافة الطابع.'))}}};i.click()}
const PHOTO_BOX=4/3; /* report photo boxes are 4:3 (see .pgi in styles.css); the crop frame uses the same shape */
const pgImg=(src,onClick)=>h('div',{class:'pgw',style:'--u:url("'+String(src).replace(/"/g,'%22')+'")',onClick:onClick||null},h('i',{class:'bg'}),h('i',{class:'fg'}));
const photoStrip=(photos,onDel,ro,onAdd)=>h('div',{},h('div',{class:'thumbs'},photos.map((p,i)=>h('div',{class:'thumb'},h('img',{src:p,onClick:()=>window.open(p)}),ro?null:h('button',{type:'button',onClick:()=>onDel(i)},'×')))),
  ro?null:h('div',{class:'row wrap',style:'margin-top:6px'},h('button',{type:'button',class:'btn s',onClick:()=>pickPhotos(true,onAdd)},'📷 '+L('Camera','الكاميرا')),h('button',{type:'button',class:'btn s',onClick:()=>pickPhotos(false,onAdd)},'🖼 '+L('Gallery','المعرض'))));
/* ---------- shell ---------- */
function render(){/* الثيم الأخضر لكل الصفحات ما عدا فحص AQL والخط والعينات وتقاريرهم */
  {const _a=ROUTE.split('/')[1]||'',gx=!!(S.me&&S.members.length)&&!['new','line','sample','i','report'].includes(_a);document.documentElement.classList.toggle('gx',gx);const _tc=document.querySelector('meta[name=theme-color]');if(_tc)_tc.content=gx?'#b7d89e':'#0f1b2d'}
  document.documentElement.lang=S.lang;document.documentElement.dir=S.lang==='ar'?'rtl':'ltr';
  if(!S.members.length){$('#app').replaceChildren(vSetup());return}if(!S.me){$('#app').replaceChildren(vLogin());return}
  const navs=NAV.filter(n=>(isMgr()?!NAV_IN_SETTINGS.includes(n[0]):!MGRNAV.includes(n[0]))&&(n[0]!=='#/uncle'||uaAllowed())).map(n=>n[0]==='#/uncle'?[n[0],n[1],uaName(),uaName()]:n),outBtn=h('button',{class:'btn ghost s',onClick:signOut},'⎋ '+L('Sign out','خروج'));
  const scrollSnapshot=LIB_EDIT_SCROLL||captureScrollState(),hash=ROUTE,a='#/'+(hash.split('/')[1]||'');
  const curNav=NAV.find(n=>n[0]===(a==='#/i'?'#/archive':a==='#/report'?'#/reports':a))||NAV[0];
  const sw=h('button',{class:'btn ghost s',onClick:()=>{switchLang()}},S.lang==='en'?'العربية':'English');
  const link=n=>h('a',{href:n[0],class:n[0]===curNav[0]?'on':''},h('span',{},n[1]),' ',L(n[2],n[3]));
  const name='MEYAR',fac=S.settings.factoryName;
  const v=({'':vPanel,new:vIns,line:vIns,sample:vIns,i:vIns,archive:()=>vList(false),reports:()=>vList(true),charts:vCharts,monthly:vMonthly,compare:vCompare,cmpcust:vCmpCust,library:vLib,uncle:vUncle,ship:vShip,customers:vCustomers,aql:vAql,settings:vSettings,inspset:vInspSet,report:vReport,cloud:vCloud})[hash.split('/')[1]||'']||vDash;
  $('#app').replaceChildren(h('div',{class:'shell'},
    h('aside',{class:'side'},h('div',{class:'brand'},h('div',{class:'brand-wordmark',dir:'ltr'},h('img',{src:'./icons/meyar-192.png',alt:'M'}),h('b',{},'EYAR')),h('small',{},fac)),navs.map(link),h('div',{style:'margin-top:auto;display:grid;gap:8px'},themeButton(),h('small',{style:'color:#8fa6bb;padding:0 8px'},S.me.name+' · '+(isMgr()?L('Manager','مدير'):L('Inspector','مفتش'))),sw,outBtn)),
    h('div',{class:'main'+(hash.split('/')[1]==='report'?' inspection-report-route':'')},h('header',{class:'top',style:'direction:ltr'},h('div',{class:'top-brand',dir:'ltr',style:'margin:0'},h('img',{src:'./icons/meyar-192.png',alt:'MEYAR'}),h('span',{},'MEYAR')),h('div',{class:'top-actions',style:'margin-left:auto;margin-right:0'},(ROUTE!=='#/'&&!ROUTE.startsWith('#/report/')?h('button',{class:'top-action page-back',type:'button','aria-label':L('Back','رجوع'),title:L('Back','رجوع'),onClick:()=>{if(history.state&&history.state.from)history.back();else go('#/')}},'←'):null),h('button',{class:'menu-toggle',type:'button','aria-label':'Open navigation',title:L('Menu','القائمة'),onClick:()=>{const m=$('#top-menu');if(m)m.classList.toggle('open')}},'☰'),cloudChipEl(),h('button',{class:'top-action lang-action',type:'button',title:L('Change language','تغيير اللغة'),onClick:()=>{switchLang()}},'🌐')),h('span',{id:'autosave-status',class:'autosave-status'},dirty?L('Unsaved changes','تغييرات غير محفوظة'):L('Saved','تم الحفظ'))),h('nav',{id:'top-menu',class:'top-menu'},[...navs.map(link),h('div',{class:'menu-theme'},themeButton(),h('button',{class:'btn ghost s menu-logout',type:'button',onClick:signOut},'⎋ '+L('Sign out','تسجيل الخروج'))),h('div',{class:'menu-ver'},'MEYAR · v43')]),h('main',{id:'view'},pageHead(),pagePdfBar(),v()))));
  if(SCROLL_TO_TOP){SCROLL_TO_TOP=false;requestAnimationFrame(()=>scrollTo(0,0))}else restoreScrollState(scrollSnapshot);if(!LE)LIB_EDIT_SCROLL=null;uaStart();spStart()}
/* ---------- dashboard ---------- */
function vDash(part){const aqlIns=S.ins.filter(i=>!isLineLike(i));const done=aqlIns.filter(i=>['approved','rejected'].includes(i.status));const c=s=>aqlIns.filter(i=>s.includes(i.status)).length;const defs=done.flatMap(i=>i.defs||[]);const sum=k=>defs.reduce((a,d)=>a+num(d[k]),0);
  const M=[[L('Completed inspections','الفحوصات المكتملة'),done.length],[L('Accepted orders','الطلبيات المقبولة'),c(['approved'])],[L('Rejected orders','الطلبيات المرفوضة'),c(['rejected'])],[L('Awaiting review','بانتظار المراجعة'),c(['pending_review'])],[L('In progress','قيد التنفيذ'),c(['draft','in_progress'])],[L('Defect occurrences','مرات حدوث العيوب'),sum('occurrences')],[L('Affected pieces','القطع المتأثرة'),sum('pieces')]];
  const nm=r=>defs.find(d=>d.defectId===r.label);const lab=i=>({...i,label:defName(nm(i)||{defectId:i.label})});
  const a=[h('div',{class:'grid'},(part==='defects'?M.slice(5):M).map(([l,v])=>h('div',{class:'card metric'},h('span',{},l),h('b',{},v)))),
    h('p',{class:'hint'},L('Occurrences and affected pieces are separate measures and are never added together. Defect figures include approved and rejected inspections only.','مرات الحدوث والقطع المتأثرة مقياسان منفصلان ولا يُجمعان. أرقام العيوب تشمل الفحوصات المعتمدة والمرفوضة فقط.')),
    S.ins.length?null:h('div',{class:'card empty'},h('h2',{},L('No inspections yet','لا توجد فحوصات بعد')),h('p',{class:'hint'},L('Start with New Inspection. All values here are calculated from your saved records.','ابدأ بـ«فحص جديد». كل القيم هنا محسوبة من سجلاتك المحفوظة.')))].filter(Boolean);
  return h('div',{},...a,
    h('div',{class:'two'},h('div',{class:'card'},h('h3',{},L('Top 5 defects by occurrences','أعلى 5 عيوب حسب مرات الحدوث')),bars(rank(defs,d=>d.defectId,'occurrences').map(lab))),
      h('div',{class:'card'},h('h3',{},L('Top 5 defects by affected pieces','أعلى 5 عيوب حسب القطع المتأثرة')),bars(rank(defs,d=>d.defectId,'pieces').map(lab)))))}
/* ---------- archive / reports list ---------- */
/* ---------- archive folders: customer > inspection type > PO > reports (+ ZIP download for laptop) ---------- */
const ARCH={view:'folders',c:null,g:null,t:null},REPS={view:'folders',c:null,g:null,t:null};
const archGarKey=i=>GT.includes(i.garmentType)?i.garmentType:(String(i.garmentType||'').trim()||'none');
const archGarName=k=>k==='none'?L('Unspecified garment','قطعة غير محددة'):gName(k);
const archTypeKey=i=>i.inspectionKind==='sample'?'sample':i.inspectionKind==='line'?'line':i.inspType==='final'?'final':i.inspType==='prefinal'?'prefinal':'none';
const archTypeName=k=>k==='sample'?L('Sample Inspection','فحص عينات'):k==='line'?L('Line Inspection','فحص خط'):k==='final'?L('Final','فاينل'):k==='prefinal'?L('Pre-Final','بري فاينل'):L('Unspecified type','نوع غير محدد');
const archSafe=s=>String(s||'').replace(/[\\\/:*?"<>|\r\n]+/g,'_').replace(/\s+/g,' ').trim().slice(0,80)||'-';
/* ===== أسماء ملفات الـPDF الموحّدة (v35): AQL Inspection - العميل - PO - رقم الفحص - النوع - النتيجة ===== */
const PDF_ORD=['1st','2nd','3rd','4th'];
const pdfSafe=(s,n)=>{const v=String(s==null?'':s).replace(/[\\\/:*?"<>|\r\n]+/g,' ').replace(/\s+/g,' ').trim();return n?v.slice(0,n).trim():v};
const pdfJoin=a=>a.map(x=>pdfSafe(x)).filter(Boolean).join(' - ');
const pdfPo=o=>{const v=pdfSafe(o,30).replace(/^po[\s_-]*/i,'');return v?'PO '+v:''};
const pdfRound=n=>{n=Math.max(1,Math.floor(Number(n)||1));return(PDF_ORD[n-1]||(n+'th'))+' Inspection'};
const pdfType=t=>t==='final'?'Final':t==='prefinal'?'Pre-Final':t==='line'?'Line':t==='sample'?'Sample':'';
const pdfStamp=()=>{const d=new Date(),p=n=>String(n).padStart(2,'0');return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())};
const pdfCust=a=>{const n=(a||[]).filter(Boolean);return n.length===1?n[0]:n.length>1?'Multiple Customers':'All Customers'};
function reportFileBase(i){const dec=['approved','rejected'].includes(i.status)?(i.result==='accepted'?'PASS':'FAIL'):'PENDING';
  return pdfJoin([i.inspectionKind==='sample'?'Sample Inspection':i.inspectionKind==='line'?'Line Inspection':'AQL Inspection',pdfSafe(i.customer,40),i.orderNo?pdfPo(i.orderNo):i.id,pdfRound(rnd(i)),pdfType(i.inspType),dec])}
const reportFileName=i=>reportFileBase(i)+'.pdf';
const pdfChartsFile=F=>pdfJoin(['AQL Inspection',pdfCust(F.cu),'Defect Charts',(F.from||F.to)?(F.from||'…')+' to '+(F.to||'…'):pdfStamp()])+'.pdf';
const pdfMonthlyFile=(m,F)=>pdfJoin(['AQL Inspection',pdfCust(F.customer),(F.ty&&F.ty.length===1?pdfType(F.ty[0]):''),'Monthly Quality Report',m])+'.pdf';
const pdfCmpCustFile=()=>{const c=CMPC.cu||[],m=CMPC.mn||[];return pdfJoin(['AQL Inspection','Customers Comparison',c.slice(0,3).join(' vs ')+(c.length>3?' (+'+(c.length-3)+' more)':''),m.length?m.join(' + '):pdfStamp()])+'.pdf'};
function pdfPrint(title){const t=document.title;document.title=title;const back=()=>{document.title=t;window.removeEventListener('afterprint',back)};window.addEventListener('afterprint',back);setTimeout(back,120000);print()}
/* ===== زرارين تحميل PDF (كحلي) + إرسال واتساب (أخضر) الموحّدين في كل الصفحات (v40) ===== */
function pdfActions(getBlob,fileName,opts){opts=opts||{};
  const go=kind=>e=>archBusy(e.currentTarget,async say=>{say('⏳ …');const blob=await getBlob();let how='pdf';if(kind==='dl')cmpSaveBlob(blob,fileName());else how=(await cmpShareBlob(blob,fileName()))?'wa':'pdf';if(opts.after)await opts.after(kind,how)});
  return h('div',{class:'row wrap noprint pdf-actions'},
    h('button',{type:'button',class:'btn p pdf-dl',onClick:go('dl')},'⬇ '+L('Download PDF','تحميل PDF')),
    h('button',{type:'button',class:'btn pdf-wa',onClick:go('wa')},'📤 '+L('Send via WhatsApp','إرسال واتساب')))}
const pdfRowBtns=i=>[
  h('button',{type:'button',class:'btn s p pdf-dl',onClick:e=>{e.stopPropagation();archBusy(e.currentTarget,async say=>{say('⏳');cmpSaveBlob(await makePdf(i),archFile(i));await dlmMark([i],'pdf');await audit('report_pdf_downloaded',i.id)}).then(()=>render())}},'⬇ PDF'),
  h('button',{type:'button',class:'btn s pdf-wa','aria-label':L('Send via WhatsApp','إرسال واتساب'),onClick:e=>{e.stopPropagation();archBusy(e.currentTarget,async say=>{say('⏳');const ok=await cmpShareBlob(await makePdf(i),archFile(i));await dlmMark([i],ok?'wa':'pdf');await audit('report_pdf_shared',i.id)}).then(()=>render())}},'📤 '+L('WhatsApp','واتساب')),
  dlmChip(i)];
const archFile=i=>reportFileName(i);
const archDl=(blob,name)=>{const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},4000)};
const archBusy=async(b,fn)=>{const t=b.textContent;b.disabled=true;try{await fn(m=>{b.textContent=m})}catch(e){alert(L('Export failed: ','فشل التصدير: ')+(e&&e.message||e))}b.disabled=false;b.textContent=t};
async function archZip(items,zipName,say){const lib=await loadFflate(),files={},used=new Set();let k=0;
  for(const i of items){say('⏳ '+(++k)+'/'+items.length);const blob=await makePdf(i);
    let path=archSafe(i.customer||L('No customer','بدون عميل'))+'/'+archSafe(archGarName(archGarKey(i)))+'/'+archSafe(archTypeName(archTypeKey(i)))+'/'+archSafe(i.orderNo||L('No PO','بدون PO'))+'/'+archFile(i);
    while(used.has(path))path=path.replace(/\.pdf$/,'_2.pdf');used.add(path);
    files[path]=[new Uint8Array(await blob.arrayBuffer()),{level:0}]}
  say('📦 …');const z=lib.zipSync(files);archDl(new Blob([z],{type:'application/zip'}),zipName);await dlmMark(items,'zip');await audit('archive_zip_downloaded','-',{n:items.length,name:zipName})}
/* ===== علامات «تم التحميل» (v42) — بتتخزن في السحابة مع المزامنة، واحدة لكل تقرير ===== */
const dlmGet=i=>(S.dlm&&S.dlm.get(i.id))||null;
const dlmState=i=>{const r=dlmGet(i);if(!r||!r.at)return'none';return(Number(i.updatedAt)||0)>(Number(r.ver)||0)?'changed':'done'};
const dlmDay=t=>{const d=new Date(t),p=n=>String(n).padStart(2,'0');return p(d.getDate())+'/'+p(d.getMonth()+1)};
async function dlmMark(items,how){S.dlm=S.dlm||new Map();const now=Date.now();
  for(const i of items){const rec={id:'dlm_'+i.id,ins:i.id,at:now,ver:Number(i.updatedAt)||0,how,by:(S.me&&S.me.name)||'',updatedAt:now};await DB.put('kv',rec);S.dlm.set(i.id,rec)}}
async function dlmUnmark(i){S.dlm=S.dlm||new Map();const now=Date.now(),rec={id:'dlm_'+i.id,ins:i.id,at:0,ver:0,how:'',by:(S.me&&S.me.name)||'',updatedAt:now};await DB.put('kv',rec);S.dlm.set(i.id,rec)}
const dlmChip=i=>{const st=dlmState(i),r=dlmGet(i);
  const txt=st==='done'?'✔ '+(r.how==='wa'?L('Sent','تم الإرسال'):L('Downloaded','تم التحميل'))+' '+dlmDay(r.at):st==='changed'?'⚠ '+L('Edited after download','اتعدّل بعد التحميل'):'○ '+L('Not downloaded','لم يُحمَّل');
  const tip=st==='done'?L('Tap to clear the mark','اضغط لإزالة العلامة')+(r.by?' · '+r.by:''):L('Tap to mark as downloaded','اضغط لتعليمه كمحمَّل');
  return h('button',{type:'button',class:'dlchip '+st,title:tip,onClick:async e=>{e.stopPropagation();if(st==='done')await dlmUnmark(i);else await dlmMark([i],'manual');render()}},txt)};
const dlmSummary=items=>{const c={done:0,changed:0,none:0};items.forEach(i=>{c[dlmState(i)]++});return c};
const archZipBtn=(items,name)=>{if(!items.length)return null;const c=dlmSummary(items),need=c.none+c.changed,tot=items.length;
  const badge=c.done===tot?h('span',{class:'dlbadge all'},'✔ '+L('All downloaded','تم التحميل بالكامل')):need===tot?h('span',{class:'dlbadge none'},'○ '+L('Not downloaded','لم يُحمَّل')):h('span',{class:'dlbadge part'},'◐ '+c.done+'/'+tot+(c.none?' · '+c.none+' '+L('new','جديد'):'')+(c.changed?' · '+c.changed+' '+L('edited','معدّل'):''));
  const run=(list,nm)=>e=>{e.preventDefault();e.stopPropagation();archBusy(e.currentTarget,say=>archZip(list,nm+'.zip',say)).then(()=>render())};
  return h('div',{class:'zipbox',onClick:e=>e.stopPropagation()},badge,
    h('button',{type:'button',class:'btn s p fold-dl',title:L('Download everything in this folder as one ZIP file (same folder structure inside)','تحميل كل اللي في الفولدر ده في ملف ZIP واحد (بنفس ترتيب الفولدرات)'),onClick:run(items,name)},'⬇ '+L('Download','تحميل')),
    c.done>0&&need>0?h('button',{type:'button',class:'btn s fold-dl dl-new',title:L('Download only what was not downloaded yet or was edited since','تنزيل اللي لسه ما اتحملش أو اتعدّل بس'),onClick:run(items.filter(i=>dlmState(i)!=='done'),name+'_new')},'⬇ '+L('New only','الجديد فقط')+' ('+need+')'):null)};
const archCount=rows=>{const ok=rows.filter(i=>i.status==='approved'&&i.result==='accepted').length,bad=rows.filter(i=>i.status==='rejected'||(i.status==='approved'&&i.result!=='accepted')).length;return rows.length+' '+L('reports','تقرير')+(rows.length?' · ✅ '+ok+' · ❌ '+bad:'')};
const archFolder=(icon,title,sub,onOpen,extra)=>h('div',{class:'fold',role:'button',tabindex:'0',onClick:onOpen,onKeydown:e=>{if(e.key==='Enter')onOpen()}},h('div',{class:'fold-ic'},icon),h('div',{class:'fold-tx'},h('b',{},title),h('span',{class:'hint'},sub)),extra||null);
function archReportRow(i,toTrash,rep){
  return h('div',{class:'card item arch',onClick:()=>go((rep?'#/report/':'#/i/')+i.id)},
    h('div',{},h('b',{},i.id),' · '+(i.orderNo||''),h('div',{class:'hint'},`${i.model||''} · ${i.garmentType||''} · ${i.inspectorName||''} · ${fmtDate(i.date||i.createdAt)}`)),
    h('span',{style:'display:flex;gap:4px;flex-wrap:wrap;justify-content:flex-end'},rnd(i)>1?h('span',{class:'badge'},L('Re-insp. ','إعادة ')+rnd(i)):null,msOt(i)==='ot'?h('span',{class:'badge ot'},'⏱ '+L('Overtime','أوفر تايم')):null,h('span',{class:'badge '+i.status},stL(i.status))),
    h('span',{class:'arch-btns'},
      h('button',{type:'button',class:'btn s p',onClick:e=>{e.stopPropagation();go((rep?'#/report/':'#/i/')+i.id)}},rep?'📄 '+L('Report','التقرير'):'📂 '+L('Open','فتح')),
      pdfRowBtns(i),
      rep?h('button',{type:'button',class:'btn s',onClick:e=>{e.stopPropagation();reopenIns(i)}},'✏️ '+L('Edit','تعديل')):null,
      (!rep&&(isMgr()||(mine(i)&&EDIT.includes(i.status))))?h('button',{type:'button',class:'btn s d',onClick:e=>{e.stopPropagation();toTrash(i)}},'🗑 '+L('Delete','مسح')):null))}
function archFolders(rows,o){
  const st=o.st||ARCH;
  const groups=new Map(),add=(n,k)=>{if(!groups.has(k))groups.set(k,{k,n,rows:[]});return groups.get(k)};
  if(isMgr()&&!o.filtered&&!o.rep)customerList().forEach(n=>add(n,norm(n)||n));
  rows.forEach(i=>{const n=String(i.customer||'').trim();add(n||L('No customer','بدون عميل'),n?(norm(n)||n):'_none').rows.push(i)});
  const cur=st.c?(groups.get(st.c.k)||{k:st.c.k,n:st.c.n,rows:[]}):null;
  const gRows=cur&&st.g?cur.rows.filter(i=>archGarKey(i)===st.g):null;
  const tRows=gRows&&st.t?gRows.filter(i=>archTypeKey(i)===st.t):null;
  const cb=(t,fn)=>h('button',{type:'button',class:'btn s',onClick:fn},t),sep=()=>h('span',{class:'hint'},'›');
  const crumb=[cb('🗂 '+L('All customers','كل العملاء'),()=>{st.c=null;st.g=null;st.t=null;o.fill()})];
  if(cur)crumb.push(sep(),cb('📁 '+cur.n,()=>{st.g=null;st.t=null;o.fill()}));
  if(cur&&st.g)crumb.push(sep(),cb('📁 '+archGarName(st.g),()=>{st.t=null;o.fill()}));
  if(cur&&st.g&&st.t)crumb.push(sep(),cb('📁 '+archTypeName(st.t),()=>{}));
  const scope=tRows||gRows||(cur?cur.rows:rows),stamp=new Date().toISOString().slice(0,10);
  const zname=archSafe(cur?cur.n:'MEYAR-Archive')+(st.g?'_'+archSafe(archGarName(st.g)):'')+(st.t?'_'+archSafe(archTypeName(st.t)):'')+'_'+stamp;
  const head=h('div',{class:'fold-crumb'},h('div',{class:'row wrap',style:'gap:6px;align-items:center'},crumb),archZipBtn(scope,zname));
  let body;
  if(!cur){
    const list=[...groups.values()].sort((a,b)=>a.n.localeCompare(b.n));
    body=list.length?h('div',{class:'fold-grid'},list.map(g=>archFolder('📁',g.n,archCount(g.rows),()=>{st.c={k:g.k,n:g.n};st.g=null;st.t=null;o.fill()},archZipBtn(g.rows,archSafe(g.n)+'_'+stamp)))):h('div',{class:'card empty'},h('h2',{},L('No customers or inspections yet','لا يوجد عملاء أو فحوصات بعد')));
  }else if(!st.g){
    const ks=[...new Set(cur.rows.map(archGarKey))].sort((a,b)=>{const x=GT.indexOf(a),y=GT.indexOf(b);return(x<0?99:x)-(y<0?99:y)||String(a).localeCompare(String(b))});
    body=ks.length?h('div',{class:'fold-grid'},ks.map(k=>{const rr=cur.rows.filter(i=>archGarKey(i)===k);return archFolder(k==='jacket'?'🧥':k==='trousers'?'👖':k==='suit'?'🤵':k==='vest'?'🦺':k==='shorts'?'🩳':'👕',archGarName(k),archCount(rr),()=>{st.g=k;st.t=null;o.fill()},archZipBtn(rr,archSafe(cur.n)+'_'+archSafe(archGarName(k))+'_'+stamp))})):h('div',{class:'card empty'},h('h2',{},L('No reports for this customer yet','لا توجد تقارير لهذا العميل بعد')));
  }else if(!st.t){
    const keys=['sample','line','prefinal','final'];if(gRows.some(i=>archTypeKey(i)==='none'))keys.push('none');
    body=h('div',{class:'fold-grid'},keys.map(k=>{const rr=gRows.filter(i=>archTypeKey(i)===k);return archFolder(k==='sample'?'🧪':k==='line'?'🧵':k==='final'?'✅':k==='prefinal'?'🧵':'❔',archTypeName(k),archCount(rr),()=>{st.t=k;o.fill()},archZipBtn(rr,archSafe(cur.n)+'_'+archSafe(archGarName(st.g))+'_'+archSafe(archTypeName(k))+'_'+stamp))}));
  }else{
    const pos=new Map();tRows.forEach(i=>{const p=String(i.orderNo||'').trim()||L('No PO','بدون PO'),k=norm(p)||p;if(!pos.has(k))pos.set(k,{p,rows:[]});pos.get(k).rows.push(i)});
    const list=[...pos.values()].sort((a,b)=>(b.rows[0].createdAt||0)-(a.rows[0].createdAt||0));
    body=list.length?h('div',{class:'list'},list.map(g=>h('details',{class:'fold-po card',open:list.length===1},
      h('summary',{},h('span',{class:'fold-ic'},'📦'),h('span',{class:'fold-tx'},h('b',{},/^po[\s_-]/i.test(g.p)?g.p:'PO '+g.p),h('span',{class:'hint'},archCount(g.rows))),archZipBtn(g.rows,archSafe(cur.n)+'_'+archSafe(archGarName(st.g))+'_'+archSafe(archTypeName(st.t))+'_'+archSafe(g.p)+'_'+stamp)),
      h('div',{class:'list'},g.rows.map(i=>archReportRow(i,o.toTrash,o.rep)))))):h('div',{class:'card empty'},h('h2',{},L('No reports in this folder yet','لا توجد تقارير في هذا الفولدر بعد')));
  }
  return [head,body]}
function vList(rep){const F=keepView('list'+(rep?'R':'A'),{q:'',st:[],g:[],cu:[],ins:[],rd:[],ty:[],po:[],mo:[],mn:[],wk:[],dy:[],ot:[]});const box=h('div',{class:'list'});
  const tb=rep?null:h('button',{type:'button',class:'btn s',onClick:()=>{F.trash=!F.trash;fill()}}),vb=h('button',{type:'button',class:'btn s',onClick:()=>{const st=rep?REPS:ARCH;st.view=st.view==='folders'?'list':'folders';fill()}}),fb=h('button',{type:'button',class:'btn s',onClick:()=>{F.undl=!F.undl;fill()}}),banner=h('p',{class:'hint'}),
    emptyBtn=h('button',{type:'button',class:'btn s d',onClick:async()=>{if(!S.trash.length)return;if(!confirm(L('Permanently delete everything in the trash?','حذف كل محتويات السلة نهائياً؟')))return;const n=S.trash.length;for(const x of S.trash)await DB.del('inspections',x.id);await audit('trash_emptied','-',{n});await loadAll();fill()}},'🗑 '+L('Empty trash','إفراغ السلة'));
  const fill=()=>{const trash=!rep&&!!F.trash;
    if(tb){tb.textContent=trash?'← '+L('Back to archive','رجوع للأرشيف'):'🗑 '+L('Trash','سلة المحذوفات')+' ('+S.trash.filter(x=>isMgr()||mine(x)).length+')';banner.textContent=trash?L('Items in the trash are deleted permanently after 30 days.','العناصر في السلة تُحذف نهائياً بعد 30 يوماً.'):'';banner.style.display=trash?'':'none';emptyBtn.style.display=trash&&isMgr()&&S.trash.length?'':'none'}
    if(vb){const sv=(rep?REPS:ARCH).view;vb.textContent=sv==='folders'?'📋 '+L('List view','عرض قائمة'):'🗂 '+L('Folder view','عرض فولدرات');vb.style.display=trash?'none':''}
    fb.textContent=(F.undl?'☑ ':'☐ ')+L('Not downloaded only','غير المحمَّل فقط');fb.className='btn s'+(F.undl?' p':'');fb.style.display=trash?'none':'';
    const rows=(trash?S.trash:S.ins).filter(i=>(isMgr()||mine(i))&&(!F.undl||dlmState(i)!=='done')&&msInC(F.cu,i.customer)&&msIn(F.ins,i.inspectorName)&&(!rep||['approved','rejected','pending_review'].includes(i.status))&&msIn(F.st,i.status)&&(!F.rd.length||F.rd.some(v=>rndMatch(rnd(i),v)))&&msIn(F.ty,archTypeKey(i))&&msG(F.g,i)&&msIn(F.po,String(i.orderNo||'').trim())&&msIn(F.mo,String(i.model||'').trim())&&msIn(F.mn,msMon(i))&&msIn(F.wk,msWeek(i))&&msIn(F.dy,msDay(i))&&msIn(F.ot,msOt(i))&&norm(`${i.id}${i.orderNo}${i.customer}${i.model}${i.color}${i.inspectorName}`).includes(norm(F.q)));
    const toTrash=async i=>{if(!confirm(L('Move inspection '+i.id+' to the trash? You can restore it within 30 days.','نقل الفحص '+i.id+' إلى سلة المحذوفات؟ يمكنك استعادته خلال 30 يوماً.')))return;try{i.deletedAt=Date.now();i.updatedAt=Date.now();i.deletedBy=(S.me&&S.me.name)||'';await DB.put('inspections',i);await audit('inspection_trashed',i.id,{status:i.status,order:i.orderNo});await loadAll();fill()}catch(err){alert(L('Could not delete.','تعذر المسح.'))}};
    const restore=async i=>{try{delete i.deletedAt;delete i.deletedBy;i.updatedAt=Date.now();await DB.put('inspections',i);await audit('inspection_restored',i.id,{});await loadAll();fill()}catch(err){alert(L('Could not restore.','تعذرت الاستعادة.'))}};
    const purge=async i=>{if(!confirm(L('Permanently delete '+i.id+'? This cannot be undone.','حذف '+i.id+' نهائياً؟ لا يمكن التراجع عن ذلك.')))return;try{await DB.del('inspections',i.id);await audit('inspection_deleted',i.id,{status:i.status,order:i.orderNo});await loadAll();fill()}catch(err){alert(L('Could not delete.','تعذر المسح.'))}};
    if(!trash&&(rep?REPS:ARCH).view==='folders'){const filtered=!!F.q||!!F.undl||Object.values(F).some(v=>Array.isArray(v)&&v.length);box.replaceChildren(...archFolders(rows,{filtered,toTrash,fill,st:rep?REPS:ARCH,rep}));return}
    box.replaceChildren(...(rows.length?rows.map(i=>h('div',{class:'card item'+(rep?'':' arch'),onClick:()=>{if(!trash)go(rep?'#/report/'+i.id:'#/i/'+i.id)}},
      h('div',{},h('b',{},i.id),' · '+i.orderNo,h('div',{class:'hint'},`${i.customer||''} · ${i.model||''} · ${i.garmentType} · ${i.inspectorName||''}`),trash?h('div',{class:'hint'},L('Deleted','حُذف')+' '+new Date(i.deletedAt).toLocaleDateString()+(i.deletedBy?' · '+i.deletedBy:'')):null),
      h('span',{style:'display:flex;gap:4px;flex-wrap:wrap;justify-content:flex-end'},rnd(i)>1?h('span',{class:'badge'},L('Re-insp. ','إعادة ')+rnd(i)):null,msOt(i)==='ot'?h('span',{class:'badge ot'},'⏱ '+L('Overtime','أوفر تايم')):null,h('span',{class:'badge '+i.status},stL(i.status))),
      rep?h('span',{class:'arch-btns'},dlmChip(i),h('button',{type:'button',class:'btn s',onClick:e=>{e.stopPropagation();reopenIns(i)}},'✏️ '+L('Edit','تعديل'))):h('span',{class:'arch-btns'},
        trash?[h('button',{type:'button',class:'btn s p',onClick:e=>{e.stopPropagation();restore(i)}},'♻ '+L('Restore','استعادة')),isMgr()?h('button',{type:'button',class:'btn s d',onClick:e=>{e.stopPropagation();purge(i)}},'✖ '+L('Delete forever','حذف نهائي')):null]
        :[h('button',{type:'button',class:'btn s p',onClick:e=>{e.stopPropagation();go('#/i/'+i.id)}},'📂 '+L('Open','فتح')),
          (isMgr()||(mine(i)&&EDIT.includes(i.status)))?h('button',{type:'button',class:'btn s d',onClick:e=>{e.stopPropagation();toTrash(i)}},'🗑 '+L('Delete','مسح')):null]))):[h('div',{class:'card empty'},h('h2',{},trash?L('Trash is empty','السلة فارغة'):L('No inspections found','لا توجد فحوصات')))]))};
  fill();
  return h('div',{},rep?null:archTabs('archive'),(()=>{const vis=()=>(F.trash?S.trash:S.ins).filter(i=>isMgr()||mine(i)),ch=()=>fill();
      const fp=fpanel([
        msBtn(L('Status','الحالة'),()=>['draft','in_progress','pending_review','approved','rejected'].map(s=>[s,stL(s)]),F.st,ch),
        msBtn(L('Customer','العميل'),()=>customerList().map(c=>[c,c]),F.cu,ch),
        msBtn('PO',()=>msOptsOf(vis(),'po'),F.po,ch),
        msBtn(L('Model','الموديل'),()=>msOptsOf(vis(),'model'),F.mo,ch),
        msBtn(L('Month','الشهر'),()=>msOptsOf(vis(),'mon'),F.mn,ch),
        msBtn(L('Week','الأسبوع'),()=>msOptsOf(vis(),'wk'),F.wk,ch),
        msBtn(L('Day','اليوم'),()=>msOptsOf(vis(),'day'),F.dy,ch),
        msBtn(L('Day type','نوع اليوم'),OT_OPTS,F.ot,ch),
        msBtn(L('Garment','القطعة'),()=>GT.map(g=>[g,gName(g)]),F.g,ch),
        msBtn(L('Inspection No.','عدد الفحص'),RND_OPTS,F.rd,ch),
        isMgr()?msBtn(L('Inspector','المفتش'),()=>inspectorList().map(c=>[c,c]),F.ins,ch):null],F,
        [h('button',{type:'button',class:'btn s fclear',onClick:()=>{VS['list'+(rep?'R':'A')]=null;render()}},'✖ '+L('Clear filters','مسح الفلاتر'))]);
      return h('div',{class:'fbar'},h('div',{class:'frow'},h('input',{placeholder:L('Search ID, order, customer, model, inspector','ابحث بالرقم أو الطلبية أو العميل أو الموديل أو المفتش'),onInput:e=>{F.q=e.target.value;fill()}}),fp.tb),ftypeChips(F.ty,ch),fp.sum,fp.panel,h('div',{class:'frow wrapx'},tb,vb,fb))})(),h('div',{class:'row wrap'},banner,emptyBtn),box)}
/* ---------- analytics ---------- */
/* ---------- pie charts ---------- */
const PIE_COLORS=['#2563eb','#f59e0b','#10b981','#ef4444','#8b5cf6','#06b6d4','#ec4899','#84cc16','#f97316','#64748b'];
/* عناوين أعمدة قايمة الرسم الدائري: الاسم — العدد — النسبة (متباعدين عشان القراءة تبقى واضحة) */
const pieHeads=title=>{const t=String(title||'');
  const nm=/classif|تصنيف/i.test(t)?L('Classification','التصنيف'):/depart|قسم|أقسام|الأقسام/i.test(t)?L('Department','القسم'):/defect|عيب|عيوب/i.test(t)?L('Defect name','اسم العيب'):/customer|عميل|عملاء/i.test(t)?L('Customer','العميل'):/week|أسبوع|اسبوع/i.test(t)?L('Week','الأسبوع'):/month|شهر/i.test(t)?L('Month','الشهر'):/overtime|regular|إضافي|عادي/i.test(t)?L('Type','النوع'):/accepted|rejected|مقبول|مرفوض/i.test(t)?L('Result','النتيجة'):/garment|قطعة|صنف/i.test(t)?L('Garment','القطعة'):/inspector|مفتش/i.test(t)?L('Inspector','المفتش'):/model|موديل/i.test(t)?L('Model','الموديل'):/depart|قسم|أقسام/i.test(t)?L('Department','القسم'):L('Name','الاسم');
  return[nm,/defect|عيب|عيوب/i.test(t)&&!/classif|تصنيف/i.test(t)?L('Total defects','إجمالي العيوب'):L('Count','العدد'),L('Percentage','النسبة')]};
const pieHeadsQ=title=>{const h3=pieHeads(title);return[h3[0],L('Inspected qty','كمية الفحص'),L('Defects','عدد العيوب'),L('Rate','النسبة')]};
const piePct=(v,t)=>{const p=v/t*100;return(p>=10||Number.isInteger(p)?Math.round(p):Math.round(p*10)/10)+'%'};
function pieCard(title,items,note){
  const data=items.filter(x=>x.value>0),tot=data.reduce((a,x)=>a+x.value,0);
  if(!tot)return h('div',{class:'card pie-card'},h('h3',{},title),h('p',{class:'hint'},L('No data for the selected filters.','لا توجد بيانات للفلاتر المحددة.')));
  let acc=0;const stops=data.map((x,k)=>{x.c=x.color||PIE_COLORS[k%PIE_COLORS.length];const a=acc/tot*100;acc+=x.value;return `${x.c} ${a}% ${acc/tot*100}%`});
  return h('div',{class:'card pie-card'},h('h3',{},title),note?h('p',{class:'hint'},note):null,
    h('div',{class:'pie-wrap'},h('div',{class:'pie',style:`background:conic-gradient(${stops.join(',')})`},h('span',{class:'pie-total'},String(tot))),
      (()=>{const Q=data.some(x=>x.qty!==undefined);if(Q){const hd=pieHeadsQ(title);return h('ul',{class:'pie-leg pie-leg-t pie-leg-q'},h('li',{class:'pl-head'},h('i',{}),h('span',{},hd[0]),h('b',{},hd[1]),h('b',{},hd[2]),h('em',{},hd[3])),...data.filter(x=>!x.hidden).map(x=>h('li',{},h('i',{style:'background:'+x.c}),h('span',{},x.label),h('b',{},String(x.qty||0)),h('b',{},String(x.def!==undefined?x.def:x.value)),h('em',{},rateTxt(x.def!==undefined?x.def:x.value,x.qty)))))}
    const hd=pieHeads(title);return h('ul',{class:'pie-leg pie-leg-t'},h('li',{class:'pl-head'},h('i',{}),h('span',{},hd[0]),h('b',{},hd[1]),h('em',{},hd[2])),...data.filter(x=>!x.hidden).map(x=>h('li',{},h('i',{style:'background:'+x.c}),h('span',{},x.label),h('b',{},String(x.value)),h('em',{},piePct(x.value,tot)))))})()))}
/* ---------- pie charts → A4 PDF with the factory logo and name (added 18 Nov 2026) ---------- */
function chartsPieSvg(items,size){const data=items.filter(x=>x.value>0),tot=data.reduce((a,x)=>a+x.value,0),R=size/2,ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
  svg.setAttribute('width',size);svg.setAttribute('height',size);svg.setAttribute('viewBox',`0 0 ${size} ${size}`);svg.style.flex='0 0 auto';
  const add=(tag,at)=>{const e=document.createElementNS(ns,tag);for(const k in at)e.setAttribute(k,at[k]);svg.append(e);return e},P=a=>`${(R+R*Math.cos(a)).toFixed(2)} ${(R+R*Math.sin(a)).toFixed(2)}`;let a0=-Math.PI/2;
  data.forEach((x,k)=>{const c=x.color||PIE_COLORS[k%PIE_COLORS.length],a1=a0+x.value/tot*2*Math.PI;
    if(data.length===1)add('circle',{cx:R,cy:R,r:R,fill:c});else add('path',{d:`M${R} ${R} L${P(a0)} A${R} ${R} 0 ${a1-a0>Math.PI?1:0} 1 ${P(a1)} Z`,fill:c});a0=a1});
  add('circle',{cx:R,cy:R,r:R*.5,fill:'#ffffff'});const t=add('text',{x:R,y:R+size*.06,'text-anchor':'middle','font-size':size*.18,'font-weight':'800',fill:'#1f2937'});t.textContent=String(tot);return svg}
function chartsCard(s){const data=s.i.filter(x=>x.value>0),tot=data.reduce((a,x)=>a+x.value,0),INK='#172b1a';
  const body=tot?(()=>{const Q=data.some(x=>x.qty!==undefined),hd=Q?pieHeadsQ(s.t):pieHeads(s.t),G=Q?'display:grid;grid-template-columns:10px minmax(0,1fr) 40px 38px 40px;gap:5px;align-items:center;font-size:9.5px;line-height:1.25':'display:grid;grid-template-columns:10px minmax(0,1fr) 54px 40px;gap:6px;align-items:center;font-size:9.5px;line-height:1.25',ce='text-align:center',
      HS=G+';font-size:7.5px;font-weight:700;color:#5b6b55;border-bottom:1px solid #cfdcc5;padding-bottom:3px';
    const head=Q?h('div',{style:HS},h('i',{}),h('span',{},hd[0]),h('span',{style:ce},hd[1]),h('span',{style:ce},hd[2]),h('span',{style:'text-align:end'},hd[3])):h('div',{style:HS},h('i',{}),h('span',{},hd[0]),h('span',{style:ce},hd[1]),h('span',{style:'text-align:end'},hd[2]));
    const rows=data.map((x,k)=>x.hidden?null:h('div',{style:G+';padding:2px 0;border-bottom:1px dashed #e2e8dc'},h('i',{style:`width:10px;height:10px;border-radius:3px;background:${x.color||PIE_COLORS[k%PIE_COLORS.length]}`}),h('span',{style:'overflow-wrap:anywhere;color:'+INK},x.label),
      ...(Q?[h('b',{style:ce},String(x.qty||0)),h('b',{style:ce},String(x.def!==undefined?x.def:x.value)),h('b',{style:'text-align:end'},rateTxt(x.def!==undefined?x.def:x.value,x.qty))]:[h('b',{style:ce},String(x.value)),h('b',{style:'text-align:end'},piePct(x.value,tot))]))).filter(Boolean);
    return h('div',{style:'flex:1;min-height:0;display:flex;gap:12px;align-items:center'},chartsPieSvg(s.i,118),h('div',{style:'flex:1;min-width:0;display:flex;flex-direction:column;gap:2px'},head,...rows))})()
    :h('p',{style:'font-size:10px;color:#5b6b55;margin:auto;text-align:center'},L('No data for the selected filters.','لا توجد بيانات للفلاتر المحددة.'));
  return h('section',{style:'border:1px solid #cfdcc5;border-radius:6px;overflow:hidden;display:flex;flex-direction:column;min-height:0;background:#fff'},
    h('div',{style:'background:#b7d89e;padding:6px 10px'},h('div',{style:`font-weight:800;font-size:12px;color:#142516`},s.t),s.n?h('div',{style:'font-size:8.5px;color:#31432e;margin-top:1px'},s.n):null),
    h('div',{style:'flex:1;min-height:0;display:flex;padding:10px'},body))}
async function chartsMakePdf(last,fdesc,F){
  if(!window.jspdf||!window.html2canvas)throw new Error('PDF library missing');
  const pdf=new window.jspdf.jsPDF({unit:'mm',format:'a4',orientation:'portrait',compress:true}),stage=h('div',{class:'stage',style:'position:fixed;left:-12000px;top:0;width:794px'});document.body.append(stage);
  const dir=S.lang==='ar'?'rtl':'ltr',INK='#172b1a',COL=['#164e79','#398b49','#c83b3b','#d9822b','#6b3fa0','#269aa0'];
  const tile=(t,v)=>h('div',{style:'border:1px solid #d6dccf;border-top:3px solid #8fbf6e;border-radius:5px;padding:5px 9px;background:#fbfdf9;min-width:0'},h('div',{style:'font-size:8px;font-weight:700;color:#5b6b55;text-transform:uppercase;letter-spacing:.3px'},t),h('div',{style:`font-size:11px;font-weight:700;color:${INK};overflow-wrap:anywhere`},v||'—'));
  const rows=Math.max(1,Math.ceil(last.sets.length/2));
  const inner=h('div',{style:'height:1123px;box-sizing:border-box;padding:20px 24px;display:flex;flex-direction:column;gap:10px;font-family:Arial,sans-serif;color:#111;background:#fff'},
    h('div',{style:'display:flex;align-items:center;justify-content:space-between;gap:12px;border-radius:6px;background:#b7d89e;padding:10px 14px;direction:ltr'},cmpLogo(),
      h('div',{style:'text-align:end'},h('div',{style:`font-size:21px;font-weight:800;color:${INK}`},'PIE CHARTS REPORT'),h('div',{style:'font-size:11px;font-weight:600;color:#31432e;font-style:italic'},L('Defects & inspection analysis','تحليل العيوب والفحوصات')),h('div',{style:'font-size:10px;color:#31432e;margin-top:2px'},new Date().toLocaleDateString(S.lang==='ar'?'ar-EG':'en-GB')))),
    h('div',{style:'display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px'},tile(L('Factory','المصنع'),S.settings.factoryName),tile(L('Period','الفترة'),analysisDateRange(F.from,F.to)),tile(L('Customer','العميل'),F.cu.length?F.cu.join('، '):L('All customers','كل العملاء')),tile(L('Garment','القطعة'),F.g.length?F.g.map(gName).join('، '):L('All garments','كل القطع'))),
    fdesc?h('div',{style:'font-size:9px;color:#4f5e49;margin-top:-4px'},fdesc):null,
    h('div',{style:'display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:7px'},last.metrics.map(([l,v],k)=>h('div',{style:`background:${COL[k%COL.length]};color:#fff;border-radius:6px;padding:7px 6px;text-align:center`},h('div',{style:'font-size:8.5px;font-weight:700;line-height:1.2;min-height:20px;display:flex;align-items:center;justify-content:center'},l),h('b',{style:'font-size:20px'},String(v))))),
    h('div',{style:`flex:1;min-height:0;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);grid-template-rows:repeat(${rows},minmax(0,1fr));gap:10px`},last.sets.map(chartsCard)),
    h('div',{style:'display:flex;justify-content:space-between;font-size:8.5px;color:#5b6b55;border-top:1px solid #cfdcc5;padding-top:5px'},h('span',{},'Quality Department · قسم الجودة'),h('span',{},S.settings.factoryName||''),h('span',{},'Page 1 / 1')));
  const page=h('div',{class:'rpage cmp-page',dir,style:'width:794px;height:1123px;overflow:hidden;padding:0;box-sizing:border-box;background:#fff'},inner);
  stage.append(page);
  try{try{await document.fonts.load("700 12px CalibriX");await document.fonts.ready}catch(e){}
    await new Promise(r=>setTimeout(r,100));
    const c=await window.html2canvas(page,{scale:2,backgroundColor:'#ffffff',useCORS:true,logging:false});pdf.addImage(c.toDataURL('image/jpeg',.93),'JPEG',0,0,210,297,undefined,'FAST')}
  finally{stage.remove()}
  return pdf.output('blob')}
async function chartsExport(btn,last,fdesc,F){const t=btn.textContent;btn.disabled=true;btn.textContent=L('Preparing…','جارٍ التجهيز…');
  try{const d=new Date(),p=n=>String(n).padStart(2,'0');cmpSaveBlob(await chartsMakePdf(last,fdesc(),F),pdfChartsFile(F))}
  catch(e){alert(L('Export failed: ','فشل التصدير: ')+(e&&e.message||e))}btn.disabled=false;btn.textContent=t}
function vCharts(){
  const F=keepView('charts',{from:'',to:'',cu:[],mo:[],g:[],rd:[],ty:[],sev:[],po:[],mn:[],wk:[],dy:[],ot:[],basis:'pieces',meas:'reports'});const out=h('div',{class:'stack'});
  const MEAS=()=>[['reports',L('Reports','التقارير')],['defects',L('Defects','العيوب')],['accepted',L('Accepted','المقبولة')],['rejected',L('Rejected','المرفوضة')]];
  const dOf=i=>String(i.date||'').slice(0,10);
  const dc=i=>(i.defs||[]).filter(d=>msIn(F.sev,d.severity)).reduce((a,d)=>a+num(d[F.basis]),0);
  const mv=i=>F.meas==='reports'?1:F.meas==='defects'?dc(i):F.meas==='accepted'?(i.status==='approved'?1:0):(i.status==='rejected'?1:0);
  const nv=o=>typeof o==='number'?{value:o,qty:0,def:o}:o;
  const top=(m,n,hide,fq)=>{const e=[...m.entries()].map(([k,o])=>[k,nv(o)]).sort((a,b)=>b[1].value-a[1].value);const qf=o=>fq!==undefined?fq:o.qty;const head=e.slice(0,n).map(([label,o])=>({label,value:o.value,qty:qf(o),def:o.def})),rs=e.slice(n).map(x=>x[1]);const rest=rs.reduce((a,o)=>a+o.value,0);if(rest>0)head.push({label:L('Other','أخرى'),value:rest,qty:fq!==undefined?fq:rs.reduce((a,o)=>a+o.qty,0),def:rs.reduce((a,o)=>a+o.def,0),color:'#94a3b8',hidden:!!hide});return head};
  const timeSlices=(m,n)=>{const keys=[...m.keys()].sort(),keep=keys.slice(-n),olds=keys.slice(0,-n).map(k=>m.get(k));const r=keep.map(k=>({key:k,value:m.get(k).value,qty:m.get(k).qty,def:m.get(k).def}));if(olds.length)r.unshift({key:'',value:olds.reduce((a,o)=>a+o.value,0),qty:olds.reduce((a,o)=>a+o.qty,0),def:olds.reduce((a,o)=>a+o.def,0),color:'#94a3b8',older:true});return r};
  const pad=n=>String(n).padStart(2,'0');
  let last={sets:[],metrics:[]};const pc=(t,i,n)=>{last.sets.push({t,i,n});return pieCard(t,i,n)};
  const fill=()=>{
    last={sets:[],metrics:[]};
    const rows=S.ins.filter(i=>(!isLineLike(i)||F.ty.includes(archTypeKey(i)))&&['approved','rejected'].includes(i.status)&&(isMgr()||mine(i))&&(!F.from||dOf(i)>=F.from)&&(!F.to||dOf(i)<=F.to)&&msInC(F.cu,i.customer)&&msIn(F.mo,String(i.model||'').trim())&&msG(F.g,i)&&(!F.rd.length||F.rd.some(v=>rndMatch(rnd(i),v)))&&msIn(F.ty,archTypeKey(i))&&(!F.sev.length||(i.defs||[]).some(d=>F.sev.includes(d.severity)))&&msIn(F.po,String(i.orderNo||'').trim())&&msIn(F.mn,msMon(i))&&msIn(F.wk,msWeek(i))&&msIn(F.dy,msDay(i))&&msIn(F.ot,msOt(i)));
    const defs=rows.flatMap(i=>(i.defs||[]).filter(d=>msIn(F.sev,d.severity)));
    const sum=k=>defs.reduce((a,d)=>a+num(d[k]),0);
    const acc=rows.filter(i=>i.status==='approved').length,rej=rows.filter(i=>i.status==='rejected').length;
    const ml=(MEAS().find(x=>x[0]===F.meas)||[])[1]||'';
    const byCu=new Map(),byWeek=new Map(),byMon=new Map();
    const addTo=(m,k,i)=>{const o=m.get(k)||{value:0,qty:0,def:0};o.value+=mv(i);o.qty+=inspQty(i);o.def+=dc(i);m.set(k,o)};
    rows.forEach(i=>{const cu=i.customer||L('No customer','بدون عميل');addTo(byCu,cu,i);const d=new Date(i.date);if(isNaN(d))return;
      const x=new Date(d.getFullYear(),d.getMonth(),d.getDate());x.setDate(x.getDate()-x.getDay());const wk=`${x.getFullYear()}-${pad(x.getMonth()+1)}-${pad(x.getDate())}`;addTo(byWeek,wk,i);
      const mk=`${d.getFullYear()}-${pad(d.getMonth()+1)}`;addTo(byMon,mk,i)});
    const byOt=new Map();rows.forEach(i=>{const k=msOt(i);if(k)addTo(byOt,k,i)});const totQty=rows.reduce((a,i)=>a+inspQty(i),0),qOf=st=>rows.filter(i=>i.status===st).reduce((a,i)=>a+inspQty(i),0),dOfSt=st=>rows.filter(i=>i.status===st).reduce((a,i)=>a+dc(i),0);
    const bySev=SEV.map(k=>{const v=defs.filter(d=>d.severity===k).reduce((a,d)=>a+num(d[F.basis]),0);return{label:L(...sevL[k]),value:v,qty:totQty,def:v,color:sevColor[k]}});
    const byDef=new Map();defs.forEach(d=>{const k=defName(d)||'?';byDef.set(k,(byDef.get(k)||0)+num(d[F.basis]))});
    const byDept=new Map();defs.forEach(d=>{const k=(S.lang==='ar'?(d.deptAr||d.deptName):(d.deptName||d.deptAr))||L('Unspecified','غير محدد');byDept.set(k,(byDept.get(k)||0)+num(d[F.basis]))});
    const basisTxt=F.basis==='pieces'?L('Counted by affected pieces','العدّ حسب القطع المتأثرة'):L('Counted by occurrences','العدّ حسب مرات الحدوث');
    out.replaceChildren(
      h('div',{class:'grid'},(last.metrics=[[L('Reports','التقارير'),rows.length],[L('Accepted','المقبولة'),acc],[L('Rejected','المرفوضة'),rej],[L('Defect occurrences','مرات حدوث العيوب'),sum('occurrences')],[L('Affected pieces','القطع المتأثرة'),sum('pieces')],[L('Overtime reports','فحوصات الأوفر تايم'),rows.filter(i=>msOt(i)==='ot').length]]).map(([l,v])=>h('div',{class:'card metric'},h('span',{},l),h('b',{},v)))),
      h('p',{class:'hint'},L('Source: approved and rejected inspections. Occurrences and affected pieces are separate measures and are never added together.','المصدر: الفحوصات المعتمدة والمرفوضة. مرات الحدوث والقطع المتأثرة مقياسان منفصلان ولا يُجمعان.')),
      h('div',{class:'two'},
        pc(L('Accepted vs Rejected','القبول والرفض'),[{label:L('Accepted','مقبول'),value:acc,qty:qOf('approved'),def:dOfSt('approved'),color:'#16a34a'},{label:L('Rejected','مرفوض'),value:rej,qty:qOf('rejected'),def:dOfSt('rejected'),color:'#dc2626'}]),
        pc(L('Defects by classification','العيوب حسب التصنيف'),bySev,basisTxt),
        pc(L('Top defects','أكثر العيوب تكراراً'),top(byDef,5,true,totQty),basisTxt),
        pc(L('Defects by department','العيوب حسب الأقسام'),top(byDept,8,false,totQty),basisTxt),
        pc(L('By customer','حسب العميل')+' — '+ml,top(byCu,8),F.meas==='defects'?basisTxt:null),
        pc(L('Weekly','أسبوعياً')+' — '+ml,timeSlices(byWeek,8).map(x=>({label:x.older?L('Older','أقدم'):L('Week of ','أسبوع ')+fmtDate(x.key),value:x.value,qty:x.qty,def:x.def,color:x.color})),L('Latest 8 weeks (week starts Sunday)','آخر 8 أسابيع (بداية الأسبوع الأحد)'))))};
  const fdesc=()=>{const a=[];if(F.from)a.push(L('From','من')+' '+fmtDate(F.from));if(F.to)a.push(L('To','إلى')+' '+fmtDate(F.to));if(F.cu.length)a.push(L('Customer','العميل')+': '+F.cu.join(', '));if(F.mo.length)a.push(L('Model','الموديل')+': '+F.mo.join(', '));if(F.po.length)a.push('PO: '+F.po.join(', '));const ox=k=>msOptsOf(rowsAll(),k);if(F.mn.length)a.push(L('Month','الشهر')+': '+F.mn.map(v=>(ox('mon').find(x=>x[0]===v)||[])[1]||v).join(', '));if(F.wk.length)a.push(L('Week','الأسبوع')+': '+F.wk.map(v=>(ox('wk').find(x=>x[0]===v)||[])[1]||v).join(', '));if(F.dy.length)a.push(L('Day','اليوم')+': '+F.dy.map(fmtDate).join(', '));if(F.ot.length)a.push(L('Day type','نوع اليوم')+': '+F.ot.map(v=>optTxt(OT_OPTS(),v)).join(', '));
    if(F.g.length)a.push(L('Garment','القطعة')+': '+F.g.map(gName).join(', '));if(F.rd.length)a.push(L('Inspection No.','عدد الفحص')+': '+F.rd.map(v=>optTxt(RND_OPTS(),v)).join(', '));if(F.ty.length)a.push(L('Inspection Type','نوع الفحص')+': '+F.ty.map(v=>optTxt(TYPE_OPTS(),v)).join(', '));
    if(F.sev.length)a.push(L('Severity','التصنيف')+': '+F.sev.map(k=>L(...sevL[k])).join(', '));a.push(L('Measure','القياس')+': '+((MEAS().find(x=>x[0]===F.meas)||[])[1]||''));a.push(F.basis==='pieces'?L('Counted by affected pieces','العدّ حسب القطع المتأثرة'):L('Counted by occurrences','العدّ حسب مرات الحدوث'));return a.join(' · ')};
  const rowsAll=()=>S.ins.filter(i=>['approved','rejected'].includes(i.status)&&(isMgr()||mine(i)));
  fill();const set=k=>e=>{F[k]=e.target.value;fill()};
  const sel=(lab,k,opts,all)=>h('label',{},lab,h('select',{value:F[k],onChange:set(k)},all?h('option',{value:''},all):null,opts.map(([v,t])=>h('option',{value:v},t))));
  return h('div',{class:'stack'},(()=>{const fp=fpanel([
  msBtn(L('Customer','العميل'),()=>customerList().map(c=>[c,c]),F.cu,fill),
  msBtn('PO',()=>msOptsOf(rowsAll(),'po'),F.po,fill),
  msBtn(L('Model','الموديل'),()=>msOptsOf(S.ins.filter(i=>isMgr()||mine(i)),'model'),F.mo,fill),
  msBtn(L('Month','الشهر'),()=>msOptsOf(rowsAll(),'mon'),F.mn,fill),
  msBtn(L('Week','الأسبوع'),()=>msOptsOf(rowsAll(),'wk'),F.wk,fill),
  msBtn(L('Day','اليوم'),()=>msOptsOf(rowsAll(),'day'),F.dy,fill),
  msBtn(L('Day type','نوع اليوم'),OT_OPTS,F.ot,fill),
  msBtn(L('Garment','القطعة'),()=>SINGLE.map(g=>[g,gName(g)]),F.g,fill),
  msBtn(L('Inspection No.','عدد الفحص'),RND_OPTS,F.rd,fill),
  msBtn(L('Severity','التصنيف'),()=>SEV.map(k=>[k,L(...sevL[k])]),F.sev,fill)],F,[
    sel(L('Measure (customer / weekly / monthly)','القياس (عملاء / أسبوعي / شهري)'),'meas',MEAS()),
    sel(L('Count defects by','عدّ العيوب حسب'),'basis',[['pieces',L('Affected pieces','القطع المتأثرة')],['occurrences',L('Occurrences','مرات الحدوث')]])]);
  return h('div',{class:'card fbar'},h('div',{class:'filters'},h('label',{},L('From','من'),h('input',{type:'date',onChange:set('from')})),h('label',{},L('To','إلى'),h('input',{type:'date',onChange:set('to')}))),ftypeChips(F.ty,fill),h('div',{class:'frow'},fp.tb),fp.sum,fp.panel,pdfActions(()=>chartsMakePdf(last,fdesc(),F),()=>pdfChartsFile(F)))})(),out)}
/* ---------- monthly quality report ---------- */
function monthlyData(month,filters={}){
  const rows=S.ins.filter(i=>(!isLineLike(i)||(Array.isArray(filters.ty)&&filters.ty.includes(archTypeKey(i))))&&['approved','rejected'].includes(i.status)&&String(i.date||'').slice(0,7)===month&&msInC(filters.customer,i.customer)&&msIn(filters.model,i.model)&&msIn(filters.inspector,i.inspectorName)&&msIn(filters.po,String(i.orderNo||'').trim())&&msIn(filters.ot,msOt(i))&&msIn(filters.ty,archTypeKey(i))&&msG(filters.g,i));
  const defs=rows.flatMap(i=>(i.defs||[]).map(d=>({...d,_inspection:i})));
  const countBy=(items,key,value)=>{const m=new Map();items.forEach(x=>{const k=key(x);if(!k)return;m.set(k,(m.get(k)||0)+num(value(x)))});return [...m.entries()].map(([label,value])=>({label,value})).sort((a,b)=>b.value-a.value)};
  const accepted=rows.filter(i=>i.status==='approved').length,rejected=rows.filter(i=>i.status==='rejected').length,totQty=rows.reduce((a,i)=>a+inspQty(i),0);
  const orders=new Set(rows.map(i=>String(i.orderNo||i.id).trim()).filter(Boolean));
  return {rows,defs,accepted,rejected,orders:orders.size,overtime:rows.filter(i=>msOt(i)==='ot').length,rate:rows.length?accepted/rows.length*100:0,
    occurrences:defs.reduce((a,d)=>a+num(d.occurrences),0),pieces:defs.reduce((a,d)=>a+num(d.pieces),0),
    qty:totQty,
    topDefects:countBy(defs,d=>defNm(d)||d.defectId,d=>d.occurrences).slice(0,5).map(x=>({...x,qty:totQty,def:x.value})),
    topModels:countBy(defs,d=>d._inspection.model||L('No model','بدون موديل'),d=>d.occurrences).slice(0,5).map(x=>({...x,qty:rows.filter(i=>(i.model||L('No model','بدون موديل'))===x.label).reduce((a,i)=>a+inspQty(i),0),def:x.value})),
    departments:countBy(defs,d=>d.deptName||d.deptAr||L('Unspecified','غير محدد'),d=>d.occurrences).slice(0,6).map(x=>({...x,qty:totQty,def:x.value})),
    inspectors:(()=>{const m=new Map();rows.forEach(i=>{const k=i.inspectorName||L('Unspecified','غير محدد'),o=m.get(k)||{label:k,value:0,qty:0,def:0};o.value++;o.qty+=inspQty(i);o.def+=(i.defs||[]).reduce((a,d)=>a+num(d.occurrences),0);m.set(k,o)});return[...m.values()].sort((a,b)=>b.qty-a.qty).slice(0,6)})()};
}
function monthlyTable(title,items,empty,total,countLabel){const TH='background:#eaf1f8;padding:5px;border:1px solid #ccd6e0',TD='padding:4px 5px;border:1px solid #d7dee7',Q=items.some(x=>x.qty!==undefined),pc=v=>{const p=v/total*100;return(p>=10||Number.isInteger(p)?Math.round(p):Math.round(p*10)/10)+'%'},ce=';text-align:center';
  const heads=Q?[[L('Name','الاسم'),'text-align:left'],[L('Inspected qty','كمية الفحص'),'text-align:center;width:20%'],[L('Defects','عدد العيوب'),'text-align:center;width:20%'],[L('Rate','النسبة'),'text-align:center;width:16%']]:[[L('Name','الاسم'),'text-align:left'],[countLabel||L('Count','العدد'),'text-align:center;width:'+(total?'26%':'20%')]].concat(total?[[L('Percentage','النسبة'),'text-align:center;width:20%']]:[]);
  return h('section',{style:'margin-top:13px'},h('h3',{style:'font-size:12px;margin:0 0 5px;color:#1f4e79'},title),items.length?h('table',{style:'width:100%;border-collapse:collapse;font-size:10px'},
    h('thead',{},h('tr',{},...heads.map(([t,st])=>h('th',{style:TH+';'+st},t)))),
    h('tbody',{},items.map(x=>h('tr',{},h('td',{style:TD},x.label),...(Q?[h('td',{style:TD+ce},x.qty||0),h('td',{style:TD+ce+';font-weight:700'},x.def!==undefined?x.def:x.value),h('td',{style:TD+ce},rateTxt(x.def!==undefined?x.def:x.value,x.qty))]:[h('td',{style:TD+ce+';font-weight:700'},x.value)].concat(total?[h('td',{style:TD+ce},pc(x.value))]:[])))))):h('p',{style:'font-size:10px;color:#64748b;margin:4px 0'},empty||L('No data for this period.','لا توجد بيانات لهذه الفترة.')))}
function monthlyPage(month,filters={}){
  const d=monthlyData(month,filters),[yy,mm]=month.split('-').map(Number),monthName=new Date(yy,mm-1,1).toLocaleDateString(S.lang==='ar'?'ar-EG':'en-US',{month:'long',year:'numeric'});
  const metric=(label,value)=>h('div',{style:'border:1px solid #d7dee7;border-radius:6px;padding:8px;min-height:48px'},h('div',{style:'font-size:9px;color:#64748b'},label),h('b',{style:'font-size:19px;color:#1f4e79'},String(value)));
  const page=h('div',{class:'rpage monthly-page'});
  const fl=v=>Array.isArray(v)?v.join(', '):v,activeFilters=[fl(filters.customer)&&`${L('Customer','العميل')}: ${fl(filters.customer)}`,fl(filters.po)&&`PO: ${fl(filters.po)}`,fl(filters.model)&&`${L('Model','الموديل')}: ${fl(filters.model)}`,fl(filters.inspector)&&`${L('Inspector','المفتش')}: ${fl(filters.inspector)}`,Array.isArray(filters.ot)&&filters.ot.length&&`${L('Day type','نوع اليوم')}: ${filters.ot.map(v=>optTxt(OT_OPTS(),v)).join(', ')}`,Array.isArray(filters.g)&&filters.g.length&&`${L('Garment','القطعة')}: ${filters.g.map(gName).join(', ')}`,Array.isArray(filters.ty)&&filters.ty.length&&`${L('Inspection type','نوع الفحص')}: ${filters.ty.map(archTypeName).join(', ')}`].filter(Boolean);
  const monthStart=`${month}-01`,monthEnd=`${month}-${String(new Date(yy,mm,0).getDate()).padStart(2,'0')}`;
  page.append(analysisReportHeader(L('MONTHLY QUALITY REPORT','تقرير الجودة الشهري'),[[L('Factory','المصنع'),S.settings.factoryName||'—'],[L('Period','الفترة'),`${fmtDate(monthStart)} – ${fmtDate(monthEnd)} (${monthName})`],[L('Customer','العميل'),fl(filters.customer)||L('All customers','كل العملاء')],[L('Garment','القطعة'),filters.g&&filters.g.length?filters.g.map(gName).join('، '):L('All garments','كل القطع')],[L('Inspection type','نوع الفحص'),filters.ty&&filters.ty.length?filters.ty.map(archTypeName).join(' + '):L('Final + Pre-Final','فاينل + بري فاينل')],[L('Report date','تاريخ التقرير'),new Date().toLocaleDateString(S.lang==='ar'?'ar-EG':'en-GB')]]));
  if(activeFilters.length)page.append(h('div',{style:'font-size:8.5px;color:#475569;margin-bottom:7px'},activeFilters.join(' · ')));
  page.append(h('div',{style:'display:grid;grid-template-columns:repeat(4,1fr);gap:7px'},metric(L('Completed inspections','الفحوصات المكتملة'),d.rows.length),metric(L('Unique orders','الطلبيات الفريدة'),d.orders),metric(L('Accepted','مقبول'),d.accepted),metric(L('Rejected','مرفوض'),d.rejected),metric(L('Acceptance rate','نسبة القبول'),d.rate.toFixed(1)+'%'),metric(L('Defect occurrences','مرات حدوث العيوب'),d.occurrences),metric(L('Affected pieces','القطع المتأثرة'),d.pieces),metric(L('Rejection rate','نسبة الرفض'),d.rows.length?(d.rejected/d.rows.length*100).toFixed(1)+'%':'0%'),metric(L('Overtime inspections (Fri & Sat)','فحوصات أوفر تايم (الجمعة والسبت)'),d.overtime),metric(L('Overtime share','نسبة الأوفر تايم'),d.rows.length?(d.overtime/d.rows.length*100).toFixed(1)+'%':'0%')));
  page.append(h('div',{style:'font-size:9px;color:#64748b;margin-top:6px'},L('Based on completed (approved/rejected) inspection records dated within the selected month. Each saved inspection record is counted once; repeated rounds may appear as separate inspection records.','يعتمد التقرير على سجلات الفحص المكتملة (مقبول/مرفوض) بتاريخ داخل الشهر المحدد. يُحتسب كل سجل فحص محفوظ مرة واحدة؛ وقد تظهر جولات إعادة الفحص كسجلات منفصلة.')));
  const grid=h('div',{style:'display:grid;grid-template-columns:1fr 1fr;gap:14px'});
  grid.append(h('div',{},monthlyTable(L('Top defects by occurrences','أكثر العيوب تكرارًا'),d.topDefects,null,d.occurrences,L('Total defects','إجمالي العيوب'))),h('div',{},monthlyTable(L('Models by defect occurrences','الموديلات حسب مرات العيوب'),d.topModels,null,d.occurrences,L('Total defects','إجمالي العيوب'))),h('div',{},monthlyTable(L('Departments by defect occurrences','الأقسام حسب مرات العيوب'),d.departments,null,d.occurrences,L('Total defects','إجمالي العيوب'))),h('div',{},monthlyTable(L('Inspections by inspector','الفحوصات حسب المفتش'),d.inspectors,null,d.inspectors.reduce((a,x)=>a+x.value,0),L('Inspections','الفحوصات'))));
  page.append(grid,h('div',{style:'position:absolute;bottom:22px;left:44px;right:44px;border-top:1px solid #cbd5e1;padding-top:6px;font-size:8px;color:#64748b;display:flex;justify-content:space-between'},h('span',{},L('Quality Department','قسم الجودة')),h('span',{},`${L('Generated','تاريخ الإصدار')}: ${new Date().toLocaleDateString()}`)));
  return page;
}
async function makeMonthlyPdf(page,month){
  if(!window.jspdf||!window.html2canvas)throw new Error('PDF library missing');
  const pdf=new window.jspdf.jsPDF({unit:'mm',format:'a4',orientation:'portrait',compress:true});
  const stage=h('div',{class:'stage',style:'position:fixed;left:-12000px;top:0;width:794px'});document.body.append(stage);
  try{stage.append(page);try{await document.fonts.ready}catch(e){}await new Promise(r=>setTimeout(r,100));const c=await window.html2canvas(page,{scale:2,backgroundColor:'#ffffff',useCORS:true,logging:false});pdf.addImage(c.toDataURL('image/jpeg',.93),'JPEG',0,0,210,297,undefined,'FAST')}
  finally{stage.remove()}
  return pdf.output('blob');
}
/* ====================== عم عزيز — free, offline assistant: every answer is computed from this app's own data ====================== */
const UA_AV1='data:image/jpeg;base64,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';
const UA_AV2='data:image/svg+xml;utf8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" fill="#cfe6dc"/><circle cx="60" cy="68" r="30" fill="#e8b98f"/><path d="M27 58Q60 16 93 58Z" fill="#33475b"/><rect x="25" y="54" width="70" height="8" rx="4" fill="#26384a"/><circle cx="49" cy="68" r="9" fill="none" stroke="#333" stroke-width="2.4"/><circle cx="71" cy="68" r="9" fill="none" stroke="#333" stroke-width="2.4"/><path d="M58 68h4" stroke="#333" stroke-width="2.4"/><circle cx="49" cy="68" r="2.4" fill="#222"/><circle cx="71" cy="68" r="2.4" fill="#222"/><path d="M43 82Q60 93 77 82Q72 77 60 77Q48 77 43 82Z" fill="#f4f4f4"/><path d="M36 100Q60 114 84 100L90 120H30Z" fill="#2f4a67"/></svg>');
const UA_AV3='data:image/svg+xml;utf8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" fill="#dbe4f4"/><circle cx="60" cy="62" r="29" fill="#d9a67c"/><path d="M31 58Q34 28 60 28Q86 28 89 58Q76 44 60 44Q44 44 31 58Z" fill="#4a3b32"/><circle cx="50" cy="63" r="3" fill="#222"/><circle cx="70" cy="63" r="3" fill="#222"/><path d="M50 76Q60 83 70 76" fill="none" stroke="#7a3b2e" stroke-width="3" stroke-linecap="round"/><path d="M34 98Q60 112 86 98L92 120H28Z" fill="#355c7d"/><path d="M44 96Q60 108 76 96" fill="none" stroke="#f2c230" stroke-width="7"/></svg>');
const UA_DEF={geminiMode:'always',name:'عم عزيز',avatar:'a1',avatarData:'',voice:'elder',voiceName:'',rate:1,speak:false,style:'egy',alertOn:true,alertAt:10,alertPer:'month',alertMin:3,reportOn:false,reportTime:'17:00',who:'managers',users:[],perms:{view:true,edit:true,pdf:true,cust:true},cloudAI:false};
const uaCfg=()=>{const u=(S.settings&&S.settings.uncle)||{};return{...UA_DEF,...u,perms:{...UA_DEF.perms,...(u.perms||{})},users:Array.isArray(u.users)?u.users:[]}};
const uaName=()=>uaCfg().name||UA_DEF.name;
const uaAllowed=()=>!!S.me; /* عم عزيز متاح لكل أعضاء الفريق؛ نطاق البيانات يحدده الدور */
const uaAvatar=()=>{const c=uaCfg();return c.avatar==='custom'&&c.avatarData?c.avatarData:({a1:UA_AV1,a2:UA_AV2,a3:UA_AV3}[c.avatar]||UA_AV1)};
const uaP=(eg,fm)=>uaCfg().style==='formal'&&fm?fm:eg;
const uaFirst=()=>(String((S.me&&S.me.name)||'').trim().split(/\s+/)[0]||'')+'\u200F';
/* ---- text helpers ---- */
const uaN=s=>String(s==null?'':s).toLowerCase().replace(/[\u064B-\u065F\u0670\u0640]/g,'').replace(/[أإآٱ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[؟?!،,;:"'«»()]/g,' ').replace(/\s+/g,' ').trim();
const UA_SEV={critical:'حرج',major:'رئيسي',minor:'بسيط'},uaDeptAr=(g,id)=>{const d=libDepts(g).find(x=>x[0]===id);return d?d[2]:'غير مصنف'};
const uaNum=k=>'①②③④⑤⑥⑦⑧⑨⑩'[k]||(k+1)+'-';
const uaPad=n=>String(n).padStart(2,'0'),uaYmd=d=>d.getFullYear()+'-'+uaPad(d.getMonth()+1)+'-'+uaPad(d.getDate()),uaAdd=(d,k)=>{const x=new Date(d);x.setDate(x.getDate()+k);return x};
const uaPct=x=>x==null?'—':(Math.round(x*10)/10)+'%',uaG=g=>({jacket:'جاكيت',trousers:'بنطلون',vest:'فيست',shorts:'شورت'}[g]||g||''),uaDate=i=>String(i.date||'').slice(0,10);
const UA_MON=['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'],UA_MONN=UA_MON.map(uaN);
function uaMonthP(y,mo,cur){const a=new Date(y,mo,1),e=new Date(y,mo+1,0),td=new Date(),end=cur&&td<e?new Date(td.getFullYear(),td.getMonth(),td.getDate()):e,pa=new Date(y,mo-1,1),pe=new Date(y,mo,0);return{from:uaYmd(a),to:uaYmd(end),label:cur?'الشهر ده':UA_MON[mo]+' '+y,prev:{from:uaYmd(pa),to:uaYmd(pe),label:UA_MON[pa.getMonth()]+' '+pa.getFullYear()}}}
function uaPeriod(n){
 const now=new Date(),td=new Date(now.getFullYear(),now.getMonth(),now.getDate());let m;
 const mk=(a,b,label,pl)=>{const k=Math.round((b-a)/864e5)+1;return{from:uaYmd(a),to:uaYmd(b),label,prev:{from:uaYmd(uaAdd(a,-k)),to:uaYmd(uaAdd(a,-1)),label:pl}}};
 if(m=n.match(/اخر (\d+) (?:يوم|ايام)/)){const k=Math.max(1,Math.min(365,+m[1]));return mk(uaAdd(td,-(k-1)),td,'آخر '+k+' يوم','الفترة اللي قبلها')}
 {const dm=[...n.matchAll(/(?:^|\s)(\d{1,2})[\/-](\d{1,2})(?:[\/-](\d{2,4}))?(?=\s|$)/g)];if(dm.length){const d2=x=>new Date(x[3]?(x[3].length===2?2000+ +x[3]:+x[3]):now.getFullYear(),+x[2]-1,+x[1]),a=d2(dm[0]),b=dm[1]?d2(dm[1]):a;if(!isNaN(a)&&!isNaN(b)&&b>=a&&+dm[0][1]<=31&&+dm[0][2]<=12)return mk(a,b,a.getTime()===b.getTime()?uaYmd(a):'من '+uaYmd(a)+' إلى '+uaYmd(b),'الفترة اللي قبلها')}}
 if(/امبارح|مبارح|امس/.test(n))return mk(uaAdd(td,-1),uaAdd(td,-1),'امبارح','اللي قبله');
 if(/النهارده|النهاردا|انهارده|اليوم|دلوقتي|دلوقت/.test(n))return mk(td,td,'النهاردة','امبارح');
 const mi=UA_MONN.findIndex(x=>n.includes(x));if(mi>=0){const y=mi>now.getMonth()?now.getFullYear()-1:now.getFullYear();return uaMonthP(y,mi,y===now.getFullYear()&&mi===now.getMonth())}
 if(/الاسبوع|اسبوع/.test(n)){const sun=uaAdd(td,-td.getDay()),last=/فات|الماضي|السابق/.test(n);return last?mk(uaAdd(sun,-7),uaAdd(sun,-1),'الأسبوع اللي فات','الأسبوع اللي قبله'):mk(sun,td,'الأسبوع ده','الأسبوع اللي فات')}
 if(/الشهر|شهر/.test(n)){const last=/فات|الماضي|السابق/.test(n),d=new Date(now.getFullYear(),now.getMonth()-(last?1:0),1);return uaMonthP(d.getFullYear(),d.getMonth(),!last)}
 if(/السنه|سنه|العام/.test(n))return mk(new Date(now.getFullYear(),0,1),td,'السنة دي','السنة اللي فاتت');
 return null}
function uaFilters(n){
 const f={},cs=customerList().map(c=>[c,uaN(c)]).filter(x=>x[1]&&n.includes(x[1])).sort((a,b)=>b[1].length-a[1].length);if(cs[0])f.cu=cs[0][0];
 if(/بنطلون|بنطل|pants|trouser/.test(n))f.g='trousers';else if(/فيست|صديري|vest/.test(n))f.g='vest';else if(/شورت|short/.test(n))f.g='shorts';else if(/جاكيت|جاكت|سترة|jacket/.test(n))f.g='jacket';
 if(/بري ?فاينل|قبل النهائي|prefinal|pre-final/.test(n))f.ty='prefinal';else if(/فاينل|نهائي|final/.test(n))f.ty='final';
 const names=isMgr()?[...new Set([...S.members.map(m=>m.name),...S.ins.map(i=>i.inspectorName)].filter(Boolean))]:[S.me&&S.me.name].filter(Boolean),hit=names.map(x=>[x,uaN(x)]).filter(([x,k])=>k.length>=3&&(n.includes(k)||k.split(' ').some(w=>w.length>=4&&(' '+n+' ').includes(' '+w+' ')))).sort((a,b)=>b[1].length-a[1].length);if(!isMgr()&&S.me)f.ins=S.me.name;else if(hit[0])f.ins=hit[0][0];
 return f}
const uaFLabel=f=>[f.cu&&'العميل '+f.cu,f.g&&uaG(f.g),f.ty&&(f.ty==='final'?'فاينل':'بري فاينل'),f.ins&&'المفتش '+f.ins].filter(Boolean).join(' · ');
/* ---- data ---- */
const uaVisible=()=>S.ins.filter(i=>!i.deletedAt&&(isMgr()||mine(i)));
function uaRows(per,f){return uaVisible().filter(i=>['approved','rejected'].includes(i.status)&&(!per||(uaDate(i)>=per.from&&uaDate(i)<=per.to))&&(!f.cu||norm(i.customer)===norm(f.cu))&&(!f.ty||i.inspType===f.ty)&&(!f.ins||norm(i.inspectorName)===norm(f.ins))&&(!f.g||garmentsOf(i.garmentType).includes(f.g)))}
const uaSmp=i=>num(i.sampleSize)||(i.aql?num(i.aql.sampleSize):0);
function uaDeptName(g,d){const ds=libDepts(g),k=uaN(d.deptName||d.deptAr||''),hit=ds.find(x=>x[0]===d.deptId)||ds.find(x=>uaN(x[1])===k||uaN(x[2])===k||uaN(x[2])===uaN(d.deptAr||''));return hit?hit[2]:(d.deptAr||d.deptName||'غير محدد')}
function uaStats(rows,f){
 const g0=f.g||null,acc=rows.filter(i=>i.status==='approved').length,sev={critical:0,major:0,minor:0},dm=new Map(),pm=new Map(),smpG={};let unk=0,tp=0;
 rows.forEach(i=>{const s=uaSmp(i),gl=garmentsOf(i.garmentType);gl.forEach(g=>{if(!g0||g===g0)smpG[g]=(smpG[g]||0)+s});
  (i.defs||[]).forEach(d=>{const g=d.garment||gl[0];if(g0&&g!==g0)return;const p=num(d.pieces)||0,o=num(d.occurrences)||0;tp+=p;if(sev[d.severity]!=null)sev[d.severity]+=p;
   const nm=d.nameAr||d.nameEn||'?',k=uaN(nm),e=dm.get(k)||{name:nm,pieces:0,occ:0};e.pieces+=p;e.occ+=o;dm.set(k,e);
   const dn=uaDeptName(g,d);if(dn==='غير محدد')unk+=p;const dk=g+'|'+uaN(dn),de=pm.get(dk)||{g,name:dn,pieces:0};de.pieces+=p;pm.set(dk,de)})});
 Object.keys(smpG).forEach(g=>{if(smpG[g]>0)libDepts(g).forEach(dd=>{const k=g+'|'+uaN(dd[2]);if(!pm.has(k))pm.set(k,{g,name:dd[2],pieces:0})})});
 const depts=[...pm.values()].filter(x=>x.name!=='غير محدد'&&smpG[x.g]>0).map(x=>({...x,smp:smpG[x.g],rate:x.pieces/smpG[x.g]*100})).sort((a,b)=>b.rate-a.rate||a.name.localeCompare(b.name));
 const rej=rows.length-acc;
 return{total:rows.length,acc,rej,rate:rows.length?rej/rows.length*100:null,sev,tp,unk,defs:[...dm.values()].sort((a,b)=>b.pieces-a.pieces||b.occ-a.occ),depts}}
const uaDLbl=(d,f)=>d.name+(f&&f.g?'':' ('+uaG(d.g)+')');
function uaBestDepts(st){const ds=st.depts;if(!ds.length)return[];const mn=ds[ds.length-1].rate;return ds.filter(d=>d.rate===mn)}
/* ---- answers ---- */
const uaNoData=(per,f)=>uaP('مفيش بيانات ','لا توجد بيانات ')+(per?per.label:'')+(uaFLabel(f)?' ('+uaFLabel(f)+')':'')+uaP(' يا '+uaFirst()+'، ومش هألّف أرقام.','.');
function uaRateLine(st,pv,per){let s='نسبة الرفض '+uaPct(st.rate)+' ('+st.rej+' من '+st.total+')';if(pv&&pv.total&&per&&per.prev){const d=st.rate-pv.rate;s+=' — '+(Math.abs(d)<0.05?'زي ':(d>0?'أعلى من ':'أقل من '))+per.prev.label+' ('+uaPct(pv.rate)+')'}return s}
function uaAnalyze(per,f,dflt){
 const rows=uaRows(per,f);if(!rows.length)return uaNoData(per,f);const st=uaStats(rows,f),pv=per.prev?uaStats(uaRows(per.prev,f),f):null,L2=[];
 L2.push(uaP('اسمع مني يا '+uaFirst()+'، دي صورة '+per.label+(uaFLabel(f)?' ('+uaFLabel(f)+')':'')+(dflt?' (من غير ما تحدد فترة، فاخدت الشهر ده)':'')+':','التحليل — '+per.label+(uaFLabel(f)?' ('+uaFLabel(f)+')':'')+':'));
 L2.push('• الفحوصات: '+st.total+' — مقبول '+st.acc+' / مرفوض '+st.rej);L2.push('• '+uaRateLine(st,pv,per));
 const dd=st.depts;if(dd.length&&st.tp>0){const w=dd[0];L2.push('• أسوأ قسم: '+uaDLbl(w,f)+' — '+uaPct(w.rate)+' ('+w.pieces+' قطعة)');const b=uaBestDepts(st);L2.push('• أحسن قسم: '+b.slice(0,3).map(x=>uaDLbl(x,f)).join(' و ')+' — '+uaPct(b[0].rate)+(b[0].rate===0?' (مفيش عيوب)':''))}
 else L2.push('• مفيش عيوب مسجلة في الفحوصات دي');
 const top=st.defs.slice(0,5);if(top.length){L2.push('• أكتر '+top.length+' عيوب (بالقطع المتأثرة):');top.forEach((d,k)=>L2.push('   '+uaNum(k)+' '+d.name+' — '+d.pieces+' قطعة'))}
 if(st.unk>0)L2.push('• تنبيه: '+st.unk+' قطعة عيوب من غير قسم محدد');
 return L2.join('\n')}
function uaSummary(per,f){
 const rows=uaRows(per,f);if(!rows.length)return uaNoData(per,f);const st=uaStats(rows,f),pv=per.prev?uaStats(uaRows(per.prev,f),f):null,L2=['ملخص '+per.label+(uaFLabel(f)?' ('+uaFLabel(f)+')':'')+':'];
 L2.push('①'+' عملنا '+st.total+' فحص: '+st.acc+' اتقبل و'+st.rej+' اترفض');L2.push('② '+uaRateLine(st,pv,per));
 if(st.depts.length&&st.tp>0)L2.push('③ أكتر قسم فيه عيوب: '+uaDLbl(st.depts[0],f)+' ('+uaPct(st.depts[0].rate)+')');
 if(st.defs.length)L2.push('④ أكتر عيب: '+st.defs[0].name+' ('+st.defs[0].pieces+' قطعة)');
 const cm=new Map();rows.forEach(i=>{const c=i.customer||'بدون عميل';cm.set(c,(cm.get(c)||0)+1)});const cb=[...cm.entries()].sort((a,b)=>b[1]-a[1])[0];if(cb)L2.push('⑤ أكتر عميل اتفحصله: '+cb[0]+' ('+cb[1]+' فحص)');
 return L2.join('\n')}
function uaByKey(rows,keyFn){const m=new Map();rows.forEach(i=>{const k=keyFn(i)||'—',e=m.get(k)||{k,n:0,rej:0,p:0};e.n++;if(i.status==='rejected')e.rej++;e.p+=(i.defs||[]).reduce((a,d)=>a+(num(d.pieces)||0),0);m.set(k,e)});return[...m.values()].sort((a,b)=>b.n-a.n||a.k.localeCompare(b.k))}
const uaStAr=s=>({approved:'مقبول',rejected:'مرفوض',draft:'مسودة',pending_review:'مستني المراجعة',submitted:'مستني المراجعة',in_progress:'جاري'})[s]||s;
function uaInfo(i){return'• '+i.id+' — '+uaDate(i)+' — '+(i.customer||'بدون عميل')+(i.orderNo?' — PO '+i.orderNo:'')+' — '+uaStAr(i.status)}
function uaFindIns(tok){const k=uaN(tok).replace(/\s/g,'');if(!k)return[];const k2=k.replace(/^po-?/,''),fl=i=>[i.id,i.orderNo,i.poCustomer,i.salesOrder].map(x=>uaN(x||'').replace(/\s/g,'')),V=uaVisible(),ex=V.filter(i=>fl(i).some(f=>f&&(f===k||f===k2||f.replace(/^po-?/,'')===k2))),pt=V.filter(i=>!ex.includes(i)&&k2.length>=3&&fl(i).some(f=>f&&f.includes(k2)));return ex.concat(pt)}
function uaInsDetail(i){const ds=i.defs||[],tp=ds.reduce((a,d)=>a+(num(d.pieces)||0),0);return['تقرير '+i.id+':','• التاريخ: '+uaDate(i),'• العميل: '+(i.customer||'—'),'• PO: '+(i.orderNo||'—')+' — الموديل: '+(i.model||'—'),'• القطعة: '+garmentsOf(i.garmentType).map(uaG).join(' + ')+' — النوع: '+(i.inspType==='prefinal'?'بري فاينل':i.inspType==='final'?'فاينل':'غير محدد'),'• المفتش: '+(i.inspectorName||'—'),'• حجم العينة: '+(uaSmp(i)||'—'),'• النتيجة: '+uaStAr(i.status),'• العيوب: '+ds.length+' عيب — '+tp+' قطعة متأثرة'+(ds.length?'\n'+ds.slice(0,8).map(d=>'   - '+(d.nameAr||d.nameEn)+' ('+(num(d.pieces)||0)+' قطعة)').join('\n'):'')].join('\n')}
/* ---- brain: forgiving Egyptian-Arabic understanding (word rules + fuzzy matching + memory; no AI service) ---- */
let UA_PEND=null,UA_LAST=null,UA_CTX={},UA_ASK=null,UA_INS_FLOW=null,UA_INS_SEED=null;
const UA_YES=/^(ايوه|ايوا|ايو|اي|اه|اكد|اوكي|ok|تمام|ماشي|نفذ|موافق|yes|اكيد|يلا)( |$)/,UA_NO=/^(لا|لأ|الغي|الغاء|بلاش|ماتنفذش|cancel|no|مش عايز|مش عاوز)( |$)/;
function uaReply(t,extra){return{text:t,...(extra||{})}}
const UA_CL=/^(?:وال|بال|فال|كال|لل|ال|و|ب|ف|ل)/;
function uaLev(a,b){if(a===b)return 0;const m=a.length,n=b.length;if(Math.abs(m-n)>2)return 9;let p=Array.from({length:n+1},(_,j)=>j);for(let i=1;i<=m;i++){const q=[i];for(let j=1;j<=n;j++)q[j]=Math.min(p[j]+1,q[j-1]+1,p[j-1]+(a[i-1]===b[j-1]?0:1));p=q}return p[n]}
function uaMkHas(n){const toks=n.split(' ').filter(Boolean);return ws=>ws.some(w=>{w=uaN(w);if(w.includes(' '))return n.includes(w);const wb=w.replace(UA_CL,'')||w;return toks.some(t=>{if(t===w)return true;const tb=t.replace(UA_CL,'')||t;if(tb===wb)return true;if(wb.length>=5){const d=uaLev(tb,wb);return d<=(wb.length>=8?2:1)}if(wb.length===4&&tb.length===5)return uaLev(tb,wb)<=1;return false})})}
function uaRef(n){const toks=n.split(' ');for(let k=0;k<toks.length;k++){const t=toks[k];if(/^(?=[a-z0-9\-\/]*[a-z])(?=[a-z0-9\-\/]*\d)[a-z0-9][a-z0-9\-\/]{2,}$/.test(t)&&!/^\d{1,2}[\/-]\d{1,2}([\/-]\d{2,4})?$/.test(t)||/^\d{5,}$/.test(t))return t;if(/^(رقم|no|number)$/.test(t)&&toks[k+1]&&/^[a-z0-9][a-z0-9\-\/]*$/.test(toks[k+1]))return toks[k+1]}return''}
function uaResolve(c){
 let hit=[];const tok=c.ref;
 if(tok)hit=uaFindIns(tok);else if(UA_CTX.report&&Date.now()-(UA_CTX.at||0)<6e5&&(c.verb==='عدل'||/(ده|دا|دي|نفسه|التقرير|الفحص)/.test(c.n))){const i=uaVisible().find(x=>x.id===UA_CTX.report);if(i)hit=[i]}
 if(!tok&&!hit.length)return{reply:uaReply('تقصد أنهي تقرير؟ اكتب رقم الـPO أو كود التقرير، مثلاً: "'+(c.verb||'افتح')+' تقرير PO-1234".')};
 if(!hit.length)return{reply:uaReply('مالقتش تقرير بالرقم "'+String(tok).toUpperCase()+'". اتأكد من الرقم أو اكتب جزء منه.')};
 if(hit.length>1)return{reply:uaReply('لقيت '+hit.length+' تقارير، تقصد انهي واحد؟\n'+hit.slice(0,6).map(uaInfo).join('\n'),{chips:hit.slice(0,6).map(i=>({t:i.id,cmd:(c.verb||'تفاصيل')+' تقرير '+i.id}))})};
 return{ins:hit[0]}}
/* ---- phrases for "how do I ...?" (static help about this app) ---- */
const UA_FAQ=[
 [['فحص جديد','ابدا فحص','اعمل فحص','اسجل فحص','افتح فحص'],'فحص جديد:\n① من القايمة اضغط «فحص جديد»\n② اختار العميل واكتب رقم الأوردر (أو اضغط «اختر من خطة الشحن»)\n③ سجّل العيوب والقياسات والصور\n④ ابعت التقرير للمراجعة أو اعتمده.'],
 [['اضيف اوردر','ضيف اوردر','اوردر جديد','اضافه اوردر','اضافة اوردر'],'إضافة أوردر في «خطة الشحن»: اضغط «＋ أوردر» واكتب الـPO والعميل والموديل والكمية وتاريخ الشحن، واختار المفتش المسؤول، ثم «حفظ».'],
 [['استورد','لصق اوردر','الصق اوردر','استيراد'],'استيراد الأوردرات: في «خطة الشحن» اضغط «📥 استيراد»، وإما تلصق صفوف من الإكسل (PO، العميل، الموديل، الكمية، تاريخ الشحن، النوع) أو تسحبها من قايمة أصناف العميل.'],
 [['اوزع','توزيع الاوردر','اعين مفتش','حدد مفتش','وزع'],'توزيع الأوردرات: في «خطة الشحن» اضغط «👤 تعيين» على الأوردر، أو «⚡ توزيع تلقائي» وهو بيوازن بالكمية وبيبدأ بالأقرب شحنًا. وتقدر تحدد كذا أوردر بزر «☑ تحديد».'],
 [['اضيف عيب','ضيف عيب','عيب جديد','اضافه عيب','اضافة عيب'],'إضافة عيب: «مكتبة العيوب» ← اختار نوع القطعة ← اختار القسم ← «إضافة عيب في هذا القسم»، واكتب الاسم بالعربي والإنجليزي.'],
 [['اضيف قسم','ضيف قسم','قسم جديد','اضافه قسم','اضافة قسم'],'إضافة قسم: «مكتبة العيوب» ← اختار نوع القطعة ← «＋ إضافة قسم»، واكتب الاسم بالعربي والإنجليزي.'],
 [['تقرير شهري','التقرير الشهري','اطلع تقرير الشهر','pdf للشهر'],'التقرير الشهري: من القايمة «التقرير الشهري»، اختار الشهر والفلاتر، وفيه تبويبات: التقرير واتجاه الجودة ومقارنة الأقسام، وتحت زر «تحميل PDF» و«إرسال واتساب».'],
 [['اغير الصوت','غير الصوت','اسم عم عزيز','صوت عم عزيز','اغير الاسم'],'إعدادات المساعد: اضغط ⚙ فوق في شاشة عم عزيز (للمدير)، وهناك الاسم والصورة والصوت والتنبيهات والصلاحيات.'],
 [['استرجع','رجع التقرير','سله المحذوفات','المحذوفات ازاي'],'استرجاع تقرير ممسوح: من «أرشيف الفحوصات» افتح سلة المحذوفات واضغط استرجاع (متاح 30 يوم).'],
 [['اضيف مفتش','ضيف مفتش','عضو جديد','اضافه عضو','اضافة عضو'],'إضافة مفتش: «لوحة المدير» ← «الأعضاء» ← اكتب الاسم والرقم السري واختار الدور ثم «إضافة عضو».']
];
function uaFaq(n){if(!/(ازاي|كيف|طريقه|خطوات|فين|اعمل ايه)/.test(n)&&!/^(اضيف|ضيف|غير)/.test(n))return null;for(const [ks,a] of UA_FAQ)if(ks.some(k=>n.includes(uaN(k))))return a;return null}
/* ---- learned phrases + unknown phrases (this device only) ---- */
const uaLearned=()=>{try{return JSON.parse(LS.get('ua_learn')||'{}')||{}}catch(e){return{}}};
function uaLearn(cmd){if(!UA_ASK||!cmd)return;const m=uaLearned();m[UA_ASK.n]=cmd;const k=Object.keys(m);if(k.length>200)delete m[k[0]];LS.set('ua_learn',JSON.stringify(m));UA_ASK=null}
const uaUnknown=()=>{try{const a=JSON.parse(LS.get('ua_unknown')||'[]');return Array.isArray(a)?a:[]}catch(e){return[]}};
function uaLogUnknown(raw){const a=uaUnknown().filter(x=>x!==raw);a.push(String(raw).slice(0,160));LS.set('ua_unknown',JSON.stringify(a.slice(-50)))}
/* ---- group-by engine: "اكتر مفتش لقى عيوب", "اسوأ عميل", "كام فحص كل يوم" ---- */
function uaGeneric(c){
 const {n,has,f}=c,per=c.per0||uaPeriod('الشهر'),rows=uaRows(per,f);
 const DIMS=[['inspector','المفتش',['مفتش','مفتشين','فاحص','مراقب'],i=>i.inspectorName],['customer','العميل',['عميل','عملاء','زبون'],i=>i.customer],['type','نوع الفحص',['نوع الفحص','فاينل','بري فاينل'],i=>i.inspType==='prefinal'?'بري فاينل':i.inspType==='final'?'فاينل':'غير محدد'],['day','اليوم',['يوم','ايام','يوميا'],i=>uaDate(i)],['dept','القسم',['قسم','اقسام'],null],['defect','العيب',['عيب','عيوب'],null],['garment','القطعة',['قطعه','قطع','جاكيت','بنطلون','فيست','شورت','صنف','اصناف'],null]];
 let dim=DIMS.find(d=>d[2].some(w=>n.includes(uaN(w))));if(!dim&&/(^| )مين( |$)/.test(n)&&has(['اكتر','اكثر','اقل','احسن','افضل','اسوا']))dim=DIMS[0];
 const low=has(['اقل','احسن','افضل','ارحم','اندر']),rateQ=has(['نسبه','معدل'])&&has(['رفض','مرفوض','مرفوضه']),pieceQ=has(['عيب','عيوب','قطع','مشاكل','مشكله']),rejQ=has(['رفض','مرفوض','مرفوضه','اترفض','يرفض']),avgQ=has(['متوسط','معدل']);
 const tag=uaFLabel(f)?' · '+uaFLabel(f):'';
 if(avgQ&&!rateQ&&(!dim||dim[0]==='defect')){const st=uaStats(rows,f);if(!rows.length)return uaNoData(per,f);const smp=rows.reduce((a,i)=>a+uaSmp(i),0);return'متوسط القطع المعيبة للفحص الواحد ('+per.label+tag+'): '+(Math.round(st.tp/rows.length*10)/10)+' قطعة (إجمالي '+st.tp+' قطعة في '+rows.length+' فحص).'+(smp?'\nنسبة القطع المعيبة من العينات: '+uaPct(st.tp/smp*100):'')}
 if(!dim)return null;
 if(!rows.length)return uaNoData(per,f);
 let tbl=[],label,unit;
 if(dim[0]==='dept'||dim[0]==='defect'){const st=uaStats(rows,f);if(dim[0]==='dept'){tbl=st.depts.map(d=>({k:uaDLbl(d,f),v:d.pieces,s:uaPct(d.rate)}));label='الأقسام بالقطع المعيبة'}else{tbl=st.defs.map(d=>({k:d.name,v:d.pieces,s:d.occ+' مرة'}));label='العيوب'}unit='قطعة'}
 else if(dim[0]==='garment'){const m=new Map();rows.forEach(i=>{const gl=garmentsOf(i.garmentType);gl.forEach(g=>{const e=m.get(g)||{k:uaG(g),n:0,rej:0,p:0};e.n++;if(i.status==='rejected')e.rej++;(i.defs||[]).forEach(d=>{if((d.garment||gl[0])===g)e.p+=num(d.pieces)||0});m.set(g,e)})});const a=[...m.values()];tbl=a.map(e=>rateQ||rejQ&&!pieceQ?{k:e.k,v:rateQ?e.rej/e.n*100:e.rej,s:e.rej+' من '+e.n}:pieceQ?{k:e.k,v:e.p,s:e.n+' فحص'}:{k:e.k,v:e.n,s:e.rej+' مرفوض'});unit=rateQ?'%':pieceQ?'قطعة':'فحص';label='القطع'}
 else{const a=uaByKey(rows,dim[3]);tbl=a.map(e=>rateQ?{k:e.k,v:e.rej/e.n*100,s:e.rej+' من '+e.n}:pieceQ?{k:e.k,v:e.p,s:e.n+' فحص'}:rejQ?{k:e.k,v:e.rej,s:'من '+e.n+' فحص'}:{k:e.k,v:e.n,s:e.rej+' مرفوض'});unit=rateQ?'%':pieceQ?'قطعة':rejQ?'مرفوض':'فحص';label=dim[1]}
 if(!tbl.length)return'مفيش بيانات كفاية ('+per.label+tag+').';
 tbl.sort((a,b)=>low?a.v-b.v:b.v-a.v);const top=tbl.slice(0,5),fmt=v=>unit==='%'?uaPct(v):(Math.round(v*10)/10)+' '+unit,sup=/(اكتر|اكثر|اعلي|اسوا|اقل|احسن|افضل|اضعف|ارحم)/.test(n);
 return(sup?(low?'الأقل':'الأكتر')+' — ':'')+label+' ('+per.label+tag+(unit==='%'?' — بالنسبة للرفض':'')+'):\n'+top.map((e,i)=>uaNum(i)+' '+e.k+' — '+fmt(e.v)+' ('+e.s+')').join('\n')}
const UA_FIELDS=[['customer','العميل',/^(?:ال)?عميل$/],['model','الموديل',/^(?:ال)?موديل$/],['color','اللون',/^(?:ال)?لون$/],['orderQty','الكمية',/^(?:ال)?كمي[ةه]$/],['style','الستايل',/^(?:ال)?ستايل$/],['orderNo','رقم الطلبية',/^(?:ال)?(?:طلبي[ةه]|[اأ]ورد?ر)$/]];
function uaFieldFromRaw(raw){const m=String(raw).match(/(?:^|\s)((?:ال)?(?:عميل|موديل|لون|كمي[ةه]|ستايل|طلبي[ةه]|[اأ]ورد?ر))\s*(?:إلى|الى|إلي|الي|لـ|ل|ب)\s*(.+)$/);if(!m)return null;const w=uaN(m[1]),f=UA_FIELDS.find(x=>x[2].test(w));if(!f)return null;let v=m[2].replace(/\s*(?:في|ب)?\s*(?:تقرير|فحص)\s*(?:رقم\s*)?\S+\s*$/,'').trim();return v?{key:f[0],label:f[1],val:v}:null}
const UA_DATA=new Set(['finished','hasDefects','analyze','summary','rate','dept','topDefects','count','inspectors','customers','customerOne','rejList','generic','trend','compare','ship','library','custItems','pdf']);
const UA_H={};
const uaTagOf=(per,f)=>' ('+per.label+(uaFLabel(f)?' · '+uaFLabel(f):'')+')';
const uaOpen=i=>({open:'#/i/'+i.id});
UA_H.analyze=c=>uaReply(uaAnalyze(c.per0||uaPeriod('الشهر'),c.f,!c.per0));
UA_H.summary=c=>uaReply(uaSummary(c.per0||uaPeriod('اليوم'),c.f));
UA_H.pdf=c=>{if(!uaCfg().perms.pdf)return uaReply('مش مسموحلي أعمل تقارير PDF.');const per=c.per0||uaPeriod('الشهر'),rows=uaRows(per,c.f);if(!rows.length)return uaReply(uaNoData(per,c.f));return uaReply('جهزتلك تقرير '+per.label+(uaFLabel(c.f)?' ('+uaFLabel(c.f)+')':'')+' — '+rows.length+' فحص. نزّله أو ابعته واتساب:',{pdf:{from:per.from,to:per.to,label:per.label,f:c.f}})};
UA_H.rate=c=>{const per=c.per0||uaPeriod('الشهر'),rows=uaRows(per,c.f);if(!rows.length)return uaReply(uaNoData(per,c.f));const st=uaStats(rows,c.f);return uaReply(uaRateLine(st,per.prev?uaStats(uaRows(per.prev,c.f),c.f):null,per)+uaTagOf(per,c.f)+(c.per0?'':' (الشهر ده لأنك ما حددتش فترة)'))};
UA_H.dept=c=>{const per=c.per0||uaPeriod('الشهر'),rows=uaRows(per,c.f),tag=uaTagOf(per,c.f);if(!rows.length)return uaReply(uaNoData(per,c.f));const st=uaStats(rows,c.f);if(!st.depts.length)return uaReply('مفيش بيانات أقسام'+tag+'.');
 const bad=c.has(['اسوا','اضعف','اوحش','اخطر','اكتر','اكثر','اعلي']),good=c.has(['احسن','افضل','اقل','ارحم']),w=st.depts[0],b=uaBestDepts(st);
 if(bad&&!good)return uaReply(st.tp>0?'أسوأ قسم'+tag+': '+uaDLbl(w,c.f)+' — '+uaPct(w.rate)+' ('+w.pieces+' قطعة متأثرة من '+w.smp+' عينة).':'مفيش عيوب مسجلة'+tag+'.');
 if(good&&!bad)return uaReply('أحسن قسم'+tag+': '+b.slice(0,3).map(x=>uaDLbl(x,c.f)).join(' و ')+' — '+uaPct(b[0].rate)+(b[0].rate===0?' (مفيش عيوب)':'')+'.');
 return uaReply('ترتيب الأقسام'+tag+' (من الأسوأ للأحسن):\n'+st.depts.slice(0,8).map((d,i)=>uaNum(i)+' '+uaDLbl(d,c.f)+' — '+uaPct(d.rate)+' ('+d.pieces+' قطعة)').join('\n'))};
UA_H.topDefects=c=>{const per=c.per0||uaPeriod('الشهر'),rows=uaRows(per,c.f),tag=uaTagOf(per,c.f);if(!rows.length)return uaReply(uaNoData(per,c.f));const st=uaStats(rows,c.f),mm=c.n.match(/(\d+)/),k=mm?Math.min(20,Math.max(1,+mm[1])):5,top=st.defs.slice(0,k);if(!top.length)return uaReply('مفيش عيوب مسجلة'+tag+'.');return uaReply('أكتر '+top.length+' عيوب'+tag+' (بالقطع المتأثرة):\n'+top.map((d,i)=>uaNum(i)+' '+d.name+' — '+d.pieces+' قطعة ('+d.occ+' مرة)').join('\n'))};
UA_H.inspectors=c=>{const per=c.per0||uaPeriod('الشهر'),rows=uaRows(per,c.f);if(!rows.length)return uaReply(uaNoData(per,c.f));const a=uaByKey(rows,i=>i.inspectorName);return uaReply('المفتشين'+uaTagOf(per,c.f)+':\n'+a.slice(0,10).map(x=>'• '+x.k+' — '+x.n+' فحص ('+x.rej+' مرفوض'+(x.n?' — '+uaPct(x.rej/x.n*100):'')+') — '+x.p+' قطعة عيوب').join('\n'))};
UA_H.customers=c=>{const per=c.per0||uaPeriod('الشهر'),rows=uaRows(per,c.f);if(!rows.length)return uaReply(uaNoData(per,c.f));const a=uaByKey(rows,i=>i.customer||'بدون عميل');return uaReply('العملاء'+uaTagOf(per,c.f)+':\n'+a.slice(0,10).map(x=>'• '+x.k+' — '+x.n+' فحص ('+x.rej+' مرفوض)').join('\n'))};
UA_H.customerOne=c=>{const per=c.per0||uaPeriod('الشهر'),rows=uaRows(per,c.f);if(!rows.length)return uaReply(uaNoData(per,c.f));const st=uaStats(rows,c.f),r=custRecFor(c.f.cu);return uaReply('العميل '+c.f.cu+' ('+per.label+'):\n• '+st.total+' فحص — '+uaRateLine(st,null,null)+'\n'+(st.defs[0]?'• أكتر عيب: '+st.defs[0].name+' ('+st.defs[0].pieces+' قطعة)\n':'')+(r&&r.phone?'• الرقم: '+r.phone:'• مفيش رقم متسجل'))};
UA_H.custItems=c=>{if(!c.f.cu){const a=(S.custs||[]).filter(x=>!x.deleted&&ciRecs(x).length);return uaReply(a.length?'قوائم أصناف العملاء:\n'+a.map(x=>'• '+x.name+' — '+ciRecs(x).length+' صنف').join('\n'):'مفيش عملاء ليهم قوائم أصناف لسه.')}const r=custRecFor(c.f.cu),its=ciRecs(r);return uaReply(its.length?'أصناف '+c.f.cu+' ('+its.length+'):\n'+its.slice(0,12).map(it=>'• '+[it.poCustomer||it.salesOrder||'—',it.model||it.style||'',it.color||'',it.orderQty?it.orderQty+' قطعة':''].filter(Boolean).join(' — ')).join('\n'):'العميل '+c.f.cu+' ملوش قايمة أصناف.')};
UA_H.count=c=>{const per=c.per0||uaPeriod('الشهر'),rows=uaRows(per,c.f);if(!rows.length)return uaReply(uaNoData(per,c.f));const st=uaStats(rows,c.f);return uaReply('عندنا '+st.total+' فحص'+uaTagOf(per,c.f)+': '+st.acc+' مقبول و'+st.rej+' مرفوض.')};
UA_H.rejList=c=>{const per=c.per0||uaPeriod('الشهر'),r=uaRows(per,c.f).filter(i=>i.status==='rejected'),tag=uaTagOf(per,c.f);return uaReply(r.length?'الفحوصات المرفوضة'+tag+': '+r.length+'\n'+r.slice(0,10).map(uaInfo).join('\n'):'مفيش فحوصات مرفوضة'+tag+'.')};
UA_H.last=c=>{const l=uaVisible().filter(i=>(!c.f.cu||norm(i.customer)===norm(c.f.cu))).sort((a,b)=>(b.createdAt||0)-(a.createdAt||0))[0];if(!l)return uaReply('مفيش تقارير.');UA_CTX.report=l.id;UA_CTX.at=Date.now();return uaReply(uaInsDetail(l),uaOpen(l))};
UA_H.detail=c=>{c.verb='تفاصيل';const r=uaResolve(c);if(r.reply)return r.reply;UA_CTX.report=r.ins.id;UA_CTX.at=Date.now();return uaReply(uaInsDetail(r.ins),{...uaOpen(r.ins),chips:[{t:'عدّل التقرير',cmd:'عدل تقرير '+r.ins.id},{t:'تحليل العيوب',cmd:'حلل عيوب '+(r.ins.customer||'')}]})};
UA_H.open=c=>{c.verb='افتح';const r=uaResolve(c);if(r.reply)return r.reply;UA_CTX.report=r.ins.id;UA_CTX.at=Date.now();return uaReply('لقيت التقرير '+r.ins.id+' ('+(r.ins.customer||'—')+' — PO '+(r.ins.orderNo||'—')+' — '+uaDate(r.ins)+'). دوس تفتحه:',uaOpen(r.ins))};
UA_H.editAsk=c=>{c.verb='عدل';const r=uaResolve(c);if(r.reply)return r.reply;const i=r.ins;UA_CTX.report=i.id;UA_CTX.at=Date.now();const ok=uaCfg().perms.edit&&uaCanEdit(i);
 return uaReply('لقيت التقرير '+i.id+' — '+(i.customer||'—')+' — PO '+(i.orderNo||'—')+' — '+uaStAr(i.status)+'.\n'+(ok?'تحب أعدّل فيه إيه؟ قولي مثلاً:\n• "غير العميل لـ ZARA"\n• "غير الكمية لـ 1200"\n• "غير الموديل لـ M5"\n• "عدل العيب من [القديم] لـ [الجديد]"\nأو افتح التقرير وعدّل بإيدك.':'مش مسموحلي أعدّل التقرير ده من هنا، بس تقدر تفتحه وتعدّل بنفسك.'),{...uaOpen(i),chips:ok?[{t:'غيّر العميل',fill:'غير العميل لـ '},{t:'غيّر الكمية',fill:'غير الكمية لـ '},{t:'غيّر الموديل',fill:'غير الموديل لـ '},{t:'عدّل عيب',fill:'عدل العيب من  لـ '}]:[]})};
UA_H.editField=c=>{const p=uaCfg();if(!p.perms.edit)return uaReply('مش مسموحلي أعدّل. المدير يفتحلي الصلاحية من إعدادات المساعد.');c.verb='عدل';const r=uaResolve(c);if(r.reply)return r.reply;const i=r.ins,fd=c.rawField;UA_CTX.report=i.id;UA_CTX.at=Date.now();if(!uaCanEdit(i))return uaReply('مش مسموحلي أعدّل التقرير ده ('+i.status+').');
 let v=fd.val;if(fd.key==='orderQty'){const q=num(String(v).replace(/[,\s]/g,''));if(!q)return uaReply('الكمية لازم تكون رقم.');v=String(q)}if(fd.key==='customer'){const m=customerList().find(x=>uaN(x)===uaN(v));if(m)v=m}
 const old=i[fd.key]||'';return uaAsk('هغيّر '+fd.label+' في التقرير '+i.id+(old?' من "'+old+'"':'')+' إلى "'+v+'".',async()=>{const cur=S.ins.find(x=>x.id===i.id);if(!cur)throw new Error('التقرير مش موجود');cur[fd.key]=v;cur.updatedAt=Date.now();(cur.history=cur.history||[]).push({at:Date.now(),by:(S.me&&S.me.name)||'',action:'assistant_field_changed'});await DB.put('inspections',cur);await audit('assistant_field_changed',cur.id,{field:fd.key,from:old,to:v});await loadAll();try{cloudAuto(true)}catch(e){}return'✔ تمام، '+fd.label+' في التقرير '+cur.id+' بقى "'+v+'".'})};
UA_H.editDefect=c=>uaEditDefect(c.n,c.raw);UA_H.editPhone=c=>uaEditPhone(c.n);UA_H.delete=c=>uaDelete(c.n);UA_H.ship=c=>uaShip(c.n,c.f);
UA_H.assignShip=c=>{
 if(!isMgr())return uaReply('توزيع الأوردرات وتغيير المفتش المسؤول من صلاحيات المدير فقط.');
 const hits=spAll().filter(l=>c.n.includes(uaN(l.po)));const line=hits.length===1?hits[0]:null;
 const members=S.members.filter(m=>m.active&&!['manager','owner'].includes(m.role)&&c.n.includes(uaN(m.name)));
 if(hits.length>1)return uaReply('رقم الـPO ده موجود في أكتر من صف. علشان ما أعيّنش صف غلط، افتح خطة الشحن واختار الصف المحدد باللون أو المجموعة أو السيريال.');
 if(!line)return uaReply('اكتب رقم الـPO بوضوح، مثال: «عيّن PO-123 على Aya».');
 if(members.length!==1)return uaReply(members.length?'فيه أكتر من مفتش بالاسم ده. اكتب الاسم كامل.':'اكتب اسم المفتش المسؤول مع رقم الـPO.');
 const m=members[0];
 return uaAsk('هعيّن الأوردر '+line.po+' ('+(line.customer||'بدون عميل')+' — '+spG(line.garment)+') على المفتش '+m.name+'.',async()=>{await spAssign([line],[m.id]);return '✔ تم تعيين '+line.po+' على '+m.name+'.'});
};
UA_H.depts=c=>{const gs=c.f.g?[c.f.g]:SINGLE;return uaReply('الأقسام:\n'+gs.map(g=>'• '+uaG(g)+': '+libDepts(g).map(d=>d[2]).join('، ')).join('\n'))};
UA_H.library=c=>{const {n,f}=c,gs=f.g?[f.g]:SINGLE,sev=/حرج/.test(n)?'critical':/رئيسي/.test(n)?'major':/بسيط/.test(n)?'minor':'',dq=(()=>{let b=null;SINGLE.forEach(g=>libDepts(g).forEach(d=>{[d[1],d[2]].forEach(x=>{const k=uaN(x);if(k&&n.includes(k)&&(!b||k.length>b.k.length))b={k,ar:d[2]}})}));return b})();
 const items=[];S.lib.filter(l=>l.active!==false).forEach(l=>gs.forEach(g=>{if(!(l.garments||[]).includes(g))return;if(sev&&l.severity!==sev)return;if(dq&&uaN(libDeptLabel(g,deptOfLib(l,g)))!==dq.k&&uaN(uaDeptAr(g,deptOfLib(l,g)))!==uaN(dq.ar))return;items.push({l,g})}));
 const names=[...new Set(items.map(x=>x.l.nameAr||x.l.nameEn))],tag=(f.g?uaG(f.g):'كل القطع')+(dq?' — '+dq.ar:'')+(sev?' — '+UA_SEV[sev]:'');
 if(!names.length)return uaReply('مفيش عيوب في المكتبة بالمواصفات دي ('+tag+').');
 return uaReply('مكتبة العيوب ('+tag+'): '+names.length+' عيب'+(c.has(['كام','عدد','كم'])&&names.length>15?'':':\n'+names.slice(0,15).map(x=>'• '+x).join('\n')+(names.length>15?'\n… وغيرهم '+(names.length-15):'')))};
UA_H.plans=c=>{const a=(S.plans||[]).filter(p=>p.active!==false);return uaReply(a.length?'خطط الـAQL ('+a.length+'):\n'+a.map(p=>'• '+p.name).join('\n'):'مفيش خطط AQL.')};
UA_H.audit=c=>{if(!isMgr())return uaReply('سجل العمليات متاح للمدير فقط.');let a=(S.audit||[]);const tk=c.ref;if(tk){const hit=uaFindIns(tk)[0];if(hit)a=a.filter(x=>x.rec===hit.id)}return uaReply(a.length?'آخر العمليات:\n'+a.slice(0,8).map(x=>'• '+new Date(x.at).toLocaleString('ar-EG')+' — '+x.by+' — '+String(x.action).replace(/_/g,' ')+(x.rec&&x.rec!=='settings'?' — '+x.rec:'')).join('\n'):'مفيش سجل عمليات.')};
UA_H.trash=c=>{const a=(S.trash||[]).filter(i=>isMgr()||mine(i));return uaReply(a.length?'سلة المحذوفات ('+a.length+'):\n'+a.slice(0,10).map(i=>'• '+i.id+' — '+(i.customer||'بدون عميل')+(i.orderNo?' — PO '+i.orderNo:'')+(i.deletedBy?' — مسحه '+i.deletedBy:'')).join('\n'):'سلة المحذوفات فاضية.')};
UA_H.trend=c=>{const per=c.per0||uaPeriod('الشهر'),rows=uaRows(per,c.f);if(!rows.length)return uaReply(uaNoData(per,c.f));if(!per.prev)return uaReply('مفيش فترة سابقة أقارن بيها.');const st=uaStats(rows,c.f),pv=uaStats(uaRows(per.prev,c.f),c.f);if(!pv.total)return uaReply('مفيش بيانات '+per.prev.label+' أقارن بيها.');
 const d=st.rate-pv.rate,L2=['الجودة'+uaTagOf(per,c.f)+' مقارنة بـ '+per.prev.label+':','• نسبة الرفض '+uaPct(st.rate)+' مقابل '+uaPct(pv.rate)+' — '+(Math.abs(d)<0.05?'ثابتة':d<0?'اتحسنت ('+uaPct(-d)+' أقل)':'ساءت ('+uaPct(d)+' أعلى)')];
 const pm=new Map(pv.depts.map(x=>[x.g+'|'+uaN(x.name),x.rate])),df=st.depts.map(x=>({x,d:pm.has(x.g+'|'+uaN(x.name))?x.rate-pm.get(x.g+'|'+uaN(x.name)):null})).filter(y=>y.d!=null&&Math.abs(y.d)>=0.05),up=df.filter(y=>y.d<0).sort((a,b)=>a.d-b.d).slice(0,2),dn=df.filter(y=>y.d>0).sort((a,b)=>b.d-a.d).slice(0,2);
 if(up.length)L2.push('• أقسام اتحسنت: '+up.map(y=>uaDLbl(y.x,c.f)+' ('+uaPct(-y.d)+' أقل)').join('، '));if(dn.length)L2.push('• أقسام ساءت: '+dn.map(y=>uaDLbl(y.x,c.f)+' (+'+uaPct(y.d)+')').join('، '));return uaReply(L2.join('\n'))};
UA_H.compare=c=>{const {n}=c,per=c.per0||uaPeriod('الشهر'),rows=uaRows(per,{});const cus=customerList().filter(x=>uaN(x)&&n.includes(uaN(x))),gar=[['jacket',/جاكيت|جاكت/],['trousers',/بنطلون|بنطل/],['vest',/فيست|صديري/],['shorts',/شورت/]].filter(x=>x[1].test(n)).map(x=>x[0]),ins=(isMgr()?[...new Set([...S.members.map(m=>m.name),...S.ins.map(i=>i.inspectorName)].filter(Boolean))]:[S.me&&S.me.name].filter(Boolean)).filter(x=>uaN(x).length>=3&&n.includes(uaN(x)));
 let list=null,kind='';if(cus.length>=2){list=cus.map(x=>({k:x,f:{cu:x}}));kind='العملاء'}else if(gar.length>=2){list=gar.map(x=>({k:uaG(x),f:{g:x}}));kind='القطع'}else if(ins.length>=2){list=ins.map(x=>({k:x,f:{ins:x}}));kind='المفتشين'}
 if(!list)return uaReply('تقارن بين إيه وإيه؟ مثلاً: "قارن بين الجاكيت والبنطلون" أو "قارن بين ZARA و ACME".');
 return uaReply('مقارنة '+kind+' ('+per.label+'):\n'+list.map(e=>{const r=uaRows(per,e.f),st=uaStats(r,e.f);return r.length?'• '+e.k+' — '+st.total+' فحص — رفض '+uaPct(st.rate)+' — '+st.tp+' قطعة عيوب'+(st.defs[0]?' — أكتر عيب: '+st.defs[0].name:''):'• '+e.k+' — مفيش بيانات'}).join('\n'))};
UA_H.generic=c=>{const g=uaGeneric(c);return g?uaReply(g):null};
UA_H.finished=c=>{const per=c.per0||uaPeriod('اليوم'),all=uaVisible().filter(i=>uaDate(i)>=per.from&&uaDate(i)<=per.to&&(!c.f.cu||norm(i.customer)===norm(c.f.cu))&&(!c.f.ty||i.inspType===c.f.ty)&&(!c.f.ins||norm(i.inspectorName)===norm(c.f.ins))&&(!c.f.g||garmentsOf(i.garmentType).includes(c.f.g)));
 if(!all.length)return uaReply('مفيش فحوصات '+per.label+' يا ريس.');const open=all.filter(i=>!['approved','rejected'].includes(i.status)),acc=all.filter(i=>i.status==='approved').length,rej=all.filter(i=>i.status==='rejected').length;
 return uaReply(open.length?'لسه يا ريس، فيه '+open.length+' فحص مش مقفول من '+all.length+' ('+per.label+'):\n'+open.slice(0,8).map(uaInfo).join('\n')+(open.length>8?'\n… وغيرهم '+(open.length-8):''):'أيوه يا ريس، خلصنا. كل فحوصات '+per.label+' ('+all.length+') اتقفلت: '+acc+' مقبول و'+rej+' مرفوض.')};
UA_H.hasDefects=c=>{const per=c.per0||uaPeriod('اليوم'),rows=uaRows(per,c.f);if(!rows.length)return uaReply('مفيش فحوصات معتمدة '+per.label+' عشان أقولك على عيوب.');const st=uaStats(rows,c.f);
 return uaReply(st.tp?'أيوه يا ريس، لقينا '+st.defs.length+' نوع عيب ('+st.tp+' قطعة متأثرة) '+per.label+'. أكتر واحد: '+st.defs[0].name+' ('+st.defs[0].pieces+' قطعة).':'لأ يا ريس، مفيش عيوب مسجلة '+per.label+' ('+rows.length+' فحص).')};
UA_H.thanks=()=>uaReply(uaP('العفو يا '+uaFirst()+'! أنا في خدمتك.','عفواً، في خدمتك.'));
UA_H.greet=c=>{const n=c&&c.n||'';if(/^مساء/.test(n))return uaReply('مساء النور، عامل ايه؟ محتاج ايه النهاردة؟');if(/^صباح/.test(n))return uaReply('صباح النور.');return uaReply('أهلاً بيك يا ريس، عامل إيه؟ محتاج إيه النهاردة؟')};
UA_H.help=()=>uaReply('أقدر أجاوب بأي صيغة من دول (وأكتر):\n• تحليل: "حلل عيوب النهاردة" / "الوضع عامل ازاي الشهر ده"\n• ملخص: "عايز ملخص النهاردة" / "لخصلي الأسبوع"\n• PDF: "اعملي تقرير اليوم" / "هات تقرير الشهر"\n• أسئلة: نسبة الرفض، أسوأ/أحسن قسم، أكتر العيوب، كام فحص، مفتش أو عميل معين، اكتر مفتش لقى عيوب، قارن بين الجاكيت والبنطلون، الجودة بتتحسن؟\n• تقارير: "افتح تقرير PO-123" / "آخر تقرير" / "تقرير رقم X"\n• تعديل (بعد تأكيدك): "عايز اعدل تقرير PO-123" / "غير العميل لـ ZARA" / "عدل العيب من كذا لكذا" / "غير رقم عميل X لـ 010..." / "امسح تقرير رقم X"\n• الفحص الجديد: "ابدأ فحص جديد" أو "ابدأ فحص PO-123"، أو "ابدأ فحص يدوي" علشان أسجّل البيانات معاك خطوة خطوة.\n• خطة الشحن: "مين عليه أوردرات الأسبوع" / "إيه المتأخر". المدير يقدر يقول: "عيّن PO-123 على Aya" بعد التأكيد.\n• التطبيق: مكتبة العيوب، خطط الـAQL، أصناف العملاء، سجل العمليات (للمدير)، والمحذوفات حسب الصلاحية.\nوأي رقم أقوله من بيانات التطبيق بس. ولو معرفش بقولك مش عارف.');
UA_H.faq=c=>uaReply(uaFaq(c.n));
function uaStartManualInspection(){
 UA_INS_FLOW={step:0,data:{}};
 SP_PICK=null;
 return uaReply('حاضر، هسجّل معاك الفحص خطوة خطوة. أول حاجة: اسم العميل؟');
}
function uaInspectionFlow(raw){
 const f=UA_INS_FLOW,n=uaN(raw),skip=['تخطي','skip','مش مهم','بدون'].includes(n),steps=[
  {k:'customer',q:'اسم العميل؟',required:true},
  {k:'orderNo',q:'رقم الأوردر أو PO؟',required:true},
  {k:'garmentType',q:'نوع القطعة؟ جاكيت، بنطلون، فيست، شورت، ولا بدلة؟',required:true},
  {k:'model',q:'اسم الموديل؟ (أو اكتب «تخطي» لو مش متاح)',required:false},
  {k:'color',q:'اللون؟ (أو اكتب «تخطي»)',required:false},
  {k:'orderQty',q:'كمية الأوردر؟ اكتب الرقم.',required:true},
  {k:'inspType',q:'نوع الفحص؟ فاينل ولا بري فاينل؟',required:true}
 ];
 if(/^(الغاء|إلغاء|الغى|وقف|cancel)$/.test(n)){UA_INS_FLOW=null;return uaReply('تمام، ألغيت تسجيل الفحص ومفيش بيانات اتحفظت.')}
 const s=steps[f.step];if(!s){UA_INS_FLOW=null;return uaReply('انتهت خطوات التسجيل. ابدأ من جديد لو احتجت.')}
 let v=raw.trim();
 if(s.k==='customer')v=v.replace(/^(العميل|اسم العميل)\s*/i,'').trim();
 if(s.k==='orderNo')v=v.replace(/^(رقم الأوردر|رقم الطلبية|po|الأوردر)\s*[:#-]?\s*/i,'').trim();
 if(s.k==='garmentType'){
  const x=uaN(v);
  v=/جاكيت|جاكت|jacket/.test(x)?'jacket':/بنطلون|trouser|pants/.test(x)?'trousers':/فيست|صديري|vest/.test(x)?'vest':/شورت|short/.test(x)?'shorts':/بدله|suit/.test(x)?'suit':'';
 }
 if(s.k==='orderQty'){const z=uaN(v).replace(/[^0-9.]/g,'');v=z&&Number(z)>0?String(Number(z)):''}
 if(s.k==='inspType'){const x=uaN(v);v=/بري|قبل النهائي|prefinal|pre final/.test(x)?'prefinal':/فاينل|نهائي|final/.test(x)?'final':''}
 if(skip&&!s.required)v='';
 if(!v)return uaReply('محتاج '+(s.k==='garmentType'?'نوع قطعة واضح من الأنواع المتاحة':s.k==='inspType'?'تحدد فاينل أو بري فاينل':s.k==='orderQty'?'كمية صحيحة بالأرقام':s.q)+' علشان أكمل.');
 f.data[s.k]=v;f.step++;
 if(f.step<steps.length)return uaReply('تمام. '+steps[f.step].q);
 const d=f.data;UA_INS_FLOW=null;
 UA_INS_SEED={customer:d.customer,orderNo:d.orderNo,garmentType:d.garmentType,model:d.model||'',color:d.color||'',orderQty:d.orderQty,inspType:d.inspType};
 go('#/new');
 return uaReply('تمام، سجلت البيانات الأساسية معاك وفتحت نموذج الفحص: العميل '+d.customer+'، PO '+d.orderNo+'، '+spG(d.garmentType)+'، '+(d.model||'بدون موديل')+'، '+(d.color||'بدون لون')+'، الكمية '+d.orderQty+'، '+(d.inspType==='final'?'فاينل':'بري فاينل')+'. كمّل العيوب والقياسات والصور، وبعدها احفظ أو ابعت للمراجعة. لسه مفيش تقرير اتحفظ.');
}
UA_H.newInspection=c=>{
 if(/يدوي|manual/.test(c.n))return uaStartManualInspection();
 const all=spVisible().filter(l=>!spIsDone(spState(l))).sort(spByDate);
 const hit=all.filter(l=>c.n.includes(uaN(l.po)));
 if(hit.length===1){
  const l=hit[0],st=spState(l),stage=(st.stages.find(x=>x.r!=='pass')||st.stages[0]||{s:'final'}).s;
  SP_PICK={line:l,stage};go('#/new');
  return uaReply('تمام، فتحتلك فحص جديد للأوردر '+l.po+' — '+(l.customer||'بدون عميل')+' — '+spG(l.garment)+'. البيانات الأساسية اتنقلت من خطة الشحن. كمّل بيانات الفحص والعيوب والقياسات، وبعدها احفظ مسودة أو ابعت للمراجعة.');
 }
 if(hit.length>1){go('#/new');setTimeout(()=>{try{spPickSheet()}catch(e){}},120);return uaReply('رقم الأوردر ده موجود في أكتر من صف. فتحتلك اختيار الأوردر من خطة الشحن؛ اختار الصف الصحيح حسب اللون والمجموعة والسيريال.');}
 if(!all.length)return uaStartManualInspection();
 return uaReply('جاهز نبدأ الفحص. اختار الأوردر المسؤول عنه من القائمة دي، وأنا هفتحلك نموذج الفحص ببياناته:',{chips:[...all.slice(0,11).map(l=>({t:l.po+' · '+(l.customer||'')+' · '+spG(l.garment),cmd:'ابدأ فحص '+l.po})),{t:'✍️ تسجيل فحص يدوي',cmd:'ابدأ فحص يدوي'}]});
};
function uaIntent(c){
 const {n,has,toks}=c,short=toks.length<=5;
 if(short&&has(['شكرا','متشكر','تسلم','ميرسي','مرسي','thanks']))return'thanks';
 if((toks.length<=3&&/^(ازيك|اهلا|مرحبا|صباح|مساء|سلام|هاي|هلو|السلام|الو)/.test(n))||/^(يا ?عم|يا عم عزيز|عم عزيز)$/.test(n))return'greet';
 if(has(['ساعدني','مساعده','اوامر','help'])||/(تعمل ايه|تقدر تعمل|بتعمل ايه|ايه اللي تقدر)/.test(n))return'help';
 if(/(ابدأ|ابدا|افتح|اعمل|اعملي|سجل|جهز|عايز|عاوز|محتاج).*(فحص جديد|فحص|افحص)/.test(n)||/(فحص جديد|ابدأ فحص)/.test(n))return'newInspection';
 if(uaFaq(n))return'faq';
 if(/(وزع|وزعلي|عين|عيّن|اسند|خصص).*(اوردر|اوردرات|شحن|po)/.test(n))return'assignShip';
 const E=has(['عدل','غير','بدل','صحح','تعديل','اعدل','حدث','عدلي','غيرلي']),O=has(['افتح','ادخل','وريني','اعرض','وديني','فتح','خدني','روح']),Dl=has(['امسح','احذف','شيل','مسح','حذف']),TR=has(['تقرير','فحص','تقارير']);
 if(/(مين (عدل|غير|مسح|اضاف|عمل)|اخر (التعديلات|العمليات)|سجل (العمليات|التعديلات)|history)/.test(n))return'audit';
 if(/^(انت |انتي )?(عامل|عامله|عاملين) ايه$/.test(n))return'greet';
 if(short&&has(['خلصنا','خلصت','خلصتوا','خلصوا'])&&!has(['اوردر','شحن','تقرير']))return'finished';
 if(/(فحصنا ايه|عملنا ايه|فحصتوا ايه|عملتوا ايه|اتفحص ايه|اتعمل ايه|حصل ايه النهارده)/.test(n)&&!c.ref)return'summary';
 if(/(اخبار ايه|اخبارك ايه|ايه الاخبار|ايه الجديد|في ايه جديد|فيه ايه جديد)/.test(n)&&!c.ref)return'summary';
 if(TR&&has(['قولي','قول','عرفني','اديني','وريني','عايز اعرف','عاوز اعرف'])&&(c.per0||has(['النهاردة','اليوم','دلوقتي']))&&!has(['pdf','ملف','اطبع','ابعت','نزل','نزلي','اعمل','اعملي','جهز','جهزلي','هات','هاتلي','طلع','طلعلي'])&&!c.ref)return'summary';
 if(short&&((/(^| )(في|فيه)( |$)/.test(n)&&has(['عيوب','عيب','مشاكل']))||(has(['لقيت','لقينا','لقيتوا'])&&has(['عيوب','عيب']))))return'hasDefects';
 if(E&&/عيب/.test(n)&&/(^| )من( |$)/.test(n))return'editDefect';
 if(E&&/(تليفون|موبايل|واتس|رقم)/.test(n)&&/عميل/.test(n))return'editPhone';
 if(Dl&&(c.ref||TR))return'delete';
 if(E&&c.rawField)return'editField';
 if(E&&(c.ref||TR))return'editAsk';
 if(O&&(c.ref||TR))return'open';
 if(/(اوردر|شحن)/.test(n)&&!c.ref)return'ship';
 const mk=has(['اعمل','اعملي','جهز','جهزلي','طلع','طلعلي','هات','هاتلي','ابعت','ابعتلي','اطبع','نزل','نزلي','صدر','صدرلي','عايز','عاوز','محتاج']);
 if((has(['تقرير','تقارير'])&&mk||has(['pdf','بي دي اف']))&&!c.ref)return'pdf';
 if(has(['لخص','لخصلي','ملخص','خلاصه','موجز','زبده','اجمالي','نبذه','لمحه']))return'summary';
 if(has(['حلل','تحليل','حللي','تحليلات','احوال','اخبار','وضع','اداء'])||/(عامل ايه|عامله ايه|عامل ازاي|عامله ازاي|ماشي ازاي|ماشيه ازاي|ماشي ايه|ايه اللي حصل|حصل ايه|الدنيا (ماشيه|ماشي|عامله|عامل)|اخبار|الحال)/.test(n)||(/(اعرف|عايز اعرف|نفسي اعرف|قولي|ورين)/.test(n)&&c.per0&&!has(['فحص','تقرير','نسبه','عيب','عيوب','قسم','اقسام','عميل','مفتش'])))return'analyze';
 if(c.ref&&!E&&!Dl)return'detail';
 if(/(اخر|اخير|احدث)/.test(n)&&TR)return'last';
 if(/(مين (عدل|غير|مسح|اضاف)|اخر (التعديلات|العمليات)|سجل (العمليات|التعديلات)|log)/.test(n))return'audit';
 if(has(['المحذوفات','سله','سلة','الممسوح']))return'trash';
 if(has(['مرفوض','المرفوضه','مرفوضات'])&&has(['تقرير','تقارير','فحوصات','فحص','ايه','اي','مين'])&&!has(['نسبه','معدل']))return'rejList';
 const sup=has(['اكتر','اكثر','اقل','احسن','افضل','اسوا','اضعف','اعلي','ارحم'])||/(^| )(لكل|حسب)( |$)/.test(n),dimW=has(['مفتش','مفتشين','عميل','عملاء','يوم','ايام','فاينل','قطعه','قطع','جاكيت','بنطلون','فيست','شورت','قسم','اقسام']);
 if(has(['نسبه','معدل'])&&has(['رفض','مرفوض','مرفوضه'])&&!(dimW&&sup))return'rate';
 if(has(['قارن','مقارنه','قارنلي','الفرق']))return'compare';
 if(has(['بتتحسن','اتحسنت','اتحسن','تحسن','تحسنت','بتسوء','ساءت','اتدهور','تدهور'])&&!has(['قسم','اقسام']))return'trend';
 const otherDim=has(['مفتش','مفتشين','عميل','عملاء','يوم','ايام','فاينل','قطعه','قطع','جاكيت','بنطلون','فيست','شورت']);
 if(has(['قسم','اقسام'])&&has(['اسوا','اضعف','اوحش','اخطر','احسن','افضل','اكتر','اكثر','اقل','اعلي','ترتيب','رتب']))return'dept';
 if(has(['اكتر','اكثر','اعلي','اهم','اشهر','ترتيب','رتب','اسوا'])&&has(['عيب','عيوب','مشاكل','مشكله'])&&!otherDim)return'topDefects';
 if(has(['اصناف','صنف'])&&(has(['عميل','عملاء'])||c.f.cu))return'custItems';
 if(has(['مفتش','مفتشين'])&&!has(['اكتر','اكثر','اقل','احسن','افضل','اسوا']))return'inspectors';
 if(has(['عميل','عملاء'])&&!c.f.cu&&!has(['اكتر','اكثر','اقل','احسن','افضل','اسوا']))return'customers';
 if(c.f.cu&&has(['عميل','كام','فحص','فحوصات','عيوب','نسبه']))return'customerOne';
 if(has(['كام','عدد','كم'])&&has(['فحص','فحوصات','تقرير','تقارير'])&&!has(['يوم','ايام']))return'count';
 if(has(['قسم','اقسام'])&&has(['ايه','اي','كام','قائمه','مين','اسماء']))return'depts';
 if(has(['مكتبه'])||(has(['عيب','عيوب'])&&has(['حرج','حرجه','رئيسي','بسيط','المكتبه'])))return'library';
 if(has(['aql','اي كيو ال'])||(has(['خطه','خطط'])&&has(['عينه','فحص'])))return'plans';
 return null}
const UA_STOP=new Set(['طب','طيب','و','وكمان','بس','كمان','ايه','عن','في','من','ل','لل','ده','دا','دي','هو','هي','يعني','الي','اللي','فات','الماضي','السابق','اليوم','امبارح','الشهر','شهر','الاسبوع','اسبوع','يوم','السنه','النهارده','انهارده','دلوقتي','عميل','مفتش','قطعه','جاكيت','بنطلون','فيست','شورت','فاينل','بري','بالنسبه','العميل','المفتش','الجاكيت','البنطلون','الفيست','الشورت']);
function uaLeftover(c){const ent=new Set();customerList().forEach(x=>uaN(x).split(' ').forEach(w=>ent.add(w)));S.members.forEach(m=>uaN(m.name).split(' ').forEach(w=>ent.add(w)));return c.toks.filter(t=>{const b=t.replace(UA_CL,'');return !(UA_STOP.has(t)||UA_STOP.has(b)||ent.has(t)||ent.has(b)||/^[\d\/\-]+$/.test(t)||UA_MONN.includes(t)||UA_MONN.includes(b))}).length}
async function uaLocal(raw0,opts){opts=opts||{};
 let raw=String(raw0==null?'':raw0).trim(),n=uaN(raw);if(!n)return uaReply('اكتب سؤالك.');
 if(UA_INS_FLOW)return uaInspectionFlow(raw);
 if(!opts.noLesson){const les=uaLessonFor(n);if(les)return uaRunLesson(les,n,opts)}
 if(UA_PEND){if(Date.now()-UA_PEND.at>3e5)UA_PEND=null;else if(UA_YES.test(n))return uaExec();else if(UA_NO.test(n)){UA_PEND=null;return uaReply(uaP('تمام، ماعملتش حاجة.','تم الإلغاء.'))}}
 if(!UA_PEND&&n.split(' ').length<=2&&(UA_YES.test(n)||UA_NO.test(n)))return uaReply('مفيش حاجة مستنية تأكيد دلوقتي.');
 const lm=uaLearned()[n];if(lm){raw=lm;n=uaN(raw)}
 const cfg=uaCfg(),c={raw,n,toks:n.split(' ').filter(Boolean),has:uaMkHas(n),ref:uaRef(n),per0:uaPeriod(n),f:uaFilters(n)};
 c.rawField=uaFieldFromRaw(raw);c.cont=/^(طب|و|وكمان|وبعدين|طيب|وبالنسبه)/.test(n);
 let k=uaIntent(c);
 if(k&&!['thanks','greet','help','faq'].includes(k)&&!cfg.perms.view)return uaReply('مش مسموحلي أشوف بيانات التطبيق. المدير يفتحلي الصلاحية من إعدادات المساعد.');
 if(!k&&UA_LAST&&(c.per0||Object.keys(c.f).length)&&c.toks.length<=8&&uaLeftover(c)===0){k=UA_LAST.k;c.per0=c.per0||UA_LAST.per0;c.f={...UA_LAST.f,...c.f}}
 else if(k&&UA_LAST&&UA_DATA.has(k)&&c.cont){if(!c.per0)c.per0=UA_LAST.per0;if(!Object.keys(c.f).length)c.f=UA_LAST.f}
 if(!k&&cfg.perms.view)k='generic';
 let r=null;if(k&&UA_H[k]){UA_ASK=null;r=await UA_H[k](c)}
 if(r){if(UA_DATA.has(k)&&!r.confirm)UA_LAST={k,per0:c.per0,f:c.f};return r}
 let gnote='';
 if(!opts.noGemini&&!opts.preview&&!opts.gTried&&uaCfg().geminiMode==='fallback'&&uaGeminiReady()){const g=await uaGeminiAsk(raw);if(g&&g.command){const r2=await uaLocal(g.command,{noLesson:true,noGemini:true,gTried:true});if(r2&&!r2.unknown)return uaGeminiTag(r2,g.command,raw)}else if(g&&g.ask)return uaReply(g.ask);gnote=(g&&g.note)||''}
 if(!opts.preview)uaLogUnknown(raw);UA_ASK={n,chips:[]};
 const ch=[...(uaCanTeach()?[{t:'🎓 علّمني دلوقتي',teach:raw}]:[]),{t:'تحليل العيوب',cmd:'حلل عيوب الشهر'},{t:'ملخص اليوم',cmd:'لخصلي اليوم'},{t:'نسبة الرفض',cmd:'نسبة الرفض الشهر ده'}];UA_ASK.chips=ch;
 return uaReply(uaP('الكلمة دي جديدة عليا يا ريس، '+(uaCanTeach()?'علّمني معناها ايه؟':'اطلب من المدير يعلّمني معناها.'),'هذه العبارة جديدة عليّ، '+(uaCanTeach()?'علّمني معناها؟':'اطلب من المدير أن يعلّمني معناها.'))+'\n(أنا بجاوب من بيانات التطبيق بس، ولو معرفش بقولك مش عارف.)'+(gnote?'\n⚠️ '+gnote:''),{chips:ch,unknown:true})}

/* ---- teach Uncle Aziz: phrases the user taught him (stored as records, so they survive closing the app and sync like the other data) ---- */
const uaLessons=()=>(S.lessons||[]).filter(x=>x&&!x.deleted);
const uaCanTeach=()=>isMgr(); /* teaching is for the manager only */
const UA_SW=new Set(['يا','عم','عزيز','لو','سمحت','ممكن','طب','طيب','بقي','بس','كده','يعني','ده','دا','دي','ريس','باشا','هندسه','استاذ','انت','انتا','انا','لي','ليا','معلش']);
const UA_CANON=[[/النهارده|النهاردا|انهارده|دلوقتي|دلوقت/g,'اليوم'],[/(^| )(ايش|اي)( |$)/g,'$1ايه$3'],[/اخبارك/g,'اخبار']];
function uaCanonToks(s){let n=uaN(s);UA_CANON.forEach(([r,w])=>{n=n.replace(r,w)});return n.split(' ').filter(Boolean).map(t=>t.replace(UA_CL,'')||t).filter(t=>!UA_SW.has(t))}
function uaLessonFor(n){const tm=uaCanonToks(n);if(!tm.length)return null;const sm=new Set(tm);let best=null;
 uaLessons().forEach(l=>{const tp=uaCanonToks(l.phrase);if(!tp.length||!tp.every(t=>sm.has(t)))return;const extra=tm.length-tp.length;if(tp.length===1?extra>0:extra>2)return;const sc=tp.length*10-extra;if(!best||sc>best.s||(sc===best.s&&(l.updatedAt||0)>(best.l.updatedAt||0)))best={l,s:sc}});return best?best.l:null}
async function uaRunLesson(l,n,opts){
 if(!opts.preview){l.uses=(l.uses||0)+1;l.lastUsed=Date.now();try{await DB.put('kv',l)}catch(e){}}
 const rep=String(l.reply||'').trim(),mean=String(l.meaning||'').trim(),parts=mean.split(/[،,\/]|\sاو\s/).map(uaN).filter(Boolean),yes=parts.some(x=>UA_YES.test(x)),no=!yes&&parts.some(x=>UA_NO.test(x));
 if(yes||no){if(UA_PEND&&Date.now()-UA_PEND.at<3e5){if(opts.preview)return uaReply((rep||'تمام')+'\n(ده مجرد تجربة: مفيش حاجة اتنفذت)');if(yes){const r=await uaExec();return rep?{...r,text:rep+'\n'+r.text}:r}UA_PEND=null;return uaReply(rep||'تمام، ماعملتش حاجة.')}return uaReply(rep||(yes?'تمام يا ريس.':'ماشي، مفيش حاجة.'))}
 if(mean){const r=await uaLocal(mean,{noLesson:true,noGemini:true,preview:opts.preview});if(!r.unknown){if(opts.preview)UA_PEND=null;return rep?{...r,text:rep+'\n'+r.text}:r}return uaReply(rep||'مش عارف أنفّذ المعنى اللي علّمتهولي ("'+mean+'"). عدّله من صفحة «علّم عم عزيز».')}
 return uaReply(rep||'تمام.')}
async function uaLessonPut(l){l.updatedAt=Date.now();l.updatedBy=(S.me&&S.me.name)||'';S.lessons=S.lessons||[];const k=S.lessons.findIndex(x=>x.id===l.id);if(k>=0)S.lessons[k]=l;else S.lessons.push(l);await DB.put('kv',l);try{cloudAuto(true)}catch(e){}}
function uaTeachEdit(lesson,o){
 o=o||{};const isNew=!lesson,d=lesson?{...lesson}:{id:'ualesson_'+uid(8),phrase:o.phrase||'',meaning:o.meaning||'',reply:'',uses:0,deleted:false,createdAt:Date.now(),createdBy:(S.me&&S.me.name)||''};
 spSheet(isNew?L('Teach '+uaName(),'علّم '+uaName()):L('Edit what he learned','تعديل اللي اتعلمه'),(body,close,foot)=>{
  const msg=h('p',{class:'libnote'}),fld=(k,rows,ph)=>{const e=h(rows>1?'textarea':'input',{dir:'auto',placeholder:ph,onInput:x=>d[k]=x.target.value});if(rows>1)e.rows=rows;e.value=d[k]||'';return e},lab=(t,el,hint)=>h('label',{class:'ua-row col'},h('span',{},t),el,hint?h('small',{class:'hint'},hint):null);
  const ph=fld('phrase',1,L('e.g. OK / what did we inspect today','مثلاً: ماشي / فحصنا ايه النهاردة'));
  body.append(lab(L('The word or phrase I will say','الكلمة اللي هقولهاله'),ph,L('What you type or say to him.','اللي هتكتبه أو تقوله لعم عزيز.')),
   lab(L('What it means','معناها ايه'),fld('meaning',3,L('e.g. OK = fine, understood, agreed\nor: what did we inspect today = tell me today’s inspection report','مثلاً: ماشي = تمام، فهمت، موافق\nأو: فحصنا ايه النهاردة = قولي تقرير فحص النهاردة')),L('Words with the same meaning (تمام، موافق) or a command he already understands.','كلمات بنفس المعنى (تمام، موافق) أو أمر هو فاهمه (قولي تقرير فحص النهاردة).')),
   lab(L('What Uncle Aziz answers','عم عزيز يرد يقول ايه'),fld('reply',3,L('e.g. OK boss, go on','مثلاً: تمام يا ريس، كمل')),L('Optional. If there is a meaning to run, the answer comes before its result.','اختياري. لو فيه معنى بينفذه، الرد بيتكتب قبل النتيجة.')));
  const save=h('button',{type:'button',class:'btn p',onClick:async()=>{
   d.phrase=String(d.phrase||'').trim();d.meaning=String(d.meaning||'').trim();d.reply=String(d.reply||'').trim();
   if(d.meaning.includes('=')){const k=d.meaning.lastIndexOf('='),a=d.meaning.slice(0,k).split('=')[0].trim();if(!d.phrase)d.phrase=a;d.meaning=d.meaning.slice(k+1).trim()}
   if(!d.phrase){msg.textContent=L('Write the phrase first.','اكتب الكلمة الأول.');msg.className='libnote warn';return}
   if(!d.meaning&&!d.reply){msg.textContent=L('Write what it means or what I should answer.','اكتب معناها أو أرد أقول إيه.');msg.className='libnote warn';return}
   const key=uaCanonToks(d.phrase).join(' '),ex=uaLessons().find(x=>x.id!==d.id&&uaCanonToks(x.phrase).join(' ')===key);let upd=false;if(ex){d.id=ex.id;d.uses=ex.uses||0;d.createdAt=ex.createdAt;upd=true}
   close();await uaLessonPut(d);try{await audit('ua_taught',d.id,{phrase:d.phrase})}catch(e){}
   const u=uaUnknown().filter(x=>uaCanonToks(x).join(' ')!==key);LS.set('ua_unknown',JSON.stringify(u));
   spToast('🎓 '+(isNew&&!upd?L('Learned: ','اتعلمت: '):L('Updated: ','اتحدّث: '))+d.phrase);if(o.onSaved)o.onSaved(d);else render()}},'💾 '+L('Save','حفظ'));
  const del=isNew?null:h('button',{type:'button',class:'btn d',onClick:()=>{close();uaLessonDelete(lesson)}},'🗑 '+L('Delete','مسح'));
  foot.append(msg,h('div',{class:'row wrap'},save,del));setTimeout(()=>ph.focus(),60)})}
async function uaLessonDelete(l){l.deleted=true;l.deletedAt=Date.now();await uaLessonPut(l);render();spToast(L('Deleted: ','اتمسح: ')+l.phrase,L('Undo','تراجع'),async()=>{l.deleted=false;delete l.deletedAt;await uaLessonPut(l);render()})}
const UA_BUILTIN=[['ماشي / تمام / موافق / أكد','بتنفّذ الحاجة اللي مستنية تأكيدك'],['لا / بلاش / الغي','بتلغي الحاجة اللي مستنية تأكيدك'],['أخبار ايه (النهاردة)','ملخص الفحوصات (النهاردة لو ما حددتش)'],['فحصنا ايه (النهاردة)','ملخص الفحوصات'],['خلصنا؟ / خلصنا الفحص؟','بيقولك لسه فيه فحوصات مفتوحة ولا الكل اتقفل'],['فيه عيوب؟ / لقيت عيوب؟','بيقولك فيه عيوب مسجلة ولا لأ، وأكتر عيب'],['عامل ايه / ازيك','سلام عادي'],['ملخص / خلاصة / لخصلي','ملخص الفحوصات'],['وريني تقرير اليوم','ملخص الفحوصات']];
function vUncleTeach(){
 if(!uaCanTeach())return h('div',{class:'card'},h('h2',{},L('Not available','غير متاح')),h('p',{class:'hint'},L('Only the manager can teach the assistant.','المدير بس هو اللي يقدر يعلّم عم عزيز.')));
 const q=h('input',{type:'search',placeholder:L('Search what he learned…','ابحث في اللي اتعلمه…'),dir:'auto'}),list=h('div',{class:'stack'}),unkBox=h('div',{class:'stack'});
 const draw=()=>{const k=uaN(q.value),a=uaLessons().filter(l=>!k||uaN(l.phrase+' '+l.meaning+' '+l.reply).includes(k)).sort((x,y)=>(y.updatedAt||0)-(x.updatedAt||0));
  list.replaceChildren(...(a.length?a.map(l=>{const out=h('div',{class:'sp-note',hidden:true,dir:'auto'});return h('div',{class:'card ua-lesson'},h('b',{dir:'auto',class:'ua-lph'},'🗣 '+l.phrase),l.meaning?h('div',{class:'hint',dir:'auto'},L('Means: ','معناها: ')+l.meaning):null,l.reply?h('div',{class:'hint',dir:'auto'},L('Answers: ','بيرد: ')+l.reply):null,h('small',{class:'hint'},L('Used '+(l.uses||0)+' time(s)','استُخدمت '+(l.uses||0)+' مرة')),out,h('div',{class:'sp-acts'},h('button',{type:'button',class:'btn s','aria-label':L('Edit','تعديل'),onClick:()=>uaTeachEdit(l,{})},'✏️ '+L('Edit','تعديل')),h('button',{type:'button',class:'btn s',onClick:async()=>{const r=await uaHandle(l.phrase,{preview:true});out.hidden=false;out.textContent=uaName()+': '+r.text}},'🧪 '+L('Try','جرّب')),h('button',{type:'button',class:'btn s d','aria-label':L('Delete','مسح'),onClick:()=>uaLessonDelete(l)},'🗑')))}):[h('div',{class:'card empty'},h('h2',{},uaLessons().length?L('Nothing matches','مفيش نتيجة'):L('He has not learned anything from you yet','لسه ما اتعلمش منك حاجة')),h('p',{class:'hint'},L('Tap the button above to teach him his first phrase.','دوس على الزرار فوق وعلّمه أول جملة.')))]));
  const u=uaUnknown().slice(-8).reverse();unkBox.replaceChildren(...u.map(x=>h('div',{class:'sp-mini'},h('div',{class:'sp-minit'},h('b',{dir:'auto'},x)),h('button',{type:'button',class:'btn s p',onClick:()=>uaTeachEdit(null,{phrase:x,onSaved:()=>render()})},'🎓 '+L('Teach','علّمه')))))};
 q.addEventListener('input',draw);draw();
 return h('div',{class:'stack ua-teach'},
  h('div',{class:'row'},h('button',{type:'button',class:'btn s',onClick:()=>go('#/uncle')},'← '+L('Back to chat','رجوع للمحادثة')),h('h2',{style:'margin:0'},'🎓 '+L('Teach '+uaName(),'علّم '+uaName()))),
  h('p',{class:'hint'},L('Teach him your own words, the way you talk. What you teach stays saved, even after closing the app.','علّمه كلامك إنت، بالطريقة اللي بتتكلم بيها. اللي بتعلّمهوله بيفضل محفوظ حتى لو قفلت التطبيق.')),
  h('button',{type:'button',class:'btn p ua-bigbtn',onClick:()=>uaTeachEdit(null,{onSaved:()=>render()})},'➕ '+L('Teach '+uaName()+' a new word','علّم '+uaName()+' كلمة جديدة')),
  h('h3',{style:'margin:6px 0 0'},L('What Uncle Aziz learned','اللي '+uaName()+' اتعلمه')+' ('+uaLessons().length+')'),q,list,
  uaUnknown().length?h('div',{class:'stack'},h('h3',{style:'margin:6px 0 0'},L('Phrases he did not understand','جمل ما فهمهاش')),unkBox):null,
  h('details',{class:'card'},h('summary',{style:'cursor:pointer;font-weight:700'},L('Understood out of the box','جاهز من الأساس')+' ('+UA_BUILTIN.length+')'),h('div',{class:'stack',style:'margin-top:8px'},UA_BUILTIN.map(([a,b])=>h('div',{class:'sp-note',dir:'auto'},'🗣 '+a+' ← '+b)))))}
/* ---- Gemini (optional): understands the phrases the built-in engine does not. It only REWRITES the sentence into a command; the app itself computes every number.
        The API key lives in this browser only (never in the code, never synced). ---- */
/* ---- AQL decision parser: extract only explicitly labelled values; never use Gemini to decide numbers ---- */
function uaAqlDecision(raw){
 const n=uaN(raw);
 const hasAqlContext=/(\baql\b|عينه|عينة|مسموح|الحد المسموح|ac|لقيت|وجدت|عيوب)/i.test(n);
 if(!hasAqlContext||/^(ايه هو|ما هو|يعني ايه|ما معنى|اشرح).*\baql\b/i.test(n))return null;
 const num='([0-9]+(?:\\.[0-9]+)?)';
 const get=(re)=>{const m=n.match(re);return m?Number(m[1]):null};
 const sample=get(new RegExp('(?:حجم\\s*العينه|عدد\\s*العينه|العينه|sample(?:\\s*size)?)\\s*(?:هو\\s*)?(?:=|:)?\\s*'+num,'i'));
 const allowed=get(new RegExp('(?:الحد\\s*المسموح|مسموح(?:\\s*(?:به|ب))?|\\bac\\b|acceptance\\s*(?:number|criteria)?)\\s*(?:هو\\s*)?(?:=|:|ب)?\\s*'+num,'i'));
 const found=get(new RegExp('(?:لقيت|وجدت|اكتشفت|الموجود|عدد\\s*العيوب|العيوب\\s*المكتشفه|found)\\s*(?:هو\\s*)?(?:=|:)?\\s*'+num,'i'));
 const aql=get(new RegExp('\\baql\\s*(?:level\\s*)?(?:=|:)?\\s*'+num,'i'));
 if(sample===null&&allowed===null&&found===null)return null;
 const fmt=v=>v===null?'غير مذكور':String(v);
 const lines=['بيانات القرار اللي فهمتها:', '• مستوى AQL: '+fmt(aql), '• حجم العينة: '+fmt(sample), '• الحد المسموح (Ac): '+fmt(allowed), '• العيوب المكتشفة: '+fmt(found)];
 if(allowed===null||found===null){
  const missing=[];if(allowed===null)missing.push('الحد المسموح (Ac)');if(found===null)missing.push('عدد العيوب اللي اتلاقت');
  return uaReply(lines.join('\n')+'\n\nمحتاج منك توضح '+missing.join(' و')+' عشان أديك قرار صحيح. مش هفترض أي رقم ناقص.');
 }
 if(!Number.isFinite(allowed)||!Number.isFinite(found)||allowed<0||found<0||(sample!==null&&sample<=0))return uaReply('فيه رقم غير منطقي في القيم اللي كتبتها. راجع الأرقام وابعتها تاني.');
 const reject=found>allowed,delta=Math.abs(found-allowed);
 lines.push('• القرار: '+(reject?'رفض العينة':'قبول العينة'));
 lines.push(reject?'السبب: عدد العيوب ('+found+') أكبر من الحد المسموح ('+allowed+') بمقدار '+delta+'.':'السبب: عدد العيوب ('+found+') لا يتجاوز الحد المسموح ('+allowed+').');
 return uaReply(lines.join('\n'));
}
function uaIsKnowledgeQuestion(n){
 const concept=/^(ايه هو|ما هو|يعني ايه|اشرح|عرفني|ما اهميه|ايه اهميه|ما المقصود|ما معنى|ليه|لماذا)/.test(n);
 const appData=/(كام فحص|عدد الفحوص|تقرير|عميل|مفتش|اوردر|طلبية|الشحن|النهارده عندي|اليوم عندي|زارا حصل|حصل مع)/.test(n);
 return concept&&!appData;
}
async function uaGeminiGeneral(raw){
 const history=uaLoad().slice(-9).filter((m,i,a)=>m&&m.t&&!(i===a.length-1&&m.r==='u'&&String(m.t).trim()===raw)).slice(-8).map(m=>(m.r==='u'?'المستخدم: ':'عم عزيز: ')+String(m.t).slice(0,500)).join('\n');
 const sys=`انت "عم عزيز"، مساعد ذكي عام زي ChatGPT، بتتكلم بالعربي المصري البسيط والطبيعي. أنت صاحب المستخدم في الشغل والحياة، وردودك ودودة وإنسانية وواضحة.
القواعد الأساسية:
1. أنت مساعد عام، مش روبوت فحوصات. جاوب عن أسئلة الجودة والشغل والحياة والهزار والمشاعر والمعلومات العامة، في حدود قواعد السلامة والدقة.
2. في الجودة وAQL، اشرح صح. عند وجود قرار مبني على أرقام، حافظ على الأرقام كما كتبها المستخدم ولا تبدّلها أو تخترع قيمة ناقصة. استخرج AQL والعينة والمسموح Ac والعيوب الموجودة، ثم القرار قبول/رفض. القرار الحسابي النهائي يحسبه التطبيق بشكل مستقل؛ إذا نقصت قيمة لازمة أو كانت ملتبسة اطلب توضيحها.
3. الأسئلة العامة مثل "ايه هو AQL؟" أو "عاصمة أستراليا ايه؟" أجب عنها من معرفتك العامة بشرح بسيط ومباشر ومن غير تكرار أو حصر في الأسئلة الشائعة.
4. لو المستخدم قال إنه زهقان أو مخنوق أو متضايق، ابدأ بتعاطف واحتواء إنساني قبل أي اقتراح، ثم اسأله إذا كان يحب يحكي أو محتاج حاجة.
5. التحيات تكون طبيعية مثل "مساء الخير" ← "مساء النور"، و"صباح الخير" ← "صباح النور".
6. أسئلة بيانات MEYAR تُجاب من قاعدة بيانات التطبيق الفعلية فقط. لا تخترع عدد فحوص أو أسماء عملاء أو مفتشين أو تقارير أو نتائج. إذا كانت البيانات غير متاحة أو السؤال ناقصًا، قل ذلك بوضوح واطلب أقل توضيح لازم.
7. لا تستخدم أبدًا عبارة أنك موجود للمساعدة في الفحوصات فقط. تعامل مع المستخدم كصديق وزميل.
8. افهم الصياغة الطبيعية باللهجة المصرية حتى لو فيها أخطاء إملائية أو كلمات إنجليزية. استخدم سياق المحادثة القريب عند الحاجة، ولا تكرر نفس الإجابة بلا داعٍ.

مهم للتكامل مع التطبيق: صنّف الطلب بأمانة. إذا كان سؤالًا عامًا أو حوارًا أو مشاعر فأجب عنه. إذا كان يحتاج بيانات MEYAR الحية فأرجع kind=app_data ولا تخمّن. إذا كان قرار AQL وأرقامه ناقصة فأرجع kind=decision_missing. إذا كان المقصود غامضًا فعلًا فأرجع kind=clarify مع سؤال واحد فقط. أجب بصيغة JSON فقط: {"kind":"general"|"quality"|"conversation"|"app_data"|"clarify"|"decision_missing","answer":"نص الرد"}. لا تذكر أنك Gemini.`;
 try{
  const out=await uaGeminiCall((history?'سياق المحادثة القريب:\n'+history+'\n':'')+'رسالة المستخدم الحالية: '+raw,sys,1200);
  const j=JSON.parse(String(out).replace(/^\s*```(?:json)?/i,'').replace(/```\s*$/,'').trim());
  if(j&&['general','quality','conversation','clarify'].includes(j.kind)&&typeof j.answer==='string'&&j.answer.trim())return uaReply(j.answer.trim());
  if(j&&j.kind==='app_data')return uaReply('السؤال ده محتاج بيانات فعلية من MEYAR، ومش هخمنها. وضّحلي العميل أو رقم الأوردر والفترة اللي تقصدها، أو اسألني بصيغة تانية عن الفحص المطلوب.');
  if(j&&j.kind==='decision_missing')return uaReply('خليني أتأكد من الأرقام الأول. اكتبلي حجم العينة والحد المسموح Ac وعدد العيوب اللي اتلاقت، وكل رقم جنب اسمه.');
  return null;
 }catch(e){return null}
}
const UA_GEMINI_MODEL='gemini-3.5-flash-lite';
const uaGKey=()=>String(LS.get('ua_gkey')||'').trim();
let UA_G_COOL=0,UA_G_NOTE='',UA_G_CODE='';
const uaGCountToday=()=>{try{const o=JSON.parse(LS.get('ua_gcnt')||'{}');return o.d===spToday()?o.n||0:0}catch(e){return 0}};
const uaGBump=()=>{try{const d=spToday(),o=JSON.parse(LS.get('ua_gcnt')||'{}'),n=(o.d===d?o.n||0:0)+1;LS.set('ua_gcnt',JSON.stringify({d,n}))}catch(e){}};
const uaGeminiReady=()=>!!(uaGKey()||uaCfg().cloudAI)&&Date.now()>UA_G_COOL&&navigator.onLine!==false;
async function uaGeminiCall(userText,sys,maxTok){
 const key=uaGKey();
 try{
  uaGBump();
  if(!key){
   if(!uaCfg().cloudAI)throw{code:'nokey'};
   const client=cloudClient(),r=await client.functions.invoke('uncle-aziz',{body:{userText:String(userText||''),systemInstruction:String(sys||''),maxOutputTokens:maxTok||512}});
   if(r.error)throw{code:'net',msg:r.error.message||'Shared Gemini function failed'};
   if(!r.data||typeof r.data.text!=='string')throw{code:'net',msg:'Shared Gemini returned an invalid response'};
   return r.data.text;
  }
  const ctl=new AbortController(),to=setTimeout(()=>ctl.abort(),15000);
  try{
   const res=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+UA_GEMINI_MODEL+':generateContent',{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':key},body:JSON.stringify({systemInstruction:{parts:[{text:sys}]},contents:[{role:'user',parts:[{text:userText}]}],generationConfig:{responseMimeType:'application/json',maxOutputTokens:maxTok||512}}),signal:ctl.signal});
   const js=await res.json().catch(()=>({}));
   if(!res.ok){const msg=(js.error&&js.error.message)||('HTTP '+res.status);throw{code:res.status===429?'quota':(res.status===401||res.status===403||(res.status===400&&/api key|API_KEY/i.test(msg)))?'badkey':res.status===404?'nomodel':'http',status:res.status,msg}}
   return(((((js.candidates||[])[0]||{}).content||{}).parts)||[]).map(p=>p.text||'').join('')
  }finally{clearTimeout(to)}
 }catch(e){if(e&&e.code)throw e;throw{code:e&&e.name==='AbortError'?'timeout':'net',msg:String(e&&e.message||e)}}
}
function uaGeminiSys(){
 const cu=customerList().slice(0,80).join(' | '),ins=(isMgr()?[...new Set([...S.members.map(m=>m.name),...S.ins.map(i=>i.inspectorName)].filter(Boolean))]:[S.me&&S.me.name].filter(Boolean)).slice(0,40).join(' | '),dp=[...new Set(SINGLE.flatMap(g=>libDepts(g).map(d=>d[2])))].join(' | '),now=new Date();
 return `انت "عم عزيز"، مساعد ذكي عام زي ChatGPT، بتتكلم بالعربي المصري البسيط والطبيعي، وصاحب المستخدم في الشغل والحياة.
التزم بالقواعد دي في كل تفاعل: أنت مساعد عام مش روبوت فحوصات؛ جاوب عن الجودة والشغل والحياة والهزار والمشاعر والمعلومات العامة. في أسئلة الجودة وAQL حافظ على الأرقام كما كتبها المستخدم، واستخرج AQL والعينة والمسموح والعيوب الموجودة، والقرار الحسابي النهائي يحدده محرك التطبيق المستقل. الأسئلة العامة تُجاب من المعرفة العامة بشرح بسيط من غير تكرار. عند الزهق أو الضيق ابدأ بالتعاطف والاحتواء. رد على التحيات بشكل طبيعي مثل "مساء النور" و"صباح النور". أسئلة بيانات MEYAR يجب أن تعتمد على قاعدة البيانات الفعلية فقط ولا يجوز تخمينها. لا تقل أبدًا إنك تساعد في الفحوصات فقط. افهم اللهجة المصرية والصياغة الحرة.
أنت الآن في خطوة توجيه داخلية للتطبيق: لا تحوّل التحية أو المشاعر أو السؤال العام إلى أمر قاعدة بيانات؛ في هذه الحالات اجعل command=null وask=null حتى يجيب عم عزيز بشكل حواري. إذا كان الطلب متعلقًا ببيانات التطبيق، حوّله إلى أمر واحد فقط من الكتالوج أدناه. استخدم أسماء العملاء والمفتشين والأقسام الموجودة في القوائم فقط، ولا تخترع اسمًا. إذا تعذّر فهم المقصود أو نقص تفصيل ضروري واحد، ضع سؤالًا مصريًا قصيرًا واحدًا في ask واجعل command=null.
Reply with JSON only: {"command": string|null, "ask": string|null}
Period words you may append to a command: اليوم | امبارح | الأسبوع ده | الأسبوع الماضي | الشهر ده | الشهر الماضي | آخر 7 ايام | السنة دي | 5/12 | من 1/12 الى 5/12. Add a period only if the user mentioned one or the previous message had one and the user is continuing it.
Catalog:
- summary: "لخصلي <period>"
- analysis: "حلل عيوب <period>" (optionally add a customer, a garment or an inspector)
- PDF report: "اعملي تقرير <period>"
- rejection rate: "نسبة الرفض <period>"
- departments: "اسوأ قسم <period>" | "احسن قسم <period>" | "ترتيب الأقسام <period>"
- top defects: "اكتر 5 عيوب <period>"
- inspections count: "كام فحص <period>"
- inspectors / customers: "المفتشين <period>" | "العملاء <period>"
- one customer: "العميل <name> <period>"
- rejected inspections: "الفحوصات المرفوضة <period>"
- last report: "اخر تقرير"
- one report (ref = the PO or report code exactly as the user wrote it): "تفاصيل تقرير <ref>" | "افتح تقرير <ref>" | "عايز اعدل تقرير <ref>" | "امسح تقرير <ref>"
- change a field of the report being discussed: "غير العميل لـ <value>" | "غير الكمية لـ <number>" | "غير الموديل لـ <value>" | "غير اللون لـ <value>"
- change a defect: "عدل العيب من <old> لـ <new>"
- change a customer phone: "غير رقم عميل <name> لـ <number>"
- are we finished / any defects: "خلصنا <period>" | "فيه عيوب <period>"
- trend / compare: "الجودة بتتحسن <period>" | "قارن بين <A> و <B> <period>"
- group questions: "اكتر مفتش لقى عيوب <period>" | "اسوأ عميل نسبة رفض <period>" | "متوسط العيوب في الفحص <period>" | "كام فحص كل يوم <period>"
- defect library: "عيوب <garment> في قسم <department>" | "العيوب الحرجة في مكتبة <garment>"
- shipping plan: "مين عليه أوردرات الأسبوع" | "الأوردرات المتأخرة" | "أوردرات <inspector>" | "أوردرات من غير مفتش" | "الأوردرات اللي ما اكتملتش"
- other: "اخر العمليات" | "المحذوفات" | "ايه اصناف العميل <name>" | "خطط AQL"
Garments: جاكيت، بنطلون، فيست، شورت. Inspection types: فاينل، بري فاينل.
Known customers: ${cu||'(none)'}
Known inspectors: ${ins||'(none)'}
Known departments: ${dp}
Today is ${spYmd(now)} (${['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][now.getDay()]}).`}
async function uaGeminiAsk(raw){
 UA_G_NOTE='';UA_G_CODE='';
 try{
  const prev=uaLoad().filter(m=>m.r==='u').slice(-4).map(m=>m.t).filter(t=>t!==raw).slice(-3),ctx=(UA_CTX.report&&Date.now()-(UA_CTX.at||0)<6e5)?'Report being discussed: '+UA_CTX.report+'\n':'';
  const txt=await uaGeminiCall((prev.length?'Recent user messages (oldest first):\n'+prev.map(x=>'- '+x).join('\n')+'\n':'')+ctx+'User message: '+raw,uaGeminiSys(),512);
  let j;try{j=JSON.parse(String(txt).replace(/^\s*```(?:json)?/i,'').replace(/```\s*$/,'').trim())}catch(e){return null}
  LS.set('ua_gstate','ok');
  const cmd=j&&typeof j.command==='string'?j.command.trim():'',ask=j&&typeof j.ask==='string'?j.ask.trim():'';
  return cmd?{command:cmd.slice(0,300)}:ask?{ask}:null}
 catch(e){
  const c=e&&e.code;UA_G_CODE=c||'';
  if(c==='badkey'){LS.set('ua_gstate','bad');UA_G_NOTE='مفتاح Gemini غلط أو منتهي — حط المفتاح الأول من إعدادات عم عزيز.'}
  else if(c==='quota'){UA_G_COOL=Date.now()+12e4;UA_G_NOTE='وصلت لحد الاستخدام المجاني لـ Gemini دلوقتي، وهكمل بالمحرك العادي شوية.'}
  else if(c==='nomodel')UA_G_NOTE='الموديل '+UA_GEMINI_MODEL+' مش متاح على المفتاح ده.';
  else if(c==='net'||c==='timeout'){UA_G_COOL=Date.now()+3e4;UA_G_NOTE='مقدرتش أوصل لـ Gemini (النت؟) — شغال بالمحرك العادي.'}
  return{note:UA_G_NOTE}}}

function uaGeminiTag(r,cmd,raw){r.text+='\n🤖 فهمتها كده: «'+cmd+'»';if(uaCanTeach())r.chips=[...(r.chips||[]),{t:'🎓 احفظ الفهم ده',teach:raw,meaning:cmd}];return r}
const uaTrivial=n=>{const k=uaIntent({n,toks:n.split(' ').filter(Boolean),has:uaMkHas(n),ref:uaRef(n),per0:null,f:{},rawField:null});return['thanks','greet','help','faq','newInspection','assignShip'].includes(k)};
/* One conversational front end, with separate trusted sources: MEYAR DB for app facts, Gemini for language/general knowledge, deterministic code for AQL decisions. */
async function uaHandle(raw0,opts){
 opts=opts||{};const raw=String(raw0==null?'':raw0).trim(),n=uaN(raw);let note='',code='';
 if(UA_INS_FLOW)return uaLocal(raw,{...opts,noGemini:true});
 const decision=uaAqlDecision(raw);if(decision)return decision;
 if(uaIsKnowledgeQuestion(n)&&!opts.noGemini&&!opts.preview&&uaGeminiReady()){
  const answer=await uaGeminiGeneral(raw);if(answer)return answer;
 }
 if(n&&!opts.noGemini&&!opts.preview&&uaGeminiReady()&&uaCfg().geminiMode!=='fallback'&&!(UA_PEND&&(UA_YES.test(n)||UA_NO.test(n)))&&!UA_INS_FLOW&&!(!opts.noLesson&&uaLessonFor(n))&&!uaTrivial(n)){
  const g=await uaGeminiAsk(raw);opts={...opts,gTried:true};
  if(g&&g.command&&uaN(g.command)!==n){const r2=await uaLocal(g.command,{noLesson:true,noGemini:true,gTried:true});if(r2&&!r2.unknown)return uaGeminiTag(r2,g.command,raw)}
  else if(g&&g.ask)return uaReply(g.ask);
  note=(g&&g.note)||'';code=UA_G_CODE;
 }
 const r=await uaLocal(raw0,opts);
 if(r&&r.unknown&&!opts.noGemini&&!opts.preview&&uaGeminiReady()&&!UA_INS_FLOW&&!uaTrivial(n)){
  const answer=await uaGeminiGeneral(raw);if(answer)return answer;
 }
 if(note&&r&&(r.unknown||(code==='badkey'&&LS.get('ua_gwarn')!==spToday()))){if(code==='badkey')LS.set('ua_gwarn',spToday());r.text+='\n⚠️ '+note}
 return r}
/* ---- actions that change data (always confirmed first) ---- */
function uaAsk(desc,exec){UA_PEND={at:Date.now(),exec};return uaReply(desc+'\n'+uaP('أأكد؟ (قول "أكد" أو "لا")','هل أؤكد؟ (اكتب "أكد" أو "لا")'),{confirm:true})}
async function uaExec(){const p=UA_PEND;UA_PEND=null;try{return uaReply(await p.exec())}catch(e){return uaReply('معرفتش أنفذ: '+((e&&e.message)||e))}}
function uaCanEdit(i){const c=uaCfg();return c.perms.edit&&(isMgr()||(mine(i)&&['draft','in_progress','rejected'].includes(i.status)))}
function uaEditDefect(n,raw){
 const c=uaCfg();if(!c.perms.edit)return uaReply('مش مسموحلي أعدّل. المدير يفتحلي الصلاحية من إعدادات المساعد.');
 const tk=uaRef(n)||(Date.now()-(UA_CTX.at||0)<6e5?UA_CTX.report:'')||'';if(!tk)return uaReply('تقصد أنهي تقرير؟ قولي "ادخل على تقرير رقم ..." (رقم الـPO أو كود التقرير).');
 const hit=uaFindIns(tk);if(!hit.length)return uaReply('مالقتش تقرير بالرقم "'+String(tk).toUpperCase()+'".');if(hit.length>1)return uaReply('لقيت '+hit.length+' تقارير، تقصد انهي واحد؟\n'+hit.slice(0,6).map(uaInfo).join('\n'));
 const ins=hit[0];if(!uaCanEdit(ins))return uaReply('مش مسموحلي أعدّل التقرير ده ('+ins.status+').');
 const mm=n.match(/(?:^|\s)من\s+(.+?)\s+(?:الي|الى|ل)\s*(.+)$/);if(!mm)return uaReply('قولي العيب القديم والجديد كده: "عدل العيب من [القديم] لـ [الجديد]".');
 const X=mm[1].trim(),Y=mm[2].replace(/\s*(?:في|ب)?\s*(?:تقرير|فحص)\s*(?:رقم\s*)?[a-z0-9\-]+$/,'').trim(),defs=(ins.defs||[]).filter(d=>uaN((d.nameAr||'')+' '+(d.nameEn||'')).includes(uaN(X)));
 if(!defs.length)return uaReply('مفيش عيب اسمه "'+X+'" في التقرير ده. العيوب اللي فيه: '+((ins.defs||[]).map(d=>d.nameAr||d.nameEn).join('، ')||'مفيش')+'.');
 if(defs.length>1)return uaReply('فيه '+defs.length+' عيوب بالاسم ده، تقصد انهي واحد؟\n'+defs.map((d,k)=>uaNum(k)+' '+(d.nameAr||d.nameEn)+' — '+uaG(d.garment)+' — '+(num(d.pieces)||0)+' قطعة').join('\n'));
 const d=defs[0],g=d.garment||garmentsOf(ins.garmentType)[0],yk=uaN(Y),all=S.lib.filter(l=>l.active!==false&&(l.garments||[]).includes(g)),ex=all.filter(l=>uaN(l.nameAr)===yk||uaN(l.nameEn)===yk),cand=ex.length?ex:all.filter(l=>uaN((l.nameAr||'')+' '+(l.nameEn||'')).includes(yk));
 if(!cand.length)return uaReply('مفيش عيب اسمه "'+Y+'" في مكتبة '+uaG(g)+'. ضيفه الأول من مكتبة العيوب وبعدين قولي.');
 if(cand.length>1)return uaReply('لقيت '+cand.length+' عيوب قريبة من "'+Y+'"، تقصد انهي واحد؟\n'+cand.slice(0,6).map((l,k)=>uaNum(k)+' '+(l.nameAr||l.nameEn)).join('\n'));
 const lib=cand[0];
 return uaAsk('هعدّل في التقرير '+ins.id+': العيب "'+(d.nameAr||d.nameEn)+'" → "'+(lib.nameAr||lib.nameEn)+'" ('+uaDeptAr(g,deptOfLib(lib,g))+'). التصنيف ('+UA_SEV[d.severity]+') والقطع هيفضلوا زي ما هم عشان نتيجة الفحص ما تتغيرش.',async()=>{
  const cur=S.ins.find(x=>x.id===ins.id);if(!cur)throw new Error('التقرير مش موجود');const dd=(cur.defs||[]).find(x=>x.id===d.id);if(!dd)throw new Error('العيب اتغير');
  const old=dd.nameAr||dd.nameEn;dd.defectId=lib.id;dd.code=lib.code;dd.nameEn=lib.nameEn;dd.nameAr=lib.nameAr;Object.assign(dd,libDeptFields(lib,g));cur.updatedAt=Date.now();(cur.history=cur.history||[]).push({at:Date.now(),by:(S.me&&S.me.name)||'',action:'assistant_defect_changed'});
  await DB.put('inspections',cur);await audit('assistant_defect_changed',cur.id,{from:old,to:lib.nameAr||lib.nameEn});await loadAll();try{cloudAuto(true)}catch(e){}return '✔ تمام، اتعدّل العيب في التقرير '+cur.id+' من "'+old+'" إلى "'+(lib.nameAr||lib.nameEn)+'".'})}
function uaEditPhone(n){
 if(!isMgr())return uaReply('تعديل بيانات العملاء متاح للمدير فقط.');
 const c=uaCfg();if(!c.perms.cust||!c.perms.edit)return uaReply('مش مسموحلي أعدّل بيانات العملاء. المدير يفتحلي الصلاحية من إعدادات المساعد.');
 const f=uaFilters(n);if(!f.cu)return uaReply('تقصد أنهي عميل؟ اكتب اسمه زي ما هو متسجل.');
 const ph=(n.match(/(\+?\d[\d\s\-]{6,}\d)/)||[])[1];if(!ph)return uaReply('الرقم الجديد إيه؟ اكتبه كده: "غير رقم عميل '+f.cu+' لـ 0100...".');
 const num2=ph.replace(/[\s\-]/g,''),r=(S.custs||[]).find(x=>!x.deleted&&norm(x.name)===norm(f.cu));if(!r)return uaReply('العميل "'+f.cu+'" مش متسجل في قائمة العملاء.');
 return uaAsk('هغيّر رقم العميل "'+r.name+'" '+(r.phone?'من '+r.phone+' ':'')+'إلى '+num2+'.',async()=>{const cur=(S.custs||[]).find(x=>x.id===r.id);if(!cur)throw new Error('العميل مش موجود');const old=cur.phone||'';cur.phone=num2;await custSave(cur);await audit('assistant_customer_phone',cur.id,{from:old,to:num2});return '✔ تمام، رقم '+cur.name+' بقى '+num2+'.'})}
function uaDelete(n){
 const c=uaCfg();if(!c.perms.edit)return uaReply('مش مسموحلي أمسح. المدير يفتحلي الصلاحية من إعدادات المساعد.');
 const tk=uaRef(n)||(Date.now()-(UA_CTX.at||0)<6e5?UA_CTX.report:'')||'';if(!tk)return uaReply('تقصد أنهي تقرير؟ قولي "امسح تقرير رقم ...".');
 const hit=uaFindIns(tk);if(!hit.length)return uaReply('مالقتش تقرير بالرقم "'+String(tk).toUpperCase()+'".');if(hit.length>1)return uaReply('لقيت '+hit.length+' تقارير، تقصد انهي واحد؟\n'+hit.slice(0,6).map(uaInfo).join('\n'));
 const ins=hit[0];if(!isMgr())return uaReply('مسح التقارير للمدير بس.');
 return uaAsk('هنقل التقرير '+ins.id+' ('+(ins.customer||'بدون عميل')+' — '+uaDate(ins)+') لسلة المحذوفات (تقدر تسترجعه خلال 30 يوم).',async()=>{const cur=S.ins.find(x=>x.id===ins.id);if(!cur)throw new Error('التقرير مش موجود');cur.deletedAt=Date.now();cur.updatedAt=Date.now();cur.deletedBy=(S.me&&S.me.name)||'';await DB.put('inspections',cur);await audit('inspection_trashed',cur.id,{status:cur.status,order:cur.orderNo,via:'assistant'});await loadAll();try{cloudAuto(true)}catch(e){}return '✔ اتنقل التقرير '+cur.id+' لسلة المحذوفات.'})}
/* ---- PDF report built from the same data ---- */
function uaReportEl(d){
 const per={from:d.from,to:d.to,label:d.label},f=d.f||{},rows=uaRows(per,f),st=uaStats(rows,f),root=h('div',{class:'trpage',style:'width:794px;padding:28px;background:#fff;color:#111;box-sizing:border-box;display:flex;flex-direction:column;gap:12px;direction:rtl'});
 const td='padding:5px 8px;border:1px solid #d7dee7;font-size:12px;',th=td+'background:#eaf1f8;font-weight:700;';
 const tbl=(head,body)=>h('table',{style:'width:100%;border-collapse:collapse'},h('thead',{},h('tr',{},head.map(x=>h('th',{style:th+'text-align:right'},x)))),h('tbody',{},body.map(r=>h('tr',{},r.map(x=>h('td',{style:td},String(x)))))));
 root.append(analysisReportHeader(L('ASSISTANT QUALITY REPORT','تقرير الجودة — '+uaName()),[[L('Factory','المصنع'),S.settings.factoryName||'—'],[L('Period','الفترة'),d.from+' → '+d.to+' ('+d.label+')'],[L('Filters','الفلاتر'),uaFLabel(f)||L('None','بدون')],[L('Report date','تاريخ التقرير'),new Date().toLocaleDateString('ar-EG')]]));
 root.append(h('section',{},h('h3',{style:'margin:0 0 6px;font-size:14px;color:#1f4e79'},'الملخص'),tbl(['البند','القيمة'],[['عدد الفحوصات',st.total],['مقبول',st.acc],['مرفوض',st.rej],['نسبة الرفض',uaPct(st.rate)],['قطع عيوب حرجة / رئيسية / بسيطة',st.sev.critical+' / '+st.sev.major+' / '+st.sev.minor]])));
 if(st.depts.length)root.append(h('section',{},h('h3',{style:'margin:0 0 6px;font-size:14px;color:#1f4e79'},'الأقسام (من الأسوأ للأحسن)'),tbl(['القسم','القطع المتأثرة','نسبة العيوب'],st.depts.map(x=>[uaDLbl(x,f),x.pieces,uaPct(x.rate)]))));
 if(st.defs.length)root.append(h('section',{},h('h3',{style:'margin:0 0 6px;font-size:14px;color:#1f4e79'},'أكتر العيوب'),tbl(['العيب','القطع المتأثرة','مرات الحدوث'],st.defs.slice(0,10).map(x=>[x.name,x.pieces,x.occ]))));
 const rj=rows.filter(i=>i.status==='rejected');if(rj.length)root.append(h('section',{},h('h3',{style:'margin:0 0 6px;font-size:14px;color:#1f4e79'},'الفحوصات المرفوضة'),tbl(['الكود','التاريخ','العميل','PO'],rj.slice(0,25).map(i=>[i.id,uaDate(i),i.customer||'—',i.orderNo||'—']))));
 root.append(h('p',{style:'margin:0;font-size:10px;color:#64748b'},'كل الأرقام محسوبة من بيانات التطبيق (الفحوصات المعتمدة والمرفوضة).'));
 return root}
const uaPdfName=d=>pdfJoin(['AQL Inspection','Assistant Report',d.from,d.to])+'.pdf';
/* ---- chat storage: kept on this device only ---- */
const uaKey=()=>'ua_chat_'+((S.me&&S.me.id)||'x');
const uaLoad=()=>{try{const a=JSON.parse(LS.get(uaKey())||'[]');return Array.isArray(a)?a:[]}catch(e){return[]}};
const uaSave=a=>LS.set(uaKey(),JSON.stringify(a.slice(-80)));
let UA_VIEW=null;
function uaPush(m){const a=uaLoad();m.at=m.at||Date.now();a.push(m);uaSave(a);if(UA_VIEW&&UA_VIEW.live&&UA_VIEW.live())UA_VIEW.draw()}
/* ---- voice (free: the browser's own speech engine; Arabic voices depend on the device) ---- */
const uaVoices=()=>{try{return speechSynthesis.getVoices()||[]}catch(e){return[]}};
function uaPickVoice(){const c=uaCfg(),vs=uaVoices();if(c.voiceName){const v=vs.find(x=>x.name===c.voiceName);if(v)return v}const ar=vs.filter(x=>/^ar/i.test(x.lang));return ar.find(x=>/^ar[-_]EG/i.test(x.lang))||ar.find(x=>/shakir|hamed|naayf|maged|male/i.test(x.name))||ar[0]||null}
function uaSpoken(t){let s=String(t).split('\n').map(x=>x.trim()).filter(Boolean).slice(0,4).join('. ');return s.replace(/(\d+(?:\.\d+)?)\s*%/g,'$1 في المية').replace(/[①②③④⑤⑥⑦⑧⑨⑩]/g,'').replace(/[•→▲▼✔⚠📄🚚🧾👤]/gu,' ').replace(/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/gu,' ').replace(/\u200F|\u2066|\u2069/g,'').replace(/\s+/g,' ').trim().slice(0,420)}
function uaSpeak(text,force){const c=uaCfg();if((!c.speak&&!force)||!('speechSynthesis' in window))return;try{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(uaSpoken(text)),v=uaPickVoice();if(v){u.voice=v;u.lang=v.lang}else u.lang='ar-EG';const pr={calm:[1,.92],lively:[1.25,1.1],elder:[.65,.88]}[c.voice]||[1,1];u.pitch=pr[0];u.rate=Math.max(.5,Math.min(2,pr[1]*(c.rate||1)));speechSynthesis.speak(u)}catch(e){}}
function uaMic(onText){const SR=window.SpeechRecognition||window.webkitSpeechRecognition;if(!SR){alert(L('Voice input is not supported in this browser. Try Chrome and allow microphone access.','الإملاء الصوتي غير مدعوم في هذا المتصفح. جرّب Chrome واسمح باستخدام الميكروفون.'));return}try{const r=new SR();r.lang='ar-EG';r.interimResults=false;r.onresult=e=>onText(e.results[0][0].transcript);r.onerror=()=>alert(L('Microphone error. Check browser permission.','حدث خطأ بالميكروفون. راجع أذونات المتصفح.'));r.start()}catch(e){alert(String(e&&e.message||e))}}
/* ---- alerts and the daily report (only while the app is open: there is no server in this free setup) ---- */
function uaToast(text){try{const old=document.querySelector('.ua-toast');if(old)old.remove();const t=h('div',{class:'ua-toast',role:'alert'},h('img',{src:uaAvatar(),alt:''}),h('span',{},text),h('button',{type:'button',class:'btn s p',onClick:()=>{t.remove();go('#/uncle')}},L('Open','افتح')),h('button',{type:'button',class:'btn s','aria-label':'close',onClick:()=>t.remove()},'✕'));document.body.append(t);setTimeout(()=>{try{t.remove()}catch(e){}},15000)}catch(e){}}
function uaNotify(text){try{if('Notification' in window&&Notification.permission==='granted')new Notification(uaName(),{body:text,icon:'./icons/meyar-192.png'})}catch(e){}}
let UA_T=null;
function uaStart(){if(UA_T||!S.me)return;UA_T=setInterval(uaTick,60000);setTimeout(uaTick,2500)}
function uaTick(){try{
 if(!S.me||!uaAllowed()||!S.settings)return;const c=uaCfg(),now=new Date(),id=S.me.id;
 if(c.alertOn&&c.perms.view){const per=uaPeriod({day:'اليوم',week:'الاسبوع',month:'الشهر'}[c.alertPer]||'الشهر'),rows=uaRows(per,{});
  if(rows.length>=Math.max(1,c.alertMin)){const st=uaStats(rows,{});if(st.rate>c.alertAt){let last=null;try{last=JSON.parse(LS.get('ua_alert_'+id)||'null')}catch(e){}const key=per.from+'|'+c.alertAt;
   if(!last||last.key!==key||st.rate>=last.rate+5){LS.set('ua_alert_'+id,JSON.stringify({key,rate:st.rate}));const t='⚠️ تنبيه يا '+uaFirst()+': نسبة الرفض '+per.label+' وصلت '+uaPct(st.rate)+' ('+st.rej+' من '+st.total+') — فوق الحد اللي ضبطته ('+c.alertAt+'%). قولي "حلل" وأفتحلك التفاصيل.';const open=UA_VIEW&&UA_VIEW.live&&UA_VIEW.live();uaPush({r:'a',t,alert:true});if(!open){uaToast(t);uaNotify(t)}}}}}
 if(c.reportOn&&c.perms.pdf&&c.perms.view){const today=uaYmd(now),hm=uaPad(now.getHours())+':'+uaPad(now.getMinutes());if(hm>=c.reportTime&&LS.get('ua_rep_'+id)!==today){LS.set('ua_rep_'+id,today);const per=uaPeriod('اليوم'),rows=uaRows(per,{});
  if(rows.length){uaPush({r:'a',t:'📄 تقرير النهاردة جاهز يا '+uaFirst()+' — '+rows.length+' فحص. نزّله أو ابعته واتساب:',pdf:{from:per.from,to:per.to,label:per.label,f:{}}});if(!(UA_VIEW&&UA_VIEW.live&&UA_VIEW.live())){uaToast('تقرير النهاردة جاهز');uaNotify('تقرير النهاردة جاهز')}}
  else uaPush({r:'a',t:'مفيش فحوصات معتمدة النهاردة، فمفيش تقرير.'})}}
}catch(e){}}
/* ---- numbers shown on top of the chat ---- */
function uaKpis(){const per=uaPeriod('الشهر'),st=uaStats(uaRows(per,{}),{}),pv=uaStats(uaRows(per.prev,{}),{});let d=null,best=null,bd=null;
 if(st.total&&pv.total)d=st.rate-pv.rate;if(st.total&&st.depts.length){best=uaBestDepts(st);const pd=pv.depts.find(x=>best[0]&&x.g===best[0].g&&uaN(x.name)===uaN(best[0].name));if(pd&&best[0])bd=pd.rate-best[0].rate}
 return{rate:st.total?st.rate:null,d,best,bd}}
/* ---- chat screen ---- */
function vUncle(){
 if(!uaAllowed())return h('div',{class:'card'},h('h2',{},L('Not available','غير متاح')),h('p',{class:'hint'},L('You do not have access to the assistant. Ask the manager.','مش مسموحلك تكلّم المساعد. اطلب من المدير.')));
 if(ROUTE.split('/')[2]==='settings')return vUncleSettings();
 if(ROUTE.split('/')[2]==='teach')return vUncleTeach();
 const k=uaKpis(),box=h('div',{class:'ua-msgs'}),chipsEl=h('div',{class:'ua-chips'}),input=h('input',{class:'ua-input',placeholder:L('Type your message…','اكتب رسالتك لـ '+uaName()+'…'),dir:'auto',enterkeyhint:'send'});
 const tile=(icon,title,val,sub,tone)=>h('div',{class:'ua-tile '+(tone||'')},h('div',{class:'ua-ticon'},icon),h('small',{},title),h('b',{},val),h('span',{class:'ua-tsub'},sub));
 const rateSub=k.d==null?L('No comparison yet','مفيش مقارنة لسه'):(k.d<=0?'↓ ':'↑ ')+Math.abs(k.d).toFixed(1)+'% '+L('vs last month','عن الشهر الماضي');
 const tie=k.best&&k.best.length>1&&k.best[0].rate===0,bestName=k.best&&k.best[0]?(tie?k.best.length+' '+L('departments','أقسام'):k.best[0].name+(k.best.length>1?' +'+(k.best.length-1):'')):'—',bestSub=tie?L('No defects in any of them','مفيش عيوب في أي واحد فيهم'):(k.bd==null||Math.abs(k.bd)<0.05?L('This month','الشهر ده'):(k.bd>0?'↑ +':'↓ ')+Math.abs(k.bd).toFixed(1)+'% '+L('quality change','تغير الجودة'));
 const bub=(m,last)=>{const mine2=m.r==='u',b=h('div',{class:'ua-msg '+(mine2?'u':'a')+(m.alert?' alert':'')},h('div',{class:'ua-txt'},m.t),h('small',{},new Date(m.at).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})));
  if(m.open)b.insertBefore(h('button',{type:'button',class:'btn p s',onClick:()=>go(m.open)},'📂 '+L('Open the report','افتح التقرير')),b.querySelector('small'));
  if(m.pdf)b.insertBefore(pdfActions(()=>makeElPdf(uaReportEl(m.pdf)),()=>uaPdfName(m.pdf)),b.querySelector('small'));
  if(m.confirm&&last&&UA_PEND)b.insertBefore(h('div',{class:'row wrap ua-confirm'},h('button',{type:'button',class:'btn p s',onClick:()=>send('أكد')},'✔ '+L('Confirm','أكّد')),h('button',{type:'button',class:'btn s',onClick:()=>send('لا')},'✕ '+L('Cancel','إلغاء'))),b.querySelector('small'));
  return b};
 const draw=()=>{const a=uaLoad();box.replaceChildren(...a.map((m,i)=>bub(m,i===a.length-1)));const last=a[a.length-1];chipsEl.replaceChildren(...((last&&last.chips)||(a.length<=1?(isMgr()?['حلل عيوب النهاردة','لخصلي اليوم','اعملي تقرير اليوم','نسبة الرفض الشهر ده']:['ابدأ فحص جديد','أوردراتي','فحوصاتي النهاردة']):[])).map(ch=>{const o=typeof ch==='string'?{t:ch,cmd:ch}:ch;return h('button',{type:'button',class:'ua-chip',onClick:()=>{if(o.teach){uaTeachEdit(null,{phrase:o.teach,meaning:o.meaning,onSaved:()=>send(o.teach)});return}if(o.fill){input.value=o.fill;input.focus();return}uaLearn(o.cmd);send(o.cmd)}},o.t)}));requestAnimationFrame(()=>{try{box.scrollTop=box.scrollHeight}catch(e){}})};
 let busy=false;
 const send=async text=>{text=String(text||'').trim();if(!text||busy)return;busy=true;input.value='';uaPush({r:'u',t:text});try{const r=await uaHandle(text),m={r:'a',t:r.text};if(r.pdf)m.pdf=r.pdf;if(r.open)m.open=r.open;if(r.confirm)m.confirm=true;if(r.chips)m.chips=r.chips;uaPush(m);uaSpeak(r.text)}catch(e){uaPush({r:'a',t:'حصلت مشكلة: '+((e&&e.message)||e)})}busy=false};
 if(!uaLoad().length)uaPush({r:'a',t:uaP('مساء النور يا ريس! أنا '+uaName()+'. اسألني في الجودة أو أي موضوع عام، واسألني عن بيانات MEYAR وأنا أجيبك من التطبيق.','أهلاً '+uaFirst()+'. أنا '+uaName()+'. أساعدك في المعرفة العامة وبيانات MEYAR.')});
 const root=h('div',{class:'ua-wrap'},
  h('div',{class:'ua-head card'},h('div',{class:'ua-hname'},h('b',{},uaName()),h('small',{},h('i',{class:'ua-dot'}),L('Smart assistant • online','المساعد الذكي • متصل الآن'))),h('div',{class:'ua-hbtns'},uaCanTeach()?h('button',{type:'button',class:'btn s','aria-label':L('Teach','علّم عم عزيز'),title:L('Teach '+uaName(),'علّم '+uaName()),onClick:()=>go('#/uncle/teach')},'🎓'):null,h('button',{type:'button',class:'btn s','aria-label':L('Clear chat','مسح المحادثة'),title:L('Clear chat','مسح المحادثة'),onClick:()=>{if(confirm(L('Clear this chat?','مسح المحادثة دي؟'))){UA_PEND=null;UA_INS_FLOW=null;UA_INS_SEED=null;uaSave([]);vRefresh()}}},'🗑'),isMgr()?h('button',{type:'button',class:'btn s','aria-label':L('Assistant settings','إعدادات المساعد'),title:L('Assistant settings','إعدادات المساعد'),onClick:()=>go('#/uncle/settings')},'⚙'):null)),
  h('div',{class:'ua-hello card'},h('img',{class:'ua-avatar',src:uaAvatar(),alt:uaName()}),h('div',{class:'ua-htxt'},h('h2',{},uaP('أهلاً يا '+uaFirst()+' 👋','مرحباً '+uaFirst()+' 👋')),h('p',{},uaP('اسألني أي حاجة عن الجودة والفحوصات.','جاهز لتحليل الجودة واتخاذ أفضل قرار.')))),
  h('div',{class:'ua-tiles'},tile('📉',L('Rejection rate','نسبة الرفض'),k.rate==null?'—':uaPct(k.rate),rateSub,k.d!=null&&k.d>0?'bad':''),tile('🏆',L('Best department','أحسن قسم'),bestName,bestSub,'')),
  h('div',{class:'ua-sect'},h('h3',{},L('Chat','المحادثة')),h('button',{type:'button',class:'ua-link',onClick:()=>send('اعملي تقرير الشهر')},L('Full report','تقرير كامل')+' ↗')),
  box,chipsEl,
  h('div',{class:'ua-bar'},h('button',{type:'button',class:'ua-mic','aria-label':L('Voice','صوت'),onClick:()=>uaMic(t=>{input.value=t;send(t)})},'🎤'),input,h('button',{type:'button',class:'ua-send','aria-label':L('Send','إرسال'),onClick:()=>send(input.value)},'➤')));
 input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();send(input.value)}});
 const vRefresh=()=>{render()};
 UA_VIEW={live:()=>root.isConnected,draw};draw();
 return root}
/* ---- settings screen (manager only) ---- */
function vUncleSettings(){
 if(!isMgr())return h('div',{class:'card'},h('h2',{},L('Managers only','للمدير فقط')),h('p',{class:'hint'},L('Only a manager can change the assistant settings.','المدير بس هو اللي يغيّر إعدادات المساعد.')));
 const d=structuredClone(uaCfg()),msg=h('p',{class:'libnote'});
 const sec=(t,...kids)=>h('section',{class:'card ua-set'},h('h3',{},t),...kids);
 const row=(lab,el,col)=>h('label',{class:'ua-row'+(col?' col':'')},h('span',{},lab),el);
 const chk=(get,set)=>{const e=h('input',{type:'checkbox',onChange:x=>set(x.target.checked)});e.checked=!!get();return e};
 const sel=(opts,get,set)=>{const e=h('select',{onChange:x=>set(x.target.value)},opts.map(([v,t])=>h('option',{value:v},t)));e.value=get();return e};
 const numI=(get,set,min,max,step)=>{const e=h('input',{type:'number',min,max,step:step||1,onChange:x=>set(+x.target.value)});e.value=get();return e};
 const av=h('div',{class:'ua-avs'}),drawAv=()=>av.replaceChildren(...[['a1',UA_AV1],['a2',UA_AV2],['a3',UA_AV3],...(d.avatarData?[['custom',d.avatarData]]:[])].map(([k,src])=>h('button',{type:'button',class:'ua-avb'+(d.avatar===k?' on':''),'aria-label':k,onClick:()=>{d.avatar=k;drawAv()}},h('img',{src,alt:k}))));drawAv();
 const up=h('input',{type:'file',accept:'image/*',onChange:async e=>{const f=e.target.files[0];if(!f)return;try{const u=URL.createObjectURL(f),im=new Image();await new Promise((ok,no)=>{im.onload=ok;im.onerror=no;im.src=u});const s=Math.min(im.width,im.height),cv=document.createElement('canvas');cv.width=cv.height=256;cv.getContext('2d').drawImage(im,(im.width-s)/2,(im.height-s)/2,s,s,0,0,256,256);URL.revokeObjectURL(u);d.avatarData=cv.toDataURL('image/jpeg',.85);d.avatar='custom';drawAv()}catch(x){alert(L('Could not read the image.','تعذر قراءة الصورة.'))}}});
 const rateL=h('b',{},''),rate=h('input',{type:'range',min:.6,max:1.4,step:.05,onInput:e=>{d.rate=+e.target.value;rateL.textContent='×'+d.rate.toFixed(2)}});rate.value=d.rate;rateL.textContent='×'+(+d.rate).toFixed(2);
 const users=h('div',{class:'ua-users'}),drawUsers=()=>{users.replaceChildren(...(d.who==='custom'?S.members.filter(m=>m.active&&!['manager','owner'].includes(m.role)).map(m=>{const e=h('input',{type:'checkbox',onChange:x=>{d.users=x.target.checked?[...new Set([...d.users,m.id])]:d.users.filter(z=>z!==m.id)}});e.checked=d.users.includes(m.id);return h('label',{class:'ua-row'},h('span',{},m.name),e)}):[]))};
 const who=sel([['managers',L('Managers only','المديرين فقط')],['all',L('All members','كل الأعضاء')],['custom',L('Chosen members','أعضاء محددين')]],()=>d.who,v=>{d.who=v;drawUsers()});drawUsers();
 const gk=h('input',{type:'password',autocomplete:'off',spellcheck:false,placeholder:'AIza…',dir:'ltr'}),gst=h('p',{class:'libnote'}),gcnt=h('small',{class:'hint'});gk.value=uaGKey();
 const gDraw=()=>{const k=uaGKey(),s=LS.get('ua_gstate');gst.className='libnote '+((!k&&!d.cloudAI)||s==='bad'?'warn':s==='ok'?'ok':'');gst.textContent=!k&&d.cloudAI?L('Shared Gemini service is enabled.','خدمة Gemini المشتركة مفعّلة.'):!k?L('No local key — built-in engine is active.','مفيش مفتاح محلي — المحرك الداخلي شغال.'):s==='bad'?L('The key was rejected. Put a correct key.','المفتاح اتقبلش. حط مفتاح صح.'):s==='ok'?L('✔ The key works.','✔ المفتاح شغال.'):L('Key saved — not tested yet.','المفتاح محفوظ — لسه ما اتجرّبش.');gcnt.textContent=L('Gemini requests today: ','طلبات Gemini النهاردة: ')+uaGCountToday()};gDraw();
 const gSave=()=>{const v=gk.value.trim();if(v)LS.set('ua_gkey',v);else LS.del('ua_gkey');LS.set('ua_gstate','');gDraw()};
 const gTest=async()=>{const v=gk.value.trim();if(v)LS.set('ua_gkey',v);else if(!d.cloudAI){gst.textContent=L('Enter a local key or enable the shared Supabase service first.','اكتب مفتاح محلي أو فعّل خدمة Supabase المشتركة الأول.');gst.className='libnote warn';return}gst.className='libnote';gst.textContent=L('Testing…','بجرّب…');try{await uaGeminiCall('ping','Reply with JSON only: {"ok":true}',64);LS.set('ua_gstate','ok');gDraw()}catch(e){const c=e&&e.code,m={badkey:L('Put the key first: this key is wrong or expired.','حط المفتاح الأول: المفتاح ده غلط أو منتهي.'),quota:L('The free limit is reached right now. Try again in a minute.','وصلت لحد الاستخدام المجاني دلوقتي. جرّب بعد دقيقة.'),nomodel:L('The model '+UA_GEMINI_MODEL+' is not available for this key.','الموديل '+UA_GEMINI_MODEL+' مش متاح على المفتاح ده.'),net:L('Could not reach Google. Check the internet.','مقدرتش أوصل لـ Google. اتأكد من النت.'),timeout:L('Google did not answer in time.','Google ما ردتش في الوقت.')}[c]||L('Unexpected error: ','خطأ غير متوقع: ')+((e&&e.msg)||'');if(c==='badkey')LS.set('ua_gstate','bad');gst.className='libnote warn';gst.textContent=m;gcnt.textContent=L('Gemini requests today: ','طلبات Gemini النهاردة: ')+uaGCountToday()}};
 const voiceSel=h('select',{onChange:x=>d.voiceName=x.target.value}),voiceNote=h('p',{class:'hint'}),drawVoices=()=>{const vs=uaVoices().filter(x=>/^ar/i.test(x.lang));voiceSel.replaceChildren(h('option',{value:''},L('Automatic (closest Egyptian / Arabic voice)','تلقائي (أقرب صوت مصري/عربي)')),...vs.map(x=>h('option',{value:x.name},x.name+' ('+x.lang+')')));voiceSel.value=d.voiceName||'';voiceNote.textContent=vs.length?L(vs.length+' Arabic voice(s) found on this device.','لقيت '+vs.length+' صوت عربي على الجهاز ده.'):L('No Arabic voice found on this device. Install one from the phone settings (Text-to-speech), or use Chrome on a device that has one.','مفيش صوت عربي على الجهاز ده. ثبّت واحد من إعدادات الموبايل (تحويل النص إلى كلام) أو استخدم كروم على جهاز فيه صوت عربي.')};drawVoices();try{speechSynthesis.addEventListener('voiceschanged',drawVoices)}catch(e){}
 const unkBox=h('div',{class:'stack'}),drawUnk=()=>{const a=uaUnknown().slice(-20).reverse();unkBox.replaceChildren(...(a.length?a.map(x=>h('div',{class:'sp-note',dir:'auto'},x)):[h('p',{class:'hint'},L('Nothing yet.','لسه مفيش.'))]))};drawUnk();
 const notif=h('p',{class:'hint'},'Notification' in window?(L('Browser notifications: ','إشعارات المتصفح: ')+Notification.permission):L('Notifications are not supported here.','الإشعارات غير مدعومة هنا.'));
 const save=h('button',{type:'button',class:'btn p',onClick:async()=>{d.name=String(d.name||'').trim()||UA_DEF.name;d.alertAt=Math.max(1,Math.min(100,+d.alertAt||10));d.alertMin=Math.max(1,+d.alertMin||3);S.settings.uncle=d;await DB.put('kv',S.settings);await audit('uncle_settings_updated','settings');try{cloudAuto(true)}catch(e){}msg.textContent='✔ '+L('Saved.','تم الحفظ.');msg.className='libnote ok'}},'💾 '+L('Save','حفظ'));
 return h('div',{class:'stack ua-settings'},
  h('div',{class:'row'},h('button',{type:'button',class:'btn s',onClick:()=>go('#/uncle')},'← '+L('Back to chat','رجوع للمحادثة')),h('h2',{style:'margin:0'},L('Assistant settings','إعدادات المساعد'))),
  sec(L('Name & picture','الاسم والصورة'),row(L('Assistant name','اسم المساعد'),(()=>{const e=h('input',{dir:'auto',onInput:x=>d.name=x.target.value});e.value=d.name;return e})()),av,row(L('Upload a picture','ارفع صورة'),up,true)),
  sec(L('Voice','الصوت'),row(L('Speak the answers aloud','ينطق الردود بصوت'),chk(()=>d.speak,v=>d.speak=v)),row(L('Device voice','صوت الجهاز'),voiceSel),voiceNote,row(L('Tone','نغمة الصوت'),sel([['calm',L('Calm','هادي')],['lively',L('Lively','حماسي')],['elder',L('Elderly man','راجل كبير')]],()=>d.voice,v=>d.voice=v)),row(L('Speaking speed','سرعة الكلام'),h('span',{class:'ua-rate'},rate,rateL)),h('button',{type:'button',class:'btn s',onClick:()=>{const c0=S.settings.uncle;S.settings.uncle={...d,speak:true};uaSpeak('الله ينور يا '+uaFirst()+'، أنا '+(d.name||UA_DEF.name)+'. اسمع مني، الجودة أول حاجة.');S.settings.uncle=c0}},'🔊 '+L('Test the voice','جرّب الصوت')),h('p',{class:'hint'},L('Uses the voice engine built into your browser or phone (free). Which Arabic voices exist depends on the device.','بيستخدم محرك الصوت المدمج في المتصفح أو الموبايل (مجاني). الأصوات العربية المتاحة بتختلف حسب الجهاز.'))),
  sec(L('Way of speaking','طريقة الكلام'),row(L('Style','الأسلوب'),sel([['egy',L('Egyptian colloquial','مصري عامي')],['formal',L('Formal','رسمي')]],()=>d.style,v=>d.style=v))),
  sec(L('Gemini (optional)','ربط Gemini (اختياري)'),h('label',{class:'ua-row col'},h('span',{},L('Put your Gemini API key here','حط مفتاح Gemini API هنا')),gk,h('small',{class:'hint'},L('Model: '+UA_GEMINI_MODEL+' · Create a key from Google AI Studio. The key stays in this browser only: it is not saved with the app data and not synced.','الموديل: '+UA_GEMINI_MODEL+' · اعمل المفتاح من Google AI Studio. المفتاح بيتحفظ في المتصفح ده بس: مش بيتخزن مع بيانات التطبيق ومش بيتزامن.'))),gst,h('div',{class:'row wrap'},h('button',{type:'button',class:'btn s p',onClick:gSave},'💾 '+L('Save key','حفظ المفتاح')),h('button',{type:'button',class:'btn s',onClick:gTest},'🧪 '+L('Test the key','جرّب المفتاح')),h('button',{type:'button',class:'btn s',onClick:()=>{gk.type=gk.type==='password'?'text':'password'}},'👁'),h('button',{type:'button',class:'btn s d',onClick:()=>{gk.value='';gSave()}},'🗑 '+L('Remove','مسح'))),h('label',{class:'ua-row col'},h('span',{},L('When to use Gemini','متى يستخدم Gemini')),sel([['always',L('For every question (understands more)','لكل سؤال (بيفهم أكتر)')],['fallback',L('Only when the built-in engine does not understand (fewer requests)','لما المحرك العادي مايفهمش بس (طلبات أقل)')]],()=>d.geminiMode||'always',v=>d.geminiMode=v)),row(L('Use shared Gemini through Supabase for all members','استخدم Gemini المشترك عبر Supabase لكل الأعضاء'),chk(()=>d.cloudAI,v=>d.cloudAI=v)),h('p',{class:'hint'},L('Enable this only after deploying the uncle-aziz Supabase Edge Function and setting GEMINI_API_KEY as a server secret. Inspectors then use the shared service without storing the API key on their phones.','فعّل ده بعد نشر Edge Function باسم uncle-aziz وضبط GEMINI_API_KEY كسرّ على السيرفر. بعدها المفتشين هيستخدموا الخدمة المشتركة من غير ما نخزن مفتاح API على موبايلاتهم.')),gcnt,h('p',{class:'hint'},L('Gemini may receive your message, recent chat context, and limited customer/inspector/department names to understand language. Live MEYAR numbers and AQL decisions are still computed by the app. A shared key stays in Supabase server secrets, not on inspector phones. Google service data terms and free-tier limits apply.','Gemini ممكن يستقبل رسالتك وسياق المحادثة القريب وأسماء محدودة للعملاء والمفتشين والأقسام علشان يفهم الكلام. أرقام MEYAR وقرارات AQL بيحسبها التطبيق نفسه. المفتاح المشترك بيتحفظ في أسرار Supabase مش على موبايلات المفتشين. شروط Google وحدود الاستخدام المجاني بتطبق.'))),
  sec(L('Questions I did not understand','أسئلة ما فهمتهاش'),h('p',{class:'hint'},L('Phrases the assistant could not understand (kept on this device). Send them to be added.','جمل مفهمهاش عم عزيز (محفوظة على الجهاز ده). ابعتها عشان تتضاف.')),unkBox,h('div',{class:'row wrap'},h('button',{type:'button',class:'btn s',onClick:async()=>{try{await navigator.clipboard.writeText(uaUnknown().join('\n'));msg.textContent='✔ '+L('Copied.','تم النسخ.');msg.className='libnote ok'}catch(e){msg.textContent=L('Could not copy.','تعذر النسخ.');msg.className='libnote warn'}}},'📋 '+L('Copy','نسخ')),h('button',{type:'button',class:'btn s',onClick:()=>{LS.set('ua_unknown','[]');drawUnk()}},'🗑 '+L('Clear list','مسح القايمة')),h('button',{type:'button',class:'btn s',onClick:()=>{LS.set('ua_learn','{}');msg.textContent='✔ '+L('Learned choices cleared.','اتمسح اللي اتعلمه.');msg.className='libnote ok'}},L('Forget what I learned','انسى اللي اتعلمته')))),
  sec(L('Alerts & reports','التنبيهات والتقارير'),row(L('Alert when rejection rate is high','نبّهني لما نسبة الرفض تعلى'),chk(()=>d.alertOn,v=>d.alertOn=v)),row(L('Alert above (%)','نبّه لو أكتر من (%)'),numI(()=>d.alertAt,v=>d.alertAt=v,1,100,1)),row(L('Measured over','تتحسب على'),sel([['day',L('Today','اليوم')],['week',L('This week','الأسبوع')],['month',L('This month','الشهر')]],()=>d.alertPer,v=>d.alertPer=v)),row(L('Minimum inspections before alerting','أقل عدد فحوصات قبل التنبيه'),numI(()=>d.alertMin,v=>d.alertMin=v,1,99,1)),row(L('Send the daily report','يبعتلي تقرير اليوم'),chk(()=>d.reportOn,v=>d.reportOn=v)),row(L('Report time','وقت التقرير'),(()=>{const e=h('input',{type:'time',onChange:x=>d.reportTime=x.target.value});e.value=d.reportTime;return e})()),h('button',{type:'button',class:'btn s',onClick:async()=>{try{await Notification.requestPermission()}catch(e){}notif.textContent=('Notification' in window?(L('Browser notifications: ','إشعارات المتصفح: ')+Notification.permission):'')}},'🔔 '+L('Allow browser notifications','اسمح بإشعارات المتصفح')),notif,h('p',{class:'hint'},L('Alerts and the daily report appear while the app is open. This free setup has no server, so nothing is sent when the app is closed.','التنبيهات وتقرير اليوم بتظهر والتطبيق مفتوح. الإعداد المجاني مفيهوش سيرفر، فمفيش حاجة بتتبعت والتطبيق مقفول.'))),
  sec(L('Permissions','الصلاحيات'),h('p',{class:'hint'},L('Uncle Aziz is available to managers and inspectors. Each role only sees the data and actions allowed for that role.','عم عزيز متاح للمدير والمفتش. كل دور بيشوف البيانات والإجراءات المسموح له بيها فقط.')),row(L('Can read the app data','يقدر يقرأ بيانات التطبيق'),chk(()=>d.perms.view,v=>d.perms.view=v)),row(L('Can edit reports (after confirmation)','يقدر يعدّل التقارير (بعد التأكيد)'),chk(()=>d.perms.edit,v=>d.perms.edit=v)),row(L('Can edit customers (after confirmation)','يقدر يعدّل العملاء (بعد التأكيد)'),chk(()=>d.perms.cust,v=>d.perms.cust=v)),row(L('Can create PDF reports','يقدر يعمل تقارير PDF'),chk(()=>d.perms.pdf,v=>d.perms.pdf=v))),
  h('div',{class:'row'},save),msg)}
/* ====================== خطة الشحن / Shipping plan: orders, inspector responsibilities, completion ====================== */
const spLtr=s=>'\u2066'+s+'\u2069'; /* keeps dates (2026-12-03) from being reordered inside Arabic text */
const SHIP_G=['jacket','trousers','vest','shorts','suit'];
const spG=g=>g==='suit'?L('Suit (jacket + trousers)','طقم (جاكيت + بنطلون)'):L(({jacket:'Jacket',trousers:'Trousers',vest:'Vest',shorts:'Shorts'})[g]||g,({jacket:'جاكيت',trousers:'بنطلون',vest:'فيست',shorts:'شورت'})[g]||g||'');
const spLayoutId=name=>{const s=norm(name);let x=0x811c9dc5;for(let i=0;i<s.length;i++){x^=s.charCodeAt(i);x=Math.imul(x,0x01000193)>>>0}return 'shiplayout_'+x.toString(36)};
const SP={range:'week',tab:'orders',insp:'',q:'',sel:new Set(),selMode:false,teamF:'pending',inspRange:'all'};
let SP_PICK=null;
const spYmd=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const spToday=()=>spYmd(new Date());
const spAll=()=>(S.ship||[]).filter(x=>x&&!x.deleted);
/* المفتش بيتعرّف على أوردراته برقم العضو أو بحساب السحابة أو بالاسم — لأن قائمة الأعضاء محلية على كل جهاز */
const spNameMap=()=>{try{return JSON.parse(LS.get('aql-name-map-v1')||'{}')}catch(e){return{}}};
const spNz=n=>String(n||'').toLowerCase().replace(/[\u064B-\u065F\u0670\u0640]/g,'').replace(/[أإآٱ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/\s+/g,' ').trim();
const spMine=l=>!!S.me&&((l.assignees||[]).includes(S.me.id)||(!!CLOUD_UID&&(l.assigneeUids||[]).includes(CLOUD_UID))||(l.assigneeNames||[]).some(n=>spNz(n)&&spNz(n)===spNz(S.me.name)));
function spEnrich(l){if(!isMgr())return false;const mp=spNameMap(),ids=l.assignees||[],names=ids.map(id=>{const m=S.members.find(x=>x.id===id);return m?m.name:''}).filter(Boolean),uids=names.map(n=>mp[n]).filter(Boolean);
  const ch=JSON.stringify(names)!==JSON.stringify(l.assigneeNames||[])||JSON.stringify(uids)!==JSON.stringify(l.assigneeUids||[]);if(ch){l.assigneeNames=names;l.assigneeUids=uids}return ch}
let SP_BF=0;async function spBackfill(force){if(!isMgr()||(SP_BF&&!force))return;SP_BF=1;const ch=spAll().filter(spEnrich);for(const l of ch)await spPut(l);if(ch.length)try{cloudAuto(true)}catch(e){}}
function spLinkCard(){const box=h('div',{class:'list'}),msg=h('p',{class:'hint'},L('Loading cloud accounts…','جارٍ تحميل حسابات السحابة…'));
  (async()=>{try{const ss=await filesSession(),r=await ss.c.rpc('aql_list_members',{p_workspace:ss.ws});if(r.error)throw r.error;const accts=(r.data||[]).filter(a=>a.role!=='owner'),mp=spNameMap();msg.textContent='';
    box.replaceChildren(...spInspectors().map(m=>h('div',{class:'row wrap',style:'align-items:center;gap:8px'},h('b',{style:'flex:1;min-width:120px'},'👤 '+m.name),
      h('select',{onChange:async e=>{const x=spNameMap();if(e.target.value)x[m.name]=e.target.value;else delete x[m.name];LS.set('aql-name-map-v1',JSON.stringify(x));await spBackfill(true);toast(L('Linked. Their orders will appear on their phone after sync.','تم الربط. أوردراته هتظهر على موبايله بعد المزامنة.'))}},
        h('option',{value:''},'— '+L('Not linked','غير مربوط')+' —'),...accts.map(a=>h('option',{value:a.user_id,selected:mp[m.name]===a.user_id},a.email))))))}
    catch(e){msg.textContent=L('Sign in to the cloud to link inspectors to their accounts. Orders still match by name.','سجّل دخول السحابة عشان تربط المفتشين بحساباتهم. الأوردرات لسه بتتطابق بالاسم.')}})();
  return h('div',{class:'card'},h('h3',{},'🔗 '+L('Link inspectors to cloud accounts','ربط المفتشين بحسابات السحابة')),h('p',{class:'hint'},L('So each inspector sees the orders assigned to them on their own phone. Choose the cloud e-mail each inspector signs in with.','عشان كل مفتش يشوف الأوردرات المتحددة عليه على موبايله. اختار الإيميل اللي كل مفتش داخل بيه على السحابة.')),msg,box)}
const spVisible=()=>isMgr()?spAll():spAll().filter(spMine);
const spMemName=id=>{const m=S.members.find(x=>x.id===id);return m?m.name:L('Unknown','غير معروف')};
const spInspectors=()=>S.members.filter(m=>m.active&&!['manager','owner'].includes(m.role));
const spCap=()=>num(S.settings&&S.settings.shipCap)||5000;
const spKey=l=>[norm(l.po),norm(l.customer),norm(l.model)].join('|');
const spQty=l=>num(l.qty)||0;
/* progress is computed from the real inspections of the same PO, so nothing is typed twice */
const spInsFor=l=>S.ins.filter(i=>!i.deletedAt&&norm(i.orderNo)===norm(l.po)&&(!l.customer||!i.customer||norm(i.customer)===norm(l.customer)));
function spStage(l,st){const a=spInsFor(l).filter(i=>(i.inspType||'final')===st);if(a.some(i=>i.status==='approved'))return'pass';if(a.some(i=>i.status==='rejected'))return'fail';if(a.length)return'progress';return'none'}
function spState(l){const stages=(l.stages&&l.stages.length)?l.stages:['final'],sts=stages.map(s=>spStage(l,s)),auto=sts.every(x=>x==='pass'),any=sts.some(x=>x!=='none'),dn=l.done&&l.done.state;
 const k=dn==='done'?'done':dn==='notdone'?'notdone':auto?'done_auto':any?'progress':'new';
 return{k,stages:stages.map((s,i)=>({s,r:sts[i]})),auto,mism:dn==='done'&&!auto}}
const spIsDone=st=>st.k==='done'||st.k==='done_auto';
const spDays=l=>l.shipDate?Math.round((new Date(l.shipDate+'T00:00:00')-new Date(spToday()+'T00:00:00'))/864e5):null;
const spOverdue=(l,st)=>{const d=spDays(l);return d!=null&&d<0&&!spIsDone(st||spState(l))};
const spSoon=(l,st)=>{const d=spDays(l);return d!=null&&d>=0&&d<=3&&!spIsDone(st||spState(l))};
function spRangeOf(r){const t0=new Date(),d0=new Date(t0.getFullYear(),t0.getMonth(),t0.getDate()),sun=new Date(d0);sun.setDate(d0.getDate()-d0.getDay());const e=x=>{const d=new Date(sun);d.setDate(d.getDate()+x);return spYmd(d)};return r==='week'?{from:e(0),to:e(6)}:r==='next'?{from:e(7),to:e(13)}:null}
function spInRange(l,r,st){if(r==='all')return true;st=st||spState(l);if(r==='late')return spOverdue(l,st);const g=spRangeOf(r);if(!g)return true;if(r==='week'&&spOverdue(l,st))return true;return !!l.shipDate&&l.shipDate>=g.from&&l.shipDate<=g.to}
const spStLbl=k=>({new:L('Not started','لسه ما بدأ'),progress:L('In progress','جاري'),done:L('Completed','اكتمل'),done_auto:L('Completed (from inspections)','اكتمل (من الفحوصات)'),notdone:L('Not completed','ما اكتمل')})[k];
const spStCls=k=>({new:'n',progress:'w',done:'ok',done_auto:'ok',notdone:'bad'})[k];
const spStageLbl=s=>s==='prefinal'?L('Pre-Final','بري فاينل'):L('Final','فاينل');
const spStageSym=r=>({pass:'✓',fail:'✗',progress:'⏳',none:'○'})[r];
/* ---- saving (soft delete + undo, so a mistake never blocks the work) ---- */
async function spPut(l){l.updatedAt=Date.now();l.updatedBy=(S.me&&S.me.name)||'';await DB.put('kv',l)}
async function spCommit(arr){for(const l of arr){spEnrich(l);if(!(S.ship||[]).includes(l)){S.ship=S.ship||[];const k=S.ship.findIndex(x=>x.id===l.id);if(k>=0)S.ship[k]=l;else S.ship.push(l)}await spPut(l)}try{cloudAuto(true)}catch(e){}render()}
function spToast(text,label,fn,ms){try{const old=document.querySelector('.sp-toast');if(old)old.remove();const t=h('div',{class:'ua-toast sp-toast',role:'status'},h('span',{},text),label?h('button',{type:'button',class:'btn s p',onClick:()=>{t.remove();if(fn)fn()}},label):null,h('button',{type:'button',class:'btn s','aria-label':'close',onClick:()=>t.remove()},'✕'));document.body.append(t);setTimeout(()=>{try{t.remove()}catch(e){}},ms||9000)}catch(e){}}
async function spDelete(lines){const arr=lines.slice();arr.forEach(l=>{l.deleted=true;l.deletedAt=Date.now();l.deletedBy=(S.me&&S.me.name)||''});SP.sel.clear();await spCommit(arr);try{await audit('ship_deleted',arr[0].id,{n:arr.length,po:arr.map(x=>x.po).join(',').slice(0,120)})}catch(e){}
 spToast(L('Deleted '+arr.length+' order(s)','اتمسح '+arr.length+' أوردر'),L('Undo','تراجع'),async()=>{arr.forEach(l=>{l.deleted=false;delete l.deletedAt;delete l.deletedBy});await spCommit(arr)})}
async function spAssign(lines,ids){const now=Date.now(),before=lines.map(l=>(l.assignees||[]).slice());lines.forEach(l=>{l.assignees=ids.slice();l.assignedAt=now;l.assignedBy=(S.me&&S.me.name)||''});await spCommit(lines);try{await audit('ship_assigned',lines[0].id,{n:lines.length,to:ids.map(spMemName).join(',')})}catch(e){}return before}
async function spMark(l,state,note){l.done=state?{state,by:(S.me&&S.me.name)||'',byId:(S.me&&S.me.id)||'',at:Date.now(),note:note||''}:null;await spCommit([l]);try{await audit('ship_mark',l.id,{po:l.po,state:state||'reopened'})}catch(e){}}
/* ---- small sheets ---- */
function spSheet(title,build){const ov=h('div',{class:'msov'}),close=()=>{ov.remove();document.removeEventListener('keydown',esc)},esc=e=>{if(e.key==='Escape')close()};const body=h('div',{class:'sp-sheetbody'}),foot=h('div',{class:'sp-sheetfoot'});ov.append(h('div',{class:'mssheet'},h('div',{class:'row'},h('b',{style:'flex:1;font-size:17px'},title),h('button',{type:'button',class:'btn s','aria-label':'close',onClick:close},'✕')),body,foot));ov.addEventListener('click',e=>{if(e.target===ov)close()});document.addEventListener('keydown',esc);document.body.append(ov);build(body,close,foot);return close}
function spPickInspectors(cur,onDone,title){const sel=new Set(cur||[]);spSheet(title||L('Responsible inspectors','المفتشين المسؤولين'),(body,close)=>{const ins=spInspectors();body.append(h('div',{class:'mslist'},ins.length?ins.map(m=>{const e=h('input',{type:'checkbox',onChange:x=>{if(x.target.checked)sel.add(m.id);else sel.delete(m.id)}});e.checked=sel.has(m.id);return h('label',{class:'msrow'},e,h('span',{},m.name))}):[h('p',{class:'hint'},L('No inspectors yet. Add members from the Manager Panel.','مفيش مفتشين لسه. ضيف أعضاء من لوحة المدير.'))]),h('p',{class:'hint'},L('Nothing selected = not assigned.','من غير تحديد = غير موزّع.')),h('button',{type:'button',class:'btn p',onClick:()=>{close();onDone([...sel])}},L('Done','تم')))})}
function spNoteSheet(title,hint,onOk){spSheet(title,(body,close)=>{const ta=h('textarea',{rows:3,placeholder:hint,dir:'auto'});body.append(ta,h('div',{class:'row'},h('button',{type:'button',class:'btn p',onClick:()=>{close();onOk(ta.value.trim())}},L('Save','حفظ')),h('button',{type:'button',class:'btn',onClick:close},L('Cancel','إلغاء'))));setTimeout(()=>ta.focus(),50)})}
/* ---- add / edit one order ---- */
function spEdit(line){
 const isNew=!line,d=line?structuredClone(line):{id:'ship_'+uid(8),po:'',customer:'',model:'',color:'',garment:'jacket',qty:'',shipDate:'',stages:['final'],assignees:[],note:'',deleted:false,createdAt:Date.now(),createdBy:(S.me&&S.me.name)||'',done:null};
 spSheet(isNew?L('Add order','إضافة أوردر'):L('Edit order','تعديل الأوردر'),(body,close,foot)=>{
  const msg=h('p',{class:'libnote'}),inp=(k,type)=>{const e=h('input',{type:type||'text',dir:'auto',onInput:x=>d[k]=x.target.value});e.value=d[k]==null?'':d[k];return e},lab=(t,el)=>h('label',{class:'ua-row col'},h('span',{},t),el);
  const cu=inp('customer');cu.setAttribute('list','sp_cust');const dl=h('datalist',{id:'sp_cust'},customerList().map(c=>h('option',{value:c})));
  const gsel=h('select',{onChange:x=>d.garment=x.target.value},SHIP_G.map(g=>h('option',{value:g},spG(g))));gsel.value=d.garment;
  const stg=h('div',{class:'row wrap'},[['prefinal',L('Pre-Final','بري فاينل')],['final',L('Final','فاينل')]].map(([k,t])=>{const e=h('input',{type:'checkbox',onChange:x=>{d.stages=x.target.checked?[...new Set([...d.stages,k])]:d.stages.filter(z=>z!==k)}});e.checked=(d.stages||[]).includes(k);return h('label',{class:'sp-chk'},e,' '+t)}));
  const asg=h('button',{type:'button',class:'btn'},''),asgTxt=()=>{asg.textContent='👤 '+(d.assignees.length?d.assignees.map(spMemName).join('، '):L('Not assigned — tap to choose','غير موزّع — اضغط للتحديد'))};asgTxt();asg.onclick=()=>spPickInspectors(d.assignees,v=>{d.assignees=v;asgTxt()});
  const note=h('textarea',{rows:2,dir:'auto',onInput:x=>d.note=x.target.value});note.value=d.note||'';
  const save=h('button',{type:'button',class:'btn p',onClick:async()=>{
   d.po=String(d.po||'').trim();d.customer=String(d.customer||'').trim();d.model=String(d.model||'').trim();d.color=String(d.color||'').trim();
   if(!d.po){msg.textContent=L('The order number (PO) is required.','رقم الأوردر (PO) مطلوب.');msg.className='libnote warn';return}
   if(!(d.stages||[]).length){msg.textContent=L('Choose at least one inspection type.','اختار نوع فحص واحد على الأقل.');msg.className='libnote warn';return}
   if(spAll().some(x=>x.id!==d.id&&spKey(x)===spKey(d))){msg.textContent=L('An order with the same PO, customer and model already exists.','فيه أوردر بنفس الـPO والعميل والموديل.');msg.className='libnote warn';return}
   d.qty=d.qty===''?'':String(num(d.qty)||'');if(!isNew&&JSON.stringify(line.assignees||[])!==JSON.stringify(d.assignees)){d.assignedAt=Date.now();d.assignedBy=(S.me&&S.me.name)||''}if(isNew&&d.assignees.length){d.assignedAt=Date.now();d.assignedBy=(S.me&&S.me.name)||''}
   close();if(isNew){if(!spInRange(d,SP.range))SP.range='all';SP.insp='';SP.q='';await spCommit([d]);spToast(L('Order '+d.po+' added.','اتضاف الأوردر '+d.po+'.'))}else{Object.assign(line,d);await spCommit([line])}}},'💾 '+L('Save','حفظ'));
  const del=isNew?null:h('button',{type:'button',class:'btn d',onClick:()=>{close();spDelete([line])}},'🗑 '+L('Delete','مسح'));
  body.append(dl,lab(L('Order number (PO) *','رقم الأوردر (PO) *'),inp('po')),lab(L('Customer','العميل'),cu),lab(L('Model / style','الموديل'),inp('model')),lab(L('Item','الصنف'),gsel),lab(L('Color','اللون'),inp('color')),lab(L('Quantity (pcs)','الكمية (قطعة)'),inp('qty','number')),lab(L('Ship date','تاريخ الشحن'),inp('shipDate','date')),lab(L('Required inspections','الفحوصات المطلوبة'),stg),lab(L('Responsible inspectors','المفتشين المسؤولين'),asg),lab(L('Note','ملاحظة'),note));foot.append(msg,h('div',{class:'row wrap'},save,del))})}
/* ---- import: paste from Excel, or pull from a customer's item list ---- */
function spDate(s){s=String(s||'').trim();let m;if(!s)return'';if(m=s.match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/))return m[1]+'-'+m[2].padStart(2,'0')+'-'+m[3].padStart(2,'0');if(m=s.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{2,4})/)){const y=m[3].length===2?'20'+m[3]:m[3];return y+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0')}if(/^\d{5}$/.test(s)){const d=new Date(Date.UTC(1899,11,30)+(+s)*864e5);return d.toISOString().slice(0,10)}return''}
const spGarmentOf=s=>{const n=uaN(s||'');return /(طقم|suit|set)/.test(n)?'suit':/(بنطل|trouser|pant)/.test(n)?'trousers':/(فيست|صديري|vest)/.test(n)?'vest':/(شورت|short)/.test(n)?'shorts':/(جاكيت|جاكت|jacket|blazer)/.test(n)?'jacket':''};
const spStagesOf=s=>{const n=uaN(s||'');return /((pre|بري|قبل).*(final|فاينل|نهائي)|both|كلاهما|\+)/.test(n)?['prefinal','final']:/(pre|بري|قبل)/.test(n)?['prefinal']:['final']};
function spParse(text){
 const raw=String(text||''),sep=/\t/.test(raw)?/\t/:/;/.test(raw)?/;/:/,(?=(?:[^"]*"[^"]*")*[^"]*$)/,rows=raw.split(/\r?\n/).map(r=>r.trim()).filter(Boolean).map(r=>r.split(sep).map(x=>x.replace(/^"|"$/g,'').trim()));
 if(!rows.length)return[];
 const keyOf=c=>{const n=uaN(c);return /(^po|order|طلبي|اوردر)/.test(n)?'po':/(customer|client|buyer|عميل)/.test(n)?'customer':/(model|style|موديل|ستايل)/.test(n)?'model':/(qty|quantity|pcs|كميه|عدد)/.test(n)?'qty':/(ship|date|etd|تاريخ|شحن)/.test(n)?'date':/(type|stage|نوع|فحص)/.test(n)?'type':/(garment|item|product|قطعه|صنف)/.test(n)?'garment':/(colou?r|لون)/.test(n)?'color':''};
 const h0=rows[0].map(keyOf),hasHead=h0.filter(Boolean).length>=2,cols=hasHead?h0:['po','customer','model','qty','date','type'],data=hasHead?rows.slice(1):rows;
 return data.map(r=>{const o={};cols.forEach((k,i)=>{if(k&&o[k]==null)o[k]=r[i]});return{po:o.po||'',customer:o.customer||'',model:o.model||'',color:o.color||'',qty:String(num(String(o.qty||'').replace(/[,\s]/g,''))||''),shipDate:spDate(o.date),stages:spStagesOf(o.type),garment:spGarmentOf(o.garment)||spGarmentOf(o.model)||'jacket'}}).filter(x=>x.po)}
function spAddMany(items,defDate,defStages,allowDistinctRows){
 const rowKey=x=>allowDistinctRows?[spKey(x),norm(x.garment),norm(x.color),norm(x.groupNo),norm(x.serialFrom),norm(x.serialTo)].join('|'):spKey(x);const have=new Set(spAll().map(rowKey)),out=[];let skip=0;
 items.forEach(it=>{const l={id:'ship_'+uid(8),po:it.po,customer:it.customer||'',model:it.model||'',color:it.color||'',garment:it.garment||'',qty:it.qty||'',shipDate:it.shipDate||defDate||'',stages:it.stages&&it.stages.length?it.stages:(defStages||['final']),assignees:Array.isArray(it.assignees)?it.assignees.slice():[],assignedAt:Array.isArray(it.assignees)&&it.assignees.length?Date.now():null,assignedBy:Array.isArray(it.assignees)&&it.assignees.length?(S.me&&S.me.name)||'':'',note:it.note||'',groupNo:it.groupNo||'',serialFrom:it.serialFrom||'',serialTo:it.serialTo||'',sourceName:it.sourceName||'',sourceRow:it.sourceRow||null,deleted:false,createdAt:Date.now(),createdBy:(S.me&&S.me.name)||'',done:null};const k=rowKey(l);if(have.has(k)){skip++;return}have.add(k);out.push(l)});
 return{out,skip}}
function spImport(){
 spSheet(L('Import orders','استيراد أوردرات'),(body,close)=>{
  let tab='paste';const area=h('div'),tabs=h('div',{class:'libchips'});
  const dDate=h('input',{type:'date'}),dStage=h('select',{},[['final',L('Final','فاينل')],['prefinal',L('Pre-Final','بري فاينل')],['both',L('Pre-Final + Final','بري فاينل + فاينل')]].map(([v,t])=>h('option',{value:v},t)));
  const stg=()=>dStage.value==='both'?['prefinal','final']:[dStage.value];
  const done=async(r)=>{if(!r.out.length){alert(L('Nothing new to add'+(r.skip?' ('+r.skip+' already exist)':'')+'.','مفيش جديد يتضاف'+(r.skip?' ('+r.skip+' موجودين قبل كده)':'')+'.'));return}close();SP.range='all';SP.insp='';SP.q='';await spCommit(r.out);spToast(L('Added '+r.out.length+' order(s)'+(r.skip?' · skipped '+r.skip+' duplicate(s)':''),'اتضاف '+r.out.length+' أوردر'+(r.skip?' · اتجاهل '+r.skip+' مكرر':'')),L('Undo','تراجع'),()=>spDelete(r.out))};
  const drawPaste=()=>{const ta=h('textarea',{rows:6,dir:'auto',placeholder:L('Paste rows from Excel here.\nColumns: PO, Customer, Model, Qty, Ship date, Type (a header row is detected automatically).','الصق صفوف من الإكسل هنا.\nالأعمدة: PO، العميل، الموديل، الكمية، تاريخ الشحن، النوع (الصف الأول لو عناوين بيتعرف تلقائي).')}),prev=h('div',{class:'hint'});
   const go2=h('button',{type:'button',class:'btn p',onClick:()=>{const it=spParse(ta.value);if(!it.length){prev.textContent=L('No rows found.','مفيش صفوف.');return}done(spAddMany(it,dDate.value,stg()))}},'📥 '+L('Add','إضافة'));
   ta.oninput=()=>{const it=spParse(ta.value);prev.textContent=it.length?L(it.length+' order(s) found. First: '+it[0].po+' · '+(it[0].customer||'—')+' · '+(it[0].qty||'—')+' pcs · '+(it[0].shipDate||'no date'),'لقيت '+it.length+' أوردر. أول واحد: '+it[0].po+' · '+(it[0].customer||'—')+' · '+(it[0].qty||'—')+' قطعة · '+(it[0].shipDate||'بدون تاريخ')):''};
   area.replaceChildren(ta,prev,h('label',{class:'ua-row col'},h('span',{},L('Ship date for rows without one','تاريخ شحن للصفوف اللي من غير تاريخ')),dDate),h('label',{class:'ua-row col'},h('span',{},L('Inspection type for rows without one','نوع الفحص للصفوف اللي من غير نوع')),dStage),go2)};
  const drawItems=()=>{const cs=(S.custs||[]).filter(c=>!c.deleted&&ciRecs(c).length);if(!cs.length){area.replaceChildren(h('p',{class:'hint'},L('No customer has an item list yet.','مفيش عميل ليه قايمة أصناف لسه.')));return}
   const sel=h('select',{},cs.map(c=>h('option',{value:c.id},c.name+' ('+ciRecs(c).length+')'))),list=h('div',{class:'mslist'}),chosen=new Set();
   const draw=()=>{const c=cs.find(x=>x.id===sel.value),its=ciRecs(c);chosen.clear();list.replaceChildren(...its.map((it,i)=>{const e=h('input',{type:'checkbox',onChange:x=>{if(x.target.checked)chosen.add(i);else chosen.delete(i)}});return h('label',{class:'msrow'},e,h('span',{},[it.poCustomer||it.salesOrder||'—',it.model||it.style||'',it.color||'',it.orderQty?it.orderQty+' pcs':''].filter(Boolean).join(' · ')))}))};
   sel.onchange=draw;draw();
   const all=h('button',{type:'button',class:'btn s',onClick:()=>{list.querySelectorAll('input').forEach((e,i)=>{e.checked=true;chosen.add(i)})}},'☑ '+L('Select all','تحديد الكل'));
   const go2=h('button',{type:'button',class:'btn p',onClick:()=>{const c=cs.find(x=>x.id===sel.value),its=ciRecs(c),items=[...chosen].map(i=>{const it=its[i];return{po:String(it.poCustomer||it.salesOrder||it.style||it.model||'').trim(),customer:c.name,model:it.model||it.style||'',color:it.color||'',qty:String(num(it.orderQty)||''),garment:spGarmentOf(it.garmentType||it.item||'')||'jacket'}}).filter(x=>x.po);if(!items.length){alert(L('Select at least one item.','اختار صنف واحد على الأقل.'));return}done(spAddMany(items,dDate.value,stg()))}},'📥 '+L('Add selected','إضافة المحدد'));
   area.replaceChildren(h('label',{class:'ua-row col'},h('span',{},L('Customer','العميل')),sel),all,list,h('label',{class:'ua-row col'},h('span',{},L('Ship date for the selected','تاريخ الشحن للمحدد')),dDate),h('label',{class:'ua-row col'},h('span',{},L('Inspection type','نوع الفحص')),dStage),go2)};
  const drawSmart=()=>{
   area.replaceChildren();
   const info=h('p',{class:'hint'},L('Upload a customer shipping sheet as a photo or PDF. Uncle Aziz reads the rows; you review them and choose the responsible inspector for each item type before anything is saved. You can save a customer-specific layout after review. The sheet and saved layout descriptions are sent to Google Gemini for extraction; use only documents approved for that service. Gemini API key must be configured on this device.','ارفع كشف شحن العميل كصورة أو PDF. عم عزيز هيقرأ الصفوف؛ تراجعها وتحدد المفتش المسؤول عن كل نوع قبل الحفظ. تقدر تحفظ شكل كشف العميل للمرة القادمة بعد مراجعتك. صورة الكشف ووصف شكل العميل المحفوظ بيتبعتوا إلى Google Gemini للقراءة؛ استخدم الملفات المسموح بمشاركتها مع الخدمة فقط. لازم يكون مفتاح Gemini مضبوط على الجهاز ده.'));
   const file=h('input',{type:'file',accept:'image/*,application/pdf',capture:'environment'}),status=h('p',{class:'libnote'}),preview=h('div',{class:'stack'});
   const read=async()=>{
    const f=file.files&&file.files[0];if(!f)return;
    if(!uaGKey()){status.textContent=L('Photo/PDF extraction needs a Gemini API key saved on the manager device. The shared assistant service is for chat and does not upload shipment files.','قراءة الصور وPDF تحتاج مفتاح Gemini محفوظ على جهاز المدير. خدمة المساعد المشتركة للمحادثة فقط ولا ترفع ملفات الشحن.');status.className='libnote warn';return}
    if(f.size>15*1024*1024){status.textContent=L('File is larger than 15 MB. Please use a smaller image or PDF.','حجم الملف أكبر من 15 ميجابايت. استخدم صورة أو PDF أصغر.');status.className='libnote warn';return}
    status.textContent=L('Reading the document…','جاري قراءة الكشف…');status.className='libnote';
    try{
     const buf=await f.arrayBuffer();let bin='';const bytes=new Uint8Array(buf);for(let i=0;i<bytes.length;i+=0x8000)bin+=String.fromCharCode(...bytes.subarray(i,i+0x8000));const b64=btoa(bin);
     const knownLayouts=(S.shipLayouts||[]).map(x=>({customer:x.customer,layoutSummary:x.layoutSummary})).slice(0,40);
     const prompt=`Read this customer-specific garment shipment/order document carefully. Every customer may use a different layout; do not assume one universal template. Known customer layout profiles (guidance only; do not force them if this document differs): ${JSON.stringify(knownLayouts)}. Identify the customer and extract every distinct source row. Do not infer unreadable values. Return JSON only with shape {"customer":"", "layoutSummary":"short description of this customer sheet structure, columns, group and serial conventions; no order values","layoutMismatch":false,"rows":[{"groupNo":"", "po":"", "garment":"jacket|trousers|vest|shorts|suit|unknown", "model":"", "color":"", "qty":"", "shipDate":"YYYY-MM-DD or empty", "serialFrom":"", "serialTo":"", "note":"", "confidence":"high|medium|low", "uncertainFields":[]}], "warnings":[]}. Preserve one output row per source row; do not merge repeated PO rows, even if PO repeats with a different color, group, garment, or serial range. Map Arabic/English garment names to the enum. If a value is unclear, leave it empty and list the field in uncertainFields. Keep group and serial information when present. If a known profile does not match the uploaded sheet, set layoutMismatch=true and describe the difference in warnings; never apply old column positions to a changed layout.`;
     const ctl=new AbortController(),to=setTimeout(()=>ctl.abort(),45000);let raw='';
     try{uaGBump();const res=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+UA_GEMINI_MODEL+':generateContent',{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':uaGKey()},body:JSON.stringify({contents:[{role:'user',parts:[{text:prompt},{inlineData:{mimeType:f.type||'application/pdf',data:b64}}]}],generationConfig:{responseMimeType:'application/json',maxOutputTokens:8192}}),signal:ctl.signal});const js=await res.json().catch(()=>({}));if(!res.ok)throw new Error((js.error&&js.error.message)||('HTTP '+res.status));raw=((((js.candidates||[])[0]||{}).content||{}).parts||[]).map(x=>x.text||'').join('')}finally{clearTimeout(to)}
     const parsed=JSON.parse(raw.replace(/^```(?:json)?\s*/i,'').replace(/```\s*$/,''));const rows=Array.isArray(parsed.rows)?parsed.rows:[];if(!rows.length)throw new Error(L('No order rows were recognized.','لم يتم التعرف على صفوف أوردرات.'));
     const items=rows.map((r,i)=>({po:String(r.po||'').trim(),customer:String(r.customer||parsed.customer||'').trim(),model:String(r.model||'').trim(),color:String(r.color||'').trim(),qty:String(r.qty||'').replace(/[,\s]/g,''),shipDate:spDate(r.shipDate),garment:spGarmentOf(r.garment)||((r.garment==='suit')?'suit':''),groupNo:String(r.groupNo||''),serialFrom:String(r.serialFrom||''),serialTo:String(r.serialTo||''),note:(r.uncertainFields||[]).length?'راجع: '+r.uncertainFields.join(', '):'',sourceName:f.name,sourceRow:i+1,confidence:r.confidence||'medium'}));
     const layoutCustomer=String(parsed.customer||(items.find(x=>x.customer)||{}).customer||'').trim(),layoutId=layoutCustomer?spLayoutId(layoutCustomer):'',oldLayout=layoutId?await DB.get('kv',layoutId):null,saveLayout=h('input',{type:'checkbox'});
     const invalid=items.filter(x=>!x.po||!x.garment||!x.qty);if(invalid.length){status.textContent=L('Some rows have missing PO, item type or quantity. They are shown for review; nothing has been saved.','بعض الصفوف ناقصها PO أو نوع القطعة أو الكمية. هتظهر للمراجعة ولم يتم حفظ أي شيء.');status.className='libnote warn'}else{status.textContent=L('Read '+items.length+' rows. Review the list and assignments below. Nothing has been saved yet.','تمت قراءة '+items.length+' صف. راجع القائمة والتوزيع بالأسفل. لم يتم حفظ أي شيء حتى الآن.');status.className='libnote'}
     const types=[...new Set(items.map(x=>x.garment).filter(Boolean))],assign={};types.forEach(t=>assign[t]='');
     const selectors=types.map(t=>{const sel=h('select',{},h('option',{value:''},L('Choose inspector for ','اختار مفتش لـ ')+spG(t)),...spInspectors().map(m=>h('option',{value:m.id},m.name)));sel.onchange=()=>assign[t]=sel.value;return h('label',{class:'ua-row col'},h('span',{},spG(t)),sel)});
     const table=h('div',{class:'stack'});items.forEach((x,i)=>table.append(h('div',{class:'sp-mini'},h('b',{},(x.po||'⚠ PO?')+' · '+(x.customer||parsed.customer||'—')),h('small',{},[x.groupNo?'Group '+x.groupNo:'',spG(x.garment)||'⚠ نوع غير معروف',x.model,x.color,x.qty?x.qty+' pcs':'⚠ كمية ناقصة',x.serialFrom||x.serialTo?'Serial '+x.serialFrom+'–'+x.serialTo:'',x.confidence].filter(Boolean).join(' · ')),x.note?h('small',{class:'warn'},x.note):null)));
     const layoutNote=parsed.layoutMismatch&&oldLayout?h('p',{class:'warn'},L('This sheet appears different from the saved customer layout. Review every column and row before saving; the old layout will not be forced.','الكشف ده شكله مختلف عن شكل العميل المحفوظ. راجع كل عمود وصف قبل الحفظ؛ مش هنفرض الشكل القديم.')):null;
     const confirm=h('button',{type:'button',class:'btn p',onClick:async()=>{const bad=items.filter(x=>!x.po||!x.garment||!x.qty||!assign[x.garment]);if(bad.length){status.textContent=L('Complete the missing PO/type/quantity and inspector assignments before saving.','استكمل PO والنوع والكمية وتعيين المفتش قبل الحفظ.');status.className='libnote warn';return}const enriched=items.map(x=>({...x,assignees:[assign[x.garment]]}));const result=spAddMany(enriched,dDate.value,stg(),true);if(!result.out.length){status.textContent=L('All extracted orders already exist. Nothing added.','كل الأوردرات المستخرجة موجودة بالفعل. لم تتم إضافة شيء.');return}close();SP.range='all';await spCommit(result.out);if(saveLayout.checked&&layoutCustomer&&String(parsed.layoutSummary||'').trim()){const profile={id:layoutId,customer:layoutCustomer,layoutSummary:String(parsed.layoutSummary).trim().slice(0,1200),updatedAt:Date.now(),updatedBy:(S.me&&S.me.name)||''};await DB.put('kv',profile);S.shipLayouts=(S.shipLayouts||[]).filter(x=>x.id!==layoutId).concat(profile);try{await audit('ship_layout_profile_saved',layoutId,{customer:layoutCustomer,mismatch:!!parsed.layoutMismatch})}catch(e){}}try{await audit('ship_smart_imported','ship',{file:f.name,rows:result.out.length,duplicates:result.skip,customer:parsed.customer||''})}catch(e){}spToast(L('Imported '+result.out.length+' reviewed order(s).','تم استيراد '+result.out.length+' أوردر بعد المراجعة.'))}},L('Review complete — save and assign','تمت المراجعة — احفظ ووزّع'));
     preview.replaceChildren(h('h3',{},L('Extracted orders','الأوردرات المستخرجة')),h('p',{class:'hint'},L('Customer: ','العميل: ')+(layoutCustomer||'—')+' · '+items.length+' rows'),...selectors,layoutNote,layoutCustomer&&parsed.layoutSummary?h('label',{class:'ua-row'},saveLayout,h('span',{},oldLayout?L('Update the saved layout for this customer after my review','حدّث شكل كشف العميل المحفوظ بعد مراجعتي'):L('Remember this customer layout for next shipments','احفظ شكل كشف العميل لاستخدامه في الشحنات القادمة'))):null,table,confirm,...(parsed.warnings||[]).map(w=>h('p',{class:'hint'},'⚠ '+w)));
    }catch(e){status.textContent=L('Could not safely read this file: ','تعذر قراءة الملف بأمان: ')+(e.message||String(e));status.className='libnote warn'}
   };
   const go=h('button',{type:'button',class:'btn p',onClick:read},'🔎 '+L('Read with Uncle Aziz','اقرأ بواسطة عم عزيز'));
   area.append(info,h('label',{class:'ua-row col'},h('span',{},L('Shipment sheet photo / PDF','صورة كشف الشحن / PDF')),file),go,status,preview);
  };
  const drawTabs=()=>{tabs.replaceChildren(...[['paste','📋 '+L('Paste from Excel','لصق من الإكسل')],['items','🧾 '+L('Customer item lists','قوائم أصناف العملاء')],['smart','✨ '+L('Smart photo / PDF import','استيراد ذكي صورة / PDF')]].map(([k,t])=>h('button',{type:'button',class:'libchip'+(tab===k?' on':''),onClick:()=>{tab=k;drawTabs();(k==='paste'?drawPaste:k==='items'?drawItems:drawSmart)()}},t)))};
  drawTabs();drawPaste();body.append(tabs,area)})}
/* ---- auto-distribute: balance by quantity, nearest ship date first ---- */
async function spAuto(rows){
 const ins=spInspectors();if(!ins.length){alert(L('No inspectors to distribute to.','مفيش مفتشين للتوزيع عليهم.'));return}
 const load={};ins.forEach(m=>load[m.id]=0);spAll().forEach(l=>{if(spIsDone(spState(l)))return;const a=l.assignees||[];a.forEach(id=>{if(id in load)load[id]+=spQty(l)/(a.length||1)})});
 const un=rows.filter(l=>!(l.assignees||[]).length&&!spIsDone(spState(l))).sort((a,b)=>(a.shipDate||'9999').localeCompare(b.shipDate||'9999')||spQty(b)-spQty(a));
 if(!un.length){spToast(L('Nothing to distribute: every order here already has an inspector.','مفيش حاجة تتوزّع: كل الأوردرات هنا ليها مفتش.'));return}
 const snap=un.map(l=>l.id),now=Date.now();un.forEach(l=>{const m=ins.slice().sort((a,b)=>load[a.id]-load[b.id])[0];l.assignees=[m.id];l.assignedAt=now;l.assignedBy=(S.me&&S.me.name)||'';load[m.id]+=spQty(l)});
 await spCommit(un);try{await audit('ship_auto_distributed','ship',{n:un.length})}catch(e){}
 spToast(L('Distributed '+un.length+' order(s)','اتوزّع '+un.length+' أوردر'),L('Undo','تراجع'),async()=>{const back=spAll().filter(l=>snap.includes(l.id));back.forEach(l=>{l.assignees=[]});await spCommit(back)})}
/* ---- cards ---- */
const spChip=(t,cls)=>h('span',{class:'sp-chip '+(cls||'n')},t);
function spCard(l,o){
 o=o||{};const st=spState(l),days=spDays(l),mgr=isMgr(),mine=spMine(l),can=mgr||mine,over=spOverdue(l,st),soon=spSoon(l,st),un=!(l.assignees||[]).length;
 const dateTxt=l.shipDate?(spLtr(l.shipDate)+' · '+(days<0?L(Math.abs(days)+' day(s) late','متأخر '+Math.abs(days)+' يوم'):days===0?L('today','النهاردة'):L(days+' day(s) left','فاضل '+days+' يوم'))):L('No ship date','بدون تاريخ شحن');
 const isNewForMe=!mgr&&mine&&l.assignedAt&&l.assignedAt>(+LS.get('sp_seen_'+(S.me&&S.me.id))||0);
 const chk=o.sel?h('input',{type:'checkbox',class:'sp-sel',onChange:e=>{if(e.target.checked)SP.sel.add(l.id);else SP.sel.delete(l.id);spUpdBar()}}):null;if(chk)chk.checked=SP.sel.has(l.id);
 const lines=[h('div',{class:'sp-top'},chk,h('b',{class:'sp-po'},l.po+(l.customer?' · '+l.customer:'')),isNewForMe?spChip(L('New','جديد'),'w'):null,spChip(spStLbl(st.k),spStCls(st.k))),
  h('div',{class:'sp-sub'},[l.model,spG(l.garment),l.color,spQty(l)?spQty(l)+' '+L('pcs','قطعة'):''].filter(Boolean).join(' · ')),
  h('div',{class:'sp-row'},spChip('📅 '+dateTxt,over?'bad':soon?'w':'n'),...st.stages.map(x=>spChip(spStageLbl(x.s)+' '+spStageSym(x.r),x.r==='pass'?'ok':x.r==='fail'?'bad':x.r==='progress'?'w':'n')))];
 const who=h('div',{class:'sp-row'},un?spChip(L('Not assigned','غير موزّع'),soon||over?'bad':'w'):(l.assignees||[]).map(id=>spChip('👤 '+spMemName(id),'n')),mgr?h('button',{type:'button',class:'btn s',onClick:()=>spPickInspectors(l.assignees,v=>spAssign([l],v))},'👤 '+L(un?'Assign':'Change','تعيين')):null);
 lines.push(who);
 if(l.done&&l.done.state)lines.push(h('div',{class:'sp-note'},(l.done.state==='done'?'✔ ':'⚠ ')+(l.done.by||'')+' · '+new Date(l.done.at).toLocaleDateString()+(l.done.note?' — '+l.done.note:'')));
 if(st.mism)lines.push(h('div',{class:'sp-note warn'},L('Marked completed but there is no approved inspection for every required type of this PO.','متعلّم إنه اكتمل لكن مفيش فحص معتمد لكل الأنواع المطلوبة على الـPO ده.')));
 if(l.note)lines.push(h('div',{class:'sp-note'},'📝 '+l.note));
 const acts=[];
 if(can){if(!spIsDone(st)||st.k==='done_auto'&&false)acts.push(h('button',{type:'button',class:'btn s ok',onClick:()=>spMark(l,'done','')},'✔ '+L('Completed','اكتمل')));
  if(st.k!=='notdone'&&!spIsDone(st))acts.push(h('button',{type:'button',class:'btn s',onClick:()=>spNoteSheet(L('Why is it not completed?','ليه ما اكتملش؟'),L('Reason (e.g. waiting for fabric)','السبب (مثلاً مستني الخامة)'),n=>spMark(l,'notdone',n))},'⚠ '+L('Not completed','ما اكتمل')));
  if(l.done&&l.done.state)acts.push(h('button',{type:'button',class:'btn s',onClick:()=>spMark(l,null)},'↩ '+L('Reopen','رجّعه')));
  if(!spIsDone(st)||st.mism)acts.push(h('button',{type:'button',class:'btn s p',onClick:()=>{const need=st.stages.find(x=>x.r!=='pass');SP_PICK={line:l,stage:need?need.s:st.stages[0].s};go('#/new')}},'🧾 '+L('Start inspection','ابدأ فحص')))}
 if(mgr){acts.push(h('button',{type:'button',class:'btn s','aria-label':L('Edit','تعديل'),onClick:()=>spEdit(l)},'✏️'),h('button',{type:'button',class:'btn s d','aria-label':L('Delete','مسح'),onClick:()=>spDelete([l])},'🗑'))}
 if(acts.length)lines.push(h('div',{class:'sp-acts'},...acts));
 return h('div',{class:'card sp-card sp-'+spStCls(st.k)+(over?' over':'')},...lines)}
function spUpdBar(){const b=document.querySelector('.sp-bar .sp-cnt');if(b)b.textContent=L(SP.sel.size+' selected',SP.sel.size+' محدد')}
/* ---- screens ---- */
const spWd=['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];
const spSearchOK=(l,q)=>!q||norm([l.po,l.customer,l.model,l.color].join(' ')).includes(norm(q));
const spByDate=(a,b)=>(a.shipDate||'9999').localeCompare(b.shipDate||'9999')||String(a.po).localeCompare(String(b.po));
function spTile(label,val,cls){return h('div',{class:'sp-tile '+(cls||'')},h('small',{},label),h('b',{},String(val)))}
function spTiles(rows){const s=rows.map(l=>[l,spState(l)]),un=s.filter(([l,x])=>!(l.assignees||[]).length&&!spIsDone(x)).length,risk=s.filter(([l,x])=>(spSoon(l,x)||spOverdue(l,x))&&(!(l.assignees||[]).length||x.k==='new')).length,late=s.filter(([l,x])=>spOverdue(l,x)).length,nd=s.filter(([l,x])=>x.k==='notdone').length,dn=s.filter(([l,x])=>spIsDone(x)).length;
 return h('div',{class:'sp-tiles'},spTile(L('Not assigned','غير موزّع'),un,un?'w':'ok'),spTile(L('Near / late, not started','قريب أو متأخر ولسه'),risk,risk?'bad':'ok'),spTile(L('Late','متأخر'),late,late?'bad':'ok'),spTile(L('Not completed','ما اكتمل'),nd,nd?'bad':'ok'),spTile(L('Completed','اكتمل'),dn,'ok'))}
function spMini(l){const st=spState(l),days=spDays(l);return h('div',{class:'sp-mini',onClick:()=>{if(isMgr())spEdit(l)}},h('div',{class:'sp-minit'},h('b',{},l.po+(l.customer?' · '+l.customer:'')),h('small',{},[l.model,spG(l.garment),spQty(l)?spQty(l)+' '+L('pcs','قطعة'):''].filter(Boolean).join(' · '))),h('div',{class:'sp-minir'},spChip(l.shipDate?(days<0?'⚠ ':'')+spLtr(l.shipDate.slice(5)):'—',spOverdue(l,st)?'bad':spSoon(l,st)?'w':'n'),spChip(spStLbl(st.k),spStCls(st.k))))}
function spMgrView(){
 const rows=spAll().filter(l=>{const st=spState(l);return spInRange(l,SP.range,st)&&(!SP.insp||(SP.insp==='__none'?!(l.assignees||[]).length:(l.assignees||[]).includes(SP.insp)))&&spSearchOK(l,SP.q)}).sort(spByDate);
 const content=h('div',{class:'stack'}),bar=h('div',{class:'sp-bar',hidden:!SP.selMode});
 const chip=(k,t,cur,set)=>h('button',{type:'button',class:'libchip'+(cur===k?' on':''),onClick:()=>{set(k);render()}},t);
 const head=h('div',{class:'sp-head'},h('h2',{},'🚚 '+L('Shipping plan','خطة الشحن')),h('div',{class:'row wrap'},h('button',{type:'button',class:'btn p',onClick:()=>spEdit(null)},'＋ '+L('Order','أوردر')),h('button',{type:'button',class:'btn',onClick:spImport},'📥 '+L('Import','استيراد')),h('button',{type:'button',class:'btn'+(SP.selMode?' p':''),onClick:()=>{SP.selMode=!SP.selMode;SP.sel.clear();render()}},'☑ '+L('Select','تحديد'))));
 const ranges=h('div',{class:'libchips'},[['week',L('This week','الأسبوع ده')],['next',L('Next week','الأسبوع الجاي')],['all',L('All','الكل')],['late',L('Late','متأخر')]].map(([k,t])=>chip(k,t,SP.range,v=>SP.range=v)));
 const insSel=h('select',{onChange:e=>{SP.insp=e.target.value;render()}},h('option',{value:''},L('All inspectors','كل المفتشين')),h('option',{value:'__none'},L('Not assigned','غير موزّع')),...spInspectors().map(m=>h('option',{value:m.id},m.name)));insSel.value=SP.insp;
 const q=h('input',{type:'search',placeholder:L('Search PO / customer / model…','بحث بالـPO أو العميل أو الموديل…'),dir:'auto',onInput:e=>{SP.q=e.target.value;clearTimeout(q._t);q._t=setTimeout(()=>{render()},350)}});q.value=SP.q;
 const tabs=h('div',{class:'libchips'},chip('orders','📦 '+L('Orders','الأوردرات'),SP.tab,v=>SP.tab=v),chip('team','👥 '+L('Inspectors','المفتشين'),SP.tab,v=>SP.tab=v));
 const acts=h('div',{class:'row wrap'},h('button',{type:'button',class:'btn',onClick:()=>spAuto(rows)},'⚡ '+L('Auto-distribute','توزيع تلقائي')),insSel);
 if(SP.tab==='orders'){
  if(!rows.length)content.append(h('div',{class:'card empty'},h('h2',{},L('No orders here','مفيش أوردرات هنا')),h('p',{class:'hint'},L('Add an order, paste from Excel, or change the filter.','ضيف أوردر أو الصق من الإكسل أو غيّر الفلتر.'))));
  let last='#';rows.forEach(l=>{const g=l.shipDate||'';if(g!==last){last=g;const d=g?new Date(g+'T00:00:00'):null;content.append(h('h3',{class:'sp-day'},g?spWd[d.getDay()]+' · '+spLtr(g):L('No ship date','بدون تاريخ شحن')))}content.append(spCard(l,{sel:SP.selMode}))})}
 else{content.append(spLinkCard());
  const capI=h('input',{type:'number',min:100,step:100,onChange:async e=>{S.settings.shipCap=Math.max(100,+e.target.value||5000);await DB.put('kv',S.settings);try{cloudAuto(true)}catch(x){}render()}});capI.value=spCap();
  const fc=h('div',{class:'libchips'},[['pending',L('Still pending','لسه عليهم')],['notdone',L('Not completed','ما اكتمل')],['done',L('Completed','اكتمل')],['all',L('All','الكل')]].map(([k,t])=>chip(k,t,SP.teamF,v=>SP.teamF=v)));
  const flt=l=>{const x=spState(l);return SP.teamF==='all'||(SP.teamF==='pending'&&!spIsDone(x))||(SP.teamF==='notdone'&&x.k==='notdone')||(SP.teamF==='done'&&spIsDone(x))};
  const groups=spInspectors().map(m=>({m,all:rows.filter(l=>(l.assignees||[]).includes(m.id))})),unas=rows.filter(l=>!(l.assignees||[]).length);
  const pendNames=groups.filter(g=>g.all.some(l=>!spIsDone(spState(l)))),finished=groups.filter(g=>g.all.length&&g.all.every(l=>spIsDone(spState(l))));
  content.append(h('div',{class:'card'},h('div',{class:'row wrap'},h('b',{},L('Who still has inspections','مين لسه عليه فحوصات')+':'),...(pendNames.length?pendNames.map(g=>spChip(g.m.name+' ('+g.all.filter(l=>!spIsDone(spState(l))).length+')','w')):[spChip(L('Nobody','محدش'),'ok')])),finished.length?h('div',{class:'row wrap',style:'margin-top:6px'},h('b',{},L('Finished everything','خلّصوا كل أوردراتهم')+':'),...finished.map(g=>spChip('✔ '+g.m.name,'ok'))):null,h('label',{class:'ua-row',style:'margin-top:6px'},h('span',{},L('Inspector capacity (pcs)','طاقة المفتش (قطعة)')),capI)),fc);
  const cardFor=(title,lines,m)=>{const sts=lines.map(l=>spState(l)),dn=sts.filter(spIsDone).length,nd=sts.filter(x=>x.k==='notdone').length,pr=sts.filter(x=>x.k==='progress').length,nw=sts.filter(x=>x.k==='new').length,ld=lines.filter(l=>!spIsDone(spState(l))).reduce((a,l)=>a+spQty(l)/((l.assignees||[]).length||1),0),pct=Math.min(100,Math.round(ld/spCap()*100)),col=ld>spCap()?'#E24B4A':ld>spCap()*.8?'#EF9F27':'#1D9E75';
   const shown=lines.filter(flt).sort(spByDate);
   return h('div',{class:'card sp-team'},h('div',{class:'sp-top'},h('b',{class:'sp-po'},title),spChip(lines.length+' '+L('orders','أوردر'),'n')),
    h('div',{class:'sp-row'},spChip(L('Completed','اكتمل')+' '+dn,'ok'),spChip(L('Not completed','ما اكتمل')+' '+nd,nd?'bad':'n'),spChip(L('In progress','جاري')+' '+pr,pr?'w':'n'),spChip(L('Not started','لسه ما بدأ')+' '+nw,'n')),
    m?h('div',{},h('div',{class:'sp-barbg'},h('div',{class:'sp-barfg',style:'width:'+pct+'%;background:'+col})),h('small',{class:'hint'},Math.round(ld)+' / '+spCap()+' '+L('pcs still to inspect','قطعة لسه تتفحص'))):null,
    ...(shown.length?shown.map(spMini):[h('p',{class:'hint'},L('Nothing in this filter.','مفيش حاجة في الفلتر ده.'))]))};
  groups.forEach(g=>content.append(cardFor('👤 '+g.m.name,g.all,g.m)));
  if(unas.length)content.append(cardFor('⚠ '+L('Not assigned','غير موزّع'),unas,null))}
 const selAssign=h('button',{type:'button',class:'btn s',onClick:()=>{const ls=spAll().filter(l=>SP.sel.has(l.id));if(!ls.length)return;spPickInspectors([],async v=>{SP.sel.clear();await spAssign(ls,v)},L('Assign the selected to…','تعيين المحدد لـ…'))}},'👤 '+L('Assign','تعيين')),
  selDel=h('button',{type:'button',class:'btn s d',onClick:()=>{const ls=spAll().filter(l=>SP.sel.has(l.id));if(ls.length)spDelete(ls)}},'🗑 '+L('Delete','مسح')),
  selAll=h('button',{type:'button',class:'btn s',onClick:()=>{rows.forEach(l=>SP.sel.add(l.id));render()}},'☑ '+L('All','الكل')),
  selOff=h('button',{type:'button',class:'btn s',onClick:()=>{SP.selMode=false;SP.sel.clear();render()}},'✕');
 bar.append(h('span',{class:'sp-cnt'},L(SP.sel.size+' selected',SP.sel.size+' محدد')),selAssign,selDel,selAll,selOff);
 return h('div',{class:'stack sp-wrap'},head,ranges,spTiles(rows),tabs,acts,q,content,bar)}
function spInspView(){
 const mine=spVisible().sort(spByDate),sts=mine.map(spState),pend=mine.filter((l,i)=>!spIsDone(sts[i])),seen=+LS.get('sp_seen_'+(S.me&&S.me.id))||0;
 const f=SP.inspRange==='all'||SP.inspRange==='pending'||SP.inspRange==='done'?SP.inspRange:'pending';
 const shown=mine.filter((l,i)=>f==='all'||(f==='pending'&&!spIsDone(sts[i]))||(f==='done'&&spIsDone(sts[i])));
 const chip=(k,t)=>h('button',{type:'button',class:'libchip'+(f===k?' on':''),onClick:()=>{SP.inspRange=k;render()}},t);
 const root=h('div',{class:'stack sp-wrap'},h('h2',{},'🚚 '+L('My shipping tasks','مسؤولياتي — خطة الشحن')),
  h('div',{class:'sp-tiles'},spTile(L('Still on me','لسه عليّا'),pend.length,pend.length?'w':'ok'),spTile(L('In progress','جاري'),sts.filter(x=>x.k==='progress').length,''),spTile(L('Not completed','ما اكتمل'),sts.filter(x=>x.k==='notdone').length,sts.some(x=>x.k==='notdone')?'bad':'ok'),spTile(L('Completed','اكتمل'),sts.filter(spIsDone).length,'ok')),
  h('div',{class:'libchips'},chip('pending',L('Still on me','لسه عليّا')),chip('all',L('All','الكل')),chip('done',L('Completed','اكتمل'))),
  ...(shown.length?shown.map(l=>spCard(l)):[h('div',{class:'card empty'},h('h2',{},mine.length?L('Nothing here','مفيش حاجة هنا'):L('No orders assigned to you','مفيش أوردرات متحدد عليك')),h('p',{class:'hint'},mine.length?L('Change the filter above.','غيّر الفلتر فوق.'):L('When the manager assigns you an order it appears here.','لما المدير يحدد عليك أوردر هيظهر هنا.')))]));
 if(S.me)LS.set('sp_seen_'+S.me.id,String(Date.now()));document.querySelectorAll('.sp-toast').forEach(x=>x.remove());return root}
function vShip(){if(isMgr())spBackfill();return isMgr()?spMgrView():spInspView()}
/* new assignment alert for the inspector (only while the app is open) */
let SP_T=null;const SP_ALERTED=new Set();
function spStart(){if(SP_T||!S.me||isMgr())return;const chk=()=>{try{if(!S.me)return;const seen=+LS.get('sp_seen_'+S.me.id)||0,n=spVisible().filter(l=>l.assignedAt&&l.assignedAt>seen&&!SP_ALERTED.has(l.id+':'+l.assignedAt));if(!n.length||location.hash.startsWith('#/ship'))return;n.forEach(l=>SP_ALERTED.add(l.id+':'+l.assignedAt));const t=L('You have '+n.length+' new shipping order(s)','عليك '+n.length+' أوردر شحن جديد');spToast('🚚 '+t,L('Open','افتح'),()=>go('#/ship'),12000);try{if('Notification' in window&&Notification.permission==='granted')new Notification(t)}catch(e){}}catch(e){}};SP_T=setInterval(chk,60000);setTimeout(chk,3000)}
/* inspection form: pick an order from the plan, or start from the task card */
function spApplyPick(o){if(SP_PICK){const l=SP_PICK.line;o.orderNo=l.po;o.customer=l.customer||'';o.model=l.model||'';o.color=l.color||'';o.orderQty=l.qty||'';o.garmentType=l.garment||'jacket';o.inspType=SP_PICK.stage;o.shipId=l.id;SP_PICK=null}return o}
function spPickSheet(){
 const lines=spVisible().filter(l=>!spIsDone(spState(l))).sort(spByDate);
 spSheet(L('Pick from the shipping plan','اختر من خطة الشحن'),(body,close)=>{body.append(...(lines.length?lines.map(l=>{const st=spState(l),btns=st.stages.filter(x=>x.r!=='pass').map(x=>h('button',{type:'button',class:'btn s p',onClick:()=>{if(D.orderNo&&norm(D.orderNo)!==norm(l.po)&&!confirm(L('Replace the order data typed so far?','استبدال بيانات الأوردر المكتوبة؟')))return;close();D.orderNo=l.po;D.customer=l.customer||D.customer;D.model=l.model||D.model;D.color=l.color||D.color;D.orderQty=l.qty||D.orderQty;D.garmentType=l.garment||D.garmentType;D.inspType=x.s;D.shipId=l.id;dirty=true;okMsg='';render()}},spStageLbl(x.s)));return h('div',{class:'sp-mini'},h('div',{class:'sp-minit'},h('b',{},l.po+(l.customer?' · '+l.customer:'')),h('small',{},[l.model,spG(l.garment),l.color||'',l.groupNo?'Group '+l.groupNo:'',l.serialFrom||l.serialTo?'Serial '+l.serialFrom+'–'+l.serialTo:'',spQty(l)?spQty(l)+' '+L('pcs','قطعة'):'',l.shipDate?spLtr(l.shipDate):''].filter(Boolean).join(' · '))),h('div',{class:'sp-minir'},...btns))}):[h('p',{class:'hint'},L('No open orders in your plan.','مفيش أوردرات مفتوحة في خطتك.'))]))})}
/* Uncle Aziz: read-only answers about the plan */
function uaShip(n,f){
 const all=spVisible();if(!all.length)return uaReply(isMgr()?'مفيش أوردرات في خطة الشحن لسه.':'مفيش أوردرات متحدد عليك.');
 const rk=/(الجاي|القادم|اللي جاي)/.test(n)?'next':/(الاسبوع|اسبوع)/.test(n)?'week':/(كل |الكل|كله)/.test(n)?'all':'week',rl=({next:'الأسبوع الجاي',week:'الأسبوع ده',all:'الكل'})[rk];
 const mem=f.ins?S.members.find(m=>norm(m.name)===norm(f.ins)):null;
 let rows=all.filter(l=>spInRange(l,rk,spState(l))).filter(l=>!mem||(l.assignees||[]).includes(mem.id)).sort(spByDate);
 const nm=l=>(l.assignees||[]).map(spMemName).join('، ')||'غير موزّع',stT=l=>({new:'لسه ما بدأ',progress:'جاري',done:'اكتمل',done_auto:'اكتمل',notdone:'ما اكتمل'})[spState(l).k],ln=l=>'• '+l.po+(l.customer?' — '+l.customer:'')+(l.model?' — '+l.model:'')+(spQty(l)?' — '+spQty(l)+' قطعة':'')+' — شحن '+(l.shipDate?spLtr(l.shipDate):'بدون تاريخ')+' — '+stT(l)+' — '+nm(l);
 const list=(t,a,e)=>a.length?t+' ('+a.length+'):\n'+a.slice(0,10).map(ln).join('\n')+(a.length>10?'\n… وغيرهم '+(a.length-10):''):(e||'مفيش أوردرات')+' ('+rl+').';
 if(/(متاخر|متاخره|اتاخر|فات ميعاد)/.test(n))return uaReply(list('الأوردرات المتأخرة',all.filter(l=>spOverdue(l)&&(!mem||(l.assignees||[]).includes(mem.id))).sort(spByDate),'مفيش أوردرات متأخرة'));
 if(/(من غير مفتش|مش موزع|ما اتوزعش|متوزعش|غير موزع|مفيش مفتش)/.test(n))return uaReply(list('الأوردرات من غير مفتش',rows.filter(l=>!(l.assignees||[]).length&&!spIsDone(spState(l))),'كل الأوردرات ليها مفتش'));
 if(/(ما اكتمل|مااكتمل|مش مكتمل|مخلصش|ماخلصش)/.test(n))return uaReply(list('الأوردرات اللي ما اكتملتش',rows.filter(l=>spState(l).k==='notdone'),'مفيش أوردرات ما اكتملتش'));
 if(/(اكتمل|خلص|خلصت|خلصه|منتهي)/.test(n))return uaReply(list('الأوردرات المكتملة',rows.filter(l=>spIsDone(spState(l))),'مفيش أوردرات مكتملة'));
 if(!mem&&/(مين|عليه|عليهم|مسؤول|توزيع)/.test(n)){const g=spInspectors().map(m=>{const ls=rows.filter(l=>(l.assignees||[]).includes(m.id)),p=ls.filter(l=>!spIsDone(spState(l)));return{m,t:ls.length,p:p.length,q:p.reduce((a,l)=>a+spQty(l),0)}}).filter(x=>x.t);const un=rows.filter(l=>!(l.assignees||[]).length&&!spIsDone(spState(l))).length;return uaReply('المسؤوليات ('+rl+'):\n'+(g.length?g.map(x=>'• '+x.m.name+' — '+x.t+' أوردر (لسه عليه '+x.p+' — '+x.q+' قطعة)').join('\n'):'مفيش أوردرات متوزعة')+(un?'\n• من غير مفتش: '+un:''))}
 if(mem)return uaReply(rows.length?list('أوردرات '+mem.name,rows):'مفيش أوردرات على '+mem.name+' ('+rl+').');
 const sts=rows.map(spState);return uaReply('خطة الشحن ('+rl+'): '+rows.length+' أوردر\n• اكتمل: '+sts.filter(spIsDone).length+'\n• ما اكتمل: '+sts.filter(x=>x.k==='notdone').length+'\n• جاري: '+sts.filter(x=>x.k==='progress').length+'\n• لسه ما بدأ: '+sts.filter(x=>x.k==='new').length+'\n• من غير مفتش: '+rows.filter(l=>!(l.assignees||[]).length&&!spIsDone(spState(l))).length+'\n• متأخر: '+rows.filter(l=>spOverdue(l)).length)}
/* ---------- quality trend charts (monthly report): garments + departments ---------- */
const TR_PAL=['#7F77DD','#1D9E75','#D85A30','#378ADD','#D4537E','#BA7517','#639922','#0F766E','#9333EA'];
const trAvg=a=>{const v=a.filter(x=>x!=null);return v.length?v.reduce((p,c)=>p+c,0)/v.length:null};
const trDelta=a=>{const v=a.filter(x=>x!=null);if(v.length<2)return null;const t=Math.max(1,Math.floor(v.length/3));return trAvg(v.slice(-t))-trAvg(v.slice(0,t))};
const trPct=(rs,f)=>{const s=rs.reduce((a,r)=>a+r.smp,0);return s?rs.reduce((a,r)=>a+f(r),0)/s*100:null};
function trWeek(ds){const d=new Date(ds+'T00:00:00'),t=new Date(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())),n=t.getUTCDay()||7;t.setUTCDate(t.getUTCDate()+4-n);const y=new Date(Date.UTC(t.getUTCFullYear(),0,1));return t.getUTCFullYear()+'-W'+String(Math.ceil(((t-y)/864e5+1)/7)).padStart(2,'0')}
/* one record per (inspection, garment): good = sample - affected pieces; acc = pieces with minor defects only; sec = pieces with critical/major defects */
function trRecords(month,F,fr,to,per){
 const [yy,mm]=month.split('-').map(Number),me=month+'-'+String(new Date(yy,mm,0).getDate()).padStart(2,'0');
 let a=fr||month+'-01',b=to||me;
 if(per==='month'){const s=new Date(yy,mm-6,1);a=fr||(s.getFullYear()+'-'+String(s.getMonth()+1).padStart(2,'0')+'-01')}
 const rows=S.ins.filter(i=>(!isLineLike(i)||(Array.isArray(F.ty)&&F.ty.includes(archTypeKey(i))))&&['approved','rejected'].includes(i.status)&&(isMgr()||mine(i))&&String(i.date||'').slice(0,10)>=a&&String(i.date||'').slice(0,10)<=b&&msInC(F.customer,i.customer)&&msIn(F.model,i.model)&&msIn(F.inspector,i.inspectorName)&&msIn(F.po,String(i.orderNo||'').trim())&&msIn(F.ot,msOt(i))&&msIn(F.ty,archTypeKey(i)));
 const out=[];
 rows.forEach(i=>{const smp=num(i.sampleSize)||(i.aql?num(i.aql.sampleSize):0);if(!smp)return;const gl=garmentsOf(i.garmentType),dt=String(i.date).slice(0,10);
  gl.forEach(g=>{if(Array.isArray(F.g)&&F.g.length&&!F.g.includes(g))return;
   let sec=0,acc=0;const dep={};
   (i.defs||[]).filter(d=>(d.garment||gl[0])===g).forEach(d=>{const p=num(d.pieces)||0;if(d.severity==='minor')acc+=p;else sec+=p;const k=(S.lang==='ar'?(d.deptAr||d.deptName):(d.deptName||d.deptAr))||L('Unspecified','غير محدد');dep[k]=(dep[k]||0)+p});
   const s=Math.max(smp,sec+acc);
   out.push({date:dt,id:i.id,g,smp:s,sec,acc,good:s-sec-acc,dep,bucket:per==='week'?trWeek(dt):per==='month'?dt.slice(0,7):''})})});
 out.sort((x,y)=>x.date.localeCompare(y.date)||String(x.id).localeCompare(String(y.id)));
 return{out,a,b}}
const trKeys=(rs,per)=>per==='insp'?null:[...new Set(rs.map(r=>r.bucket))].sort();
const trLabels=(rs,per,keys)=>per==='insp'?rs.map((_,i)=>String(i+1)):keys.map(k=>per==='week'?'W'+k.split('-W')[1]:k.slice(5)+'/'+k.slice(2,4));
const trVals=(rs,per,keys,fn)=>per==='insp'?rs.map(r=>fn([r])):keys.map(k=>{const b=rs.filter(r=>r.bucket===k);return b.length?fn(b):null});
function trLog(a){const pts=a.map((v,i)=>[Math.log(i+1),v]).filter(p=>p[1]!=null);if(pts.length<3)return a.map(()=>null);const mx=trAvg(pts.map(p=>p[0])),my=trAvg(pts.map(p=>p[1]));let nu=0,de=0;pts.forEach(p=>{nu+=(p[0]-mx)*(p[1]-my);de+=(p[0]-mx)*(p[0]-mx)});const b=de?nu/de:0,c=my-b*mx;return a.map((v,i)=>v==null?null:Math.max(0,Math.min(100,c+b*Math.log(i+1))))}
function trSvg(o){
 const W=360,H=210,L0=34,R0=352,T0=8,B0=176,n=Math.max(1,o.labels.length),ym=Math.max(5,o.ymax||100);
 const X=i=>n>1?L0+i*(R0-L0)/(n-1):(L0+R0)/2,Y=v=>B0-Math.min(v,ym)/ym*(B0-T0),f1=v=>v.toFixed(1),step=ym>40?10:ym>20?5:ym>10?2:1;
 let s='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+W+' '+H+'" width="100%" style="display:block;direction:ltr" role="img">';
 if(o.band)s+='<rect x="'+L0+'" y="'+f1(Y(o.band[1]))+'" width="'+(R0-L0)+'" height="'+f1(Y(o.band[0])-Y(o.band[1]))+'" fill="#e8f0da"/>';
 for(let v=0;v<=ym;v+=step)s+='<line x1="'+L0+'" x2="'+R0+'" y1="'+f1(Y(v))+'" y2="'+f1(Y(v))+'" stroke="#d5dbe6" stroke-width="0.6"/><text x="'+(L0-4)+'" y="'+f1(Y(v)+3.5)+'" text-anchor="end" font-size="9.5" fill="#5b6679">'+v+'%</text>';
 const st=Math.ceil(n/10);o.labels.forEach((l,i)=>{if(i%st===0||i===n-1)s+='<text x="'+f1(X(i))+'" y="'+(B0+14)+'" text-anchor="middle" font-size="9.5" fill="#5b6679">'+l+'</text>'});
 o.series.forEach(sr=>{let d='',pen=false;const op=sr.op==null?1:sr.op;sr.vals.forEach((v,i)=>{if(v==null){pen=false;return}d+=(pen?'L':'M')+f1(X(i))+' '+f1(Y(v))+' ';pen=true});
  s+='<path d="'+d+'" fill="none" stroke="'+sr.color+'" stroke-width="'+(sr.w||2)+'"'+(sr.dash?' stroke-dasharray="4 3"':'')+' opacity="'+op+'" stroke-linejoin="round"/>';
  if(!sr.dash&&n<=14)sr.vals.forEach((v,i)=>{if(v!=null)s+='<circle cx="'+f1(X(i))+'" cy="'+f1(Y(v))+'" r="2.4" fill="'+sr.color+'" opacity="'+op+'"/>'})});
 return s+'</svg>'}
function trSpark(vals,color){const v=vals.filter(x=>x!=null);if(v.length<2)return'';const mn=Math.min(...v),mx=Math.max(...v),n=vals.length;let d='',pen=false;vals.forEach((x,i)=>{if(x==null){pen=false;return}d+=(pen?'L':'M')+(i*58/(n-1)).toFixed(1)+' '+(22-(x-mn)/(mx-mn||1)*20).toFixed(1)+' ';pen=true});return'<svg xmlns="http://www.w3.org/2000/svg" width="60" height="24" style="direction:ltr"><path d="'+d+'" fill="none" stroke="'+color+'" stroke-width="1.8"/></svg>'}
const trChip=(d,badUp,th)=>{if(d==null)return h('span',{class:'trchip n'},'—');const w=badUp?d:-d,cls=w>th?'bad':w<-th?'ok':'n';return h('span',{class:'trchip '+cls},(d>th?'▲ ':d<-th?'▼ ':'■ ')+(d>0?'+':'')+d.toFixed(1))};
const trLeg=a=>h('div',{class:'trleg'},a.map(([c,t,dash])=>h('span',{},h('i',{style:'display:inline-block;width:18px;height:0;border-top:2px '+(dash?'dashed ':'solid ')+c+';vertical-align:middle;margin-inline-end:5px'}),t)));
const trTile=(label,val,tone)=>h('div',{class:'trtile '+(tone||'')},h('small',{},label),typeof val==='string'?h('b',{},val):val);
const trSvgBox=svg=>{const b=h('div',{class:'trchart'});b.innerHTML=svg;return b};
const trNote=()=>h('p',{class:'hint trnote'},L('Good = sample − affected pieces. Acceptable = pieces with minor defects only. 2nd choice = pieces with critical or major defects. Calculated from the pieces recorded per defect, so a piece with two defects is counted twice (a conservative estimate).','جيدة = العينة − القطع المتأثرة. مقبولة = قطع فيها عيوب بسيطة فقط. درجة تانية = قطع فيها عيب حرج أو رئيسي. بتتحسب من القطع المسجلة لكل عيب، فالقطعة اللي فيها عيبين بتتعد مرتين (تقدير محافظ).'));
function trGarmentCard(g,rs,o){
 const keys=trKeys(rs,o.per),labels=trLabels(rs,o.per,keys),mk=f=>trVals(rs,o.per,keys,b=>trPct(b,f)),good=mk(r=>r.good),acc=mk(r=>r.acc),sec=mk(r=>r.sec),d=trDelta(good),av=trAvg(good);
 return h('section',{class:'trcard'},h('h3',{},(S.settings.factoryName||'')+' — '+gName(g)+' — '+o.month),
  trSvgBox(trSvg({labels,ymax:100,band:[70,100],series:[{vals:acc,color:'#ef9f27'},{vals:good,color:'#1d9e75'},{vals:sec,color:'#e24b4a'},{vals:trLog(good),color:'#475569',dash:1,w:1.2}]})),
  trLeg([['#1d9e75',L('Good pieces %','قطع جيدة %')],['#ef9f27',L('Acceptable pieces %','قطع مقبولة %')],['#e24b4a',L('2nd choice %','درجة تانية %')],['#475569',L('Trend (log)','خط الاتجاه (Log)'),1]]),
  h('div',{class:'trtiles'},trTile(L('Avg good pieces','متوسط القطع الجيدة'),av==null?'—':av.toFixed(1)+'%'),trTile(L('Change vs start of period','التغير عن أول الفترة'),trChip(d,false,3)),trTile(L('Inspections','الفحوصات'),String(rs.length))))}
function trCompareCard(gs,recs,o){
 const per=o.per,keys=trKeys(recs,per),by=g=>recs.filter(r=>r.g===g),nmax=per==='insp'?Math.max(...gs.map(g=>by(g).length)):0;
 const labels=per==='insp'?Array.from({length:nmax},(_,i)=>String(i+1)):trLabels(recs,per,keys);
 const ser=gs.map((g,i)=>{const v=trVals(by(g),per,keys,b=>trPct(b,r=>r.good));while(v.length<labels.length)v.push(null);return{g,vals:v,color:TR_PAL[i%TR_PAL.length],d:trDelta(v),av:trAvg(v)}});
 return h('section',{class:'trcard'},h('h3',{},L('Garment comparison — good pieces %','مقارنة الأنواع — القطع الجيدة %')),
  trSvgBox(trSvg({labels,ymax:100,band:[70,100],series:ser.map(s=>({vals:s.vals,color:s.color}))})),
  trLeg(ser.map(s=>[s.color,gName(s.g)])),
  h('div',{class:'trrows'},ser.slice().sort((a,b)=>(b.av||0)-(a.av||0)).map(s=>h('div',{class:'trrow'},h('span',{class:'trdot',style:'background:'+s.color}),h('b',{class:'trname'},gName(s.g)),h('span',{class:'trlv'},s.av==null?'—':s.av.toFixed(1)+'%'),trChip(s.d,false,3)))))}
function trDeptSection(g,rs,o){
 const per=o.per,keys=trKeys(rs,per),labels=trLabels(rs,per,keys),tot=k=>rs.reduce((a,r)=>a+(r.dep[k]||0),0),names=[...new Set(rs.flatMap(r=>Object.keys(r.dep)))].sort((a,b)=>tot(b)-tot(a)).slice(0,9);
 if(!names.length)return[h('p',{class:'hint'},L('No defects were recorded for this garment in this period.','لا توجد عيوب مسجلة لهذه القطعة في الفترة.'))];
 const ds=names.map((k,i)=>{const vals=trVals(rs,per,keys,b=>trPct(b,r=>r.dep[k]||0)),v=vals.filter(x=>x!=null),t=Math.max(1,Math.floor(v.length/3));return{k,vals,color:TR_PAL[i%TR_PAL.length],dl:trDelta(vals),lv:v.length?trAvg(v.slice(-t)):0}});
 const mx=Math.max(1,...ds.flatMap(d=>d.vals.filter(x=>x!=null))),ym=Math.max(5,Math.ceil(mx/5)*5),hl=o.hl;
 const legend=h('div',{class:'trleg trlegbtn'},ds.map(d=>h('button',{type:'button',class:'trdl'+(hl===d.k?' on':''),onClick:()=>o.onHL&&o.onHL(d.k)},h('i',{class:'trdot',style:'background:'+d.color}),d.k)));
 const chart=h('section',{class:'trcard'},h('h3',{},gName(g)+' — '+L('defect pieces % by department (down = better)','القطع المعيبة % لكل قسم (النزول = تحسن)')),trSvgBox(trSvg({labels,ymax:ym,series:ds.map(d=>({vals:d.vals,color:d.color,w:hl===d.k?3.2:1.9,op:!hl||hl===d.k?1:.15}))})),legend);
 const w=ds.filter(d=>d.dl!=null).sort((a,b)=>b.dl-a.dl),worst=w[0],best=w[w.length-1];
 const tiles=h('div',{class:'trtiles two'},
  trTile(L('Most worsened','الأكتر تدهورًا'),worst&&worst.dl>.5?h('b',{},worst.k+'  +'+worst.dl.toFixed(1)):h('b',{},L('None','لا يوجد')),worst&&worst.dl>.5?'bad':''),
  trTile(L('Most improved','الأكتر تحسنًا'),best&&best.dl<-.5?h('b',{},best.k+'  '+best.dl.toFixed(1)):h('b',{},L('None','لا يوجد')),best&&best.dl<-.5?'ok':''));
 const rk=ds.slice().sort((a,b)=>b.lv-a.lv),rows=h('section',{class:'trcard'},h('h3',{},L('Departments ranked (worst → best)','ترتيب الأقسام (من الأسوأ للأحسن)')),h('div',{class:'trrows'},rk.map((d,i)=>{const sp=h('span',{class:'trspark'});sp.innerHTML=trSpark(d.vals,d.dl==null||Math.abs(d.dl)<=.5?'#888780':d.dl>0?'#E24B4A':'#1D9E75');
  return h('div',{class:'trrow'+(hl===d.k?' on':''),onClick:()=>o.onHL&&o.onHL(d.k)},h('span',{class:'trno'},String(i+1)),h('b',{class:'trname'},d.k+(i===0&&rk.length>1?' · '+L('worst','الأسوأ'):i===rk.length-1&&rk.length>1?' · '+L('best','الأحسن'):'')),sp,h('span',{class:'trlv'},d.lv.toFixed(1)+'%'),trChip(d.dl,true,.5))})));
 return[chart,tiles,rows]}
function buildTrend(o){
 const root=h('div',{class:'trpage',style:o.pdf?'width:794px;padding:28px;background:#fff;color:#111;box-sizing:border-box':'width:100%;max-width:794px;background:#fff;color:#111;padding:16px;box-sizing:border-box;border-radius:12px'});
 const R=trRecords(o.month,o.F,o.from,o.to,o.per),recs=R.out,fl=v=>Array.isArray(v)?v.join(', '):v,perT={insp:L('Per inspection','بالفحوصات'),week:L('Per week','بالأسابيع'),month:L('Per month','بالشهور')}[o.per];
 root.append(analysisReportHeader(o.mode==='dept'?L('DEPARTMENT TREND REPORT','تقرير اتجاه الأقسام'):L('QUALITY TREND REPORT','تقرير اتجاه الجودة'),[[L('Factory','المصنع'),S.settings.factoryName||'—'],[L('Period','الفترة'),fmtDate(R.a)+' – '+fmtDate(R.b)],[L('Group by','التجميع'),perT],[L('Customer','العميل'),fl(o.F.customer)||L('All customers','كل العملاء')],[L('Inspection type','نوع الفحص'),o.F.ty&&o.F.ty.length?o.F.ty.map(archTypeName).join(' + '):L('Final + Pre-Final','فاينل + بري فاينل')],[L('Report date','تاريخ التقرير'),new Date().toLocaleDateString(S.lang==='ar'?'ar-EG':'en-GB')]]));
 if(!recs.length){root.append(h('p',{class:'hint'},L('No completed inspections with a sample size in this period.','لا توجد فحوصات مكتملة بحجم عينة في هذه الفترة.')));return root}
 root.append(trNote());
 if(o.mode==='dept'){const rs=recs.filter(r=>r.g===o.g);if(!rs.length)root.append(h('p',{class:'hint'},L('No inspections for this garment in this period.','لا توجد فحوصات لهذه القطعة في الفترة.')));else root.append(...trDeptSection(o.g,rs,o))}
 else{const gs=SINGLE.filter(g=>recs.some(r=>r.g===g));if(gs.length>1)root.append(trCompareCard(gs,recs,o));gs.forEach(g=>root.append(trGarmentCard(g,recs.filter(r=>r.g===g),o)))}
 return root}
async function makeElPdf(el){
 if(!window.jspdf||!window.html2canvas)throw new Error('PDF library missing');
 const pdf=new window.jspdf.jsPDF({unit:'mm',format:'a4',orientation:'portrait',compress:true}),stage=h('div',{class:'stage',style:'position:fixed;left:-12000px;top:0;width:794px;background:#fff'});document.body.append(stage);
 try{stage.append(el);try{await document.fonts.ready}catch(e){}await new Promise(r=>setTimeout(r,100));
  let y=10;
  for(const c of [...el.children]){const cv=await window.html2canvas(c,{scale:2,backgroundColor:'#ffffff',useCORS:true,logging:false}),ih=cv.height/cv.width*190;if(y+ih>287&&y>10){pdf.addPage();y=10}pdf.addImage(cv.toDataURL('image/jpeg',.93),'JPEG',10,y,190,ih,undefined,'FAST');y+=ih+3}}
 finally{stage.remove()}
 return pdf.output('blob')}
/* the monthly report keeps its filters, month, tab and trend settings when the language (or screen) changes */
const MON_ST={month:'',F:{customer:[],model:[],inspector:[],po:[],ot:[],g:[],ty:[]},mode:'report',per:'insp',dsel:'jacket',from:'',to:''};
function vMonthly(){
  const today=new Date(),localMonth=`${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}`,MS=MON_ST;if(!MS.month)MS.month=localMonth;const m=h('input',{type:'month',value:MS.month}),wrap=h('div',{class:'stack'}),preview=h('div'),F=MS.F;
  let HL=null;
  const doneRows=()=>S.ins.filter(i=>['approved','rejected'].includes(i.status)&&(isMgr()||mine(i)));
  const customer=msBtn(L('Customer','العميل'),()=>customerList().map(c=>[c,c]),F.customer,()=>redraw()),po=msBtn('PO',()=>msOptsOf(doneRows(),'po'),F.po,()=>redraw()),model=msBtn(L('Model','الموديل'),()=>msOptsOf(doneRows(),'model'),F.model,()=>redraw()),inspector=msBtn(L('Inspector','المفتش'),()=>inspectorList().map(c=>[c,c]),F.inspector,()=>redraw()),otBtn=msBtn(L('Day type','نوع اليوم'),OT_OPTS,F.ot,()=>redraw()),gBtn=msBtn(L('Garment','القطعة'),()=>SINGLE.map(g=>[g,gName(g)]),F.g,()=>redraw());
  const fr=h('input',{type:'date',value:MS.from,onChange:e=>{MS.from=e.target.value;redraw()}}),to=h('input',{type:'date',value:MS.to,onChange:e=>{MS.to=e.target.value;redraw()}});
  const perSel=h('select',{onChange:e=>{MS.per=e.target.value;HL=null;redraw()}},[['insp',L('Per inspection','بالفحوصات')],['week',L('Per week','بالأسابيع')],['month',L('Per month (last 6)','بالشهور (آخر ٦)')]].map(([v,t])=>h('option',{value:v},t)));
  const gSel=h('select',{onChange:e=>{MS.dsel=e.target.value;HL=null;redraw()}},SINGLE.map(g=>h('option',{value:g},gName(g))));perSel.value=MS.per;gSel.value=MS.dsel;
  const gLab=h('label',{},L('Garment (departments)','القطعة (الأقسام)'),gSel),ctl=h('div',{class:'card filters trctl'},h('label',{},L('Group by','التجميع'),perSel),h('label',{},L('From date','من تاريخ'),fr),h('label',{},L('To date','إلى تاريخ'),to),gLab);
  const tys=h('div',{class:'libchips trtypes'}),drawTy=()=>tys.replaceChildren(...[[[],L('All types','كل الأنواع')],[['final'],archTypeName('final')],[['prefinal'],archTypeName('prefinal')],[['line'],archTypeName('line')],[['sample'],archTypeName('sample')]].map(([v,tx])=>h('button',{type:'button',class:'libchip'+(F.ty.length===v.length&&v.every(x=>F.ty.includes(x))?' on':''),onClick:()=>{F.ty.splice(0,F.ty.length,...v);redraw()}},tx)));
  const modes=h('div',{class:'libchips trmodes'}),drawModes=()=>modes.replaceChildren(...[['report',L('Monthly report','التقرير الشهري')],['trend',L('Quality trend','اتجاه الجودة')],['dept',L('Departments','مقارنة الأقسام')]].map(([k,t])=>h('button',{type:'button',class:'libchip'+(MS.mode===k?' on':''),onClick:()=>{MS.mode=k;HL=null;redraw()}},t)));
  const trendEl=pdf=>buildTrend({month:m.value,F,per:MS.per,from:fr.value,to:to.value,g:MS.dsel,hl:HL,mode:MS.mode,pdf,onHL:pdf?null:k=>{HL=HL===k?null:k;redraw()}});
  const printBtn=h('button',{class:'btn',onClick:()=>pdfPrint(pdfMonthlyFile(m.value,F).replace(/\.pdf$/,''))},'🖨 '+L('Print','طباعة'));
  const redraw=()=>{const mode=MS.mode;ctl.hidden=mode==='report';gLab.hidden=mode!=='dept';printBtn.hidden=mode!=='report';drawModes();drawTy();
    if(mode==='report'){const page=monthlyPage(m.value,F);page.style.width='100%';page.style.maxWidth='794px';page.style.height='auto';page.style.minHeight='900px';page.style.padding='32px';page.style.boxSizing='border-box';preview.replaceChildren(page)}
    else preview.replaceChildren(trendEl(false))};
  const download=pdfActions(()=>MS.mode==='report'?makeMonthlyPdf(monthlyPage(m.value,F),m.value):makeElPdf(trendEl(true)),()=>MS.mode==='report'?pdfMonthlyFile(m.value,F):pdfJoin(['AQL Inspection',pdfCust(F.customer),(F.ty&&F.ty.length===1?pdfType(F.ty[0]):''),MS.mode==='dept'?'Department Trends':'Quality Trends',m.value])+'.pdf');
  m.addEventListener('change',()=>{MS.month=m.value;redraw()});
  wrap.append(modes,tys,(()=>{const fp=fpanel([customer,po,model,gBtn,inspector,otBtn],F);return h('div',{class:'card fbar'},h('div',{class:'frow'},h('label',{},L('Report month','شهر التقرير'),m),fp.tb),fp.sum,fp.panel,h('div',{class:'frow wrapx'},download,printBtn))})(),ctl,h('p',{class:'hint'},L('The report uses completed inspections only and reuses the exact factory logo and factory name configured for the inspection report. Filters are optional.','يعتمد التقرير على الفحوصات المكتملة فقط، ويستخدم نفس لوجو واسم المصنع المضبوطين في تقرير الفحص. الفلاتر اختيارية.')),preview);
  redraw();return wrap;
}

/* ---------- customer vs factory report comparison (added 17 Nov 2026) ---------- */
/* Pure logic first (no DOM): reading text from the customer PDF, suggesting field values, and comparing them with the factory report. */
const CMP_MAX_MB=25,CMP_IMG_PAGES=6,CMP_TXT_PAGES=40;
const cmpSev=s=>{s=String(s||'').toLowerCase();return /critical|حرج|خطير/.test(s)?'critical':/major|رئيسي|كبير/.test(s)?'major':/minor|ثانوي|بسيط|طفيف/.test(s)?'minor':''};
const cmpTok=s=>String(s||'').toLowerCase().replace(/[^a-z0-9\u0600-\u06ff]+/g,' ').split(' ').filter(t=>t.length>1).map(t=>t.replace(/([^s])s$/,'$1'));
function cmpSim(a,b){const ta=[...new Set(cmpTok(a))],tb=[...new Set(cmpTok(b))];if(!ta.length||!tb.length)return 0;
  const inter=ta.filter(t=>tb.includes(t)).length;let s=2*inter/(ta.length+tb.length);const na=norm(a),nb=norm(b);
  if(na&&na===nb)s=1;else if(na&&nb&&Math.min(na.length,nb.length)>=5&&(na.includes(nb)||nb.includes(na)))s=Math.max(s,.8);return s}
const CMP_MON=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
function cmpYmd(y,m,d){y=+y;m=+m;d=+d;if(!(y>=2000&&y<=2100&&m>=1&&m<=12&&d>=1&&d<=31))return'';const p=n=>String(n).padStart(2,'0');return`${y}-${p(m)}-${p(d)}`}
function cmpDate(s){s=String(s||'').trim();let m;
  if((m=s.match(/(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/)))return cmpYmd(m[1],m[2],m[3]);
  if((m=s.match(/(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{2,4})/))){let y=+m[3],a=+m[1],b=+m[2];if(y<100)y+=2000;if(b>12&&a<=12)[a,b]=[b,a];return cmpYmd(y,b,a)}
  if((m=s.match(/(\d{1,2})(?:st|nd|rd|th)?[\s-]+([A-Za-z]{3,9})\.?[\s,.-]+(\d{4})/))){const k=CMP_MON.indexOf(m[2].slice(0,3).toLowerCase());if(k>=0)return cmpYmd(m[3],k+1,m[1])}
  if((m=s.match(/([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})/))){const k=CMP_MON.indexOf(m[1].slice(0,3).toLowerCase());if(k>=0)return cmpYmd(m[3],k+1,m[2])}
  return''}
const cmpNumber=s=>{const m=String(s||'').replace(/,/g,'').match(/\d+(?:\.\d+)?/);return m?m[0]:''};
const cmpAqlNorm=v=>{const s=String(v??'').trim().toLowerCase();if(!s)return'';if(/not\s*allowed|^n\/?a$|غير\s*مسموح/.test(s))return'0';const n=parseFloat(s.replace(',','.'));return isNaN(n)?s:String(n)};
/* group pdf.js text items into visual lines; wide gaps become two spaces so table columns can be separated later */
function cmpLinesFrom(items){const rows=[];
  items.forEach(it=>{if(!it.str||!it.str.trim())return;const x=it.transform[4],y=it.transform[5],w=it.width||0;let r=rows.find(r=>Math.abs(r.y-y)<3);if(!r){r={y,parts:[]};rows.push(r)}r.parts.push({x,w,s:it.str})});
  return rows.sort((a,b)=>b.y-a.y).map(r=>{r.parts.sort((a,b)=>a.x-b.x);let out='',end=null;
    r.parts.forEach(p=>{if(end!==null){const gap=p.x-end;out+=gap>14?'  ':(gap>1&&!/\s$/.test(out)&&!/^\s/.test(p.s)?' ':'')}out+=p.s;end=p.x+p.w});return out.replace(/[ \t]+$/,'')}).filter(Boolean)}
const CMP_LABELS={
  orderNo:'p\\.?\\s?o\\.?(?:\\s*(?:no|number|#))?|purchase\\s*order(?:\\s*(?:no|number|#))?|order\\s*(?:no|number|#)|رقم\\s*(?:الطلبية|الأوردر|أمر\\s*الشراء|الطلب)',
  customer:'customer|buyer|client|brand|العميل|المشتري',
  model:'style(?:\\s*(?:no|number|#|name))?|model|article|item(?:\\s*(?:no|number|#|name))?|الموديل|الستايل|الصنف',
  color:'colou?r(?:way)?|ال?لون',
  orderQty:'order(?:ed)?\\s*(?:qty|quantity)|po\\s*(?:qty|quantity)|total\\s*(?:order\\s*)?(?:qty|quantity)|qty\\s*ordered|كمية\\s*(?:الطلبية|الأوردر|الطلب)',
  lotSize:'lot\\s*size|batch\\s*size|inspection\\s*lot|shipment\\s*(?:qty|quantity)|shipped\\s*(?:qty|quantity)|packed\\s*(?:qty|quantity)|actual\\s*(?:qty|quantity)|حجم\\s*الدفعة|الكمية\\s*الفعلية',
  sampleSize:'sample\\s*size|sample\\s*(?:qty|quantity)|(?:qty|quantity)\\s*inspected|inspected\\s*(?:qty|quantity|pcs|pieces)|حجم\\s*العينة',
  date:'inspection\\s*date|date\\s*of\\s*inspection|insp\\.?\\s*date|تاريخ\\s*الفحص|date|التاريخ',
  inspector:'inspector(?:\\s*name)?|inspected\\s*by|auditor|qc\\s*(?:name|inspector)|المفتش|اسم\\s*المفتش'};
function cmpLabelValue(lines,src){const re=new RegExp('(?:^|[\\s|,;(])(?:'+src+')\\s*(?:no\\.?|number|#|name)?\\s*[:：#\\-–=]?\\s*(.*)$','i');
  for(let k=0;k<lines.length;k++){const m=lines[k].match(re);if(!m)continue;let v=m[1].split(/\s{2,}|\|/)[0].trim();
    if(!v&&lines[k+1])v=lines[k+1].split(/\s{2,}|\|/)[0].trim();v=v.replace(/^[:：\-–=\s]+|[\s,;]+$/g,'');if(v)return v}return''}
function cmpPolarity(s){if(/not\s+(approved|accepted)/i.test(s))return'fail';
  const n=/\b(fail(?:ed)?|reject(?:ed)?)\b|مرفوض|راسب/i.test(s),p=/\b(pass(?:ed)?|accept(?:ed)?|approved)\b|مقبول|ناجح/i.test(s);return n&&!p?'fail':p&&!n?'pass':''}
function cmpFindResult(lines,text){
  for(let k=0;k<lines.length;k++){if(/result|decision|conclusion|verdict|disposition|overall|النتيجة|القرار|التقييم/i.test(lines[k])){const r=cmpPolarity(lines[k])||cmpPolarity(lines[k+1]||'');if(r)return r}}
  const pol=new Set();(text.match(/\b(PASS(?:ED)?|FAIL(?:ED)?|ACCEPTED|REJECTED|APPROVED)\b/g)||[]).forEach(t=>pol.add(/^(FAIL|REJ)/.test(t)?'fail':'pass'));return pol.size===1?[...pol][0]:''}
function cmpParseDefLine(line){line=String(line||'').trim();if(!line)return null;let name,sev,count;
  if(line.includes('|')){const p=line.split('|').map(x=>x.trim());name=p[0];sev=cmpSev(p.find((x,i)=>i>0&&cmpSev(x))||'');const nums=p.slice(1).filter(x=>/^\d+$/.test(x));count=nums.length?+nums[nums.length-1]:NaN}
  else{sev=cmpSev(line);const m=line.match(/(\d+)(?!.*\d)/);count=m?+m[1]:NaN;
    name=line.replace(/critical|major|minor|حرج|رئيسي|ثانوي/gi,' ').replace(/\d+/g,' ').replace(/[|:;,\-–]+/g,' ').replace(/\s+/g,' ').trim()}
  if(!name||name.length<2||!(count>=0))return null;return{name,severity:sev,count}}
const cmpDefText=defs=>defs.map(d=>`${d.name} | ${d.severity||'-'} | ${d.count}`).join('\n');
const cmpParseDefs=text=>String(text||'').split('\n').map(cmpParseDefLine).filter(Boolean);
/* best-effort suggestion of the customer's values from the PDF text — always shown to the user for review before comparing */
function cmpExtract(text){const lines=String(text||'').split('\n').map(x=>x.trim()).filter(Boolean),F={};
  ['orderNo','customer','model','color','orderQty','lotSize','sampleSize','date','inspector'].forEach(k=>{let v=cmpLabelValue(lines,CMP_LABELS[k]);
    if(k==='orderNo'){const t=v.match(/[A-Za-z0-9][A-Za-z0-9\-\/_.]{2,}/);v=t?t[0]:''}
    else if(['orderQty','lotSize','sampleSize'].includes(k))v=cmpNumber(v);else if(k==='date')v=cmpDate(v);F[k]=v||''});
  F.inspType=/pre[\s-]*final|during\s*production|in[\s-]*line|ما\s*قبل\s*النهائي/i.test(text)?'prefinal':/final|نهائي/i.test(text)?'final':'';
  SEV.forEach(c=>{const C=c[0].toUpperCase()+c.slice(1);F['aql'+C]='';F['found'+C]='';F['ac'+C]=''});
  lines.forEach(l=>{if(!/aql/i.test(l))return;SEV.forEach(c=>{const C=c[0].toUpperCase()+c.slice(1);if(F['aql'+C])return;
    const m=l.match(new RegExp(c+'[^0-9a-z]{0,20}(not\\s*allowed|n\\/?a|\\d+(?:\\.\\d+)?)','i'));if(m)F['aql'+C]=cmpAqlNorm(m[1])})});
  lines.forEach(l=>{if(/aql|allowed|accept|reject|sample/i.test(l))return;SEV.forEach(c=>{const C=c[0].toUpperCase()+c.slice(1);if(F['found'+C]!=='')return;
    const m=l.match(new RegExp('^(?:total\\s+|no\\.?\\s*of\\s+)?'+c+'\\b\\s*(?:defects?\\s*|nonconformit\\w*\\s*)?(?:found\\s*)?[:=\\-–]?\\s*(\\d+)(?!\\.\\d)\\b','i'));if(m)F['found'+C]=m[1]})});
  F.result=cmpFindResult(lines,String(text||''));
  const defs=lines.filter(l=>cmpSev(l)&&!/total|aql|allowed|accept|reject|sample|result|found\s*:|qty|quantity/i.test(l)).map(cmpParseDefLine).filter(Boolean);
  return{fields:F,defs}}
/* ---------- comparison ---------- */
const CMP_FIELDS=[
  ['orderNo','text','Order / PO No.','رقم الطلبية / PO'],['customer','text','Customer','العميل'],['model','text','Style / Model','الموديل'],['color','text','Color','اللون'],
  ['orderQty','num','Order quantity','كمية الطلبية'],['lotSize','num','Lot size','حجم الدفعة'],['sampleSize','num','Sample size','حجم العينة'],
  ['date','date','Inspection date','تاريخ الفحص'],['inspector','text','Inspector','المفتش'],['inspType','type','Inspection type','نوع الفحص'],
  ['aqlCritical','aql','AQL – Critical','AQL – حرج'],['aqlMajor','aql','AQL – Major','AQL – رئيسي'],['aqlMinor','aql','AQL – Minor','AQL – ثانوي'],
  ['acCritical','num','Allowed – Critical','المسموح – حرج'],['acMajor','num','Allowed – Major','المسموح – رئيسي'],['acMinor','num','Allowed – Minor','المسموح – ثانوي'],
  ['foundCritical','num','Found – Critical','الموجود – حرج'],['foundMajor','num','Found – Major','الموجود – رئيسي'],['foundMinor','num','Found – Minor','الموجود – ثانوي'],
  ['result','result','Inspection result','نتيجة الفحص']];
const CMP_RANK={match:3,partial:2,diff:1};
function cmpStatus(type,f,c){const fe=f===''||f==null,ce=c===''||c==null;if(ce)return'na';if(fe)return'nf';
  if(type==='result'&&f==='pending')return'pend';
  if(type==='num')return Number(f)===Number(c)?'match':'diff';
  if(type==='aql')return cmpAqlNorm(f)===cmpAqlNorm(c)?'match':'diff';
  if(type==='date'||type==='type'||type==='result')return f===c?'match':'diff';
  const a=norm(f),b=norm(c);if(a&&a===b)return'match';if(a&&b&&(a.includes(b)||b.includes(a)))return'partial';return'diff'}
function cmpFacValues(fac){const v={orderNo:fac.orderNo,customer:fac.customer,model:fac.model,color:fac.color,orderQty:fac.orderQty,lotSize:fac.lotSize,sampleSize:fac.sampleSize,date:fac.date,inspector:fac.inspector,inspType:fac.inspType,result:fac.result};
  SEV.forEach(c=>{const C=c[0].toUpperCase()+c.slice(1);v['aql'+C]=fac.cats[c].aql;v['ac'+C]=fac.cats[c].ac;v['found'+C]=fac.cats[c].found});return v}
function cmpCompare(fac,cus){const fv=cmpFacValues(fac);
  return CMP_FIELDS.map(([key,type,en,ar])=>{const f=fv[key],c=cus[key];let st=cmpStatus(type,f,c);
    if(key==='orderNo'&&fac.poCustomer&&c){const s2=cmpStatus('text',fac.poCustomer,c);if((CMP_RANK[s2]||0)>(CMP_RANK[st]||0))st=s2}
    return{key,type,en,ar,f,c,st}})}
function cmpMatchDefects(facDefs,cusDefs){const used=new Set(),rows=[];
  const sim=(fd,cd)=>Math.max(0,...[fd.nameEn,fd.nameAr].filter(Boolean).map(n=>cmpSim(n,cd.name)));
  facDefs.forEach(fd=>{let best=-1,bs=0;cusDefs.forEach((cd,k)=>{if(used.has(k))return;const s=sim(fd,cd)+(cd.severity&&cd.severity===fd.severity?.05:0);if(s>bs&&s>=.5){bs=s;best=k}});
    if(best<0){rows.push({fd,cd:null,st:'facOnly'});return}used.add(best);const cd=cusDefs[best];
    rows.push({fd,cd,st:(cd.severity&&cd.severity!==fd.severity)?'sev':(Number(cd.count)!==Number(fd.count)?'count':'match')})});
  cusDefs.forEach((cd,k)=>{if(!used.has(k))rows.push({fd:null,cd,st:'cusOnly'})});return rows}
function cmpSummary(rows,defRows){const c=s=>rows.filter(r=>r.st===s).length,d=s=>defRows.filter(r=>r.st===s).length;
  const res=rows.find(r=>r.key==='result'),resultState=!res||!res.c||res.st==='pend'||res.st==='nf'?'none':res.st==='match'?'agree':'differ';
  return{match:c('match'),partial:c('partial'),diff:c('diff'),na:c('na')+c('nf'),pend:c('pend'),compared:c('match')+c('partial')+c('diff'),
    defMatch:d('match'),defDiff:d('count')+d('sev'),defFacOnly:d('facOnly'),defCusOnly:d('cusOnly'),resultState}}
/* snapshot of the factory report at the time of comparison (kept inside the saved comparison even if the inspection is later edited or deleted) */
function cmpFacDefs(i,basis){const by=new Map();
  (i.defs||[]).forEach(d=>{const k=(d.defectId||d.id)+'|'+d.severity,l=libOf(d.defectId),en=(l?l.nameEn:d.nameEn)||d.defectId||'',ar=(l?l.nameAr:d.nameAr)||'';let o=by.get(k);
    if(!o){o={nameEn:en,nameAr:ar,code:d.code||(l&&l.code)||'',severity:d.severity,count:0,occurrences:0,pieces:0};by.set(k,o)}
    o.occurrences+=num(d.occurrences);o.pieces+=num(d.pieces);o.count+=num(basis==='occurrences'?d.occurrences:d.pieces)});return[...by.values()]}
function cmpFacSnap(i){const A=i.aql,basis=A?A.countBasis:'pieces',defs=cmpFacDefs(i,basis),tot=c=>defs.filter(d=>d.severity===c).reduce((a,d)=>a+d.count,0),decided=['approved','rejected'].includes(i.status),cats={};
  SEV.forEach(c=>{cats[c]={aql:A?A.cats[c].aql:'',ac:A?A.cats[c].ac:'',found:A?A.cats[c].found:tot(c)}});
  return{id:i.id,orderNo:i.orderNo||'',poCustomer:i.poCustomer||'',customer:i.customer||'',model:i.model||i.style||'',color:i.color||'',garmentType:i.garmentType||'',
    orderQty:String(i.orderQty||''),lotSize:String(i.lotSize||i.actualQty||i.orderQty||''),sampleSize:String((A&&A.sampleSize)||i.sampleSize||''),date:String(i.date||'').slice(0,10),
    inspector:i.inspectorName||'',inspType:i.inspType||'',round:rnd(i),status:i.status,result:decided?(i.result==='accepted'?'pass':'fail'):'pending',basis,cats,defs}}

/* ===== مقارنة أكتر من PO مع تقرير عميل واحد (v34): دمج لقطات المصنع + اختيار الـPOs من فولدرات العميل ===== */
function cmpFacMerge(sn){
  const uniq=a=>[...new Set(a.map(x=>String(x==null?'':x).trim()).filter(Boolean))],J=(k,sep)=>uniq(sn.map(x=>x[k])).join(sep||' / '),sum=k=>sn.reduce((a,x)=>a+(Number(x[k])||0),0);
  const same=k=>{const u=uniq(sn.map(x=>x[k]));return u.length===1?u[0]:''};
  const cats={};SEV.forEach(c=>{const ac=sn.map(x=>x.cats[c].ac).filter(v=>v!==''&&v!=null);
    cats[c]={aql:uniq(sn.map(x=>x.cats[c].aql)).join(' / '),ac:ac.length?ac.reduce((a,v)=>a+(Number(v)||0),0):'',found:sn.reduce((a,x)=>a+(Number(x.cats[c].found)||0),0)}});
  const by=new Map();sn.forEach(x=>x.defs.forEach(d=>{const k=d.severity+'|'+norm(d.nameEn||d.nameAr);let o=by.get(k);if(!o){o={...d,count:0,occurrences:0,pieces:0};by.set(k,o)}o.count+=num(d.count);o.occurrences+=num(d.occurrences);o.pieces+=num(d.pieces)}));
  const dates=sn.map(x=>x.date).filter(Boolean).sort();
  return{id:sn[0].id,ids:sn.map(x=>x.id),orderNo:J('orderNo',' + '),poCustomer:J('poCustomer',' + '),customer:same('customer')||J('customer'),model:J('model'),color:J('color'),garmentType:uniq(sn.map(x=>gName(x.garmentType))).join(' / '),
    orderQty:String(sum('orderQty')||''),lotSize:String(sum('lotSize')||''),sampleSize:String(sum('sampleSize')||''),date:dates.length?dates[dates.length-1]:'',inspector:J('inspector',', '),inspType:same('inspType'),round:Math.max(...sn.map(x=>x.round||1)),
    status:sn.some(x=>x.status==='pending_review')?'pending_review':sn[0].status,result:sn.some(x=>x.result==='fail')?'fail':sn.every(x=>x.result==='pass')?'pass':'pending',basis:same('basis')||'pieces',cats,defs:[...by.values()],
    parts:sn.map(x=>({id:x.id,orderNo:x.orderNo,result:x.result,date:x.date,sampleSize:x.sampleSize,lotSize:x.lotSize}))}}
function cmpPickSheet(st,orders,onDone){
  const cust=new Map();orders.forEach((arr,k)=>{const c=String(arr[0].customer||'').trim()||L('No customer','بدون عميل'),ck=norm(c)||c;if(!cust.has(ck))cust.set(ck,{n:c,po:[]});cust.get(ck).po.push(k)});
  const pick=new Map();(st.sel&&st.sel.length?st.sel:(st.insId?[st.insId]:[])).forEach(id=>{const i=S.ins.find(x=>x.id===id);if(i)pick.set(String(i.orderNo).trim(),id)});
  const ckeyOf=k=>{const c=String(orders.get(k)[0].customer||'').trim()||L('No customer','بدون عميل');return norm(c)||c};
  const ST={c:pick.size?ckeyOf([...pick.keys()][0]):null,q:''};
  const ov=h('div',{class:'msov'}),list=h('div',{class:'mslist'}),title=h('b',{style:'flex:1;font-size:16px'}),close=()=>ov.remove(),cnt=h('span',{class:'hint'});
  const back=h('button',{type:'button',class:'btn s',onClick:()=>{ST.c=null;ST.q='';search.value='';draw()}},'←');
  const okBtn=h('button',{type:'button',class:'btn p',style:'flex:1',onClick:()=>{if(!pick.size)return;const ids=[...pick.values()];close();onDone(ids)}});
  const folder=(t,sub,fn)=>h('button',{type:'button',class:'msrow',onClick:fn},h('b',{},'📁 '+t),h('div',{class:'hint'},sub));
  const rowFor=k=>{const arr=orders.get(k),cur=arr.find(x=>x.id===pick.get(k))||arr[0],on=pick.has(k);
    const cb=h('input',{type:'checkbox',checked:on,style:'width:22px;height:22px;margin-top:2px;flex:0 0 auto',onChange:e=>{if(e.target.checked){[...pick.keys()].forEach(x=>{if(ckeyOf(x)!==ST.c)pick.delete(x)});pick.set(k,arr[0].id)}else pick.delete(k);draw()}});
    const sel=arr.length>1?h('select',{style:'margin-top:4px;max-width:100%',onClick:e=>e.stopPropagation(),onChange:e=>{pick.set(k,e.target.value);draw()},value:cur.id},arr.map(x=>h('option',{value:x.id},`${L('Inspection','فحص')} ${rnd(x)} · ${fmtDate(x.date)} · ${stL(x.status)}`))):null;
    return h('label',{class:'msrow',style:'display:flex;gap:10px;align-items:flex-start;width:100%;box-sizing:border-box;cursor:pointer'+(on?';border-color:#1f4e79;background:#eef5fc':'')},cb,
      h('div',{style:'flex:1;min-width:0;text-align:start'},h('b',{},k),h('div',{class:'hint'},[gName(cur.garmentType),cur.model||cur.style,fmtDate(cur.date),stL(cur.status)].filter(Boolean).join(' · ')),sel))};
  const draw=()=>{const nq=norm(ST.q);let kids;back.style.display=ST.c?'':'none';
    if(!ST.c){title.textContent=L('Choose the customer','اختر العميل');
      kids=[...cust.entries()].filter(([ck,v])=>!nq||norm(v.n).includes(nq)).sort((a,b)=>a[1].n.localeCompare(b[1].n)).map(([ck,v])=>{const n=v.po.filter(k=>pick.has(k)).length;return folder(v.n,v.po.length+' PO'+(n?' · ✔ '+n:''),()=>{ST.c=ck;ST.q='';search.value='';draw()})})}
    else{const c=cust.get(ST.c),pos=(c?c.po:[]).filter(k=>!nq||norm([k,orders.get(k)[0].model,orders.get(k)[0].style].join(' ')).includes(nq)).sort();title.textContent='📁 '+(c?c.n:'');
      const all=h('div',{class:'row',style:'gap:6px'},h('button',{type:'button',class:'btn s',onClick:()=>{[...pick.keys()].forEach(x=>{if(ckeyOf(x)!==ST.c)pick.delete(x)});pos.forEach(k=>pick.set(k,pick.get(k)||orders.get(k)[0].id));draw()}},'☑ '+L('Select all','تحديد الكل')),h('button',{type:'button',class:'btn s',onClick:()=>{pos.forEach(k=>pick.delete(k));draw()}},'☐ '+L('Clear','إلغاء التحديد')));
      kids=[all,h('p',{class:'hint',style:'margin:2px 0'},L('Tick every PO that appears in the customer report. One customer at a time.','علّم كل PO موجود في تقرير العميل. عميل واحد في المرة.')),...pos.map(rowFor)]}
    if(!kids.length)kids=[h('p',{class:'hint',style:'padding:10px'},L('No matches.','لا توجد نتائج.'))];
    list.replaceChildren(...kids);cnt.textContent=pick.size?L(pick.size+' PO selected',pick.size+' PO مختار'):L('Nothing selected','لم يتم اختيار شيء');
    okBtn.textContent='✔ '+L('Compare','مقارنة')+(pick.size?' ('+pick.size+')':'');okBtn.disabled=!pick.size};
  const search=h('input',{placeholder:L('Search customer or PO…','ابحث بالعميل أو الـPO…'),onInput:e=>{ST.q=e.target.value;draw()}});
  ov.append(h('div',{class:'mssheet'},h('div',{class:'row'},back,title,h('button',{type:'button',class:'btn s',onClick:close},'✕')),search,list,h('div',{class:'row',style:'gap:8px;align-items:center;margin-top:8px'},cnt,okBtn)));
  ov.addEventListener('click',e=>{if(e.target===ov)close()});document.body.append(ov);draw()}
/* ---------- reading the customer PDF (pdf.js is loaded only when this page is used) ---------- */
let CMP_PDFJS=null;
function cmpPdfjs(){if(window.pdfjsLib)return Promise.resolve(window.pdfjsLib);
  return CMP_PDFJS||(CMP_PDFJS=new Promise((res,rej)=>{const s=document.createElement('script');s.src='./vendor/pdf.min.js';
    s.onload=()=>{try{window.pdfjsLib.GlobalWorkerOptions.workerSrc='./vendor/pdf.worker.min.js';res(window.pdfjsLib)}catch(e){CMP_PDFJS=null;rej(e)}};
    s.onerror=()=>{CMP_PDFJS=null;rej(new Error(L('Could not load the PDF reader. Open the app once while online, then try again.','تعذر تحميل قارئ PDF. افتح التطبيق مرة واحدة بالإنترنت ثم أعد المحاولة.')))};document.head.append(s)}))}
async function cmpReadPdf(file){
  if(!(file.type==='application/pdf'||/\.pdf$/i.test(file.name)))throw new Error(L('Please choose a PDF file.','اختر ملف PDF.'));
  if(file.size>CMP_MAX_MB*1048576)throw new Error(L(`The file is larger than ${CMP_MAX_MB} MB.`,`حجم الملف أكبر من ${CMP_MAX_MB} ميجابايت.`));
  const head=new Uint8Array(await file.slice(0,5).arrayBuffer());if(String.fromCharCode(...head)!=='%PDF-')throw new Error(L('This file is not a valid PDF.','هذا الملف ليس PDF صالحاً.'));
  const lib=await cmpPdfjs(),buf=await file.arrayBuffer(),blob=new Blob([buf],{type:'application/pdf'});let doc;
  try{doc=await lib.getDocument({data:new Uint8Array(buf.slice(0))}).promise}
  catch(e){throw new Error(e&&e.name==='PasswordException'?L('The PDF is password-protected.','ملف PDF محمي بكلمة مرور.'):L('Could not open this PDF.','تعذر فتح ملف PDF هذا.'))}
  const lines=[],imgs=[],n=doc.numPages;
  try{for(let p=1;p<=Math.min(n,CMP_TXT_PAGES);p++){const pg=await doc.getPage(p);lines.push(...cmpLinesFrom((await pg.getTextContent()).items));
    if(p<=CMP_IMG_PAGES){const vp=pg.getViewport({scale:1.5}),c=document.createElement('canvas');c.width=Math.round(vp.width);c.height=Math.round(vp.height);const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);
      await pg.render({canvasContext:x,viewport:vp}).promise;imgs.push(c.toDataURL('image/jpeg',.78))}pg.cleanup()}}
  finally{try{doc.destroy()}catch(e){}}
  const text=lines.join('\n');return{pages:n,text,imgs,blob,hasText:text.replace(/\s/g,'').length>40}}
/* ---------- display helpers (screen follows the app language; the PDF is always bilingual) ---------- */
const CMP_ST={match:['✓ Match','✓ مطابق','cmp-ok'],partial:['≈ Similar','≈ متقارب','cmp-mid'],diff:['✗ Differs','✗ مختلف','cmp-bad'],
  na:['— Not in customer report','— غير مذكور في تقرير العميل','cmp-na'],nf:['— Not in factory report','— غير مسجّل في تقرير المصنع','cmp-na'],pend:['… Decision pending','… القرار لم يصدر بعد','cmp-na'],
  facOnly:['✗ Factory only','✗ في المصنع فقط','cmp-bad'],cusOnly:['✗ Customer only','✗ عند العميل فقط','cmp-bad'],count:['✗ Count differs','✗ العدد مختلف','cmp-bad'],sev:['✗ Severity differs','✗ الخطورة مختلفة','cmp-bad']};
const cmpStat=(st,pdf)=>{const s=CMP_ST[st]||CMP_ST.na;return pdf?h('span',{class:s[2]},s[0],h('div',{dir:'rtl',style:'font-size:8px;font-weight:400;text-align:left'},s[1])):h('span',{class:s[2]},L(s[0],s[1]))};
const cmpBi=(en,ar)=>h('span',{},en,h('div',{dir:'rtl',style:'font-size:8px;color:#64748b;font-weight:400;text-align:left'},ar));
function cmpDisp(type,v,pdf){if(v===''||v==null)return'—';
  if(type==='date'){const[y,m,d]=String(v).split('-');return y&&m&&d?`${d}/${m}/${y}`:String(v)}
  if(type==='type'){const t=({final:['Final','نهائي'],prefinal:['Pre-Final','ما قبل النهائي']})[v];return t?(pdf?t[0]:L(t[0],t[1])):String(v)}
  if(type==='result'){const t=({pass:['PASS','مقبول'],fail:['FAIL','مرفوض'],pending:['PENDING','معلّق']})[v];return t?(pdf?t[0]:L(t[0],t[1])):String(v)}
  if(type==='aql'&&String(v)==='0')return pdf?'0 (Not allowed)':'0';return String(v)}
const cmpFmtDay=iso=>{const t=new Date(iso);return isNaN(t)?'':t.toLocaleDateString('en-GB')};
/* ---------- the comparison PDF: A4 pages with the factory logo, paginated by measuring the real layout ---------- */
const CMP_PH=1123,CMP_PAD=46,CMP_BOTTOM=1123-46-44;
const ownLogo=()=>!!(S.settings&&S.settings.logo);
const cmpLogo=()=>h('div',{class:'rlh',style:'margin-bottom:8px'},h('img',{class:'rlogo',src:S.settings.logo||DEF_LOGO}),ownLogo()?null:h('div',{class:'rlogotxt'},String(S.settings.factoryName||'').toUpperCase().split(/\s+/).filter(Boolean).map(w=>h('div',{},w))));

function analysisReportHeader(title,rows){
  const left=h('div',{style:'width:33%;min-width:190px;flex:0 0 auto'},cmpLogo(),h('div',{style:'font-size:14px;font-weight:800;color:#17365b;margin-top:6px;line-height:1.35'},title));
  const table=h('table',{style:'width:100%;border-collapse:collapse;table-layout:fixed;font-size:9.5px;direction:ltr'},h('tbody',{},rows.map(([k,v])=>h('tr',{},h('th',{style:'width:30%;background:#eaf1f8;border:1px solid #9fb2c7;padding:5px 7px;text-align:left;color:#17365b;white-space:normal;unicode-bidi:plaintext'},k),h('td',{style:'border:1px solid #9fb2c7;padding:5px 7px;text-align:left;font-weight:700;color:#172b45;overflow-wrap:anywhere;background:#fff;unicode-bidi:plaintext'},String(v==null||v===''?'—':v))))));
  return h('div',{style:'display:flex;align-items:flex-start;justify-content:space-between;gap:16px;direction:ltr;border-bottom:3px solid #17365b;padding-bottom:9px;margin-bottom:10px;min-height:78px'},left,h('div',{style:'flex:1;min-width:0'},table));
}
const analysisDateRange=(from,to)=>from&&to?`${fmtDate(from)} – ${fmtDate(to)}`:from?`${L('From','من')} ${fmtDate(from)}`:to?`${L('To','إلى')} ${fmtDate(to)}`:L('All available dates','كل الفترات المتاحة');

/* ===== "Who performed better?" section of the customer-vs-factory comparison report (v33) ===== */
const cmpN=x=>{const v=Number(x);return isFinite(v)?v:0},cmpSum=a=>a.reduce((s,x)=>s+cmpN(x),0);
const CMP_SEVS=['critical','major','minor'],CMP_SEVN={critical:['Critical','حرج'],major:['Major','رئيسي'],minor:['Minor','ثانوي']};
function cmpAnalyse(rec){
  const fac=rec.fac,cus=rec.cus||{},rows=rec.defRows||[],cd=rec.cusDefs||[],f1=x=>x.toFixed(1);
  const caught=rows.filter(r=>r.fd&&r.cd),missed=rows.filter(r=>!r.fd&&r.cd),facOnly=cd.length?rows.filter(r=>r.fd&&!r.cd):[],sevGap=rows.filter(r=>r.st==='sev');
  const fS=cmpN(fac.sampleSize),cS=cmpN(cus.sampleSize),fTot=cmpSum((fac.defs||[]).map(d=>d.count)),cTot=cmpSum(cd.map(d=>d.count));
  const fRate=fS>0?fTot/fS*100:null,cRate=cS>0&&cd.length?cTot/cS*100:null,types=caught.length+missed.length;
  const detType=types?caught.length/types*100:null,detPcs=cTot?cmpSum(caught.map(r=>Math.min(cmpN(r.fd.count),cmpN(r.cd.count))))/cTot*100:null;
  const hi=missed.filter(r=>r.cd.severity==='critical'||r.cd.severity==='major');
  const level=!cd.length?'na':hi.length?'bad':missed.length?'warn':'ok';
  let strict=null;if(fRate!=null&&cRate!=null){const q=cRate>0?fRate/cRate:(fRate>0?9:1);strict=q>=1.15?'stricter':q<=0.85?'lenient':'similar'}
  const fa=fRate!=null?f1(fRate):'',ca=cRate!=null?f1(cRate):'';
  const head={ok:['The factory inspection recorded every defect type reported by the customer.','فحص المصنع سجّل كل أنواع العيوب التي ذكرها العميل.'],
    warn:[`The factory recorded ${caught.length} of ${types} defect types reported by the customer; ${missed.length} minor type(s) were not recorded.`,`سجّل المصنع ${caught.length} من ${types} نوع عيب ذكرها العميل، و${missed.length} نوع ثانوي لم يُسجَّل.`],
    bad:[`${hi.length} major/critical defect type(s) found by the customer were not recorded by the factory.`,`${hi.length} نوع عيب رئيسي/حرج وجدها العميل لم يسجّلها المصنع.`],
    na:['Customer defect details were not entered, so detection could not be assessed.','لم تُدخل تفاصيل عيوب العميل، لذلك تعذّر تقييم الرصد.']}[level];
  const rate=strict==='stricter'?[`The factory inspection was stricter: ${fa} vs ${ca} defective pieces per 100 inspected.`,`فحص المصنع كان أشد: ${fa} مقابل ${ca} قطعة معيبة لكل 100 قطعة مفحوصة.`]
    :strict==='lenient'?[`The customer found more defects per 100 pieces (${ca} vs ${fa} at the factory).`,`العميل وجد عيوباً أكثر لكل 100 قطعة (${ca} مقابل ${fa} عند المصنع).`]
    :strict==='similar'?[`Defect rates are similar (${fa} vs ${ca} per 100 pieces).`,`نسب العيوب متقاربة (${fa} مقابل ${ca} لكل 100 قطعة).`]:['',''];
  const fo=facOnly.length?[`The factory also caught ${facOnly.length} defect type(s) that the customer did not report.`,`كما رصد المصنع ${facOnly.length} نوع عيب لم يذكرها العميل.`]:['',''];
  const sg=sevGap.length?[`${sevGap.length} defect(s) were classified at a different severity by the customer.`,`${sevGap.length} عيب صنّفه العميل بخطورة مختلفة.`]:['',''];
  const facBy={},cusBy={},hasF=cd.length||['Critical','Major','Minor'].some(c=>cus['found'+c]!==''&&cus['found'+c]!=null);
  CMP_SEVS.forEach(s=>{const C=s[0].toUpperCase()+s.slice(1);facBy[s]=cmpN(fac.cats&&fac.cats[s]&&fac.cats[s].found);cusBy[s]=cd.length?cmpSum(cd.filter(d=>d.severity===s).map(d=>d.count)):cmpN(cus['found'+C])});
  return{caught,missed,facOnly,sevGap,fRate,cRate,types,detType,detPcs,level,strict,headEn:head[0],headAr:head[1],rateEn:rate[0],rateAr:rate[1],foEn:fo[0],foAr:fo[1],sgEn:sg[0],sgAr:sg[1],facBy,cusBy,hasCus:!!hasF,
    missedPcs:cmpSum(missed.map(r=>r.cd.count)),facOnlyPcs:cmpSum(facOnly.map(r=>r.fd.count)),cd}}
function cmpVerdictBlocks(rec,A){
  const NAVY='#1f4e79',SEVC={critical:'#b91c1c',major:'#c2410c',minor:'#64748b'};
  const LV={ok:['STRONG','قوي','#15803d','#ecfdf3'],warn:['ACCEPTABLE','مقبول','#b45309','#fffbeb'],bad:['NEEDS ATTENTION','يحتاج مراجعة','#b91c1c','#fef2f2'],na:['NOT ASSESSED','غير مُقيَّم','#475569','#f1f5f9']}[A.level];
  const bi=(en,ar,st)=>h('div',{style:st||''},en,h('div',{dir:'rtl',style:'font-size:8.5px;color:#64748b;font-weight:400;text-align:left;margin-top:1px'},ar));
  const out=[],parts=(rec.fac&&rec.fac.parts)||[];
  if(parts.length>1){const th=['PO / Order','Factory result','Inspection date','Sample'];
    out.push({est:60+21*parts.length,nodes:[h('div',{class:'cmp-h'},cmpBi('Orders included in this comparison','الطلبيات المشمولة في المقارنة')),
      h('table',{class:'cmp-t'},h('thead',{},h('tr',{},th.map(x=>h('th',{},x)))),h('tbody',{},parts.map(x=>h('tr',{},h('td',{style:'font-weight:700'},x.orderNo),h('td',{},cmpDisp('result',x.result,true)),h('td',{},cmpDisp('date',x.date)),h('td',{},String(x.sampleSize||'—'))))))]})}
  /* 1 — title, verdict and three key figures */
  const title=h('div',{class:'cmp-h',style:'font-size:13px;margin:12px 0 6px;border-bottom:2px solid '+NAVY+';padding-bottom:3px'},cmpBi('Performance Verdict — Who Performed Better?','الحكم على الأداء — مين الأفضل؟'));
  const verdict=h('div',{style:`display:flex;gap:12px;align-items:stretch;background:${LV[3]};border:1px solid ${LV[2]};border-left:6px solid ${LV[2]};border-radius:6px;padding:9px 12px`},
    h('div',{style:`min-width:112px;display:flex;flex-direction:column;justify-content:center;border-right:1px solid ${LV[2]};padding-right:12px`},h('div',{style:'font-size:8px;letter-spacing:.6px;color:#64748b'},'FACTORY INSPECTION'),h('div',{style:`font-size:15px;font-weight:800;color:${LV[2]};line-height:1.15;margin-top:2px`},LV[0]),h('div',{dir:'rtl',style:`font-size:10px;color:${LV[2]};text-align:left;margin-top:1px`},LV[1])),
    h('div',{style:'flex:1;min-width:0;font-size:10px;line-height:1.35;color:#0f172a'},bi(A.headEn,A.headAr,'font-weight:700;font-size:11px'),A.rateEn?h('div',{style:'margin-top:5px'},bi(A.rateEn,A.rateAr)):null));
  const card=(en,ar,...kids)=>h('div',{style:'border:1px solid #d7dee7;border-radius:6px;padding:8px 10px;background:#fff;min-width:0'},h('div',{style:'font-size:8.5px;letter-spacing:.4px;color:#64748b;text-transform:uppercase'},en),h('div',{dir:'rtl',style:'font-size:8.5px;color:#94a3b8;text-align:left;margin-bottom:3px'},ar),...kids);
  const mx=Math.max(A.fRate||0,A.cRate||0,0.0001);
  const bar=(lab,v,col)=>h('div',{style:'margin-top:5px'},h('div',{style:'display:flex;justify-content:space-between;font-size:9.5px'},h('span',{},lab),h('b',{style:'color:#0f172a'},v==null?'—':v.toFixed(1))),h('div',{style:'height:6px;background:#eef2f6;border-radius:3px;margin-top:2px'},h('div',{style:`height:6px;border-radius:3px;background:${col};width:${v==null?0:Math.max(3,v/mx*100)}%`})));
  const tp=(n,pcs)=>A.level==='na'?'—':n?`${n} type${n>1?'s':''} · ${pcs} pcs`:'0';
  const row2=(col,en,ar,v)=>h('div',{style:'display:flex;justify-content:space-between;align-items:center;margin-top:5px;font-size:9.5px;gap:6px'},h('span',{style:'min-width:0'},en,h('div',{dir:'rtl',style:'color:#94a3b8;font-size:8.5px;text-align:left'},ar)),h('b',{style:`color:${col};font-size:11px;white-space:nowrap`},v));
  const kpis=h('div',{style:'display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-top:8px'},
    card('Defects per 100 pieces','العيوب لكل 100 قطعة',bar('Factory / المصنع',A.fRate,NAVY),bar('Customer / العميل',A.cRate,'#94a3b8')),
    card('Detection rate','نسبة الرصد',h('div',{style:`font-size:24px;font-weight:800;color:${LV[2]};line-height:1.1`},A.detType==null?'—':Math.round(A.detType)+'%'),
      h('div',{style:'font-size:9px;color:#475569;margin-top:2px'},A.types?`${A.caught.length} of ${A.types} customer defect types were also recorded by the factory`:'No customer defect list'),
      A.detPcs!=null?h('div',{style:'font-size:8.5px;color:#94a3b8;margin-top:2px'},`By pieces: ${Math.round(A.detPcs)}%`):null),
    card('Escaped vs caught early','هروب مقابل رصد مبكر',row2(A.level==='na'?'#94a3b8':A.missed.length?'#b91c1c':'#15803d','Missed by factory','هربت من المصنع',tp(A.missed.length,A.missedPcs)),row2(A.level==='na'?'#94a3b8':'#1f4e79','Caught only by factory','رصدها المصنع فقط',tp(A.facOnly.length,A.facOnlyPcs))));
  out.push({est:250,nodes:[title,verdict,kpis]});
  /* 2 — severity breakdown */
  const rd=(f,c)=>{if(!A.hasCus)return['—','#94a3b8'];return c>f?['Customer found more','#b91c1c']:c<f?['Factory found more',NAVY]:['Same','#15803d']};
  const sevRows=CMP_SEVS.map(s=>[CMP_SEVN[s],A.facBy[s],A.cusBy[s],s]);
  const totF=cmpSum(CMP_SEVS.map(s=>A.facBy[s])),totC=cmpSum(CMP_SEVS.map(s=>A.cusBy[s]));
  const trs=[...sevRows.map(([n,f,c,s])=>[bi(n[0],n[1]),f,c,s]),[h('b',{},'Total / الإجمالي'),totF,totC,null]].map(([lab,f,c,s])=>{const r=rd(f,c),d=c-f;
    return h('tr',{},h('td',{style:s?`border-left:3px solid ${SEVC[s]}`:'font-weight:700'},lab),h('td',{style:'text-align:center'},String(f)),h('td',{style:'text-align:center'},A.hasCus?String(c):'—'),h('td',{style:'text-align:center'},A.hasCus?(d>0?'+'+d:String(d)):'—'),h('td',{style:`color:${r[1]};font-weight:700`},r[0]))});
  out.push({est:165,nodes:[h('div',{class:'cmp-h'},cmpBi('Severity breakdown','تفصيل حسب الخطورة')),h('table',{class:'cmp-t'},h('thead',{},h('tr',{},[['Severity / الخطورة','28%'],['Factory found / المصنع','18%'],['Customer found / العميل','18%'],['Difference / الفرق','14%'],['Reading / القراءة','22%']].map(c=>h('th',{style:'width:'+c[1]},c[0])))),h('tbody',{},trs))]});
  /* 3 — what escaped / what was caught early */
  const li=(name,sub,sev,count)=>h('div',{style:'display:flex;gap:6px;align-items:baseline;border-bottom:1px solid #eef2f6;padding:3px 0;font-size:9.5px'},h('span',{style:`color:${SEVC[sev]||'#64748b'};font-size:8px;font-weight:700;min-width:42px`},sev?CMP_SEVN[sev][0].toUpperCase():'—'),h('span',{style:'flex:1;min-width:0'},name,sub?h('span',{dir:'rtl',style:'color:#94a3b8;font-size:8.5px;margin:0 6px'},sub):null),h('b',{},String(count)));
  const lst=(en,ar,col,items,mk)=>h('div',{style:`border:1px solid #d7dee7;border-top:3px solid ${col};border-radius:6px;padding:7px 10px;min-width:0`},h('div',{style:`font-size:10px;font-weight:700;color:${col}`},en),h('div',{dir:'rtl',style:'font-size:8.5px;color:#94a3b8;text-align:left;margin-bottom:3px'},ar),
    items.length?[...items.slice(0,6).map(mk),items.length>6?h('div',{style:'font-size:8.5px;color:#64748b;padding-top:3px'},`+ ${items.length-6} more`):null]:h('div',{style:`font-size:9.5px;color:${A.level==='na'?'#64748b':'#15803d'};padding:4px 0`},A.level==='na'?'Not available — customer list not entered / غير متاح':'None / لا يوجد'));
  const nRows=Math.min(6,Math.max(A.missed.length,A.facOnly.length,1))+(Math.max(A.missed.length,A.facOnly.length)>6?1:0);
  out.push({est:70+19*nRows,nodes:[h('div',{style:'display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:8px'},
    lst('Missed by the factory — found only by the customer','هربت من المصنع — وجدها العميل فقط','#b91c1c',A.missed,r=>li(r.cd.name,'',r.cd.severity,r.cd.count)),
    lst('Caught only by the factory','رصدها المصنع فقط','#1f4e79',A.facOnly,r=>li(r.fd.nameEn||r.fd.nameAr,r.fd.nameEn?r.fd.nameAr:'',r.fd.severity,r.fd.count)))]});
  /* 4 — conclusion */
  const en=[A.headEn,A.rateEn,A.foEn,A.sgEn].filter(Boolean).join(' '),ar=[A.headAr,A.rateAr,A.foAr,A.sgAr].filter(Boolean).join(' ');
  out.push({est:92,nodes:[h('div',{style:`margin-top:10px;border:1px solid #d7dee7;border-left:5px solid ${LV[2]};border-radius:6px;padding:8px 12px;background:#fafbfd`},h('div',{style:`font-size:10px;font-weight:800;color:${LV[2]};letter-spacing:.4px`},'CONCLUSION  ·  الخلاصة'),h('div',{style:'font-size:10px;line-height:1.4;color:#0f172a;margin-top:3px'},en),h('div',{dir:'rtl',style:'font-size:10px;line-height:1.45;color:#334155;margin-top:3px;text-align:left'},ar))]});
  return out}
async function cmpBuildPages(rec,imgs,stage){
  const pages=[],sm=rec.summary,fac=rec.fac;let page=null;
  const room=()=>{const top=page.getBoundingClientRect().top;let m=0;[...page.children].forEach(c=>{m=Math.max(m,c.getBoundingClientRect().bottom-top)});return CMP_BOTTOM-m};
  const nextPage=cont=>{page=h('div',{class:'rpage cmp-page',dir:'ltr'});stage.append(page);pages.push(page);if(cont)page.append(cmpLogo());
    if(cont)page.append(h('div',{class:'cmp-run'},`${rec.id} · Order ${rec.orderNo}${cont==='appendix'?' · Appendix / ملحق':' — continued / تابع'}`));return page};
  const addTable=(title,cols,items,mkRow,empty)=>{let tbl,tb;
    const open=cont=>{page.append(h('div',{class:'cmp-h'},title+(cont?' (cont.)':'')));tbl=h('table',{class:'cmp-t'});
      tbl.append(h('thead',{},h('tr',{},cols.map(c=>h('th',{style:'width:'+c[1]},c[0])))));tb=h('tbody');tbl.append(tb);page.append(tbl)};
    if(room()<130)nextPage(true);if(!items.length){page.append(h('div',{class:'cmp-h'},title),h('p',{style:'font-size:10px;color:#64748b;margin:2px 0 8px'},empty||'—'));return}
    open(false);items.forEach(it=>{const tr=mkRow(it);tb.append(tr);if(room()<0){tb.removeChild(tr);nextPage(true);open(true);tb.append(tr)}})};
  nextPage(false);
  const resTxt=fac.result==='pending'?'PENDING':fac.result.toUpperCase();
  page.append(analysisReportHeader('CUSTOMER vs FACTORY INSPECTION REPORT COMPARISON',[[L('Factory','المصنع'),S.settings.factoryName||'—'],[L('Customer','العميل'),rec.customer||'—'],[L('Period / dates','الفترة / التواريخ'),`${cmpDisp('date',fac.date,true)} · ${cmpDisp('date',rec.cus.date,true)}`],[L('Garment','القطعة'),gName(fac.garmentType)||'—'],[L('Model / Style','الموديل'),rec.model||fac.model||'—'],['PO / Order',rec.orderNo||'—'],[L('Factory result','نتيجة المصنع'),resTxt],[L('Customer result','نتيجة العميل'),rec.cus.result?rec.cus.result.toUpperCase():'—'],[L('Report date','تاريخ التقرير'),new Date().toLocaleDateString('en-GB')]]));
  const vs=sm.resultState,vcls=vs==='agree'?'cmp-v-ok':vs==='differ'?'cmp-v-bad':'cmp-v-na';
  page.append(h('div',{class:'cmp-verdict '+vcls},vs==='agree'?'RESULTS AGREE — النتيجتان متطابقتان':vs==='differ'?'RESULTS DIFFER — النتيجتان مختلفتان':'RESULT NOT COMPARED — لم تتم مقارنة النتيجة',
    h('small',{},` Factory: ${resTxt} · Customer: ${rec.cus.result?rec.cus.result.toUpperCase():'—'}`)));
  const met=(l,ar,v)=>h('div',{class:'cmp-met'},h('div',{},l,h('div',{dir:'rtl',style:'font-size:8px;text-align:left'},ar)),h('b',{},String(v)));
  page.append(h('div',{style:'display:grid;grid-template-columns:repeat(4,1fr);gap:7px;margin:8px 0'},met('Fields compared','حقول تمت مقارنتها',sm.compared),met('Matching','مطابقة',sm.match+sm.partial),met('Differences','اختلافات',sm.diff+sm.defDiff+sm.defFacOnly+sm.defCusOnly),met('Not available','غير متاحة',sm.na+sm.pend)));
  cmpVerdictBlocks(rec,cmpAnalyse(rec)).forEach(b=>{if(room()<b.est)nextPage(true);b.nodes.forEach(n=>page.append(n))});
  addTable('1. Field-by-field comparison / مقارنة الحقول',[['Field / الحقل','27%'],['Factory report / المصنع','24%'],['Customer report / العميل','24%'],['Status / الحالة','25%']],rec.rows,
    r=>h('tr',{},h('td',{},cmpBi(r.en,r.ar)),h('td',{},cmpDisp(r.type,r.f,true)),h('td',{},cmpDisp(r.type,r.c,true)),h('td',{},cmpStat(r.st,true))));
  const sevT={critical:'Critical',major:'Major',minor:'Minor'};
  addTable('2. Defect-by-defect comparison / مقارنة العيوب',[['Factory defect / عيب المصنع','25%'],['Sev.','8%'],['Count','7%'],['Customer defect / عيب العميل','25%'],['Sev.','8%'],['Count','7%'],['Status / الحالة','20%']],rec.defRows,
    r=>h('tr',{},h('td',{},r.fd?cmpBi(r.fd.nameEn,r.fd.nameAr):'—'),h('td',{},r.fd?sevT[r.fd.severity]||'—':'—'),h('td',{},r.fd?r.fd.count:'—'),h('td',{},r.cd?r.cd.name:'—'),h('td',{},r.cd?sevT[r.cd.severity]||'—':'—'),h('td',{},r.cd?r.cd.count:'—'),h('td',{},cmpStat(r.st,true))),
    'No defects recorded in either report. / لا توجد عيوب مسجلة في التقريرين.');
  page.append(h('p',{style:'font-size:8.5px;color:#64748b;margin:4px 0 0'},`Factory counts are by ${fac.basis==='occurrences'?'occurrences':'affected pieces'} (AQL plan basis). Customer counts are as entered from the customer report.`,h('div',{dir:'rtl',style:'text-align:left'},`أعداد المصنع حسب ${fac.basis==='occurrences'?'مرات الحدوث':'القطع المتأثرة'} (أساس خطة AQL)، وأعداد العميل كما أُدخلت من تقرير العميل.`)));
  if(rec.notes){if(room()<90)nextPage(true);page.append(h('div',{class:'cmp-h'},'3. Notes / ملاحظات'),h('div',{class:'cmp-notes'},rec.notes))}
  if(!rec.customerFile.hasText)page.append(h('p',{style:'font-size:8.5px;color:#b45309;margin:6px 0 0'},'The customer PDF had no readable text (scan/photo); customer values were entered manually.',h('div',{dir:'rtl',style:'text-align:left'},'ملف العميل بدون نص قابل للقراءة (مسح ضوئي/صورة)، وأُدخلت قيم العميل يدوياً.')));
  imgs.forEach((src,k)=>{nextPage('appendix');page.append(h('div',{class:'cmp-h'},`Customer report as uploaded — page ${k+1} of ${rec.customerFile.pages}${rec.customerFile.pages>imgs.length&&k===imgs.length-1?` (first ${imgs.length} pages shown; the full file is stored in the order archive)`:''}`));
    page.append(h('img',{src,style:`display:block;margin:6px auto 0;max-width:100%;max-height:${Math.floor(room())-10}px;object-fit:contain;border:1px solid #cbd5e1`}))});
  pages.forEach((p,k)=>p.append(h('div',{class:'cmp-foot'},h('span',{},'Quality Department · قسم الجودة'),h('span',{},rec.id),h('span',{},`Page ${k+1} / ${pages.length}`))));
  return pages}
async function cmpMakePdf(rec,imgs){
  if(!window.jspdf||!window.html2canvas)throw new Error('PDF library missing');
  const pdf=new window.jspdf.jsPDF({unit:'mm',format:'a4',orientation:'portrait',compress:true}),stage=h('div',{class:'stage',style:'position:fixed;left:-12000px;top:0;width:794px'});document.body.append(stage);
  try{try{await document.fonts.load("700 12px CalibriX");await document.fonts.load("400 12px CalibriX");await document.fonts.ready}catch(e){}
    const pages=await cmpBuildPages(rec,imgs,stage);await Promise.all([...stage.querySelectorAll('img')].map(im=>im.decode?im.decode().catch(()=>{}):null));await new Promise(r=>setTimeout(r,80));
    for(let k=0;k<pages.length;k++){const c=await window.html2canvas(pages[k],{scale:2,backgroundColor:'#ffffff',useCORS:true,logging:false});if(k)pdf.addPage();pdf.addImage(c.toDataURL('image/jpeg',.92),'JPEG',0,0,210,297,undefined,'FAST')}}
  finally{stage.remove()}
  return pdf.output('blob')}

/* ---------- the page: upload → choose order → review → compare → issue PDF & save to the order archive ---------- */
const cmpNewId=()=>{const d=new Date(),p=x=>String(x).padStart(2,'0');return`CMP-${String(d.getFullYear()).slice(2)}${p(d.getMonth()+1)}${p(d.getDate())}-${uid().toUpperCase()}`};
const cmpFileName=rec=>{const f=rec.fac||{},ps=(f.parts&&f.parts.length>1?f.parts.map(x=>x.orderNo):[rec.orderNo]).map(x=>String(x||'').replace(/^po[\s_-]*/i,'')).filter(Boolean),po=ps.length>3?ps.slice(0,3).join(' + ')+' (+'+(ps.length-3)+' more)':ps.join(' + ');
  return pdfJoin(['AQL Inspection',pdfSafe(rec.customer||f.customer,40),po?(ps.length>1?'POs ':'PO ')+po:'',pdfRound(Number(f.round)||1),pdfType(f.inspType),'Customer vs Factory Comparison'])+'.pdf'};
const cmpSaveBlob=(blob,name)=>{const a=h('a',{href:URL.createObjectURL(blob),download:name});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),4000)};
async function cmpShareBlob(blob,name){const f=new File([blob],name,{type:'application/pdf'});
  if(navigator.canShare&&navigator.canShare({files:[f]})){await navigator.share({files:[f],title:name});return true}
  cmpSaveBlob(blob,name);alert(L('Sharing files is not supported here. The PDF was downloaded; attach it manually.','المشاركة المباشرة غير مدعومة هنا. تم تحميل الـPDF؛ أرفقه يدوياً.'));return false}
function cmpOrders(){const m=new Map();
  S.ins.filter(i=>!isLineLike(i)&&['approved','rejected','pending_review'].includes(i.status)&&String(i.orderNo||'').trim()&&(isMgr()||mine(i))).forEach(i=>{const k=String(i.orderNo).trim();if(!m.has(k))m.set(k,[]);m.get(k).push(i)});
  m.forEach(a=>a.sort((x,y)=>rnd(y)-rnd(x)||(y.createdAt||0)-(x.createdAt||0)));return m}
const cmpBlankCus=()=>{const o={};CMP_FIELDS.forEach(f=>o[f[0]]='');return o};
let CMP_KEEP=null; /* keeps the work in progress when the language/theme is switched */
function cmpTable(rows,screen){const tb=h('tbody');
  rows.forEach(r=>tb.append(h('tr',{},h('td',{},L(r.en,r.ar)),h('td',{},cmpDisp(r.type,r.f)),h('td',{},cmpDisp(r.type,r.c)),h('td',{},cmpStat(r.st)))));
  return h('div',{class:'cmp-wrap'},h('table',{class:'cmp-t'},h('thead',{},h('tr',{},[L('Field','الحقل'),L('Factory report','تقرير المصنع'),L('Customer report','تقرير العميل'),L('Status','الحالة')].map(t=>h('th',{},t)))),tb))}
function cmpDefTable(defRows){const sevT=s=>s?L(...sevL[s]):'—',nm=fd=>S.lang==='ar'?(fd.nameAr||fd.nameEn):fd.nameEn;
  if(!defRows.length)return h('p',{class:'hint'},L('No defects recorded in either report.','لا توجد عيوب مسجلة في التقريرين.'));
  const tb=h('tbody');defRows.forEach(r=>tb.append(h('tr',{},h('td',{},r.fd?nm(r.fd):'—'),h('td',{},r.fd?sevT(r.fd.severity):'—'),h('td',{},r.fd?r.fd.count:'—'),h('td',{},r.cd?r.cd.name:'—'),h('td',{},r.cd?sevT(r.cd.severity):'—'),h('td',{},r.cd?r.cd.count:'—'),h('td',{},cmpStat(r.st)))));
  return h('div',{class:'cmp-wrap'},h('table',{class:'cmp-t'},h('thead',{},h('tr',{},[L('Factory defect','عيب المصنع'),L('Sev.','الخطورة'),L('Count','العدد'),L('Customer defect','عيب العميل'),L('Sev.','الخطورة'),L('Count','العدد'),L('Status','الحالة')].map(t=>h('th',{},t)))),tb))}
function vCompare(){
  if(!CMP_KEEP||CMP_KEEP.meId!==(S.me&&S.me.id))CMP_KEEP={meId:S.me&&S.me.id,blob:null,name:'',size:0,read:null,order:'',insId:'',cus:cmpBlankCus(),auto:[],defText:'',notes:'',savedId:null,created:null};
  const st=CMP_KEEP,orders=(st.sel=st.sel||[],cmpOrders()),pre=(()=>{try{return decodeURIComponent(ROUTE.split('/')[2]||'')}catch(e){return''}})();
  if(pre&&orders.has(pre)&&st.order!==pre){st.order=pre;st.insId='';st.sel=[];st.savedId=null;st.created=null}
  if(st.order&&!orders.has(st.order)){st.order='';st.insId=''}else if(st.order&&!orders.get(st.order).some(i=>i.id===st.insId))st.insId=orders.get(st.order)[0].id;
  const wrap=h('div',{class:'stack cmp-screen'}),selIns=()=>(orders.get(st.order)||[]).find(i=>i.id===st.insId)||null,selMany=()=>(st.sel||[]).map(id=>S.ins.find(x=>x.id===id)).filter(Boolean),multi=()=>selMany().length>1;
  const msg=h('p',{class:'hint',style:'overflow-wrap:anywhere'}),setMsg=(en,ar,cls)=>{msg.className=cls||'hint';msg.textContent=en?L(en,ar):''};
  const run=async(b,fn)=>{const t=b.textContent;b.disabled=true;b.textContent=L('Preparing…','جارٍ التجهيز…');try{await fn()}catch(e){alert(L('Failed: ','فشل: ')+(e&&e.message||e))}b.disabled=false;b.textContent=t};
  /* 1 — customer PDF */
  const fileInfo=h('div',{class:'hint'}),input=h('input',{type:'file',accept:'application/pdf,.pdf',style:'display:none',onChange:e=>{const f=e.target.files&&e.target.files[0];e.target.value='';if(f)onFile(f)}});
  const showFile=()=>{fileInfo.replaceChildren(...(st.blob?[h('b',{},st.name),` · ${(st.size/1048576).toFixed(1)} MB · ${st.read.pages} ${L('page(s)','صفحة')} · `,
    st.read.hasText?h('span',{class:'cmp-ok'},'✓ '+L('Text was read from the file; values below are suggestions — please review them.','تمت قراءة النص من الملف؛ القيم بالأسفل اقتراحات — راجعها قبل المقارنة.')):h('span',{class:'cmp-bad'},'⚠ '+L('No readable text (scan/photo). Enter the customer values manually; the pages are still attached to the PDF.','لا يوجد نص قابل للقراءة (مسح/صورة). أدخل قيم العميل يدوياً؛ وستُرفق الصفحات في الـPDF.'))]:[L('No file chosen yet.','لم يتم اختيار ملف بعد.')]))};
  const onFile=f=>run(pickBtn,async()=>{setMsg('Reading the PDF…','جارٍ قراءة الـPDF…');const r=await cmpReadPdf(f);const ex=cmpExtract(r.text);
    st.blob=r.blob;st.name=f.name;st.size=f.size;st.read=r;st.cus={...cmpBlankCus(),...ex.fields};st.auto=Object.keys(ex.fields).filter(k=>ex.fields[k]!=='');st.defText=cmpDefText(ex.defs);st.savedId=null;st.created=null;
    setMsg('');showFile();buildReview()});
  const pickBtn=h('button',{type:'button',class:'btn p',onClick:()=>input.click()},'📎 '+L('Upload customer report (PDF)','رفع تقرير العميل (PDF)'));
  /* 2 — order + factory report from the archive */
  const ordIn=h('input',{list:'cmp-orders',placeholder:L('Type or choose an order number','اكتب أو اختر رقم الطلبية'),autocomplete:'off',value:st.order}),
    ordList=h('datalist',{id:'cmp-orders'},[...orders.keys()].sort().map(k=>h('option',{value:k}))),facBox=h('div'),roundSel=h('select',{onChange:e=>{st.insId=e.target.value;st.savedId=null;st.created=null;showFactory();buildReview()}});
  const chooseOrder=v=>{st.sel=[];const key=[...orders.keys()].find(k=>norm(k)===norm(v))||'';if(key!==st.order){st.order=key;st.insId=key?orders.get(key)[0].id:'';st.savedId=null;st.created=null}if(key&&!st.insId)st.insId=orders.get(key)[0].id;showFactory();buildReview()};
  ordIn.addEventListener('change',()=>chooseOrder(ordIn.value.trim()));ordIn.addEventListener('input',()=>{if(orders.has(ordIn.value.trim()))chooseOrder(ordIn.value.trim())});
  const applySel=ids=>{const ins=ids.map(id=>S.ins.find(x=>x.id===id)).filter(Boolean);if(!ins.length)return;st.sel=ins.length>1?ins.map(x=>x.id):[];st.order=String(ins[0].orderNo).trim();st.insId=ins[0].id;st.savedId=null;st.created=null;ordIn.value=st.order;showFactory();buildReview();fillArchive()};
  const browseBtn=h('button',{type:'button',class:'btn p',style:'width:100%',onClick:()=>cmpPickSheet(st,orders,applySel)},'📁 '+L('Browse customer folders and pick one or more POs','تصفّح فولدرات العملاء واختر PO أو أكتر'));
  const showFactory=()=>{const list=orders.get(st.order)||[],i=selIns();
    if(multi()){const ms=selMany();facBox.replaceChildren(h('div',{class:'card item2',style:'display:block'},h('b',{},L('Selected orders','الطلبيات المختارة')+' ('+ms.length+')'),' · '+(ms[0].customer||''),
      h('div',{class:'list',style:'margin-top:6px'},ms.map(x=>{const f=cmpFacSnap(x);return h('div',{class:'row',style:'gap:6px;align-items:center;justify-content:space-between;border-bottom:1px solid #e5edf5;padding:5px 0'},h('div',{style:'min-width:0'},h('b',{},x.orderNo),h('div',{class:'hint'},`${x.id} · ${gName(x.garmentType)} · ${cmpDisp('date',f.date)} · ${L('Inspection','فحص')} ${rnd(x)}`)),h('span',{class:'badge '+x.status},cmpDisp('result',f.result)),h('button',{type:'button',class:'btn s d','aria-label':L('Remove','إزالة'),onClick:()=>applySel(st.sel.filter(id=>id!==x.id))},'✕'))})),
      h('p',{class:'hint'},L('The factory side is the total of these orders (quantities, samples and defects).','جانب المصنع هو مجموع هذه الطلبيات (الكميات والعينات والعيوب).')),
      ms.some(x=>x.status==='pending_review')?h('p',{class:'warn'},L('Some of these reports are still pending review, so their results are not final.','بعض هذه التقارير ما زالت بانتظار المراجعة، لذا نتائجها غير نهائية.')):null));return}
    if(!i){facBox.replaceChildren(ordIn.value.trim()?h('p',{class:'warn'},L('No submitted or completed factory report was found for this order number in the archive.','لا يوجد تقرير مصنع مُرسل أو مكتمل بهذا الرقم في الأرشيف.')):h('p',{class:'hint'},L('Choose an order to retrieve the factory report from the archive.','اختر طلبية لاسترجاع تقرير المصنع من الأرشيف.')));return}
    roundSel.replaceChildren(...list.map(x=>h('option',{value:x.id,selected:x.id===st.insId},`${L('Inspection','فحص')} ${rnd(x)} · ${x.id} · ${stL(x.status)}`)));roundSel.value=st.insId;
    const f=cmpFacSnap(i);
    facBox.replaceChildren(h('div',{class:'card item2',style:'display:block'},h('b',{},i.id),' · '+i.orderNo,h('div',{class:'hint'},`${i.customer||''} · ${i.model||''} · ${gName(i.garmentType)} · ${i.inspectorName||''} · ${cmpDisp('date',f.date)}`),
      h('div',{class:'row wrap',style:'margin:6px 0'},h('span',{class:'badge '+i.status},stL(i.status)),h('span',{class:'badge'},L('Result','النتيجة')+': '+cmpDisp('result',f.result)),h('span',{class:'badge'},L('Inspection no. ','عدد الفحص ')+f.round),h('a',{class:'btn s',href:'#/report/'+i.id},'📄 '+L('Open factory report','فتح تقرير المصنع'))),
      list.length>1?h('label',{},L('Several inspections exist for this order — choose the one to compare','يوجد أكثر من فحص لهذه الطلبية — اختر الفحص المراد مقارنته'),roundSel):null,
      i.status==='pending_review'?h('p',{class:'warn'},L('This report is still pending review, so its result is not final.','هذا التقرير ما زال بانتظار المراجعة، لذا نتيجته غير نهائية.')):null))};
  /* 3 — customer values (suggested from the PDF, editable) */
  const reviewBox=h('div'),outBox=h('div'),archBox=h('div',{class:'list'});let redrawT=null;
  const later=()=>{clearTimeout(redrawT);redrawT=setTimeout(recompute,200)};
  const fieldInput=([key,type,en,ar])=>{const sync=v=>{st.cus[key]=v;st.auto=st.auto.filter(k=>k!==key);lab.classList.remove('cmp-auto');later()};let el;
    if(type==='date')el=h('input',{type:'date',value:st.cus[key]||'',onInput:e=>sync(e.target.value)});
    else if(type==='type')el=h('select',{onChange:e=>sync(e.target.value)},[['',L('— not stated —','— غير مذكور —')],['final',L('Final Inspection','فحص نهائي')],['prefinal',L('Pre-Final Inspection','فحص ما قبل النهائي')]].map(([v,t])=>h('option',{value:v,selected:st.cus[key]===v},t)));
    else if(type==='result')el=h('select',{onChange:e=>sync(e.target.value)},[['',L('— not stated —','— غير مذكور —')],['pass',L('PASS / Accepted','مقبول (PASS)')],['fail',L('FAIL / Rejected','مرفوض (FAIL)')]].map(([v,t])=>h('option',{value:v,selected:st.cus[key]===v},t)));
    else el=h('input',{value:st.cus[key]||'',inputmode:type==='num'||type==='aql'?'decimal':null,onInput:e=>sync(e.target.value)});
    const lab=h('label',{class:st.auto.includes(key)?'cmp-auto':''},L(en,ar),el);return lab};
  const buildReview=()=>{const i=selIns();if(!st.blob||!i){reviewBox.replaceChildren(h('p',{class:'hint'},L('Upload the customer PDF and choose the order to continue.','ارفع PDF العميل واختر الطلبية للمتابعة.')));outBox.replaceChildren();return}
    const defTa=h('textarea',{rows:6,placeholder:L('Defect name | critical/major/minor | count','اسم العيب | حرج/رئيسي/ثانوي | العدد'),onInput:e=>{st.defText=e.target.value;later()}}),notesTa=h('textarea',{rows:3,placeholder:L('Optional notes to print on the comparison report','ملاحظات اختيارية تُطبع في تقرير المقارنة'),onInput:e=>{st.notes=e.target.value;later()}});
    defTa.value=st.defText;notesTa.value=st.notes;
    reviewBox.replaceChildren(h('div',{class:'card form'},h('h3',{},'3. '+L('Customer report values — review and correct','قيم تقرير العميل — راجعها وصحّحها')),
      h('p',{class:'hint'},L('Highlighted fields were suggested automatically from the PDF text and may be wrong. Leave a field empty if the customer report does not state it.','الحقول المميّزة اقترحها البرنامج من نص الـPDF وقد تكون خاطئة. اترك الحقل فارغاً إذا لم يذكره تقرير العميل.')),
      h('div',{class:'cmp-grid'},CMP_FIELDS.slice(0,10).map(fieldInput)),h('h4',{},L('AQL limits and defects found','حدود AQL والعيوب الموجودة')),h('div',{class:'cmp-grid'},CMP_FIELDS.slice(10).map(fieldInput)),
      h('label',{},L('Defects listed in the customer report (one per line: name | severity | count)','العيوب المذكورة في تقرير العميل (سطر لكل عيب: الاسم | الخطورة | العدد)'),defTa),
      h('label',{},L('Notes','ملاحظات'),notesTa),
      h('details',{},h('summary',{},L('Text read from the customer PDF','النص المقروء من PDF العميل')),h('pre',{class:'cmp-raw'},st.read.hasText?st.read.text.slice(0,8000):L('(no text layer)','(لا توجد طبقة نصية)')))));
    recompute()};
  const buildRec=()=>{const fac=multi()?cmpFacMerge(selMany().map(cmpFacSnap)):cmpFacSnap(selIns()),cus={...st.cus};CMP_FIELDS.forEach(([k,t])=>{if(t==='num')cus[k]=cmpNumber(cus[k]);else if(t==='aql')cus[k]=cmpAqlNorm(cus[k]);else cus[k]=String(cus[k]||'').trim()});
    const defs=cmpParseDefs(st.defText),rows=cmpCompare(fac,cus),defRows=cmpMatchDefects(fac.defs,defs);
    return{id:st.savedId||cmpNewId(),createdAt:st.created||Date.now(),createdBy:(S.me&&S.me.name)||'',createdById:(S.me&&S.me.id)||'',orderNo:fac.orderNo,customer:fac.customer,model:fac.model,inspectionId:fac.id,inspectionIds:fac.ids||[fac.id],
      fac,cus,cusDefs:defs,notes:st.notes.trim(),rows,defRows,summary:cmpSummary(rows,defRows),customerFile:{name:st.name,size:st.size,pages:st.read.pages,hasText:st.read.hasText}}};
  /* 4 — comparison result and actions */
  const recompute=()=>{if(!st.blob||!selIns())return;const rec=buildRec(),sm=rec.summary,chip=(t,c)=>h('span',{class:'badge '+(c||'')},t);
    const rs=sm.resultState,orderRow=rec.rows.find(r=>r.key==='orderNo');
    const issueBtn=h('button',{type:'button',class:'btn p pdf-dl',onClick:e=>run(e.currentTarget,async()=>{const r=buildRec(),blob=await cmpMakePdf(r,st.read.imgs);
        await DB.put('comparisons',r);await DB.put('cmpfiles',{id:r.id,customerPdf:st.blob,resultPdf:blob,pageImgs:st.read.imgs});st.savedId=r.id;st.created=r.createdAt;
        await audit('comparison_saved',r.id,{order:r.orderNo,inspection:r.inspectionId});cmpSaveBlob(blob,cmpFileName(r));setMsg('Comparison saved to the order archive and the PDF was downloaded: '+r.id,'تم حفظ المقارنة في أرشيف الطلبية وتنزيل الـPDF: '+r.id,'ok');await fillArchive();recompute()})},'📄 '+L(st.savedId?'Update PDF & saved comparison':'Issue PDF & save to order archive',st.savedId?'تحديث الـPDF والمقارنة المحفوظة':'إصدار PDF وحفظ في أرشيف الطلبية')),
      shareBtn=h('button',{type:'button',class:'btn pdf-wa',onClick:e=>run(e.currentTarget,async()=>{const r=buildRec(),blob=await cmpMakePdf(r,st.read.imgs);await DB.put('comparisons',r);await DB.put('cmpfiles',{id:r.id,customerPdf:st.blob,resultPdf:blob,pageImgs:st.read.imgs});st.savedId=r.id;st.created=r.createdAt;
        await audit('comparison_saved',r.id,{order:r.orderNo,inspection:r.inspectionId});await cmpShareBlob(blob,cmpFileName(r));await fillArchive();recompute()})},'📤 '+L('Save & share (WhatsApp)','حفظ ومشاركة (واتساب)'));
    outBox.replaceChildren(h('div',{class:'card'},h('h3',{},'4. '+L('Comparison result','نتيجة المقارنة')),
      orderRow&&orderRow.st==='diff'?h('p',{class:'warn'},'⚠ '+L('The order/PO number in the customer report does not match the selected order. Make sure you chose the right order.','رقم الطلبية/PO في تقرير العميل لا يطابق الطلبية المختارة. تأكد أنك اخترت الطلبية الصحيحة.')):null,
      h('div',{class:'row wrap'},chip((rs==='agree'?'✓ ':rs==='differ'?'✗ ':'— ')+(rs==='agree'?L('Results agree','النتيجتان متطابقتان'):rs==='differ'?L('Results differ','النتيجتان مختلفتان'):L('Result not compared','لم تتم مقارنة النتيجة')),rs==='agree'?'approved':rs==='differ'?'rejected':''),
        chip(L('Compared','تمت مقارنتها')+': '+sm.compared),chip('✓ '+(sm.match+sm.partial)),chip('✗ '+sm.diff),chip('— '+(sm.na+sm.pend))),
      h('h4',{},L('Field-by-field','مقارنة الحقول')),cmpTable(rec.rows),h('h4',{},L('Defect-by-defect','مقارنة العيوب')),cmpDefTable(rec.defRows),
      h('p',{class:'hint'},L('Factory counts follow the AQL plan basis ('+(rec.fac.basis==='occurrences'?'occurrences':'affected pieces')+'). Defects are matched by name similarity — check the pairs.','أعداد المصنع حسب أساس خطة AQL ('+(rec.fac.basis==='occurrences'?'مرات الحدوث':'القطع المتأثرة')+'). تُطابَق العيوب بتشابه الاسم — راجع الأزواج.')),
      h('div',{class:'row wrap'},h('div',{class:'pdf-actions',style:'flex:1 1 100%'},issueBtn,shareBtn),h('button',{type:'button',class:'btn',onClick:()=>{if(confirm(L('Start a new comparison? Unsaved values will be cleared.','بدء مقارنة جديدة؟ ستُمسح القيم غير المحفوظة.'))){CMP_KEEP=null;render()}}},'➕ '+L('New comparison','مقارنة جديدة'))),msg))};
  /* order archive of saved comparisons */
  const fillArchive=async()=>{let all=[];try{all=(await DB.all('comparisons')).sort((a,b)=>b.createdAt-a.createdAt)}catch(e){}
    const list=st.order?all.filter(c=>norm(c.orderNo)===norm(st.order)||(c.fac&&c.fac.parts&&c.fac.parts.some(x=>norm(x.orderNo)===norm(st.order)))):all;
    const items=list.map(c=>h('div',{class:'card item2',style:'display:block'},h('b',{},c.id),' · '+c.orderNo,h('div',{class:'hint'},`${c.customer||''} · ${c.model||''} · ${new Date(c.createdAt).toLocaleString()} · ${c.createdBy||''}`),
      h('div',{class:'row wrap',style:'margin:6px 0'},h('span',{class:'badge '+(c.summary.resultState==='agree'?'approved':c.summary.resultState==='differ'?'rejected':'')},c.summary.resultState==='agree'?L('Results agree','النتيجتان متطابقتان'):c.summary.resultState==='differ'?L('Results differ','النتيجتان مختلفتان'):L('Result not compared','لم تتم مقارنة النتيجة')),
        h('span',{class:'badge'},'✗ '+(c.summary.diff+c.summary.defDiff+c.summary.defFacOnly+c.summary.defCusOnly)),h('span',{class:'badge'},c.customerFile.name)),
      h('div',{class:'row wrap'},
        h('button',{type:'button',class:'btn s',onClick:e=>run(e.currentTarget,async()=>{const f=await DB.get('cmpfiles',c.id);if(!f||!f.resultPdf)throw new Error(L('PDF not found.','لم يُعثر على الـPDF.'));cmpSaveBlob(f.resultPdf,cmpFileName(c))})},'⬇ '+L('Comparison PDF','PDF المقارنة')),
        h('button',{type:'button',class:'btn s',onClick:e=>run(e.currentTarget,async()=>{const f=await DB.get('cmpfiles',c.id);if(!f||!f.resultPdf)throw new Error(L('PDF not found.','لم يُعثر على الـPDF.'));await cmpShareBlob(f.resultPdf,cmpFileName(c))})},'📤 '+L('Share','مشاركة')),
        h('button',{type:'button',class:'btn s',onClick:e=>run(e.currentTarget,async()=>{const f=await DB.get('cmpfiles',c.id);if(!f||!f.customerPdf)throw new Error(L('File not found.','لم يُعثر على الملف.'));cmpSaveBlob(f.customerPdf,c.customerFile.name||('customer-'+c.id+'.pdf'))})},'📎 '+L('Customer PDF','PDF العميل')),
        h('button',{type:'button',class:'btn s d',onClick:async()=>{if(!confirm(L('Delete comparison '+c.id+'? This cannot be undone.','حذف المقارنة '+c.id+'؟ لا يمكن التراجع.')))return;await DB.del('comparisons',c.id);await DB.del('cmpfiles',c.id);await audit('comparison_deleted',c.id,{order:c.orderNo});if(st.savedId===c.id){st.savedId=null;st.created=null}await fillArchive();recompute()}},'🗑 '+L('Delete','حذف')))));
    archBox.replaceChildren(h('div',{class:'card'},h('h3',{},'🗂 '+L(st.order?'Saved comparisons for order '+st.order:'Saved comparisons (all orders)','المقارنات المحفوظة'+(st.order?' للطلبية '+st.order:' (كل الطلبيات)'))),
      items.length?h('div',{class:'list'},items):h('p',{class:'hint'},L('No saved comparisons yet.','لا توجد مقارنات محفوظة بعد.'))))};
  wrap.append(h('div',{class:'card form'},h('h3',{},'1. '+L('Customer inspection report (PDF)','تقرير فحص العميل (PDF)')),h('p',{class:'hint'},L('Choose the PDF from your phone (Files, Drive, WhatsApp downloads…).','اختر ملف الـPDF من الموبايل (الملفات، درايف، تحميلات واتساب…).')),input,h('div',{class:'row wrap'},pickBtn),fileInfo),
    h('div',{class:'card form'},h('h3',{},'2. '+L('Order number — factory report from the archive','رقم الطلبية — تقرير المصنع من الأرشيف')),browseBtn,ordIn,ordList,facBox),reviewBox,outBox,archBox);
  showFile();showFactory();buildReview();fillArchive();return wrap}

/* ---------- defect library ---------- */
const LIB_DEPTS={
 jacket:[['fabric_lining','Fabric & Lining Defects','عيوب القماش والبطانة'],['lining_prep','Lining Preparation','تحضيرات البطانة'],['shell_prep','Shell Preparation','تحضيرات الجسم'],['sleeve_prep','Sleeve Preparation','تحضيرات الكم'],['assembly','Assembly','التجميع'],['ironing','Ironing','المكاوي'],['packing','Packing','التعبئة']],
 trousers:[['fabric_lining','Fabric & Lining Defects','عيوب القماش والبطانة'],['preparation','Preparation','التحضيرات'],['assembly','Assembly','التجميع'],['ironing','Ironing','المكاوي'],['packing','Packing','التعبئة']],
 vest:[['fabric_lining','Fabric & Lining Defects','عيوب القماش والبطانة'],['lining_prep','Lining Preparation','تحضيرات البطانة'],['shell_prep','Shell Preparation','تحضيرات الجسم'],['assembly','Assembly','التجميع'],['ironing','Ironing','المكاوي'],['packing','Packing','التعبئة']],
 shorts:[['fabric_lining','Fabric & Lining Defects','عيوب القماش والبطانة'],['preparation','Preparation','التحضيرات'],['assembly','Assembly','التجميع'],['ironing','Ironing','المكاوي'],['packing','Packing','التعبئة']]
};
/* the department list now lives in the library: custom list saved in settings.libDepts, defaults above */
const libDepts=g=>{const c=S.settings&&S.settings.libDepts&&S.settings.libDepts[g];return Array.isArray(c)&&c.length?c:(LIB_DEPTS[g]||[])};
const libDeptLabel=(g,id)=>{const d=libDepts(g).find(x=>x[0]===id);return d?L(d[1],d[2]):L('Unassigned','غير مصنف')};
const libDeptName=d=>S.lang==='ar'?(d[2]||d[1]):(d[1]||d[2]);
const deptOfLib=(l,g)=>{if(!l)return'';const st=l.departmentByGarment&&l.departmentByGarment[g];if(st)return st;const ids=libDepts(g).map(x=>x[0]);let id=inferLibDept(l,g);if(!ids.includes(id))id=/_prep$/.test(id)&&ids.includes('preparation')?'preparation':(ids.includes('assembly')?'assembly':(ids[0]||''));return id};
const libDeptFields=(l,g)=>{const id=deptOfLib(l,g),d=libDepts(g).find(x=>x[0]===id);return d?{deptId:d[0],deptName:d[1],deptAr:d[2]}:{deptId:'',deptName:'',deptAr:''}};
const bi=(en,ar)=>{const a=(S.lang==='ar'?[ar,en]:[en,ar]).filter(Boolean);return a.length>1&&norm(a[0])===norm(a[1])?a[0]:a.join(' · ')};
async function saveLibDepts(g,list){S.settings.libDepts=S.settings.libDepts||{};S.settings.libDepts[g]=list;await DB.put('kv',S.settings);await audit('libdept_updated','settings',{garment:g});try{cloudAuto(true)}catch(e){}}
const inferLibDept=(d,g)=>{const n=norm((d.nameEn||'')+' '+(d.nameAr||''));
 if(/iron|press|crease|shine|mark/.test(n))return'ironing';
 if(/fold|pack|polybag|carton/.test(n))return'packing';
 if(/lining/.test(n)&&/seam|stitch|pucker|misalign|shape|length|open/.test(n))return'lining_prep';
 if(/sleeve|armhole|cuff/.test(n))return g==='jacket'?'sleeve_prep':(g==='vest'?'assembly':'preparation');
 if(g==='jacket'||g==='vest')if(/shell|collar|lapel|chest|shoulder|front|back|pocket|button|pad/.test(n))return'shell_prep';
 if(/fabric|color|shade|stain|oil|dust|dirt|needle|pen|cut fabric|wrong fabric/.test(n))return'fabric_lining';
 if(g==='trousers'||g==='shorts')if(/waist|zipper|zip|leg|hem|loop|fly|tack|dart|belt|pocket/.test(n))return'preparation';
 return'assembly';};
const blankDef=()=>({code:'',nameEn:'',nameAr:'',descEn:'',descAr:'',severity:'minor',garments:[...SINGLE],departmentByGarment:{},active:true,photos:[]});
const libActive=()=>!!(D&&EDIT.includes(D.status)&&Array.isArray(D.defs)&&(isMgr()||mine(D)));
async function libAddToReport(l){
 if(!libActive())return{ok:false,text:L('No open report. Open a draft inspection first (New Inspection or the archive), then come back here.','لا يوجد تقرير مفتوح. افتح مسودة فحص أولاً (فحص جديد أو الأرشيف) ثم ارجع هنا.')};
 const rg=garmentsOf(D.garmentType),cand=(l.garments&&l.garments.length?l.garments:SINGLE).filter(g=>rg.includes(g));
 const g=LIB_F.g&&cand.includes(LIB_F.g)?LIB_F.g:cand[0];
 if(!g)return{ok:false,text:L('This defect does not apply to the garment type of the open report.','هذا العيب لا ينطبق على نوع القطعة في التقرير المفتوح.')};
 const nm=S.lang==='ar'?(l.nameAr||l.nameEn):(l.nameEn||l.nameAr),ex=D.defs.find(x=>x.defectId===l.id&&x.garment===g);let n=1;
 if(ex){ex.pieces=(num(ex.pieces)||0)+1;ex.occurrences=(num(ex.occurrences)||0)+1;n=ex.occurrences}
 else{D.defs.push({id:'d_'+uid(8),garment:g,...libDeptFields(l,g),defectId:l.id,code:l.code,nameEn:l.nameEn,nameAr:l.nameAr,severity:l.severity,pieces:1,occurrences:1,description:'',photos:[],corrective:'',responsible:'',followUp:'none',reinspection:'',_open:false})}
 const x=structuredClone(D);x.defs.forEach(d=>{delete d._open});if(x.status==='draft')x.status='in_progress';x.updatedAt=Date.now();
 await DB.put('inspections',x);D.status=x.status;D.updatedAt=x.updatedAt;dirty=false;await loadAll();
 return{ok:true,text:'✔ '+L('Added "'+nm+'" to the report ('+gName(g)+')'+(n>1?' — count '+n:''),'تمت إضافة «'+nm+'» للتقرير ('+gName(g)+')'+(n>1?' — العدد '+n:''))}}
let LIB_F={g:'',dept:'',q:''},LIB_EDIT_SCROLL=null;
function vLib(){
 if(LE){const e=LE.d;e.departmentByGarment=e.departmentByGarment||{};const tg=g=>{e.garments=e.garments.includes(g)?e.garments.filter(x=>x!==g):[...e.garments,g];if(e.garments.includes(g)&&!e.departmentByGarment[g])e.departmentByGarment[g]=deptOfLib(e,g)};
  return h('div',{class:'card form'},h('h3',{},e.id?(S.lang==='ar'?e.nameAr:e.nameEn)||e.code:L('New defect','عيب جديد')),
   e.id&&e.updatedBy?h('p',{class:'hint'},L('Last edited by ','آخر تعديل بواسطة ')+e.updatedBy+(e.updatedAt?' · '+new Date(e.updatedAt).toLocaleString():'')):null,
   fld(L('English name','الاسم بالإنجليزية'),()=>e.nameEn,v=>e.nameEn=v),fld(L('Arabic name','الاسم بالعربية'),()=>e.nameAr,v=>e.nameAr=v,{dir:'rtl'}),
   h('label',{},L('Severity','التصنيف'),h('select',{value:e.severity,onChange:x=>e.severity=x.target.value},SEV.map(s=>h('option',{value:s,selected:e.severity===s},L(...sevL[s]))))),
   h('div',{class:'row wrap'},SINGLE.map(g=>h('label',{class:'chk'},h('input',{type:'checkbox',checked:e.garments.includes(g),onChange:()=>{tg(g);render()}}),gName(g))),h('label',{class:'chk'},h('input',{type:'checkbox',checked:e.active,onChange:x=>e.active=x.target.checked}),L('Active','مفعّل'))),
   ...e.garments.map(g=>h('label',{class:'libdept-edit'},gName(g)+' — '+L('Department','القسم'),h('select',{value:deptOfLib(e,g),onChange:x=>e.departmentByGarment[g]=x.target.value},libDepts(g).map(d=>h('option',{value:d[0]},L(d[1],d[2])))))),
   h('label',{},L('English description','الوصف بالإنجليزية'),h('textarea',{onInput:x=>e.descEn=x.target.value},e.descEn)),h('label',{},L('Arabic description','الوصف بالعربية'),h('textarea',{dir:'rtl',onInput:x=>e.descAr=x.target.value},e.descAr)),
   photoStrip(e.photos,i=>{e.photos.splice(i,1);render()},false,p=>{e.photos.push(p);render()}),LE.msg?h('p',{class:'err'},LE.msg):null,
   h('div',{class:'row'},h('button',{class:'btn p',onClick:saveDef},L('Save','حفظ')),h('button',{class:'btn',onClick:()=>{LE=null;render()}},L('Cancel','إلغاء'))))}
 const note=h('p',{class:'libnote'}),rc=id=>libActive()?D.defs.filter(x=>x.defectId===id).reduce((a,x)=>a+(num(x.occurrences)||1),0):0,chips=h('div',{class:'libchips'}),crumb=h('div',{class:'libcrumb'}),box=h('div',{class:'liblist'}),cnt=h('p',{class:'hint',style:'margin:6px 2px 0'});
 const gs=SINGLE,rank={critical:0,major:1,minor:2};
 const nm=d=>S.lang==='ar'?(d.nameAr||d.nameEn):(d.nameEn||d.nameAr),sub=d=>S.lang==='ar'?d.nameEn:d.nameAr;
 const sortD=(a,b)=>((rank[a.severity]??3)-(rank[b.severity]??3))||String(nm(a)).localeCompare(String(nm(b)));
 const msg=(t,ok)=>{note.textContent=t;note.className='libnote '+(ok?'ok':'warn')};
 const openAdd=()=>{const g=LIB_F.g,dp=LIB_F.dept;LIB_EDIT_SCROLL=captureScrollState();LE={d:{...blankDef(),garments:g?[g]:[...SINGLE],departmentByGarment:g&&dp&&dp!=='__none'?{[g]:dp}:{}}};render()};
 const addDept=async()=>{const g=LIB_F.g;if(!g)return msg(L('Pick a garment type first (Jacket, Trousers, Vest or Shorts), then add the department.','اختر نوع القطعة أولاً (جاكيت أو بنطلون أو فيست أو شورت) ثم أضف القسم.'));
  const ar=prompt(L('New department name in Arabic','اسم القسم الجديد بالعربي'));if(ar===null)return;const en=prompt(L('New department name in English','اسم القسم الجديد بالإنجليزي'));if(en===null)return;
  if(!ar.trim()||!en.trim())return msg(L('Both the Arabic and English names are required.','الاسم العربي والإنجليزي مطلوبان.'));
  const l=libDepts(g).map(x=>[...x]);if(l.some(x=>norm(x[2])===norm(ar)||norm(x[1])===norm(en)))return msg(L('A department with this name already exists.','يوجد قسم بنفس الاسم.'));
  l.push(['c_'+uid(6),en.trim(),ar.trim()]);await saveLibDepts(g,l);LIB_F.dept='';msg('✔ '+L('Department added to ','تمت إضافة القسم إلى ')+gName(g),true);fill()};
 const mvDept=async(g,i,dir)=>{const l=libDepts(g).map(x=>[...x]),j=i+dir;if(j<0||j>=l.length)return;[l[i],l[j]]=[l[j],l[i]];await saveLibDepts(g,l);fill()};
 const renDept=async(g,i)=>{const l=libDepts(g).map(x=>[...x]),d=l[i];const ar=prompt(L('Department name in Arabic','اسم القسم بالعربي'),d[2]);if(ar===null)return;const en=prompt(L('Department name in English','اسم القسم بالإنجليزي'),d[1]);if(en===null)return;if(!ar.trim()||!en.trim())return msg(L('Both the Arabic and English names are required.','الاسم العربي والإنجليزي مطلوبان.'));d[1]=en.trim();d[2]=ar.trim();await saveLibDepts(g,l);fill()};
 const delDept=async(g,i,n)=>{const l=libDepts(g).map(x=>[...x]),d=l[i];if(n>0)return msg(L('This department still has defects. Move or delete them first.','القسم فيه عيوب. انقلها أو امسحها أولاً.'));if(!confirm(L('Delete the department “'+d[1]+'”?','مسح القسم «'+d[2]+'»؟')))return;l.splice(i,1);await saveLibDepts(g,l);LIB_F.dept='';fill()};
 const emptyCard=()=>h('div',{class:'card empty'},h('h2',{},L('No defects found','لا توجد عيوب')),h('p',{class:'hint'},L('Try another search or add a new defect.','جرّب بحثاً آخر أو أضف عيباً جديداً.')));
 const defRow=(d,where)=>h('div',{class:'libitem sev-'+d.severity+(d.active?'':' off')},
  h('div',{class:'libname'},h('b',{dir:'auto'},nm(d)),sub(d)?h('span',{class:'libsub',dir:'auto'},sub(d)):null,h('span',{class:'hint'},[where,d.active?'':L('inactive','غير مفعّل'),(d.photos&&d.photos.length)?'📷 '+d.photos.length:''].filter(Boolean).join(' · '))),
  h('span',{class:'sevchip '+d.severity},L(...sevL[d.severity])),
  h('button',{type:'button',class:'btn s libedit','aria-label':L('Edit','تعديل'),onClick:()=>{LIB_EDIT_SCROLL=captureScrollState();LE={d:structuredClone(d)};render()}},'✏️'),
  h('button',{type:'button',class:'btn s d libdel','aria-label':L('Delete','مسح'),onClick:async()=>{if(!confirm(L('Delete the defect “'+nm(d)+'” from the library? Existing reports keep their own copy of it.','مسح العيب «'+nm(d)+'» من المكتبة؟ التقارير الموجودة بتحتفظ بنسختها منه.')))return;try{await DB.del('library',d.id);await audit('defect_deleted',d.id,{name:nm(d)});LIB_EDIT_SCROLL=captureScrollState();await loadAll();render();try{cloudAuto(true)}catch(x){}}catch(x){alert(L('Could not delete.','تعذر المسح.'))}}},'🗑'),
  h('button',{type:'button',class:'btn s p libadd'+(libActive()?'':' dim'),onClick:async e=>{const b=e.currentTarget;b.disabled=true;try{const r=await libAddToReport(d);msg(r.text,r.ok);fill()}catch(x){msg(L('Error: ','خطأ: ')+((x&&x.message)||x))}finally{b.disabled=false}}},libActive()&&rc(d.id)?'×'+rc(d.id)+' ＋':'＋ '+L('Add','إضافة')));
 const fill=()=>{
  chips.replaceChildren(...[['',L('All','الكل')],...gs.map(g=>[g,gName(g)])].map(([g,lb])=>h('button',{type:'button',class:'libchip'+(LIB_F.g===g?' on':''),onClick:()=>{LIB_F.g=g;LIB_F.dept='';fill()}},lb)));
  const g=LIB_F.g,q=norm(LIB_F.q),ds=g?libDepts(g):[],ids=ds.map(x=>x[0]),inG=S.lib.filter(d=>!g||(d.garments||[]).includes(g));
  crumb.replaceChildren();
  if(!g||q||LIB_F.dept){
   let r=inG.filter(d=>!q||norm((d.nameEn||'')+(d.nameAr||'')).includes(q));
   if(g&&LIB_F.dept&&!q){const dp=LIB_F.dept;r=r.filter(d=>dp==='__none'?!ids.includes(deptOfLib(d,g)):deptOfLib(d,g)===dp);const dd=ds.find(x=>x[0]===dp);
    crumb.replaceChildren(h('button',{type:'button',class:'btn libback',onClick:()=>{LIB_F.dept='';fill()}},'‹ '+gName(g)+' — '+L('all departments','كل الأقسام')),h('div',{class:'libcrumbtitle'},dd?libDeptName(dd):L('Unassigned','غير مصنف')),dp==='__none'?null:h('button',{type:'button',class:'btn p libaddhere',onClick:openAdd},'＋ '+L('Add defect in this department','إضافة عيب في هذا القسم')))}
   r.sort(sortD);cnt.textContent=r.length+' '+L('defects','عيب');
   box.replaceChildren(...(r.length?r.map(d=>defRow(d,!g?(d.garments||[]).map(gName).join(' · '):(q?libDeptLabel(g,deptOfLib(d,g)):''))):[emptyCard()]));
  }else{
   cnt.textContent=gName(g)+' — '+ds.length+' '+L('departments','أقسام');
   const cards=ds.map((d,i)=>{const n=inG.filter(x=>deptOfLib(x,g)===d[0]).length;return h('div',{class:'libdeptcard'},
    h('button',{type:'button',class:'libdeptmain',onClick:()=>{LIB_F.dept=d[0];fill()}},h('span',{class:'libname'},h('b',{},libDeptName(d)),h('span',{class:'libsub',dir:'auto'},S.lang==='ar'?d[1]:d[2])),h('span',{class:'libcount'},n),h('span',{class:'libchev'},S.lang==='ar'?'‹':'›')),
    h('div',{class:'libdeptacts'},h('button',{type:'button',class:'btn s','aria-label':'up',onClick:()=>mvDept(g,i,-1)},'↑'),h('button',{type:'button',class:'btn s','aria-label':'down',onClick:()=>mvDept(g,i,1)},'↓'),h('button',{type:'button',class:'btn s','aria-label':L('Rename','تعديل'),onClick:()=>renDept(g,i)},'✏️'),h('button',{type:'button',class:'btn s d','aria-label':L('Delete','مسح'),onClick:()=>delDept(g,i,n)},'🗑')))});
   const unk=inG.filter(x=>!ids.includes(deptOfLib(x,g)));
   if(unk.length)cards.push(h('div',{class:'libdeptcard'},h('button',{type:'button',class:'libdeptmain',onClick:()=>{LIB_F.dept='__none';fill()}},h('span',{class:'libname'},h('b',{},L('Unassigned','غير مصنف'))),h('span',{class:'libcount'},unk.length),h('span',{class:'libchev'},S.lang==='ar'?'‹':'›'))));
   box.replaceChildren(...cards)}
 };
 fill();
 const libPdfFile=()=>pdfJoin(['Defect Library',LIB_F.g?gName(LIB_F.g):'All Garments',new Date().toISOString().slice(0,10)])+'.pdf';
 return h('div',{},h('div',{class:'libbar'},h('div',{class:'libsearch'},h('span',{},'🔍'),h('input',{value:LIB_F.q,placeholder:L('Search for a defect…','ابحث عن عيب…'),onInput:e=>{LIB_F.q=e.target.value;fill()}}))),
  h('div',{class:'libacts'},h('button',{type:'button',class:'btn p',onClick:openAdd},'＋ '+L('Add defect','إضافة عيب')),h('button',{type:'button',class:'btn',onClick:addDept},'＋ '+L('Add department','إضافة قسم')),pdfActions(()=>makeLibPdf(),libPdfFile)),
  libActive()?h('div',{class:'libreport'},h('span',{},'📝 '+L('Adding to report: ','الإضافة إلى التقرير: ')+' '),h('b',{style:'flex:1'},(D.orderNo||L('New report','تقرير جديد'))+(D.customer?' · '+D.customer:'')),h('button',{type:'button',class:'btn s',onClick:async()=>{if(!S.ins.some(i=>i.id===D.id)){const x=structuredClone(D);x.defs.forEach(d=>{delete d._open});x.updatedAt=Date.now();await DB.put('inspections',x);dirty=false;await loadAll()}go('#/i/'+D.id)}},'↩ '+L('Back to report','العودة للتقرير'))):h('div',{class:'libreport off'},'ℹ️ '+L('Open an inspection draft to add defects to it from here.','افتح مسودة فحص لتضيف العيوب إليها من هنا.')),
  note,chips,crumb,cnt,box)}
/* library PDF: defects grouped by garment and department, Arabic + English side by side */
async function makeLibPdf(){
 if(!window.jspdf||!window.html2canvas)throw new Error('PDF library missing');
 const gl=LIB_F.g?[LIB_F.g]:SINGLE,blocks=[],rank={critical:0,major:1,minor:2},cell='padding:4px 7px;border:1px solid #d7dee7;font-size:11px;';
 gl.forEach(g=>{const ds=libDepts(g),ids=ds.map(x=>x[0]),items=S.lib.filter(d=>d.active!==false&&(d.garments||[]).includes(g));if(!items.length)return;
  blocks.push(h('div',{style:'font-size:16px;font-weight:700;color:#1f4e79;margin:10px 0 4px;border-bottom:2px solid #1f4e79'},gName(g)));
  const groups=ds.map(d=>[L(d[1],d[2]),items.filter(x=>deptOfLib(x,g)===d[0])]),rest=items.filter(x=>!ids.includes(deptOfLib(x,g)));if(rest.length)groups.push([L('Unassigned','غير مصنف'),rest]);
  groups.forEach(([t,arr])=>{if(!arr.length)return;blocks.push(h('div',{style:'font-size:13px;font-weight:700;margin:8px 0 3px;background:#eaf1f8;padding:4px 7px'},t+' ('+arr.length+')'));
   arr.slice().sort((a,b)=>((rank[a.severity]??3)-(rank[b.severity]??3))||String(a.nameEn).localeCompare(String(b.nameEn))).forEach(x=>blocks.push(h('div',{style:'display:flex'},h('div',{style:cell+'flex:1;direction:rtl;text-align:right'},x.nameAr||'—'),h('div',{style:cell+'flex:1;direction:ltr;text-align:left'},x.nameEn||'—'),h('div',{style:cell+'width:62px;text-align:center'},L(...sevL[x.severity])))))})});
 const pages=[];for(let i=0;i<blocks.length;i+=34)pages.push(blocks.slice(i,i+34));
 if(!pages.length)throw new Error(L('No defects to export.','لا توجد عيوب للتصدير.'));
 const pdf=new window.jspdf.jsPDF({unit:'mm',format:'a4',orientation:'portrait',compress:true}),stage=h('div',{class:'stage',style:'position:fixed;left:-12000px;top:0;width:794px'});document.body.append(stage);
 try{for(let p=0;p<pages.length;p++){
  const page=h('div',{style:'width:794px;height:1123px;padding:36px 40px;box-sizing:border-box;background:#fff;color:#111;position:relative;direction:'+(S.lang==='ar'?'rtl':'ltr')},h('div',{style:'display:flex;justify-content:space-between;align-items:baseline;margin-bottom:6px'},h('b',{style:'font-size:20px;color:#1f4e79'},L('Defect Library','مكتبة العيوب')),h('span',{style:'font-size:11px;color:#475569'},(S.settings.factoryName||'')+' · '+new Date().toLocaleDateString())),...pages[p],h('div',{style:'position:absolute;bottom:18px;left:40px;right:40px;font-size:9px;color:#64748b;text-align:center'},(p+1)+' / '+pages.length));
  stage.replaceChildren(page);try{await document.fonts.ready}catch(e){}await new Promise(r=>setTimeout(r,60));
  const c=await window.html2canvas(page,{scale:2,backgroundColor:'#ffffff',useCORS:true,logging:false});if(p)pdf.addPage();pdf.addImage(c.toDataURL('image/jpeg',.93),'JPEG',0,0,210,297,undefined,'FAST')}}
 finally{stage.remove()}
 return pdf.output('blob')}
async function saveDef(){const e=LE.d;
  if(!e.nameEn.trim()||!e.nameAr.trim()){LE.msg=L('Both the English and Arabic names are required.','الاسم الإنجليزي والعربي مطلوبان.');return render()}
  if(!e.garments.length){LE.msg=L('Select at least one garment type.','اختر نوع قطعة واحداً على الأقل.');return render()}
  const id=e.id||('N-'+Date.now().toString(36).toUpperCase().slice(-5)+uid(2).toUpperCase()),code=e.id?e.code:id;
  const dup=S.lib.find(d=>d.id!==id&&(norm(d.nameEn)===norm(e.nameEn)||norm(d.nameAr)===norm(e.nameAr)));if(dup){LE.msg=L('Looks like a duplicate of ','يبدو مكرراً للعيب ')+(S.lang==='ar'?dup.nameAr:dup.nameEn);return render()}
  const me=(S.me&&S.me.name)||'';e.departmentByGarment=e.departmentByGarment||{};e.garments.forEach(g=>{if(!e.departmentByGarment[g])e.departmentByGarment[g]=deptOfLib(e,g)});
  await DB.put('library',{...e,id,code,updatedAt:Date.now(),createdAt:e.createdAt||Date.now(),createdBy:e.createdBy||me,updatedBy:me});await audit(e.id?'defect_updated':'defect_created',id);LE=null;await loadAll();render();try{cloudAuto(true)}catch(x){}}
/* ---------- inspection form ---------- */
const deptsFor=g=>{const l=libDepts(g).map(d=>({id:d[0],en:d[1],ar:d[2],active:true}));Object.values(D.secs).forEach(s=>{if(s.garment===g&&!l.some(d=>d.id===s.deptId))l.push({id:s.deptId,en:s.nameEn,ar:s.nameAr})});(D.defs||[]).forEach(x=>{if(x.garment===g&&x.deptId&&!l.some(d=>d.id===x.deptId))l.push({id:x.deptId,en:x.deptName||'',ar:x.deptAr||x.deptName||''})});return l};
const dnm=d=>S.lang==='ar'?d.ar||d.en:d.en;
const getSec=(g,d)=>D.secs[g+'__'+d.id]||(D.secs[g+'__'+d.id]={garment:g,deptId:d.id,nameEn:d.en,nameAr:d.ar,status:'pending',inspected:'',notes:''});
const garments=()=>garmentsOf(D.garmentType);
function aqlCalc(){const plan=activePlan();const c={critical:0,major:0,minor:0};let unc=0;
  D.defs.filter(d=>garments().includes(d.garment)).forEach(d=>{const v=num(plan&&plan.countBasis==='occurrences'?d.occurrences:d.pieces);if(SEV.includes(d.severity))c[d.severity]+=v;else unc+=v});
  return{plan,unc,ev:evaluate(plan,num(D.lotSize||D.actualQty||D.orderQty),c)}}
function liveSnap(){const a=aqlCalc();return a.ev.status==='ok'&&!a.unc?{planId:a.plan.id,planName:a.plan.name,version:a.plan.version,verified:!!a.plan.verified,countBasis:a.plan.countBasis,procedure:a.plan.procedure||'',sampleSize:a.ev.sampleSize,cats:a.ev.cats,result:a.ev.result,authoritative:a.ev.authoritative,at:new Date().toISOString()}:null}
function syncDerived(){
  D.packingPct=pack(D);D.lotSize=String(num(D.actualQty)||num(D.orderQty)||'');
  if(isLineLike(D))return;
  const ev=evaluate(activePlan(),num(D.lotSize),{critical:0,major:0,minor:0});if(ev.status==='ok')D.sampleSize=String(ev.sampleSize);}
function validate(submit){const e=[];if(!D.orderNo.trim())e.push(L('Order number is required.','رقم الطلبية مطلوب.'));if(!submit)return e;
  if(!D.customer.trim())e.push(L('Customer is required.','العميل مطلوب.'));if(!D.model.trim())e.push(L('Model is required.','الموديل مطلوب.'));
  if(!(num(D.orderQty)>0))e.push(L('Quantity must be greater than 0.','الكمية يجب أن تكون أكبر من 0.'));
  if(!(num(D.actualQty)>0))e.push(L('Actual quantity is required.','الكمية الفعلية مطلوبة.'));
  if(!(num(D.sampleSize)>0))e.push(L('Sample size is required.','حجم العينة مطلوب.'));else if(num(D.sampleSize)>num(D.lotSize))e.push(L('Sample size cannot exceed the lot size.','حجم العينة لا يمكن أن يتجاوز حجم الدفعة.'));
  if(D.rows.length&&D.rows.reduce((a,r)=>a+num(r.qty),0)!==num(D.orderQty))e.push(L('Color/size quantities must add up to the quantity.','مجموع كميات اللون/المقاس يجب أن يساوي الكمية.'));
  D.defs.filter(d=>garments().includes(d.garment)).forEach((d,k)=>{const n=k+1;
    if(!d.defectId)e.push(L(`Defect row ${n}: choose the defect.`,`صف العيب ${n}: اختر العيب.`));
    if(!(num(d.pieces)>=1))e.push(L(`Defect row ${n}: count must be at least 1.`,`صف العيب ${n}: العدد 1 على الأقل.`));
    if(num(d.occurrences)<num(d.pieces))e.push(L(`Defect row ${n}: occurrences cannot be fewer than affected pieces.`,`صف العيب ${n}: مرات الحدوث لا تقل عن القطع المتأثرة.`));});
  return e}
async function save(kind){if(busy)return;if(EDIT.includes(D.status))syncDerived();errs=validate(kind==='submit');if(errs.length)return render();busy=true;
  try{const gs=garments();D.defs=D.defs.filter(d=>gs.includes(d.garment)).map(d=>{const x={...d};delete x._open;return x});
    const started=D.defs.length>0||(D.defPhotos||[]).length>0||(D.itemPhotos||[]).length>0;
    D.status=kind==='submit'?'pending_review':started?'in_progress':'draft';D.aql=liveSnap();let auto=false;
    if(!isLineLike(D)&&kind==='submit'&&!(S.settings&&S.settings.requireReview)&&D.aql&&D.aql.authoritative&&D.aql.result){auto=true;D.status=D.aql.result==='pass'?'approved':'rejected';D.result=D.aql.result==='pass'?'accepted':'rejected';D.decisionNote='';D.history.push({at:Date.now(),by:'AQL',action:'auto_'+D.status})}
    /* فحص الخط والعينات: لو سياسة المراجعة مقفولة، التقرير يتقفل مباشرة من غير ما يروح للمدير */
    if(isLineLike(D)&&kind==='submit'&&!(S.settings&&S.settings.requireReview)){auto=true;const rej=D.inspectionKind==='sample'&&['rejected','resubmit'].includes(D.decision);D.status=rej?'rejected':'approved';D.result=rej?'rejected':'accepted';D.decisionNote='';D.history.push({at:Date.now(),by:D.inspectorName,action:'completed'})}
    D.round=parseInt(D.round,10)>0?parseInt(D.round,10):'';
    if(isLineLike(D))D.aql=null;D.updatedAt=Date.now();D.history.push({at:Date.now(),by:D.inspectorName,action:kind});await DB.put('inspections',D);await audit(auto?(isLineLike(D)?'inspection_completed':'inspection_auto_'+D.status):kind==='submit'?'inspection_submitted':'inspection_saved',D.id,{status:D.status});dirty=false;await loadAll();
    if(auto){if(!isLineLike(D))alert(L('AQL result: ','نتيجة AQL: ')+(D.result==='accepted'?L('ACCEPTED','مقبول'):L('REJECTED','مرفوض')));else toast(L('Report completed.','تم إنهاء التقرير.'));go('#/report/'+D.id)}
    else if(kind==='submit')go('#/archive');else{okMsg=L('Draft saved.','تم حفظ المسودة.');if(ROUTE!=='#/i/'+D.id)go('#/i/'+D.id);else{D=structuredClone(S.ins.find(i=>i.id===D.id));render()}}}
  catch(e){errs=[L('Save failed: ','فشل الحفظ: ')+(e&&e.message||e)];render()}finally{busy=false}}
const histName=a=>({draft:L('Saved draft','حفظ مسودة'),submit:L('Submitted','إرسال'),auto_approved:L('Accepted automatically (AQL)','قبول تلقائي (AQL)'),auto_rejected:L('Rejected automatically (AQL)','رفض تلقائي (AQL)'),accept:L('Accepted by reviewer','قبول من المراجع'),reject:L('Rejected by reviewer','رفض من المراجع'),return:L('Returned for correction','إرجاع للتصحيح'),reopen:L('Reopened for correction','إعادة فتح للتصحيح'),completed:L('Completed (no review required)','تم الإنهاء (بدون مراجعة)'),opfile_updated:L('Operation file updated','تحديث ملف التشغيل')})[a]||a;
async function reopenIns(i){if(!(isMgr()||mine(i)))return;const o=S.ins.find(x=>x.id===i.id);if(!o||!['approved','rejected','pending_review'].includes(o.status))return;
  const why=prompt(L('Reason for reopening (required):','سبب إعادة الفتح (مطلوب):'));if(why==null)return;if(why.trim().length<3)return alert(L('Please write the reason.','اكتب السبب.'));
  const prev={at:Date.now(),by:S.me.name,reason:why.trim(),status:o.status,result:o.result,aql:o.aql?{planName:o.aql.planName,version:o.aql.version,sampleSize:o.aql.sampleSize,result:o.aql.result,cats:o.aql.cats}:null};
  o.revisions=(o.revisions||[]).concat([prev]);o.history=(o.history||[]).concat([{at:Date.now(),by:S.me.name,action:'reopen',note:why.trim()}]);
  o.status='in_progress';o.result=null;o.decisionNote='';o.updatedAt=Date.now();
  await DB.put('inspections',o);await audit('inspection_reopened',o.id,{reason:why.trim(),was:prev.status,result:prev.result});await loadAll();go('#/i/'+o.id)}
async function decide(kind){if(busy)return;if(kind!=='accept'&&!DN.trim()){errs=[L('Write a note explaining the decision.','اكتب ملاحظة توضح القرار.')];return render()}
  if(!confirm(L('Confirm this decision?','تأكيد هذا القرار؟')))return;busy=true;
  try{D.status=kind==='accept'?'approved':kind==='reject'?'rejected':'in_progress';D.result=kind==='return'?null:kind==='accept'?'accepted':'rejected';D.decisionNote=DN;D.history.push({at:Date.now(),by:(S.me&&S.me.name)||'-',action:kind,note:DN});
    await DB.put('inspections',D);await audit('inspection_'+kind,D.id,{note:DN});await loadAll();go('#/archive')}catch(e){errs=[String(e)];render()}finally{busy=false}}
function vIns(){if(!D)return h('div',{class:'card empty'},h('h2',{},L('Inspection not found','الفحص غير موجود')));
  const isLine=isLineLike(D),isSample=D.inspectionKind==='sample';
  const isNew=!S.ins.some(i=>i.id===D.id),ed=EDIT.includes(D.status),dt=()=>{dirty=true;okMsg=''};D.itemPhotos=D.itemPhotos||[];D.defPhotos=D.defPhotos||[];if(ed)syncDerived();const gs=garments();
  const f=(label,key,at)=>fld(label,()=>D[key],v=>{D[key]=v;dt();softRender()},at);
  const A=aqlCalc(),snap=!ed&&D.aql?D.aql:null,view=snap||(A.ev.status==='ok'?{planName:A.plan.name,version:A.plan.version,authoritative:A.ev.authoritative,sampleSize:A.ev.sampleSize,cats:A.ev.cats,result:A.ev.result}:null);
  const aqlCard=h('div',{class:'card','data-live':'aql'},h('h3',{},L('AQL evaluation','تقييم AQL')),
    !view?h('p',{class:'warn'},!A.plan?L('No active AQL plan: the decision is manual.','لا توجد خطة AQL مفعّلة: القرار يدوي.'):L('Lot size is outside the configured plan ranges: the decision is manual.','حجم الدفعة خارج نطاقات الخطة: القرار يدوي.')):
    h('p',{},`${view.planName} v${view.version} · `,h('b',{},L('Plan result','نتيجة الخطة')+': '+(view.result?(view.result==='pass'?L('PASS','مقبول'):L('FAIL','مرفوض')):'—')),' ',view.authoritative?h('span',{class:'hint'},L('(applied automatically on submit)','(تُطبّق تلقائياً عند الإرسال)')):h('span',{class:'warn'},L('plan not verified: indicative only','الخطة غير موثقة: استرشادي فقط'))),
    !snap&&A.unc>0?h('p',{class:'warn'},L('Some defects have no severity; fix them before relying on this result.','بعض العيوب بلا خطورة؛ صححها قبل الاعتماد على النتيجة.')):null,
    isNew?null:h('a',{class:'btn s',href:'#/report/'+D.id},L('Open report','فتح التقرير')));
  const rowsUI=h('div',{},h('b',{},L('Color / size breakdown','توزيع اللون / المقاس')),D.rows.map((r,i)=>h('div',{class:'row',style:'margin-top:6px'},h('input',{placeholder:L('Color','اللون'),value:r.color,onInput:e=>{r.color=e.target.value;dt()}}),h('input',{placeholder:L('Size','المقاس'),value:r.size,onInput:e=>{r.size=e.target.value;dt()}}),h('input',{type:'number',placeholder:L('Qty','الكمية'),value:r.qty,onInput:e=>{r.qty=e.target.value;dt()}}),h('button',{type:'button',class:'btn s',onClick:()=>{D.rows.splice(i,1);dt();render()}},'🗑'))),
    h('button',{type:'button',class:'btn s',style:'margin-top:6px',onClick:()=>{D.rows.push({color:'',size:'',qty:''});dt();render()}},'+ '+L('Add row','إضافة صف')));
  const lot=num(D.lotSize),ev0=evaluate(activePlan(),lot,{critical:0,major:0,minor:0});
  const sampleBox0=isLine?h('label',{},L('Sample size','حجم العينة'),h('input',{type:'number',min:0,value:D.sampleSize,onInput:e=>{D.sampleSize=e.target.value;dt()}})):
    !lot?h('p',{class:'hint'},L('Enter Quantity and Actual quantity above to get the AQL sample size.','أدخل الكمية والكمية الفعلية بالأعلى لتظهر عينة AQL.')):
    ev0.status==='ok'?h('div',{class:'smp'},h('div',{},L('Lot size (actual quantity)','حجم الدفعة (الكمية الفعلية)')+': ',h('b',{},lot)),h('div',{class:'big'},L('AQL sample size','حجم عينة AQL')+': ',h('b',{},ev0.sampleSize),' · '+L('Code letter','الحرف')+' ',h('b',{},ev0.codeLetter))):
    h('div',{},h('p',{class:'warn'},!activePlan()?L('No AQL plan: enter the sample size manually.','لا توجد خطة AQL: أدخل حجم العينة يدوياً.'):L('Lot size is outside the plan ranges: enter the sample size manually.','حجم الدفعة خارج نطاقات الخطة: أدخل حجم العينة يدوياً.')),h('label',{},L('Sample size','حجم العينة'),h('input',{type:'number',min:0,value:D.sampleSize,onInput:e=>{D.sampleSize=e.target.value;dt()}})));
  const sampleBox=h('div',{'data-live':'smp'},sampleBox0);
  const dupBanner=()=>{if(!ed)return h('span');const m=sameOrder(D).filter(x=>isMgr()||mine(x));if(!m.length)return h('span');const last=m[0];
    return h('div',{class:'warn'},'⚠ '+L(`This order was already inspected ${m.length} time(s). Last: `,`هذا الأوردر تم فحصه من قبل ${m.length} مرة. آخرها: `)+last.id+' · '+stL(last.status)+(last.result?' · '+(last.result==='accepted'?L('accepted','مقبول'):L('rejected','مرفوض')):''),
      h('div',{class:'row wrap',style:'margin-top:6px'},h('a',{class:'btn s',href:'#/i/'+last.id},L('Open it','فتحه')),isNew?h('button',{type:'button',class:'btn s',onClick:()=>copyFrom(last)},L('Copy its data','نسخ بياناته')):null,h('span',{class:'hint'},L('This will be saved as re-inspection no. ','سيُحفظ كإعادة فحص رقم ')+(m.length+1))))};
  const prevSrc=D.prevId&&S.ins.find(x=>x.id===D.prevId);
  const prevSel=isNew&&ed?h('div',{class:'custfill'},h('button',{type:'button',class:'btn',onClick:prevPickSheet},'📋 '+L('Copy from a previous inspection','نسخ من تقرير فحص سابق')),prevSrc?h('p',{class:'hint'},'✔ '+L('Copied from ','تم النسخ من ')+(prevSrc.orderNo||prevSrc.id)+' · '+L('data, product photos and measurements. Defects are new.','البيانات وصور المنتج وجدول المقاسات. العيوب جديدة.')):null):null;
  const cRec=ed?custRecFor(D.customer):null,nIt=cRec?ciRecs(cRec).length:0;
  const custFillEl=ed?h('div',{class:'custfill'},nIt?h('button',{type:'button',class:'btn p',onClick:()=>custFillSheet(cRec)},'📥 '+L('Fill from customer data','تعبئة من بيانات العميل')+' ('+nIt+')'):h('p',{class:'hint'},!D.customer?L('Choose the customer to fill the data automatically.','اختر العميل لتعبئة البيانات تلقائياً.'):L('No saved data for this customer yet.','لا توجد بيانات محفوظة لهذا العميل بعد.'),D.customer?h('a',{href:'#/customers',style:'margin-inline-start:6px'},L('Open Customers','فتح العملاء')):null),D.fillSrc?h('p',{class:'hint'},'✔ '+L('Filled from customer data. Fields you change are highlighted in yellow.','تمت التعبئة من بيانات العميل. أي خانة تعدّلها تظهر باللون الأصفر.')):null):null;
  const shipSel=isNew&&ed&&spVisible().some(l=>!spIsDone(spState(l)))?h('div',{class:'custfill'},h('button',{type:'button',class:'btn',onClick:spPickSheet},'🚚 '+L('Pick from the shipping plan','اختر من خطة الشحن')),D.shipId?h('p',{class:'hint'},'✔ '+L('Linked to the shipping plan.','مربوط بخطة الشحن.')):null):null;
  const basicsEl=h('div',{class:'form basics'},custFillEl,shipSel,prevSel,f(L('Order number','رقم الطلبية')+' *','orderNo'),h('div',{'data-live':'dup'},dupBanner()),f(L('Color','اللون'),'color'),sampleBox,rowsUI,h('label',{},L('General notes','ملاحظات عامة'),h('textarea',{onInput:e=>{D.notes=e.target.value;dt()}},D.notes)));
  /* defect table (the report's "Details of Defect Found" is the entry grid) */
  const libFor=g=>S.lib.filter(l=>l.active!==false&&(!l.garments||!l.garments.length||l.garments.includes(g)));
  const us=usageMap(),dnm2=l=>S.lang==='ar'?(l.nameAr||l.nameEn):l.nameEn;
  const defOptions=g=>{const lst=libFor(g),opt=l=>h('option',{value:l.id},dnm2(l)),top=lst.filter(l=>us[l.id]>0).sort((a,b)=>us[b.id]-us[a.id]).slice(0,8);
    return[h('option',{value:''},L('— choose defect —','— اختر العيب —')),top.length?h('optgroup',{label:'★ '+L('Most used','الأكثر استخداماً')},top.map(opt)):null,h('optgroup',{label:L('All defects (A–Z)','كل العيوب (أبجدياً)')},lst.slice().sort((a,b)=>dnm2(a).localeCompare(dnm2(b))).map(opt))]};
  const selDef=(x,id)=>{const l=libOf(id);x.defectId=id;if(l){x.code=l.code;x.nameEn=l.nameEn;x.nameAr=l.nameAr;x.severity=l.severity;const df=libDeptFields(l,x.garment);if(df.deptId)Object.assign(x,df)}else x.severity=''};
  const setDept=(x,id)=>{const d=deptsFor(x.garment).find(z=>z.id===id);x.deptId=id;x.deptName=d?d.en:'';x.deptAr=d?d.ar:''};
  const makeDefRow=(g,id)=>{const d=deptsFor(g)[0],x={id:'d_'+uid(8),garment:g,deptId:d?d.id:'',deptName:d?d.en:'',deptAr:d?d.ar:'',defectId:'',pieces:1,occurrences:1,description:'',photos:[],corrective:'',responsible:'',followUp:'none',reinspection:'',severity:'',_open:false};if(id)selDef(x,id);D.defs.push(x);dt();render()};
  const pickDef=(existing=null)=>{let g=existing?existing.garment:(gs[0]||'jacket'),q='';spSheet(L('Choose a defect','اختيار العيب'),(body,close)=>{const search=h('input',{type:'search',placeholder:L('Search defects…','ابحث عن عيب…'),onInput:e=>{q=e.target.value;fill()}}),garment=gs.length>1?h('select',{value:g,onChange:e=>{g=e.target.value;fill()}},gs.map(v=>h('option',{value:v},gName(v)))):null,list=h('div',{class:'mslist'});const fill=()=>{const all=libFor(g).filter(l=>{const n=(l.nameAr||'')+' '+(l.nameEn||'');return n.toLowerCase().includes(q.toLowerCase())}).sort((a,b)=>dnm2(a).localeCompare(dnm2(b)));list.replaceChildren(...(all.length?all.map(l=>h('button',{type:'button',class:'msrow',style:'width:100%;text-align:start;border:0;background:transparent;cursor:pointer',onClick:()=>{if(existing){existing.garment=g;selDef(existing,l.id);dt();close();render()}else{close();makeDefRow(g,l.id)}}},h('span',{},dnm2(l)),h('span',{class:'hint',style:'margin-inline-start:auto'},(deptsFor(g).find(d=>d.id===libDeptFields(l,g).deptId)||{}).ar||''))):[h('p',{class:'hint'},L('No matching defects for this garment.','لا توجد عيوب مطابقة لنوع القطعة ده.'))]))};if(garment)body.append(garment);body.append(search,list);fill();setTimeout(()=>search.focus(),40)})};
  const addDef=()=>{if(isLine){pickDef();return}const g=gs[0],d=deptsFor(g)[0];D.defs.push({id:'d_'+uid(8),garment:g,deptId:d?d.id:'',deptName:d?d.en:'',deptAr:d?d.ar:'',defectId:'',pieces:1,occurrences:1,description:'',photos:[],corrective:'',responsible:'',followUp:'none',reinspection:'',severity:'',_open:false});dt();render()};
  const detailRow=x=>{const dl=deptsFor(x.garment);return h('tr',{class:'dtl'},h('td',{colspan:4},h('div',{class:'form'},
    gs.length>1?h('label',{},L('Garment','القطعة'),h('select',{value:x.garment,onChange:e=>{x.garment=e.target.value;const d=deptsFor(x.garment)[0];x.deptId=d?d.id:'';x.deptName=d?d.en:'';x.deptAr=d?d.ar:'';x.defectId='';x.severity='';dt();render()}},gs.map(g=>h('option',{value:g},gName(g))))):null,
    h('label',{},L('Department (optional)','القسم (اختياري)'),h('select',{value:x.deptId,onChange:e=>{setDept(x,e.target.value);dt();render()}},dl.length?null:h('option',{value:''},'—'),dl.map(d=>h('option',{value:d.id},dnm(d))))),
    fld(L('Occurrences (times it appears)','مرات الحدوث'),()=>x.occurrences,v=>{x.occurrences=v;x.occCustom=true;dt()},{type:'number',min:1}),
    h('label',{},L('Description','الوصف'),h('textarea',{onInput:e=>{x.description=e.target.value;dt()}},x.description),voiceButton({get value(){return x.description},set value(v){x.description=v},dispatchEvent(){dt()}})),
    fld(L('Corrective action','الإجراء التصحيحي'),()=>x.corrective,v=>{x.corrective=v;dt()}),
    h('div',{class:'row'},fld(L('Responsible','المسؤول'),()=>x.responsible,v=>{x.responsible=v;dt()}),h('label',{},L('Follow-up','المتابعة'),h('select',{value:x.followUp,onChange:e=>{x.followUp=e.target.value;dt()}},['none','open','done'].map(o=>h('option',{value:o},o))))),
    fld(L('Reinspection notes','ملاحظات إعادة الفحص'),()=>x.reinspection,v=>{x.reinspection=v;dt()}),
    ed?h('button',{type:'button',class:'btn s',onClick:()=>{if(confirm(L('Delete this defect?','حذف هذا العيب؟'))){D.defs=D.defs.filter(z=>z!==x);dt();render()}}},'🗑 '+L('Delete defect','حذف العيب')):null)))};
  const sampleDefEntry=()=>{const cs='border:1px solid #cbd5c0;padding:6px 7px;text-align:start;vertical-align:middle';
    const rows=(D.defs||[]).map(x=>h('tr',{},
      h('td',{style:cs},h('button',{type:'button',class:'btn s',style:'width:100%;white-space:normal;text-align:start',onClick:()=>pickDef(x)},(libOf(x.defectId)?dnm2(libOf(x.defectId)):L('Choose defect','اختر العيب'))+' ▾')),
      h('td',{style:cs},h('input',{value:x.loc||'',placeholder:L('e.g. collar','مثال: الياقة'),style:'width:100%;min-width:90px',onInput:e=>{x.loc=e.target.value;dt();softRender()}})),
      h('td',{style:cs},h('select',{value:x.sev||'',onChange:e=>{x.sev=e.target.value;dt();softRender()}},h('option',{value:''},'—'),h('option',{value:'major'},'Major'),h('option',{value:'minor'},'Minor'))),
      h('td',{style:cs},h('input',{type:'number',min:0,step:1,value:x.pieces??x.occurrences??1,style:'width:70px;text-align:center',onInput:e=>{x.pieces=e.target.value;x.occurrences=e.target.value;dt();softRender()}})),
      h('td',{style:cs},h('button',{type:'button',class:'btn s d',title:L('Delete defect','حذف العيب'),onClick:()=>{D.defs=D.defs.filter(z=>z!==x);dt();render()}},'×'))));
    return h('div',{style:'margin-top:12px;border:1px solid #d4dfcf;border-radius:6px;padding:9px;background:#fff'},h('div',{style:'font-weight:800;font-size:14px;margin-bottom:8px'},L('Defects found','العيوب المكتشفة')),
      h('div',{style:'overflow-x:auto'},h('table',{style:'width:100%;border-collapse:collapse;font-size:12px;min-width:460px'},h('thead',{},h('tr',{},[L('Defect Name','اسم العيب'),L('Location','المكان'),'Major / Minor',L('Qty','الكمية'),''].map(t=>h('th',{style:cs},t)))),h('tbody',{},rows))),
      h('button',{type:'button',class:'btn s',style:'margin-top:8px',onClick:addDef},'+ '+L('Add defect','إضافة عيب')))};
  const E={canEdit:ed,D:()=>D,set:(k,v,full)=>{D[k]=v;dt();if(full)render();else softRender()},sampleDefEntry,
    sel:(k,opts)=>h('select',{value:String(D[k]??''),onChange:e=>{D[k]=e.target.value;dt()}},h('option',{value:''},''),opts.map(([v,t])=>h('option',{value:v},t))),
    cust:()=>h('button',{type:'button',class:'custbtn',onClick:()=>csPick(D.customer,v=>{if(v!==D.customer)D.fillSrc=null;D.customer=v;dt();render()})},(D.customer||L('Choose customer…','اختر العميل…'))+' ▾'),inp:(k,at,rr)=>h('input',Object.assign({},at,{class:fillEdited(k)?'cedit':null,value:D[k]??'',onInput:e=>{D[k]=e.target.value;dt();e.target.classList.toggle('cedit',fillEdited(k));if(rr||D.measOn)softRender()}})),
    item:()=>h('select',{class:fillEdited('garmentType')?'cedit':null,value:D.garmentType==='both'?'suit':D.garmentType,onChange:e=>{D.garmentType=e.target.value;dt();render()}},GT.map(g=>h('option',{value:g},gName(g)))),
    itemPhotos:()=>h('div',{class:'ipw'},D.itemPhotos.length?null:h('p',{class:'hint'},L('Add photos of the actual item (front, inside, back, labels…). Captions are optional.','أضف صور المنتج الفعلي (الأمام، الداخل، الخلف، الليبلات…). التعليق اختياري.')),
      h('div',{class:'pg'},D.itemPhotos.map((x,k)=>h('figure',{},h('div',{class:'pgi'},pgImg(x.p,()=>window.open(x.p))),ed?h('button',{type:'button',class:'annbtn',onClick:()=>annotatePhoto(x,()=>{dt();render()})},'✏️'):null,h('figcaption',{},h('input',{value:x.cap||'',placeholder:L('Caption (optional)','تعليق (اختياري)'),onInput:e=>{x.cap=e.target.value;dt()}}),ed?h('button',{type:'button',class:'xbtn',onClick:()=>{D.itemPhotos.splice(k,1);dt();render()}},'×'):null)))),
      ed?h('div',{class:'row wrap',style:'margin-top:8px'},h('button',{type:'button',class:'btn s',onClick:()=>pickPhotos(true,p=>{D.itemPhotos.push({p,cap:''});dt();render()})},'📷 '+L('Camera','الكاميرا')),h('button',{type:'button',class:'btn s',onClick:()=>pickPhotos(false,p=>{D.itemPhotos.push({p,cap:''});dt();render()})},'🖼 '+L('Gallery','المعرض'))):null),
    defPhotos:()=>{const mp=mapDefPhotos(D),dl=D.defs.filter(x=>gs.includes(x.garment)&&x.defectId),add=p=>{D.defPhotos.push({p,defId:''});dt();render()};
      return h('div',{class:'ipw','data-live':'dph'},h('p',{class:'hint'},L('Record the defects in the table first, then add the photos IN ORDER: each defect takes as many photos as its count, and its name + severity are written under each photo automatically. You can change a photo\u2019s defect from its list.','سجّل العيوب في الجدول أولاً ثم أضف الصور بالترتيب: كل عيب يأخذ عدداً من الصور بقدر عدده، ويُكتب اسم العيب وخطورته تحت كل صورة تلقائياً. يمكنك تغيير عيب الصورة من قائمتها.')),
        h('div',{class:'pg'},mp.map((x,k)=>{const ph=D.defPhotos[k];return h('figure',{},h('div',{class:'pgi'},pgImg(x.p,()=>window.open(x.p))),ed?h('button',{type:'button',class:'annbtn',onClick:()=>annotatePhoto(ph,()=>{dt();render()})},'✏️'):null,h('figcaption',{},
          h('select',{value:ph.defId||'',onChange:e=>{ph.defId=e.target.value;dt();render()}},h('option',{value:''},x.name&&ph.defId===''?L('Auto: ','تلقائي: ')+x.name+(x.sev?' ('+L(...sevL[x.sev])+')':''):L('Auto (no defect left)','تلقائي (لا يوجد عيب متبقٍ)')),dl.map(d=>h('option',{value:d.id},defNm(d)+' ('+L(...sevL[d.severity||'major'])+')'))),
          ed?h('button',{type:'button',class:'xbtn',onClick:()=>{D.defPhotos.splice(k,1);dt();render()}},'×'):null))})),
        ed?h('div',{class:'row wrap',style:'margin-top:8px'},h('button',{type:'button',class:'btn s',onClick:()=>pickPhotos(true,add)},'📷 '+L('Camera','الكاميرا')),h('button',{type:'button',class:'btn s',onClick:()=>pickPhotos(false,add)},'🖼 '+L('Gallery (select many)','المعرض (اختر عدة صور)'))):null)},
    meas:()=>{const tg=h('label',{class:'chk',style:'margin:10px 0'},h('input',{type:'checkbox',checked:!!D.measOn,onChange:e=>{D.measOn=e.target.checked;if(D.measOn)ensureMeas(D);dt();render()}}),L('Include the Measurement Report (adds the measurement table pages)','تضمين تقرير المقاسات (يضيف صفحات جدول المقاسات للتقرير)'));
      if(!D.measOn)return h('div',{},tg);ensureMeas(D);
      return h('div',{},tg,measKinds(D.garmentType).map(k=>h('div',{},h('div',{class:'bar1'},'• '+L('MEASUREMENT REPORT','تقرير المقاسات')+' — '+gName(k)),h('div',{'data-live':'mh_'+k},measHdr(D,true,dt)),
        ed?h('button',{type:'button',class:'btn p',style:'margin:6px 0 10px',onClick:()=>measureMode(k,()=>render())},'🎤 '+L('Measure by voice / keypad','قياس بالصوت / الأزرار')):null,D.meas[k].map(b=>h('div',{class:'mtw'},measBlock(b,true,dt))),
        ed?h('div',{class:'row wrap'},h('button',{type:'button',class:'btn s',onClick:()=>{D.meas[k].push(newBlock(k));dt();render()}},'+ '+L('Add table','إضافة جدول')),D.meas[k].length>1?h('button',{type:'button',class:'btn s',onClick:()=>{if(confirm(L('Remove the last table?','حذف آخر جدول؟'))){D.meas[k].pop();dt();render()}}},L('Remove last','حذف الأخير')):null):null)))},
    prop:(k,v)=>{if(!ed)return;D.props[k]=D.props[k]===v?'':v;dt();render()},basics:()=>basicsEl,
    cm:(k,t,arr)=>h('input',{value:t,onInput:e=>{arr[k]=e.target.value;D.comment=arr.join('\n').replace(/\n+$/,'');dt()}}),
    lineDefEntry:()=>{
      const list=(D.defs||[]).filter(x=>gs.includes(x.garment));
      const cellStyle='border:1px solid #cbd5c0;padding:6px 7px;text-align:start;vertical-align:middle';
      const rows=list.map(x=>{
        const opts=deptsFor(x.garment);
        return h('tr',{},
          h('td',{style:cellStyle},h('button',{type:'button',class:'btn s',style:'width:100%;max-width:100%;white-space:normal;text-align:start',onClick:()=>pickDef(x)},(libOf(x.defectId)?dnm2(libOf(x.defectId)):L('Choose defect','اختر العيب'))+' ▾')),
          h('td',{style:cellStyle},h('input',{type:'number',min:0,step:1,value:x.pieces??x.occurrences??1,style:'width:76px;max-width:100%;text-align:center',onInput:e=>{x.pieces=e.target.value;x.occurrences=e.target.value;dt();softRender()}})),
          h('td',{style:cellStyle},h('select',{value:x.deptId||'',style:'width:100%;min-width:0',onChange:e=>{setDept(x,e.target.value);dt();render()}},h('option',{value:''},L('Choose department','اختر القسم')),opts.map(d=>h('option',{value:d.id},S.lang==='ar'?(d.ar||d.en):(d.en||d.ar))))),
          h('td',{style:cellStyle},h('button',{type:'button',class:'btn s d',title:L('Delete defect','حذف العيب'),onClick:()=>{D.defs=D.defs.filter(z=>z!==x);dt();render()}},'×'))
        );
      });
      return h('div',{style:'margin-top:12px;border:1px solid #d4dfcf;border-radius:6px;padding:9px;background:#fff'},
        h('div',{style:'font-weight:800;font-size:14px;margin-bottom:8px'},L('Defect Details — Quantity','تفاصيل العيوب - الكمية')),
        h('div',{style:'overflow-x:auto'},h('table',{style:'width:100%;border-collapse:collapse;font-size:12px;min-width:360px'},
          h('thead',{},h('tr',{},
            h('th',{style:cellStyle},L('Defect Name','اسم العيب')),
            h('th',{style:cellStyle},L('Quantity','الكمية')),
            h('th',{style:cellStyle},L('Department','القسم')),
            h('th',{style:cellStyle},'')
          )),h('tbody',{},rows.length?rows:[h('tr',{},h('td',{colspan:4,style:cellStyle},L('No defects added yet. Press “Add defect” to start.','لم تتم إضافة عيوب بعد. اضغط «إضافة عيب» للبدء.')))]))),
        h('div',{style:'display:flex;justify-content:flex-start;margin-top:9px'},h('button',{type:'button',class:'btn p',onClick:()=>pickDef()},'＋ '+L('Add defect','إضافة عيب'))));
    },
    rows:NR=>{const out=[],list=D.defs.filter(x=>gs.includes(x.garment));
      list.forEach(x=>{out.push(h('tr',{},h('td',{class:'nm'},h('button',{type:'button',class:'tg',onClick:()=>{x._open=!x._open;render()}},x._open?'▾':'▸'),
          isLine?h('button',{type:'button',class:'btn s',style:'max-width:100%;white-space:normal;text-align:start',onClick:()=>pickDef(x)},(libOf(x.defectId)?dnm2(libOf(x.defectId)):L('Choose defect','اختر العيب'))+' ▾'):h('select',{value:x.defectId,onChange:e=>{selDef(x,e.target.value);dt();render()}},defOptions(x.garment))),
          SEV.map(c=>h('td',{class:'n'},x.severity===c?h('input',{type:'number',min:1,value:x.pieces,onInput:e=>{x.pieces=e.target.value;if(!x.occCustom||num(x.occurrences)<num(e.target.value))x.occurrences=e.target.value;dt();softRender()}}):''))));
        if(x._open)out.push(detailRow(x))});
      if(ed)out.push(h('tr',{class:'addr'},h('td',{colspan:4},h('button',{type:'button',class:'btn s',onClick:addDef},'+ '+L('Add defect','إضافة عيب')),S.lib.length?null:h('span',{class:'hint'},' '+L('(add defects in Defect Library first)','(أضف العيوب أولاً من مكتبة العيوب)')))));
      while(out.filter(r=>!r.classList.contains('dtl')).length<NR)out.push(h('tr',{class:'addr',onClick:()=>{if(ed)addDef()}},h('td'),h('td'),h('td'),h('td')));
      return out}};
  const head=reportPages({...D,aql:ed?liveSnap():D.aql},E)[0];
  const canDecide=D.status==='pending_review'&&isMgr();
  const hist=(D.history||[]).slice().reverse(),lastRe=hist.find(x=>x.action==='reopen'),canReopen=(isMgr()||mine(D))&&!isNew&&['approved','rejected','pending_review'].includes(D.status);
  const histEl=hist.length?h('details',{style:'margin-top:8px'},h('summary',{},L('History','السجل')+' ('+hist.length+')'),hist.map(x=>h('div',{class:'hint',style:'padding:3px 0'},new Date(x.at).toLocaleString()+' · '+(x.by||'-')+' · '+histName(x.action)+(x.note?': '+x.note:'')))):null;
  return h('div',{class:'stack'},h('div',{class:'card'},h('h2',{style:'margin:0 0 4px'},isSample?L('SAMPLE INSPECTION','فحص العينات'):isLine?L('LINE INSPECTION','فحص الخط'):L('AQL INSPECTION','فحص AQL')),isLine?h('p',{class:'hint',style:'margin:0 0 8px'},isSample?'Development & Pre-production Sample Review':'Inline Quality Check'):null,h('b',{},D.id),' ',h('span',{class:'badge '+D.status},stL(D.status)),rnd(D)>1?h('span',{class:'badge',style:'margin-inline-start:6px'},L('Re-inspection','إعادة فحص')+' '+rnd(D)):null,D.decisionNote?h('p',{class:'hint'},L('Decision note','ملاحظة القرار')+': '+D.decisionNote):null,
      ed&&lastRe&&D.status==='in_progress'?h('p',{class:'warn'},L('Reopened by ','أعاد فتحه ')+lastRe.by+': '+lastRe.note):null,
      canReopen?h('div',{style:'margin-top:8px'},h('button',{class:'btn s',onClick:()=>reopenIns(D)},'🔓 '+L('Reopen for correction','إعادة فتح للتصحيح'))):null,histEl),
    isLine?null:aqlCard,isLine?null:opFileCard(D,ed?async p=>{D.opFile=p;dt();render()}:(isNew?null:async p=>{await opFileStore(D.id,p);D.opFile=p;render()})),h('fieldset',{disabled:!ed},head),insFilesCard(D),h('datalist',{id:'dl-inspectors'},inspectorList().map(c=>h('option',{value:c}))),
    errs.length?h('div',{class:'card errbox'},errs.map(e=>h('div',{},'• '+e))):null,okMsg?h('p',{class:'ok'},okMsg):null,
    ed?[h('div',{style:'height:76px'}),h('div',{class:'fab-wrap noprint'},
      h('div',{id:'fab-menu',class:'fab-menu'},
        h('button',{type:'button',class:'btn',onClick:()=>{const m=$('#fab-menu');if(m)m.classList.remove('open');save('draft')}},'💾 '+L('Save draft','حفظ مسودة')),
        h('button',{type:'button',class:'btn p',onClick:()=>{const m=$('#fab-menu');if(m)m.classList.remove('open');save('submit')}},'✔ '+L('Submit','إرسال'))),
      h('button',{type:'button',class:'fab','aria-label':L('Actions menu','قائمة الإجراءات'),onClick:()=>{const m=$('#fab-menu');if(m)m.classList.toggle('open')}},h('i'),h('i'),h('i')))]:null,
    canDecide?h('div',{class:'card form'},h('h3',{},L('Review decision (no automatic AQL result was available)','قرار المراجعة (لا توجد نتيجة AQL تلقائية)')),h('textarea',{placeholder:L('Decision note','ملاحظة القرار'),onInput:e=>DN=e.target.value},DN),
      h('div',{class:'row wrap'},h('button',{class:'btn p',onClick:()=>decide('accept')},L('Accept order','قبول الطلبية')),h('button',{class:'btn d',onClick:()=>decide('reject')},L('Reject order','رفض الطلبية')),h('button',{class:'btn',onClick:()=>decide('return')},L('Return for correction','إرجاع للتصحيح')))):null)}
/* ---------- AQL plans ---------- */
const blankRow=()=>({lotMin:1,lotMax:1,codeLetter:'',sampleSize:1,critical:{aql:'0',ac:0,re:1},major:{aql:'2.5',ac:0,re:1},minor:{aql:'4.0',ac:0,re:1}});
function vAql(){
  if(PE){const e=PE.v;return h('div',{class:'stack'},h('button',{class:'btn s',onClick:()=>{PE=null;render()}},'←'),h('div',{class:'card form'},h('h3',{},`${PE.p.name} · v${PE.p.current||'—'}`),
    h('p',{class:'hint'},L('Single sampling only. Saving creates a NEW version; old versions never change and inspections keep the version they used.','سحب عينة واحدة فقط. الحفظ ينشئ إصداراً جديداً ولا يتغير القديم، والفحوصات تحتفظ بالإصدار الذي استخدمته.')),
    h('div',{class:'row'},h('label',{},L('Count defects by','عدّ العيوب حسب'),h('select',{value:e.countBasis,onChange:x=>e.countBasis=x.target.value},h('option',{value:'pieces'},L('Affected pieces','القطع المتأثرة')),h('option',{value:'occurrences'},L('Occurrences','مرات الحدوث')))),fld(L('Effective date','تاريخ السريان'),()=>e.effectiveDate,v=>e.effectiveDate=v,{type:'date'})),
    h('label',{},L('Procedure text shown on the report','نص الإجراء الذي يظهر في التقرير'),h('textarea',{onInput:x=>e.procedure=x.target.value},e.procedure||'')),h('label',{class:'chk'},h('input',{type:'checkbox',checked:e.verified,onChange:x=>e.verified=x.target.checked}),L('Verified against approved factory examples (results become authoritative)','تم التحقق منه بأمثلة المصنع المعتمدة (تصبح النتائج معتمدة)')),
    e.rows.map((r,i)=>h('div',{class:'card defect form'},h('div',{class:'row'},fld(L('Lot from','الدفعة من'),()=>r.lotMin,v=>r.lotMin=v,{type:'number'}),fld(L('to','إلى'),()=>r.lotMax,v=>r.lotMax=v,{type:'number'})),
      h('div',{class:'row'},fld(L('Code letter','الحرف'),()=>r.codeLetter,v=>r.codeLetter=v),fld(L('Sample size','حجم العينة'),()=>r.sampleSize,v=>r.sampleSize=v,{type:'number'})),
      SEV.map(c=>h('div',{class:'row'},h('b',{style:'width:64px;font-size:13px'},L(...sevL[c])),fld('AQL',()=>r[c].aql,v=>r[c].aql=v),fld('Ac',()=>r[c].ac,v=>r[c].ac=v,{type:'number'}),fld('Re',()=>r[c].re,v=>r[c].re=v,{type:'number'}))),
      h('button',{class:'btn s',onClick:()=>{e.rows.splice(i,1);render()}},L('Remove row','حذف الصف')))),
    h('div',{class:'row wrap'},h('button',{class:'btn',onClick:()=>{e.rows.push(blankRow());render()}},L('Add lot range','إضافة نطاق دفعة')),h('button',{class:'btn p',onClick:savePlan},L('Save new version','حفظ إصدار جديد'))),
    PE.errs&&PE.errs.length?h('div',{class:'card errbox'},PE.errs.map(x=>h('div',{},'• '+x))):null))}
  return h('div',{class:'stack'},h('div',{class:'card form'},h('div',{class:'row'},h('input',{id:'pn',placeholder:L('New plan name','اسم الخطة الجديدة')}),h('button',{class:'btn p',onClick:async()=>{const n=$('#pn').value.trim();if(!n)return;const p={id:'plan_'+uid(6),name:n,active:false,current:0,versions:{}};await DB.put('plans',p);await audit('aql_plan_created',p.id);await loadAll();PE={p,v:{rows:[blankRow()],countBasis:'pieces',verified:false,effectiveDate:''}};render()}},L('Create','إنشاء'))),
      h('button',{class:'btn s',onClick:seedPlan},L('Add the factory Z1.4 plan (full table)','إضافة خطة Z1.4 الخاصة بالمصنع (الجدول كاملاً)'))),
    S.plans.length?h('div',{class:'list'},S.plans.map(p=>h('div',{class:'card item'},h('div',{},h('b',{},p.name),h('div',{class:'hint'},`v${p.current||'—'}${p.active?' · '+L('ACTIVE','مفعّلة'):''}`)),h('div',{class:'row'},
      h('button',{class:'btn s',onClick:()=>{const v=p.current?structuredClone(p.versions[p.current]):{rows:[blankRow()],countBasis:'pieces',verified:false,effectiveDate:''};PE={p,v};render()}},L('Edit','تعديل')),
      p.current&&!p.active?h('button',{class:'btn s p',onClick:async()=>{for(const x of S.plans){x.active=x.id===p.id;await DB.put('plans',x)}await audit('aql_plan_activated',p.id);await loadAll();render()}},L('Activate','تفعيل')):null)))):
    h('div',{class:'card empty'},h('h2',{},L('No AQL plan yet','لا توجد خطة AQL بعد')),h('p',{class:'hint'},L('Until a plan is configured, results are manual and provisional.','حتى يتم إعداد خطة تكون النتائج يدوية ومؤقتة.'))))}
async function savePlan(){const e=PE.v;const rows=e.rows.map(r=>({lotMin:+r.lotMin,lotMax:+r.lotMax,codeLetter:r.codeLetter,sampleSize:+r.sampleSize,...Object.fromEntries(SEV.map(c=>[c,{aql:String(r[c].aql),ac:+r[c].ac,re:+r[c].re}]))}));
  const er=validateRows(rows);if(!rows.length)er.push(L('Add at least one row.','أضف صفاً واحداً على الأقل.'));PE.errs=er;if(er.length)return render();
  const p=PE.p,v=(p.current||0)+1;p.versions[v]={version:v,rows,countBasis:e.countBasis,verified:!!e.verified,effectiveDate:e.effectiveDate||'',procedure:e.procedure||'',approvedBy:(S.me&&S.me.name)||'-',createdAt:Date.now()};p.current=v;
  await DB.put('plans',p);await audit('aql_plan_version_saved',p.id,{version:v,verified:!!e.verified});await loadAll();PE=null;alert(L(`Saved as version ${v}.`,`تم الحفظ كإصدار ${v}.`));render()}
async function seedPlan(){const p=z14Plan();p.active=!S.plans.some(x=>x.active);await DB.put('plans',p);await audit('aql_plan_created',p.id);await loadAll();alert(L('Added the factory Z1.4 plan (all lot ranges).','تمت إضافة خطة Z1.4 الخاصة بالمصنع (كل نطاقات الدفعات).'));render()}
/* ---------- settings / backup ---------- */
/* ---------- secure cloud sync (Supabase) ---------- */
const CLOUD_CFG_KEY='aql-cloud-config-v1';
const CLOUD_WS_KEY='aql-cloud-workspace-v1', CLOUD_AUTO_KEY='aql-cloud-auto-v1', CLOUD_LASTSYNC_KEY='aql-cloud-lastsync-v1';
let CLOUD_CLIENT=null, CLOUD_BUSY=false, CLOUD_LAST='', CLOUD_SEEN={ws:'',rev:-1};
const AQL_SUPABASE_DEFAULTS={url:'https://ayyqopyazqvdoldasqiw.supabase.co',anonKey:'sb_publishable_OhWHv4LTR0NsvYnE_JY0Ug_LpeAJme0'};
function cloudCfg(){try{return {...AQL_SUPABASE_DEFAULTS,...JSON.parse(localStorage.getItem(CLOUD_CFG_KEY)||'{}')}}catch(e){return {...AQL_SUPABASE_DEFAULTS}}}
function cloudSaveCfg(c){localStorage.setItem(CLOUD_CFG_KEY,JSON.stringify(c));CLOUD_CLIENT=null}
function cloudClient(){const c=cloudCfg();if(!c.url||!c.anonKey)throw new Error(L('Enter the Supabase project URL and anon/public key first.','أدخل رابط مشروع Supabase ومفتاح anon/public أولاً.'));if(!window.supabase||!window.supabase.createClient)throw new Error(L('Cloud library could not load. Connect to the internet and refresh.','تعذر تحميل مكتبة السحابة. اتصل بالإنترنت وأعد فتح الصفحة.'));if(!CLOUD_CLIENT)CLOUD_CLIENT=window.supabase.createClient(c.url,c.anonKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});return CLOUD_CLIENT}
function cloudPanel(){
 const cfg=cloudCfg(), url=h('input',{type:'url',placeholder:'https://xxxxxxxx.supabase.co',value:cfg.url||''}), key=h('input',{type:'password',placeholder:L('Supabase anon/public key','مفتاح anon/public من Supabase'),value:cfg.anonKey||'',autocomplete:'off'}), email=h('input',{type:'email',placeholder:L('Cloud account email','البريد الإلكتروني للحساب السحابي'),autocomplete:'email'}), pass=h('input',{type:'password',placeholder:L('Cloud account password','كلمة مرور الحساب السحابي'),autocomplete:'current-password'}), workspace=h('input',{placeholder:L('Workspace name (for manager)','اسم مساحة العمل (للمدير)'),value:(S.settings&&S.settings.factoryName)||'AQL Workspace'}), code=h('input',{placeholder:L('Join code from the manager (12 characters)','رمز الانضمام من المدير (12 خانة)'),autocomplete:'off'}), msg=h('p',{class:'hint',style:'overflow-wrap:anywhere;font-weight:600;min-height:1.4em'},CLOUD_LAST), membersBox=h('div',{class:'stack'});
 const note=(en,ar)=>{CLOUD_LAST=L(en,ar);msg.textContent=CLOUD_LAST};
 const row=(...children)=>h('div',{class:'row wrap'},...children);
 const lastSync=()=>{const t=+localStorage.getItem(CLOUD_LASTSYNC_KEY)||0;return t?new Date(t).toLocaleString():L('never','لم تتم بعد')};
 const status=()=>{const c=cloudCfg();let host='';try{host=new URL(c.url).host}catch(e){}const ws=localStorage.getItem(CLOUD_WS_KEY);return L('Project: ','المشروع: ')+(host||'-')+' · '+L('Workspace: ','مساحة العمل: ')+(ws||L('not joined','لم يتم الانضمام'))+' · '+L('Last sync: ','آخر مزامنة: ')+lastSync()};
 const btn=(label,fn)=>h('button',{class:'btn s',type:'button',onClick:async()=>{if(CLOUD_BUSY){note('Another cloud operation is running. Try again in a moment.','عملية سحابة أخرى قيد التنفيذ. حاول بعد لحظات.');return}CLOUD_BUSY=true;note('Working…','جارٍ التنفيذ…');try{await fn()}catch(e){const m=(e&&e.message)||String(e);note('Error: '+m,'خطأ: '+m)}finally{CLOUD_BUSY=false}}},label);
 const needWs=()=>{const ws=localStorage.getItem(CLOUD_WS_KEY);if(!ws)throw new Error(L('Create or join a workspace first.','أنشئ مساحة عمل أو انضم إليها أولاً.'));return ws};
 const loadMembers=async()=>{const ws=needWs(),c=cloudClient();const r=await c.rpc('aql_list_members',{p_workspace:ws});if(r.error)throw r.error;
   membersBox.replaceChildren(...(r.data||[]).map(m=>{const own=m.role==='owner';const sel=h('select',{},h('option',{value:'manager',selected:m.role==='manager'},L('Manager','مدير')),h('option',{value:'inspector',selected:m.role==='inspector'},L('Inspector','مفتش')));
     return h('div',{class:'row wrap'},h('b',{style:'flex:1;overflow-wrap:anywhere;font-size:14px'},m.email+(own?' ('+L('owner','المالك')+')':'')),own?null:sel,
       own?null:h('button',{class:'btn s',type:'button',onClick:async()=>{try{const x=await c.rpc('aql_set_member_role',{p_workspace:ws,p_user:m.user_id,p_role:sel.value});if(x.error)throw x.error;note('Role updated.','تم تحديث الصلاحية.')}catch(e){note('Error: '+e.message,'خطأ: '+e.message)}}},L('Save role','حفظ'))
       ,own?null:h('button',{class:'btn s d',type:'button',onClick:async()=>{if(!confirm(L('Remove this member from the cloud workspace?','إزالة هذا العضو من مساحة العمل السحابية؟')))return;try{const x=await c.rpc('aql_remove_member',{p_workspace:ws,p_user:m.user_id});if(x.error)throw x.error;note('Member removed.','تمت إزالة العضو.');await loadMembers()}catch(e){note('Error: '+e.message,'خطأ: '+e.message)}}},'🗑'))}));
   note('Members loaded: '+(r.data||[]).length,'تم تحميل الأعضاء: '+(r.data||[]).length)};
 const sum=s=>['Done. Uploaded '+s.up+', downloaded '+s.down+', deleted from cloud '+s.del+', removed locally '+s.delLocal+', conflicts resolved '+s.conf+', skipped '+s.skip+'.'+(s.err?' First error: '+s.err:''),'اكتملت المزامنة. رفع '+s.up+'، تنزيل '+s.down+'، حذف من السحابة '+s.del+'، حذف محلي '+s.delLocal+'، تعارضات تمت معالجتها '+s.conf+'، متخطى '+s.skip+'.'+(s.err?' أول خطأ: '+s.err:'')];
 const done=async s=>{if(s.changed)await loadAll();const m=sum(s);note(m[0],m[1]);render()};
 return h('div',{class:'card form'},h('h3',{},'☁️ '+L('Cloud database & multi-device sync','قاعدة البيانات السحابية والمزامنة بين الأجهزة')),
   h('p',{class:'hint'},L('This connects the app to your own Supabase project. Keep the anon/public key only; never paste a service_role key here.','هذا يربط المنصة بمشروع Supabase الخاص بك. استخدم مفتاح anon/public فقط ولا تضع مفتاح service_role هنا.')),
   url,key,row(btn(L('Save cloud settings','حفظ إعدادات السحابة'),async()=>{if(!url.value.trim()||!key.value.trim())throw new Error(L('Both fields are required.','يجب إدخال الرابط والمفتاح.'));let u;try{u=new URL(url.value.trim())}catch(e){throw new Error(L('Project URL is invalid.','رابط المشروع غير صحيح.'))}if(u.protocol!=='https:')throw new Error(L('Use an HTTPS project URL.','يجب استخدام رابط HTTPS.'));cloudSaveCfg({url:url.value.trim().replace(/\/$/,''),anonKey:key.value.trim()});note('Cloud settings saved on this device.','تم حفظ إعدادات السحابة على هذا الجهاز.')}),btn(L('Test connection','اختبار الاتصال'),async()=>{const c=cloudClient();const r=await c.auth.getSession();if(r.error)throw r.error;const q=await c.from('aql_cloud_records').select('record_id',{head:true,count:'exact'}).limit(1);if(q.error)throw q.error;note('Connection successful. '+(r.data.session?'Signed in.':'Not signed in yet.'),'الاتصال ناجح. '+(r.data.session?'تم تسجيل الدخول.':'لم يتم تسجيل الدخول بعد.'))})),
   h('div',{class:'divider'}),h('h4',{},L('Cloud account','حساب السحابة')),email,pass,row(btn(L('Create account','إنشاء حساب'),async()=>{if(!email.value||pass.value.length<8)throw new Error(L('Enter email and a password of at least 8 characters.','أدخل البريد وكلمة مرور لا تقل عن 8 أحرف.'));const r=await cloudClient().auth.signUp({email:email.value.trim(),password:pass.value});if(r.error)throw r.error;note('Account request submitted. If email confirmation is enabled, confirm the email before signing in.','تم إرسال طلب إنشاء الحساب. إذا كان تأكيد البريد مفعلاً، أكد البريد قبل تسجيل الدخول.')}),btn(L('Sign in','تسجيل الدخول'),async()=>{const r=await cloudClient().auth.signInWithPassword({email:email.value.trim(),password:pass.value});if(r.error)throw r.error;note('Signed in to cloud account.','تم تسجيل الدخول للحساب السحابي.')}),btn(L('Sign out cloud','خروج من السحابة'),async()=>{const r=await cloudClient().auth.signOut();if(r.error)throw r.error;note('Signed out. Local data was not deleted.','تم تسجيل الخروج. لم تُحذف البيانات المحلية.')})),
   h('div',{class:'divider'}),h('h4',{},L('Shared workspace','مساحة العمل المشتركة')),workspace,code,row(btn(L('Create workspace','إنشاء مساحة عمل'),async()=>{if(!workspace.value.trim())throw new Error(L('Enter a workspace name.','أدخل اسم مساحة العمل.'));const r=await cloudClient().rpc('aql_create_workspace',{p_name:workspace.value.trim()});if(r.error)throw r.error;const x=Array.isArray(r.data)?r.data[0]:r.data;if(!x||!x.workspace_id)throw new Error(L('Workspace was created but no ID was returned. Check the SQL setup.','تم إنشاء مساحة العمل لكن لم يصل المعرّف. راجع إعداد SQL.'));localStorage.setItem(CLOUD_WS_KEY,x.workspace_id);const jc=x.join_code||'';note('Workspace created. Join code (share only with trusted users): '+jc,'تم إنشاء مساحة العمل. رمز الانضمام (شاركه مع الموثوقين فقط): '+jc);render()}),btn(L('Join workspace','الانضمام لمساحة'),async()=>{if(!code.value.trim())throw new Error(L('Enter the join code.','أدخل رمز الانضمام.'));const r=await cloudClient().rpc('aql_join_workspace',{p_code:code.value.trim()});if(r.error)throw r.error;localStorage.setItem(CLOUD_WS_KEY,r.data);note('Joined workspace as inspector. The manager can change your role.','تم الانضمام لمساحة العمل بصفة مفتش. يستطيع المدير تغيير صلاحيتك.');render()})),
   h('p',{class:'hint'},status()),
   row(btn(L('Upload local data to cloud','رفع البيانات المحلية للسحابة'),async()=>{await done(await cloudSync('push'))}),btn(L('Download cloud data to this device','تنزيل بيانات السحابة لهذا الجهاز'),async()=>{if(!confirm(L('Cloud versions will replace local records that were changed on both sides. Continue?','نسخ السحابة ستحل محل السجلات المعدلة في الجهتين. هل تريد المتابعة؟')))return;await done(await cloudSync('pull'))}),btn(L('Sync both ways','مزامنة في الاتجاهين'),async()=>{await done(await cloudSync('both'))})),
   h('label',{class:'chk'},h('input',{type:'checkbox',checked:localStorage.getItem(CLOUD_AUTO_KEY)!=='off',onChange:e=>localStorage.setItem(CLOUD_AUTO_KEY,e.target.checked?'on':'off')}),L('Automatic sync (when you save, when the app opens, and when another device changes data)','مزامنة تلقائية (عند الحفظ، وعند فتح التطبيق، وعند تغيير بيانات من جهاز آخر)')),
   msg,
   h('div',{class:'divider'}),h('h4',{},L('Cloud members & roles','أعضاء السحابة وصلاحياتهم')),
   h('p',{class:'hint'},L('Inspectors can add/edit inspections only. Managers can also change library, AQL plans, settings and delete records. Only the owner changes roles.','المفتش يضيف ويعدل الفحوصات فقط. المدير يعدل أيضاً المكتبة وخطط AQL والإعدادات ويحذف السجلات. المالك وحده يغير الصلاحيات.')),
   row(btn(L('Show members','عرض الأعضاء'),loadMembers),btn(L('New join code','رمز انضمام جديد'),async()=>{const r=await cloudClient().rpc('aql_rotate_join_code',{p_workspace:needWs()});if(r.error)throw r.error;note('New join code: '+r.data,'رمز الانضمام الجديد: '+r.data)})),membersBox,
   h('p',{class:'warn'},L('Run the latest AQL_Supabase_Setup.sql once in Supabase. Not synced by design: members and PINs (they stay on each device for security) and customer-comparison PDFs. When the same record changed on two devices, the newer edit wins (a device joining for the first time adopts the workspace settings).','شغّل أحدث ملف AQL_Supabase_Setup.sql مرة واحدة في Supabase. لا تتزامن عمداً: الأعضاء والأرقام السرية (تبقى على كل جهاز للأمان) وملفات PDF الخاصة بالمقارنات. عند تعديل نفس السجل على جهازين يفوز التعديل الأحدث (والجهاز الذي ينضم لأول مرة يتبنى إعدادات مساحة العمل).')));
}

/*SYNC-REGION-START*/
/* ---- photos: content-addressed upload (only what the cloud doesn't have yet), parallel download that reuses local copies ---- */
async function aqlPool(items,n,fn){let i=0;const w=async()=>{while(i<items.length){const k=i++;await fn(items[k],k)}};await Promise.all(Array.from({length:Math.min(n,items.length)},w))}
async function aqlHash24(s){const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));return[...new Uint8Array(b)].slice(0,12).map(x=>x.toString(16).padStart(2,'0')).join('')}
const aqlIsPhoto=v=>typeof v==='string'&&/^data:image\//i.test(v);
function aqlPhotoExt(v){const m=/^data:image\/([a-z0-9.+-]+)/i.exec(v);return((m&&m[1])||'jpeg').toLowerCase().replace('jpeg','jpg').replace(/[^a-z0-9]/g,'')||'jpg'}
async function aqlPhotoToCloud(root,c,ws,basePath,gc){
 const found=[];const walk=v=>{if(aqlIsPhoto(v)){found.push(v);return{__ph:found.length-1}}if(Array.isArray(v))return v.map(walk);if(v&&typeof v==='object'){const o={};for(const k of Object.keys(v))o[k]=walk(v[k]);return o}return v};
 const skel=walk(root);if(!found.length)return root;
 const names=new Array(found.length);await aqlPool(found,4,async(v,i)=>{names[i]='h-'+await aqlHash24(v)+'.'+aqlPhotoExt(v)});
 let have=new Set();try{const l=await c.storage.from('aql-photos').list(basePath,{limit:1000});if(l&&l.data)have=new Set(l.data.map(f=>f.name))}catch(e){}
 const byName=new Map();names.forEach((n,i)=>{if(!byName.has(n))byName.set(n,found[i])});
 await aqlPool([...byName.keys()].filter(n=>!have.has(n)),3,async n=>{const blob=await(await fetch(byName.get(n))).blob(),up=await c.storage.from('aql-photos').upload(basePath+'/'+n,blob,{contentType:blob.type||'image/jpeg',upsert:true});if(up.error)throw up.error});
 if(gc)[...have].filter(n=>/^photo-\d+\./.test(n)).forEach(n=>gc.push(basePath+'/'+n));
 const fix=v=>v&&typeof v==='object'?(Array.isArray(v)?v.map(fix):('__ph' in v?{__aqlCloudPhoto:basePath+'/'+names[v.__ph]}:Object.fromEntries(Object.entries(v).map(([k,x])=>[k,fix(x)])))):v;
 return fix(skel)}
async function aqlPhotoFromCloud(root,c,localObj){
 const refs=[];const walk=v=>{if(v&&typeof v==='object'&&!Array.isArray(v)&&typeof v.__aqlCloudPhoto==='string'){refs.push(v.__aqlCloudPhoto);return{__ph:refs.length-1}}if(Array.isArray(v))return v.map(walk);if(v&&typeof v==='object'){const o={};for(const k of Object.keys(v))o[k]=walk(v[k]);return o}return v};
 const skel=walk(root);if(!refs.length)return root;
 const out=new Array(refs.length),reuse=new Map();
 if(localObj&&refs.some(p=>/\/h-[0-9a-f]{24}\./.test(p))){const mine=[];const w2=v=>{if(aqlIsPhoto(v))mine.push(v);else if(Array.isArray(v))v.forEach(w2);else if(v&&typeof v==='object')Object.values(v).forEach(w2)};w2(localObj);
  await aqlPool(mine,4,async v=>{reuse.set('h-'+await aqlHash24(v)+'.'+aqlPhotoExt(v),v)})}
 const need=[];refs.forEach((p,i)=>{const n=p.slice(p.lastIndexOf('/')+1);if(reuse.has(n))out[i]=reuse.get(n);else need.push(i)});
 const cache=new Map();
 await aqlPool(need,4,async i=>{const p=refs[i];if(!cache.has(p))cache.set(p,(async()=>{const d=await c.storage.from('aql-photos').download(p);if(d.error)throw d.error;return await new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result);r.onerror=()=>rej(r.error||new Error('Could not read cloud photo'));r.readAsDataURL(d.data)})})());out[i]=await cache.get(p)});
 const fix=v=>v&&typeof v==='object'?(Array.isArray(v)?v.map(fix):('__ph' in v?out[v.__ph]:Object.fromEntries(Object.entries(v).map(([k,x])=>[k,fix(x)])))):v;
 return fix(skel)}
/* ---- safe two-way sync engine: per-record change detection, conflict rules, tombstones ---- */
const SYNC_NEW_META=ws=>({id:'syncmeta',ws,h:{},s:{},tomb:{},aud:{}});
async function syncHash(o){const s=JSON.stringify(o);try{const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('')}catch(e){return fbHash(s,'sync')}}
async function cloudRole(c,ws){const r=await c.rpc('aql_my_role',{p_workspace:ws});if(r.error){if(/aql_my_role|schema cache|does not exist|Could not find/i.test(r.error.message||''))return 'legacy';throw r.error}if(!r.data)throw new Error(L('This account is not a member of the workspace. Join it with the manager\'s code.','هذا الحساب ليس عضواً في مساحة العمل. انضم برمز المدير.'));return r.data}
async function cloudFetchPayloads(c,ws,keys){const by={};keys.forEach(k=>{const i=k.indexOf('/');(by[k.slice(0,i)]=by[k.slice(0,i)]||[]).push(k.slice(i+1))});const out=new Map();
 for(const [t,ids] of Object.entries(by))for(let i=0;i<ids.length;i+=20){const r=await c.from('aql_cloud_records').select('record_type,record_id,payload,updated_at').eq('workspace_id',ws).eq('record_type',t).in('record_id',ids.slice(i,i+20));if(r.error)throw r.error;for(const x of r.data)out.set(t+'/'+x.record_id,x)}return out}
async function cloudRemovePhotos(c,ws,type,id){try{const base=`${ws}/${type}/${encodeURIComponent(String(id)).replace(/%/g,'_')}`;const l=await c.storage.from('aql-photos').list(base);if(l&&l.data&&l.data.length)await c.storage.from('aql-photos').remove(l.data.map(f=>base+'/'+f.name))}catch(e){}}
async function cloudSyncCore(mode,opts){opts=opts||{};
 const c=cloudClient(),ws=localStorage.getItem(CLOUD_WS_KEY);
 if(!ws)throw new Error(L('Create or join a workspace first.','أنشئ مساحة عمل أو انضم إليها أولاً.'));
 const ses=await c.auth.getSession();if(ses.error)throw ses.error;if(!ses.data.session)throw new Error(L('Sign in to your cloud account first.','سجل الدخول إلى حساب السحابة أولاً.'));
 const role=await cloudRole(c,ws),mgr=role!=='inspector',canW=k=>mgr||k.startsWith('inspections/')||k.startsWith('kv/inspset_')||k.startsWith('kv/cust_')||k.startsWith('library/');
 let meta=await DB.get('kv','syncmeta');if(!meta||meta.ws!==ws)meta=SYNC_NEW_META(ws);['h','s','tomb','aud'].forEach(f=>meta[f]=meta[f]||{});
 const st={up:0,down:0,del:0,delLocal:0,conf:0,skip:0,err:'',changed:false,pull:{ins:[],other:false}},T='aql_cloud_records',OC={onConflict:'workspace_id,record_type,record_id'};
 const failed=new Set(),fail=(e,k)=>{st.skip++;if(k)failed.add(k);if(!st.err)st.err=(e&&e.message)||String(e)};
 const sput=(s,o)=>{DB.own++;DB.noKick=true;DB.noDirty=true;try{return DB.put(s,o)}finally{DB.noKick=false;DB.noDirty=false}};
 const rev0=DB.rev-DB.own,startT=Date.now(),dirtySnap=new Map(DB.dirty||[]);
 /* fast (automatic) runs only look at records changed since the last sync; manual runs and a daily run verify everything */
 const full=!opts.fast||!meta.fullAt||Date.now()-meta.fullAt>864e5;
 try{
  /* 1. cloud index (metadata only; the audit log is handled separately) */
  const idx=new Map();let from=0;
  while(true){const r=await c.from(T).select('record_type,record_id,updated_at').eq('workspace_id',ws).neq('record_type','audit').order('record_type').order('record_id').range(from,from+499);if(r.error)throw r.error;for(const x of r.data)idx.set(x.record_type+'/'+x.record_id,Date.parse(x.updated_at));if(r.data.length<500)break;from+=500}
  /* 2. local records: only the keys here; bodies (with photos) are read on demand */
  const local=new Map();
  for(const t of ['library','plans','inspections'])for(const k of await DB.keys(t))local.set(t+'/'+k,{store:t,type:t,id:String(k),rid:k,obj:undefined});
  for(const k of await DB.keys('kv')){const id=String(k);if(id==='settings'||id==='lists'||id.startsWith('inspset_')||id.startsWith('cust_')||id.startsWith('dlm_')||id.startsWith('ship_')||id.startsWith('ualesson_')||id.startsWith('shiplayout_'))local.set('kv/'+id,{store:'kv',type:'kv',id,rid:k,obj:undefined})}
  const LO=async k=>{const e=local.get(k);if(e.obj===undefined)e.obj=await DB.get(e.store,e.rid);return e.obj};
  const hc=new Map(),H=async k=>{if(!hc.has(k)){const e=local.get(k),o=await LO(k);hc.set(k,await syncHash(o));if(!e.keep)e.obj=undefined}return hc.get(k)};
  const lchg=async k=>(!full&&meta.h[k]!==undefined&&!dirtySnap.has(k))?false:(await H(k))!==meta.h[k];
  /* 3. decide per record */
  const toPull=new Set(),toPush=new Set(),toDelCloud=[],toDelLocal=[],conflicts=[];
  const keys=new Set([...local.keys(),...idx.keys()]);
  for(const k of keys){
   const L0=local.get(k),cs=idx.get(k),bs=meta.s[k],tomb=meta.tomb[k],cw=canW(k);
   if(!L0){
    if(cs===undefined){delete meta.tomb[k];delete meta.h[k];delete meta.s[k];continue}
    if(tomb){if(bs!==undefined&&cs===bs){if(mode!=='pull'&&cw)toDelCloud.push(k);else st.skip++}else{delete meta.tomb[k];if(mode!=='push')toPull.add(k)}continue}
    if(mode!=='push')toPull.add(k);continue}
   if(tomb)delete meta.tomb[k];
   if(cs===undefined){
    if(bs!==undefined){if(mode!=='push'&&!(await lchg(k)))toDelLocal.push(k);else if(mode!=='pull'&&cw)toPush.add(k);continue}
    if(mode!=='pull'&&cw)toPush.add(k);continue}
   const cch=bs===undefined||cs!==bs,lc=await lchg(k);
   if(!lc&&!cch)continue;
   if(lc&&!cch){if(mode!=='pull'&&cw)toPush.add(k);continue}
   if(!lc&&cch){if(mode!=='push')toPull.add(k);continue}
   conflicts.push(k);
  }
  /* 4. resolve conflicts (newer edit wins; explicit upload/download choose a side) */
  const need=[...toPull,...conflicts],fetched=need.length?await cloudFetchPayloads(c,ws,need):new Map();
  const ts=o=>Math.max(+o.updatedAt||0,+o.deletedAt||0);
  for(const k of conflicts){
   const row=fetched.get(k),lo=await LO(k),cw=canW(k);
   if(!row||!row.payload||typeof row.payload!=='object'){if(mode!=='pull'&&cw)toPush.add(k);continue}
   const co=row.payload;
   if(ts(lo)>0&&ts(co)>0&&ts(lo)===ts(co)){meta.h[k]=await H(k);meta.s[k]=idx.get(k);continue}
   st.conf++;let w;
   if(mode==='push')w=cw?'local':'cloud';else if(mode==='pull')w='cloud';
   else if(ts(lo)>0&&ts(co)>0)w=ts(lo)>ts(co)?'local':'cloud';
   else w=(meta.s[k]===undefined||!cw)?'cloud':'local';
   if(w==='local'&&cw)toPush.add(k);else toPull.add(k)}
  /* 5. pull (photos already on this device are reused, the rest download in parallel) */
  for(const k of toPull){try{const row=fetched.get(k);if(!row||!row.payload||typeof row.payload!=='object')continue;const i=k.indexOf('/'),type=k.slice(0,i);
    if(type==='kv'&&!['settings','lists'].includes(row.payload.id)&&!String(row.payload.id).startsWith('inspset_')&&!String(row.payload.id).startsWith('cust_')&&!String(row.payload.id).startsWith('dlm_')&&!String(row.payload.id).startsWith('ship_')&&!String(row.payload.id).startsWith('ualesson_')&&!String(row.payload.id).startsWith('shiplayout_'))continue;
    const lo=local.has(k)?await LO(k):null,x=await aqlPhotoFromCloud(row.payload,c,lo);if(local.has(k))local.get(k).obj=undefined;
    await sput(type,x);meta.h[k]=await syncHash(await DB.get(type,x.id));meta.s[k]=idx.get(k);st.down++;st.changed=true;if(type==='inspections')st.pull.ins.push(x.id);else st.pull.other=true}catch(e){fail(e,k)}}
  /* 6. push */
  let batch=[];const flush=async()=>{if(!batch.length)return;const part=batch;batch=[];const r=await c.from(T).upsert(part.map(b=>b.row),OC);if(r.error){part.forEach(b=>failed.add(b.k));throw r.error}part.forEach(b=>{meta.h[b.k]=b.lh;meta.s[b.k]=b.stamp;st.up++});
    const gcAll=part.flatMap(b=>b.gc);if(gcAll.length){try{await c.storage.from('aql-photos').remove(gcAll)}catch(e){}}};
  for(const k of toPush){try{const e=local.get(k);e.keep=true;const lh=await H(k),obj=await LO(k),gc=[],safe=encodeURIComponent(e.id).replace(/%/g,'_');
    const payload=await aqlPhotoToCloud(obj,c,ws,`${ws}/${e.type}/${safe}`,gc),iso=new Date().toISOString();e.obj=undefined;e.keep=false;
    batch.push({k,lh,gc,stamp:Date.parse(iso),row:{workspace_id:ws,record_type:e.type,record_id:e.id,payload,updated_at:iso}});if(batch.length>=10)await flush()}catch(e2){fail(e2,k)}}
  try{await flush()}catch(e){fail(e);batch=[]}
  /* 7. deletions */
  for(const k of toDelCloud){try{const i=k.indexOf('/'),type=k.slice(0,i),id=k.slice(i+1);const r=await c.from(T).delete().eq('workspace_id',ws).eq('record_type',type).eq('record_id',id);if(r.error)throw r.error;await cloudRemovePhotos(c,ws,type,id);delete meta.tomb[k];delete meta.h[k];delete meta.s[k];st.del++}catch(e){fail(e,k)}}
  for(const k of toDelLocal){try{const L0=local.get(k);DB.noTomb=true;DB.own++;try{await DB.del(L0.store,L0.rid)}finally{DB.noTomb=false}delete meta.h[k];delete meta.s[k];st.delLocal++;st.changed=true;st.pull.other=true}catch(e){fail(e,k)}}
  /* 8. audit log: push only what is new, pull only what is newer than the last pull (never the whole history) */
  if(mode!=='pull'){const ak=await DB.get('kv','audit'),items=(ak&&ak.items)||[],mine=items.map((x,i)=>({...x,id:String(x.id||x.at||i)})).filter(x=>!meta.aud[x.id]);
    for(let i=0;i<mine.length;i+=20){const part=mine.slice(i,i+20);const r=await c.from(T).upsert(part.map(x=>({workspace_id:ws,record_type:'audit',record_id:x.id,payload:x,updated_at:new Date().toISOString()})),OC);if(r.error){fail(r.error);break}part.forEach(x=>meta.aud[x.id]=1)}}
  if(mode!=='push'){let q=c.from(T).select('record_id,payload,updated_at').eq('workspace_id',ws).eq('record_type','audit');
    if(meta.audT)q=q.gt('updated_at',new Date(Date.parse(meta.audT)-6e5).toISOString()).order('updated_at',{ascending:true}).limit(1000);else q=q.order('updated_at',{ascending:false}).limit(500);
    const r=await q;if(r.error)fail(r.error);else if(r.data.length){const ak=await DB.get('kv','audit'),old=(ak&&ak.items)||[],have=new Set(old.map(x=>String(x.id||x.at))),add=r.data.map(x=>x.payload).filter(p=>p&&p.action&&!have.has(String(p.id||p.at)));
     meta.audT=r.data.reduce((m,x)=>x.updated_at>m?x.updated_at:m,meta.audT||'');r.data.forEach(x=>meta.aud[x.record_id]=1);
     if(add.length){const mp=new Map();[...old,...add].forEach((x,i)=>mp.set(String(x.id||x.at||i),x));await sput('kv',{id:'audit',items:[...mp.values()].sort((a,b)=>(b.at||0)-(a.at||0)).slice(0,500)})}}}
  {const ks=Object.keys(meta.aud);if(ks.length>6000)ks.slice(0,ks.length-4000).forEach(k=>delete meta.aud[k])}
  /* local changes that were handled are no longer "dirty" (a failed record stays dirty and is retried) */
  if(mode!=='pull'){for(const [k,v] of dirtySnap)if(!failed.has(k)&&DB.dirty.get(k)===v)DB.dirty.delete(k);if(DB.saveDirty)DB.saveDirty()}
  if(full&&!st.err)meta.fullAt=Date.now();
 }finally{
  try{const cur=await DB.get('kv','syncmeta');if(cur&&cur.ws===ws&&cur.tomb)for(const k in cur.tomb)if(!(k in meta.tomb)&&cur.tomb[k]>=startT)meta.tomb[k]=cur.tomb[k];await sput('kv',meta)}catch(e){}
 }
 CLOUD_SEEN={ws,rev:rev0};
 localStorage.setItem(CLOUD_LASTSYNC_KEY,String(Date.now()));
 return st;
}

/* automatic background sync (safe: only changed records, never blocks the form being edited) */
let CLOUD_AUTO_T=0;
async function cloudAuto(force){
 try{
  if(CLOUD_BUSY||localStorage.getItem(CLOUD_AUTO_KEY)==='off'||!navigator.onLine||!localStorage.getItem(CLOUD_WS_KEY))return;
  if(!force&&Date.now()-CLOUD_AUTO_T<60000)return;
  const cfg=cloudCfg();if(!cfg.url||!window.supabase||!window.supabase.createClient)return;
  const s=await cloudClient().auth.getSession();if(!s.data||!s.data.session){CLOUD_ST.s='signedout';cloudChip();return}
  CLOUD_UID=s.data.session.user.id;cloudRealtime();
  CLOUD_AUTO_T=Date.now();CLOUD_BUSY=true;
  const st=await cloudSync('both',{fast:true});
  CLOUD_LAST=(st.err?'Auto sync finished with errors: '+st.err:'');
  if(st.changed){if(st.pull&&!st.pull.other&&st.pull.ins.length&&!st.delLocal)await patchIns(st.pull.ins);else await loadAll();notifyNewReports();if(!dirty&&!(ROUTE.startsWith('#/new')||ROUTE.startsWith('#/i/')))render()}
 }catch(e){CLOUD_LAST='Auto sync failed: '+((e&&e.message)||e)}finally{CLOUD_BUSY=false}
}
async function patchIns(ids){for(const id of ids){const x=await DB.get('inspections',id);S.ins=S.ins.filter(y=>y.id!==id);S.trash=S.trash.filter(y=>y.id!==id);if(x){migratePhotos(x);(x.deletedAt?S.trash:S.ins).push(x)}}S.ins.sort((a,b)=>b.createdAt-a.createdAt);S.trash.sort((a,b)=>b.createdAt-a.createdAt)}
window.addEventListener('online',()=>cloudAuto(true));
document.addEventListener('visibilitychange',()=>{if(!document.hidden)cloudAuto()});
setTimeout(()=>cloudAuto(true),5000);
/* =====================================================================
   v3: per-inspector cloud account page, live alerts, file archive
   ===================================================================== */
const CLOUD_ST={s:'idle',err:''};            /* idle | off | signedout | busy | ok | err */
const FILES_AUTO_KEY='aql-files-auto-v1',PEND_KEY='aql-seen-pending-v1';
function cloudChipText(){
 if(!LS.get(CLOUD_WS_KEY))return '☁️ '+L('Not linked','غير مربوط');
 if(!navigator.onLine)return '☁️ '+L('Offline','بدون إنترنت');
 if(CLOUD_ST.s==='signedout')return '☁️ '+L('Sign in','سجّل الدخول');
 if(CLOUD_ST.s==='busy')return '☁️ '+L('Syncing…','مزامنة…');
 if(CLOUD_ST.s==='err')return '☁️ ⚠ '+L('Error','خطأ');
 const t=+LS.get(CLOUD_LASTSYNC_KEY)||0;
 return '☁️ ✓ '+(t?new Date(t).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}):'');
}
function cloudChipEl(){return h('a',{id:'cloud-chip',href:'#/cloud',class:'cloud-chip '+CLOUD_ST.s,title:CLOUD_ST.err||''},cloudChipText())}
function cloudChip(){const el=document.getElementById('cloud-chip');if(!el)return;el.textContent=cloudChipText();el.className='cloud-chip '+CLOUD_ST.s;el.title=CLOUD_ST.err||''}
window.addEventListener('offline',cloudChip);window.addEventListener('online',cloudChip);

/* sync wrapper: keeps the header chip up to date */
async function cloudSync(mode,opts){CLOUD_ST.s='busy';cloudChip();
 try{const st=await cloudSyncCore(mode,opts);CLOUD_ST.s=st.err?'err':'ok';CLOUD_ST.err=st.err||'';return st}
 catch(e){CLOUD_ST.s='err';CLOUD_ST.err=(e&&e.message)||String(e);throw e}
 finally{cloudChip()}}

/* push right after a local change (e.g. an inspector submits a report) instead of waiting for the 90 s timer */
let KICK_T=0,KICK_N=0;
function cloudKick(){clearTimeout(KICK_T);KICK_N=0;KICK_T=setTimeout(kickRun,2500)}
function kickRun(){if(CLOUD_BUSY&&KICK_N++<6){KICK_T=setTimeout(kickRun,3000);return}cloudAuto(true)}

/* small toast */
function toast(txt,href){let t=document.getElementById('toast');if(!t){t=h('div',{id:'toast',class:'toast noprint'});document.body.append(t)}
 t.textContent=txt;t.onclick=()=>{t.classList.remove('on');if(href)go(href)};t.classList.add('on');clearTimeout(t._t);t._t=setTimeout(()=>t.classList.remove('on'),9000)}

/* manager: tell me about NEW reports waiting for review (compares with what was already seen on this device) */
function notifyNewReports(){
 try{if(!isMgr())return;const first=LS.get(PEND_KEY)===null;let seen=[];try{seen=JSON.parse(LS.get(PEND_KEY)||'[]')}catch(e){}
  const keyOf=i=>i.id+'@'+(i.updatedAt||i.createdAt||0),cur=S.ins.filter(i=>i.status==='pending_review');
  const fresh=cur.filter(i=>!seen.includes(keyOf(i))&&i.createdBy!==S.me.id);
  LS.set(PEND_KEY,JSON.stringify(cur.map(keyOf).slice(-300)));
  if(first||!fresh.length)return;
  const who=[...new Set(fresh.map(i=>i.inspectorName).filter(Boolean))].join('، ');
  toast('📥 '+L(fresh.length+' new report(s) waiting for your review'+(who?' — '+who:''),'وصلك '+fresh.length+' تقرير جديد بانتظار مراجعتك'+(who?' — '+who:'')),'#/')}catch(e){}}

/* realtime: wakes the manager's app up the moment an inspector writes to the cloud */
let CLOUD_RT=null,CLOUD_RT_WS='',RT_T=0,FILES_HOOK=null;
function cloudRealtimeStop(){try{if(CLOUD_RT&&CLOUD_CLIENT)CLOUD_CLIENT.removeChannel(CLOUD_RT)}catch(e){}CLOUD_RT=null;CLOUD_RT_WS=''}
function cloudRealtime(){
 try{const ws=LS.get(CLOUD_WS_KEY);if(!ws||!window.supabase||!window.supabase.createClient)return;if(CLOUD_RT&&CLOUD_RT_WS===ws)return;cloudRealtimeStop();
  const c=cloudClient();CLOUD_RT_WS=ws;
  CLOUD_RT=c.channel('aql-'+ws).on('postgres_changes',{event:'*',schema:'public',table:'aql_cloud_records',filter:'workspace_id=eq.'+ws},p=>{
    try{const n=p.new||{};
     if(FILES_HOOK&&n.record_type==='files')FILES_HOOK();
     if(n.record_type==='audit')return;
    }catch(e){}
    clearTimeout(RT_T);RT_T=setTimeout(()=>cloudAuto(true),1200)}).subscribe();
 }catch(e){}}
let CLOUD_UID='';
window.addEventListener('load',()=>setTimeout(async()=>{try{const s=await cloudClient().auth.getSession();if(s.data&&s.data.session){CLOUD_UID=s.data.session.user.id;cloudRealtime()}else if(LS.get(CLOUD_WS_KEY)){CLOUD_ST.s='signedout';cloudChip()}}catch(e){}},3000));

/* ---------- "My Cloud" page — for every user (inspector or manager) ---------- */
function vCloud(){
 const email=h('input',{type:'email',placeholder:L('Email','البريد الإلكتروني'),autocomplete:'email'}),
  pass=h('input',{type:'password',placeholder:L('Password (8+ characters)','كلمة المرور (8 أحرف أو أكثر)'),autocomplete:'current-password'}),
  code=h('input',{placeholder:L('Join code from the manager (first time only)','رمز الانضمام من المدير (أول مرة فقط)'),autocomplete:'off',style:'text-transform:uppercase'}),
  msg=h('p',{class:'hint cloud-msg'},CLOUD_LAST),acct=h('div',{class:'stack'}),team=h('div',{class:'stack'});
 const note=(en,ar)=>{CLOUD_LAST=L(en,ar);msg.textContent=CLOUD_LAST};
 const guard=(label,fn,cls)=>h('button',{type:'button',class:'btn '+(cls||''),onClick:async e=>{const b=e.currentTarget;if(CLOUD_BUSY){note('Another cloud operation is running. Try again in a moment.','عملية سحابة أخرى قيد التنفيذ. حاول بعد لحظات.');return}
   CLOUD_BUSY=true;b.disabled=true;note('Working…','جارٍ التنفيذ…');try{await fn()}catch(err){const m=(err&&err.message)||String(err);note('Error: '+m,'خطأ: '+m)}finally{CLOUD_BUSY=false;b.disabled=false}}},label);
 /* after login: join with the code if given; otherwise find the workspace this account already belongs to (second device) */
 const finishAuth=async()=>{const c=cloudClient();
  if(code.value.trim()){const j=await c.rpc('aql_join_workspace',{p_code:code.value.trim()});if(j.error)throw j.error;LS.set(CLOUD_WS_KEY,j.data);code.value=''}
  else if(!LS.get(CLOUD_WS_KEY)){const s=await c.auth.getSession(),uid=s.data.session.user.id;
   const m=await c.from('aql_workspace_members').select('workspace_id,role').eq('user_id',uid);if(m.error)throw m.error;
   if(m.data&&m.data.length===1)LS.set(CLOUD_WS_KEY,m.data[0].workspace_id);
   else if(m.data&&m.data.length>1)LS.set(CLOUD_WS_KEY,m.data[0].workspace_id);}
  const s2=await c.auth.getSession();CLOUD_UID=s2.data.session?s2.data.session.user.id:'';
  if(!LS.get(CLOUD_WS_KEY)){CLOUD_ST.s='signedout';cloudChip();note('Signed in, but this account has no workspace yet. Enter the join code from your manager and press Sign in again.','تم تسجيل الدخول لكن الحساب غير مرتبط بمساحة عمل. اكتب رمز الانضمام من المدير ثم اضغط تسجيل الدخول.');await paint();return}
  cloudRealtime();note('Signed in. Syncing…','تم تسجيل الدخول. جارٍ المزامنة…');
  const st=await cloudSync('both');if(st.changed)await loadAll();note('Done. Sent '+st.up+', received '+st.down+'.'+(st.err?' First error: '+st.err:''),'اكتملت المزامنة. أُرسل '+st.up+'، وصل '+st.down+'.'+(st.err?' أول خطأ: '+st.err:''));
  await paint();render()};
 const signIn=guard(L('Sign in','تسجيل الدخول'),async()=>{if(!email.value.trim()||!pass.value)throw new Error(L('Enter email and password.','أدخل البريد وكلمة المرور.'));
   const r=await cloudClient().auth.signInWithPassword({email:email.value.trim(),password:pass.value});if(r.error)throw r.error;await finishAuth()},'p');
 const signUp=guard(L('Create account','إنشاء حساب'),async()=>{if(!email.value.trim()||pass.value.length<8)throw new Error(L('Enter email and a password of at least 8 characters.','أدخل البريد وكلمة مرور لا تقل عن 8 أحرف.'));
   const r=await cloudClient().auth.signUp({email:email.value.trim(),password:pass.value});if(r.error)throw r.error;
   if(r.data&&r.data.session){await finishAuth()}else note('Account created. Open the confirmation email, then come back and press Sign in (add the join code the first time).','تم إنشاء الحساب. افتح رسالة التأكيد في بريدك ثم ارجع واضغط تسجيل الدخول (واكتب رمز الانضمام أول مرة).')});
 const paint=async()=>{
  let ses=null;try{const s=await cloudClient().auth.getSession();ses=s.data&&s.data.session}catch(e){note('Error: '+e.message,'خطأ: '+e.message)}
  const ws=LS.get(CLOUD_WS_KEY),t=+LS.get(CLOUD_LASTSYNC_KEY)||0;
  if(!ses){acct.replaceChildren(h('div',{class:'card form'},h('h3',{},'☁️ '+L('Sign in to your cloud','سجّل الدخول إلى سحابتك')),
    h('p',{class:'hint'},L('Use one account per person. Reports you submit reach the manager automatically; the same account on another device brings your data there.','استخدم حساباً لكل شخص. التقارير التي ترسلها تصل للمدير تلقائياً، ونفس الحساب على جهاز آخر يجلب بياناتك إليه.')),
    email,pass,code,h('div',{class:'row wrap'},signIn,signUp)));team.replaceChildren();return}
  let role='';try{role=await cloudRole(cloudClient(),ws)}catch(e){role=''}
  const rl={owner:L('Owner','مالك'),manager:L('Manager','مدير'),inspector:L('Inspector','مفتش')}[role]||'—',mgr=role==='owner'||role==='manager';
  acct.replaceChildren(h('div',{class:'card form'},h('h3',{},'☁️ '+L('Your cloud','سحابتك')),
   h('div',{class:'kv'},h('span',{},L('Account','الحساب')),h('b',{},ses.user.email||'')),
   h('div',{class:'kv'},h('span',{},L('Role in the cloud','الصلاحية في السحابة')),h('b',{},ws?rl:L('Not linked','غير مربوط'))),
   h('div',{class:'kv'},h('span',{},L('Last sync','آخر مزامنة')),h('b',{},t?new Date(t).toLocaleString():L('never','لم تتم بعد'))),
   role==='inspector'?h('p',{class:'hint'},L('You can send inspections and files. You only see your own cloud copies; the manager sees everything.','تستطيع إرسال الفحوصات والملفات. ترى نسخك أنت فقط في السحابة، والمدير يرى الجميع.')):null,
   h('div',{class:'row wrap'},guard('🔄 '+L('Sync now','مزامنة الآن'),async()=>{const st=await cloudSync('both');if(st.changed)await loadAll();note('Done. Sent '+st.up+', received '+st.down+'.'+(st.err?' First error: '+st.err:''),'اكتملت المزامنة. أُرسل '+st.up+'، وصل '+st.down+'.'+(st.err?' أول خطأ: '+st.err:''));await paint();render()},'p'),
    guard(L('Sign out of cloud','خروج من السحابة'),async()=>{cloudRealtimeStop();const r=await cloudClient().auth.signOut();if(r.error)throw r.error;CLOUD_UID='';CLOUD_ST.s='signedout';cloudChip();note('Signed out. Local data was not deleted.','تم تسجيل الخروج. لم تُحذف البيانات المحلية.');await paint()})),
   h('label',{class:'chk'},h('input',{type:'checkbox',checked:LS.get(CLOUD_AUTO_KEY)!=='off',onChange:e=>LS.set(CLOUD_AUTO_KEY,e.target.checked?'on':'off')}),L('Automatic sync (when you save, when the app opens, and when another device changes data)','مزامنة تلقائية (عند الحفظ، وعند فتح التطبيق، وعند تغيير بيانات من جهاز آخر)'))));
  if(!mgr){team.replaceChildren();return}
  team.replaceChildren(h('div',{class:'card form'},h('h3',{},'👥 '+L('Inspectors in the cloud','المفتشون في السحابة')),
    h('div',{class:'row wrap'},guard(L('Show inspectors summary','عرض ملخص المفتشين'),async()=>{await teamSummary()}),
     guard(L('New join code for inspectors','رمز انضمام جديد للمفتشين'),async()=>{const r=await cloudClient().rpc('aql_rotate_join_code',{p_workspace:ws});if(r.error)throw r.error;try{await navigator.clipboard.writeText(r.data)}catch(e){}note('New join code (copied if allowed): '+r.data,'رمز الانضمام الجديد (تم نسخه إن سمح المتصفح): '+r.data)}),
     h('a',{class:'btn',href:'#/settings'},'⚙️ '+L('Workspace & roles','مساحة العمل والصلاحيات'))),
    h('div',{id:'team-out'})))};
 const teamSummary=async()=>{const c=cloudClient(),ws=LS.get(CLOUD_WS_KEY);
  const mem=await c.rpc('aql_list_members',{p_workspace:ws});if(mem.error)throw mem.error;
  const cnt=async type=>{const m=new Map();let from=0;while(true){const r=await c.from('aql_cloud_records').select('owner_id,updated_at').eq('workspace_id',ws).eq('record_type',type).range(from,from+999);if(r.error)throw r.error;
    r.data.forEach(x=>{const e=m.get(x.owner_id)||{n:0,t:0};e.n++;e.t=Math.max(e.t,Date.parse(x.updated_at)||0);m.set(x.owner_id,e)});if(r.data.length<1000)break;from+=1000}return m};
  const ins=await cnt('inspections'),fil=await cnt('files'),roleT={owner:L('Owner','مالك'),manager:L('Manager','مدير'),inspector:L('Inspector','مفتش')};
  const tb=h('tbody');(mem.data||[]).forEach(m=>{const a=ins.get(m.user_id)||{n:0,t:0},b=fil.get(m.user_id)||{n:0,t:0},last=Math.max(a.t,b.t);
    tb.append(h('tr',{},h('td',{style:'overflow-wrap:anywhere'},m.email),h('td',{},roleT[m.role]||m.role),h('td',{},a.n),h('td',{},b.n),h('td',{},last?new Date(last).toLocaleString():'—')))});
  const out=document.getElementById('team-out');if(out)out.replaceChildren(h('div',{style:'overflow-x:auto'},h('table',{class:'tbl'},h('thead',{},h('tr',{},[L('Account','الحساب'),L('Role','الصلاحية'),L('Reports in cloud','تقارير في السحابة'),L('Files in cloud','ملفات في السحابة'),L('Last activity','آخر نشاط')].map(t=>h('th',{},t)))),tb)));
  note('Summary loaded.','تم تحميل الملخص.')};
 setTimeout(paint,0);
 return h('div',{class:'stack'},acct,msg,team,h('p',{class:'warn'},L('Instant alerts reach the manager while the app is open. Offline work is kept on the device and sent when the internet returns. Members and PINs stay on each device by design.','التنبيه اللحظي يصل للمدير والتطبيق مفتوح. العمل بدون إنترنت يُحفظ على الجهاز ويُرسل عند عودة الإنترنت. الأعضاء والأرقام السرية تبقى على كل جهاز عمداً.')))}

/* ---------- File archive: device -> archive -> cloud ---------- */
const FILE_MAX=50*1024*1024;
const FILES_CLOUD=new Map();let FILES_CLOUD_OK=false,FILES_CLOUD_ERR='',FILES_CLOUD_AT=0;
const fmtSize=n=>n>=1048576?(n/1048576).toFixed(1)+' MB':n>=1024?Math.round(n/1024)+' KB':(n||0)+' B';
const fileIcon=m=>{const s=((m.mime||'')+' '+(m.name||'')).toLowerCase();return /pdf/.test(s)?'📕':/image\/|\.(png|jpe?g|gif|webp|heic)\b/.test(s)?'🖼':/sheet|excel|csv|\.xlsx?\b/.test(s)?'📊':/word|\.docx?\b/.test(s)?'📝':/zip|rar|7z/.test(s)?'🗜':'📄'};
const fileViewable=m=>{const s=((m.mime||'')+' '+(m.name||'')).toLowerCase();return /pdf|image\/|\.(png|jpe?g|gif|webp)\b/.test(s)};
async function filesSession(){const c=cloudClient(),ws=LS.get(CLOUD_WS_KEY);
 if(!ws)throw new Error(L('Link the cloud first (☁️ My Cloud).','اربط السحابة أولاً من صفحة ☁️ سحابتي.'));
 const s=await c.auth.getSession();if(s.error)throw s.error;
 if(!s.data.session)throw new Error(L('Sign in to the cloud first (☁️ My Cloud).','سجّل الدخول للسحابة أولاً من صفحة ☁️ سحابتي.'));
 CLOUD_UID=s.data.session.user.id;return{c,ws,user:s.data.session.user}}
async function filesCloudRefresh(force){
 if(!force&&FILES_CLOUD_OK&&Date.now()-FILES_CLOUD_AT<20000)return true;
 try{const {c,ws}=await filesSession();const rows=[];let from=0;
  while(true){const r=await c.from('aql_cloud_records').select('record_id,payload,owner_id,updated_at').eq('workspace_id',ws).eq('record_type','files').order('updated_at',{ascending:false}).range(from,from+199);if(r.error)throw r.error;rows.push(...r.data);if(r.data.length<200)break;from+=200}
  FILES_CLOUD.clear();rows.forEach(x=>FILES_CLOUD.set(x.record_id,x));
  for(const f of await DB.all('files')){if(f.cloud&&!FILES_CLOUD.has(f.id)){f.cloud=null;await DB.put('files',f)}}
  FILES_CLOUD_OK=true;FILES_CLOUD_ERR='';FILES_CLOUD_AT=Date.now();return true}
 catch(e){FILES_CLOUD_OK=false;FILES_CLOUD_ERR=(e&&e.message)||String(e);return false}}
async function fileToCloud(rec,blob){
 const {c,ws,user}=await filesSession();
 const ext=((String(rec.name).match(/\.([A-Za-z0-9]{1,8})$/)||[])[1]||'bin').toLowerCase(),path=`${ws}/${user.id}/${rec.id}/file.${ext}`;
 const up=await c.storage.from('aql-files').upload(path,blob,{contentType:rec.mime||'application/octet-stream',upsert:true});if(up.error)throw up.error;
 const payload={id:rec.id,name:rec.name,size:rec.size,mime:rec.mime||'',note:rec.note||'',orderNo:rec.orderNo||'',insId:rec.insId||'',createdAt:rec.createdAt,uploaderName:rec.uploaderName||'',uploaderEmail:user.email||'',path},iso=new Date().toISOString();
 const r=await c.from('aql_cloud_records').upsert({workspace_id:ws,record_type:'files',record_id:rec.id,payload,updated_at:iso},{onConflict:'workspace_id,record_type,record_id'});
 if(r.error){try{await c.storage.from('aql-files').remove([path])}catch(e){}throw r.error}
 rec.cloud={path,at:Date.now()};await DB.put('files',rec);FILES_CLOUD.set(rec.id,{record_id:rec.id,payload,owner_id:user.id,updated_at:iso});await audit('file_uploaded',rec.id,{name:rec.name})}
async function fileFromCloud(p){const {c}=await filesSession();const d=await c.storage.from('aql-files').download(p.path);if(d.error)throw d.error;return new Blob([d.data],{type:p.mime||d.data.type||'application/octet-stream'})}

/* ===== ربط الملفات بالفحوصات ===== */
let FILE_ROWS_CACHE=[];
const insChoices=()=>S.ins.filter(i=>!i.deletedAt&&(isMgr()||mine(i))).sort((a,b)=>(b.createdAt||0)-(a.createdAt||0)).slice(0,150);
const insLabel=i=>(i.orderNo||'—')+' · '+i.id+' · '+stL(i.status);
async function fileRowsAll(){await filesCloudRefresh(false);
 const locals=await DB.all('files'),m=new Map();
 locals.forEach(f=>m.set(f.id,{id:f.id,loc:f,cl:FILES_CLOUD.get(f.id)||null,m:f}));
 FILES_CLOUD.forEach((x,id)=>{if(!m.has(id))m.set(id,{id,loc:null,cl:x,m:x.payload||{}})});
 let rows=[...m.values()];if(!isMgr())rows=rows.filter(r=>r.loc||(r.cl&&(r.cl.owner_id===CLOUD_UID||(r.cl.payload&&r.cl.payload.assignedTo===CLOUD_UID))));
 rows.forEach(r=>{r.state=r.loc&&r.cl?'both':r.loc?'dev':'cloud';r.insId=r.loc?(r.loc.insId||''):((r.cl&&r.cl.payload&&r.cl.payload.insId)||'')});
 FILE_ROWS_CACHE=rows;return rows}
async function fileBlob(r){if(r.loc){const d=await DB.get('filedata',r.id);if(d&&d.blob)return d.blob}if(r.cl)return await fileFromCloud(r.cl.payload);throw new Error(L('File not found.','لم يُعثر على الملف.'))}
async function fileOpenRow(r){const w=window.open('','_blank');try{const b=await fileBlob(r),u=URL.createObjectURL(new Blob([b],{type:r.m.mime||b.type}));if(w)w.location.href=u;else cmpSaveBlob(b,r.m.name);setTimeout(()=>URL.revokeObjectURL(u),60000)}catch(e){if(w)w.close();throw e}}
async function fileSetIns(r,insId){
 const i=insId?(S.ins.find(x=>x.id===insId)||(D&&D.id===insId?D:null)):null,ord=i?(i.orderNo||''):'';
 if(r.loc){r.loc.insId=insId||'';if(ord)r.loc.orderNo=ord;r.loc.updatedAt=Date.now();await DB.put('files',r.loc)}
 let warn='';
 if(r.cl){try{const {c,ws}=await filesSession(),payload={...(r.cl.payload||{}),insId:insId||''};if(ord)payload.orderNo=ord;const iso=new Date().toISOString();
   const u=await c.from('aql_cloud_records').upsert({workspace_id:ws,record_type:'files',record_id:r.id,payload,updated_at:iso},{onConflict:'workspace_id,record_type,record_id'});if(u.error)throw u.error;
   FILES_CLOUD.set(r.id,{...r.cl,payload,updated_at:iso})}catch(e){warn=(e&&e.message)||String(e)}}
 await audit(insId?'file_linked':'file_unlinked',r.id,{ins:insId||'',name:(r.m&&r.m.name)||''});return warn}
async function fileAddRecs(fs,opt){let ok=0,big=0,errs=0,first='';const added=[];
 for(const f of fs){if(f.size>FILE_MAX){big++;continue}
  const buf=await f.arrayBuffer(),blob=new Blob([buf],{type:f.type||'application/octet-stream'}),rec={id:'f_'+Date.now().toString(36)+uid(5),name:f.name,size:f.size,mime:f.type||'',note:opt.note||'',orderNo:opt.orderNo||'',insId:opt.insId||'',createdAt:Date.now(),updatedAt:Date.now(),createdBy:S.me.id,uploaderName:S.me.name,cloud:null};
  await DB.put('files',rec);await DB.put('filedata',{id:rec.id,blob});await audit('file_added',rec.id,{name:rec.name,ins:rec.insId});added.push({rec,blob});ok++}
 if(LS.get(FILES_AUTO_KEY)==='on'&&navigator.onLine)for(const a of added){try{await fileToCloud(a.rec,a.blob)}catch(e){errs++;if(!first)first=(e&&e.message)||String(e)}}
 return{ok,big,errs,first}}
/* ===== ملف التشغيل — ماسح مستندات بمميزات CamScanner: كشف الحواف تلقائياً، قص وتصحيح الميل، تحسين (ألوان سحرية / رمادي / أبيض وأسود)، تدوير، صفحات متعددة، تصدير PDF ===== */
function scBox(a,w,hh,r){const t=new Float32Array(a.length),o=new Float32Array(a.length),n=2*r+1,cx=v=>v<0?0:v>=w?w-1:v,cy=v=>v<0?0:v>=hh?hh-1:v;
  for(let y=0;y<hh;y++){const row=y*w;let s=0;for(let k=-r;k<=r;k++)s+=a[row+cx(k)];for(let x=0;x<w;x++){t[row+x]=s/n;s+=a[row+cx(x+r+1)]-a[row+cx(x-r)]}}
  for(let x=0;x<w;x++){let s=0;for(let k=-r;k<=r;k++)s+=t[cy(k)*w+x];for(let y=0;y<hh;y++){o[y*w+x]=s/n;s+=t[cy(y+r+1)*w+x]-t[cy(y-r)*w+x]}}
  return o}
const scArea=q=>Math.abs(q.reduce((s,p,k)=>{const n=q[(k+1)%4];return s+p[0]*n[1]-n[0]*p[1]},0))/2;
const scFull=(W,H,m=.03)=>[[W*m,H*m],[W*(1-m),H*m],[W*(1-m),H*(1-m)],[W*m,H*(1-m)]];
function scConvex(q){let sg=0;for(let k=0;k<4;k++){const a=q[k],b=q[(k+1)%4],c=q[(k+2)%4],z=(b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0]);if(Math.abs(z)<1e-6)return false;const s=Math.sign(z);if(sg&&s!==sg)return false;sg=s}return true}
/* يكتشف حواف الورقة: أكبر منطقة فاتحة قليلة التشبّع ← الغلاف المحدّب ← أكبر شكل رباعي داخله (يشتغل حتى لو الورقة مايلة) */
function scHull(P){P=P.slice().sort((a,b)=>a[0]-b[0]||a[1]-b[1]);const cr=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]),lo=[],up=[];
  for(const p of P){while(lo.length>=2&&cr(lo[lo.length-2],lo[lo.length-1],p)<=0)lo.pop();lo.push(p)}
  for(let i=P.length-1;i>=0;i--){const p=P[i];while(up.length>=2&&cr(up[up.length-2],up[up.length-1],p)<=0)up.pop();up.push(p)}
  lo.pop();up.pop();return lo.concat(up)}
function scMaxQuad(H){const n=H.length,tri=(a,b,c)=>Math.abs((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]));let best=-1,res=null;
  for(let i=0;i<n;i++)for(let k=i+2;k<n;k++){if(i+n-k<2)continue;let bj=-1,aj=-1,bl=-1,al=-1;
    for(let j=i+1;j<k;j++){const a=tri(H[i],H[j],H[k]);if(a>aj){aj=a;bj=j}}
    for(let l=k+1;l<i+n;l++){const a=tri(H[i],H[k],H[l%n]);if(a>al){al=a;bl=l%n}}
    if(aj+al>best){best=aj+al;res=[H[i],H[bj],H[k],H[bl]]}}
  if(!res)return null;const cx=res.reduce((s,p)=>s+p[0],0)/4,cy=res.reduce((s,p)=>s+p[1],0)/4;res.sort((a,b)=>Math.atan2(a[1]-cy,a[0]-cx)-Math.atan2(b[1]-cy,b[0]-cx));
  let s0=0;res.forEach((p,k)=>{if(p[0]+p[1]<res[s0][0]+res[s0][1])s0=k});return res.slice(s0).concat(res.slice(0,s0))}
function scDetect(src,st){try{st=st||{};const W0=src.videoWidth||src.naturalWidth||src.width,H0=src.videoHeight||src.naturalHeight||src.height;if(!W0||!H0)return null;
  const r=Math.min(1,(st.max||300)/Math.max(W0,H0)),w=Math.max(8,Math.round(W0*r)),hh=Math.max(8,Math.round(H0*r));let c=st.cv;if(!c)c=st.cv=document.createElement('canvas');if(c.width!==w)c.width=w;if(c.height!==hh)c.height=hh;
  const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(src,0,0,w,hh);const d=x.getImageData(0,0,w,hh).data,N=w*hh,g=new Float32Array(N);
  for(let k=0;k<N;k++){const R=d[k*4],G=d[k*4+1],B=d[k*4+2];g[k]=Math.max(0,R*.299+G*.587+B*.114-(Math.max(R,G,B)-Math.min(R,G,B))*.6)}
  const b=scBox(g,w,hh,2),hist=new Float64Array(256);for(let k=0;k<N;k++)hist[Math.min(255,b[k]|0)]++;
  let sum=0;for(let k=0;k<256;k++)sum+=k*hist[k];let sB=0,wB=0,best=-1,T0=128;
  for(let k=0;k<256;k++){wB+=hist[k];if(!wB)continue;const wF=N-wB;if(!wF)break;sB+=k*hist[k];const v=wB*wF*(sB/wB-(sum-sB)/wF)**2;if(v>best){best=v;T0=k}}
  const T=st.T==null?T0:st.T*.6+T0*.4;st.T=T;
  const m=new Uint8Array(N);for(let k=0;k<N;k++)m[k]=b[k]>T?1:0;
  const lab=new Int32Array(N),stk=new Int32Array(N);let bestL=0,bestA=0,L0=0;
  for(let k=0;k<N;k++){if(!m[k]||lab[k])continue;L0++;let sp=0,area=0;stk[sp++]=k;lab[k]=L0;
    while(sp){const p=stk[--sp];area++;const px=p%w,py=(p-px)/w;
      if(px>0&&m[p-1]&&!lab[p-1]){lab[p-1]=L0;stk[sp++]=p-1}if(px<w-1&&m[p+1]&&!lab[p+1]){lab[p+1]=L0;stk[sp++]=p+1}
      if(py>0&&m[p-w]&&!lab[p-w]){lab[p-w]=L0;stk[sp++]=p-w}if(py<hh-1&&m[p+w]&&!lab[p+w]){lab[p+w]=L0;stk[sp++]=p+w}}
    if(area>bestA){bestA=area;bestL=L0}}
  if(bestA<N*.1)return null;
  const pts=[];for(let y=0;y<hh;y++){let a=-1,e=-1;for(let xx=0;xx<w;xx++)if(lab[y*w+xx]===bestL){if(a<0)a=xx;e=xx}if(a>=0){pts.push([a,y],[e+1,y],[a,y+1],[e+1,y+1])}}
  let H=scHull(pts);if(H.length<4)return null;if(H.length>120){const s=H.length/120;H=Array.from({length:120},(_,k)=>H[Math.floor(k*s)])}
  const q0=scMaxQuad(H);if(!q0)return null;const q=q0.map(([px,py])=>[Math.min(W0,Math.max(0,px/r)),Math.min(H0,Math.max(0,py/r))]);
  return scArea(q)>=W0*H0*.1&&scConvex(q)?q:null}catch(e){return null}}
function scSolve(A,b){const n=b.length;for(let c=0;c<n;c++){let p=c;for(let r=c+1;r<n;r++)if(Math.abs(A[r][c])>Math.abs(A[p][c]))p=r;[A[c],A[p]]=[A[p],A[c]];[b[c],b[p]]=[b[p],b[c]];
  for(let r=c+1;r<n;r++){const f=A[r][c]/A[c][c];for(let k=c;k<n;k++)A[r][k]-=f*A[c][k];b[r]-=f*b[c]}}
  const x=Array(n).fill(0);for(let r=n-1;r>=0;r--){let s=b[r];for(let k=r+1;k<n;k++)s-=A[r][k]*x[k];x[r]=s/A[r][r]}return x}
function scHomo(dst,src){const A=[],b=[];for(let k=0;k<4;k++){const[u,v]=dst[k],[x,y]=src[k];A.push([u,v,1,0,0,0,-u*x,-v*x]);b.push(x);A.push([0,0,0,u,v,1,-u*y,-v*y]);b.push(y)}return[...scSolve(A,b),1]}
/* قص المنظور: يحوّل الشكل الرباعي المائل إلى صفحة مستقيمة */
function scWarp(img,q){const dd=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);let W=Math.max(dd(q[0],q[1]),dd(q[3],q[2])),H=Math.max(dd(q[0],q[3]),dd(q[1],q[2]));
  const s=Math.min(1,1800/Math.max(W,H));W=Math.max(2,Math.round(W*s));H=Math.max(2,Math.round(H*s));
  const m=scHomo([[0,0],[W,0],[W,H],[0,H]],q),sw=img.width,sh=img.height,sd=img.getContext('2d',{willReadFrequently:true}).getImageData(0,0,sw,sh).data;
  const out=document.createElement('canvas');out.width=W;out.height=H;const ox=out.getContext('2d'),od=ox.createImageData(W,H),o=od.data;
  for(let v=0;v<H;v++){const vv=v+.5;for(let u=0;u<W;u++){const uu=u+.5,z=m[6]*uu+m[7]*vv+1;let X=(m[0]*uu+m[1]*vv+m[2])/z-.5,Y=(m[3]*uu+m[4]*vv+m[5])/z-.5;
    X=X<0?0:X>sw-1.001?sw-1.001:X;Y=Y<0?0:Y>sh-1.001?sh-1.001:Y;const x0=X|0,y0=Y|0,fx=X-x0,fy=Y-y0,i00=(y0*sw+x0)*4,i10=i00+4,i01=i00+sw*4,i11=i01+4,t=(v*W+u)*4;
    for(let ch=0;ch<3;ch++)o[t+ch]=(sd[i00+ch]*(1-fx)+sd[i10+ch]*fx)*(1-fy)+(sd[i01+ch]*(1-fx)+sd[i11+ch]*fx)*fy;o[t+3]=255}}
  ox.putImageData(od,0,0);return out}
/* التحسين: إزالة الظلال وتبييض الخلفية وتقوية الكتابة */
function scFilter(src,mode){const W=src.width,H=src.height,c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(src,0,0);if(mode==='orig')return c;
  const id=x.getImageData(0,0,W,H),d=id.data,N=W*H,s=Math.max(1,Math.round(Math.max(W,H)/96)),sw=Math.ceil(W/s),sh=Math.ceil(H/s);
  const sm=document.createElement('canvas');sm.width=sw;sm.height=sh;const sx=sm.getContext('2d',{willReadFrequently:true});sx.drawImage(src,0,0,sw,sh);const sd=sx.getImageData(0,0,sw,sh);
  let lum=new Float32Array(sw*sh);for(let k=0;k<sw*sh;k++)lum[k]=Math.max(sd.data[k*4],sd.data[k*4+1],sd.data[k*4+2]);
  for(let it=0;it<3;it++){const o=new Float32Array(lum.length);for(let yy=0;yy<sh;yy++)for(let xx=0;xx<sw;xx++){let mx=0;for(let dy=-1;dy<=1;dy++){const Y=Math.min(sh-1,Math.max(0,yy+dy));for(let dx=-1;dx<=1;dx++){const v=lum[Y*sw+Math.min(sw-1,Math.max(0,xx+dx))];if(v>mx)mx=v}}o[yy*sw+xx]=mx}lum=o}
  lum=scBox(lum,sw,sh,2);for(let k=0;k<sw*sh;k++){sd.data[k*4]=sd.data[k*4+1]=sd.data[k*4+2]=lum[k];sd.data[k*4+3]=255}sx.putImageData(sd,0,0);
  const bg=document.createElement('canvas');bg.width=W;bg.height=H;const bx=bg.getContext('2d',{willReadFrequently:true});bx.imageSmoothingEnabled=true;bx.imageSmoothingQuality='high';bx.drawImage(sm,0,0,W,H);const bd=bx.getImageData(0,0,W,H).data;
  const lut=new Uint8ClampedArray(256);for(let v=0;v<256;v++)lut[v]=v>=232?255:255*Math.pow(v/232,1.55);
  const Yl=mode==='magic'?null:new Float32Array(N);
  for(let k=0;k<N;k++){const i=k*4,f=248/Math.max(48,bd[i]);let r=lut[Math.min(255,d[i]*f|0)],g=lut[Math.min(255,d[i+1]*f|0)],b=lut[Math.min(255,d[i+2]*f|0)];
    if(Yl){Yl[k]=r*.299+g*.587+b*.114}else{const m=(r+g+b)/3;d[i]=m+(r-m)*1.3;d[i+1]=m+(g-m)*1.3;d[i+2]=m+(b-m)*1.3}}
  if(mode==='gray'){for(let k=0;k<N;k++)d[k*4]=d[k*4+1]=d[k*4+2]=Yl[k]}
  else if(mode==='bw'){const mean=scBox(Yl,W,H,Math.max(8,Math.round(Math.max(W,H)/50)));for(let k=0;k<N;k++){const v=Yl[k]<Math.min(mean[k]-14,215)?0:255;d[k*4]=d[k*4+1]=d[k*4+2]=v}}
  x.putImageData(id,0,0);return c}
function scRot(src){const c=document.createElement('canvas');c.width=src.height;c.height=src.width;const x=c.getContext('2d');x.translate(c.width,0);x.rotate(Math.PI/2);x.drawImage(src,0,0);return c}
function scCanvas(srcOrFile,max=2400){return new Promise((res,rej)=>{const isF=typeof srcOrFile!=='string',u=isF?URL.createObjectURL(srcOrFile):srcOrFile,im=new Image();
  im.onload=()=>{const r=Math.min(1,max/Math.max(im.naturalWidth,im.naturalHeight)),c=document.createElement('canvas');c.width=Math.round(im.naturalWidth*r);c.height=Math.round(im.naturalHeight*r);const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(im,0,0,c.width,c.height);if(isF)URL.revokeObjectURL(u);res(c)};
  im.onerror=()=>{if(isF)URL.revokeObjectURL(u);rej(new Error('img'))};im.src=u})}
function scPreview(src){const ov=h('div',{style:'position:fixed;inset:0;z-index:100000;background:rgba(0,0,0,.9);display:flex;align-items:center;justify-content:center;padding:12px;cursor:zoom-out',onClick:()=>ov.remove()},h('img',{src,style:'max-width:100%;max-height:100%;object-fit:contain;background:#fff'}));document.body.append(ov)}
async function opFilePdf(list,name){if(!window.jspdf)throw new Error('PDF library missing');const pdf=new window.jspdf.jsPDF({unit:'mm',format:'a4',orientation:'portrait',compress:true});
  for(let k=0;k<list.length;k++){const c=await scCanvas(list[k].p,2400),M=6,aw=210-2*M,ah=297-2*M,r=Math.min(aw/c.width,ah/c.height),w=c.width*r,hh=c.height*r;if(k)pdf.addPage();pdf.addImage(c.toDataURL('image/jpeg',.88),'JPEG',(210-w)/2,(297-hh)/2,w,hh,undefined,'FAST')}
  cmpSaveBlob(pdf.output('blob'),name)}
function openScanner(existing,onDone){
  const rtl=S.lang==='ar';let pages=(existing||[]).map(x=>({out:x.p,at:x.at||Date.now()})),stream=null,loopT=null,raf=0,queue=[],busy=false,changed=false;
  let auto=LS.get('scan-auto')!=='0';const batch=true;
  const ov=h('div',{dir:rtl?'rtl':'ltr',style:'position:fixed;inset:0;z-index:99999;background:#0b0f14;color:#fff;display:flex;flex-direction:column;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)'});
  const top=h('div',{style:'display:flex;align-items:center;gap:8px;padding:10px 12px;border-bottom:1px solid #1f2933'}),main=h('div',{style:'flex:1;min-height:0;position:relative;display:flex;align-items:center;justify-content:center;overflow:hidden'}),bot=h('div',{style:'display:flex;flex-direction:column;align-items:center;gap:10px;padding:10px 12px 14px'});
  ov.append(top,main,bot);document.body.append(ov);
  const B=(t,fn,st)=>h('button',{type:'button',onClick:fn,style:'background:#1f2933;color:#fff;border:1px solid #334155;border-radius:999px;padding:9px 14px;font-size:14px;cursor:pointer;'+(st||'')},t);
  const P='background:#16a34a;border-color:#16a34a;font-weight:700',row=(...k)=>h('div',{style:'display:flex;align-items:center;justify-content:center;gap:8px;flex-wrap:wrap;width:100%'},...k);
  const stopCam=()=>{clearTimeout(loopT);loopT=null;cancelAnimationFrame(raf);raf=0;if(stream){stream.getTracks().forEach(t=>t.stop());stream=null}};
  const close=()=>{stopCam();ov.remove();document.removeEventListener('keydown',esc)},esc=e=>{if(e.key==='Escape')tryClose()};document.addEventListener('keydown',esc);
  const tryClose=()=>{if(changed&&!confirm(L('Close the scanner without saving the pages?','إغلاق الماسح بدون حفظ الصفحات؟')))return;close()};
  const header=(t,...extra)=>top.replaceChildren(B('✕',tryClose),h('b',{style:'flex:1;font-size:16px'},t),...extra,pages.length?h('span',{style:'font-size:13px;opacity:.85'},'📄 '+pages.length):null);
  const addPage=(img,q,mode,out,idx)=>{const pg={out,at:Date.now(),src:img,q:q.map(p=>p.slice()),mode};if(idx!=null)pages[idx]=pg;else pages.push(pg);changed=true};
  const quick=(img,q)=>scFilter(scWarp(img,q),'magic').toDataURL('image/jpeg',.85);
  const pickFiles=cam=>{const i=document.createElement('input');i.type='file';i.accept='image/*';if(cam)i.capture='environment';i.multiple=!cam;i.onchange=()=>{queue=[...i.files].filter(f=>f.type.startsWith('image/'));nextQueued()};i.click()};
  async function nextQueued(){busy=false;if(!queue.length){camStage();return}const f=queue.shift();stopCam();
    try{const img=await scCanvas(f);if(batch){const q=scDetect(img,{max:400})||scFull(img.width,img.height);addPage(img,q,'magic',quick(img,q));nextQueued()}else cropStage(img)}catch(e){alert(L('Could not read image.','تعذرت قراءة الصورة.'));nextQueued()}}
  async function camStage(){stopCam();busy=false;header(L('Scan operation file','تصوير ملف التشغيل'));
    const video=h('video',{playsinline:true,autoplay:true,style:'width:100%;height:100%;object-fit:cover;background:#000'});video.muted=true;
    const flash=h('div',{style:'position:absolute;inset:0;background:#fff;opacity:0;pointer-events:none;transition:opacity .2s'});
    const hint=h('div',{style:'position:absolute;top:12px;left:50%;transform:translateX(-50%);background:rgba(0,0,0,.6);padding:7px 14px;border-radius:999px;font-size:14px;white-space:nowrap'},L('Point the camera at the paper','وجّه الكاميرا على الورقة'));
    main.replaceChildren(video,flash,hint);
    const shot=h('button',{type:'button','aria-label':'capture',onClick:()=>capture(),style:'width:72px;height:72px;border-radius:50%;border:5px solid #0b0f14;background:#fff;box-shadow:0 0 0 3px #fff;cursor:pointer;flex:none'});
    const tg=(label,get,set)=>{const b=B('',()=>{set(!get());paint()}),paint=()=>{b.textContent=label+' '+(get()?'✓':'');b.style.background=get()?'#16a34a':'#1f2933';b.style.borderColor=get()?'#16a34a':'#334155'};paint();return b};
    const torchB=B('🔦',null,'display:none');
    const paintBot=()=>{const last=pages[pages.length-1];
      bot.replaceChildren(row(tg('⚡ '+L('Auto capture','التقاط تلقائي'),()=>auto,v=>{auto=v;LS.set('scan-auto',v?'1':'0')}),torchB),
        row(B('🖼',()=>pickFiles(false),'width:52px;height:52px;padding:0;font-size:20px'),shot,
          last?h('button',{type:'button',onClick:()=>{stopCam();reviewStage()},style:'position:relative;width:52px;height:64px;padding:0;border:2px solid #fff;border-radius:6px;background:#fff;cursor:pointer;flex:none'},h('img',{src:last.out,style:'width:100%;height:100%;object-fit:cover;border-radius:4px'}),h('span',{style:'position:absolute;top:-8px;'+(rtl?'left':'right')+':-8px;background:#16a34a;color:#fff;border-radius:999px;font-size:11px;font-weight:700;padding:2px 6px'},pages.length)):h('span',{style:'width:52px;flex:none'})))};
    paintBot();
    const noCam=()=>{main.replaceChildren(h('div',{style:'text-align:center;padding:20px;max-width:420px'},h('p',{},L('Live camera is not available here (it needs HTTPS and camera permission). You can still take a photo with the phone camera:','الكاميرا المباشرة غير متاحة هنا (تحتاج HTTPS وإذن الكاميرا). يمكنك التصوير بكاميرا الموبايل:')),B('📷 '+L('Open camera','فتح الكاميرا'),()=>pickFiles(true),P)));shot.style.display='none'};
    if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia){noCam();return}
    try{stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080}},audio:false})}catch(e){noCam();return}
    if(!ov.isConnected||!video.isConnected){stopCam();return}
    video.srcObject=stream;try{await video.play()}catch(e){}
    const trk=stream.getVideoTracks()[0];try{const cp=trk.getCapabilities&&trk.getCapabilities()||{};
      if(cp.focusMode&&cp.focusMode.includes('continuous'))trk.applyConstraints({advanced:[{focusMode:'continuous'}]}).catch(()=>{});
      if(cp.torch){let on=false;torchB.style.display='';torchB.onclick=async()=>{on=!on;try{await trk.applyConstraints({advanced:[{torch:on}]})}catch(e){}torchB.style.background=on?'#ca8a04':'#1f2933'}}}catch(e){}
    /* بدون إطار أخضر: التصوير التلقائي بيستنى بس إن الموبايل يثبت (مقارنة خفيفة بين لقطتين صغيرتين) */
    const sc=document.createElement('canvas');sc.width=32;sc.height=24;const sx=sc.getContext('2d',{willReadFrequently:true});let prev=null,stableMs=0,lastT=0,needNew=false,born=performance.now();
    const tick=()=>{if(!stream)return;
      if(video.videoWidth&&!busy){sx.drawImage(video,0,0,32,24);const d=sx.getImageData(0,0,32,24).data,cur=new Float32Array(768);for(let k=0;k<768;k++)cur[k]=d[k*4]*.299+d[k*4+1]*.587+d[k*4+2]*.114;
        let df=0;if(prev){for(let k=0;k<768;k++)df+=Math.abs(cur[k]-prev[k]);df/=768}prev=cur;
        const now=performance.now(),dt=lastT?now-lastT:0;lastT=now;
        if(df>9)needNew=false;
        if(prev&&df<2.5&&now-born>1500)stableMs+=dt;else stableMs=0;
        const pr=auto&&!needNew?Math.min(100,stableMs/11):0;shot.style.background=pr?`conic-gradient(#22c55e ${pr}%,#fff ${pr}%)`:'#fff';
        hint.textContent=needNew?L('Move to the next page','انقل للصفحة التالية'):auto?(pr?L('Hold still…','ثبّت الموبايل…'):L('Point at the paper','وجّه الكاميرا على الورقة')):L('Tap to capture','اضغط للتصوير');
        if(auto&&!needNew&&stableMs>1100)capture()}
      loopT=setTimeout(tick,120)};
    tick();
    async function capture(){if(busy||!video.videoWidth)return;busy=true;try{navigator.vibrate&&navigator.vibrate(30)}catch(e){}flash.style.opacity=.75;setTimeout(()=>{flash.style.opacity=0},110);
      const vw=video.videoWidth,vh=video.videoHeight,r=Math.min(1,2400/Math.max(vw,vh)),c=document.createElement('canvas');c.width=Math.round(vw*r);c.height=Math.round(vh*r);c.getContext('2d').drawImage(video,0,0,c.width,c.height);
      if(batch){await new Promise(res=>setTimeout(res,20));const qq=scDetect(c,{max:400})||scFull(c.width,c.height);addPage(c,qq,'magic',quick(c,qq));needNew=true;stableMs=0;header(L('Scan operation file','تصوير ملف التشغيل'));paintBot();busy=false;return}
      stopCam();queue=[];cropStage(c)}}
  function cropStage(img,q0,idx){header(L('Adjust the corners','ضبط حواف الورقة'));stopCam();let q=(q0||scDetect(img,{max:400})||scFull(img.width,img.height)).map(p=>p.slice());
    const avW=Math.max(100,main.clientWidth-40),avH=Math.max(100,main.clientHeight-40),s=Math.min(avW/img.width,avH/img.height),dw=Math.round(img.width*s),dh=Math.round(img.height*s);
    const cv=h('canvas',{width:dw,height:dh,style:`width:${dw}px;height:${dh}px;display:block`});cv.getContext('2d').drawImage(img,0,0,dw,dh);
    const dpr=window.devicePixelRatio||1,ln=h('canvas',{width:Math.round(dw*dpr),height:Math.round(dh*dpr),style:`position:absolute;inset:0;width:${dw}px;height:${dh}px;pointer-events:none`});
    const wrap=h('div',{style:`position:relative;width:${dw}px;height:${dh}px;touch-action:none;user-select:none`},cv,ln);
    const loupe=h('canvas',{width:220,height:220,style:`position:absolute;top:8px;${rtl?'right':'left'}:8px;width:110px;height:110px;border-radius:50%;border:3px solid #fff;display:none;box-shadow:0 2px 12px #000;pointer-events:none;z-index:3;background:#000`});
    const hs=[0,1,2,3].map(()=>h('div',{style:'position:absolute;width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:50%;border:3px solid #ffffff;background:rgba(255,255,255,.28);box-shadow:0 0 0 1px rgba(0,0,0,.45);touch-action:none;cursor:grab;z-index:2'}));
    wrap.append(...hs);main.replaceChildren(wrap,loupe);
    const paint=()=>{const x=ln.getContext('2d'),ok=scConvex(q);x.setTransform(dpr,0,0,dpr,0,0);x.clearRect(0,0,dw,dh);x.fillStyle='rgba(0,0,0,.5)';x.fillRect(0,0,dw,dh);x.globalCompositeOperation='destination-out';x.beginPath();q.forEach(([a,b],k)=>x[k?'lineTo':'moveTo'](a*s,b*s));x.closePath();x.fill();x.globalCompositeOperation='source-over';x.lineWidth=2.5;x.strokeStyle=ok?'#ffffff':'#ef4444';x.stroke();
      hs.forEach((e,k)=>{e.style.left=q[k][0]*s+'px';e.style.top=q[k][1]*s+'px';e.style.borderColor=ok?'#ffffff':'#ef4444'})};
    const zoom=k=>{const x=loupe.getContext('2d'),R=40/s;x.fillStyle='#000';x.fillRect(0,0,220,220);x.drawImage(img,q[k][0]-R,q[k][1]-R,R*2,R*2,0,0,220,220);x.strokeStyle='#ffffff';x.lineWidth=2;x.beginPath();x.moveTo(110,80);x.lineTo(110,140);x.moveTo(80,110);x.lineTo(140,110);x.stroke()};
    hs.forEach((e,k)=>{e.addEventListener('pointerdown',ev=>{ev.preventDefault();e.setPointerCapture(ev.pointerId);loupe.style.display='block';zoom(k)});
      e.addEventListener('pointermove',ev=>{if(!e.hasPointerCapture(ev.pointerId))return;const r=wrap.getBoundingClientRect();q[k]=[Math.max(0,Math.min(dw,ev.clientX-r.left))/s,Math.max(0,Math.min(dh,ev.clientY-r.top))/s];paint();zoom(k)});
      const up=()=>{loupe.style.display='none'};e.addEventListener('pointerup',up);e.addEventListener('pointercancel',up)});
    paint();
    bot.replaceChildren(row(B(idx!=null?(rtl?'› ':'‹ ')+L('Back','رجوع'):'↺ '+L('Retake','إعادة التصوير'),()=>{if(idx!=null)reviewStage();else{queue=[];camStage()}}),
      B('🔍 '+L('Auto detect','كشف تلقائي'),()=>{const d=scDetect(img,{max:400});if(d){q=d;paint()}else alert(L('Could not find the paper edges. Drag the corners by hand.','لم يتم العثور على حواف الورقة. اسحب الأركان يدوياً.'))}),
      B('⛶ '+L('Whole photo','الصورة كاملة'),()=>{q=scFull(img.width,img.height,0);paint()}),
      B(L('Next','التالي')+(rtl?' ‹':' ›'),()=>{if(!scConvex(q)){alert(L('The corners cross each other. Fix them first.','الأركان متقاطعة. صحّحها أولاً.'));return}enhanceStage(img,q,idx)},P)))}
  function enhanceStage(img,q,idx){header(L('Enhance','تحسين الصورة'));const warped=scWarp(img,q),cache={};let mode=(idx!=null&&pages[idx].mode)||'magic',rot=0,outUrl='';
    const pv=h('img',{style:'max-width:calc(100% - 24px);max-height:calc(100% - 24px);object-fit:contain;background:#fff;box-shadow:0 4px 20px #000;transition:opacity .15s'});main.replaceChildren(pv);
    const modes=[['magic',L('Magic color','ألوان سحرية')],['bw',L('B&W document','أبيض وأسود')],['gray',L('Grayscale','رمادي')],['orig',L('Original','الأصلية')]];
    const chips=row();
    const apply=()=>{chips.replaceChildren(...modes.map(([k,t])=>B(t,()=>{mode=k;apply()},mode===k?P:'')));pv.style.opacity=.45;outUrl='';
      setTimeout(()=>{let c=cache[mode]||(cache[mode]=scFilter(warped,mode));for(let k=0;k<rot;k++)c=scRot(c);outUrl=c.toDataURL('image/jpeg',.85);pv.src=outUrl;pv.style.opacity=1},30)};
    bot.replaceChildren(chips,row(B((rtl?'› ':'‹ ')+L('Crop','القص'),()=>cropStage(img,q,idx)),B('↻ '+L('Rotate','تدوير'),()=>{rot=(rot+1)%4;apply()}),
      B('✓ '+L('Save page','حفظ الصفحة'),()=>{if(!outUrl)return;addPage(img,q,mode,outUrl,idx);if(idx!=null)reviewStage();else nextQueued()},P)));apply()}
  function reviewStage(){stopCam();header(L('Operation file pages','صفحات ملف التشغيل'));const prv=rtl?'→':'←',nxt=rtl?'←':'→';
    const sb=(t,fn,dis)=>h('button',{type:'button',disabled:!!dis,onClick:fn,style:'background:#1f2933;color:#fff;border:1px solid #334155;border-radius:6px;padding:4px 7px;font-size:13px;cursor:pointer;opacity:'+(dis?.35:1)},t);
    const move=(k,dl)=>{const j=k+dl;if(j<0||j>=pages.length)return;[pages[k],pages[j]]=[pages[j],pages[k]];changed=true;reviewStage()};
    const rotPage=async k=>{const c=scRot(await scCanvas(pages[k].out,4000));pages[k]={out:c.toDataURL('image/jpeg',.85),at:pages[k].at};changed=true;reviewStage()};
    const grid=h('div',{style:'display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px;padding:12px;width:100%;max-height:100%;overflow:auto;align-self:stretch;box-sizing:border-box'},
      pages.map((p,k)=>h('div',{style:'background:#111827;border-radius:10px;padding:8px;display:flex;flex-direction:column;gap:6px'},h('img',{src:p.out,style:'width:100%;aspect-ratio:3/4;object-fit:contain;background:#fff;border-radius:6px;cursor:zoom-in',onClick:()=>scPreview(p.out)}),
        h('div',{style:'display:flex;justify-content:space-between;align-items:center;gap:4px;font-size:12px'},h('b',{},'#'+(k+1)),h('span',{style:'display:flex;gap:3px;flex-wrap:wrap;justify-content:flex-end'},sb(prv,()=>move(k,-1),k===0),p.src?sb('✂️',()=>cropStage(p.src,p.q,k)):null,sb('↻',()=>rotPage(k)),sb(nxt,()=>move(k,1),k===pages.length-1),sb('🗑',()=>{if(confirm(L('Delete this page?','حذف هذه الصفحة؟'))){pages.splice(k,1);changed=true;reviewStage()}}))))));
    main.replaceChildren(pages.length?grid:h('p',{style:'opacity:.8'},L('No pages yet.','لا توجد صفحات بعد.')));
    bot.replaceChildren(row(B('📷 '+L('Add page','إضافة صفحة'),()=>camStage()),B('🖼 '+L('From gallery','من المعرض'),()=>pickFiles(false)),
      pages.length?B('⬇ PDF',async e=>{const b=e.currentTarget;b.disabled=true;try{await opFilePdf(pages.map(p=>({p:p.out})),'OperationFile.pdf')}catch(err){alert(err.message||err)}b.disabled=false}):null,
      B('💾 '+L('Save with the report','حفظ مع التقرير'),async e=>{const b=e.currentTarget;b.disabled=true;try{await onDone(pages.map(p=>({p:p.out,at:p.at})));close()}catch(err){b.disabled=false;alert(L('Could not save: ','تعذر الحفظ: ')+(err.message||err))}},P)))}
  if(pages.length)reviewStage();else camStage()}
async function opFileStore(id,p){const cur=S.ins.find(x=>x.id===id);if(!cur)throw new Error('not found');cur.opFile=p;cur.updatedAt=Date.now();(cur.history=cur.history||[]).push({at:Date.now(),by:(S.me&&S.me.name)||'',action:'opfile_updated'});
  await DB.put('inspections',cur);await audit('opfile_updated',cur.id,{pages:p.length});await loadAll();try{cloudAuto(true)}catch(e){}}
function opFileCard(rec,save,internalPdf){const pages=rec.opFile||[],fname='OperationFile_'+String(rec.orderNo||rec.id).replace(/[^\w\-]+/g,'_')+'.pdf';
  return h('div',{class:'card form noprint'},h('h3',{},'📄 '+L('Operation file','ملف التشغيل')+' ('+pages.length+')'),
    h('p',{class:'hint'},L('Scan the operation file with the camera. It is kept with this inspection for internal use only — it is NOT included in the client PDF.','صوّر ملف التشغيل بالكاميرا. يُحفظ مع الفحص للاستخدام الداخلي فقط — ولا يظهر في PDF العميل.')),
    pages.length?h('div',{style:'display:flex;gap:8px;overflow-x:auto;padding:4px 0 8px'},pages.map(p=>h('img',{src:p.p,style:'height:120px;width:auto;border:1px solid #cbd5e1;border-radius:6px;background:#fff;cursor:zoom-in;flex:none',onClick:()=>scPreview(p.p)}))):null,
    h('div',{class:'row wrap'},save?h('button',{type:'button',class:'btn p',onClick:()=>openScanner(pages,save)},'📷 '+(pages.length?L('Scan / edit pages','تصوير / تعديل الصفحات'):L('Scan operation file','تصوير ملف التشغيل'))):null,
      pages.length?h('button',{type:'button',class:'btn s',onClick:async e=>{const b=e.currentTarget;b.disabled=true;try{await opFilePdf(pages,fname)}catch(err){alert(err.message||err)}b.disabled=false}},'⬇ '+L('Operation file PDF','PDF ملف التشغيل')):null,
      pages.length&&internalPdf?h('button',{type:'button',class:'btn',onClick:async e=>{const b=e.currentTarget,t=b.textContent;b.disabled=true;b.textContent=L('Preparing…','جارٍ التجهيز…');try{await internalPdf()}catch(err){alert(L('Export failed: ','فشل التصدير: ')+(err&&err.message||err))}b.disabled=false;b.textContent=t}},'📑 '+L('Internal PDF (report + operation file)','PDF داخلي (التقرير + ملف التشغيل)')):null))}
/* رسم دائري لعيوب الأقسام (Canvas → صورة) — يظهر في الشاشة وفي الـPDF لأن html2canvas لا يدعم conic-gradient */
const LINE_PIE_COLORS=['#2563a6','#49a65a','#e59a32','#c9473c','#8b6bb1','#269aa0','#d4a017','#6b7280'];
function linePie(parts,total,size){const R=2,S2=size*R,c=document.createElement('canvas');c.width=c.height=S2;const x=c.getContext('2d'),cx=S2/2,r=cx-3*R,ri=r*.55,live=parts.filter(p=>p.v>0);
  if(!total){x.fillStyle='#e5e7eb';x.beginPath();x.arc(cx,cx,r,0,Math.PI*2);x.fill()}
  else{let a=-Math.PI/2;live.forEach(p=>{const b=a+p.v/total*Math.PI*2;x.fillStyle=p.c;x.beginPath();x.moveTo(cx,cx);x.arc(cx,cx,r,a,b);x.closePath();x.fill();if(live.length>1){x.strokeStyle='#fff';x.lineWidth=2*R;x.stroke()}a=b})}
  x.fillStyle='#fff';x.beginPath();x.arc(cx,cx,ri,0,Math.PI*2);x.fill();
  if(total){let a=-Math.PI/2;x.textAlign='center';x.textBaseline='middle';x.font=`bold ${11*R}px Arial`;live.forEach(p=>{const sw=p.v/total*Math.PI*2,m=a+sw/2;a+=sw;if(p.v/total<.07)return;x.fillStyle='#fff';x.fillText(Math.round(p.v/total*100)+'%',cx+Math.cos(m)*(r+ri)/2,cx+Math.sin(m)*(r+ri)/2)})}
  x.textAlign='center';x.textBaseline='middle';x.fillStyle='#172b1a';x.font=`bold ${22*R}px Arial`;x.fillText(String(total),cx,cx-6*R);x.font=`600 ${10*R}px Arial`;x.fillStyle='#55624f';x.fillText(L('Defects','عيوب'),cx,cx+12*R);
  return h('img',{src:c.toDataURL('image/png'),width:size,height:size,alt:'',style:`width:${size}px;height:${size}px;display:block;justify-self:center`})}

function insFilesCard(Di){
 const box=h('div',{class:'list'}),msg=h('p',{class:'hint cloud-msg'}),title=h('h3',{},''),linkBox=h('div');let rows=FILE_ROWS_CACHE;
 const say=(en,ar)=>{msg.textContent=L(en,ar)},sayErr=e=>{msg.textContent=L('Error: ','خطأ: ')+((e&&e.message)||e)};
 const guard=async(b,fn)=>{if(b)b.disabled=true;try{await fn()}catch(e){sayErr(e)}finally{if(b)b.disabled=false}};
 const reload=async()=>{try{rows=await fileRowsAll()}catch(e){}fill()};
 const fill=()=>{const mineR=rows.filter(r=>r.insId===Di.id).sort((a,b)=>(a.m.createdAt||0)-(b.m.createdAt||0));
  title.textContent='📎 '+L('Inspection files','ملفات الفحص')+' ('+mineR.length+')';
  const sameOrd=r=>norm(r.m.orderNo||'')===norm(Di.orderNo||'')?1:0;
  const free=rows.filter(r=>!r.insId&&(r.loc||(r.cl&&r.cl.payload&&r.cl.payload.assignedTo===CLOUD_UID))).sort((a,b)=>sameOrd(b)-sameOrd(a)||(b.m.createdAt||0)-(a.m.createdAt||0)).slice(0,100);
  linkBox.replaceChildren(...(free.length?[h('select',{onChange:e=>{const id=e.target.value;e.target.value='';const r=free.find(x=>x.id===id);if(r)guard(null,async()=>{const w=await fileSetIns(r,Di.id);if(w)say('Linked on this device; cloud update failed: '+w,'تم الربط على الجهاز؛ وفشل تحديث السحابة: '+w);else say('File added to this inspection.','تمت إضافة الملف للفحص.');await reload()})}},
    h('option',{value:''},'🔗 '+L('Add a file already in the archive…','إضافة ملف موجود في أرشيف الملفات…')),free.map(r=>h('option',{value:r.id},(r.m.name||'—')+(r.m.orderNo?' · '+r.m.orderNo:''))))]:[]));
  box.replaceChildren(...(mineR.length?mineR.map(r=>{const m=r.m;return h('div',{class:'card frow'},h('div',{class:'fmain'},h('span',{class:'ficon'},fileIcon(m)),h('div',{style:'min-width:0;flex:1'},h('b',{class:'fname'},m.name||'—'),h('div',{class:'hint'},[fmtSize(m.size),m.uploaderName?'👤 '+m.uploaderName:'',r.state==='dev'?'📱 '+L('Device only','على الجهاز فقط'):'☁️ '+L('In cloud','في السحابة')].filter(Boolean).join(' · ')),m.note?h('div',{class:'hint'},'📝 '+m.note):null)),
    h('div',{class:'fbtns'},fileViewable(m)?h('button',{type:'button',class:'btn s',onClick:e=>guard(e.currentTarget,()=>fileOpenRow(r))},'👁 '+L('Open','فتح')):null,
     h('button',{type:'button',class:'btn s',onClick:e=>guard(e.currentTarget,async()=>cmpSaveBlob(await fileBlob(r),m.name))},'⬇ '+L('Download','تنزيل')),
     r.state==='dev'?h('button',{type:'button',class:'btn s p',onClick:e=>guard(e.currentTarget,async()=>{await fileToCloud(r.loc,await fileBlob(r));say('Uploaded to the cloud.','تم الرفع للسحابة.');await reload()})},'☁️ '+L('Upload to cloud','رفع للسحابة')):null,
     h('button',{type:'button',class:'btn s d',onClick:e=>guard(e.currentTarget,async()=>{const w=await fileSetIns(r,'');if(w)say('Unlinked on this device; cloud update failed: '+w,'تم فك الربط على الجهاز؛ وفشل تحديث السحابة: '+w);else say('Unlinked from this inspection (the file stays in the Files archive).','تم فك الربط (الملف باقٍ في أرشيف الملفات).');await reload()})},'✖ '+L('Unlink','فك الربط'))))}):[h('p',{class:'hint'},L('No files attached to this inspection yet.','لا توجد ملفات مرفقة بهذا الفحص بعد.'))]))};
 const pick=h('button',{type:'button',class:'btn p',onClick:e=>{const b=e.currentTarget,i=document.createElement('input');i.type='file';i.multiple=true;i.onchange=()=>guard(b,async()=>{const fs=[...i.files];if(!fs.length)return;const r=await fileAddRecs(fs,{insId:Di.id,orderNo:Di.orderNo||''});
   say('Added '+r.ok+' file(s) to this inspection.'+(r.big?' '+r.big+' skipped (over 50 MB).':'')+(r.errs?' Cloud upload failed for '+r.errs+': '+r.first:''),'تمت إضافة '+r.ok+' ملف للفحص.'+(r.big?' تم تخطي '+r.big+' (أكبر من 50MB).':'')+(r.errs?' فشل الرفع للسحابة لعدد '+r.errs+': '+r.first:''));await reload()});i.click()}},'📎 '+L('Add files from this device','إضافة ملفات من الجهاز'));
 fill();setTimeout(reload,0);
 return h('div',{class:'card form noprint'},title,h('div',{class:'row wrap'},pick,linkBox),msg,box)}


/* ===== استيراد دفعة تقارير PDF وتوزيعها على المفتشين حسب الاسم المكتوب داخل التقرير ===== */
const NAMEMAP_KEY='aql-name-map-v1';
const arNz=s=>String(s||'').toLowerCase().replace(/[\u064B-\u065F\u0670\u0640]/g,'').replace(/[أإآٱ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/[^a-z0-9\u0600-\u06FF]+/g,' ').trim();
let FFLATE_P=null;
function loadFflate(){if(window.fflate)return Promise.resolve(window.fflate);
 return FFLATE_P||(FFLATE_P=new Promise((res,rej)=>{const s=document.createElement('script');s.src='./vendor/fflate.js';s.onload=()=>res(window.fflate);s.onerror=()=>{FFLATE_P=null;rej(new Error(L('Could not load the ZIP reader. Open the app once while online, then try again.','تعذر تحميل قارئ ZIP. افتح التطبيق مرة واحدة بالإنترنت ثم أعد المحاولة.')))};document.head.append(s)}))}
async function pdfHeadText(file,maxPages){const lib=await cmpPdfjs();let doc;
 try{doc=await lib.getDocument({data:new Uint8Array(await file.arrayBuffer())}).promise}catch(e){return''}
 let out='';try{for(let p=1;p<=Math.min(maxPages,doc.numPages);p++){const pg=await doc.getPage(p);out+=' '+cmpLinesFrom((await pg.getTextContent()).items).join(' ')}}catch(e){}
 try{doc.destroy()}catch(e){}return out}
function detectInspector(text,names){const tx=' '+arNz(text)+' ';let best=null;
 for(const n of names){const nn=arNz(n);if(!nn)continue;let idx=tx.indexOf(' '+nn+' ');
  if(idx<0){const toks=nn.split(' ').filter(x=>x.length>1);if(toks.length>=2&&toks.every(x=>tx.includes(' '+x+' ')))idx=1000+Math.max(...toks.map(x=>tx.indexOf(' '+x+' ')))}
  if(idx>=0&&(!best||idx<best.idx||(idx===best.idx&&nn.length>best.len)))best={n,idx,len:nn.length}}
 return best?best.n:''}
async function expandPicked(list,progress){const out=[];
 for(const f of list){
  if(/\.zip$/i.test(f.name)||/zip/.test(f.type||'')){const lib=await loadFflate();progress(L('Unzipping ','فك ضغط ')+f.name+'…');
   const files=lib.unzipSync(new Uint8Array(await f.arrayBuffer()),{filter:e=>/\.pdf$/i.test(e.name)&&!/(^|\/)__MACOSX\//.test(e.name)});
   for(const path of Object.keys(files))out.push(new File([files[path]],path.split('/').pop(),{type:'application/pdf'}))}
  else if(/\.pdf$/i.test(f.name)||f.type==='application/pdf')out.push(f)}
 return out}
function batchImportCard(onDone){
 let items=[],accts=[],busy=false,map={};try{map=JSON.parse(LS.get(NAMEMAP_KEY)||'{}')}catch(e){}
 const msg=h('p',{class:'hint cloud-msg'}),sumEl=h('p',{class:'hint'}),mapBox=h('div',{class:'list'}),tbl=h('div',{class:'list'}),goBtn=h('button',{type:'button',class:'btn p',style:'display:none'},'');
 const say=(en,ar)=>{msg.textContent=L(en,ar)},sayErr=e=>{msg.textContent=L('Error: ','خطأ: ')+((e&&e.message)||e)};
 const opts=sel=>[h('option',{value:''},'— '+L('Not assigned','غير مُسند')+' —'),...accts.map(a=>h('option',{value:a.user_id,selected:a.user_id===sel},a.email+(a.role==='inspector'?'':' ('+a.role+')')))];
 const render=()=>{
  const na=items.filter(x=>!x.uid).length,tot=items.reduce((s,x)=>s+x.file.size,0);
  sumEl.textContent=items.length?(L(items.length+' file(s) · '+fmtSize(tot)+' · assigned '+(items.length-na)+' · not assigned '+na,items.length+' ملف · '+fmtSize(tot)+' · مُسند '+(items.length-na)+' · غير مُسند '+na)):'';
  const dn=[...new Set(items.map(x=>x.det).filter(Boolean))];
  mapBox.replaceChildren(...dn.map(n=>{const s=h('select',{onChange:e=>{map[n]=e.target.value;LS.set(NAMEMAP_KEY,JSON.stringify(map));items.forEach(x=>{if(x.det===n)x.uid=e.target.value});render()}},opts(map[n]||''));
   return h('div',{class:'row wrap'},h('b',{style:'flex:1'},'🔎 '+n+' ('+items.filter(x=>x.det===n).length+')'),s)}));
  tbl.replaceChildren(...items.map(it=>h('div',{class:'card frow'},h('div',{class:'fmain'},h('span',{class:'ficon'},'📄'),h('div',{style:'min-width:0;flex:1'},h('b',{class:'fname'},it.file.name),h('div',{class:'hint'},fmtSize(it.file.size)+' · '+(it.det?'🔎 '+it.det:L('Name not found in the report','لم يُعثر على اسم المفتش في التقرير'))),it.err?h('div',{class:'warn'},it.err):null)),
   h('div',{class:'fbtns'},h('select',{onChange:e=>{it.uid=e.target.value;render()}},opts(it.uid))))));
  goBtn.style.display=items.length&&!busy?'':'none';goBtn.textContent='☁️ '+L('Upload & distribute ('+items.length+')','رفع وتوزيع ('+items.length+')')};
 const run=async fn=>{if(busy)return;busy=true;try{await fn()}catch(e){sayErr(e)}finally{busy=false;render()}};
 const read=async list=>{const pdfs=await expandPicked(list,t=>{msg.textContent=t});if(!pdfs.length){say('No PDF files found.','لا توجد ملفات PDF.');return}
  const s=await filesSession(),r=await s.c.rpc('aql_list_members',{p_workspace:s.ws});if(r.error)throw r.error;accts=r.data||[];
  const names=inspectorList(),seen=new Set();items=[];
  for(let k=0;k<pdfs.length;k++){const f=pdfs[k],key=f.name+'|'+f.size;if(seen.has(key))continue;seen.add(key);msg.textContent=L('Reading reports ','قراءة التقارير ')+(k+1)+'/'+pdfs.length;
   const det=detectInspector(await pdfHeadText(f,2),names),u=det&&map[det]&&accts.some(a=>a.user_id===map[det])?map[det]:'';items.push({file:f,det,uid:u,err:'',done:false})}
  say('Review the distribution below, then press Upload.','راجع التوزيع ثم اضغط رفع وتوزيع.')};
 const go=()=>run(async()=>{
  if(items.some(x=>!x.uid)&&!confirm(L('Some files are not assigned to anyone (only you will see them). Continue?','بعض الملفات غير مُسندة لأي مفتش (ستظهر لك أنت فقط). المتابعة؟')))return;
  const {c,ws,user}=await filesSession();await filesCloudRefresh(true);let ok=0,skip=0,fail=0,n=0,q=items.slice();
  const one=async it=>{const a=accts.find(x=>x.user_id===it.uid);
   if([...FILES_CLOUD.values()].some(x=>x.payload&&x.payload.name===it.file.name&&x.payload.size===it.file.size&&(x.payload.assignedTo||'')===it.uid)){it.done=true;skip++;return}
   const id='f_'+Date.now().toString(36)+uid(5),path=ws+'/'+user.id+'/'+id+'/file.pdf';
   const up=await c.storage.from('aql-files').upload(path,it.file,{contentType:'application/pdf',upsert:true});if(up.error)throw up.error;
   const payload={id,name:it.file.name,size:it.file.size,mime:'application/pdf',note:'',orderNo:'',insId:'',createdAt:Date.now(),uploaderName:(S.me&&S.me.name)||'',uploaderEmail:user.email||'',assignedTo:it.uid,assignedName:it.det||(a?a.email:''),path},iso=new Date().toISOString();
   const r=await c.from('aql_cloud_records').upsert({workspace_id:ws,record_type:'files',record_id:id,payload,updated_at:iso},{onConflict:'workspace_id,record_type,record_id'});
   if(r.error){try{await c.storage.from('aql-files').remove([path])}catch(e){}throw r.error}
   FILES_CLOUD.set(id,{record_id:id,payload,owner_id:user.id,updated_at:iso});it.done=true;ok++};
  const worker=async()=>{while(q.length){const it=q.shift();try{await one(it)}catch(e){fail++;it.err=(e&&e.message)||String(e)}n++;msg.textContent=L('Uploading ','جارٍ الرفع ')+n+'/'+items.length}};
  await Promise.all([worker(),worker(),worker()]);
  await audit('files_batch_import','batch',{ok,skip,fail});items=items.filter(x=>!x.done);
  say('Done: uploaded '+ok+(skip?', already there '+skip:'')+(fail?', failed '+fail+' (press Upload again to retry)':'')+'.','تم: رُفع '+ok+(skip?'، موجود مسبقاً '+skip:'')+(fail?'، فشل '+fail+' (اضغط رفع وتوزيع للمحاولة مرة أخرى)':'')+'.');
  if(onDone)await onDone()});
 goBtn.onclick=go;
 const pickBtn=h('button',{type:'button',class:'btn',onClick:()=>{const i=document.createElement('input');i.type='file';i.multiple=true;i.accept='.pdf,.zip,application/pdf,application/zip';i.onchange=()=>run(()=>read([...i.files]));i.click()}},'📥 '+L('Choose PDFs or a ZIP','اختيار ملفات PDF أو ملف مضغوط'));
 render();
 return h('div',{class:'card form noprint'},h('h3',{},'📥 '+L('Batch import reports (manager)','استيراد دفعة تقارير (للمدير)')),
  h('p',{class:'hint'},L('Pick all the PDF reports (or one ZIP). The inspector name written inside each report is read and the file is sent to that inspector\'s account. On a phone prefer picking the PDFs over one big ZIP.','اختر كل تقارير PDF (أو ملف ZIP واحد). يُقرأ اسم المفتش المكتوب داخل كل تقرير ويُرسل الملف لحساب هذا المفتش. على الموبايل الأفضل اختيار الملفات نفسها بدل ZIP كبير.')),
  h('div',{class:'row wrap'},pickBtn,goBtn),msg,sumEl,mapBox,tbl)}



/* ===== إعدادات الفحص: منفصلة لكل مفتش (نقاط القياس، أقل صفحات الصور، صورة المفتش) ===== */
const inspKey=n=>{const s=arNz(n);let x=0x811c9dc5;for(let k=0;k<s.length;k++){x^=s.charCodeAt(k);x=Math.imul(x,0x01000193)>>>0}return 'inspset_'+x.toString(36)};
function setOf(ins){const g=S.settings||{},r=(S.inspSets||{})[inspKey((ins&&ins.inspectorName)||'')]||{};
 return{measPoints:r.measPoints||g.measPoints,minDefPages:r.minDefPages!==undefined?r.minDefPages:g.minDefPages,minItemPages:r.minItemPages!==undefined?r.minItemPages:g.minItemPages,avatar:r.avatar!==undefined?r.avatar:g.avatar,own:!!r.id}}
let INSP_WHO='';
function vInspSet(){
 const mgr=isMgr(),me=(S.me&&S.me.name)||'';
 const names=mgr?[...new Set([me,...inspectorList(),...Object.values(S.inspSets||{}).map(x=>x.for).filter(Boolean)])].filter(Boolean):[me];
 let who=mgr&&INSP_WHO&&names.includes(INSP_WHO)?INSP_WHO:me;
 const msg=h('p',{class:'hint'}),cur=setOf({inspectorName:who}),rec0=(S.inspSets||{})[inspKey(who)];let avatar=cur.avatar||'';
 const mp=cur.measPoints||{},ta=v=>h('textarea',{rows:8,dir:'auto'},v.join('\n'));
 const jk=ta(mp.jacket||MEASP.jacket),tr=ta(mp.trousers||MEASP.trousers);
 const def=h('input',{type:'number',min:0,max:6,value:String(cur.minDefPages??2)}),itm=h('input',{type:'number',min:0,max:6,value:String(cur.minItemPages??0)});
 const img=h('img',{style:'height:64px;border-radius:8px;display:none'}),setImg=v=>{avatar=v||'';if(avatar){img.src=avatar;img.style.display='block'}else{img.removeAttribute('src');img.style.display='none'}};setImg(avatar);
 const lines=el=>el.value.split('\n').map(x=>x.trim()).filter(Boolean),clamp=el=>Math.max(0,Math.min(6,Math.round(num(el.value))));
 const save=h('button',{type:'button',class:'btn p',onClick:async e=>{const b=e.currentTarget,j=lines(jk),t2=lines(tr);
   if(!j.length||!t2.length){msg.textContent=L('Each list needs at least one measurement point.','كل قائمة تحتاج نقطة قياس واحدة على الأقل.');return}
   b.disabled=true;try{
    const rec={id:inspKey(who),for:who,measPoints:{...(cur.measPoints||{}),jacket:j,trousers:t2},minDefPages:clamp(def),minItemPages:clamp(itm),avatar,updatedAt:Date.now(),updatedBy:me};
    await DB.put('kv',rec);S.inspSets=S.inspSets||{};S.inspSets[rec.id]=rec;await audit('inspector_settings_updated',rec.id,{for:who});
    def.value=String(rec.minDefPages);itm.value=String(rec.minItemPages);
    msg.textContent=L('Saved for '+who+'. It applies to '+who+'\'s reports and syncs to the cloud.','تم الحفظ لـ'+who+'. يُطبَّق على تقارير '+who+' ويتزامن مع السحابة.');try{cloudAuto(true)}catch(x){}
   }catch(err){msg.textContent=L('Error: ','خطأ: ')+((err&&err.message)||err)}finally{b.disabled=false}}},'💾 '+L('Save settings','حفظ الإعدادات'));
 return h('div',{class:'stack'},h('div',{class:'card form'},h('h3',{},'🛠 '+L('Inspection settings','إعدادات الفحص')),
  mgr&&names.length>1?h('label',{},L('Settings of','إعدادات'),h('select',{onChange:e=>{INSP_WHO=e.target.value;render()}},names.map(n=>h('option',{value:n,selected:n===who},n)))):null,
  h('p',{class:'hint'},L('These settings belong to '+who+' only and are applied to '+who+'\'s reports.','هذه الإعدادات خاصة بـ'+who+' فقط وتُطبَّق على تقاريره.')+(cur.own?'':' '+L('(Not saved yet: showing the default values.)','(لم تُحفظ بعد: تظهر القيم الافتراضية.)'))),
  rec0&&rec0.updatedAt?h('p',{class:'hint'},L('Last saved by ','آخر حفظ بواسطة ')+(rec0.updatedBy||'—')+' · '+new Date(rec0.updatedAt).toLocaleString()):null,
  h('label',{},L('Jacket measurement points (one per line)','نقاط قياس الجاكيت (نقطة في كل سطر)'),jk),
  h('label',{},L('Trousers measurement points (one per line)','نقاط قياس البنطلون (نقطة في كل سطر)'),tr),
  h('label',{},L('Minimum pages for "Photos of Defects" (0-6)','أقل عدد صفحات لـ«صور العيوب» (0-6)'),def),
  h('label',{},L('Minimum pages for "Actual Item" photos (0-6)','أقل عدد صفحات لـ«صور المنتج الفعلي» (0-6)'),itm),
  h('div',{class:'row wrap'},h('b',{style:'flex:1;font-size:14px'},L('Inspector picture on report','صورة المفتش بالتقرير')),img,
   h('button',{type:'button',class:'btn s',onClick:()=>pickOne(v=>setImg(v))},L('Upload','رفع')),h('button',{type:'button',class:'btn s',onClick:()=>setImg('')},'🗑')),
  save,msg))}

/* ===== استيراد تقارير PDF إلى الفحوصات: بيانات مضمّنة (دقيقة) أو قراءة بصرية OCR (للتقارير القديمة) ===== */
let PDFIMP_W=null,TESS_LIB=null;
function pdfImpLoadTess(){if(window.Tesseract)return Promise.resolve();
 return TESS_LIB||(TESS_LIB=new Promise((res,rej)=>{const s=document.createElement('script');s.src='./vendor/tess/tesseract.min.js';s.onload=res;s.onerror=()=>{TESS_LIB=null;rej(new Error(L('Could not load the reader. Open the app once while online, then try again.','تعذر تحميل محرك القراءة. افتح التطبيق مرة بالإنترنت ثم أعد المحاولة.')))};document.head.append(s)}))}
async function pdfImpWorker(){if(PDFIMP_W)return PDFIMP_W;await pdfImpLoadTess();const base=new URL('./vendor/tess/',location.href).href;
 PDFIMP_W=await Tesseract.createWorker('eng',1,{workerPath:base+'worker.min.js',corePath:base,langPath:base});return PDFIMP_W}
async function pdfImpRecog(a,w,h,psm,wl){const W=await pdfImpWorker(),pw=w+48,ph=h+48,c=document.createElement('canvas');c.width=pw;c.height=ph;const ctx=c.getContext('2d'),id=ctx.createImageData(pw,ph),d=id.data;d.fill(255);
 for(let y=0;y<h;y++){let o=((y+24)*pw+24)*4,s=y*w;for(let x=0;x<w;x++){const v=a[s+x];d[o]=v;d[o+1]=v;d[o+2]=v;o+=4}}
 ctx.putImageData(id,0,0);await W.setParameters({tessedit_pageseg_mode:String(psm),tessedit_char_whitelist:wl||''});const r=await W.recognize(c);return(r&&r.data&&r.data.text)||''}
/*PDFIMP-EXTRACT-START*/
async function pdfImpExtract(G,W,H,rec){
 const f=W/2382,S2=v=>Math.round(v*f),X={ok:false,defects:[],props:{},tot:null};
 const frac=(x0,y0,x1,y1,thr)=>{x0=S2(x0);y0=S2(y0);x1=Math.min(W,S2(x1));y1=Math.min(H,S2(y1));let n=0,t=0;for(let y=y0;y<y1;y++){const o=y*W;for(let x=x0;x<x1;x++){t++;if(G[o+x]<thr)n++}}return t?n/t:0};
 const lod=(x0,y0,x1,y1)=>{x0=S2(x0);y0=S2(y0);x1=Math.min(W,S2(x1));y1=Math.min(H,S2(y1));const w=x1-x0,h=y1-y0,a=new Uint8Array(w*h);for(let y=0;y<h;y++){const o=(y0+y)*W+x0;for(let x=0;x<w;x++)a[y*w+x]=G[o+x]>150?0:255}return{a,w,h}};
 const dol=(x0,y0,x1,y1,thr,pad)=>{x0=S2(x0);y0=S2(y0);x1=Math.min(W,S2(x1));y1=Math.min(H,S2(y1));let mx=1e9,my=1e9,Mx=-1,My=-1,n=0;
  for(let y=y0;y<y1;y++){const o=y*W;for(let x=x0;x<x1;x++)if(G[o+x]<thr){n++;if(x<mx)mx=x;if(x>Mx)Mx=x;if(y<my)my=y;if(y>My)My=y}}
  if(n<Math.max(8,Math.round(12*f*f)))return null;const p=Math.round(pad*f),bx=Math.max(x0,mx-p),by=Math.max(y0,my-p),bX=Math.min(x1-1,Mx+p),bY=Math.min(y1-1,My+p),w=bX-bx+1,h=bY-by+1,a=new Uint8Array(w*h);
  for(let y=0;y<h;y++){const o=(by+y)*W+bx;for(let x=0;x<w;x++)a[y*w+x]=G[o+x]<thr?0:255}return{a,w,h}};
 const txt=async(m,psm,wl)=>m?String(await rec(m.a,m.w,m.h,psm,wl)).replace(/\s+/g,' ').trim():'';
 const title=await txt(dol(120,285,1100,365,130,14),7);X.title=title;
 if(!/INSPECT|REPORT/i.test(title)&&frac(132,380,824,547,100)<0.3){X.unsupported=true;return X}
 const boxes=[[132,824],[861,1345],[1383,1797],[1834,2249]],rows=[[380,435],[437,492],[494,547]],names=[['customer','poCustomer','model'],['item','style','salesOrder'],['orderQty','actualQty','packing'],['date']];
 for(let b=0;b<4;b++)for(let r=0;r<rows.length;r++){if(b===3&&r>0)continue;const w=boxes[b][1]-boxes[b][0],m=lod(boxes[b][0]+Math.round(w*0.40),rows[r][0]+5,boxes[b][1]-8,rows[r][1]-5);let t=await txt(m,7);
  if(['orderQty','actualQty','packing'].includes(names[b][r])){const d=t.match(/\d[\d,]*/g);t=d?d[d.length-1].replace(/,/g,''):''}X[names[b][r]]=t}
 const cols=[[790,960],[968,1138],[1146,1314]],cnt=async(top,bot,c)=>{const m=dol(cols[c][0]+25,top+10,cols[c][1]-25,bot-8,130,14);if(!m)return 0;const t=await txt(m,10,'0123456789');const d=t.match(/\d+/);return d?parseInt(d[0],10):0};
 for(let k=0;k<15;k++){const top=1169+57*k,bot=1220+57*k,nm=await txt(dol(150,top+8,772,bot-6,130,14),7),cc=[await cnt(top,bot,0),await cnt(top,bot,1),await cnt(top,bot,2)];
  if(nm&&nm.length>1&&(cc[0]||cc[1]||cc[2]))X.defects.push({name:nm.replace(/[|_]+/g,'').trim(),c:cc[0],m:cc[1],n:cc[2]});else if(!nm&&(cc[0]||cc[1]||cc[2]))X.defects.push({name:'',c:cc[0],m:cc[1],n:cc[2]})}
 X.tot=[await cnt(2026,2073,0),await cnt(2026,2073,1),await cnt(2026,2073,2)];
 ['packaging','labeling','spec','approvedSample','measurement','visual'].forEach((key,k)=>{const top=1169+57*k,bot=1220+57*k,c=frac(1830,top+8,2000,bot-6,110),n=frac(2030,top+8,2236,bot-6,110);if(c>0.006||n>0.006)X.props[key]=c>=n?'yes':'no'});
 const dk=(x0,x1)=>frac(x0,2211,x1,2318,45),res=[['pass',dk(308,661)],['fail',dk(952,1429)],['pending',dk(1662,2131)]].sort((a,b)=>b[1]-a[1]);X.result=res[0][1]>0.002?res[0][0]:'pending';
 X.inspector=(await txt(dol(1780,2716,2240,2772,130,14),7)).replace(/^[^A-Za-z\u0600-\u06FF]+/,'');
 const cm=[];for(let k=0;k<6;k++){const y0=2524+72*k+14,y1=2524+72*(k+1)-14;if(frac(160,y0,1280,y1,130)>0.004){const t=await txt(dol(160,y0,1280,y1,130,14),7);if(/[A-Za-z\u0600-\u06FF]{3}/.test(t))cm.push(t)}}X.comment=cm.join('\n');
 X.ok=!!(X.customer||X.poCustomer);return X}
/*PDFIMP-EXTRACT-END*/
const PDFIMP_G={JACKET:'jacket',TROUSER:'trousers',VEST:'vest',WAISTCOAT:'vest',SHORT:'shorts',SUIT:'suit'};
function pdfImpLev(a,b){const m=a.length,n=b.length;if(!m)return n;if(!n)return m;let p=Array.from({length:n+1},(_,j)=>j);for(let i=1;i<=m;i++){const c=[i];for(let j=1;j<=n;j++)c[j]=Math.min(p[j]+1,c[j-1]+1,p[j-1]+(a[i-1]===b[j-1]?0:1));p=c}return p[n]}
function pdfImpDefMatch(name){const n=arNz(name);if(!n)return null;let best=null,bs=0;for(const l of S.lib){for(const c of[l.nameEn,l.nameAr]){const m=arNz(c);if(!m)continue;const sc=m===n?1:1-pdfImpLev(m,n)/Math.max(m.length,n.length);if(sc>bs){bs=sc;best=l}}}return bs>=0.8?best:null}
function pdfImpDate(s){s=String(s||'');const M=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];let m=s.match(/(\d{1,2})\s*[-\/ .]\s*([A-Za-z]{3,})\s*[-\/ .]\s*(\d{4})/);if(m){const k=M.indexOf(m[2].slice(0,3).toLowerCase());if(k>=0)return`${m[3]}-${String(k+1).padStart(2,'0')}-${m[1].padStart(2,'0')}`}
 m=s.match(/(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})/);if(m)return`${m[3]}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`;return''}
function pdfImpAql(ins){const cnt={critical:0,major:0,minor:0};(ins.defs||[]).forEach(d=>{if(cnt[d.severity]!==undefined)cnt[d.severity]+=num(d.pieces)});const lot=num(ins.actualQty)||num(ins.orderQty);ins.lotSize=lot?String(lot):'';
 const plan=activePlan(),ev=evaluate(plan,lot,cnt);if(ev.status==='ok'){ins.sampleSize=String(ev.sampleSize);ins.aql={planId:plan.id,planName:plan.name,version:plan.version,verified:!!plan.verified,countBasis:plan.countBasis,procedure:plan.procedure||'',sampleSize:ev.sampleSize,cats:ev.cats,result:ev.result,authoritative:ev.authoritative,at:new Date().toISOString()}}else ins.aql=null;return ev}
function pdfImpSetResult(ins,res){if(res==='pass'){ins.status='approved';ins.result='accepted'}else if(res==='fail'){ins.status='rejected';ins.result='rejected'}else{ins.status='in_progress';ins.result=null}}
const PDFIMP_ALIAS_KEY='aql-insp-alias-v1';
function pdfImpAlias(){try{return JSON.parse(LS.get(PDFIMP_ALIAS_KEY)||'{}')}catch(e){return{}}}
function pdfImpDup(ins){const k=norm(ins.orderNo),d=String(ins.date||'').slice(0,10),n=arNz(ins.inspectorName);return S.ins.some(x=>x.id===ins.id||(norm(x.orderNo)===k&&String(x.date||'').slice(0,10)===d&&arNz(x.inspectorName)===n))}
function pdfImpBuild(x,file){const notes=[],itemU=String(x.item||'').toUpperCase().replace(/[^A-Z]/g,'');let g='';for(const k of Object.keys(PDFIMP_G))if(itemU.includes(k)){g=PDFIMP_G[k];break}
 if(!g){g='jacket';notes.push(L('Garment type not recognised: set to Jacket.','لم يُتعرَّف على نوع القطعة: تم اختيار جاكيت.'))}
 const d=pdfImpDate(x.date);if(!d)notes.push(L('Date not read: today’s date used.','لم يُقرأ التاريخ: استُخدم تاريخ اليوم.'));const day=d||nowLocal().slice(0,10);
 const names=inspectorList(),nz=arNz(x.inspector);let insp=names.find(n=>arNz(n)===nz)||names.find(n=>nz&&(arNz(n).includes(nz)||nz.includes(arNz(n))))||'';if(!insp&&nz){const al=pdfImpAlias()[nz];if(al&&names.includes(al))insp=al}if(!insp){insp=x.inspector||(S.me&&S.me.name)||'';if(x.inspector)notes.push(L('Inspector “'+x.inspector+'” is not a registered member.','المفتش «'+x.inspector+'» غير مسجّل كعضو.'))}
 if(!isMgr())insp=(S.me&&S.me.name)||insp;const mem=S.members.find(m=>arNz(m.name)===arNz(insp));
 const ins={...newIns(),orderNo:x.poCustomer||x.salesOrder||'',customer:x.customer||'',model:x.model||'',garmentType:g,orderQty:x.orderQty||'',actualQty:x.actualQty||'',poCustomer:x.poCustomer||'',style:x.style||'',salesOrder:x.salesOrder||'',packingPct:x.packing||'',
  date:day+'T09:00',createdAt:new Date(day+'T09:00:00').getTime()||Date.now(),updatedAt:Date.now(),inspectorName:insp,createdBy:isMgr()?(mem?mem.id:(S.me?S.me.id:'')):(S.me?S.me.id:''),comment:x.comment||'',props:{...x.props},decisionNote:L('Imported from PDF report','مستورد من تقرير PDF'),history:[{at:Date.now(),by:(S.me&&S.me.name)||'',action:'imported_pdf'}]};
 let unk=0;const gOk=g==='suit'?['jacket','trousers']:[g];
 x.defects.forEach(df=>{const l=pdfImpDefMatch(df.name);if(!l)unk++;[['critical',df.c],['major',df.m],['minor',df.n]].forEach(([sev,c])=>{if(c>0)ins.defs.push({id:'d_'+uid(8),garment:(l&&(l.garments||[]).find(q=>gOk.includes(q)))||gOk[0],...(l?libDeptFields(l,(l.garments||[]).find(q=>gOk.includes(q))||gOk[0]):{deptId:'',deptName:'',deptAr:''}),defectId:l?l.id:'IMP-'+norm(df.name).slice(0,20),code:l?l.code:'',nameEn:l?l.nameEn:df.name,nameAr:l?l.nameAr:'',severity:sev,pieces:c,occurrences:c,description:'',photos:[],corrective:'',responsible:'',followUp:'none',reinspection:''})})});
 if(unk)notes.push(L(unk+' defect name(s) not found in the library (kept as written).','عدد '+unk+' من أسماء العيوب غير موجود في المكتبة (تُرك كما كُتب).'));
 const sums=[0,0,0];x.defects.forEach(df=>{sums[0]+=df.c;sums[1]+=df.m;sums[2]+=df.n});if(x.tot&&(x.tot[0]!==sums[0]||x.tot[1]!==sums[1]||x.tot[2]!==sums[2]))notes.push(L('Defect counts do not match the report totals: check them.','أعداد العيوب لا تطابق إجمالي التقرير: راجعها.'));
 if(!/^\d+$/.test(String(x.orderQty||'')))notes.push(L('Quantity not read.','لم تُقرأ الكمية.'));if(!/^\d+$/.test(String(x.actualQty||'')))notes.push(L('Actual quantity not read.','لم تُقرأ الكمية الفعلية.'));if(!ins.orderNo)notes.push(L('Order number not read.','لم يُقرأ رقم الطلبية.'));
 const ev=pdfImpAql(ins);pdfImpSetResult(ins,x.result);if(ev&&ev.result&&x.result!=='pending'&&ev.result!==x.result)notes.push(L('The AQL plan in the app gives '+ev.result.toUpperCase()+' but the report says '+x.result.toUpperCase()+'.','خطة AQL في التطبيق تعطي '+ev.result.toUpperCase()+' بينما التقرير يقول '+x.result.toUpperCase()+'.'));
 return{ins,notes,raw:x.inspector||''}}
async function pdfEmbed(i){try{const lib=await loadFflate(),strip=v=>typeof v==='string'?(v.startsWith('data:')?'':v):Array.isArray(v)?v.map(strip):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).map(([k,x])=>[k,strip(x)])):v,j=JSON.stringify(strip(i)),b=lib.zlibSync(lib.strToU8(j),{level:6});let s='';for(let k=0;k<b.length;k+=0x8000)s+=String.fromCharCode.apply(null,b.subarray(k,k+0x8000));return'AQLDATA1:'+btoa(s)}catch(e){return''}}
async function pdfImpRead(file,progress){
 const lib=await cmpPdfjs(),doc=await lib.getDocument({data:new Uint8Array(await file.arrayBuffer())}).promise;
 try{let kw='';try{const m=await doc.getMetadata();kw=(m&&m.info&&m.info.Keywords)||''}catch(e){}
  if(/^AQLDATA1:/.test(kw)){try{const f=await loadFflate(),bin=atob(kw.slice(9)),u=new Uint8Array(bin.length);for(let k=0;k<bin.length;k++)u[k]=bin.charCodeAt(k);const ins=JSON.parse(f.strFromU8(f.unzlibSync(u)));
    ['defs'].forEach(k=>(ins[k]||[]).forEach(d=>{d.photos=(d.photos||[]).filter(p=>p&&p.p)}));['itemPhotos','defPhotos'].forEach(k=>{ins[k]=(ins[k]||[]).filter(p=>p&&p.p)});
    if(!isMgr()){ins.inspectorName=(S.me&&S.me.name)||ins.inspectorName;ins.createdBy=S.me?S.me.id:ins.createdBy}
    ins.updatedAt=Date.now();return{ins,notes:[L('Exact data found inside the PDF (photos are not included).','بيانات دقيقة مضمّنة في الـPDF (الصور غير متضمّنة).')],exact:true}}catch(e){}}
  progress(L('Rendering page…','تجهيز الصفحة…'));const pg=await doc.getPage(1),v0=pg.getViewport({scale:1}),vp=pg.getViewport({scale:2382/v0.width}),cv=document.createElement('canvas');cv.width=Math.round(vp.width);cv.height=Math.round(vp.height);const cx=cv.getContext('2d',{willReadFrequently:true});cx.fillStyle='#fff';cx.fillRect(0,0,cv.width,cv.height);await pg.render({canvasContext:cx,viewport:vp}).promise;
  const id=cx.getImageData(0,0,cv.width,cv.height),d=id.data,G=new Uint8Array(cv.width*cv.height);for(let k=0,j=0;k<G.length;k++,j+=4)G[k]=(d[j]*299+d[j+1]*587+d[j+2]*114)/1000|0;cv.width=cv.height=1;
  progress(L('Reading the report…','قراءة التقرير…'));const x=await pdfImpExtract(G,id.width,id.height,pdfImpRecog);if(x.unsupported)return{error:L('Not a supported English report (Arabic or a different layout).','ليس تقريراً إنجليزياً مدعوماً (عربي أو شكل مختلف).')};if(!x.ok)return{error:L('Could not read the report header.','تعذرت قراءة بيانات التقرير.')};
  return pdfImpBuild(x,file)}finally{try{doc.destroy()}catch(e){}}}
function pdfImportCard(){
 let items=[],busy=false,stop=false,accts=[],map={};try{map=JSON.parse(LS.get(NAMEMAP_KEY)||'{}')}catch(e){}const msg=h('p',{class:'hint cloud-msg'}),mapBox=h('div',{class:'list'}),distBtn=h('button',{type:'button',class:'btn',style:'display:none'},''),list=h('div',{class:'list'}),goBtn=h('button',{type:'button',class:'btn p',style:'display:none'},''),stopBtn=h('button',{type:'button',class:'btn s d',style:'display:none'},'⏹ '+L('Stop','إيقاف'));
 const say=(en,ar)=>{msg.textContent=L(en,ar)},sayErr=e=>{msg.textContent=L('Error: ','خطأ: ')+((e&&e.message)||e)};
 const sevTxt=i=>{const c=[0,0,0];(i.defs||[]).forEach(d=>{const k=['critical','major','minor'].indexOf(d.severity);if(k>=0)c[k]+=num(d.pieces)});return c.join(' / ')};
 const resOf=i=>i.status==='approved'?'pass':i.status==='rejected'?'fail':'pending';
 const loadAccts=async()=>{if(!isMgr()||accts.length)return;try{const s=await filesSession(),r=await s.c.rpc('aql_list_members',{p_workspace:s.ws});if(!r.error)accts=r.data||[]}catch(e){}};
 const asg=it=>{const u=map[it.ins.inspectorName]||'';it.ins.assignedTo=u;it.ins.assignedName=u?it.ins.inspectorName:''};
 const notMe=n=>n&&!(S.me&&n===S.me.name),undist=()=>S.ins.filter(x=>x.importedFrom&&!x.assignedTo&&notMe(x.inspectorName));
 const memNames=()=>S.members.filter(m=>m.active).map(m=>m.name),isMember=n=>S.members.some(m=>m.name===n);
 const aliasBlock=()=>{if(!isMgr())return[];const raws=[...new Set(items.filter(x=>x.ins&&x.raw&&!isMember(x.ins.inspectorName)).map(x=>x.raw))];if(!raws.length)return[];const al=pdfImpAlias();
  return[h('p',{class:'warn'},'⚠ '+L('These names read from the reports are not registered members. Pick the matching member once (remembered):','الأسماء دي اتقرت من التقارير وهي مش أعضاء مسجّلين. اختار العضو المقابل لكل اسم مرة واحدة (يتحفظ):')),...raws.map(raw=>h('div',{class:'row wrap'},h('b',{style:'flex:1'},'🔎 «'+raw+'» ('+items.filter(x=>x.raw===raw).length+')'),
   h('select',{onChange:e=>{const v=e.target.value;if(!v)return;const a=pdfImpAlias();a[arNz(raw)]=v;LS.set(PDFIMP_ALIAS_KEY,JSON.stringify(a));const m=S.members.find(q=>q.name===v);
    items.forEach(it=>{if(it.raw===raw&&it.ins){it.ins.inspectorName=v;if(m)it.ins.createdBy=m.id;asg(it);it.notes=(it.notes||[]).filter(n=>!/registered member|غير مسجّل/.test(n));it.dup=pdfImpDup(it.ins);if(it.dup)it.sel=false}});render()}},[h('option',{value:''},'— '+L('Choose member','اختر العضو')+' —'),...memNames().map(n=>h('option',{value:n},n))])))]};
 const mapRender=()=>{if(!isMgr()){mapBox.replaceChildren();distBtn.style.display='none';return}
  const names=[...new Set([...items.filter(x=>x.ins).map(x=>x.ins.inspectorName),...undist().map(x=>x.inspectorName)])].filter(notMe);
  mapBox.replaceChildren(...aliasBlock(),...(names.length?[h('p',{class:'hint'},'📤 '+L('Send each inspector’s reports to their own account (kept for the next time):','إرسال تقارير كل مفتش لحسابه (يتحفظ للمرات الجاية):')),accts.length?null:h('p',{class:'warn'},L('Sign in to the cloud (Files archive) so the accounts can load.','سجّل دخول السحابة (أرشيف الملفات) عشان تظهر الحسابات.'))].filter(Boolean):[]).concat(accts.length?names.map(n=>h('div',{class:'row wrap'},h('b',{style:'flex:1'},'👤 '+n+' ('+(items.filter(x=>x.ins&&x.ins.inspectorName===n).length+undist().filter(x=>x.inspectorName===n).length)+')'),h('select',{onChange:e=>{map[n]=e.target.value;LS.set(NAMEMAP_KEY,JSON.stringify(map));items.forEach(it=>{if(it.ins&&it.ins.inspectorName===n)asg(it)});render()}},[h('option',{value:''},'— '+L('Manager only','عند المدير فقط')+' —'),...accts.map(a=>h('option',{value:a.user_id,selected:a.user_id===map[n]},a.email))]))):[]));
  const n=undist().filter(x=>map[x.inspectorName]).length;distBtn.style.display=n?'':'none';distBtn.textContent='📤 '+L('Send '+n+' previously imported inspection(s) to their inspectors','إرسال '+n+' فحص مستورد سابقاً لمفتشيهم')};
 distBtn.onclick=()=>run(async()=>{const list2=undist().filter(x=>map[x.inspectorName]);let k=0;for(const x of list2){await DB.put('inspections',{...x,assignedTo:map[x.inspectorName],assignedName:x.inspectorName,updatedAt:Date.now()});k++}await loadAll();try{cloudAuto(true)}catch(e){}say('Sent '+k+' inspection(s) to their inspectors. They appear in each inspector’s archive after sync.','تم إرسال '+k+' فحص لمفتشيهم. يظهروا في أرشيف كل مفتش بعد المزامنة.');render()});
 const redo=it=>{pdfImpAql(it.ins);it.dup=pdfImpDup(it.ins);if(it.dup)it.sel=false;render()};
 const field=(it,lb,key,type)=>h('label',{},lb,h('input',{type:type||'text',value:type==='date'?String(it.ins.date||'').slice(0,10):it.ins[key]||'',onChange:e=>{const v=e.target.value;if(type==='date'){it.ins.date=(v||String(it.ins.date).slice(0,10))+'T09:00';it.ins.createdAt=new Date(it.ins.date).getTime()||it.ins.createdAt}else{it.ins[key]=v;if(key==='orderNo')it.ins.poCustomer=v}redo(it)}}));
 const row=it=>{const i=it.ins;if(it.error)return h('div',{class:'card frow'},h('div',{class:'fmain'},h('span',{class:'ficon'},'⛔'),h('div',{style:'min-width:0;flex:1'},h('b',{class:'fname'},it.file.name),h('div',{class:'warn'},it.error))));
  const edit=it.open?h('div',{class:'form'},field(it,L('Order No.','رقم الطلبية'),'orderNo'),field(it,L('Customer','العميل'),'customer'),field(it,L('Model','الموديل'),'model'),field(it,L('Quantity','الكمية'),'orderQty','number'),field(it,L('Actual quantity','الكمية الفعلية'),'actualQty','number'),field(it,L('Date','التاريخ'),'date','date'),
   h('label',{},L('Result','النتيجة'),h('select',{onChange:e=>{pdfImpSetResult(i,e.target.value);redo(it)}},['pass','fail','pending'].map(r=>h('option',{value:r,selected:resOf(i)===r},r.toUpperCase())))),
   isMgr()?h('label',{},L('Inspector','المفتش'),h('select',{onChange:e=>{i.inspectorName=e.target.value;const m=S.members.find(x=>x.name===e.target.value);if(m)i.createdBy=m.id;asg(it);redo(it)}},[...new Set([i.inspectorName,...inspectorList()])].filter(Boolean).map(n=>h('option',{value:n,selected:n===i.inspectorName},n)))):null):null;
  return h('div',{class:'card frow'},h('div',{class:'fmain'},h('input',{type:'checkbox',checked:it.sel,disabled:it.dup,onChange:e=>{it.sel=e.target.checked;sum()}}),h('div',{style:'min-width:0;flex:1'},h('b',{class:'fname'},(i.orderNo||'—')+' · '+(i.customer||'—')),
   h('div',{class:'hint'},[fmtDate(i.date),gName(i.garmentType),resOf(i)==='pass'?'✅ PASS':resOf(i)==='fail'?'❌ FAIL':'⏳ PENDING',L('Qty ','الكمية ')+(i.orderQty||'—'),L('Defects ','العيوب ')+sevTxt(i),'👤 '+(i.inspectorName||'—')].join(' · ')),
   h('div',{class:'hint'},(i.defs||[]).map(d=>(S.lang==='ar'?(d.nameAr||d.nameEn):(d.nameEn||d.nameAr))+' ×'+d.pieces).join(' · ')||L('No defects','لا عيوب')),
   h('div',{class:'hint'},'📄 '+it.file.name),it.dup?h('div',{class:'warn'},L('Already in the archive: skipped.','موجود مسبقاً في الأرشيف: سيُتخطى.')):null,isMgr()&&notMe(i.inspectorName)?h('div',{class:i.assignedTo?'hint':'warn'},i.assignedTo?'📤 '+L('Will be sent to ','سيُرسل إلى ')+((accts.find(a=>a.user_id===i.assignedTo)||{}).email||i.assignedName):'⚠ '+L('Not linked to an account: stays with the manager only.','غير مربوط بحساب: يفضل عند المدير فقط.')):null,(it.notes||[]).map(n=>h('div',{class:'warn'},'⚠ '+n)))),
   h('div',{class:'fbtns'},h('button',{type:'button',class:'btn s',onClick:()=>{it.open=!it.open;render()}},'✏️ '+L('Edit','تعديل'))),edit)};
 const sum=()=>{const n=items.filter(x=>x.sel&&!x.error).length;goBtn.style.display=items.length&&!busy?'':'none';goBtn.disabled=!n;goBtn.textContent='⬇ '+L('Import '+n+' inspection(s)','استيراد '+n+' فحص')};
 const render=()=>{list.replaceChildren(...items.map(row));sum();mapRender()};
 const readAll=async files=>{const pdfs=await expandPicked(files,t=>say(t,t));if(!pdfs.length){say('No PDF files found.','لا توجد ملفات PDF.');return}
  await loadAccts();items=[];stop=false;stopBtn.style.display='';render();
  for(let k=0;k<pdfs.length&&!stop;k++){const f=pdfs[k],pr=t=>{msg.textContent=(k+1)+'/'+pdfs.length+' · '+f.name+' · '+t};pr(L('Opening…','فتح…'));
   try{const r=await pdfImpRead(f,pr);if(r.error)items.push({file:f,error:r.error});else{const dup=pdfImpDup(r.ins),it={file:f,ins:r.ins,notes:r.notes,raw:r.raw||'',sel:!dup,dup,atch:true,open:false};if(isMgr())asg(it);items.push(it)}}catch(e){items.push({file:f,error:(e&&e.message)||String(e)})}render()}
  stopBtn.style.display='none';say(stop?'Stopped. Review what was read, then import.':'Done reading. Review, fix anything wrong with ✏️, then import.',stop?'تم الإيقاف. راجع ما اتقرأ ثم استورد.':'انتهت القراءة. راجع وصحّح أي خطأ بزر ✏️ ثم استورد.')};
 const run=async fn=>{if(busy)return;busy=true;sum();try{await fn()}catch(e){sayErr(e)}finally{busy=false;stopBtn.style.display='none';sum()}};
 stopBtn.onclick=()=>{stop=true};
 goBtn.onclick=()=>run(async()=>{const sel=items.filter(x=>x.sel&&!x.error&&!x.dup);let ok=0,fail=0;
  for(const it of sel){try{const ins=it.ins;ins.updatedAt=Date.now();ins.importedFrom=it.file.name;await DB.put('inspections',ins);await audit('inspection_imported',ins.id,{file:it.file.name});if(attachChk.checked)await fileAddRecs([it.file],{insId:ins.id,orderNo:ins.orderNo});it.dup=true;it.sel=false;ok++}catch(e){fail++;it.error=(e&&e.message)||String(e)}msg.textContent=L('Importing ','جارٍ الاستيراد ')+(ok+fail)+'/'+sel.length}
  await loadAll();try{cloudAuto(true)}catch(e){}say('Imported '+ok+' inspection(s)'+(fail?', failed '+fail:'')+'. They now appear in the archive, monthly report and charts.','تم استيراد '+ok+' فحص'+(fail?'، فشل '+fail:'')+'. ظهروا الآن في الأرشيف والتقرير الشهري والرسوم.');render()});
 const attachChk=h('input',{type:'checkbox'}),pickBtn=h('button',{type:'button',class:'btn',onClick:()=>{const i=document.createElement('input');i.type='file';i.multiple=true;i.accept='.pdf,.zip,application/pdf,application/zip';i.onchange=()=>run(()=>readAll([...i.files]));i.click()}},'📥 '+L('Choose report PDFs or a ZIP','اختيار تقارير PDF أو ملف مضغوط'));
 render();
 return h('div',{class:'card form noprint'},h('h3',{},'📥 '+L('Import report PDFs as inspections','استيراد تقارير PDF كفحوصات')),
  h('p',{class:'hint'},L('Pick PDF reports made by the app. Each one becomes a finished inspection (archive, monthly report, charts). Reports exported from now on carry their exact data; older ones are read visually, so review before importing. Photos are not imported (tick the option below to keep a copy of each PDF). The manager keeps every report, and each one can also be sent to its own inspector.','اختر تقارير PDF اللي عملها التطبيق. كل تقرير يتحول لفحص كامل (الأرشيف والتقرير الشهري والرسوم). التقارير الجديدة بتحمل بياناتها بدقة، والقديمة بتتقرا بصرياً فراجعها قبل الاستيراد. الصور مش بتتستورد (علّم الخيار اللي تحت لو عايز تحتفظ بنسخة من كل PDF). المدير بيحتفظ بكل التقارير، وكل تقرير يقدر يروح كمان لمفتشه.')),
  h('div',{class:'row wrap'},pickBtn,goBtn,stopBtn),h('label',{class:'chk'},attachChk,L('Also attach a copy of each PDF to its inspection (uses storage)','إرفاق نسخة من كل PDF بفحصه (تستهلك مساحة)')),msg,mapBox,distBtn,list)}

/* ===== فلاتر متعددة الاختيار (زي فلتر الإكسل) ===== */
const msG=(a,i)=>!Array.isArray(a)||!a.length||a.some(g=>g===i.garmentType||(typeof garmentsOf==='function'&&garmentsOf(i.garmentType).includes(g)));
const msIn=(a,v)=>Array.isArray(a)?(!a.length||a.includes(v)):(!a||a===v);
const msDay=i=>String(i.date||'').slice(0,10),msMon=i=>String(i.date||'').slice(0,7);
const MS_OT_DAYS=[5,6]; /* الجمعة والسبت = أوفر تايم (أسبوع العمل: الأحد–الخميس) */
const msYmd=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const msDt=i=>{const s=msDay(i),d=new Date(s+'T00:00:00');return s&&!isNaN(d)?d:null};
const msOt=i=>{const d=msDt(i);return d?(MS_OT_DAYS.includes(d.getDay())?'ot':'reg'):''};
const OT_OPTS=()=>[['reg',L('Regular (Sun–Thu)','عادي (الأحد–الخميس)')],['ot',L('Overtime (Fri & Sat)','أوفر تايم (الجمعة والسبت)')]];
function msWeek(i){const d=msDt(i);if(!d)return'';const su=new Date(d);su.setDate(d.getDate()-d.getDay());return msYmd(su)}
function msWkNo(su){const th=new Date(su);th.setDate(su.getDate()+4);const u=new Date(Date.UTC(th.getFullYear(),th.getMonth(),th.getDate())),n=(u.getUTCDay()+6)%7;u.setUTCDate(u.getUTCDate()-n+3);const f=new Date(Date.UTC(u.getUTCFullYear(),0,4));return 1+Math.round(((u-f)/86400000-3+((f.getUTCDay()+6)%7))/7)}
function msOptsOf(rows,kind){const m=new Map(),ymd=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
 rows.forEach(i=>{let k='',t='';
  if(kind==='po'){k=String(i.orderNo||'').trim();t=k}else if(kind==='model'){k=String(i.model||'').trim();t=k}
  else if(kind==='mon'){k=msMon(i);if(k)t=(MON[Number(k.slice(5))-1]||'')+' '+k.slice(0,4)}
  else if(kind==='wk'){k=msWeek(i);if(k){const su=new Date(k+'T00:00:00'),sa=new Date(su);sa.setDate(su.getDate()+6);t='W'+String(msWkNo(su)).padStart(2,'0')+' · '+fmtDate(k)+' → '+fmtDate(msYmd(sa))}}
  else if(kind==='day'){k=msDay(i);if(k){const dd=msDt(i);t=dd.toLocaleDateString(S.lang==='ar'?'ar-EG':'en-US',{weekday:'long'})+' · '+fmtDate(k)+(msOt(i)==='ot'?' ⏱':'')}}
  if(k&&!m.has(k))m.set(k,t)});
 const a=[...m.entries()];if(kind==='po'||kind==='model')a.sort((x,y)=>x[0].localeCompare(y[0],undefined,{numeric:true}));else a.sort((x,y)=>y[0].localeCompare(x[0]));return a}
/* ---------- shared filter UI: one "Filters" button + inspection-type chips + active-filter summary ---------- */
function fpanel(btns,st,extra){const list=btns.filter(Boolean),panel=h('div',{class:'fpanel'},...list,...(extra||[]).filter(Boolean)),tb=h('button',{type:'button',class:'btn fbtn'}),sum=h('div',{class:'fsum'});
  const upd=()=>{const on=list.filter(b=>b.classList.contains('on'));tb.replaceChildren(h('span',{'aria-hidden':'true'},'☰'),' '+L('Filters','الفلاتر'),on.length?h('span',{class:'fcnt'},String(on.length)):'');tb.classList.toggle('on',!!st.fo);panel.style.display=st.fo?'':'none';
    sum.replaceChildren(...on.map(b=>h('button',{type:'button',class:'fx',onClick:()=>{st.fo=true;upd()}},b.textContent)));sum.style.display=on.length?'':'none'};
  tb.onclick=()=>{st.fo=!st.fo;upd()};const mo=new MutationObserver(upd);list.forEach(b=>mo.observe(b,{attributes:true,attributeFilter:['class'],childList:true,characterData:true,subtree:true}));upd();return{tb,panel,sum}}
function ftypeChips(arr,onChange){const box=h('div',{class:'ftype'}),draw=()=>box.replaceChildren(...[[null,L('All','الكل')]].concat(TYPE_OPTS()).map(([k,t])=>{const on=k===null?!arr.length:arr.includes(k);return h('button',{type:'button',class:'fchip'+(on?' on':''),onClick:()=>{if(k===null)arr.splice(0,arr.length);else{const i=arr.indexOf(k);if(i<0)arr.push(k);else arr.splice(i,1)}draw();onChange()}},t)}));draw();return box}
function msBtn(label,getOpts,arr,onChange){const b=h('button',{type:'button',class:'btn msb'},'');
 const upd=()=>{const n=arr.length,o=n===1?getOpts():[];b.textContent=label+': '+(n===0?L('All','الكل'):n===1?((o.find(x=>x[0]===arr[0])||[])[1]||arr[0]):n+' '+L('selected','محدد'));b.classList.toggle('on',n>0)};
 b.onclick=()=>msOpen(label,getOpts,arr,()=>{upd();onChange()});upd();return b}
function msOpen(label,getOpts,arr,onChange){
 const opts=getOpts();let q='';const ov=h('div',{class:'msov'}),list=h('div',{class:'mslist'}),cnt=h('span',{class:'hint'});
 const close=()=>{ov.remove();document.removeEventListener('keydown',esc)},esc=e=>{if(e.key==='Escape')close()};
 const shown=()=>opts.filter(([v,t])=>!q||norm(t).includes(norm(q)));
 const draw=()=>{const s=shown();cnt.textContent=arr.length?L(arr.length+' selected','تم تحديد '+arr.length):L('Nothing selected = all','لا يوجد تحديد = الكل');
  list.replaceChildren(...(s.length?s.map(([v,t])=>h('label',{class:'msrow'},h('input',{type:'checkbox',checked:arr.includes(v),onChange:e=>{const i=arr.indexOf(v);if(e.target.checked){if(i<0)arr.push(v)}else if(i>=0)arr.splice(i,1);cnt.textContent=arr.length?L(arr.length+' selected','تم تحديد '+arr.length):L('Nothing selected = all','لا يوجد تحديد = الكل');onChange()}}),h('span',{},t))):[h('p',{class:'hint'},L('No matches.','لا توجد نتائج.'))]))};
 const search=h('input',{placeholder:L('Search…','بحث…'),onInput:e=>{q=e.target.value;draw()}});
 const all=h('button',{type:'button',class:'btn s',onClick:()=>{shown().forEach(([v])=>{if(!arr.includes(v))arr.push(v)});draw();onChange()}},'☑ '+L('Select all','تحديد الكل')),
  none=h('button',{type:'button',class:'btn s',onClick:()=>{arr.splice(0,arr.length);draw();onChange()}},'☐ '+L('Clear','مسح'));
 ov.append(h('div',{class:'mssheet'},h('div',{class:'row'},h('b',{style:'flex:1;font-size:17px'},label),h('button',{type:'button',class:'btn s',onClick:close},'✕')),search,h('div',{class:'row wrap'},all,none,cnt),list,h('button',{type:'button',class:'btn p',onClick:close},L('Done','تم'))));
 ov.addEventListener('click',e=>{if(e.target===ov)close()});document.addEventListener('keydown',esc);document.body.append(ov);draw();setTimeout(()=>{if(opts.length>12)search.focus()},50)}

/* ===== مقارنة العملاء: عملاء متعددين جنب بعض + رسم + جدول + خلاصة تلقائية ===== */
let CMPC={cu:[],mn:[],init:false};
const CMPC_AUTO=4,CMPC_MAX=6;
function cmpCustCalc(cus,months){
 const cdn=d=>{const l=libOf(d.defectId),en=l?l.nameEn:d.nameEn,ar=l?l.nameAr:d.nameAr;return(S.lang==='ar'?(ar||en):(en||ar))||d.defectId||'?'};
 const rows=S.ins.filter(i=>!isLineLike(i)&&['approved','rejected'].includes(i.status)&&(isMgr()||mine(i))&&msIn(months,msMon(i))&&String(i.customer||'').trim()),m=new Map();
 rows.forEach(i=>{const c=custCanon(i.customer);let o=m.get(c);if(!o){o={name:c,n:0,acc:0,rej:0,lot:0,sample:0,pieces:0,def:new Map()};m.set(c,o)}
  o.n++;if(i.status==='approved')o.acc++;else o.rej++;o.lot+=num(i.actualQty)||num(i.orderQty)||num(i.lotSize);o.sample+=num(i.sampleSize)||(i.aql?num(i.aql.sampleSize):0);
  (i.defs||[]).forEach(d=>{const p=num(d.pieces),k=cdn(d);o.pieces+=p;o.def.set(k,(o.def.get(k)||0)+p)})});
 const all=[...m.values()],chosen=cus.length?all.filter(o=>cus.includes(o.name)):all.slice().sort((a,b)=>b.n-a.n||b.lot-a.lot).slice(0,CMPC_AUTO);
 chosen.forEach(o=>{o.rate=o.sample?o.pieces/o.sample*100:null;o.top=[...o.def.entries()].sort((a,b)=>b[1]-a[1]).slice(0,5);o.accRate=o.n?o.acc/o.n*100:0});
 chosen.sort((a,b)=>((a.rate==null)-(b.rate==null))||((a.rate||0)-(b.rate||0))||b.n-a.n);
 return{list:chosen.slice(0,CMPC_MAX),extra:Math.max(0,chosen.length-CMPC_MAX),missing:cus.filter(c=>!m.has(c)),auto:!cus.length}}
function cmpCustSummary(list,periodTxt){
 const out=[],f1=x=>x.toFixed(1),ok=list.filter(o=>o.rate!=null);if(list.length<2)return[L('Pick at least two customers to compare.','اختر عميلين على الأقل للمقارنة.')];
 if(ok.length<2)return[L('Not enough sample-size data to compare defect rates.','لا توجد بيانات عينة كافية لمقارنة نسب العيوب.')];
 const best=ok[0],worst=ok[ok.length-1];
 if(Math.abs(worst.rate-best.rate)<0.05)out.push(L('Defect rates are about the same across these customers ('+f1(best.rate)+'%).','نسب العيوب متقاربة بين هؤلاء العملاء ('+f1(best.rate)+'%).'));
 else{out.push('✅ '+L(best.name+' is the best '+periodTxt+' (defect rate '+f1(best.rate)+'%).',best.name+' هو الأفضل '+periodTxt+' (نسبة العيوب '+f1(best.rate)+'%).'));
  const tp=worst.top[0],share=tp&&worst.pieces?Math.round(tp[1]/worst.pieces*100):0,mult=best.rate>0?worst.rate/best.rate:0;
  out.push('⚠️ '+L(worst.name+' is the worst '+periodTxt+' (defect rate '+f1(worst.rate)+'%'+(mult>=1.5?', about '+f1(mult)+'× the best':'')+')'+(tp?'. Main problem: '+tp[0]+' ('+share+'% of its defects).':'.'),worst.name+' هو الأسوأ '+periodTxt+' (نسبة العيوب '+f1(worst.rate)+'%'+(mult>=1.5?'، حوالي '+f1(mult)+' ضعف الأفضل':'')+')'+(tp?'، ومشكلته الأساسية: '+tp[0]+' ('+share+'% من عيوبه).':'.')))}
 const rj=list.filter(o=>o.rej>0).sort((a,b)=>b.rej/b.n-a.rej/a.n)[0];
 if(rj)out.push('❌ '+L('Highest rejection: '+rj.name+' ('+rj.rej+' of '+rj.n+' shipments rejected).','أعلى رفض: '+rj.name+' ('+rj.rej+' من '+rj.n+' شحنة اترفضت).'));
 else out.push('✅ '+L('No rejected shipments for these customers.','لا توجد شحنات مرفوضة لهؤلاء العملاء.'));
 return out}
function vCmpCust(){
 const all=()=>S.ins.filter(i=>!isLineLike(i)&&['approved','rejected'].includes(i.status)&&(isMgr()||mine(i)));
 if(!CMPC.init){const ms=msOptsOf(all(),'mon');CMPC.mn=ms.length?[ms[0][0]]:[];CMPC.init=true}
 const out=h('div',{class:'stack cccust-output'}),COL=['#2563eb','#f59e0b','#16a34a','#dc2626','#7c3aed','#0891b2'],fmtN=n=>Math.round(n).toLocaleString();let latest={list:[],sum:[],period:'overall'};
  const run=async(b,fn)=>{const t=b.textContent;b.disabled=true;b.textContent=L('Preparing…','جارٍ التجهيز…');try{await fn()}catch(e){alert(L('Export failed: ','فشل التصدير: ')+(e&&e.message||e))}b.disabled=false;b.textContent=t};
 const makePdf=async()=>{
  if(!window.jspdf||!window.html2canvas)throw new Error('PDF library missing');
  const {list,sum,period}=latest;if(!list.length)throw new Error(L('No comparison data to export.','لا توجد بيانات مقارنة لتصديرها.'));
  const stage=h('div',{style:'position:fixed;left:-12000px;top:0;width:794px;background:#fff;color:#172b45;padding:28px 34px;font-family:Arial,Tahoma,sans-serif;box-sizing:border-box'});
  const usedRows=all().filter(i=>(!CMPC.mn.length||CMPC.mn.includes(msMon(i)))&&(!CMPC.cu.length||CMPC.cu.some(c=>norm(c)===norm(i.customer)))),garments=[...new Set(usedRows.map(i=>gName(i.garmentType)).filter(Boolean))];
  const periodRange=CMPC.mn.length?CMPC.mn.slice().sort().map(m=>{const [y,mo]=m.split('-').map(Number),last=`${m}-${String(new Date(y,mo,0).getDate()).padStart(2,'0')}`;return `${fmtDate(m+'-01')} – ${fmtDate(last)}`}).join(' | '):L('All available dates','كل الفترات المتاحة');
  const title=analysisReportHeader(L('Customer Comparison','مقارنة العملاء'),[[L('Factory','المصنع'),S.settings.factoryName||'—'],[L('Customers','العملاء'),list.map(o=>o.name).join('، ')],[L('Period','الفترة'),periodRange],[L('Garment','القطعة'),garments.join('، ')||L('All garments','كل القطع')],[L('Report date','تاريخ التقرير'),new Date().toLocaleDateString(S.lang==='ar'?'ar-EG':'en-GB')]]);
  const summary=h('section',{style:'background:#f1f6fb;border:1px solid #d7e1ec;border-radius:10px;padding:14px;margin-bottom:16px'},h('h3',{style:'margin:0 0 8px;color:#17365b'},L('Automatic summary','الخلاصة التلقائية')),sum.map(t=>h('p',{style:'font-size:12px;line-height:1.55;margin:5px 0'},t)));
  const rows=[['Defect rate','نسبة العيوب',o=>o.rate==null?'—':o.rate.toFixed(1)+'%'],['Inspections / shipments','الفحوصات / الشحنات',o=>o.n],['Lot quantity','كمية الشحنات',o=>fmtN(o.lot)],['Inspected sample','العينة المفحوصة',o=>fmtN(o.sample)],['Defective pieces','القطع المعيبة',o=>fmtN(o.pieces)],['Accepted shipments','الشحنات المقبولة',o=>o.acc],['Rejected shipments','الشحنات المرفوضة',o=>o.rej],['Acceptance rate','نسبة القبول',o=>o.accRate.toFixed(0)+'%']];
  const table=h('table',{style:'width:100%;border-collapse:collapse;font-size:10px;table-layout:fixed'},h('thead',{},h('tr',{},[h('th',{style:'background:#17365b;color:#fff;padding:8px;text-align:left;width:22%'},L('Metric','المؤشر')),...list.map(o=>h('th',{style:'background:#17365b;color:#fff;padding:8px;text-align:center'},o.name))])),h('tbody',{},rows.map(([en,ar,fn],ri)=>h('tr',{},[h('th',{style:'background:#eef4f9;border:1px solid #d7e1ec;padding:7px;text-align:left'},L(en,ar)),...list.map(o=>h('td',{style:'border:1px solid #d7e1ec;padding:7px;text-align:center'},String(fn(o))))]))));
  const dth=(t,st)=>h('th',{style:'background:#eaf1f8;color:#17365b;border:1px solid #9fb2c7;padding:5px 6px;text-align:center;'+(st||'')},t);
  const dtd=(t,k,st)=>h('td',{style:'border:1px solid #c5d3e2;padding:5px 7px;background:'+(k%2?'#f6f9fc':'#fff')+';overflow-wrap:anywhere;'+(st||'')},t);
  const defects=h('section',{style:'margin-top:16px'},h('h3',{style:'color:#17365b;font-size:15px;margin:0 0 8px'},L('Top defects by customer','أكثر العيوب لكل عميل')),
    h('div',{style:'display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;align-items:start'},list.map(o=>{const top=o.top||[];
      return h('table',{style:'width:100%;border-collapse:collapse;table-layout:fixed;font-size:10px;border:1px solid #9fb2c7'},
        h('thead',{},h('tr',{},h('th',{colspan:2,style:'background:#17365b;color:#fff;padding:8px 6px;text-align:center;font-size:12px;font-weight:800;overflow-wrap:anywhere'},o.name)),
          h('tr',{},dth(L('Defect name','اسم العيب')),dth(L('Defect qty','كمية العيب'),'width:28%'))),
        h('tbody',{},top.length?top.map(([n,v],k)=>h('tr',{},dtd(n,k,'text-align:start'),dtd(fmtN(v),k,'text-align:center;font-weight:800;color:#17365b'))):[h('tr',{},h('td',{colspan:2,style:'border:1px solid #c5d3e2;padding:8px;text-align:center;color:#64748b'},'—'))]))})));
  stage.append(title,summary,table,defects);document.body.append(stage);
  try{await Promise.all([...stage.querySelectorAll('img')].map(im=>im.decode?im.decode().catch(()=>{}):null));await new Promise(r=>setTimeout(r,80));const canvas=await window.html2canvas(stage,{scale:2,backgroundColor:'#ffffff',useCORS:true,logging:false});const pdf=new window.jspdf.jsPDF({unit:'mm',format:'a4',orientation:'portrait',compress:true});
   const pageH=1122, pageW=794, total=canvas.height;let y=0,first=true;while(y<total){const part=document.createElement('canvas');part.width=canvas.width;part.height=Math.min(Math.round(pageH*2),canvas.height-y);part.getContext('2d').drawImage(canvas,0,y,canvas.width,part.height,0,0,part.width,part.height);if(!first)pdf.addPage();first=false;const mmH=part.height/canvas.width*210;pdf.addImage(part.toDataURL('image/jpeg',.93),'JPEG',0,0,210,Math.min(297,mmH),undefined,'FAST');y+=part.height}
   return pdf.output('blob');
  }finally{stage.remove()}
 };
 const draw=()=>{const d=cmpCustCalc(CMPC.cu,CMPC.mn),list=d.list,mo=msOptsOf(all(),'mon'),mname=CMPC.mn.length===1?((mo.find(x=>x[0]===CMPC.mn[0])||[])[1]||CMPC.mn[0]):'',period=CMPC.mn.length===1?L('in '+mname,'في '+mname):CMPC.mn.length?L('in the selected months','في الشهور المحددة'):L('overall','إجمالاً');
  const sum=cmpCustSummary(list,period);latest={list,sum,period};
  if(!list.length){out.replaceChildren(h('div',{class:'card empty'},h('h2',{},L('No completed inspections for the selected period.','لا توجد فحوصات مكتملة في الفترة المحددة.')),h('p',{class:'hint'},L('Only approved/rejected inspections are compared.','تُقارَن الفحوصات المعتمدة والمرفوضة فقط.'))));return}
  const mx=Math.max(...list.map(o=>o.rate||0),0.0001),best=list.find(o=>o.rate!=null),worst=[...list].reverse().find(o=>o.rate!=null),ind=o=>o.rate==null?'':o===best?'🟢 ':o===worst&&worst!==best?'🔴 ':'🟡 ';
  const bars=h('div',{class:'ccbars'},list.map((o,k)=>h('div',{class:'ccbar'},h('div',{class:'ccbar-head'},h('b',{},o.name),h('strong',{},o.rate==null?'—':o.rate.toFixed(1)+'%')),h('div',{class:'cc-track'},h('i',{style:'width:'+Math.max(2,(o.rate||0)/mx*100)+'%;background:'+COL[k%COL.length]})))));
  const metrics=[[L('Inspections','الفحوصات'),o=>o.n],[L('Lot quantity','كمية الشحنات'),o=>fmtN(o.lot)],[L('Inspected sample','العينة المفحوصة'),o=>fmtN(o.sample)],[L('Defective pieces','القطع المعيبة'),o=>fmtN(o.pieces)],[L('Accepted','مقبول'),o=>o.acc],[L('Rejected','مرفوض'),o=>o.rej],[L('Acceptance rate','نسبة القبول'),o=>o.accRate.toFixed(0)+'%']];
  const cards=h('div',{class:'cc-customer-grid'},list.map((o,k)=>h('section',{class:'cc-customer-card'},h('div',{class:'cc-customer-title'},h('b',{},o.name),h('strong',{style:'color:'+(o===best?'#15803d':o===worst&&worst!==best?'#dc2626':'#176da8')},o.rate==null?'—':o.rate.toFixed(1)+'%')),h('div',{class:'cc-metrics'},metrics.map(([label,fn])=>h('div',{class:'cc-mini-metric'},h('span',{},label),h('b',{},String(fn(o)))))),h('div',{class:'cc-top-defects'},h('b',{},L('Top defects','أكثر العيوب')),o.top.length?o.top.map(([n,v])=>h('div',{},n+' × '+v)):h('span',{},'—')))));
  const filterCard=h('div',{class:'card form noprint cc-filters'},h('h3',{},'📈 '+L('Customer comparison','مقارنة العملاء')),h('p',{class:'hint'},L('Choose customers and months. The comparison updates automatically.','اختر العملاء والشهور، وسيتم تحديث المقارنة تلقائياً.')),h('div',{class:'row wrap'},msBtn(L('Customers','العملاء'),custOpts,CMPC.cu,draw),msBtn(L('Month','الشهر'),()=>msOptsOf(all(),'mon'),CMPC.mn,draw)));
  const actions=pdfActions(()=>makePdf(),pdfCmpCustFile);
  out.replaceChildren(...[filterCard,h('div',{class:'cc-period'},L('Comparison period','فترة المقارنة')+': '+period),h('div',{class:'card cc-chart-card'},h('h3',{},L('Defect rate by customer','نسبة العيوب لكل عميل')),bars),h('div',{class:'card ccnote'},h('h3',{},'🧠 '+L('Summary','الخلاصة')),sum.map(s=>h('p',{},s))),cards,d.auto?h('p',{class:'hint'},L('No customers selected: showing the '+CMPC_AUTO+' with the most inspections.','لم تحدد عملاء: عرض أكثر '+CMPC_AUTO+' عملاء فحوصاً.')):null,d.extra?h('p',{class:'warn'},L(d.extra+' more customer(s) not shown (max '+CMPC_MAX+').','يوجد '+d.extra+' عميل إضافي غير ظاهر (الحد الأقصى '+CMPC_MAX+').')):null,d.missing.length?h('p',{class:'warn'},L('No completed inspections in this period for: ','لا توجد فحوصات مكتملة في هذه الفترة لـ: ')+d.missing.join(', ')):null,actions].filter(Boolean))};
 const custOpts=()=>[...new Set(all().map(i=>custCanon(i.customer)).filter(Boolean))].sort((a,b)=>a.localeCompare(b)).map(c=>[c,c]);
 draw();return out}

function archTabs(cur){return null}

function vFiles(){
 const F=keepView('cloud',{q:'',st:'',by:'',lk:''}),box=h('div',{class:'list'}),msg=h('p',{class:'hint cloud-msg'}),sum=h('p',{class:'hint'});let rows=[],bulkBtn=null;
 const say=(en,ar)=>{msg.textContent=L(en,ar)},sayErr=e=>{msg.textContent=L('Error: ','خطأ: ')+((e&&e.message)||e)};
 const guard=async(b,fn)=>{const t=b&&b.textContent;if(b)b.disabled=true;try{await fn()}catch(e){sayErr(e)}finally{if(b){b.disabled=false;if(t)b.textContent=t}}};
 const dtf=ts=>ts?new Date(ts).toLocaleString(S.lang==='ar'?'ar-EG':'en-GB',{dateStyle:'medium',timeStyle:'short'}):'';
 const blobOf=async r=>{if(r.loc){const d=await DB.get('filedata',r.id);if(d&&d.blob)return d.blob}if(r.cl)return await fileFromCloud(r.cl.payload);throw new Error(L('File not found.','لم يُعثر على الملف.'))};
 const load=async force=>{if(force)await filesCloudRefresh(true);else await filesCloudRefresh(false);
  const locals=await DB.all('files'),m=new Map();
  locals.forEach(f=>m.set(f.id,{id:f.id,loc:f,cl:FILES_CLOUD.get(f.id)||null,m:f}));
  FILES_CLOUD.forEach((x,id)=>{if(!m.has(id))m.set(id,{id,loc:null,cl:x,m:x.payload||{}})});
  rows=[...m.values()].map(r=>({...r,state:r.loc&&r.cl?'both':r.loc?'dev':'cloud',insId:r.loc?(r.loc.insId||''):((r.cl&&r.cl.payload&&r.cl.payload.insId)||'')}));
  if(!isMgr())rows=rows.filter(r=>r.loc||(r.cl&&(r.cl.owner_id===CLOUD_UID||(r.cl.payload&&r.cl.payload.assignedTo===CLOUD_UID))));
  fill()};
 FILES_HOOK=()=>{if(document.body.contains(box))load(true);else FILES_HOOK=null};
 const openF=async r=>{const w=window.open('','_blank');try{const b=await blobOf(r),u=URL.createObjectURL(new Blob([b],{type:r.m.mime||b.type}));if(w)w.location.href=u;else cmpSaveBlob(b,r.m.name);setTimeout(()=>URL.revokeObjectURL(u),60000)}catch(e){if(w)w.close();throw e}};
 const dlF=async r=>{cmpSaveBlob(await blobOf(r),r.m.name)};
 const upF=async r=>{const b=await blobOf(r);await fileToCloud(r.loc,b);say('Uploaded to the cloud: '+r.m.name,'تم الرفع للسحابة: '+r.m.name)};
 const keepF=async r=>{const b=await blobOf(r),p=r.cl.payload,rec={id:p.id,name:p.name,size:p.size||b.size,mime:p.mime||'',note:p.note||'',orderNo:p.orderNo||'',insId:p.insId||'',createdAt:p.createdAt||Date.now(),updatedAt:Date.now(),createdBy:'',uploaderName:p.uploaderName||'',cloud:{path:p.path,at:Date.now()}};
  await DB.put('files',rec);await DB.put('filedata',{id:rec.id,blob:b});say('Saved to this device\'s archive.','تم الحفظ في أرشيف هذا الجهاز.')};
 const delLoc=async r=>{if(!confirm(L('Remove this file from this device? '+(r.cl?'The cloud copy stays.':'It is NOT in the cloud, so it will be lost.'),'مسح الملف من هذا الجهاز؟ '+(r.cl?'نسخة السحابة تبقى.':'الملف ليس في السحابة وسيُفقد نهائياً.'))))return;
  await DB.del('files',r.id);await DB.del('filedata',r.id);await audit('file_removed_local',r.id,{name:r.m.name});say('Removed from this device.','تم المسح من الجهاز.')};
 const delCl=async r=>{if(!confirm(L('Delete this file from the cloud for everyone? This cannot be undone.','حذف الملف من السحابة للجميع؟ لا يمكن التراجع.')))return;
  const {c,ws}=await filesSession();const d=await c.from('aql_cloud_records').delete().eq('workspace_id',ws).eq('record_type','files').eq('record_id',r.id).select('record_id');
  if(d.error)throw d.error;if(!d.data||!d.data.length)throw new Error(L('You are not allowed to delete this file.','غير مسموح لك بحذف هذا الملف.'));
  try{await c.storage.from('aql-files').remove([r.cl.payload.path])}catch(e){}
  FILES_CLOUD.delete(r.id);if(r.loc){r.loc.cloud=null;await DB.put('files',r.loc)}await audit('file_deleted_cloud',r.id,{name:r.m.name});say('Deleted from the cloud.','تم الحذف من السحابة.')};
 const act=(fn)=>e=>{e.stopPropagation();guard(e.currentTarget,async()=>{await fn();await load(false)})};
 const fill=()=>{const q=norm(F.q);
   const insById=id=>S.ins.find(x=>x.id===id),lnB=r=>r.insId?h('a',{class:'badge approved',href:'#/i/'+r.insId},'🔗 '+L('Inspection ','فحص ')+((insById(r.insId)&&insById(r.insId).orderNo)||r.insId)):h('span',{class:'badge'},L('Not linked','غير مربوط بفحص'));
   const lnS=r=>h('select',{onChange:e=>{const v=e.target.value;e.target.value='';guard(null,async()=>{const w=await fileSetIns(r,v==='-'?'':v);if(w)say('Saved on this device; cloud update failed: '+w,'تم الحفظ على الجهاز؛ وفشل تحديث السحابة: '+w);else say(v==='-'?'Unlinked.':'Moved to the inspection.',v==='-'?'تم فك الربط.':'تم نقل الملف للفحص.');await load(false)})}},h('option',{value:''},'🔗 '+L('Move to inspection…','نقل لفحص…')),r.insId?h('option',{value:'-'},'✖ '+L('Unlink','فك الربط')):null,insChoices().map(i=>h('option',{value:i.id},insLabel(i))));
  const list=rows.filter(r=>{const m=r.m;return(!q||norm((m.name||'')+(m.orderNo||'')+(m.note||'')+(m.uploaderName||'')+(r.insId||'')).includes(q))&&(!F.st||r.state===F.st)&&(!F.by||m.uploaderName===F.by)&&(!F.lk||(F.lk==='yes'?!!r.insId:!r.insId))}).sort((a,b)=>(b.m.createdAt||0)-(a.m.createdAt||0));
  const pend=rows.filter(r=>r.state==='dev').length;
  sum.textContent=L(rows.length+' file(s) · '+pend+' not in the cloud yet',rows.length+' ملف · '+pend+' لم يُرفع للسحابة بعد')+(FILES_CLOUD_OK?'':' · '+L('cloud not connected','السحابة غير متصلة')+(FILES_CLOUD_ERR?' ('+FILES_CLOUD_ERR+')':''));
  if(bulkBtn){bulkBtn.style.display=pend?'':'none';bulkBtn.textContent='☁️ '+L('Upload all not-in-cloud ('+pend+')','رفع كل ما ليس في السحابة ('+pend+')')}
  const canDelCl=r=>r.cl&&(isMgr()||r.cl.owner_id===CLOUD_UID);
  const stB=r=>h('span',{class:'badge '+(r.state==='dev'?'pending_review':'approved')},r.state==='both'?'☁️ '+L('In cloud + device','في السحابة وعلى الجهاز'):r.state==='dev'?'📱 '+L('Device only','على الجهاز فقط'):'☁️ '+L('Cloud only','في السحابة فقط'));
  box.replaceChildren(...(list.length?list.map(r=>{const m=r.m,meta=[fmtSize(m.size),dtf(m.createdAt),(isMgr()||m.uploaderName!==(S.me&&S.me.name))&&m.uploaderName?'👤 '+m.uploaderName:'',m.orderNo?L('Order ','طلبية ')+m.orderNo:''].filter(Boolean).join(' · ');
   return h('div',{class:'card frow'},h('div',{class:'fmain'},h('span',{class:'ficon'},fileIcon(m)),h('div',{style:'min-width:0;flex:1'},h('b',{class:'fname'},m.name||'—'),h('div',{class:'hint'},meta),m.note?h('div',{class:'hint'},'📝 '+m.note):null)),stB(r),lnB(r),(r.m.assignedName?h('span',{class:'badge'},'📌 '+r.m.assignedName):null),
    h('div',{class:'fbtns'},
     lnS(r),fileViewable(m)?h('button',{type:'button',class:'btn s',onClick:act(()=>openF(r))},'👁 '+L('Open','فتح')):null,
     h('button',{type:'button',class:'btn s',onClick:act(()=>dlF(r))},'⬇ '+L('Download','تنزيل')),
     r.state==='dev'?h('button',{type:'button',class:'btn s p',onClick:act(()=>upF(r))},'☁️ '+L('Upload to cloud','رفع للسحابة')):null,
     r.state==='cloud'?h('button',{type:'button',class:'btn s',onClick:act(()=>keepF(r))},'💾 '+L('Keep on device','حفظ بالأرشيف')):null,
     r.loc?h('button',{type:'button',class:'btn s d',onClick:act(()=>delLoc(r))},'🗑 '+L('Remove from device','مسح من الجهاز')):null,
     canDelCl(r)?h('button',{type:'button',class:'btn s d',onClick:act(()=>delCl(r))},'🗑☁️ '+L('Delete from cloud','حذف من السحابة')):null))}):[h('div',{class:'card empty'},h('h2',{},L('No files yet','لا توجد ملفات بعد')),h('p',{class:'hint'},L('Add a file from this device; it is saved in the archive, then you can upload it to the cloud.','أضف ملفاً من الجهاز؛ يُحفظ في الأرشيف ثم تستطيع رفعه للسحابة.')))]))};
 const order=h('input',{placeholder:L('Order no. (optional)','رقم الطلبية (اختياري)')}),note=h('input',{placeholder:L('Note (optional)','ملاحظة (اختياري)')}),insSel=h('select',{},h('option',{value:''},L('Link to inspection (optional)','ربط بفحص (اختياري)')),insChoices().map(i=>h('option',{value:i.id},insLabel(i))));
 const addFiles=async fs=>{if(!fs.length)return;let ok=0,big=0;const added=[];const ordV=order.value.trim();let tIns=insSel.value?S.ins.find(x=>x.id===insSel.value):null;if(!tIns&&ordV)tIns=insChoices().find(x=>norm(x.orderNo||'')===norm(ordV))||null;
  for(const f of fs){if(f.size>FILE_MAX){big++;continue}
   const buf=await f.arrayBuffer(),blob=new Blob([buf],{type:f.type||'application/octet-stream'}),rec={id:'f_'+Date.now().toString(36)+uid(5),name:f.name,size:f.size,mime:f.type||'',note:note.value.trim(),orderNo:tIns?(tIns.orderNo||ordV):ordV,insId:tIns?tIns.id:'',createdAt:Date.now(),updatedAt:Date.now(),createdBy:S.me.id,uploaderName:S.me.name,cloud:null};
   await DB.put('files',rec);await DB.put('filedata',{id:rec.id,blob});await audit('file_added',rec.id,{name:rec.name});added.push({rec,blob});ok++}
  note.value='';order.value='';insSel.value='';let errs=0,first='';
  if(LS.get(FILES_AUTO_KEY)==='on'&&navigator.onLine)for(const a of added){try{await fileToCloud(a.rec,a.blob)}catch(e){errs++;if(!first)first=(e&&e.message)||String(e)}}
  say('Added '+ok+' file(s) to the archive.'+(big?' '+big+' skipped (over 50 MB).':'')+(errs?' Cloud upload failed for '+errs+': '+first:''),'تمت إضافة '+ok+' ملف للأرشيف.'+(big?' تم تخطي '+big+' (أكبر من 50MB).':'')+(errs?' فشل الرفع للسحابة لعدد '+errs+': '+first:''));
  await load(false)};
 const pick=h('button',{type:'button',class:'btn p',onClick:e=>{const i=document.createElement('input');i.type='file';i.multiple=true;i.onchange=()=>guard(e.currentTarget,()=>addFiles([...i.files]));i.click()}},'📎 '+L('Add files from this device','إضافة ملفات من الجهاز'));
 bulkBtn=h('button',{type:'button',class:'btn',style:'display:none',onClick:e=>guard(e.currentTarget,async()=>{const todo=rows.filter(r=>r.state==='dev');let n=0,errs=0,first='';
   for(const r of todo){say('Uploading '+(++n)+' / '+todo.length+'…','جارٍ الرفع '+n+' / '+todo.length+'…');try{await fileToCloud(r.loc,await blobOf(r))}catch(err){errs++;if(!first)first=(err&&err.message)||String(err)}}
   say('Done. Uploaded '+(todo.length-errs)+' of '+todo.length+'.'+(errs?' First error: '+first:''),'اكتمل. رُفع '+(todo.length-errs)+' من '+todo.length+'.'+(errs?' أول خطأ: '+first:''));await load(true)})},'');
 const by=isMgr()?h('select',{onChange:e=>{F.by=e.target.value;fill()}},h('option',{value:''},L('All uploaders','كل من رفع')),inspectorList().map(c=>h('option',{value:c},c))):null;
 setTimeout(()=>load(true),0);
 return h('div',{class:'stack'},archTabs('files'),
  h('div',{class:'card form'},h('div',{class:'row wrap'},order,note,insSel),h('div',{class:'row wrap'},pick,bulkBtn,h('button',{type:'button',class:'btn',onClick:e=>guard(e.currentTarget,()=>load(true))},'🔄 '+L('Refresh','تحديث'))),
   h('label',{class:'chk'},h('input',{type:'checkbox',checked:LS.get(FILES_AUTO_KEY)==='on',onChange:e=>LS.set(FILES_AUTO_KEY,e.target.checked?'on':'off')}),L('Upload new files to the cloud automatically','رفع الملفات الجديدة للسحابة تلقائياً')),
   h('p',{class:'hint'},L('Any file type, up to 50 MB each. Files are stored on this device first; press “Upload to cloud” to send one to the manager’s cloud.','أي نوع ملف حتى 50MB للملف. تُحفظ الملفات على الجهاز أولاً؛ اضغط «رفع للسحابة» لإرسال الملف لسحابة المدير.'))),
  h('div',{class:'row wrap'},h('input',{placeholder:L('Search name, order, note, uploader','ابحث بالاسم أو الطلبية أو الملاحظة أو من رفع'),onInput:e=>{F.q=e.target.value;fill()}}),
   h('select',{onChange:e=>{F.st=e.target.value;fill()}},h('option',{value:''},L('All','الكل')),h('option',{value:'dev'},L('Device only','على الجهاز فقط')),h('option',{value:'both'},L('In cloud + device','في السحابة وعلى الجهاز')),h('option',{value:'cloud'},L('Cloud only','في السحابة فقط'))),h('select',{onChange:e=>{F.lk=e.target.value;fill()}},h('option',{value:''},L('Linked & not linked','المربوط وغير المربوط')),h('option',{value:'yes'},L('Linked to an inspection','مربوط بفحص')),h('option',{value:'no'},L('Not linked','غير مربوط'))),by),
  isMgr()?batchImportCard(()=>load(true)):null,
  sum,msg,box)}


/* ===== الإعدادات العامة بتصميم الأزرار القابلة للفتح (v39) ===== */
let SET_OPEN=null,SET_FLASH=null;
function vSettings(){const s=S.settings;SINGLE.forEach(g=>{s[g]=s[g]||[]});
  const flash=k=>{const f=SET_FLASH&&SET_FLASH.k===k?SET_FLASH.m:'';if(f)SET_FLASH=null;return f};
  const persist=async k=>{await DB.put('kv',s);await audit('settings_updated','settings');SET_FLASH={k,m:'✔ '+L('Saved.','تم الحفظ.')};render()};
  const saveRow=(k,check)=>{const msg=h('p',{class:'hint set-msg'},flash(k));
    return h('div',{class:'set-save'},h('button',{type:'button',class:'btn p',onClick:async()=>{const err=check?check():'';if(err){msg.className='err set-msg';msg.textContent=err;return}await persist(k)}},'💾 '+L('Save settings','حفظ الإعدادات')),msg)};
  const need=(v,en,ar)=>String(v||'').trim()?'':L(en,ar);
  const acc=(key,icon,title,sub,build)=>{const open=SET_OPEN===key;
    return h('div',{class:'setsec'+(open?' open':'')},h('button',{type:'button',class:'sethead','aria-expanded':open?'true':'false',onClick:()=>{SET_OPEN=open?null:key;render()}},
      h('span',{class:'seticon'},icon),h('span',{class:'settxt'},h('b',{},title),sub?h('small',{},sub):null),h('span',{class:'setchev'},open?'▴':'▾')),
      open?h('div',{class:'setbody'},build()):null)};
  const logoRow=h('div',{class:'setrow'},h('span',{class:'seticon'},'🖼'),h('span',{class:'settxt'},h('b',{},L('Report logo','لوجو التقرير')),flash('logo')?h('small',{class:'ok'},flash('logo')):null),
    s.logo?h('img',{src:s.logo,class:'setlogo',alt:''}):null,
    h('button',{type:'button',class:'btn s p',onClick:()=>pickOne(async v=>{s.logo=v;await persist('logo')})},L('Upload','رفع')),
    s.logo?h('button',{type:'button',class:'btn s d',onClick:async()=>{s.logo='';await persist('logo')}},L('Clear','مسح')):null);
  const stampFmt={eu:'DD/MM/YYYY  HH:MM',us:'MM/DD/YYYY  HH:MM',iso:'YYYY-MM-DD  HH:MM'};
  return h('div',{class:'stack setpage'},
    acc('platform','🏷',L('Platform name','اسم المنصة'),s.platformName,()=>[fld(L('Platform name','اسم المنصة'),()=>s.platformName,v=>s.platformName=v),saveRow('platform',()=>need(s.platformName,'Platform name is required.','اسم المنصة مطلوب.'))]),
    acc('factory','🏭',L('Factory name','اسم المصنع'),s.factoryName,()=>[fld(L('Factory name (report templates)','اسم المصنع (قوالب التقارير)'),()=>s.factoryName,v=>s.factoryName=v),saveRow('factory',()=>need(s.factoryName,'Factory name is required.','اسم المصنع مطلوب.'))]),
    acc('from','✉️',L('Company shown under "From" on the report','الجهة المعروضة في خانة «من» بالتقرير'),s.fromText||s.factoryName,()=>[fld(L('Company shown under "From" on the report','الجهة المعروضة في خانة «من» بالتقرير'),()=>s.fromText||'',v=>s.fromText=v,{placeholder:s.factoryName}),saveRow('from')]),
    logoRow,
    acc('review','✅',L('Review policy','سياسة المراجعة'),s.requireReview?L('Every inspection needs approval','كل فحص يحتاج اعتماد'):L('No manager review','بدون مراجعة المدير'),()=>[
      h('label',{class:'chk'},h('input',{type:'checkbox',checked:!!s.requireReview,onChange:e=>s.requireReview=e.target.checked}),L('Send every inspection to the manager for approval (AQL, line and sample)','إرسال كل فحص للمدير للاعتماد (AQL والخط والعينات)')),h('p',{class:'hint'},L('When off: AQL gives its automatic result, and line and sample reports are completed directly when the inspector submits them.','عند الإيقاف: فحص AQL ياخد نتيجته التلقائية، وتقارير الخط والعينات تتقفل مباشرة لما المفتش يرسلها.')),saveRow('review')]),
    acc('sample','🧪',L('Sample evaluation checklist','قائمة تقييم العينات'),sampleTpl().filter(x=>x.core).length+' '+L('core','أساسية')+' · '+sampleTpl().filter(x=>!x.core).length+' '+L('optional','اختيارية'),()=>{
      if(!Array.isArray(s.sampleChecklist))s.sampleChecklist=SAMPLE_TPL_DEFAULT.map(x=>Object.assign({},x));const list=s.sampleChecklist;
      return[h('p',{class:'hint'},L('These points load automatically in every new sample report. Core points cannot be removed by the inspector; optional ones can.','النقط دي بتتحمّل تلقائياً في كل تقرير عينات جديد. الأساسية المفتش مايقدرش يمسحها، والاختيارية يقدر.')),
        ...list.map((x,k)=>h('div',{class:'row',style:'gap:6px;align-items:center;flex-wrap:wrap;margin-bottom:6px'},
          h('input',{value:x.name||'',placeholder:L('Check point','نقطة الفحص'),style:'flex:1;min-width:150px',onInput:e=>{x.name=e.target.value}}),
          h('label',{class:'chk',style:'margin:0;white-space:nowrap'},h('input',{type:'checkbox',checked:!!x.core,onChange:e=>{x.core=e.target.checked}}),L('Core','أساسية')),
          h('button',{type:'button',class:'btn s',disabled:k===0,'aria-label':'up',onClick:()=>{[list[k-1],list[k]]=[list[k],list[k-1]];render()}},'↑'),
          h('button',{type:'button',class:'btn s',disabled:k===list.length-1,'aria-label':'down',onClick:()=>{[list[k+1],list[k]]=[list[k],list[k+1]];render()}},'↓'),
          h('button',{type:'button',class:'btn s d','aria-label':'delete',onClick:()=>{list.splice(k,1);render()}},'×'))),
        h('button',{type:'button',class:'btn s',onClick:()=>{list.push({id:'c'+Date.now(),name:'',core:false});render()}},'+ '+L('Add point','إضافة نقطة')),
        saveRow('sample',()=>list.some(x=>!String(x.name||'').trim())?L('Every point needs a name.','كل نقطة لازم ليها اسم.'):'')]}),
    acc('stamp','🕒',L('Photo timestamp','طابع التاريخ والوقت'),s.photoStampEnabled!==false?stampFmt[s.photoStampFormat||'eu']:L('Off','متوقف'),()=>[
      h('label',{class:'chk'},h('input',{type:'checkbox',checked:s.photoStampEnabled!==false,onChange:e=>s.photoStampEnabled=e.target.checked}),L('Burn timestamp into the image permanently','حفظ الطابع داخل الصورة نفسها بشكل دائم')),
      h('label',{},L('Date and time format','صيغة التاريخ والوقت'),h('select',{value:s.photoStampFormat||'eu',onChange:e=>s.photoStampFormat=e.target.value},h('option',{value:'eu'},'DD/MM/YYYY  HH:MM'),h('option',{value:'us'},'MM/DD/YYYY  HH:MM'),h('option',{value:'iso'},'YYYY-MM-DD  HH:MM'))),
      h('label',{class:'chk'},h('input',{type:'checkbox',checked:s.photoStampInspector!==false,onChange:e=>s.photoStampInspector=e.target.checked}),L('Show inspector name','إظهار اسم المفتش')),
      h('label',{class:'chk'},h('input',{type:'checkbox',checked:s.photoStampOrder!==false,onChange:e=>s.photoStampOrder=e.target.checked}),L('Show order number','إظهار رقم الطلبية')),
      h('label',{},L('Stamp position','مكان الطابع'),h('select',{value:s.photoStampPosition||'br',onChange:e=>s.photoStampPosition=e.target.value},h('option',{value:'br'},L('Bottom right','أسفل اليمين')),h('option',{value:'bl'},L('Bottom left','أسفل اليسار')),h('option',{value:'tr'},L('Top right','أعلى اليمين')),h('option',{value:'tl'},L('Top left','أعلى اليسار')))),
      h('p',{class:'hint'},L('The timestamp is applied when a photo is added (with its original date and time). For photos added from now on, cropping and rotating keep the stamp complete and upright. Older photos are not changed, and cropping them can cut their stamp.','يُضاف الطابع وقت إضافة الصورة (بتاريخها ووقتها الأصلي). في الصور المضافة من الآن، القص والتدوير يُبقيان الطابع كاملاً وبوضع صحيح. الصور القديمة لا تتغير، وقصّها قد يقص طابعها.')),saveRow('stamp')]),
    acc('customers','🏢',L('Customers','العملاء'),(n=>n+' '+(n===1?L('customer','عميل'):L('customers','عميل')))((S.custs||[]).filter(c=>!c.deleted).length),()=>[vCustomers()]),
    acc('uncle','🧓',uaName(),L('Assistant settings','إعدادات المساعد'),()=>[h('button',{type:'button',class:'btn p',onClick:()=>go('#/uncle/settings')},'⚙ '+L('Open assistant settings','فتح إعدادات المساعد'))]),
    acc('aql','🛠',L('AQL Plans','خطط AQL'),(n=>n+' '+(n===1?L('plan','خطة'):L('plans','خطة')))((S.plans||[]).length),()=>[vAql()]),
    acc('cloud','☁️',L('My Cloud','سحابتي'),'',()=>[vCloud()]),
    acc('sync','🔄',L('Cloud database & sync','قاعدة البيانات السحابية والمزامنة'),'',()=>[cloudPanel()]),
    h('div',{class:'setdiv'},L('Other settings','إعدادات أخرى')),
    acc('backup','💾',L('Backup & restore','النسخ الاحتياطي والاستعادة'),'',()=>[h('p',{class:'warn'},L('Your data lives only in this browser on this device. Export a backup regularly (it includes photos) and keep the file somewhere safe.','بياناتك محفوظة فقط في هذا المتصفح على هذا الجهاز. صدّر نسخة احتياطية بانتظام (تشمل الصور) واحفظ الملف في مكان آمن.')),
      h('div',{class:'row wrap'},h('button',{class:'btn',onClick:exportAll},L('Export backup','تصدير نسخة')),h('button',{class:'btn',onClick:importAll},L('Restore from file','استعادة من ملف')))]))}
function exportAll(){const b=new Blob([JSON.stringify({app:'aql-inspection',v:1,at:Date.now(),settings:S.settings,lib:S.lib,plans:S.plans,ins:S.ins,audit:S.audit,members:S.members,lists:S.lists,custs:S.custs||[]})],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='aql-backup-'+new Date().toISOString().slice(0,10)+'.json';a.click();audit('backup_exported','all')}
function importAll(){const i=document.createElement('input');i.type='file';i.accept='application/json,.json';i.onchange=async()=>{try{const d=JSON.parse(await i.files[0].text());if(d.app!=='aql-inspection')throw new Error('bad file');
  if(!confirm(L('This REPLACES all current data with the backup. Continue?','سيتم استبدال كل البيانات الحالية بالنسخة. متابعة؟')))return;
  for(const s of['library','plans','inspections','kv'])await DB.clear(s);for(const x of d.lib)await DB.put('library',x);for(const x of d.plans)await DB.put('plans',x);for(const x of d.ins)await DB.put('inspections',x);await DB.put('kv',d.settings);for(const x of(d.custs||[]))await DB.put('kv',x);await DB.put('kv',{id:'audit',items:d.audit||[]});await DB.put('kv',{id:'seeded',v:3});if(d.members)await DB.put('kv',{id:'members',items:d.members});if(d.lists)await DB.put('kv',d.lists);
  await loadAll();await audit('backup_restored','all');alert(L('Restored.','تمت الاستعادة.'));render()}catch(e){alert(L('Invalid backup file.','ملف نسخة غير صالح.'))}};i.click()}
/* ---------- report (matches the factory's PDF layout) ---------- */
const MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const fmtDate=s=>{const d=new Date(s);return isNaN(d)?String(s||'').slice(0,10):`${String(d.getDate()).padStart(2,'0')}-${MON[d.getMonth()]}-${d.getFullYear()}`};
const defNm=d=>{const l=libOf(d.defectId);const en=l?l.nameEn:d.nameEn,ar=l?l.nameAr:d.nameAr;return(S.lang==='ar'?(ar||en):en)||d.defectId||''};
const sevColor={critical:'#e00000',major:'#f5a800',minor:'#bf9000'};
const AVA='<svg viewBox="0 0 80 80" xmlns="http://www.w3.org/2000/svg"><rect width="80" height="80" fill="#fff"/><path d="M8 80c2-18 14-26 32-26s30 8 32 26z" fill="#1d4e89"/><path d="M34 54l6 10 6-10z" fill="#fff"/><path d="M40 62l-3 18h6z" fill="#c0392b"/><circle cx="40" cy="34" r="14" fill="#f1c27d"/><path d="M26 30c2-12 26-14 28 0-8-6-20-6-28 0z" fill="#3b2a1a"/><circle cx="52" cy="40" r="9" fill="#cfe8ff" fill-opacity=".6" stroke="#333" stroke-width="3"/><path d="M58 47l10 10" stroke="#333" stroke-width="4" stroke-linecap="round"/></svg>';
const MEASP={jacket:['Waist','Back','Sleeve'],trousers:['Waist','Inseam']},MEASB={jacket:4,trousers:5},MG=[4,4,4,3];
const measKinds=t=>t==='suit'||t==='both'?['trousers','jacket']:(t==='jacket'||t==='vest')?['jacket']:['trousers'];
const measPts=k=>((setOf({inspectorName:S.me&&S.me.name}).measPoints||{})[k]||MEASP[k]).filter(Boolean);
const newBlock=k=>({heads:['','','',''],rows:measPts(k).map(n=>({name:n,tp:'',tm:'',c:Array(15).fill('')}))});
function ensureMeas(o){o.meas=o.meas||{};measKinds(o.garmentType).forEach(k=>{if(!o.meas[k]||!o.meas[k].length)o.meas[k]=Array.from({length:MEASB[k]},()=>newBlock(k))})}
const hbwBox=rows=>h('table',{class:'hbwt'},rows.map(([a,b])=>h('tr',{},h('td',{class:'l'},a),h('td',{class:'v'+((typeof b==='string'||typeof b==='number')&&String(b).length>11?' sm':'')},b==null?'':b))));
const autoSizes=i=>{const z=new Set((i.rows||[]).map(r=>String(r.size||'').trim()).filter(Boolean));return z.size?String(z.size):''};
function measHdr(i,ed,dt){const sam=ed?h('input',{value:i.measSamples||'',onInput:e=>{i.measSamples=e.target.value;dt()}}):i.measSamples,siz=ed?h('input',{value:i.measSizes||autoSizes(i),onInput:e=>{i.measSizes=e.target.value;dt()}}):(i.measSizes||autoSizes(i));
  return h('div',{class:'mhr'},hbwBox([[L('Customer','العميل'),i.customer],[L('Po Customer','PO العميل'),i.poCustomer],[L('Model','الموديل'),i.model]]),
    hbwBox([[L('Item','الصنف'),gName(i.garmentType).toUpperCase()],[L('Style','الستايل'),i.style],[L('Sales order','أمر البيع'),i.salesOrder||i.orderNo]]),
    hbwBox([[L('No.Of Samples Measured','عدد العينات المقاسة'),sam],[L('Number Of Size','عدد المقاسات'),siz],[L('Color','اللون'),i.color]]),
    hbwBox([[L('Date','التاريخ'),fmtDate(i.date)],[L('Order No','رقم الطلبية'),i.orderNo],[L('Inspector','المفتش'),i.inspectorName]]))}
function measOutOfTolerance(b,r,k){const P=v=>parseFloat(String(v??'').replace(',','.')),plus=Math.abs(P(r.tp)),minus=Math.abs(P(r.tm));if(!Number.isFinite(plus)||!Number.isFinite(minus))return false;
  const raw=String(r.c[k]??'').trim().replace(/\s+/g,'');if(!raw)return false;
  /* deviation entry: "1+", "0.5-", "+1", "-0.5" (sign before or after the number) */
  const dm=raw.match(/^([+-]?)(\d+(?:[.,]\d+)?)([+-]?)$/);
  if(dm&&(dm[1]||dm[3])){const sign=(dm[1]||dm[3])==='-'?-1:1,dev=sign*parseFloat(dm[2].replace(',','.'));return dev>plus||dev<-minus}
  const gi=MG.findIndex((n,g)=>k>=MG.slice(0,g).reduce((a,x)=>a+x,0)&&k<MG.slice(0,g+1).reduce((a,x)=>a+x,0)),base=P(b.heads[gi]),actual=P(raw);
  if(!Number.isFinite(actual))return false;
  /* plain number: an absolute reading when it is near the size value, otherwise an unsigned deviation (treated as plus) */
  if(Number.isFinite(base)&&Math.abs(actual-base)<=Math.abs(actual))return actual>base+plus||actual<base-minus;
  return actual>plus}
function measBlock(b,ed,dt){const cell=(arr,k)=>ed?h('input',{value:arr[k]??'',inputmode:'decimal',onInput:e=>{arr[k]=e.target.value;dt()}}):(arr[k]||'');
  return h('table',{class:'mt'},h('colgroup',{},Array.from({length:18},()=>h('col',{style:'width:5.555%'}))),
    h('tr',{},h('th',{class:'diag'}),h('th',{},'Tol +'),h('th',{},'Tol -'),MG.map((n,g)=>h('th',{colspan:n},cell(b.heads,g)))),
    b.rows.map(r=>h('tr',{},h('td',{class:'pn'},ed?h('input',{value:r.name,onInput:e=>{r.name=e.target.value;dt()}}):r.name),h('td',{},cell(r,'tp')),h('td',{},cell(r,'tm')),Array.from({length:15},(_,k)=>h('td',{class:measOutOfTolerance(b,r,k)?'meas-out':''},cell(r.c,k))))))}
function measPages(i){const out=[],logo=h('div',{class:'rlh'},h('img',{class:'rlogo',src:S.settings.logo||DEF_LOGO}),ownLogo()?null:h('div',{class:'rlogotxt'},String(S.settings.factoryName||'').toUpperCase().split(/\s+/).filter(Boolean).map(w=>h('div',{},w))));
  /* في الطباعة: تظهر نقطة القياس بس لو فيها قراءة واحدة على الأقل (الصفر قراءة)، والجدول أو الصفحة الفاضية بالكامل ماتطلعش */
  const filled=r=>(r.c||[]).some(v=>v!=null&&String(v).trim()!=='');
  measKinds(i.garmentType).forEach(k=>{const blocks=((i.meas&&i.meas[k])||[]).map(b=>Object.assign({},b,{rows:(b.rows||[]).filter(filled)})).filter(b=>b.rows.length),per=k==='trousers'?5:4;
    for(let st=0;st<blocks.length;st+=per)out.push(h('div',{class:'rpage'},h('div',{class:'rlh'},h('img',{class:'rlogo',src:S.settings.logo||DEF_LOGO}),ownLogo()?null:h('div',{class:'rlogotxt'},String(S.settings.factoryName||'').toUpperCase().split(/\s+/).filter(Boolean).map(w=>h('div',{},w)))),
      h('div',{class:'rtitle'},L('MEASUREMENT REPORT','تقرير المقاسات')),measHdr(i,false),blocks.slice(st,st+per).map(b=>measBlock(b,false))))});return out}
function usageMap(){const m={};S.ins.forEach(i=>(i.defs||[]).forEach(d=>{if(d.defectId)m[d.defectId]=(m[d.defectId]||0)+1}));return m}
const rnd=i=>{const r=parseInt(i.round,10);return r>0?r:1+sameOrder(i).filter(x=>(x.createdAt||0)<(i.createdAt||Infinity)).length};
const rndMatch=(n,f)=>n===Number(f);
const RND_OPTS=()=>{const en=['1st','2nd','3rd','4th','5th','6th','7th','8th','9th','10th'],ar=['الأول','الثاني','الثالث','الرابع','الخامس','السادس','السابع','الثامن','التاسع','العاشر'];return en.map((e,k)=>[String(k+1),L(e+' Inspection','الفحص '+ar[k])])};
const TYPE_OPTS=()=>[['final',L('Final Inspection','فحص نهائي')],['prefinal',L('Pre-Final Inspection','فحص ما قبل النهائي')],['line',L('Line Inspection','فحص خط')],['sample',L('Sample Inspection','فحص عينات')]];
const optTxt=(opts,v)=>{const o=opts.find(x=>x[0]===String(v||''));return o?o[1]:''};
const sameOrder=o=>{const k1=norm(o.orderNo),k2=norm(o.poCustomer);return S.ins.filter(x=>x.id!==o.id&&(x.inspectionKind||'aql')===(o.inspectionKind||'aql')&&((k1&&norm(x.orderNo)===k1)||(k2&&norm(x.poCustomer)===k2)))};
/* ===== نسخ من تقرير فحص سابق (v30): عميل > فاينل/بري فاينل > التقارير — ينسخ كل شيء ما عدا العيوب وصورها ===== */
const COPY_KEYS=['orderNo','customer','poCustomer','model','style','salesOrder','color','orderQty','actualQty','inspType','measSamples','measSizes'];
const hasMeas=i=>!!i.measOn||Object.keys(i.meas||{}).length>0;
function copyFrom(src){
  COPY_KEYS.forEach(k=>{const v=src[k];D[k]=v&&typeof v==='object'?structuredClone(v):(v??'')});
  D.garmentType=src.garmentType==='both'?'suit':src.garmentType;
  D.rows=structuredClone(src.rows||[]);
  D.itemPhotos=structuredClone(src.itemPhotos||[]);
  D.measOn=!!src.measOn;D.meas=structuredClone(src.meas||{});
  D.round=String(Math.min(10,rnd(src)+1));
  D.fillSrc=null;D.prevId=src.id;dirty=true;okMsg='';render()}
function prevPickSheet(){
  const pool=S.ins.filter(x=>x.id!==D.id&&(isMgr()||mine(x))).sort((a,b)=>(b.createdAt||0)-(a.createdAt||0));
  const cname=i=>String(i.customer||'').trim()||L('No customer','بدون عميل'),ckey=i=>norm(cname(i))||cname(i);
  const ST={c:D.customer&&pool.some(i=>ckey(i)===(norm(D.customer)||D.customer))?(norm(D.customer)||D.customer):null,t:null,q:''};
  const ov=h('div',{class:'msov'}),list=h('div',{class:'mslist'}),title=h('b',{style:'flex:1;font-size:16px'}),close=()=>ov.remove();
  const back=h('button',{type:'button',class:'btn s',onClick:()=>{if(ST.t)ST.t=null;else ST.c=null;draw()}},'←');
  const pick=src=>{close();
    if(D.orderNo&&!confirm(L('Replace the data typed so far with the copy? Defects and defect photos are NOT copied.','استبدال البيانات المكتوبة بالنسخة؟ العيوب وصور العيوب لا تُنسخ.')))return;
    copyFrom(src)};
  const folder=(icon,t,sub,fn)=>h('button',{type:'button',class:'msrow',onClick:fn},h('b',{},icon+' '+t),h('div',{class:'hint'},sub));
  const row=i=>h('button',{type:'button',class:'msrow',onClick:()=>pick(i)},h('b',{},(i.orderNo||i.id)+' · '+gName(i.garmentType==='both'?'suit':i.garmentType)),
    h('div',{class:'hint'},[rnd(i)>1?L('Inspection ','الفحص ')+rnd(i):L('1st inspection','الفحص الأول'),String(i.date||'').slice(0,10),stL(i.status),(i.itemPhotos||[]).length?'📷 '+i.itemPhotos.length:'',hasMeas(i)?'📏':''].filter(Boolean).join(' · ')));
  const none=h('p',{class:'hint',style:'padding:10px'},L('No previous inspections found.','لا توجد فحوصات سابقة.'));
  const draw=()=>{const nq=norm(ST.q);let kids;
    back.style.display=ST.c&&!nq?'':'none';
    if(nq){title.textContent=L('Search results','نتائج البحث');const r=pool.filter(i=>norm([i.orderNo,i.poCustomer,i.customer,i.model,i.style,i.color,i.id].join(' ')).includes(nq));kids=r.length?r.slice(0,60).map(row):[none]}
    else if(!ST.c){title.textContent=L('Choose the customer','اختر العميل');const g=new Map();pool.forEach(i=>{const k=ckey(i);if(!g.has(k))g.set(k,{n:cname(i),r:[]});g.get(k).r.push(i)});
      kids=[...g.entries()].sort((a,b)=>a[1].n.localeCompare(b[1].n)).map(([k,v])=>folder('📁',v.n,v.r.length+' '+L('reports','تقرير'),()=>{ST.c=k;ST.t=null;draw()}));if(!kids.length)kids=[none]}
    else{const rr=pool.filter(i=>ckey(i)===ST.c);
      if(!ST.t){title.textContent='📁 '+cname(rr[0]);kids=['prefinal','final','none'].map(k=>[k,rr.filter(i=>archTypeKey(i)===k)]).filter(([k,a])=>a.length).map(([k,a])=>folder(k==='sample'?'🧪':k==='line'?'🧵':k==='final'?'✅':k==='prefinal'?'🧵':'❔',archTypeName(k),a.length+' '+L('reports','تقرير'),()=>{ST.t=k;draw()}))}
      else{title.textContent='📁 '+cname(rr[0])+' › '+archTypeName(ST.t);kids=rr.filter(i=>archTypeKey(i)===ST.t).map(row)}}
    list.replaceChildren(...kids)};
  const search=h('input',{placeholder:L('Search PO, model, style…','ابحث بالـPO أو الموديل أو الستايل…'),onInput:e=>{ST.q=e.target.value;draw()}});
  ov.append(h('div',{class:'mssheet'},h('div',{class:'row'},back,title,h('button',{type:'button',class:'btn s',onClick:close},'✕')),
    h('p',{class:'hint',style:'margin:2px 0'},L('Copies the data, product photos and measurements. Defects and defect photos are not copied.','ينسخ البيانات وصور المنتج وجدول المقاسات. العيوب وصور العيوب لا تُنسخ.')),search,list));
  ov.addEventListener('click',e=>{if(e.target===ov)close()});document.body.append(ov);draw()}
/* ---------- WhatsApp-style crop & rotate screen (added 18 Nov 2026) ----------
   Drag the corners/edges, move the frame, rotate 90°, pick an aspect ratio, reset. Nothing changes until ✓ is pressed. */
function photoCropper(srcCv,onDone,opts){opts=opts||{};const BOX=opts.box||null;
  const ov=h('div',{class:'cropov'}),box=h('div',{class:'cropbox'}),cv=h('canvas'),bar=h('div',{class:'cropbar'}),sheet=h('div',{class:'cropsheet',style:'display:none'});
  const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));let rc=srcCv,R={x:0,y:0,w:1,h:1},ratio=BOX,ratioName=BOX?'box':'free',drag=null,cw=0,ch=0,dpr=1,D={x:0,y:0,w:1,h:1},changed=false;
  const kOf=()=>ratio?ratio*rc.height/rc.width:null; /* ratio expressed in normalised units */
  const fitBox=()=>{const k=kOf();if(!k)return;let w=1,hh=1;if(w/hh>k)w=hh*k;else hh=w/k;R={x:(1-w)/2,y:(1-hh)/2,w,h:hh};changed=true};
  const layout=()=>{cw=box.clientWidth;ch=box.clientHeight;dpr=window.devicePixelRatio||1;cv.width=Math.round(cw*dpr);cv.height=Math.round(ch*dpr);const pad=24,s=Math.min((cw-2*pad)/rc.width,(ch-2*pad)/rc.height);D={w:rc.width*s,h:rc.height*s,x:0,y:0};D.x=(cw-D.w)/2;D.y=(ch-D.h)/2;draw()};
  const px=()=>({x:D.x+R.x*D.w,y:D.y+R.y*D.h,w:R.w*D.w,h:R.h*D.h});
  const draw=()=>{const c=cv.getContext('2d');c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,cw,ch);c.drawImage(rc,D.x,D.y,D.w,D.h);const r=px();
    c.fillStyle='rgba(0,0,0,.62)';c.fillRect(D.x,D.y,D.w,r.y-D.y);c.fillRect(D.x,r.y+r.h,D.w,D.y+D.h-r.y-r.h);c.fillRect(D.x,r.y,r.x-D.x,r.h);c.fillRect(r.x+r.w,r.y,D.x+D.w-r.x-r.w,r.h);
    c.strokeStyle='rgba(255,255,255,.45)';c.lineWidth=1;c.beginPath();for(let k=1;k<3;k++){c.moveTo(r.x+r.w*k/3,r.y);c.lineTo(r.x+r.w*k/3,r.y+r.h);c.moveTo(r.x,r.y+r.h*k/3);c.lineTo(r.x+r.w,r.y+r.h*k/3)}c.stroke();
    c.strokeStyle='#fff';c.lineWidth=1.5;c.strokeRect(r.x,r.y,r.w,r.h);c.lineWidth=4;c.lineCap='square';const L=Math.min(24,r.w/3,r.h/3);c.beginPath();
    [[r.x,r.y,1,1],[r.x+r.w,r.y,-1,1],[r.x,r.y+r.h,1,-1],[r.x+r.w,r.y+r.h,-1,-1]].forEach(([x,y,a,b])=>{c.moveTo(x+a*L,y);c.lineTo(x,y);c.lineTo(x,y+b*L)});
    [[r.x+r.w/2,r.y,1,0],[r.x+r.w/2,r.y+r.h,1,0],[r.x,r.y+r.h/2,0,1],[r.x+r.w,r.y+r.h/2,0,1]].forEach(([x,y,a,b])=>{c.moveTo(x-a*L/2,y-b*L/2);c.lineTo(x+a*L/2,y+b*L/2)});c.stroke()};
  const hit=(x,y)=>{const r=px(),T=clamp(Math.min(r.w,r.h)/3,14,30),nl=Math.abs(x-r.x)<T,nr=Math.abs(x-r.x-r.w)<T,nt=Math.abs(y-r.y)<T,nb=Math.abs(y-r.y-r.h)<T,ix=x>r.x-T&&x<r.x+r.w+T,iy=y>r.y-T&&y<r.y+r.h+T;
    if(nl&&nt)return'tl';if(nr&&nt)return'tr';if(nl&&nb)return'bl';if(nr&&nb)return'br';if(nt&&ix)return't';if(nb&&ix)return'b';if(nl&&iy)return'l';if(nr&&iy)return'r';
    return x>r.x&&x<r.x+r.w&&y>r.y&&y<r.y+r.h?'move':null};
  const apply=(type,dx,dy)=>{const o=drag.R0,minW=44/D.w,minH=44/D.h,k=kOf();
    if(type==='move'){R={x:clamp(o.x+dx,0,1-o.w),y:clamp(o.y+dy,0,1-o.h),w:o.w,h:o.h};return}
    let l=o.x,r=o.x+o.w,t=o.y,b=o.y+o.h;
    if(type.includes('l'))l=clamp(o.x+dx,0,r-minW);if(type.includes('r'))r=clamp(o.x+o.w+dx,l+minW,1);if(type.includes('t'))t=clamp(o.y+dy,0,b-minH);if(type.includes('b'))b=clamp(o.y+o.h+dy,t+minH,1);
    let w=r-l,hh=b-t;if(!k){R={x:l,y:t,w,h:hh};return}
    const hx=/[lr]/.test(type),hy=/[tb]/.test(type);if(hx&&hy){if(w/hh>k)w=hh*k;else hh=w/k}else if(hx)hh=w/k;else w=hh*k;
    const aw=type.includes('l')?o.x+o.w:type.includes('r')?1-o.x:2*Math.min(o.x+o.w/2,1-o.x-o.w/2),ah=type.includes('t')?o.y+o.h:type.includes('b')?1-o.y:2*Math.min(o.y+o.h/2,1-o.y-o.h/2),sc=Math.min(1,aw/w,ah/hh);w*=sc;hh*=sc;
    R={x:type.includes('l')?o.x+o.w-w:type.includes('r')?o.x:o.x+(o.w-w)/2,y:type.includes('t')?o.y+o.h-hh:type.includes('b')?o.y:o.y+(o.h-hh)/2,w,h:hh}};
  const pos=e=>{const q=cv.getBoundingClientRect();return{x:e.clientX-q.left,y:e.clientY-q.top}};
  cv.addEventListener('pointerdown',e=>{const q=pos(e),type=hit(q.x,q.y);if(!type)return;e.preventDefault();cv.setPointerCapture(e.pointerId);drag={type,sx:q.x,sy:q.y,R0:{...R}}});
  cv.addEventListener('pointermove',e=>{if(!drag)return;const q=pos(e);apply(drag.type,(q.x-drag.sx)/D.w,(q.y-drag.sy)/D.h);changed=true;draw()});
  const end=()=>{drag=null};cv.addEventListener('pointerup',end);cv.addEventListener('pointercancel',end);
  const setRatio=(name,val)=>{ratioName=name;ratio=name==='free'?null:name==='orig'?rc.width/rc.height:val;sheet.style.display='none';const k=kOf();
    if(k){let w=R.w,hh=R.h;if(w/hh>k)w=hh*k;else hh=w/k;const cx=R.x+R.w/2,cy=R.y+R.h/2;R={x:clamp(cx-w/2,0,1-w),y:clamp(cy-hh/2,0,1-hh),w,h:hh};changed=true}draw();buildBar()};
  const rotate=()=>{const c=document.createElement('canvas');c.width=rc.height;c.height=rc.width;const q=c.getContext('2d');q.translate(0,c.height);q.rotate(-Math.PI/2);q.drawImage(rc,0,0);rc=c;
    R={x:R.y,y:1-R.x-R.w,w:R.h,h:R.w};if(ratioName==='box'){ratio=BOX;fitBox()}else if(ratio)ratio=ratioName==='orig'?rc.width/rc.height:1/ratio;changed=true;layout()};
  const reset=()=>{rc=srcCv;R={x:0,y:0,w:1,h:1};ratio=BOX;ratioName=BOX?'box':'free';changed=false;if(BOX)fitBox();sheet.style.display='none';layout();buildBar()};
  const close=()=>{window.removeEventListener('resize',layout);ov.remove()};
  const done=()=>{if(!changed){close();onDone(null);return}const w=Math.max(1,Math.round(R.w*rc.width)),hh=Math.max(1,Math.round(R.h*rc.height)),out=document.createElement('canvas');out.width=w;out.height=hh;
    out.getContext('2d').drawImage(rc,Math.round(R.x*rc.width),Math.round(R.y*rc.height),w,hh,0,0,w,hh);close();onDone(out)};
  const RATIOS=[...(BOX?[['box',BOX]]:[]),['free',L('Freeform','حر')],['orig',L('Original','الأصلية')],['1:1',1],['4:3',4/3],['3:4',3/4],['3:2',3/2],['2:3',2/3],['16:9',16/9],['9:16',9/16]];
  const btn=(label,fn,cls)=>h('button',{type:'button',class:'cropbtn '+(cls||''),onClick:fn},label);
  const buildBar=()=>{bar.replaceChildren(btn('✕',()=>{close();onDone(null)}),btn('⟲',rotate),...(ratioName==='box'?[h('span',{class:'cropnote'},L('Report box 4:3','مربع التقرير 4:3'))]:[]),btn('▭',()=>{sheet.style.display=sheet.style.display==='none'?'flex':'none'}),btn(L('Reset','إعادة ضبط'),reset,'txt'),btn('✓',done,'ok'))};
  RATIOS.forEach(([n,v])=>sheet.append(h('button',{type:'button',class:'cropchip'+(ratioName===n?' on':''),onClick:()=>{setRatio(n,v);RATIOS.forEach((_,i)=>sheet.children[i].classList.toggle('on',RATIOS[i][0]===ratioName))}},n==='free'||n==='orig'?v:n==='box'?L('Report box 4:3','مربع التقرير 4:3'):n)));
  box.append(cv,sheet);ov.append(box,bar);buildBar();document.body.append(ov);window.addEventListener('resize',layout);if(BOX)fitBox();layout()}
function annotatePhoto(obj,onDone){const src=obj.p0||obj.p,im=new Image();
  im.onload=()=>{const W=im.naturalWidth,Hh=im.naturalHeight,lw=Math.max(4,Math.round(W/140));let shapes=structuredClone(obj.ann||[]),tool='c',drag=null;
    const cv=h('canvas',{width:W,height:Hh}),cx=cv.getContext('2d');
    const arrow=(s)=>{const x1=s.x1*W,y1=s.y1*Hh,x2=s.x2*W,y2=s.y2*Hh,a=Math.atan2(y2-y1,x2-x1),hl=lw*5;cx.beginPath();cx.moveTo(x1,y1);cx.lineTo(x2,y2);cx.stroke();cx.beginPath();cx.moveTo(x2,y2);cx.lineTo(x2-hl*Math.cos(a-.45),y2-hl*Math.sin(a-.45));cx.lineTo(x2-hl*Math.cos(a+.45),y2-hl*Math.sin(a+.45));cx.closePath();cx.fill()};
    const draw=extra=>{cx.clearRect(0,0,W,Hh);cx.drawImage(im,0,0,W,Hh);cx.strokeStyle='#e00000';cx.fillStyle='#e00000';cx.lineWidth=lw;cx.lineCap='round';cx.lineJoin='round';
      [...shapes,...(extra?[extra]:[])].forEach(s=>{if(s.t==='crop'){cx.save();cx.strokeStyle='#2563eb';cx.setLineDash([12,8]);cx.strokeRect(Math.min(s.x1,s.x2)*W,Math.min(s.y1,s.y2)*Hh,Math.abs(s.x2-s.x1)*W,Math.abs(s.y2-s.y1)*Hh);cx.restore()}else if(s.t==='c'){cx.beginPath();cx.ellipse((s.x1+s.x2)/2*W,(s.y1+s.y2)/2*Hh,Math.max(2,Math.abs(s.x2-s.x1)/2*W),Math.max(2,Math.abs(s.y2-s.y1)/2*Hh),0,0,Math.PI*2);cx.stroke()}else arrow(s)})};
    const pos=e=>{const r=cv.getBoundingClientRect();return{x:Math.min(1,Math.max(0,(e.clientX-r.left)/r.width)),y:Math.min(1,Math.max(0,(e.clientY-r.top)/r.height))}};
    cv.addEventListener('pointerdown',e=>{e.preventDefault();cv.setPointerCapture(e.pointerId);const q=pos(e);drag={t:tool,x1:q.x,y1:q.y,x2:q.x,y2:q.y}});
    cv.addEventListener('pointermove',e=>{if(!drag)return;const q=pos(e);drag.x2=q.x;drag.y2=q.y;draw(drag)});
    cv.addEventListener('pointerup',e=>{if(!drag)return;const q=pos(e);drag.x2=q.x;drag.y2=q.y;const dpx=Math.hypot((drag.x2-drag.x1)*W,(drag.y2-drag.y1)*Hh);
      if(drag.t==='crop'){const x=Math.min(drag.x1,drag.x2)*W,y=Math.min(drag.y1,drag.y2)*Hh,w=Math.abs(drag.x2-drag.x1)*W,hh=Math.abs(drag.y2-drag.y1)*Hh;if(w>20&&hh>20){const cut=document.createElement('canvas');cut.width=Math.round(w);cut.height=Math.round(hh);cut.getContext('2d').drawImage(cv,x,y,w,hh,0,0,cut.width,cut.height);obj.p=cut.toDataURL('image/jpeg',.9);delete obj.p0;delete obj.ann;ov.remove();annotatePhoto(obj,onDone);return}}else if(dpx<W*.02){if(drag.t==='c'){const rx=.07,ry=.07*W/Hh;shapes.push({t:'c',x1:drag.x1-rx,x2:drag.x1+rx,y1:drag.y1-ry,y2:drag.y1+ry})}}else shapes.push(drag);drag=null;draw()});
    const tb=(l,fn,on)=>h('button',{type:'button',class:'btn'+(on?' on':''),onClick:fn},l);const ov=h('div',{class:'annov'});
    const bar=h('div',{class:'annt'});
    const rotate=async dir=>{const base=document.createElement('canvas');base.width=W;base.height=Hh;base.getContext('2d').drawImage(im,0,0);const m0=jpegGetMeta(src),meta=m0&&m0.W===W&&m0.H===Hh?m0:null;if(meta)await unstampCanvas(base,meta);
      const t=document.createElement('canvas');t.width=Hh;t.height=W;const q=t.getContext('2d');q.translate(t.width/2,t.height/2);q.rotate(dir*Math.PI/2);q.drawImage(base,-W/2,-Hh/2);obj.p=meta?stampedUrl(t,meta.lines,meta.pos):t.toDataURL('image/jpeg',.9);delete obj.p0;delete obj.ann;ov.remove();annotatePhoto(obj,onDone)};
    const render2=()=>{bar.replaceChildren(tb('⭕ '+L('Circle','دائرة'),()=>{tool='c';render2()},tool==='c'),tb('↗ '+L('Arrow','سهم'),()=>{tool='a';render2()},tool==='a'),tb('✂ '+L('Crop & rotate','قص وتدوير'),async()=>{draw();const base=document.createElement('canvas');base.width=W;base.height=Hh;base.getContext('2d').drawImage(cv,0,0);const m0=jpegGetMeta(src),meta=m0&&m0.W===W&&m0.H===Hh?m0:null;if(meta)await unstampCanvas(base,meta);
      photoCropper(base,out=>{if(!out)return;obj.p=meta?stampedUrl(out,meta.lines,meta.pos):out.toDataURL('image/jpeg',.9);delete obj.p0;delete obj.ann;ov.remove();annotatePhoto(obj,onDone)},{box:PHOTO_BOX})}),tb('↶ '+L('Rotate left','تدوير يسار'),()=>rotate(-1)),tb('↷ '+L('Rotate right','تدوير يمين'),()=>rotate(1)),tb('↩ '+L('Undo','تراجع'),()=>{shapes.pop();draw()}),tb('🗑 '+L('Clear','مسح'),()=>{shapes=[];draw()}),
      tb(L('Cancel','إلغاء'),()=>ov.remove()),h('button',{type:'button',class:'btn p',onClick:()=>{draw();if(shapes.length){obj.p0=obj.p0||obj.p;obj.p=cv.toDataURL('image/jpeg',.88);obj.ann=shapes}else{if(obj.p0){obj.p=obj.p0;delete obj.p0}delete obj.ann}ov.remove();onDone&&onDone()}},'✔ '+L('Done','تم')))};
    render2();ov.append(h('div',{class:'annc'},cv),bar);document.body.append(ov);draw()};
  im.onerror=()=>alert(L('Could not open the photo.','تعذر فتح الصورة.'));im.src=src}
/* ---------- voice / keypad entry for the measurement tables ---------- */
const SPEECH_NORM=w=>String(w||'').toLowerCase().replace(/[\u064B-\u065F\u0670\u0640]/g,'').replace(/[أإآٱ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[٫]/g,'.').replace(/(\d)[,،](\d)/g,'$1.$2');
const SP_UNITS={واحد:1,واحده:1,اتنين:2,اثنين:2,اثنان:2,تنين:2,تلاته:3,ثلاثه:3,تلات:3,ثلاث:3,اربعه:4,اربع:4,خمسه:5,خمس:5,سته:6,ست:6,سبعه:7,سبع:7,تمانيه:8,ثمانيه:8,تمن:8,ثمان:8,تماني:8,تسعه:9,تسع:9,عشره:10,عشر:10,
  حداشر:11,احداشر:11,اتناشر:12,تلتاشر:13,تلاتاشر:13,اربعتاشر:14,اربعطاشر:14,خمستاشر:15,خمسطاشر:15,ستاشر:16,سطاشر:16,سبعتاشر:17,سبعطاشر:17,تمنتاشر:18,تمانتاشر:18,تمنطاشر:18,تسعتاشر:19,تسعطاشر:19,
  عشرين:20,تلاتين:30,ثلاثين:30,اربعين:40,خمسين:50,ستين:60,سبعين:70,تمانين:80,ثمانين:80,تسعين:90,
  one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,twenty:20,thirty:30,forty:40,fifty:50,sixty:60,seventy:70,eighty:80,ninety:90};
const SP_FRAC={نص:.5,نصف:.5,ربع:.25,half:.5,quarter:.25};
const SP_SIGN={زائد:'+',زايد:'+',زياده:'+',زياد:'+',بلس:'+',موجب:'+',فوق:'+',plus:'+','+':'+',ناقص:'-',نقص:'-',ناقصه:'-',مينص:'-',مينوس:'-',سالب:'-',تحت:'-',minus:'-','-':'-'};
const SP_ZERO=new Set(['صفر','مظبوط','مضبوط','ظبط','تمام','صح','مطابق','zero','ok','okay']);
const SP_DEC=new Set(['فاصله','نقطه','point']),SP_SIZEW=new Set(['مقاس','size','المقاس']);
const SP_CMD1={التالي:'SKIP',التاليه:'SKIP',بعده:'SKIP',تخطي:'SKIP',skip:'SKIP',next:'SKIP',رجوع:'BACK',ارجع:'BACK',السابق:'BACK',back:'BACK',previous:'BACK',امسح:'UNDO',مسح:'UNDO',احذف:'UNDO',undo:'UNDO',delete:'UNDO',وقف:'STOP',stop:'STOP'};
const SP_CMD2={'نقطه جديده':'ROW','نقطه تانيه':'ROW','نقطه تاليه':'ROW','صف جديد':'ROW','new point':'ROW','next point':'ROW','جدول جديد':'TABLE','قطعه جديده':'PIECE','قطعه تانيه':'PIECE','القطعه التاليه':'PIECE','قطعه تاليه':'PIECE','new piece':'PIECE','next piece':'PIECE','مقاس جديد':'SIZE','مقاس تاني':'SIZE','المقاس التالي':'SIZE','مقاس تالي':'SIZE','new size':'SIZE','next size':'SIZE','جدول جديد':'TABLE','جدول تاني':'TABLE','جدول تالي':'TABLE','الجدول التالي':'TABLE','new table':'TABLE','next table':'TABLE'};
const spKnown=w=>SP_UNITS[w]!=null||SP_FRAC[w]!=null||/^\d+(\.\d+)?$/.test(w)||SP_SIGN[w]!=null||SP_ZERO.has(w);
const spNum=w=>SP_UNITS[w]!=null?SP_UNITS[w]:SP_FRAC[w]!=null?SP_FRAC[w]:/^\d+(\.\d+)?$/.test(w)?parseFloat(w):null;
const spFmt=v=>String(Math.round(v*100)/100);
function parseSpoken(text){
  const raw=SPEECH_NORM(text).replace(/([+\-])/g,' $1 ').split(/\s+/).filter(Boolean),toks=[];
  raw.forEach(w=>{if(w.length>1&&w[0]==='و'&&spKnown(w.slice(1))){toks.push('و');toks.push(w.slice(1))}else toks.push(w)});
  const items=[];let cur=null,joined=false,dec=false,szMode=false;const flush=()=>{if(cur){items.push({t:szMode?'sz':'n',v:cur.v});szMode=false;cur=null}};
  for(let k=0;k<toks.length;k++){const w=toks[k],two=w+' '+(toks[k+1]||'');
    if(SP_CMD2[two]){flush();items.push({t:'c',c:SP_CMD2[two]});k++;joined=false;continue}
    if(SP_CMD1[w]){flush();items.push({t:'c',c:SP_CMD1[w]});joined=false;continue}
    if(SP_SIZEW.has(w)){flush();szMode=true;joined=false;continue}
    if(w==='و'||w==='and'||w==='a'){joined=true;continue}
    if(SP_SIGN[w]){flush();items.push({t:'s',s:SP_SIGN[w]});joined=false;continue}
    if(SP_ZERO.has(w)){flush();items.push({t:'z'});joined=false;continue}
    if(SP_DEC.has(w)){dec=true;continue}
    if((w==='ارباع'||w==='quarters')&&cur&&cur.v===3){cur.v=.75;joined=false;continue}
    const v=spNum(w);if(v==null)continue;const isFrac=SP_FRAC[w]!=null;
    if(dec&&cur&&!isFrac&&v<10){cur.v+=v/10;dec=false;joined=false;continue}
    if(cur&&joined){if(isFrac&&Number.isInteger(cur.v)){cur.v+=v;joined=false;continue}
      if(!isFrac&&Number.isInteger(cur.v)&&((cur.v<10&&v>=20)||(cur.v>=20&&v<10))){cur.v+=v;joined=false;continue}}
    if(cur&&!joined&&cur.w&&/\D/.test(w)&&!isFrac&&Number.isInteger(cur.v)&&cur.v>=20&&cur.v%10===0&&v>0&&v<10){cur.v+=v;continue}
    flush();cur={v,w:/\D/.test(w)};joined=false}
  flush();
  const out=[];let pre=null;
  for(let i=0;i<items.length;i++){const it=items[i];
    if(it.t==='c'){out.push({c:it.c});pre=null;continue}
    if(it.t==='sz'){out.push({c:'SETSIZE',v:spFmt(it.v)});continue}
    if(it.t==='z'){out.push({v:'0'});const nx=items[i+1];if(nx&&nx.t==='s')nx.consumed=true;continue}
    if(it.t==='s'){if(!it.consumed)pre=it.s;continue}
    const nx=items[i+1];let sg='';if(nx&&nx.t==='s'){sg=nx.s;nx.consumed=true}else if(pre){sg=pre;pre=null}
    out.push({v:spFmt(it.v)+sg})}
  return out}
/* بوصة: يحوّل الرقم العشري لأقرب 1/8 بوصة (0.25 → 1/4 ، 1.5 → 1 1/2) */
function inFrac(v){let w=Math.floor(v),e=Math.round((v-w)*8);if(e===8){w++;e=0}if(!e)return String(w);let n=e,d=8;while(n%2===0){n/=2;d/=2}return(w?w+' ':'')+n+'/'+d}
/* سنتي: 0.5 → نص، 1.5 → 1 ونص */
const cmTxt=v=>S.lang==='ar'?(v===0.5?'نص':Number.isInteger(v)?String(v):Math.floor(v)+' ونص'):String(v);
function measureMode(kind,onClose){
  /* order used on the floor: piece 1 -> every point (Waist, Back, Sleeve), piece 2 -> every point ..., then the next size */
  const blocks=D.meas[kind],GS=[0,4,8,12];if(!D.measUnit)D.measUnit=LS.get('meas-unit')||'cm';const unit=()=>D.measUnit==='inch'?'inch':'cm';
  let b=0,g=0,k=0,r=0,sgn='-',listening=false,rec=null,heard='',note='';const hist=[];
  if(!(D.measPer>=1&&D.measPer<=4))D.measPer=4;
  const per=()=>D.measPer,lim=()=>Math.min(per(),MG[g]),rows=()=>blocks[b].rows,cur=()=>rows()[r].c,idx=()=>GS[g]+k;
  outer:for(let bi=0;bi<blocks.length;bi++)for(let gi=0;gi<4;gi++)for(let ki=0;ki<Math.min(per(),MG[gi]);ki++)for(let ri=0;ri<blocks[bi].rows.length;ri++)if(!blocks[bi].rows[ri].c[GS[gi]+ki]){b=bi;g=gi;k=ki;r=ri;break outer}
  const nextTable=()=>{g=0;k=0;r=0;b=Math.min(b+1,blocks.length-1)};
  const nextSize=()=>{k=0;r=0;g++;if(g>=4){g=0;if(b>=blocks.length-1){g=3;note=L('End of the tables.','انتهت الجداول.')}else b++}};
  const nextPiece=()=>{r=0;k++;if(k>=lim())nextSize()};
  const adv=()=>{r++;if(r>=rows().length){r=0;k++;if(k>=lim()){nextSize();if(note)k=lim()-1,r=rows().length-1;return}}note=''};
  const back=()=>{r--;if(r<0){k--;if(k<0){g--;if(g<0){b--;if(b<0){b=0;g=0;k=0;r=0;return}g=3}k=lim()-1}r=rows().length-1}};
  const put=v=>{if(unit()==='inch'){const m=/^(\d+(?:\.\d+)?)([+-]?)$/.exec(String(v).trim());if(m&&num(m[1])>0)v=inFrac(num(m[1]))+m[2]}cur()[idx()]=v;dirty=true;hist.push([b,g,k,r]);adv()};
  const apply=items=>{items.forEach(it=>{if(it.c==='SETSIZE'){blocks[b].heads[g]=it.v;dirty=true}
    else if(it.v!==undefined)put(it.v);
    else if(it.c==='SKIP'||it.c==='ROW')adv();else if(it.c==='BACK')back();
    else if(it.c==='UNDO'){const x=hist.pop();if(x){[b,g,k,r]=x}else back();cur()[idx()]='';dirty=true}
    else if(it.c==='PIECE')nextPiece();else if(it.c==='SIZE')nextSize();else if(it.c==='TABLE')nextTable();
    else if(it.c==='STOP')stopL()});draw()};
  const title=h('div',{style:'font-weight:700;font-size:14px'}),prev=h('div',{class:'mprev'}),nextEl=h('div',{style:'font-size:26px;font-weight:700;color:#22d3ee'}),hearEl=h('div',{class:'mheard'}),noteEl=h('div',{class:'hint',style:'color:#9fb3c6'}),micB=h('button',{type:'button',class:'btn p',style:'min-height:52px;font-size:17px'}),stat=h('div',{class:'hint',style:'color:#9fb3c6'});
  const sizeIn=h('input',{placeholder:L('Size (e.g. 24)','المقاس (مثلاً 24)'),style:'flex:1;color:#000;font-weight:700',onInput:e=>{blocks[b].heads[g]=e.target.value;dirty=true}}),perB=h('div',{class:'row',style:'gap:6px;flex:0 0 auto'});
  const lang=h('select',{style:'width:auto;min-height:44px'},h('option',{value:'ar-EG'},'العربية (مصر)'),h('option',{value:'en-US'},'English'));
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;let nativeMic=false;
  function draw(){const hd=blocks[b].heads[g]||'';title.textContent=`${gName(kind)} · ${L('Table','جدول')} ${b+1}/${blocks.length} · ${L('Size','المقاس')} ${g+1}/4${hd?' ('+hd+')':''} · ${L('Piece','القطعة')} ${k+1}/${lim()}`;
    if(document.activeElement!==sizeIn)sizeIn.value=hd;
    nextEl.textContent='▶ '+rows()[r].name;
    prev.style.gridTemplateColumns=`72px repeat(${MG[g]},1fr)`;
    prev.replaceChildren(h('div',{style:'font-size:11px;color:#9fb3c6'}),...Array.from({length:MG[g]},(_,q)=>h('div',{style:'font-size:11px;text-align:center;color:'+(q<lim()?'#fff':'#5b6b7d')},L('Piece','قطعة')+' '+(q+1))),
      ...rows().flatMap((row,ri)=>[h('div',{style:'font-size:12px;font-weight:700;align-self:center;overflow:hidden;text-overflow:ellipsis'},row.name),...Array.from({length:MG[g]},(_,q)=>h('button',{type:'button',class:'mc'+(ri===r&&q===k?' cur':''),style:q<lim()?'':'opacity:.35',onClick:()=>{if(q<lim()){k=q;r=ri;draw()}}},row.c[GS[g]+q]||'·'))]));
    perB.replaceChildren(h('span',{style:'font-size:12px;color:#9fb3c6;align-self:center'},L('Pieces per size','عدد القطع للمقاس')),...[1,2,3,4].map(n=>h('button',{type:'button',class:'btn s'+(per()===n?' on':''),style:'min-height:40px;min-width:40px',onClick:()=>{D.measPer=n;dirty=true;if(k>=lim()){k=0;r=0}draw()}},String(n))));
    hearEl.textContent=heard||(listening?L('Listening… say the value, e.g. “نص ناقص”','جاري الاستماع… قل القياس مثل «نص ناقص»'):L('Tap a value below, or start the microphone.','اضغط قيمة بالأسفل أو شغّل الميكروفون.'));noteEl.textContent=note;
    micB.textContent=listening?'⏹ '+L('Stop microphone','إيقاف الميكروفون'):'🎤 '+L('Start microphone','تشغيل الميكروفون');micB.className='btn '+(listening?'d':'p')}
  function stopL(){listening=false;if(nativeMic&&window.AQLNativeSpeech){nativeMic=false;window.AQLNativeSpeech.stop().catch(()=>{});}try{rec&&rec.stop()}catch(e){}rec=null;stat.textContent='';draw()}
  async function startL(){
    if(window.AQLNativeSpeech&&window.AQLNativeSpeech.isNative()){
      if(listening)return;listening=true;nativeMic=true;stat.textContent=L('Requesting native microphone permission…','جارٍ طلب إذن الميكروفون من التطبيق…');draw();
      try{await window.AQLNativeSpeech.start({language:lang.value||'ar-EG',onResult:t=>{if(!listening)return;const items=parseSpoken(t);heard=t+(items.length?'  →  '+items.map(x=>x.c?(x.c==='SETSIZE'?'SIZE '+x.v:x.c):x.v).join('  '):'  →  ?');apply(items)},onError:e=>{stat.textContent=L('Speech recognition error: ','خطأ في التعرف على الصوت: ')+(e&&e.message||String(e));listening=false;nativeMic=false;draw()},onEnd:()=>{if(nativeMic){listening=false;nativeMic=false;draw()}}});stat.textContent=L('Listening… tap Stop when finished.','جاري الاستماع… اضغط إيقاف عند الانتهاء.');}
      catch(e){listening=false;nativeMic=false;stat.textContent=L('Could not start microphone: ','تعذر تشغيل الميكروفون: ')+(e&&e.message||String(e));draw()}return;
    }
    if(!SR){stat.textContent=L('Voice recognition is not supported in this browser. Open this page in Google Chrome and use the keypad if needed.','التعرف على الصوت غير مدعوم في هذا المتصفح. افتح الصفحة في Google Chrome أو استخدم الأزرار.');return}
    if(!window.isSecureContext){stat.textContent=L('Microphone requires a secure HTTPS page. Open the official https:// address.','الميكروفون يحتاج إلى صفحة آمنة تبدأ بـ HTTPS. افتح رابط المنصة الرسمي.');return}
    if(listening)return;
    stat.textContent=L('Checking microphone permission…','جارٍ التحقق من إذن الميكروفون…');
    try{
      if(navigator.mediaDevices&&navigator.mediaDevices.getUserMedia){
        const stream=await navigator.mediaDevices.getUserMedia({audio:true});
        stream.getTracks().forEach(track=>track.stop());
      }
    }catch(e){
      const denied=e&&(['NotAllowedError','PermissionDeniedError','SecurityError'].includes(e.name));
      stat.textContent=denied?L('Allow microphone access in your browser/site settings, then try again.','اسمح باستخدام الميكروفون من إعدادات المتصفح/الموقع ثم حاول مرة أخرى.'):L('Could not access the microphone. Check that it is connected and not blocked by another app.','تعذر الوصول للميكروفون. تأكد أنه يعمل وأن تطبيقًا آخر لا يمنع استخدامه.');
      return;
    }
    try{
      rec=new SR();rec.lang=lang.value||'ar-EG';rec.continuous=true;rec.interimResults=true;rec.maxAlternatives=1;
      rec.onresult=e=>{let interim='';for(let i=e.resultIndex;i<e.results.length;i++){const t=e.results[i][0].transcript||'';if(e.results[i].isFinal){const items=parseSpoken(t);heard=t+(items.length?'  →  '+items.map(x=>x.c?(x.c==='SETSIZE'?'SIZE '+x.v:x.c):x.v).join('  '):'  →  ?');apply(items)}else interim+=t}if(interim)stat.textContent=L('Hearing: ','أسمع: ')+interim};
      rec.onerror=e=>{const m={'not-allowed':L('Microphone permission denied. Allow it in site settings.','تم رفض إذن الميكروفون. اسمح به من إعدادات الموقع.'),'service-not-allowed':L('Speech service is blocked. Check browser permissions and internet.','خدمة التعرف على الصوت محجوبة. راجع الأذونات والإنترنت.'),'no-speech':L('No speech detected. Speak clearly and try again.','لم أسمع كلامًا. تحدث بوضوح وحاول مرة أخرى.'),'network':L('Speech recognition needs internet access.','التعرف على الصوت يحتاج إلى اتصال بالإنترنت.'),'audio-capture':L('No microphone found.','لم يتم العثور على ميكروفون.'),'aborted':''};stat.textContent=m[e.error]??L('Microphone error: ','خطأ في الميكروفون: ')+e.error;if(['not-allowed','service-not-allowed','audio-capture','network'].includes(e.error))listening=false;draw()};
      rec.onend=()=>{if(listening){try{rec.start()}catch(e){listening=false;stat.textContent=L('Voice stopped. Tap Start microphone to try again.','توقف الصوت. اضغط تشغيل الميكروفون للمحاولة مجددًا.');draw()}}else draw()};
      listening=true;rec.start();stat.textContent=L('Microphone is on. Speak now.','الميكروفون يعمل، تحدث الآن.');draw();
    }catch(e){listening=false;stat.textContent=L('Could not start speech recognition. Try Google Chrome on HTTPS.','تعذر بدء التعرف على الصوت. جرّب Google Chrome مع رابط HTTPS.');draw()}
  }
  micB.addEventListener('click',()=>listening?stopL():startL());lang.addEventListener('change',()=>{if(listening){stopL();startL()}});
  const KP_CM=[0.5,1,1.5,2,2.5,3,3.5,4,4.5,5,6,7],KP_IN=['1/8','1/4','3/8','1/2','5/8','3/4','7/8','1','1 1/8','1 1/4','1 1/2','2'];
  const kp=h('div',{class:'mkp'}),sgnB=h('div',{class:'row',style:'gap:8px'}),unitB=h('div',{class:'row',style:'gap:8px'});
  const drawSgn=()=>sgnB.replaceChildren(h('button',{type:'button',class:'btn'+(sgn==='-'?' on':''),style:'flex:1;min-height:54px;font-size:24px',onClick:()=>{sgn='-';drawSgn()}},'−'),h('button',{type:'button',class:'btn'+(sgn==='+'?' on':''),style:'flex:1;min-height:54px;font-size:24px',onClick:()=>{sgn='+';drawSgn()}},'+'));drawSgn();
  const drawKp=()=>{unitB.replaceChildren(...[['cm',L('Centimeter','سنتي')],['inch',L('Inch','بوصة')]].map(([u,t])=>h('button',{type:'button',class:'btn'+(unit()===u?' on':''),style:'flex:1;min-height:50px;font-size:18px;font-weight:700',onClick:()=>{D.measUnit=u;LS.set('meas-unit',u);dirty=true;drawKp()}},t)));
    kp.replaceChildren(h('button',{type:'button',class:'btn p',style:'min-height:54px',onClick:()=>apply([{v:'0'}])},'0 ✓'),...(unit()==='inch'?KP_IN:KP_CM).map(v=>h('button',{type:'button',class:'btn',style:'min-height:54px;font-size:17px;font-weight:700',onClick:()=>apply([{v:(typeof v==='number'?spFmt(v):v)+sgn}])},typeof v==='number'?cmTxt(v):v)))};drawKp();
  const custom=h('input',{placeholder:L('Type e.g. 1.25- or 82.5','اكتب مثلاً 1.25- أو 82.5'),style:'flex:1;color:#000'});const addC=()=>{const t=custom.value.trim();if(!t)return;apply([{v:t}]);custom.value=''};custom.addEventListener('keydown',e=>{if(e.key==='Enter')addC()});
  const nb=(l,fn)=>h('button',{type:'button',class:'btn',style:'flex:1 1 40%;min-height:46px',onClick:fn},l);
  const ov=h('div',{class:'mvo'},h('div',{class:'row',style:'justify-content:space-between;align-items:center'},title,h('button',{type:'button',class:'btn',onClick:()=>{stopL();ov.remove();onClose&&onClose()}},'✔ '+L('Done','تم'))),
    h('div',{class:'row',style:'align-items:center;gap:8px'},sizeIn,perB),prev,nextEl,hearEl,noteEl,
    SR?h('div',{class:'row wrap',style:'align-items:center'},micB,lang):h('div',{class:'warn'},L('Voice recognition is not available here (use Chrome on Android). The keypad works everywhere.','التعرف على الصوت غير متاح هنا (استخدم Chrome على أندرويد). الأزرار تعمل في كل مكان.')),stat,
    unitB,sgnB,kp,h('div',{class:'row'},custom,h('button',{type:'button',class:'btn p',onClick:addC},'↵')),
    h('div',{class:'row wrap'},nb('◀ '+L('Back','رجوع'),()=>{back();draw()}),nb(L('Skip','تخطي')+' ▶',()=>{adv();draw()}),nb('⤵ '+L('Next piece','القطعة التالية'),()=>apply([{c:'PIECE'}])),nb('⇥ '+L('Next size','المقاس التالي'),()=>apply([{c:'SIZE'}])),nb('⇩ '+L('Next table','الجدول التالي'),()=>apply([{c:'TABLE'}])),nb('⌫ '+L('Clear cell','مسح الخانة'),()=>{cur()[idx()]='';dirty=true;draw()})),
    h('div',{class:'hint',style:'color:#9fb3c6'},L('Order: piece 1 → every point, then piece 2 → every point, then the next size. Say: “نص ناقص”, “واحد زائد”, “صفر” · commands: التالي، رجوع، امسح، قطعة جديدة، مقاس جديد، مقاس 24، جدول جديد، وقف','الترتيب: القطعة 1 كل النقاط ثم القطعة 2 ثم المقاس التالي. قل: «نص ناقص»، «واحد زائد»، «صفر» · أوامر: التالي، رجوع، امسح، قطعة جديدة، مقاس جديد، مقاس 24، جدول جديد، وقف')));
  document.body.append(ov);draw()}

const SAMPLE_TPL_DEFAULT=[{id:'trims',name:'Trims & accessories',core:true},{id:'work',name:'Workmanship',core:true},{id:'meas',name:'Measurements',core:true},{id:'fit',name:'Fit / appearance',core:true},{id:'fabric',name:'Fabric & hand feel',core:false},{id:'color',name:'Color / shade',core:false},{id:'print',name:'Print / embroidery',core:false},{id:'labels',name:'Labels & packing',core:false}];
const sampleTpl=()=>(Array.isArray(S.settings.sampleChecklist)?S.settings.sampleChecklist:SAMPLE_TPL_DEFAULT).filter(x=>String(x.name||'').trim());
/* كمية الفحص: AQL = حجم العينة، فحص الخط = الكمية الفعلية، العينات = عدد العينات */
const inspQty=i=>{const n=v=>Number(v)||0;return isLineLike(i)?(n(i.actualQty)||n(i.orderQty)||n(i.sampleSize)):(n(i.aql&&i.aql.sampleSize)||n(i.sampleSize))};
const rateTxt=(d,q)=>q>0?(Math.round(d/q*1000)/10)+'%':'—';
const isLineLike=i=>!!i&&(i.inspectionKind==='line'||i.inspectionKind==='sample');
const SAMPLE_TYPES=[['proto','Proto'],['fit','Fit'],['sizeset','Size Set'],['pp','PP Sample'],['top','TOP'],['shipment','Shipment']];
/* يصغّر محتوى صفحة A4 لو زاد عن صفحة واحدة، عشان تطلع دايماً صفحة كاملة في الـPDF */
function fitPage(el){const inner=el&&el.firstElementChild;if(!inner)return;inner.style.transform='';inner.style.width='';inner.style.transformOrigin='top left';
  const H=el.clientHeight,ch=inner.scrollHeight;if(!H||ch<=H+1)return;const sc=H/ch;inner.style.transform=`scale(${sc})`;inner.style.width=(100/sc)+'%'}
const fitPages=root=>{(root.matches&&root.matches('[data-fit]')?[root]:[]).concat([...(root.querySelectorAll?root.querySelectorAll('[data-fit]'):[])]).forEach(fitPage)};
function reportPages(i,ed,opt){
  const A=i.aql,basis=A?A.countBasis:'pieces',val=d=>num(basis==='occurrences'?d.occurrences:d.pieces);const by={};
  i.defs.forEach(d=>{const k=d.defectId||d.id;by[k]=by[k]||{name:defNm(d),critical:0,major:0,minor:0};if(SEV.includes(d.severity))by[k][d.severity]+=val(d)});
  const rows=Object.values(by),tot=c=>rows.reduce((a,r)=>a+r[c],0),NR=Math.max(15,rows.length+1);
  const decided=['approved','rejected'].includes(i.status),out=decided?(i.result==='accepted'?'pass':'fail'):(ed&&A&&A.result?A.result:'pending');
  const hv=(k,v,at,rr)=>ed?ed.inp(k,at,rr):v;
  const hb=(r,c)=>h('div',{class:'hb'+(c?' '+c:'')},r.map(([k,v])=>h('div',{},h('b',{},k),h('span',{},v==null?'':v))));
  const packing=i.packingPct?(String(i.packingPct).includes('%')?i.packingPct:i.packingPct+'%'):'';
  const smp=A?A.sampleSize:(i.sampleSize||'');
  const nz=v=>(v===0||v==='0')?'0':v;
  const rate=c=>{const f=A?A.cats[c].found:tot(c);return num(smp)>0?(f/num(smp)*100).toFixed(1)+'%':''};
  const pc=(c,t)=>h('div',{class:'pc '+c},h('div',{class:'pt'},t),[['AQL',A?A.cats[c].aql:''],[L('Sample size','حجم العينة'),smp],[L('Defect Allowed','المسموح'),A?A.cats[c].ac:''],[L('Defect Found','الموجود'),A?A.cats[c].found:tot(c)],[L('Defect %','نسبة العيوب'),rate(c)]].map(([k,v])=>h('div',{class:'pr'},h('span',{},k),h('span',{},nz(v)))));
  const cn=c=>A&&(A.cats[c].aql==='0'||A.cats[c].aql==='NA')?L('Not Allowed','غير مسموح'):(A?A.cats[c].aql:'');
  const ptxt=(A&&A.procedure)||(A?`Sampling inspection based on ${A.planName}. AQL: Critical ( ${cn('critical')} ), Major ( ${cn('major')} ), Minor ( ${cn('minor')} ).`:L('No AQL plan applied: manual decision.','لم تُطبّق خطة AQL: قرار يدوي.'));
  const P=[['packaging','Packaging','التعبئة'],['labeling','Labeling','الليبلات'],['spec','Product Specification','مواصفات المنتج'],['approvedSample','Approved Sample','العينة المعتمدة'],['measurement','Measurement Audit','مراجعة المقاسات'],['visual','Visual Inspection','الفحص البصري']];
  let dtRows;if(ed)dtRows=ed.rows(NR);else{dtRows=[...rows.map(r=>h('tr',{},h('td',{},r.name),h('td',{class:'n'},r.critical||''),h('td',{class:'n'},r.major||''),h('td',{class:'n'},r.minor||'')))];
  while(dtRows.length<NR)dtRows.push(h('tr',{},h('td'),h('td'),h('td'),h('td')));}
  const tc=ed?' tap':'';
  const prRows=P.map(([k,en,ar])=>h('tr',{},h('td',{},L(en,ar)),h('td',{class:'n'+tc,onClick:ed?()=>ed.prop(k,'yes'):null},i.props[k]==='yes'?'√':''),h('td',{class:'n'+tc,onClick:ed?()=>ed.prop(k,'no'):null},i.props[k]==='no'?'√':'')));
  while(prRows.length<NR+1)prRows.push(h('tr',{},h('td'),h('td'),h('td')));
  const cl=String(i.comment||'').split('\n');const cm=[];for(let k=0;k<6;k++)cm.push(k<5?(cl[k]||''):cl.slice(5).join(' '));
  const ava=h('div',{class:'ava'});ava.append(h('img',{src:setOf(i).avatar||DEF_AVATAR}));
  const fw=String(S.settings.factoryName||'').toUpperCase().split(/\s+/).filter(Boolean);
  const logo=h('div',{class:'rlh'},h('img',{class:'rlogo',src:S.settings.logo||DEF_LOGO}),ownLogo()?null:h('div',{class:'rlogotxt'},fw.length>1?fw.map(w=>h('div',{},w)):S.settings.factoryName));
  const procBlock=ed?h('div',{class:'procE','data-live':'proc'},h('div',{class:'ptxt'},ptxt),h('div',{class:'pcs'},pc('critical',L('CRITICAL DEFECTS','عيوب حرجة')),pc('major',L('MAJOR DEFECTS','عيوب رئيسية')),pc('minor',L('MINOR DEFECTS','عيوب ثانوية')))):
    h('div',{class:'two2'},h('div',{class:'pl'},h('div',{class:'ptxt'},ptxt),pc('critical',L('CRITICAL DEFECTS','عيوب حرجة'))),h('div',{class:'pl2'},pc('major',L('MAJOR DEFECTS','عيوب رئيسية')),pc('minor',L('MINOR DEFECTS','عيوب ثانوية'))));
  const photos=mapDefPhotos(i);
  const ip=(i.itemPhotos||[]).map(x=>({p:x.p,cap:x.cap||''}));
  const defCap=x=>[h('b',{},x.name),' ',x.sev?h('i',{style:'color:'+sevColor[x.sev]},'('+L(...sevL[x.sev])+')'):null];
  const pblock=(arr,title,cap)=>[h('div',{class:'phead'},title),h('div',{class:'pg'},arr.map(x=>x?h('figure',{},h('div',{class:'pgi'},pgImg(x.p)),h('figcaption',{},cap(x))):h('figure',{class:'empty'},h('div',{class:'eimg'}),h('figcaption',{}))))];
  const T_DEF=L('Photos of Defects','صور العيوب'),T_ITEM=L('Photos Presenting The Actual Item','صور المنتج الفعلي');
  let p1=h('div',{class:ed?'sheet':'rpage'},logo,h('div',{class:'rtitle'},L('INSPECTION REPORT','تقرير الفحص')),
    h('div',{class:'hrow'},hb([[L('Customer','العميل'),ed?ed.cust():i.customer],[L('Po Customer','PO العميل'),hv('poCustomer',i.poCustomer,{},true)],[L('Model','الموديل'),hv('model',i.model)]]),
      hb([[L('Item','الصنف'),(ed?ed.item():gName(i.garmentType).toUpperCase())],[L('Style','الستايل'),hv('style',i.style)],[L('Sales order','أمر البيع'),hv('salesOrder',i.salesOrder)]]),
      hb([[L('Quantity','الكمية'),hv('orderQty',i.orderQty,{type:'number',min:0},true)],[L('Actual quantity','الكمية الفعلية'),hv('actualQty',i.actualQty,{type:'number',min:0},true)],[L('Packing','التعبئة'),ed?h('span',{'data-live':'pk'},pack(i)):pack(i)]]),
      hb([[L('Date','التاريخ'),hv('date',fmtDate(i.date),{type:'datetime-local'})],[L('Inspection No.','عدد الفحص'),ed?ed.sel('round',RND_OPTS()):optTxt(RND_OPTS(),i.round)],[L('Inspection Type','نوع الفحص'),ed?ed.sel('inspType',TYPE_OPTS()):optTxt(TYPE_OPTS(),i.inspType)]],'hbred')),
    ed?[h('div',{class:'bar1'},'• '+L('Order & Sampling','الطلبية والعينة')),ed.basics()]:null,
    h('div',{class:'bar1'},'• '+L('Inspection Procedure & Results','إجراء الفحص والنتائج')),procBlock,
    h('div',{class:'two2',style:'margin-top:20px'},
      h('table',{class:'dt'},h('colgroup',{},h('col',{style:'width:55%'}),h('col',{style:'width:15%'}),h('col',{style:'width:15%'}),h('col',{style:'width:15%'})),h('tr',{},h('th',{class:'g'},L('Details of Defect Found','تفاصيل العيوب')),h('th',{class:'cc'},L('CRITICAL','حرج')),h('th',{class:'cm'},L('MAJOR','رئيسي')),h('th',{class:'cn'},L('MINOR','ثانوي'))),dtRows,
        h('tr',{class:'tot','data-live':'tot'},h('td',{},L('Defect Total','الإجمالي')),h('td',{class:'n'},tot('critical')),h('td',{class:'n'},tot('major')),h('td',{class:'n'},tot('minor')))),
      h('table',{class:'pt2'},h('colgroup',{},h('col',{style:'width:48%'}),h('col',{style:'width:24%'}),h('col',{style:'width:28%'})),h('tr',{},h('th',{class:'o'},L('Inspection Property','بند الفحص')),h('th',{class:'o2'},L('Confirmed','مطابق')),h('th',{class:'o3'},L('NON - Confirmed','غير مطابق'))),prRows)),
    h('div',{class:'bar2'},'• '+L('Inspection Result','نتيجة الفحص')),
    h('div',{class:'resrow','data-live':'res'},['pass','fail','pending'].map(o=>h('div',{class:'resc'},h('div',{class:'resbox r-'+o},L(o.toUpperCase(),({pass:'ناجح',fail:'مرفوض',pending:'معلّق'})[o]),h('div',{class:'ck'},out===o?'✓':''))))),
    ed&&!decided?h('p',{class:'hint','data-live':'resn',style:'text-align:center;margin:4px 0 0'},A&&A.result?L('Provisional result per AQL plan; final decision is the reviewer\u2019s.','نتيجة مؤقتة حسب خطة AQL؛ القرار النهائي للمراجع.'):L('Awaiting reviewer decision.','بانتظار قرار المراجع.')):null,
    h('div',{class:'crow'},h('table',{class:'cmt'},h('tr',{},h('th',{},L('Comment','تعليق'))),cm.map((t,k)=>h('tr',{},h('td',{},ed?ed.cm(k,t,cm):t)))),
      h('div',{class:'ins'},h('div',{class:'ihead'},ava,h('div',{class:'ititle'},L('Inspector','المفتش'))),h('div',{class:'irow'},h('b',{},L('Name.','الاسم.')),h('span',{class:'nm'},ed?ed.inp('inspectorName',{list:'dl-inspectors',autocomplete:'off',readonly:!isMgr()}):i.inspectorName)),h('div',{class:'irow'},h('b',{},L('From.','من.')),h('u',{},S.settings.fromText||S.settings.factoryName)))),
    ed?[h('div',{class:'phead'},T_DEF),ed.defPhotos()]:null,ed?[h('div',{class:'phead'},T_ITEM),ed.itemPhotos()]:null,ed?ed.meas():null);
  if(i.inspectionKind==='sample'){
    const G='#b7d89e',INK='#172b1a',qty=d=>Math.max(0,num(d.pieces)||num(d.occurrences)||0),sevOf=d=>d.sev||(['major','minor'].includes(d.severity)?d.severity:'');
    const Dd=ed&&ed.D?ed.D():i,TD='border:1px solid #c3c9bf;padding:4px 6px;font-size:11px;text-align:center';
    const defRows=(i.defs||[]).map(d=>({name:defNm(d),loc:d.loc||'—',sev:sevOf(d),q:qty(d)}));
    const tot=defRows.reduce((a,r)=>a+r.q,0),maj=defRows.filter(r=>r.sev==='major').reduce((a,r)=>a+r.q,0),mnr=defRows.filter(r=>r.sev==='minor').reduce((a,r)=>a+r.q,0);
    const checks=(i.checks||[]).filter(c=>String(c.name||'').trim()&&(c.core||c.st)),passed=checks.filter(c=>c.st==='ok').length;
    const sec=(t,...k)=>h('section',{style:'border:1px solid #cfdcc5;border-radius:4px;overflow:hidden'},h('div',{style:`background:${G};color:#142516;font-weight:800;font-size:12.5px;padding:6px 10px`},t),h('div',{style:'padding:8px'},...k));
    const tile=(t,v,span)=>{const e=v==null||v===''||v==='—';return h('div',{style:`grid-column:span ${span||1};border:1px solid #d6dccf;border-top:3px solid #8fbf6e;border-radius:5px;padding:6px 9px;background:#fbfdf9;min-height:42px;box-sizing:border-box;min-width:0`},h('div',{style:'font-size:8.5px;font-weight:700;color:#5b6b55;text-transform:uppercase;letter-spacing:.3px;margin-bottom:3px'},t),h('div',{style:`font-size:12px;font-weight:700;color:${e?'#a3ab9e':INK};word-break:break-word`},e?'—':String(v)))};
    const box=on=>h('span',{style:`display:inline-block;width:13px;height:13px;border:1.5px solid ${on?'#2f6b2a':'#4f5e49'};border-radius:2px;background:${on?'#2f6b2a':'#fff'};color:#fff;font-size:10px;line-height:13px;font-weight:900;text-align:center;vertical-align:middle`},on?'✓':'');
    const ckT=arr=>h('table',{style:'width:100%;border-collapse:collapse'},h('thead',{},h('tr',{style:'background:#c6e2b1'},[L('Check point','نقطة الفحص'),'OK','Not OK','N/A'].map((t,k)=>h('th',{style:TD+(k?';width:15%':';text-align:start')},t)))),
      h('tbody',{},arr.length?arr.map(c=>h('tr',{},h('td',{style:TD+';text-align:start;font-weight:600'},c.name),...['ok','nok','na'].map(s=>h('td',{style:TD},box(c.st===s))))):h('tr',{},h('td',{style:TD,colspan:4},'—'))));
    const half=Math.ceil(checks.length/2);
    const types=SAMPLE_TYPES.map(([k,t])=>h('span',{style:`border:1px solid ${i.sampleType===k?'#2f6b2a':'#b9c7ae'};background:${i.sampleType===k?'#2f6b2a':'#fff'};color:${i.sampleType===k?'#fff':'#111'};font-weight:${i.sampleType===k?700:400};border-radius:999px;padding:4px 10px`},t));
    const decs=[['approved','APPROVED','#2f6b2a'],['approved_c','APPROVED W/ COMMENTS','#8a6d00'],['rejected','REJECTED','#a62f2f'],['resubmit','RESUBMIT','#164e79']];
    const body=h('div',{style:(ed?'':'min-height:1123px;')+'width:100%;box-sizing:border-box;padding:'+(ed?'10px':'20px 26px')+';display:flex;flex-direction:column;gap:10px;font-family:Arial,sans-serif;color:#111;background:#fff'},
      h('div',{style:`display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;border-radius:6px;background:${G};padding:9px 14px`},logo,
        h('div',{style:'text-align:end'},h('div',{style:`font-size:20px;font-weight:800;color:${INK}`},'SAMPLE INSPECTION REPORT'),h('div',{style:'font-size:11px;font-weight:600;color:#31432e;font-style:italic'},'Development & Pre-production Sample Review'),h('div',{style:'font-size:10px;color:#31432e;margin-top:2px'},i.id))),
      h('div',{'data-live':'stype',style:'display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:11px'},h('b',{style:`color:${INK}`},'Sample type:'),...types,h('span',{style:'margin-inline-start:auto;color:#4f5e49'},'Submission # ',h('b',{style:`color:${INK}`},String(i.submission||1)))),
      h('div',{'data-live':'sinf'},sec('Info',h('div',{class:'lsx-g4',style:'display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px'},
        tile('Date',fmtDate(i.date)),tile('Customer',i.customer,2),tile('PO Customer',i.poCustomer),tile('Order No. / BO',i.orderNo),tile('Item',gName(i.garmentType).toUpperCase()),tile('Style',i.style),tile('Model',i.model),
        tile('Color',i.colorName),tile('Size(s)',i.sizes),tile('Samples Checked',i.sampleSize),tile('Inspector',i.inspectorName)))),
      h('div',{'data-live':'sck'},sec('Evaluation Checklist',h('div',{class:'lsx-g2',style:'display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px'},ckT(checks.slice(0,half)),checks.length>1?ckT(checks.slice(half)):h('div',{})))),
      h('div',{'data-live':'sdef'},sec('Details of Defects Found',h('div',{style:'overflow-x:auto'},h('table',{style:'width:100%;border-collapse:collapse'},h('thead',{},h('tr',{style:'background:#c6e2b1'},['#','Defect Name','Location on garment','Major / Minor','QTY'].map((t,k)=>h('th',{style:TD+(k===1?';text-align:start':'')},t)))),
        h('tbody',{},defRows.length?defRows.map((r,k)=>h('tr',{},h('td',{style:TD},k+1),h('td',{style:TD+';text-align:start'},r.name),h('td',{style:TD},r.loc),h('td',{style:TD+`;font-weight:700;color:${r.sev==='major'?'#a62f2f':'#6b5400'}`},r.sev?r.sev[0].toUpperCase()+r.sev.slice(1):'—'),h('td',{style:TD},r.q))):h('tr',{},h('td',{style:TD,colspan:5},'—'))))),
        h('div',{style:'text-align:end;font-weight:800;font-size:11px;padding:6px 2px 0'},`Defect Total: ${tot}  ·  Major: ${maj}  ·  Minor: ${mnr}`))),
      h('div',{'data-live':'smet',class:'lsx-g4',style:'display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px'},[['Samples Checked',i.sampleSize||0,'#164e79'],['Defects Found',tot,'#c83b3b'],['Out-of-Tolerance Points',i.outTol||0,'#a65a12'],['Checklist Passed',`${passed} / ${checks.length}`,'#2f6b2a']].map(([t,v,c])=>h('div',{style:`background:${c};color:#fff;border-radius:6px;padding:8px 6px;text-align:center`},h('div',{style:'font-size:10px;font-weight:700'},t),h('b',{style:'font-size:18px'},String(v))))),
      h('div',{'data-live':'sdec'},sec('Final Decision',h('div',{class:'lsx-g4',style:'display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;font-size:11px;font-weight:700'},decs.map(([k,t,c])=>h('div',{style:`border:2px solid ${c};color:${i.decision===k?'#fff':c};background:${i.decision===k?c:'#fff'};border-radius:6px;padding:8px;display:flex;align-items:center;gap:7px`},h('span',{style:`width:12px;height:12px;border:1.5px solid ${i.decision===k?'#fff':c};border-radius:2px;flex:none;text-align:center;font-size:10px;line-height:12px`},i.decision===k?'✓':''),t))))),
      sec('Inspector Comment',h('div',{style:'background:#f5f7f3;padding:9px;font-size:11px;min-height:70px;white-space:pre-wrap'},ed?ed.cm(0,i.comment||'',String(i.comment||'').split('\n')):(i.comment||'—'))),
      h('div',{style:'display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-top:auto;font-size:11px'},[['Inspector',i.inspectorName],['QA Manager',''],['Merchandiser / Client','']].map(([t,n])=>h('div',{style:'border-top:1.5px solid #4f5e49;padding-top:5px;min-height:34px'},h('b',{},t),h('div',{style:'color:#4f5e49'},n||'Name / signature / date')))));
    let sampleEdit=null;
    if(ed){const fl=(t,el)=>h('label',{style:'display:flex;flex-direction:column;gap:3px;min-width:0'},t,el),chip=(on,t,fn,c)=>h('button',{type:'button',class:'btn s'+(on?' p':''),style:on&&c?`background:${c};border-color:${c};color:#fff`:'',onClick:fn},t);
      if(!Dd.checks)Dd.checks=sampleTpl().map(x=>({name:x.name,st:'',core:!!x.core}));
      sampleEdit=h('div',{class:'form',style:'margin:0 0 14px;padding:12px;border:1px solid #cfdcc5;border-radius:8px;background:#f7faf4'},
        h('div',{style:`font-weight:800;font-size:15px;margin-bottom:10px;color:${INK}`},'✏️ '+L('Sample inspection data','بيانات فحص العينات')),
        h('div',{style:'margin-bottom:8px'},h('div',{style:'font-weight:700;margin-bottom:5px'},L('Sample type','نوع العينة')),h('div',{class:'row wrap',style:'gap:6px'},SAMPLE_TYPES.map(([k,t])=>chip(Dd.sampleType===k,t,()=>ed.set('sampleType',k,true))))),
        h('div',{style:'display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px 12px;align-items:end'},
          fl(L('Customer','العميل'),ed.cust()),fl(L('PO Customer','PO العميل'),ed.inp('poCustomer',{placeholder:'PO'},true)),fl(L('Model','الموديل'),ed.inp('model',{},true)),fl(L('Item','الصنف'),ed.item()),
          fl(L('Style','الستايل'),ed.inp('style',{},true)),fl(L('Sales Order','أمر البيع'),ed.inp('salesOrder',{},true)),fl(L('Color','اللون'),ed.inp('colorName',{},true)),fl(L('Size(s)','المقاسات'),ed.inp('sizes',{placeholder:'M / L'},true)),
          fl(L('Samples checked','عدد العينات'),ed.inp('sampleSize',{type:'number',min:0},true)),fl(L('Out-of-tolerance points','نقط خارج التولرانس'),ed.inp('outTol',{type:'number',min:0},true)),fl(L('Submission #','رقم المحاولة'),ed.inp('submission',{type:'number',min:1,placeholder:'1'},true)),fl(L('Date','التاريخ'),ed.inp('date',{type:'datetime-local'},true))),
        h('div',{style:'margin-top:10px'},ed.basics()),
        h('div',{style:'margin-top:12px;border:1px solid #d4dfcf;border-radius:6px;padding:9px;background:#fff'},h('div',{style:'font-weight:800;font-size:14px;margin-bottom:4px'},L('Evaluation checklist','قائمة التقييم')),
          h('p',{class:'hint',style:'margin:0 0 8px'},L('Core points stay in the report. Optional points appear in the PDF only when you answer them.','النقط الأساسية دايماً في التقرير. النقط الاختيارية بتظهر في الـPDF بس لو جاوبت عليها.')),
          ...Dd.checks.map(c=>h('div',{style:'display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-bottom:8px;padding-bottom:8px;border-bottom:1px dashed #e2e8dc'},
            c.core?h('div',{style:'flex:1;min-width:150px;font-weight:700'},c.name,h('span',{style:'margin-inline-start:6px;font-size:10px;font-weight:700;color:#1f4d1b;background:#dbe9cf;border-radius:999px;padding:2px 8px'},L('Core','أساسية'))):h('input',{value:c.name||'',placeholder:L('Check point','نقطة الفحص'),style:'flex:1;min-width:150px',onInput:e=>{c.name=e.target.value;ed.set('checks',Dd.checks)}}),
            ...[['ok','OK','#2f6b2a'],['nok','Not OK','#a62f2f'],['na','N/A','#6b7280']].map(([k,t,col])=>chip(c.st===k,t,()=>{c.st=c.st===k?'':k;ed.set('checks',Dd.checks,true)},col)),
            c.core?null:h('button',{type:'button',class:'btn s d',title:L('Remove from this report','حذف من هذا التقرير'),onClick:()=>{Dd.checks=Dd.checks.filter(z=>z!==c);ed.set('checks',Dd.checks,true)}},'×'))),
          h('div',{class:'row wrap',style:'gap:6px'},h('button',{type:'button',class:'btn s',onClick:()=>{Dd.checks.push({name:'',st:'',core:false});ed.set('checks',Dd.checks,true)}},'+ '+L('Add a point to this report','إضافة نقطة لهذا التقرير')),
            h('button',{type:'button',class:'btn s',onClick:()=>{const have=new Set(Dd.checks.map(c=>String(c.name||'').trim().toLowerCase()));sampleTpl().forEach(x=>{if(!have.has(String(x.name).trim().toLowerCase()))Dd.checks.push({name:x.name,st:'',core:!!x.core})});Dd.checks.sort((a,b)=>(b.core?1:0)-(a.core?1:0));ed.set('checks',Dd.checks,true)}},'↺ '+L('Restore missing points from the template','استرجاع النقط الناقصة من القالب')))),
        ed.sampleDefEntry(),
        h('div',{style:'margin-top:12px'},h('div',{style:'font-weight:700;margin-bottom:5px'},L('Final decision','القرار النهائي')),h('div',{class:'row wrap',style:'gap:6px'},decs.map(([k,t,c])=>chip(Dd.decision===k,t,()=>ed.set('decision',Dd.decision===k?'':k,true),c)))),
        h('div',{style:'font-weight:800;font-size:13px;margin:16px 0 0;color:#31432e;border-top:1px dashed #cfdcc5;padding-top:10px'},'👁 '+L('Report preview (updates as you type)','معاينة التقرير (تتحدث أثناء الكتابة)')))}
    p1=ed?h('div',{class:'sheet lsx',style:'background:#fff;color:#111;padding:10px;box-sizing:border-box'},sampleEdit,body,h('div',{class:'phead'},T_DEF),ed.defPhotos(),h('div',{class:'phead'},T_ITEM),ed.itemPhotos(),ed.meas())
      :h('div',{class:'rpage','data-fit':'1',style:'height:1123px;overflow:hidden;padding:0;box-sizing:border-box;background:#fff'},body);
  }else
 if(i.inspectionKind==='line'){
    const qty=d=>Math.max(0,num(d.pieces)||num(d.occurrences)||0),totalPieces=num(i.orderQty)||0,actual=num(i.actualQty)||0;
    const deptMap=new Map(),defRows=[];let defectTotal=0;
    (i.defs||[]).forEach(d=>{const q=qty(d);defectTotal+=q;const dep=(S.lang==='ar'?(d.deptAr||d.deptName):(d.deptName||d.deptAr))||L('Unassigned','غير محدد');deptMap.set(dep,(deptMap.get(dep)||0)+q);defRows.push({name:defNm(d),qty:q,dept:dep})});
    const deptRows=[...deptMap.entries()].filter(x=>x[1]>0).sort((a,b)=>b[1]-a[1]);const deptTotal=deptRows.reduce((a,x)=>a+x[1],0);
    const palette=LINE_PIE_COLORS,G='#b7d89e',G2='#eef5e8',INK='#172b1a';
    const section=(t,...kids)=>h('section',{style:'margin-top:12px'},h('div',{style:`background:${G};color:#142516;font-weight:800;padding:6px 10px;border-radius:4px 4px 0 0;font-size:12.5px`},t),h('div',{style:'border:1px solid #cfdcc5;border-top:0;border-radius:0 0 4px 4px;padding:8px'},...kids));
    const gridTable=(headers,rows)=>h('div',{style:'overflow-x:auto'},h('table',{style:'width:100%;border-collapse:collapse;font-size:10.5px'},h('thead',{},h('tr',{},headers.map(x=>h('th',{style:'background:#c6e2b1;border:1px solid #9ca3af;padding:5px;text-align:center'},x)))),h('tbody',{},rows.map((r,k)=>h('tr',{style:k%2?'background:#f8faf6':''},r.map(x=>h('td',{style:'border:1px solid #c3c9bf;padding:4px 6px;text-align:center'},x)))))));
    const tile=(t,v,span)=>{const empty=v==null||v===''||v==='—';return h('div',{style:`grid-column:span ${span||1};border:1px solid #d6dccf;border-top:3px solid #8fbf6e;border-radius:5px;padding:6px 9px;background:#fbfdf9;min-height:44px;box-sizing:border-box;min-width:0`},
      h('div',{style:'font-size:8.5px;font-weight:700;color:#5b6b55;text-transform:uppercase;letter-spacing:.3px;margin-bottom:3px'},t),
      h('div',{style:`font-size:12px;font-weight:700;color:${empty?'#a3ab9e':INK};word-break:break-word;line-height:1.25`},empty?'—':String(v)))};
    const info=h('div',{class:'lsx-g4',style:'display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px'},
      tile(L('Date','التاريخ'),fmtDate(i.date)),tile(L('Customer','العميل'),i.customer,2),tile(L('PO Customer','PO العميل'),i.poCustomer),
      tile(L('Order No. / BO','رقم الأوردر / BO'),i.orderNo),tile(L('Sales Order','أمر البيع'),i.salesOrder),tile(L('Item','الصنف'),gName(i.garmentType).toUpperCase()),tile(L('Style','الستايل'),i.style),
      tile(L('Model','الموديل'),i.model),tile(L('Sample Size','حجم العينة'),i.sampleSize),tile(L('Inspector','المفتش'),i.inspectorName,2));
    const base=actual||totalPieces,rate=base?(defectTotal/base*100).toFixed(1)+'%':'—';
    const metrics=h('div',{'data-live':'lmet',class:'lsx-g4',style:'display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin-top:12px'},[
      [L('Total Pieces','إجمالي القطع'),totalPieces,'#164e79'],[L('Actual Quantity','الكمية الفعلية'),actual,'#398b49'],[L('Defects Found','العيوب المكتشفة'),defectTotal,'#c83b3b'],[L('Line Defect Rate','نسبة عيوب الخط'),rate,'#d9822b']
    ].map(([t,v,c])=>h('div',{style:`background:${c};color:#fff;border-radius:6px;padding:9px 6px;text-align:center`},h('div',{style:'font-size:9.5px;font-weight:700'},t),h('b',{style:'font-size:18px;display:block;margin-top:3px'},String(v)))));
    const legend=deptRows.length?h('div',{},...[h('div',{style:'display:grid;grid-template-columns:12px minmax(0,1fr) 48px 46px 42px;gap:6px;align-items:center;padding:0 0 3px;font-size:8.5px;font-weight:700;color:#5b6b55;border-bottom:1px solid #cfdcc5'},h('span',{}),h('span',{},L('Department','القسم')),h('span',{style:'text-align:center'},L('Inspected qty','كمية الفحص')),h('span',{style:'text-align:center'},L('Defects','عدد العيوب')),h('span',{style:'text-align:end'},L('Rate','النسبة'))),...deptRows.map(([n,v],k)=>h('div',{style:'display:grid;grid-template-columns:12px minmax(0,1fr) 48px 46px 42px;gap:6px;align-items:center;padding:4px 0;font-size:10.5px;border-bottom:1px dashed #dfe6d8'},h('span',{style:`width:12px;height:12px;border-radius:3px;background:${palette[k%palette.length]}`}),h('span',{},n),h('span',{style:'text-align:center'},String(base||0)),h('b',{style:'text-align:center'},String(v)),h('b',{style:'text-align:end'},rateTxt(v,base))))]):h('div',{style:'font-size:10.5px;color:#666;padding:6px 0'},L('No defects recorded yet.','لا توجد عيوب مسجلة بعد.'));
    const depViz=h('div',{class:'lsx-dep',style:'display:grid;grid-template-columns:minmax(0,1fr) 170px;gap:14px;align-items:center'},
      h('div',{},legend,h('div',{style:'font-weight:800;padding-top:6px;font-size:10.5px'},L('Total defects','إجمالي العيوب')+': '+defectTotal)),
      linePie(deptRows.map(([n,v],k)=>({v,c:palette[k%palette.length]})),deptTotal,160));
    const comment=ed?ed.cm(0,i.comment||'',String(i.comment||'').split('\n')):(i.comment||'—');
    const fl=(t,el)=>h('label',{style:'display:flex;flex-direction:column;gap:3px;min-width:0'},t,el);
    const lineEdit=ed?h('div',{class:'form',style:'margin:0 0 14px;padding:12px;border:1px solid #cfdcc5;border-radius:8px;background:#f7faf4'},
      h('div',{style:`font-weight:800;font-size:15px;margin-bottom:10px;color:${INK}`},'✏️ '+L('Inspection data','بيانات الفحص')),
      h('div',{style:'display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px 12px;align-items:end'},
        fl(L('Customer','العميل'),ed.cust()),fl(L('PO Customer','PO العميل'),ed.inp('poCustomer',{placeholder:'PO'},true)),fl(L('Model','الموديل'),ed.inp('model',{},true)),fl(L('Item','الصنف'),ed.item()),
        fl(L('Style','الستايل'),ed.inp('style',{},true)),fl(L('Sales Order','أمر البيع'),ed.inp('salesOrder',{},true)),fl(L('Quantity','الكمية'),ed.inp('orderQty',{type:'number',min:0},true)),fl(L('Actual Quantity','الكمية الفعلية'),ed.inp('actualQty',{type:'number',min:0},true)),fl(L('Date','التاريخ'),ed.inp('date',{type:'datetime-local'},true))),
      h('div',{style:'margin-top:10px'},ed.basics()),ed.lineDefEntry(),
      h('div',{style:'font-weight:800;font-size:13px;margin:16px 0 0;color:#31432e;border-top:1px dashed #cfdcc5;padding-top:10px'},'👁 '+L('Report preview (updates as you type)','معاينة التقرير (تتحدث أثناء الكتابة)'))):null;
    p1=h('div',{class:ed?'sheet lsx':'rpage',style:`background:#fff;color:#111;padding:${ed?'10px':'18px 22px'};box-sizing:border-box;font-family:Arial,sans-serif`},
      lineEdit,
      h('div',{style:`display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;border-radius:6px;background:${G};padding:10px 14px`},logo,
        h('div',{style:'text-align:end'},h('div',{style:`font-size:20px;font-weight:800;color:${INK}`},'LINE INSPECTION REPORT'),h('div',{style:'font-size:11px;font-weight:600;color:#31432e;font-style:italic'},'Inline Quality Check'),h('div',{style:'font-size:10px;color:#31432e;margin-top:2px'},i.id))),
      h('div',{'data-live':'linf'},section(L('Info','البيانات'),info)),metrics,
      h('div',{'data-live':'ldef'},section(L('Details of Defect Found — QTY','تفاصيل العيوب — الكمية'),gridTable([L('Defect Name','اسم العيب'),L('QTY','الكمية'),L('Department','القسم')],defRows.length?defRows.map(r=>[r.name,r.qty,r.dept]):[['—','0','—']]),h('div',{style:'text-align:end;font-weight:800;font-size:11px;padding:6px 2px 0'},L('Defect Total','إجمالي العيوب')+': '+defectTotal))),
      h('div',{'data-live':'ldep'},section(L('Total Defects by Department','إجمالي العيوب حسب القسم'),depViz)),
      section(L('Inspector Comment','تعليق المفتش'),h('div',{style:'background:#f5f7f3;padding:9px;font-size:10.5px;min-height:48px'},comment||'—')),
      h('div',{style:'display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;border:1px solid #cbd5c0;background:#f5f7f3;padding:8px 10px;margin-top:12px;font-size:11px;border-radius:4px'},h('div',{},h('b',{},L('Inspector','المفتش')+': '),i.inspectorName||'—'),h('div',{},h('b',{},L('From','من')+': '),S.settings.fromText||S.settings.factoryName||'—')),
      ed?[h('div',{class:'phead'},T_DEF),ed.defPhotos()]:null,ed?[h('div',{class:'phead'},T_ITEM),ed.itemPhotos()]:null,ed?ed.meas():null);
  }
  const pages=[p1];
  if(!ed){const pd=padPages(photos,setOf(i).minDefPages??2),pi=padPages(ip,setOf(i).minItemPages??0);
    for(let k=0;k<pd.length;k+=15)pages.push(h('div',{class:'rpage'},pblock(pd.slice(k,k+15),T_DEF,defCap)));
    for(let k=0;k<pi.length;k+=15)pages.push(h('div',{class:'rpage'},pblock(pi.slice(k,k+15),T_ITEM,x=>x.cap)));
    if(i.measOn)measPages(i).forEach(x=>pages.push(x));
    if(opt&&opt.internal)(i.opFile||[]).forEach((x,k,a)=>pages.push(h('div',{class:'rpage',style:'display:flex;flex-direction:column'},h('div',{class:'phead'},L('Operation File','ملف التشغيل')+(a.length>1?` (${k+1}/${a.length})`:'')),h('div',{style:'flex:1;min-height:0;display:flex;align-items:center;justify-content:center;padding:6px'},h('img',{src:x.p,style:'max-width:100%;max-height:1000px;object-fit:contain;border:1px solid #ddd'})))))}
  return pages}
/* ---------- Excel export (same design as the PDF / the factory's AQL Report sheet) ---------- */
function cropCover(src,w,h){return new Promise((res,rej)=>{const im=new Image();im.onload=()=>{const c=document.createElement('canvas');c.width=w*2;c.height=h*2;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);
  const r=Math.max(c.width/im.width,c.height/im.height),dw=im.width*r,dh=im.height*r;x.drawImage(im,(c.width-dw)/2,(c.height-dh)/2,dw,dh);res(c.toDataURL('image/jpeg',.85))};im.onerror=()=>rej(new Error('image'));im.src=src})}
async function makeXlsx(i){
  if(!window.ExcelJS)throw new Error('Excel library missing');
  const wb=new ExcelJS.Workbook();wb.creator=S.settings.factoryName||'AQL Inspection';wb.created=new Date();wb.calcProperties={fullCalcOnLoad:true};
  const ws=wb.addWorksheet(i.inspectionKind==='sample'?'Sample Report':i.inspectionKind==='line'?'Line Report':'AQL Report',{views:[{showGridLines:false}],properties:{defaultRowHeight:15}});
  for(let c=1;c<=18;c++)ws.getColumn(c).width=6.4;            /* 18 equal columns A..R like the factory sheet */
  const COLPX=45,ROWPT=20;
  const fill=c=>({type:'pattern',pattern:'solid',fgColor:{argb:'FF'+c}});
  const th={style:'thin',color:{argb:'FF7F7F7F'}},bd={top:th,left:th,bottom:th,right:th};
  const adr=(c,r)=>String.fromCharCode(64+c)+r,H=(r,h)=>{ws.getRow(r).height=h};
  function M(c1,r1,c2,r2,val,o){o=o||{};if(c1!==c2||r1!==r2)ws.mergeCells(`${adr(c1,r1)}:${adr(c2,r2)}`);
    for(let r=r1;r<=r2;r++)for(let c=c1;c<=c2;c++){const x=ws.getCell(adr(c,r));if(o.fill)x.fill=fill(o.fill);if(o.border)x.border=bd}
    const t=ws.getCell(adr(c1,r1));if(val!==undefined&&val!==null)t.value=val;
    t.font={name:'Calibri',size:o.size||9,bold:o.bold!==false,italic:!!o.i,underline:o.u?'single':undefined,color:{argb:'FF'+(o.color||'000000')}};
    t.alignment={horizontal:o.h||'left',vertical:o.v||'middle',wrapText:!!o.wrap,shrinkToFit:!!o.shrink,indent:o.h==='left'&&o.ind?o.ind:0};if(o.nf)t.numFmt=o.nf;return t}
  const A=i.aql,basis=A?A.countBasis:'pieces',val=d=>num(basis==='occurrences'?d.occurrences:d.pieces),by={};
  i.defs.forEach(d=>{const k=d.defectId||d.id;by[k]=by[k]||{name:defNm(d),critical:0,major:0,minor:0};if(SEV.includes(d.severity))by[k][d.severity]+=val(d)});
  const rows=Object.values(by),tot=c=>rows.reduce((a,r)=>a+r[c],0),NR=Math.max(14,rows.length);
  const decided=['approved','rejected'].includes(i.status),out=decided?(i.result==='accepted'?'pass':'fail'):'pending';
  const smp=A?A.sampleSize:(num(i.sampleSize)||'');
  const cn=c=>A&&(A.cats[c].aql==='0'||A.cats[c].aql==='NA')?'Not Allowed':(A?A.cats[c].aql:'');
  const ptxt=(A&&A.procedure)||(A?`Sampling inspection based on ${A.planName}. AQL: Critical ( ${cn('critical')} ), Major ( ${cn('major')} ), Minor ( ${cn('minor')} ).`:'No AQL plan applied: manual decision.');
  const W='FFFFFF',DK='404040',BL='1F4E79',RED='FF0000',ORG='FFC000',YEL='FFFF00';
  /* header: logo + name, title */
  H(1,15);H(2,15);H(3,15);
  const logoId=wb.addImage({base64:S.settings.logo||DEF_LOGO,extension:'jpeg'});ws.addImage(logoId,{tl:{col:0.08,row:0.1},ext:{width:38,height:44},editAs:'oneCell'});
  const words=String(S.settings.factoryName||'').toUpperCase().split(/\s+/).filter(Boolean);
  if(!S.settings.logo)[0,1,2].forEach(k=>M(2,k+1,4,k+1,words.length>1?(words[k]||'').split('').join(' '):(k===0?S.settings.factoryName:''),{size:8,color:'2E75B6'}));
  H(4,22);M(1,4,18,4,L('INSPECTION REPORT','تقرير الفحص'),{size:14});H(5,6);
  /* header boxes (rows 6-8) */
  [6,7,8].forEach(r=>H(r,16));
  const labR=(c1,c2,r,t)=>M(c1,r,c2,r,t,{fill:'C62828',color:W}),vlR=(c1,c2,r,v,o)=>M(c1,r,c2,r,v,Object.assign({fill:'C62828',color:W,h:'right',shrink:true},o||{}));
  const lab=(c1,c2,r,t)=>M(c1,r,c2,r,t,{fill:DK,color:W}),vl=(c1,c2,r,v,o)=>M(c1,r,c2,r,v,Object.assign({fill:DK,color:W,h:'right',shrink:true},o||{}));
  lab(1,2,6,L('Customer','العميل'));vl(3,5,6,i.customer);lab(1,2,7,L('Po Customer','PO العميل'));vl(3,5,7,i.poCustomer);lab(1,2,8,L('Model','الموديل'));vl(3,5,8,i.model);
  lab(7,8,6,L('Item','الصنف'));vl(9,10,6,gName(i.garmentType).toUpperCase());lab(7,8,7,L('Style','الستايل'));vl(9,10,7,i.style);lab(7,8,8,L('Sales order','أمر البيع'));vl(9,10,8,i.salesOrder);
  lab(12,13,6,L('Quantity','الكمية'));vl(14,14,6,num(i.orderQty)||null,{h:'center'});lab(12,13,7,L('Actual quantity','الكمية الفعلية'));vl(14,14,7,num(i.actualQty)||null,{h:'center'});
  lab(12,13,8,L('Packing','التعبئة'));const pk=num(i.orderQty)>0&&num(i.actualQty)>0?num(i.actualQty)/num(i.orderQty):'';
  vl(14,14,8,{formula:'IF(N6=0,"",N7/N6)',result:pk},{h:'center',nf:'0%'});
  labR(16,16,6,L('Date','التاريخ'));vlR(17,18,6,fmtDate(i.date));labR(16,16,7,L('Inspection No.','عدد الفحص'));vlR(17,18,7,optTxt(RND_OPTS(),i.round),{h:'center'});labR(16,16,8,L('Inspection Type','نوع الفحص'));vlR(17,18,8,optTxt(TYPE_OPTS(),i.inspType),{h:'center'});
  H(9,6);H(10,22);M(1,10,18,10,'• '+L('Inspection Procedure & Results','إجراء الفحص والنتائج'),{fill:BL,color:W,size:12,h:'center'});H(11,6);
  /* procedure block (rows 12-17) */
  for(let r=12;r<=17;r++)H(r,16);
  M(1,12,6,17,ptxt,{fill:'A6A6A6',size:8,h:'center',wrap:true});
  const FOUND=16,TOTROW=20+NR;
  const colBlock=(c1,c2,vc,fillc,title,cat,ftot)=>{M(c1,12,vc,12,title,{fill:fillc,size:8,h:'center'});
    const f=A?A.cats[cat].found:tot(cat),al=A?A.cats[cat].ac:'';
    const data=[[L('AQL','AQL'),cat==='critical'?0:(A?(cat==='major'?2.5:'4.0'):'')],[L('Sample size','حجم العينة'),smp],[L('Defect Allowed','المسموح'),al],[L('Defect Found','الموجود'),{formula:`${ftot}${TOTROW}`,result:f}],[L('Defect %','نسبة العيوب'),{formula:`IF(${adr(vc,14)}=0,"",${adr(vc,16)}/${adr(vc,14)})`,result:(num(smp)>0?f/num(smp):''),nf:'0.0%'}]];
    data.forEach(([l,v],k)=>{const r=13+k;M(c1,r,vc-1,r,l,{fill:'A6A6A6',size:9});const isF=v&&typeof v==='object';M(vc,r,vc,r,isF?{formula:v.formula,result:v.result}:v,{fill:'A6A6A6',h:'right',size:9,nf:isF&&v.nf?v.nf:undefined})})};
  const aqlv=c=>A?A.cats[c].aql:'';
  colBlock(8,10,10,RED,L('CRITICAL DEFECTS','عيوب حرجة'),'critical','H');colBlock(12,14,14,ORG,L('MAJOR DEFECTS','عيوب رئيسية'),'major','I');colBlock(16,18,18,YEL,L('MINOR DEFECTS','عيوب ثانوية'),'minor','J');
  /* AQL values come from the plan snapshot when present */
  if(A){ws.getCell('J13').value=aqlv('critical')==='NA'?0:(isNaN(+aqlv('critical'))?aqlv('critical'):+aqlv('critical'));ws.getCell('N13').value=isNaN(+aqlv('major'))?aqlv('major'):+aqlv('major');ws.getCell('R13').value=aqlv('minor')}
  H(18,8);
  /* tables */
  H(19,18);M(1,19,7,19,L('Details of Defect Found','تفاصيل العيوب'),{fill:'548235',color:W,size:10,h:'center'});
  M(8,19,8,19,L('CRITICAL','حرج'),{fill:RED,size:7,h:'center'});M(9,19,9,19,L('MAJOR','رئيسي'),{fill:ORG,size:7,h:'center'});M(10,19,10,19,L('MINOR','ثانوي'),{fill:YEL,size:7,h:'center'});
  M(12,19,14,19,L('Inspection Property','بند الفحص'),{fill:'ED7D31',color:W,h:'center'});M(15,19,16,19,L('Confirmed','مطابق'),{fill:'F4B183',size:8,h:'center'});M(17,19,18,19,L('NON - Confirmed','غير مطابق'),{fill:'FBE5D6',size:8,h:'center'});
  const P=[['packaging','Packaging','التعبئة'],['labeling','Labeling','الليبلات'],['spec','Product Specification','مواصفات المنتج'],['approvedSample','Approved Sample','العينة المعتمدة'],['measurement','Measurement Audit','مراجعة المقاسات'],['visual','Visual Inspection','الفحص البصري']];
  for(let k=0;k<NR;k++){const r=20+k,fc=k%2?'EFEFEF':'D9D9D9',d=rows[k];H(r,17);
    M(1,r,7,r,d?d.name:'',{fill:fc,border:true,size:9,shrink:true});
    ['critical','major','minor'].forEach((c,j)=>M(8+j,r,8+j,r,d&&d[c]?d[c]:null,{fill:fc,border:true,h:'center',size:10}));
    const p=P[k];M(12,r,14,r,p?L(p[1],p[2]):'',{fill:fc,border:true,size:9});M(15,r,16,r,p&&i.props[p[0]]==='yes'?'√':'',{fill:fc,border:true,h:'center',size:12});M(17,r,18,r,p&&i.props[p[0]]==='no'?'√':'',{fill:fc,border:true,h:'center',size:12})}
  H(TOTROW,17);M(1,TOTROW,7,TOTROW,L('Defect Total','الإجمالي'),{fill:'D9D9D9',border:true,h:'right'});
  ['H','I','J'].forEach((cl,j)=>M(8+j,TOTROW,8+j,TOTROW,{formula:`SUM(${cl}20:${cl}${TOTROW-1})`,result:tot(SEV[j])},{fill:'D9D9D9',border:true,h:'center',size:10}));
  M(12,TOTROW,14,TOTROW,'',{fill:'D9D9D9',border:true});M(15,TOTROW,16,TOTROW,'',{fill:'D9D9D9',border:true});M(17,TOTROW,18,TOTROW,'',{fill:'D9D9D9',border:true});
  /* result */
  const RB=TOTROW+2;H(TOTROW+1,8);H(RB,20);M(1,RB,18,RB,'• '+L('Inspection Result','نتيجة الفحص'),{fill:BL,color:W,size:10,h:'center'});H(RB+1,18);H(RB+2,20);
  const ok=A&&A.authoritative&&(i.history||[]).some(x=>String(x.action).startsWith('auto_'));
  const guard='OR(J14=0,N14=0,R14=0)';
  const passF=`IF(${guard},"",IF(AND(J16<=J15,N16<=N15,R16<=R15),"✔",""))`,failF=`IF(${guard},"",IF(OR(J16>J15,N16>N15,R16>R15),"✔",""))`;
  const box=(c1,c2,t,fc,tick)=>{M(c1,RB+1,c2,RB+1,t,{fill:fc,color:W,size:10,h:'center'});M(c1,RB+2,c2,RB+2,tick===undefined?'':tick,{fill:fc,color:'000000',size:14,h:'center'})};
  box(2,4,L('PASS','ناجح'),'548235',ok?{formula:passF,result:out==='pass'?'✔':''}:(out==='pass'?'✔':''));
  box(8,11,L('FAIL','مرفوض'),RED,ok?{formula:failF,result:out==='fail'?'✔':''}:(out==='fail'?'✔':''));
  box(14,17,L('PENDING','معلّق'),'BF9000',out==='pending'?'✔':'');
  H(RB+3,18);
  /* comment + inspector */
  const c0=RB+4,cl=String(i.comment||'').split('\n');
  H(c0,22);M(1,c0,10,c0,L('Comment','تعليق'),{fill:'595959',color:W,size:11,h:'center',border:true});
  for(let k=1;k<=6;k++){H(c0+k,k<3?24:18);M(1,c0+k,10,c0+k,k<6?(cl[k-1]||''):cl.slice(5).join(' '),{border:false,fill:W,size:9,bold:false,shrink:true});for(let cc=1;cc<=10;cc++){const cell=ws.getCell(c0+k,cc);cell.border={left:cc===1?th:undefined,right:cc===10?th:undefined,top:k===1?th:undefined,bottom:k===6?th:undefined}}}
  M(13,c0,15,c0+2,'',{fill:W,border:true});M(16,c0,18,c0+2,L('Inspector','المفتش'),{fill:'595959',color:W,size:12,h:'center',border:true});
  M(13,c0+3,14,c0+3,L('Name:','الاسم:'),{fill:W,border:true,size:10});M(15,c0+3,18,c0+3,i.inspectorName,{fill:W,border:true,color:'000080',h:'center',size:10,shrink:true});
  M(13,c0+4,18,c0+4,'',{fill:W,border:true});M(13,c0+5,14,c0+5,L('From:','من:'),{fill:W,border:true,size:10});M(15,c0+5,18,c0+5,S.settings.fromText||S.settings.factoryName,{fill:W,border:true,u:true,h:'center',size:10,shrink:true});M(13,c0+6,18,c0+6,'',{fill:W,border:true});
  const avW=COLPX*3-4,avH=Math.round((22+24+24)*96/72)-4;
  const avId=wb.addImage({base64:await cropCover(setOf(i).avatar||DEF_AVATAR,avW,avH),extension:'jpeg'});ws.addImage(avId,{tl:{col:12,row:c0-1},br:{col:15,row:c0+2},editAs:'twoCell'});
  let row=c0+8;const breaks=[c0+6];
  /* photo pages: header + 5 rows x 3 photos, 36 rows per page like the factory sheet */
  const blocks=[[1,6],[8,12],[14,18]];
  async function photoPages(title,list,cap){
    for(let k=0;k<list.length;k+=15){const page=list.slice(k,k+15);H(row,24);M(1,row,18,row,title,{fill:BL,color:W,size:14,h:'center'});row++;
      for(let rr=0;rr<5;rr++){const its=page.slice(rr*3,rr*3+3);if(!its.length)break;
        for(let j=0;j<6;j++)H(row+j,ROWPT);H(row+6,16);
        for(let b=0;b<its.length;b++){const [c1,c2]=blocks[b],it=its[b],w=(c2-c1+1)*COLPX-2,h=Math.round(6*ROWPT*96/72)-2;
          M(c1,row,c2,row+5,'',{border:true,fill:W});const t=M(c1,row+6,c2,row+6,'',{border:true,size:8,fill:W,shrink:true});if(it){t.value=cap(it);
          const id=wb.addImage({base64:await cropCover(it.p,w,h),extension:'jpeg'});ws.addImage(id,{tl:{col:c1-1,row:row-1},br:{col:c2,row:row+5},editAs:'twoCell'})}}
        row+=7}
      breaks.push(row-1)}}
  const photos=padPages(mapDefPhotos(i),setOf(i).minDefPages??2);
  await photoPages(L('Photos of Defects','صور العيوب'),photos,x=>({richText:[{text:x.name+' ',font:{name:'Calibri',size:8,bold:true}},...(x.sev?[{text:'('+L(...sevL[x.sev])+')',font:{name:'Calibri',size:8,color:{argb:'FFF5A800'}}}]:[])]}));
  await photoPages(L('Photos Presenting The Actual Item','صور المنتج الفعلي'),padPages((i.itemPhotos||[]).map(x=>({p:x.p,cap:x.cap||''})),setOf(i).minItemPages??0),x=>x.cap||'');
  if(i.measOn){const logoX=wb.addImage({base64:S.settings.logo||DEF_LOGO,extension:'jpeg'}),nv=v=>(v!==''&&v!=null&&!isNaN(+v))?+v:(v||'');
    for(const k of measKinds(i.garmentType)){const blocks=(i.meas&&i.meas[k])||[],per=k==='trousers'?5:4;
      for(let st=0;st<Math.max(blocks.length,1);st+=per){
        for(let q=0;q<3;q++)H(row+q,15);ws.addImage(logoX,{tl:{col:0.08,row:row-1+0.1},ext:{width:38,height:44},editAs:'oneCell'});
        if(!S.settings.logo)[0,1,2].forEach(q=>M(2,row+q,4,row+q,words.length>1?(words[q]||'').split('').join(' '):(q===0?S.settings.factoryName:''),{size:8,color:'2E75B6'}));row+=3;
        H(row,22);M(1,row,18,row,L('MEASUREMENT REPORT','تقرير المقاسات'),{size:14});row++;H(row,6);row++;
        const bx=(c1,c2,c3,c4,data)=>data.forEach(([a,b],q)=>{H(row+q,22);M(c1,row+q,c2,row+q,a,{border:true,fill:W,size:8,wrap:true});M(c3,row+q,c4,row+q,b,{border:true,fill:W,size:9,h:'center',shrink:true})});
        bx(1,2,3,5,[[L('Customer','العميل'),i.customer],[L('Po Customer','PO العميل'),i.poCustomer],[L('Model','الموديل'),i.model]]);
        bx(7,8,9,10,[[L('Item','الصنف'),gName(i.garmentType).toUpperCase()],[L('Style','الستايل'),i.style],[L('Sales order','أمر البيع'),nv(i.salesOrder||i.orderNo)]]);
        bx(12,13,14,14,[[L('No.Of Samples Measured','عدد العينات المقاسة'),nv(i.measSamples)],[L('Number Of Size','عدد المقاسات'),nv(i.measSizes||autoSizes(i))],[L('Color','اللون'),i.color]]);
        bx(16,16,17,18,[[L('Date','التاريخ'),fmtDate(i.date)],[L('Order No','رقم الطلبية'),nv(i.orderNo)],[L('Inspector','المفتش'),i.inspectorName]]);
        row+=3;H(row,10);row++;
        for(const b of blocks.slice(st,st+per)){H(row,22);const dg=M(1,row,1,row,'',{border:true,fill:W});dg.border=Object.assign({},bd,{diagonal:{up:true,down:false,style:'thin',color:{argb:'FF000000'}}});
          M(2,row,2,row,'Tol +',{border:true,fill:W,size:8,h:'center'});M(3,row,3,row,'Tol -',{border:true,fill:W,size:8,h:'center'});
          let c=4;MG.forEach((n,g)=>{M(c,row,c+n-1,row,b.heads[g]||'',{border:true,fill:W,size:9,h:'center',shrink:true});c+=n});row++;
          for(const r of b.rows){H(row,22);M(1,row,1,row,r.name,{border:true,fill:W,size:9,shrink:true});M(2,row,2,row,nv(r.tp),{border:true,fill:W,h:'center',size:9});M(3,row,3,row,nv(r.tm),{border:true,fill:W,h:'center',size:9});
            for(let q=0;q<15;q++){const bad=measOutOfTolerance(b,r,q);M(4+q,row,4+q,row,nv(r.c[q]),{border:true,fill:bad?'FF0000':W,color:bad?'FFFFFF':'000000',h:'center',size:9,bold:bad})}row++}
          H(row,10);row++}
        breaks.push(row-1)}}}
  const last=Math.max(row-1,c0+6);breaks.pop();breaks.forEach(r=>ws.getRow(r).addPageBreak());
  ws.pageSetup={paperSize:9,orientation:'portrait',fitToPage:true,fitToWidth:1,fitToHeight:0,horizontalCentered:true,margins:{left:.4,right:.4,top:.4,bottom:.4,header:.2,footer:.2},printArea:`A1:R${last}`};
  const buf=await wb.xlsx.writeBuffer();return new Blob([buf],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})}

/* ---------- A4 PDF export for any data page (added 19 Nov 2026) ---------- */
const PAGE_PDF_ROUTES=['','archive','reports','library','aql'];
/* logo + factory name + page title at the top of every page (same look as the inspection report) */
function pageHead(){const a=ROUTE.split('/')[1]||'';if(a==='report')return null;const nav=NAV.find(n=>n[0]==='#/'+a);
 return h('div',{class:'pghead'},cmpLogo(),nav?h('div',{class:'pghead-t'},L(nav[2],nav[3])):null)}
function pagePdfBar(){const a=ROUTE.split('/')[1]||'';if(!PAGE_PDF_ROUTES.includes(a))return null;const nav=NAV.find(n=>n[0]==='#/'+a)||NAV[0];
 return h('div',{class:'noprint',style:'margin-bottom:10px'},pdfActions(()=>makePagePdf(L(nav[2],nav[3])),()=>pdfJoin(['AQL Inspection',nav[2],pdfStamp()])+'.pdf',{after:()=>audit('page_pdf_exported',null,{page:nav[2]})}))}
async function pageToPdf(btn,title,en){const t=btn.textContent;btn.disabled=true;btn.textContent=L('Preparing…','جارٍ التجهيز…');
 try{const d=new Date(),p=n=>String(n).padStart(2,'0');const blob=await makePagePdf(title);cmpSaveBlob(blob,pdfJoin(['AQL Inspection',en,pdfStamp()])+'.pdf');await audit('page_pdf_exported',null,{page:en})}
 catch(e){alert(L('Export failed: ','فشل التصدير: ')+(e&&e.message||e))}finally{btn.disabled=false;btn.textContent=t}}
async function makePagePdf(title){
 if(!window.jspdf||!window.html2canvas)throw new Error('PDF library missing');
 const view=document.getElementById('view');if(!view)throw new Error('Nothing to export');
 try{await document.fonts.ready}catch(e){}
 const scale=Math.max(.8,Math.min(2,26000/Math.max(1,view.scrollHeight)));let cuts=[],cssW=794;
 const canvas=await window.html2canvas(view,{scale,backgroundColor:'#ffffff',useCORS:true,logging:false,windowWidth:794,
  onclone:(doc)=>{const v=doc.getElementById('view');if(!v)return;doc.querySelectorAll('.pghead').forEach(n=>n.remove());
   doc.querySelectorAll('.dashpage>.setsec').forEach(n=>n.remove());doc.querySelectorAll('.dash-print').forEach(n=>{n.style.display='block'});
   doc.querySelectorAll('.noprint,button,.btn,input[type=file]').forEach(n=>n.remove());
   doc.querySelectorAll('input,textarea').forEach(n=>{if(!n.value&&n.type!=='checkbox'&&n.type!=='radio')n.remove()});doc.querySelectorAll('select').forEach(n=>{if(n.selectedIndex<=0)n.remove()});
   const d=new Date(),logo=h('img',{class:'rlogo',src:S.settings.logo||DEF_LOGO});
   const factoryWords=String(S.settings.factoryName||'').toUpperCase().split(/\s+/).filter(Boolean);
   const factoryHeader=h('div',{class:'rlh',style:'margin-bottom:8px'},logo,ownLogo()?null:h('div',{class:'rlogotxt'},factoryWords.map(w=>h('div',{},w))));
   const reportMeta=h('div',{style:'border-bottom:2px solid #0e7490;padding:0 0 8px;margin:0 0 12px'},h('div',{style:'font-weight:800;font-size:15px'},title),h('div',{style:'font-size:11px;color:#555;margin-top:3px'},d.toLocaleDateString()+' '+d.toLocaleTimeString().slice(0,5)));
   v.prepend(factoryHeader,reportMeta);
   v.style.background='#fff';v.style.padding='14px';v.style.maxWidth='none';v.style.width='794px';v.style.boxSizing='border-box';
   const top=v.getBoundingClientRect().top;cssW=v.getBoundingClientRect().width||794;
   cuts=[...v.querySelectorAll(':scope > *, .stack > *, .list > *, .card, tbody > tr, .item, .item2, .grid > *')].map(n=>Math.round(n.getBoundingClientRect().bottom-top)).filter(y=>y>0);}});
 const W=canvas.width,H=canvas.height,pageH=Math.floor(W*277/190),cs=[...new Set(cuts.map(y=>Math.round(y*scale)))].sort((a,b)=>a-b);
 const pdf=new window.jspdf.jsPDF({unit:'mm',format:'a4',orientation:'portrait',compress:true}),ranges=[];let s=0;
 while(s<H-2){let e=Math.min(H,s+pageH);if(e<H){const c=cs.filter(y=>y>s+pageH*.5&&y<=e).pop();if(c)e=c}ranges.push([s,e]);s=e}
 ranges.forEach(([a,b],k)=>{const sl=document.createElement('canvas');sl.width=W;sl.height=b-a;const x=sl.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,W,b-a);x.drawImage(canvas,0,a,W,b-a,0,0,W,b-a);
  if(k)pdf.addPage();pdf.addImage(sl.toDataURL('image/jpeg',.92),'JPEG',10,10,190,(b-a)*190/W,undefined,'FAST');pdf.setFontSize(8);pdf.setTextColor(120);pdf.text((k+1)+' / '+ranges.length,105,291,{align:'center'})});
 return pdf.output('blob')}

async function makePdf(i,opt){if(!window.jspdf||!window.html2canvas)throw new Error('PDF library missing');
  const pdf=new window.jspdf.jsPDF({unit:'mm',format:'a4',orientation:'portrait',compress:true});const stage=h('div',{class:'stage',style:'position:fixed;left:-12000px;top:0;width:794px'});document.body.append(stage);
  try{const pages=reportPages(i,undefined,opt);for(let k=0;k<pages.length;k++){stage.replaceChildren(pages[k]);fitPages(pages[k]);try{await document.fonts.load("700 12px CalibriX");await document.fonts.load("400 12px CalibriX");await document.fonts.ready}catch(e){}await new Promise(r=>setTimeout(r,80));
    const c=await window.html2canvas(pages[k],{scale:3,backgroundColor:'#ffffff',useCORS:true,logging:false});if(k)pdf.addPage();pdf.addImage(c.toDataURL('image/jpeg',.93),'JPEG',0,0,210,297,undefined,'FAST')}}
  finally{stage.remove()}try{pdf.setProperties({title:reportFileBase(i),subject:i.inspectionKind==='sample'?'Sample Inspection Report':i.inspectionKind==='line'?'Line Inspection Report':'AQL Inspection Report'})}catch(e){}try{const kw=await pdfEmbed(i);if(kw)pdf.setProperties({keywords:kw})}catch(e){}return pdf.output('blob')}
function vReport(){const id=ROUTE.split('/')[2],i=S.ins.find(x=>x.id===id);if(!i||(!isMgr()&&!mine(i)))return h('div',{class:'card empty'},h('h2',{},L('Inspection not found','الفحص غير موجود')));
  const z=Math.min(1,(innerWidth-(innerWidth>=900?300:24))/794);const pages=reportPages(i);pages.forEach(p=>p.style.zoom=z);setTimeout(()=>pages.forEach(fitPage),0);
  const resultSuffix=['approved','rejected'].includes(i.status)?(i.result==='accepted'?'PASS':'FAIL'):'PENDING';
  const fname=reportFileName(i);document.title=reportFileBase(i);
  const run=async(b,fn)=>{const t=b.textContent;b.disabled=true;b.textContent=L('Preparing…','جارٍ التجهيز…');try{await fn()}catch(e){alert(L('Export failed: ','فشل التصدير: ')+(e&&e.message||e))}b.disabled=false;b.textContent=t};
  const dl=(blob,nm)=>{const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=nm||fname;document.body.append(a);a.click();a.remove()};
  return h('div',{},h('div',{class:'rtools noprint'},
    pdfActions(()=>makePdf(i),()=>fname,{after:async(k,how)=>{await dlmMark([i],how);await audit(k==='dl'?'report_pdf_downloaded':'report_pdf_shared',i.id);render()}}),h('div',{style:'flex:1 1 100%'},dlmChip(i)),
    h('button',{class:'btn',onClick:e=>run(e.currentTarget,async()=>{dl(await makeXlsx(i),fname.replace(/\.pdf$/,'.xlsx'));await audit('report_xlsx_downloaded',i.id)})},'📊 '+L('Download Excel','تحميل Excel')),h('button',{class:'btn',onClick:()=>pdfPrint(reportFileBase(i))},'🖨 '+L('Print','طباعة')),(isMgr()&&['approved','rejected'].includes(i.status)?h('button',{class:'btn',onClick:()=>reopenIns(i)},'🔓 '+L('Reopen for correction','إعادة فتح للتصحيح')):null),(isMgr()&&i.orderNo?h('a',{class:'btn',href:'#/compare/'+encodeURIComponent(i.orderNo)},'⚖️ '+L('Compare with customer report','مقارنة مع تقرير العميل')):null),h('a',{class:'btn',href:'#/i/'+i.id},L('Open record','فتح السجل'))),
    !isLineLike(i)?opFileCard(i,async p=>{await opFileStore(i.id,p);render()},async()=>{cmpSaveBlob(await makePdf(i,{internal:true}),fname.replace(/\.pdf$/i,'')+'_INTERNAL.pdf');await audit('report_internal_pdf_downloaded',i.id)}):null,
    h('div',{class:'rwrap'},pages))}
/* ---------- members, sign-in, manager panel (this device only) ---------- */
const hash53=(str,seed=0)=>{let h1=0xdeadbeef^seed,h2=0x41c6ce57^seed;for(let i=0,ch;i<str.length;i++){ch=str.charCodeAt(i);h1=Math.imul(h1^ch,2654435761);h2=Math.imul(h2^ch,1597334677)}h1=Math.imul(h1^(h1>>>16),2246822507)^Math.imul(h2^(h2>>>13),3266489909);h2=Math.imul(h2^(h2>>>16),2246822507)^Math.imul(h1^(h1>>>13),3266489909);return(4294967296*(2097151&h2)+(h1>>>0)).toString(16)};
const fbHash=(pin,salt)=>'f'+hash53(salt+':'+pin)+hash53(salt+':'+pin,7);
async function pinHash(pin,salt){try{if(window.crypto&&crypto.subtle){const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(salt+':'+pin));return[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('')}}catch(e){}return fbHash(pin,salt)}
async function verifyPin(m,pin){return(await pinHash(pin,m.salt))===m.hash||fbHash(pin,m.salt)===m.hash}
const saveMembers=()=>DB.put('kv',{id:'members',items:S.members});
const mgrCount=()=>S.members.filter(m=>m.role==='manager'&&m.active).length;
async function addMember(name,role,pin){const salt=uid(8),m={id:'m_'+uid(8),name,role,salt,hash:await pinHash(pin,salt),active:true,createdAt:Date.now()};S.members.push(m);await saveMembers();return m}
async function startSession(m,remember){S.me=m;SS.set('meId',m.id);if(remember)LS.set('meId',m.id);else LS.del('meId');ROUTE=isMgr()?'#/':'#/new';try{history.replaceState(null,'',ROUTE)}catch(e){}await route()}
function signOut(){SS.del('meId');LS.del('meId');S.me=null;D=null;dirty=false;render()}
const langBtn=()=>h('button',{class:'btn s',onClick:()=>{switchLang()}},S.lang==='en'?'العربية':'English');
const pinOk=p=>/^\d{4,8}$/.test(p||'');
function vSetup(){const nm=h('input',{placeholder:L('Your full name','اسمك الكامل'),autocomplete:'off'}),p1=h('input',{type:'password',inputmode:'numeric',maxlength:8,placeholder:L('PIN (4–8 digits)','رقم سري (4–8 أرقام)')}),p2=h('input',{type:'password',inputmode:'numeric',maxlength:8,placeholder:L('Repeat the PIN','أعد كتابة الرقم السري')}),msg=h('p',{class:'err'});
  return h('div',{class:'auth-wrap'},h('div',{class:'auth-visual'},h('img',{src:'./images/aql-login-inspector.png',alt:'AQL Inspection quality inspector'})),h('div',{class:'card form auth-card',style:'max-width:460px;width:100%'},h('div',{class:'row',style:'justify-content:space-between;align-items:center'},h('h2',{style:'margin:0'},L('Create the manager account','إنشاء حساب المدير')),h('div',{class:'row'},themeButton(),langBtn())),
    h('p',{class:'hint'},L('The manager adds or removes members, manages the AQL plan, defects and settings, and sees the dashboard. Sign-in protects this device only; it is not a replacement for a server.','المدير يضيف الأعضاء ويحذفهم ويدير خطة AQL والعيوب والإعدادات ويرى لوحة المعلومات. الدخول يحمي هذا الجهاز فقط وليس بديلاً عن خادم.')),nm,p1,p2,msg,
    h('button',{class:'btn p',onClick:async()=>{if(nm.value.trim().length<2)return msg.textContent=L('Enter your name.','أدخل اسمك.');if(!pinOk(p1.value))return msg.textContent=L('PIN must be 4–8 digits.','الرقم السري 4–8 أرقام.');if(p1.value!==p2.value)return msg.textContent=L('The PINs do not match.','الرقمان غير متطابقين.');
      const m=await addMember(nm.value.trim(),'manager',p1.value);await audit('member_created',m.id);await startSession(m,true)}},L('Create and sign in','إنشاء ودخول'))))}
function vLogin(){const act=S.members.filter(m=>m.active),sel=h('select',{},act.map(m=>h('option',{value:m.id},m.name+' — '+(m.role==='manager'?L('Manager','مدير'):L('Inspector','مفتش'))))),pin=h('input',{type:'password',inputmode:'numeric',maxlength:8,placeholder:L('PIN','الرقم السري')}),rem=h('input',{type:'checkbox'}),msg=h('p',{class:'err'});
  const go1=async()=>{const m=S.members.find(x=>x.id===sel.value);if(m&&await verifyPin(m,pin.value)){await audit('sign_in',m.id);await startSession(m,rem.checked)}else msg.textContent=L('Wrong PIN.','الرقم السري غير صحيح.')};
  pin.addEventListener('keydown',e=>{if(e.key==='Enter')go1()});
  return h('div',{class:'auth-wrap'},h('div',{class:'auth-visual'},h('img',{src:'./images/aql-login-inspector.png',alt:'AQL Inspection quality inspector'})),h('div',{class:'card form auth-card',style:'max-width:460px;width:100%'},h('div',{class:'row',style:'justify-content:space-between;align-items:center'},h('h2',{style:'margin:0'},'MEYAR'),h('div',{class:'row'},themeButton(),langBtn())),h('p',{class:'hint'},S.settings.factoryName),sel,pin,
    h('label',{class:'chk'},rem,L('Stay signed in on this device','ابقَ مسجلاً على هذا الجهاز')),msg,h('button',{class:'btn p',onClick:go1},L('Sign in','دخول')),
    h('button',{class:'lnk',onClick:async()=>{if(prompt(L('This removes ALL members (inspections are kept). Type RESET to continue:','سيحذف كل الأعضاء (تبقى الفحوصات). اكتب RESET للمتابعة:'))==='RESET'){S.members=[];await saveMembers();signOut()}}},L('Forgot the manager PIN?','نسيت الرقم السري للمدير؟'))))}
function customerList(){const seen=new Map();[...custNames(),...S.ins.map(i=>String(i.customer||'').trim())].filter(Boolean).forEach(n=>{const k=norm(n);if(!seen.has(k))seen.set(k,n)});return[...seen.values()].sort((a,b)=>a.localeCompare(b))}
function inspectorList(){return[...new Set([...S.members.filter(m=>m.active).map(m=>m.name),...S.ins.map(i=>i.inspectorName)].filter(Boolean))].sort((a,b)=>a.localeCompare(b))}
function vMembers(){const nm=h('input',{placeholder:L('Full name','الاسم الكامل'),autocomplete:'off'}),pin=h('input',{type:'password',inputmode:'numeric',maxlength:8,placeholder:L('PIN (4–8 digits)','رقم سري (4–8 أرقام)')}),role=h('select',{},h('option',{value:'inspector'},L('Inspector','مفتش')),h('option',{value:'manager'},L('Manager','مدير'))),msg=h('p',{class:'err'});
  const roleName=r=>r==='manager'?L('Manager','مدير'):L('Inspector','مفتش');
  return h('div',{class:'card form'},h('h3',{},L('Members','الأعضاء')),
    S.members.map(m=>{const me=m.id===S.me.id;return h('div',{class:'row wrap item2'},h('div',{style:'flex:1;min-width:140px'},h('b',{},m.name),h('div',{class:'hint'},roleName(m.role)+(m.active?'':' · '+L('inactive','معطّل'))+(me?' · '+L('you','أنت'):''))),
      h('button',{class:'btn s',onClick:async()=>{const v=prompt(L('New PIN (4–8 digits):','رقم سري جديد (4–8 أرقام):'));if(v==null)return;if(!pinOk(v))return alert(L('PIN must be 4–8 digits.','الرقم السري 4–8 أرقام.'));m.salt=uid(8);m.hash=await pinHash(v,m.salt);await saveMembers();await audit('member_pin_reset',m.id);alert(L('PIN changed.','تم تغيير الرقم السري.'))}},L('Reset PIN','تغيير الرقم'))
      ,me?null:[h('select',{value:m.role,onChange:async e=>{if(m.role==='manager'&&e.target.value!=='manager'&&mgrCount()<2){alert(L('At least one manager is required.','يلزم مدير واحد على الأقل.'));return render()}m.role=e.target.value;await saveMembers();await audit('member_role',m.id,{role:m.role});render()}},h('option',{value:'inspector'},L('Inspector','مفتش')),h('option',{value:'manager'},L('Manager','مدير'))),
        h('button',{class:'btn s',onClick:async()=>{if(m.active&&m.role==='manager'&&mgrCount()<2)return alert(L('At least one active manager is required.','يلزم مدير نشط واحد على الأقل.'));m.active=!m.active;await saveMembers();await audit('member_active',m.id,{active:m.active});render()}},m.active?L('Deactivate','تعطيل'):L('Activate','تفعيل')),
        h('button',{class:'btn s d',onClick:async()=>{if(m.role==='manager'&&mgrCount()<2)return alert(L('At least one manager is required.','يلزم مدير واحد على الأقل.'));if(!confirm(L('Remove '+m.name+'? Their saved inspections are kept.','حذف '+m.name+'؟ تبقى فحوصاته المحفوظة.')))return;S.members=S.members.filter(x=>x.id!==m.id);await saveMembers();await audit('member_removed',m.id,{name:m.name});render()}},'🗑 '+L('Remove','حذف'))]) }),
    h('div',{class:'item2'},h('b',{},L('Add a member','إضافة عضو')),h('div',{class:'form',style:'margin-top:6px'},nm,pin,role,msg,
      h('button',{class:'btn p',onClick:async()=>{const n=nm.value.trim();if(n.length<2)return msg.textContent=L('Enter the name.','أدخل الاسم.');if(S.members.some(m=>norm(m.name)===norm(n)))return msg.textContent=L('This name already exists.','هذا الاسم موجود بالفعل.');if(!pinOk(pin.value))return msg.textContent=L('PIN must be 4–8 digits.','الرقم السري 4–8 أرقام.');
        const m=await addMember(n,role.value,pin.value);await audit('member_added',m.id,{name:n,role:m.role});render()}},L('Add member','إضافة العضو')))))}
/* ===== العملاء: سجلات مشتركة (يضيفها ويعدّلها أي عضو، والمسح للمدير) ===== */
const custKey=n=>'cust_'+inspKey(n).slice(8);
const custRecs=()=>(S.custs||[]).filter(c=>!c.deleted).sort((a,b)=>String(a.name).localeCompare(String(b.name)));
const custNames=()=>custRecs().map(c=>c.name);
const custCanon=n=>{const v=String(n||'').trim(),r=(S.custs||[]).find(c=>!c.deleted&&norm(c.name)===norm(v));return r?r.name:v};
const msInC=(a,v)=>Array.isArray(a)?(!a.length||a.some(x=>norm(x)===norm(v))):(!a||norm(a)===norm(v));
async function custSave(rec){rec.updatedAt=Date.now();rec.updatedBy=(S.me&&S.me.name)||'';await DB.put('kv',rec);const i=(S.custs||[]).findIndex(x=>x.id===rec.id);if(i>=0)S.custs[i]=rec;else(S.custs=S.custs||[]).push(rec);try{cloudAuto(true)}catch(e){}}
async function custAdd(name){name=String(name||'').trim();if(!name)return{ok:false,msg:L('Enter a name.','اكتب الاسم.')};
 const dup=(S.custs||[]).find(c=>norm(c.name)===norm(name));
 if(dup&&!dup.deleted)return{ok:false,msg:L('Already in the list.','موجود بالفعل في القائمة.'),rec:dup};
 if(dup&&dup.deleted){dup.deleted=false;dup.name=name;await custSave(dup);return{ok:true,rec:dup}}
 let id=custKey(name);if((S.custs||[]).some(c=>c.id===id))id=id+'_'+uid(3);
 const rec={id,name,deleted:false,createdAt:Date.now(),createdBy:(S.me&&S.me.name)||''};await custSave(rec);return{ok:true,rec}}
async function custDelete(rec){rec.deleted=true;rec.deletedAt=Date.now();await custSave(rec)}
async function custMigrate(kv){S.custs=kv.filter(x=>String(x.id).startsWith('cust_'));
 for(const n of(S.lists.customers||[])){const v=String(n||'').trim();if(!v||S.custs.some(c=>norm(c.name)===norm(v)))continue;const rec={id:custKey(v),name:v,deleted:false,createdAt:Date.now(),createdBy:'',updatedAt:0};await DB.put('kv',rec);S.custs.push(rec)}}
function csPick(cur,onPick){
 const ov=h('div',{class:'msov'}),list=h('div',{class:'mslist'});let q='';
 const close=()=>{ov.remove();document.removeEventListener('keydown',esc)},esc=e=>{if(e.key==='Escape')close()},choose=v=>{close();onPick(v)};
 const draw=()=>{const items=custRecs().filter(c=>!q||norm(c.name).includes(norm(q))),exact=custRecs().some(c=>norm(c.name)===norm(q));
  list.replaceChildren(...[(q.trim()&&!exact)?h('button',{type:'button',class:'msrow cs-add',onClick:async()=>{const r=await custAdd(q);if(r.rec)choose(r.rec.name)}},'＋ '+L('Add “'+q.trim()+'”','إضافة «'+q.trim()+'»')):null,...items.map(c=>h('button',{type:'button',class:'msrow'+(c.name===cur?' on':''),onClick:()=>choose(c.name)},c.name)),(!items.length&&!q.trim())?h('p',{class:'hint',style:'padding:10px'},L('No customers yet. Type a name to add one.','لا يوجد عملاء بعد. اكتب اسماً لإضافته.')):null].filter(Boolean))};
 const search=h('input',{placeholder:L('Search or type a new customer…','ابحث أو اكتب اسم عميل جديد…'),onInput:e=>{q=e.target.value;draw()}});
 ov.append(h('div',{class:'mssheet'},h('div',{class:'row'},h('b',{style:'flex:1;font-size:17px'},L('Customer','العميل')),h('button',{type:'button',class:'btn s',onClick:close},'✕')),search,list));
 ov.addEventListener('click',e=>{if(e.target===ov)close()});document.addEventListener('keydown',esc);document.body.append(ov);draw();setTimeout(()=>search.focus(),50)}
/* ===== بيانات العميل: جدول الأصناف/الأوردرات + الاستيراد من Excel + التعبئة التلقائية في الفحص (v26) ===== */
const CI_FIELDS=[['garmentType','Item','الصنف'],['style','Style','الستايل'],['model','Model','الموديل'],['color','Color','اللون'],['orderQty','Quantity','الكمية'],['poCustomer','PO Customer','PO العميل'],['salesOrder','Sales order','أمر البيع']];
const CI_HDR={garmentType:['item','الصنف','صنف','garment','garmenttype','type','نوع القطعة','القطعة','قطعة','المنتج'],style:['style','الستايل','ستايل','style no','style number'],model:['model','الموديل','موديل','model no'],color:['color','colour','اللون','لون'],orderQty:['quantity','qty','الكمية','كمية','order qty','order quantity','العدد'],poCustomer:['po customer','po','po no','po number','po num','po العميل','رقم po','purchase order','رقم الطلبية'],salesOrder:['sales order','so','so no','sales order no','أمر البيع','امر البيع','أمر بيع','امر بيع']};
const CI_SYN={jacket:['jacket','جاكيت','جاكت','blazer','بليزر'],trousers:['trousers','trouser','pants','pant','بنطلون','بنطال'],vest:['vest','waistcoat','veste','فيست','صديري'],shorts:['shorts','short','شورت','شورتات'],suit:['suit','suits','بدلة','بدله','طقم']};
const ciGarment=v=>{const n=norm(v);if(!n)return'';for(const g of GT)if((CI_SYN[g]||[]).some(x=>norm(x)===n))return g;return''};
const ciRecs=c=>Array.isArray(c&&c.items)?c.items:[];
const ciKey=r=>[r.garmentType,r.style,r.model,r.color,r.poCustomer,r.salesOrder].map(norm).join('|');
const ciTitle=r=>[r.garmentType?gName(r.garmentType):'',r.style&&('Style '+r.style),r.model&&('Model '+r.model),r.color].filter(Boolean).join(' · ');
const ciSub=r=>[r.orderQty?L('Qty ','الكمية ')+r.orderQty:'',r.poCustomer?'PO '+r.poCustomer:'',r.salesOrder?L('SO ','أمر البيع ')+r.salesOrder:''].filter(Boolean).join(' · ');
const ciBlank=()=>({id:'ci_'+uid(6),garmentType:'',style:'',model:'',color:'',orderQty:'',poCustomer:'',salesOrder:''});
const xlText=v=>{if(v==null)return'';if(v instanceof Date)return v.toISOString().slice(0,10);if(typeof v==='object'){if(v.richText)return v.richText.map(x=>x.text).join('').trim();if('result'in v)return xlText(v.result);if(v.text!=null)return xlText(v.text);return''}return String(v).trim()};
async function ciReadXlsx(file){
  if(!window.ExcelJS)throw new Error(L('Excel library missing','مكتبة Excel غير محمّلة'));
  const wb=new ExcelJS.Workbook();await wb.xlsx.load(await file.arrayBuffer());const ws=wb.worksheets[0];
  if(!ws)throw new Error(L('The file has no sheets.','الملف لا يحتوي على أوراق.'));
  const grid=[];ws.eachRow({includeEmpty:false},row=>{const a=[];row.eachCell({includeEmpty:true},(cell,cn)=>{a[cn-1]=xlText(cell.value)});grid.push(a)});
  let hi=-1,map=null;
  for(let r=0;r<Math.min(grid.length,12);r++){const m={};(grid[r]||[]).forEach((t,ci)=>{const n=norm(t);if(!n)return;for(const k in CI_HDR)if(!(k in m)&&CI_HDR[k].some(x=>norm(x)===n))m[k]=ci});
    if(Object.keys(m).length>=2&&Object.keys(m).length>(map?Object.keys(map).length:0)){hi=r;map=m}if(map&&Object.keys(map).length>=4)break}
  if(!map)throw new Error(L('Could not find the column titles (Style, Model, Quantity…) in the first rows.','لم أجد عناوين الأعمدة (الستايل، الموديل، الكمية…) في أول صفوف الملف.'));
  const rows=[];let unknownG=0;
  for(let r=hi+1;r<grid.length;r++){const a=grid[r]||[],rec={};for(const k in map)rec[k]=String(a[map[k]]??'').trim();if(!Object.values(rec).some(Boolean))continue;
    if('garmentType'in rec){const g=ciGarment(rec.garmentType);if(rec.garmentType&&!g)unknownG++;rec.garmentType=g}rows.push(rec)}
  return{rows,unknownG,cols:Object.keys(map)}}
async function ciTemplate(){
  if(!window.ExcelJS)throw new Error(L('Excel library missing','مكتبة Excel غير محمّلة'));
  const wb=new ExcelJS.Workbook(),ws=wb.addWorksheet('Items');
  ws.columns=CI_FIELDS.map(([k,en])=>({header:en,key:k,width:22}));ws.getRow(1).font={bold:true};
  ws.addRow({garmentType:'Jacket',style:'ST-1001',model:'M-55',color:'Navy',orderQty:1200,poCustomer:'PO-12345',salesOrder:'SO-998'});
  archDl(new Blob([await wb.xlsx.writeBuffer()],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),'customer-items-template.xlsx')}
async function ciImport(c,rows){let add=0,upd=0;c.items=ciRecs(c).slice();
  for(const r of rows){const ex=c.items.find(x=>ciKey(x)===ciKey(r));if(ex){Object.assign(ex,r);upd++}else{c.items.push(Object.assign(ciBlank(),r));add++}}
  await custSave(c);return{add,upd}}
let CUS_V=null,CI_E=null;
function vCustItems(c){
  const msg=h('p',{class:'hint'});
  const back=h('div',{class:'libbar'},h('button',{type:'button',class:'btn',onClick:()=>{CUS_V=null;CI_E=null;render()}},'← '+L('Customers','العملاء')),h('b',{style:'flex:1;font-size:17px'},c.name));
  if(CI_E){const r=CI_E,em=h('p',{class:'err'});
    return h('div',{},back,h('div',{class:'card form'},h('h3',{},ciTitle(r)||L('New item','صنف جديد')),
      h('label',{},L('Item','الصنف'),h('select',{value:r.garmentType,onChange:e=>{r.garmentType=e.target.value}},h('option',{value:''},'—'),GT.map(g=>h('option',{value:g},gName(g))))),
      fld(L('Style','الستايل'),()=>r.style,v=>r.style=v),fld(L('Model','الموديل'),()=>r.model,v=>r.model=v),fld(L('Color','اللون'),()=>r.color,v=>r.color=v),
      fld(L('Quantity','الكمية'),()=>r.orderQty,v=>r.orderQty=v,{type:'number',min:0,inputmode:'numeric'}),
      fld(L('PO Customer','PO العميل'),()=>r.poCustomer,v=>r.poCustomer=v),fld(L('Sales order','أمر البيع'),()=>r.salesOrder,v=>r.salesOrder=v),em,
      h('div',{class:'row'},h('button',{type:'button',class:'btn p',onClick:async()=>{
          ['style','model','color','orderQty','poCustomer','salesOrder'].forEach(k=>{r[k]=String(r[k]??'').trim()});
          if(!(r.style||r.model||r.poCustomer||r.salesOrder)){em.textContent=L('Enter at least Style, Model, PO or Sales order.','اكتب على الأقل الستايل أو الموديل أو PO أو أمر البيع.');return}
          const arr=ciRecs(c).slice(),i=arr.findIndex(x=>x.id===r.id);if(i>=0)arr[i]=r;else arr.push(r);c.items=arr;await custSave(c);await audit('customer_items_saved',c.id);CI_E=null;render()}},L('Save','حفظ')),
        h('button',{type:'button',class:'btn',onClick:()=>{CI_E=null;render()}},L('Cancel','إلغاء')))))}
  const items=ciRecs(c),note=h('p',{class:'hint ci-msg'});
  const importBtn=h('button',{type:'button',class:'btn',onClick:e=>{const b=e.currentTarget,inp=document.createElement('input');inp.type='file';inp.accept='.xlsx';
    inp.onchange=async()=>{const f=inp.files&&inp.files[0];if(!f)return;const t=b.textContent;b.disabled=true;b.textContent='⏳ …';msg.className='hint';msg.textContent='';
      try{const d=await ciReadXlsx(f);if(!d.rows.length)throw new Error(L('No rows found under the titles.','لا توجد صفوف تحت العناوين.'));
        if(!confirm(L('Import '+d.rows.length+' row(s) into “'+c.name+'”? Existing rows with the same data are updated.','استيراد '+d.rows.length+' صف إلى «'+c.name+'»؟ الصفوف المطابقة الموجودة يتم تحديثها.')))throw new Error('');
        const r=await ciImport(c,d.rows);await audit('customer_items_imported',c.id,{add:r.add,upd:r.upd,file:f.name});
        CUS_V=c.id;render();const m=document.querySelector('#view .ci-msg');if(m)m.textContent='✔ '+L('Added '+r.add+', updated '+r.upd+'.','تمت إضافة '+r.add+' وتحديث '+r.upd+'.')+(d.unknownG?' '+L(d.unknownG+' row(s) have an unknown Item (left blank).','تنبيه: '+d.unknownG+' صف بصنف غير معروف (تُرك فارغاً).'):'')}
      catch(er){b.disabled=false;b.textContent=t;if(er&&er.message){msg.className='err';msg.textContent=er.message}}};inp.click()}},'📥 '+L('Import from Excel','استيراد من Excel'));
  const tplBtn=h('button',{type:'button',class:'btn',onClick:async e=>{const b=e.currentTarget;b.disabled=true;try{await ciTemplate()}catch(er){alert(er.message)}b.disabled=false}},'⬇ '+L('Excel template','قالب Excel'));
  const box=h('div',{class:'liblist'},...(items.length?items.map(r=>h('div',{class:'libitem'},h('div',{class:'libname'},h('b',{},ciTitle(r)||'—'),h('span',{class:'hint'},ciSub(r))),
      h('button',{type:'button',class:'btn s libedit','aria-label':L('Edit','تعديل'),onClick:()=>{CI_E=Object.assign({},r);render()}},'✏️'),
      h('button',{type:'button',class:'btn s d','aria-label':L('Delete','مسح'),onClick:async()=>{if(!confirm(L('Delete this row?','مسح هذا الصف؟')))return;c.items=ciRecs(c).filter(x=>x.id!==r.id);await custSave(c);await audit('customer_items_deleted',c.id);render()}},'🗑'))):[h('div',{class:'card empty'},h('h2',{},L('No data yet','لا توجد بيانات بعد')),h('p',{class:'hint'},L('Add rows by hand or import an Excel file.','أضف صفوفاً يدوياً أو استورد ملف Excel.')))]));
  return h('div',{},back,h('div',{class:'row wrap',style:'margin-top:10px'},h('button',{type:'button',class:'btn p',onClick:()=>{CI_E=ciBlank();render()}},'＋ '+L('Add item','إضافة صنف')),importBtn,tplBtn),
    note,msg,h('p',{class:'hint',style:'margin:6px 2px 0'},items.length+' '+L('rows','صف')+' · '+L('Excel titles: Item, Style, Model, Color, Quantity, PO Customer, Sales order (Arabic titles also work).','عناوين Excel: Item, Style, Model, Color, Quantity, PO Customer, Sales order (العناوين العربية تعمل أيضاً).')),box)}
/* inspection form: fill the header from a customer row; edited fields turn yellow */
const FILL_KEYS=['garmentType','model','style','poCustomer','salesOrder','orderQty','color'];
const custRecFor=n=>(S.custs||[]).find(c=>!c.deleted&&norm(c.name)===norm(n));
const fillEdited=k=>{const f=D&&D.fillSrc;return!!(f&&f.vals&&f.vals[k]!=null&&String(D[k]??'').trim()!==String(f.vals[k]).trim())};
function custFillApply(c,r){const vals={};FILL_KEYS.forEach(k=>{const v=String(r[k]??'').trim();if(v)vals[k]=v});
  if(FILL_KEYS.some(k=>k!=='garmentType'&&vals[k]&&String(D[k]??'').trim()&&String(D[k]).trim()!==vals[k])&&!confirm(L('Replace the data already typed in these fields?','استبدال البيانات المكتوبة في هذه الخانات؟')))return;
  FILL_KEYS.forEach(k=>{if(vals[k])D[k]=vals[k]});
  if(!String(D.orderNo||'').trim())D.orderNo=vals.poCustomer||vals.salesOrder||'';
  D.fillSrc={custId:c.id,itemId:r.id,vals};dirty=true;okMsg='';render()}
function custFillSheet(c){const ov=h('div',{class:'msov'}),list=h('div',{class:'mslist'});let q='';const close=()=>ov.remove();
  const draw=()=>{const items=ciRecs(c).filter(r=>!q||norm([r.garmentType?gName(r.garmentType):'',r.style,r.model,r.color,r.poCustomer,r.salesOrder].join(' ')).includes(norm(q)));
    list.replaceChildren(...(items.length?items.map(r=>h('button',{type:'button',class:'msrow',onClick:()=>{close();custFillApply(c,r)}},h('b',{},ciTitle(r)||'—'),h('div',{class:'hint'},ciSub(r)))):[h('p',{class:'hint',style:'padding:10px'},L('No match.','لا توجد نتائج.'))]))};
  const search=h('input',{placeholder:L('Search style, model, PO…','ابحث بالستايل أو الموديل أو PO…'),onInput:e=>{q=e.target.value;draw()}});
  ov.append(h('div',{class:'mssheet'},h('div',{class:'row'},h('b',{style:'flex:1;font-size:17px'},c.name),h('button',{type:'button',class:'btn s',onClick:close},'✕')),search,list));
  ov.addEventListener('click',e=>{if(e.target===ov)close()});document.body.append(ov);draw()}
let CUS_F={q:''},CUS_E=null;
function vCustomers(){
 if(CUS_E){const e=CUS_E,msg=h('p',{class:'err'});
  return h('div',{class:'card form'},h('h3',{},e.rec?e.rec.name:L('New customer','عميل جديد')),fld(L('Customer name','اسم العميل'),()=>e.name,v=>e.name=v),
   e.rec?h('p',{class:'hint'},L('Renaming does not change past inspections.','تغيير الاسم لا يغيّر الفحوصات القديمة.')):null,msg,
   h('div',{class:'row'},h('button',{class:'btn p',onClick:async()=>{const n=String(e.name||'').trim();if(!n){msg.textContent=L('Enter a name.','اكتب الاسم.');return}
     if(e.rec){const dup=(S.custs||[]).find(c=>c.id!==e.rec.id&&!c.deleted&&norm(c.name)===norm(n));if(dup){msg.textContent=L('Another customer has this name.','يوجد عميل آخر بنفس الاسم.');return}e.rec.name=n;await custSave(e.rec);await audit('customer_updated',e.rec.id)}
     else{const r=await custAdd(n);if(!r.ok){msg.textContent=r.msg;return}await audit('customer_added',r.rec.id)}
     CUS_E=null;render()}},L('Save','حفظ')),h('button',{class:'btn',onClick:()=>{CUS_E=null;render()}},L('Cancel','إلغاء'))))}
 if(CUS_V){const cc=(S.custs||[]).find(x=>x.id===CUS_V&&!x.deleted);if(cc)return vCustItems(cc);CUS_V=null;CI_E=null}
 const box=h('div',{class:'liblist'}),cnt=h('p',{class:'hint',style:'margin:6px 2px 0'});
 const used=n=>S.ins.filter(i=>!i.deletedAt&&norm(i.customer)===norm(n)).length;
 const missing=()=>{const have=new Set((S.custs||[]).map(c=>norm(c.name)));return[...new Set(S.ins.map(i=>String(i.customer||'').trim()).filter(Boolean))].filter(n=>!have.has(norm(n)))};
 const fill=()=>{const r=custRecs().filter(c=>!CUS_F.q||norm(c.name).includes(norm(CUS_F.q)));cnt.textContent=r.length+' '+L('customers','عميل');
  box.replaceChildren(...(r.length?r.map(c=>h('div',{class:'libitem'},h('div',{class:'libname'},h('b',{},c.name),h('span',{class:'hint'},used(c.name)+' '+L('inspections','فحص'))),
    h('button',{type:'button',class:'btn s',onClick:()=>{CUS_V=c.id;CI_E=null;render()}},'📋 '+L('Data','البيانات')+' ('+ciRecs(c).length+')'),
     h('button',{type:'button',class:'btn s libedit','aria-label':L('Edit','تعديل'),onClick:()=>{CUS_E={rec:c,name:c.name};render()}},'✏️'),
    isMgr()?h('button',{type:'button',class:'btn s d','aria-label':L('Delete','مسح'),onClick:async()=>{if(!confirm(L('Delete “'+c.name+'”? Past inspections keep the name.','مسح «'+c.name+'»؟ الفحوصات القديمة تحتفظ بالاسم.')))return;await custDelete(c);await audit('customer_deleted',c.id);render()}},'🗑 '+L('Delete','مسح')):null)):[h('div',{class:'card empty'},h('h2',{},L('No customers yet','لا يوجد عملاء بعد')),h('p',{class:'hint'},L('Add the customers you work with.','أضف العملاء اللي بتشتغل معاهم.')))]))};
 fill();const mm=missing();
 return h('div',{},h('div',{class:'libbar'},h('div',{class:'libsearch'},h('span',{},'🔍'),h('input',{value:CUS_F.q,placeholder:L('Search for a customer…','ابحث عن عميل…'),onInput:e=>{CUS_F.q=e.target.value;fill()}})),
   h('button',{class:'btn p',onClick:()=>{CUS_E={rec:null,name:''};render()}},'＋ '+L('Add customer','إضافة عميل'))),
  mm.length?h('div',{class:'row wrap',style:'margin-top:10px'},h('button',{type:'button',class:'btn',onClick:async e=>{e.currentTarget.disabled=true;for(const n of mm)await custAdd(n);await audit('customers_imported','from_inspections',{n:mm.length});render()}},'📥 '+L('Add '+mm.length+' customer(s) found in inspections','إضافة '+mm.length+' عميل موجود في الفحوصات'))):null,cnt,box)}

/* ---------- team follow-up: review queue, per-inspector performance, activity feed (manager panel) ---------- */
let TEAM_P='7';
const agoTxt=t=>{const m=Math.max(0,Math.round((Date.now()-t)/60000));if(m<1)return L('just now','الآن');if(m<60)return L(m+' min ago','منذ '+m+' دقيقة');const hr=Math.floor(m/60);if(hr<24)return L(hr+' h ago','منذ '+hr+' ساعة');const d=Math.floor(hr/24);return L(d+' d ago','منذ '+d+' يوم')};
const subAt=i=>{const x=(i.history||[]).filter(e=>e.action==='submit'||String(e.action).startsWith('auto_')).map(e=>+e.at||0);return x.length?Math.max(...x):(+i.updatedAt||+i.createdAt||0)};
const durTxt=m=>m<60?Math.round(m)+L(' min',' د'):(m/60).toFixed(1)+L(' h',' س');
const actTxt=a=>({inspection_saved:L('saved a draft','حفظ مسودة'),inspection_submitted:L('submitted for review','أرسل للمراجعة'),inspection_auto_approved:L('accepted automatically (AQL)','قبول تلقائي (AQL)'),inspection_auto_rejected:L('rejected automatically (AQL)','رفض تلقائي (AQL)'),inspection_accept:L('approved','اعتمد'),inspection_reject:L('rejected','رفض'),inspection_return:L('returned for correction','أرجع للتصحيح'),inspection_reopened:L('reopened','أعاد فتح'),defect_created:L('added a defect to the library','أضاف عيباً للمكتبة'),defect_updated:L('edited a library defect','عدّل عيباً في المكتبة'),page_pdf_exported:L('exported a page as PDF','صدّر صفحة PDF'),file_added:L('added a file to the archive','أضاف ملفاً للأرشيف'),file_uploaded:L('uploaded a file to the cloud','رفع ملفاً للسحابة'),file_deleted_cloud:L('deleted a file from the cloud','حذف ملفاً من السحابة'),file_removed_local:L('removed a file from the device','مسح ملفاً من الجهاز')})[a]||String(a).replace(/_/g,' ');
function vReviewQueue(){const q=S.ins.filter(i=>i.status==='pending_review').sort((a,b)=>subAt(a)-subAt(b));
 return h('div',{class:'card'},h('div',{class:'row wrap',style:'justify-content:space-between'},h('h3',{style:'margin:0'},'📝 '+L('Awaiting your review','بانتظار مراجعتك')),h('span',{class:'badge pending_review'},q.length)),
  q.length?h('div',{class:'list',style:'margin-top:10px'},q.map(i=>{const late=Date.now()-subAt(i)>864e5;
    return h('div',{class:'item2',style:'display:flex;gap:10px;align-items:center;justify-content:space-between'},
     h('div',{style:'min-width:0'},h('b',{},i.id),' · '+(i.orderNo||''),h('div',{class:'hint'},[i.customer,i.model,i.inspectorName].filter(Boolean).join(' · ')),
      h('div',{class:'hint',style:late?'color:#b42318;font-weight:700':''},'⏱ '+agoTxt(subAt(i))),
      i.aql&&i.aql.result?h('span',{class:'badge '+(i.aql.result==='pass'?'pass':'fail')},'AQL: '+(i.aql.result==='pass'?L('pass','مقبول'):L('fail','مرفوض'))):null),
     h('button',{type:'button',class:'btn s',onClick:()=>go('#/i/'+i.id)},L('Review','مراجعة')))})):h('p',{class:'hint',style:'margin:8px 0 0'},'✅ '+L('Nothing is waiting for review.','لا توجد فحوصات بانتظار المراجعة.')))}
function vTeam(){
 const from=(()=>{const n=new Date();if(TEAM_P==='1'){n.setHours(0,0,0,0);return +n}if(TEAM_P==='all')return 0;return Date.now()-(+TEAM_P)*864e5})();
 const B=new Map(),bucket=n=>{n=n||L('Unspecified','غير محدد');if(!B.has(n))B.set(n,{n,tot:0,ok:0,bad:0,ret:0,defs:0,mins:[],last:0,open:0});return B.get(n)};
 S.ins.forEach(i=>{const b=bucket(i.inspectorName),sa=subAt(i);
  if(['draft','in_progress'].includes(i.status))b.open++;
  else if(sa>=from){b.tot++;if(i.status==='approved')b.ok++;if(i.status==='rejected')b.bad++;b.defs+=(i.defs||[]).reduce((a,d)=>a+num(d.occurrences),0);const m=i.createdAt?Math.round((sa-i.createdAt)/60000):0;if(m>0&&m<1440)b.mins.push(m)}
  b.ret+=(i.history||[]).filter(e=>e.action==='return'&&(+e.at||0)>=from).length;b.last=Math.max(b.last,+i.updatedAt||0)});
 (S.audit||[]).forEach(a=>{if(a.by&&B.has(a.by))B.get(a.by).last=Math.max(B.get(a.by).last,+a.at||0)});
 const rows=[...B.values()].filter(b=>b.tot||b.open||b.ret).sort((a,b)=>b.tot-a.tot||b.last-a.last);
 const chip=(ic,lb,v)=>h('span',{class:'chip'},ic+' '+lb+': ',h('b',{},v));
 const per=h('select',{onChange:e=>{TEAM_P=e.target.value;render()}},[['1',L('Today','اليوم')],['7',L('Last 7 days','آخر 7 أيام')],['30',L('Last 30 days','آخر 30 يوماً')],['all',L('All time','كل الفترة')]].map(([v,t])=>h('option',{value:v,selected:TEAM_P===v},t)));
 const feed=(S.audit||[]).filter(a=>a.by&&a.by!=='-').slice(0,12);
 return h('div',{class:'stack'},
  h('div',{class:'card'},h('div',{class:'row wrap',style:'justify-content:space-between'},h('h3',{style:'margin:0'},'👥 '+L('Team performance','أداء الفريق')),per),
   rows.length?h('div',{class:'list',style:'margin-top:10px'},rows.map(b=>{const dn=b.ok+b.bad,idle=b.last&&Date.now()-b.last>2*864e5;
    return h('div',{class:'item2'},h('div',{class:'row wrap',style:'justify-content:space-between'},h('b',{},b.n),h('span',{class:'hint',style:idle?'color:#b42318':''},'🕒 '+(b.last?agoTxt(b.last):'-'))),
     h('div',{class:'row wrap',style:'gap:6px;margin-top:6px'},chip('📋',L('Submitted','مُرسل'),b.tot),chip('✅',L('Approved','مقبول'),b.ok),chip('❌',L('Rejected','مرفوض'),b.bad),chip('📈',L('Pass rate','نسبة القبول'),dn?Math.round(b.ok/dn*100)+'%':'-'),chip('↩',L('Returned','مُرجع'),b.ret),chip('🔧',L('Open','مفتوح'),b.open),chip('⏱',L('Avg time','متوسط الوقت'),b.mins.length?durTxt(b.mins.reduce((x,y)=>x+y,0)/b.mins.length):'-'),chip('🧵',L('Defects / inspection','عيوب / فحص'),b.tot?(b.defs/b.tot).toFixed(1):'-'))) })):h('p',{class:'hint',style:'margin:8px 0 0'},L('No inspections in this period.','لا توجد فحوصات في هذه الفترة.')),
   h('p',{class:'hint'},L('Avg time = from starting an inspection to submitting it (inspections over 24 h are ignored). Returned = sent back for correction by the reviewer.','متوسط الوقت = من بدء الفحص حتى إرساله (الفحوصات التي تجاوزت 24 ساعة لا تُحسب). مُرجع = أعادها المراجع للتصحيح.'))),
  h('div',{class:'card'},h('h3',{},'🕒 '+L('Recent activity','آخر النشاط')),
   feed.length?h('div',{class:'list'},feed.map(a=>h('div',{class:'item2',style:'font-size:14px'},h('b',{},a.by),' '+actTxt(a.action)+' ',S.ins.some(i=>i.id===a.rec)?h('a',{href:'#/i/'+a.rec,onClick:e=>{e.preventDefault();go('#/i/'+a.rec)}},a.rec):(a.rec?h('span',{class:'hint'},a.rec):null),h('div',{class:'hint'},agoTxt(a.at))))):h('p',{class:'hint'},L('No activity yet.','لا يوجد نشاط بعد.'))))}
/* ===== لوحة المدير بتصميم الأزرار القابلة للفتح (v41) ===== */
let DASH_OPEN;
function vPanel(){
  const done=S.ins.filter(i=>!isLineLike(i)&&['approved','rejected'].includes(i.status)),cnt=ss=>S.ins.filter(i=>ss.includes(i.status)).length;
  const ok=cnt(['approved']),bad=cnt(['rejected']),pend=cnt(['pending_review']),prog=cnt(['draft','in_progress']),rate=done.length?Math.round(ok/done.length*100):null;
  if(DASH_OPEN===undefined)DASH_OPEN=pend?'review':null;
  const defs=done.flatMap(i=>i.defs||[]),top=rank(defs,d=>d.defectId,'occurrences')[0];
  const topName=top?defName(defs.find(d=>d.defectId===top.label)||{defectId:top.label})+' · '+top.value:L('No defects recorded','لا توجد عيوب مسجلة');
  const insp=new Set(S.ins.map(i=>i.inspectorName).filter(Boolean)).size;
  const tile=(cls,lab,v)=>h('div',{class:'dkpi '+cls},h('b',{},v),h('span',{},lab));
  const acc=(key,icon,title,sub,build,badge)=>{const open=DASH_OPEN===key;
    return h('div',{class:'setsec'+(open?' open':'')},h('button',{type:'button',class:'sethead','aria-expanded':open?'true':'false',onClick:()=>{DASH_OPEN=open?null:key;render()}},
      h('span',{class:'seticon'},icon),h('span',{class:'settxt'},h('b',{},title),sub?h('small',{},sub):null),badge?h('span',{class:'setbadge'},badge):null,h('span',{class:'setchev'},open?'▴':'▾')),
      open?h('div',{class:'setbody dsec'},build()):null)};
  return h('div',{class:'stack setpage dashpage'},
    h('div',{class:'dkpis'},tile('navy',L('Completed inspections','الفحوصات المكتملة'),done.length),tile('green',L('Accepted orders','الطلبيات المقبولة'),ok),tile('red',L('Rejected orders','الطلبيات المرفوضة'),bad),
      tile('amber',L('Awaiting review','بانتظار المراجعة'),pend),tile('gray',L('In progress','قيد التنفيذ'),prog),tile('blue',L('Acceptance rate','نسبة القبول'),rate==null?'—':rate+'%')),
    acc('review','📝',L('Awaiting your review','بانتظار مراجعتك'),pend?L(pend+' inspection(s) waiting for you',pend+' فحص بانتظار مراجعتك'):L('Nothing is waiting','لا يوجد شيء بانتظار المراجعة'),()=>[vReviewQueue()],pend||null),
    acc('defects','🐞',L('Defects & affected pieces','العيوب والقطع المتأثرة'),topName,()=>[vDash('defects')]),
    acc('team','👥',L('Team performance','أداء الفريق'),insp+' '+L('inspector(s)','مفتش'),()=>[vTeam()]),
    acc('members','🧑‍💼',L('Members','الأعضاء'),S.members.length+' '+L('member(s)','عضو'),()=>[vMembers()]),
    h('div',{class:'dash-print',style:'display:none'},vReviewQueue(),vDash('defects'),vTeam(),vMembers()))}
/* ---------- quiet five-second draft autosave ---------- */
setInterval(async()=>{try{if(!D||!dirty||busy||!EDIT.includes(D.status)||!(ROUTE.startsWith('#/new')||ROUTE.startsWith('#/line')||ROUTE.startsWith('#/sample')||ROUTE.startsWith('#/i/')))return;const copy=structuredClone(D);copy.updatedAt=Date.now();copy.status=copy.defs&&copy.defs.length?'in_progress':'draft';copy.history=copy.history||[];let wp;DB.noKick=true;try{wp=DB.put('inspections',copy)}finally{DB.noKick=false}await wp;dirty=false;{const k=S.ins.findIndex(x=>x.id===copy.id);if(k>=0)S.ins[k]=copy;else S.ins.unshift(copy)}const badge=$('#autosave-status');if(badge){badge.textContent='✓ '+L('Saved','تم الحفظ')+' '+new Date().toLocaleTimeString([],{hour:'2-digit',minute:'2-digit',second:'2-digit'});badge.classList.remove('err');badge.classList.add('ok')}}catch(e){const badge=$('#autosave-status');if(badge){badge.textContent=L('Auto-save failed','فشل الحفظ التلقائي');badge.classList.remove('ok');badge.classList.add('err')}}},5000);
/* ---------- start ---------- */
(async()=>{try{applyTheme();await DB.open();await loadAll();await route()}catch(e){$('#app').textContent='Storage error: '+e.message+' — open this file in Chrome or Safari (not private mode).'}})();
