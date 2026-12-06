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
- **`meilleurs-paris.html`** — Pre-filtre statistique local (gratuit, `Modele.v3`) des matchs du jour, puis
  analyse IA des candidats les plus desequilibres ; badge « Contexte : FAVORABLE / MITIGÉ / DÉFAVORABLE » lu
  dans le rapport (l'ancien « Indice de confiance » est encore lu pour le cache).
- **`championnats.html`** — Menu lateral des championnats scrapes, classement du championnat choisi +
  top/flop 5 par championnat (forme, attaque, defense, efficacite, possession, points vs attendus).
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

- **`equipe.html?team=<team_id>`** — Fiche d'une equipe (menu « Équipes », apres Championnats ; sans `?team=`, liste
  de toutes les equipes par championnat) : niveau et forme decoupes en palier + nuances, classement (dont domicile /
  exterieur), forme, attaque, defense, jeu, joueurs cles, avec le **rang dans le championnat** sur chaque stat
  chiffree ; bloc « Style de jeu » (voir la section dediee) ; menu deroulant de toutes les equipes. Chaque nom
  d'equipe est un lien vers cette page (`teamLink()` + CSS `a.team-link`, duplique dans championnats, meilleures /
  pires equipes, buteurs-passeurs et l'en-tete de la comparaison de confrontation).

- **`confrontation.html?dom=<team_id>&ext=<team_id>[&match=<match_id>]`** — **page unique « un match »**
  (2026-12-05). Deux equipes au choix (toutes ligues) ou un match du calendrier (`&match=`, lien depuis le
  Calendrier et Meilleurs Paris) : en-tete (championnat, heure et chaines si `match`), probabilites `Modele.v3`
  (`modelHTML`, mention si championnats differents, « Favori en méforme »), alertes buteur / passeur, comparaison
  (`buildComparisonHTML` : Defense & Discipline dont tacles / match sans couleur, Attaque & Finition, Profil &
  Classement avec V/N/D + % de victoires et bilans domicile / exterieur bruts — l'ecart dom / ext d'une equipe est
  encore du hasard a ~6 matchs de chaque cote, Joueurs cles), Style de jeu, bouton « Analyser » -> webhook n8n.
  Avec `match` : titre « Match du jour », **equipes non modifiables** (choix masque, demande de l'utilisateur),
  menu et lien retour vers la page d'origine (`ORIGINE` : `&src=paris` = Meilleurs Paris, `&src=equipe&team=<id>` =
  fiche equipe — lien « Joue aujourd'hui » d'`equipe.html` —, sinon Calendrier ; retour par l'historique si on en
  vient), payload IA avec `match_id`, vrai championnat et `date_match` du calendrier.
  **Sans `match` (menu « Confrontation »)** : comparaison libre, reservee aux affiches hors scraping (coupes
  nationales / europeennes) : `match_id: null`, championnat = « A / B (confrontation hors championnat) » si ligues
  differentes. Analyses en cache
  `localStorage` (`confrontation_analyses_v1`, par jour + affiche, bouton « Relancer »). Limite : l'IA ne corrige
  pas la force des ligues — sur une affiche inter-ligues, le modele est plus fiable que le verdict IA.

- **`comparaison.html`** (hors menu, non liee) — outil de suivi des modeles : v1 / v2 / v3 / v2-tirs, cotes
  et marche demarge, scores, bilan Brier / log-loss sur les predictions figees, « Mon prono » (voir la
  section des modeles).

**`style-jeu.js?v=<date>`** (objet global `StyleJeu`) : bloc « Style de jeu », charge par `equipe.html` et
`confrontation.html` — voir la section « Style de jeu ». A chaque modification, changer le `?v=` dans ces 2 pages.

**`model.js?v=<date>`** est charge par `confrontation.html`, `meilleurs-paris.html` et `comparaison.html` : a
chaque modification de `model.js`, changer ce `?v=` dans les 3 pages.

