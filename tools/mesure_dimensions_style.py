#!/usr/bin/env python3
"""
Combien de dimensions de style distinctes contiennent les stats d'equipe ? (mesure du 2026-12-06, B11)

MESURE SEULE : ne modifie ni le modele, ni le Style de jeu, ni aucune page. Python pur (pas de numpy).

Donnees : export local de `classements_foot` (colonne jsonb `stats_avancees` + colonnes de l'onglet Stats), NON
versionne. Pour le produire (identifiants par variables d'environnement, jamais dans le code) :
    SUPABASE_URL=... SUPABASE_KEY=... python3 tools/mesure_dimensions_style.py --export /chemin/classements.json
Puis :
    python3 tools/mesure_dimensions_style.py /chemin/classements.json [--perm 1000] > rapport.md

Methode :
1. valeurs par match (ou taux), z-score DANS chaque championnat (sinon on mesure le championnat, pas le style) ;
2. deux jeux : z bruts, et z residualises sur l'Elo ClubElo (elo-clubs.json, centre dans chaque championnat) — le
   polygone pretend montrer le style net du niveau, c'est le second qui tranche ;
3. ACP sur la matrice de correlation, nombre de composantes par analyse parallele de Horn (95e centile des valeurs
   propres de donnees permutees colonne par colonne) ; loadings, communalites, rotation varimax ;
4. projection des 6 axes du polygone (style-jeu.js) sur les composantes retenues.
"""
import json, math, os, random, sys, urllib.request
from pathlib import Path

RACINE = Path(__file__).resolve().parents[1]

# ---------------------------------------------------------------- export (optionnel)
def exporter(chemin):
    url, key = os.environ.get("SUPABASE_URL"), os.environ.get("SUPABASE_KEY")
    if not url or not key:
        sys.exit("SUPABASE_URL et SUPABASE_KEY requis dans l'environnement")
    req = urllib.request.Request(f"{url}/rest/v1/classements_foot?select=*", headers={"apikey": key, "Authorization": f"Bearer {key}"})
    rows = json.load(urllib.request.urlopen(req, timeout=60))
    Path(chemin).write_text(json.dumps(rows, ensure_ascii=False), encoding="utf-8")
    print(f"{len(rows)} lignes -> {chemin}")

# ---------------------------------------------------------------- variables
def sa(t, code, champ="total"):
    v = (t.get("stats_avancees") or {}).get(code) or {}
    return v.get(champ)

def pm(t, code):
    """Par match : la colonne « par match » arrondie a 0,1 perd de la precision -> total / matchs joues."""
    tot, mj = sa(t, code), sa(t, "games played")
    return tot / mj if tot is not None and mj else None

def ratio(a, b):
    return a / b if a is not None and b else None

def num(x):
    try:
        return float(x)
    except (TypeError, ValueError):
        return None

VARIABLES = [  # (nom court, construction)
    ("possession", lambda t: sa(t, "possession percentage")),
    ("passes/m", lambda t: pm(t, "total passes")),
    ("precision passes", lambda t: sa(t, "passing accuracy")),
    ("jeu direct", lambda t: ratio(sa(t, "successful long passes"),
                                   (sa(t, "successful long passes") or 0) + (sa(t, "successful short passes") or 0))),
    ("part camp adverse", lambda t: ratio(sa(t, "successful passes opposition half"),
                                          (sa(t, "total passes") or 0) * (sa(t, "passing accuracy") or 0) / 100)),
    ("ballons perdus/m", lambda t: pm(t, "total losses of possession")),
    ("centres/m (+corners)", lambda t: ratio((sa(t, "successful crosses & corners") or 0) + (sa(t, "unsuccessful crosses & corners") or 0),
                                             sa(t, "games played"))),
    ("precision centres (+corners)", lambda t: ratio(sa(t, "successful crosses & corners"),
                                                     (sa(t, "successful crosses & corners") or 0) + (sa(t, "unsuccessful crosses & corners") or 0))),
    ("indice de pression", lambda t: ratio(sa(t, "number of opposition passes"), sa(t, "number of defensive actions"))),
    ("recuperations/m", lambda t: pm(t, "recoveries")),
    ("interceptions/m", lambda t: pm(t, "interceptions")),
    ("tacles reussis/m", lambda t: pm(t, "tackles won")),
    ("taux tacles", lambda t: sa(t, "tackle success")),
    ("taux duels aeriens", lambda t: ratio(sa(t, "aerial duels won"), (sa(t, "aerial duels won") or 0) + (sa(t, "aerial duels lost") or 0))),
    ("taux duels sol", lambda t: (lambda g, p: ratio(g, g + p) if g is not None and p is not None else None)(
        (sa(t, "duels won") or 0) - (sa(t, "aerial duels won") or 0), (sa(t, "duels lost") or 0) - (sa(t, "aerial duels lost") or 0))),
    ("duels/m", lambda t: ratio((sa(t, "duels won") or 0) + (sa(t, "duels lost") or 0), sa(t, "games played"))),
    ("duels aeriens/m", lambda t: ratio((sa(t, "aerial duels won") or 0) + (sa(t, "aerial duels lost") or 0), sa(t, "games played"))),
    ("fautes/m", lambda t: pm(t, "total fouls conceded")),
    ("jaunes/m", lambda t: pm(t, "yellow cards")),
    ("tirs/m", lambda t: pm(t, "total shots")),
    ("precision tir", lambda t: ratio(sa(t, "shots on target (inc goals)"), sa(t, "total shots"))),
    # Ajout au brief : l'axe Dribble du polygone n'aurait sinon aucune variable (colonne de l'onglet Stats, /match)
    ("dribbles/m", lambda t: num(t.get("dribbles_reussis"))),
]

