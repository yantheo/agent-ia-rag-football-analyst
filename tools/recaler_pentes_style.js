// Recalage des pentes « attendu pour le niveau » du Style de jeu (style-jeu.js, POLY_AXES[].pente) et contrôle de la
// corrélation résiduelle championnat par championnat.
//
//   node tools/recaler_pentes_style.js            (lit classements_foot sur Supabase, clé anon publique d'equipe.html)
//   node tools/recaler_pentes_style.js equipes.json   (export local de classements_foot, colonnes StyleJeu.COLONNES)
//
// Méthode (2026-12-08) : la pente est REMESURÉE sur la note affichée, là où se fait la comparaison note − attendu :
// régression poolée « within » de (note − moyenne du championnat) / 12 sur (Elo − Elo moyen du championnat) / 100.
// Ainsi la corrélation résiduelle globale de (note − attendu) avec l'Elo est nulle par construction.
// Pourquoi pas sur le z brut : avec l'échelle robuste (MAD), les clubs extrêmes ont des z de 3 à 6 qui pèsent lourd dans
// la régression, alors que noteDouce les comprime ; une pente mesurée sur le z sur-corrige la note (Duels : r résiduel
// −0,14 au lieu de 0). À RELANCER après tout changement de l'échelle (zLigueRobuste, noteDouce, 70 + 12 z) ou des axes.
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..');
require(path.join(R, 'style-jeu.js'));
const S = globalThis.StyleJeu;
const elo = JSON.parse(fs.readFileSync(path.join(R, 'elo-clubs.json'), 'utf8'));

async function equipes() {
  if (process.argv[2]) return JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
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
  S.POLY_AXES.forEach((ax, i) => {
    let sxy = 0, sxx = 0;
    for (const { L, me } of groupe(i)) {
      const mv = L.reduce((a, t) => a + poly[t.team_id][i].val, 0) / L.length;
      for (const t of L) { const x = (elo.equipes[t.team_id].elo - me) / 100, y = (poly[t.team_id][i].val - mv) / 12; sxy += x * y; sxx += x * x; }
    }
    const p = sxy / sxx, cellules = [];
    let chi = 0;
    for (const { l, L, me } of groupe(i)) {
      const r = corr(L.map(t => elo.equipes[t.team_id].elo), L.map(t => poly[t.team_id][i].val - S.noteDouce(p * (elo.equipes[t.team_id].elo - me) / 100)));
      chi += (L.length - 3) * Math.atanh(r) ** 2;
      if (Math.abs(r) > 1.96 / Math.sqrt(L.length - 1)) cellules.push(`${l} ${r.toFixed(2)}`);
    }
    console.log(`${ax.titre.padEnd(11)} pente codée ${ax.pente.toFixed(4)}  remesurée ${p.toFixed(4)}  | hétérogénéité chi2 ${chi.toFixed(1)} (ddl ${groupe(i).length - 1})` +
      ` | résidu hors bruit : ${cellules.join(', ') || 'aucun championnat'}`);
  });
})().catch(e => { console.error(e.message); process.exit(1); });
