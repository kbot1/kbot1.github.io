/* Tableau des scores partagé des serious games.
   Les scores sont envoyés à un script Google Apps Script (web app) qui les range dans un Google Sheets.
   Pour l'activer : coller l'URL du web app ci-dessous (voir outils/scores-apps-script.gs). */
(function(){
const URL_SCORES="https://script.google.com/macros/s/AKfycbxeneIVHv-T8QN9tSHrOSPIpZZqOwL1N7QR3Klwm0-E2wifdA5R6q9piul0smfnGpLv/exec";
const GAMES=[
 {id:"archipel",s:"Mots",n:"L'Archipel des mots",max:27,href:"archipel-des-mots/"},
 {id:"maths",s:"Maths",n:"L'Archipel des maths",max:600,href:"maths/"},
 {id:"feynman2",s:"Feynman",n:"Les Formules de Feynman",max:93,href:"formules-de-feynman/"},
 {id:"prehistoire",s:"Préhistoire",n:"L'Archipel de la Préhistoire",max:30,href:"prehistoire/"}
];
let cfg=null,cache=null,cacheT=0,timer=null;
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const totalOf=st=>Object.values(st||{}).reduce((a,b)=>a+(+b||0),0);

async function list(force){
 if(!URL_SCORES)throw new Error("off");
 if(!force&&cache&&Date.now()-cacheT<15000)return cache;
 const r=await fetch(URL_SCORES+"?t="+Date.now(),{cache:"no-store"});const j=await r.json();
 cache=(j.rows||[]).map(x=>{let d={};try{d=typeof x.detail==="string"?JSON.parse(x.detail||"{}"):(x.detail||{})}catch(e){}return{game:String(x.game),name:String(x.name),total:+x.total||0,detail:d,updated:x.updated}});cacheT=Date.now();return cache;
}
function push(){
 if(!URL_SCORES||!cfg)return;const who=cfg.who();if(!who)return;
 clearTimeout(timer);timer=setTimeout(()=>{const S=cfg.state();
  fetch(URL_SCORES,{method:"POST",headers:{"Content-Type":"text/plain;charset=utf-8"},body:JSON.stringify({game:cfg.game,name:who,total:totalOf(S.st),detail:{st:S.st,r:S.r||0}})}).then(()=>{cache=null}).catch(()=>{});
 },800);
}
async function sync(){
 if(!URL_SCORES||!cfg)return;const who=cfg.who();if(!who)return;
 let rows;try{rows=await list(true)}catch(e){return}
 addNames(rows);
 const me=rows.find(x=>x.game===cfg.game&&x.name.toLowerCase()===who.toLowerCase());if(!me||cfg.who()!==who)return;
 const S=cfg.state(),rst=me.detail.st||{},rr=+me.detail.r||0;let st;
 if(rr>(S.r||0)){st=Object.assign({},rst);S.r=rr}else{st=Object.assign({},S.st);for(const k in rst)st[k]=Math.max(+st[k]||0,+rst[k]||0)}
 const changed=JSON.stringify(st)!==JSON.stringify(S.st);S.st=st;cfg.apply(st);if(changed||totalOf(st)!==me.total)push();
}
/* ---- tableau ---- */
function ago(s){const t=Date.parse(s);if(!t)return"";const m=Math.round((Date.now()-t)/60000);if(m<2)return"à l'instant";if(m<60)return`il y a ${m} min`;const h=Math.round(m/60);if(h<24)return`il y a ${h} h`;const d=Math.round(h/24);return`il y a ${d} jour${d>1?"s":""}`}
function boardHTML(rows,gid,me){const g=GAMES.find(x=>x.id===gid);const r=rows.filter(x=>x.game===gid&&x.total>0).sort((a,b)=>b.total-a.total||a.name.localeCompare(b.name,"fr"));
 if(!r.length)return`<p class="sgb-empty">Personne n'a encore d'étoile ici. À toi de jouer !</p>`;
 let rank=0,prev=-1;return`<ol class="sgb-list">${r.map((x,i)=>{if(x.total!==prev){rank=i+1;prev=x.total}const pct=Math.round(x.total/g.max*100);return`<li class="${me&&x.name.toLowerCase()===me.toLowerCase()?"me":""}"><span class="sgb-rank r${rank}">${rank}</span><span class="sgb-name">${esc(x.name)}<small>${esc(ago(x.updated))}</small></span><span class="sgb-bar"><i style="width:${pct}%"></i></span><b>${x.total} <small>/ ${g.max}</small></b></li>`}).join("")}</ol>`}
async function render(box,gid,me){
 box.innerHTML=`<div class="sgb-tabs" role="tablist">${GAMES.map(g=>`<button type="button" role="tab" data-g="${g.id}" aria-selected="${g.id===gid}">${esc(g.s)}</button>`).join("")}</div><div class="sgb-body"><p class="sgb-empty">Chargement des scores…</p></div>`;
 box.querySelectorAll(".sgb-tabs button").forEach(b=>b.onclick=()=>render(box,b.dataset.g,me));
 const body=box.querySelector(".sgb-body");
 if(!URL_SCORES){body.innerHTML=`<p class="sgb-empty">Le tableau des scores en ligne n'est pas encore activé.</p>`;return}
 try{const rows=await list();body.innerHTML=`<h3 class="sgb-h">${esc(GAMES.find(x=>x.id===gid).n)}</h3>`+boardHTML(rows,gid,me)}
 catch(e){body.innerHTML=`<p class="sgb-empty">Impossible de charger les scores pour l'instant. Vérifie la connexion internet.</p>`}
}
const css=`.sgb-tabs{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 14px}.sgb-tabs button{min-height:44px;border:2px solid var(--line,#ddd);background:none;border-radius:14px;padding:6px 12px;font:inherit;font-weight:800;font-size:15px;color:inherit;cursor:pointer}.sgb-tabs button[aria-selected=true]{background:var(--coral,var(--red,#ff6b4a));border-color:transparent;color:#fff}
.sgb-h{font-family:"Baloo 2",Nunito,sans-serif;font-size:22px;margin:0 0 10px}.sgb-list{list-style:none;margin:0;padding:0;display:grid;gap:8px}.sgb-list li{display:grid;grid-template-columns:2.2em minmax(0,1fr) minmax(60px,30%) auto;gap:10px;align-items:center;padding:8px 10px;border-radius:14px;background:rgba(127,127,127,.08)}.sgb-list li.me{outline:3px solid var(--gold,#ffc23a)}
.sgb-rank{font-weight:800;text-align:center;font-size:17px;width:2em;height:2em;line-height:2em;border-radius:50%}.sgb-rank.r1{background:#ffc23a;color:#3a2600}.sgb-rank.r2{background:#cbd5e1;color:#1e293b}.sgb-rank.r3{background:#d6a06a;color:#3a2000}.sgb-name{font-weight:800;overflow-wrap:anywhere}.sgb-name small{display:block;font-weight:600;font-size:13px;opacity:.7}.sgb-bar{height:10px;border-radius:99px;background:rgba(127,127,127,.2);overflow:hidden}.sgb-bar i{display:block;height:100%;background:var(--gold,#ffc23a)}.sgb-list b{white-space:nowrap}.sgb-list b small{font-weight:600;opacity:.7}
.sgb-empty{margin:8px 0;font-size:17px}dialog.sgb-dlg{border:0;border-radius:24px;padding:24px;width:min(560px,94vw);max-height:86vh;overflow:auto;background:var(--card,#fff);color:var(--ink,#111);box-shadow:0 20px 60px rgba(0,0,0,.4)}dialog.sgb-dlg::backdrop{background:rgba(0,0,0,.55)}.sgb-top{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:12px}.sgb-top h2{font-family:"Baloo 2",Nunito,sans-serif;font-size:28px;margin:0}.sgb-x{min-width:44px;min-height:44px;border:0;border-radius:12px;background:rgba(127,127,127,.15);font-size:22px;cursor:pointer;color:inherit}
@media(max-width:520px){.sgb-list li{grid-template-columns:2em minmax(0,1fr) auto}.sgb-bar{display:none}}`;
function addCss(){if(document.getElementById("sgb-css"))return;const s=document.createElement("style");s.id="sgb-css";s.textContent=css;document.head.appendChild(s)}
function openDialog(){addCss();let d=document.getElementById("sgb-dlg");if(!d){d=document.createElement("dialog");d.id="sgb-dlg";d.className="sgb-dlg";d.setAttribute("aria-labelledby","sgb-t");d.innerHTML=`<div class="sgb-top"><h2 id="sgb-t">Tableau des scores</h2><button type="button" class="sgb-x" aria-label="Fermer">×</button></div><div class="sgb-box"></div>`;document.body.appendChild(d);d.querySelector(".sgb-x").onclick=()=>{try{d.close()}catch(e){d.removeAttribute("open")}};d.addEventListener("click",e=>{if(e.target===d){try{d.close()}catch(_){}}})}
 render(d.querySelector(".sgb-box"),cfg?cfg.game:GAMES[0].id,cfg?cfg.who():"");try{d.showModal()}catch(e){d.setAttribute("open","")}}
function addNames(rows){try{const L=JSON.parse(localStorage.getItem("sg-joueurs")||"[]");let ch=false;rows.forEach(x=>{if(!L.some(n=>n.toLowerCase()===x.name.toLowerCase())){L.push(x.name);ch=true}});if(ch){L.sort((a,b)=>a.localeCompare(b,"fr"));localStorage.setItem("sg-joueurs",JSON.stringify(L))}return ch}catch(e){return false}}
function init(c){cfg=c;const go=()=>{const z=document.getElementById("zeroBtn"),h=z?z.parentNode:document.querySelector("header");if(h&&!document.getElementById("sgb-btn")){const b=document.createElement("button");b.type="button";b.id="sgb-btn";b.className="whochip";b.textContent="Tableau des scores";b.onclick=openDialog;z?h.insertBefore(b,z):h.appendChild(b)}};if(URL_SCORES)list(true).then(r=>{if(addNames(r)&&cfg.names)cfg.names()}).catch(()=>{});document.readyState==="loading"?document.addEventListener("DOMContentLoaded",go):go()}
window.SG={init,push,sync,render:(box,gid)=>{addCss();render(box,gid||GAMES[0].id,"")},games:GAMES,on:!!URL_SCORES};
})();
