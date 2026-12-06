#!/usr/bin/env node
/*
 * Correction des nuls (2026-12-06) : le résultat dépend-il du jour de la semaine ou de l'heure du
 * coup d'envoi, au-delà de ce que le modèle (v3, model.js tel quel, Elo maison comme retro_test_1x2.js) et le
 * Question : la v3 sous-estime les nuls (+1,2 pt observés, z 5,8, étude horaire du 05/12) et ses favoris nets gagnent
 * plus qu'annoncé. Deux variantes FIXÉES AVANT de regarder (une seule comparaison principale chacune) :
 *  (a) v3-DC : Dixon-Coles (rho) appliqué aux λ de la v1 ET de la v2, puis moyenne 50/50 comme la v3 ;
 *  (b) v3-N  : inflation simple des nuls, pN' = pN·(1+δ), 1 et 2 réduits proportionnellement.
 * rho et δ réglés sur 2014/15 -> 2018/19 (Brier mini), mesurés sur 2019/20 -> 2025/26 (Brier, log-loss, nuls,
 * favori net >= 60 % : gagnés / annoncés / rendement à la clôture, conseil « nul > 28 % »).
 * Usage : ELO_ECHELLE=0.75 node tools/retro_test_nuls.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const M = require(path.join(ROOT, 'model.js'));
const DATA = path.join(ROOT, 'donnees', 'football-data');
const ELO_K = 20, ELO_HFA = 65, ELO_DEPART = 1500;
// Échelle : l'Elo maison est ~1,3x plus étalé que ClubElo (voir le contrôle du rapport). ELO_ECHELLE=0.75
// resserre les écarts autour de la moyenne de la division au moment de la prédiction (réglage tiré de la
// comparaison avec ClubElo, pas des résultats). Défaut 1 = Elo maison brut.
const ELO_ECHELLE = Number(process.env.ELO_ECHELLE || 1);
const MIN_J = 3, DEBUT_MESURE = 2014, RECENT = s => s >= 2021 && s <= 2025;
const PAYS = { E0: 'ENG', E1: 'ENG', F1: 'FRA', F2: 'FRA', SP1: 'ESP', I1: 'ITA', D1: 'GER', N1: 'NED', P1: 'POR', T1: 'TUR' };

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
const brier3 = (p, r) => ['H', 'D', 'A'].reduce((s, k, i) => s + (p[i] - (r === k ? 1 : 0)) ** 2, 0);
const ll3 = (p, r) => -Math.log(Math.max(p[['H', 'D', 'A'].indexOf(r)], 1e-12));
function resume(v) { const n = v.length, m = v.reduce((a, b) => a + b, 0) / n; const sd = Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (n - 1)); return { n, m, se: sd / Math.sqrt(n) }; }

// ---------------------------------------------------------------- chargement (toutes divisions, ordre chronologique)
const inv = JSON.parse(fs.readFileSync(path.join(DATA, 'inventaire.json'), 'utf8')).fichiers;
const saisons = {};      // annee -> [{div, rows}]
for (const cle of Object.keys(inv)) {
  const f = inv[cle], annee = Number(f.saison.slice(0, 4));
  const rows = parseCSV(fs.readFileSync(path.join(DATA, cle + '.csv'), 'utf8'))
    .filter(r => r.Date && r.FTHG !== '' && r.FTR).map(r => ({ ...r, iso: dateISO(r.Date), div: f.division }));
  (saisons[annee] = saisons[annee] || []).push({ div: f.division, rows, enCours: f.saison_en_cours });
}

const elo = {};                                  // "PAYS:nom" -> Elo
const finSaison = {};                            // div -> Elo moyen des 3 derniers à la fin de la saison précédente
const cleEq = (div, nom) => `${PAYS[div]}:${nom}`;
function g(n) { return n <= 1 ? 1 : n === 2 ? 1.5 : (11 + n) / 8; }

const obs = [];
for (const annee of Object.keys(saisons).map(Number).sort()) {
  const fichiers = saisons[annee];
  // Nouvelles équipes : moyenne des 3 derniers de leur division la saison précédente (sinon départ).
  for (const { div, rows } of fichiers) {
    for (const r of rows) for (const n of [r.HomeTeam, r.AwayTeam]) {
      const k = cleEq(div, n);
      if (elo[k] == null) elo[k] = finSaison[div] != null ? finSaison[div] : ELO_DEPART - (div === 'E1' || div === 'F2' ? 150 : 0);
    }
  }
  const tous = fichiers.flatMap(f => f.rows.map(r => ({ ...r, enCours: f.enCours }))).sort((a, b) => a.iso.localeCompare(b.iso));
  const st = {};                                 // stats de saison par division puis équipe
  const eqSt = (div, n) => { st[div] = st[div] || {}; return (st[div][n] = st[div][n] || { team_id: n, championnat: div, matchs_joues: 0, buts_pour: 0, buts_contre: 0 }); };
  for (let i = 0; i < tous.length;) {
    const jour = tous[i].iso, lot = [];
    while (i < tous.length && tous[i].iso === jour) lot.push(tous[i++]);
    if (annee >= DEBUT_MESURE && !lot[0].enCours) {
      for (const div of [...new Set(lot.map(r => r.div))]) {
        const teams = Object.values(st[div] || {}).filter(t => t.matchs_joues > 0);
        const ids = new Set(teams.map(t => t.team_id));
        const pret = lot.filter(r => r.div === div && ids.has(r.HomeTeam) && ids.has(r.AwayTeam)
          && st[div][r.HomeTeam].matchs_joues >= MIN_J && st[div][r.AwayTeam].matchs_joues >= MIN_J);
        if (!pret.length) continue;
        const moyDiv = teams.reduce((x, t) => x + elo[cleEq(div, t.team_id)], 0) / teams.length;
        const eloData = { equipes: Object.fromEntries(teams.map(t => [t.team_id, { elo: moyDiv + ELO_ECHELLE * (elo[cleEq(div, t.team_id)] - moyDiv) }])), moyennes_championnats: {} };
        const ctx3 = M.v3.prepare(teams, eloData, { equipes: {} });
        for (const r of pret) {
          const p3 = M.v3.matchProbabilities(ctx3, r.HomeTeam, r.AwayTeam);
          if (!p3 || p3.v3Repli) throw new Error('v3 incalculable : ' + r.HomeTeam + ' - ' + r.AwayTeam);
          const p1 = M.v1.matchProbabilities(ctx3.v1[r.HomeTeam], ctx3.v1[r.AwayTeam]);
          const p2 = M.v2.matchProbabilities(ctx3.v2, r.HomeTeam, r.AwayTeam);
          const o = { saison: annee, div, res: r.FTR, gh: num(r.FTHG), ga: num(r.FTAG),
                      m1: [p1.pHome, p1.pDraw, p1.pAway, p1.lambdaHome, p1.lambdaAway],
                      m2: [p2.pHome, p2.pDraw, p2.pAway, p2.lambdaHome, p2.lambdaAway],
                      p: { v3: [p3.pHome, p3.pDraw, p3.pAway], v2: [p2.pHome, p2.pDraw, p2.pAway] } };
          for (const [src, a, b, c] of [['Pinnacle', 'PSCH', 'PSCD', 'PSCA'], ['Betfair', 'BFECH', 'BFECD', 'BFECA'], ['moyenne', 'AvgCH', 'AvgCD', 'AvgCA']]) {
            const cotes = [num(r[a]), num(r[b]), num(r[c])], d = M.marche.demarginer(cotes);
            if (d) { o.p.marche = [d.pHome, d.pDraw, d.pAway]; o.cotes = cotes; o.src = src; break; }
          }
          obs.push(o);
        }
      }
    }
    // Mise à jour APRÈS les prédictions du jour : stats de saison puis Elo.
    for (const r of lot) {
      const gh = num(r.FTHG), ga = num(r.FTAG), h = eqSt(r.div, r.HomeTeam), a = eqSt(r.div, r.AwayTeam);
      h.matchs_joues++; a.matchs_joues++; h.buts_pour += gh; h.buts_contre += ga; a.buts_pour += ga; a.buts_contre += gh;
      const kh = cleEq(r.div, r.HomeTeam), ka = cleEq(r.div, r.AwayTeam);
      const e = 1 / (1 + Math.pow(10, -(elo[kh] + ELO_HFA - elo[ka]) / 400));
      const s = gh > ga ? 1 : gh === ga ? 0.5 : 0;
      const d = ELO_K * g(Math.abs(gh - ga)) * (s - e);
      elo[kh] += d; elo[ka] -= d;
    }
  }
  // Fin de saison : Elo moyen des 3 derniers (par Elo) de chaque division, pour les arrivants suivants.
  for (const { div, rows } of fichiers) {
    const eqs = [...new Set(rows.flatMap(r => [r.HomeTeam, r.AwayTeam]))].map(n => elo[cleEq(div, n)]).sort((a, b) => a - b);
    finSaison[div] = (eqs[0] + eqs[1] + eqs[2]) / 3;
  }
}


// ---------------------------------------------------------------- créneaux
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const decalage = o => {
  if (o.div === 'E0' || o.div === 'E1') return 0;
  if (o.div === 'T1') { const m = Number(o.iso.slice(5, 7)); return m >= 4 && m <= 10 ? 2 : 3; }
  return 1;
};

// ---------------------------------------------------------------- variantes
const pois = (k, l) => Math.exp(-l) * l ** k / (k === 0 || k === 1 ? 1 : 2);
// Dixon-Coles : tau sur 0-0, 1-0, 0-1, 1-1 (la somme reste 1). Ajoute les écarts aux issues du modèle.
function dc(m, rho) {
  const [h, d, a, lh, la] = m, p00 = pois(0, lh) * pois(0, la), p10 = pois(1, lh) * pois(0, la), p01 = pois(0, lh) * pois(1, la), p11 = pois(1, lh) * pois(1, la);
  return [h + la * rho * p10, d - lh * la * rho * p00 - rho * p11, a + lh * rho * p01];
}
const moy = (x, y) => [0, 1, 2].map(i => (x[i] + y[i]) / 2);
const v3dc = (o, rho) => moy(dc(o.m1, rho), dc(o.m2, rho));
const v3n = (o, dl) => { const [h, d, a] = o.p.v3, d2 = d * (1 + dl), f = (1 - d2) / (h + a); return [h * f, d2, a * f]; };
const R = ['H', 'D', 'A'];
const reglage = obs.filter(o => o.saison <= 2018), mesure = obs.filter(o => o.saison >= 2019);
const brierMoy = (L, f) => L.reduce((s, o) => s + brier3(f(o), o.res), 0) / L.length;
let best = { rho: 0, b: Infinity }; for (let rho = -0.3; rho <= 0.1001; rho += 0.01) { const b = brierMoy(reglage, o => v3dc(o, rho)); if (b < best.b) best = { rho: +rho.toFixed(2), b }; }
let bestN = { dl: 0, b: Infinity }; for (let dl = 0; dl <= 0.2001; dl += 0.01) { const b = brierMoy(reglage, o => v3n(o, dl)); if (b < bestN.b) bestN = { dl: +dl.toFixed(2), b }; }

// Exploratoire (ajouté APRÈS le premier résultat, car la v2 seule reste la meilleure) : Dixon-Coles sur la v2.
let best2 = { rho: 0, b: Infinity }; for (let rho = -0.3; rho <= 0.1001; rho += 0.01) { const b = brierMoy(reglage, o => dc(o.m2, rho)); if (b < best2.b) best2 = { rho: +rho.toFixed(2), b }; }
const out = [], P = s => { out.push(s); console.log(s); };
const f3 = x => x.toFixed(4), pc = x => (100 * x).toFixed(1);
P(`# Correction des nuls — ${new Date().toISOString().slice(0, 10)} (Elo maison, échelle x${ELO_ECHELLE})`);
P(`Réglage 2014/15 -> 2018/19 (${reglage.length} matchs) : rho Dixon-Coles = ${best.rho}, inflation des nuls δ = ${bestN.dl} ; exploratoire v2-DC : rho = ${best2.rho}. Mesure 2019/20 -> 2025/26 : ${mesure.length} matchs.`);
const modeles = { v2: o => o.p.v2, v3: o => o.p.v3, 'v3-DC': o => v3dc(o, best.rho), 'v3-N': o => v3n(o, bestN.dl), 'v2-DC (explo.)': o => dc(o.m2, best2.rho) };
P('\n| modèle | Brier | Δ vs v3 (z) | log-loss | nuls annoncés | nuls observés | écart nuls (z) |');
P('|---|---|---|---|---|---|---|');
const nulObs = mesure.filter(o => o.res === 'D').length / mesure.length;
for (const [k, f] of Object.entries(modeles)) {
  const b = mesure.map(o => brier3(f(o), o.res)), d = resume(mesure.map((o, i) => b[i] - brier3(o.p.v3, o.res)));
  const ecN = resume(mesure.map(o => (o.res === 'D' ? 1 : 0) - f(o)[1]));
  P(`| ${k} | ${f3(resume(b).m)} | ${k === 'v3' ? '—' : (d.m >= 0 ? '+' : '') + d.m.toFixed(4) + ' (' + (d.m / d.se).toFixed(1) + ')'} | ${f3(resume(mesure.map(o => ll3(f(o), o.res))).m)} | ${pc(mesure.reduce((s, o) => s + f(o)[1], 0) / mesure.length)} % | ${pc(nulObs)} % | ${(ecN.m >= 0 ? '+' : '') + pc(ecN.m)} (${(ecN.m / ecN.se).toFixed(1)}) |`);
}
// Par tranche de nul annoncé : calibration
P('\nCalibration des nuls par tranche annoncée (mesure) :');
P('| tranche | matchs | v3 annonce / observé | v3-DC annonce / observé |'); P('|---|---|---|---|');
for (const [lo, hi] of [[0, .22], [.22, .25], [.25, .28], [.28, .31], [.31, 1]]) {
  const L = mesure.filter(o => o.p.v3[1] >= lo && o.p.v3[1] < hi); if (!L.length) continue;
  const ob = L.filter(o => o.res === 'D').length / L.length;
  P(`| ${pc(lo)}-${hi < 1 ? pc(hi) : '…'} % | ${L.length} | ${pc(L.reduce((s, o) => s + o.p.v3[1], 0) / L.length)} / ${pc(ob)} | ${pc(L.reduce((s, o) => s + v3dc(o, best.rho)[1], 0) / L.length)} / ${pc(ob)} |`);
}
// Zone de pari : favori net (>= 60 % affiché), à la cote de clôture
P('\nFavori net (>= 60 % affiché, hors nul) — mesure :');
P('| modèle | paris | gagnés | annoncé | écart (z) | rendement clôture |'); P('|---|---|---|---|---|---|');
for (const [k, f] of Object.entries(modeles)) {
  const L = []; for (const o of mesure) { const p = f(o), i = p[0] >= p[2] ? 0 : 2; if (Math.round(100 * p[i]) >= 60) L.push({ o, i, p: p[i] }); }
  const g = L.map(x => (x.o.res === R[x.i] ? 1 : 0)), e = resume(L.map((x, j) => g[j] - x.p));
  const avec = L.filter(x => x.o.cotes && x.o.cotes[x.i]), rend = avec.reduce((s, x) => s + (x.o.res === R[x.i] ? x.o.cotes[x.i] - 1 : -1), 0) / avec.length;
  P(`| ${k} | ${L.length} | ${pc(g.reduce((a, b) => a + b, 0) / L.length)} % | ${pc(L.reduce((s, x) => s + x.p, 0) / L.length)} % | ${(e.m >= 0 ? '+' : '') + pc(e.m)} (${(e.m / e.se).toFixed(1)}) | ${(100 * rend).toFixed(1)} % (${avec.length}) |`);
}
// Seuil de conseil « nul > 28 % » (double chance au lieu de remboursé) : combien de matchs basculent
const bascule = mesure.filter(o => (Math.round(100 * o.p.v3[1]) > 28) !== (Math.round(100 * v3dc(o, best.rho)[1]) > 28)).length;
P(`\nSeuil « nul > 28 % » : ${bascule} matchs sur ${mesure.length} (${pc(bascule / mesure.length)} %) changent de côté avec la v3-DC.`);
// Stabilité : par saison
P('\nΔ Brier v3-DC − v3 par saison (mesure) : ' + [...new Set(mesure.map(o => o.saison))].sort().map(s => { const L = mesure.filter(o => o.saison === s); return `${s}/${String(s + 1).slice(2)} ${((brierMoy(L, o => v3dc(o, best.rho)) - brierMoy(L, o => o.p.v3)) * 1e4).toFixed(1)}`; }).join(' · ') + ' (×10⁻⁴)');
const dir = path.join(ROOT, 'donnees', 'rapports'); fs.mkdirSync(dir, { recursive: true });
const fichier = path.join(dir, `nuls-${new Date().toISOString().slice(0, 10)}${ELO_ECHELLE !== 1 ? '-echelle' + ELO_ECHELLE : ''}.md`);
fs.writeFileSync(fichier, out.join('\n') + '\n'); console.log('\n-> ' + path.relative(ROOT, fichier));
