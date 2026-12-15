# CLAUDE.md

Ce fichier donne le contexte a Claude Code pour travailler sur ce repo.

## Vue d'ensemble

Frontend statique multi-pages (HTML/CSS/JS vanilla, pas de build, pas de framework) pour une app
d'analyse football. Deploye sur GitHub Pages depuis `main` (tout push sur `main` publie directement sur
https://yantheo.github.io/agent-ia-rag-football-analyst/). **Repo public** — ne jamais committer de
secrets ni de details d'infra privee (hostnames serveur, noms de conteneurs, identifiants), ni de
donnees personnelles (ex: historique de paris reel — voir `.gitignore`).

Pages actuelles :
- **`index.html`** — Calendrier du jour. Menu lateral des championnats du jour (meme style que
  `championnats.html`) : « Tous les championnats » par defaut, filtre cote client sur les `.league-group`, choix
  dans le hash (`index.html#Serie%20A`). Badges d'alerte buteur / passeur sur les noms. **Cliquer un match ouvre
  `confrontation.html?dom=&ext=&match=<match_id>`** (`ouvrirMatch`) : depuis le 2026-12-05 il n'y a plus de vue
  match dans `index.html` (c'etait une copie de Confrontation, retiree avec ~400 lignes de JS et ~100 regles CSS).
- **`bankroll.html`** — Suivi de paris personnel (import bwin, saisie manuelle), 100% `localStorage`,
  aucune communication avec un backend.
- **`meilleurs-paris.html`** — Pre-filtre statistique local (gratuit, `Modele.v3dc`) des matchs du jour, puis
  analyse IA des candidats les plus desequilibres ; badge « Contexte : FAVORABLE / MITIGÉ / DÉFAVORABLE » lu
  dans le rapport (l'ancien « Indice de confiance » est encore lu pour le cache). Depuis le 2026-12-06, trois
  onglets de plus, sans IA : **+2,5 buts**, **Nuls**, **Buteurs / Passeurs** (`#buts`, `#nuls`, `#buteurs`, voir la
  section de la page).
- **`championnats.html`** — Menu lateral des championnats scrapes, bloc **Calendrier** (matchs du jour) au-dessus du
  classement (2026-12-06), classement du championnat choisi + top/flop 5 par championnat (forme, attaque, defense, efficacite, possession, points vs attendus).
- **`meilleures-equipes.html`** / **`pires-equipes.html`** — Classements toutes ligues confondues sur les
  memes 6 metriques + domicile / exterieur (pires = meme calcul, tri inverse). Top 20 (`TOP_N`). Menu
  lateral a gauche (meme style que `championnats.html`), **genere depuis les `.table-block` du HTML**
  (titre = `<h3>`, cle = id du `<tbody>` sans `tbl-`) : un seul tableau affiche a la fois, choix dans le
  hash (`meilleures-equipes.html#domicile`). Ajouter un tableau dans le HTML suffit pour qu'il apparaisse
  dans le menu.
- **`buteurs-passeurs.html`** — 6 classements (buteurs/passeurs bruts, par importance relative a
  l'equipe, equipes dominantes), calcules cote client depuis les donnees Supabase. Meme menu lateral
  que `championnats.html` : "Tous les championnats" par defaut (20 joueurs par tableau), ou un seul
  championnat (10 joueurs — `TOP_N_ALL` / `TOP_N_LEAGUE`), filtre cote client sans nouvelle requete.

- **`equipe.html?team=<team_id>`** — Fiche d'une equipe (menu « Équipes » ; sans `?team=`, liste de toutes les equipes par
  championnat). **Refonte du 2026-12-08** (« la page descend du jugement vers la preuve ») : (1) **verdict** en tete — nom
  (filet aux couleurs du club, `couleurs-clubs.json`, gris si absent), ligne d'infos (championnat, rang, points, matchs,
  V/N/D, mise a jour), titre = palier de niveau + titre du Style de jeu, puis trait / « Ce qui manque » / « Ce qui
  inquiete » et « Point fort » (chaines de `StyleJeu.redaction`, rien n'est genere dans la page), nuances de niveau et forme ; (2)
  **Performance et style** cote a cote, meme dessin (`polygoneSVG`), tableau a droite de chaque radar ; ecart a son niveau =
  signe + barre grise depuis le centre ; (3) **le dossier** : grille dense (classement, forme, attaque, defense, jeu, joueurs
  cles) avec le **rang dans le championnat** a cote de chaque valeur. **Systeme visuel** : vert / ambre / rouge reserves aux
  RESULTATS (pastilles V/N/D, scores) ; tout le reste en trois gris (contraste AA) ; Archivo (titres, chiffres tabulaires) +
  Source Sans 3 (texte) ; fond degrade vert du site garde (demande de l'utilisateur). Le selecteur d'equipe est dans la barre.
  Verifie : memes chiffres affiches avant / apres sur 8 equipes, aucun debordement a 400 px. **Mobile** : non retravaille
  (mission separee, a faire). Chaque nom
  d'equipe est un lien vers cette page (`teamLink()` + CSS `a.team-link`, duplique dans championnats, meilleures /
  pires equipes, buteurs-passeurs et l'en-tete de la comparaison de confrontation).

- **`confrontation.html?dom=<team_id>&ext=<team_id>[&match=<match_id>]`** — **page unique « un match »**
  (2026-12-05). Deux equipes au choix (toutes ligues) ou un match du calendrier (`&match=`, lien depuis le
  Calendrier et Meilleurs Paris) : en-tete (championnat, heure et chaines si `match`), probabilites `Modele.v3dc`
  (`modelHTML`, mention si championnats differents, « Favori en méforme »), alertes buteur / passeur (sous les buts
  attendus depuis le 08/12), bloc **Caracteristiques** (texte du Style de jeu des deux equipes, avant les radars, 08/12), comparaison
  (`buildComparisonHTML` : Defense & Discipline dont tacles / match sans couleur, Attaque & Finition, Profil &
  Classement avec V/N/D + % de victoires et bilans domicile / exterieur bruts — l'ecart dom / ext d'une equipe est
  encore du hasard a ~6 matchs de chaque cote, Joueurs cles), Style de jeu, bouton « Analyser » -> webhook n8n.
  Avec `match` : titre « Match du jour », **equipes non modifiables** (choix masque, demande de l'utilisateur),
  menu et lien retour vers la page d'origine (`ORIGINE` : `&src=paris` = Meilleurs Paris, `&src=equipe&team=<id>` =
  fiche equipe — lien « Joue aujourd'hui » d'`equipe.html` —, `&src=championnat&lg=<nom>` = Championnats, sinon Calendrier ; retour par l'historique si on en
  vient), payload IA avec `match_id`, vrai championnat et `date_match` du calendrier.
  **Equipe hors des championnats suivis** (2026-12-08, ex. Villarreal – Sabah en C1, adversaire `-eu` absent de
  `classements_foot`) : en mode match, la page s'affiche quand meme — nom sans lien et « Hors des championnats suivis » dans
  l'en-tete, colonne vide dans la comparaison (`buildComparisonHTML(home|null, away|null, noms)`), **« Pronostic non
  disponible »** si le modele ne peut rien calculer ; si l'equipe a un Elo (`elo-mapping.json`, ex. Club Bruges), probabilites
  v2 (Elo seul) avec une mention. Ni Style de jeu, ni Stats pentagone, ni analyse IA (le workflow lit les deux equipes en
  base). Hors mode match, une equipe inconnue reste « Statistiques non disponibles ».
  **Sans `match` (menu « Confrontation »)** : comparaison libre, reservee aux affiches hors scraping (coupes
  nationales / europeennes) : `match_id: null`, championnat = « A / B (confrontation hors championnat) » si ligues
  differentes. Analyses en cache
  `localStorage` (`confrontation_analyses_v1`, par jour + affiche, bouton « Relancer »). Limite : l'IA ne corrige
  pas la force des ligues — sur une affiche inter-ligues, le modele est plus fiable que le verdict IA.

- **`comparaison.html`** (hors menu, non liee) — outil de suivi des modeles : v1 / v2 / v3 / v2-tirs, cotes
  et marche demarge, scores, bilan Brier / log-loss sur les predictions figees, « Mon prono » (voir la
  section des modeles).

**`donnees-live.js?v=<date>`** (objet global `DonneesLive`, 2026-12-15) : donnees ecrites chaque jour par le backend.
(1) **Elo des clubs** : derniere ligne de la table `elo_instantanes` (scraper_elo.py, scrape de 00h30 ; `contenu` = structure
exacte d'`elo-clubs.json`), **repli sur `elo-clubs.json`** si la table est vide, illisible ou a moins de 150 equipes. Charge par
confrontation, equipe, meilleurs-paris, comparaison (et `style-jeu.js` s'il est present). (2) **Cotes du marche** : table
`cotes_marche` (scraper_cotes.py, football-data `fixtures.csv`, releves a 00h30 et 15h, cle jour + team_id dom + ext,
moyenne / bwin / max). Page d'un match : ligne « Marche » (cotes moyennes demargees + cote bwin) dans les notes du verdict et
alerte **« Ecart au marche »** si le modele s'ecarte de 10 pts ou plus sur une issue (`SEUIL_ECART`) ; Meilleurs Paris :
badge « Ecart au marche ±N pts ». **Affichage seul** (conseil, `lignesVerdict`, payload n8n inchanges) : decision apres 2-3
semaines d'observation. Pas de coupes d'Europe chez football-data (pas de ligne marche sur ces matchs). A chaque modification,
changer son `?v=` dans les 4 pages.
(3) **Absences** (15/12) : table `absences_matchs` (scraper_absences.py : bloc « Blessures & suspensions » de la fiche
footmercato des matchs du jour, calendrier + coupes et Ligue Europa via la page /live/, 00h30 et 15h). `absences(get, team_id)` =
DERNIER releve de l'equipe sur 7 jours, quel que soit le match (blessures = etat de l'equipe ; suspensions = pour ce match-la).
Page d'un match : ligne « Absents » par equipe (joueurs cles = top 3 buteurs / passeurs, min. 3 buts / 2 passes, en gras avec
leur part) et **variante « Avec ces absences »** (`varianteAbsences`, `v3dc-abs-r50-p30`) : buts attendus × (1 − baisse), baisse =
min(30 %, 0,5 × Σ (part des buts + ½ part des passes) des joueurs cles absents), meme calcul que la v3-DC (identique a 1e-16
pres sans absence, verifie sur 501 affiches). **R = 0,5 est une hypothese** : aucun historique d'absences (les fiches passees
footmercato montrent les blessures du jour), a juger sur les releves des semaines a venir. Affichage seul.
**Revenir en arriere** (si l'affichage du marche ne convient pas) : la version d'avant est le commit `123dc02` ;
`git revert <commit « Cotes du marche et Elo du jour lus dans Supabase »>` retire l'affichage ET la lecture de l'Elo en base (les
pages relisent `elo-clubs.json`), sans toucher au backend. Pour garder l'Elo du jour mais retirer seulement le marche : enlever
`marcheHTML` / le badge (`p.marche`) dans confrontation / meilleurs-paris. Cote backend, les releves continuent (tables
inoffensives) ; pour les arreter : retirer `cotes` / `elo` de `/run/all` dans `api.py` et desactiver le workflow n8n « Cotes du
marche - releve de 15h ».

**`style-jeu.js?v=<date>`** (objet global `StyleJeu`) : Style de jeu et Stats pentagone, charge par `equipe.html`
et `confrontation.html` — voir la section « Style de jeu ». A chaque modification, changer le `?v=` dans
ces 2 pages.

**`model.js?v=<date>`** est charge par `confrontation.html`, `meilleurs-paris.html` et `comparaison.html` : a
chaque modification de `model.js`, changer ce `?v=` dans les 3 pages.

**Systeme visuel commun (2026-12-08, `systeme.css`)** : charge par les 9 pages du menu (apres les polices Archivo + Source Sans 3,
avant le `<style>` de la page, puis `barre-nav.css`). Regles : vert / ambre / rouge = RESULTATS seulement (pastilles V/N/D,
scores, gagne / perdu / cash-out et gains / pertes de Bankroll) ; tout le reste en trois gris (`--t1`, `--t2`, `--t3`, contraste
AA) ; deux surfaces et des filets ; fond degrade vert du site garde (decision de l'utilisateur). Domicile / exterieur (page d'un
match) : **BLEU / ROUGE** (`--dom` / `--ext` de `confrontation.html`, code couleur retabli a la demande de l'utilisateur le
08/12), en plus de la position ; meme trait plein pour les deux radars (pointilles retires a sa demande). Composants (liste en tete du fichier) :
en-tete de page (`.tete`), verdict (`.verdict`), radar (`.radar`), barre d'ecart (`.ecart-l`), grille dense (`.dos`), page de
liste (`.layout` + menu lateral + `.table-block`), ligne de match (`.match-card`), pastilles de resultat. Chaque page ne garde
dans son `<style>` que ce qui lui est propre. **Toute nouvelle page part de `systeme.css`** ; a chaque modification de ce
fichier, changer son `?v=` dans les 9 pages. Verifie a la refonte : memes chiffres affiches avant / apres sur toutes les pages,
aucun debordement a 400 px.

**Barre de navigation (2026-12-08)** : une seule ligne de ~56 px, alignee a gauche, logo compris, collee en haut
(`header.barre`). Le balisage est duplique dans chaque page (pas de build, pas d'include) ; le style et le comportement sont
partages : `barre-nav.css` (charge APRES le `<style>` de la page, ses selecteurs `header.barre ...` l'emportent) et
`barre-nav.js` (les liens qui ne tiennent pas passent, depuis la fin, dans le menu « Plus » ; le lien actif reste visible).
Ajouter une page ou modifier le menu = modifier le `<nav class="nav-links">` des 9 pages ; garder les `id` des liens
(`confrontation.html` bascule l'actif selon la page d'origine). `.barre-outil` accueille une action de page (le selecteur
d'equipe sur `equipe.html`). Sur telephone, la barre passe de 317 a 57 px.

Ce n'est **pas** un chat libre. Le calendrier (`index.html`) fonctionne ainsi :
1. Au chargement, le frontend requete directement Supabase (REST, cle anon en dur dans le JS — c'est
   voulu, c'est une cle publique en lecture seule) pour lister les matchs du jour (table `calendrier`).
2. L'utilisateur clique un match → `confrontation.html?...&match=` : probabilites, comparaison stats (requete
   directe Supabase sur `classements_foot`, filtree par `team_id`), style de jeu.
3. Bouton "Analyser" → POST vers le webhook n8n avec le payload structure (voir plus bas) → affichage
   du rapport HTML genere par l'agent IA.

Les autres pages reutilisent ce meme webhook et/ou les memes requetes Supabase REST — aucun nouveau
backend n'a ete introduit.

## Stack / Architecture

```
index.html -> confrontation.html (GitHub Pages)
    |-- GET direct --> Supabase REST (calendrier, classements_foot) [cle anon publique]
    |-- POST --------> Webhook n8n --> Postgres (requete fixe, Supabase) --> Code « Preparer »
                       (lecture-contexte.js) --> AI Agent sans outil (OpenAI gpt-4.1-mini, redaction seule)
                       --> Code « Lignes du verdict » --> reponse { output: "<html>" }
```

Fichiers versionnes hors pages : `model.js` (+ `model.tests.js`), `style-jeu.js`, `lecture-contexte.js` (source
du noeud n8n « Preparer », tests : `node lecture-contexte.js`), `elo-clubs.json` / `elo-mapping.json` (+
`tools/build_elo_snapshot.py`), `donnees-live.js` (Elo, cotes et absences lus dans Supabase), `fd-mapping.json`
(team_id -> nom football-data, lu par le scraper de cotes du backend ; construit sans les noms, branche `donnees-reelles`), `predictions-figees.json`, `donnees/classements/` (instantanes hebdomadaires de
`classements_foot`, `tools/snapshot_classements.py`). Locaux, jamais versionnes : `TODO.md` (liste de
travail a jour), `suivi-pronos/` (bilans des soirees, `bilan-figees.js`), `prompts-n8n/` (prompts, workflows,
banc d'essai, archive — voir la section en fin de fichier), `.env`.

Le **vrai backend** (n8n + scrapers Python qui remplissent Supabase) vit dans un **repo separe et
prive au niveau infra** : `yantheo/Setup-Claude-n8n-automation`. Son `CLAUDE.md` documente le schema
Supabase reel, le contrat du webhook cote n8n, les details d'acces serveur, et comment diagnostiquer
les executions qui echouent. **Toujours consulter ce fichier en priorite si le webhook ne repond pas.**
Les details d'infra (hostname serveur, identifiants, noms de conteneurs) sont dans le `.env` local
(jamais commite) et dans la documentation du repo backend — pas ici, ce repo etant public.

## Webhook n8n — contrat (cote frontend)

```js
const N8N_WEBHOOK_URL = 'https://n8n.scribify.net/webhook/football-analyze';

const payload = {
  match_id, equipe_domicile, equipe_exterieur,
  team_id_domicile, team_id_exterieur, championnat, date_match,
  modele, // Modele.payloadModele(p, dom, ext) : probabilites v3 + lignes du verdict deja redigees
};
// POST JSON, reponse attendue : { "output": "<html>...</html>" }
// Test : en local avec ?n8n=test -> /webhook/football-analyze-ia-modele (workflow de TEST)
```

Le `team_id` vient directement de la table `calendrier` Supabase (deja resolu, pas d'ambiguite de nom
d'equipe a gerer cote frontend — ne pas reintroduire un systeme de chat texte libre qui demanderait au
backend de deviner les equipes par nom, ca a deja ete essaye et c'est une mauvaise idee).

## Incident connu (resolu le 2026-11-01)

Le webhook renvoyait une reponse HTTP 200 avec un corps vide. Deux causes cumulees :
1. Credits OpenAI epuises (le node AI Agent plantait silencieusement, le node "Respond to Webhook"
   n'etait jamais atteint).
2. Une ancienne version du frontend utilisait une URL de webhook orpheline (UUID d'un vieux workflow
   supprime). La version actuelle utilise `/webhook/football-analyze`, deja a jour.

Si le webhook redevient silencieux, verifier dans l'ordre : credits OpenAI (platform.openai.com/settings/
organization/billing), workflow actif dans n8n, puis les executions recentes (voir repo backend pour les
commandes de diagnostic — necessite acces serveur).

## Module Bankroll (bankroll.html)

Stockage `localStorage` uniquement (cle `bankroll_bets_v1`), aucun appel reseau pour ce module. Le
parseur d'import bwin est un portage JS de `parse_bwin.py` (fichier de reference, non commite — voir
`.gitignore`, il contient des donnees de test). **Piege deja rencontre** : le script Python utilise
`re.split(...)[1:]` qui genere toujours une premiere entree vide a retirer ; `String.prototype.split`
en JS avec un lookahead ne genere PAS cette entree vide si le texte commence directement par le motif.
Un `.shift()` copie tel quel depuis la logique Python supprimait donc le premier ticket importe à
chaque fois. Repere grace aux self-tests (`bankroll.html?debug=1`, assertions dans la console) — a
lancer apres toute modification du parseur.

**Piege n°2 (corrige le 2026-11-01)** : `bwinDateToISO` lisait les dates au format `D/M/YY`
(commentaire d'origine), alors que bwin utilise en realite le format americain `M/D/YY`. Comme pour le
piege n°1, aucune erreur n'etait levee — le format etait juste mal devine, et le resultat avait l'air
correct. Mesure sur un export reel de 100 tickets : 76% des dates donnaient une chaine ISO invalide
(mois > 12, ex. `2026-31-10`), et les 24% restants etaient silencieusement faux mais plausibles
(`10/12/26` = 12 octobre, stocke comme `2026-12-10` = 10 decembre). **Le self-test lui-meme validait le
bug** (`paris[0].date === '2026-02-09'` au lieu de `'2026-09-02'`) — a verifier systematiquement qu'un
self-test teste le bon comportement, pas juste "ce que le code produit actuellement".
Pas de migration automatique des paris deja stockes : seules les dates avec mois > 12 sont detectables
apres coup, les ~24% silencieusement plausibles sont indiscernables une fois converties en ISO (le
format brut bwin n'est plus disponible). Une migration partielle donnerait une fausse confiance que tout
est corrige — un avertissement conditionnel (`#date-fix-notice`, affiche si un pari avec `betslipId`
existe et que `bankroll_date_fix_ack` n'est pas pose) invite a tout effacer et reimporter a la place.

## Page Meilleurs Paris (meilleurs-paris.html)

Pas de nouveau prompt ni de nouveau workflow n8n : reutilise tel quel le webhook `/webhook/football-analyze`,
match par match. Valeur ajoutee = **pre-filtre statistique local** (gratuit, sans IA) qui choisit quels matchs du
jour envoyer a l'agent :
- **Modele : `Modele.v3dc`** (v3 + correction des nuls depuis le 06/12, voir la section des modeles), repli explicite sur la v2 si la v1 est incalculable
  (badge « v2 seule ») ; « Elo approximatif » = equipe sans Elo ClubElo ; « Champions League » / « Coupe
  d'Europe » pour les matchs inter-ligues. Historique : v1 (Poisson, 02/11) -> v2 (Elo, 03/11) -> v3 (05/11) -> v3-DC (06/12).
- Matchs tries par probabilite du favori (`max(pHome, pDraw, pAway)`) decroissante ; seuls les `maxMatches`
  premiers sont envoyes a l'IA. Seuils des badges 70 % / 45 % (favori net a 70 % depuis le 2026-12-15, voir « Conseil »).
- **Badge** : nom du favori devant le pourcentage (« Rome 49% »), les 3 issues au survol ; badge « Favori en
  méforme » (voir cette section) ; badge « Écart au marché ±N pts » (15/12, cotes du jour, `donnees-live.js`, affichage seul).
- **Badge « Contexte : FAVORABLE / MITIGÉ / DÉFAVORABLE »** lu dans le rapport de l'IA (etiquette calculee par
  `lecture-contexte.js` ; l'ancien « Indice de confiance » est encore lu pour le cache). **Non calibre** : rien
  ne permet aujourd'hui de verifier qu'une etiquette correspond a un vrai taux de reussite (il faudrait une table
  de resultats -> journalisation, voir `TODO.md`). Limite mentionnee dans l'UI.
- **Cache** `localStorage` (`meilleurs_paris_cache_v1`, par date du jour) pour ne pas relancer d'appels OpenAI ;
  au chargement, le modele est recalcule sur les resultats en cache (`refreshModel`, sans appel IA).
- **Onglets (2026-12-06)** : *Favoris (IA)* (ci-dessus, inchange) | *+2,5 buts* | *Nuls* | *Buteurs / Passeurs*, choix
  dans le hash (`#buts`, `#nuls`, `#buteurs`). Les 3 derniers sont calcules au chargement, **sans IA**, sur tous les
  matchs du jour (`loadStatTabs`, v3-DC ; λ = buts attendus de la v2 comme le payload) : P(+2,5) (`marcheButs`), P(nul),
  et chance qu'un joueur marque / fasse une passe D. = `1 − e^(−λ equipe × part du joueur dans les buts de l'equipe)`
  (top 3 de `classements_foot`, min. 3 buts / 2 passes). **Affichage seul** (conseil et payload n8n inchanges).
  Limites ecrites dans l'UI : +2,5 trop optimiste (61 % pour 65 %) ; nuls = classement des matchs serres, pas un
  conseil (probas ~20-32 %) ; buteurs jamais testes, sans temps de jeu / blessures / penalties. Pas de gel des
  probas buteurs : il faudrait les buteurs reels des matchs, absents de la base.

## Page Buteurs & Passeurs (buteurs-passeurs.html)

Calcule 6 classements cote client a partir d'une seule requete Supabase sur `classements_foot`
(`meilleurs_buteurs`, `meilleurs_passeurs`, `buts_pour`, `buts_contre`, `matchs_joues`,
`forme_recente_championnat`). Chaque equipe stocke son top 3 buteurs/passeurs sous forme `[{nom, stats}]`
(`stats` = nombre de buts ou de passes).

- **Top brut** (buteurs/passeurs) et **par importance** (% des buts de l'equipe, min. 3 buts / 2 passes) :
  inchange. Pas de colonne "total de passes decisives de l'equipe" en base, donc le tableau "passeurs les
  plus importants" utilise `buts_pour` comme denominateur (une passe decisive contribue directement a un
  but). **Non ajuste au temps de jeu** (donnee absente de la base) — mentionne explicitement dans l'UI,
  un joueur avec peu de matchs peut ressortir artificiellement haut.
- **Equipes dominantes** (buteurs + passeurs, meme principe x2) : meme modele de buts attendus que
  `meilleurs-paris.html` (voir cette section) — `attackIndex` / `defenseIndex` par rapport a la moyenne
  du championnat, shrinkage bayesien (`SHRINK_K = 6`). Le score de force d'une equipe est
  `(attackIndex - defenseIndex) + 0.5 x formRecencyScore`, ou `formRecencyScore` pondere les 5 derniers
  resultats par recence (le plus recent pese le plus, poids `[5,4,3,2,1]`) plutot qu'une simple somme
  plate V/N/D. Un seul joueur par equipe (son meilleur buteur/passeur), classe par ce score d'equipe
  decroissant — pas par buts/passes bruts.
- Les anciens labels qualitatifs (`etat_fiabilite`, `profil_offensif`, `profil_defensif`,
  `taux_victoire`) ne sont plus utilises dans le score : ils sont derives des memes stats brutes par le
  scraper, les reutiliser aurait compte deux fois le meme signal.

## Page Championnats (championnats.html)

Une seule requete `classements_foot`, regroupee par `championnat` cote client. Le menu lateral (fixe en
`position: sticky`, barre horizontale scrollable sous 860px) est genere depuis les donnees : aucun nom
de championnat en dur. Meme filtre de fraicheur que les autres pages (`updated_at` < 3 jours, pour
exclure les lignes orphelines d'une saison precedente). Le championnat choisi est dans le hash de l'URL
(`championnats.html#Serie%20A`), partageable.

- **Calendrier** (`renderCalendar`, 2026-12-06 ; **matchs du jour seulement depuis le 2026-12-08**, comme `index.html`,
  demande de l'utilisateur — la « derniere journee » a ete retiree) : matchs du jour ou joue une equipe du championnat (par
  `team_id`, donc aussi ses matchs de Coupe d'Europe, competition indiquee), chacun lie a sa page
  (`&src=championnat&lg=<championnat>` -> « Retour au championnat » dans `confrontation.html`). Une seule requete `calendrier`
  (jour meme), qui sert aussi au badge « joue aujourd'hui ». **Pas de flash du mode Confrontation** : un script du `<head>` de
  `confrontation.html` pose `html.mode-match` d'apres l'URL (`&match=`) avant le premier affichage, le CSS cache titre /
  selecteurs / contenu jusqu'a `.mode-pret` (pose par `majModeMatch`, qui retire `mode-match` si le match est introuvable).
  `confrontation.html` sait encore afficher un match passe (titre « Match du <date> », avertissement : stats d'aujourd'hui,
  match compris), mais plus aucune page n'y renvoie. **Limite** : la table `calendrier` n'a ni journees a venir ni scores
  (scores : plan, source verifiee et durees dans `TODO.md`, B10).
- **Classement : `position` et `points` repris tels quels de la source, PAS recalcules.** Verifie le
  2026-11-02 : un recalcul `3V + N` / tri points > diff > BP aurait ete faux dans deux cas reels —
  Southampton (Championship) a une penalite de points (23 en base vs 27 par 3V+N), et la Liga Portugal
  departage par confrontations directes (4 equipes mal placees par un tri diff de buts). Seule la
  difference de buts (`buts_pour - buts_contre`) est calculee cote client — pas besoin de colonne
  backend pour ca.
- **12 tableaux top/flop 5** generes depuis une liste de definitions (`buildMetrics`) : memes formules
  que Meilleures/Pires Equipes (min. 5 matchs joues, `SHRINK_K = 6`, moyennes du championnat ponderees
  par matchs joues), restreintes au championnat selectionne. Pour ajouter une metrique, ajouter une
  entree a cette liste.
- **Difference volontaire** : l'ecart "points reels vs attendus" (expectation pythagoricienne, exposant
  1.3) est affiche en **vrais points** ici, alors que `meilleures-equipes.html` l'affiche en points de %
  du maximum. Ici il est affiche a cote de "Pts / att." et les equipes d'un meme championnat ont
  quasiment le meme nombre de matchs, donc les vrais points sont comparables et lisibles.

## Niveau d'equipe (colonne `etat_fiabilite`, affichee « Niveau » dans la comparaison) — 2026-11-05

Calcule par le scraper backend (`niveaux_championnat`, voir le CLAUDE.md du repo backend) : palier =
rang dans le championnat selon les points par match lisses (Tête de championnat / Haut de tableau /
Milieu de tableau / Bas de tableau / Zone rouge) + nuances factuelles (invaincue, rarement / souvent
battue, beaucoup de nuls, résultats au-dessus / en dessous de ses stats). Remplace les anciens libelles
(DOMINANCE / « Profil Instable / Ne tient pas le score »...). Colonne non renommee en base. Le modele
v1/v2/v3 ne l'utilise pas. Prompt n8n correspondant : v7 (`prompts-n8n/`, local), deploye le 2026-11-05.
**Points reels vs attendus** (« Surperforment / Malchanceuses » de `championnats.html`, « Performance vs
attendu » / « Equipes malchanceuses » de `meilleures-equipes.html` / `pires-equipes.html`) alignes le
meme jour sur le backend : points reels = 3V+N (hors penalites), attendus = part pythagoricienne x 2 x
ppm moyen du championnat x J. Piege : `part x 3 x J` ignore les nuls (ecart moyen -1,06 pt, presque toutes
les equipes « malchanceuses », championnats a beaucoup de nuls penalises dans les classements toutes
ligues).

**Forme (colonne `forme_championnat`, affichee « Forme »)** — meme refonte le 2026-11-05 cote backend
(`analyser_forme_actuelle`) : « Excellente forme / Bonne forme / Forme moyenne / Méforme / En crise (X pts
sur 15) » + nuances (series, invaincue / sans victoire, en regain de forme / en perte de vitesse, en dents
de scie, beaucoup de nuls). Prompt n8n v8. Rien a changer cote frontend (affichage tel quel).

## Classements domicile / exterieur (ajout du 2026-11-03)

- **Source** : classements domicile et exterieur publies par footmercato (vue
  `<classement>?partial=1&type=home|away`), scrapes par `scraper_league_team.py` dans deux colonnes
  jsonb `classement_domicile` / `classement_exterieur` = `{position, pts, j, v, n, d, bp, bc}`.
  Verifie : `points_domicile + points_exterieur = points` pour 191/192 equipes (exception :
  Southampton, penalite de points).
- **`championnats.html`** : 4 tableaux (5 meilleurs / 5 pires a domicile et a l'exterieur), colonnes
  J, V, N, D, buts, Pts, Pts/m. **`meilleures-equipes.html` / `pires-equipes.html`** : top 10 domicile et
  exterieur toutes ligues confondues (`#split-tables`, grille de 2).
- **Tri** : points par match lisses (`(pts + SHRINK_K x moy) / (j + SHRINK_K)`) vers la moyenne du MEME
  cote dans le championnat, car le nombre de matchs a domicile varie d'une equipe a l'autre (4 ou 5 en
  debut de saison). Pages equipes : rapporte a cette moyenne (indice, 1.00x = moyenne de sa ligue).
- **Repli `supabaseGetSplit`** : si Supabase refuse ces colonnes (400 avant migration), la page recharge
  sans elles et les tableaux affichent "Pas encore de donnees". Ordre de deploiement : `ALTER TABLE` ->
  backend (pull + restart + scrape) -> frontend, mais le repli evite de casser les pages en cas de
  decalage.

## Modeles de prediction v1 / v2 (references), v3 et v3-DC (en production depuis le 2026-12-06)

Valide le 2026-11-03 apres comparaison sur les 18 matchs du jour : Man United - Roma, cotes 2,00 / 4,20 /
2,90 demargees en puissance = 47 / 21 / 32 % ; v2 = 46 / 23 / 32 %, v1 = 28 / 23 / 49 % (Roma favorite a
tort). Un match n'est pas une preuve : la vraie validation passe par les matchs logges (voir plus bas).

**Architecture.** Le modele vit dans `model.js` (objet global `Modele`, aussi chargeable sous Node).
**Seules v1 et v2 sont des modeles de reference.** `Modele.v1` = modele historique (`v1-poisson-k6`),
deplace a l'identique depuis `meilleurs-paris.html` (ecart 0 verifie), **conserve comme reference : ne pas
le modifier**. `Modele.v2` = `v2-elo-k13` (production du 2026-11-03 au 2026-11-05, reference).
**`Modele.v3` = production du 2026-11-05 au 2026-12-06, base de la v3-DC (voir plus bas)** : moyenne v1/v2 (`Modele.moyenneV1V2`,
`moy-v1v2-w50`), meme interface et memes metadonnees que la v2 (`prepare` / `matchProbabilities` /
`eloCoverage`), repli explicite sur la v2 (`v3Repli: true`, `version = v2-elo-k13`) si la v1 est
incalculable. `comparaison.html` affiche v1, v2 et v3 (meme calcul que la prod) pour continuer a tester.
`Modele.marche.demarginer([c1, cN, c2])` = probabilites du marche, marge retiree par la methode de la
puissance. `comparaison.html` = outil de diagnostic v1 / v2 / moyenne v1-v2 + marche (hors menu, non lie ;
classements du pre-filtre v1/v2 et v2/v3 cote a cote ; dans la page, « v3 » = moyenne v1/v2) : saisie des cotes 1/N/2 par match (`localStorage`, cle
`comparaison_cotes_v1`, par date + team_id), ecart max au marche en points (en or si >= 10), resume
"meme favori que le marche", export CSV pour journaliser (cotes, scores, marche, v1, v2, moyenne, versions).
**Resultats** (section de `comparaison.html`) : saisie du score final par match (`localStorage`, cle
`comparaison_scores_v1`), P(issue reelle) par modele, bilan Brier / log-loss / favoris pour v1, v2, v3 (et
le marche sur les matchs avec cotes), Europe vs championnats. **Le bilan utilise les predictions figees
avant le match** : d'abord `predictions-figees.json` (versionne, cle `date|team_id_dom|team_id_ext`,
`p1`/`p2`/`pm`), sinon le gel automatique du navigateur (`comparaison_figees_v1`, fait quand la page est
ouverte avant le coup d'envoi), sinon recalcul marque « recalculees » (biaise : apres le scrape de nuit,
les stats incluent le match). Ne jamais modifier une valeur deja figee ; ajouter les nouvelles soirees au
fichier (meme format) avant les matchs.
**Mon prono** (meme section) : probabilites 1/N/2 de l'utilisateur en %, normalisees, `localStorage`
`comparaison_prono_v1` = `{p, saisi_le}`. Compte dans le bilan comme un modele seulement si `saisi_le` est
avant `date_match` (sinon « apres coup », exclu) ; verrouille en lecture seule une fois le match commence.
But : mesurer si l'intuition « dynamique / forme » de l'utilisateur apporte quelque chose aux modeles.
`node model.tests.js` = tests chiffres (valeurs attendues calculees independamment, tolerance 0,005).
**Cache** : GitHub Pages sert `model.js` avec `max-age=600`. Les pages le chargent en
`model.js?v=<date>` : **a chaque modification de `model.js`, changer ce `?v=` dans les 3 pages qui le
chargent** (`confrontation.html`, `meilleurs-paris.html`, `comparaison.html`), sinon un navigateur garde l'ancien `model.js` avec la nouvelle page (vu le
2026-11-04 : `Cannot read properties of undefined (reading 'combiner')`, tableau vide).

**Formules v2 (figees).** `dE = eloDom + advDomLigue - eloExt` (avantage du terrain +65 Elo, par
championnat, jamais par equipe) ; `s = exp(2·k·dE)`, k = 0.00225 ; `T = mL·(attDom·defExt + attExt·defDom)`
(indices lisses K=13, **aucun** facteur 1,08/0,94) ; `λdom = T·s/(1+s)`, `λext = T/(1+s)`, plancher 0,25.
Pieges : `exp(k·dE)` ou `exp(k·dE/2)` = pente 2x trop faible ; remettre 1,08/0,94 dans T = double comptage
de l'avantage du terrain ; reintroduire la correction par Elo moyen de ligue = double comptage (l'Elo des
clubs est deja sur une echelle commune). Consequence assumee : en v2, **le 1X2 vient presque entierement
de l'Elo** (l'esperance P(1)+½P(N) reproduit `1/(1+10^(-dE/400))` a ±0,01) ; les stats de saison
n'agissent que sur T (Over/Under). Sur le 1X2, v2 ne battra donc pas les bookmakers (memes donnees
publiques) ; l'avantage eventuel est sur les marches de buts.

**`version_modele`** : chaque version est figee. Toute modification d'une formule ou d'une constante
= nouvelle valeur (`v1-poisson-k6`, `v2-elo-k13`, `v2-elo-k13-tirs`...), sinon un log melangeant
plusieurs versions est inexploitable pour une comparaison appariee.

**Elo des clubs — le piege du mapping des noms.** `elo-mapping.json` (team_id -> nom ClubElo, releve a la main)
+ `elo-clubs.json` (instantane genere par `tools/build_elo_snapshot.py`, avec `moyennes_championnats` = Elo moyen
de chaque ligue, aussi utilise par le polygone du Style de jeu). Le rapprochement automatique des noms donnait
**Inter Milan -> "Milan" et PSG -> "Paris FC"** : des Elo credibles mais faux, sans aucune erreur (meme famille que
les bugs bwin). D'ou : table explicite versionnee, controle qu'aucun club ClubElo n'est attribue deux fois, repli
explicite (Elo moyen du championnat + prediction `eloDegrade` « Elo approximatif ») et compteur console des equipes
sans Elo. Toute nouvelle equipe (promue, adversaire de Coupe d'Europe en `-eu`) doit etre ajoutee au mapping.
`Modele.v1` garde sa propre table `LEAGUE_ELO` (ClubElo du 02/11), figee avec la v1 (reference, ne pas modifier).

**Snapshot actuel : ClubElo du 2026-12-14** (genere le 15/12 ; precedents : 08/12, 04/12) : 199 equipes avec Elo, **0 en Elo approximatif**.
Lecture de la page ClubElo (clubelo.com, HTTPS ; l'API api.clubelo.com ne repondait pas le 05/12) — pieges, tous
silencieux, tous corriges dans le script :
- 03/11 : Elo impossibles (Lorient 157, Atalanta 210, Benfica 554... retires le 07/11) -> garde-fou : refus de tout
  Elo hors 1000-2500 ;
- 05/12 : (1) la page commence par un tableau des prochains matchs (« ALA | Alaves | 129 », 129 = rang mondial)
  -> lecture a partir de « Page created on » ; (2) un club sans rang mondial suit directement le precedent et etait
  saute (le motif consommait le « | » final) — c'est ce bug qui avait laisse 11 equipes « sans Elo » le 02/11 ;
  (3) codes club non ASCII (BAŞ, ÇOR) refuses ;
- ajouts du 05/12 : repli sur la page du club (`club_page_elo`, nom verifie) si une equipe manque a la page
  d'accueil, controle du pays (suffixe du team_id vs pays ClubElo).
**Depuis le 2026-12-15, l'Elo est releve CHAQUE JOUR par le backend** (`scraper_elo.py`, scrape de 00h30, table
`elo_instantanes`, une ligne par classement ClubElo = historique ; memes garde-fous que `tools/build_elo_snapshot.py`, dont il
est le portage, + refus si plus de 10 equipes bougent de plus de 60 pts) ; les pages le lisent par `donnees-live.js`.
`elo-clubs.json` reste le **repli** (table vide ou incomplete) et la reference des tests : le rafraichir avec l'instantane
hebdomadaire (lundi ou mardi) : `python3 tools/build_elo_snapshot.py`, `node model.tests.js`, **`python3
tools/snapshot_classements.py`**, commit de `elo-clubs.json` et du nouvel instantane
`donnees/classements/classements-AAAA-MM-JJ.json` (l'instantane des classements reste indispensable : fiabilite des axes du
Style de jeu, recalage des pentes). `elo-mapping.json` reste releve a la main (lu aussi par le backend sur GitHub Pages).

**Ecartes volontairement (ne pas reintroduire sans test)** : la forme des 5 derniers matchs comme
facteur (deja dans les totaux et dans l'Elo, sur-ajustement mesure), Dixon-Coles (le double Poisson donne
deja 25 % de nuls a T=2,8, dans la fourchette europeenne 24-26 % ; a reconsiderer si les nuls observes
passent sous 23 %), l'avantage du terrain par equipe (trop bruite sur une demi-saison), possession et
precision des passes (marqueurs de style, pouvoir predictif residuel quasi nul).

**Point ouvert : K_LISSAGE = 13.** Valeur imposee par la specification. Estimation empirique sur nos
192 equipes au 2026-11-03 (variance observee des taux de buts - variance Poisson attendue) : mediane
~7,5, de 3 (Liga) a 37 (Ligue 2) — estimation elle-meme bruitee (18-24 equipes par ligue). N'agit que
sur T en v2. A reestimer avec plus de journees.

**v3-DC (`Modele.v3dc`, `moy-v1v2-w50-dc04`) — EN PRODUCTION depuis le 2026-12-06** (Confrontation / page d'un
match, Meilleurs Paris) : la v3 ci-dessous **inchangee** (toujours `Modele.v3`, l'utilisateur y tient) + correction des
nuls de Dixon-Coles (`Modele.dixonColes`, rho = -0,04) appliquee a la v1 et a la v2 AVANT la moyenne. Seules les issues
1 / N / 2 bougent (nul +0,8 pt en moyenne, pris aux deux autres) ; λ, buts, +2,5 inchanges. Retro-test (branche,
`tools/retro_test_nuls.js`, 23 317 matchs 2019-2025) : Brier -0,0003 (z -3,4), nuls annonces 24,1 % -> 24,9 % pour
25,6 % observes, favori net -1,7 % au lieu de -2,2 % a la cloture (toujours negatif). Le 06/12 sur 29 matchs : memes
10 favoris nets, 3 matchs passent le seuil « nul > 28 % ». Repli identique a la v3 (v1 incalculable -> v2 telle
quelle). `comparaison.html` : colonne et ligne de bilan « v3-DC » (figee `pd` depuis le 06/12, `predictions-figees.json`
: ajouter `pd` aux nouvelles soirees). Tests : `node model.tests.js` (correction verifiee contre la matrice complete).

**v3 — moyenne v1/v2 (décision de l'utilisateur, 2026-11-04), EN PRODUCTION du 2026-11-05 au 2026-12-06 (`Modele.v3`),
base de la v3-DC.** v1 et v2 restent les références, comparées à la v3 dans `comparaison.html`
(résultats, marché, « mon prono »). Bilan des deux premières soirées (23 matchs, avant mise en prod) :
Brier v2 0,543, v3 0,551, v1 0,569 — trop peu pour conclure, la décision repose sur le raisonnement
(erreurs complémentaires) et sera jugée sur les soirées suivantes.
- **Principe** : P = 0,5·P(v1) + 0,5·P(v2) issue par issue, poids figé avant mesure. Idée d'ensemble :
  v1 (buts de la saison + correction de ligue) et v2 (Elo des clubs) se trompent sur des cas différents
  (v1 : clubs dominants d'une ligue faible, ex. Galatasaray ; v2 : dynamique de la saison, ex. Derby en
  Championship, 2e plus faible sur la saison mais seulement 5e plus faible en ClubElo).
- **Cas Lens – Côme (C1, 2026-11-04)** : v1 28 / 24,5 / 47 (2 pts du marché), v2 43 / 24,5 / 32
  (17,5 pts), moyenne 36 / 24,5 / 40 (10 pts). Marché (cotes 3,60 / 3,80 / 1,95, sans marge) :
  26 / 24,5 / 49,5. ClubElo met déjà Côme devant (1827 vs 1801) : en v2, Lens n'est favori que par
  l'avantage du terrain (+65) ; même sans lui (34 / 25 / 41), la v2 reste loin du marché (dE implicite du
  marché ≈ −83 vs +39 en v2).
- **Man United – Roma (2026-11-03)** : moyenne ~37 / 23 / 40, Roma favorite, alors que le marché disait
  47 / 21 / 32 — moins bonne que la v2 face au marché.
- Remarque de l'utilisateur : les deux matchs ont été serrés sur le terrain (MU – Roma : Roma menait, MU
  est revenu en fin de match, 3-2), la moyenne, plus équilibrée, colle à ce ressenti. À garder en tête :
  un résultat ou une impression de match ne valide pas une probabilité (un 47 / 21 / 32 donne 53 % de ne
  pas voir le favori gagner) ; seule la calibration sur des dizaines de soirées tranche (écart au marché
  journalisé + Brier/log-loss sur les résultats). Variante à ne tester qu'ensuite (`version_modele`
  distincte) : autre poids.
- **Écarté (ne pas reintroduire sans nouvelle raison)** : mélange de l'Elo ClubElo avec un « Elo de la
  saison » (`Elo saison = Elo moyen du championnat + ln(att/def)/(2k)`, poids j/(j+J0)), testé le
  2026-11-03/04 puis supprimé du code à la demande de l'utilisateur. Appliqué à tous les matchs, il tirait
  les clubs dominants vers le niveau de leur ligue (PSG 56 % -> 44 %), le biais v1 que la v2 corrigeait ;
  restreint aux matchs internes à un championnat, son gain mesuré n'existait que sur la soirée qui avait
  servi à choisir la règle.

**Pistes à réfléchir pour la v3 (non implémentées, une `version_modele` chacune)** :
- ~~Alerte « écart au marché »~~ : **faite le 2026-12-15** (affichage seul, seuil 10 pts ; cotes scrapees, voir
  `donnees-live.js`). Reste à décider, après 2-3 semaines, si elle doit agir sur le conseil (`TODO.md`).
- **Avantage du terrain réduit en Coupe d'Europe** : +65 partout est peut-être trop fort entre deux clubs
  proches en C1/C3/C4. À juger sur plusieurs soirées de matchs européens (écart au marché journalisé +
  résultats), pas sur Lens – Côme seul (ça ne corrige qu'une partie de l'écart).
- **Avantage du terrain par championnat** lissé vers 65 (mesuré le 2026-11-03 : Championship ~58,
  Serie A ~8, Eredivisie ~-24, Bundesliga ~97, bruit ±25) — jamais par équipe (6 matchs = bruit). (K_LISSAGE plus
  faible : contredit par le rétro-test du 07/11, moins lisser dégrade le +/- 2,5.)
- **Tirs cadrés** : testé comme v2-tirs (ci-dessous) : = v2 sur 23 000 matchs, pas retenu.
- **Mesure de la saison = buts seulement** (att/def lissés). Autres stats volontairement exclues du
  modèle : efficacité (composante des buts + forte régression vers la moyenne = double comptage),
  forme 5 matchs (déjà dans les totaux, bruit), possession (style, pouvoir prédictif résiduel ~nul),
  points réels vs attendus (mesure la chance : partir des buts l'ignore déjà), domicile/extérieur par
  équipe (6-7 matchs = bruit). Ces stats relèvent de l'analyse IA (contexte), pas du modèle.

**v2-tirs (`Modele.v2tirs`, `v2-elo-k13-tirs-sd2`) — candidat suivi depuis le 2026-11-07, PAS en prod.** v2 dont
l'attaque = tirs cadrés × conversion lissée vers celle du championnat (K = c(1−c)/0,02² ≈ 550 tirs). Mesure du
2026-11-07 (192 équipes) : écart réel de conversion entre équipes ~2 pts (0 dans 6 championnats sur 10, le reste
= bruit binomial) ; lien avec l'Elo faible (+1,5 pt pour +250 Elo, et biaisé vers le haut car l'Elo contient la
saison) -> cible = conversion du championnat, sans terme de niveau. Agit sur T (marché des buts), presque pas
sur le 1X2. Rétro-test reconstruit du 06/11 (15 matchs) : Brier +2,5 0,239 vs 0,256, paris buts 7/9 vs 3/6 —
trop peu pour décider. `comparaison.html` l'affiche (1X2 + « +2,5 v2 → tirs ») avec un bilan « Marché des buts » ;
`predictions-figees.json` stocke depuis le 07/11 `pt` (v2-tirs), `o2` / `ot` (P(+2,5) v2 = prod / v2-tirs) et
`conseil_probas`. Conséquence pour `lecture-contexte.js` : la phrase « transforme X % de ses tirs cadrés… ce rythme
devrait baisser » signalait surtout du bruit -> retirée en v10c. Rétro-test du 07/11 (branche) : v2-tirs = v2, pas de
passage en prod.

**Ce qu'il ne faut pas attendre** : comparer v1 et v2 par Brier score apparie demande ~600 matchs
logges (6 a 8 semaines) ; la calibration par tranches ~400 matchs par tranche ; detecter un avantage
reel contre un bookmaker, plusieurs milliers de paris. Le pari n'est pas l'instrument de validation du
modele : les matchs logges (joues ou non pariés) le sont.

## Agent IA « IA modele » (v10c) — EN PRODUCTION (v10 le 2026-11-06, v10c le 2026-11-07)

Principe : **les chiffres et les decisions viennent du code, l'IA ne fait que rediger.** Lecon de deux jours de
tests : chaque reformulation du prompt corrigeait un cas et en deplacait un autre ; ce qui a marche, c'est de
sortir les decisions du LLM (comme la forme decodee en SQL).
- **Frontend** (`confrontation.html`, `meilleurs-paris.html`) : envoie un bloc `modele`
  (`Modele.payloadModele`, v3-DC depuis le 06/12) dont `lignes` = lignes du verdict deja redigees (`lignesVerdict` : pronostic,
  nul, buts, conseil par etiquette, `conseil_probas`, equipe jugee). Libelles (niveau, equipe devant, nul,
  buts) calcules sur le pourcentage AFFICHE.
- **Conseil** : par les seules probabilites (favori net >= 70 % -> victoire — **60 % jusqu'au 2026-12-15**, seuil fixe le 03/11
  pour la lisibilite des badges ; passe a 70 % a la demande de l'utilisateur. Retro-test (branche, 12 saisons, 10 championnats,
  mise 1 a la cloture) : 60 % -> 72 % gagnes, cote 1,41, -0,3 % ; 70 % -> 79 %, 1,26, -1,3 % ; 75 % -> 84 %, 1,20, -0,1 % :
  le seuil regle la frequence de reussite, pas le rendement ; 60-69 % devient « leger favori » ; leger favori >= 45 % ->
  rembourse si nul, double chance si nul > 28 % ; match ouvert avec une equipe >= 40 % -> double chance ;
  sinon pas de pari ; + plus de 2,5 buts si P(Over) >= 60 % ; **« moins de 2,5 » retire le 2026-12-06** : 56 % gagnes pour
  65 % annonces, -6,2 % a la cloture, retro-test de la branche ; `marcheButs` le garde pour la mesure dans comparaison). **Couplage asymetrique** : un
  contexte DEFAVORABLE degrade d'un cran (solide -> fragile -> pas de pari), FAVORABLE / MITIGE ne changent
  rien — une etiquette fausse ne peut que faire manquer un pari, jamais en creer un.
- **Workflow n8n** : Webhook -> Postgres (requete fixe AVANT l'IA, plus d'outil : 1 seul appel LLM) -> Code
  « Preparer » (`lecture-contexte.js` : listes Pour / Contre et etiquette FAVORABLE / MITIGE / DEFAVORABLE
  calculees ; message a l'IA sans donnees brutes : listes titrees, palier de forme, un buteur par equipe) ->
  AI Agent sans outil (**gpt-4.1-mini**, prompt v10c, exemples FICTIFS) -> Code « Lignes du verdict » (impose
  Pronostic / Conseil / Nul / Buts, insere le paragraphe « Ce qui peut faire mentir le pronostic » ecrit par le
  CODE — `paragrapheRisque`, chaque fait porte `{ texte, risque }` — retire les ```html) -> Respond.
- **`lecture-contexte.js`** (racine, versionne) = source unique de la fonction du noeud « Preparer » ; tests :
  `node lecture-contexte.js`. Toute modif doit etre reportee dans le noeud (`prompts-n8n/banc-essai/build_wf.py`
  l'integre tel quel dans un workflow de test).
- **v10c (2026-11-07)** : retrait du fait « transforme N % de ses tirs cadres… ce rythme devrait baisser »
  (bruit : declenche sur 18 matchs sur 43 le 07/11) et de l'exclusion attaque / conversion ; « n'est donne qu'a
  N % » seulement sous 50 % affiche, au-dessus « le modele donne N % de victoire a X, il reste M % pour le nul ou
  une defaite » ; prompt : « devrait » interdit sans exception. Effet sur les 43 matchs du 07/11 : 6 etiquettes
  FAVORABLE <-> MITIGE, 0 conseil change.
- **Mesures (memes matchs)** : prod v8 ~6 630 tokens / 14,1 s ; v10b ~2 070 tokens / 5,2 s ; gpt-4.1-mini :
  0 defaut sur 25 analyses, ~3,3 s, ~1 720 tokens en entree (gpt-4o-mini : 5,7 s et des confusions Pour / Contre).
- **Pieges** : ne pas ecrire les exemples du prompt sur un match de test (l'IA recopie l'exemple) ;
  CONFIRME / NUANCE / CONTREDIT etaient lus comme « contredire l'equilibre » du match ouvert -> etiquettes
  orientees vers l'equipe jugee ; l'IA recopiait mal les lignes (prefixes, mots changes) -> nœud Code ; l'IA
  citait la mauvaise forme de l'outsider comme risque pour le favori -> paragraphe de risque ecrit par le code.
  `indice_realisme` (buts / tirs cadres, non lisse) = surtout de la reussite : jamais un atout.
- **Tester une modif** : workflow n8n de TEST (meme version que la prod, garde actif), en local `?n8n=test` ->
  `/webhook/football-analyze-ia-modele` ; comparer avec la prod sur le meme match (`confrontation.html`). Banc
  d'essai : `prompts-n8n/banc-essai/` (local, README). Mise en prod seulement apres validation de l'utilisateur,
  avec une sauvegarde serveur du workflow prod avant import.
- Meilleurs Paris : badge « Contexte : FAVORABLE / MITIGE / DEFAVORABLE » (lu dans le rapport, ancien format
  « Indice de confiance » encore lu pour le cache).

## Avertissement « Favori en méforme » (2026-11-28)

`Modele.alerteMeforme(p, formeDom, formeExt)` : favori a >= 60 % affiché (`SEUIL_MEFORME_FAVORI`, garde a 60 % quand le
favori net est passe a 70 % le 15/12) avec <= 5 pts sur ses 5 derniers
matchs de championnat (`forme_recente_championnat`, ajoutee au select du contexte modele). Affiche une note
dans le bloc « Probabilités du modèle » (confrontation) et un badge sur Meilleurs Paris. **Affichage
seul** : conseil, `lignesVerdict` et payload n8n inchanges. Origine : Groningen – Willem II (73 %, 2 pts sur
15, contexte FAVORABLE car la regle de forme de `lecture-contexte.js` ne compare que les deux equipes).
Retro-test (`tools/retro_test_forme.js`, branche `donnees-reelles`) : ces favoris gagnent ~3-5 pts de moins
qu'annonce ; « pas de pari » sur eux reduit la perte (-0,9 % -> -0,6 % en v3) mais ~1,5-2 sigma, seuil choisi
apres coup, Elo maison -> passer au vrai « pas de pari » seulement si les soirees et l'Elo ClubElo confirment.

## Etat actuel (2026-12-15)

- **En production** : modele **v3-DC** (page d'un match, Meilleurs Paris ; **favori net a 70 %** depuis le 15/12, conseil
  « moins de 2,5 » retire le 06/12) + avertissement « Favori en méforme » (favori >= 60 %) ; onglets +2,5 buts / Nuls /
  Buteurs-Passeurs sur Meilleurs Paris (affichage seul) ; agent IA **v10c** (gpt-4.1-mini, inchange depuis le 07/11, n'utilise
  ni le Style de jeu, ni le marche, ni les absences) ; **Style de jeu a 7 axes** et **Stats pentagone** (voir la section
  suivante) ; Championnats : bloc Calendrier (matchs du jour).
- **Donnees quotidiennes du backend (15/12, `donnees-live.js`)** : Elo ClubElo (`elo_instantanes`), **cotes du marche**
  (`cotes_marche`, football-data, 00h30 + 15h : ligne « Marche » et alerte « Ecart au marche » >= 10 pts sur la page d'un
  match, badge sur Meilleurs Paris), **absences** (`absences_matchs`, footmercato, 00h30 + 15h, coupes comprises : ligne
  « Absents » et variante « Avec ces absences » `v3dc-abs-r50-p30`). **Tout en affichage seul** : conseil, lignes du verdict et
  payload n8n inchanges. Retour arriere possible : voir `donnees-live.js` ci-dessus.
- **Decisions en attente (vers le 5 janvier, `TODO.md`)** : l'ecart au marche doit-il retirer un favori net du conseil ? la
  variante « absences » (R = 0,5, plafond 30 % : hypotheses) est-elle meilleure que la v3-DC ? Pas d'historique pour les
  absences (les fiches footmercato passees montrent les blessures du jour) : seuls les releves a venir jugeront.
- **Mi / fin janvier** : fiabilite des axes du Style de jeu (instantanes hebdomadaires, TODO 1c) ; equipes « portees par leur
  saison » (Frosinone, Come, Bournemouth, Brighton... : v3 non modifiee, decision du 15/12) a revoir apres le mercato d'hiver.
- **Suivi des modeles** : `comparaison.html` (v1 / v2 / v3 / v3-DC / v2-tirs, marche 1X2 et buts, scores, Mon prono) ;
  predictions figees dans `predictions-figees.json` (**seulement 04/11 et 07/11** : a completer AVANT chaque soiree suivie).
  Les cotes etant desormais en base, le bilan du marche pourrait etre automatique (TODO).
- **Prochaines etapes** : `TODO.md` (local) — **instantane hebdomadaire chaque lundi / mardi (fait le 15/12 ; prochain : 21 ou
  22/12)**, avec recalage des pentes du Style de jeu ; verifier les premiers releves reels des absences (Bayern - Breme le
  18/12) et le libelle d'une suspension pour cumul de cartons jaunes.
- **Reprendre une session** : lire `TODO.md`, tester localement (`python3 -m http.server 8000` a la racine,
  `?n8n=test` pour l'agent de test), `node model.tests.js`, `node lecture-contexte.js` et `node style-jeu.js` apres
  toute modif. **footmercato limite le debit (429)** : espacer les requetes, garder les pages en cache.

## Style de jeu et Stats pentagone (`style-jeu.js`) — etat au 2026-12-08

**Role.** Descriptif seulement : **jamais utilise par le modele ni par l'agent IA** (piste d'exploration : TODO 1f). Une seule
source, `style-jeu.js` (objet global `StyleJeu`, chargeable sous Node), chargee par `equipe.html` (carte d'une equipe +
carte **Stats pentagone** + carte Style de jeu) et `confrontation.html` (`StyleJeu.chargerMatch` : requete des deux championnats +
`elo-clubs.json`, renvoie `{ carte, pentagone }`, charge apres la comparaison sans la bloquer) 
**A chaque modification : changer `style-jeu.js?v=<date>` dans ces 2 pages et lancer `node style-jeu.js` (auto-tests).** Donnees : colonnes de
`classements_foot` (`StyleJeu.COLONNES`), surtout `stats_avancees` (voir plus bas).

### 1. Style de jeu : polygone a 7 axes (`POLY_AXES`, `polygone`, `polygoneSVG`)

Sept axes de **comportement** depuis le 2026-12-15 (8 du 07 au 15/12), dans l'ordre du polygone (cle interne entre
parentheses, ne pas la renommer) :

| Axe affiche | Mesure | Signe |
|---|---|---|
| Creation (`creation`) | tirs + passes menant a un tir, par match | + |
| Centres (`cotes`) | centres par match, corners compris (volume : le ratio de l'article d'A. Hakim suit la possession a +0,67) | + |
| Dribbles (`percussion`) | dribbles reussis par match (colonne `dribbles_reussis`) | + |
| Possession (`controle`) | possession + precision des passes + part des passes dans le camp adverse | + |
| Pressing (`pressing`) | passes adverses par action defensive | − |
| Engagement (`intensite`, affiche « Intensite » avant le 15/12) | duels disputes + recuperations + tacles reussis, par match | + |
| Discipline (`discipline`) | fautes par tacle reussi ou interception | − |

- **Note affichee = BRUTE** (decision du 06/12, a garder : le dessin se lit d'un coup d'oeil, une grande equipe a un grand
  polygone ; la version « nette du niveau » rendait le PSG trop petit). Composantes et note = ecart a son championnat avec
  une **echelle robuste** (`zLigueRobuste` : mediane et 1,4826 x MAD ; un club hors norme ne tasse plus les autres — cas
  Auxerre / PSG en Dribbles, L1, documente dans le code : **ne pas revenir a l'ecart-type**), puis **`noteDouce`** :
  70 + 12 z jusqu'a 2 ecarts (46 / 94), saturation tanh vers 40 / 99 au-dela (pas de coupe nette ; Auxerre et Toulouse a
  41 tous les deux en Discipline L1 : accepte). Un axe a moins de 8 equipes renseignees dans le championnat est masque.
- **Lecture** : cinq axes portent du niveau (correlation note brute / Elo : Possession 0,75, Creation 0,67, Pressing 0,57,
  Dribbles 0,37) ; Engagement, Discipline, Centres sont presque libres. Une equipe plus faible qui mene sur
  Possession, Creation ou Pressing va contre la construction : signal fort.
- **Attendu pour son niveau** (`att`) = `noteDouce(pente x (Elo − Elo moyen du championnat) / 100)`, avec une **pente par
  championnat retrecie vers la pente globale** (`PENTES_CHAMP`, `pentePour`) : b* = w x b_championnat + (1 − w) x b_global,
  w = tau2 / (tau2 + se2), tau2 = variance observee des pentes des 10 championnats − bruit moyen (0 si negatif). Pente globale
  (`pente` de chaque axe) **mesuree sur la note affichee**, pas sur le z ni par conversion. **La pente depend de l'echelle** :
  apres tout changement d'echelle ou d'axe, et a chaque instantane hebdomadaire, `node tools/recaler_pentes_style.js --code`
  (pentes, tables, controle de la correlation residuelle championnat par championnat). Aujourd'hui tau2 = 0 pour Dribbles,
  Possession, Pressing, Duels ; reel pour Centres (effets de niveau opposes : les grosses equipes centrent moins en Ligue 1
  et en Liga, plus en Serie A, Super Lig, Eredivisie ; attendu de PSG et Barcelone 78 -> 65) et Discipline. **Le residu
  local qui reste (Centres : −0,30 en L1) est voulu** — une pente retrecie ne l'annule pas. Le residu global nul est une
  identite des moindres carres, pas une preuve ; la preuve est le controle par championnat (3 cases sur 80 hors seuil de
  bruit pour ~4 attendues). Equipe sans Elo : pas d'attendu (ecart a 70 dans le texte).
- **Dessin** : polygone reel seul (silhouette « attendu » retiree le 07/12 a la demande de l'utilisateur), **dessine de 0
  (centre) a 100 depuis le 15/12** (avant : 40 au centre, une note de 44 paraissait « zero » ; demande de l'utilisateur, vaut
  aussi pour le pentagone), pointilles = 70. Page du match : domicile bleu, exterieur rouge, superposes.
- **Axe Duels retire le 2026-12-15** (part des duels gagnes au sol et dans les airs) : correlation 0,95 avec Physique du
  pentagone (la meme mesure) ; autres doublons Style / Performance mesures le meme jour (192 equipes) : Possession / Passes
  0,80, Creation / Attaque 0,78 (gardes : style et production different). Intensite renommee Engagement (meme calcul) : le
  mot « duels » ne designe plus que le volume dispute. Intensite / Duels : correlation −0,03 (deux choses differentes, meme
  mot : d'ou l'impression de contradiction). Textes : 24 titres sur 192 changes (anciens titres « duels »).

### 2. Texte de la carte (`profil`, `redaction`, `phrase`, `proseHTML`)

- `profil` part du polygone de toutes les equipes du championnat : z = (note − attendu − mediane) / echelle robuste de ces
  ecarts. |z| >= 1 = trait marque, <= −0,5 = levier.
- **Le code choisit chaque formule, rien n'est genere librement** (lecon de l'agent v10). Titre = paire (axe le plus positif,
  le plus negatif) parmi |z| >= 1 (`TITRES_PAIRE`, 16 ; repli `TITRES_POSITIF_SEUL` / `TITRES_NEGATIF_SEUL`, sinon « pas de
  signature marquee »). Trait = rang dans le championnat + valeur reelle. « Ce qui manque » = axe au z le plus bas (<= −0,5),
  converti en buts / points **seulement pour les tirs** (reussite par tir du championnat x 0,63 pt / but, `PTS_PAR_BUT`,
  mesure sur 2 159 equipes-saisons football-data ; aucun lien mesure pour les autres axes). « Ce qui inquiete » = reussite
  au-dessus du championnat de plus de 1,5 erreur-type binomiale, sinon tirs cadres crees / but encaisse dans le quart le plus
  faible, sinon omis. **« Point fort »** (08/12, pendant de « Ce qui manque », demande de l'utilisateur) : l'axe ou l'equipe est
  le mieux classee dans son championnat (tiers superieur), hors axes deja dans le trait et hors axes nettement sous son niveau
  (z <= -0,5) ; mesure + rang + « au-dessus / a la hauteur de ce qu'on attend a son niveau » ; pour la Creation au-dessus de
  son niveau, tirs de plus convertis en buts et points (meme regle que le levier). 162 equipes sur 192 en ont un.
- Regles : mots interdits dans les phrases « pressing », « bloc haut », « bloc bas », « jeu direct » (l'axe peut s'appeler
  Pressing ; la ligne « Ce qui manque » cite la mesure) ; chaque phrase contient un chiffre ou un nom propre.
- **Fragilite connue (TODO 1d)** : les seuils 0,5 / 1 pesent plus que la donnee (70 titres sur 192 ont bascule au passage a
  la MAD, 15 a 23 a chaque recalage) — a revoir apres la mesure de fiabilite, pas avant.

### 3. Carte (ordre d'affichage)

Polygone -> texte par equipe -> tableau unique (`tableauPoly` : note, badge « ecart a son niveau » vert >= +10 / rouge
<= −10 / gris, valeur reelle ; attendu exact en infobulle ; page du match : **barres face a face** depuis le 15/12, `facesHTML` de `confrontation.html`, voir 4) -> « Comment lire
ces notes » replie (`COMMENT_LIRE`, `commentLireHTML` ; fiabilite dite une fois : non mesuree). Fiche equipe : le bloc « Resultats et
niveau » a ete remplace le 08/12 par la carte Stats pentagone (memes notes Attaque / Defense / Forme : doublon), voir 4.

### 4. Stats pentagone (`PENTA_AXES`, `pentagone`, `pentagoneHTML`) — bandeau de la page d'un match

**Performance seule** (le style est dans la carte), facon PES : Attaque (buts + tirs cadres / match), Passes (cle
`technique` : precision des passes + ballons perdus par passe, signe inverse, **sans** la possession), Defense (buts
encaisses / match), Physique (taux de duels gagnes au sol et dans les airs ; seul endroit ou ce taux apparait depuis le retrait de l'axe Duels du Style, 15/12), Forme (points sur
les 5 derniers matchs). Note 70 + 12 z, **ecart-type classique** (`zLigue`, pas la MAD) bornee 40-99, + niveau du
championnat pour Attaque / Defense / Forme : (Elo moyen du championnat − 1672) x 3,6 / 4,1 / 6 pts par 100 Elo -> comparable
entre deux ligues. Vitesse et Stamina abandonnees (aucune donnee). **Page d'un match (15/12)** : a droite de chaque radar (Performance et Style), barres face a face (`facesHTML`, variante D
choisie par l'utilisateur) : une ligne par axe, domicile vers la gauche, exterieur vers la droite, longueur = note / 100, le
cote qui mene de 10 pts ou plus en plein ; Style regroupe en « Suivent le niveau du club » / « Pur style » ; ecart a son
niveau en petit, valeur reelle en infobulle. Remplace les tableaux en miroir du 08/12. **Aussi sur `equipe.html`** (bloc « Performance » de la section « Performance et style », a cote du Style de jeu). Un bloc
de pentagones par equipe sur `championnats.html` (08/12) a ete retire le meme jour : il envahissait la page. Fiabilite : Attaque 57-65 %, Defense 38 %, Forme ~30 %
(mesure du 05/12), Passes et Physique non mesurees.

### 5. Donnees `stats_avancees` (2026-12-06)

Colonne jsonb de `classements_foot` = `{ "<code footmercato>": {"total", "par_match", "rang"}, "_source": {...} }` : 35
classements de stats d'equipe footmercato (tirs, passes cles, passes, centres reussis / manques, interceptions,
recuperations, actions defensives, passes adverses, duels sol / aeriens, fautes, possession...). Codes en % : valeur dans
`total`, `par_match` null. Remplie par `scraper_team_standings.py` (backend, fin de `/run/all`, ~11 min), 192/192 equipes.
Detail et garde-fous : CLAUDE.md du backend ; liste des 81 codes disponibles : `TODO.md`, B11. Lecture dans le code : `sa(x,
code)`. Ecartes apres mesure (02/12) : % de tirs cadres, % de victoires domicile / exterieur, age, part du meilleur buteur,
penalties (hasard a 13 matchs).

### 6. Outils et mesures

`node style-jeu.js` (auto-tests : prose, polygone, MAD, noteDouce, pentes par championnat, pentagone) ;
`tools/recaler_pentes_style.js` (pentes et controle par championnat, `--code`, `--detail`) ;
`tools/mesure_dimensions_style.py` (ACP / Horn / stabilite, 06/12 : 4 dimensions de style stables). Rapports locaux :
`donnees/rapports/dimensions-style-2026-12-06.md`, `separation-axes-2026-12-08.md` (aucun axe « ne separe jamais »).
Artefacts prives de comparaison avant / apres (decisions) : « Polygone Jeu, avant et apres » (2D9mfQ684pD8M837prurFw),
« Echelle robuste du Style de jeu » (B977PBkW8SbzD4LhQmJnfh), « Pentes du Style de jeu » (8khzScZrp26d8vohhpjNqY), « Centres :
pente par championnat » (MBsmiqPhVKsn6mcEWkTtWU), tous sur claude.ai/artifact/.

### 7. Decisions a ne pas defaire sans nouvelle mesure

Polygone brut (06/12) ; 7 axes sans Duels, dessin 0-100, barres face a face (15/12) ; silhouette « attendu » retiree (07/12) ; MAD + noteDouce (08/12) ; pentes mesurees sur la note (08/12) ;
pente par championnat retrecie, ni brute ni nulle (08/12) ; ponderation `√fiabilite` reportee jusqu'a la mesure ; possession
exclue de Passes ; prose ecrite par le code. Historique detaille (polygone v1 a 6 axes de « valeur » du 05/12, anciens
commentaires a 6 axes, etapes du 06 au 08/12) : `git log -- style-jeu.js` et la chronologie ci-dessous.

## Branche experimentale `donnees-reelles` (2026-11-07)

Chantier « donnees reelles » (historique football-data 2012 -> 2026, correspondance des equipes, retro-tests)
sur la branche `donnees-reelles`, **jamais fusionnee sans accord de l'utilisateur** : l'appli de `main` doit
garder son essence, et toute nouvelle version doit rester comparable a v1 / v2 / v3. Detail, commandes et
resultats : CLAUDE.md de la branche. Constats qui concernent la prod :
- conseil « moins de 2,5 » trop optimiste (56 % gagnes pour 65 % annonces sur ~4 000 matchs, -6,2 % a la cote
  de cloture) -> **retire le 06/12** ; « plus de 2,5 » -3,3 %, garde ;
- nuls sous-estimes par la v3 (+1,5 pt) -> **v3-DC en prod le 06/12** (Dixon-Coles, `tools/retro_test_nuls.js`) ;
- v2-tirs = v2 sur 23 000 matchs (pas de passage en prod) ;
- 1/N/2 : v1 nettement la moins bonne ; v3 probablement pas meilleure que v2 seule (Elo approche, a confirmer
  avec l'Elo ClubElo historique) ;
- favori net en meforme : ~3-5 pts de moins que la calibration (28/11, origine de l'avertissement) ;
- attaque > defense dans les buts (poids 0,87 / 0,68), mais la variante « defense allegee » ne gagne presque rien
  en v3 (02/12) : rien change.

## Chronologie

- **2026-11-01** : incident webhook (credits OpenAI) ; bugs du parseur bwin (voir Bankroll).
- **2026-11-02** : modele Poisson (v1), page Championnats, 20 joueurs sur Buteurs & Passeurs ; scraper backend
  passe aux seuils relatifs au championnat + shrinkage (piege : redemarrer le conteneur scraper apres toute
  modif de `.py`, voir le CLAUDE.md backend).
- **2026-11-03** : classements domicile / exterieur ; modele v2 (Elo des clubs) en prod ; prompts v3 -> v5
  (forme decodee en SQL, requete fixe).
- **2026-11-04 / 05** : v3 (moyenne v1/v2) en prod ; `comparaison.html` (marche, scores, Mon prono) ; niveau et
  forme refaits cote scraper, prompts v7 / v8 ; pages Equipes et Confrontation.
- **2026-11-06** : agent « IA modele » v10 en prod (decisions sorties du LLM), puis rounds 1 + 2 le soir
  (risques ecrits par le code, gpt-4.1-mini) ; probabilites du modele sur le Calendrier.
- **2026-11-07** : v10c ; v2-tirs suivie dans comparaison ; 5 Elo impossibles retires ; bloc « Style de jeu » ;
  rangement des fichiers locaux (`prompts-n8n/archive/`) ; ouverture de la branche `donnees-reelles`.
- **2026-11-28** : avertissement « Favori en méforme ».
- **2026-12-01 / 02** : Style de jeu sur Calendrier et Confrontation (`style-jeu.js`) ; scraper : tacles, duels,
  centres ; comparaison reorganisee ; retro-test attaque / defense (branche, non retenu).
- **2026-12-05** : polygone facon PES ; snapshot Elo ClubElo du 04/12 (3 bugs de lecture corriges) ; menage de la
  documentation (`TODO.md` precedent : `prompts-n8n/archive/TODO_2026-12-05_avant-menage.md`) ; **page unique
  « un match »** : le Calendrier et Meilleurs Paris ouvrent `confrontation.html` (vue match d'index retiree) ;
  fiabilite des axes du Style de jeu mesuree (branche) ; premier instantane de `classements_foot`.
- **2026-12-06** : Style de jeu v2 (trois blocs, fiabilite, prose redigee par le code) ; conseil « moins de 2,5 »
  retire ; **v3-DC** en prod (v3 inchangee + correction des nuls de Dixon-Coles) ; Meilleurs Paris : onglets +2,5 buts,
  Nuls, Buteurs / Passeurs (sans IA) ; Championnats : bloc Calendrier (matchs du jour + derniere journee) au-dessus du
  classement ; backend : 35 classements de stats d'equipe footmercato (`stats_avancees`) ; mesure des dimensions de style
  (4 stables sur 192 equipes) ; **Style de jeu v3 « brut + attendu » + Stats pentagone** dans le bandeau du match.
- **2026-12-07** : Style de jeu a 8 axes (+ Cotes, + Discipline), apres l'article d'A. Hakim (ratios plutot que volumes) ;
  Stats pentagone en performance seule (Technique sans possession, Physique en taux de duels gagnes) ; prose du Style de jeu
  alignee sur les 8 axes ; silhouette « attendu » retiree du dessin ; accents du tableau de comparaison ; carte Style de jeu
  sans doublons (tableau unique avec badge d'ecart, « Comment lire » replie).
- **2026-12-08** : noms d'affichage (pentagone Technique -> Passes ; Style de jeu Cotes / Percussion / Controle -> Centres /
  Dribbles / Possession) ; mesure de separation des 8 axes ; Style de jeu en echelle robuste (MAD) + compression douce ;
  pentes de l'attendu remesurees sur la note (`tools/recaler_pentes_style.js`) puis retrecies par championnat (Centres, puis
  les 8 axes) ; documentation du Style de jeu regroupee en une section ; Championnats : calendrier limite aux matchs du
  jour ; page d'un match avec une equipe hors des championnats suivis (« Pronostic non disponible ») ; Elo ClubElo du 08/12 et
  instantane du 07/12 (premier avec `stats_avancees`) ; refonte visuelle de la fiche equipe (verdict en tete, radars cote a cote, dossier, filet aux
  couleurs du club) et barre de navigation sur une ligne sur toutes les pages (branche `design-equipe`) ; systeme visuel extrait dans `systeme.css` et
  applique aux 9 pages (branche `design-propagation`).
- **2026-12-15** : cotes du marche (football-data, table `cotes_marche`), Elo ClubElo quotidien (table `elo_instantanes`) et
  absences (footmercato, table `absences_matchs`, coupes comprises) releves par le backend, lus par `donnees-live.js` (lignes
  Marche et Absents, alerte « Ecart au marche », variante « Avec ces absences », affichage seul) ; favori net a 70 % (au lieu de 60 %) ; etude « fiabilite des favoris » (branche) ; instantane hebdomadaire du 14/12 (pentes du 08/12 validees hors echantillon) ; Style de jeu a 7 axes
  (Duels retire, doublon de Physique ; Intensite -> Engagement), radars dessines de 0 a 100, barres face a face sur la page
  d'un match (artefact « Radar Style de jeu, variantes », c4f2ff77-1042-4506-8370-8857905f3532).

## Historique git

L'historique de ce repo a ete force-push/reecrit a un moment (plusieurs versions du frontend ont
coexiste : un ancien widget `@n8n/chat` en chat libre, remplace par la version calendrier actuelle).
Branches `ia-modele` et `v2-modele` fusionnees dans `main` puis supprimees (local + GitHub) le 2026-11-07.
Branches actuelles : `main` (publiee) et `donnees-reelles` (experimentale, voir sa section). Methode habituelle pour le Style
de jeu : une branche courte par changement, artefact avant / apres, validation de l'utilisateur, fusion en avance rapide puis
suppression (13 branches ainsi du 06 au 08/12, dont `design-equipe` et `design-propagation`).

## Fichiers locaux de prompts / workflows (non versionnes)

`prompts-n8n/` (ignore par git, `README.md` dedans) ne garde a la racine que la version courante : prompt et
workflow de prod (v10c), workflow de TEST courant, derniere sauvegarde serveur avant deploiement (retour
arriere), et `banc-essai/`. Tout le reste (prompts v1 -> v10b, workflows et briefs passes, anciens scripts du
banc, anciens `PROMPT-*.md` pour Claude Code, TODO d'avant le menage du 07/11) est dans `prompts-n8n/archive/`
— rien n'a ete supprime. **A chaque nouvelle version** : deplacer l'ancienne dans `archive/` et mettre a jour
`BASE` / `PROMPT` dans `banc-essai/build_wf.py` et le `WF` par defaut d'`iter.sh`.
