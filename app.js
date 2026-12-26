import { Percurso, PERCURSOS } from "./percurso.js";

// Dentro de outra página (a prévia no Claude) o navegador bloqueia Bluetooth e downloads.
const PREVIA=window.top!==window;
const $=id=>document.getElementById(id);
const pad=n=>String(n).padStart(2,"0");
const fTempo=s=>{s=Math.round(s);const h=Math.floor(s/3600),m=Math.floor(s%3600/60);return h?`${h}:${pad(m)}:${pad(s%60)}`:`${m}:${pad(s%60)}`};
const fN=(n,c=0)=>n==null?"--":n.toLocaleString("pt-BR",{minimumFractionDigits:c,maximumFractionDigits:c});
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>"&#"+c.charCodeAt(0)+";");
let avisoFim;
const avisar=t=>{clearTimeout(avisoFim);$("aviso").textContent=t;if(/^(Gravando|Sessão salva)/.test(t))avisoFim=setTimeout(()=>{$("aviso").textContent=""},4000)};

// ---------- ajustes ----------
let aj={max:null,circ:2105,percurso:"volta",hora:"dia",camera:"atras"};
try{aj={...aj,...JSON.parse(localStorage.getItem("ajustes")||"{}")}}catch{}
const salvarAj=()=>{try{localStorage.setItem("ajustes",JSON.stringify(aj))}catch{}};
const zona=fc=>{if(!aj.max||!fc)return 0;const p=fc/aj.max;return p<.5?0:p<.6?1:p<.7?2:p<.8?3:p<.9?4:5};

// ---------- banco local ----------
const abrirDB=new Promise((ok,erro)=>{
  const r=indexedDB.open("treino-bike",1);
  r.onupgradeneeded=()=>r.result.createObjectStore("sessoes",{keyPath:"id"});
  r.onsuccess=()=>ok(r.result);r.onerror=()=>erro(r.error);
});
async function db(modo,f){
  const d=await abrirDB;
  return new Promise((ok,erro)=>{const t=d.transaction("sessoes",modo),q=f(t.objectStore("sessoes"));
    t.oncomplete=()=>ok(q.result);t.onerror=t.onabort=()=>erro(t.error)});
}
const gravar=s=>db("readwrite",o=>o.put(s));
const todas=()=>db("readonly",o=>o.getAll());

// ---------- sensores ----------
const vivo={fc:null,fcEm:0,rpm:null,kmh:null,bikeEm:0,giroEm:0};
let roda=null,pedal=null; // ultima leitura {n,t}

