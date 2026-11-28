/* Relevé du dépôt (tâche « dépôt » de Claude Code) — lecture seule.
   Usage : node tools/releve.js [dossier du clone holocron-depot]   (par défaut ../holocron-depot)
   Liste les fichiers de depot/ pas encore traités (les traités sont déplacés dans traite/ par Claude Code),
   résume les bilans de séance et donne la liste des photos à regarder. */
const fs=require('fs'), path=require('path');
const racine=path.resolve(process.argv[2]||path.join(__dirname,'..','..','holocron-depot'));
const dep=path.join(racine,'depot');
if(!fs.existsSync(dep)){ console.log("Rien à relever : "+dep+" n'existe pas."); process.exit(0); }
const fichiers=[];
for(const jour of fs.readdirSync(dep).sort()) { const d=path.join(dep,jour); if(fs.statSync(d).isDirectory()) for(const f of fs.readdirSync(d).sort()) fichiers.push(path.join(d,f)); }
if(!fichiers.length){ console.log("Rien de nouveau dans le dépôt."); process.exit(0); }
const photos=fichiers.filter(f=>f.endsWith('.jpg')), jsons=fichiers.filter(f=>f.endsWith('.json'));
console.log(fichiers.length+" fichier(s) nouveaux : "+photos.length+" photo(s), "+jsons.length+" JSON\n");
for(const f of jsons){
  let b; try{ b=JSON.parse(fs.readFileSync(f,'utf8')); }catch(e){ console.log("⚠️ JSON illisible : "+f); continue; }
  const rel=path.relative(racine,f);
  if(b.type==="seance"||b.type==="revision"){
    const it=b.items||[], ok=it.filter(i=>i.ok).length, ms=it.map(i=>i.ms).filter(x=>typeof x==="number"&&x>0);
    const med=ms.length?ms.sort((a,c)=>a-c)[Math.floor(ms.length/2)]:null;
    const rates=[...new Set(it.filter(i=>!i.ok).map(i=>i.id))];
    console.log("• "+b.date+" "+b.jour+" — "+(b.type==="revision"?"révision":"séance")+" : "+Math.round((b.dureeReelle||0)/60)+" min réelles / "+(b.dureeChoisie||"?")+" prévues, "+(b.complet?"complète":"temps écoulé")+", +"+b.points+" pts, "+ok+"/"+it.length+" cartes justes ("+(it.length?Math.round(ok*100/it.length):0)+" %)"+(med?", temps médian "+Math.round(med/1000)+" s":"")+"  ["+rel+"]");
    if(rates.length) console.log("    ratés : "+rates.map(r=>r.replace(/^m:/,"").replace(/^p:/,"règle : ").replace(/^l:([^:]+):/,"leçon $1 : ")).join(" · "));
    if(b.planificateur) console.log("    planificateur : "+b.planificateur.suivies+" cartes, "+b.planificateur.dues+" dues, boîtes "+b.planificateur.boites.join("·"));
  } else if(b.type==="depot") console.log("• "+b.date+" — dépôt photo : "+b.photo+" ("+b.pages+" page(s))  ["+rel+"]");
  else console.log("• "+(b.date||"")+" — "+b.type+"  ["+rel+"]");
}
if(photos.length){ console.log("\nPhotos à regarder (lire chaque image, puis traiter selon son type) :"); photos.forEach(p=>console.log("  "+p)); }
console.log("\nUne fois traité : git mv depot/<jour> traite/<jour> (ou fichier par fichier), commit, push.");
