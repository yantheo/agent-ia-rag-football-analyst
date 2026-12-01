// Style de jeu (2026-11-07, extrait d'equipe.html le 2026-12-01 pour index et confrontation).
// Descriptif seulement (jamais dans le modèle). Possession, passes, dribbles et tirs
// reflètent d'abord le NIVEAU (possession vs points/match : corrélation 0,54 sur 181
// équipes) : chaque axe est donc comparé à ce qu'on attend d'une équipe de ce niveau
// dans ce championnat (régression sur l'Elo ClubElo, pondération égale). Équipe sans
// Elo : niveau estimé d'après ses points par match (même régression inversée).
// Possession et précision des passes = un seul axe « contrôle » (corrélation 0,84).
// Chargé par equipe.html, index.html et confrontation.html (style-jeu.js?v=<date> :
// changer le ?v= dans les 3 pages à chaque modification).
(function (root) {
  const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const AXES = [
    { key: 'controle', titre: 'Contrôle du ballon', parts: [
      { label: 'possession', get: x => x.possession_en_pourcentage, fmt: v => Math.round(v) + ' %' },
      { label: 'passes réussies', get: x => x.precision_passes_en_pourcentage, fmt: v => Math.round(v) + ' %' }] },
    { key: 'percussion', titre: 'Percussion (dribbles)', parts: [
      { label: 'dribbles réussis par match', get: x => x.dribbles_reussis, fmt: v => v.toFixed(1).replace('.', ',') }] },
    { key: 'volume', titre: 'Volume de tirs cadrés', parts: [
      { label: 'tirs cadrés par match', get: x => x.tirs_cadres, fmt: v => v.toFixed(1).replace('.', ',') }] },
    // Ajout du 2026-12-01 (colonnes scrapées depuis le 2026-12-02). `avecPossession` : l'attendu tient compte du
    // niveau ET de la possession (une équipe qui a le ballon tacle et dispute moins de duels, ce n'est pas du style).
    // Axe masqué tant que le championnat n'a pas les données (moins de 8 équipes remplies).
    { key: 'intensite', titre: 'Intensité défensive (tacles)', avecPossession: true, parts: [
      { label: 'tacles réussis par match', get: x => x.tacles_reussis, fmt: v => v.toFixed(1).replace('.', ',') }] },
    { key: 'duels', titre: 'Duels gagnés', avecPossession: true, parts: [
      { label: 'duels gagnés par match', get: x => x.duels_gagnes, fmt: v => v.toFixed(1).replace('.', ',') }] },
    { key: 'centres', titre: 'Précision des centres', parts: [
      { label: 'centres réussis', get: x => x.precision_centres_en_pourcentage, fmt: v => Math.round(v) + ' %' }] },
  ];
  // Colonnes de classements_foot nécessaires (requête légère pour index / confrontation)
  const COLONNES = 'team_id,equipe,championnat,points,matchs_joues,updated_at,possession_en_pourcentage,precision_passes_en_pourcentage,dribbles_reussis,tirs_cadres,tacles_reussis,duels_gagnes,precision_centres_en_pourcentage';
  const ok = v => v != null && v !== '' && !Number.isNaN(+v);
  function fit(xs, ys) { // moindres carrés y = a + b·x
    const n = xs.length, mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n;
    let sxx = 0, sxy = 0; xs.forEach((x, i) => { sxx += (x - mx) ** 2; sxy += (x - mx) * (ys[i] - my); });
    const b = sxx ? sxy / sxx : 0; return { a: my - b * mx, b };
  }
  // Moindres carrés à plusieurs variables : y = c0 + c1·x1 + c2·x2 … (équations normales, pivot de Gauss).
  // Renvoie une fonction de prédiction ; repli sur la moyenne si le système est singulier.
  function fitN(rows, ys) {
    const X = rows.map(r => [1, ...r]), k = X[0].length;
    const A = Array.from({ length: k }, (_, i) => Array.from({ length: k }, (_, j) => X.reduce((s, r) => s + r[i] * r[j], 0)));
    const B = Array.from({ length: k }, (_, i) => X.reduce((s, r, n) => s + r[i] * ys[n], 0));
    for (let c = 0; c < k; c++) {
      let p = c; for (let r = c + 1; r < k; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
      if (Math.abs(A[p][c]) < 1e-9) { const m = ys.reduce((a, b) => a + b, 0) / ys.length; return () => m; }
      [A[c], A[p]] = [A[p], A[c]]; [B[c], B[p]] = [B[p], B[c]];
      for (let r = 0; r < k; r++) if (r !== c) { const f = A[r][c] / A[c][c]; for (let j = c; j < k; j++) A[r][j] -= f * A[c][j]; B[r] -= f * B[c]; }
    }
    const coef = B.map((b, i) => b / A[i][i]);
    return xs => coef[0] + xs.reduce((s, x, i) => s + coef[i + 1] * x, 0);
  }

  // teamId : équipe à décrire ; league : lignes classements_foot de SON championnat (fraîches) ;
  // eloBrut : elo-clubs.json -> .equipes. Renvoie null si pas assez de données.
  function profil(teamId, league, eloBrut) {
    const t = league.find(x => x.team_id === teamId);
    if (!t) return null;
    const ppm = x => x.matchs_joues ? x.points / x.matchs_joues : null;
    // Garde-fou : l'instantané du 2026-11-02 contient des Elo impossibles (Lorient 157,
    // Atalanta 210…, erreur de lecture de la page ClubElo). Hors 1000-2500 : ignoré.
    const elo = Object.fromEntries(Object.entries(eloBrut || {}).filter(([, v]) => v && v.elo > 1000 && v.elo < 2500));
    // Niveau : Elo, ou Elo estimé d'après les points par match pour les équipes absentes de ClubElo.
    const avecElo = league.filter(x => elo[x.team_id] && ok(ppm(x)));
    if (avecElo.length < 8) return null;
    const inv = fit(avecElo.map(ppm), avecElo.map(x => elo[x.team_id].elo));
    const niveau = x => elo[x.team_id] ? elo[x.team_id].elo : ok(ppm(x)) ? inv.a + inv.b * ppm(x) : null;
    const poss = x => x.possession_en_pourcentage;
    const axes = AXES.map(ax => {
      const pool = league.filter(x => niveau(x) != null && ax.parts.every(pt => ok(pt.get(x))) && (!ax.avecPossession || ok(poss(x))));
      if (pool.length < 8) return null; // données absentes dans ce championnat : axe masqué
      if (!pool.includes(t)) return { ax, z: null };
      // Attendu : régression sur le niveau (et la possession pour les axes avecPossession)
      const attendu = (vals) => {
        if (!ax.avecPossession) { const g = fit(pool.map(niveau), vals); return x => g.a + g.b * niveau(x); }
        const g = fitN(pool.map(x => [niveau(x), +poss(x)]), vals); return x => g([niveau(x), +poss(x)]);
      };
      // Score de l'axe = moyenne des z-scores de ses composantes dans le championnat
      const stats = ax.parts.map(pt => { const v = pool.map(x => +pt.get(x)), m = v.reduce((a, b) => a + b, 0) / v.length;
        return { m, sd: Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length) || 1 }; });
      const score = x => ax.parts.reduce((a, pt, i) => a + (+pt.get(x) - stats[i].m) / stats[i].sd, 0) / ax.parts.length;
      const f = attendu(pool.map(score));
      const res = pool.map(x => score(x) - f(x));
      const sdRes = Math.sqrt(res.reduce((a, b) => a + b * b, 0) / res.length) || 1;
      const z = (score(t) - f(t)) / sdRes;
      // Valeurs attendues pour son niveau, composante par composante (affichage)
      const details = ax.parts.map(pt => { const g = attendu(pool.map(x => +pt.get(x)));
        return { label: pt.label, val: pt.fmt(+pt.get(t)), att: pt.fmt(g(t)) }; });
      return { ax, z, details };
    }).filter(Boolean);
    return { axes, eloEstime: !elo[t.team_id] };
  }

  const verdict = z => z == null ? null : z >= 1 ? ['nettement au-dessus', ''] : z >= 0.5 ? ['au-dessus', ''] : z <= -1 ? ['nettement en dessous', 'neg'] : z <= -0.5 ? ['en dessous', 'neg'] : ['dans la norme', 'warn'];
  const PHRASES = {
    controle: ['garde le ballon plus que son niveau ne le laisse attendre', 'laisse le ballon plus que son niveau ne le laisse attendre'],
    percussion: ['fait beaucoup d\'efforts individuels (dribbles)', 'dribble peu'],
    volume: ['cadre beaucoup de tirs pour son niveau', 'cadre peu de tirs pour son niveau'],
    intensite: ['défend avec beaucoup d\'intensité (tacles), même compte tenu de sa possession', 'tacle peu, même compte tenu de sa possession'],
    duels: ['gagne beaucoup de duels', 'gagne peu de duels'],
    centres: ['centre avec précision', 'centre de façon imprécise'],
  };
  function resume(nom, prof) {
    if (!prof) return 'Pas assez de données pour ce championnat.';
    const marques = prof.axes.filter(a => a.z != null && Math.abs(a.z) >= 1).sort((a, b) => Math.abs(b.z) - Math.abs(a.z));
    return marques.length
      ? `${esc(nom)} ${marques.map(a => PHRASES[a.ax.key][a.z > 0 ? 0 : 1]).join(', ').replace(/, ([^,]*)$/, ' et $1')}.`
      : `Pas de trait marqué : sur tous les axes, ${esc(nom)} joue comme on l'attend d'une équipe de son niveau dans ce championnat.`;
  }
  const NOTE = 'Chaque axe est comparé à ce qu\'on attend d\'une équipe de ce niveau (Elo ClubElo) dans son championnat — et, pour les tacles et les duels, avec cette possession (avoir le ballon fait tacler moins) — '
    + 'car avoir le ballon ou tirer beaucoup dépend d\'abord de la force de l\'équipe. « Nettement » = parmi les écarts les plus marqués du championnat (plus d\'un écart-type). '
    + 'Descriptif seulement : ces statistiques ne servent pas aux probabilités. Pressing, jeu direct ou bloc bas ne sont pas mesurables avec ces données.';

  // Carte pour un match (index.html, confrontation.html) : deux panneaux de même largeur,
  // une jauge par axe (écart à l'attendu pour son niveau, en écarts-types, borné à ±2).
  // teamLink(id, nom) fourni par la page.
  function carteMatch(home, away, profH, profA, teamLink) {
    const lien = t => teamLink ? teamLink(t.team_id, t.equipe) : esc(t.equipe);
    const axe = a => {
      if (!a || a.z == null) return `<div class="sj-axe"><div class="sj-axe-top"><span>${a ? a.ax.titre : ''}</span><span class="sj-det">—</span></div></div>`;
      const [mot, cls] = verdict(a.z);
      const z = Math.max(-2, Math.min(2, a.z)), w = Math.abs(z) * 25;
      const fill = `left:${z >= 0 ? 50 : 50 - w}%;width:${w}%`;
      return `<div class="sj-axe">
        <div class="sj-axe-top"><span>${a.ax.titre}</span><span class="chip ${cls}">${mot}</span></div>
        <div class="sj-gauge" title="moins que l'attendu ← → plus que l'attendu"><span class="sj-fill ${cls}" style="${fill}"></span></div>
        <div class="sj-det">${a.details.map(d => `${d.label} <b>${d.val}</b> · attendu ${d.att}`).join('<br>')}</div>
      </div>`;
    };
    const panneau = (t, prof, cote) => `<div class="sj-team ${cote}">
        <div class="sj-name">${lien(t)}</div>
        <div class="sj-sum">${resume(t.equipe, prof)}</div>
        ${prof ? prof.axes.map(axe).join('') : ''}
      </div>`;
    const estime = [[home, profH], [away, profA]].filter(([, p]) => p && p.eloEstime).map(([t]) => esc(t.equipe));
    const interLigues = home.championnat !== away.championnat;
    return `<div class="comparison-card style-jeu-card">
      <div class="card-title">Style de jeu</div>
      <div class="sj-grid">${panneau(home, profH, 'home')}${panneau(away, profA, 'away')}</div>
      <div class="style-note">Jauge : centre = ce qu'on attend d'une équipe de ce niveau ; à droite, plus ; à gauche, moins. ${NOTE}${estime.length ? ` Sans Elo ClubElo (niveau estimé d'après les points par match) : ${estime.join(', ')}.` : ''}${interLigues ? ' Championnats différents : chaque équipe est comparée à son propre championnat.' : ''}</div>
    </div>`;
  }

  // Charge les deux championnats + l'Elo et renvoie le HTML de la carte (null si rien à montrer).
  // supabaseGet(table, params) et fetchJson(url) sont ceux de la page.
  async function chargerCarteMatch(home, away, { supabaseGet, teamLink, maxAgeMs = 3 * 86400000 }) {
    const ligues = [...new Set([home.championnat, away.championnat])].filter(Boolean);
    if (!ligues.length) return null;
    const [rows, eloData] = await Promise.all([
      supabaseGet('classements_foot', `championnat=in.(${ligues.map(l => encodeURIComponent(`"${l}"`)).join(',')})&select=${COLONNES}`),
      fetch('elo-clubs.json').then(r => r.ok ? r.json() : null).catch(() => null),
    ]);
    const fresh = t => !t.updated_at || Date.now() - Date.parse(t.updated_at) < maxAgeMs;
    const elo = (eloData && eloData.equipes) || {};
    const prof = t => profil(t.team_id, rows.filter(x => x.championnat === t.championnat && (fresh(x) || x.team_id === t.team_id)), elo);
    return carteMatch(home, away, prof(home), prof(away), teamLink);
  }

  root.StyleJeu = { AXES, COLONNES, profil, verdict, resume, NOTE, carteMatch, chargerCarteMatch };
})(typeof window !== 'undefined' ? window : globalThis);
