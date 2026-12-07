// Style de jeu (2026-11-07, extrait d'equipe.html le 2026-12-01 pour index et confrontation).
// Descriptif seulement (jamais dans le modèle). Possession, passes, dribbles et tirs
// reflètent d'abord le NIVEAU (possession vs points/match : corrélation 0,54 sur 181
// équipes) : chaque axe est donc comparé à ce qu'on attend d'une équipe de ce niveau
// dans ce championnat (régression sur l'Elo ClubElo, pondération égale). Équipe sans
// Elo : niveau estimé d'après ses points par match (même régression inversée).
// Possession et précision des passes = un seul axe « contrôle » (corrélation 0,84).
// Chargé par equipe.html et confrontation.html (style-jeu.js?v=<date> : changer le ?v= dans les 2 pages à
// chaque modification). index.html ne l'affiche plus depuis le 2026-12-05 (un match s'ouvre dans confrontation.html).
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
    // Exécution, pas style (débrief du 2026-12-05) : la part de centres réussis dit si l'équipe centre BIEN, pas si elle
    // joue en largeur (il faudrait le NOMBRE de centres, absent de footmercato). Gardé, en dernier, après les axes de style.
    { key: 'centres', titre: 'Qualité des centres', parts: [
      { label: 'centres réussis', get: x => x.precision_centres_en_pourcentage, fmt: v => Math.round(v) + ' %' }] },
  ];
  // Colonnes de classements_foot nécessaires (requête légère pour index / confrontation)
  const COLONNES = 'team_id,equipe,championnat,points,matchs_joues,updated_at,possession_en_pourcentage,precision_passes_en_pourcentage,dribbles_reussis,tirs_cadres,tacles_reussis,duels_gagnes,precision_centres_en_pourcentage,buts_pour,buts_contre,forme_recente_championnat,stats_avancees';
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

  // Chiffres de contexte pour la ligne « Ce qui inquiète » (prose seulement, aucun effet sur les axes).
  function contexte(t, league) {
    const J = +t.matchs_joues, aDonnees = x => ok(x.tirs_cadres) && +x.matchs_joues > 0 && ok(x.buts_pour) && ok(x.buts_contre);
    const lg = league.filter(aDonnees);
    if (!aDonnees(t) || lg.length < 8) return null;
    const tirsTot = x => +x.tirs_cadres * +x.matchs_joues;
    const convL = lg.reduce((a, x) => a + +x.buts_pour, 0) / lg.reduce((a, x) => a + tirsTot(x), 0);
    // tirs cadrés créés par but encaissé (pas de but encaissé : rapport infini, jamais « tendu »)
    const ratio = x => +x.buts_contre ? +x.tirs_cadres / (+x.buts_contre / +x.matchs_joues) : Infinity;
    return { J, matchsSaison: 2 * (league.length - 1), conv: tirsTot(t) ? +t.buts_pour / tirsTot(t) : null, convL,
      tirsTot: tirsTot(t), ratio: ratio(t), rangRatioFaible: 1 + lg.filter(x => ratio(x) < ratio(t)).length, nRatio: lg.length };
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
        // rang (1 = la plus forte valeur brute du championnat) : pour la prose, n'entre dans aucun calcul
        return { label: pt.label, val: pt.fmt(+pt.get(t)), att: pt.fmt(g(t)), num: +pt.get(t), attNum: g(t),
          rang: 1 + pool.filter(x => +pt.get(x) > +pt.get(t)).length, n: pool.length }; });
      return { ax, z, details };
    }).filter(Boolean);
    return { axes, eloEstime: !elo[t.team_id], equipe: t.equipe, championnat: t.championnat, contexte: contexte(t, league) };
  }

  const verdict = z => z == null ? null : z >= 1 ? ['nettement au-dessus', ''] : z >= 0.5 ? ['au-dessus', ''] : z <= -1 ? ['nettement en dessous', 'neg'] : z <= -0.5 ? ['en dessous', 'neg'] : ['dans la norme', 'warn'];
  const PHRASES = {
    controle: ['garde le ballon plus que son niveau ne le laisse attendre', 'laisse le ballon plus que son niveau ne le laisse attendre'],
    percussion: ['fait beaucoup d\'efforts individuels (dribbles)', 'dribble peu'],
    volume: ['cadre beaucoup de tirs pour son niveau', 'cadre peu de tirs pour son niveau'],
    intensite: ['tacle beaucoup pour sa possession', 'tacle peu pour sa possession'],
    duels: ['gagne beaucoup de duels', 'gagne peu de duels'],
    centres: ['centre avec précision', 'centre de façon imprécise'],
  };
  function resume(nom, prof) {
    if (!prof) return 'Pas assez de données pour ce championnat.';
    const marques = prof.axes.filter(a => a.z != null && Math.abs(a.z) >= 1).sort((a, b) => Math.abs(b.z) - Math.abs(a.z));
    return marques.length
      ? `${esc(nom)} ${(l => l.length > 1 ? l.slice(0, -1).join(', ') + ' et ' + l[l.length - 1] : l[0])(marques.map(a => PHRASES[a.ax.key][a.z > 0 ? 0 : 1]))}.`
      : `Pas de trait marqué : sur tous les axes, ${esc(nom)} joue comme on l'attend d'une équipe de son niveau dans ce championnat.`;
  }
  // ---- Prose « commentateur » (2026-12-06) -----------------------------------------------------------------
  // Le CODE choisit chaque formule à partir des z (même leçon que l'agent v10 : une décision laissée au libre
  // choix d'un rédacteur dérive ; « ça ronronne » deviendrait « en crise » sur une équipe moyenne). Rien n'est
  // généré librement. Règle de densité (v10c) : chaque phrase contient un chiffre ou un nom propre.
  // INTERDIT dans toutes les formules : « pressing », « bloc haut », « bloc bas », « jeu direct » (non mesurables :
  // les tacles ne sont pas le pressing, sans localisation ni passes adverses). Testé par `node style-jeu.js`.
  // Sortie : StyleJeu.phrase(prof) = texte brut (destiné au payload n8n, inséré APRÈS l'IA par le nœud Code comme
  // paragrapheRisque — mission séparée) ; StyleJeu.proseHTML(prof) = même rédaction pour la carte. Une seule source.
  const TITRES_PAIRE = {
    'controle|volume': 'ça ronronne',
    'volume|controle': 'direct et tranchant',
    'controle|percussion': 'le ballon sans le déséquilibre',
    'percussion|controle': 'tout par les individualités',
    'duels|controle': 'le combat avant le jeu',
    'volume|duels': 'dangereux mais tendre',
  };
  const TITRES_POSITIF_SEUL = {
    controle: 'maîtrise au-dessus de son rang', volume: 'attaque productive',
    percussion: 'beaucoup de déséquilibres', intensite: 'ça tacle beaucoup',
    duels: 'ça gagne ses duels', centres: 'ça centre juste',
  };
  const TITRES_NEGATIF_SEUL = {
    controle: 'joue sans le ballon', volume: 'peine à cadrer',
    percussion: 'peu de dribbles', intensite: 'ça tacle peu',
    duels: 'tendre dans les duels', centres: 'imprécis sur les centres',
  };
  const SANS_SIGNATURE = 'pas de signature marquée';
  // Points gagnés par but de différence sur une saison : 0,63 (±0,007), régression points ~ différence de buts sur
  // 2 159 équipes-saisons football-data 2014/15 -> 2024/25, écarts à la moyenne de chaque championnat-saison
  // (2026-12-06). Contrôle direct : un but de plus dans un match au hasard rapporte 0,70 pt (nul -> victoire +2,
  // défaite d'un but -> nul +1). Le 0,45 « de la littérature » du brief était trop bas.
  const PTS_PAR_BUT = 0.63;
  // Seuil de la ligne « réussite » : conversion au-dessus de celle du championnat de plus de 1,5 erreur-type
  // binomiale. Un seuil sans erreur-type déclenchait sur du bruit (leçon v10c : la phrase « transforme X % de ses
  // tirs cadrés » sortait sur 18 matchs sur 43 et a été retirée).
  const SEUIL_REUSSITE = 1.5;
  const LIGUE_COURTE = { "Ligue 1 McDonald's": 'Ligue 1', 'Liga Portugal Betclic': 'Liga Portugal' };
  const nomLigue = c => LIGUE_COURTE[c] || c;
  const de = L => (/^[AEIOUÉÈ]/i.test(L) ? "d'" : 'de ') + L; // « d'Eredivisie », « de Ligue 1 »
  const ord = r => r === 1 ? '1er' : r + 'e';
  const nb = (v, d = 1) => v.toFixed(d).replace('.', ',');
  const pct = v => Math.round(100 * v) + ' %';
  const RANG_LIB = { controle: ['en possession', 'à la passe'], percussion: ['aux dribbles réussis'], volume: ['aux tirs cadrés'],
    intensite: ['aux tacles réussis'], duels: ['aux duels gagnés'], centres: ['à la précision des centres'] };
  const UNITE = { controle: ' de possession', percussion: ' dribbles réussis par match', volume: ' tirs cadrés par match',
    intensite: ' tacles réussis par match', duels: ' duels gagnés par match', centres: ' de centres réussis' };
  const OUVERTURE = {
    controle: (n, L, r) => `Le ballon, ${n} l'a : ${r[0]} ${de(L)} en possession, ${r[1]} à la passe.`,
    percussion: (n, L, r, v) => `${n} fait des différences balle au pied : ${r[0]} ${de(L)} aux dribbles réussis, ${v[0]} par match.`,
    volume: (n, L, r, v) => `${n} cadre : ${r[0]} ${de(L)} aux tirs cadrés, ${v[0]} par match.`,
    intensite: (n, L, r, v) => `${n} tacle beaucoup pour sa possession : ${r[0]} ${de(L)} aux tacles réussis, ${v[0]} par match.`,
    duels: (n, L, r, v) => `${n} ne lâche rien au contact : ${r[0]} ${de(L)} aux duels gagnés, ${v[0]} par match.`,
    centres: (n, L, r, v) => `${n} centre juste : ${r[0]} ${de(L)} à la précision des centres (${v[0]}).`,
  };

  // Choix du titre : paire (axe le plus positif, axe le plus négatif) parmi les axes à |z| >= 1.
  function choixTitre(prof) {
    const marques = prof.axes.filter(a => a.z != null && Math.abs(a.z) >= 1);
    const pos = marques.filter(a => a.z > 0).sort((a, b) => b.z - a.z)[0] || null;
    const neg = marques.filter(a => a.z < 0).sort((a, b) => a.z - b.z)[0] || null;
    let titre;
    if (pos && neg) titre = TITRES_PAIRE[`${pos.ax.key}|${neg.ax.key}`] || TITRES_POSITIF_SEUL[pos.ax.key]; // repli : jamais inventer
    else if (pos) titre = TITRES_POSITIF_SEUL[pos.ax.key];
    else if (neg) titre = TITRES_NEGATIF_SEUL[neg.ax.key];
    else titre = SANS_SIGNATURE;
    return { titre, pos, neg };
  }

  function redaction(prof) {
    if (!prof || !prof.axes) return null;
    const nom = prof.equipe, L = nomLigue(prof.championnat), ctx = prof.contexte;
    const { titre, pos, neg } = choixTitre(prof);
    const titreComplet = `${nom}, ${titre}`;
    // Trait : rang le plus haut (axe positif), rang le plus bas (axe négatif), écart à l'attendu sur l'axe marqué.
    let trait = null, condense;
    const rangs = a => a.details.map(d => ord(d.rang)), vals = a => a.details.map(d => d.val);
    const meilleur = a => a.details.reduce((m, d, i) => d.rang < a.details[m].rang ? i : m, 0);
    const negatif = (a, avecPos) => { const d = a.details[0], lib = RANG_LIB[a.ax.key][0], e = `${d.val}${UNITE[a.ax.key]}, là où son niveau en réclame ${d.att}`;
      return avecPos ? `En revanche, ${ord(d.rang)} ${lib} : ${e}.` : `${nom} n'est que ${ord(d.rang)} ${de(L)} ${lib} : ${e}.`; };
    if (pos && neg) {
      trait = `${OUVERTURE[pos.ax.key](nom, L, rangs(pos), vals(pos))} ${negatif(neg, true)}`;
      const i = meilleur(pos);
      condense = `${ord(pos.details[i].rang)} ${RANG_LIB[pos.ax.key][i]}, ${ord(neg.details[0].rang)} ${RANG_LIB[neg.ax.key][0]}`;
    } else if (pos) {
      trait = `${OUVERTURE[pos.ax.key](nom, L, rangs(pos), vals(pos))} À son niveau, on attendrait ${pos.details[0].att}${UNITE[pos.ax.key]}.`;
      const i = meilleur(pos);
      condense = `${ord(pos.details[i].rang)} ${de(L)} ${RANG_LIB[pos.ax.key][i]}`;
    } else if (neg) {
      trait = negatif(neg, false);
      condense = `${ord(neg.details[0].rang)} ${de(L)} ${RANG_LIB[neg.ax.key][0]}, sous son niveau`;
    } else condense = `joue comme une équipe de son niveau en ${L}`;
    // Levier : l'axe au z le plus négatif (au moins « en dessous », z <= -0,5), unité brute + attendu. Conversion en
    // buts puis en points SEULEMENT pour les tirs cadrés (lien mesuré : réussite du championnat, 0,63 pt / but) ;
    // aucun lien mesuré entre possession, dribbles, tacles, duels, centres et les buts -> pas de buts inventés.
    let levier = null;
    const bas = prof.axes.filter(a => a.z != null && a.z <= -0.5).sort((a, b) => a.z - b.z)[0];
    if (bas) {
      const d = bas.details[0];
      if (bas.ax.key === 'volume' && ctx && ctx.convL && d.attNum > d.num) {
        const ecart = d.attNum - d.num, buts = ecart * ctx.convL * ctx.matchsSaison;
        levier = `${nb(ecart)} tir cadré de plus par match pour coller à son niveau. À la réussite moyenne ${de(L)} (${pct(ctx.convL)}), c'est ${nb(buts, 0)} buts et environ ${Math.round(buts * PTS_PAR_BUT)} points sur une saison de ${ctx.matchsSaison} matchs.`;
      } else if (bas.ax.key !== 'volume' && bas !== neg) levier = `${d.val}${UNITE[bas.ax.key]} pour ${d.att} attendus à son niveau.`;
      // (axe déjà décrit dans le trait avec son attendu : ligne omise, elle répéterait les mêmes chiffres)
    }
    // Risque : la réussite si elle dépasse nettement celle du championnat ; sinon un rapport tirs cadrés créés / but
    // encaissé dans le quart le plus faible du championnat ; sinon rien (ligne omise, jamais inventée).
    let risque = null;
    if (ctx && ctx.conv != null && ctx.tirsTot > 0) {
      const se = Math.sqrt(ctx.convL * (1 - ctx.convL) / ctx.tirsTot);
      if ((ctx.conv - ctx.convL) / se >= SEUIL_REUSSITE)
        risque = `${pct(ctx.conv)} de ses tirs cadrés finissent au fond, pour ${pct(ctx.convL)} en ${L} : sur ${Math.round(ctx.tirsTot)} tirs cadrés, un tel écart tient en partie à la réussite.`;
      else if (Number.isFinite(ctx.ratio) && ctx.rangRatioFaible <= Math.ceil(ctx.nRatio / 4))
        risque = `${nb(ctx.ratio)} tirs cadrés créés par but encaissé, ${ctx.rangRatioFaible === 1 ? 'le rapport le plus faible' : ord(ctx.rangRatioFaible) + ' rapport le plus faible'} ${de(L)}.`;
    }
    return { titre, titreComplet, trait, condense, levier, risque };
  }
  // Texte brut (payload n8n à venir). null si pas de profil.
  function phrase(prof) {
    const r = redaction(prof);
    if (!r) return null;
    return [`${r.titreComplet}.`, r.trait, r.levier && `Ce qui manque : ${r.levier}`, r.risque && `Ce qui inquiète : ${r.risque}`].filter(Boolean).join(' ');
  }
  // HTML de la prose. plie = true (page d'un match) : titre + trait condensé sur une ligne, le reste derrière « Déplier ».
  function proseHTML(prof, { plie = false } = {}) {
    const r = redaction(prof);
    if (!r) return '<div class="sj-sum">Pas assez de données pour ce championnat.</div>';
    const corps = [r.trait && `<p>${esc(r.trait)}</p>`, r.levier && `<p><b>Ce qui manque</b> — ${esc(r.levier)}</p>`,
      r.risque && `<p><b>Ce qui inquiète</b> — ${esc(r.risque)}</p>`].filter(Boolean).join('');
    if (plie) return `<div class="sj-sum"><b>${esc(r.titreComplet)}</b> — ${esc(r.condense)}.</div>${corps ? `<details class="sj-deplier"><summary>Déplier</summary>${corps}</details>` : ''}`;
    return `<div class="sj-sum"><div class="sj-titre">${esc(r.titreComplet)}</div>${corps || `<p>${esc(r.condense[0].toUpperCase() + r.condense.slice(1))}.</p>`}</div>`;
  }
  const NOTE = 'Chaque axe est comparé à ce qu\'on attend d\'une équipe de ce niveau (Elo ClubElo) dans son championnat — et, pour les tacles et les duels, avec cette possession (avoir le ballon fait tacler moins) — '
    + 'car avoir le ballon ou tirer beaucoup dépend d\'abord de la force de l\'équipe. « Nettement » = parmi les écarts les plus marqués du championnat (plus d\'un écart-type). '
    + 'Descriptif seulement : ces statistiques ne servent pas aux probabilités. Les commentaires n\'attribuent aucune intention tactique : '
    + 'l\'axe Pressing du polygone est un ratio (passes adverses par action défensive), pas un plan de jeu. '
    + 'La qualité des centres (part de centres réussis) décrit l\'exécution ; le nombre de centres n\'existe que corners compris.';

  // Polygone v1 (2026-12-05 -> 06/12, 6 axes de « valeur » : Attaque, Défense, Technique, Physique, Dribble, Forme) :
  // remplacé sur la branche polygone-jeu ; Attaque / Défense / Forme passent dans le bloc « Résultats et niveau ».
  // ---- Polygone « Jeu » (2026-12-06, branche polygone-jeu) ----------------------------------------------
  // Radar de COMPORTEMENTS, net du niveau (décision du 2026-12-06 après la mesure des dimensions de style,
  // donnees/rapports/dimensions-style-2026-12-06.md) : sur les 7 axes « valeur » proposés, 51 % de la variance
  // était une seule « taille » (une bonne équipe grande partout, la forme ne disait rien) ; résidualisés sur l'Elo,
  // 36 % pour ces 6 axes. La taille (niveau, buts, forme) va dans le bloc « Résultats et niveau », pas dans le dessin.
  // Note = 70 + 12 × z, bornée 40-99, z = axe dans le championnat, RÉSIDUALISÉ sur l'Elo ClubElo (centré dans le
  // championnat) avec une pente MESURÉE sur les 192 équipes le 2026-12-06 (une page ne charge qu'un championnat,
  // 18-24 équipes : trop peu pour estimer la pente), puis remis à l'échelle (écart-type 1) dans le championnat.
  // 70 = style moyen pour SON niveau dans son championnat ; une grande équipe n'a plus un grand polygone.
  // Axe à plusieurs composantes = moyenne de leurs z. Admission : comportement distinct (l'r avec l'Elo n'est plus
  // le critère) ; Contrôle-Pressing : r 0,62 brut, 0,37 net du niveau -> pas de version « Pressing net du Contrôle ».
  // Fiabilité : AUCUN de ces 6 axes n'est mesuré (instantanés hebdomadaires) ; pondération √fiabilité toujours reportée.
  // Le titre « Pressing » désigne un ratio (passes adverses / action défensive : 71-79 % des passes adverses, convention
  // du numérateur d'un PPDA, vérifié le 06/12) ; la prose ne doit affirmer aucune intention tactique.
  const parMatch = k => x => x.matchs_joues ? x[k] / x.matchs_joues : null;
  function ptsForme(x) {
    let f = x.forme_recente_championnat;
    if (typeof f === 'string') { try { f = JSON.parse(f); } catch { f = null; } }
    return Array.isArray(f) && f.length ? f.reduce((s, r) => s + (r === 'V' ? 3 : r === 'N' ? 1 : 0), 0) : null;
  }
  const un = v => v.toFixed(1).replace('.', ',');
  const pc0 = v => Math.round(100 * v) + ' %';
  // stats_avancees (jsonb, classements de stats footmercato, B11) : total de la saison (ou % pour les codes en %).
  const sa = (x, code) => {
    let s = x.stats_avancees;
    if (typeof s === 'string') { try { s = JSON.parse(s); } catch { s = null; } }
    const v = s && s[code] && s[code].total;
    return v == null ? null : +v;
  };
  const mjSa = x => sa(x, 'games played');
  const pmSa = code => x => { const t = sa(x, code), m = mjSa(x); return t != null && m ? t / m : null; };
  const div = (a, b) => a != null && b ? a / b : null;
  const tirsM = pmSa('total shots'), passesClesM = pmSa('key passes (attempt assists)');
  const partCampAdv = x => div(sa(x, 'successful passes opposition half'), (sa(x, 'total passes') ?? 0) * (sa(x, 'passing accuracy') ?? 0) / 100);
  const indicePression = x => div(sa(x, 'number of opposition passes'), sa(x, 'number of defensive actions'));
  const tauxAerien = x => { const g = sa(x, 'aerial duels won'), p = sa(x, 'aerial duels lost'); return g != null && p != null ? div(g, g + p) : null; };
  const tauxSol = x => { const dg = sa(x, 'duels won'), dp = sa(x, 'duels lost'), ag = sa(x, 'aerial duels won'), ap = sa(x, 'aerial duels lost');
    if ([dg, dp, ag, ap].some(v => v == null)) return null; const g = dg - ag, p = dp - ap; return div(g, g + p); };
  const centresM = x => { const r = sa(x, 'successful crosses & corners'), m = sa(x, 'unsuccessful crosses & corners'); return r != null && m != null ? div(r + m, mjSa(x)) : null; };
  const fautesParAction = x => div(sa(x, 'total fouls conceded'), (sa(x, 'tackles won') ?? 0) + (sa(x, 'interceptions') ?? 0));
  const duelsM = x => { const dg = sa(x, 'duels won'), dp = sa(x, 'duels lost'); return dg != null && dp != null ? div(dg + dp, mjSa(x)) : null; };
  const FIABILITE = {
    creation: 'non mesurée', controle: 'non mesurée', pressing: 'non mesurée', duels: 'non mesurée', percussion: 'non mesurée', intensite: 'non mesurée',
    cotes: 'non mesurée', discipline: 'non mesurée',
    attaque: 'buts marqués 57 %, tirs cadrés 65 % (mesurée)', defense: '38 % (mesurée)', forme: '~30 % (mesurée)',
  };
  const FIAB_COURT = { creation: 'non mesurée', controle: 'non mesurée', pressing: 'non mesurée', duels: 'non mesurée', percussion: 'non mesurée',
    intensite: 'non mesurée', cotes: 'non mesurée', discipline: 'non mesurée', attaque: '57-65 %', defense: '38 %', forme: '~30 %' };
  // pente = z de l'axe par 100 Elo (Elo centré dans le championnat), 192 équipes, 2026-12-06
  // (calcul : tools/mesure_dimensions_style.py, même construction). À re-mesurer avec les instantanés.
  const POLY_AXES = [
    { key: 'creation', titre: 'Création', pente: 0.7208, parts: [[tirsM, 1], [passesClesM, 1]],
      unite: 'tirs / match', brut: x => un(tirsM(x)),
      det: x => `${un(tirsM(x))} tirs et ${un(passesClesM(x))} passes menant à un tir par match` },
    // 2026-12-07 (variante 8 axes) : dimension C3 de l'ACP. VOLUME par match, pas le ratio de l'article (centres / touches du
    // dernier tiers : r possession +0,67, avoir le ballon gonfle le dénominateur) ; corners compris (aucun décompte séparé).
    { key: 'cotes', titre: 'Côtés', pente: 0.2327, parts: [[centresM, 1]],
      unite: 'centres / match', brut: x => un(centresM(x)),
      det: x => `${un(centresM(x))} centres et corners par match (corners compris)` },
    { key: 'percussion', titre: 'Percussion', pente: 0.4003, parts: [[x => x.dribbles_reussis, 1]],
      unite: 'dribbles / match', brut: x => un(+x.dribbles_reussis), det: x => `${un(+x.dribbles_reussis)} dribbles réussis par match` },
    { key: 'controle', titre: 'Contrôle', pente: 0.7983, parts: [[x => sa(x, 'possession percentage'), 1], [x => sa(x, 'passing accuracy'), 1], [partCampAdv, 1]],
      unite: 'possession', brut: x => Math.round(sa(x, 'possession percentage')) + ' %',
      det: x => `${Math.round(sa(x, 'possession percentage'))} % de possession, ${Math.round(sa(x, 'passing accuracy'))} % de passes réussies, ${pc0(partCampAdv(x))} des passes réussies dans le camp adverse` },
    { key: 'pressing', titre: 'Pressing', pente: 0.5914, parts: [[indicePression, -1]],
      unite: 'passes adv. / action déf.', brut: x => un(indicePression(x)),
      det: x => `${un(indicePression(x))} passes adverses par action défensive (plus bas = plus d'actions défensives par passe adverse)` },
    { key: 'intensite', titre: 'Intensité', pente: -0.0657, parts: [[duelsM, 1], [pmSa('recoveries'), 1], [pmSa('tackles won'), 1]],
      unite: 'duels / match', brut: x => un(duelsM(x)),
      det: x => `${un(duelsM(x))} duels, ${un(pmSa('recoveries')(x))} récupérations et ${un(pmSa('tackles won')(x))} tacles réussis par match` },
    { key: 'duels', titre: 'Duels', pente: 0.4174, parts: [[tauxSol, 1], [tauxAerien, 1]],
      unite: 'gagnés au sol / airs', brut: x => `${pc0(tauxSol(x))} / ${pc0(tauxAerien(x))}`,
      det: x => `${pc0(tauxSol(x))} des duels au sol et ${pc0(tauxAerien(x))} des duels aériens gagnés` },
    // 2026-12-07 (variante 8 axes) : dimension C4 de l'ACP. Ratio (A. Hakim) : fautes par tacle ou interception, signe inversé ;
    // 71 % d'information hors des 6 autres axes, r Elo +0,06, r possession +0,10 (le volume de fautes, lui, suit la possession).
    { key: 'discipline', titre: 'Discipline', pente: 0.0642, parts: [[fautesParAction, -1]],
      unite: 'fautes / tacle ou interception', brut: x => un(fautesParAction(x)),
      det: x => `${un(fautesParAction(x))} faute par tacle réussi ou interception (plus bas = note plus haute)` },
  ];
  // Écart à la moyenne du championnat en écarts-types, pour toutes les équipes (Map team_id -> z). Équipes sans la
  // donnée : absentes. Moins de 8 équipes avec la donnée : Map vide.
  function zLigue(league, get) {
    const pts = league.map(x => [x.team_id, get(x)]).filter(([, v]) => ok(v)).map(([id, v]) => [id, +v]);
    if (pts.length < 8) return new Map();
    const m = pts.reduce((a, [, v]) => a + v, 0) / pts.length;
    const sd = Math.sqrt(pts.reduce((a, [, v]) => a + (v - m) ** 2, 0) / pts.length);
    return new Map(pts.map(([id, v]) => [id, sd ? (v - m) / sd : 0]));
  }
  function zScore(t, league, get) { const z = zLigue(league, get).get(t.team_id); return z == null ? null : z; }
  const ELO_REF = 1672, NOTE_MIN = 40, NOTE_MAX = 99;
  const note = z => Math.max(NOTE_MIN, Math.min(NOTE_MAX, Math.round(70 + 12 * z)));
  // Version validée le 2026-12-06 : « brut + attendu » (07/12 : silhouette « attendu » retirée du dessin à la demande de
  // l'utilisateur — elle brouillait le visuel ; l'attendu reste dans le tableau, « note (att. N) » ; avecAttendu() conservé). val = note BRUTE (z dans le championnat : une grande équipe a un
  // grand polygone) ; att = note qu'aurait en moyenne une équipe de ce niveau (Elo) dans ce championnat :
  // 70 + 12 × pente × (Elo − Elo moyen du championnat) / 100, la pente étant la régression du z brut sur l'Elo mesurée
  // sur 192 équipes. L'écart val − att = le style (la version « nette du niveau », val résidualisée, a été écartée :
  // le PSG y paraissait petit, moins parlant pour comparer des équipes).
  // eloData : elo-clubs.json complet ({ equipes, moyennes_championnats }) ; sans « equipes » : pas d'attendu (att null).
  function polygone(teamId, league, eloData) {
    const t = league.find(x => x.team_id === teamId);
    if (!t) return null;
    const equipes = eloData && eloData.equipes;
    const eloDe = x => equipes && equipes[x.team_id] && equipes[x.team_id].elo;
    const avecElo = league.filter(x => ok(eloDe(x)));
    const eloMoy = avecElo.length >= 8 ? avecElo.reduce((a, x) => a + eloDe(x), 0) / avecElo.length : null;
    return POLY_AXES.map(ax => {
      const zs = ax.parts.map(([g, signe]) => zLigue(league, x => { const v = g(x); return ok(v) ? signe * v : null; }));
      const ids = league.map(x => x.team_id).filter(id => zs.every(m => m.has(id)));
      let val = null;
      if (ids.length >= 8 && ids.includes(teamId)) {
        const comp = zLigue(league.filter(x => ids.includes(x.team_id)), x => zs.reduce((a, m) => a + m.get(x.team_id), 0) / zs.length);
        val = note(comp.get(teamId));
      }
      const att = val == null || eloMoy == null || !ok(eloDe(t)) ? null : note(ax.pente * (eloDe(t) - eloMoy) / 100);
      let det = null; try { det = val == null ? null : ax.det(t); } catch { det = null; }
      let brut = null; try { brut = val == null ? null : ax.brut(t); } catch { brut = null; }
      return { key: ax.key, titre: ax.titre, unite: ax.unite, val, att, det, brut, fiabilite: FIABILITE[ax.key] };
    });
  }
  // ---- Stats pentagone (bandeau de la page d'un match, 2026-12-06 ; PERFORMANCE seule depuis le 2026-12-07) ----
  // 07/12 (article d'A. Hakim : séparer le style de la performance) : Technique = précision des passes + résistance au
  // pressing (− ballons perdus / passes), SANS la possession (style ; l'ancienne Technique était à 97 % la possession) ;
  // Physique = taux de duels gagnés au sol et dans les airs, au lieu du NOMBRE de duels gagnés corrigé de la possession
  // (mesure sur 192 équipes : l'ancien Physique n'avait aucun lien avec le niveau ni les points, r Elo +0,05, −0,11 à buts
  // égaux ; le taux : +0,40, +0,18 à buts égaux). Attaque, Défense, Forme inchangées.
  // Le « schéma » du polygone v1 gardé pour COMPARER LA VALEUR des deux équipes, en 5 axes façon PES (Vitesse retirée :
  // aucune donnée ; Stamina remplacée par Forme : ni minutes ni distance). Mêmes formules que le polygone v1 : note
  // 70 + 12 × z (moyenne des z pour deux composantes) + niveau de la ligue pour Attaque, Défense, Forme (Elo moyen du
  // championnat − 1672) × 3,6 / 4,1 / 6 points par 100 Elo -> comparable entre deux championnats ; Technique et Physique
  // restent relatives au championnat. Physique = duels gagnés par match, écart à l'attendu pour la possession.
  const PENTA_AXES = [
    { key: 'attaque', titre: 'Attaque', ligue: 3.6, parts: [parMatch('buts_pour'), x => x.tirs_cadres],
      det: x => `${un(x.buts_pour / x.matchs_joues)} buts et ${un(+x.tirs_cadres)} tirs cadrés par match` },
    { key: 'technique', titre: 'Technique', parts: [x => sa(x, 'passing accuracy'), x => { const r = div(sa(x, 'total losses of possession'), sa(x, 'total passes')); return r == null ? null : -r; }],
      det: x => `${Math.round(sa(x, 'passing accuracy'))} % de passes réussies, ${un(div(sa(x, 'total losses of possession'), mjSa(x)))} ballons perdus pour ${Math.round(div(sa(x, 'total passes'), mjSa(x)))} passes par match` },
    { key: 'defense', titre: 'Défense', ligue: 4.1, parts: [x => x.matchs_joues ? -x.buts_contre / x.matchs_joues : null],
      det: x => `${un(x.buts_contre / x.matchs_joues)} buts encaissés par match` },
    { key: 'physique', titre: 'Physique', parts: [tauxSol, tauxAerien],
      det: x => `${pc0(tauxSol(x))} des duels au sol et ${pc0(tauxAerien(x))} des duels aériens gagnés` },
    { key: 'forme', titre: 'Forme', ligue: 6, parts: [ptsForme], det: x => `${ptsForme(x)} pts sur les 5 derniers matchs` },
  ];
  const FIAB_PENTA = { attaque: 'buts marqués 57 %, tirs cadrés 65 % (mesurée)', technique: 'non mesurée', defense: '38 % (mesurée)',
    physique: 'non mesurée', forme: '~30 % (mesurée)' };
  function pentagone(teamId, league, eloData) {
    const t = league.find(x => x.team_id === teamId);
    if (!t) return null;
    const moyLigues = eloData && (eloData.moyennes_championnats || eloData);
    const eloLigue = moyLigues && moyLigues[t.championnat];
    const poss = x => x.possession_en_pourcentage;
    return PENTA_AXES.map(ax => {
      let parts = ax.parts, attendu = null;
      if (ax.selonPossession) {
        parts = ax.parts.map(g => {
          const pool = league.filter(x => ok(g(x)) && ok(poss(x)));
          if (pool.length < 8) return () => null;
          const f = fit(pool.map(x => +poss(x)), pool.map(x => +g(x)));
          if (ok(poss(t))) attendu = f.a + f.b * poss(t);
          return x => ok(g(x)) && ok(poss(x)) ? +g(x) - (f.a + f.b * poss(x)) : null;
        });
      }
      const zs = parts.map(g => zScore(t, league, g));
      const niveau = ax.ligue && eloLigue ? ax.ligue * (eloLigue - ELO_REF) / 100 : 0;
      const val = zs.some(z => z == null) ? null : Math.max(NOTE_MIN, Math.min(NOTE_MAX, Math.round(70 + 12 * zs.reduce((a, b) => a + b, 0) / zs.length + niveau)));
      let det = null; try { det = val == null ? null : ax.det(t, attendu); } catch { det = null; }
      return { key: ax.key, titre: ax.titre, val, det, fiabilite: FIAB_PENTA[ax.key], sansNiveau: !!ax.ligue && !eloLigue };
    });
  }
  function pentagoneHTML(home, away, pH, pA) {
    if (!pH && !pA) return '';
    const series = [{ scores: pH, cls: 'home', nom: home.equipe }, { scores: pA, cls: 'away', nom: away.equipe }];
    return `<div class="sj-penta"><div class="sj-penta-titre">Stats pentagone</div>${polygoneSVG(series, PENTA_AXES)}
      <div class="sj-poly-leg"><span class="home">■ ${esc(home.equipe)}</span><span class="away">■ ${esc(away.equipe)}</span></div>
      <div class="sj-penta-note">Performance seule (le style est dans la carte « Style de jeu »). Note de 40 à 99 façon PES, 70 = équipe moyenne de son
      championnat. Attaque (buts et tirs cadrés), Défense (buts encaissés) et Forme (points sur 5 matchs) tiennent compte du niveau du championnat ;
      Technique (précision des passes, ballons perdus par passe) et Physique (part des duels gagnés au sol et dans les airs) restent relatives au
      championnat. Survoler un point pour le détail.</div></div>`;
  }
  // ---- Bloc « Résultats et niveau » : la taille sortie du polygone ----
  // Mêmes notes qu'avant pour Attaque / Défense / Forme (70 + 12 × z + niveau de la ligue : Attaque 3,6, Défense 4,1,
  // Forme 6 points de note par 100 Elo de moyenne de championnat, référence 1672), plus l'Elo et son rang.
  const RES_AXES = [
    { key: 'attaque', titre: 'Attaque', ligue: 3.6, parts: [parMatch('buts_pour'), x => x.tirs_cadres],
      brut: x => `${un(x.buts_pour / x.matchs_joues)} buts / match`, det: x => `${un(x.buts_pour / x.matchs_joues)} buts et ${un(+x.tirs_cadres)} tirs cadrés par match` },
    { key: 'defense', titre: 'Défense', ligue: 4.1, parts: [x => x.matchs_joues ? -x.buts_contre / x.matchs_joues : null],
      brut: x => `${un(x.buts_contre / x.matchs_joues)} encaissés / match`, det: x => `${un(x.buts_contre / x.matchs_joues)} buts encaissés par match` },
    { key: 'forme', titre: 'Forme', ligue: 6, parts: [ptsForme], brut: x => `${ptsForme(x)} pts sur 5 matchs`, det: x => `${ptsForme(x)} pts sur les 5 derniers matchs` },
  ];
  function resultats(teamId, league, eloData) {
    const t = league.find(x => x.team_id === teamId);
    if (!t) return null;
    const moyLigues = eloData && (eloData.moyennes_championnats || eloData);
    const eloLigue = moyLigues && moyLigues[t.championnat];
    const lignes = RES_AXES.map(ax => {
      const zs = ax.parts.map(g => zScore(t, league, g));
      const niveau = eloLigue ? ax.ligue * (eloLigue - ELO_REF) / 100 : 0;
      const val = zs.some(z => z == null) ? null : Math.max(NOTE_MIN, Math.min(NOTE_MAX, Math.round(70 + 12 * zs.reduce((a, b) => a + b, 0) / zs.length + niveau)));
      let brut = null, det = null; try { brut = val == null ? null : ax.brut(t); det = val == null ? null : ax.det(t); } catch { /* donnée absente */ }
      return { key: ax.key, titre: ax.titre, val, brut, det, fiabilite: FIABILITE[ax.key] };
    });
    const equipes = eloData && eloData.equipes;
    const elo = equipes && equipes[t.team_id] && equipes[t.team_id].elo;
    let rangElo = null, nElo = null;
    if (elo) { const es = league.map(x => equipes[x.team_id] && equipes[x.team_id].elo).filter(Boolean); nElo = es.length; rangElo = 1 + es.filter(e => e > elo).length; }
    return { lignes, elo: elo || null, rangElo, nElo, eloLigue: eloLigue || null };
  }
  function resultatsHTML(series) {
    const S = series.filter(s => s.res);
    if (!S.length) return '';
    const tete = S.map(s => `<th class="${s.cls === 'away' ? 'away' : 'home'}">${esc(s.nom)}</th>`).join('');
    const niv = `<tr><td class="ax">Niveau<span class="u">Elo ClubElo · rang dans le championnat</span></td>${S.map(s =>
      `<td>${s.res.elo ? `<span class="n">${s.res.elo}</span><span class="b"> · ${s.res.rangElo}e / ${s.res.nElo}</span>` : '—'}</td>`).join('')}<td class="fi">—</td></tr>`;
    const lignes = RES_AXES.map((ax, i) => `<tr><td class="ax">${ax.titre}<span class="u">note · valeur</span></td>${S.map(s => { const a = s.res.lignes[i];
      return `<td title="${a.det ? esc(a.det) : ''}">${a.val == null ? '—' : `<span class="n ${s.cls === 'away' ? 'away' : 'home'}">${a.val}</span><span class="b"> · ${esc(a.brut)}</span>`}</td>`; }).join('')}`
      + `<td class="fi" title="Fiabilité : ${esc(FIABILITE[ax.key])}">${FIAB_COURT[ax.key]}</td></tr>`);
    return `<div class="sj-tab-wrap"><div class="sj-res-titre">Résultats et niveau</div><table class="sj-tab"><thead><tr><th>Ce que vaut l'équipe</th>${tete}`
      + `<th class="fi" title="Part des écarts entre équipes qui n'est pas du hasard, à ~13 matchs">Fiabilité<span class="u">signal</span></th></tr></thead><tbody>${niv}${lignes.join('')}</tbody></table></div>`;
  }
  // series : [{ scores: polygone(...), cls: 'home' | 'away' | 'seul', nom }]
  // series : [{ scores, cls, nom }] ; avec attendu: true -> contour en pointillés sans fond ni valeur affichée.
  // Pour le polygone de style, avecAttendu(series) ajoute la silhouette « attendu pour son niveau » de chaque équipe.
  function avecAttendu(series) {
    const att = series.filter(s => s.scores && s.scores.some(a => a.att != null)).map(s => ({
      scores: s.scores.map(a => ({ ...a, val: a.att, det: 'attendu pour son niveau' })), cls: s.cls, nom: s.nom + ' — attendu pour son niveau', attendu: true }));
    return att.concat(series);
  }
  function polygoneSVG(series, AX = POLY_AXES) {
    const W = 400, H = 300, cx = W / 2, cy = H / 2 + 4, R = 100, n = AX.length;
    const pt = (i, r) => { const a = -Math.PI / 2 + 2 * Math.PI * i / n; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; };
    const poly = r => AX.map((_, i) => pt(i, r).map(v => v.toFixed(1)).join(',')).join(' ');
    const COUL = { home: 'var(--green-primary)', away: 'var(--red)', seul: 'var(--green-primary)' };
    const coul = s => s.attendu && s.cls === 'seul' ? 'var(--text-muted)' : COUL[s.cls];
    let svg = `<svg viewBox="0 0 ${W} ${H}" class="sj-poly-svg" role="img" aria-label="Polygone : note de 40 à 99 sur ${n} axes">`;
    const rayon = v => R * Math.max((v - NOTE_MIN) / (100 - NOTE_MIN), 0.05);
    for (const r of [55, 70, 85, 100]) svg += `<polygon points="${poly(rayon(r))}" style="fill:none;stroke:var(--border);stroke-width:${r === 70 ? 1.6 : 1}${r === 70 ? ';stroke-dasharray:4 3' : ''}"/>`;
    AX.forEach((_, i) => { const [x, y] = pt(i, R); svg += `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" style="stroke:var(--border);stroke-width:1"/>`; });
    for (const s of series) {
      if (!s.scores) continue;
      if (s.scores.some(a => a.val == null) && s.attendu) continue;
      const pts = s.scores.map((a, i) => pt(i, rayon(a.val ?? NOTE_MIN)).map(v => v.toFixed(1)).join(',')).join(' ');
      svg += s.attendu
        ? `<polygon points="${pts}" style="fill:none;stroke:${coul(s)};stroke-width:1.6;stroke-dasharray:5 4;stroke-linejoin:round;opacity:0.9"/>`
        : `<polygon points="${pts}" style="fill:${coul(s)};fill-opacity:0.18;stroke:${coul(s)};stroke-width:2;stroke-linejoin:round"/>`;
      s.scores.forEach((a, i) => { if (a.val == null) return; const [x, y] = pt(i, rayon(a.val));
        svg += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${s.attendu ? 2 : 3}" style="fill:${coul(s)}"><title>${esc(s.nom)} — ${a.titre} : ${a.val}${a.det ? ' (' + esc(a.det) + ')' : ''}${a.fiabilite ? ' — fiabilité : ' + esc(a.fiabilite) : ''}</title></circle>`; });
    }
    AX.forEach((ax, i) => {
      const [x, y] = pt(i, R + 26), anchor = Math.abs(x - cx) < 5 ? 'middle' : x > cx ? 'start' : 'end';
      const vals = series.filter(s => s.scores && !s.attendu).map(s => { const v = s.scores[i].val;
        return `<tspan style="fill:${COUL[s.cls]};font-weight:600">${v == null ? '—' : Math.round(v)}</tspan>`; }).join('<tspan style="fill:var(--text-muted)"> · </tspan>');
      svg += `<text x="${x.toFixed(1)}" y="${(y - 6).toFixed(1)}" text-anchor="${anchor}" style="fill:var(--text-secondary);font-size:12px;font-weight:600">${ax.titre}</text>`;
      svg += `<text x="${x.toFixed(1)}" y="${(y + 9).toFixed(1)}" text-anchor="${anchor}" style="font-size:12px;font-family:'JetBrains Mono',monospace">${vals}</text>`;
    });
    return svg + '</svg>';
  }
  // Tableau sous le polygone (2026-12-06) : une ligne par axe, une colonne par équipe, « note · valeur brute ».
  // Les chiffres ne vont pas dans le SVG (400×300 : une 3e ligne de texte sortirait du cadre en haut et en bas).
  // series : comme polygoneSVG.
  function tableauPoly(series) {
    const S = series.filter(s => s.scores);
    if (!S.length) return '';
    const COUL = { home: 'home', away: 'away', seul: 'home' };
    if (S.length === 2) {
      // Page d'un match (demande du 2026-12-06) : domicile à gauche, axe au milieu (avec unité et fiabilité), extérieur
      // à droite ; cellules en miroir (la note côté bord extérieur).
      const cell = (s, i, cote) => { const a = s.scores[i];
        if (a.val == null) return `<td class="${cote}">—</td>`;
        const n = `<span class="n ${COUL[s.cls]}">${a.val}</span>${a.att != null ? `<span class="b"> (att. ${a.att})</span>` : ''}`, b = `<span class="b">${esc(a.brut ?? '—')}</span>`;
        return `<td class="${cote}" title="${a.det ? esc(a.det) : ''}">${cote === 'g' ? `${n}<span class="b"> · </span>${b}` : `${b}<span class="b"> · </span>${n}`}</td>`; };
      const lignes = POLY_AXES.map((ax, i) => `<tr>${cell(S[0], i, 'g')}<td class="mid">${ax.titre}<span class="u">${ax.unite}</span>`
        + `<span class="u fi-m${FIAB_COURT[ax.key] === 'non mesurée' ? ' nm' : ''}" title="Fiabilité : ${esc(FIABILITE[ax.key])}">fiabilité ${FIAB_COURT[ax.key]}</span></td>${cell(S[1], i, 'd')}</tr>`);
      return `<div class="sj-tab-wrap"><table class="sj-tab sj-tab-match"><thead><tr><th class="g ${COUL[S[0].cls]}">${esc(S[0].nom)}</th>`
        + `<th class="mid">Axe<span class="u">note (attendu) · valeur</span></th><th class="d ${COUL[S[1].cls]}">${esc(S[1].nom)}</th></tr></thead><tbody>${lignes.join('')}</tbody></table></div>`;
    }
    const tete = S.length > 1 ? S.map(s => `<th class="${COUL[s.cls]}">${esc(s.nom)}</th>`).join('') : `<th>${esc(S[0].nom)}</th>`;
    const lignes = POLY_AXES.map((ax, i) => `<tr><td class="ax">${ax.titre}<span class="u">${ax.unite}</span></td>${S.map(s => {
      const a = s.scores[i];
      return `<td title="${a.det ? esc(a.det) : ''}">${a.val == null ? '—' : `<span class="n ${COUL[s.cls]}">${a.val}</span>${a.att != null ? `<span class="b"> (att. ${a.att})</span>` : ''}<span class="b"> · ${esc(a.brut ?? '—')}</span>`}</td>`; }).join('')}<td class="fi${FIAB_COURT[ax.key] === 'non mesurée' ? ' nm' : ''}" title="Fiabilité : ${esc(FIABILITE[ax.key])}">${FIAB_COURT[ax.key]}</td></tr>`);
    return `<div class="sj-tab-wrap"><table class="sj-tab"><thead><tr><th>Axe <span class="u">note (attendu) · valeur</span></th>${tete}<th class="fi" title="Part des écarts entre équipes qui n'est pas du hasard, à ~13 matchs">Fiabilité<span class="u">signal</span></th></tr></thead><tbody>${lignes.join('')}</tbody></table></div>`;
  }
  const NOTE_POLY = 'Polygone « Style de jeu » : note de 40 à 99 façon PES, 70 = équipe moyenne de son championnat, +12 par écart-type (une grande équipe '
    + 'a un grand polygone). Dans le tableau, « att. » = ce qu\'on attend en moyenne d\'une équipe de son niveau (Elo ClubElo) dans ce championnat ; '
    + 'l\'écart entre la note et l\'attendu, c\'est le style. Création = tirs et passes menant à un tir par match ; Contrôle = possession, précision des passes et part des passes '
    + 'jouées dans le camp adverse ; Pressing = passes adverses par action défensive (plus bas = note plus haute) ; Duels = part des duels gagnés au sol '
    + 'et dans les airs ; Percussion = dribbles réussis ; Intensité = duels, récupérations et tacles réussis par match ; Côtés = centres par match '
    + '(corners compris) ; Discipline = fautes par tacle réussi ou interception (plus bas = note plus haute). Fiabilité de ces huit axes pas '
    + 'encore mesurée (instantanés hebdomadaires à venir).';

  // Carte pour un match (confrontation.html) : polygone superposé, tableau des notes, prose par équipe,
  // détail par axe replié.
  // teamLink(id, nom) fourni par la page.
  function carteMatch(home, away, profH, profA, teamLink, polyH, polyA) {
    const lien = t => teamLink ? teamLink(t.team_id, t.equipe) : esc(t.equipe);
    const axe = a => {
      if (!a || a.z == null) return `<div class="sj-axe"><div class="sj-axe-top"><span>${a ? a.ax.titre : ''}</span><span class="sj-det">—</span></div></div>`;
      const [mot, cls] = verdict(a.z);
      return `<div class="sj-axe">
        <div class="sj-axe-top"><span>${a.ax.titre}</span><span class="chip ${cls}">${mot}</span></div>
        <div class="sj-det">${a.details.map(d => `${d.label} <b>${d.val}</b> · attendu ${d.att}`).join('<br>')}</div>
      </div>`;
    };
    // Trois blocs, un rôle chacun (2026-12-06) : polygone (impression), tableau (chiffres), prose (conclusion).
    // Le détail par axe des commentaires (comparé à l'attendu pour le niveau) reste disponible, replié.
    const prose = (t, prof, cote) => `<div class="sj-team ${cote}">
        <div class="sj-name">${lien(t)}</div>
        ${proseHTML(prof)}
      </div>`;
    const detail = (t, prof, cote) => `<div class="sj-team ${cote}">
        <div class="sj-name">${esc(t.equipe)}</div>
        ${prof ? prof.axes.map(axe).join('') : '<div class="sj-det">Pas assez de données pour ce championnat.</div>'}
      </div>`;
    const estime = [[home, profH], [away, profA]].filter(([, p]) => p && p.eloEstime).map(([t]) => esc(t.equipe));
    const interLigues = home.championnat !== away.championnat;
    return `<div class="comparison-card style-jeu-card">
      <div class="card-title">Style de jeu</div>
      ${polyH || polyA ? `<div class="sj-poly">${polygoneSVG([{ scores: polyH, cls: 'home', nom: home.equipe }, { scores: polyA, cls: 'away', nom: away.equipe }])}
        <div class="sj-poly-leg"><span class="home">■ ${esc(home.equipe)}</span><span class="away">■ ${esc(away.equipe)}</span></div></div>` : ''}
      ${tableauPoly([{ scores: polyH, cls: 'home', nom: home.equipe }, { scores: polyA, cls: 'away', nom: away.equipe }])}
      <div class="sj-grid">${prose(home, profH, 'home')}${prose(away, profA, 'away')}</div>
      <details class="sj-more"><summary>Détail par axe (comparé à l'attendu pour son niveau)</summary>
        <div class="sj-grid">${detail(home, profH, 'home')}${detail(away, profA, 'away')}</div></details>
      <div class="style-note">${NOTE_POLY}<br>Commentaires : ${NOTE}${estime.length ? ` Sans Elo ClubElo (niveau estimé d'après les points par match) : ${estime.join(', ')}.` : ''}${interLigues ? ' <b>Championnats différents</b> : les notes du polygone de style sont relatives à chaque championnat ; pour comparer la valeur des deux équipes, voir les Stats pentagone du bandeau (niveau des ligues pris en compte).' : ''}</div>
    </div>`;
  }

  // Charge les deux championnats + l'Elo et renvoie { carte, pentagone } (HTML, null si rien à montrer).
  // supabaseGet(table, params) est celui de la page.
  async function chargerMatch(home, away, { supabaseGet, teamLink, maxAgeMs = 3 * 86400000 }) {
    const ligues = [...new Set([home.championnat, away.championnat])].filter(Boolean);
    if (!ligues.length) return { carte: null, pentagone: null };
    const [rows, eloData] = await Promise.all([
      supabaseGet('classements_foot', `championnat=in.(${ligues.map(l => encodeURIComponent(`"${l}"`)).join(',')})&select=${COLONNES}`),
      fetch('elo-clubs.json').then(r => r.ok ? r.json() : null).catch(() => null),
    ]);
    const fresh = t => !t.updated_at || Date.now() - Date.parse(t.updated_at) < maxAgeMs;
    const elo = (eloData && eloData.equipes) || {};
    const lg = t => rows.filter(x => x.championnat === t.championnat && (fresh(x) || x.team_id === t.team_id));
    return {
      carte: carteMatch(home, away, profil(home.team_id, lg(home), elo), profil(away.team_id, lg(away), elo), teamLink,
        polygone(home.team_id, lg(home), eloData), polygone(away.team_id, lg(away), eloData)),
      pentagone: pentagoneHTML(home, away, pentagone(home.team_id, lg(home), eloData), pentagone(away.team_id, lg(away), eloData)),
    };
  }
  async function chargerCarteMatch(home, away, opts) { return (await chargerMatch(home, away, opts)).carte; }

  root.StyleJeu = { AXES, POLY_AXES, COLONNES, profil, verdict, resume, choixTitre, redaction, phrase, proseHTML,
    TITRES_PAIRE, TITRES_POSITIF_SEUL, TITRES_NEGATIF_SEUL, SANS_SIGNATURE, PTS_PAR_BUT, NOTE, NOTE_POLY, polygone, polygoneSVG, avecAttendu, tableauPoly, carteMatch, chargerCarteMatch, chargerMatch, RES_AXES, resultats, resultatsHTML,
    PENTA_AXES, pentagone, pentagoneHTML };
})(typeof window !== 'undefined' ? window : globalThis);

// Auto-tests de la prose : `node style-jeu.js` (rien ne s'exécute dans le navigateur).
if (typeof module !== 'undefined' && typeof require !== 'undefined' && require.main === module) {
  const S = globalThis.StyleJeu;
  let ko = 0;
  const verif = (nom, cond, info) => { if (!cond) { ko++; console.log('ÉCHEC', nom, info ?? ''); } else console.log('ok  ', nom); };
  const ctxNeutre = { J: 13, matchsSaison: 34, conv: 0.3, convL: 0.3, tirsTot: 60, ratio: 5, rangRatioFaible: 10, nRatio: 18 };
  const mk = (zs, ctx = ctxNeutre) => ({ equipe: 'Testville', championnat: "Ligue 1 McDonald's", eloEstime: false, contexte: ctx,
    axes: Object.entries(zs).map(([k, z]) => { const ax = S.AXES.find(a => a.key === k);
      return { ax, z, details: ax.parts.map(pt => ({ label: pt.label, val: '4,3', att: '5,4', num: 4.3, attNum: 5.4, rang: 13, n: 18 })) }; }) });
  verif('paire présente -> titre de la paire', S.redaction(mk({ controle: 1.4, volume: -1.2 })).titre === 'ça ronronne');
  verif('paire absente -> repli sur l\'axe positif', S.redaction(mk({ intensite: 1.3, centres: -1.1 })).titre === 'ça tacle beaucoup');
  verif('négatif seul', S.redaction(mk({ volume: -1.3, controle: 0.2 })).titre === 'peine à cadrer');
  const sans = S.redaction(mk({ controle: 0.4, volume: -0.7 }));
  verif('aucun axe à |z| >= 1 -> pas de signature, pas de trait', sans.titre === S.SANS_SIGNATURE && sans.trait === null);
  verif('le plus fort |z| choisit la paire', S.redaction(mk({ percussion: 1.1, controle: -1.5, duels: 1.8 })).titre === 'le combat avant le jeu');
  verif('levier tirs cadrés converti en buts et points (1,1 x 30 % x 34 x 0,63 = 7 pts)',
    /11 buts et environ 7 points sur une saison de 34 matchs/.test(S.redaction(mk({ volume: -1.2 })).levier), S.redaction(mk({ volume: -1.2 })).levier);
  verif('levier hors tirs cadrés : pas de buts inventés', !/buts/.test(S.redaction(mk({ volume: 0.2, percussion: -0.8 })).levier || ''));
  verif('contexte neutre -> pas de ligne risque', S.redaction(mk({ controle: 1.4 })).risque === null);
  verif('réussite nettement au-dessus -> risque', /tient en partie à la réussite/.test(S.redaction(mk({ controle: 1.4 }, { ...ctxNeutre, conv: 0.45 })).risque || ''));
  verif('rapport tirs / but encaissé dans le quart le plus faible -> risque', /rapport le plus faible/.test(S.redaction(mk({ controle: 1.4 }, { ...ctxNeutre, rangRatioFaible: 3 })).risque || ''));
  // Toutes les combinaisons : formules interdites et règle de densité
  const keys = S.AXES.map(a => a.key); let interdits = 0, vides = [];
  for (const p of keys) for (const n of keys) for (const ctx of [ctxNeutre, { ...ctxNeutre, conv: 0.45 }, { ...ctxNeutre, rangRatioFaible: 1 }]) {
    if (p === n) continue;
    const tx = S.phrase(mk({ [p]: 1.5, [n]: -1.5 }, ctx)) + ' ' + S.redaction(mk({ [p]: 1.5, [n]: -1.5 }, ctx)).condense;
    if (/pressing|bloc haut|bloc bas|jeu direct/i.test(tx)) interdits++;
    tx.split(/(?<=\.)\s+/).forEach(ph => { if (!/\d/.test(ph) && !/Testville|Ligue 1/.test(ph)) vides.push(ph); });
  }
  verif('aucune formule interdite (pressing, bloc haut / bas, jeu direct)', interdits === 0, interdits);
  verif('chaque phrase contient un chiffre ou un nom propre', vides.length === 0, vides.slice(0, 3));
  verif('tous les titres de paire ont des clés d\'axes existantes', Object.keys(S.TITRES_PAIRE).every(k => k.split('|').every(a => keys.includes(a))));
  // ---- Polygone de style « brut + attendu » et Stats pentagone (branche polygone-jeu) ----
  const sa0 = { 'games played': 10, 'total shots': 120, 'key passes (attempt assists)': 90, 'possession percentage': 50, 'passing accuracy': 80,
    'total passes': 4000, 'successful passes opposition half': 1600, 'number of opposition passes': 3000, 'number of defensive actions': 300,
    'duels won': 500, 'duels lost': 500, 'aerial duels won': 150, 'aerial duels lost': 150, 'recoveries': 450, 'tackles won': 120,
    'interceptions': 90, 'total fouls conceded': 110, 'successful crosses & corners': 60, 'unsuccessful crosses & corners': 120,
    'total losses of possession': 1200 };
  const equipe = (i, delta = {}) => ({ team_id: 't' + i, championnat: 'L', matchs_joues: 10, dribbles_reussis: 8 + (delta.drib || 0),
    stats_avancees: Object.fromEntries(Object.entries(sa0).map(([k, v]) => [k, { total: v + ((delta[k] || 0)) }])) });
  const ligue = Array.from({ length: 12 }, (_, i) => equipe(i, { 'total shots': i * 5, 'possession percentage': i, drib: i % 3, 'recoveries': (i * 7) % 11,
    'number of defensive actions': i * 4, 'aerial duels won': i, 'duels won': i * 3, 'total fouls conceded': (i * 5) % 13, 'unsuccessful crosses & corners': i * 2 }));
  const eloL = { equipes: Object.fromEntries(ligue.map((t, i) => [t.team_id, { elo: 1600 + 10 * i }])), moyennes_championnats: { L: 1700 } };
  const P = S.polygone('t5', ligue, eloL);
  verif('style : 8 axes notés, entre 40 et 99, avec un attendu', P.length === 8 && P.every(a => a.val >= 40 && a.val <= 99 && a.att >= 40 && a.att <= 99), P.map(a => [a.val, a.att]));
  verif('style : titres attendus', P.map(a => a.titre).join() === 'Création,Côtés,Percussion,Contrôle,Pressing,Intensité,Duels,Discipline');
  const decale = { ...eloL, equipes: Object.fromEntries(Object.entries(eloL.equipes).map(([k, v]) => [k, { elo: v.elo + 300 }])) };
  verif('style : un décalage d\'Elo de tout le championnat ne change ni la note ni l\'attendu',
    JSON.stringify(S.polygone('t5', ligue, decale).map(a => [a.val, a.att])) === JSON.stringify(P.map(a => [a.val, a.att])));
  const plate = Array.from({ length: 10 }, (_, i) => equipe(i));
  verif('style : stats égales -> note brute 70 partout, quel que soit l\'Elo', S.polygone('t0', plate, eloL).every(a => a.val === 70));
  const faible = S.polygone('t0', plate, eloL), forte = S.polygone('t9', plate, eloL);
  verif('style : Elo plus élevé -> attendu plus haut (Création, Contrôle)', forte[0].att > faible[0].att && forte[3].att > faible[3].att, [faible[0].att, forte[0].att]);
  verif('style : équipe au niveau moyen -> attendu 70', S.polygone('t5', plate, { equipes: Object.fromEntries(plate.map(t => [t.team_id, { elo: 1700 }])) }).every(a => a.att === 70));
  verif('style : sans Elo -> pas d\'attendu inventé', S.polygone('t5', ligue, { moyennes_championnats: { L: 1700 } }).every(a => a.att == null));
  const sansSa = ligue.map(t => ({ ...t, stats_avancees: null }));
  verif('style : sans stats_avancees -> pas de note inventée (sauf Percussion, colonne de l\'onglet Stats)',
    S.polygone('t5', sansSa, eloL).filter(a => a.val != null).map(a => a.key).join() === 'percussion');
  verif('style : aucun mot interdit dans les détails générés', !S.polygone('t5', ligue, eloL).some(a => /pressing|bloc haut|bloc bas|jeu direct/i.test(a.det || '')));
  verif('style : silhouette attendu ajoutée avant la série réelle', S.avecAttendu([{ scores: P, cls: 'seul', nom: 'X' }]).map(s => !!s.attendu).join() === 'true,false');
  const lp = ligue.map((t, i) => ({ ...t, championnat: 'L', buts_pour: 10 + i, buts_contre: 12 - i, tirs_cadres: 3 + i / 4, possession_en_pourcentage: 45 + i,
    precision_passes_en_pourcentage: 78 + i / 2, duels_gagnes: 40 + (i % 4), forme_recente_championnat: i % 2 ? ['V', 'V', 'N', 'D', 'V'] : ['D', 'N', 'D', 'V', 'D'] }));
  const PE = S.pentagone('t11', lp, eloL);
  verif('pentagone : 5 axes Attaque, Technique, Défense, Physique, Forme', PE.map(a => a.titre).join() === 'Attaque,Technique,Défense,Physique,Forme');
  verif('pentagone : meilleure attaque / défense du championnat -> au-dessus de 70', PE[0].val > 70 && PE[2].val > 70, PE.map(a => a.val));
  const lpT = lp.map((t, i) => ({ ...t, stats_avancees: { ...t.stats_avancees, 'passing accuracy': { total: 75 + i }, 'total losses of possession': { total: 1500 - 40 * i },
    'aerial duels won': { total: 140 + 3 * i }, 'aerial duels lost': { total: 160 - 3 * i }, 'duels lost': { total: 500 - 3 * i } } }));  // taux au sol constant
  const PT = S.pentagone('t11', lpT, eloL);
  verif('pentagone : passes les plus précises et moins de ballons perdus -> Technique au-dessus de 70 ; plus de duels aériens gagnés -> Physique au-dessus de 70',
    PT[1].val > 70 && PT[3].val > 70, PT.map(a => a.val));
  verif('pentagone : la possession n\'entre plus dans Technique', JSON.stringify(S.pentagone('t11', lpT.map(t => ({ ...t, possession_en_pourcentage: 50, stats_avancees: { ...t.stats_avancees, 'possession percentage': { total: 50 } } })), eloL)[1])
    === JSON.stringify(PT[1]));
  const ligueForte = { moyennes_championnats: { L: 1872 } };
  verif('pentagone : +200 Elo de championnat -> +7 en Attaque, +8 en Défense, +12 en Forme ; Technique et Physique inchangées',
    S.pentagone('t11', lp, ligueForte).map((a, i) => a.val - S.pentagone('t11', lp, { moyennes_championnats: { L: 1672 } })[i].val).join() === '7,0,8,0,12',
    S.pentagone('t11', lp, ligueForte).map((a, i) => a.val - S.pentagone('t11', lp, { moyennes_championnats: { L: 1672 } })[i].val));
  verif('pentagone : SVG à 5 axes', (S.pentagoneHTML({ equipe: 'A' }, { equipe: 'B' }, PE, PE).match(/<line /g) || []).length === 5);
  const R = S.resultats('t5', ligue.map((t, i) => ({ ...t, buts_pour: 10 + i, buts_contre: 12 - i, tirs_cadres: 4, forme_recente_championnat: ['V', 'N', 'D', 'V', 'V'] })), eloL);
  verif('résultats : Attaque / Défense / Forme + Elo et rang', R.lignes.length === 3 && R.elo === 1650 && R.rangElo === 7 && R.nElo === 12, R);
  console.log(ko ? `${ko} ÉCHEC(S)` : 'Tous les tests passent.');
  process.exitCode = ko ? 1 : 0;
}
