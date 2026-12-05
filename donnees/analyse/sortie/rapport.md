# Mesure v1 / v2 / v3 / v2-tirs : 15 ans de football-data (2026-11-08)

Une mesure seulement : rien n'a changé dans l'app, rien n'a été commité.
- Script : `donnees/analyse/mesure.js` (hors git).
- Chiffres complets : `rapport-brut.md`.
- CSV : `tableau_principal_plus25.csv`, `calibration.csv`, `contre_cloture.csv`, `ecarts_cloture.csv`, `conversion_sd.csv`, `conversion_elo.csv`.

**Périmètre.**
- 36 621 matchs, saisons 2014/15 à 2025/26, sur les 10 championnats (il y en a 10, pas 9).
- Un match n'est mesuré que si chaque équipe a déjà joué au moins 3 matchs et que les tirs cadrés sont renseignés.
- **Les mêmes matchs servent pour tous les modèles** : la comparaison est appariée.
- Pour chaque conclusion, le rapport donne trois nombres : n (effectif), Δ (écart moyen de score par match) et z (Δ divisé par son erreur-type).

## 0. Méthode

**0a. Données au point dans le temps.**
- Un match du jour J est prédit avec les seuls matchs de la saison joués avant J. Tous les matchs d'un même jour sont prédits avant la mise à jour des stats.
- Contrôle effectué sur les 36 621 matchs : la date du dernier match inclus est toujours antérieure à la date du match prédit. **0 violation** ; le script s'arrête s'il en trouve une.

Trois exemples tirés au hasard :

| match | date | matchs utilisés (dom / ext) | dernier match inclus | tirs cadrés |
|---|---|---|---|---|
| Brighton – Bolton | 2014-08-23 | 3 / 3 | 2014-08-19 | 9 / 8 |
| Middlesbrough – Stoke | 2025-09-30 | 7 / 7 | 2025-09-27 | 26 / 30 |
| Sampdoria – Sassuolo | 2018-10-22 | 8 / 8 | 2018-10-07 (trêve) | 40 / 49 |

**0b. Comparaison appariée.** Les tableaux donnent l'écart par match, son écart-type et z.

**0c. Hors échantillon.**
- Tout réglage (K, SD de conversion, pente conversion-Elo) est choisi sur 2014-2018 et mesuré sur 2019-2025.
- La pente conversion-Elo est recalculée chaque saison à partir des seules saisons précédentes.

**Fidélité au code de l'app.** v1, v2, v3 et v2-tirs viennent de `model.js` tel quel. Les variantes sont recodées à côté, avec deux contrôles automatiques :
- recodées avec les réglages de l'app, elles retrouvent exactement les indices de `model.js` ;
- la v3 est vérifiée égale à la moyenne des probabilités v1 / v2, sur chaque match.

**Limite principale : l'Elo.**
- L'Elo utilisé est un Elo maison, calculé sur les matchs de championnat seulement (K 20, avantage du terrain 65, ramené à l'échelle ClubElo). L'API ClubElo historique était indisponible.
- La v2 et la v3 mesurées ici sont donc des **approximations** de la prod.

## 0d. Ce que fait réellement le code

