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
  // (2026-12-07) Les 6 anciens axes de commentaires (AXES) sont remplacés par les 8 axes du polygone (POLY_AXES).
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
    // Réussite par tir (tous les tirs, stats_avancees) pour le levier « Création » ; null si les données manquent.
    const lgT = lg.filter(x => ok(tirsM(x)));
    const convTirL = lgT.length >= 8 ? lgT.reduce((a, x) => a + +x.buts_pour, 0) / lgT.reduce((a, x) => a + tirsM(x) * +x.matchs_joues, 0) : null;
    return { J, matchsSaison: 2 * (league.length - 1), conv: tirsTot(t) ? +t.buts_pour / tirsTot(t) : null, convL, convTirL,
      tirsTot: tirsTot(t), ratio: ratio(t), rangRatioFaible: 1 + lg.filter(x => ratio(x) < ratio(t)).length, nRatio: lg.length };
  }

  // teamId : équipe à décrire ; league : lignes classements_foot de SON championnat (fraîches) ;
  // eloBrut : elo-clubs.json -> .equipes. Renvoie null si pas assez de données.
  // 2026-12-07 : la prose et le « Détail par axe » s'appuient sur les 8 AXES DU POLYGONE (POLY_AXES), plus sur les 6
  // anciens axes de commentaires (contrôle, percussion, tirs cadrés, tacles, nombre de duels, qualité des centres), qui
  // contredisaient le dessin (Reims « pas de signature » avec Discipline 98 pour 71 attendus). Pour chaque axe : note
  // (val) et attendu pour le niveau (att) du polygone ; z = (val − att) rapporté à l'écart-type de ces écarts dans le
  // championnat (même seuil qu'avant : |z| >= 1 = marqué). Équipe sans Elo : écart à 70 (eloEstime).
  function profil(teamId, league, eloBrut) {
    const t = league.find(x => x.team_id === teamId);
    if (!t) return null;
    // Garde-fou : Elo impossibles (instantané du 2026-11-02 : Lorient 157…) ignorés.
    const equipes = Object.fromEntries(Object.entries(eloBrut || {}).filter(([, v]) => v && v.elo > 1000 && v.elo < 2500));
    const polys = new Map(league.map(x => [x.team_id, polygone(x.team_id, league, { equipes })]));
    const pt = polys.get(teamId);
    if (!pt || pt.every(a => a.val == null)) return null;
    const axes = POLY_AXES.map((ax, i) => {
      const ecart = p => p && p[i].val != null ? p[i].val - (p[i].att != null ? p[i].att : 70) : null;
      const ecarts = [...polys.values()].map(ecart).filter(v => v != null);
      if (ecarts.length < 8) return null; // données absentes dans ce championnat : axe masqué
      const a = pt[i];
      if (a.val == null) return { ax, z: null };
      const m = mediane(ecarts), sd = echelleRobuste(ecarts) || 1; // robuste, comme le polygone (2026-12-08)
      const vals = [...polys.values()].map(p => p && p[i].val).filter(v => v != null);
      return { ax, z: (ecart(pt) - m) / sd, val: a.val, att: a.att, brut: a.brut, det: a.det,
        valeur: a.brut != null ? VALEUR[ax.key](a) : null, rang: 1 + vals.filter(v => v > a.val).length, n: vals.length };
    }).filter(Boolean);
    // Levier « tirs » : attendu en tirs par match pour son niveau (régression dans le championnat sur l'Elo).
    const avecTirs = league.filter(x => equipes[x.team_id] && ok(tirsM(x)));
    let tirsAttendus = null;
    if (avecTirs.length >= 8 && equipes[teamId]) {
      const g = fit(avecTirs.map(x => equipes[x.team_id].elo), avecTirs.map(x => tirsM(x)));
      tirsAttendus = g.a + g.b * equipes[teamId].elo;
    }
    return { axes, eloEstime: !equipes[teamId], equipe: t.equipe, championnat: t.championnat,
      contexte: contexte(t, league), tirs: ok(tirsM(t)) ? tirsM(t) : null, tirsAttendus };
  }

  const verdict = z => z == null ? null : z >= 1 ? ['nettement au-dessus', ''] : z >= 0.5 ? ['au-dessus', ''] : z <= -1 ? ['nettement en dessous', 'neg'] : z <= -0.5 ? ['en dessous', 'neg'] : ['dans la norme', 'warn'];
  // Résumé court (compatibilité ; la carte utilise la prose ci-dessous).
  const PHRASES = {
    creation: ['se crée beaucoup d\'occasions pour son niveau', 'se crée peu d\'occasions pour son niveau'],
    cotes: ['centre beaucoup', 'centre peu'],
    percussion: ['fait beaucoup de différences balle au pied', 'dribble peu'],
    controle: ['garde le ballon plus que son niveau ne le laisse attendre', 'laisse le ballon plus que son niveau ne le laisse attendre'],
    pressing: ['laisse peu de passes à l\'adversaire avant d\'intervenir', 'laisse beaucoup de passes à l\'adversaire avant d\'intervenir'],
    intensite: ['se bat sur chaque ballon', 'dispute peu de duels'],
    duels: ['gagne ses duels', 'perd beaucoup de duels'],
    discipline: ['défend proprement', 'commet beaucoup de fautes'],
  };
  function resume(nom, prof) {
    if (!prof) return 'Pas assez de données pour ce championnat.';
    const marques = prof.axes.filter(a => a.z != null && Math.abs(a.z) >= 1).sort((a, b) => Math.abs(b.z) - Math.abs(a.z));
    return marques.length
      ? `${esc(nom)} ${(l => l.length > 1 ? l.slice(0, -1).join(', ') + ' et ' + l[l.length - 1] : l[0])(marques.map(a => PHRASES[a.ax.key][a.z > 0 ? 0 : 1]))}.`
      : `Pas de trait marqué : sur tous les axes, ${esc(nom)} joue comme on l'attend d'une équipe de son niveau dans ce championnat.`;
  }
  // ---- Prose « commentateur » (2026-12-06, sur les 8 axes du polygone depuis le 2026-12-07) -------------------
  // Le CODE choisit chaque formule à partir des z (leçon de l'agent v10 : une décision laissée au libre choix d'un
  // rédacteur dérive). Rien n'est généré librement. Règle de densité (v10c) : chaque phrase contient un chiffre ou un
  // nom propre. INTERDIT dans toutes les formules : « pressing », « bloc haut », « bloc bas », « jeu direct » (l'axe
  // Pressing est un ratio, il ne dit rien d'une intention tactique). Testé par `node style-jeu.js`.
  // Sortie : StyleJeu.phrase(prof) = texte brut (payload n8n, mission séparée) ; proseHTML(prof) = carte. Une seule source.
  const TITRES_PAIRE = {
    'controle|creation': 'ça ronronne',
    'creation|controle': 'direct et tranchant',
    'controle|percussion': 'le ballon sans le déséquilibre',
    'percussion|controle': 'tout par les individualités',
    'intensite|controle': 'le combat avant le jeu',
    'creation|duels': 'dangereux mais tendre',
    'cotes|controle': 'tout par les ailes',
    'controle|cotes': 'le jeu par l\'axe',
    'intensite|discipline': 'engagé jusqu\'à la faute',
    'discipline|intensite': 'propre mais peu engagé',
    'pressing|controle': 'sur l\'adversaire plus que sur le ballon',
    'controle|pressing': 'le ballon plutôt que la reconquête',
    'cotes|creation': 'beaucoup de centres, peu de tirs',
    'creation|cotes': 'dangereux sans passer par les ailes',
    'discipline|duels': 'propre mais tendre',
    'duels|discipline': 'gagne ses duels, quitte à faire faute',
  };
  const TITRES_POSITIF_SEUL = {
    creation: 'attaque productive', cotes: 'ça centre beaucoup', percussion: 'beaucoup de déséquilibres',
    controle: 'maîtrise au-dessus de son rang', pressing: 'ça intervient vite', intensite: 'ça se bat sur chaque ballon',
    duels: 'ça gagne ses duels', discipline: 'ça défend proprement',
  };
  const TITRES_NEGATIF_SEUL = {
    creation: 'peine à se créer des occasions', cotes: 'peu de centres', percussion: 'peu de dribbles',
    controle: 'joue sans le ballon', pressing: 'laisse jouer l\'adversaire', intensite: 'peu de duels disputés',
    duels: 'tendre dans les duels', discipline: 'beaucoup de fautes',
  };
  const SANS_SIGNATURE = 'pas de signature marquée';
  // Points gagnés par but de différence sur une saison : 0,63 (±0,007), régression points ~ différence de buts sur
  // 2 159 équipes-saisons football-data 2014/15 -> 2024/25 (2026-12-06).
  const PTS_PAR_BUT = 0.63;
  // Seuil de la ligne « réussite » : conversion au-dessus de celle du championnat de plus de 1,5 erreur-type binomiale.
  const SEUIL_REUSSITE = 1.5;
  const LIGUE_COURTE = { "Ligue 1 McDonald's": 'Ligue 1', 'Liga Portugal Betclic': 'Liga Portugal' };
  const nomLigue = c => LIGUE_COURTE[c] || c;
  const de = L => (/^[AEIOUÉÈ]/i.test(L) ? "d'" : 'de ') + L; // « d'Eredivisie », « de Ligue 1 »
  const ord = r => r === 1 ? '1er' : r + 'e';
  const nb = (v, d = 1) => v.toFixed(d).replace('.', ',');
  const pct = v => Math.round(100 * v) + ' %';
  // Par axe : ce que mesure le rang (« 3e de Ligue 1 aux centres ») et la valeur brute avec son unité.
  const RANG_LIB = { creation: 'au volume de tirs', cotes: 'aux centres', percussion: 'aux dribbles réussis', controle: 'au contrôle du ballon',
    pressing: 'aux interventions sur les passes adverses', intensite: 'aux duels disputés', duels: 'à la part de duels gagnés', discipline: 'à la propreté défensive' };
  const VALEUR = {
    creation: a => `${a.brut} tirs par match`, cotes: a => `${a.brut} centres et corners par match`,
    percussion: a => `${a.brut} dribbles réussis par match`, controle: a => `${a.brut} de possession`,
    pressing: a => `${a.brut} passes adverses par action défensive`, intensite: a => `${a.brut} duels par match`,
    duels: a => `${a.brut.replace(' / ', ' au sol, ')} dans les airs`, discipline: a => `${a.brut} faute par tacle réussi ou interception`,
  };
  const OUVERTURE = {
    creation: n => `${n} se crée beaucoup d'occasions`, cotes: n => `${n} attaque par les côtés`,
    percussion: n => `${n} fait des différences balle au pied`, controle: n => `Le ballon, ${n} l'a`,
    pressing: n => `${n} intervient vite sur les passes adverses`, intensite: n => `${n} se bat sur chaque ballon`,
    duels: n => `${n} ne lâche rien au contact`, discipline: n => `${n} défend proprement`,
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
    let trait = null, condense;
    // (07/12, refonte UX) la note et l'attendu ne sont plus répétés dans le texte : le badge d'écart du tableau les montre.
    const posPhrase = a => `${OUVERTURE[a.ax.key](nom)} : ${ord(a.rang)} ${de(L)} ${RANG_LIB[a.ax.key]}, ${VALEUR[a.ax.key](a)}.`;
    const negPhrase = (a, avecPos) => avecPos
      ? `En revanche, ${ord(a.rang)} ${RANG_LIB[a.ax.key]} : ${VALEUR[a.ax.key](a)}.`
      : `${nom} n'est que ${ord(a.rang)} ${de(L)} ${RANG_LIB[a.ax.key]} : ${VALEUR[a.ax.key](a)}.`;
    if (pos && neg) {
      trait = `${posPhrase(pos)} ${negPhrase(neg, true)}`;
      condense = `${ord(pos.rang)} ${RANG_LIB[pos.ax.key]}, ${ord(neg.rang)} ${RANG_LIB[neg.ax.key]}`;
    } else if (pos) {
      trait = posPhrase(pos);
      condense = `${ord(pos.rang)} ${de(L)} ${RANG_LIB[pos.ax.key]}`;
    } else if (neg) {
      trait = negPhrase(neg, false);
      condense = `${ord(neg.rang)} ${de(L)} ${RANG_LIB[neg.ax.key]}, sous son niveau`;
    } else condense = `joue comme une équipe de son niveau en ${L}`;
    // Levier : l'axe au z le plus bas (<= -0,5). Conversion en buts puis en points SEULEMENT pour les tirs (Création) :
    // tirs manquants pour son niveau × réussite du championnat par tir × matchs de la saison × 0,63 pt / but. Aucun
    // lien mesuré entre les autres axes et les buts -> pas de buts inventés, seulement la note et l'attendu.
    let levier = null;
    const bas = prof.axes.filter(a => a.z != null && a.z <= -0.5).sort((a, b) => a.z - b.z)[0];
    if (bas) {
      if (bas.ax.key === 'creation' && ctx && ctx.convTirL && prof.tirsAttendus != null && prof.tirs != null && prof.tirsAttendus > prof.tirs) {
        const ecart = prof.tirsAttendus - prof.tirs, buts = ecart * ctx.convTirL * ctx.matchsSaison;
        levier = `${nb(ecart)} ${ecart >= 2 ? 'tirs' : 'tir'} de plus par match pour coller à son niveau. À la réussite moyenne ${de(L)} (${pct(ctx.convTirL)} des tirs), c'est ${nb(buts, 0)} buts et environ ${Math.round(buts * PTS_PAR_BUT)} points sur une saison de ${ctx.matchsSaison} matchs.`;
      } else if (bas !== neg && bas.att != null) { const v = VALEUR[bas.ax.key](bas); levier = `${v[0].toUpperCase() + v.slice(1)}, ${ord(bas.rang)} ${de(L)}, sous ce qu'on attend à son niveau.`; }
      // (la mesure, pas le nom de l'axe : « Pressing » ne doit jamais apparaître dans la prose)
      // (axe déjà décrit dans le trait : ligne omise, elle répéterait les mêmes chiffres)
    }
    // Point fort (08/12, demande de l'utilisateur) : le pendant de « Ce qui manque ». L'axe du Style de jeu où l'équipe est
    // le MIEUX CLASSÉE dans son championnat (tiers supérieur), hors axes déjà décrits dans le trait et hors axes nettement
    // sous son niveau (z <= -0,5 : ce ne serait pas un point fort). Phrase : la mesure et le rang, puis la situation par
    // rapport à son niveau. Conversion en buts / points SEULEMENT pour les tirs (Création), comme le levier.
    let atout = null;
    const dejaDit = new Set([pos, neg].filter(Boolean).map(a => a.ax.key));
    const forts = prof.axes.filter(a => a.z != null && a.rang != null && a.n && a.rang <= Math.ceil(a.n / 3) && a.z > -0.5 && !dejaDit.has(a.ax.key))
      .sort((a, b) => a.rang - b.rang || b.z - a.z);
    const fort = forts[0];
    if (fort) {
      const v = VALEUR[fort.ax.key](fort), debut = `${v[0].toUpperCase() + v.slice(1)}, ${ord(fort.rang)} ${de(L)}`;
      if (fort.ax.key === 'creation' && ctx && ctx.convTirL && prof.tirsAttendus != null && prof.tirs != null && prof.tirs - prof.tirsAttendus >= 0.5) {
        const ecart = prof.tirs - prof.tirsAttendus, buts = ecart * ctx.convTirL * ctx.matchsSaison;
        atout = `${debut} : ${nb(ecart)} ${ecart >= 2 ? 'tirs' : 'tir'} de plus par match que ce qu'on attend à son niveau. À la réussite moyenne ${de(L)} (${pct(ctx.convTirL)} des tirs), c'est ${nb(buts, 0)} buts et environ ${Math.round(buts * PTS_PAR_BUT)} points de plus sur une saison de ${ctx.matchsSaison} matchs.`;
      } else atout = `${debut}, ${fort.z >= 0.5 ? 'au-dessus de ce qu\'on attend' : 'à la hauteur de ce qu\'on attend'} à son niveau.`;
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
    return { titre, titreComplet, trait, condense, atout, levier, risque };
  }
  // Texte brut (payload n8n à venir). null si pas de profil.
  function phrase(prof) {
    const r = redaction(prof);
    if (!r) return null;
    return [`${r.titreComplet}.`, r.trait, r.atout && `Point fort : ${r.atout}`, r.levier && `Ce qui manque : ${r.levier}`, r.risque && `Ce qui inquiète : ${r.risque}`].filter(Boolean).join(' ');
  }
  // HTML de la prose. plie = true (page d'un match) : titre + trait condensé sur une ligne, le reste derrière « Déplier ».
  function proseHTML(prof, { plie = false } = {}) {
    const r = redaction(prof);
    if (!r) return '<div class="sj-sum">Pas assez de données pour ce championnat.</div>';
    const corps = [r.trait && `<p>${esc(r.trait)}</p>`, r.atout && `<p><b>Point fort</b> — ${esc(r.atout)}</p>`, r.levier && `<p><b>Ce qui manque</b> — ${esc(r.levier)}</p>`,
      r.risque && `<p><b>Ce qui inquiète</b> — ${esc(r.risque)}</p>`].filter(Boolean).join('');
    if (plie) return `<div class="sj-sum"><b>${esc(r.titreComplet)}</b> — ${esc(r.condense)}.</div>${corps ? `<details class="sj-deplier"><summary>Déplier</summary>${corps}</details>` : ''}`;
    return `<div class="sj-sum"><div class="sj-titre">${esc(r.titreComplet)}</div>${corps || `<p>${esc(r.condense[0].toUpperCase() + r.condense.slice(1))}.</p>`}</div>`;
  }
  // (07/12) L'ancienne note des commentaires est fusionnée dans COMMENT_LIRE (plus bas).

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
  // pente = note de l'axe (en unités de 12 pts, soit un « écart ») par 100 Elo, Elo centré dans le championnat ; sert à
  // l'attendu « pour son niveau » : att = noteDouce(pente × (Elo − Elo moyen du championnat) / 100).
  // LA PENTE DÉPEND DE L'ÉCHELLE DE LA NOTE. Tout changement de l'échelle (zLigueRobuste, noteDouce, 70 + 12 z) ou d'un axe
  // impose de la REMESURER (pas de la convertir) : `node tools/recaler_pentes_style.js`, qui donne aussi la corrélation
  // résiduelle championnat par championnat. Historique : 06/12, z à l'écart-type (tools/mesure_dimensions_style.py) ;
  // 08/12, remesurée sur la note affichée après le passage à la MAD + compression douce (192 équipes). Le résidu global
  // (note − attendu) est alors décorrélé de l'Elo PAR CONSTRUCTION (moindres carrés) : ce n'est pas une preuve. La preuve
  // est le contrôle par championnat : 3 cases sur 80 (8 axes × 10 championnats) au-delà du seuil de bruit, pour ~4
  // attendues par hasard. Mesurée sur le z brut, la pente sur-corrigeait (les z extrêmes de la MAD pèsent dans la
  // régression, la note les comprime : Duels −0,14).
  // Pente globale = point d'appui du rétrécissement par championnat (PENTES_CHAMP, plus bas).
  // Pente de l'attendu PAR CHAMPIONNAT, RÉTRÉCIE vers la pente globale, pour les 8 axes (2026-12-08 ; Centres d'abord,
  // généralisé le même jour). b* = w × b_championnat + (1 − w) × b_global, w = τ² / (τ² + se²), τ² = variance observée des
  // pentes des 10 championnats − bruit moyen (0 si négatif). Le rétrécissement fait en continu le travail d'un test de
  // significativité : un axe homogène retombe sur la pente globale (τ² = 0 aujourd'hui pour Dribbles, Possession,
  // Pressing, Duels : tables identiques à la pente globale ; Création K = bruit / τ² 11, Intensité 37 : quasi globales ;
  // Discipline K 2,4 ; Centres 0,8). Un axe qui deviendrait hétérogène (Duels est le candidat le plus probable) recevra des
  // pentes locales au prochain recalage, sans changer le code. Tables générées par `node tools/recaler_pentes_style.js --code`
  // (192 équipes, 08/12) ; à régénérer avec les pentes globales (même règle : l'échelle a changé -> on remesure).
  // Le résidu local qui reste après rétrécissement est VOULU (voir l'axe Centres). Championnat absent : pente globale.
  const PENTES_CHAMP = {
    creation: { "Liga Portugal Betclic": 0.6907, "Championship": 0.7247, "Ligue 1 McDonald's": 0.6848, "Ligue 2": 0.7175, "Süper Lig": 0.7193, "Liga": 0.7331, "Serie A": 0.6930, "Eredivisie": 0.6924, "Bundesliga": 0.7283, "Premier League": 0.6965 },
    cotes: { "Liga Portugal Betclic": 0.2635, "Championship": 0.3977, "Ligue 1 McDonald's": -0.1609, "Ligue 2": 0.1964, "Süper Lig": 0.4669, "Liga": -0.1480, "Serie A": 0.4836, "Eredivisie": 0.4734, "Bundesliga": 0.2153, "Premier League": 0.2827 },
    percussion: { "Liga Portugal Betclic": 0.4257, "Championship": 0.4257, "Ligue 1 McDonald's": 0.4257, "Ligue 2": 0.4257, "Süper Lig": 0.4257, "Liga": 0.4257, "Serie A": 0.4257, "Eredivisie": 0.4257, "Bundesliga": 0.4257, "Premier League": 0.4257 },
    controle: { "Liga Portugal Betclic": 0.7265, "Championship": 0.7265, "Ligue 1 McDonald's": 0.7265, "Ligue 2": 0.7265, "Süper Lig": 0.7265, "Liga": 0.7265, "Serie A": 0.7265, "Eredivisie": 0.7265, "Bundesliga": 0.7265, "Premier League": 0.7265 },
    pressing: { "Liga Portugal Betclic": 0.6352, "Championship": 0.6352, "Ligue 1 McDonald's": 0.6352, "Ligue 2": 0.6352, "Süper Lig": 0.6352, "Liga": 0.6352, "Serie A": 0.6352, "Eredivisie": 0.6352, "Bundesliga": 0.6352, "Premier League": 0.6352 },
    intensite: { "Liga Portugal Betclic": -0.0613, "Championship": -0.0702, "Ligue 1 McDonald's": -0.0776, "Ligue 2": -0.0635, "Süper Lig": -0.0627, "Liga": -0.0648, "Serie A": -0.0773, "Eredivisie": -0.0617, "Bundesliga": -0.0793, "Premier League": -0.0759 },
    duels: { "Liga Portugal Betclic": 0.4430, "Championship": 0.4430, "Ligue 1 McDonald's": 0.4430, "Ligue 2": 0.4430, "Süper Lig": 0.4430, "Liga": 0.4430, "Serie A": 0.4430, "Eredivisie": 0.4430, "Bundesliga": 0.4430, "Premier League": 0.4430 },
    discipline: { "Liga Portugal Betclic": 0.0192, "Championship": 0.0229, "Ligue 1 McDonald's": 0.1510, "Ligue 2": 0.1640, "Süper Lig": 0.0021, "Liga": 0.2504, "Serie A": 0.0936, "Eredivisie": 0.0903, "Bundesliga": -0.0081, "Premier League": -0.1252 },
  };
  const POLY_AXES = [
    { key: 'creation', titre: 'Création', pente: 0.7062, parts: [[tirsM, 1], [passesClesM, 1]],
      unite: 'tirs / match', brut: x => un(tirsM(x)),
      det: x => `${un(tirsM(x))} tirs et ${un(passesClesM(x))} passes menant à un tir par match` },
    // 2026-12-07 (variante 8 axes) : dimension C3 de l'ACP. VOLUME par match, pas le ratio de l'article (centres / touches du
    // dernier tiers : r possession +0,67, avoir le ballon gonfle le dénominateur) ; corners compris (aucun décompte séparé).
    // Pente « attendu » par championnat rétrécie (PENTES_CHAMP, 08/12). Axe qui l'a motivée : effets de niveau
    // opposés selon le championnat (note brute / Elo : +0,66 Serie A, +0,56 Eredivisie, +0,54 Süper Lig ; −0,42 Ligue 1,
    // −0,37 Liga ; hétérogénéité chi2 23,4 pour 9 ddl, p = 0,005). Avec la pente commune (0,2355), moyenne de deux effets
    // contraires, le texte « centres » sous-estimait les grosses équipes de Ligue 1 et de Liga (résidu −0,57 / −0,56).
    // Rétrécissement empirique (Bayes) : b* = w × b_championnat + (1 − w) × b_global, w = τ² / (τ² + se²) — soit
    // K = se² / τ² = variance du bruit / variance vraie, comme SHRINK_K ailleurs ; τ² = variance observée des 10 pentes
    // (0,151) − bruit moyen (0,069) = 0,083. Poids de 0,26 (Ligue 2, se 0,49) à 0,80 (Serie A). Pas de pente brute par
    // championnat (n = 18 : surajustement), pas de pente nulle (trois championnats solidement positifs).
    // RÉSIDU LOCAL VOULU : après rétrécissement, la corrélation (note − attendu) / Elo reste −0,30 en Ligue 1 et −0,21 en Liga
    // (contre −0,57 / −0,56 avant), dans le bruit (seuil ±0,48 / ±0,45). C'est NORMAL et ne doit pas être « corrigé » : une
    // pente rétrécie n'annule pas le résidu local, sinon elle n'aurait pas rétréci (ce serait la pente brute du championnat,
    // surajustée à n = 18). Effet visible : attendu en Centres de PSG et de Barcelone 78 -> 65 (une grosse équipe centre peu
    // en Ligue 1 et en Liga) ; PSG n'est plus faussement « en dessous de son niveau ».
    // Championnat absent de la table : pente globale. À remesurer avec `node tools/recaler_pentes_style.js`.
    { key: 'cotes', titre: 'Centres', pente: 0.2355, parts: [[centresM, 1]],
      unite: 'centres / match', brut: x => un(centresM(x)),
      det: x => `${un(centresM(x))} centres et corners par match (corners compris)` },
    { key: 'percussion', titre: 'Dribbles', pente: 0.4257, parts: [[x => x.dribbles_reussis, 1]],
      unite: 'dribbles / match', brut: x => un(+x.dribbles_reussis), det: x => `${un(+x.dribbles_reussis)} dribbles réussis par match` },
    { key: 'controle', titre: 'Possession', pente: 0.7265, parts: [[x => sa(x, 'possession percentage'), 1], [x => sa(x, 'passing accuracy'), 1], [partCampAdv, 1]],
      unite: 'possession', brut: x => Math.round(sa(x, 'possession percentage')) + ' %',
      det: x => `${Math.round(sa(x, 'possession percentage'))} % de possession, ${Math.round(sa(x, 'passing accuracy'))} % de passes réussies, ${pc0(partCampAdv(x))} des passes réussies dans le camp adverse` },
    { key: 'pressing', titre: 'Pressing', pente: 0.6352, parts: [[indicePression, -1]],
      unite: 'passes adv. / action déf.', brut: x => un(indicePression(x)),
      det: x => `${un(indicePression(x))} passes adverses par action défensive (plus bas = plus d'actions défensives par passe adverse)` },
    { key: 'intensite', titre: 'Intensité', pente: -0.0692, parts: [[duelsM, 1], [pmSa('recoveries'), 1], [pmSa('tackles won'), 1]],
      unite: 'duels / match', brut: x => un(duelsM(x)),
      det: x => `${un(duelsM(x))} duels, ${un(pmSa('recoveries')(x))} récupérations et ${un(pmSa('tackles won')(x))} tacles réussis par match` },
    { key: 'duels', titre: 'Duels', pente: 0.4430, parts: [[tauxSol, 1], [tauxAerien, 1]],
      unite: 'gagnés au sol / airs', brut: x => `${pc0(tauxSol(x))} / ${pc0(tauxAerien(x))}`,
      det: x => `${pc0(tauxSol(x))} des duels au sol et ${pc0(tauxAerien(x))} des duels aériens gagnés` },
    // 2026-12-07 (variante 8 axes) : dimension C4 de l'ACP. Ratio (A. Hakim) : fautes par tacle ou interception, signe inversé ;
    // 71 % d'information hors des 6 autres axes, r Elo +0,06, r possession +0,10 (le volume de fautes, lui, suit la possession).
    { key: 'discipline', titre: 'Discipline', pente: 0.0696, parts: [[fautesParAction, -1]],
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
  // Style de jeu (2026-12-08, décision de l'utilisateur) : centre et échelle ROBUSTES — médiane et 1,4826 × MAD (= écart-type
  // sous une loi normale), repli sur l'écart-type si la MAD est nulle. NE PAS « corriger » en revenant à l'écart-type :
  // avec la moyenne et l'écart-type, un seul club hors norme dilate l'échelle de TOUT son championnat et tasse les autres
  // autour de 70. Cas réel (Ligue 1, Dribbles, 08/12) : Auxerre, très au-dessus de tout le monde, gonflait l'écart-type
  // (sd / MAD = 2,0 pour le texte) ; PSG, 2e ou 3e dribbleur du championnat, ne sortait qu'à 82 (94 avec la MAD).
  // Mesure sur 192 équipes : sd > 1,3 × MAD dans 6 championnats sur 10 en Dribbles, aussi Pressing (Süper Lig 2,1,
  // Bundesliga pour le texte : Hoffenheim), Discipline (Ligue 1 2,0), Duels aériens (Bundesliga 1,75). Les notes extrêmes
  // que la MAD produit sont absorbées par noteDouce (pas de coupe nette). Rapport : artefact « Échelle robuste du Style de
  // jeu » et donnees/rapports/separation-axes-2026-12-08.md (local). Limite connue (TODO 1d) : Possession, déjà plus
  // serrée qu'une loi normale, est un peu sur-corrigée.
  // Seulement pour le polygone du Style de jeu et sa prose : le pentagone et « Résultats et niveau » gardent zLigue.
  function mediane(v) { const s = [...v].sort((a, b) => a - b), k = s.length >> 1; return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2; }
  function echelleRobuste(v) {
    const m = mediane(v), mad = 1.4826 * mediane(v.map(x => Math.abs(x - m)));
    if (mad) return mad;
    const moy = v.reduce((a, b) => a + b, 0) / v.length; return Math.sqrt(v.reduce((a, b) => a + (b - moy) ** 2, 0) / v.length);
  }
  function zLigueRobuste(league, get) {
    const pts = league.map(x => [x.team_id, get(x)]).filter(([, v]) => ok(v)).map(([id, v]) => [id, +v]);
    if (pts.length < 8) return new Map();
    const v = pts.map(([, x]) => x), m = mediane(v), e = echelleRobuste(v);
    return new Map(pts.map(([id, x]) => [id, e ? (x - m) / e : 0]));
  }
  function zScore(t, league, get) { const z = zLigue(league, get).get(t.team_id); return z == null ? null : z; }
  const ELO_REF = 1672, NOTE_MIN = 40, NOTE_MAX = 99;
  const note = z => Math.max(NOTE_MIN, Math.min(NOTE_MAX, Math.round(70 + 12 * z)));
  // Style de jeu (2026-12-08) : compression douce au lieu de la coupe nette. Linéaire (70 + 12 z) jusqu'à 2 écarts
  // robustes (46 / 94), puis saturation en tangente hyperbolique vers 40 / 99. Échelle de la saturation = 3 × la marge
  // restante (6 pts en bas, 5 en haut), choisie sur les 135 équipes-axes au-delà de 2 (|z| jusqu'à 6,2) : le moins
  // d'égalités entre extrêmes d'un même championnat (15 paires sur 79, contre 37 avec la coupe) ; pente 4 pts par écart
  // au coude au lieu de 12 (une pente continue, échelle 1 ×, sature dès z = 3 : 32 égalités). Avec seulement 5-6 notes
  // entières de marge, l'ordre ne peut pas être gardé partout (Lyon, Auxerre, Toulouse en Discipline, L1 : 42 / 41 / 41).
  const Z_COUDE = 2, ECHELLE_SAT = 3;
  // Validé par l'utilisateur le 08/12 (Auxerre et Toulouse à 41 tous les deux par arrondi : accepté, élargir la marge
  // remettrait des notes aux bornes). Ne pas toucher sans nouvelle mesure.
  const noteDouce = z => {
    const lin = 70 + 12 * z, haut = 70 + 12 * Z_COUDE, bas = 70 - 12 * Z_COUDE;
    let v = lin;
    if (lin > haut) v = haut + (NOTE_MAX - haut) * Math.tanh((lin - haut) / (ECHELLE_SAT * (NOTE_MAX - haut)));
    else if (lin < bas) v = bas - (bas - NOTE_MIN) * Math.tanh((bas - lin) / (ECHELLE_SAT * (bas - NOTE_MIN)));
    return Math.max(NOTE_MIN, Math.min(NOTE_MAX, Math.round(v)));
  };
  // Version validée le 2026-12-06 : « brut + attendu » (07/12 : silhouette « attendu » retirée du dessin à la demande de
  // l'utilisateur — elle brouillait le visuel ; l'attendu reste dans le tableau, « note (att. N) » ; avecAttendu() conservé). val = note BRUTE (z dans le championnat : une grande équipe a un
  // grand polygone) ; att = note qu'aurait en moyenne une équipe de ce niveau (Elo) dans ce championnat :
  // 70 + 12 × pente × (Elo − Elo moyen du championnat) / 100, la pente étant la régression du z brut sur l'Elo mesurée
  // sur 192 équipes. L'écart val − att = le style (la version « nette du niveau », val résidualisée, a été écartée :
  // le PSG y paraissait petit, moins parlant pour comparer des équipes).
  // eloData : elo-clubs.json complet ({ equipes, moyennes_championnats }) ; sans « equipes » : pas d'attendu (att null).
  // Pente de l'attendu : par championnat (PENTES_CHAMP, rétrécie), sinon la pente globale.
  const pentePour = (ax, championnat) => { const t = PENTES_CHAMP[ax.key]; return t && t[championnat] != null ? t[championnat] : ax.pente; };
  function polygone(teamId, league, eloData) {
    const t = league.find(x => x.team_id === teamId);
    if (!t) return null;
    const equipes = eloData && eloData.equipes;
    const eloDe = x => equipes && equipes[x.team_id] && equipes[x.team_id].elo;
    const avecElo = league.filter(x => ok(eloDe(x)));
    const eloMoy = avecElo.length >= 8 ? avecElo.reduce((a, x) => a + eloDe(x), 0) / avecElo.length : null;
    return POLY_AXES.map(ax => {
      const zs = ax.parts.map(([g, signe]) => zLigueRobuste(league, x => { const v = g(x); return ok(v) ? signe * v : null; }));
      const ids = league.map(x => x.team_id).filter(id => zs.every(m => m.has(id)));
      let val = null;
      if (ids.length >= 8 && ids.includes(teamId)) {
        const comp = zLigueRobuste(league.filter(x => ids.includes(x.team_id)), x => zs.reduce((a, m) => a + m.get(x.team_id), 0) / zs.length);
        val = noteDouce(comp.get(teamId));
      }
      const att = val == null || eloMoy == null || !ok(eloDe(t)) ? null : noteDouce(pentePour(ax, t.championnat) * (eloDe(t) - eloMoy) / 100);
      let det = null; try { det = val == null ? null : ax.det(t); } catch { det = null; }
      let brut = null; try { brut = val == null ? null : ax.brut(t); } catch { brut = null; }
      return { key: ax.key, titre: ax.titre, unite: ax.unite, val, att, det, brut, fiabilite: FIABILITE[ax.key] };
    });
  }
  // ---- Stats pentagone (bandeau de la page d'un match, 2026-12-06 ; PERFORMANCE seule depuis le 2026-12-07) ----
  // 07/12 (article d'A. Hakim : séparer le style de la performance) : Technique = précision des passes + résistance au
  // pressing (− ballons perdus / passes), SANS la possession (style ; l'ancienne Technique était à 97 % la possession) ; axe affiché « Passes » depuis le 07/12 (clé interne « technique » gardée) ;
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
    { key: 'technique', titre: 'Passes', parts: [x => sa(x, 'passing accuracy'), x => { const r = div(sa(x, 'total losses of possession'), sa(x, 'total passes')); return r == null ? null : -r; }],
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
      Passes (précision des passes, ballons perdus par passe) et Physique (part des duels gagnés au sol et dans les airs) restent relatives au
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
  // Tableau unique (refonte UX du 2026-12-07 : chaque chiffre apparaissait 3 fois — polygone, tableau, « Détail par
  // axe »). Par axe : note, badge d'écart à l'attendu pour le niveau (vert >= +10, rouge <= −10, gris sinon), valeur réelle.
  // L'attendu exact et le détail sont dans l'infobulle. Fiabilité dite une seule fois (« Comment lire »), plus par ligne.
  const ecartChip = a => {
    if (a.att == null || a.val == null) return '';
    const e = a.val - a.att, cls = e >= 10 ? 'up' : e <= -10 ? 'dn' : 'eq';
    return `<span class="sj-ecart ${cls}" title="Attendu pour son niveau : ${a.att}">${e > 0 ? '+' : e < 0 ? '−' : '±'}${Math.abs(e)}</span>`;
  };
  const bulle = a => esc([a.det, a.att != null ? `note ${a.val}, attendue ${a.att} pour son niveau` : null].filter(Boolean).join(' — '));
  function tableauPoly(series) {
    const S = series.filter(s => s.scores);
    if (!S.length) return '';
    const COUL = { home: 'home', away: 'away', seul: 'home' };
    if (S.length === 2) {
      // Page d'un match : domicile à gauche, axe au milieu, extérieur à droite, en miroir (la note côté bord extérieur).
      const cell = (s, i, cote) => { const a = s.scores[i];
        if (a.val == null) return `<td class="${cote}">—</td>`;
        const n = `<span class="n ${COUL[s.cls]}">${a.val}</span>`, c = ecartChip(a);
        return `<td class="${cote}" title="${bulle(a)}">${cote === 'g' ? n + c : c + n}<span class="u">${esc(a.brut ?? '—')}</span></td>`; };
      const lignes = POLY_AXES.map((ax, i) => `<tr>${cell(S[0], i, 'g')}<td class="mid">${ax.titre}<span class="u">${ax.unite}</span></td>${cell(S[1], i, 'd')}</tr>`);
      return `<div class="sj-tab-wrap"><table class="sj-tab sj-tab-match"><thead><tr><th class="g ${COUL[S[0].cls]}">${esc(S[0].nom)}</th>`
        + `<th class="mid">Axe<span class="u">note · écart à son niveau · valeur</span></th><th class="d ${COUL[S[1].cls]}">${esc(S[1].nom)}</th></tr></thead><tbody>${lignes.join('')}</tbody></table></div>`;
    }
    const s0 = S[0];
    const lignes = POLY_AXES.map((ax, i) => { const a = s0.scores[i];
      return `<tr title="${a.val == null ? '' : bulle(a)}"><td class="ax">${ax.titre}<span class="u">${ax.unite}</span></td>`
        + (a.val == null ? '<td>—</td><td></td><td></td>' : `<td><span class="n ${COUL[s0.cls]}">${a.val}</span></td><td>${ecartChip(a)}</td><td class="b">${esc(a.brut ?? '—')}</td>`) + '</tr>'; });
    return `<div class="sj-tab-wrap"><table class="sj-tab"><thead><tr><th>Axe</th><th>Note</th><th>Écart à son niveau</th><th>Valeur</th></tr></thead><tbody>${lignes.join('')}</tbody></table></div>`;
  }
  // « Comment lire » unique (07/12) : remplace les deux notes (polygone + commentaires) qui se recoupaient.
  const COMMENT_LIRE = '<p><b>Note</b> de 40 à 99 : 70 = équipe moyenne de son championnat, +12 par écart-type. Une grande équipe a un grand polygone.</p>'
    + '<p><b>Écart à son niveau</b> : la note moins ce qu\'on attend d\'une équipe de ce niveau (Elo ClubElo) dans ce championnat. En vert à partir de +10, '
    + 'en rouge à partir de −10 : c\'est là que se lit le style. Le texte cite les écarts les plus marqués du championnat, avec le rang.</p>'
    + '<p><b>Les axes</b> : Création = tirs et passes menant à un tir · Centres = centres par match, corners compris · Dribbles = dribbles réussis par match · Possession = possession, '
    + 'précision des passes, part des passes jouées dans le camp adverse · Pressing = passes adverses par action défensive (moins = note plus haute) · Intensité = duels, '
    + 'récupérations et tacles par match · Duels = part des duels gagnés au sol et dans les airs · Discipline = fautes par tacle réussi ou interception '
    + '(moins = note plus haute).</p>'
    + '<p>Fiabilité pas encore mesurée (instantanés hebdomadaires à venir). Descriptif seulement : n\'entre pas dans les probabilités, et aucune intention '
    + 'tactique n\'est attribuée.</p>';
  const NOTE_POLY = COMMENT_LIRE, NOTE = '';   // anciens noms, gardés pour compatibilité
  const commentLireHTML = extra => `<details class="sj-more"><summary>Comment lire ces notes</summary><div class="style-note">${COMMENT_LIRE}${extra ? `<p>${extra}</p>` : ''}</div></details>`;

  // Carte pour un match (confrontation.html) : polygone superposé, tableau des notes, prose par équipe,
  // détail par axe replié.
  // teamLink(id, nom) fourni par la page.
  function carteMatch(home, away, profH, profA, teamLink, polyH, polyA) {
    const lien = t => teamLink ? teamLink(t.team_id, t.equipe) : esc(t.equipe);
    // Ordre (07/12) : polygone (impression) -> texte (conclusion) -> tableau (chiffres) -> « Comment lire » replié.
    const prose = (t, prof, cote) => `<div class="sj-team ${cote}"><div class="sj-name">${lien(t)}</div>${proseHTML(prof)}</div>`;
    const estime = [[home, profH], [away, profA]].filter(([, p]) => p && p.eloEstime).map(([t]) => esc(t.equipe));
    const interLigues = home.championnat !== away.championnat;
    const extra = [estime.length ? `Sans Elo ClubElo (comparée à la moyenne du championnat) : ${estime.join(', ')}.` : '',
      interLigues ? 'Championnats différents : les notes sont relatives à chaque championnat ; pour comparer la valeur des deux équipes, voir les Stats pentagone du bandeau.' : ''].filter(Boolean).join(' ');
    return `<div class="comparison-card style-jeu-card">
      <div class="card-title">Style de jeu</div>
      ${polyH || polyA ? `<div class="sj-poly">${polygoneSVG([{ scores: polyH, cls: 'home', nom: home.equipe }, { scores: polyA, cls: 'away', nom: away.equipe }])}
        <div class="sj-poly-leg"><span class="home">■ ${esc(home.equipe)}</span><span class="away">■ ${esc(away.equipe)}</span></div></div>` : ''}
      <div class="sj-grid">${prose(home, profH, 'home')}${prose(away, profA, 'away')}</div>
      ${tableauPoly([{ scores: polyH, cls: 'home', nom: home.equipe }, { scores: polyA, cls: 'away', nom: away.equipe }])}
      ${commentLireHTML(extra)}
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

  root.StyleJeu = { AXES: POLY_AXES, POLY_AXES, COLONNES, profil, verdict, resume, choixTitre, redaction, phrase, proseHTML,
    TITRES_PAIRE, TITRES_POSITIF_SEUL, TITRES_NEGATIF_SEUL, SANS_SIGNATURE, PTS_PAR_BUT, NOTE, NOTE_POLY, COMMENT_LIRE, commentLireHTML, polygone, polygoneSVG, avecAttendu, tableauPoly, carteMatch, chargerCarteMatch, chargerMatch, RES_AXES, resultats, resultatsHTML,
    PENTA_AXES, pentagone, pentagoneHTML, noteDouce, pentePour, PENTES_CHAMP };
})(typeof window !== 'undefined' ? window : globalThis);

// Auto-tests de la prose : `node style-jeu.js` (rien ne s'exécute dans le navigateur).
if (typeof module !== 'undefined' && typeof require !== 'undefined' && require.main === module) {
  const S = globalThis.StyleJeu;
  let ko = 0;
  const verif = (nom, cond, info) => { if (!cond) { ko++; console.log('ÉCHEC', nom, info ?? ''); } else console.log('ok  ', nom); };
  const ctxNeutre = { J: 13, matchsSaison: 34, conv: 0.3, convL: 0.3, convTirL: 0.11, tirsTot: 60, ratio: 5, rangRatioFaible: 10, nRatio: 18 };
  const BRUT = { creation: '11,5', cotes: '29,6', percussion: '5,6', controle: '41 %', pressing: '14,1', intensite: '90,5', duels: '49 % / 48 %', discipline: '0,8' };
  const mk = (zs, ctx = ctxNeutre, extra = {}) => ({ equipe: 'Testville', championnat: "Ligue 1 McDonald's", eloEstime: false, contexte: ctx,
    tirs: 10, tirsAttendus: 11.5, ...extra,
    axes: Object.entries(zs).map(([k, z]) => { const ax = S.POLY_AXES.find(a => a.key === k);
      return { ax, z, val: Math.round(70 + 12 * z), att: 70, brut: BRUT[k], valeur: BRUT[k], rang: z > 0 ? 2 : 17, n: 18 }; }) });
  // Point fort (08/12) : axe le mieux classé (tiers supérieur), hors trait, pas nettement sous son niveau
  const pf = S.redaction(mk({ controle: 1.4, creation: -1.2, percussion: 0.3, intensite: -0.7 }));
  verif('point fort : axe le mieux classé hors trait (Dribbles), « à la hauteur » si |z| < 0,5', /^5,6 dribbles réussis par match, 2e de Ligue 1, à la hauteur/.test(pf.atout || ''), pf.atout);
  verif('point fort : rien si aucun axe dans le tiers supérieur hors trait', S.redaction(mk({ controle: 1.4, creation: -1.2 })).atout === null);
  verif('point fort : jamais un axe nettement sous son niveau', S.redaction(mk({ controle: 1.4, creation: -1.2, intensite: -0.6 })).atout === null);
  const pfTirs = S.redaction(mk({ creation: 0.8, controle: -1.1 }, ctxNeutre, { tirs: 13, tirsAttendus: 11 }));
  verif('point fort : Création au-dessus de son niveau -> tirs de plus, convertis en buts et points', /2,0 tirs de plus par match.*buts et environ \d+ points de plus/.test(pfTirs.atout || ''), pfTirs.atout);
  verif('phrase : « Point fort : » présent quand il existe', /Point fort : /.test(S.phrase(mk({ controle: 1.4, creation: -1.2, percussion: 0.3 }))));
  verif('paire présente -> titre de la paire', S.redaction(mk({ controle: 1.4, creation: -1.2 })).titre === 'ça ronronne');
  verif('paire absente -> repli sur l\'axe positif', S.redaction(mk({ discipline: 1.3, cotes: -1.1 })).titre === 'ça défend proprement');
  verif('négatif seul', S.redaction(mk({ creation: -1.3, controle: 0.2 })).titre === 'peine à se créer des occasions');
  const sans = S.redaction(mk({ controle: 0.4, creation: -0.7 }));
  verif('aucun axe à |z| >= 1 -> pas de signature, pas de trait', sans.titre === S.SANS_SIGNATURE && sans.trait === null);
  verif('le plus fort |z| choisit la paire', S.redaction(mk({ percussion: 1.1, controle: -1.5, intensite: 1.8 })).titre === 'le combat avant le jeu');
  verif('les centres de Rodez : rang et 29,6 centres cités, sans répéter la note du tableau',
    /2e de Ligue 1 aux centres, 29,6 centres et corners par match\./.test(S.redaction(mk({ cotes: 2.4, controle: -0.8 })).trait || ''), S.redaction(mk({ cotes: 2.4, controle: -0.8 })).trait);
  verif('levier tirs converti en buts et points (1,5 x 11 % x 34 x 0,63 = 4 pts)',
    /1,5 tir de plus par match.*6 buts et environ 4 points sur une saison de 34 matchs/.test(S.redaction(mk({ creation: -1.2 })).levier || ''), S.redaction(mk({ creation: -1.2 })).levier);
  verif('levier hors tirs : pas de buts inventés', !/buts/.test(S.redaction(mk({ creation: 0.2, percussion: -0.8, controle: 1.3 })).levier || ''));
  verif('contexte neutre -> pas de ligne risque', S.redaction(mk({ controle: 1.4 })).risque === null);
  verif('réussite nettement au-dessus -> risque', /tient en partie à la réussite/.test(S.redaction(mk({ controle: 1.4 }, { ...ctxNeutre, conv: 0.45 })).risque || ''));
  verif('rapport tirs / but encaissé dans le quart le plus faible -> risque', /rapport le plus faible/.test(S.redaction(mk({ controle: 1.4 }, { ...ctxNeutre, rangRatioFaible: 3 })).risque || ''));
  // Toutes les combinaisons : formules interdites et règle de densité
  const keys = S.POLY_AXES.map(a => a.key); let interdits = 0, vides = [];
  for (const p of keys) for (const n of keys) for (const ctx of [ctxNeutre, { ...ctxNeutre, conv: 0.45 }, { ...ctxNeutre, rangRatioFaible: 1 }]) {
    if (p === n) continue;
    const tx = S.phrase(mk({ [p]: 1.5, [n]: -1.5 }, ctx)) + ' ' + S.redaction(mk({ [p]: 1.5, [n]: -1.5 }, ctx)).condense;
    if (/pressing|bloc haut|bloc bas|jeu direct/i.test(tx)) interdits++;
    tx.split(/(?<=\.)\s+/).forEach(ph => { if (!/\d/.test(ph) && !/Testville|Ligue 1/.test(ph)) vides.push(ph); });
  }
  verif('aucune formule interdite (pressing, bloc haut / bas, jeu direct)', interdits === 0, interdits);
  verif('chaque phrase contient un chiffre ou un nom propre', vides.length === 0, vides.slice(0, 3));
  verif('tous les titres de paire ont des clés d\'axes existantes', Object.keys(S.TITRES_PAIRE).every(k => k.split('|').every(a => keys.includes(a))));
  verif('chaque axe a un titre positif et un titre négatif', keys.every(k => S.TITRES_POSITIF_SEUL[k] && S.TITRES_NEGATIF_SEUL[k]));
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
  verif('style : titres attendus', P.map(a => a.titre).join() === 'Création,Centres,Dribbles,Possession,Pressing,Intensité,Duels,Discipline');
  const decale = { ...eloL, equipes: Object.fromEntries(Object.entries(eloL.equipes).map(([k, v]) => [k, { elo: v.elo + 300 }])) };
  verif('style : un décalage d\'Elo de tout le championnat ne change ni la note ni l\'attendu',
    JSON.stringify(S.polygone('t5', ligue, decale).map(a => [a.val, a.att])) === JSON.stringify(P.map(a => [a.val, a.att])));
  const plate = Array.from({ length: 10 }, (_, i) => equipe(i));
  verif('style : stats égales -> note brute 70 partout, quel que soit l\'Elo', S.polygone('t0', plate, eloL).every(a => a.val === 70));
  const faible = S.polygone('t0', plate, eloL), forte = S.polygone('t9', plate, eloL);
  verif('style : Elo plus élevé -> attendu plus haut (Création, Possession)', forte[0].att > faible[0].att && forte[3].att > faible[3].att, [faible[0].att, forte[0].att]);
  verif('style : équipe au niveau moyen -> attendu 70', S.polygone('t5', plate, { equipes: Object.fromEntries(plate.map(t => [t.team_id, { elo: 1700 }])) }).every(a => a.att === 70));
  verif('style : sans Elo -> pas d\'attendu inventé', S.polygone('t5', ligue, { moyennes_championnats: { L: 1700 } }).every(a => a.att == null));
  const sansSa = ligue.map(t => ({ ...t, stats_avancees: null }));
  verif('style : sans stats_avancees -> pas de note inventée (sauf Dribbles, colonne de l\'onglet Stats)',
    S.polygone('t5', sansSa, eloL).filter(a => a.val != null).map(a => a.key).join() === 'percussion');
  verif('style : aucun mot interdit dans les détails générés', !S.polygone('t5', ligue, eloL).some(a => /pressing|bloc haut|bloc bas|jeu direct/i.test(a.det || '')));
  verif('style : silhouette attendu ajoutée avant la série réelle', S.avecAttendu([{ scores: P, cls: 'seul', nom: 'X' }]).map(s => !!s.attendu).join() === 'true,false');
  const lp = ligue.map((t, i) => ({ ...t, championnat: 'L', buts_pour: 10 + i, buts_contre: 12 - i, tirs_cadres: 3 + i / 4, possession_en_pourcentage: 45 + i,
    precision_passes_en_pourcentage: 78 + i / 2, duels_gagnes: 40 + (i % 4), forme_recente_championnat: i % 2 ? ['V', 'V', 'N', 'D', 'V'] : ['D', 'N', 'D', 'V', 'D'] }));
  const PE = S.pentagone('t11', lp, eloL);
  verif('pentagone : 5 axes Attaque, Passes, Défense, Physique, Forme', PE.map(a => a.titre).join() === 'Attaque,Passes,Défense,Physique,Forme');
  verif('pentagone : meilleure attaque / défense du championnat -> au-dessus de 70', PE[0].val > 70 && PE[2].val > 70, PE.map(a => a.val));
  const lpT = lp.map((t, i) => ({ ...t, stats_avancees: { ...t.stats_avancees, 'passing accuracy': { total: 75 + i }, 'total losses of possession': { total: 1500 - 40 * i },
    'aerial duels won': { total: 140 + 3 * i }, 'aerial duels lost': { total: 160 - 3 * i }, 'duels lost': { total: 500 - 3 * i } } }));  // taux au sol constant
  const PT = S.pentagone('t11', lpT, eloL);
  verif('pentagone : passes les plus précises et moins de ballons perdus -> Passes au-dessus de 70 ; plus de duels aériens gagnés -> Physique au-dessus de 70',
    PT[1].val > 70 && PT[3].val > 70, PT.map(a => a.val));
  verif('pentagone : la possession n\'entre plus dans Passes', JSON.stringify(S.pentagone('t11', lpT.map(t => ({ ...t, possession_en_pourcentage: 50, stats_avancees: { ...t.stats_avancees, 'possession percentage': { total: 50 } } })), eloL)[1])
    === JSON.stringify(PT[1]));
  const ligueForte = { moyennes_championnats: { L: 1872 } };
  verif('pentagone : +200 Elo de championnat -> +7 en Attaque, +8 en Défense, +12 en Forme ; Passes et Physique inchangées',
    S.pentagone('t11', lp, ligueForte).map((a, i) => a.val - S.pentagone('t11', lp, { moyennes_championnats: { L: 1672 } })[i].val).join() === '7,0,8,0,12',
    S.pentagone('t11', lp, ligueForte).map((a, i) => a.val - S.pentagone('t11', lp, { moyennes_championnats: { L: 1672 } })[i].val));
  // Échelle robuste + compression douce (08/12)
  verif('noteDouce : linéaire sous 2 écarts (70, 82, 94, 46)', [0, 1, 2, -2].map(S.noteDouce).join() === '70,82,94,46');
  const grille = Array.from({ length: 121 }, (_, i) => S.noteDouce(-6 + i / 10));
  verif('noteDouce : croissante et dans 40-99', grille.every((v, i) => v >= 40 && v <= 99 && (!i || v >= grille[i - 1])));
  verif('noteDouce : les extrêmes restent ordonnés (2,5 < 3 < 4 en haut, -2,5 > -3 > -4 en bas)',
    S.noteDouce(2.5) < S.noteDouce(3) && S.noteDouce(3) < S.noteDouce(4) && S.noteDouce(-2.5) > S.noteDouce(-3) && S.noteDouce(-3) > S.noteDouce(-4),
    [2.5, 3, 4, -2.5, -3, -4].map(S.noteDouce));
  const lgDrib = Array.from({ length: 18 }, (_, i) => ({ team_id: 'd' + i, equipe: 'D' + i, championnat: 'X', matchs_joues: 13, dribbles_reussis: i === 17 ? 20 : 5 + i * 0.2 }));
  const drib = id => S.polygone(id, lgDrib, {}).find(a => a.key === 'percussion').val;
  // Avec la moyenne et l'écart-type (calcul indépendant), le 2e serait tassé par le club hors norme.
  const vD = lgDrib.map(t => t.dribbles_reussis), mD = vD.reduce((a, b) => a + b) / vD.length, sdD = Math.sqrt(vD.reduce((a, b) => a + (b - mD) ** 2, 0) / vD.length);
  const avecSd = Math.round(70 + 12 * (8.2 - mD) / sdD);
  verif('MAD : un club hors norme (20 dribbles, les autres de 5 à 8,2) ne tasse plus le 2e (83 au lieu de 73 avec l\'écart-type) et reste au-dessus de lui',
    avecSd <= 74 && drib('d16') >= avecSd + 8 && drib('d17') > drib('d16') && drib('d17') <= 99, [avecSd, drib('d16'), drib('d17')]);
  verif('MAD : l\'équipe médiane du championnat reste près de 70', Math.abs(drib('d8') - 70) <= 2, drib('d8'));
  const pentaAvec = S.pentagone('d16', lgDrib.map(t => ({ ...t, buts_pour: 10 + +t.team_id.slice(1), buts_contre: 12, tirs_cadres: 4, forme_recente_championnat: ['V', 'N', 'D', 'V', 'N'] })), {});
  verif('pentagone non concerné par la MAD (Attaque = écart-type classique)', pentaAvec && pentaAvec[0].val != null, pentaAvec && pentaAvec[0]);
  // Centres : pente de l'attendu par championnat, rétrécie (08/12)
  const axC = S.POLY_AXES.find(a => a.key === 'cotes');
  verif('Centres : pente rétrécie en Ligue 1 (négative) et globale pour un championnat absent de la table',
    S.pentePour(axC, "Ligue 1 McDonald's") < 0 && S.pentePour(axC, 'Coupe inconnue') === axC.pente);
  const axDu = S.POLY_AXES.find(a => a.key === 'duels');
  verif('8 axes : une table par axe et par championnat ; axe homogène (Duels, τ² = 0) -> pente globale partout',
    S.POLY_AXES.every(a => S.PENTES_CHAMP[a.key] && Object.keys(S.PENTES_CHAMP[a.key]).length === 10)
      && Object.values(S.PENTES_CHAMP.duels).every(v => v === axDu.pente));
  verif('Centres : chaque pente rétrécie est entre la pente globale et 0,7 en valeur absolue (pas de pente brute extrême)',
    Object.values(S.PENTES_CHAMP.cotes).every(v => Math.abs(v) < 0.7));
  const lgC = Array.from({ length: 18 }, (_, i) => ({ team_id: 'c' + i, equipe: 'C' + i, championnat: "Ligue 1 McDonald's", matchs_joues: 13,
    stats_avancees: { 'games played': { total: 13 }, 'successful crosses & corners': { total: 60 + i }, 'unsuccessful crosses & corners': { total: 150 } } }));
  const eloC = { equipes: Object.fromEntries(lgC.map((t, i) => [t.team_id, { elo: 1500 + 20 * i }])) };
  const attC = id => (S.polygone(id, lgC, eloC).find(a => a.key === 'cotes') || {}).att;
  verif('Centres en Ligue 1 : la meilleure équipe est attendue SOUS 70, la plus faible au-dessus (les grosses équipes y centrent moins)',
    attC('c17') != null && attC('c17') < 70 && attC('c0') > 70, [attC('c0'), attC('c17')]);
  verif('pentagone : SVG à 5 axes', (S.pentagoneHTML({ equipe: 'A' }, { equipe: 'B' }, PE, PE).match(/<line /g) || []).length === 5);
  const R = S.resultats('t5', ligue.map((t, i) => ({ ...t, buts_pour: 10 + i, buts_contre: 12 - i, tirs_cadres: 4, forme_recente_championnat: ['V', 'N', 'D', 'V', 'V'] })), eloL);
  verif('résultats : Attaque / Défense / Forme + Elo et rang', R.lignes.length === 3 && R.elo === 1650 && R.rangElo === 7 && R.nElo === 12, R);
  console.log(ko ? `${ko} ÉCHEC(S)` : 'Tous les tests passent.');
  process.exitCode = ko ? 1 : 0;
}