# Les 6 axes du polygone (style-jeu.js, POLY_AXES), en z dans le championnat (le decalage de niveau de ligue d'Attaque /
# Defense / Forme est constant dans un championnat : sans effet ici). Physique = residu des duels gagnes sur la
# possession dans le championnat, comme dans le polygone.
def pts_forme(t):
    f = t.get("forme_recente_championnat")
    if isinstance(f, str):
        try: f = json.loads(f)
        except ValueError: f = None
    return sum(3 if r == "V" else 1 if r == "N" else 0 for r in f) if isinstance(f, list) and f else None

AXES_POLY = {
    "Attaque (buts + tirs cadres)": [lambda t: ratio(num(t.get("buts_pour")), num(t.get("matchs_joues"))), lambda t: num(t.get("tirs_cadres"))],
    "Defense (- encaisses)": [lambda t: (lambda v: -v if v is not None else None)(ratio(num(t.get("buts_contre")), num(t.get("matchs_joues"))))],
    "Technique (possession + passes)": [lambda t: num(t.get("possession_en_pourcentage")), lambda t: num(t.get("precision_passes_en_pourcentage"))],
    "Physique (duels | possession)": "physique",
    "Dribble": [lambda t: num(t.get("dribbles_reussis"))],
    "Forme (5 matchs)": [pts_forme],
}

# Exclusions du brief dont on verifie la raison chiffree (r dans le championnat, 192 equipes)
VERIF_EXCLUSIONS = [
    ("passes cles/m", lambda t: pm(t, "key passes (attempt assists)"), "tirs/m"),
    ("actions menant a un tir/m", lambda t: pm(t, "shots created"), "tirs/m"),
    ("ballons tiers offensif/m", lambda t: pm(t, "final third touches"), "possession"),
]

# ---------------------------------------------------------------- algebre (pur Python)
def moy(x): return sum(x) / len(x)

def zscore_par_ligue(vals, ligues):
    out = [None] * len(vals)
    for lg in set(ligues):
        idx = [i for i, l in enumerate(ligues) if l == lg and vals[i] is not None]
        if len(idx) < 8: continue
        m = moy([vals[i] for i in idx]); sd = math.sqrt(moy([(vals[i] - m) ** 2 for i in idx]))
        for i in idx: out[i] = (vals[i] - m) / sd if sd else 0.0
    return out

def pearson(a, b):
    p = [(x, y) for x, y in zip(a, b) if x is not None and y is not None]
    ma, mb = moy([x for x, _ in p]), moy([y for _, y in p])
    sab = sum((x - ma) * (y - mb) for x, y in p)
    sa_ = math.sqrt(sum((x - ma) ** 2 for x, _ in p)); sb = math.sqrt(sum((y - mb) ** 2 for _, y in p))
    return sab / (sa_ * sb) if sa_ and sb else 0.0

