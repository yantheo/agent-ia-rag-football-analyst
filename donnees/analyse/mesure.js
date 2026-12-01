#!/usr/bin/env node
/*
 * Mission de mesure (jetable, hors git) : v1, v2, v3, v2-tirs + variantes, sur l'historique football-data.
 * Aucun changement de l'app. Modèles = model.js TEL QUEL ; variantes recodées à côté, avec contrôle de fidélité.
 *
 * Données au point dans le temps : un match du jour J est prédit avec les stats de la saison des matchs
 * STRICTEMENT antérieurs à J (tous les matchs d'un jour prédits avant la mise à jour). Contrôle : la date du
 * dernier match inclus est vérifiée pour CHAQUE match (arrêt si >= date du match), 3 exemples dans le rapport.
 * Elo maison (API ClubElo indisponible) : K 20, terrain 65, échelle x0,75 (= dispersion ClubElo), rodage 2012-2013.
 * Mesure : 2014/15 -> 2025/26 (saisons complètes). Réglages (K, SD) choisis sur 2014-2018, mesurés sur 2019-2025.
 *
 * Usage : node donnees/analyse/mesure.js  -> donnees/analyse/sortie/{rapport.md, *.csv}
 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');
const M = require(path.join(ROOT, 'model.js'));
const DATA = path.join(ROOT, 'donnees', 'football-data');
const OUT = path.join(__dirname, 'sortie');
fs.mkdirSync(OUT, { recursive: true });

const ELO_K = 20, ELO_HFA = 65, ELO_DEPART = 1500, ELO_ECHELLE = Number(process.env.ELO_ECHELLE || 0.75);
const MIN_J = 3, DEBUT = 2014, CALIB = s => s < 2019;
const GRILLE_K = [80, 50, 30, 20, 13, 8, 4];
const CAPS = [3, 4, 5], DEMI_VIES = [45, 60, 90];
const PAYS = { E0: 'ENG', E1: 'ENG', F1: 'FRA', F2: 'FRA', SP1: 'ESP', I1: 'ITA', D1: 'GER', N1: 'NED', P1: 'POR', T1: 'TUR' };
const NOM = { E0: 'Premier League', E1: 'Championship', SP1: 'Liga', I1: 'Serie A', D1: 'Bundesliga', F1: 'Ligue 1', F2: 'Ligue 2', N1: 'Eredivisie', P1: 'Liga Portugal', T1: 'Süper Lig' };

// ------------------------------------------------------------------ utilitaires
function parseCSV(txt) {
  const lignes = []; let ligne = [], champ = '', q = false;
  for (let i = 0; i < txt.length; i++) {
    const c = txt[i];
    if (q) { if (c === '"') { if (txt[i + 1] === '"') { champ += '"'; i++; } else q = false; } else champ += c; }
    else if (c === '"') q = true;
    else if (c === ',') { ligne.push(champ); champ = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && txt[i + 1] === '\n') i++; ligne.push(champ); champ = ''; lignes.push(ligne); ligne = []; }
    else champ += c;
  }
  if (champ || ligne.length) { ligne.push(champ); lignes.push(ligne); }
  const tete = lignes.shift().map(h => h.replace(/^﻿/, '').trim());
  return lignes.filter(l => l.length > 3).map(l => Object.fromEntries(tete.map((h, i) => [h, (l[i] || '').trim()])));
}
const num = x => (x === '' || x == null ? null : Number(x));
const dateISO = s => { const [j, m, a] = s.split('/'); return `${a.length === 2 ? '20' + a : a}-${m.padStart(2, '0')}-${j.padStart(2, '0')}`; };
const jours = iso => Date.parse(iso + 'T00:00:00Z') / 86400000;
const pois = (mu, k) => { let p = Math.exp(-mu); for (let i = 1; i <= k; i++) p *= mu / i; return p; };
const pOverLigne = (mu, ligne) => { let s = 0; for (let k = 0; k <= Math.floor(ligne); k++) s += pois(mu, k); return 1 - s; };
function demarg(cotes) {                     // méthode de la puissance, n issues
  if (cotes.some(c => !(c > 1))) return null;
  const q = cotes.map(c => 1 / c); let lo = 0.1, hi = 10, k = 1;
  for (let it = 0; it < 100; it++) { k = (lo + hi) / 2; if (q.reduce((a, x) => a + x ** k, 0) > 1) lo = k; else hi = k; }
  return q.map(x => x ** k);
}
const brier3 = (p, r) => p.reduce((s, x, i) => s + (x - (i === r ? 1 : 0)) ** 2, 0);
const ll3 = (p, r) => -Math.log(Math.max(p[r], 1e-12));
const brier2 = (p, y) => (p - y) ** 2;
const ll2 = (p, y) => -Math.log(Math.max(y ? p : 1 - p, 1e-12));
function resume(v) {
  const n = v.length; if (!n) return { n: 0, m: NaN, sd: NaN, se: NaN, z: NaN };
  const m = v.reduce((a, b) => a + b, 0) / n;
  const sd = n > 1 ? Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (n - 1)) : NaN;
  return { n, m, sd, se: sd / Math.sqrt(n), z: m / (sd / Math.sqrt(n)) };
}

// ------------------------------------------------------------------ chargement
const inv = JSON.parse(fs.readFileSync(path.join(DATA, 'inventaire.json'), 'utf8')).fichiers;
const saisons = {};
for (const cle of Object.keys(inv)) {
  const f = inv[cle], annee = Number(f.saison.slice(0, 4));
  const rows = parseCSV(fs.readFileSync(path.join(DATA, cle + '.csv'), 'utf8'))
    .filter(r => r.Date && r.FTHG !== '' && r.FTR).map(r => ({ ...r, iso: dateISO(r.Date), div: f.division }));
  (saisons[annee] = saisons[annee] || []).push({ div: f.division, rows, enCours: f.saison_en_cours });
}

// ------------------------------------------------------------------ 1. SD résiduelle de la conversion (saisons complètes)
// Par championnat-saison : variance pondérée (par tirs cadrés) des conversions d'équipe en fin de saison,
// moins la variance binomiale attendue  Σ n_i·p(1−p)/n_i / Σ n_i = k·p(1−p)/Σn.
const sdLigne = {};                           // div -> [{annee, varVraie, p, k}]
for (const annee of Object.keys(saisons).map(Number)) for (const { div, rows, enCours } of saisons[annee]) {
  if (enCours) continue;
  const t = {};
  for (const r of rows) {
    if (r.HST === '' || r.AST === '') continue;
    const h = (t[r.HomeTeam] = t[r.HomeTeam] || { g: 0, n: 0 }), a = (t[r.AwayTeam] = t[r.AwayTeam] || { g: 0, n: 0 });
    h.g += num(r.FTHG); h.n += num(r.HST); a.g += num(r.FTAG); a.n += num(r.AST);
  }
  const eqs = Object.values(t).filter(e => e.n > 0); if (eqs.length < 10) continue;
  const N = eqs.reduce((s, e) => s + e.n, 0), p = eqs.reduce((s, e) => s + e.g, 0) / N;
  const V = eqs.reduce((s, e) => s + e.n * (e.g / e.n - p) ** 2, 0) / N;
  (sdLigne[div] = sdLigne[div] || []).push({ annee, varVraie: V - eqs.length * p * (1 - p) / N, p, k: eqs.length, nMoy: N / eqs.length });
}
const sdMesure = (div, filtre) => { const L = sdLigne[div].filter(x => filtre(x.annee)); const v = L.reduce((s, x) => s + x.varVraie, 0) / L.length; return v > 0 ? Math.sqrt(v) : 0; };
const SD_CALIB = Object.fromEntries(Object.keys(PAYS).map(d => [d, Math.max(sdMesure(d, CALIB), 0.005)]));   // variante v2tirs_mes

// ------------------------------------------------------------------ indices (variantes recodées)
function indicesDepuis(teams, K, gf, ga, n, avgF, moyReelle) { // même formule que v2.buildTeamIndices, entrées libres
  // moyReelle : moyenne de référence = vraie moyenne de buts du championnat (comme v2tirs dans model.js) ;
  // sinon moyenne des entrées transformées (plafond, pondération : sinon l'indice moyen ne vaudrait pas 1).
  const lg = {};
  teams.forEach(t => { const L = (lg[t.championnat] = lg[t.championnat] || { s: 0, n: 0 }); L.s += gf(t); L.n += n(t); });
  const map = {};
  teams.forEach(t => {
    const L = lg[t.championnat], mL = avgF[t.championnat], avg = moyReelle ? mL : L.s / L.n;
    map[t.team_id] = { att: (gf(t) + K * avg) / (n(t) + K) / avg, def: (ga(t) + K * avg) / (n(t) + K) / avg, league: t.championnat, mL };
  });
  return map;
}
function butsTirs(teams, sdParDiv, cibleEq) {            // = v2tirs.butsAttendus, SD au choix, cible optionnelle par équipe
  const lg = {};
  teams.forEach(t => { const L = (lg[t.championnat] = lg[t.championnat] || { b: 0, n: 0 }); L.b += t.buts_pour; L.n += t.tc; });
  return teams.map(t => {
    const L = lg[t.championnat], cL = L.b / L.n, c = cibleEq ? cibleEq(t, cL) : cL, sd = sdParDiv(t.championnat), K = cL * (1 - cL) / (sd * sd);
    return Object.assign({}, t, { buts_pour: t.tc * (t.buts_pour + K * c) / (t.tc + K) });
  });
}
const marches = p => {                                 // λ -> marchés de buts
  const mu = p.lambdaHome + p.lambdaAway;
  return { x: [p.pHome, p.pDraw, p.pAway], o25: pOverLigne(mu, 2.5), o35: pOverLigne(mu, 3.5),
           btts: (1 - Math.exp(-p.lambdaHome)) * (1 - Math.exp(-p.lambdaAway)), T: mu };
};

// ------------------------------------------------------------------ boucle principale
const elo = {}, finSaison = {}, finElo = [];
const cachePente = {};
function penteConv(div, annee) {             // régression pondérée conversion ~ Elo d'avant-saison, saisons < annee
  const k = div + annee; if (k in cachePente) return cachePente[k];
  const L = finElo.filter(x => x.div === div && x.annee < annee), gr = {};
  L.forEach(x => (gr[x.annee] = gr[x.annee] || []).push(x));
  const pts = []; for (const g of Object.values(gr)) { const m = g.reduce((s, x) => s + x.eloDebut, 0) / g.length; g.forEach(x => pts.push({ x: (x.eloDebut - m) / 100, y: x.g / x.n, w: x.n })); }
  if (pts.length < 20) return (cachePente[k] = 0);
  const Sw = pts.reduce((s, q) => s + q.w, 0), mx = pts.reduce((s, q) => s + q.w * q.x, 0) / Sw, my = pts.reduce((s, q) => s + q.w * q.y, 0) / Sw;
  return (cachePente[k] = pts.reduce((s, q) => s + q.w * (q.x - mx) * (q.y - my), 0) / pts.reduce((s, q) => s + q.w * (q.x - mx) ** 2, 0));
}
const cleEq = (div, n) => `${PAYS[div]}:${n}`;
const gMarge = n => n <= 1 ? 1 : n === 2 ? 1.5 : (11 + n) / 8;
const obs = [];
let fuites = 0, controleFidelite = 0;

for (const annee of Object.keys(saisons).map(Number).sort()) {
  const fichiers = saisons[annee];
  for (const { div, rows } of fichiers) for (const r of rows) for (const n of [r.HomeTeam, r.AwayTeam]) {
    const k = cleEq(div, n);
    if (elo[k] == null) elo[k] = finSaison[div] != null ? finSaison[div] : ELO_DEPART - (div === 'E1' || div === 'F2' ? 150 : 0);
  }
  const eloDebut = Object.assign({}, elo);   // Elo d'avant-saison : sans circularité avec la conversion de la saison
  const tous = fichiers.flatMap(f => f.rows.map(r => ({ ...r, enCours: f.enCours }))).sort((a, b) => a.iso.localeCompare(b.iso));
  const st = {};
  const eqSt = (div, n) => { st[div] = st[div] || {}; return (st[div][n] = st[div][n] || { team_id: n, championnat: div, matchs_joues: 0, buts_pour: 0, buts_contre: 0, tc: 0, cap: { 3: [0, 0], 4: [0, 0], 5: [0, 0] }, hist: [], dernier: null }); };
  for (let i = 0; i < tous.length;) {
    const jour = tous[i].iso, lot = [];
    while (i < tous.length && tous[i].iso === jour) lot.push(tous[i++]);
    if (annee >= DEBUT && !lot[0].enCours) {
      for (const div of [...new Set(lot.map(r => r.div))]) {
        const teams = Object.values(st[div] || {}).filter(t => t.matchs_joues > 0).map(t => ({ ...t, tirs_cadres: t.tc / t.matchs_joues }));
        const pret = lot.filter(r => r.div === div && r.HST !== '' && r.AST !== '' && st[div] && st[div][r.HomeTeam] && st[div][r.AwayTeam]
          && st[div][r.HomeTeam].matchs_joues >= MIN_J && st[div][r.AwayTeam].matchs_joues >= MIN_J && st[div][r.HomeTeam].tc > 0 && st[div][r.AwayTeam].tc > 0);
        if (!pret.length) continue;
        const moyDiv = teams.reduce((x, t) => x + elo[cleEq(div, t.team_id)], 0) / teams.length;
        const eloData = { equipes: Object.fromEntries(teams.map(t => [t.team_id, { elo: moyDiv + ELO_ECHELLE * (elo[cleEq(div, t.team_id)] - moyDiv) }])), moyennes_championnats: {} };
        const MAPV = { equipes: {} };
        const avgReel = M.v1.computeLeagueAverages(teams);
        const c3 = M.v3.prepare(teams, eloData, MAPV);
        const c2t = M.v2tirs.prepare(teams, eloData, MAPV);
        const base = M.v2.prepare(teams, eloData, MAPV);
        const ctxAvec = idx => Object.assign({}, base, { indices: idx });
        const variantes = {};
        for (const K of GRILLE_K) variantes['v2_K' + K] = ctxAvec(indicesDepuis(teams, K, t => t.buts_pour, t => t.buts_contre, t => t.matchs_joues, avgReel));
        for (const c of CAPS) variantes['v2_plafond' + c] = ctxAvec(indicesDepuis(teams, 13, t => t.cap[c][0], t => t.cap[c][1], t => t.matchs_joues, avgReel));
        const tJ = jours(jour);
        for (const hv of DEMI_VIES) {
          const xi = Math.LN2 / hv, w = t => t.hist.map(h => Math.exp(-xi * (tJ - h.t)));
          const W = Object.fromEntries(teams.map(t => { const ws = w(t); return [t.team_id, { n: ws.reduce((a, b) => a + b, 0), f: ws.reduce((a, x, j) => a + x * t.hist[j].gf, 0), a: ws.reduce((a, x, j) => a + x * t.hist[j].ga, 0) }]; }));
          variantes['v2_demivie' + hv] = ctxAvec(indicesDepuis(teams, 13, t => W[t.team_id].f, t => W[t.team_id].a, t => W[t.team_id].n, avgReel));
        }
        const tirsMes = butsTirs(teams, d => SD_CALIB[d]);
        // Cible liée au niveau : pente b estimée sur les SAISONS PASSÉES seulement (Elo d'avant-saison), point dans le temps.
        const bConv = penteConv(div, annee);
        const eloBrutMoy = teams.reduce((x, t) => x + elo[cleEq(div, t.team_id)], 0) / teams.length;
        const tirsElo = butsTirs(teams, d => SD_CALIB[d], (t, cL) => Math.min(0.6, Math.max(0.1, cL + bConv * (elo[cleEq(div, t.team_id)] - eloBrutMoy) / 100)));
        variantes.v2tirs_elo = ctxAvec(indicesDepuis(teams, 13, t => tirsElo.find(x => x.team_id === t.team_id).buts_pour, t => t.buts_contre, t => t.matchs_joues, avgReel, true));
        variantes.v2tirs_sdmes = ctxAvec(indicesDepuis(teams, 13, t => tirsMes.find(x => x.team_id === t.team_id).buts_pour, t => t.buts_contre, t => t.matchs_joues, avgReel, true));
        // Fidélité : K13 recodé == model.js v2 ; v2tirs recodé (SD 0,02) == model.js v2tirs
        if (controleFidelite < 200) {
          const recT = butsTirs(teams, () => M.v2tirs.SD_CONV);
          const idxT = indicesDepuis(teams, 13, t => recT.find(x => x.team_id === t.team_id).buts_pour, t => t.buts_contre, t => t.matchs_joues, avgReel, true);
          for (const t of teams) {
            const a = variantes.v2_K13.indices[t.team_id], b = base.indices[t.team_id], c = idxT[t.team_id], d = c2t.indices[t.team_id];
            if (Math.abs(a.att - b.att) > 1e-9 || Math.abs(a.def - b.def) > 1e-9 || Math.abs(c.att - d.att) > 1e-9) throw new Error('variante recodée != model.js');
          }
          controleFidelite++;
        }
        // Conversion de la ligue à date (pour les tranches d'écart de conversion)
        const Lb = teams.reduce((s, t) => s + t.buts_pour, 0), Ln = teams.reduce((s, t) => s + t.tc, 0), cL = Lb / Ln;
        const zConv = t => (t.buts_pour / t.tc - cL) / Math.sqrt(cL * (1 - cL) / t.tc);

        for (const r of pret) {
          const H = st[div][r.HomeTeam], A = st[div][r.AwayTeam];
          if (H.dernier >= jour || A.dernier >= jour) fuites++;
          const gh = num(r.FTHG), ga = num(r.FTAG);
          const p3 = M.v3.matchProbabilities(c3, r.HomeTeam, r.AwayTeam);
          if (!p3 || p3.v3Repli) throw new Error('v3 incalculable');
          const p1 = M.v1.matchProbabilities(c3.v1[r.HomeTeam], c3.v1[r.AwayTeam]);
          const p2 = M.v2.matchProbabilities(base, r.HomeTeam, r.AwayTeam);
          const pt = M.v2tirs.matchProbabilities(c2t, r.HomeTeam, r.AwayTeam);
          const P = { v1: marches(p1), v2: marches(p2), v2tirs: marches(pt) };
          P.v3 = Object.assign({}, P.v2, { x: [p3.pHome, p3.pDraw, p3.pAway] });       // v3 : 1X2 moyenné, buts = v2 (comme la prod)
          if (Math.abs(p3.pHome - (p1.pHome + p2.pHome) / 2) > 1e-12) throw new Error('v3 != moyenne des probabilités');
          for (const [k, ctx] of Object.entries(variantes)) P[k] = marches(M.v2.matchProbabilities(ctx, r.HomeTeam, r.AwayTeam));
          const o = { saison: annee, div, iso: jour, journee: Math.min(H.matchs_joues, A.matchs_joues) + 1,
                      zc: Math.max(Math.abs(zConv(H)), Math.abs(zConv(A))),
                      res: r.FTR === 'H' ? 0 : r.FTR === 'D' ? 1 : 2, y25: gh + ga > 2.5 ? 1 : 0, y35: gh + ga > 3.5 ? 1 : 0, ybtts: gh > 0 && ga > 0 ? 1 : 0,
                      P, mk: {}, chk: { h: r.HomeTeam, a: r.AwayTeam, mjH: H.matchs_joues, mjA: A.matchs_joues, derH: H.dernier, derA: A.dernier, tcH: H.tc, tcA: A.tc, convH: H.buts_pour / H.tc, convA: A.buts_pour / A.tc, cL } };
          { const av = [num(r.AvgCH), num(r.AvgCD), num(r.AvgCA)]; if (av.every(c => c > 1)) o.mk.avgc = av; }
          for (const [src, a, b, c] of [['Pinnacle clôture', 'PSCH', 'PSCD', 'PSCA'], ['moyenne clôture', 'AvgCH', 'AvgCD', 'AvgCA']]) {
            const cotes = [num(r[a]), num(r[b]), num(r[c])], d = demarg(cotes);
            if (d) { o.mk.x = d; o.mk.xc = cotes; o.mk.xs = src; break; }
          }
          for (const [src, a, b, clo] of [['Pinnacle clôture', 'PC>2.5', 'PC<2.5', 1], ['moyenne clôture', 'AvgC>2.5', 'AvgC<2.5', 1], ['moyenne avant-match', 'Avg>2.5', 'Avg<2.5', 0], ['moyenne avant-match', 'BbAv>2.5', 'BbAv<2.5', 0]]) {
            const cotes = [num(r[a]), num(r[b])], d = demarg(cotes);
            if (d) { o.mk.o25 = d[0]; o.mk.oc = cotes; o.mk.os = src; o.mk.oclo = clo; break; }
          }
          obs.push(o);
        }
      }
    }
    for (const r of lot) {                    // mise à jour APRÈS les prédictions du jour
      const gh = num(r.FTHG), ga = num(r.FTAG), h = eqSt(r.div, r.HomeTeam), a = eqSt(r.div, r.AwayTeam);
      h.matchs_joues++; a.matchs_joues++; h.buts_pour += gh; h.buts_contre += ga; a.buts_pour += ga; a.buts_contre += gh;
      h.tc += num(r.HST) || 0; a.tc += num(r.AST) || 0;
      for (const c of CAPS) { h.cap[c][0] += Math.min(gh, c); h.cap[c][1] += Math.min(ga, c); a.cap[c][0] += Math.min(ga, c); a.cap[c][1] += Math.min(gh, c); }
      h.hist.push({ t: jours(r.iso), gf: gh, ga }); a.hist.push({ t: jours(r.iso), gf: ga, ga: gh });
      h.dernier = a.dernier = r.iso;
      const kh = cleEq(r.div, r.HomeTeam), ka = cleEq(r.div, r.AwayTeam);
      const e = 1 / (1 + Math.pow(10, -(elo[kh] + ELO_HFA - elo[ka]) / 400)), s = gh > ga ? 1 : gh === ga ? 0.5 : 0;
      const d = ELO_K * gMarge(Math.abs(gh - ga)) * (s - e); elo[kh] += d; elo[ka] -= d;
    }
  }
  for (const { div, rows, enCours } of fichiers) {
    const noms = [...new Set(rows.flatMap(r => [r.HomeTeam, r.AwayTeam]))];
    const eqs = noms.map(n => elo[cleEq(div, n)]).sort((a, b) => a - b);
    finSaison[div] = (eqs[0] + eqs[1] + eqs[2]) / 3;
    if (!enCours && st[div]) for (const n of noms) { const t = st[div][n]; if (t && t.tc) finElo.push({ annee, div, elo: elo[cleEq(div, n)], eloDebut: eloDebut[cleEq(div, n)], g: t.buts_pour, n: t.tc }); }
  }
}
if (fuites) throw new Error(`${fuites} match(s) prédits avec un match du même jour ou postérieur : harnais faux`);

// ------------------------------------------------------------------ rapport
const out = [], W = s => { out.push(s); console.log(s); };
const f4 = x => Number.isFinite(x) ? x.toFixed(4) : '—', sg = x => Number.isFinite(x) ? (x >= 0 ? '+' : '') + x.toFixed(4) : '—', f1 = x => x.toFixed(1);
const MOD4 = ['v1', 'v2', 'v3', 'v2tirs'];
const score = { x: (p, o) => brier3(p.x, o.res), o25: (p, o) => brier2(p.o25, o.y25), o35: (p, o) => brier2(p.o35, o.y35), btts: (p, o) => brier2(p.btts, o.ybtts) };
const lls = { x: (p, o) => ll3(p.x, o.res), o25: (p, o) => ll2(p.o25, o.y25), o35: (p, o) => ll2(p.o35, o.y35), btts: (p, o) => ll2(p.btts, o.ybtts) };
const diff = (L, mk, a, b) => resume(L.map(o => score[mk](o.P[a], o) - score[mk](o.P[b], o)));
const TRANCHE_Z = z => z < 1 ? '<1' : z < 1.5 ? '1-1.5' : z < 2 ? '1.5-2' : '>2';
const TRANCHE_J = j => j <= 8 ? 'J1-8' : j <= 18 ? 'J9-18' : j <= 28 ? 'J19-28' : 'J29+';

W(`# Mesure v1 / v2 / v3 / v2-tirs sur 15 ans football-data — ${new Date().toISOString().slice(0, 10)}`);
W(`\n${obs.length} matchs mesurés (saisons 2014/15 -> 2025/26, 10 championnats, les deux équipes à >= ${MIN_J} matchs, tirs cadrés renseignés). Mêmes matchs pour tous les modèles (comparaison appariée).`);
W(`Elo : maison (K ${ELO_K}, terrain ${ELO_HFA}, échelle x${ELO_ECHELLE} = dispersion ClubElo), rodage 2012-2013. Approximation de l'Elo ClubElo de la prod.`);

W('\n## 0a. Contrôle « au point dans le temps »');
W(`Vérifié pour les ${obs.length} matchs : la date du dernier match inclus dans les stats est strictement antérieure à la date du match prédit (0 violation). Trois exemples tirés au hasard (graine fixe) :`);
W('| match | date | matchs utilisés dom / ext | dernier match inclus dom / ext | tirs cadrés dom / ext |');
W('|---|---|---|---|---|');
let graine = 7; const alea = () => (graine = (graine * 16807) % 2147483647) / 2147483647;
for (let k = 0; k < 3; k++) { const o = obs[Math.floor(alea() * obs.length)], c = o.chk; W(`| ${c.h} – ${c.a} (${o.div}) | ${o.iso} | ${c.mjH} / ${c.mjA} | ${c.derH} / ${c.derA} | ${c.tcH} / ${c.tcA} |`); }
W(`Fidélité : sur ${controleFidelite} journées contrôlées, la v2 K13 recodée et la v2-tirs recodée donnent exactement les indices de model.js ; la v3 est vérifiée égale à la moyenne des probabilités v1 / v2 sur chaque match.`);

// -------- 1. Conversion
W('\n## 1. Conversion des tirs cadrés');
W('SD résiduelle = écart-type « vrai » des conversions d\'équipe sur une saison complète, net du bruit binomial (moyenne des variances par saison). model.js utilise SD = 0,020 partout.');
W('| championnat | saisons | conversion moyenne | tirs cadrés / équipe / saison | SD résiduelle (toutes saisons) | SD 2012-2018 (variante v2tirs_sdmes) | saisons à variance vraie <= 0 |');
W('|---|---|---|---|---|---|---|');
const csvSD = ['championnat;saisons;conversion;tirs_par_equipe;sd_toutes;sd_2012_2018;saisons_variance_negative'];
for (const d of Object.keys(PAYS)) {
  const L = sdLigne[d], pm = L.reduce((s, x) => s + x.p, 0) / L.length, nm = L.reduce((s, x) => s + x.nMoy, 0) / L.length;
  const neg = L.filter(x => x.varVraie <= 0).length, sdAll = sdMesure(d, () => true);
  W(`| ${NOM[d]} | ${L.length} | ${pm.toFixed(3)} | ${nm.toFixed(0)} | ${sdAll.toFixed(3)} | ${SD_CALIB[d].toFixed(3)} | ${neg} |`);
  csvSD.push([NOM[d], L.length, pm.toFixed(4), nm.toFixed(0), sdAll.toFixed(4), SD_CALIB[d].toFixed(4), neg].join(';'));
}
fs.writeFileSync(path.join(OUT, 'conversion_sd.csv'), csvSD.join('\n') + '\n');

W('\nLien conversion – niveau : régression pondérée (tirs cadrés) de la conversion de la saison sur l\'Elo (centré par championnat-saison), par championnat. b = points de conversion pour +100 Elo. Erreur-type robuste (sandwich).');
const csvReg = ['elo;championnat;n;a;b_par_100elo;se_b;z;sd_residu'];
for (const champElo of ['eloDebut', 'elo']) {
W(`\n**Elo ${champElo === 'elo' ? 'de FIN de saison (biaisé vers le haut : l\'Elo de fin de saison contient les buts de cette même conversion)' : 'd\'AVANT-saison (sans circularité)'}**`);
W('| championnat | équipes-saisons | a (conversion à Elo moyen) | b (+100 Elo) | erreur-type de b | z | SD résiduelle brute |');
W('|---|---|---|---|---|---|---|');
for (const d of Object.keys(PAYS)) {
  const L = finElo.filter(x => x.div === d); const groupes = {};
  L.forEach(x => (groupes[x.annee] = groupes[x.annee] || []).push(x));
  const pts = []; for (const g of Object.values(groupes)) { const m = g.reduce((s, x) => s + x[champElo], 0) / g.length; g.forEach(x => pts.push({ x: (x[champElo] - m) / 100, y: x.g / x.n, w: x.n })); }
  const Sw = pts.reduce((s, p) => s + p.w, 0), mx = pts.reduce((s, p) => s + p.w * p.x, 0) / Sw, my = pts.reduce((s, p) => s + p.w * p.y, 0) / Sw;
  const Sxx = pts.reduce((s, p) => s + p.w * (p.x - mx) ** 2, 0), Sxy = pts.reduce((s, p) => s + p.w * (p.x - mx) * (p.y - my), 0);
  const b = Sxy / Sxx, a = my - b * mx;
  const res2 = pts.reduce((s, p) => s + p.w * (p.y - a - b * p.x) ** 2, 0) / Sw;
  const seB = Math.sqrt(res2 / Sxx * Sw / (pts.length - 2) * (pts.length / Sw) * (Sw / pts.length));   // ≈ sqrt(σ² / Σw(x−x̄)²) avec σ² par unité de poids
  const seB2 = Math.sqrt(pts.reduce((s, p) => s + (p.w * (p.x - mx) * (p.y - a - b * p.x)) ** 2, 0)) / Sxx;   // robuste (sandwich)
  void seB;
  W(`| ${NOM[d]} | ${pts.length} | ${a.toFixed(3)} | ${(100 * b).toFixed(2)} pt | ${(100 * seB2).toFixed(2)} | ${(b / seB2).toFixed(1)} | ${Math.sqrt(res2).toFixed(3)} |`);
  csvReg.push([champElo, NOM[d], pts.length, a.toFixed(4), (b).toFixed(5), seB2.toFixed(5), (b / seB2).toFixed(2), Math.sqrt(res2).toFixed(4)].join(';'));
}
}
fs.writeFileSync(path.join(OUT, 'conversion_elo.csv'), csvReg.join('\n') + '\n');

// -------- 2. Marchés globaux
const tous = obs;
W('\n## 2. Résultats globaux (2014/15 -> 2025/26)');
W('Δ = écart moyen de score par match contre la v2 (négatif = meilleur), sd = écart-type de cet écart par match, z = Δ / (sd/√n).');
for (const [mk, titre] of [['o25', 'Plus / moins de 2,5 buts'], ['o35', 'Plus / moins de 3,5 buts'], ['btts', 'Les deux équipes marquent'], ['x', '1/N/2']]) {
  W(`\n### ${titre} — ${tous.length} matchs`);
  W('| modèle | Brier | log-loss | Δ Brier vs v2 | sd de l\'écart | z |');
  W('|---|---|---|---|---|---|');
  for (const m of [...MOD4, 'v2_plafond3', 'v2_plafond4', 'v2_plafond5', 'v2_demivie45', 'v2_demivie60', 'v2_demivie90', 'v2tirs_sdmes', 'v2tirs_elo']) {
    const b = resume(tous.map(o => score[mk](o.P[m], o))), l = resume(tous.map(o => lls[mk](o.P[m], o))), d = diff(tous, mk, m, 'v2');
    W(`| ${m} | ${f4(b.m)} | ${f4(l.m)} | ${m === 'v2' ? '—' : sg(d.m)} | ${m === 'v2' ? '—' : f4(d.sd)} | ${m === 'v2' ? '—' : f1(d.z)} |`);
  }
  if (mk === 'o25') {
    const Lm = tous.filter(o => o.mk.o25 != null && o.mk.oclo);
    const bm = resume(Lm.map(o => brier2(o.mk.o25, o.y25))), b2 = resume(Lm.map(o => score.o25(o.P.v2, o)));
    W(`| marché de clôture (${Lm.length} matchs, 2019+) | ${f4(bm.m)} | | v2 sur ces matchs : ${f4(b2.m)} | | |`);
  }
  if (mk === 'x') {
    const Lm = tous.filter(o => o.mk.x);
    W(`| marché de clôture (${Lm.length} matchs) | ${f4(resume(Lm.map(o => brier3(o.mk.x, o.res))).m)} | ${f4(resume(Lm.map(o => ll3(o.mk.x, o.res))).m)} | v2 sur ces matchs : ${f4(resume(Lm.map(o => brier3(o.P.v2.x, o.res))).m)} | | |`);
  }
  if (mk === 'o35' || mk === 'btts') W('(pas de cotes +3,5 ni « les deux marquent » dans football-data : pas de marché de référence)');
}
W('\nNote : sur les marchés de buts, la v3 = la v2 à l\'identique (la prod affiche les λ et le +2,5 de la v2).');

// -------- dispersion + calibration
W('\n## 2b. Dispersion des probabilités 1/N/2');
W('| modèle | écart-type P(dom) | P(dom) > 60 % | P(dom) < 25 % | favori >= 60 % (« favori net ») | favori < 45 % (« match ouvert ») |');
W('|---|---|---|---|---|---|');
const pct = (L, f) => (100 * L.filter(f).length / L.length).toFixed(1) + ' %';
const LmX = tous.filter(o => o.mk.x);
for (const m of [...MOD4, 'marché']) {
  const L = m === 'marché' ? LmX.map(o => o.mk.x) : tous.map(o => o.P[m].x);
  const sd = resume(L.map(p => p[0])).sd;
  W(`| ${m} | ${sd.toFixed(3)} | ${pct(L, p => p[0] > 0.6)} | ${pct(L, p => p[0] < 0.25)} | ${pct(L, p => Math.max(...p) >= 0.6)} | ${pct(L, p => Math.max(...p) < 0.45)} |`);
}
W('\nDispersion du +2,5 : ' + [...['v1', 'v2', 'v2tirs'], 'marché'].map(m => {
  const L = m === 'marché' ? tous.filter(o => o.mk.o25 != null && o.mk.oclo).map(o => o.mk.o25) : tous.map(o => o.P[m].o25);
  return `${m} sd ${resume(L).sd.toFixed(3)}, >= 60 % ${pct(L, p => p >= 0.6)}, <= 40 % ${pct(L, p => p <= 0.4)}`;
}).join(' · '));

W('\n## 2c. Calibration (tranches de 5 %, tranches de moins de 200 matchs omises ; CSV complet : calibration.csv)');
const csvCal = ['marche;modele;tranche;n;annonce;observe'];
function calib(mk, m, getP, getY, L) {
  const b = {};
  L.forEach(o => { const p = getP(o), k = Math.min(19, Math.floor(p * 20)); (b[k] = b[k] || { n: 0, p: 0, y: 0 }); b[k].n++; b[k].p += p; b[k].y += getY(o); });
  return Object.keys(b).map(Number).sort((a, c) => a - c).map(k => { const x = b[k]; csvCal.push([mk, m, `${k * 5}-${k * 5 + 5}`, x.n, (x.p / x.n).toFixed(4), (x.y / x.n).toFixed(4)].join(';')); return { k, ...x }; });
}
for (const [mk, titre, getY, mods] of [['o25', 'P(+2,5)', o => o.y25, ['v1', 'v2', 'v2tirs', 'marché']], ['xdom', 'P(victoire dom)', o => (o.res === 0 ? 1 : 0), ['v1', 'v2', 'v3', 'marché']], ['xfav', 'P(favori)', null, ['v1', 'v2', 'v3', 'marché']]]) {
  W(`\n**${titre}** — annoncé -> observé (n)`);
  W('| tranche | ' + mods.join(' | ') + ' |'); W('|---|' + mods.map(() => '---|').join(''));
  const res = {};
  for (const m of mods) {
    let L = tous, getP;
    if (m === 'marché') { L = mk === 'o25' ? tous.filter(o => o.mk.o25 != null && o.mk.oclo) : LmX; getP = mk === 'o25' ? o => o.mk.o25 : mk === 'xdom' ? o => o.mk.x[0] : o => Math.max(...o.mk.x); }
    else getP = mk === 'o25' ? o => o.P[m].o25 : mk === 'xdom' ? o => o.P[m].x[0] : o => Math.max(...o.P[m].x);
    const gy = getY || (m === 'marché' ? o => (o.mk.x.indexOf(Math.max(...o.mk.x)) === o.res ? 1 : 0) : o => (o.P[m].x.indexOf(Math.max(...o.P[m].x)) === o.res ? 1 : 0));
    res[m] = Object.fromEntries(calib(mk, m, getP, gy, L).map(x => [x.k, x]));
  }
  for (let k = 0; k < 20; k++) {
    const cells = mods.map(m => { const x = res[m][k]; return x && x.n >= 200 ? `${(100 * x.p / x.n).toFixed(0)} -> ${(100 * x.y / x.n).toFixed(1)} (${x.n})` : ''; });
    if (cells.some(Boolean)) W(`| ${k * 5}-${k * 5 + 5} % | ${cells.join(' | ')} |`);
  }
}
fs.writeFileSync(path.join(OUT, 'calibration.csv'), csvCal.join('\n') + '\n');

W('\n## 2d. Hors échantillon strict : saisons 2019/20 -> 2025/26 seulement (réglages choisis avant 2019)');
W('| modèle | marché | n | Brier | Δ vs v2 | sd | z |');
W('|---|---|---|---|---|---|---|');
{ const Lt = tous.filter(o => !CALIB(o.saison));
  for (const mk of ['o25', 'btts', 'x']) for (const m of ['v2', 'v2tirs', 'v2tirs_sdmes', 'v2tirs_elo', 'v2_K30', 'v2_demivie90', 'v2_plafond4', 'v3', 'v1']) {
    if (mk !== 'x' && m === 'v3') continue;
    const d = diff(Lt, mk, m, 'v2');
    W(`| ${m} | ${mk} | ${Lt.length} | ${f4(resume(Lt.map(o => score[mk](o.P[m], o))).m)} | ${m === 'v2' ? '—' : sg(d.m)} | ${m === 'v2' ? '—' : f4(d.sd)} | ${m === 'v2' ? '—' : f1(d.z)} |`);
  } }

// -------- 3. Découpages
W('\n## 3a. Par écart de conversion (max des deux équipes, en erreurs-types binomiales, au moment du match)');
W('| tranche | n | Brier +2,5 v2 | v2-tirs | Δ v2tirs − v2 | sd | z | Δ v2tirs_sdmes − v2 | z | Δ v2tirs_elo − v2 | z | Brier 1X2 v2 | Δ 1X2 v2tirs − v2 | z |');
W('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
for (const tz of ['<1', '1-1.5', '1.5-2', '>2']) {
  const L = tous.filter(o => TRANCHE_Z(o.zc) === tz), d = diff(L, 'o25', 'v2tirs', 'v2'), ds = diff(L, 'o25', 'v2tirs_sdmes', 'v2'), de = diff(L, 'o25', 'v2tirs_elo', 'v2'), dx = diff(L, 'x', 'v2tirs', 'v2');
  W(`| ${tz} ET | ${L.length} | ${f4(resume(L.map(o => score.o25(o.P.v2, o))).m)} | ${f4(resume(L.map(o => score.o25(o.P.v2tirs, o))).m)} | ${sg(d.m)} | ${f4(d.sd)} | ${f1(d.z)} | ${sg(ds.m)} | ${f1(ds.z)} | ${sg(de.m)} | ${f1(de.z)} | ${f4(resume(L.map(o => score.x(o.P.v2, o))).m)} | ${sg(dx.m)} | ${f1(dx.z)} |`);
}
const ecartT = tz => { const L = tous.filter(o => TRANCHE_Z(o.zc) === tz); return resume(L.map(o => Math.abs(o.P.v2tirs.o25 - o.P.v2.o25))).m; };
W(`\nÉcart moyen |P(+2,5) v2-tirs − v2| par tranche : ${['<1', '1-1.5', '1.5-2', '>2'].map(t => `${t} ET ${(100 * ecartT(t)).toFixed(1)} pt`).join(' · ')}.`);

W('\n## 3b. Par journée (journée = matchs déjà joués par l\'équipe qui en a le moins + 1 ; MIN_J = 3, donc J1-8 = J4-8)');
W('| tranche | n | Brier +2,5 v2 | Δ v2tirs | z | Δ plafond 3 | z | Δ plafond 4 | z | Δ demi-vie 60 j | z | Brier 1X2 v1 | v2 | v3 | Δ 1X2 v3 − v2 | z |');
W('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
for (const tj of ['J1-8', 'J9-18', 'J19-28', 'J29+']) {
  const L = tous.filter(o => TRANCHE_J(o.journee) === tj);
  const d = m => diff(L, 'o25', m, 'v2'), dx = diff(L, 'x', 'v3', 'v2');
  const c = ['v2tirs', 'v2_plafond3', 'v2_plafond4', 'v2_demivie60'].map(m => { const r = d(m); return `${sg(r.m)} | ${f1(r.z)}`; }).join(' | ');
  W(`| ${tj} | ${L.length} | ${f4(resume(L.map(o => score.o25(o.P.v2, o))).m)} | ${c} | ${['v1', 'v2', 'v3'].map(m => f4(resume(L.map(o => score.x(o.P[m], o))).m)).join(' | ')} | ${sg(dx.m)} | ${f1(dx.z)} |`);
}
W('\n**K optimal par tranche de journées** (choisi sur 2014-2018 au Brier +2,5, mesuré sur 2019-2025 contre K 13) :');
W('| tranche | K choisi (2014-2018) | Brier +2,5 par K sur 2014-2018 | n test | Δ K choisi − K13 (2019-2025) | sd | z |');
W('|---|---|---|---|---|---|---|');
for (const tj of ['J1-8', 'J9-18', 'J19-28', 'J29+']) {
  const Lc = tous.filter(o => TRANCHE_J(o.journee) === tj && CALIB(o.saison)), Lt = tous.filter(o => TRANCHE_J(o.journee) === tj && !CALIB(o.saison));
  const bK = GRILLE_K.map(K => [K, resume(Lc.map(o => score.o25(o.P['v2_K' + K], o))).m]);
  const best = bK.reduce((a, b) => (b[1] < a[1] ? b : a))[0];
  const d = diff(Lt, 'o25', 'v2_K' + best, 'v2_K13');
  W(`| ${tj} | ${best} | ${bK.map(([K, b]) => `K${K} ${b.toFixed(4)}`).join(' · ')} | ${Lt.length} | ${best === 13 ? '0' : sg(d.m)} | ${best === 13 ? '—' : f4(d.sd)} | ${best === 13 ? '—' : f1(d.z)} |`);
}

W('\n## 3c. Par championnat');
W('| championnat | n | Brier +2,5 v2 | Δ v2tirs | z | Δ plafond 4 | z | clôture +2,5 (n, 2019+) | v2 sur ces matchs | Brier 1X2 v1 | v2 | v3 | v2tirs | clôture 1X2 (n) | v2 sur ces matchs |');
W('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
for (const dv of Object.keys(PAYS)) {
  const L = tous.filter(o => o.div === dv), d = diff(L, 'o25', 'v2tirs', 'v2'), dp = diff(L, 'o25', 'v2_plafond4', 'v2');
  const Lo = L.filter(o => o.mk.o25 != null && o.mk.oclo), Lx = L.filter(o => o.mk.x);
  W(`| ${NOM[dv]} | ${L.length} | ${f4(resume(L.map(o => score.o25(o.P.v2, o))).m)} | ${sg(d.m)} | ${f1(d.z)} | ${sg(dp.m)} | ${f1(dp.z)} | ${f4(resume(Lo.map(o => brier2(o.mk.o25, o.y25))).m)} (${Lo.length}) | ${f4(resume(Lo.map(o => score.o25(o.P.v2, o))).m)} | ${MOD4.map(m => f4(resume(L.map(o => score.x(o.P[m], o))).m)).join(' | ')} | ${f4(resume(Lx.map(o => brier3(o.mk.x, o.res))).m)} (${Lx.length}) | ${f4(resume(Lx.map(o => score.x(o.P.v2, o))).m)} |`);
}

// -------- 4. Le juge : la clôture
W('\n## 4. Contre la cote de clôture (démarginée, méthode de la puissance)');
W('1X2 : Pinnacle clôture (PSC*), sinon moyenne clôture (AvgC*). +2,5 : Pinnacle clôture (PC>2.5), sinon moyenne clôture (AvgC>2.5) — publiées à partir de 2019/20 seulement. Rendement = mise 1 sur l\'issue que le modèle juge sous-cotée, à la cote de clôture brute (marge comprise).');
W('\n### 4a. Brier modèle − Brier clôture (apparié ; > 0 = la clôture est meilleure)');
W('| championnat | marché | n | v1 | v2 | v3 | v2tirs | z (v2) |');
W('|---|---|---|---|---|---|---|---|');
const csvJuge = ['championnat;marche;n;' + MOD4.map(m => `delta_${m};z_${m}`).join(';')];
for (const dv of [...Object.keys(PAYS), 'tous']) for (const mk of ['x', 'o25']) {
  const L = tous.filter(o => (dv === 'tous' || o.div === dv) && (mk === 'x' ? o.mk.x : o.mk.o25 != null && o.mk.oclo));
  const r = MOD4.map(m => resume(L.map(o => mk === 'x' ? brier3(o.P[m].x, o.res) - brier3(o.mk.x, o.res) : brier2(o.P[m].o25, o.y25) - brier2(o.mk.o25, o.y25))));
  W(`| ${dv === 'tous' ? '**tous**' : NOM[dv]} | ${mk === 'x' ? '1X2' : '+2,5'} | ${L.length} | ${r.map(x => sg(x.m)).join(' | ')} | ${f1(r[1].z)} |`);
  csvJuge.push([dv === 'tous' ? 'tous' : NOM[dv], mk, L.length, ...r.flatMap(x => [x.m.toFixed(5), x.z.toFixed(2)])].join(';'));
}
fs.writeFileSync(path.join(OUT, 'contre_cloture.csv'), csvJuge.join('\n') + '\n');

W('\n### 4b. Quand le modèle s\'écarte de la clôture de plus de 5 points : qui a raison ?');
W('Pour le 1X2 : issue où (P modèle − P clôture) est la plus grande, si > 5 pts. Pour le +2,5 : plus ou moins selon le signe de l\'écart, si |écart| > 5 pts. « Fréquence observée » = taux de réalisation de l\'issue choisie.');
W('| modèle | marché | matchs concernés | part des matchs | P modèle moyenne | P clôture moyenne | fréquence observée | rendement à la clôture | erreur-type | z |');
W('|---|---|---|---|---|---|---|---|---|---|');
const csvEc = ['modele;marche;championnat;n;p_modele;p_cloture;observe;rendement;se;z'];
function ecarts(m, mk, L) {
  const paris = [];
  for (const o of L) {
    if (mk === 'x') {
      if (!o.mk.x) continue;
      const e = o.P[m].x.map((p, i) => p - o.mk.x[i]), i = e.indexOf(Math.max(...e));
      if (e[i] <= 0.05) continue;
      paris.push({ pm: o.P[m].x[i], pc: o.mk.x[i], y: o.res === i ? 1 : 0, c: o.mk.xc[i] });
    } else {
      if (o.mk.o25 == null || !o.mk.oclo) continue;
      const e = o.P[m].o25 - o.mk.o25; if (Math.abs(e) <= 0.05) continue;
      const over = e > 0;
      paris.push({ pm: over ? o.P[m].o25 : 1 - o.P[m].o25, pc: over ? o.mk.o25 : 1 - o.mk.o25, y: over ? o.y25 : 1 - o.y25, c: over ? o.mk.oc[0] : o.mk.oc[1] });
    }
  }
  const g = resume(paris.map(p => p.y ? p.c - 1 : -1));
  return { n: paris.length, pm: resume(paris.map(p => p.pm)).m, pc: resume(paris.map(p => p.pc)).m, y: resume(paris.map(p => p.y)).m, g };
}
for (const mk of ['x', 'o25']) for (const m of [...MOD4, 'v2_plafond4']) {
  if (mk === 'o25' && m === 'v3') continue;
  const base = tous.filter(o => mk === 'x' ? o.mk.x : o.mk.o25 != null && o.mk.oclo), r = ecarts(m, mk, base);
  W(`| ${m} | ${mk === 'x' ? '1X2' : '+2,5'} | ${r.n} | ${(100 * r.n / base.length).toFixed(0)} % | ${(100 * r.pm).toFixed(1)} % | ${(100 * r.pc).toFixed(1)} % | ${(100 * r.y).toFixed(1)} % | ${(100 * r.g.m).toFixed(1)} % | ${(100 * r.g.se).toFixed(1)} | ${f1(r.g.z)} |`);
  for (const dv of Object.keys(PAYS)) { const rr = ecarts(m, mk, base.filter(o => o.div === dv)); csvEc.push([m, mk, NOM[dv], rr.n, rr.pm.toFixed(4), rr.pc.toFixed(4), rr.y.toFixed(4), rr.g.m.toFixed(4), rr.g.se.toFixed(4), rr.g.z.toFixed(2)].join(';')); }
}
fs.writeFileSync(path.join(OUT, 'ecarts_cloture.csv'), csvEc.join('\n') + '\n');
W('\nPar championnat (v2, +2,5 et 1X2, rendement ± erreur-type) : ' + Object.keys(PAYS).map(dv => {
  const bo = tous.filter(o => o.div === dv), a = ecarts('v2', 'o25', bo), b = ecarts('v2', 'x', bo);
  return `${NOM[dv]} +2,5 ${(100 * a.g.m).toFixed(1)} ± ${(100 * a.g.se).toFixed(1)} % (${a.n}), 1X2 ${(100 * b.g.m).toFixed(1)} ± ${(100 * b.g.se).toFixed(1)} % (${b.n})`;
}).join(' · '));

// -------- Favoris nets seulement
W('\n## 5. Zone « favori net » : pari sur le favori quand le modèle lui donne >= 60 %');
W('Mise 1 sur le favori du modèle (jamais le nul), à la cote de clôture : Pinnacle si disponible, sinon moyenne des bookmakers. Colonne « moyenne bookmakers » : même pari à la cote moyenne de clôture (2019+), plus proche d\'une cote grand public.');
const favNet = (o, m, lo, hi) => { const p = o.P[m].x, i = p[0] >= p[2] ? 0 : 2; return p[i] >= lo && p[i] < hi && p[i] === Math.max(...p) ? i : -1; };
function zone(L, m, lo, hi, filtre) {
  const P = [];
  for (const o of L) { if (!o.mk.x) continue; const i = favNet(o, m, lo, hi); if (i < 0 || (filtre && !filtre(o, i))) continue;
    P.push({ pm: o.P[m].x[i], pc: o.mk.x[i], y: o.res === i ? 1 : 0, c: o.mk.xc[i], ca: o.mk.avgc ? o.mk.avgc[i] : null }); }
  const g = resume(P.map(q => q.y ? q.c - 1 : -1)), Pa = P.filter(q => q.ca), ga = resume(Pa.map(q => q.y ? q.ca - 1 : -1));
  return { n: P.length, pm: resume(P.map(q => q.pm)).m, pc: resume(P.map(q => q.pc)).m, y: resume(P.map(q => q.y)).m, cote: resume(P.map(q => q.c)).m, g, na: Pa.length, ga };
}
const ligneZ = (lab, r) => W(`| ${lab} | ${r.n} | ${(100 * r.pm).toFixed(1)} % | ${(100 * r.pc).toFixed(1)} % | ${(100 * r.y).toFixed(1)} % | ${r.cote.toFixed(2)} | ${(100 * r.g.m).toFixed(1)} % ± ${(100 * r.g.se).toFixed(1)} | ${r.na ? (100 * r.ga.m).toFixed(1) + ' % ± ' + (100 * r.ga.se).toFixed(1) + ' (' + r.na + ')' : '—'} |`);
const teteZ = () => { W('| sélection | paris | P modèle | P clôture | gagnés | cote moyenne | rendement (Pinnacle) | rendement (moyenne bookmakers) |'); W('|---|---|---|---|---|---|---|---|'); };
for (const m of ['v2', 'v3']) {
  W(`\n### ${m}`); teteZ();
  ligneZ('favori >= 60 %', zone(tous, m, 0.6, 2));
  for (const [lo, hi] of [[0.6, 0.65], [0.65, 0.7], [0.7, 0.8], [0.8, 2]]) ligneZ(`${100 * lo}-${hi > 1 ? '100' : 100 * hi} %`, zone(tous, m, lo, hi));
  ligneZ('>= 60 % et marché d\'accord (écart <= 5 pts)', zone(tous, m, 0.6, 2, (o, i) => Math.abs(o.P[m].x[i] - o.mk.x[i]) <= 0.05));
  ligneZ('>= 60 % et modèle plus optimiste que le marché (> 5 pts)', zone(tous, m, 0.6, 2, (o, i) => o.P[m].x[i] - o.mk.x[i] > 0.05));
  ligneZ('>= 60 % et modèle moins optimiste que le marché (> 5 pts)', zone(tous, m, 0.6, 2, (o, i) => o.mk.x[i] - o.P[m].x[i] > 0.05));
  ligneZ('>= 60 %, début de saison (J4-8)', zone(tous.filter(o => o.journee <= 8), m, 0.6, 2));
  ligneZ('>= 60 %, favori à l\'extérieur', zone(tous, m, 0.6, 2, (o, i) => i === 2));
}
W('\nPar championnat (v3, favori >= 60 %) :'); teteZ();
for (const dv of Object.keys(PAYS)) ligneZ(NOM[dv], zone(tous.filter(o => o.div === dv), 'v3', 0.6, 2));

// -------- Tableau principal CSV
const csvMain = ['championnat;tranche_conversion;tranche_journees;n_matchs;brier_v1;brier_v2;brier_v3;brier_v2tirs;n_cloture;brier_cloture;brier_v2_sur_cloture;ecart_moyen_v2tirs_moins_v2;ecart_type_de_cet_ecart;z'];
for (const dv of ['tous', ...Object.keys(PAYS)]) for (const tz of ['tous', '<1', '1-1.5', '1.5-2', '>2']) for (const tj of ['tous', 'J1-8', 'J9-18', 'J19-28', 'J29+']) {
  const L = tous.filter(o => (dv === 'tous' || o.div === dv) && (tz === 'tous' || TRANCHE_Z(o.zc) === tz) && (tj === 'tous' || TRANCHE_J(o.journee) === tj));
  if (L.length < 30) continue;
  const Lo = L.filter(o => o.mk.o25 != null && o.mk.oclo), d = diff(L, 'o25', 'v2tirs', 'v2');
  csvMain.push([dv === 'tous' ? 'tous' : NOM[dv], tz, tj, L.length, ...MOD4.map(m => resume(L.map(o => score.o25(o.P[m], o))).m.toFixed(5)), Lo.length,
    Lo.length ? resume(Lo.map(o => brier2(o.mk.o25, o.y25))).m.toFixed(5) : '', Lo.length ? resume(Lo.map(o => score.o25(o.P.v2, o))).m.toFixed(5) : '', d.m.toFixed(5), d.sd.toFixed(5), d.z.toFixed(2)].join(';'));
}
fs.writeFileSync(path.join(OUT, 'tableau_principal_plus25.csv'), csvMain.join('\n') + '\n');
W('\nTableau principal (plus / moins de 2,5, toutes combinaisons championnat × tranche de conversion × tranche de journées, n >= 30) : `tableau_principal_plus25.csv`. NB : brier_v3 = brier_v2 sur ce marché.');

fs.writeFileSync(path.join(OUT, 'rapport-brut.md'), out.join('\n') + '\n');
console.log('\n-> ' + path.relative(ROOT, OUT));