| modèle | ce que fait le code |
|---|---|
| **v1** (`v1-poisson-k6`) | λ = moyenne du championnat × attaque × défense adverse, lissage K 6, ×1,08 à domicile et ×0,94 à l'extérieur. La correction de ligue ne joue qu'entre deux championnats. 1/N/2 par Poisson. L'app n'utilise jamais le marché des buts de la v1 ; il est mesuré ici pour information. |
| **v2** (`v2-elo-k13`) | T = mL·(attDom·défExt + attExt·défDom), lissage K 13. Le partage entre les deux équipes vient de s = exp(2k·dE), avec dE l'écart d'Elo plus 65 pour le terrain. λdom = T·s/(1+s), λext = T/(1+s), plancher 0,25. |
| **v3** (`moy-v1v2-w50`) | **Moyenne des PROBABILITÉS 1/N/2** de la v1 et de la v2, issue par issue. Ce n'est pas une moyenne des λ. Les λ affichés par l'app sont ceux de la v2, ce qui explique les écarts de signe variable relevés sur Fribourg – Union (69 % contre 65,1 %) et Beşiktaş (65 % contre 67,8 %). **Conséquence : la v3 n'a pas de modèle de buts à elle.** Son plus / moins de 2,5, son plus / moins de 3,5 et son « les deux marquent » sont exactement ceux de la v2. |
| **v2-tirs** (`v2-elo-k13-tirs-sd2`) | Existe toujours dans `model.js`, comme candidat suivi, pas en prod. Seule l'attaque change : buts remplacés par tirs cadrés × conversion lissée = tirs × (buts + K·c)/(tirs + K), avec K = c(1−c)/SD² et **SD = 0,020 dans tous les championnats**. La cible c est la conversion du championnat, sans terme lié au niveau. Défense, s et Elo sont identiques à la v2. La formule du brief est équivalente. |

## 1. Conversion des tirs cadrés

**La SD résiduelle est plus forte que les 0,020 de `model.js`.**
- Mesurée nette du bruit binomial, sur des saisons complètes : 0,021 (Championship) à 0,037 (Liga, Liga Portugal).
- Toutes saisons confondues : PL 0,029 · Ch 0,021 · L1 0,030 · L2 0,026 · Liga 0,037 · SA 0,025 · BL 0,031 · Ere 0,029 · Por 0,037 · Tur 0,031.
- 1 ou 2 saisons sur 9 à 14 donnent une variance nulle ou négative : l'estimation reste bruitée.
- L'ordre de grandeur du brief (2,7 pts) est donc juste, pas les 2 pts de `model.js`.

**La conversion est nettement liée au niveau.** Régression pondérée par les tirs, sur l'Elo d'avant-saison. Cet Elo ne contient pas les buts de la saison mesurée, donc il n'y a pas de circularité.

| championnat | n (équipes-saisons) | a | b (+100 Elo) | erreur-type de b | z |
|---|---|---|---|---|---|
| Premier League | 280 | 0,303 | +1,96 pt | 0,22 | 9,0 |
| Championship | 336 | 0,307 | +1,65 pt | 0,34 | 4,9 |
| Ligue 1 | 274 | 0,310 | +2,07 pt | 0,31 | 6,7 |
| Ligue 2 | 176 | 0,302 | +1,12 pt | 0,45 | 2,5 |
| Liga | 280 | 0,311 | +1,94 pt | 0,21 | 9,3 |
| Serie A | 280 | 0,297 | +1,40 pt | 0,23 | 6,2 |
| Bundesliga | 252 | 0,318 | +1,83 pt | 0,23 | 7,9 |
| Eredivisie | 162 | 0,313 | +1,51 pt | 0,18 | 8,4 |
| Liga Portugal | 162 | 0,310 | +2,16 pt | 0,17 | 12,6 |
| Süper Lig | 171 | 0,319 | +1,54 pt | 0,28 | 5,6 |

Avec l'Elo de fin de saison, la pente monte à 1,7-3,0 pts. Ce chiffre est biaisé vers le haut, puisque cet Elo contient déjà les buts de la saison.

**Correction franche d'une conclusion du 07/11.** J'avais conclu que le lien conversion-niveau était faible (+1,5 pt pour +250 Elo) et retenu la conversion du championnat comme cible. C'était faux : l'échantillon était une demi-saison, 192 équipes. Sur 15 ans, une équipe à +200 Elo convertit environ 3-4 pts de plus. La cible doit donc être a + b·(Elo − moyenne), comme le brief le proposait.

## 2. Résultats globaux