def residualiser(z, eloc):
    """z ~ b * eloc (les deux centres dans le championnat : pas d'ordonnee), on garde z - b * eloc."""
    p = [(a, e) for a, e in zip(z, eloc) if a is not None]
    b = sum(a * e for a, e in p) / sum(e * e for _, e in p)
    return [a - b * e if a is not None else None for a, e in zip(z, eloc)], b

def matrice_corr(cols):
    k = len(cols)
    return [[1.0 if i == j else pearson(cols[i], cols[j]) for j in range(k)] for i in range(k)]

def jacobi(A, tol=1e-12, max_iter=200):
    """Valeurs / vecteurs propres d'une matrice symetrique (decroissants). V[:, j] = vecteur j."""
    n = len(A); A = [r[:] for r in A]; V = [[float(i == j) for j in range(n)] for i in range(n)]
    for _ in range(max_iter):
        off = sum(A[i][j] ** 2 for i in range(n) for j in range(n) if i != j)
        if off < tol: break
        for p in range(n - 1):
            for q in range(p + 1, n):
                if abs(A[p][q]) < 1e-15: continue
                th = (A[q][q] - A[p][p]) / (2 * A[p][q])
                t = (1 if th >= 0 else -1) / (abs(th) + math.sqrt(th * th + 1))
                c = 1 / math.sqrt(t * t + 1); s = t * c
                for k in range(n):
                    akp, akq = A[k][p], A[k][q]
                    A[k][p], A[k][q] = c * akp - s * akq, s * akp + c * akq
                for k in range(n):
                    apk, aqk = A[p][k], A[q][k]
                    A[p][k], A[q][k] = c * apk - s * aqk, s * apk + c * aqk
                for k in range(n):
                    vkp, vkq = V[k][p], V[k][q]
                    V[k][p], V[k][q] = c * vkp - s * vkq, s * vkp + c * vkq
    vals = [A[i][i] for i in range(n)]
    ordre = sorted(range(n), key=lambda i: -vals[i])
    return [vals[i] for i in ordre], [[V[r][i] for i in ordre] for r in range(n)]

def horn(cols, n_perm, seed=20261206):
    """95e centile des valeurs propres sous permutation independante de chaque colonne (structure detruite)."""
    rnd = random.Random(seed); k = len(cols); acc = [[] for _ in range(k)]
    for _ in range(n_perm):
        perm = [rnd.sample(c, len(c)) for c in cols]
        vals, _ = jacobi(matrice_corr(perm), tol=1e-9)
        for i, v in enumerate(vals): acc[i].append(v)
    return [sorted(a)[int(0.95 * (len(a) - 1))] for a in acc], [moy(a) for a in acc]

def varimax(L, gamma=1.0, iters=100, tol=1e-8):
    p, k = len(L), len(L[0]); R = [[float(i == j) for j in range(k)] for i in range(k)]
    if k < 2: return L, R
    d = 0
    for _ in range(iters):
        Lam = [[sum(L[i][m] * R[m][j] for m in range(k)) for j in range(k)] for i in range(p)]
        col2 = [sum(Lam[i][j] ** 2 for i in range(p)) for j in range(k)]
        B = [[Lam[i][j] ** 3 - gamma / p * Lam[i][j] * col2[j] for j in range(k)] for i in range(p)]
        M = [[sum(L[i][a] * B[i][b] for i in range(p)) for b in range(k)] for a in range(k)]  # L^T B
        # SVD de M via les vecteurs propres de M^T M et M M^T
        MtM = [[sum(M[r][a] * M[r][b] for r in range(k)) for b in range(k)] for a in range(k)]
        ev, W = jacobi(MtM)
        U = [[sum(M[r][m] * W[m][j] for m in range(k)) / math.sqrt(ev[j]) if ev[j] > 1e-14 else 0 for j in range(k)] for r in range(k)]
        R = [[sum(U[a][m] * W[b][m] for m in range(k)) for b in range(k)] for a in range(k)]  # U W^T
        d_new = sum(math.sqrt(max(e, 0)) for e in ev)
        if d and d_new < d * (1 + tol): break
        d = d_new
    Lr = [[sum(L[i][m] * R[m][j] for m in range(k)) for j in range(k)] for i in range(p)]
    return Lr, R

