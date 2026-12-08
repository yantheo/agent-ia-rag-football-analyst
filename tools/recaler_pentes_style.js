// Recalage des pentes « attendu pour le niveau » du Style de jeu (style-jeu.js, POLY_AXES[].pente) et contrôle de la
// corrélation résiduelle championnat par championnat.
//
//   node tools/recaler_pentes_style.js            (lit classements_foot sur Supabase, clé anon publique d'equipe.html)
//   node tools/recaler_pentes_style.js equipes.json   (export local de classements_foot, colonnes StyleJeu.COLONNES)
//   options : --code (tables à coller dans PENTES_CHAMP de style-jeu.js), --detail (pentes par championnat de chaque axe)
//
// Méthode (2026-12-08) : la pente est REMESURÉE sur la note affichée, là où se fait la comparaison note − attendu :
// régression poolée « within » de (note − moyenne du championnat) / 12 sur (Elo − Elo moyen du championnat) / 100.
// Ainsi la corrélation résiduelle globale de (note − attendu) avec l'Elo est nulle par construction.
// Pourquoi pas sur le z brut : avec l'échelle robuste (MAD), les clubs extrêmes ont des z de 3 à 6 qui pèsent lourd dans
// la régression, alors que noteDouce les comprime ; une pente mesurée sur le z sur-corrige la note (Duels : r résiduel
// −0,14 au lieu de 0). À RELANCER après tout changement de l'échelle (zLigueRobuste, noteDouce, 70 + 12 z) ou des axes.
//
// Pentes par championnat (PENTES_CHAMP, 8 axes depuis le 08/12) : pente de chaque championnat RÉTRÉCIE vers la pente
// globale, b* = w × b_l + (1 − w) × b, w = τ² / (τ² + se_l²), τ² = variance observée des pentes − bruit moyen (0 si
// négatif). Un axe homogène (τ² = 0) retombe exactement sur la pente globale.
// Le contrôle par championnat utilise l'attendu RÉELLEMENT calculé par style-jeu.js (note − att du polygone).
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..');
require(path.join(R, 'style-jeu.js'));
const S = globalThis.StyleJeu;
const elo = JSON.parse(fs.readFileSync(path.join(R, 'elo-clubs.json'), 'utf8'));

async function equipes() {
  const fichier = process.argv.slice(2).find(a => !a.startsWith('--'));
  if (fichier) return JSON.parse(fs.readFileSync(fichier, 'utf8'));
  const html = fs.readFileSync(path.join(R, 'equipe.html'), 'utf8');
  const url = html.match(/SUPABASE_URL = '([^']+)'/)[1], key = html.match(/SUPABASE_ANON_KEY = '([^']+)'/)[1];
  const r = await fetch(`${url}/rest/v1/classements_foot?select=${S.COLONNES}&limit=1000`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
  if (!r.ok) throw new Error(`Supabase ${r.status}`);
  const t = await r.json(), seuil = Date.now() - 3 * 864e5;
  return t.filter(x => x.championnat && x.updated_at && new Date(x.updated_at).getTime() >= seuil);
}
const corr = (x, y) => { const n = x.length, mx = x.reduce((a, b) => a + b) / n, my = y.reduce((a, b) => a + b) / n; let a = 0, b = 0, c = 0;
  x.forEach((v, i) => { a += (v - mx) * (y[i] - my); b += (v - mx) ** 2; c += (y[i] - my) ** 2; }); return c ? a / Math.sqrt(b * c) : 0; };

(async () => {
  const eq = await equipes(), lig = {};
  eq.forEach(t => (lig[t.championnat] ||= []).push(t));
  const poly = {};
  for (const L of Object.values(lig)) for (const t of L) poly[t.team_id] = S.polygone(t.team_id, L, elo);
  const groupe = i => Object.entries(lig).map(([l, L0]) => {
    const L = L0.filter(t => elo.equipes[t.team_id] && poly[t.team_id][i].val != null);
    if (L.length < 8) return null;
    const me = L.reduce((a, t) => a + elo.equipes[t.team_id].elo, 0) / L.length;
    return { l, L, me };
  }).filter(Boolean);
  console.log(`${eq.length} équipes, ${Object.keys(lig).length} championnats\n`);
  const code = [];
  S.POLY_AXES.forEach((ax, i) => {
    let SXY = 0, SXX = 0;
    const par = groupe(i).map(({ l, L, me }) => {
      const mv = L.reduce((a, t) => a + poly[t.team_id][i].val, 0) / L.length;
      const x = L.map(t => (elo.equipes[t.team_id].elo - me) / 100), y = L.map(t => (poly[t.team_id][i].val - mv) / 12);
      const sxx = x.reduce((a, v) => a + v * v, 0), sxy = x.reduce((a, v, k) => a + v * y[k], 0), b = sxy / sxx;
      SXY += sxy; SXX += sxx;
      return { l, L, b, se2: y.reduce((a, v, k) => a + (v - b * x[k]) ** 2, 0) / (L.length - 2) / sxx };
    });
    const p = SXY / SXX, mb = par.reduce((a, q) => a + q.b, 0) / par.length;
    const varObs = par.reduce((a, q) => a + (q.b - mb) ** 2, 0) / (par.length - 1), bruit = par.reduce((a, q) => a + q.se2, 0) / par.length;
    const tau2 = Math.max(0, varObs - bruit);
    let chi = 0; const cellules = [];
    for (const { l, L } of par) {
      // contrôle avec l'attendu du code (pente globale ou par championnat)
      const r = corr(L.map(t => elo.equipes[t.team_id].elo), L.map(t => poly[t.team_id][i].val - poly[t.team_id][i].att));
      chi += (L.length - 3) * Math.atanh(r) ** 2;
      if (Math.abs(r) > 1.96 / Math.sqrt(L.length - 1)) cellules.push(`${l} ${r.toFixed(2)}`);
    }
    console.log(`${ax.titre.padEnd(11)} pente codée ${ax.pente.toFixed(4)}${S.PENTES_CHAMP && S.PENTES_CHAMP[ax.key] ? ' (+ par championnat)' : ''}  remesurée ${p.toFixed(4)}` +
      `  | τ² ${tau2.toFixed(4)} (K = bruit / τ² ${tau2 ? (bruit / tau2).toFixed(2) : '∞'})` +
      `  | résidu du code, chi2 ${chi.toFixed(1)} (ddl ${par.length - 1}), hors bruit : ${cellules.join(', ') || 'aucun championnat'}`);
    // --code : table prête à coller dans PENTES_CHAMP (pente globale partout si τ² = 0)
    if (process.argv.includes('--code')) code.push(`    ${ax.key}: { ` + par.map(q => { const w = tau2 / (tau2 + q.se2); return `${JSON.stringify(q.l)}: ${(w * q.b + (1 - w) * p).toFixed(4)}`; }).join(', ') + ' },');
    if (tau2 > 0 && (ax.key === 'cotes' || process.argv.includes('--detail')))
      for (const q of par) { const w = tau2 / (tau2 + q.se2); console.log(`    ${q.l.padEnd(24)} brute ${q.b.toFixed(4)}  poids ${w.toFixed(2)}  rétrécie ${(w * q.b + (1 - w) * p).toFixed(4)}  codée ${S.pentePour(ax, q.l).toFixed(4)}`); }
  });
  if (code.length) console.log('\n' + code.join('\n'));
})().catch(e => { console.error(e.message); process.exit(1); });