Δ est l'écart de Brier contre la v2 ; un Δ négatif veut dire meilleur que la v2. Les deux premiers tableaux portent sur les 36 621 matchs (2014-2025).

**Plus / moins de 2,5 buts**

| modèle | Brier | Δ vs v2 | sd | z |
|---|---|---|---|---|
| v1 | 0,2495 | +0,0019 | 0,028 | 12,9 |
| v2 = v3 | 0,2476 | — | | |
| v2-tirs | 0,2476 | +0,0001 | 0,042 | 0,3 |
| v2-tirs, SD mesurée | 0,2473 | −0,0003 | 0,034 | −1,4 |
| **v2-tirs, cible liée à l'Elo** | **0,2466** | **−0,0010** | 0,031 | **−6,4** |
| plafond 3 / 4 / 5 buts | 0,2477 / 0,2476 / 0,2476 | +0,0002 / 0,0000 / 0,0000 | | 1,4 / 0,8 / −0,1 |
| demi-vie 45 / 60 / 90 j | 0,2474 / 0,2473 / 0,2472 | −0,0002 / −0,0003 / −0,0004 | | −0,8 / −1,7 / −3,0 |
| clôture (23 282 matchs, 2019+) | **0,2391** | v2 sur les mêmes matchs : 0,2476 | | |

**1/N/2**

| modèle | Brier | Δ vs v2 | sd | z |
|---|---|---|---|---|
| v1 | 0,6059 | +0,0103 | 0,145 | 13,6 |
| v2 | 0,5956 | — | | |
| v3 | 0,5968 | +0,0012 | 0,072 | 3,3 |
| v2-tirs | 0,5958 | +0,0002 | 0,018 | 2,2 |
| clôture (36 611 matchs) | **0,5812** | | | |

**Hors échantillon strict (2019-2025, 23 282 matchs), plus / moins de 2,5**

| modèle | Δ vs v2 | z |
|---|---|---|
| K 30 (choisi sur 2014-2018) | −0,0011 | −6,3 |
| v2-tirs, cible liée à l'Elo | −0,0009 | −4,8 |
| demi-vie 90 j | −0,0005 | −2,9 |
| v2-tirs (app) | +0,0001 | 0,5 |
| plafond 4 | 0,0000 | 0,5 |

Les deux variantes qui gagnent n'ont pas été combinées.

**Les deux équipes marquent.**
- Même classement que pour le 2,5 : K 30 −0,0009 (z −6,7), v2-tirs avec cible liée à l'Elo −0,0006 (z −3,7), plafond 4 −0,0002 (z −3,1).
- Plus / moins de 3,5 : mêmes tendances, plus faibles.
- football-data ne publie pas de cotes pour ces deux marchés : pas de référence de clôture.

**Taille pratique.** L'écart entre la v2 et la clôture sur le +2,5 est de 0,0085. La meilleure variante n'en rattrape qu'environ 12 %.

**Dispersion 1/N/2**

| modèle | écart-type P(dom) | favori ≥ 60 % | favori < 45 % |
|---|---|---|---|
| v1 | 0,161 | 19,7 % | 38,5 % |
| v2 | 0,162 | 23,6 % | 33,8 % |
| v3 | **0,157** | 20,2 % | 37,7 % |
| marché | 0,182 | 25,5 % | 37,8 % |

**Calibration.** Le tableau complet par tranches de 5 % est dans `rapport-brut.md`, section 2c, et dans `calibration.csv`.
- **+2,5 v2** : trop sûre d'elle dans les deux sens. 28 % annoncés donnent 41 % observés ; 72 % annoncés donnent 67 %. Le marché, lui, est calibré (72 % annoncés, 72,4 % observés).
- **Probabilité du favori v3** : sous-confiante au-dessus de 60 %. 62 % annoncés → 64,3 % observés ; 67 % → 70,9 % ; 72 % → 74,2 %. La v2 est juste sur ces tranches (62 → 62,0 ; 67 → 67,6).

