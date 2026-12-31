import { useCallback, useEffect, useRef, useState } from "react";
import { Carte } from "./carte/Carte";
import { ESPACES, RUBRIQUES, rubriqueDe } from "./espaces/registre";
import { Accueil } from "./espaces/Accueil";
import { Guide } from "./composants/Guide";
import { Ads } from "./espaces/Ads";
import { Sobriete } from "./espaces/Sobriete";
import { Controle } from "./espaces/Controle";
import { Droit } from "./espaces/Droit";
import { Explorateur } from "./espaces/Explorateur";
import { Foncier } from "./espaces/Foncier";
import { Memoire } from "./espaces/Memoire";
import { ETAT_DEFAUT, ecrireEtat, lireEtat, type EtatVue } from "./etat/url";

export type MajEtat = (p: Partial<EtatVue>) => void;

export default function App() {
  const [etat, setEtat] = useState<EtatVue>(() => lireEtat(location.hash, ETAT_DEFAUT));
  const [panneauOuvert, setPanneauOuvert] = useState(true);
  const [theme, setTheme] = useState<"clair" | "sombre">(() =>
    matchMedia("(prefers-color-scheme: dark)").matches ? "sombre" : "clair",
  );

  const [guide, setGuide] = useState(false);
  // Changement d'adresse venu de l'extérieur (lien, Retour, lien collé) : les espaces repartent de l'URL.
  const [generation, setGeneration] = useState(0);
  const [saut, setSaut] = useState<{ centre: [number, number]; zoom: number } | null>(null);
  const courant = useRef(etat);

  const maj: MajEtat = useCallback((p) => setEtat((e) => ({ ...e, ...p })), []);

  // Un changement d'espace ou de parcelle crée une entrée d'historique, pour le bouton Retour.
  // Le déplacement de la carte remplace l'entrée : il ne doit pas remplir l'historique.
  useEffect(() => {
    const precedent = courant.current;
    courant.current = etat;
    const adresse = ecrireEtat(etat);
    if (adresse === location.hash) return;
    if (precedent.espace !== etat.espace || precedent.idu !== etat.idu) history.pushState(null, "", adresse);
    else history.replaceState(null, "", adresse);
  }, [etat]);

  useEffect(() => {
    const relire = () => {
      if (location.hash === ecrireEtat(courant.current)) return;
      const e = lireEtat(location.hash, ETAT_DEFAUT);
      courant.current = e;
      setEtat(e);
      setGeneration((g) => g + 1);
      setSaut({ centre: [e.lon, e.lat], zoom: e.zoom });
    };
    addEventListener("hashchange", relire);
    addEventListener("popstate", relire);
    return () => { removeEventListener("hashchange", relire); removeEventListener("popstate", relire); };
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  const espace = ESPACES.find((e) => e.id === etat.espace) ?? ESPACES[0];
  const rubrique = rubriqueDe(espace.id);
  const deplacement = useCallback((lon: number, lat: number, zoom: number) => maj({ lon, lat, zoom }), [maj]);

  return (
    <div className={`appli ${panneauOuvert ? "" : "panneau-ferme"}`}>
      <header className="entete">
        <a className="marque" href="#espace=accueil">UrbaScope</a>
        <nav aria-label="Rubriques" className="menu">
          {RUBRIQUES.map((r) => (
            <a key={r.id} href={`#espace=${r.espaces[0]}`} aria-current={rubrique?.id === r.id ? "page" : undefined}
              onClick={(ev) => { ev.preventDefault(); maj({ espace: r.espaces[0] }); }}>
              {r.titre}
            </a>
          ))}
        </nav>
        <button type="button" className="bouton-guide" onClick={() => setGuide(true)} aria-haspopup="dialog">Guide</button>
        <button type="button" onClick={() => setTheme(theme === "clair" ? "sombre" : "clair")} aria-label="Changer de thème">
          {theme === "clair" ? "Thème sombre" : "Thème clair"}
        </button>
      </header>

      <aside className="panneau" aria-label={`Panneau ${espace.titre}`}>
        {rubrique && rubrique.espaces.length > 1 && panneauOuvert && (
          <nav className="onglets sous-menu" aria-label="Espaces de cette rubrique">
            {rubrique.espaces.map((id) => (
              <button key={id} type="button" className={id === espace.id ? "actif" : ""} aria-current={id === espace.id ? "page" : undefined}
                onClick={() => maj({ espace: id })}>
                {ESPACES.find((e) => e.id === id)?.titre}
              </button>
            ))}
          </nav>
        )}
        <button type="button" className="replier" onClick={() => setPanneauOuvert(!panneauOuvert)} aria-expanded={panneauOuvert}>
          {panneauOuvert ? "Replier le panneau" : "Ouvrir le panneau"}
        </button>
        <div className="panneau-contenu" id="panneau-contenu" />
      </aside>

      <main className="principal">
        <Carte key="carte" centre={[etat.lon, etat.lat]} zoom={etat.zoom} saut={saut} onDeplacement={deplacement}>
          <EspaceActif key={generation} espace={espace.id} etat={etat} maj={maj} />
        </Carte>
      </main>
      {guide && <Guide fermer={() => setGuide(false)} ouvrir={(idu) => { setGuide(false); maj({ espace: "droit", idu, projet: "maison" }); }} />}
    </div>
  );
}

function EspaceActif({ espace, etat, maj }: { espace: string; etat: EtatVue; maj: MajEtat }) {
  return (
    <>
      {espace === "controle" && <Controle etat={etat} maj={maj} />}
      {espace === "foncier" && <Foncier etat={etat} maj={maj} />}
      {espace === "ads" && <Ads etat={etat} maj={maj} />}
      {espace === "sobriete" && <Sobriete etat={etat} maj={maj} />}
      {espace === "droit" && <Droit etat={etat} maj={maj} />}
      {espace === "explorateur" && <Explorateur etat={etat} maj={maj} />}
      {espace === "accueil" && <Accueil maj={maj} />}
      {espace === "memoire" && <Memoire etat={etat} maj={maj} />}
    </>
  );
}
