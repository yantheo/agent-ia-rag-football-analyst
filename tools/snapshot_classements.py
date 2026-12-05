#!/usr/bin/env python3
"""Instantane hebdomadaire de classements_foot (2026-12-05).

footmercato ne donne que les totaux de la saison EN COURS : sans copie, une semaine passee est perdue. Les ecarts
entre instantanes successifs donneront des valeurs par periode (donc la fiabilite de Technique, Physique, Dribble,
non mesurable aujourd'hui) et, a terme, l'evolution des styles et le test d'interaction des styles.

Usage (avec le rafraichissement Elo, chaque semaine) : python3 tools/snapshot_classements.py
-> donnees/classements/classements-AAAA-MM-JJ.json (date du dernier scrape, updated_at le plus recent).
Lecture seule via l'API REST Supabase et la cle anon publique deja presente dans les pages (rien de secret).
Pas de table Supabase pour l'instant : une vraie table pourra etre remplie plus tard depuis ces fichiers.
"""
import json, re, sys, urllib.request
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
page = (RACINE / "equipe.html").read_text(encoding="utf-8")
url = re.search(r"SUPABASE_URL = '([^']+)'", page).group(1)
cle = re.search(r"SUPABASE_ANON_KEY = '([^']+)'", page).group(1)

req = urllib.request.Request(f"{url}/rest/v1/classements_foot?select=*&order=championnat,team_id",
                             headers={"apikey": cle, "Authorization": f"Bearer {cle}"})
with urllib.request.urlopen(req, timeout=60) as r:
    lignes = json.load(r)

if len(lignes) < 150:
    sys.exit(f"Refus : seulement {len(lignes)} equipes (attendu ~192), rien d'ecrit.")
date = max(l["updated_at"] for l in lignes)[:10]
# Lignes orphelines d'une saison precedente (meme filtre que les pages : updated_at < 3 jours du plus recent)
vieilles = [l["team_id"] for l in lignes if l["updated_at"][:10] < date and
            (int(date.replace("-", "")) - int(l["updated_at"][:10].replace("-", ""))) > 3]
dest = RACINE / "donnees" / "classements" / f"classements-{date}.json"
dest.parent.mkdir(parents=True, exist_ok=True)
# Une equipe par ligne : diffs git lisibles d'une semaine a l'autre
corps = ",\n".join(json.dumps(l, ensure_ascii=False, sort_keys=True) for l in lignes)
dest.write_text(f'{{"releve_le": "{date}", "equipes": [\n{corps}\n]}}\n', encoding="utf-8")
print(f"{dest.relative_to(RACINE)} : {len(lignes)} equipes, {dest.stat().st_size // 1024} ko"
      + (f" ; {len(vieilles)} lignes anciennes (gardees, a filtrer a la lecture) : {', '.join(vieilles)}" if vieilles else ""))
