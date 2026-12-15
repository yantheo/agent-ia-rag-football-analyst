/*
 * Données « live » écrites chaque jour par le backend (2026-12-15) : Elo des clubs (table elo_instantanes, scraper_elo.py)
 * et cotes du marché (table cotes_marche, scraper_cotes.py, football-data fixtures.csv, relevés à 00h30 et 15h).
 * Objet global DonneesLive. `get(table, params)` = la fonction d'accès Supabase REST de la page (clé anon, lecture seule).
 * A chaque modification : changer le ?v= de donnees-live.js dans les pages qui le chargent.
 */
(function (root) {
  'use strict';
  const jourParis = d => new Date(d).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });

  // Elo : dernière ligne d'elo_instantanes (contenu = structure exacte d'elo-clubs.json). Repli sur le fichier versionné si la
  // table est vide, illisible ou incomplète (moins de 150 équipes) : les pages ne cassent jamais à cause du backend.
  async function elo(get) {
    try {
      const r = await get('elo_instantanes', 'select=contenu&order=date_classement.desc&limit=1');
      const c = r && r[0] && r[0].contenu;
      if (c && c.equipes && Object.keys(c.equipes).length >= 150 && c.moyennes_championnats) return c;
      console.warn('elo_instantanes vide ou incomplet : repli sur elo-clubs.json');
    } catch (e) { console.warn('elo_instantanes indisponible : repli sur elo-clubs.json', e); }
    const res = await fetch('elo-clubs.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error('elo-clubs.json : ' + res.status);
    return res.json();
  }

  // Dernier relevé de cotes d'une affiche. jour = 'AAAA-MM-JJ' (heure de Paris) ; null = prochaine affiche à partir d'aujourd'hui
  // (comparaison libre). Clé : jour + team_id domicile + extérieur (pas de match_id, voir scraper_cotes.py).
  async function cotesMatch(get, dom, ext, jour) {
    const j = jour ? `jour=eq.${jour}` : `jour=gte.${jourParis(Date.now())}`;
    const r = await get('cotes_marche', `team_id_domicile=eq.${encodeURIComponent(dom)}&team_id_exterieur=eq.${encodeURIComponent(ext)}`
      + `&${j}&order=jour.asc,releve_le.desc&limit=1&select=*`);
    return (r && r[0]) || null;
  }
  // Tous les matchs d'un jour : { "dom|ext": dernier relevé }.
  async function cotesJour(get, jour) {
    const r = await get('cotes_marche', `jour=eq.${jour}&order=releve_le.desc&select=*`);
    const m = {};
    for (const x of r || []) { const k = x.team_id_domicile + '|' + x.team_id_exterieur; if (!m[k]) m[k] = x; }
    return m;
  }

  // Probabilités du marché = cotes MOYENNES démargées (méthode de la puissance, Modele.marche.demarginer) ; écart au modèle en
  // points de pourcentage AFFICHÉ (comme les libellés du verdict), sur l'issue où il est le plus grand.
  // Seuil d'alerte 10 pts : rétro-test du 15/12 (branche donnees-reelles, 12 saisons, 10 championnats) — favori dont le modèle
  // dépasse le marché de 10 à 15 pts : 41 % gagnés pour 54 % annoncés (marché 42 %) ; favoris nets dans ce cas : 54 % pour 75 %.
  const SEUIL_ECART = 10;
  function marche(row, p, Modele) {
    if (!row || !Modele) return null;
    const d = Modele.marche.demarginer([+row.cote_moy_1, +row.cote_moy_n, +row.cote_moy_2]);
    if (!d) return null;
    const out = { pHome: d.pHome, pDraw: d.pDraw, pAway: d.pAway, row, ecart: null, alerte: false };
    if (p) {
      const pc = x => Math.round(100 * x);
      const e = [['home', pc(p.pHome) - pc(d.pHome)], ['nul', pc(p.pDraw) - pc(d.pDraw)], ['away', pc(p.pAway) - pc(d.pAway)]]
        .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0];
      out.ecart = { issue: e[0], pts: e[1] };
      out.alerte = Math.abs(e[1]) >= SEUIL_ECART;
    }
    return out;
  }
  const cote = x => x == null ? '—' : (+x).toFixed(2).replace('.', ',');
  const releve = row => {
    const d = new Date(row.releve_le);
    return `${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'numeric', timeZone: 'Europe/Paris' })} à `
      + `${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' }).replace(':', 'h')}`;
  };

  // --- Absences (15/12, table absences_matchs, scraper_absences.py : blessures et suspensions relevées sur la fiche
  // footmercato des matchs du jour, calendrier + coupes, à 00h30 et 15h). Les blessures sont l'état de l'équipe : on prend son
  // DERNIER relevé des 7 derniers jours, quel que soit le match (les suspensions, elles, valent pour ce match-là).
  async function absences(get, teamId) {
    const depuis = jourParis(Date.now() - 7 * 86400000), t = encodeURIComponent(teamId);
    const r = await get('absences_matchs', `or=(team_id_domicile.eq.${t},team_id_exterieur.eq.${t})&jour=gte.${depuis}`
      + '&order=jour.desc,releve_le.desc&limit=1&select=*');
    const x = r && r[0];
    if (!x) return null;
    const cote = x.team_id_domicile === teamId ? 'domicile' : 'exterieur';
    return { jour: x.jour, releve_le: x.releve_le, match_id: x.match_id, absents: x[cote] || [] };
  }

  // Variante « avec absences » (v3dc-abs-r50-p30), AFFICHAGE SEUL, NON VALIDÉE : buts attendus de l'équipe × (1 − baisse),
  // baisse = min(30 %, R × Σ joueurs clés absents (part des buts + ½ part des passes)). R = 0,5 = part des buts du joueur que
  // ses remplaçants ne marquent pas : HYPOTHÈSE (aucune donnée historique d'absences pour la mesurer). Même calcul que la
  // v3-DC (v1 et v2, Dixon-Coles, moyenne 50/50) avec ces buts attendus : sans absence, redonne la v3-DC.
  const ABS = { VERSION: 'v3dc-abs-r50-p30', R: 0.5, PLAFOND: 0.30, POIDS_PASSE: 0.5 };
  function baisse(abs) {
    if (!abs) return 0;
    const s = (abs.absents || []).filter(a => a.cle).reduce((t, a) => t + (a.cle.part_buts || 0) + ABS.POIDS_PASSE * (a.cle.part_passes || 0), 0);
    return Math.min(ABS.PLAFOND, ABS.R * s);
  }
  // Troncature identique à chaque moitié du modèle (v1 : 8 buts, v2 : 10) : sans absence, résultat identique à la v3-DC.
  function poisson(lh, la, max) {
    const f = (l, n) => { let p = Math.exp(-l); for (let i = 1; i <= n; i++) p *= l / i; return p; };
    const a = [0, 0, 0];
    for (let i = 0; i <= max; i++) for (let j = 0; j <= max; j++) a[i > j ? 0 : i === j ? 1 : 2] += f(lh, i) * f(la, j);
    const s = a[0] + a[1] + a[2];
    return { pHome: a[0] / s, pDraw: a[1] / s, pAway: a[2] / s, lambdaHome: lh, lambdaAway: la };
  }
  function varianteAbsences(ctx, dom, ext, bDom, bExt, Modele) {
    const p2 = Modele.v2.matchProbabilities(ctx.v2, dom, ext);
    if (!p2) return null;
    const p1 = ctx.v1[dom] && ctx.v1[ext] ? Modele.v1.matchProbabilities(ctx.v1[dom], ctx.v1[ext]) : null;
    const q = (p, max) => { const z = poisson(p.lambdaHome * (1 - bDom), p.lambdaAway * (1 - bExt), max); return Object.assign(z, Modele.dixonColes.corriger(z)); };
    // Repli (v1 incalculable) : v2 seule SANS Dixon-Coles, comme la v3-DC.
    const r = p1 ? Modele.moyenneV1V2.combiner(q(p1, Modele.v1.MAX_GOALS), q(p2, Modele.v2.MAX_GOALS))
                 : poisson(p2.lambdaHome * (1 - bDom), p2.lambdaAway * (1 - bExt), Modele.v2.MAX_GOALS);
    return { pHome: r.pHome, pDraw: r.pDraw, pAway: r.pAway, version: ABS.VERSION,
             lambdaHome: p2.lambdaHome * (1 - bDom), lambdaAway: p2.lambdaAway * (1 - bExt) };
  }

  root.DonneesLive = { jourParis, elo, cotesMatch, cotesJour, marche, cote, releve, SEUIL_ECART, absences, baisse, varianteAbsences, ABS };
})(typeof window !== 'undefined' ? window : globalThis);
