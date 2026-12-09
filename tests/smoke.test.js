/* Test du Holocron : à lancer avant chaque publication (npm test).
   1) vérifie la cohérence du contenu PUBLIE ;
   2) part d'un état v2 de la tablette (carnet, leçons commencées, séances, contrat) et vérifie la migration ;
   3) simule 60 jours de séances sur la même tablette : planificateur espacé, aucune carte perdue,
      durées respectées, part de papier, leçons découvertes, révision libre. */
const {JSDOM}=require('jsdom');
const {IDBFactory,IDBKeyRange}=require('fake-indexeddb'); /* la file d'attente du dépôt (IndexedDB), partagée entre les séances comme sur la tablette */
const idbTablette=new IDBFactory();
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
/* Réseau : une seule exception (v3, § 3) — l'envoi vers le dépôt GitHub privé, dans une seule fonction */
const script=html.slice(html.indexOf("<script>"));
assert(!/XMLHttpRequest|sendBeacon|WebSocket|EventSource|claude\.use\(|window\.claude/.test(script),"appel réseau ou capacité Claude interdits");
assert.strictEqual((script.match(/fetch\(/g)||[]).length,1,"un seul appel réseau autorisé (envoi vers le dépôt)");
assert(/return fetch\("https:\/\/api\.github\.com\/repos\/"\+DEPOT\.proprio/.test(script),"le seul appel réseau doit viser api.github.com (dépôt privé)");
assert(!/github_pat_[A-Za-z0-9]{10,}|ghp_[A-Za-z0-9]{10,}/.test(html),"aucune clé ne doit être écrite dans le code publié");
(script.match(/https?:\/\/[^"' )]+/g)||[]).forEach(u=>assert(/^https:\/\/api\.github\.com\/repos\/"?$|^https:\/\/api\.github\.com\/repos\/$/.test(u)||u.startsWith("https://api.github.com/repos/"),"adresse externe inattendue dans le script : "+u));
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
if(P.profil){ const pr=P.profil;
  if(!Array.isArray(pr.cibles)||pr.cibles.some(c=>!(c>=1&&c<=9))) err("profil.cibles : numéros de catégories 1 à 9");
  (pr.mots||[]).forEach((m,i)=>{ if(!m.mot||!m.phrase) err("profil.mots "+i+" : mot et phrase"); }); }
if(P.atelier){ const A=P.atelier, vusA=new Set();
  (A.defis||[]).forEach((d,i)=>{ if(!d.id||!d.titre||!d.consigne) err("atelier.defis "+i+" : id, titre et consigne"); else if(vusA.has(d.id)) err("atelier : id en double "+d.id); else vusA.add(d.id); });
  (A.lettres||[]).forEach((l,i)=>{ const n="atelier.lettres "+(l.id||i);
    if(!l.id||vusA.has(l.id)) err(n+" : id manquant ou en double"); else vusA.add(l.id);
    if(!/^\d{4}-\d{2}-\d{2}$/.test(l.date||"")) err(n+" : date AAAA-MM-JJ");
    if((l.forces||[]).length!==3) err(n+" : il faut exactement 3 forces");
    if(!l.point||!l.point.titre||!l.point.regle||(l.point.exemples||[]).length!==2) err(n+" : 1 point à travailler (titre, règle, 2 exemples)");
    ((l.point&&l.point.exemples)||[]).forEach(e=>{ if(!e.phrase||!e.mot||e.phrase.indexOf(e.mot)<0) err(n+" : exemple « "+(e.phrase||"")+" » : la forme juste (mot) doit être dans la phrase"); });
    if(!l.defi) err(n+" : défi manquant");
    if(/tu es (doué|intelligent|un génie)/i.test(JSON.stringify(l))) err(n+" : féliciter l'effort et les choix, jamais « tu es doué »"); }); }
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
/* dépôt simulé : pas de clé les 3 premiers jours (tout attend), puis clé saisie ; réseau coupé les jours 6 et 7 */
const CLE="github_pat_TEST0000000000000000000000";
let cleSaisie=false, horsLigne=false; const recus=[]; const durees=[]; let defiNom="";
let graine=42; const hasard=()=>{ graine=(graine*1103515245+12345)%2147483648; return graine/2147483648; };
const lire=()=>JSON.parse(stock);
const papiers=[], depassements=[];
let revus=0, cartesTotal=0, idsAvant=new Set();
let nbControlesDictee=0;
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
    if(cleSaisie) w.localStorage.setItem('holocron-depot-cle',CLE);
    w.indexedDB=idbTablette; w.IDBKeyRange=IDBKeyRange;
    w.fetch=async(url,o)=>{
      if(horsLigne) throw new Error("hors ligne");
      assert(url.startsWith("https://api.github.com/repos/thibaudmarec/holocron-depot/contents/depot/"),"envoi vers une adresse inattendue : "+url);
      assert.strictEqual(o.method,"PUT"); assert.strictEqual(o.headers.Authorization,"Bearer "+CLE);
      assert(!o.body.includes(CLE),"la clé ne doit jamais être dans un fichier envoyé");
      const b=JSON.parse(o.body); recus.push({chemin:decodeURIComponent(url.split("/contents/")[1]), contenu:Buffer.from(b.content,"base64").toString("utf8")});
      return {ok:true,status:201,json:async()=>({})};
    };
  }});
  const w=dom.window,d=w.document, errs=[];
  w.addEventListener('error',e=>errs.push(e.message));
  const pause=(ms)=>new Promise(r=>setTimeout(r,ms));
  await pause(60);
  if(opts.revision){ const rv=d.querySelector('#rev'); assert(rv,date+" : bouton Révisions absent"); rv.click(); await pause(10);
    const g=d.querySelector('#grande'); assert(g,date+" : grande révision absente"); g.click(); await pause(30); }
  if(opts.ecranDepot){ const dp=d.querySelector('#dep'); assert(dp,"bouton 📸 Déposer absent de l'accueil"); dp.click(); await pause(10);
    assert.strictEqual(d.querySelectorAll('[data-t]').length,7,"le dépôt doit proposer 7 types"); d.querySelector('[data-t="dictee-classe"]').click(); await pause(10);
    const inp=d.querySelector('input[type=file]'); assert(inp && inp.getAttribute('capture')==="environment" && /image/.test(inp.accept),"prise de photo absente");
    d.querySelector('#ret').click(); await pause(10); }
  if(opts.defi){ const nv=d.querySelector('#niveau'); assert(nv,date+" : bouton ⚔️ Niveau absent"); nv.click(); await pause(10);
    const o=d.querySelector('.choix .opt'); if(!o){ w.close(); return "rien"; } defiNom=o.textContent; o.click(); await pause(20); }
  const go=(opts.revision||opts.defi) ? {click(){}} : d.querySelector('#go');
  if(!go && /Pas de séance à l'écran/.test(d.body.textContent)){ stock=w.localStorage.getItem('holocron-v2'); w.close(); return "rien"; }
  assert(go,date+" : bouton de séance absent");
  if(!opts.revision && !opts.defi && w.__holocronTest.dicteeParDuree){ /* les mots de la semaine ne sont jamais rognés, quelle que soit la durée */
    const dd=w.__holocronTest.dicteeParDuree(); nbControlesDictee+=dd.length;
    dd.forEach(x=>{ const att = x.rattrapage ? x.mots : x.jour===3 ? (x.cycle?x.mots:0) : x.jour===4 ? x.mots : x.jour===5 ? Math.min(12,x.mots) : x.jour===1 ? Math.min(10,x.mots) : (x.jour===6||x.jour===0) ? (x.pack?1:x.mots) : 0;
      assert.strictEqual(x.n,att,date+" : "+x.d+" min → "+x.n+" mots de la semaine au lieu de "+att); }); }
  if(opts.reprise) assert(/Reprendre/.test(go.textContent),date+" : la séance interrompue doit se reprendre");
  go.click(); await pause(20);
  if(opts.reprise){ const m=d.querySelector('.mission'); assert(m && m.textContent==="Mission "+opts.reprise.items[opts.reprise.i].num+" sur "+opts.reprise.items[opts.reprise.i].total,date+" : la reprise ne repart pas où il s'était arrêté ("+(m&&m.textContent)+")"); }
  let k=0, dicte=0, retours=0, tapees=0, fbAttente=0;
  for(let n=0;n<4000;n++){
    if(opts.interrompre && n>=opts.interrompre){ stock=w.localStorage.getItem('holocron-v2'); const rp=JSON.parse(stock)["etat/reprise"]; w.close(); return {interrompu:true, rp}; }
    const c=d.querySelector('#carte'); if(!c) break;
    const du=d.querySelector('[data-duree]:not([disabled])'); if(du){ const ds=[...d.querySelectorAll('[data-duree]:not([disabled])')]; const vise=[30,45,20,60][durees.length%4]; const b=ds.find(x=>+x.dataset.duree===vise)||ds[ds.length-1]; /* rotation fixe : test reproductible */ durees.push(+b.dataset.duree); b.click(); await pause(1); continue; }
    if(/Il revient|reviendra tout à l'heure|On le revoit/.test(c.textContent)) retours++;
    if((/Mot n°|Phrase \d+ sur|lisez le texte une fois/.test(c.textContent) && d.querySelector('#suite')) || d.querySelector('.orth:not([disabled])')) dicte++;
    const rp=d.querySelector('#rep'), vl=d.querySelector('#valider');
    if(rp && vl && vl.disabled){ const sv=d.querySelector('#suite'); if(sv){ sv.click(); await pause(1); continue; } fbAttente++; await pause(25); continue; } /* correction affichée */
    if(rp && vl){ const att=(w.__holocronTest.attendu()||["0"]); const enBoss=/⚔️/.test(d.querySelector('#carte').textContent); const juste=rp.dataset.etape==="recopie"||hasard()<(enBoss?0.97:0.85); /* au boss : niveau maîtrisé */ rp.value=juste?att[0]:"999"; vl.click(); tapees++; await pause(1); continue; }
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
  if(opts.revision||opts.defi){ d.querySelector('#acc').click(); await pause(30); assert(d.querySelector('#go')||/Pas de séance/.test(d.body.textContent),date+" : après une révision, la séance du jour doit rester possible"); }
  stock=w.localStorage.getItem('holocron-v2');
  w.close();
  return {pts, retours, tapees};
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
async function verifierSocle(){
  const dom=new JSDOM(html,{runScripts:"dangerously",url:"https://holocron.test/",beforeParse(w){ w.SpeechSynthesisUtterance=function(x){this.text=x;}; w.speechSynthesis={getVoices:()=>[],speak(){},cancel(){}}; w.indexedDB=new IDBFactory(); w.fetch=async()=>({ok:true,status:201}); }});
  await new Promise(r=>setTimeout(r,80));
  const H=dom.window.__holocronTest; assert(H,"crochet de test absent");
  const attendus=[["vouloir","v-pres",0,"veux"],["savoir","v-pres",0,"sais"],["venir","v-pres",0,"viens"],["être","v-cond",0,"serais"],["prendre","v-pres",2,"prend"],
    ["manger","v-pres",3,"mangeons"],["commencer","v-pres",3,"commençons"],["commencer","v-imp",0,"commençais"],["commencer","v-imp",3,"commencions"],["manger","v-imp",3,"mangions"],["manger","v-imp",5,"mangeaient"],
    ["aller","v-fut",0,"irai"],["venir","v-fut",5,"viendront"],["voir","v-fut",3,"verrons"],["pouvoir","v-cond",2,"pourrait"],["finir","v-pres",5,"finissent"],["finir","v-imp",4,"finissiez"],["être","v-imp",0,"étais"],
    ["aller","v-pc",5,"sont allés"],["tomber","v-pc",0,"suis tombé"],["devoir","v-pc",2,"a dû"],["faire","v-pc",3,"avons fait"],["avoir","v-pc",0,"ai eu"],["finir","v-pc",1,"as fini"],
    ["faire","v-ps",5,"firent"],["manger","v-ps",2,"mangea"],["commencer","v-ps",2,"commença"],["chanter","v-ps",5,"chantèrent"],["venir","v-ps",2,"vint"],["finir","v-ps",5,"finirent"],
    ["chanter","v-imper",1,"chante"],["être","v-imper",3,"soyons"],["finir","v-imper",4,"finissez"],["aller","v-imper",1,"va"],["avoir","v-imper",1,"aie"],
    ["voir","v-imp",3,"voyions"],["dire","v-pres",4,"dites"],["faire","v-pres",5,"font"],["vouloir","v-pres",5,"veulent"],["jouer","v-fut",1,"joueras"],["obéir","v-pres",0,"obéis"]];
  attendus.forEach(([v,tp,pp,f])=>{ const c=H.conjuguer(v,tp,pp); assert.strictEqual(c.f,f,"conjugaison : "+v+" ("+tp+", personne "+pp+") donne « "+c.f+" » au lieu de « "+f+" »"); });
  assert.strictEqual(H.conjuguer("avoir","v-pres",0).pron,"j'","« j'ai » : élision attendue");
  assert(H.conjuguer("aller","v-pc",0).ok.includes("suis allée"),"passé composé avec être : le féminin doit être accepté");
  /* chaque fait de calcul : la réponse publiée est juste */
  const ev=q=>{ let m;
    if((m=q.match(/^Complément à (\d+) : (\d+) \+ \? = \d+$/))) return +m[1]-+m[2];
    if((m=q.match(/^Le double de (\d+)$/))) return 2*m[1]; if((m=q.match(/^La moitié de (\d+)$/))) return m[1]/2;
    return Function("return ("+q.replace(/,/g,".").replace(/×/g,"*").replace(/÷/g,"/").replace(/−/g,"-").replace(/ 000/g,"000")+")")(); };
  let nf=0; ["c-add","c-mul","c-comp","c-dbl","c-x10"].forEach(id=>{ for(let n=1;n<=5;n++) H.faits(id,n).forEach(f=>{ nf++; const r=Math.round(ev(f.q)*1000)/1000; assert.strictEqual(f.rep[0],String(r).replace(".",","),"fait faux : "+f.q+" → "+f.rep[0]); }); });
  for(let k=0;k<200;k++){ ["c-ligne","c-dec"].forEach(id=>{ const n=1+k%5, g=H.genereQ(id,n); if(id==="c-ligne"||/[+]/.test(g.q)&&!/de|dixièmes|centièmes|grand/.test(g.q)){ const r=Math.round(ev(g.q)*1000)/1000; assert.strictEqual(g.rep[0],String(r).replace(".",","),"calcul généré faux : "+g.q+" → "+g.rep[0]); } }); }
  for(let n=1;n<=5;n++){ ["c-pose","c-pb","v-pres","v-pc","v-ps","v-imper"].forEach(id=>{ const pp=H.generePapier(id,n); assert(pp && pp.items.length && pp.items.every(i=>i.q&&i.r),"exercice papier vide : "+id+" niveau "+n); }); }
  /* voix : parle après une petite pause, réessaie si le moteur reste muet, puis prévient */
  const parles=[]; dom.window.speechSynthesis.speak=u=>parles.push(u.text);
  H.dire(["Numéro 1.","siècle"],"fr"); await new Promise(r=>setTimeout(r,60)); assert.strictEqual(parles.length,0,"voix : pause attendue après cancel()");
  await new Promise(r=>setTimeout(r,200)); assert.deepStrictEqual(parles,["Numéro 1.","siècle"],"voix : la phrase doit être lancée");
  await new Promise(r=>setTimeout(r,1900)); assert(parles.length>=4,"voix : nouvel essai attendu si la voix n'a pas démarré");
  dom.window.speechSynthesis.speak=u=>{ parles.push(u.text); setTimeout(()=>u.onstart&&u.onstart(),5); };
  const n0=parles.length; H.dire(["bonjour"],"fr"); await new Promise(r=>setTimeout(r,1900)); assert.strictEqual(parles.length-n0,1,"voix : pas de répétition quand la voix démarre");
  dom.window.close();
  console.log("✓ Voix : pause avant de parler, nouvel essai si le moteur reste muet, pas de doublon");
  console.log("✓ Socle : "+attendus.length+" formes conjuguées vérifiées, "+nf+" faits de calcul justes, calcul en ligne et exercices papier générés");
}
async function verifierCourrier(){
  /* une lettre fictive injectée dans une copie de la page : arrivée, lecture, mémorisation */
  const lettre={id:"test-lettre",date:"2026-11-27",titre:"Mon texte",version:1,forces:["a","b","c"],point:{titre:"Les terminaisons avec je",regle:"Avec je, le verbe finit souvent par -s ou -x.",exemples:[{phrase:"Je veux rentrer.",mot:"veux"},{phrase:"Je sais.",mot:"sais"}]},defi:"Écris la suite."};
  /* les vraies lettres publiées sont remplacées par la lettre de test seule */
  const h2=html.replace(/"lettres": \[[\s\S]*?\]\s*\},\s*"deck"/,()=>'"lettres": '+JSON.stringify([lettre])+'\n },\n "deck"');
  assert(h2!==html,"PUBLIE.atelier.lettres introuvable");
  let st=null;
  for(let k=0;k<2;k++){
    const dom=new JSDOM(h2,{runScripts:"dangerously",url:"https://holocron.test/",beforeParse(w){ w.SpeechSynthesisUtterance=function(){}; w.speechSynthesis={getVoices:()=>[],speak(){},cancel(){}}; w.indexedDB=new IDBFactory(); if(st) w.localStorage.setItem('holocron-v2',st); }});
    const d=dom.window.document; await new Promise(r=>setTimeout(r,80));
    if(k===0){
      assert(/Tu as reçu une lettre/.test(d.body.textContent),"l'arrivée d'une lettre doit s'afficher sur l'accueil");
      d.querySelector('#courrier').click(); await new Promise(r=>setTimeout(r,10));
      d.querySelector('[data-l]').click(); await new Promise(r=>setTimeout(r,10));
      assert(/Cher Erwan/.test(d.body.textContent) && d.querySelectorAll('.lettre li').length>=5,"lettre mal affichée");
      assert(d.querySelector('.lettre strong.term').textContent==="veux","la forme juste doit être mise en valeur");
      d.querySelector('#relever').click(); await new Promise(r=>setTimeout(r,10)); assert(d.querySelector('#deposer'),"défi : bouton de dépôt absent");
    } else assert(!/Tu as reçu une lettre/.test(d.body.textContent),"une lettre lue ne doit plus s'afficher comme nouvelle");
    st=dom.window.localStorage.getItem('holocron-v2'); dom.window.close();
  }
  console.log("✓ Courrier : lettre reçue, lue, mémorisée ; défi d'écriture et dépôt du texte");
}
(async()=>{
  await verifierSocle();
  await verifierCourrier();
  /* Jour 0 (mercredi de la feuille en cours) : migration de l'état v2 */
  const r0=await seance(isoJ(0)+"T18:40:00",{mots:true});
  let st=lire(), cartes=st["etat/cartes"];
  v2Avant["carnet/mots"].mots.forEach(x=>{ const id="m:"+norm(x.mot); assert(cartes.c[id],"migration : le mot du carnet « "+x.mot+" » n'est pas dans le planificateur"); });
  if(lec1) cartesLecon(lec1).forEach(id=>assert(cartes.c[id],"migration : la leçon commencée "+lec1.id+" doit avoir toutes ses cartes ("+id+")"));
  assert(!lec3 || cartes.lecons.indexOf(lec3.id)<0,"migration : une leçon terminée (3 passages) ne doit pas être reprogrammée d'un bloc");
  idsAvant=new Set(Object.keys(cartes.c));
  verifierEtat(isoJ(0),"jour 0");
  console.log("✓ Migration de l'état v2 : "+v2Avant["carnet/mots"].mots.length+" mots du carnet, leçon commencée, contrat et séances conservés ("+Object.keys(cartes.c).length+" cartes)");
  let retoursTot=r0.retours, seances=1, rien=0, tapeesTot=r0.tapees;
  for(let n=1;n<=60;n++){
    const jour=isoJ(n), dow=new Date(jour+"T12:00:00").getDay(), h=(dow===6||dow===0)?"10:00:00":"18:00:00";
    const avecMots = n<=5; /* première semaine : le cycle de la feuille en cours */
    if(n===3) cleSaisie=true; horsLigne=(n===6||n===7);
    if(n===20){ const dfi=await seance(jour+"T"+(dow===6||dow===0?"09":"17")+":00:00",{defi:true}); if(dfi!=="rien") console.log("✓ Défi libre « "+defiNom.trim()+" » joué hors séance ; la séance du jour reste possible"); }
    if(n===12){ const it=await seance(jour+"T"+h,{interrompre:60}); assert(it.interrompu && it.rp && it.rp.i>0,"la séance interrompue doit être sauvegardée");
      const r2=await seance(jour+"T"+h.replace(/^\d\d/,m=>String(+m+1).padStart(2,"0")),{reprise:it.rp}); seances++; retoursTot+=r2.retours; tapeesTot+=r2.tapees; verifierEtat(jour,"jour "+n);
      console.log("✓ Reprise : séance interrompue à la carte "+it.rp.i+", reprise au même endroit"); continue; }
    const r=await seance(jour+"T"+h,{mots:avecMots, ecranDepot:n===2});
    if(r==="rien"){ rien++; continue; }
    seances++; retoursTot+=r.retours; tapeesTot+=r.tapees;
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
  const so=lire()["etat/socle"]; assert(so && so.diag && so.diag.groupes===3,"le test de placement doit être terminé après 3 séances ("+(so&&so.diag&&so.diag.groupes)+")");
  assert(Object.keys(so.niv).filter(k=>so.niv[k]>0).length>=10,"compétences du socle ouvertes : "+JSON.stringify(so.niv));
  const socleCartes=Object.keys(cartes.c).filter(id=>/^(c|v):/.test(id)).length; assert(socleCartes>40,"trop peu de cartes du socle : "+socleCartes);
  const bo=so.boss||{}; const tent=Object.entries(bo).flatMap(([c,b])=>(b.tentatives||[]).map(x=>({c,...x})));
  const dbl=new Set(); tent.forEach(x=>{ const k=x.c+"|"+x.date; assert(!dbl.has(k),"deux tentatives du même boss le même jour : "+k); dbl.add(k); });
  assert(tent.length>0,"aucun boss tenté en 60 jours"); assert(tent.some(x=>x.ok),"aucun boss gagné en 60 jours");
  assert(new Set(durees).size>=3,"durées choisies : "+[...new Set(durees)].join(","));
  console.log("✓ Jeu : "+tent.length+" boss tentés ("+tent.filter(x=>x.ok).length+" gagnés), jamais deux fois le même jour ; durées choisies "+[20,30,45,60].map(x=>x+" min ×"+durees.filter(y=>y===x).length).join(", "));
  console.log("✓ Socle : placement en 3 séances, niveaux "+Object.entries(so.niv).map(([k,v])=>k+"="+v).join(" ")+", "+socleCartes+" cartes de calcul et de conjugaison, "+tapeesTot+" réponses tapées");
  /* dépôt : tous les bilans arrivent (y compris ceux faits sans clé ou hors ligne), une seule fois chacun, bien formés */
  await seance(isoJ(61)+"T18:00:00",{}); /* une dernière ouverture pour vider la file */
  const bilans=recus.filter(r=>/\/bilan-(seance|revision)-\d{6}-[a-z0-9]+\.json$/.test(r.chemin)).map(r=>JSON.parse(r.contenu));
  assert(recus.every(r=>/^depot\/\d{4}-\d{2}-\d{2}\/[a-z-]+-\d{6}(-p\d+)?-[a-z0-9]+\.(json|jpg)$/.test(r.chemin)),"chemin de dépôt invalide");
  assert.strictEqual(new Set(recus.map(r=>r.chemin)).size,recus.length,"un fichier a été envoyé deux fois");
  assert(bilans.length>=seances,"bilans reçus : "+bilans.length+" pour "+seances+" séances (+ révision)");
  assert(bilans.some(b=>b.type==="revision"),"le bilan de la grande révision manque");
  bilans.forEach(b=>{ assert(b.date && b.items && b.planificateur && typeof b.dureeReelle==="number","bilan incomplet "+JSON.stringify(b).slice(0,120)); assert(!/Erwan|Marec/.test(JSON.stringify(b)),"donnée personnelle dans un bilan"); });
  assert(bilans.some(b=>b.items.some(i=>typeof i.ms==="number")),"temps de réponse absents des bilans");
  console.log("✓ Dépôt : "+bilans.length+" bilans reçus une seule fois chacun (y compris ceux faits sans clé ou hors ligne), aucune clé dans les envois, écran 📸 Déposer");
  assert(dues<=120,"trop de cartes en retard au bout de 60 jours : "+dues);
  console.log("✓ Mots de la semaine jamais rognés : "+nbControlesDictee+" compositions vérifiées (toutes les durées possibles, chaque jour)");
  console.log("✓ 60 jours simulés : "+seances+" séances, aucune carte perdue, aucune durée dépassée, les cartes ratées reviennent dans la même séance");
  console.log("✓ Planificateur : "+Object.keys(cartes.c).filter(id=>!/^(c|v):/.test(id)).length+" cartes de contenu suivies sur "+reg+" (+ socle), toutes cartes confondues, par boîte (1·2·4·8·16·32·64 j) : "+boites.join(" · ")+", en retard à J+60 : "+dues);
  console.log("ℹ Part de papier (temps estimé) : "+Math.round(moyPapier*100)+" % en moyenne");
  console.log("✓ Tous les tests passent");
  process.exit(0);
})().catch(e=>{ console.error("ÉCHEC : "+e.message); process.exit(1); });

/* identifiants des cartes d'une leçon, comme dans l'appli */
function cartesLecon(L){ return ["recite","souvenir","compris"].flatMap(k=>(L[k]||[]).map(q=>"l:"+L.id+":"+norm(q.q)+"|"+norm(q.reponse||q.r||""))); }
function enregistre(){ const s=new Set();
  [...(P.archives||[]),P.semaine].filter(Boolean).forEach(x=>{ (x.mots||[]).forEach(m=>s.add("m:"+norm(m.mot))); (x.pieges||[]).forEach(p=>s.add("p:"+norm(p.phrase))); });
  (P.lecons||[]).forEach(l=>cartesLecon(l).forEach(id=>s.add(id))); (P.carnet||[]).forEach(x=>s.add("m:"+norm(x.mot))); return s.size; }
