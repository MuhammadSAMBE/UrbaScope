// Accueil : le but, une recherche, trois parcelles d'exemple et trois chiffres tirés de la base.
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { MajEtat } from "../App";
import { urlSource, useCarte } from "../carte/Carte";
import { expressionCouleurZone } from "../carte/couleurs";
import { PiedCarte } from "../composants/PiedCarte";
import { Recherche } from "../composants/Recherche";
import { chiffresCles, type ChiffresCles } from "../donnees/acces";

// Parcelles relues à la main le 29/12/2026 (règlement de zone, Géoportail de l'urbanisme, archive de mars 2026).
// Les faits décrits sont ceux de la donnée, pas l'avis : l'avis reste calculé par la fiche.
const EXEMPLES = [
  { idu: "38529000AK0002", titre: "Vaulnaveys-le-Haut, AK 2", texte: "Terrain nu de 1 002 m² en zone pavillonnaire UD3d, sans servitude." },
  { idu: "38185000AB0013", titre: "Grenoble, AB 13", texte: "Parc urbain (zone UV) sous l'emplacement réservé de l'A480, dans l'enveloppe du PPRI de l'Isère amont." },
  { idu: "38421000BC0083", titre: "Saint-Martin-d'Hères, BC 83", texte: "Zone UZ1 devenue AUCRU10 au PLUi du 15/09/2026, avec une zone humide ajoutée." },
];
const FOND_PLAN = new Set(["fond-plan", "fond-ortho"]);
const MES_COUCHES = ["ac-zonage", "ac-commune"];
const nombre = (n: number) => n.toLocaleString("fr-FR");
const dateV = (v: string) => `${v.slice(6, 8)}/${v.slice(4, 6)}/${v.slice(0, 4)}`;

export function Accueil({ maj }: { maj: MajEtat }) {
  const carte = useCarte()!;
  const cible = document.getElementById("panneau-contenu");
  const [chiffres, setChiffres] = useState<ChiffresCles | null>(null);
  const [erreur, setErreur] = useState(false);

  useEffect(() => { chiffresCles().then(setChiffres).catch(() => setErreur(true)); }, []);

  useEffect(() => {
    if (!carte.getLayer("ac-zonage")) {
      const src = (n: string) => ({ source: urlSource(n), "source-layer": n });
      carte.addLayer({ id: "ac-zonage", type: "fill", ...src("zone_urba"), paint: { "fill-color": expressionCouleurZone("cnig") as never, "fill-opacity": 0.35 } });
      carte.addLayer({ id: "ac-commune", type: "line", ...src("commune"), paint: { "line-color": "#1d3557", "line-width": 1 } });
    }
    // Les autres espaces laissent leurs couches sur la carte : l'accueil ne montre que le zonage et les communes.
    const cachees = carte.getStyle().layers.map((l) => l.id).filter((id) => !FOND_PLAN.has(id) && !MES_COUCHES.includes(id));
    for (const id of cachees) carte.setLayoutProperty(id, "visibility", "none");
    for (const id of MES_COUCHES) carte.setLayoutProperty(id, "visibility", "visible");
    return () => { for (const id of MES_COUCHES) if (carte.getLayer(id)) carte.setLayoutProperty(id, "visibility", "none"); };
  }, [carte]);

  const ouvrir = (idu: string) => maj({ espace: "droit", idu, projet: "maison" });

  const panneau = (
    <div className="accueil">
      <h1>UrbaScope</h1>
      <p className="but">
        Dire ce que le droit de l'urbanisme permet sur une parcelle des 49 communes de Grenoble-Alpes Métropole,
        à partir des seules données ouvertes : PLUi, servitudes, préemption, risques et évolution du règlement.
      </p>
      <Recherche onChoix={(r) => {
        carte.fitBounds(r.bbox, { padding: 40, maxZoom: r.type === "commune" ? 14 : 18, duration: 600 });
        if (r.type === "parcelle") ouvrir(r.code);
        else maj({ espace: "droit" });
      }} />

      <h2>Trois parcelles d'exemple</h2>
      <ul className="exemples">
        {EXEMPLES.map((e) => (
          <li key={e.idu}>
            <button type="button" onClick={() => ouvrir(e.idu)}>
              <strong>{e.titre}</strong>
              <span>{e.texte}</span>
            </button>
          </li>
        ))}
      </ul>

      <h2>Chiffres clés</h2>
      {erreur && <p className="erreur" role="alert">Chiffres indisponibles.</p>}
      {chiffres && (
        <dl className="chiffres">
          <div><dt>{nombre(chiffres.parcelles)}</dt><dd>parcelles cadastrales dans les {chiffres.communes} communes</dd></div>
          <div>
            <dt>{nombre(chiffres.zones + chiffres.prescriptions)}</dt>
            <dd>objets du PLUi lus : {nombre(chiffres.zones)} zones et {nombre(chiffres.prescriptions)} prescriptions</dd>
          </div>
          <div>
            <dt>{nombre(chiffres.parcelles_regle_modifiee)}</dt>
            <dd>parcelles dont la règle a changé entre le PLUi du {dateV(chiffres.version_avant)} et celui du {dateV(chiffres.version_apres)},
              dans {chiffres.communes_regle_modifiee} communes</dd>
          </div>
        </dl>
      )}
      <p className="aide">Chiffres recalculés depuis la base à chaque chargement des données.</p>
      <p className="mention" role="note">Document d'information sans valeur juridique. Seul le document approuvé par la collectivité fait foi.</p>
    </div>
  );

  return (
    <>
      {cible && createPortal(panneau, cible)}
      <PiedCarte ids={["gpu_plui", "etalab_cadastre", "gpu_plui_versions"]} />
    </>
  );
}
