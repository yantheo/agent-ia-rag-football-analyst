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
  const COLONNES = 'team_id,equipe,championnat,points,matchs_joues,updated_at,possession_en_pourcentage,precision_passes_en_pourcentage,dribbles_reussis,tirs_cadres,tacles_reussis,duels_gagnes,precision_centres_en_pourcentage,buts_pour,buts_contre,forme_recente_championnat';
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
    + 'Descriptif seulement : ces statistiques ne servent pas aux probabilités. Pressing, jeu direct ou bloc bas ne sont pas mesurables avec ces données. '
    + 'La qualité des centres (part de centres réussis) décrit l\'exécution, pas une façon de jouer : le nombre de centres, qui dirait si l\'équipe joue en largeur, n\'est pas disponible.';

  // ---- Polygone (2026-12-05, idée « hexagone PES ») ------------------------------------------
  // Six axes où PLUS GRAND = MIEUX, en NOTE façon PES (2026-12-05, remplace le rang 0-100 : « 0 » était mal lu) :
  //   note = 70 + 12 × z  (+ niveau de la ligue pour Attaque, Défense, Forme), bornée 40-99,
  //   z = écart à la moyenne de SON championnat en écarts-types (axe à deux composantes = moyenne des z).
  // Niveau de la ligue : Elo moyen du championnat (elo-clubs.json -> moyennes_championnats), référence 1672 =
  // moyenne des 10. Points de note par 100 Elo, tirés du modèle (100 Elo = ×1,25 sur les buts, moitié attaque /
  // moitié défense) et de la dispersion mesurée le 2026-12-05 (sd ln buts pour 0,37, contre 0,33, forme 3,7 pts) :
  // Attaque 3,6, Défense 4,1, Forme 6 (100 Elo ≈ +0,38 pt / match). Technique, Physique, Dribble = style, restent
  // relatifs à la ligue. Contrairement aux commentaires (écart à l'attendu pour le niveau), le polygone montre ce
  // que vaut l'équipe : une grande équipe a un grand polygone.
  // Écartés : vitesse (aucune donnée), collectif / endurance (pas de minutes de jeu), pressing / tacles et
  // discipline / cartons (plus grand ≠ meilleur ; cartons surtout du hasard à ~13 matchs).
  const parMatch = k => x => x.matchs_joues ? x[k] / x.matchs_joues : null;
  function ptsForme(x) {
    let f = x.forme_recente_championnat;
    if (typeof f === 'string') { try { f = JSON.parse(f); } catch { f = null; } }
    return Array.isArray(f) && f.length ? f.reduce((s, r) => s + (r === 'V' ? 3 : r === 'N' ? 1 : 0), 0) : null;
  }
  const un = v => v.toFixed(1).replace('.', ',');
  // Fiabilité = part des écarts entre équipes qui n'est pas du hasard, à ~13 matchs (tools/mesure_fiabilite_style.js,
  // branche donnees-reelles, 2026-12-05 : moitiés de saison sur football-data, 120 championnats-saisons). Technique,
  // Physique, Dribble : NON mesurées (football-data n'a ni possession, ni passes, ni duels, ni dribbles ; le calcul de
  // Poisson ne donne qu'un maximum). Affichée dans l'infobulle de chaque point ; mesure attendue grâce aux instantanés
  // hebdomadaires (donnees/classements/).
  const FIABILITE = {
    attaque: 'buts marqués 57 %, tirs cadrés 65 % (mesurée)', defense: '38 % (mesurée)', forme: '~30 % (mesurée)',
    technique: 'non mesurée', physique: 'non mesurée', dribble: 'non mesurée',
  };
  // Version courte pour la colonne du tableau. Pas de valeur inventée pour les axes non mesurés, et surtout pas 1 :
  // ce serait se dire le plus sûr des axes qu'on connaît le moins.
  const FIAB_COURT = { attaque: '57-65 %', defense: '38 %', forme: '~30 %', technique: 'non mesurée', physique: 'non mesurée', dribble: 'non mesurée' };
  const POLY_AXES = [
    { key: 'attaque', titre: 'Attaque', ligue: 3.6, parts: [parMatch('buts_pour'), x => x.tirs_cadres],
      unite: 'buts / match', brut: x => un(x.buts_pour / x.matchs_joues),
      det: x => `${un(x.buts_pour / x.matchs_joues)} buts et ${un(+x.tirs_cadres)} tirs cadrés par match` },
    { key: 'defense', titre: 'Défense', ligue: 4.1, parts: [x => x.matchs_joues ? -x.buts_contre / x.matchs_joues : null],
      unite: 'encaissés / match', brut: x => un(x.buts_contre / x.matchs_joues),
      det: x => `${un(x.buts_contre / x.matchs_joues)} buts encaissés par match` },
    { key: 'technique', titre: 'Technique', parts: [x => x.possession_en_pourcentage, x => x.precision_passes_en_pourcentage],
      unite: 'possession', brut: x => Math.round(x.possession_en_pourcentage) + ' %',
      det: x => `${Math.round(x.possession_en_pourcentage)} % de possession, ${Math.round(x.precision_passes_en_pourcentage)} % de passes réussies` },
    // Physique : duels gagnés = un NOMBRE par match (pas un %) ; une équipe qui a le ballon en dispute moins
    // (Leverkusen et Bayern derniers de Bundesliga, PSG 6/100 en L1). Rang de l'écart à l'attendu pour sa
    // possession (régression dans le championnat), pas du nombre brut. Mesure du 2026-12-05 : nombre brut vs
    // points / match = +0,02 en moyenne sur 10 championnats, vs possession = -0,11 (L1 -0,62).
    { key: 'physique', titre: 'Physique', parts: [x => x.duels_gagnes], selonPossession: true,
      unite: 'duels gagnés / match', brut: x => un(+x.duels_gagnes),
      det: (x, att) => `${un(+x.duels_gagnes)} duels gagnés par match${att != null ? ` (attendu ${un(att)} pour sa possession)` : ''}` },
    { key: 'dribble', titre: 'Dribble', parts: [x => x.dribbles_reussis], unite: 'dribbles / match', brut: x => un(+x.dribbles_reussis), det: x => `${un(+x.dribbles_reussis)} dribbles réussis par match` },
    { key: 'forme', titre: 'Forme', ligue: 6, parts: [ptsForme], unite: 'pts sur 5 matchs', brut: x => String(ptsForme(x)), det: x => `${ptsForme(x)} pts sur les 5 derniers matchs` },
  ];
  // Écart à la moyenne du championnat en écarts-types. null si la donnée manque ou si moins de 8 équipes l'ont.
  function zScore(t, league, get) {
    const v = get(t); if (!ok(v)) return null;
    const vals = league.map(get).filter(ok).map(Number);
    if (vals.length < 8) return null;
    const m = vals.reduce((a, b) => a + b, 0) / vals.length;
    const sd = Math.sqrt(vals.reduce((a, b) => a + (b - m) ** 2, 0) / vals.length);
    return sd ? (+v - m) / sd : 0;
  }
  const ELO_REF = 1672, NOTE_MIN = 40, NOTE_MAX = 99;
  // moyLigues : elo-clubs.json -> moyennes_championnats (absent : pas de correction de niveau, signalé par sansNiveau)
  // PONDÉRATION PAR LA FIABILITÉ — reportée (2026-12-05) tant que les six fiabilités ne sont pas mesurées (pondérer
  // trois axes sur six grossirait les trois autres sans raison). Quand elles le seront : note = 70 + 12 × z × √fiabilité,
  // et PAS × fiabilité. × fiabilité est la meilleure estimation du vrai trait de CHAQUE équipe (moyenne a posteriori
  // d'un modèle normal-normal), mais elle resserre la dispersion affichée sous la vraie : toutes les équipes
  // paraîtraient moyennes. √fiabilité garde la bonne dispersion entre équipes, et c'est elle qui compte pour comparer
  // des équipes. Ne pas « corriger » en × fiabilité.
  function polygone(teamId, league, moyLigues) {
    const t = league.find(x => x.team_id === teamId);
    if (!t) return null;
    const poss = x => x.possession_en_pourcentage;
    return POLY_AXES.map(ax => {
      let parts = ax.parts, attendu = null;
      if (ax.selonPossession) {
        // Écart à la droite (valeur ~ possession) ajustée sur les équipes du championnat
        parts = ax.parts.map(g => {
          const pool = league.filter(x => ok(g(x)) && ok(poss(x)));
          if (pool.length < 8) return () => null;
          const f = fit(pool.map(x => +poss(x)), pool.map(x => +g(x)));
          if (ok(poss(t))) attendu = f.a + f.b * poss(t);
          return x => ok(g(x)) && ok(poss(x)) ? +g(x) - (f.a + f.b * poss(x)) : null;
        });
      }
      const zs = parts.map(g => zScore(t, league, g));
      const eloLigue = moyLigues && moyLigues[t.championnat];
      const niveau = ax.ligue && eloLigue ? ax.ligue * (eloLigue - ELO_REF) / 100 : 0;
      const val = zs.some(x => x == null) ? null
        : Math.max(NOTE_MIN, Math.min(NOTE_MAX, Math.round(70 + 12 * zs.reduce((a, b) => a + b, 0) / zs.length + niveau)));
      let det = null; try { det = val == null ? null : ax.det(t, attendu); } catch { det = null; }
      let brut = null; try { brut = val == null ? null : ax.brut(t); } catch { brut = null; }
      return { key: ax.key, titre: ax.titre, unite: ax.unite, val, det, brut, fiabilite: FIABILITE[ax.key], sansNiveau: !!ax.ligue && !eloLigue };
    });
  }
  // series : [{ scores: polygone(...), cls: 'home' | 'away' | 'seul', nom }]
  function polygoneSVG(series) {
    const W = 400, H = 300, cx = W / 2, cy = H / 2 + 4, R = 100, n = POLY_AXES.length;
    const pt = (i, r) => { const a = -Math.PI / 2 + 2 * Math.PI * i / n; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; };
    const poly = r => POLY_AXES.map((_, i) => pt(i, r).map(v => v.toFixed(1)).join(',')).join(' ');
    const COUL = { home: 'var(--green-primary)', away: 'var(--red)', seul: 'var(--green-primary)' };
    let svg = `<svg viewBox="0 0 ${W} ${H}" class="sj-poly-svg" role="img" aria-label="Polygone : note de 40 à 99 sur six axes">`;
    const rayon = v => R * Math.max((v - NOTE_MIN) / (100 - NOTE_MIN), 0.05);
    for (const r of [55, 70, 85, 100]) svg += `<polygon points="${poly(rayon(r))}" style="fill:none;stroke:var(--border);stroke-width:${r === 70 ? 1.6 : 1}${r === 70 ? ';stroke-dasharray:4 3' : ''}"/>`;
    POLY_AXES.forEach((_, i) => { const [x, y] = pt(i, R); svg += `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" style="stroke:var(--border);stroke-width:1"/>`; });
    for (const s of series) {
      if (!s.scores) continue;
      const pts = s.scores.map((a, i) => pt(i, rayon(a.val ?? NOTE_MIN)).map(v => v.toFixed(1)).join(',')).join(' ');
      svg += `<polygon points="${pts}" style="fill:${COUL[s.cls]};fill-opacity:0.18;stroke:${COUL[s.cls]};stroke-width:2;stroke-linejoin:round"/>`;
      s.scores.forEach((a, i) => { if (a.val == null) return; const [x, y] = pt(i, rayon(a.val));
        svg += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3" style="fill:${COUL[s.cls]}"><title>${esc(s.nom)} — ${a.titre} : ${a.val}${a.det ? ' (' + esc(a.det) + ')' : ''}${a.fiabilite ? ' — fiabilité : ' + esc(a.fiabilite) : ''}</title></circle>`; });
    }
    POLY_AXES.forEach((ax, i) => {
      const [x, y] = pt(i, R + 26), anchor = Math.abs(x - cx) < 5 ? 'middle' : x > cx ? 'start' : 'end';
      const vals = series.filter(s => s.scores).map(s => { const v = s.scores[i].val;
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
        const n = `<span class="n ${COUL[s.cls]}">${a.val}</span>`, b = `<span class="b">${esc(a.brut ?? '—')}</span>`;
        return `<td class="${cote}" title="${a.det ? esc(a.det) : ''}">${cote === 'g' ? `${n}<span class="b"> · </span>${b}` : `${b}<span class="b"> · </span>${n}`}</td>`; };
      const lignes = POLY_AXES.map((ax, i) => `<tr>${cell(S[0], i, 'g')}<td class="mid">${ax.titre}<span class="u">${ax.unite}</span>`
        + `<span class="u fi-m${FIAB_COURT[ax.key] === 'non mesurée' ? ' nm' : ''}" title="Fiabilité : ${esc(FIABILITE[ax.key])}">fiabilité ${FIAB_COURT[ax.key]}</span></td>${cell(S[1], i, 'd')}</tr>`);
      return `<div class="sj-tab-wrap"><table class="sj-tab sj-tab-match"><thead><tr><th class="g ${COUL[S[0].cls]}">${esc(S[0].nom)}</th>`
        + `<th class="mid">Axe<span class="u">note · valeur</span></th><th class="d ${COUL[S[1].cls]}">${esc(S[1].nom)}</th></tr></thead><tbody>${lignes.join('')}</tbody></table></div>`;
    }
    const tete = S.length > 1 ? S.map(s => `<th class="${COUL[s.cls]}">${esc(s.nom)}</th>`).join('') : `<th>${esc(S[0].nom)}</th>`;
    const lignes = POLY_AXES.map((ax, i) => `<tr><td class="ax">${ax.titre}<span class="u">${ax.unite}</span></td>${S.map(s => {
      const a = s.scores[i];
      return `<td title="${a.det ? esc(a.det) : ''}">${a.val == null ? '—' : `<span class="n ${COUL[s.cls]}">${a.val}</span><span class="b"> · ${esc(a.brut ?? '—')}</span>`}</td>`; }).join('')}<td class="fi${FIAB_COURT[ax.key] === 'non mesurée' ? ' nm' : ''}" title="Fiabilité : ${esc(FIABILITE[ax.key])}">${FIAB_COURT[ax.key]}</td></tr>`);
    return `<div class="sj-tab-wrap"><table class="sj-tab"><thead><tr><th>Axe <span class="u">note · valeur</span></th>${tete}<th class="fi" title="Part des écarts entre équipes qui n'est pas du hasard, à ~13 matchs">Fiabilité<span class="u">signal</span></th></tr></thead><tbody>${lignes.join('')}</tbody></table></div>`;
  }
  const NOTE_POLY = 'Polygone : note de 40 à 99 façon PES (plus grand = mieux). 70 = équipe moyenne de son championnat (pointillés), +12 par écart-type. '
    + 'Attaque, Défense et Forme tiennent compte du niveau du championnat (Elo moyen) : un 75 de Premier League vaut plus qu\'un 75 de Ligue 2 ; Technique, Physique et Dribble restent relatifs au championnat. '
    + 'Attaque = buts et tirs cadrés par match, Défense = buts encaissés, Technique = possession et passes, Physique = duels gagnés compte tenu de la possession (avoir le ballon en fait disputer moins), Dribble = dribbles réussis, Forme = points sur les 5 derniers matchs. Survoler un point pour le détail et la fiabilité de l\'axe (part des écarts entre équipes qui n\'est pas du hasard : Forme ~30 %, Défense 38 % ; Technique, Physique et Dribble pas encore mesurées).';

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
        ${proseHTML(prof, { plie: true })}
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
      <div class="style-note">${NOTE_POLY}<br>Commentaires : ${NOTE}${estime.length ? ` Sans Elo ClubElo (niveau estimé d'après les points par match) : ${estime.join(', ')}.` : ''}${interLigues ? ' <b>Championnats différents</b> : Attaque, Défense et Forme se comparent (niveau des ligues pris en compte) ; Technique, Physique et Dribble restent relatifs à chaque championnat.' : ''}</div>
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
    const lg = t => rows.filter(x => x.championnat === t.championnat && (fresh(x) || x.team_id === t.team_id));
    return carteMatch(home, away, profil(home.team_id, lg(home), elo), profil(away.team_id, lg(away), elo), teamLink,
      polygone(home.team_id, lg(home), eloData && eloData.moyennes_championnats),
      polygone(away.team_id, lg(away), eloData && eloData.moyennes_championnats));
  }

  root.StyleJeu = { AXES, POLY_AXES, COLONNES, profil, verdict, resume, choixTitre, redaction, phrase, proseHTML,
    TITRES_PAIRE, TITRES_POSITIF_SEUL, TITRES_NEGATIF_SEUL, SANS_SIGNATURE, PTS_PAR_BUT, NOTE, NOTE_POLY, polygone, polygoneSVG, tableauPoly, carteMatch, chargerCarteMatch };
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
  console.log(ko ? `${ko} ÉCHEC(S)` : 'Tous les tests passent.');
  process.exitCode = ko ? 1 : 0;
}
