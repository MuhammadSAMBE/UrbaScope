import { useCallback, useEffect, useState } from "react";
import { Carte } from "./carte/Carte";
import { MODE } from "./config";
import { ESPACES } from "./espaces/registre";
import { Ads } from "./espaces/Ads";
import { Sobriete } from "./espaces/Sobriete";
import { Controle } from "./espaces/Controle";
import { Droit } from "./espaces/Droit";
import { Explorateur } from "./espaces/Explorateur";
import { Foncier } from "./espaces/Foncier";
import { ETAT_DEFAUT, ecrireEtat, lireEtat, type EtatVue } from "./etat/url";

export type MajEtat = (p: Partial<EtatVue>) => void;

// Espaces qui ont leur propre composant ; les autres affichent l'explorateur en attendant.
const ESPACES_ACTIFS = ["explorateur", "controle", "foncier", "ads", "sobriete", "droit"];

export default function App() {
  const [etat, setEtat] = useState<EtatVue>(() => lireEtat(location.hash, ETAT_DEFAUT));
  const [panneauOuvert, setPanneauOuvert] = useState(true);
  const [theme, setTheme] = useState<"clair" | "sombre">(() =>
    matchMedia("(prefers-color-scheme: dark)").matches ? "sombre" : "clair",
  );

  const maj: MajEtat = useCallback((p) => setEtat((e) => ({ ...e, ...p })), []);

  // replaceState : le déplacement de la carte ne doit pas remplir l'historique du navigateur.
  useEffect(() => {
    history.replaceState(null, "", ecrireEtat(etat));
  }, [etat]);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  const espace = ESPACES.find((e) => e.id === etat.espace) ?? ESPACES[0];
  const deplacement = useCallback((lon: number, lat: number, zoom: number) => maj({ lon, lat, zoom }), [maj]);

  return (
    <div className={`appli ${panneauOuvert ? "" : "panneau-ferme"}`}>
      <header className="entete">
        <a className="marque" href="#espace=accueil">UrbaScope</a>
        <nav aria-label="Espaces">
          <label htmlFor="choix-espace" className="masque">Espace</label>
          <select id="choix-espace" value={espace.id} onChange={(e) => maj({ espace: e.target.value })}>
            {ESPACES.map((e) => (
              <option key={e.id} value={e.id}>
                {e.titre}
                {e.pret ? "" : " (en cours)"}
              </option>
            ))}
          </select>
        </nav>
        <span className="mode" title={MODE === "demo" ? "Démo statique, en consultation" : "Mode complet, API locale"}>
          {MODE === "demo" ? "Démo publique" : "Mode complet"}
        </span>
        <button type="button" onClick={() => setTheme(theme === "clair" ? "sombre" : "clair")} aria-label="Changer de thème">
          {theme === "clair" ? "Thème sombre" : "Thème clair"}
        </button>
      </header>

      <aside className="panneau" aria-label={`Panneau ${espace.titre}`}>
        <button type="button" className="replier" onClick={() => setPanneauOuvert(!panneauOuvert)} aria-expanded={panneauOuvert}>
          {panneauOuvert ? "Replier le panneau" : "Ouvrir le panneau"}
        </button>
        <div className="panneau-contenu" id="panneau-contenu" />
      </aside>

      <main className="principal">
        <Carte centre={[etat.lon, etat.lat]} zoom={etat.zoom} onDeplacement={deplacement}>
          {espace.id === "controle" && <Controle etat={etat} maj={maj} />}
          {espace.id === "foncier" && <Foncier etat={etat} maj={maj} />}
          {espace.id === "ads" && <Ads etat={etat} maj={maj} />}
          {espace.id === "sobriete" && <Sobriete etat={etat} maj={maj} />}
          {espace.id === "droit" && <Droit etat={etat} maj={maj} />}
          {(espace.id === "explorateur" || (!espace.pret && !ESPACES_ACTIFS.includes(espace.id))) && <Explorateur etat={etat} maj={maj} />}
        </Carte>
        {!espace.pret && !ESPACES_ACTIFS.includes(espace.id) && (
          <div className="bandeau" role="status">{espace.titre} : espace en cours de réalisation. La carte du PLUi reste affichée.</div>
        )}
        {MODE === "demo" && !espace.demo && <div className="bandeau" role="status">{espace.absentDemo}</div>}
      </main>
    </div>
  );
}
