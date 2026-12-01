# Rétro-test 1/N/2 avec Elo maison — 2026-11-07
40219 matchs (2014/15 -> 2025/26, 10 championnats, les deux équipes à >= 3 matchs). v1, v2, v3 = model.js tel quel ;
**v2 et v3 utilisent un Elo MAISON** (K 20, terrain 65, échelle x0.75, matchs de championnat seulement) à la place de ClubElo : approximation de la prod.

## Contrôle : Elo maison (fin des données 2026/27) contre ClubElo de la prod (elo-clubs.json)
| championnat | équipes | corrélation | écart-type maison | écart-type ClubElo |
|---|---|---|---|---|
| E0 | 20 | 0.99 | 121 | 97 |
| E1 | 24 | 0.94 | 93 | 61 |
| F1 | 17 | 0.98 | 119 | 99 |
| F2 | 15 | 0.98 | 66 | 42 |
| SP1 | 19 | 0.98 | 128 | 102 |
| I1 | 19 | 0.98 | 137 | 93 |
| D1 | 18 | 0.98 | 132 | 101 |
| N1 | 15 | 0.98 | 148 | 110 |
| P1 | 13 | 0.99 | 154 | 119 |
| T1 | 16 | 0.91 | 130 | 91 |

## Résultats (Δ < 0 = meilleur ; |z| >= 2 = écart net)

### Toute la période : 2014/15 -> 2025/26 — 40219 matchs
| modèle | Brier | log-loss | Δ Brier vs v2 | z | Δ Brier vs v1 | z |
|---|---|---|---|---|---|---|
| v1 | 0.6059 | 1.0127 | +0.0106 | 14.8 | — | — |
| v2 | 0.5953 | 0.9969 | — | — | -0.0106 | -14.8 |
| v3 | 0.5967 | 0.9995 | +0.0015 | 4.1 | -0.0092 | -25.2 |
| marché clôture (Pinnacle / moyenne / Betfair, 40176) | 0.5812 | 0.9761 | | | | |

Écart max moyen au marché (pts) : v1 9.4 · v2 7.0 · v3 7.4 — même favori que le marché : v1 80.5 % · v2 87.3 % · v3 86.4 %

### Fenêtre récente : 2021/22 -> 2025/26 (5 saisons) — 16732 matchs
| modèle | Brier | log-loss | Δ Brier vs v2 | z | Δ Brier vs v1 | z |
|---|---|---|---|---|---|---|
| v1 | 0.6049 | 1.0111 | +0.0090 | 8.0 | — | — |
| v2 | 0.5959 | 0.9979 | — | — | -0.0090 | -8.0 |
| v3 | 0.5964 | 0.9991 | +0.0006 | 1.0 | -0.0084 | -14.8 |
| marché clôture (Pinnacle / moyenne / Betfair, 16703) | 0.5812 | 0.9758 | | | | |

Écart max moyen au marché (pts) : v1 9.0 · v2 6.9 · v3 7.1 — même favori que le marché : v1 81.6 % · v2 87.2 % · v3 86.9 %

### Début de saison (une équipe à < 10 matchs) — 8229 matchs
| modèle | Brier | log-loss | Δ Brier vs v2 | z | Δ Brier vs v1 | z |
|---|---|---|---|---|---|---|
| v1 | 0.6225 | 1.0364 | +0.0240 | 11.1 | — | — |
| v2 | 0.5985 | 1.0017 | — | — | -0.0240 | -11.1 |
| v3 | 0.6032 | 1.0091 | +0.0047 | 4.4 | -0.0193 | -17.5 |
| marché clôture (Pinnacle, 8228) | 0.5850 | 0.9817 | | | | |

Écart max moyen au marché (pts) : v1 11.7 · v2 7.2 · v3 8.2 — même favori que le marché : v1 75.3 % · v2 86.8 % · v3 85.7 %

### Fin de saison (les deux à >= 20 matchs) — 20213 matchs
| modèle | Brier | log-loss | Δ Brier vs v2 | z | Δ Brier vs v1 | z |
|---|---|---|---|---|---|---|
| v1 | 0.5974 | 1.0007 | +0.0051 | 6.3 | — | — |
| v2 | 0.5923 | 0.9930 | — | — | -0.0051 | -6.3 |
| v3 | 0.5925 | 0.9935 | +0.0002 | 0.4 | -0.0049 | -12.2 |
| marché clôture (Pinnacle / moyenne / Betfair, 20171) | 0.5781 | 0.9721 | | | | |

Écart max moyen au marché (pts) : v1 8.4 · v2 7.0 · v3 7.1 — même favori que le marché : v1 82.7 % · v2 87.4 % · v3 86.8 %

Par championnat, Δ Brier v3 vs v2 et v3 vs v1 :
- E0 (4197) : vs v2 +0.0018 (z 1.6) · vs v1 -0.0100 (z -8.6)
- E1 (6188) : vs v2 -0.0005 (z -0.6) · vs v1 -0.0056 (z -6.7)
- F1 (3884) : vs v2 +0.0015 (z 1.3) · vs v1 -0.0088 (z -7.6)
- F2 (3953) : vs v2 +0.0005 (z 0.4) · vs v1 -0.0074 (z -6.6)
- SP1 (4193) : vs v2 +0.0041 (z 3.8) · vs v1 -0.0118 (z -10.5)
- I1 (4194) : vs v2 +0.0001 (z 0.1) · vs v1 -0.0075 (z -6.8)
- D1 (3348) : vs v2 -0.0002 (z -0.2) · vs v1 -0.0090 (z -6.5)
- N1 (3265) : vs v2 +0.0023 (z 1.7) · vs v1 -0.0112 (z -8.2)
- P1 (3342) : vs v2 +0.0033 (z 2.6) · vs v1 -0.0117 (z -9.1)
- T1 (3655) : vs v2 +0.0031 (z 2.5) · vs v1 -0.0118 (z -9.2)

Règle « favori net » de l'appli (victoire du favori si P affichée >= 60 %), mise 1 à la cote de clôture :
| modèle | paris | gagnés | P moyenne annoncée | rendement |
|---|---|---|---|---|
| v1 | 8153 | 68.8 % | 68.4 % | -1.2 % |
| v2 | 9674 | 69.7 % | 69.1 % | -1.0 % |
| v3 | 8304 | 71.0 % | 68.5 % | -1.1 % |
