"""Le contrôle du style détecte bien chaque écart."""
import importlib.util
from pathlib import Path

RACINE = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location("verifier_style", RACINE / "scripts" / "verifier_style.py")
vs = importlib.util.module_from_spec(spec)
spec.loader.exec_module(vs)


def ecarts(tmp_path, texte, nom="essai.md"):
    vs.RACINE = tmp_path
    f = tmp_path / nom
    f.parent.mkdir(parents=True, exist_ok=True)
    f.write_text(texte, encoding="utf-8")
    return vs.controler(f)


def test_tirets(tmp_path):
    assert any("cadratin" in e for e in ecarts(tmp_path, "Un texte \u2014 avec tiret.\n"))
    assert any("demi-cadratin" in e for e in ecarts(tmp_path, "De 2011 \u2013 2021.\n"))


def test_emoji_et_formule(tmp_path):
    assert any("emoji" in e for e in ecarts(tmp_path, "Fini \U0001F680\n"))
    assert any("formule" in e for e in ecarts(tmp_path, "Un outil robuste.\n"))


def test_phrase_trop_longue(tmp_path):
    longue = " ".join(["mot"] * 31) + ".\n"
    assert any("31 mots" in e for e in ecarts(tmp_path, longue))
    assert ecarts(tmp_path, " ".join(["mot"] * 20) + ".\n") == []


def test_code_ignore(tmp_path):
    assert ecarts(tmp_path, "```\n" + " ".join(["x"] * 40) + "\n```\n") == []


def test_texte_interface(tmp_path):
    jsx = "<p>" + " ".join(["mot"] * 35) + "</p>\n"
    assert any("35 mots" in e for e in ecarts(tmp_path, jsx, "web/src/A.tsx"))
