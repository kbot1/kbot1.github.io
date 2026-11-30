/* Tableau des scores partagé des serious games — version 2.
   Les scores partent vers un Google Apps Script (outils/scores-apps-script.gs) qui les range dans un Google Sheets,
   avec un historique pour les courbes de progression.

   AJOUTER UN JEU : inclure <script src="../scores.js"></script> dans le <head>, puis appeler
     SG.init({game:"identifiant", title:"Nom affiché", unit:"étoiles", max:30,
              who:()=>prenom, state:()=>S, apply:()=>{...rafraîchir l'affichage...}});
   avec S.st = { clé: étoiles } (ou fournir total:()=>nombre et keys:["st","best"] pour un état imbriqué),
   SG.push() après chaque sauvegarde, SG.sync() après le choix du prénom, et S.r=Date.now() lors d'une remise à zéro.
   Le jeu apparaît alors tout seul dans le tableau dès son premier score. */
(function(){
const URL_SCORES="https://script.google.com/macros/s/AKfycbxeneIVHv-T8QN9tSHrOSPIpZZqOwL1N7QR3Klwm0-E2wifdA5R6q9piul0smfnGpLv/exec";
/* jeux connus d'avance (les nouveaux jeux s'ajoutent automatiquement grâce au titre qu'ils envoient) */
const KNOWN=[
 {id:"archipel",s:"Mots",n:"L'Archipel des mots",unit:"étoiles",max:27},
 {id:"calcul",s:"Calcul",n:"L'Archipel du calcul",unit:"points",max:0},
 {id:"maths",s:"Maths",n:"L'Archipel des maths",unit:"étoiles",max:600},
 {id:"feynman2",s:"Feynman",n:"Les Formules de Feynman",unit:"étoiles",max:93},
 {id:"prehistoire",s:"Préhistoire",n:"L'Archipel de la Préhistoire",unit:"étoiles",max:30},
 {id:"revisions-ce2",s:"Révisions CE2",n:"Révisions de français CE2",unit:"points",max:0},
 {id:"sons-lecture",s:"Sons",n:"L'Archipel des sons",unit:"points",max:0},
 {id:"planetes",s:"Planètes",n:"L'Archipel des planètes",unit:"points",max:0}
];
let cfg=null,cache=null,cacheT=0,hcache=null,hcacheT=0,timer=null;
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const flatSum=o=>Object.values(o||{}).reduce((a,b)=>a+(typeof b==="object"&&b?flatSum(b):(+b||0)),0);
const deepMax=(a,b)=>{const o=Object.assign({},a||{});for(const k in (b||{})){const x=o[k],y=b[k];o[k]=(y&&typeof y==="object")?deepMax(x&&typeof x==="object"?x:{},y):Math.max(+x||0,+y||0)}return o};
const shortOf=t=>String(t).replace(/^(L'Archipel d(u|es|e la|e l') |L'Archipel |Les |La |Le |L')/,"").replace(/^./,c=>c.toUpperCase());

function games(rows){
 const list=KNOWN.map(g=>Object.assign({},g));
 (rows||[]).forEach(r=>{let g=list.find(x=>x.id===r.game);if(!g){g={id:r.game,n:r.title||r.game,s:shortOf(r.title||r.game),unit:r.unit||"points",max:r.max||0};list.push(g)}else{if(r.title)g.n=r.title;if(r.unit)g.unit=r.unit;if(r.max)g.max=r.max}});
 if(cfg&&!list.find(x=>x.id===cfg.game))list.push({id:cfg.game,n:cfg.title||cfg.game,s:shortOf(cfg.title||cfg.game),unit:cfg.unit||"étoiles",max:cfg.max||0});
 return list;
}
async function get(h){const r=await fetch(URL_SCORES+"?t="+Date.now()+(h?"&h=1":""),{cache:"no-store"});return r.json()}
async function list(force){
 if(!URL_SCORES)throw new Error("off");
 if(!force&&cache&&Date.now()-cacheT<15000)return cache;
 const j=await get(false);
 cache=(j.rows||[]).map(x=>{let d={};try{d=typeof x.detail==="string"?JSON.parse(x.detail||"{}"):(x.detail||{})}catch(e){}return{game:String(x.game),name:String(x.name),total:+x.total||0,detail:d,updated:x.updated,title:x.title||"",unit:x.unit||"",max:+x.max||0}});cacheT=Date.now();return cache;
}
async function history(){
 if(hcache&&Date.now()-hcacheT<15000)return hcache;
 const j=await get(true);hcache={v:j.v||1,hist:(j.hist||[]).map(h=>({t:Date.parse(h[0]),game:h[1],name:h[2],score:+h[3]||0})).filter(h=>h.t)};hcacheT=Date.now();return hcache;
}
const keysOf=()=>cfg.keys||["st"];
function push(){
 if(!URL_SCORES||!cfg)return;const who=cfg.who();if(!who)return;
 clearTimeout(timer);timer=setTimeout(()=>{const S=cfg.state(),detail={r:S.r||0};keysOf().forEach(k=>detail[k]=S[k]||{});
  const total=cfg.total?cfg.total():flatSum(S.st);
  fetch(URL_SCORES,{method:"POST",headers:{"Content-Type":"text/plain;charset=utf-8"},body:JSON.stringify({game:cfg.game,name:who,total,detail,title:cfg.title||"",unit:cfg.unit||"",max:cfg.max||0})}).then(()=>{cache=null;hcache=null}).catch(()=>{});
 },800);
}
function addNames(rows){try{const L=JSON.parse(localStorage.getItem("sg-joueurs")||"[]");let ch=false;rows.forEach(x=>{if(!L.some(n=>n.toLowerCase()===x.name.toLowerCase())){L.push(x.name);ch=true}});if(ch){L.sort((a,b)=>a.localeCompare(b,"fr"));localStorage.setItem("sg-joueurs",JSON.stringify(L))}return ch}catch(e){return false}}
async function sync(){
 if(!URL_SCORES||!cfg)return;const who=cfg.who();if(!who)return;
 let rows;try{rows=await list(true)}catch(e){return}
 addNames(rows);
 const me=rows.find(x=>x.game===cfg.game&&x.name.toLowerCase()===who.toLowerCase());if(cfg.who()!==who)return;
 if(!me){const S0=cfg.state();if((cfg.total?cfg.total():flatSum(S0.st))>0)push();return}
 const S=cfg.state(),d=me.detail||{},rr=+d.r||0,before=JSON.stringify(keysOf().map(k=>S[k]));
 if(rr>(S.r||0)){keysOf().forEach(k=>S[k]=JSON.parse(JSON.stringify(d[k]||{})));S.r=rr}else keysOf().forEach(k=>S[k]=deepMax(S[k],d[k]));
 cfg.apply(S.st);
 const total=cfg.total?cfg.total():flatSum(S.st);if(before!==JSON.stringify(keysOf().map(k=>S[k]))||total!==me.total)push();
}

/* ---- affichage ---- */
function ago(s){const t=Date.parse(s);if(!t)return"";const m=Math.round((Date.now()-t)/60000);if(m<2)return"à l'instant";if(m<60)return`il y a ${m} min`;const h=Math.round(m/60);if(h<24)return`il y a ${h} h`;const d=Math.round(h/24);return`il y a ${d} jour${d>1?"s":""}`}
const fmtN=n=>String(n).replace(/\B(?=(\d{3})+(?!\d))/g," ");
function boardHTML(rows,g,me){const r=rows.filter(x=>x.game===g.id&&x.total>0).sort((a,b)=>b.total-a.total||a.name.localeCompare(b.name,"fr"));
 if(!r.length)return`<p class="sgb-empty">Personne n'a encore de score ici. À toi de jouer !</p>`;
 const top=g.max||Math.max(...r.map(x=>x.total));let rank=0,prev=-1;
 return`<ol class="sgb-list">${r.map((x,i)=>{if(x.total!==prev){rank=i+1;prev=x.total}const pct=Math.min(100,Math.round(x.total/top*100));return`<li class="${me&&x.name.toLowerCase()===me.toLowerCase()?"me":""}"><span class="sgb-rank r${rank}">${rank}</span><span class="sgb-name">${esc(x.name)}<small>${esc(ago(x.updated))}</small></span><span class="sgb-bar"><i style="width:${pct}%"></i></span><b>${fmtN(x.total)} <small>${g.max?"/ "+fmtN(g.max):esc(g.unit)}</small></b></li>`}).join("")}</ol>`}

function chart(pts,g,W){
 const H=130,pl=38,pr=12,pt=12,pb=24,now=Date.now();
 const t0=Math.min(...pts.map(p=>p.t)),t1=Math.max(now,t0+36e5),top=Math.max(...pts.map(p=>p.score),1),mag=10**Math.floor(Math.log10(top*1.2)),ymax=Math.max(3,Math.ceil(top*1.2/mag)*mag);
 const X=t=>pl+(t-t0)/(t1-t0)*(W-pl-pr),Y=v=>pt+(1-v/ymax)*(H-pt-pb);
 let d="";pts.forEach((p,i)=>{d+=i?`H${X(p.t).toFixed(1)}V${Y(p.score).toFixed(1)}`:`M${X(p.t).toFixed(1)} ${Y(p.score).toFixed(1)}`});d+=`H${X(now).toFixed(1)}`;
 const same=new Date(t0).toDateString()===new Date(now).toDateString(),day=t=>same?new Date(t).toLocaleTimeString("fr-FR",{hour:"2-digit",minute:"2-digit"}):new Date(t).toLocaleDateString("fr-FR",{day:"numeric",month:"short"});
 const grid=[0,.5,1].map(f=>`<line x1="${pl}" x2="${W-pr}" y1="${Y(ymax*f)}" y2="${Y(ymax*f)}" stroke="currentColor" stroke-opacity=".12"/><text x="${pl-6}" y="${Y(ymax*f)+4}" text-anchor="end" font-size="11" fill="currentColor" fill-opacity=".6">${fmtN(Math.round(ymax*f))}</text>`).join("");
 return`<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Courbe ${esc(g.n)}">${grid}<path d="${d} V${Y(0)} H${X(t0)} Z" fill="var(--gold,#ffc23a)" fill-opacity=".18"/><path d="${d}" fill="none" stroke="var(--coral,var(--red,#ff6b4a))" stroke-width="2.5" stroke-linejoin="round"/>${pts.map(p=>`<circle cx="${X(p.t)}" cy="${Y(p.score)}" r="3" fill="var(--coral,var(--red,#ff6b4a))"/>`).join("")}<text x="${pl}" y="${H-6}" font-size="11" fill="currentColor" fill-opacity=".6">${day(t0)}</text><text x="${W-pr}" y="${H-6}" font-size="11" text-anchor="end" fill="currentColor" fill-opacity=".6">aujourd'hui</text></svg>`;
}
async function renderProgress(body,me,pickName){
 let rows,H;try{[rows,H]=await Promise.all([list(),history()])}catch(e){body.innerHTML=`<p class="sgb-empty">Impossible de charger les scores pour l'instant.</p>`;return}
 if(H.v<2){body.innerHTML=`<p class="sgb-empty">Les courbes demandent la mise à jour du script Google des scores (version 2).</p>`;return}
 const names=[...new Set(rows.filter(r=>r.total>0).map(r=>r.name))].sort((a,b)=>a.localeCompare(b,"fr"));
 if(!names.length){body.innerHTML=`<p class="sgb-empty">Pas encore de partie enregistrée.</p>`;return}
 const who=pickName&&names.find(n=>n.toLowerCase()===pickName.toLowerCase())||names[0];
 const G=games(rows),W=Math.max(240,Math.min((body.clientWidth||480)-24,640));
 const per=G.map(g=>({g,pts:H.hist.filter(h=>h.game===g.id&&h.name.toLowerCase()===who.toLowerCase()).sort((a,b)=>a.t-b.t)})).filter(x=>x.pts.length);
 body.innerHTML=`<div class="sgb-who">${names.map(n=>`<button type="button" data-n="${esc(n)}" aria-pressed="${n===who}">${esc(n)}</button>`).join("")}</div>`+
  (per.length?per.map(({g,pts})=>{const last=pts[pts.length-1].score,first=pts[0].score;return`<figure class="sgb-fig"><figcaption><b>${esc(g.n)}</b><span>${fmtN(last)} ${g.max?"/ "+fmtN(g.max)+" ":""}${esc(g.unit)}${pts.length>1&&last>first?` · +${fmtN(last-first)} depuis le ${new Date(pts[0].t).toLocaleDateString("fr-FR",{day:"numeric",month:"long"})}`:""}</span></figcaption>${chart(pts,g,W)}</figure>`}).join("")+`<p class="sgb-note">La courbe monte à chaque nouveau record.</p>`
  :`<p class="sgb-empty">Pas encore d'historique pour ${esc(who)}. Il se remplit à chaque nouvelle partie.</p>`);
 body.querySelectorAll(".sgb-who button").forEach(b=>b.onclick=()=>renderProgress(body,me,b.dataset.n));
}
async function render(box,gid,me){
 let rows=null;try{rows=URL_SCORES?await list():null}catch(e){}
 const G=games(rows);if(gid!=="__prog"&&!G.find(g=>g.id===gid))gid=G[0].id;
 box.innerHTML=`<div class="sgb-tabs" role="tablist">${G.map(g=>`<button type="button" role="tab" data-g="${esc(g.id)}" aria-selected="${g.id===gid}">${esc(g.s)}</button>`).join("")}<button type="button" role="tab" data-g="__prog" aria-selected="${gid==="__prog"}" class="sgb-prog">Progression</button></div><div class="sgb-body"><p class="sgb-empty">Chargement…</p></div>`;
 box.querySelectorAll(".sgb-tabs button").forEach(b=>b.onclick=()=>render(box,b.dataset.g,me));
 const body=box.querySelector(".sgb-body");
 if(!URL_SCORES){body.innerHTML=`<p class="sgb-empty">Le tableau des scores en ligne n'est pas encore activé.</p>`;return}
 if(!rows){body.innerHTML=`<p class="sgb-empty">Impossible de charger les scores pour l'instant. Vérifie la connexion internet.</p>`;return}
 if(gid==="__prog")return renderProgress(body,me,me);
 const g=G.find(x=>x.id===gid);body.innerHTML=`<h3 class="sgb-h">${esc(g.n)}</h3>`+boardHTML(rows,g,me);
}
const css=`.sgb-tabs{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 14px}.sgb-tabs button,.sgb-who button{min-height:44px;border:2px solid var(--line,#ddd);background:none;border-radius:14px;padding:6px 12px;font:inherit;font-weight:800;font-size:15px;color:inherit;cursor:pointer}.sgb-tabs button[aria-selected=true],.sgb-who button[aria-pressed=true]{background:var(--coral,var(--red,#ff6b4a));border-color:transparent;color:#fff}.sgb-tabs .sgb-prog{border-style:dashed}.sgb-tabs .sgb-prog[aria-selected=true]{border-style:solid}
.sgb-who{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 14px}.sgb-fig{margin:0 0 14px;padding:10px 12px;border-radius:14px;background:rgba(127,127,127,.08)}.sgb-fig figcaption{display:flex;flex-wrap:wrap;justify-content:space-between;gap:2px 12px;margin-bottom:4px}.sgb-fig figcaption span{font-size:14px;opacity:.8}.sgb-fig svg{display:block;max-width:100%;height:auto}.sgb-note{font-size:14px;opacity:.75;margin:4px 0 0}
.sgb-h{font-family:"Baloo 2",Nunito,sans-serif;font-size:22px;margin:0 0 10px}.sgb-list{list-style:none;margin:0;padding:0;display:grid;gap:8px}.sgb-list li{display:grid;grid-template-columns:2.2em minmax(0,1fr) minmax(60px,30%) auto;gap:10px;align-items:center;padding:8px 10px;border-radius:14px;background:rgba(127,127,127,.08)}.sgb-list li.me{outline:3px solid var(--gold,#ffc23a)}
.sgb-rank{font-weight:800;text-align:center;font-size:17px;width:2em;height:2em;line-height:2em;border-radius:50%}.sgb-rank.r1{background:#ffc23a;color:#3a2600}.sgb-rank.r2{background:#cbd5e1;color:#1e293b}.sgb-rank.r3{background:#d6a06a;color:#3a2000}.sgb-name{font-weight:800;overflow-wrap:anywhere}.sgb-name small{display:block;font-weight:600;font-size:13px;opacity:.7}.sgb-bar{height:10px;border-radius:99px;background:rgba(127,127,127,.2);overflow:hidden}.sgb-bar i{display:block;height:100%;background:var(--gold,#ffc23a)}.sgb-list b{white-space:nowrap}.sgb-list b small{font-weight:600;opacity:.7}
.sgb-empty{margin:8px 0;font-size:17px}dialog.sgb-dlg{border:0;border-radius:24px;padding:24px;width:min(640px,94vw);max-height:88vh;overflow:auto;background:var(--card,#fff);color:var(--ink,#111);box-shadow:0 20px 60px rgba(0,0,0,.4)}dialog.sgb-dlg::backdrop{background:rgba(0,0,0,.55)}.sgb-top{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:12px}.sgb-top h2{font-family:"Baloo 2",Nunito,sans-serif;font-size:28px;margin:0}.sgb-x{min-width:44px;min-height:44px;border:0;border-radius:12px;background:rgba(127,127,127,.15);font-size:22px;cursor:pointer;color:inherit}
@media(max-width:520px){.sgb-list li{grid-template-columns:2em minmax(0,1fr) auto}.sgb-bar{display:none}}`;
function addCss(){if(document.getElementById("sgb-css"))return;const s=document.createElement("style");s.id="sgb-css";s.textContent=css;document.head.appendChild(s)}
function openDialog(){addCss();let d=document.getElementById("sgb-dlg");if(!d){d=document.createElement("dialog");d.id="sgb-dlg";d.className="sgb-dlg";d.setAttribute("aria-labelledby","sgb-t");d.innerHTML=`<div class="sgb-top"><h2 id="sgb-t">Tableau des scores</h2><button type="button" class="sgb-x" aria-label="Fermer">×</button></div><div class="sgb-box"></div>`;document.body.appendChild(d);d.querySelector(".sgb-x").onclick=()=>{try{d.close()}catch(e){d.removeAttribute("open")}};d.addEventListener("click",e=>{if(e.target===d){try{d.close()}catch(_){}}})}
 try{d.showModal()}catch(e){d.setAttribute("open","")}render(d.querySelector(".sgb-box"),cfg?cfg.game:KNOWN[0].id,cfg?cfg.who():"")}
function init(c){cfg=c;const go=()=>{const z=document.getElementById("zeroBtn"),h=z?z.parentNode:document.querySelector("header");if(h&&!document.getElementById("sgb-btn")){const b=document.createElement("button");b.type="button";b.id="sgb-btn";b.className="whochip";b.textContent="Tableau des scores";b.onclick=openDialog;z?h.insertBefore(b,z):h.appendChild(b)}};if(URL_SCORES)list(true).then(r=>{if(addNames(r)&&cfg.names)cfg.names()}).catch(()=>{});document.readyState==="loading"?document.addEventListener("DOMContentLoaded",go):go()}
window.SG={init,push,sync,render:(box,gid)=>{addCss();render(box,gid||KNOWN[0].id,"")},on:!!URL_SCORES};
})();
