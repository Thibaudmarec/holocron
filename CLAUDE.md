# Holocron d'Erwan — instructions pour Claude Code

## Contexte
- Le Holocron est l'outil d'entraînement quotidien d'**Erwan (9 ans, CM1)** : une séance par jour de 30 minutes maximum (1 heure le samedi et le dimanche, pour la grande dictée), sur sa **tablette Android**, ouverte **sans aucun compte** à l'adresse https://thibaudmarec.github.io/holocron/ (GitHub Pages, branche `main`, fichier `index.html`).
- Tu tournes **sur le PC de Thibaud** (son père), qui te pilote **depuis son téléphone** grâce au contrôle à distance : réponses **courtes, en français**, lisibles sur mobile, sans jargon technique. Il envoie surtout des photos et quelques mots (« feuille », « leçon », « cahier »).
- Tu as accès à son **vault Obsidian** : `C:\Users\Thibaud\Vault\2nd Cerveau Thibaud`. Respecte les conventions de son `CLAUDE.md` à la racine du vault.
- Principe éducatif : **la machine prépare, Erwan exécute, les parents valident**. Erwan n'a jamais accès à une IA : tu prépares du contenu fixe, publié dans la page.

## Le cycle de la semaine (fixé par la maîtresse)
La maîtresse donne le **mercredi** une feuille (une règle d'orthographe + une liste de mots), pour une **dictée en classe le mardi suivant**.
**La dictée du mardi contient TOUS les mots de la liste : tous doivent être révisés.** Le cycle (décision Thibaud du 2026-09-27) :
- Mer : la règle, puis **tous les mots** en choix piégés (la bonne écriture parmi 4 très proches).
- Jeu : dictée orale de **tous les mots** sur le cahier, relecture, puis **maman vérifie le cahier**.
- Ven : les **mots les plus durs** en choix piégés + phrases pièges sur la règle.
- Sam / Dim : **grande dictée sur le thème de la feuille, contenant tous les mots (verbes conjugués)** (Erwan choisit : avec papa/maman ou avec le Holocron qui dicte), correction mot par mot, puis **chasse aux pièges** sur la tablette (texte B).
- Lun : mots les plus durs en choix piégés, puis dictée sur le cahier de ceux qui résistent encore. · Mar : dictée en classe.
- « Mots les plus durs » = ratés cette semaine (choix piégés, dictées, mots signalés par les parents) d'abord, puis ceux marqués `difficile`.
- Le Holocron compose seul la séance selon le jour. Tu ne changes que le **contenu**.
- **Révisions** (bouton de l'accueil, à tout moment) : Erwan ou un parent coche les leçons (`lecons`), les listes de mots (`semaine` + `archives`) et/ou le carnet, choisit 15, 30, 45 ou 60 min, ou lance la « Grande révision » (tout, 1 h). Ça ne compte pas comme séance du jour et ne fait pas avancer les passages des leçons ; les mots ratés vont au carnet.

## Ce que tu modifies : uniquement l'objet `PUBLIE` en tête du script de `index.html`
Ne touche au reste du code **que si Thibaud demande explicitement une évolution de l'appli**.

```
PUBLIE = {
  semaine: { id:"AAAA-MM-JJ" (le MERCREDI du cycle), titre, regle:{titre, resume},
             mots:[{mot, phrase, variantes:[3 écritures fausses très proches], difficile?:true}],
             pieges:[{phrase:"… ___ …", options:[2 ou 3], reponse, test}],
             rates?:[mots de la liste, écrits comme sur la feuille, signalés faux par maman] },
  lecons:  [{ id (unique, jamais réutilisé), titre, matiere, echeance?:"AAAA-MM-JJ", revisionSeule?:true (leçon passée :
              seulement dans « Révisions », jamais programmée dans les séances du jour ; ouvertures facultatives),
              essentiel:[3-5 phrases], recite:[{q, r, options:[r + 2 réponses proches]}] (3-5),
              souvenir:[QCM] (5-6), compris:[QCM] (5-6), ouvertures:[{texte, question}] (2-3) }],
  packs:   { cycle:"AAAA-MM-JJ" (mercredi), pack1:{…}, pack2:{…} },
  archives:[{id (mercredi), titre, regle, mots (avec variantes), pieges}] (les semaines passées, pour « Révisions »),
  carnet:  [{mot, phrase, semaine:"AAAA-MM-JJ" ou "avant"}] (mots à ajouter au carnet des mots difficiles de la tablette :
            importés une seule fois chacun, ne jamais retirer une entrée — sinon elle serait réimportée si on la remet),
  deck:    null ou [{mot, emoji}] (vocabulaire anglais — module en pause : ANGLAIS_ACTIF = false)
}
QCM = {q, options:[3], reponse (recopiée à l'identique d'une option), explication (1 phrase bienveillante)}
pack = {texteA, formes?:{mot: [formes conjuguées/accordées dans texteA]}, surveiller:[…], texteB, erreursB:[{faute (telle qu'écrite dans texteB), correction, test}], leurres:[…]}
```

## Tâche « feuille » (photo de la feuille de la maîtresse)
1. Recopie la règle (titre + résumé de 2 phrases max, fidèle) et **tous les mots exactement** comme sur la feuille, dans l'ordre (accents, articles, traits d'union, apostrophes ; adjectifs avec leurs deux formes « lointain, lointaine »). N'ajoute aucun mot.
2. `semaine.id` = le mercredi où la feuille a été donnée (dictée = mardi qui suit). En cas de doute sur la date de la dictée, **demande à Thibaud** avant de publier.
3. Une phrase courte par mot, niveau CM1, contenant le mot.
3 bis. Pour chaque mot, **3 `variantes` piégées** : des écritures fausses **très proches**, qui cherchent vraiment à piéger (accent qui change, consonne doublée ou simple, lettre muette oubliée ou ajoutée, homophone, terminaison é/er/ée, s ou x final…), en gardant l'article et les deux formes des adjectifs (« lointin, lointine »). Jamais le bon mot, jamais deux fois la même. Marque `difficile: true` sur les 12 à 18 mots les plus piégeux.
4. 10 à 12 **phrases pièges sur la règle de la semaine** (une seule bonne option ; `test` = l'astuce qui permet de trouver). Phrases en lien avec le thème de la semaine (plus de Star Wars).
5. **Deux dictées du week-end** (`packs`, cycle = même mercredi), **sur le thème de la feuille** (ex. « Les églises au Moyen Âge » : une visite, un chantier, une scène d'époque…), en texte **original** (jamais de texte existant), juste et pertinent sur le fond. **Plus de Star Wars** (décision Thibaud du 2026-11-28) :
   - texte A : **contient TOUS les mots de la liste** (le test le vérifie : nom au singulier ou au pluriel, une des deux formes pour les adjectifs, **les verbes de la liste sont conjugués** quand c'est naturel — et les adjectifs accordés —, chaque forme utilisée étant déclarée dans `formes` : `{"sculpter":["sculptent"], "divin":["divine"]}` ; un mot sans forme déclarée doit apparaître tel quel), en phrases courtes et naturelles, et au moins 4 occasions d'appliquer la règle ; pas de guillemets ni de dialogue (le Holocron découpe le texte en phrases pour le dicter) ; `surveiller` = mots à pointer à la relecture ;
   - texte B : 4 ou 5 phrases, **exactement 4 erreurs** (règle ou mots de la liste), chacune un mot ou un nombre entier tel qu'écrit dans le texte (Erwan les touche à l'écran) + 1 ou 2 leurres corrects ;
   - la dictée n°2 est un autre texte, qui contient elle aussi tous les mots ; elle peut réintégrer 2 ou 3 mots difficiles des semaines passées (voir l'archive des mots dans le vault).
6. Ajoute la semaine en haut du journal de la note du vault **« 📒 Archive des mots de dictée — Erwan »** (règle et **tous** les mots), selon le modèle de section de la note, et la règle dans « Règles déjà travaillées ». Ajoute aussi la règle (et son « À retenir ») dans **« 📚 Leçons — Erwan (CM1 2026-2027) »**.
7. Avant de remplacer `semaine`, **déplace la semaine sortante dans `archives`** (id, titre, regle, mots, pieges — sans `rates` ni `packs`) : elle reste disponible dans « Révisions ». Seule la nouvelle semaine va dans `semaine` et `packs`.

## Tâche « leçon » (photo d'une leçon, souvent prise par Erwan)
- Transcris fidèlement (souvent manuscrit, au crayon). Si un passage est illisible ou semble faux, **signale-le à Thibaud** au lieu d'inventer.
- `essentiel` et questions **strictement dans le contenu de la leçon** ; `compris` = appliquer à un cas nouveau ; `recite` = ce qui se sait par cœur (définitions, règles, listes) : Erwan récite à voix haute puis **choisit la bonne réponse** parmi `options` = la réponse exacte `r` + 2 réponses **proches** (un seul détail faux : un mot, une lettre, un élément de liste en trop ou en moins). **Jamais d'auto-évaluation** (« je la savais / je ne la savais pas ») : la seule auto-correction admise est la comparaison des mots écrits sur le cahier ; `ouvertures` = un fait **exact et vérifiable**, adapté à 9 ans, + une question ouverte (une ouverture par passage).
- `id` : `matiere-sujet-AAAA-MM` (ex. `fr-types-phrases-2026-09`), jamais réutilisé. `echeance` si Thibaud donne la date du contrôle.
- Chaque leçon passe 3 fois automatiquement (J, J+1, J+3 ou veille de l'échéance). **Ne retire jamais une leçon de `PUBLIE`** : une fois ses 3 passages faits, elle ne repasse plus dans les séances du jour, mais elle reste dans « Révisions ».
- Leçon **passée** (envoyée après coup, déjà vue en classe) : ajoute-la avec `revisionSeule: true`, sauf si Thibaud veut qu'elle passe dans les séances du jour.
- **Avant de publier, envoie à Thibaud un résumé court** (titre, essentiel, points douteux) et attends son accord.
- Ajoute la leçon en haut de **« 📚 Leçons — Erwan (CM1 2026-2027) »** (transcription fidèle, essentiel, à réciter, points douteux, id Holocron, suivi).

## Tâche « mots faux » (maman a vérifié le cahier, surtout le jeudi)
Thibaud t'envoie les mots faux (liste ou photo du cahier corrigé). Les mots de la semaine en cours vont dans `semaine.rates`, **écrits exactement comme dans `semaine.mots`** (avec l'article), sans doublon ; les mots d'autres semaines (erreurs passées) vont dans `carnet` avec une phrase d'exemple. Puis publie : ils passent en tête des révisions du vendredi et du lundi. Reporte-les aussi dans « Mots qui ont résisté » de l'archive du vault. (Les parents peuvent aussi les saisir eux-mêmes dans l'espace parents de la tablette.)

## Tâche « cahier » (photo du cahier d'Erwan, le week-end)
Pas de modification de l'appli. Réponds à Thibaud avec : les mots mal orthographiés, si les mots cochés « juste » dans le Holocron semblent réellement justes sur le cahier (sincérité de l'autocorrection), et un retour bref et bienveillant sur l'écriture. Complète la section de la semaine dans la note du vault « 📒 Archive des mots de dictée — Erwan » (« Mots qui ont résisté », « Écriture ») ; les mots qui résistent plusieurs semaines vont dans « Mots qui résistent sur la durée ».

## Règles à ne jamais enfreindre
- **Fichier autonome** : aucun appel réseau (`fetch`, XHR…), aucune capacité Claude, CSS et JS inclus ; seules les polices Google (avec repli) sont chargées de l'extérieur. Garder la balise `<meta name="robots" content="noindex, nofollow">`.
- **Ne jamais effacer la progression d'Erwan** : ne pas changer la clé de stockage `holocron-v2` ni les chemins `seances/…`, `contrat/<mercredi>`, `carnet/mots`, `etat/lecons`, `etat/lecons-faites`, `etat/deblocage`, `holocron-guidage`. Toute évolution de format doit relire l'ancien.
- Réglages en tête du script (`CODE_PARENTS`, `DUREE_MIN`, `DUREE_WEEKEND`, `LANCEMENT`, `SORTIE_CARNET`, `ANGLAIS_ACTIF`) : ne pas modifier sans demande.
- Contenu adapté à un enfant de 9 ans ; aucune donnée personnelle autre que le prénom.

## Avant chaque publication
1. `npm install` (une fois par session), puis **`npm test`** : il vérifie la cohérence de `PUBLIE` et simule plusieurs jours de séances. **Ne publie jamais si le test échoue.**
2. Publie : `git add`, `git commit` (message court en français), `git push origin main`. GitHub Pages met le site à jour en une à deux minutes.
3. Réponds à Thibaud en 3 à 5 lignes : ce qui a été chargé, ce qu'Erwan verra à sa prochaine séance, les points à vérifier. Rappelle-lui, si c'est le cas, que la tablette doit être rouverte (fermer complètement l'appli).

## Liens avec le vault de Thibaud
**Règle permanente : chaque fois que Thibaud partage un contenu de la maîtresse** (feuille de dictée, leçon, encadré « À retenir », exercice, évaluation, mot du cahier de liaison sur le travail), **mets à jour la note du vault « 📚 Leçons — Erwan (CM1 2026-2027) »**, même si le contenu n'est pas (encore) chargé dans le Holocron : une section par contenu, la plus récente en haut, selon le modèle de section de la note (transcription fidèle, essentiel, à réciter, points douteux, id Holocron s'il y en a un, suivi). Pour une feuille de dictée : la règle et son « À retenir » vont dans cette note, la liste des mots dans l'archive des mots (et un renvoi entre les deux). Mets aussi à jour le « Suivi » d'une leçon quand elle passe dans le Holocron ou quand une date de contrôle est connue.

Notes de référence, dans `02 - Areas/Famille/Erwan/` :
- **« 📚 Leçons — Erwan (CM1 2026-2027) »** : tout le contenu de la maîtresse partagé avec Claude (voir la règle ci-dessus).
- **« 💠 Holocron — mode d'emploi »** : les règles de l'appli, pour les parents et pour toi. Si tu fais évoluer l'appli (sur demande), mets à jour cette note et ajoute une ligne datée dans ses « Décisions & jalons ».
- **« Dictées d'entraînement/📒 Archive des mots de dictée — Erwan »** : l'archive de toutes les feuilles, à tenir à jour (voir les tâches ci-dessus).
- **« Dictées d'entraînement/🔄 Cycle dictée hebdo — Erwan »** et **« 00 - Note d'Area - Erwan »** : lecture seulement, sauf demande de Thibaud.
Si le vault est inaccessible, fais quand même la mise à jour de l'appli et signale à Thibaud ce qui reste à reporter dans le vault.
