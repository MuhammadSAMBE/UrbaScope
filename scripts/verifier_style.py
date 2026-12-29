"""Contrôle du style d'écriture de la documentation et des textes de l'interface.

Règles vérifiées : tirets cadratin et demi-cadratin, emojis, formules creuses,
phrases de plus de 30 mots, mentions automatiques d'outils.
Sortie non nulle si une règle est enfreinte, pour bloquer l'intégration continue.
"""
from __future__ import annotations

import fnmatch
import re
import sys
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
MOTS_MAX = 30

# Ce script cite les formules qu'il cherche : il ne se contrôle pas lui-même.
EXCLUS = {"scripts/verifier_style.py"}
DOSSIERS_IGNORES = {"node_modules", "dist", ".git", "data", "test-results", "playwright-report"}

FORMULES = [
    "il est important de noter",
    "dans un monde où",
    "n'hésitez pas à",
    "n’hésitez pas à",
    "au cœur de",
    "véritable",
    "plongez dans",
    "solution innovante",
    "révolutionner",
    "ce n'est pas seulement",
    "ce n’est pas seulement",
    "robuste",
    "puissant",
    "intuitif",
    "co-authored-by",
    "generated with",
]

TIRETS = {"\u2014": "tiret cadratin", "\u2013": "tiret demi-cadratin"}
EMOJI = re.compile(
    "[\U0001F300-\U0001FAFF\U00002600-\U000027BF\U0001F000-\U0001F2FF\U0001F900-\U0001F9FF\u2B50\u2B55\u2705\u274C]"
)


def _ignores() -> list[str]:
    """Motifs de .gitignore et .git/info/exclude : les notes de travail locales ne sont pas contrôlées.

    Le conteneur n'a pas git ; ces deux fichiers suffisent pour les motifs simples du dépôt.
    """
    motifs = []
    for f in (RACINE / ".gitignore", RACINE / ".git" / "info" / "exclude"):
        if f.exists():
            motifs += [m.strip().rstrip("/") for m in f.read_text(encoding="utf-8").splitlines()
                       if m.strip() and not m.startswith(("#", "!"))]
    return motifs


def _ignore(rel: str, motifs: list[str]) -> bool:
    parties = rel.split("/")
    prefixes = ["/".join(parties[: i + 1]) for i in range(len(parties))]
    return any(fnmatch.fnmatch(p, m) or fnmatch.fnmatch(parties[i], m)
               for m in motifs for i, p in enumerate(prefixes))


def fichiers_a_controler() -> list[Path]:
    motifs = ["*.md", "web/src/**/*.tsx", "web/src/**/*.ts", "web/index.html"]
    motifs_ignores = _ignores()
    vus: set[Path] = set()
    for motif in motifs:
        for chemin in RACINE.glob(motif) if "/" in motif else RACINE.rglob(motif):
            rel = chemin.relative_to(RACINE).as_posix()
            if rel in EXCLUS or any(p in DOSSIERS_IGNORES for p in chemin.parts) or _ignore(rel, motifs_ignores):
                continue
            vus.add(chemin)
    return sorted(vus)


def textes_markdown(contenu: str) -> list[tuple[int, str]]:
    """Lignes de prose, hors blocs de code. Les cellules de tableau sont séparées."""
    sortie, dans_code = [], False
    for num, ligne in enumerate(contenu.splitlines(), 1):
        if ligne.strip().startswith("```"):
            dans_code = not dans_code
            continue
        if dans_code:
            continue
        ligne = re.sub(r"`[^`]*`", "x", ligne)
        ligne = re.sub(r"\]\([^)]*\)", "]", ligne)
        for morceau in ligne.split("|"):
            sortie.append((num, morceau))
    return sortie


def textes_interface(contenu: str) -> list[tuple[int, str]]:
    """Texte visible : contenu JSX entre balises et chaînes contenant des espaces."""
    sortie = []
    for num, ligne in enumerate(contenu.splitlines(), 1):
        if ligne.strip().startswith(("import ", "//", "*", "/*")):
            continue
        for m in re.finditer(r">([^<>{}]+)<", ligne):
            sortie.append((num, m.group(1)))
        for m in re.finditer(r"(['\"`])((?:(?!\1).){12,})\1", ligne):
            texte = m.group(2)
            if " " in texte and not re.fullmatch(r"[\w\-./:#%() ,]+", texte.replace("é", "e")):
                sortie.append((num, texte))
            elif " " in texte and len(texte.split()) > 3:
                sortie.append((num, texte))
    return sortie


def phrases(texte: str) -> list[str]:
    return [p for p in re.split(r"(?<=[.!?:;])\s+", texte) if p.strip()]


def controler(chemin: Path) -> list[str]:
    rel = chemin.relative_to(RACINE).as_posix()
    contenu = chemin.read_text(encoding="utf-8")
    erreurs = []
    for num, ligne in enumerate(contenu.splitlines(), 1):
        for car, nom in TIRETS.items():
            if car in ligne:
                erreurs.append(f"{rel}:{num}: {nom}")
        if EMOJI.search(ligne):
            erreurs.append(f"{rel}:{num}: emoji")
        bas = ligne.lower()
        for formule in FORMULES:
            if re.search(r"(?<![\w-])" + re.escape(formule) + r"(?![\w-])", bas):
                erreurs.append(f"{rel}:{num}: formule à éviter « {formule} »")
    morceaux = textes_markdown(contenu) if rel.endswith(".md") else textes_interface(contenu)
    for num, texte in morceaux:
        for phrase in phrases(texte):
            mots = re.findall(r"[\wÀ-ÿ’']+", phrase)
            if len(mots) > MOTS_MAX:
                erreurs.append(f"{rel}:{num}: phrase de {len(mots)} mots")
    return erreurs


def main() -> int:
    erreurs = []
    fichiers = fichiers_a_controler()
    for chemin in fichiers:
        erreurs.extend(controler(chemin))
    for e in erreurs:
        print(e)
    print(f"{len(fichiers)} fichiers contrôlés, {len(erreurs)} écart(s).")
    return 1 if erreurs else 0


if __name__ == "__main__":
    sys.exit(main())
