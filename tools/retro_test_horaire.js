#!/usr/bin/env node
/*
 * Étude « jour et heure du match » (2026-12-05) : le résultat dépend-il du jour de la semaine ou de l'heure du
 * coup d'envoi, au-delà de ce que le modèle (v3, model.js tel quel, Elo maison comme retro_test_1x2.js) et le
 * marché (cotes de clôture) prévoient déjà ?
 * Pour chaque créneau : taux bruts (1 / N / 2, buts), puis ÉCART observé − annoncé (v3 et marché, avec z), et la
 * zone « favori net » (v3 >= 60 %). Les taux bruts sont confondus (les grosses affiches ne tombent pas au hasard) :
 * seul l'écart à la prédiction dit quelque chose d'un effet propre au créneau.
 * Heure : colonne Time de football-data = heure ANGLAISE, présente depuis 2019/20 ; convertie en heure locale
 * (+1 h continent, Turquie +2 h d'avril à octobre / +3 h sinon). Jour : toute la période (2014/15 -> 2025/26).
 * Usage : ELO_ECHELLE=0.75 node tools/retro_test_horaire.js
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
          const o = { saison: annee, div, res: r.FTR, jmin: Math.min(st[div][r.HomeTeam].matchs_joues, st[div][r.AwayTeam].matchs_joues),
                      iso: r.iso, heureUK: r.Time || null, gh: num(r.FTHG), ga: num(r.FTAG), lh: p3.lambdaHome, la: p3.lambdaAway,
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


// ---------------------------------------------------------------- créneaux
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const decalage = o => {
  if (o.div === 'E0' || o.div === 'E1') return 0;
  if (o.div === 'T1') { const m = Number(o.iso.slice(5, 7)); return m >= 4 && m <= 10 ? 2 : 3; }
  return 1;
};
for (const o of obs) {
  o.jour = new Date(o.iso + 'T12:00:00Z').getUTCDay();
  if (o.heureUK) { const [h, mn] = o.heureUK.split(':').map(Number); o.heureLoc = h + mn / 60 + decalage(o); }
}
const creneauJour = o => o.jour === 6 ? '1. samedi' : o.jour === 0 ? '2. dimanche' : o.jour === 5 ? '3. vendredi' : o.jour === 1 ? '4. lundi' : '5. mardi-jeudi';
const creneauHeure = o => o.heureLoc == null ? null : o.heureLoc < 15 ? '1. avant 15 h' : o.heureLoc < 18 ? '2. 15 h - 18 h' : o.heureLoc < 20 ? '3. 18 h - 20 h' : '4. 20 h et après';

const out = [], P = s => { out.push(s); console.log(s); };
const pc = x => (100 * x).toFixed(1), sg = x => (x >= 0 ? '+' : '') + (100 * x).toFixed(1);
function resumeEcart(L, f) { const v = L.map(f); const r = resume(v); return { m: r.m, z: r.m / r.se }; }
function tableau(titre, cle, L0) {
  const groupes = {};
  for (const o of L0) { const k = cle(o); if (k) (groupes[k] = groupes[k] || []).push(o); }
  P(`\n## ${titre}`);
  P('| créneau | matchs | 1 / N / 2 observés | buts / match | écart v3 (1 / N / 2, pts) | z (1 / N) | écart marché (1 / N, pts) | z (1 / N) | buts − attendus |');
  P('|---|---|---|---|---|---|---|---|---|');
  for (const k of Object.keys(groupes).sort()) {
    const L = groupes[k], n = L.length;
    const obsR = i => L.filter(o => o.res === ['H', 'D', 'A'][i]).length / n;
    const e = i => resumeEcart(L, o => (o.res === ['H', 'D', 'A'][i] ? 1 : 0) - o.p.v3[i]);
    const Lm = L.filter(o => o.p.marche);
    const em = i => resumeEcart(Lm, o => (o.res === ['H', 'D', 'A'][i] ? 1 : 0) - o.p.marche[i]);
    const buts = resume(L.map(o => o.gh + o.ga)), eb = resume(L.map(o => o.gh + o.ga - o.lh - o.la));
    P(`| ${k.slice(3)} | ${n} | ${pc(obsR(0))} / ${pc(obsR(1))} / ${pc(obsR(2))} | ${buts.m.toFixed(2)} | ${sg(e(0).m)} / ${sg(e(1).m)} / ${sg(e(2).m)} | ${e(0).z.toFixed(1)} / ${e(1).z.toFixed(1)} | ${Lm.length ? sg(em(0).m) + ' / ' + sg(em(1).m) : '—'} | ${Lm.length ? em(0).z.toFixed(1) + ' / ' + em(1).z.toFixed(1) : ''} | ${(eb.m >= 0 ? '+' : '') + eb.m.toFixed(2)} (z ${(eb.m / eb.se).toFixed(1)}) |`);
  }
  // Zone de pari : favori net v3 >= 60 %
  P(`\nFavori net (v3 >= 60 %, hors nul) par créneau — gagnés vs annoncés :`);
  P('| créneau | paris | gagnés | annoncé | écart (pts) | z | rendement à la clôture |');
  P('|---|---|---|---|---|---|---|');
  for (const k of Object.keys(groupes).sort()) {
    const F = groupes[k].map(o => ({ o, i: o.p.v3.indexOf(Math.max(...o.p.v3)) })).filter(x => Math.round(100 * x.o.p.v3[x.i]) >= 60 && x.i !== 1);
    if (F.length < 30) { P(`| ${k.slice(3)} | ${F.length} | (trop peu) | | | | |`); continue; }
    const g = x => (x.o.res === ['H', 'D', 'A'][x.i] ? 1 : 0), ec = resume(F.map(x => g(x) - x.o.p.v3[x.i]));
    const C = F.filter(x => x.o.cotes), gain = C.reduce((s, x) => s + (g(x) ? x.o.cotes[x.i] - 1 : -1), 0);
    P(`| ${k.slice(3)} | ${F.length} | ${pc(F.reduce((s, x) => s + g(x), 0) / F.length)} % | ${pc(F.reduce((s, x) => s + x.o.p.v3[x.i], 0) / F.length)} % | ${sg(ec.m)} | ${(ec.m / ec.se).toFixed(1)} | ${C.length ? (100 * gain / C.length).toFixed(1) + ' %' : '—'} |`);
  }
}
P(`# Étude jour / heure du match — ${new Date().toISOString().slice(0, 10)} (Elo maison, échelle x${ELO_ECHELLE})`);
P(`${obs.length} matchs 2014/15 -> 2025/26 ; heure connue pour ${obs.filter(o => o.heureLoc != null).length} (2019/20 ->). Écart = observé − annoncé (moyenne, en points de %) ; |z| >= 3 pour y croire (une vingtaine de comparaisons).`);
tableau('Jour de la semaine (2014/15 -> 2025/26)', creneauJour, obs);
tableau('Heure locale du coup d\'envoi (2019/20 -> 2025/26)', creneauHeure, obs.filter(o => o.heureLoc != null));
tableau('Heure locale, Premier League + Championship seulement', creneauHeure, obs.filter(o => o.heureLoc != null && (o.div === 'E0' || o.div === 'E1')));
tableau('Heure locale, championnats continentaux + Turquie', creneauHeure, obs.filter(o => o.heureLoc != null && o.div !== 'E0' && o.div !== 'E1'));
const dir = path.join(ROOT, 'donnees', 'rapports'); fs.mkdirSync(dir, { recursive: true });
const fichier = path.join(dir, `etude-horaire-${new Date().toISOString().slice(0, 10)}${ELO_ECHELLE !== 1 ? '-echelle' + ELO_ECHELLE : ''}.md`);
fs.writeFileSync(fichier, out.join('\n') + '\n');
console.log(`\n-> ${path.relative(ROOT, fichier)}`);