function lerFC(dv){
  const f=dv.getUint8(0),fc=f&1?dv.getUint16(1,true):dv.getUint8(1);
  vivo.fc=fc>0?fc:null;vivo.fcEm=Date.now();
}
// Diferenca entre leituras; tempo em 1/1024 s com volta em 65536.
function delta(ant,n,t,modulo){
  const dn=(n-ant.n+modulo)%modulo,dt=((t-ant.t+65536)%65536)/1024;
  return dn>200?null:{dn,dt}; // salto grande = ESP32 reiniciou
}
function lerBike(dv){
  const agora=Date.now(),f=dv.getUint8(0);let i=1;
  const retomada=agora-vivo.giroEm>4000; // parado: o intervalo antigo nao vale como ritmo
  let girou=false;
  if(f&1){
    const n=dv.getUint32(i,true),t=dv.getUint16(i+4,true);i+=6;
    if(roda){const d=delta(roda,n,t,4294967296);
      if(d&&d.dn>0){girou=true;
        if(treino&&!treino.pausado)treino.dist+=d.dn*aj.circ/1000;
        if(!retomada&&d.dt>0)vivo.kmh=d.dn*aj.circ/1e6/(d.dt/3600);
      }}
    roda={n,t};
  }
  if(f&2){
    const n=dv.getUint16(i,true),t=dv.getUint16(i+2,true);
    if(pedal){const d=delta(pedal,n,t,65536);
      if(d&&d.dn>0){girou=true;if(!retomada&&d.dt>0)vivo.rpm=d.dn*60/d.dt}}
    pedal={n,t};
  }
  if(girou)vivo.giroEm=agora;
  if(agora-vivo.giroEm>3000){vivo.rpm=0;vivo.kmh=0}
  vivo.bikeEm=agora;
}
const SENS={
  fc:{nome:"Polar H10",st:"sFC",serv:0x180D,car:0x2A37,ler:lerFC,filtro:[{services:[0x180D]}]},
  bike:{nome:"Bike",st:"sBike",serv:0x1816,car:0x2A5B,ler:lerBike,filtro:[{services:[0x1816]},{name:"WCT Bike"}]}
};
async function assinar(s){
  $(s.st).textContent="Conectando...";
  const g=await s.dev.gatt.connect(),sv=await g.getPrimaryService(s.serv),c=await sv.getCharacteristic(s.car);
  if(s===SENS.bike){roda=pedal=null}
  c.addEventListener("characteristicvaluechanged",e=>s.ler(e.target.value));
  await c.startNotifications();
  $(s.st).textContent="Conectado: "+(s.dev.name||s.nome);
}
async function reconectar(s){
  if(s.tentando)return;s.tentando=true;
  for(let k=0;k<20&&!s.dev.gatt.connected;k++){
    $(s.st).textContent="Reconectando...";
    try{await assinar(s);break}catch{await new Promise(r=>setTimeout(r,3000))}
  }
  s.tentando=false;
  if(!s.dev.gatt.connected)$(s.st).textContent="Desconectado. Toque para conectar";
}
async function conectar(s){
  if(PREVIA){avisar("Esta é a prévia. O Bluetooth só funciona no endereço próprio do app. Aqui, use Simular sensores.");return}
  if(!navigator.bluetooth){avisar("Este navegador não acessa Bluetooth. Use o Chrome no Android ou no computador, com o app aberto em https ou localhost.");return}
  if(demo)pararDemo();
  try{
    const dev=await navigator.bluetooth.requestDevice({filters:s.filtro,optionalServices:[s.serv]});
    if(s.dev!==dev){s.dev=dev;dev.addEventListener("gattserverdisconnected",()=>{if(s.dev===dev)reconectar(s)})}
    await assinar(s);avisar("");
  }catch(e){
    $(s.st).textContent=s.dev?.gatt.connected?"Conectado":"Conectar";
    if(e.name!=="NotFoundError")avisar(`Não foi possível conectar (${s.nome}): ${e.message}`);
  }
}
$("bFC").onclick=()=>conectar(SENS.fc);$("bBike").onclick=()=>conectar(SENS.bike);

// ---------- simulacao (passa pelos mesmos leitores) ----------
let demo=null;
function pararDemo(){clearInterval(demo);demo=null;$("bDemo").textContent="Simular sensores";roda=pedal=null;
  vivo.fc=vivo.rpm=vivo.kmh=null;$("sFC").textContent=$("sBike").textContent="Conectar"}
$("bDemo").onclick=()=>{
  if(demo)return pararDemo();
  if(SENS.fc.dev?.gatt.connected||SENS.bike.dev?.gatt.connected){avisar("Desligue os sensores reais para simular.");return}
  let s=0,vp=0,fc=105;roda=pedal=null;
  $("sFC").textContent=$("sBike").textContent="Simulado";$("bDemo").textContent="Parar simulação";
  demo=setInterval(()=>{
    s++;const forte=Math.floor(s/30)%2,rpm=forte?100:70;vp+=rpm/60;fc+=((forte?165:125)-fc)*.06;
    lerFC(new DataView(new Uint8Array([0,Math.round(fc)]).buffer));
    const d=new DataView(new ArrayBuffer(11)),n=Math.floor(vp),nr=Math.floor(vp*2.6);
    const inst=x=>Math.round((s-x*60/rpm)*1024)&65535;
    d.setUint8(0,3);d.setUint32(1,nr,true);d.setUint16(5,inst((vp*2.6-nr)/2.6),true);d.setUint16(7,n,true);d.setUint16(9,inst(vp-n),true);
    lerBike(d);
  },1000);
};

