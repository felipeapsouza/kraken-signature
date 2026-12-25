'use strict';
(function(){
 const $=id=>document.getElementById(id);
 const device=new URLSearchParams(location.search).get('kraken')==='1';
 const KEY='kraken-signature.settings.1', TELEMETRY='kraken-signature.reading.1';
 const defaults={name:'Signature',cpuName:'RYZEN 7 9800X3D',gpuName:'GEFORCE RTX 5080',cpuLimit:85,gpuLimit:85,signatureStyle:'prototype',ramCapacity:64};
 const clamp=(n,low,high)=>Math.max(low,Math.min(high,n));
 const num=v=>typeof v==='number'&&Number.isFinite(v)?v:null;
 const pick=(...a)=>a.map(num).find(v=>v!==null)??null;
 const label=(obj)=>String(obj?.name??obj?.model??obj?.description??'');
 const safeRead=k=>{try{return JSON.parse(localStorage.getItem(k)||'null')}catch(e){return null}};
 const safeWrite=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));return true}catch(e){return false}};
 let settings={...defaults,...(safeRead(KEY)||{})}, live=null, lastPacket=0, lastShared=0;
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
   setText('cpuModel',String(settings.cpuName||defaults.cpuName).toUpperCase().slice(0,25));
   setText('gpuModel',String(settings.gpuName||defaults.gpuName).toUpperCase().slice(0,25));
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
     const color=t!==null&&t>=settings[type+'Limit']?'#ff4646':'#fff';
     setText(type+'Temp',t===null?'—':Math.round(t)+'°');
     const rounded=t===null?null:Math.round(t);
     $(type+'Temp').setAttribute('font-size',rounded!==null&&String(rounded).length>2?'42':'48');
     $(type+'Temp').setAttribute('fill','#fff');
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
   setText('liquid',num(v.liquid)===null?'—':Math.round(v.liquid)+'°');
 }
 function status(connected, diagnostic){
   if(device)return;
   $('connection').textContent=connected?'Recebendo sensores':'Aguardando conexão';
   $('connection').className=connected?'live':'pending';
   $('previewLabel').textContent=connected?'Prévia · dados reais do CAM':'Prévia · dados simulados';
   $('previewDot').style.background=connected?'#a8dfb5':'#c5a55e';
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
 // Preserve display attributes supplied by CAM while registering its official callback.
 try{window.nzxt=window.nzxt||{};window.nzxt.v1=window.nzxt.v1||{};window.nzxt.v1.onMonitoringDataUpdate=accept;}catch(e){window.nzxt={v1:{onMonitoringDataUpdate:accept}}}
 if(!device){
   function applyForm(){for(const key of Object.keys(defaults))$(key).value=(settings[key]==='Signature'&&key==='name')||(key==='ramCapacity'&&!settings[key])?'':settings[key]}
   applyForm();
   $('settings').addEventListener('input',()=>{
     settings={...settings,name:$('name').value.trim()||defaults.name,cpuName:$('cpuName').value.trim()||defaults.cpuName,gpuName:$('gpuName').value.trim()||defaults.gpuName,cpuLimit:clamp(Number($('cpuLimit').value)||85,40,100),gpuLimit:clamp(Number($('gpuLimit').value)||85,40,100),signatureStyle:$('signatureStyle').value,ramCapacity:$('ramCapacity').value.trim()===''?null:clamp(Math.round(Number($('ramCapacity').value)||64),1,2048)};
     configure();render(live||demo);
   });
   $('settings').addEventListener('submit',e=>{
     e.preventDefault();
     $('feedback').textContent=safeWrite(KEY,settings)?'Configuração salva neste navegador. No CAM, o display será atualizado.':'Não foi possível salvar. Verifique o armazenamento do navegador.';
   });
 }
 window.addEventListener('storage',e=>{
   if(e.key===KEY){settings={...defaults,...(safeRead(KEY)||{})};configure();render(live||(device?null:demo))}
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
