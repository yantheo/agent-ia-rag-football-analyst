#!/usr/bin/env node
/*
 * Rétro-test « l'attaque pèse-t-elle plus que la défense ? » (2026-12-02).
 * Constat de départ (34 685 matchs 2015-2025, régression de Poisson) : dans les buts marqués, poids de l'attaque
 * de l'équipe 0,87, de la défense adverse 0,68. Variante de la v1 testée ici :
 *   λ = moyenne × attaque^α × défenseAdverse^β × 1,08 (dom) / 0,94 (ext)   (α = β = 1 : v1 exacte, vérifié)
 * et v3 correspondante = moyenne 50/50 de cette variante et de la v2 (Elo maison, comme retro_test_1x2.js).
 * Familles : (a) α = 1, β libre (défense allégée seule) ; (b) α = β (lissage plus fort, sans effet attaque/défense) ;
 * (c) α, β libres. Réglage sur 2014/15 -> 2018/19, mesure sur 2019/20 -> 2025/26 (jamais vue au réglage).
 * model.js n'est PAS modifié. Usage : node tools/retro_test_att_def.js [ELO_ECHELLE=0.75]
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
          const iH = ctx3.v1[r.HomeTeam], iA = ctx3.v1[r.AwayTeam];
          const o = { saison: annee, div, res: r.FTR, jmin: Math.min(st[div][r.HomeTeam].matchs_joues, st[div][r.AwayTeam].matchs_joues),
                      avg: iH.leagueAvg, attH: iH.attackIndex, defH: iH.defenseIndex, attA: iA.attackIndex, defA: iA.defenseIndex,
                      gh: num(r.FTHG), ga: num(r.FTAG),
                      p: { v1: [p3.probV1.pHome, p3.probV1.pDraw, p3.probV1.pAway], v2: [p3.probV2.pHome, p3.probV2.pDraw, p3.probV2.pAway], v3: [p3.pHome, p3.pDraw, p3.pAway] } };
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


// ---------------------------------------------------------------- variantes
function pois(l, k) { let p = Math.exp(-l); for (let i = 1; i <= k; i++) p *= l / i; return p; }
function issues(lh, la) {
  let h = 0, d = 0, a = 0;
  for (let i = 0; i <= 8; i++) { const pi = pois(lh, i); for (let j = 0; j <= 8; j++) { const p = pi * pois(la, j); if (i > j) h += p; else if (i === j) d += p; else a += p; } }
  const s = h + d + a; return [h / s, d / s, a / s];
}
const cache = new Map();
function v1ad(o, al, be) {
  return issues(o.avg * o.attH ** al * o.defA ** be * 1.08, o.avg * o.attA ** al * o.defH ** be * 0.94);
}
const moy = (p, q) => p.map((x, i) => (x + q[i]) / 2);
// Contrôle : α = β = 1 redonne la v1 de model.js
const maxEcart = Math.max(...obs.slice(0, 2000).map(o => Math.max(...v1ad(o, 1, 1).map((x, i) => Math.abs(x - o.p.v1[i])))));
if (maxEcart > 1e-6) throw new Error('variante (1,1) != v1 : ' + maxEcart);

const TRAIN = o => o.saison <= 2018, TEST = o => o.saison >= 2019;
const brierDe = (L, f) => L.reduce((s, o) => s + brier3(f(o), o.res), 0) / L.length;
const grille = [];
for (let al = 0.5; al <= 1.101; al += 0.05) for (let be = 0.4; be <= 1.101; be += 0.05) grille.push([+al.toFixed(2), +be.toFixed(2)]);
const Ltr = obs.filter(TRAIN), Lte = obs.filter(TEST);
function meilleur(filtre, modele) {
  let best = null;
  for (const [al, be] of grille.filter(filtre)) {
    const b = brierDe(Ltr, o => modele(o, al, be));
    if (!best || b < best.b) best = { al, be, b };
  }
  return best;
}
const mV1 = (o, al, be) => v1ad(o, al, be), mV3 = (o, al, be) => moy(v1ad(o, al, be), o.p.v2);
const out = [], P = s => { out.push(s); console.log(s); };
const f4 = x => x.toFixed(4), sg = x => (x >= 0 ? '+' : '') + x.toFixed(4);
P(`# Rétro-test attaque / défense — ${new Date().toISOString().slice(0, 10)} (Elo maison, échelle x${ELO_ECHELLE})`);
P(`${obs.length} matchs ; réglage ${Ltr.length} (2014/15 -> 2018/19), mesure ${Lte.length} (2019/20 -> 2025/26). Contrôle (1,1) = v1 : écart max ${maxEcart.toExponential(1)}.`);
for (const [nom, modele, ref] of [['v1', mV1, 'v1'], ['v3', mV3, 'v3']]) {
  P(`\n## Variante de la ${nom} (référence : ${nom} de model.js)`);
  P('| famille | α | β choisis (réglage) | Brier mesure | Δ vs ' + nom + ' | z | Δ vs (b) | z |');
  P('|---|---|---|---|---|---|---|---|');
  const fams = { '(a) défense allégée': g => g[0] === 1, '(b) lissage α = β': g => g[0] === g[1], '(c) libres': g => true };
  const res = {};
  for (const [fam, filt] of Object.entries(fams)) res[fam] = meilleur(filt, modele);
  const ecarts = (best, base) => resume(Lte.map(o => brier3(modele(o, best.al, best.be), o.res) - base(o)));
  for (const [fam, best] of Object.entries(res)) {
    const dRef = ecarts(best, o => brier3(o.p[ref], o.res));
    const b = res['(b) lissage α = β'];
    const dB = ecarts(best, o => brier3(modele(o, b.al, b.be), o.res));
    P(`| ${fam} | ${best.al} | ${best.be} | ${f4(brierDe(Lte, o => modele(o, best.al, best.be)))} | ${sg(dRef.m)} | ${(dRef.m / dRef.se).toFixed(1)} | ${fam.startsWith('(b)') ? '—' : sg(dB.m)} | ${fam.startsWith('(b)') ? '—' : (dB.m / dB.se).toFixed(1)} |`);
  }
  P(`Référence ${nom} (model.js) sur la mesure : Brier ${f4(brierDe(Lte, o => o.p[ref]))} ; v2 : ${f4(brierDe(Lte, o => o.p.v2))}.`);
  // Zone de pari : favori net >= 60 % (hors nul), mise 1 à la cote de clôture, sur la période de mesure
  P('\nZone « favori net » (P affichée >= 60 %), période de mesure, mise 1 à la clôture :');
  P('| modèle | paris | gagnés | P annoncée | rendement |');
  P('|---|---|---|---|---|');
  const lignes = [[nom + ' (model.js)', o => o.p[ref]], ...Object.entries(res).map(([fam, b]) => [`${fam} α ${b.al} β ${b.be}`, o => modele(o, b.al, b.be)])];
  for (const [lib, f] of lignes) {
    const L = Lte.filter(o => o.cotes).map(o => ({ o, p: f(o) })).filter(x => { const m = Math.max(...x.p); return Math.round(100 * m) >= 60 && x.p.indexOf(m) !== 1; });
    const idx = x => x.p.indexOf(Math.max(...x.p)), ok = x => ['H', 'D', 'A'][idx(x)] === x.o.res;
    const gain = L.reduce((s, x) => s + (ok(x) ? x.o.cotes[idx(x)] - 1 : -1), 0);
    P(`| ${lib} | ${L.length} | ${(100 * L.filter(ok).length / L.length).toFixed(1)} % | ${(100 * L.reduce((s, x) => s + Math.max(...x.p), 0) / L.length).toFixed(1)} % | ${(100 * gain / L.length).toFixed(1)} % |`);
  }
}
const dir = path.join(ROOT, 'donnees', 'rapports'); fs.mkdirSync(dir, { recursive: true });
const fichier = path.join(dir, `retro-test-att-def-${new Date().toISOString().slice(0, 10)}${ELO_ECHELLE !== 1 ? '-echelle' + ELO_ECHELLE : ''}.md`);
fs.writeFileSync(fichier, out.join('\n') + '\n');
console.log(`\n-> ${path.relative(ROOT, fichier)}`);