// ---------- treino ----------
let treino=null,trava=null;
const decorrido=()=>treino?(treino.acum+(treino.pausado?0:Date.now()-treino.desde))/1000:0;
async function telaLigada(){try{trava=await navigator.wakeLock?.request("screen")}catch{}}
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&treino)telaLigada()});
const registro=emCurso=>({id:treino.id,dur:decorrido(),dist:treino.dist,am:treino.am,max:aj.max,emCurso,sim:treino.sim,percurso:treino.percurso});
$("bIniciar").onclick=()=>{
  if(!demo&&!SENS.fc.dev?.gatt.connected&&!SENS.bike.dev?.gatt.connected){avisar("Conecte pelo menos um sensor antes de iniciar.");return}
  treino={id:Date.now(),desde:Date.now(),acum:0,pausado:false,dist:0,am:[],sim:!!demo,percurso:aj.percurso};
  mundo?.reiniciar();estrada=new Percurso(aj.percurso);avanco=0;
  $("bPausa").textContent="Pausar";avisar("Gravando.");botoes();telaLigada();
  navigator.storage?.persist?.().catch(()=>{});
};
$("bPausa").onclick=()=>{
  if(treino.pausado){treino.desde=Date.now();treino.pausado=false}
  else{treino.acum+=Date.now()-treino.desde;treino.pausado=true}
  $("bPausa").textContent=treino.pausado?"Continuar":"Pausar";avisar(treino.pausado?"Pausado.":"Gravando.");
};
$("bFim").onclick=async()=>{
  const s=registro(false);treino=null;trava?.release?.();botoes();
  try{await gravar(s);avisar("Sessão salva neste aparelho.")}catch(e){avisar("Falha ao salvar: "+e.message)}
  $("iEsf").value="";$("iNota").value="";$("dFim").showModal();
  $("dFim").onclose=async()=>{s.esf=+$("iEsf").value||null;s.nota=$("iNota").value.trim();
    try{await gravar(s)}catch(e){avisar("Falha ao salvar: "+e.message)}listar()};
};
function botoes(){$("bIniciar").hidden=!!treino;$("bPausa").hidden=$("bFim").hidden=!treino;$("bDemo").hidden=!!treino}
addEventListener("beforeunload",e=>{if(treino)e.preventDefault()});

setInterval(()=>{
  const a=Date.now();
  if(a-vivo.fcEm>5000)vivo.fc=null;
  if(a-vivo.bikeEm>5000)vivo.rpm=vivo.kmh=null;
  if(treino&&!treino.pausado){
    // t=segundos de treino, h=hora real, d=metros
    treino.am.push({t:+decorrido().toFixed(1),h:a,fc:vivo.fc,rpm:vivo.rpm==null?null:Math.round(vivo.rpm),kmh:vivo.kmh==null?null:+vivo.kmh.toFixed(1),d:Math.round(treino.dist)});
    if(treino.am.length%10===0)gravar(registro(true)).catch(e=>avisar("Falha ao salvar: "+e.message));
  }
  $("vFC").textContent=fN(vivo.fc);$("vRPM").textContent=fN(vivo.rpm);$("vKmh").textContent=fN(vivo.kmh,1);
  $("vTempo").textContent=fTempo(decorrido());$("vDist").textContent=fN((treino?.dist||0)/1000,2);
  const z=zona(vivo.fc);[...$("zonas").children].forEach((e,i)=>e.classList.toggle("on",i+1===z));
},1000);