## 3. Découpages

**3a. Écart de conversion.** Tranches en erreurs-types binomiales, max des deux équipes. Plus / moins de 2,5.

| tranche | n | écart moyen de P(+2,5) v2-tirs vs v2 | Δ v2-tirs (app) − v2 | z | Δ cible liée à l'Elo − v2 | z |
|---|---|---|---|---|---|---|
| < 1 ET | 13 910 | 1,7 pt | +0,0003 | 1,5 | −0,0006 | −3,6 |
| 1-1,5 ET | 10 075 | 3,2 pt | −0,0006 | −1,7 | −0,0014 | −4,9 |
| 1,5-2 ET | 7 083 | 4,4 pt | +0,0005 | 0,8 | −0,0008 | −1,8 |
| **> 2 ET** | **5 553** | **6,2 pt** | **+0,0003** | **0,4** | −0,0018 | −2,8 |

**L'hypothèse ne tient pas.** La v2-tirs déplace bien les probabilités là où on l'attendait (6,2 pts dans la tranche > 2 ET), mais ces déplacements n'améliorent rien : Δ +0,0003 ± 0,0009. Même la version avec cible liée à l'Elo ne gagne que 0,0018, soit 5 à 10 fois moins que les 0,010-0,020 prévus.

**3b. Par journée.**

| tranche | n | Δ demi-vie 60 j (+2,5) | z | Δ v3 − v2 (1X2) | z |
|---|---|---|---|---|---|
| J4-8 | 5 324 | −0,0010 | −5,0 | **+0,0050** | 3,6 |
| J9-18 | 10 664 | −0,0006 | −2,4 | +0,0011 | 1,5 |
| J19-28 | 10 614 | −0,0001 | −0,3 | +0,0010 | 1,6 |
| J29+ | 10 019 | +0,0002 | 0,4 | −0,0003 | −0,6 |

- **La v3 perd surtout en début de saison.** C'est là que la v1 est la plus mauvaise.
- **K optimal par tranche** (choisi sur 2014-2018, mesuré sur 2019-2025, contre K 13) : **K 30 dans les quatre tranches.**

| tranche | Δ K 30 − K 13 | sd | z |
|---|---|---|---|
| J4-8 | −0,0020 | 0,031 | −3,8 |
| J9-18 | −0,0010 | 0,030 | −2,8 |
| J19-28 | −0,0009 | 0,026 | −2,8 |
| J29+ | −0,0010 | 0,022 | −3,5 |

- Le gain de la demi-vie en début de saison est surtout un effet de lissage : pondérer réduit le nombre effectif de matchs, donc lisse davantage. Il ne prouve pas que le récent compte plus.

**3c. Par championnat.**
- La v2-tirs n'est significative dans aucun championnat, sauf en Eredivisie, où elle est **pire** : +0,0024 (z 2,9).
- En 1X2, la v1 est la plus mauvaise partout.
- La v3 est moins bonne que la v2 surtout en Liga (+0,0041), Liga Portugal (+0,0032) et Süper Lig (+0,0025).
- L'écart est plus petit ailleurs : 0 à +0,0018. La v3 n'est légèrement meilleure qu'en Championship (−0,0005) et en Bundesliga (−0,0003).

## 4. Le juge : la cote de clôture

**4a. Aucun modèle ne bat la clôture, nulle part.**
- Écart de Brier de la v2 contre la clôture, en 1X2 : de +0,0114 (Championship) à +0,0182 (Serie A), z de 5,8 à 9,8 dans chaque championnat.
- En +2,5 : de +0,0056 à +0,0135, z de 3,5 à 8,0.
- Total : 1X2 +0,0144 (z 22,5) ; +2,5 +0,0085 (z 16,3).

**4b. Quand un modèle s'écarte de la clôture de plus de 5 points, c'est la clôture qui a raison.**

