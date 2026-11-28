/* Test du Holocron : à lancer avant chaque publication (npm test).
   1) vérifie la cohérence du contenu PUBLIE ;
   2) part d'un état v2 de la tablette (carnet, leçons commencées, séances, contrat) et vérifie la migration ;
   3) simule 60 jours de séances sur la même tablette : planificateur espacé, aucune carte perdue,
      durées respectées, part de papier, leçons découvertes, révision libre. */
const {JSDOM}=require('jsdom');
const fs=require('fs'), path=require('path'), assert=require('assert');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const norm=s=>String(s).toLowerCase().replace(/[’`´]/g,"'").replace(/\s+/g," ").trim();

/* ---------- 1. Contenu ---------- */
function extrairePublie(){
  const dom=new JSDOM(html.replace(/<script>[\s\S]*<\/script>/,''),{runScripts:"outside-only"});
  const m=html.match(/var PUBLIE = ([\s\S]*?);\n/); assert(m,"objet PUBLIE introuvable");
  return dom.window.eval('('+m[1]+')');
}
const P=extrairePublie(), erreurs=[];
const err=(m)=>erreurs.push(m);
assert(html.includes('name="robots" content="noindex'),"balise noindex manquante");
assert(!/fetch\(|XMLHttpRequest|claude\.use\(/.test(html.replace(/window\.claude/g,'')),"appel réseau ou capacité Claude interdits");
assert(!/vueOrth|variantesAuto|it\("orth"/.test(html),"les choix piégés en orthographe ont été supprimés (v3) : ils ne doivent pas revenir");
if(P.semaine){
  const s=P.semaine;
  if(!/^\d{4}-\d{2}-\d{2}$/.test(s.id)) err("semaine.id doit être AAAA-MM-JJ");
  else if(new Date(s.id+"T12:00:00").getDay()!==3) err("semaine.id doit être un mercredi : "+s.id);
  if(!s.regle||!s.regle.titre) err("semaine.regle.titre manquant");
  const vus=new Set();
  (s.mots||[]).forEach((m,i)=>{ if(!m.mot||!m.phrase) err("mot "+i+" incomplet"); else if(vus.has(norm(m.mot))) err("mot en double : "+m.mot); else vus.add(norm(m.mot)); });
  if(!(s.mots||[]).length) err("aucun mot");
  (s.rates||[]).forEach(r=>{ if(!(s.mots||[]).some(m=>m.mot.toLowerCase()===String(r).toLowerCase().trim())) err("semaine.rates : « "+r+" » n'est pas écrit comme dans la liste des mots"); });
  (s.pieges||[]).forEach((p,i)=>{
    if(!p.phrase||p.phrase.indexOf("___")<0) err("piège "+i+" sans ___");
    if(!Array.isArray(p.options)||p.options.indexOf(p.reponse)<0) err("piège "+i+" : réponse absente des options");
    if(!p.test) err("piège "+i+" sans test");
  });
}
/* archives des semaines passées (révisions et planificateur) */
(P.archives||[]).forEach(a=>{ const n="archive "+a.id;
  if(!a.id||!(a.mots||[]).length) err(n+" : id ou mots manquants");
  (a.mots||[]).forEach(m=>{ if(!m.mot||!m.phrase) err(n+" : mot « "+m.mot+" » incomplet (mot + phrase)"); });
  (a.pieges||[]).forEach((p,i)=>{ if(!p.phrase||p.phrase.indexOf("___")<0||!Array.isArray(p.options)||p.options.indexOf(p.reponse)<0) err(n+" : piège "+i+" invalide"); }); });
const vusCarnet=new Set();
(P.carnet||[]).forEach((x,i)=>{ if(!x.mot||!x.phrase) err("carnet "+i+" : mot ou phrase manquant"); else if(vusCarnet.has(x.mot.toLowerCase())) err("carnet : doublon « "+x.mot+" »"); else vusCarnet.add(x.mot.toLowerCase()); });
const ids=new Set();
(P.lecons||[]).forEach((l,i)=>{
  if(!l.id) err("leçon "+i+" sans id"); else if(ids.has(l.id)) err("id de leçon en double : "+l.id); else ids.add(l.id);
  if(l.echeance && !/^\d{4}-\d{2}-\d{2}$/.test(l.echeance)) err("échéance invalide : "+l.id);
  if(!(l.essentiel||[]).length) err("leçon "+l.id+" sans essentiel");
  ["souvenir","compris"].forEach(k=>(l[k]||[]).forEach((q,j)=>{ if(!q.q||!Array.isArray(q.options)||q.options.indexOf(q.reponse)<0) err("leçon "+l.id+" "+k+" "+j+" : réponse absente des options"); }));
  (l.recite||[]).forEach((q,j)=>{ if(!q.q||!q.r) err("leçon "+l.id+" recite "+j+" incomplet");
    else if(!Array.isArray(q.options)||q.options.length<3||q.options.indexOf(q.r)<0) err("leçon "+l.id+" recite "+j+" : il faut options = [r + au moins 2 réponses proches]"); });
  /* chaque question est une carte du planificateur : son texte doit être unique dans la leçon */
  const qs=new Set(); ["recite","souvenir","compris"].forEach(k=>(l[k]||[]).forEach(q=>{ const c=norm(q.q||"")+"|"+norm(q.reponse||q.r||""); if(qs.has(c)) err("leçon "+l.id+" : question en double « "+q.q+" »"); qs.add(c); }));
});
if(P.packs){
  if(new Date(P.packs.cycle+"T12:00:00").getDay()!==3) err("packs.cycle doit être un mercredi");
  /* chaque dictée du week-end (texte A) doit contenir TOUS les mots de la liste (pluriel accepté ; une des deux formes pour les adjectifs) */
  const L="A-Za-zÀ-ÖØ-öø-ÿŒœ0-9\\-";
  const contient=(t,mot)=>mot.split(",").map(x=>x.trim().replace(/^(un|une|le|la|les)\s+/i,"")).some(c=>
    new RegExp("(^|[^"+L+"])"+c.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+"(s|x)?(?=[^"+L+"]|$)","i").test(t));
  ["pack1","pack2"].forEach(k=>{ const p=P.packs[k]; if(!p||!p.texteA||!P.semaine) return;
    const formes=p.formes||{}; /* formes conjuguées ou accordées acceptées : {mot de la liste: [formes]} */
    Object.keys(formes).forEach(k=>{ if(!(P.semaine.mots||[]).some(m=>m.mot===k)) err(k+" : pack.formes vise un mot absent de la liste"); [].concat(formes[k]).forEach(fm=>{ if(!contient(p.texteA,fm)) err("pack.formes « "+fm+" » absent du texte A"); }); });
    const manquants=(P.semaine.mots||[]).map(m=>m.mot).filter(m=>!contient(p.texteA,m) && ![].concat(formes[m]||[]).some(fm=>contient(p.texteA,fm)));
    if(manquants.length) err(k+" : mots absents du texte A : "+manquants.join(" · ")); });
  ["pack1","pack2"].forEach(k=>{ const p=P.packs[k]; if(!p) return; if(!p.texteA||!p.texteB) err(k+" incomplet");
    (p.erreursB||[]).forEach((e,j)=>{ if(p.texteB.indexOf(e.faute)<0) err(k+" : faute "+j+" (« "+e.faute+" ») absente du texte B"); }); });
}
if(erreurs.length){ console.error("CONTENU INVALIDE :\n - "+erreurs.join("\n - ")); process.exit(1); }
console.log("✓ Contenu cohérent ("+((P.semaine&&P.semaine.mots)||[]).length+" mots, "+(P.lecons||[]).length+" leçon(s), "+(P.archives||[]).length+" semaines archivées)");

/* ---------- 2. État v2 de départ (comme sur la tablette avant la v3) ---------- */
const base=P.semaine ? new Date(P.semaine.id+"T12:00:00") : new Date();
const isoJ=n=>{ const x=new Date(base); x.setDate(x.getDate()+n); return x.toISOString().slice(0,10); };
const lecNormales=(P.lecons||[]).filter(l=>!l.revisionSeule && !(l.echeance && l.echeance<isoJ(0)));
const lec1=lecNormales[0], lec3=lecNormales[1];
const etatV2={
  "carnet/mots":{mots:[
      ...(P.carnet||[]).slice(0,6).map(x=>({mot:x.mot,phrase:x.phrase,semaine:x.semaine||"avant",ajoute:isoJ(-30),vu:isoJ(-8),serie:1,erreurs:2})),
      {mot:"pendant",phrase:"Il a dormi pendant tout le voyage.",semaine:"avant",ajoute:isoJ(-20),vu:isoJ(-6),serie:0,erreurs:1},
      ...(P.archives&&P.archives[0]?P.archives[0].mots.slice(0,3).map(m=>({mot:m.mot,phrase:m.phrase,semaine:P.archives[0].id,ajoute:isoJ(-40),vu:isoJ(-13),serie:0,erreurs:3})):[])],
    sortis:4, importes:(P.carnet||[]).map(x=>norm(x.mot))},
  "etat/lecons":{etats:{}},
  ["contrat/"+isoJ(-7)]:{mer:true,sam:true,dim:true,ratesPapier:["pendant"]},
  ["seances/"+isoJ(-2)]:{date:isoJ(-2),cycle:isoJ(-7),contenu:isoJ(-7),debut:0,fin:0,termine:true,complet:true,points:24,pieges:[{r:"mot",x:"pendant"}],missions:{},ouvertures:[]},
  "etat/deblocage":{date:null}
};
if(lec1) etatV2["etat/lecons"].etats[lec1.id]={passages:[isoJ(-1)],rates:[(lec1.souvenir||[{}])[0].q]};
if(lec3) etatV2["etat/lecons"].etats[lec3.id]={passages:[isoJ(-6),isoJ(-5),isoJ(-3)],rates:[]};
const v2Avant=JSON.parse(JSON.stringify(etatV2));

/* ---------- 3. Simulation ---------- */
const REPONSES=new Map(); const ajouteRep=(q,r)=>{ const k=norm(q); if(!REPONSES.has(k)) REPONSES.set(k,new Set()); REPONSES.get(k).add(r); };
(P.lecons||[]).forEach(l=>{ (l.recite||[]).forEach(q=>ajouteRep(q.q,q.r)); ["souvenir","compris"].forEach(k=>(l[k]||[]).forEach(q=>ajouteRep(q.q,q.reponse))); });
[P.semaine,...(P.archives||[])].filter(Boolean).forEach(s=>(s.pieges||[]).forEach(p=>ajouteRep(p.phrase.replace("___","?"),p.reponse)));
let stock=JSON.stringify(etatV2);
let graine=42; const hasard=()=>{ graine=(graine*1103515245+12345)%2147483648; return graine/2147483648; };
const lire=()=>JSON.parse(stock);
const papiers=[], depassements=[];
let revus=0, cartesTotal=0, idsAvant=new Set();
async function seance(date,opts){
  opts=opts||{};
  const dom=new JSDOM(html,{runScripts:"dangerously",url:"https://holocron.test/",beforeParse(w){
    const RD=w.Date, fixe=new RD(date).getTime();
    class FD extends RD{constructor(...a){ if(a.length===0) super(fixe); else super(...a);} static now(){return fixe;}}
    w.Date=FD;
    const si=w.setInterval.bind(w); w.setInterval=(f,t)=>si(f,Math.max(1,Math.floor(t/100))); /* accélère le chrono de relecture */
    w.SpeechSynthesisUtterance=function(t){this.text=t;};
    w.speechSynthesis={speaking:false,pending:false,paused:false,getVoices:()=>[],speak(){},cancel(){},resume(){}};
    if(stock) w.localStorage.setItem('holocron-v2',stock);
  }});
  const w=dom.window,d=w.document, errs=[];
  w.addEventListener('error',e=>errs.push(e.message));
  const pause=(ms)=>new Promise(r=>setTimeout(r,ms));
  await pause(60);
  if(opts.revision){ const rv=d.querySelector('#rev'); assert(rv,date+" : bouton Révisions absent"); rv.click(); await pause(10);
    const g=d.querySelector('#grande'); assert(g,date+" : grande révision absente"); g.click(); await pause(30); }
  const go=opts.revision ? {click(){}} : d.querySelector('#go');
  if(!go && /Pas de séance à l'écran/.test(d.body.textContent)){ stock=w.localStorage.getItem('holocron-v2'); w.close(); return "rien"; }
  assert(go,date+" : bouton de séance absent");
  go.click(); await pause(20);
  let k=0, dicte=0, retours=0;
  for(let n=0;n<4000;n++){
    const c=d.querySelector('#carte'); if(!c) break;
    if(/Il revient|reviendra tout à l'heure|On le revoit/.test(c.textContent)) retours++;
    if((/Mot n°|Phrase \d+ sur/.test(c.textContent) && d.querySelector('#suite')) || d.querySelector('.orth:not([disabled])')) dicte++;
    const cp=d.querySelector('#codeP'); if(cp){ cp.value="2808"; d.querySelector('#okP').click(); await pause(1); continue; } /* dictée avec un parent */
    const v=d.querySelector('#verif');
    if(v&&v.disabled){ await pause(500); continue; }
    const s=d.querySelector('#suite'); if(s){ s.click(); await pause(1); continue; }
    const orth=[...d.querySelectorAll('.orth:not([disabled])')];
    if(orth.length){ const juste=hasard()<0.85; orth.find(b=>b.dataset.v===(juste?"juste":"faux")).click(); await pause(1); continue; }
    const o=[...d.querySelectorAll('.opt:not([disabled]),.emo:not([disabled])')];
    if(o.length){ /* un élève réaliste : la bonne réponse 85 % du temps */
      const ph=d.querySelector('#carte .phrase'), bons=ph?(REPONSES.get(norm(ph.textContent))||new Set()):new Set();
      const juste=o.filter(b=>bons.has(b.dataset.o)), faux=o.filter(b=>!bons.has(b.dataset.o));
      const b=(juste.length&&(hasard()<0.85||!faux.length))?juste[0]:(faux.length?faux[(k++)%faux.length]:o[0]);
      b.click(); await pause(1); continue; }
    if(v){ v.click(); await pause(1); continue; }
    break;
  }
  await pause(80);
  assert(d.querySelector('.bilan'),date+" : la séance n'arrive pas au bilan ("+((d.querySelector('#carte')||d.body).textContent.replace(/\s+/g,' ').slice(0,200))+")");
  assert.deepStrictEqual(errs,[],date+" : erreurs JavaScript "+errs.join(" | "));
  if(opts.mots) assert(dicte>0,date+" : aucun mot travaillé dans la séance");
  const pts=d.querySelector('.gros').textContent;
  if(opts.revision){ d.querySelector('#acc').click(); await pause(30); assert(d.querySelector('#go')||/Pas de séance/.test(d.body.textContent),date+" : après une révision, la séance du jour doit rester possible"); }
  stock=w.localStorage.getItem('holocron-v2');
  w.close();
  return {pts, retours};
}
function verifierEtat(jour,label){
  const st=lire(), cartes=st["etat/cartes"]; assert(cartes&&cartes.c,label+" : état du planificateur absent");
  const idsMaint=new Set(Object.keys(cartes.c));
  idsAvant.forEach(id=>assert(idsMaint.has(id),label+" : carte perdue « "+id+" »"));
  idsAvant=idsMaint;
  for(const [id,c] of Object.entries(cartes.c)){
    assert(c.b>=0 && c.b<=6, label+" : boîte invalide pour "+id);
    assert(/^\d{4}-\d{2}-\d{2}$/.test(c.due), label+" : date invalide pour "+id);
    if(c.vu===jour) assert(c.due>jour, label+" : la carte « "+id+" » vue aujourd'hui doit revenir plus tard (due "+c.due+")");
  }
  /* l'état v2 n'est jamais effacé */
  assert(st["carnet/mots"] && st["carnet/mots"].mots.length>=v2Avant["carnet/mots"].mots.length, label+" : le carnet v2 a été effacé");
  assert.deepStrictEqual(st["contrat/"+isoJ(-7)], v2Avant["contrat/"+isoJ(-7)], label+" : contrat v2 modifié");
  assert(st["seances/"+isoJ(-2)], label+" : séance v2 effacée");
  Object.keys(v2Avant["etat/lecons"].etats).forEach(id=>{ const a=v2Avant["etat/lecons"].etats[id].passages, b=((st["etat/lecons"].etats||{})[id]||{}).passages||[];
    assert(a.every((x,i)=>b[i]===x), label+" : passages de la leçon "+id+" perdus"); });
  return cartes;
}
(async()=>{
  /* Jour 0 (mercredi de la feuille en cours) : migration de l'état v2 */
  const r0=await seance(isoJ(0)+"T18:40:00",{mots:true});
  let st=lire(), cartes=st["etat/cartes"];
  v2Avant["carnet/mots"].mots.forEach(x=>{ const id="m:"+norm(x.mot); assert(cartes.c[id],"migration : le mot du carnet « "+x.mot+" » n'est pas dans le planificateur"); });
  if(lec1) cartesLecon(lec1).forEach(id=>assert(cartes.c[id],"migration : la leçon commencée "+lec1.id+" doit avoir toutes ses cartes ("+id+")"));
  assert(!lec3 || cartes.lecons.indexOf(lec3.id)<0,"migration : une leçon terminée (3 passages) ne doit pas être reprogrammée d'un bloc");
  idsAvant=new Set(Object.keys(cartes.c));
  verifierEtat(isoJ(0),"jour 0");
  console.log("✓ Migration de l'état v2 : "+v2Avant["carnet/mots"].mots.length+" mots du carnet, leçon commencée, contrat et séances conservés ("+Object.keys(cartes.c).length+" cartes)");
  let retoursTot=r0.retours, seances=1, rien=0;
  for(let n=1;n<=60;n++){
    const jour=isoJ(n), dow=new Date(jour+"T12:00:00").getDay(), h=(dow===6||dow===0)?"10:00:00":"18:00:00";
    const avecMots = n<=5; /* première semaine : le cycle de la feuille en cours */
    const r=await seance(jour+"T"+h,{mots:avecMots});
    if(r==="rien"){ rien++; continue; }
    seances++; retoursTot+=r.retours;
    if(n===9) await seance(jour+"T20:00:00",{revision:true}); /* une grande révision, en plus de la séance du jour */
    verifierEtat(jour,"jour "+n);
    const s=Object.entries(lire()).filter(([k,v])=>k.startsWith("seances/")&&v.date===jour&&!v.revision).map(([k,v])=>v)[0];
    if(s && s.estime){ papiers.push(s.papier/s.estime); if(s.estime>s.duree*60) depassements.push(jour+" ("+Math.round(s.estime/60)+" min prévues pour "+s.duree+")"); }
  }
  cartes=lire()["etat/cartes"];
  const reg=enregistre(); const dues=Object.values(cartes.c).filter(c=>c.due<=isoJ(60)).length;
  const boites=[0,0,0,0,0,0,0]; Object.values(cartes.c).forEach(c=>boites[c.b]++);
  assert(depassements.length===0,"durées dépassées : "+depassements.join(", "));
  assert(retoursTot>0,"une carte ratée doit revenir dans la même séance");
  const decouvrir=(P.lecons||[]).filter(l=>!l.revisionSeule && !(l.echeance && l.echeance<isoJ(0)) && !((v2Avant["etat/lecons"].etats[l.id]||{}).passages||[]).length);
  decouvrir.forEach(l=>{ assert(cartes.lecons.indexOf(l.id)>=0,"la leçon nouvelle "+l.id+" n'a pas été découverte en 60 jours"); cartesLecon(l).forEach(id=>assert(cartes.c[id],"leçon "+l.id+" : carte absente du planificateur "+id)); });
  const moyPapier=papiers.reduce((a,b)=>a+b,0)/papiers.length;
  assert(dues<=120,"trop de cartes en retard au bout de 60 jours : "+dues);
  console.log("✓ 60 jours simulés : "+seances+" séances, aucune carte perdue, aucune durée dépassée, les cartes ratées reviennent dans la même séance");
  console.log("✓ Planificateur : "+Object.keys(cartes.c).length+" cartes suivies sur "+reg+", par boîte (1·2·4·8·16·32·64 j) : "+boites.join(" · ")+", en retard à J+60 : "+dues);
  console.log("ℹ Part de papier (temps estimé) : "+Math.round(moyPapier*100)+" % en moyenne");
  console.log("✓ Tous les tests passent");
  process.exit(0);
})().catch(e=>{ console.error("ÉCHEC : "+e.message); process.exit(1); });

/* identifiants des cartes d'une leçon, comme dans l'appli */
function cartesLecon(L){ return ["recite","souvenir","compris"].flatMap(k=>(L[k]||[]).map(q=>"l:"+L.id+":"+norm(q.q)+"|"+norm(q.reponse||q.r||""))); }
function enregistre(){ const s=new Set();
  [...(P.archives||[]),P.semaine].filter(Boolean).forEach(x=>{ (x.mots||[]).forEach(m=>s.add("m:"+norm(m.mot))); (x.pieges||[]).forEach(p=>s.add("p:"+norm(p.phrase))); });
  (P.lecons||[]).forEach(l=>cartesLecon(l).forEach(id=>s.add(id))); (P.carnet||[]).forEach(x=>s.add("m:"+norm(x.mot))); return s.size; }