// ---------- historico ----------
function resumo(s){
  const v=k=>s.am.map(a=>a[k]).filter(x=>x!=null),med=l=>l.length?l.reduce((a,b)=>a+b)/l.length:null;
  const fc=v("fc"),rpm=v("rpm").filter(x=>x>0),zs=[0,0,0,0,0];
  s.am.forEach((a,i)=>{if(!s.max||!a.fc)return;const p=a.fc/s.max;if(p<.5)return;
    const dt=Math.min(5,a.t-(i?s.am[i-1].t:0));zs[p<.6?0:p<.7?1:p<.8?2:p<.9?3:4]+=dt});
  return{fcMed:med(fc),fcMax:fc.length?fc.reduce((a,b)=>Math.max(a,b)):null,rpmMed:med(rpm),kmhMed:s.dur?s.dist/s.dur*3.6:null,zs};
}
const quando=id=>new Date(id).toLocaleString("pt-BR",{day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit"});
async function listar(){
  const l=(await todas()).filter(s=>s.id!==treino?.id).sort((a,b)=>b.id-a.id);
  $("lista").innerHTML=l.length?"":"<p class='rot'>Nenhuma sessão gravada ainda.</p>";
  for(const s of l){const r=resumo(s),b=document.createElement("button");b.className="item";
    b.innerHTML=`${quando(s.id)}<small>${fTempo(s.dur)} · ${fN(s.dist/1000,2)} km · ${fN(r.fcMed)} bpm · ${fN(r.rpmMed)} RPM${s.sim?" · simulada":""}${s.emCurso?" · interrompida":""}</small>`;
    b.onclick=()=>abrir(s);$("lista").append(b)}
}
function grafico(s,k,cor,nome){
  const p=s.am.filter(a=>a[k]!=null);if(p.length<2)return"";
  const W=600,H=150,L=36,B=20,y0=k==="fc"?Math.max(0,Math.min(...[p.reduce((m,a)=>Math.min(m,a[k]),999)])-10):0;
  const y1=p.reduce((m,a)=>Math.max(m,a[k]),0)+10,T=s.am.at(-1).t||1;
  const X=t=>L+t/T*(W-L-6),Y=v=>8+(y1-v)/(y1-y0)*(H-B-8);
  let d="",ant=null;for(const a of s.am){if(a[k]==null){ant=null;continue}d+=(ant?"L":"M")+X(a.t).toFixed(1)+" "+Y(a[k]).toFixed(1);ant=a}
  const g=[y0,(y0+y1)/2,y1].map(v=>`<line x1="${L}" x2="${W-6}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="${L-6}" y="${Y(v)+4}" text-anchor="end">${Math.round(v)}</text>`).join("");
  return`<h2>${nome}</h2><svg viewBox="0 0 ${W} ${H}" data-g role="img" aria-label="${nome} ao longo do treino">${g}<path d="${d}" fill="none" stroke="${cor}" stroke-width="2" stroke-linejoin="round"/><line data-c y1="8" y2="${H-B}" stroke="var(--sub)" visibility="hidden"/><text x="${L}" y="${H-3}">0:00</text><text x="${W-6}" y="${H-3}" text-anchor="end">${fTempo(T)}</text></svg>`;
}
function abrir(s){
  const r=resumo(s),mz=Math.max(...r.zs,1),c=$("cSessao");
  const it=(v,t)=>`<div><div class="num" style="font-size:26px">${v}</div><div class="rot">${t}</div></div>`;
  c.innerHTML=`<h2>${quando(s.id)}</h2>${s.percurso||s.sim?`<p class="rot">${esc(PERCURSOS[s.percurso]||"")}${s.sim?" (sensores simulados)":""}</p>`:""}<div class="grade">${it(fTempo(s.dur),"tempo")}${it(fN(s.dist/1000,2),"km")}${it(fN(r.fcMed),"FC média")}${it(fN(r.fcMax),"FC máxima")}${it(fN(r.rpmMed),"RPM médio pedalando")}${it(fN(r.kmhMed,1),"km/h médio")}</div>
  ${s.esf?`<p>Esforço: ${esc(s.esf)}/10</p>`:""}${s.nota?`<p>${esc(s.nota)}</p>`:""}
  ${grafico(s,"fc","var(--fc)","Frequência cardíaca (bpm)")}${grafico(s,"rpm","var(--rpm)","Cadência (RPM)")}<div class="leitura" id="leit"></div>
  <h2>Tempo por zona</h2>${s.max?r.zs.map((z,i)=>`<div class="barra"><span>Z${i+1}</span><i style="width:${z/mz*100}%"></i><span>${fTempo(z)}</span></div>`).join(""):"<p class='rot'>Informe a FC máxima em Ajustes antes do treino para calcular as zonas.</p>"}
  <p class="linha" ${PREVIA?"hidden":""}><button data-a="csv">Baixar CSV</button><button data-a="tcx">Baixar TCX (Garmin)</button></p>
  <p class="linha"><button class="d" data-a="del">Excluir</button><button class="p" data-a="x">Fechar</button></p>`;
  c.querySelectorAll("[data-g]").forEach(g=>g.onpointermove=e=>{
    const b=g.getBoundingClientRect(),x=(e.clientX-b.left)/b.width*600,T=s.am.at(-1).t||1,t=Math.max(0,Math.min(T,(x-36)/558*T));
    const a=s.am.reduce((m,q)=>Math.abs(q.t-t)<Math.abs(m.t-t)?q:m);
    c.querySelectorAll("[data-c]").forEach(l=>{const X=36+a.t/T*558;l.setAttribute("x1",X);l.setAttribute("x2",X);l.setAttribute("visibility","visible")});
    $("leit").textContent=`${fTempo(a.t)}: ${fN(a.fc)} bpm, ${fN(a.rpm)} RPM, ${fN(a.kmh,1)} km/h`});
  c.onclick=async e=>{const a=e.target.dataset.a;if(!a)return;
    if(a==="x")$("dSessao").close();
    if(a==="csv")baixar(nome(s)+".csv",csv(s),"text/csv");
    if(a==="tcx")baixar(nome(s)+".tcx",tcx(s),"application/xml");
    if(a==="del"&&!e.target.dataset.certeza){e.target.dataset.certeza=1;e.target.textContent="Toque de novo para excluir de vez";return}
    if(a==="del"){await db("readwrite",o=>o.delete(s.id));$("dSessao").close();listar()}};
  $("dSessao").showModal();
}
const nome=s=>{const d=new Date(s.id);return`treino_${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}`};
function baixar(n,t,tipo){const u=URL.createObjectURL(new Blob([t],{type:tipo})),a=document.createElement("a");a.href=u;a.download=n;a.click();setTimeout(()=>URL.revokeObjectURL(u),5000)}
const csv=s=>"hora,segundos,fc,rpm,kmh,metros\n"+s.am.map(a=>[new Date(a.h).toISOString(),a.t,a.fc??"",a.rpm??"",a.kmh??"",a.d].join(",")).join("\n");
function tcx(s){
  const r=resumo(s),i=new Date(s.id).toISOString();
  return`<?xml version="1.0" encoding="UTF-8"?>
<TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2"><Activities><Activity Sport="Biking"><Id>${i}</Id><Lap StartTime="${i}"><TotalTimeSeconds>${s.dur.toFixed(1)}</TotalTimeSeconds><DistanceMeters>${s.dist.toFixed(1)}</DistanceMeters><Calories>0</Calories>${r.fcMed?`<AverageHeartRateBpm><Value>${Math.round(r.fcMed)}</Value></AverageHeartRateBpm><MaximumHeartRateBpm><Value>${r.fcMax}</Value></MaximumHeartRateBpm>`:""}<Intensity>Active</Intensity><TriggerMethod>Manual</TriggerMethod><Track>
${s.am.map(a=>`<Trackpoint><Time>${new Date(a.h).toISOString()}</Time><DistanceMeters>${a.d}</DistanceMeters>${a.fc?`<HeartRateBpm><Value>${a.fc}</Value></HeartRateBpm>`:""}${a.rpm!=null?`<Cadence>${Math.min(254,a.rpm)}</Cadence>`:""}</Trackpoint>`).join("\n")}
</Track></Lap></Activity></Activities></TrainingCenterDatabase>`;
}
$("bBackup").hidden=PREVIA;
$("bBackup").onclick=async()=>baixar("treino_bike_backup.json",JSON.stringify(await todas()),"application/json");
$("bImportar").onclick=()=>$("arq").click();
$("arq").onchange=async e=>{
  const f=e.target.files[0];e.target.value="";if(!f)return;
  try{const l=JSON.parse(await f.text());
    const num=x=>typeof x==="number"&&isFinite(x),on=x=>x==null||num(x);
    if(!Array.isArray(l)||!l.every(s=>num(s.id)&&num(s.dur)&&num(s.dist)&&on(s.max)&&Array.isArray(s.am)&&s.am.every(a=>num(a.t)&&num(a.h)&&num(a.d)&&on(a.fc)&&on(a.rpm)&&on(a.kmh))))throw Error("arquivo não é um backup deste app");
    for(const s of l)await gravar(s);avisar(`${l.length} sessões restauradas.`);listar();
  }catch(er){avisar("Não foi possível restaurar: "+er.message)}
};
$("bAjustes").onclick=()=>{$("iMax").value=aj.max??"";$("iCirc").value=aj.circ;$("dAjustes").showModal()};
$("bSalvarAj").onclick=()=>{aj={...aj,max:+$("iMax").value||null,circ:+$("iCirc").value||2105};salvarAj()};
for(let i=1;i<=10;i++)$("iEsf").add(new Option(i,i));
if(!aj.max)avisar("Informe sua FC máxima em Ajustes para ver as zonas.");
listar().catch(e=>avisar("Banco local indisponível: "+e.message));

// ---------- estrada ----------
let mundo=null,estrada=new Percurso(aj.percurso),avanco=0,distVista=0,distEm=0;
const velocidade=()=>treino?.pausado?0:vivo.kmh||0;
// A distância chega uma vez por segundo; entre leituras, estima pela velocidade.
function alvoDaEstrada(agora){
  if(!treino)return null;
  if(treino.dist!==distVista){distVista=treino.dist;distEm=agora}
  return treino.pausado?null:treino.dist+Math.min(1.2,(agora-distEm)/1000)*velocidade()/3.6;
}
let antes=0;
function quadro(t){
  requestAnimationFrame(quadro);
  const dt=Math.min(.1,(t-antes)/1000);antes=t;if(!(dt>0))return;
  const e={kmh:velocidade(),rpm:treino?.pausado?0:vivo.rpm||0,alvo:alvoDaEstrada(performance.now())};
  if(mundo){mundo.passo(dt,e);mundo.desenhar();avanco=mundo.pos}
  else avanco=e.alvo??avanco+e.kmh/3.6*dt;
}
function desenharPerfil(){
  const c=$("perfil"),w=c.clientWidth,h=c.clientHeight,k=Math.min(2,devicePixelRatio||1);if(!w)return;
  if(c.width!==Math.round(w*k)){c.width=Math.round(w*k);c.height=Math.round(h*k)}
  const x=c.getContext("2d");x.setTransform(k,0,0,k,0,0);x.clearRect(0,0,w,h);
  const A=Math.max(0,avanco-300),B=A+2300,n=80,ys=[];for(let i=0;i<=n;i++)ys.push(estrada.ponto(A+(B-A)*i/n).y);
  const lo=Math.min(...ys),hi=Math.max(...ys,lo+24),Y=v=>h-5-(v-lo)/(hi-lo)*(h-12),eu=Math.max(6,(avanco-A)/(B-A)*w);
  const forma=()=>{x.beginPath();x.moveTo(0,h);ys.forEach((y,i)=>x.lineTo(i/n*w,Y(y)));x.lineTo(w,h);x.closePath()};
  x.fillStyle="#ffffff38";forma();x.fill();x.save();x.beginPath();x.rect(0,0,eu,h);x.clip();x.fillStyle="#ffc629";forma();x.fill();x.restore();
  x.fillStyle="#fff";x.beginPath();x.arc(eu,Y(estrada.ponto(avanco).y),5,0,7);x.fill();
}
function painelEstrada(){
  const p=estrada.inclinacao(avanco)*100,t=$("inclina");
  $("vIncl").textContent=fN(Math.abs(p)<.05?0:p,1)+"%";$("vPais").textContent=estrada.paisagem(avanco);
  t.textContent=p>=1.5?"Subida: aumente a carga":p<=-1.5?"Descida: alivie a carga":"Trecho plano";
  $("placa").classList.toggle("sobe",p>=1.5);desenharPerfil();
}
setInterval(painelEstrada,500);
function escolha(id,ops,campo){
  $(id).innerHTML=Object.entries(ops).map(([v,n])=>`<label><input type="radio" name="${campo}" value="${v}" ${aj[campo]===v?"checked":""}><span>${n}</span></label>`).join("");
  $(id).onchange=e=>{aj[campo]=e.target.value;salvarAj();
    if(campo==="percurso"){estrada=new Percurso(aj.percurso);avanco=0}
    mundo?.definir({[campo]:aj[campo]});painelEstrada()};
}
escolha("oPerc",PERCURSOS,"percurso");
escolha("oHora",{amanhecer:"Amanhecer",dia:"Dia",tarde:"Entardecer",noite:"Noite"},"hora");
escolha("oCam",{atras:"Atrás do ciclista",olhos:"Visão do ciclista"},"camera");
$("bPaisagem").onclick=()=>{$("oPerc").disabled=!!treino;$("travaPerc").hidden=!treino;$("dPaisagem").showModal()};
$("bSessoes").onclick=()=>$("dLista").showModal();
$("bTela").hidden=!document.documentElement.requestFullscreen;
$("bTela").onclick=()=>(document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()).catch(()=>avisar("O navegador não permitiu a tela cheia."));
document.querySelectorAll("[data-fecha]").forEach(b=>b.onclick=()=>b.closest("dialog").close());
if(PREVIA)avisar("Prévia com sensores simulados. Toque em Simular sensores para pedalar.");

(async()=>{
  try{
    const {Mundo}=await import("./mundo.js");
    await document.fonts?.load?.("800 40px Overpass").catch(()=>{});
    mundo=new Mundo($("cena"),aj);
    const medir=()=>mundo.ajustarTamanho($("rodape").offsetHeight);
    new ResizeObserver(medir).observe($("cena"));new ResizeObserver(medir).observe($("rodape"));medir();
    document.body.classList.add("pronto");
  }catch(e){console.error(e);avisar("Não foi possível abrir a paisagem 3D neste aparelho. O treino funciona normalmente sem ela.")}
  requestAnimationFrame(quadro);painelEstrada();
})();
if(!PREVIA&&"serviceWorker" in navigator)navigator.serviceWorker.register("./sw.js").catch(()=>{});
