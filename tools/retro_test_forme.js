#!/usr/bin/env node
/*
 * Rétro-test « forme du favori » : quand le favori net de l'appli (P affichée >= 60 %) est lui-même en
 * méforme (points sur ses 5 derniers matchs de championnat), gagne-t-il moins souvent que ce que le modèle
 * annonce ? Question posée le 2026-11-28 (Groningen – Willem II : Groningen 73 % avec 2 pts sur 15, contexte
 * FAVORABLE car Willem II avait aussi 2 pts sur 15 et la règle de forme ne compare que les deux équipes).
 *
 * Même chargement, même Elo maison et mêmes prédictions que tools/retro_test_1x2.js (copiés tels quels) ;
 * seule la forme est ajoutée : 5 derniers matchs de championnat de la saison en cours (comme
 * forme_recente_championnat), mesurée seulement quand les deux équipes ont >= 5 matchs.
 * Lecture : « écart » = victoires observées − P annoncée ; z = écart / erreur-type. Le marché (clôture)
 * sert de témoin : s'il voit la méforme et pas le modèle, son écart reste ~0 dans la même tranche.
 *
 * Usage : node tools/retro_test_forme.js   (ELO_ECHELLE=0.75 = échelle ClubElo, plus proche de la prod)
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
const pts15 = l => l.slice(-5).reduce((s, x) => s + x, 0);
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
  const eqSt = (div, n) => { st[div] = st[div] || {}; return (st[div][n] = st[div][n] || { team_id: n, championnat: div, matchs_joues: 0, buts_pour: 0, buts_contre: 0, forme: [] }); };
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
          const o = { saison: annee, div, res: r.FTR, jmin: Math.min(st[div][r.HomeTeam].matchs_joues, st[div][r.AwayTeam].matchs_joues),
                      fH: st[div][r.HomeTeam].forme.length >= 5 ? pts15(st[div][r.HomeTeam].forme) : null, fA: st[div][r.AwayTeam].forme.length >= 5 ? pts15(st[div][r.AwayTeam].forme) : null,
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
      h.matchs_joues++; a.matchs_joues++; h.forme.push(gh > ga ? 3 : gh === ga ? 1 : 0); a.forme.push(ga > gh ? 3 : gh === ga ? 1 : 0); h.buts_pour += gh; h.buts_contre += ga; a.buts_pour += ga; a.buts_contre += gh;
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


// ---------------------------------------------------------------- rapport
const out = [], P = s => { out.push(s); console.log(s); };
const pc = x => (100 * x).toFixed(1);
P(`# Rétro-test « forme du favori » — ${new Date().toISOString().slice(0, 10)} (Elo maison, échelle x${ELO_ECHELLE})`);
const avecForme = obs.filter(o => o.fH != null && o.fA != null);
P(`${avecForme.length} matchs 2014/15 -> 2025/26 où les deux équipes ont >= 5 matchs de championnat.`);

function favori(o, m) {
  const p = o.p[m], i = p.indexOf(Math.max(...p));
  if (i === 1 || Math.round(100 * p[i]) < 60) return null;
  return { i, p: p[i], gagne: ['H', 'D', 'A'][i] === o.res, fFav: i === 0 ? o.fH : o.fA, fAdv: i === 0 ? o.fA : o.fH,
           _s: o.saison, pm: o.p.marche ? o.p.marche[i] : null, cote: o.cotes ? o.cotes[i] : null };
}
function ligne(nom, L) {
  if (L.length < 30) { P(`| ${nom} | ${L.length} | trop peu | | | | | |`); return; }
  const ec = L.map(f => (f.gagne ? 1 : 0) - f.p), r = resume(ec);
  const Lm = L.filter(f => f.pm != null), rm = Lm.length > 30 ? resume(Lm.map(f => (f.gagne ? 1 : 0) - f.pm)) : null;
  const Lc = L.filter(f => f.cote), rend = Lc.length ? Lc.reduce((s, f) => s + (f.gagne ? f.cote - 1 : -1), 0) / Lc.length : null;
  P(`| ${nom} | ${L.length} | ${pc(L.reduce((s, f) => s + f.p, 0) / L.length)} % | ${pc(L.filter(f => f.gagne).length / L.length)} % | ${(r.m >= 0 ? '+' : '') + pc(r.m)} | ${(r.m / r.se).toFixed(1)} | `
    + (rm ? `${pc(Lm.reduce((s, f) => s + f.pm, 0) / Lm.length)} % / ${(rm.m >= 0 ? '+' : '') + pc(rm.m)} (z ${(rm.m / rm.se).toFixed(1)})` : '') + ` | ${rend == null ? '' : pc(rend) + ' %'} |`);
}
const ENTETE = '| tranche | paris | P annoncée | gagnés | écart (pts) | z | marché : P / écart | rendement clôture |\n|---|---|---|---|---|---|---|---|';
for (const m of ['v3', 'v2', 'v1']) {
  const F = avecForme.map(o => favori(o, m)).filter(Boolean);
  P(`\n## ${m} — favori net (>= 60 %), ${F.length} paris`);
  P('\n### Selon la forme du FAVORI (points sur ses 5 derniers)');
  P(ENTETE);
  ligne('tous', F);
  for (const [a, b] of [[0, 3], [4, 6], [7, 9], [10, 12], [13, 15]]) ligne(`${a}-${b} pts`, F.filter(f => f.fFav >= a && f.fFav <= b));
  P('\n### Cas croisés');
  P(ENTETE);
  ligne('favori <= 3 pts, adversaire <= 3 pts (cas Groningen)', F.filter(f => f.fFav <= 3 && f.fAdv <= 3));
  ligne('favori <= 3 pts, adversaire >= 4 pts', F.filter(f => f.fFav <= 3 && f.fAdv >= 4));
  ligne('favori <= 5 pts', F.filter(f => f.fFav <= 5));
  ligne('favori <= 5 pts, P >= 70 %', F.filter(f => f.fFav <= 5 && f.p >= 0.695));
  ligne('écart de forme favori − adversaire <= −4 (règle actuelle « Contre »)', F.filter(f => f.fFav - f.fAdv <= -4));
  ligne('écart de forme >= +4 (règle actuelle « Pour »)', F.filter(f => f.fFav - f.fAdv >= 4));
  ligne('fenêtre récente 2021-2025, favori <= 3 pts', F.filter(f => f.fFav <= 3 && RECENT(f._s)));
}

// ---------------------------------------------------------------- règle de conseil « favori en méforme »
// Règle actuelle : favori net -> victoire du favori. Variantes : si le favori a <= SEUIL pts sur 15,
// « remboursé si nul » (cote DNB tirée des cotes 1X2 de clôture : c × (1 − 1/cN), marge incluse comme
// pour les autres paris) ou pas de pari. Mise 1 par pari, cote de clôture.
// Attention : le seuil 5 a été choisi après avoir vu les tranches ci-dessus -> la fenêtre 2014-2020 et
// la fenêtre 2021-2025 sont montrées séparément, mais aucune n'est un vrai hors-échantillon.
P('\n## Règle de conseil « favori en méforme » (mise 1, cote de clôture)');
P('Gain = somme des gains nets ; rendement = gain / nombre de paris. « Règle actuelle » = victoire du favori partout.');
const regle = (f, seuil, mode) => {
  if (f.fFav > seuil) return { mise: 1, gain: f.gagne ? f.cote - 1 : -1 };
  if (mode === 'aucun') return { mise: 0, gain: 0 };
  const cN = f.coteN, dnb = f.cote * (1 - 1 / cN);
  return { mise: 1, gain: f.gagne ? dnb - 1 : f.nul ? 0 : -1 };
};
for (const m of ['v3', 'v2', 'v1']) {
  const F = avecForme.map(o => { const f = favori(o, m); if (f && o.cotes) { f.coteN = o.cotes[1]; f.nul = o.res === 'D'; } return f; })
    .filter(f => f && f.cote && f.coteN > 1);
  P(`\n### ${m} — ${F.length} favoris nets avec cotes`);
  P('| fenêtre | règle | paris | gain | rendement | paris touchés | rendement sur les paris touchés (avant -> après) |');
  P('|---|---|---|---|---|---|---|');
  for (const [nomF, sel] of [['2014-2025', f => true], ['2014-2020', f => f._s <= 2020], ['2021-2025', f => f._s >= 2021]]) {
    const L = F.filter(sel);
    const base = L.reduce((s, f) => s + (f.gagne ? f.cote - 1 : -1), 0);
    P(`| ${nomF} | actuelle | ${L.length} | ${base.toFixed(1)} | ${pc(base / L.length)} % | | |`);
    for (const seuil of [3, 5]) for (const mode of ['DNB', 'aucun']) {
      const R = L.map(f => regle(f, seuil, mode)), n = R.reduce((s, r) => s + r.mise, 0), g = R.reduce((s, r) => s + r.gain, 0);
      const T = L.filter(f => f.fFav <= seuil), tAv = T.reduce((s, f) => s + (f.gagne ? f.cote - 1 : -1), 0);
      const tAp = T.map(f => regle(f, seuil, mode)), nAp = tAp.reduce((s, r) => s + r.mise, 0), gAp = tAp.reduce((s, r) => s + r.gain, 0);
      P(`| ${nomF} | <= ${seuil} pts -> ${mode === 'DNB' ? 'remboursé si nul' : 'pas de pari'} | ${n} | ${g.toFixed(1)} | ${pc(g / n)} % | ${T.length} | ${pc(tAv / T.length)} % -> ${nAp ? pc(gAp / nAp) + ' %' : 'aucun pari'} |`);
    }
  }
  // Pertes évitées : sur les paris touchés, combien de défaites du favori
  const T5 = F.filter(f => f.fFav <= 5);
  P(`\nParis touchés (<= 5 pts) : ${T5.length} — favori gagne ${pc(T5.filter(f => f.gagne).length / T5.length)} %, nul ${pc(T5.filter(f => f.nul).length / T5.length)} %, perd ${pc(T5.filter(f => !f.gagne && !f.nul).length / T5.length)} % ; autres paris : nul ${pc(F.filter(f => f.fFav > 5 && f.nul).length / F.filter(f => f.fFav > 5).length)} %`);
}

const dir = path.join(ROOT, 'donnees', 'rapports'); fs.mkdirSync(dir, { recursive: true });
const fichier = path.join(dir, `retro-test-forme-${new Date().toISOString().slice(0, 10)}${ELO_ECHELLE !== 1 ? '-echelle' + ELO_ECHELLE : ''}.md`);
fs.writeFileSync(fichier, out.join('\n') + '\n');
console.log(`\n-> ${path.relative(ROOT, fichier)}`);
