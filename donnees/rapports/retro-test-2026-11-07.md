# Rétro-test football-data — 2026-11-07
46817 matchs prédits (saisons terminées 2012/13 -> 2025/26, 10 championnats, les deux équipes à >= 3 matchs joués).
Fidélité : variante K = 13 recodée identique à model.js (contrôlé). Δ < 0 = meilleur que la référence ; |z| >= 2 = écart net.

## Plus / moins de 2,5 buts
Choix du second lissage sur 2012/13-2018/19 (23535 matchs), Brier par K :
- v2 : K50 0.2473 · K30 0.2473 · K20 0.2477 · K13 0.2486 · K8 0.2500 · K4 0.2525 · K2 0.2551 -> meilleur K = 50
- v2-tirs : K30 0.2475 · K50 0.2476 · K20 0.2477 · K13 0.2483 · K8 0.2493 · K4 0.2511 · K2 0.2531 -> meilleur K = 30

Modèles comparés : naif_ligue = taux de +2,5 du championnat depuis le début de saison (référence sans équipe) ; v2_K13 = v2 de prod (buts attendus) ; v2tirs_K13 = v2-tirs de model.js ; les autres = second lissage choisi ci-dessus.

### Hors échantillon : 2019/20 -> 2025/26 — 23282 matchs (part de +2,5 : 51.6 %)
| modèle | Brier | log-loss | Δ Brier vs v2 (K13) | z |
|---|---|---|---|---|
| naif_ligue | 0.2480 | 0.6892 | +0.0004 | 0.8 |
| v2_K13 | 0.2476 | 0.6887 | — | — |
| v2tirs_K13 | 0.2477 | 0.6888 | +0.0001 | 0.5 |
| v2_K50 | 0.2465 | 0.6861 | -0.0011 | -4.3 |
| v2tirs_K30 | 0.2470 | 0.6872 | -0.0006 | -2.1 |
| marché clôture (Pinnacle / moyenne / Betfair, 23282 matchs) | 0.2392 | 0.6709 | | |

Écart moyen au marché de clôture (points de %) : naif_ligue 6.8 · v2_K13 6.3 · v2tirs_K13 6.3 · v2_K50 5.8 · v2tirs_K30 6.1

### Fenêtre récente : 2021/22 -> 2025/26 (5 saisons) — 16698 matchs (part de +2,5 : 52.0 %)
| modèle | Brier | log-loss | Δ Brier vs v2 (K13) | z |
|---|---|---|---|---|
| naif_ligue | 0.2484 | 0.6899 | +0.0007 | 1.1 |
| v2_K13 | 0.2477 | 0.6887 | — | — |
| v2tirs_K13 | 0.2479 | 0.6890 | +0.0002 | 0.5 |
| v2_K50 | 0.2466 | 0.6863 | -0.0011 | -3.4 |
| v2tirs_K30 | 0.2471 | 0.6874 | -0.0006 | -1.6 |
| marché clôture (Pinnacle / moyenne / Betfair, 16698 matchs) | 0.2388 | 0.6702 | | |

Écart moyen au marché de clôture (points de %) : naif_ligue 6.8 · v2_K13 6.2 · v2tirs_K13 6.3 · v2_K50 5.8 · v2tirs_K30 6.1

### Hors échantillon, début de saison (une équipe à < 10 matchs) — 4799 matchs (part de +2,5 : 51.8 %)
| modèle | Brier | log-loss | Δ Brier vs v2 (K13) | z |
|---|---|---|---|---|
| naif_ligue | 0.2486 | 0.6904 | -0.0024 | -2.1 |
| v2_K13 | 0.2510 | 0.6959 | — | — |
| v2tirs_K13 | 0.2507 | 0.6951 | -0.0003 | -0.6 |
| v2_K50 | 0.2489 | 0.6913 | -0.0021 | -3.3 |
| v2tirs_K30 | 0.2493 | 0.6920 | -0.0017 | -2.6 |
| marché clôture (Pinnacle / moyenne / Betfair, 4799 matchs) | 0.2387 | 0.6701 | | |

Écart moyen au marché de clôture (points de %) : naif_ligue 7.2 · v2_K13 7.2 · v2tirs_K13 7.3 · v2_K50 6.8 · v2tirs_K30 7.0

### Hors échantillon, fin de saison (les deux à >= 20 matchs) — 11614 matchs (part de +2,5 : 51.4 %)
| modèle | Brier | log-loss | Δ Brier vs v2 (K13) | z |
|---|---|---|---|---|
| naif_ligue | 0.2476 | 0.6883 | +0.0008 | 1.0 |
| v2_K13 | 0.2468 | 0.6870 | — | — |
| v2tirs_K13 | 0.2468 | 0.6869 | -0.0000 | -0.1 |
| v2_K50 | 0.2458 | 0.6846 | -0.0011 | -3.0 |
| v2tirs_K30 | 0.2462 | 0.6856 | -0.0006 | -1.4 |
| marché clôture (Pinnacle / moyenne / Betfair, 11614 matchs) | 0.2392 | 0.6710 | | |

Écart moyen au marché de clôture (points de %) : naif_ligue 6.7 · v2_K13 5.9 · v2tirs_K13 6.0 · v2_K50 5.5 · v2tirs_K30 5.7

