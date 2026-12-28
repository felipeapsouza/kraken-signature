'use strict';
(function(){
 const $=id=>document.getElementById(id);
 const device=new URLSearchParams(location.search).get('kraken')==='1';
 // Use separate versioned storage keys: the V1.5 values remain available for rollback.
 const KEY='kraken-signature.settings.2', LEGACY_KEY='kraken-signature.settings.1', TELEMETRY='kraken-signature.reading.2';
 const thermalDefaults={cpuYellow:70,cpuOrange:80,cpuRed:90,gpuYellow:65,gpuOrange:75,gpuRed:82,liquidYellow:35,liquidOrange:40,liquidRed:45};
 const effects={shine:'Light Sweep',fade:'Smooth Fade',write:'Signature Reveal',glow:'Premium Glow'};
 const intervals=[5,10,15,30,60,120,300], durations=[1,2,3,4];
 const defaults={name:'Signature',cpuName:'R7 9800X3D',gpuName:'RTX 5080',signatureStyle:'prototype',ramCapacity:64,
   animationEnabled:true,animationEffect:'shine',animationInterval:30,animationDuration:2,dynamicColors:true,...thermalDefaults};
 const clamp=(n,low,high)=>Math.max(low,Math.min(high,n));
 const num=v=>typeof v==='number'&&Number.isFinite(v)?v:null;
 const pick=(...a)=>a.map(num).find(v=>v!==null)??null;
 const label=(obj)=>String(obj?.name??obj?.model??obj?.description??'');
 const safeRead=k=>{try{return JSON.parse(localStorage.getItem(k)||'null')}catch(e){return null}};
 const safeWrite=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));return true}catch(e){return false}};
 let settings, live=null, lastPacket=0, lastShared=0;
 let lastDiag={};
 const signatureFonts={
   prototype:{family:'cursive',style:'italic',weight:400,spacing:0,size:37},
   futuristic:{family:'SignatureFuturistic, monospace',style:'italic',weight:700,spacing:1.5,size:31},
   italic:{family:'SignatureItalic, serif',style:'normal',weight:400,spacing:1,size:33},
   sport:{family:'SignatureSport, sans-serif',style:'italic',weight:700,spacing:.3,size:37},
   classic:{family:'SignatureClassic, cursive',style:'normal',weight:400,spacing:0,size:37},
   handwritten:{family:'Signature, cursive',style:'normal',weight:400,spacing:0,size:37},
   elegant:{family:'"Segoe Script", "Brush Script MT", Signature, cursive',style:'normal',weight:400,spacing:0,size:34},
   executive:{family:'Georgia, SignatureExecutive, serif',style:'italic',weight:400,spacing:.5,size:32},
   tech:{family:'SignatureTech, monospace',style:'italic',weight:700,spacing:1,size:32},
   sportBold:{family:'SignatureSportBold, sans-serif',style:'italic',weight:700,spacing:0,size:33},
   minimal:{family:'SignatureMinimal, Arial, sans-serif',style:'normal',weight:400,spacing:3,size:23,uppercase:true}
 };
 const thermalTypes=['cpu','gpu','liquid'];
 const thresholdKeys=type=>['Yellow','Orange','Red'].map(suffix=>type+suffix);
 function validThresholds(values){
   return values.length===3&&values.every(n=>Number.isInteger(n)&&n>=1&&n<=100)&&values[0]<values[1]&&values[1]<values[2];
 }
 function sanitize(raw){
   const s={...defaults,...(raw&&typeof raw==='object'?raw:{})};
   for(const key of ['name','cpuName','gpuName'])s[key]=typeof s[key]==='string'?(s[key].trim().slice(0,key==='name'?24:25)||defaults[key]):defaults[key];
   if(!Object.prototype.hasOwnProperty.call(signatureFonts,s.signatureStyle))s.signatureStyle=defaults.signatureStyle;
   if(s.ramCapacity!==null&&(!Number.isInteger(s.ramCapacity)||s.ramCapacity<1||s.ramCapacity>2048))s.ramCapacity=defaults.ramCapacity;
   for(const key of ['animationEnabled','dynamicColors'])if(typeof s[key]!=='boolean')s[key]=defaults[key];
   if(!Object.prototype.hasOwnProperty.call(effects,s.animationEffect)&&s.animationEffect!=='random')s.animationEffect=defaults.animationEffect;
   if(!intervals.includes(s.animationInterval))s.animationInterval=defaults.animationInterval;
   if(!durations.includes(s.animationDuration))s.animationDuration=defaults.animationDuration;
   for(const type of thermalTypes){const keys=thresholdKeys(type);if(!validThresholds(keys.map(k=>s[k])))for(const k of keys)s[k]=thermalDefaults[k]}
   return Object.fromEntries(Object.keys(defaults).map(k=>[k,s[k]]));
 }
 function readSettings(){
   const current=safeRead(KEY);
   if(current&&typeof current==='object')return sanitize(current);
   const old=safeRead(LEGACY_KEY);
   if(!old||typeof old!=='object')return sanitize(defaults);
   const migrated={};
   for(const k of ['name','cpuName','gpuName','signatureStyle','ramCapacity'])if(Object.prototype.hasOwnProperty.call(old,k))migrated[k]=old[k];
   if(typeof migrated.cpuName==='string'&&migrated.cpuName.trim().toUpperCase()==='RYZEN 7 9800X3D')migrated.cpuName=defaults.cpuName;
   if(typeof migrated.gpuName==='string'&&migrated.gpuName.trim().toUpperCase()==='GEFORCE RTX 5080')migrated.gpuName=defaults.gpuName;
   // New approved thermal bands replace the old single-temperature alert defaults.
   return sanitize(migrated);
 }
 settings=readSettings();
 const ramOverride=()=>Number.isInteger(settings.ramCapacity)&&settings.ramCapacity>0?settings.ramCapacity:null;
 const demo={cpuTemp:42,gpuTemp:31,cpuLoad:12,gpuLoad:8,ramUsed:18,ramTotal:64,liquid:29};
 function setText(id,text){let el=$(id);if(el.textContent!==text)el.textContent=text}
 function configure(){
   const name=String(settings.name||defaults.name).slice(0,24);
   const signature=$('signature');
   const font=signatureFonts[settings.signatureStyle]||signatureFonts.prototype;
   setText('signature',font.uppercase?name.toUpperCase():name);
   signature.setAttribute('font-family',font.family);
   signature.setAttribute('font-style',font.style);
   signature.setAttribute('font-weight',String(font.weight));
   signature.setAttribute('letter-spacing',String(font.spacing));
   signature.setAttribute('font-size',String(Math.min(font.size,Math.max(20,470/name.length))));
   signature.removeAttribute('textLength');
   const fit=()=>{const width=signature.getComputedTextLength();if(width>226){signature.setAttribute('textLength','226');signature.setAttribute('lengthAdjust','spacingAndGlyphs')}};
   if(document.fonts?.ready)document.fonts.ready.then(fit);else fit();
   fitModel('cpuModel',settings.cpuName);
   fitModel('gpuModel',settings.gpuName);
 }
 function fitModel(id,name){
   const el=$(id);
   setText(id,name.toUpperCase().slice(0,25));
   el.removeAttribute('textLength');
   el.setAttribute('font-size','13');
   const width=el.getComputedTextLength();
   if(width>114)el.setAttribute('font-size',String(Math.floor(13*114/width*10)/10));
 }
 const motion=window.matchMedia?window.matchMedia('(prefers-reduced-motion: reduce)'):null;
 let animationTimer=0, animationFrame=0, lastEffect='', animationKey='';
 const signature=$('signature');
 function resetSignature(){
   if(animationFrame)cancelAnimationFrame(animationFrame);
   animationFrame=0;
   signature.setAttribute('fill','#fff');
   signature.removeAttribute('opacity');
   signature.removeAttribute('clip-path');
   signature.style.filter='';
   signature.dataset.animating='false';
 }
 function animationStatus(text){
   if(!device)setText('animationStatus',text);
 }
 function animateSignature(){
   resetSignature();
   if(!settings.animationEnabled||motion?.matches)return;
   const selected=settings.animationEffect;
   const choices=Object.keys(effects).filter(e=>e!==lastEffect);
   const effect=selected==='random'?choices[Math.floor(Math.random()*choices.length)]:selected;
   lastEffect=effect;
   signature.dataset.effect=effect;
   signature.dataset.animating='true';
   animationStatus((selected==='random'?'Random Effects · ':'')+effects[effect]);
   const duration=settings.animationDuration*1000,start=performance.now();
   let box=null;
   if(effect==='shine'){
     $('shine').setAttribute('x1','-100%');
     $('shine').setAttribute('x2','0%');
     signature.setAttribute('fill','url(#shine)');
   }else if(effect==='write'){
     const bounds=signature.getBBox();
     box={x:bounds.x-3,y:bounds.y-3,w:bounds.width+6,h:bounds.height+6};
     const clip=$('signatureRevealRect');
     clip.setAttribute('x',String(box.x));clip.setAttribute('y',String(box.y));
     clip.setAttribute('height',String(box.h));clip.setAttribute('width','0');
     signature.setAttribute('clip-path','url(#signatureReveal)');
   }
   function step(now){
     const progress=clamp((now-start)/duration,0,1);
     if(progress>=1){resetSignature();return}
     if(effect==='shine'){
       $('shine').setAttribute('x1',String(-100+200*progress)+'%');
       $('shine').setAttribute('x2',String(200*progress)+'%');
     }else if(effect==='fade'){
       signature.setAttribute('opacity',String(1-.85*Math.sin(Math.PI*progress)**2));
     }else if(effect==='write'){
       $('signatureRevealRect').setAttribute('width',String(box.w*Math.min(1,progress/.85)));
     }else if(effect==='glow'){
       signature.style.filter='drop-shadow(0 0 '+(6*Math.sin(Math.PI*progress)**2).toFixed(2)+'px #fff)';
     }
     animationFrame=requestAnimationFrame(step);
   }
   animationFrame=requestAnimationFrame(step);
 }
 function scheduleAnimation(force=false){
   const key=[settings.animationEnabled,settings.animationEffect,settings.animationInterval,settings.animationDuration,Boolean(motion?.matches)].join('|');
   if(!force&&key===animationKey)return;
   animationKey=key;
   clearTimeout(animationTimer);animationTimer=0;resetSignature();
   if(!settings.animationEnabled){animationStatus('Animação desativada.');return}
   if(motion?.matches){animationStatus('Animação pausada pela preferência de movimento reduzido.');return}
   function cycle(){animateSignature();animationTimer=setTimeout(cycle,settings.animationInterval*1000)}
   cycle();
 }
 function updateAnimationControls(){
   if(device)return;
   for(const id of ['animationEffect','animationInterval','animationDuration'])$(id).disabled=!settings.animationEnabled;
   $('testAnimation').disabled=!settings.animationEnabled||Boolean(motion?.matches);
 }
 if(motion?.addEventListener)motion.addEventListener('change',()=>{scheduleAnimation();updateAnimationControls()});
 else if(motion?.addListener)motion.addListener(()=>{scheduleAnimation();updateAnimationControls()});
 function applySettings(next,forceAnimation=false){
   const changed=['name','cpuName','gpuName','signatureStyle'].some(k=>settings[k]!==next[k]);
   const signatureChanged=['name','signatureStyle'].some(k=>settings[k]!==next[k]);
   settings=next;
   if(changed)configure();
   scheduleAnimation(forceAnimation||signatureChanged);
   updateAnimationControls();
   render(live||(device?null:demo));
 }
 function thermalColor(type,t){
   if(t===null)return '#fff';
   const displayTemp=Math.round(t);
   if(displayTemp>=settings[type+'Red'])return '#ff4646';
   if(!settings.dynamicColors)return '#fff';
   if(displayTemp>=settings[type+'Orange'])return '#fb923c';
   if(displayTemp>=settings[type+'Yellow'])return '#facc15';
   return '#fff';
 }
 function tempOf(o){return pick(o?.temperature,o?.temperatureC,o?.packageTemperature,o?.coreTemperature,o?.temperatures?.package,o?.temperatures?.core,o?.temperatures?.gpu,o?.temperature?.value)}
 function loadOf(o){
   const ratio=pick(o?.load,o?.utilization,o?.totalLoad,o?.usage);
   return ratio===null?null:clamp(ratio*100,0,100);
 }
 function select(arr,preferred){
   if(!Array.isArray(arr)||arr.length===0)return null;
   return arr.find(x=>preferred.test(label(x)))??arr[0];
 }
 function mib(v){return v===null?null:v/1024}
 function normalize(data){
   const cpu=select(data?.cpus,/9800x3d/i);
   const gpu=select(data?.gpus,/rtx\s*5080/i)??null;
   const chosenGpu=(Array.isArray(data?.gpus)&&!data.gpus.some(x=>/rtx\s*5080/i.test(label(x))))?(data.gpus.find(x=>/nvidia|geforce/i.test(label(x)))??gpu):gpu;
   const ram=data?.ram||{};
   const total=pick(ram.total,ram.size,ram.totalMemory,ram.totalSize,ram.capacity);
   const used=pick(ram.used,ram.inUse,ram.usedMemory,ram.usedSize,ram.memoryUsed,ram.usedPhysicalMemory,ram.usage);
   const free=pick(ram.available,ram.free,ram.availableMemory);
   let ramUsed=used;
   if(ramUsed!==null&&ramUsed<=1&&total!==null&&total>1)ramUsed=ramUsed*total;
   if(ramUsed===null&&total!==null&&free!==null)ramUsed=total-free;
   return {cpuTemp:tempOf(cpu),gpuTemp:tempOf(chosenGpu),cpuLoad:loadOf(cpu),gpuLoad:loadOf(chosenGpu),ramUsed:mib(ramUsed),ramTotal:mib(total),liquid:pick(data?.kraken?.liquidTemperature,data?.kraken?.temperature,data?.kraken?.liquidTemperature?.value)};
 }
 function render(v){
   v=v||{};
   for(const type of ['cpu','gpu']){
     const t=num(v[type+'Temp']),load=num(v[type+'Load']);
     const color=thermalColor(type,t);
     setText(type+'Temp',t===null?'—':Math.round(t)+'°');
     const rounded=t===null?null:Math.round(t);
     $(type+'Temp').setAttribute('font-size',rounded!==null&&String(rounded).length>2?'42':'48');
     $(type+'Temp').setAttribute('fill',settings.dynamicColors?color:'#fff');
     const outline=$(type+'ThermOutline'), fill=$(type+'ThermFill'), bulb=$(type+'ThermBulb');
     const height=clamp(t??0,0,100)*.30;
     outline.setAttribute('stroke',t===null?'#777':color);
     fill.setAttribute('y',String(35-height));
     fill.setAttribute('height',String(height));
     fill.setAttribute('fill',color);
     bulb.setAttribute('fill',t===null?'#363636':color);
     setText(type+'Load',load===null?'—':Math.round(load)+'%');
     $(type+'LoadBar').setAttribute('width',String(clamp(load??0,0,100)*.9));
   }
   const ramTotal=ramOverride()??num(v.ramTotal);
   setText('ram',num(v.ramUsed)===null||ramTotal===null?'—':Math.round(v.ramUsed)+' / '+Math.round(ramTotal)+' GB');
   const liquid=num(v.liquid);
   setText('liquid',liquid===null?'—':Math.round(liquid)+'°');
   $('liquid').setAttribute('fill',settings.dynamicColors?thermalColor('liquid',liquid):'#fff');
 }
 function status(connected, diagnostic){
   if(device)return;
   $('connection').textContent=connected?'Recebendo sensores':'Aguardando conexão';
   $('connection').className=connected?'live':'pending';
   $('previewLabel').textContent=connected?'Prévia · dados reais do CAM':'Prévia · dados simulados';
   $('previewDot').style.background=connected?'#a8dfb5':'#c5a55e';
   $('simulation').hidden=connected;
   if(diagnostic)$('diagnostic').textContent=JSON.stringify(diagnostic,null,2);
 }
 function accept(data){
   if(!data||typeof data!=='object')return;
   try{
     live=normalize(data);lastPacket=Date.now();render(live);
     const fields=o=>Object.keys(o||{});
     lastDiag={cpu:fields(data.cpus?.[0]),gpu:fields(data.gpus?.[0]),ram:fields(data.ram),kraken:fields(data.kraken),leituras:live};
     if(lastPacket-lastShared>3000){safeWrite(TELEMETRY,{at:lastPacket,reading:live,diag:lastDiag});lastShared=lastPacket}
     status(true,lastDiag);
   }catch(e){if(!device)$('diagnostic').textContent='Pacote recebido, mas não foi possível interpretar os campos.'}
 }
 configure();
 render(device?null:demo);
 scheduleAnimation();
 // Preserve display attributes supplied by CAM while registering its official callback.
 try{window.nzxt=window.nzxt||{};window.nzxt.v1=window.nzxt.v1||{};window.nzxt.v1.onMonitoringDataUpdate=accept;}catch(e){window.nzxt={v1:{onMonitoringDataUpdate:accept}}}
 function applyForm(){
   if(device)return;
   for(const key of Object.keys(defaults)){
     const el=$(key);
     if(el.type==='checkbox')el.checked=settings[key];
     else el.value=(key==='name'&&settings[key]==='Signature')||(key==='ramCapacity'&&settings[key]===null)?'':String(settings[key]);
   }
   updateAnimationControls();
   readThermalForm();
 }
 function readThermalForm(){
   const bands={},invalid=[];
   for(const type of thermalTypes){
     const keys=thresholdKeys(type),values=keys.map(k=>$(k).value===''?NaN:Number($(k).value));
     for(const k of keys)$(k).setCustomValidity('');
     if(!validThresholds(values)){
       invalid.push(type.toUpperCase());
       for(const k of keys)$(k).setCustomValidity('Informe três valores inteiros em ordem crescente, entre 1 e 100 °C.');
     }else for(let i=0;i<3;i++)bands[keys[i]]=values[i];
   }
   setText('thermalError',invalid.length?'Revise as faixas de '+invalid.join(', ')+': valores de 1 a 100 °C em ordem crescente.':'');
   return invalid.length?null:bands;
 }
 function updateFromForm(){
   const bands=readThermalForm();
   const next=sanitize({...settings,...(bands||{}),
     name:$('name').value.trim()||defaults.name,cpuName:$('cpuName').value.trim()||defaults.cpuName,gpuName:$('gpuName').value.trim()||defaults.gpuName,
     signatureStyle:$('signatureStyle').value,ramCapacity:$('ramCapacity').value.trim()===''?null:clamp(Math.round(Number($('ramCapacity').value)||64),1,2048),
     dynamicColors:$('dynamicColors').checked,animationEnabled:$('animationEnabled').checked,animationEffect:$('animationEffect').value,
     animationInterval:Number($('animationInterval').value),animationDuration:Number($('animationDuration').value)});
   applySettings(next);
   setText('feedback','');
   return Boolean(bands);
 }
 if(!device){
   applyForm();
   $('settings').addEventListener('input',updateFromForm);
   $('testAnimation').addEventListener('click',()=>scheduleAnimation(true));
   $('resetThermal').addEventListener('click',()=>{
     for(const [key,value] of Object.entries(thermalDefaults))$(key).value=String(value);
     updateFromForm();
   });
   for(const [id,key] of [['simCpu','cpuTemp'],['simGpu','gpuTemp'],['simLiquid','liquid']]){
     $(id).addEventListener('input',()=>{
       demo[key]=Number($(id).value);
       setText(id+'Value',demo[key]+'°C');
       if(!live)render(demo);
     });
   }
   $('settings').addEventListener('submit',e=>{
     e.preventDefault();
     if(!updateFromForm()||!$('settings').reportValidity())return;
     setText('feedback',safeWrite(KEY,settings)?'Configuração salva neste navegador. No CAM, o display será atualizado.':'Não foi possível salvar. Verifique o armazenamento do navegador.');
   });
 }
 window.addEventListener('storage',e=>{
   if(e.key===KEY||e.key===null){applySettings(readSettings());applyForm()}
 });
 setInterval(()=>{
   if(device){
     if(lastPacket&&Date.now()-lastPacket>6000){live=null;render(null);lastPacket=0}
   }else{
     const shared=safeRead(TELEMETRY);
     if(shared&&Date.now()-shared.at<7000){
       live=shared.reading;render(live);status(true,shared.diag);
     }else if(!lastPacket||Date.now()-lastPacket>7000){
       live=null;render(demo);status(false);
     }
   }
 },1000);
})();
