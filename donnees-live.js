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

  root.DonneesLive = { jourParis, elo, cotesMatch, cotesJour, marche, cote, releve, SEUIL_ECART };
})(typeof window !== 'undefined' ? window : globalThis);