Par championnat (hors échantillon), Δ Brier de chaque variante vs v2_K13 :
- D1 (1952) : naif_ligue +0.0035 (z 1.9) · v2tirs_K13 +0.0011 (z 1.2) · v2_K50 +0.0004 (z 0.5) · v2tirs_K30 +0.0011 (z 1.0)
- E0 (2447) : naif_ligue -0.0004 (z -0.2) · v2tirs_K13 +0.0005 (z 0.6) · v2_K50 -0.0011 (z -1.4) · v2tirs_K30 -0.0004 (z -0.4)
- E1 (3611) : naif_ligue -0.0013 (z -1.0) · v2tirs_K13 -0.0004 (z -0.7) · v2_K50 -0.0020 (z -3.2) · v2tirs_K30 -0.0015 (z -2.2)
- F1 (2134) : naif_ligue -0.0004 (z -0.2) · v2tirs_K13 +0.0000 (z 0.1) · v2_K50 -0.0013 (z -1.5) · v2tirs_K30 -0.0008 (z -0.8)
- F2 (2200) : naif_ligue -0.0020 (z -1.1) · v2tirs_K13 -0.0011 (z -1.2) · v2_K50 -0.0022 (z -2.6) · v2tirs_K30 -0.0022 (z -2.2)
- I1 (2448) : naif_ligue -0.0006 (z -0.4) · v2tirs_K13 -0.0006 (z -0.7) · v2_K50 -0.0012 (z -1.5) · v2tirs_K30 -0.0012 (z -1.3)
- N1 (1870) : naif_ligue +0.0038 (z 2.0) · v2tirs_K13 +0.0025 (z 2.7) · v2_K50 +0.0003 (z 0.3) · v2tirs_K30 +0.0018 (z 1.7)
- P1 (1947) : naif_ligue +0.0007 (z 0.3) · v2tirs_K13 +0.0004 (z 0.4) · v2_K50 -0.0011 (z -1.0) · v2tirs_K30 -0.0004 (z -0.3)
- SP1 (2444) : naif_ligue +0.0038 (z 2.2) · v2tirs_K13 +0.0003 (z 0.3) · v2_K50 +0.0001 (z 0.1) · v2tirs_K30 +0.0002 (z 0.2)
- T1 (2229) : naif_ligue -0.0013 (z -0.9) · v2tirs_K13 -0.0006 (z -0.7) · v2_K50 -0.0025 (z -3.1) · v2tirs_K30 -0.0020 (z -2.1)

Calibration hors échantillon (v2_K13 et marché), par tranche de P(+2,5) prédite :
| tranche | matchs | v2 prédit | observé | marché prédit (mêmes matchs) |
|---|---|---|---|---|
| 30-35 % | 1149 | 32.8 % | 40.4 % | 40.4 % |
| 35-40 % | 2267 | 37.7 % | 46.2 % | 43.4 % |
| 40-45 % | 3461 | 42.6 % | 45.4 % | 46.0 % |
| 45-50 % | 4133 | 47.5 % | 49.1 % | 49.0 % |
| 50-55 % | 4082 | 52.4 % | 52.1 % | 52.3 % |
| 55-60 % | 3336 | 57.4 % | 55.5 % | 55.9 % |
| 60-65 % | 2325 | 62.3 % | 60.2 % | 59.0 % |
| 65-70 % | 1301 | 67.2 % | 62.0 % | 62.4 % |
| 70-75 % | 571 | 72.1 % | 65.5 % | 66.1 % |

Règle de conseil de l'appli (+2,5 si P affichée >= 60 %, -2,5 si <= 40 %), hors échantillon, mise 1 à la cote de clôture :
| modèle | côté | paris | gagnés | P moyenne annoncée | rendement |
|---|---|---|---|---|---|
| v2_K13 | plus | 4723 | 61.3 % | 65.3 % | -3.3 % |
| v2_K13 | moins | 4178 | 56.1 % | 64.7 % | -6.2 % |
| v2_K50 | plus | 3660 | 61.3 % | 63.5 % | -3.8 % |
| v2_K50 | moins | 2393 | 57.9 % | 62.8 % | -5.1 % |
| v2tirs_K13 | plus | 4375 | 60.7 % | 64.6 % | -3.8 % |
| v2tirs_K13 | moins | 3510 | 57.1 % | 64.1 % | -4.3 % |

## 1/N/2 (v1 contre v1-tirs)

### Hors échantillon : 2019/20 -> 2025/26 — 23282 matchs
| modèle | Brier | log-loss | Δ Brier vs v1 | z |
|---|---|---|---|---|
| v1 | 0.6084 | 1.0164 | — | — |
| v1tirs | 0.6075 | 1.0153 | -0.0009 | -1.5 |
| marché clôture (Pinnacle / moyenne / Betfair) | 0.5835 | 0.9796 | | |

### Fenêtre récente : 2021/22 -> 2025/26 — 16698 matchs
| modèle | Brier | log-loss | Δ Brier vs v1 | z |
|---|---|---|---|---|
| v1 | 0.6054 | 1.0119 | — | — |
| v1tirs | 0.6048 | 1.0112 | -0.0006 | -0.9 |
| marché clôture (Pinnacle / moyenne / Betfair) | 0.5812 | 0.9758 | | |

### Période 2012/13 -> 2018/19 — 23535 matchs
| modèle | Brier | log-loss | Δ Brier vs v1 | z |
|---|---|---|---|---|
| v1 | 0.6070 | 1.0141 | — | — |
| v1tirs | 0.6063 | 1.0133 | -0.0007 | -1.3 |
| marché clôture (Pinnacle) | 0.5817 | 0.9764 | | |
