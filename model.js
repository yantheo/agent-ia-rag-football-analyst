/*
 * model.js — moteur de prédiction des matchs (P victoire domicile / nul / extérieur).
 *
 * Un seul fichier partagé, chargé par <script src="model.js"> : avant, le modèle
 * vivait dans meilleurs-paris.html et chaque copie d'une constante finissait par
 * diverger. Expose un unique objet global `Modele` (pas de variables globales nues).
 *
 * Versions (chaque version est figée : changer une formule ou une constante =
 * nouvelle version_modele, sinon les logs/comparaisons deviennent inexploitables) :
 *   - Modele.v1 : "v1-poisson-k6" — modèle historique, référence (ne pas le modifier).
 *   - Modele.v2 : "v2-elo-k13" — Elo des clubs + Poisson, référence (prod du 2026-11-03 au 2026-11-05).
 *   - Modele.v3 : "moy-v1v2-w50" — moyenne 50/50 de v1 et v2, EN PRODUCTION (Meilleurs Paris)
 *     depuis le 2026-11-05. Repli explicite sur la v2 quand la v1 n'est pas calculable.
 */
(function (global) {
  'use strict';

  function poissonPmf(lambda, k) {
    let logP = -lambda + k * Math.log(lambda);
    for (let i = 2; i <= k; i++) logP -= Math.log(i);
    return Math.exp(logP);
  }

  // P(1) / P(N) / P(2) d'un double Poisson indépendant, tronqué à maxGoals buts
  // par équipe, renormalisé (la troncature retire une masse négligeable).
  function poissonOutcomes(lambdaHome, lambdaAway, maxGoals) {
    let pHome = 0, pDraw = 0, pAway = 0;
    for (let i = 0; i <= maxGoals; i++) {
      const pi = poissonPmf(lambdaHome, i);
      for (let j = 0; j <= maxGoals; j++) {
        const p = pi * poissonPmf(lambdaAway, j);
        if (i > j) pHome += p;
        else if (i === j) pDraw += p;
        else pAway += p;
      }
    }
    const total = pHome + pDraw + pAway;
    return { pHome: pHome / total, pDraw: pDraw / total, pAway: pAway / total };
  }

  // ===========================================================================
  // v1 — "v1-poisson-k6" (modèle historique, identique à la production)
  // ===========================================================================
  // 1. attackIndex = buts marqués/match rapportés à la moyenne de SON championnat,
  //    defenseIndex = buts encaissés/match, idem, avec shrinkage bayésien K=6 ;
  // 2. buts attendus = moyenne × attaque × défense adverse × 1,08 (dom) / 0,94 (ext) ;
  // 3. correction inter-ligues par Elo moyen de championnat (ajoutée le 2026-11-03).
  // Défaut connu (motif de la v2) : la correction de ligue s'applique en entier
  // alors que le lissage n'a restitué qu'une partie de la supériorité d'un club
  // sur sa ligue -> pénalise les clubs dominants d'une ligue plus faible
  // (Galatasaray - Stuttgart : favori Stuttgart, alors que l'Elo des clubs dit
  // l'inverse).
  const v1 = (function () {
    const VERSION = 'v1-poisson-k6';
    const SHRINK_K = 6;
    const HOME_ADV = 1.08;
    const AWAY_ADV = 0.94;
    const MAX_GOALS = 8;
    // Elo moyen par championnat (ClubElo, classement du 2026-11-02).
    const LEAGUE_ELO = {
      'Premier League': 1838, 'Liga': 1766, 'Bundesliga': 1752, 'Serie A': 1740,
      "Ligue 1 McDonald's": 1713, 'Championship': 1611, 'Süper Lig': 1606,
      'Liga Portugal Betclic': 1595, 'Eredivisie': 1559, 'Ligue 2': 1540,
    };
    // 100 pts d'écart Elo = x1,25 sur les buts (calibré sur 1/(1+10^(-écart/400))).
    const ELO_GOAL_K = 0.00225;

    function computeLeagueAverages(teams) {
      const byLeague = {};
      teams.forEach(t => {
        if (!t.championnat || !t.matchs_joues) return;
        if (!byLeague[t.championnat]) byLeague[t.championnat] = { buts: 0, matchs: 0 };
        byLeague[t.championnat].buts += t.buts_pour || 0;
        byLeague[t.championnat].matchs += t.matchs_joues || 0;
      });
      const avgByLeague = {};
      Object.keys(byLeague).forEach(lg => {
        avgByLeague[lg] = byLeague[lg].matchs ? byLeague[lg].buts / byLeague[lg].matchs : 1.3;
      });
      return avgByLeague;
    }

    function buildTeamIndices(teams, leagueAvg) {
      const map = {};
      teams.forEach(t => {
        const avg = leagueAvg[t.championnat] || 1.3;
        const n = t.matchs_joues || 0;
        const attackRate = ((t.buts_pour || 0) + SHRINK_K * avg) / (n + SHRINK_K);
        const defenseRate = ((t.buts_contre || 0) + SHRINK_K * avg) / (n + SHRINK_K);
        map[t.team_id] = {
          attackIndex: attackRate / avg,
          defenseIndex: defenseRate / avg,
          leagueAvg: avg,
          league: t.championnat,
        };
      });
      return map;
    }

    function matchProbabilities(home, away) {
      if (!home || !away) return null;
      const avg = (home.leagueAvg + away.leagueAvg) / 2;
      let lambdaHome = avg * home.attackIndex * away.defenseIndex * HOME_ADV;
      let lambdaAway = avg * away.attackIndex * home.defenseIndex * AWAY_ADV;

      const crossLeague = home.league !== away.league;
      const eloH = LEAGUE_ELO[home.league], eloA = LEAGUE_ELO[away.league];
      const leagueAdjusted = crossLeague && eloH != null && eloA != null;
      if (leagueAdjusted) {
        const f = Math.exp(ELO_GOAL_K * (eloH - eloA));
        lambdaHome *= f;
        lambdaAway /= f;
      }
      return Object.assign(poissonOutcomes(lambdaHome, lambdaAway, MAX_GOALS), {
        lambdaHome, lambdaAway, crossLeague, leagueAdjusted, version: VERSION,
      });
    }

    return {
      VERSION, SHRINK_K, HOME_ADV, AWAY_ADV, MAX_GOALS, LEAGUE_ELO, ELO_GOAL_K,
      computeLeagueAverages, buildTeamIndices, matchProbabilities,
    };
  })();

  // ===========================================================================
  // v2 — "v2-elo-k13" : Elo des clubs pour le rapport de force, Poisson pour les buts
  // ===========================================================================
  // Principe : QUI est favori vient uniquement de l'Elo des clubs (ClubElo, échelle
  // commune à tous les championnats, donc plus de correction de ligue) ; COMBIEN de
  // buts vient des indices attaque/défense de la saison. Formules figées (voir
  // CLAUDE.md, section "Modèle v2") — ne pas les "simplifier" :
  //   dE = eloDom + advDomLigue - eloExt          (TOUT l'avantage du terrain ici)
  //   s  = exp(2·k·dE)                             (PAS exp(k·dE) : pente 2x trop faible)
  //   T  = mL · (attDom·defExt + attExt·defDom)    (strictement neutre, sans 1,08/0,94)
  //   λdom = T·s/(1+s), λext = T/(1+s)             (conserve le total : λdom+λext = T)
  //   plancher 0,25 sur chaque λ
  // Vérifié : reproduit la formule Elo 1/(1+10^(-dE/400)) sur l'espérance
  // P(1)+½P(N) (±0,01 jusqu'à dE=200), 25 % de nuls pour deux équipes égales à T=2,8.
  const v2 = (function () {
    const VERSION = 'v2-elo-k13';
    const K_ELO = 0.00225;      // même calibrage que v1 (100 pts = x1,25 sur le rapport de buts)
    const K_LISSAGE = 13;       // lissage bayésien des indices (v1 : 6) — n'agit que sur T
    const ADV_DOM_DEFAUT = 65;  // avantage du terrain en points Elo
    // Par championnat, jamais par équipe (trop bruité sur une demi-saison).
    // Même valeur partout pour l'instant ; à différencier plus tard (plus fort en
    // Süper Lig / Liga Portugal qu'en Eredivisie).
    const ADV_DOM_LIGUE = {};
    const PLANCHER_LAMBDA = 0.25;
    const MAX_GOALS = 10;       // T peut dépasser 4 buts : troncature plus large que v1
    const M_DEFAUT = 1.4;       // buts/équipe/match si aucun des deux championnats n'est connu

    function buildTeamIndices(teams, leagueAvg) {
      const map = {};
      teams.forEach(t => {
        const avg = leagueAvg[t.championnat] || M_DEFAUT;
        const n = t.matchs_joues || 0;
        map[t.team_id] = {
          att: ((t.buts_pour || 0) + K_LISSAGE * avg) / (n + K_LISSAGE) / avg,
          def: ((t.buts_contre || 0) + K_LISSAGE * avg) / (n + K_LISSAGE) / avg,
          league: t.championnat,
          mL: avg,
        };
      });
      return map;
    }

    /**
     * Prépare le contexte d'une passe de calcul.
     * @param teams  lignes classements_foot (team_id, championnat, buts_pour, buts_contre, matchs_joues)
     * @param eloData contenu de elo-clubs.json
     * @param mapping contenu de elo-mapping.json (pour distinguer "absent chez ClubElo" et "jamais apparié")
     */
    function prepare(teams, eloData, mapping) {
      const leagueAvg = v1.computeLeagueAverages(teams);
      return {
        indices: buildTeamIndices(teams, leagueAvg),
        elo: (eloData && eloData.equipes) || {},
        eloLigue: (eloData && eloData.moyennes_championnats) || {},
        mapping: (mapping && mapping.equipes) || {},
      };
    }

    // Elo d'une équipe. Fallback EXPLICITE : Elo moyen de son championnat, et
    // la prédiction est marquée dégradée. Jamais de valeur silencieuse.
    function eloOf(ctx, teamId, league) {
      const e = ctx.elo[teamId];
      if (e) return { elo: e.elo, degrade: false, raison: null };
      const raison = teamId in ctx.mapping ? 'absent chez ClubElo' : 'non apparié (elo-mapping.json)';
      const moy = league != null ? ctx.eloLigue[league] : undefined;
      return { elo: moy != null ? moy : null, degrade: true, raison };
    }

    function matchProbabilities(ctx, homeId, awayId) {
      const iH = ctx.indices[homeId], iA = ctx.indices[awayId];
      const leagueH = iH ? iH.league : null, leagueA = iA ? iA.league : null;
      const eH = eloOf(ctx, homeId, leagueH), eA = eloOf(ctx, awayId, leagueA);
      if (eH.elo == null || eA.elo == null) return null; // ni Elo ni championnat connu

      // Équipe sans stats de saison (hors de nos 10 championnats) : indices neutres.
      const attH = iH ? iH.att : 1, defH = iH ? iH.def : 1;
      const attA = iA ? iA.att : 1, defA = iA ? iA.def : 1;
      // mL = niveau de buts de la compétition. Faute de données propres à la
      // Ligue des Champions, moyenne des deux championnats (valeur journalisée).
      const ms = [iH && iH.mL, iA && iA.mL].filter(v => v != null);
      const mL = ms.length ? ms.reduce((a, b) => a + b, 0) / ms.length : M_DEFAUT;

      const advDomLigue = (leagueH && ADV_DOM_LIGUE[leagueH] != null) ? ADV_DOM_LIGUE[leagueH] : ADV_DOM_DEFAUT;
      const dE = eH.elo + advDomLigue - eA.elo;
      const s = Math.exp(2 * K_ELO * dE);
      const T = mL * (attH * defA + attA * defH);
      const lambdaHome = Math.max((T * s) / (1 + s), PLANCHER_LAMBDA);
      const lambdaAway = Math.max(T / (1 + s), PLANCHER_LAMBDA);

      return Object.assign(poissonOutcomes(lambdaHome, lambdaAway, MAX_GOALS), {
        lambdaHome, lambdaAway, T, dE, s,
        eloHome: eH.elo, eloAway: eA.elo,
        eloDegrade: eH.degrade || eA.degrade,
        eloDegradeDetail: [eH.degrade && `${homeId} : ${eH.raison}`, eA.degrade && `${awayId} : ${eA.raison}`].filter(Boolean),
        advDomLigue, mL_utilise: mL, K_lissage: K_LISSAGE,
        attHome: attH, defHome: defH, attAway: attA, defAway: defA,
        crossLeague: leagueH !== leagueA,
        version: VERSION,
      });
    }

    // Compteur d'équipes sans Elo réel parmi celles demandées, affiché en
    // console : s'il n'est pas à zéro, des prédictions sont dégradées.
    function eloCoverage(ctx, teamIds) {
      const nonApparies = [], absents = [];
      [...new Set(teamIds)].forEach(id => {
        if (ctx.elo[id]) return;
        (id in ctx.mapping ? absents : nonApparies).push(id);
      });
      if (nonApparies.length || absents.length) {
        console.warn(`[Modele v2] ${nonApparies.length} équipe(s) non appariée(s) à ClubElo, ` +
          `${absents.length} absente(s) chez ClubElo -> Elo moyen du championnat (prédiction dégradée)`,
          { nonApparies, absents });
      } else {
        console.info('[Modele v2] toutes les équipes ont un Elo ClubElo.');
      }
      return { nonApparies, absents };
    }

    return {
      VERSION, K_ELO, K_LISSAGE, ADV_DOM_DEFAUT, ADV_DOM_LIGUE, PLANCHER_LAMBDA, MAX_GOALS,
      buildTeamIndices, prepare, eloOf, matchProbabilities, eloCoverage,
    };
  })();

  // ====================================================================
  // Marché : probabilités implicites des cotes 1/N/2, marge retirée par la
  // méthode de la puissance (p_i = (1/cote_i)^k, k tel que Σ p_i = 1). Moins
  // biaisée que la normalisation proportionnelle sur les gros outsiders.
  // Repère de calibration du modèle, PAS un signal de pari.
  // ===========================================================================
  const marche = (function () {
    const METHODE = 'puissance';
    function demarginer(cotes) {
      if (!Array.isArray(cotes) || cotes.length !== 3 || cotes.some(c => !(c > 1))) return null;
      const q = cotes.map(c => 1 / c);
      const somme = q.reduce((a, b) => a + b, 0);
      let lo = 0.1, hi = 10, k = 1;
      for (let it = 0; it < 100; it++) {
        k = (lo + hi) / 2;
        const s = q.reduce((a, x) => a + Math.pow(x, k), 0);
        if (s > 1) lo = k; else hi = k;
      }
      const p = q.map(x => Math.pow(x, k));
      return { pHome: p[0], pDraw: p[1], pAway: p[2], marge: somme - 1, k, methode: METHODE };
    }
    return { METHODE, demarginer };
  })();

  // ===========================================================================
  // Moyenne v1/v2 — "moy-v1v2-w50" : brique de calcul de la v3 (voir Modele.v3).
  // P = w·P(v1) + (1−w)·P(v2) sur chaque issue, w = 0,5 figé AVANT toute mesure
  // (2026-11-04). Idée : v1 (buts de la saison) et v2 (Elo des clubs) se trompent
  // sur des cas différents (v1 : clubs dominants d'une ligue faible ; v2 :
  // dynamique de la saison), la moyenne peut réduire l'erreur. Voir CLAUDE.md.
  // ===========================================================================
  const moyenneV1V2 = (function () {
    const VERSION = 'moy-v1v2-w50';
    const W_V1 = 0.5;
    function combiner(p1, p2) {
      if (!p1 || !p2) return null;
      const m = k => W_V1 * p1[k] + (1 - W_V1) * p2[k];
      return { pHome: m('pHome'), pDraw: m('pDraw'), pAway: m('pAway'), version: VERSION, W_V1 };
    }
    return { VERSION, W_V1, combiner };
  })();

  // ===========================================================================
  // v3 — EN PRODUCTION depuis le 2026-11-05 : moyenne v1/v2 (même VERSION
  // 'moy-v1v2-w50', formule inchangée). Même interface que la v2 (prepare /
  // matchProbabilities / eloCoverage) et mêmes métadonnées (crossLeague,
  // eloDegrade, dE, T...) reprises de la v2.
  // Repli EXPLICITE : si la v1 n'est pas calculable (équipe sans stats de saison,
  // ex. adversaire de Coupe d'Europe hors de nos championnats), on renvoie la v2
  // avec v3Repli = true et version = v2 — jamais une moyenne silencieusement
  // incomplète.
  // ===========================================================================
  const v3 = (function () {
    const VERSION = moyenneV1V2.VERSION;
    function prepare(teams, eloData, mapping) {
      return { v1: v1.buildTeamIndices(teams, v1.computeLeagueAverages(teams)), v2: v2.prepare(teams, eloData, mapping) };
    }
    function matchProbabilities(ctx, homeId, awayId) {
      const p2 = v2.matchProbabilities(ctx.v2, homeId, awayId);
      if (!p2) return null;
      const p1 = v1.matchProbabilities(ctx.v1[homeId], ctx.v1[awayId]);
      const detail = { probV1: p1 ? { pHome: p1.pHome, pDraw: p1.pDraw, pAway: p1.pAway } : null,
                       probV2: { pHome: p2.pHome, pDraw: p2.pDraw, pAway: p2.pAway } };
      if (!p1) return Object.assign({}, p2, detail, { version: v2.VERSION, v3Repli: true });
      const m = moyenneV1V2.combiner(p1, p2);
      return Object.assign({}, p2, detail, { pHome: m.pHome, pDraw: m.pDraw, pAway: m.pAway, version: VERSION, v3Repli: false });
    }
    function eloCoverage(ctx, teamIds) { return v2.eloCoverage(ctx.v2, teamIds); }
    return { VERSION, prepare, matchProbabilities, eloCoverage };
  })();

  // ===========================================================================
  // v2-tirs — "v2-elo-k13-tirs-sd2" : CANDIDAT SUIVI dans comparaison.html, PAS en
  // production (ajout du 2026-11-07). Identique à la v2 (même s, même 1X2 à T près),
  // sauf l'indice d'ATTAQUE : buts marqués remplacés par
  //   tirs cadrés × conversion lissée vers celle du championnat,
  //   conv lissée = (buts + K·c) / (tirs + K),  K = c(1−c) / SD_CONV²  (≈ 550 tirs).
  // Mesure du 2026-11-07 (192 équipes, 10 championnats) : l'écart de conversion entre
  // équipes est presque entièrement du bruit binomial (écart réel ~2 pts, 0 dans 6
  // championnats sur 10) ; le lien avec le niveau est faible (+1,5 pt pour +250 Elo),
  // donc cible = conversion du championnat, sans terme Elo. À ~50 tirs cadrés, le taux
  // observé ne pèse que ~8 %. Défense inchangée (buts encaissés : pas de tirs concédés
  // en base). mL = vraie moyenne de buts du championnat. Tirs = tirs_cadres/match × J
  // (estimation du scraper). Équipe sans tirs_cadres : ses buts réels.
  // ===========================================================================
  const v2tirs = (function () {
    const VERSION = 'v2-elo-k13-tirs-sd2';
    const SD_CONV = 0.02;
    function butsAttendus(teams) {
      const lg = {};
      teams.forEach(t => {
        if (!(t.tirs_cadres > 0) || !t.matchs_joues) return;
        const L = lg[t.championnat] || (lg[t.championnat] = { buts: 0, tirs: 0 });
        L.buts += t.buts_pour || 0;
        L.tirs += t.tirs_cadres * t.matchs_joues;
      });
      return teams.map(t => {
        const L = lg[t.championnat];
        if (!(t.tirs_cadres > 0) || !t.matchs_joues || !L || !L.tirs) return t;
        const c = L.buts / L.tirs, K = c * (1 - c) / (SD_CONV * SD_CONV);
        const n = t.tirs_cadres * t.matchs_joues;
        return Object.assign({}, t, { buts_pour: n * ((t.buts_pour || 0) + K * c) / (n + K) });
      });
    }
    function prepare(teams, eloData, mapping) {
      const ctx = v2.prepare(teams, eloData, mapping);
      ctx.indices = v2.buildTeamIndices(butsAttendus(teams), v1.computeLeagueAverages(teams));
      return ctx;
    }
    function matchProbabilities(ctx, homeId, awayId) {
      const p = v2.matchProbabilities(ctx, homeId, awayId);
      return p ? Object.assign(p, { version: VERSION }) : null;
    }
    return { VERSION, SD_CONV, butsAttendus, prepare, matchProbabilities };
  })();

  // ===========================================================================
  // Bloc "modele" envoyé à l'agent IA (webhook n8n) avec la demande d'analyse,
  // prompt v9 « IA modèle » : les chiffres viennent du modèle, l'IA les commente
  // (CONFIRME / NUANCE / CONTREDIT) sans en inventer. Ne modifie aucune formule :
  // simple mise en forme d'une prédiction (v3 en prod, ou v2 en repli).
  // Buts : λdom / λext de la v2 (la v3 moyenne le 1X2, pas les buts attendus).
  // - P(Over 2,5) : le total de deux Poisson indépendants est un Poisson(λdom + λext).
  // - P(les deux marquent) = (1 − e^−λdom)(1 − e^−λext).
  // Niveau du favori : mêmes seuils que les badges de Meilleurs Paris (60 / 45 %).
  // Risque de nul : repère ~25 % de nuls en Europe -> < 22 % faible, > 28 % élevé.
  // ===========================================================================
  // Seuils en POINTS DE POURCENTAGE ENTIERS, comparés au pourcentage AFFICHÉ (arrondi) :
  // le mot doit découler du nombre que l'abonné voit (2026-11-06 : Hambourg « 22 %, risque
  // faible » et Grenoble – Reims « 22 %, risque normal », valeurs brutes 0,218 / 0,221 ;
  // Venezia affiché « 40 % » mais pas « devant », valeur brute 0,398). Bornes inchangées.
  const pctAffiche = x => Math.round(x * 100);
  // Favori net >= 70 % depuis le 2026-12-15 (décision de l'utilisateur : « un favori net, c'est plutôt 70-75 % »), avant 60 %
  // (fixé le 03/11 pour la lisibilité des badges, pas sur des résultats). Rétro-test (branche donnees-reelles, 12 saisons,
  // 10 championnats, v3-DC reconstituée, mise 1 à la clôture) : seuil 60 % -> 72 % gagnés, cote moy. 1,41, -0,3 % ;
  // 70 % -> 79 %, 1,26, -1,3 % ; 75 % -> 84 %, 1,20, -0,1 % : le seuil règle la fréquence de réussite, pas le rendement.
  // Conséquence : 60-69 % = « léger favori » -> conseil fragile (remboursé si nul / double chance).
  const SEUIL_FAVORI_NET = 70, SEUIL_LEGER_FAVORI = 45;   // favori net >= 70 %, léger >= 45 %
  const SEUIL_NUL_FAIBLE = 22, SEUIL_NUL_ELEVE = 28;      // faible < 22 %, élevé > 28 %
  function niveauFavori(pMax) {
    const v = pctAffiche(pMax);
    return v >= SEUIL_FAVORI_NET ? 'favori net' : v >= SEUIL_LEGER_FAVORI ? 'léger favori' : 'match ouvert';
  }
  function risqueNul(pDraw) {
    const v = pctAffiche(pDraw);
    return v < SEUIL_NUL_FAIBLE ? 'faible' : v > SEUIL_NUL_ELEVE ? 'élevé' : 'normal';
  }
  // Avertissement « favori en méforme » (2026-11-28, cas Groningen – Willem II) : favori net (>= 60 %
  // affiché) qui n'a pris que <= 5 points sur ses 5 derniers matchs de championnat. Rétro-test
  // (tools/retro_test_forme.js, branche donnees-reelles, ~38 000 matchs 2014-2026) : ces favoris gagnent
  // ~3 à 5 pts de moins que la calibration moyenne, rendement à la clôture ~ -5 % contre ~ -1 %. Indice
  // (~1,5-2 sigma, seuil choisi après coup) : AFFICHAGE SEUL, le conseil et le payload n8n sont inchangés.
  // `formeDom` / `formeExt` = forme_recente_championnat (['V','N','D',...]) ; null si moins de 5 matchs.
  const SEUIL_MEFORME = 5;
  // Seuil propre à l'alerte (60 %, celui du rétro-test qui l'a fondée), indépendant du « favori net » passé à 70 % le 15/12.
  const SEUIL_MEFORME_FAVORI = 60;
  function alerteMeforme(p, formeDom, formeExt) {
    if (!p) return null;
    const cote = p.pHome >= p.pAway ? 'home' : 'away', pFav = cote === 'home' ? p.pHome : p.pAway;
    if (pFav < p.pDraw || pctAffiche(pFav) < SEUIL_MEFORME_FAVORI) return null;
    const f = cote === 'home' ? formeDom : formeExt;
    if (!Array.isArray(f) || f.length < 5) return null;
    const pts = f.slice(0, 5).reduce((s, r) => s + (r === 'V' ? 3 : r === 'N' ? 1 : 0), 0);
    return pts <= SEUIL_MEFORME ? { cote, pts } : null;
  }
  // Lignes du verdict rédigées ICI (règles fixes), recopiées telles quelles par
  // l'IA : gpt-4o-mini recopie bien les chiffres mais applique mal les règles
  // en plusieurs étapes (test du 2026-11-05 : risque de nul mal recopié ->
  // mauvais conseil, pari sur les buts oublié). L'IA ne choisit que sa lecture
  // (FAVORABLE / MITIGÉ / DÉFAVORABLE (contexte vu de l'équipe jugée)), d'où un conseil rédigé pour chacune.
  // Fiabilité du pronostic : favori net + confirme = solide ; léger favori ou
  // contexte qui nuance = fragile ; match ouvert ou contexte qui contredit =
  // trop incertain. Buts : pari seulement si Over 2,5 >= 60 % (« moins de 2,5 » retiré le 2026-12-06).
  // Match ouvert avec une équipe à >= 40 % (2026-11-06, Gaziantep – Kasımpaşa :
  // Kasımpaşa 43 %) : l'équipe est nommée « légèrement devant » et traitée comme
  // un favori fragile (double chance), voir le conseil plus bas.
  const SEUIL_DEVANT = 40;      // points de %, comparé au pourcentage affiché
  const SEUIL_OVER = 60, SEUIL_UNDER = 40; // pari sur les buts si Over affiché >= 60 % ou <= 40 %
  const pc = x => `${Math.round(x * 100)} %`;
  // Marché des buts d'une prédiction (λ de la v2 ou de la v2-tirs) + pari selon la
  // règle d'origine de lignesVerdict (Over affiché >= 60 % ou <= 40 %). Pour comparaison.html : garde le pari
  // « moins » pour continuer à le mesurer, alors qu'il n'est plus conseillé depuis le 2026-12-06.
  function marcheButs(p) {
    if (!p || p.lambdaHome == null) return null;
    const mu = p.lambdaHome + p.lambdaAway;
    const pOver = 1 - (poissonPmf(mu, 0) + poissonPmf(mu, 1) + poissonPmf(mu, 2));
    const pari = pctAffiche(pOver) >= SEUIL_OVER ? 'plus' : pctAffiche(pOver) <= SEUIL_UNDER ? 'moins' : null;
    return { pOver, pari };
  }
  function lignesVerdict(p, nomDom, nomExt) {
    const max = Math.max(p.pHome, p.pDraw, p.pAway);
    const niveau = niveauFavori(max);
    const fav = max === p.pHome ? nomDom : max === p.pAway ? nomExt : null;
    const risque = risqueNul(p.pDraw);
    const mu = p.lambdaHome + p.lambdaAway;
    const pOver = 1 - (poissonPmf(mu, 0) + poissonPmf(mu, 1) + poissonPmf(mu, 2));
    const pBtts = (1 - Math.exp(-p.lambdaHome)) * (1 - Math.exp(-p.lambdaAway));
    // Conseil « Moins de 2,5 buts » RETIRÉ le 2026-12-06 (décision de l'utilisateur) : rétro-test du 07/11 (branche
    // donnees-reelles, ~4 000 matchs 2019-2026) -> gagné 56 % pour 65 % annoncés, -6,2 % à la cote de clôture (modèle
    // des buts trop sûr de lui). « Plus de 2,5 » gardé (61 % pour 65 %, -3,3 %). Les probabilités ne changent pas.
    const pariButs = pctAffiche(pOver) >= SEUIL_OVER ? 'Plus de 2,5 buts' : null;
    const ouvert = niveau === 'match ouvert' || !fav;
    // Équipe devant en match ouvert : la plus probable des deux (hors nul), si >= 40 %.
    const pDevant = Math.max(p.pHome, p.pAway);
    const devant = ouvert && pctAffiche(pDevant) >= SEUIL_DEVANT ? (p.pHome >= p.pAway ? nomDom : nomExt) : null;
    const titreNiveau = !ouvert ? `${niveau.charAt(0).toUpperCase()}${niveau.slice(1)} : ${fav}`
      : devant ? `Match ouvert, ${devant} légèrement devant (${pc(pDevant)})` : 'Match ouvert';
    // Conseil (révision du 2026-11-06, « couplage asymétrique ») : il découle des
    // SEULES probabilités ; un contexte DÉFAVORABLE peut le dégrader d'un cran
    // (solide -> fragile, fragile -> pas de pari), FAVORABLE et MITIGÉ ne changent
    // rien. Une étiquette fausse ne peut donc que faire manquer un pari, jamais en
    // créer un. Raison : les entrées du contexte (forme, classement, buts,
    // conversion) sont déjà dans le modèle ou du bruit. À réévaluer sur les
    // conseils journalisés (conseil_probas vs conseil final).
    const raisonNiveau = ouvert ? (devant ? `match ouvert, ${devant} légèrement devant` : 'match ouvert') : `${fav} ${niveau}`;
    const equipe = ouvert ? devant : fav;
    // 0 = pas de pari, 1 = fragile, 2 = solide
    const crans = ['trop incertain', 'fragile', 'solide'];
    const cranProbas = ouvert ? (devant ? 1 : 0) : (niveau === 'favori net' ? 2 : 1);
    const pariResultat = cran => cran === 2 ? `Victoire de ${equipe}`
      : cran === 1 ? (ouvert || risque === 'élevé' ? `Double chance : ${equipe} ou nul` : `Remboursé si nul sur ${equipe}`)
      : 'Pas de pari sur le résultat';
    const conseil = lecture => {
      const cran = lecture === 'DÉFAVORABLE' ? Math.max(0, cranProbas - 1) : cranProbas;
      const raison = cran < cranProbas ? `${raisonNiveau}, contexte défavorable` : raisonNiveau;
      return `Pronostic ${crans[cran]} (${raison}) → ${pariResultat(cran)}${pariButs ? ' + ' + pariButs : ''}`;
    };
    return {
      equipe_devant: devant,
      // Équipe par rapport à laquelle l'IA fait sa lecture (FAVORABLE = le contexte
      // lui est favorable). null = match ouvert sans équipe devant (lecture de
      // l'équilibre). Explicite depuis le test v9b du 2026-11-06 : sans elle,
      // l'IA a lu « CONTREDIT » contre l'équilibre (étiquettes renommées FAVORABLE /
      // MITIGÉ / DÉFAVORABLE pour porter la direction) avec des arguments pour Kasımpaşa.
      equipe_jugee: ouvert ? devant : fav,
      adversaire_jugee: (ouvert ? devant : fav) === nomDom ? nomExt : (ouvert ? devant : fav) === nomExt ? nomDom : null,
      equipe_domicile: nomDom, equipe_exterieur: nomExt,
      pronostic: `${nomDom} ${pc(p.pHome)} · Nul ${pc(p.pDraw)} · ${nomExt} ${pc(p.pAway)} → ${titreNiveau}`,
      nul: `${pc(p.pDraw)}, risque ${risque}`,
      buts: `Plus de 2,5 buts à ${pc(pOver)} · les deux équipes marquent à ${pc(pBtts)}`,
      conseil_probas: conseil('MITIGÉ'),
      conseil: { FAVORABLE: conseil('FAVORABLE'), MITIGÉ: conseil('MITIGÉ'), DÉFAVORABLE: conseil('DÉFAVORABLE') },
    };
  }

  function payloadModele(p, nomDom, nomExt) {
    if (!p) return null;
    const r = x => Math.round(x * 1000) / 1000;
    const mu = p.lambdaHome + p.lambdaAway;
    const pUnder = poissonPmf(mu, 0) + poissonPmf(mu, 1) + poissonPmf(mu, 2);
    const pBtts = (1 - Math.exp(-p.lambdaHome)) * (1 - Math.exp(-p.lambdaAway));
    const max = Math.max(p.pHome, p.pDraw, p.pAway);
    return {
      version: p.version,
      p_domicile: r(p.pHome), p_nul: r(p.pDraw), p_exterieur: r(p.pAway),
      favori: max === p.pHome ? nomDom : max === p.pAway ? nomExt : 'Nul',
      niveau_favori: niveauFavori(max),
      risque_nul: risqueNul(p.pDraw),
      buts_attendus_domicile: r(p.lambdaHome), buts_attendus_exterieur: r(p.lambdaAway),
      buts_attendus_total: r(mu), p_over_2_5: r(1 - pUnder), p_les_deux_marquent: r(pBtts),
      elo_domicile: Math.round(p.eloHome), elo_exterieur: Math.round(p.eloAway),
      elo_approximatif: !!p.eloDegrade,
      championnats_differents: !!p.crossLeague,
      lignes: lignesVerdict(p, nomDom, nomExt),
    };
  }

  // ===========================================================================
  // Correction des nuls de Dixon-Coles (2026-12-06). Le double Poisson
  // indépendant sous-estime les petits scores nuls : tau multiplie 0-0 par
  // (1 − λd·λe·ρ), 1-0 par (1 + λe·ρ), 0-1 par (1 + λd·ρ), 1-1 par (1 − ρ) ; la
  // somme reste 1, seules les issues 1 / N / 2 changent (pas les λ ni les buts).
  // ρ = −0,04 : réglé sur 2014/15 -> 2018/19 (Brier minimal de la v3 corrigée),
  // mesuré sur 2019/20 -> 2025/26, 23 317 matchs (tools/retro_test_nuls.js,
  // branche donnees-reelles, Elo à l'échelle ClubElo) : Brier −0,0003 (z −3,4),
  // nuls annoncés 24,1 % -> 24,9 % pour 25,6 % observés.
  // ===========================================================================
  const dixonColes = (function () {
    const RHO = -0.04;
    function corriger(p, rho = RHO) {
      const lh = p.lambdaHome, la = p.lambdaAway, e = Math.exp(-lh - la);
      const p00 = e, p10 = e * lh, p01 = e * la, p11 = e * lh * la;
      return { pHome: p.pHome + la * rho * p10, pDraw: p.pDraw - lh * la * rho * p00 - rho * p11, pAway: p.pAway + lh * rho * p01 };
    }
    return { RHO, corriger };
  })();

  // ===========================================================================
  // v3-DC — EN PRODUCTION depuis le 2026-12-06 (décision de l'utilisateur) : la
  // v3 (moyenne 50/50 v1 / v2, INCHANGÉE et toujours disponible en Modele.v3)
  // avec la correction de Dixon-Coles appliquée à la v1 et à la v2 AVANT la
  // moyenne. Même interface que la v3. Repli identique à la v3 : v1 incalculable
  // -> v2 telle quelle (v3Repli: true, version de la v2).
  // ===========================================================================
  const v3dc = (function () {
    const VERSION = 'moy-v1v2-w50-dc04';
    function matchProbabilities(ctx, homeId, awayId) {
      const p2 = v2.matchProbabilities(ctx.v2, homeId, awayId);
      if (!p2) return null;
      const p1 = v1.matchProbabilities(ctx.v1[homeId], ctx.v1[awayId]);
      const detail = { probV1: p1 ? { pHome: p1.pHome, pDraw: p1.pDraw, pAway: p1.pAway } : null,
                       probV2: { pHome: p2.pHome, pDraw: p2.pDraw, pAway: p2.pAway } };
      if (!p1) return Object.assign({}, p2, detail, { version: v2.VERSION, v3Repli: true });
      const m = moyenneV1V2.combiner(Object.assign({}, p1, dixonColes.corriger(p1)), Object.assign({}, p2, dixonColes.corriger(p2)));
      const sansCorrection = moyenneV1V2.combiner(p1, p2);
      return Object.assign({}, p2, detail, { pHome: m.pHome, pDraw: m.pDraw, pAway: m.pAway, version: VERSION, v3Repli: false,
        probV3: { pHome: sansCorrection.pHome, pDraw: sansCorrection.pDraw, pAway: sansCorrection.pAway } });
    }
    return { VERSION, prepare: v3.prepare, matchProbabilities, eloCoverage: v3.eloCoverage };
  })();

  global.Modele = {
    moyenneV1V2,
    v3,
    dixonColes,
    v3dc,
    poissonPmf,
    poissonOutcomes,
    payloadModele, niveauFavori, risqueNul, lignesVerdict, marcheButs, alerteMeforme,
    v1,
    v2,
    v2tirs,
    marche,
    // Raccourci demandé : Modele.v1_poisson(home, away) avec les indices de
    // Modele.v1.buildTeamIndices.
    v1_poisson: v1.matchProbabilities,
  };

  // Utilisable aussi sous Node pour les tests hors navigateur.
  if (typeof module !== 'undefined' && module.exports) module.exports = global.Modele;
})(typeof window !== 'undefined' ? window : globalThis);