# ---------------------------------------------------------------- robustesse
def pca_varimax(cols, k):
    vals, V = jacobi(matrice_corr(cols), tol=1e-10)
    L = [[V[i][j] * math.sqrt(vals[j]) for j in range(k)] for i in range(len(cols))]
    return varimax(L)[0]

def congruence(a, b):
    num_ = sum(x * y for x, y in zip(a, b)); den = math.sqrt(sum(x * x for x in a) * sum(y * y for y in b))
    return num_ / den if den else 0.0

def stabilite(cols, k, n_split=200, seed=7):
    """Congruence de Tucker entre les composantes (varimax) de deux moitiés aléatoires d'équipes, appariées au mieux.
    Repères usuels : >= 0,95 bonne similarité, 0,85-0,94 correcte, < 0,85 la composante ne se retrouve pas."""
    import itertools
    rnd = random.Random(seed); n = len(cols[0]); par_comp = [[] for _ in range(k)]
    for _ in range(n_split):
        idx = list(range(n)); rnd.shuffle(idx); h1, h2 = idx[: n // 2], idx[n // 2:]
        A = pca_varimax([[c[i] for i in h1] for c in cols], k); B = pca_varimax([[c[i] for i in h2] for c in cols], k)
        colA = [[r[j] for r in A] for j in range(k)]; colB = [[r[j] for r in B] for j in range(k)]
        best = max(itertools.permutations(range(k)), key=lambda pm: sum(abs(congruence(colA[j], colB[pm[j]])) for j in range(k)))
        # composante de reference = celle de la moitie A apparee ; on rapporte par rang de valeur propre de A
        for j in range(k): par_comp[j].append(abs(congruence(colA[j], colB[best[j]])))
    return [(sorted(v)[len(v) // 2], sorted(v)[int(0.1 * len(v))]) for v in par_comp]

def horn_k(cols, n_perm, seed):
    vals, _ = jacobi(matrice_corr(cols)); seuil, _ = horn(cols, n_perm, seed)
    k = 0
    while k < len(vals) and vals[k] > seuil[k]: k += 1
    return k, vals[k] if k < len(vals) else None, seuil[k] if k < len(seuil) else None

# ---------------------------------------------------------------- analyse
def analyse(nom_jeu, cols, noms, n_perm, axes_cols):
    out = [f"\n## Jeu « {nom_jeu} »\n"]
    C = matrice_corr(cols)
    vals, V = jacobi(C)
    seuil, moy_perm = horn(cols, n_perm)
    k = 0
    while k < len(vals) and vals[k] > seuil[k]: k += 1
    kaiser = sum(1 for v in vals if v > 1)
    tot = sum(vals)
    out.append(f"**Composantes retenues (analyse parallèle de Horn, {n_perm} permutations, 95e centile) : {k}** "
               f"(pour mémoire, Kaiser en retiendrait {kaiser}).\n")
    out.append("| # | valeur propre | seuil Horn (95e c.) | moyenne permutée | % variance | cumul |\n|---|---|---|---|---|---|")
    cum = 0
    for i in range(min(len(vals), 10)):
        cum += vals[i] / tot
        out.append(f"| {i+1} | {vals[i]:.2f} | {seuil[i]:.2f} | {moy_perm[i]:.2f} | {100*vals[i]/tot:.1f} % | {100*cum:.1f} % |"
                   + (" ← retenue" if i < k else ""))
    if k == 0:
        out.append("\nAucune composante ne dépasse le hasard.")
        return "\n".join(out), C, 0
    L = [[V[i][j] * math.sqrt(vals[j]) for j in range(k)] for i in range(len(noms))]
    Lr, R = varimax(L)
    # signe : la plus forte charge de chaque composante en positif
    for j in range(k):
        s = 1 if max(Lr, key=lambda r: abs(r[j]))[j] >= 0 else -1
        for r in Lr: r[j] *= s
        for r in R: r[j] *= s
    comm = [sum(x * x for x in r) for r in L]
    out.append(f"\n### Loadings après rotation varimax (|charge| ≥ 0,40 en gras) et communalités\n")
    out.append("| variable | " + " | ".join(f"C{j+1}" for j in range(k)) + " | communalité |\n|---|" + "---|" * (k + 1))
    for i in sorted(range(len(noms)), key=lambda i: (max(range(k), key=lambda j: abs(Lr[i][j])), -max(abs(x) for x in Lr[i]))):
        out.append(f"| {noms[i]} | " + " | ".join((f"**{x:+.2f}**" if abs(x) >= 0.40 else f"{x:+.2f}") for x in Lr[i]) + f" | {comm[i]:.2f} |")
    # scores des composantes tournees : Z V_k Lambda^-1/2 R (variables centrees-reduites sur l'echantillon)
    n = len(cols[0])
    Zs = []
    for c in cols:
        m = moy(c); sd = math.sqrt(moy([(x - m) ** 2 for x in c])); Zs.append([(x - m) / sd for x in c])
    scores = [[0.0] * k for _ in range(n)]
    for e in range(n):
        base = [sum(Zs[i][e] * V[i][j] for i in range(len(cols))) / math.sqrt(vals[j]) for j in range(k)]
        scores[e] = [sum(base[m] * R[m][j] for m in range(k)) for j in range(k)]
    sc_cols = [[scores[e][j] for e in range(n)] for j in range(k)]
    out.append("\n### Projection des 6 axes du polygone sur les composantes (corrélation ; R² = part de l'axe expliquée par les composantes)\n")
    out.append("| axe | " + " | ".join(f"C{j+1}" for j in range(k)) + " | R² |\n|---|" + "---|" * (k + 1))
    for nom_axe, a in axes_cols.items():
        rs = [pearson(a, sc) for sc in sc_cols]
        # composantes tournees ~orthogonales (scores non correles a la rotation orthogonale pres) -> R² ~ somme des r²
        out.append(f"| {nom_axe} | " + " | ".join((f"**{r:+.2f}**" if abs(r) >= 0.40 else f"{r:+.2f}") for r in rs) + f" | {sum(r*r for r in rs):.2f} |")
    return "\n".join(out), C, k

def table_corr(C, noms, titre):
    out = [f"\n### Matrice de corrélation — {titre} (|r| ≥ 0,50 en gras)\n",
           "| | " + " | ".join(str(i + 1) for i in range(len(noms))) + " |", "|---|" + "---|" * len(noms)]
    for i, n in enumerate(noms):
        out.append(f"| {i+1}. {n} | " + " | ".join(("**%+.2f**" if abs(C[i][j]) >= 0.5 and i != j else "%+.2f") % C[i][j] if i != j else "·" for j in range(len(noms))) + " |")
    return "\n".join(out)

def main():
    if "--export" in sys.argv:
        return exporter(sys.argv[sys.argv.index("--export") + 1])
    src = Path(sys.argv[1]); n_perm = int(sys.argv[sys.argv.index("--perm") + 1]) if "--perm" in sys.argv else 1000
    rows = [t for t in json.loads(src.read_text(encoding="utf-8")) if t.get("stats_avancees")]
    elo = json.loads((RACINE / "elo-clubs.json").read_text(encoding="utf-8"))["equipes"]
    teams = [t for t in rows if (elo.get(t["team_id"]) or {}).get("elo")]
    exclues = len(rows) - len(teams)
    noms = [n for n, _ in VARIABLES]
    brut = {n: [f(t) for t in teams] for n, f in VARIABLES}
    # equipes completes sur les 22 variables
    ok = [i for i in range(len(teams)) if all(brut[n][i] is not None for n in noms)]
    teams = [teams[i] for i in ok]; brut = {n: [v[i] for i in ok] for n, v in brut.items()}
    ligues = [t["championnat"] for t in teams]
    eloc_brut = [elo[t["team_id"]]["elo"] for t in teams]
    m_lg = {lg: moy([e for e, l in zip(eloc_brut, ligues) if l == lg]) for lg in set(ligues)}
    eloc = [e - m_lg[l] for e, l in zip(eloc_brut, ligues)]

    Z = [zscore_par_ligue(brut[n], ligues) for n in noms]
    Zr, pentes = zip(*[residualiser(z, eloc) for z in Z])

    def axe(spec, resid):
        if spec == "physique":
            dg = [num(t.get("duels_gagnes")) for t in teams]; po = [num(t.get("possession_en_pourcentage")) for t in teams]
            res = [None] * len(teams)
            for lg in set(ligues):
                idx = [i for i in range(len(teams)) if ligues[i] == lg and dg[i] is not None and po[i] is not None]
                mx, my = moy([po[i] for i in idx]), moy([dg[i] for i in idx])
                b = sum((po[i] - mx) * (dg[i] - my) for i in idx) / sum((po[i] - mx) ** 2 for i in idx)
                for i in idx: res[i] = dg[i] - (my + b * (po[i] - mx))
            zs = [zscore_par_ligue(res, ligues)]
        else:
            zs = [zscore_par_ligue([g(t) for t in teams], ligues) for g in spec]
        v = [moy(c) if all(x is not None for x in c) else None for c in zip(*zs)]
        v = [x if x is not None else 0.0 for x in v]  # (aucun manquant attendu : equipes completes)
        return residualiser(v, eloc)[0] if resid else v

    out = [f"# Dimensions de style — mesure du {elo and '2026-12-06'}\n",
           f"Source : `{src.name}` ; **{len(teams)} équipes** complètes sur {len(rows)} avec `stats_avancees` "
           f"({exclues} sans Elo), {len(set(ligues))} championnats, {len(noms)} variables (ratio {len(teams)/len(noms):.1f} équipes / variable). "
           "Valeurs par match ou taux, z-score dans chaque championnat.\n",
           "## Variables\n", "| # | variable | pente sur l'Elo (z par 100 Elo, dans le championnat) | r avec l'Elo |\n|---|---|---|---|"]
    for i, n in enumerate(noms):
        out.append(f"| {i+1} | {n} | {100*pentes[i]:+.2f} | {pearson(Z[i], eloc):+.2f} |")
    out.append("\n## Vérification des exclusions chiffrées du brief (r dans le championnat, ces équipes)\n")
    for nom, f, ref in VERIF_EXCLUSIONS:
        z = zscore_par_ligue([f(t) for t in teams], ligues)
        out.append(f"- {nom} vs {ref} : r = {pearson(z, Z[noms.index(ref)]):+.2f}")
    for titre, cols, resid in (("z bruts (niveau inclus)", Z, False), ("z résidualisés sur l'Elo (style net du niveau)", Zr, True)):
        axes_cols = {k: axe(spec, resid) for k, spec in AXES_POLY.items()}
        txt, C, kk = analyse(titre, [list(c) for c in cols], noms, n_perm, axes_cols)
        out.append(txt)
        cl = [list(c) for c in cols]
        out.append(f"\n### Robustesse — {titre}\n")
        for sd in (1, 2, 3):
            k2, v, t = horn_k(cl, n_perm, sd)
            out.append(f"- Horn, graine {sd} : {k2} composantes (composante suivante : {v:.2f} vs seuil {t:.2f})")
        sans = [i for i, n in enumerate(noms) if n != "dribbles/m"]
        k2, v, t = horn_k([cl[i] for i in sans], n_perm, 1)
        out.append(f"- Sans les dribbles (liste exacte du brief, 21 variables) : {k2} composantes ({v:.2f} vs {t:.2f})")
        fortes = [i for i, n in enumerate(noms) if n not in ("taux tacles", "taux duels aeriens", "precision tir")]
        k2, v, t = horn_k([cl[i] for i in fortes], n_perm, 1)
        out.append(f"- Sans les 3 variables de plus faible communalité (taux tacles, taux duels aériens, précision tir) : {k2} composantes ({v:.2f} vs {t:.2f})")
        for kx in sorted({kk, kk + 1}):
            st_ = stabilite(cl, kx)
            out.append(f"- Stabilité par moitiés ({len(cl[0]) // 2} vs {len(cl[0]) - len(cl[0]) // 2} équipes, 200 tirages), {kx} composantes — congruence de Tucker médiane (10e centile) : "
                       + ", ".join(f"C{j+1} {m:.2f} ({p10:.2f})" for j, (m, p10) in enumerate(st_)))
        out.append(table_corr(C, noms, titre))
        # correlations entre les 6 axes eux-memes
        ks = list(axes_cols)
        out.append(f"\n### Corrélations entre les 6 axes du polygone — {titre}\n")
        out.append("| | " + " | ".join(k.split(" ")[0] for k in ks) + " |\n|---|" + "---|" * len(ks))
        for a in ks:
            out.append(f"| {a.split(' ')[0]} | " + " | ".join("·" if a == b else f"{pearson(axes_cols[a], axes_cols[b]):+.2f}" for b in ks) + " |")
    print("\n".join(out))

if __name__ == "__main__":
    main()