**Header/navigation dupliques dans chaque page** (pas de build, pas d'include) : ajouter une page ou
modifier le menu implique de modifier le `<nav class="nav-links">` et le CSS `.header-content` de
toutes les pages. Le menu est centre sous le logo (`flex-direction: column`).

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
`tools/build_elo_snapshot.py`), `predictions-figees.json`, `donnees/classements/` (instantanes hebdomadaires de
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
- **Modele : `Modele.v3`** (voir la section des modeles), repli explicite sur la v2 si la v1 est incalculable
  (badge « v2 seule ») ; « Elo approximatif » = equipe sans Elo ClubElo ; « Champions League » / « Coupe
  d'Europe » pour les matchs inter-ligues. Historique : v1 (Poisson, 02/11) -> v2 (Elo, 03/11) -> v3 (05/11).
- Matchs tries par probabilite du favori (`max(pHome, pDraw, pAway)`) decroissante ; seuls les `maxMatches`
  premiers sont envoyes a l'IA. Seuils des badges 60 % / 45 % (a revoir avec les donnees).
- **Badge** : nom du favori devant le pourcentage (« Rome 49% »), les 3 issues au survol ; badge « Favori en
  méforme » (voir cette section).
- **Badge « Contexte : FAVORABLE / MITIGÉ / DÉFAVORABLE »** lu dans le rapport de l'IA (etiquette calculee par
  `lecture-contexte.js` ; l'ancien « Indice de confiance » est encore lu pour le cache). **Non calibre** : rien
  ne permet aujourd'hui de verifier qu'une etiquette correspond a un vrai taux de reussite (il faudrait une table
  de resultats -> journalisation, voir `TODO.md`). Limite mentionnee dans l'UI.
- **Cache** `localStorage` (`meilleurs_paris_cache_v1`, par date du jour) pour ne pas relancer d'appels OpenAI ;
  au chargement, le modele est recalcule sur les resultats en cache (`refreshModel`, sans appel IA).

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

## Modeles de prediction v1 / v2 (references) et v3 (en production depuis le 2026-11-05)

Valide le 2026-11-03 apres comparaison sur les 18 matchs du jour : Man United - Roma, cotes 2,00 / 4,20 /
2,90 demargees en puissance = 47 / 21 / 32 % ; v2 = 46 / 23 / 32 %, v1 = 28 / 23 / 49 % (Roma favorite a
tort). Un match n'est pas une preuve : la vraie validation passe par les matchs logges (voir plus bas).

**Architecture.** Le modele vit dans `model.js` (objet global `Modele`, aussi chargeable sous Node).
**Seules v1 et v2 sont des modeles de reference.** `Modele.v1` = modele historique (`v1-poisson-k6`),
deplace a l'identique depuis `meilleurs-paris.html` (ecart 0 verifie), **conserve comme reference : ne pas
le modifier**. `Modele.v2` = `v2-elo-k13` (production du 2026-11-03 au 2026-11-05, reference).
**`Modele.v3` = EN PRODUCTION (Meilleurs Paris) depuis le 2026-11-05** : moyenne v1/v2 (`Modele.moyenneV1V2`,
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
`model.js?v=<date>` : **a chaque modification de `model.js`, changer ce `?v=` dans les 4 pages qui le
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

**Snapshot actuel : ClubElo du 2026-12-04** (genere le 05/12) : 199 equipes avec Elo, **0 en Elo approximatif**.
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
**Rafraichir chaque semaine** (lundi ou mardi ; ecart moyen 12 pts sur un mois) : `python3
tools/build_elo_snapshot.py`, `node model.tests.js`, **`python3 tools/snapshot_classements.py`**, commit de
`elo-clubs.json` et du nouvel instantane `donnees/classements/classements-AAAA-MM-JJ.json`. Cible (decision du 05/12, voir
`TODO.md`) : scraper Elo cote backend + tables Supabase lues par le frontend, au lieu de commits sur GitHub.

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
- **Alerte « écart au marché »** : sur Meilleurs Paris, signaler un match si l'écart max entre le modèle et
  le marché démargé dépasse ~10 pts, pour qu'il ne soit pas lu comme une « value » (43 % × 3,60 = 1,55
  d'espérance apparente sur Lens : c'est une erreur du modèle, pas une valeur). Prérequis : les cotes dans
  les données (aujourd'hui saisie manuelle dans `comparaison.html`) -> scraper de cotes côté backend.
  Seuil à choisir à partir des écarts journalisés.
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
  (`Modele.payloadModele`, v3) dont `lignes` = lignes du verdict deja redigees (`lignesVerdict` : pronostic,
  nul, buts, conseil par etiquette, `conseil_probas`, equipe jugee). Libelles (niveau, equipe devant, nul,
  buts) calcules sur le pourcentage AFFICHE.
- **Conseil** : par les seules probabilites (favori net >= 60 % -> victoire ; leger favori >= 45 % ->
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

## Branche `donnees-reelles` (experimentale, ouverte le 2026-11-07) — NE PAS fusionner sans accord

**Regle de l'utilisateur** : l'appli de `main` (v1 / v2 / v3, agent IA v10c) lui plait telle quelle. Le chantier
« donnees reelles » est lourd et ne doit pas en perdre l'essence : il vit sur cette branche, `main` reste
intacte (GitHub Pages ne publie que `main`). Tout changement est permis ici, a une condition : **pouvoir comparer
chaque nouvelle version aux v1, v2 et v3** (memes matchs, memes mesures : Brier / log-loss, ecart au marche,
predictions figees). Donc : v1 / v2 / v3 restent intactes dans `model.js`, chaque nouveauté = une nouvelle
`version_modele` a cote, affichee dans `comparaison.html` ou un outil equivalent.

**Fait** :
- `tools/build_fd_mapping.py` -> `fd-mapping.json` : correspondance team_id -> nom football-data.co.uk pour les
  192 equipes, prouvee par une empreinte chiffree (J / buts pour / contre, domicile et exterieur) et par les
  affiches du calendrier, PAS par les noms (la ressemblance de noms se trompait ~1 fois sur 5 : Paris SG ->
  Paris FC, Ath Madrid -> Real Madrid...). Statut `valide_main` jamais ecrase, et controle lui aussi. Relancer en
  debut de saison (promus) : `python3 tools/build_fd_mapping.py <code saison, ex. 2728>`.

- `tools/import_football_data.py` -> `donnees/football-data/<saison>/<division>.csv` (CSV bruts, dossier
  ignore par git) + `inventaire.json` (matchs, dates, remplissage des colonnes, sha256). Import du 2026-11-07 :
  **15 saisons (2012/13 -> 2026/27) x 10 championnats = 150 fichiers, 52 017 matchs, 18 Mo**. Saisons
  terminees telechargees une fois ; la saison en cours a chaque lancement. Remplissage : tirs cadres ~100 %
  partout ; cloture Pinnacle 1X2 ~100 % jusqu'en 2024/25, ~33-55 % en 2025/26 (arret en cours de saison),
  absente en 2026/27 ; cloture Pinnacle +/- 2,5 a partir de 2019/20 seulement ; cloture Betfair Exchange a
  partir de 2024/25 ; xG en 2026/27 seulement ; Super Lig 2022/23 a 92 % (saison interrompue en fevrier 2023).

- `tools/retro_test.js` (Node, reutilise model.js tel quel ; rapport dans `donnees/rapports/`) : 46 817 matchs
  2012/13 -> 2025/26, chaque match predit avec les stats de la saison AVANT sa date ; K choisi sur 2012-2019,
  mesure sur 2019-2026. **Resultats du 2026-11-07 (plus / moins de 2,5)** :
  - **v2-tirs = v2** (Brier 0,2477 vs 0,2476, z 0,5) : l'hypothese « les tirs cadres sont plus fiables que les
    buts » ne se verifie pas sur ce marche. v1-tirs en 1X2 : -0,0009 (z -1,5), faible, meme sens sur toutes les
    periodes. => ne PAS passer la v2-tirs en prod.
  - **Le modele des buts est trop sur de lui** : annonce 33 % -> 40 % observes, 72 % -> 65,5 %. Un lissage plus
    fort aide (K 50 : -0,0011, z -4,3) ; reduire le lissage (hypothese « double lissage ») degrade.
  - **A peine mieux qu'une reference naive** (taux de +2,5 du championnat a date : 0,2480 vs 0,2476), et moins
    bon qu'elle en debut de saison. Marche de cloture : 0,2392, ecart moyen au marche ~6 pts.
  - **Regle de conseil de l'appli** (+2,5 si >= 60 %, -2,5 si <= 40 %) a la cote de cloture : « plus » 61 %
    gagnes pour 65 % annonces, rendement -3,3 % ; « moins » 56 % pour 65 % annonces, rendement -6,2 %.
    Resultats identiques sur les 5 dernieres saisons seules.

- `tools/retro_test_1x2.js` : v1 / v2 / v3 en 1/N/2 (model.js tel quel), 40 219 matchs 2014/15 -> 2025/26, avec un
  **Elo maison** (API ClubElo en panne le 2026-11-07) : K 20, terrain 65, matchs de championnat seulement,
  parametres fixes a priori. Controle contre elo-clubs.json : correlation 0,91-0,99 mais ~1,3x plus etale
  (`ELO_ECHELLE=0.75` le ramene a l'echelle ClubElo). **Resultats (approximation de la prod)** :
  - **v1 nettement la moins bonne** dans tous les cas (vs v2 : +0,009 a +0,011 de Brier, z 10-15 ; tres
    mauvaise en debut de saison). Robuste.
  - **v3 vs v2 depend de l'echelle de l'Elo** : Elo brut (trop etale) -> v3 legerement meilleure (-0,0008,
    z -2,0) car la moyenne avec v1 tempere une v2 trop sure d'elle ; Elo a l'echelle ClubElo -> **v2 seule
    meilleure** (v3 +0,0015, z 4,1 ; 5 dernieres saisons +0,0006, z 1,0 ; debut de saison +0,0047, z 4,4).
    Coherent avec les soirees reelles (Brier v2 0,543 < v3 0,551 < v1 0,569). A confirmer avec ClubElo.
  - Regle « favori net >= 60 % » : bien calibree (v3 annonce 68,5 %, gagne 71 %), rendement ~ -1 % a la cote de
    cloture pour v1 / v2 / v3 (≈ la marge, pas d'avantage). Marche : 0,5812 contre 0,5953 (v2) au mieux.

- `tools/retro_test_forme.js` (2026-11-28, cas Groningen – Willem II) : favori net (>= 60 %) selon SA forme
  (pts sur 5 derniers, championnat). Sur ~38 000 matchs, meme sens pour v1 / v2 / v3 et les deux echelles d'Elo :
  favori a <= 5 pts gagne ~3 a 5 pts de moins que la calibration moyenne du modele (~7 % des paris favori net) ;
  le marche le surestime aussi un peu (-1 a -3 pts). Cas « les deux <= 3 pts » : -5 a -12 pts mais 64-147 paris,
  z -0,8 a -2,3, sous-groupe parmi plusieurs testes -> indice, pas preuve. Aucun rendement positif dans aucune
  tranche. Regle de conseil testee (mise 1, cloture) : « favori net a <= 5 pts -> pas de pari » retire ~7 % des
  paris et reduit la perte totale pour v1 / v2 / v3 et les deux echelles (v3 echelle 0,75 : -73 -> -43 unites sur
  7 981 paris, rendement -0,9 % -> -0,6 %), dans les deux fenetres 2014-2020 / 2021-2025 ; « remboursé si nul »
  moins net (ces favoris font 22 % de nuls contre 17,5 %). Effet ~1,5-2 sigma, seuil choisi apres coup, Elo
  maison -> indice. Rien change en prod (decision utilisateur en attente).

- `tools/retro_test_att_def.js` (2026-12-02, question « l'attaque prend-elle le pas sur la defense ? ») : regression
  de Poisson sur 34 685 matchs 2015-2025 -> dans les buts marques, poids attaque 0,87 / defense adverse 0,68 ; a force
  egale, equipe « offensive » +0,09 pt/m vs « defensive » (+-0,08, limite). Variante v1 : λ = moy x att^α x defAdv^β
  (α = β = 1 = v1 exacte, verifie), reglage 2014-2018, mesure 2019-2025 (23 317 matchs) :
  - **v1** : β 0,8 -> Brier -0,0007 (z -4,3), et -0,0004 (z -3,5) de mieux qu'un simple lissage α = β : l'effet
    attaque > defense est reel, mais minuscule (v1 -> v2 = ~-0,007) ;
  - **v3, Elo brut** : gain -0,0008 mais identique au simple lissage (Δ vs (b) z -0,4) ; **v3, echelle ClubElo
    (0,75, plus proche de la prod)** : -0,0001 (z -2,5), et v2 seule reste meilleure (0,5987 vs 0,5993) ;
  - zone favori net (>= 60 %) : un peu mieux calibree (70,4 % gagnes pour 68,3 % annonces vs 69,7 / 68,5), rendement
    -1,5 % vs -2,2 % a la cloture : toujours negatif. => **rien change en prod** ; a retenir si une v4 est batie un jour.

- `tools/retro_test_horaire.js` (2026-12-05, question « le jour et l'heure du match comptent-ils ? ») : 40 219
  matchs (jour, 2014-2026) dont 23 317 avec l'heure (colonne Time = heure anglaise, depuis 2019/20, convertie en
  heure locale). Mesure = ecart observe − annonce (v3 et marche) par creneau. **Aucun effet propre au jour ou a
  l'heure** : le marche est cale sur tous les creneaux (aucun |z| > 2,1), et les ecarts de la v3 sont les memes
  partout. Ce qu'on voit par creneau, ce sont deux **biais generaux de la v3** (Elo maison, echelle 0,75) : elle
  sous-estime les nuls de 1,2 pt (z 5,8 ; marche : +0,1) et les favoris nets gagnent 2,6 pts de plus qu'annonce
  (z 5,2 ; deja vu le 07/11 : 71 % pour 68,5 %). Indices seulement (n petits, une vingtaine de comparaisons) : PL +
  Championship avant 15 h, favoris nets 61 % pour 67 % (184 paris, z -1,5) ; 18-20 h, -0,11 but (z -2,6). Rien change.

- `tools/mesure_fiabilite_style.js` (2026-12-05, debrief « peut-on determiner un jeu d'equipe ? ») : part de vrais
  ecarts entre equipes a ~13 matchs pour les axes du polygone. Moities de saison (football-data, 120 championnats-
  saisons, moities tirees au hasard -> Spearman-Brown) : buts pour 57 %, buts contre 38 %, tirs cadres 65 % ; forme
  (pts sur 5 matchs) ~30 %, et elle predit les 5 matchs suivants moins bien (r 0,37) que les 8 matchs d'avant (0,43)
  ou la saison (0,49). Plancher de Poisson (192 equipes au 04/12, borne haute) : dribbles 76 %, duels 72 %, Physique
  69 %, tacles 49 % ; sur les tirs cadres le vrai bruit est ~1,25x la variance de Poisson (72 % -> 65 %). Possession /
  passes non mesurables (pas de donnees par match). footmercato ne donne ni le nombre de passes ni le nombre de
  centres (PPDA et volume de centres impossibles) ; football-data n'a pas la possession (test d'interaction de styles
  impossible sur l'historique). Rien change en prod.

- `tools/retro_test_nuls.js` (2026-12-06, suite de l'etude horaire : la v3 sous-estime les nuls) : variantes fixees avant
  de regarder, rho / δ regles sur 2014-2018, mesure 2019-2025 (23 317 matchs). **v3-DC** (Dixon-Coles sur les λ de v1 et
  v2 puis moyenne) : Brier -0,0003 (z -3,4) a l'echelle ClubElo (rho -0,04), -0,0005 (z -4,0) Elo brut (rho -0,06) ;
  sous-estimation des nuls ramenee de +1,5 a +0,6 pt (0,75) / +2,0 a +0,7 (brut) ; mieux sur 6 saisons sur 7. Favori net
  : un peu moins de paris (4 822 vs 4 980), 70,4 % gagnes pour 68,5 % annonces, rendement -1,7 % vs -2,2 % (0,75) ;
  identique Elo brut (-1,7 %) : toujours negatif. 7 % des matchs changent de cote du seuil « nul > 28 % » (rembourse
  -> double chance). v3-N (inflation simple des nuls, δ 0,02 / 0,05) : meme ordre de gain. Exploratoire (ajoute apres
  coup) : v2-DC meilleure que tout a l'echelle 0,75 (0,5983), moins bonne que la v3 Elo brut -> la question v3 / v2
  reste liee a l'echelle de l'Elo (Elo historique ClubElo). Gain reel mais minuscule (v1 -> v2 ~ -0,009) ; rien change.

**Constats sur les sources (2026-11-07)** :
- football-data 2026/27 : 10 championnats, tirs cadres, **xG** (nouveau, source non indiquee : a identifier),
  cotes bwin, **cloture Betfair Exchange** ; **plus de Pinnacle** (present jusqu'en 2025/26 -> mesure contre
  Pinnacle sur l'historique, contre Betfair sur la saison en cours). Retard de 1 a 5 jours.
- Pages de match footmercato (`/live/<id>`, `/live/<id>/formation`, `/live/<id>/stats`, HTML sans JS) :
  buteurs + passeurs + minute, compos, remplacements (-> minutes), absences avec cause, stats de saison par
  joueur LIMITEES au championnat (corrige B1 : PSG Ferran Torres 4 buts en L1 contre 7 en base). Tirs d'equipe
  ambigus au parsing : les prendre chez football-data.
- **team_id instables** : `generate_slug(nom affiche)` cote backend -> un renommage footmercato change l'id
  (`go-ahead-nl` -> `gae-nl`, `zwolle-nl` -> `pec-nl` en cours de saison, 4 matchs d'aout). Cible : id tire de
  l'URL du club ; en attendant, table ancien id -> nouveau pour l'historique.
- **Classement footmercato parfois en retard** : Derby - Bolton 3-1 du 06/11 absent du classement le 07/11 a
  10h (forme deja a jour, totaux non). Changer l'heure du scrape n'y peut rien -> controle « chaque equipe de la
  veille a un match de plus », sinon relance / signalement.

**Bilan de la journee du 2026-11-07 (ce que l'historique a appris)** :
- Aucune amelioration exploitable pour parier : v2-tirs = v2, aucun modele ne bat la cote de cloture.
- Mais trois constats sur l'appli EN PROD (rien n'a ete change en prod) :
  1. le modele des buts est trop sur de lui ; le conseil « moins de 2,5 » gagne 56 % pour 65 % annonces
     (-6,2 % a la cloture) -> **decision utilisateur en attente** (le retirer, ou une version mieux calibree) ;
  2. la v1 est nettement la moins bonne en 1/N/2 ;
  3. la v3 ne fait probablement pas mieux que la v2 seule (a confirmer avec l'Elo ClubElo historique).
- L'historique sert de **laboratoire** (une idee testee en quelques secondes sur ~45 000 matchs), pas de
  fonctionnalite : rien n'est ajoute au site.

**Reprendre la branche** (depuis la racine du repo) :
```
git switch donnees-reelles
python3 tools/import_football_data.py      # (re)telecharge football-data -> donnees/ (ignore par git)
python3 tools/build_fd_mapping.py          # correspondance team_id -> football-data (promus en debut de saison)
node tools/retro_test.js                   # plus / moins de 2,5 : v2, v2-tirs, lissages
node tools/retro_test_1x2.js               # 1/N/2 : v1, v2, v3 (Elo maison) ; ELO_ECHELLE=0.75 = echelle ClubElo
```
Rapports : `donnees/rapports/*.md` (locaux). `donnees/` doit etre reconstruit sur une autre machine (import).

**Prochaines etapes (dans l'ordre, a valider par l'utilisateur)** :
1. Refaire `retro_test_1x2.js` avec l'Elo historique ClubElo quand l'API repondra (api.clubelo.com : en panne
   le 2026-11-07, toujours sans reponse le 2026-12-05 alors que le site clubelo.com repond ; ne pas contourner une
   protection anti-robots) : trancher v3 contre v2.
2. Version « buts calibres » (lissage plus fort, ex. K 50, eventuellement melangee au taux du championnat) :
   nouvelle `version_modele` testee ici, comparee a v2 sur le +/- 2,5 et sur la regle de conseil.
3. Plus tard, seulement si les probabilites buteur sont voulues : pages de match footmercato (joueurs, compos,
   absences), stats joueurs en championnat (corrige B1), P(buteur | titulaire).

## Avertissement « Favori en méforme » (2026-11-28)

`Modele.alerteMeforme(p, formeDom, formeExt)` : favori net (>= 60 % affiché) avec <= 5 pts sur ses 5 derniers
matchs de championnat (`forme_recente_championnat`, ajoutee au select du contexte modele). Affiche une note
dans le bloc « Probabilités du modèle » (confrontation) et un badge sur Meilleurs Paris. **Affichage
seul** : conseil, `lignesVerdict` et payload n8n inchanges. Origine : Groningen – Willem II (73 %, 2 pts sur
15, contexte FAVORABLE car la regle de forme de `lecture-contexte.js` ne compare que les deux equipes).
Retro-test (`tools/retro_test_forme.js`, branche `donnees-reelles`) : ces favoris gagnent ~3-5 pts de moins
qu'annonce ; « pas de pari » sur eux reduit la perte (-0,9 % -> -0,6 % en v3) mais ~1,5-2 sigma, seuil choisi
apres coup, Elo maison -> passer au vrai « pas de pari » seulement si les soirees et l'Elo ClubElo confirment.

## Etat actuel (2026-12-05)

- **En production** : modele **v3-DC** (v3 + correction des nuls, depuis le 06/12 ; page d'un match, Meilleurs Paris ;
  conseil « moins de 2,5 » retire le 06/12) + avertissement « Favori en
  méforme » ; agent IA **v10c** (gpt-4.1-mini) ; Style de jeu (polygone + commentaires) sur Équipe, Calendrier,
  Confrontation ; Elo ClubElo du 04/12 ; scrape quotidien a **00h30** (a 00h00, footmercato affichait encore les
  matchs de la veille).
- **Suivi des modeles** : `comparaison.html` (v1 / v2 / v3 / v2-tirs, marche 1X2 et buts, scores, Mon prono) ;
  predictions figees dans `predictions-figees.json` (**seulement 04/11 et 07/11** : a completer AVANT chaque
  soiree suivie). Bilans des soirees : `suivi-pronos/` (local, dernier : 07/11). Les predictions figees du 03/11
  au 07/11 des 5 equipes a Elo impossible (Deportivo, Lorient, Atalanta, Gil Vicente, Benfica) sont biaisees.
- **Prochaines etapes** : `TODO.md` (local) — scraper Elo backend, rattraper le gel des predictions,
  decisions en attente (conseil « moins de 2,5 », v3 contre v2, « Favori en méforme »), journalisation.
- **Reprendre une session** : lire `TODO.md`, tester localement (`python3 -m http.server 8000` a la racine,
  `?n8n=test` pour l'agent de test), `node model.tests.js` et `node lecture-contexte.js` apres toute modif.

## Style de jeu (`style-jeu.js`, 2026-11-07 -> 2026-12-06)

Descriptif seulement : **jamais utilise par le modele ni par l'IA**. Une seule source, `style-jeu.js` (objet
`StyleJeu`), chargee par `equipe.html` (carte de l'equipe seule) et `confrontation.html` (carte des deux equipes, `StyleJeu.chargerCarteMatch` : requete des deux championnats + `elo-clubs.json`, chargee
apres la comparaison sans la bloquer, sous Profil & Classement / Joueurs cles).
**Carte en trois blocs (06/12)** : polygone ; tableau « note · valeur » par axe avec la fiabilite (`tableauPoly` ; page du
match : domicile a gauche, axe au milieu, exterieur a droite) ; prose par equipe (voir 3). Detail par axe des
commentaires replie (« Detail par axe »).

**1. Polygone facon PES** (`StyleJeu.polygone(id, ligue, moyennes_championnats)`, `polygoneSVG`). 6 axes ou
**plus grand = mieux** : Attaque (buts + tirs cadres /match), Defense (buts encaisses /match), Technique
(possession + precision des passes), Physique (duels gagnes, voir piege), Dribble (dribbles reussis /match), Forme
(pts sur les 5 derniers matchs). Note = **70 + 12 x z** (z = ecart a la moyenne de SON championnat en
ecarts-types ; axe a deux composantes = moyenne des z), bornee 40-99, **+ niveau de la ligue** pour Attaque /
Defense / Forme : (Elo moyen du championnat − 1672) x 3,6 / 4,1 / 6 pts par 100 Elo (derive du x1,25 buts par 100
Elo du modele et de la dispersion mesuree le 05/12). Technique, Physique, Dribble restent relatifs a la ligue
(style). Dessin de 40 (centre) a 100 ; pointilles = 70 (equipe moyenne). Superpose vert / rouge en comparaison.
Pieges : le rang 0-100 (premiere version) faisait lire « 0 » comme « nul » ; **duels gagnes = un NOMBRE** (pas un %)
: une equipe qui a le ballon en dispute moins (Leverkusen et Bayern derniers de Bundesliga, PSG 6/100) -> Physique
= rang de l'ecart a l'attendu pour la possession (lien avec pts/match +0,02 brut -> +0,15). Ecartes : vitesse et
collectif (pas de donnees), tacles et cartons (plus grand ≠ mieux ; cartons ~9 % de vrais ecarts a 12 matchs).
**Fiabilite par axe** (part des ecarts entre equipes qui n'est pas du hasard, ~13 matchs ; mesure du 05/12,
`tools/mesure_fiabilite_style.js` sur la branche) : Attaque = buts 57 % / tirs cadres 65 %, Defense 38 %, Forme ~30 % ;
**Technique, Physique, Dribble NON mesurees** (pas de donnees par match ; Poisson = maximum seulement). Affichee dans
l'infobulle de chaque point (`FIABILITE`). **Ponderation `70 + 12 x z x √fiabilite` decidee mais REPORTEE** jusqu'a ce
que les 6 fiabilites soient mesurees (ponderer 3 axes sur 6 grossirait les autres) ; √ et non x fiabilite (raison
dans le commentaire de `polygone()`). Mesure attendue par les ecarts entre instantanes hebdomadaires
(`donnees/classements/`, depuis le 04/12 ; attention : valeurs par match arrondies a 0,1 et possession a l'unite,
erreur amplifiee par J dans un ecart d'une semaine -> travailler sur des blocs de plusieurs semaines).

**2. Commentaires** (`StyleJeu.profil`, `resume`) : 6 axes compares a l'**attendu pour le niveau** dans le
championnat (regression sur l'Elo ClubElo ; equipe sans Elo : niveau estime d'apres ses points par match),
car possession, passes, tirs refletent d'abord la force (possession vs pts/match : 0,54). Axes : controle
(possession + passes, correlation 0,84 -> un seul axe), percussion (dribbles), volume de tirs cadres, intensite
defensive (tacles) et duels (attendu = niveau ET possession, `fitN`), qualite des centres (part de centres reussis :
execution, pas style — le NOMBRE de centres n'existe pas chez footmercato ; en dernier, mention dans `NOTE`). Etiquette
« nettement au-dessus / au-dessus / dans la norme / en dessous » (seuils 0,5 et 1 ecart-type) + phrase de resume
des traits marques. Un axe sans donnees dans le championnat (< 8 equipes) est masque.

**3. Prose « commentateur »** (06/12, `StyleJeu.redaction` / `phrase` = texte brut / `proseHTML`) : **le code choisit
chaque formule**, rien n'est genere librement (lecon de l'agent v10). Titre = paire (axe le plus positif, le plus
negatif) parmi |z| >= 1 (`TITRES_PAIRE`, repli `TITRES_POSITIF_SEUL` / `TITRES_NEGATIF_SEUL`, sinon « pas de signature
marquee ») ; trait = rangs dans le championnat + ecart a l'attendu ; « Ce qui manque » = axe au z le plus bas (<= -0,5),
converti en buts / points SEULEMENT pour les tirs cadres (reussite du championnat x 0,63 pt par but : mesure sur
2 159 equipes-saisons football-data ; aucun lien mesure pour les autres axes) ; « Ce qui inquiete » = reussite au-dessus
du championnat de plus de 1,5 erreur-type binomiale (sans seuil : bruit, cf. v10c), sinon tirs cadres crees / but
encaisse dans le quart le plus faible, sinon omis. Mots interdits : pressing, bloc haut / bas, jeu direct. Chaque
phrase contient un chiffre ou un nom propre. Auto-tests : **`node style-jeu.js`**. A venir (mission separee) :
`phrase` dans le payload n8n, inseree APRES l'IA par le noeud « Lignes du verdict » (comme `paragrapheRisque`).

**Donnees** : colonnes `tacles_reussis`, `duels_gagnes`, `precision_centres_en_pourcentage` ajoutees le 01/12
(onglet Stats footmercato, backend `scraper_detail_team.py`). Mesures qui ont ecarte d'autres idees (02/12) : % de
tirs cadres (total des tirs absent de footmercato ; ~11 % de vrais ecarts a 13 matchs sur football-data), % de
victoires domicile / exterieur (0 % de vrais ecarts a ~6 matchs), age, part du meilleur buteur, penalties (hasard).
Tests de non-regression faits a chaque etape : memes resultats sur les 192 equipes pour les axes existants.

## Branche experimentale `donnees-reelles` (2026-11-07)

Chantier « donnees reelles » (historique football-data 2012 -> 2026, correspondance des equipes, retro-tests)
sur la branche `donnees-reelles`, **jamais fusionnee sans accord de l'utilisateur** : l'appli de `main` doit
garder son essence, et toute nouvelle version doit rester comparable a v1 / v2 / v3. Detail, commandes et
resultats : CLAUDE.md de la branche. Constats qui concernent la prod (rien n'a ete change) :
- conseil « moins de 2,5 » trop optimiste (56 % gagnes pour 65 % annonces sur ~4 000 matchs, -6,2 % a la cote
  de cloture) ; « plus de 2,5 » -3,3 % ; decision utilisateur en attente ;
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
  « un match »** : le Calendrier et Meilleurs Paris ouvrent `confrontation.html` (vue match d'index retiree).

## Historique git

L'historique de ce repo a ete force-push/reecrit a un moment (plusieurs versions du frontend ont
coexiste : un ancien widget `@n8n/chat` en chat libre, remplace par la version calendrier actuelle).
Branches `ia-modele` et `v2-modele` fusionnees dans `main` puis supprimees (local + GitHub) le 2026-11-07.
Branches actuelles : `main` (publiee) et `donnees-reelles` (experimentale, voir sa section).

## Fichiers locaux de prompts / workflows (non versionnes)

`prompts-n8n/` (ignore par git, `README.md` dedans) ne garde a la racine que la version courante : prompt et
workflow de prod (v10c), workflow de TEST courant, derniere sauvegarde serveur avant deploiement (retour
arriere), et `banc-essai/`. Tout le reste (prompts v1 -> v10b, workflows et briefs passes, anciens scripts du
banc, anciens `PROMPT-*.md` pour Claude Code, TODO d'avant le menage du 07/11) est dans `prompts-n8n/archive/`
— rien n'a ete supprime. **A chaque nouvelle version** : deplacer l'ancienne dans `archive/` et mettre a jour
`BASE` / `PROMPT` dans `banc-essai/build_wf.py` et le `WF` par defaut d'`iter.sh`.