| modèle | marché | matchs | P modèle | P clôture | **observé** | rendement à la clôture |
|---|---|---|---|---|---|---|
| v2 | 1X2 | 19 502 (53 %) | 40,7 % | 31,5 % | **30,4 %** | −7,8 % ± 1,2 |
| v3 | 1X2 | 20 537 (56 %) | 37,4 % | 28,3 % | **27,2 %** | −8,4 % ± 1,2 |
| v2 | +2,5 | 12 216 (52 %) | 55,4 % | 45,4 % | **44,3 %** | −6,9 % ± 1,0 |
| v2-tirs | +2,5 | 12 314 | 54,2 % | 44,0 % | **42,7 %** | −7,3 % ± 1,0 |

- La fréquence observée tombe sur la clôture, jamais sur le modèle.
- Le rendement est négatif dans **chacun** des 10 championnats, sur les deux marchés. Le meilleur cas est Serie A en +2,5 : −2,9 % ± 3,0. Le détail est dans `ecarts_cloture.csv`.
- **Il n'existe pas d'avantage exploitable dans ces modèles contre la cote de clôture.**

## 5. Les prédictions du brief, confrontées à la mesure

| # | prédiction | mesure | verdict |
|---|---|---|---|
| 1 | v2-tirs ≈ v2 sur +2,5, écart < 0,003 | Δ +0,0001, z 0,3 (n 36 621) | **confirmée** |
| 2 | v2-tirs bat v2 de 0,010-0,020 dans la tranche > 2 ET | Δ +0,0003 ± 0,0009 (n 5 553) | **réfutée** : l'hypothèse tombe |
| 3 | Brier 1X2 presque identiques, à 0,002 près | vrai pour toute la famille v2 (variantes ≤ 0,0002) ; faux pour la v1 (+0,0103, sans Elo) et limite pour la v3 (+0,0012) | **confirmée** pour l'architecture (le 1X2 vient de l'Elo) |
| 4 | v3 la moins dispersée, trop peu de matchs au-dessus de 60 % | écart-type le plus faible (0,157) et sous-confiance au-dessus de 60 % ; mais la v1 a moins de favoris ≥ 60 % (19,7 % contre 20,2 %) | **confirmée pour l'essentiel** |
| 5 | aucun modèle ne bat la clôture Pinnacle en 1X2, nulle part | 10 championnats sur 10 perdent, z ≥ 5,8 | **confirmée** (aussi en +2,5) |
| 6 | le plafond à 3 ou 4 bat la v2 plus nettement que la v2-tirs | +2,5 : plafond 3 +0,0002, plafond 4 0,0000 ; léger gain en « les deux marquent » seulement (−0,0002, z −4) | **réfutée** |
| 7 | K optimal décroissant : > 13 en début de saison, < 13 en fin | K 30 dans les quatre tranches ; gain le plus fort en début de saison | **à moitié** : K 13 est trop faible partout, pas seulement au début |

## 6. Ce qu'il faut en retenir

1. **La v2-tirs telle qu'elle est dans l'app n'apporte rien**, même dans les cas extrêmes où elle était censée briller. À retirer de la liste des candidats.
2. **Deux pistes mesurables, toutes deux petites.**
   - K 30 au lieu de 13 : −0,0011, hors échantillon, z −6,3.
   - Cible de conversion liée à l'Elo : −0,0009, z −4,8.
   - Chacune réduit d'environ 12 % l'écart à la clôture sur le marché des buts. Elles touchent toutes les deux le +2,5 et « les deux marquent », presque pas le 1X2.
3. **La v3 fait moins bien que la v2 seule** (1X2 +0,0012, z 3,3), surtout en début de saison (+0,0050). La cause est la v1. Le résultat est à confirmer avec l'Elo ClubElo historique.
4. **Rien ne bat la clôture.** Parier les désaccords avec le marché perd 7 à 8 %. Les modèles servent à lire un match, pas à trouver de la valeur contre la cote de clôture.
