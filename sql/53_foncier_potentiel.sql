-- Indicateurs par parcelle pour le repérage du potentiel foncier.
-- Le potentiel n'est qu'un repérage : chaque parcelle retenue reste « à vérifier » sur le terrain
-- et au regard du règlement. Les seuils se règlent dans l'interface.

-- Morceaux de 256 sommets au plus : les grands polygones (parcs, EBC) rendent le croisement lent.
DROP TABLE IF EXISTS foncier.emprise_decoupe;
CREATE TABLE foncier.emprise_decoupe AS
-- Fusion par catégorie : un terrain de sport dans une zone d'équipement ne compte pas deux fois.
SELECT categorie, ST_Subdivide(g, 256) AS geom
FROM (SELECT categorie, (ST_Dump(ST_Union(ST_MakeValid(geom)))).geom AS g FROM foncier.emprise_exclue GROUP BY categorie) u;
CREATE INDEX ON foncier.emprise_decoupe USING gist (geom);

-- Prescriptions qui pèsent sur le potentiel. Classement UrbaScope, d'après le libellé CNIG du code.
DROP TABLE IF EXISTS foncier.psc_foncier;
CREATE TABLE foncier.psc_foncier AS
SELECT CASE
           WHEN typepsc = '01' OR (typepsc = '02' AND stypepsc = '01') OR (typepsc = '07' AND stypepsc = '03') THEN 'inconstructible'
           WHEN typepsc = '05' THEN 'emplacement réservé'
           -- 18-05, OAP patrimoniales, architecturales et écologiques : dans ce PLUi, ses périmètres touchent
           -- toutes les parcelles U et AU. Le signalement ne distinguerait aucune parcelle.
           WHEN typepsc = '18' AND stypepsc <> '05' THEN 'OAP'
           WHEN (typepsc = '07' AND stypepsc IN ('02', '04')) OR typepsc = '25' THEN 'paysage ou continuité écologique'
       END AS effet,
       ST_MakeValid(geom) AS geom
FROM planif.prescription_surf
WHERE typepsc IN ('01', '02', '05', '07', '18', '25');
DELETE FROM foncier.psc_foncier WHERE effet IS NULL;
-- Fusion par effet, pour la même raison, puis découpage pour l'index spatial.
CREATE TEMP TABLE _psc AS
SELECT effet, ST_Subdivide(g, 256) AS geom
FROM (SELECT effet, (ST_Dump(ST_Union(geom))).geom AS g FROM foncier.psc_foncier GROUP BY effet) u;
TRUNCATE foncier.psc_foncier;
INSERT INTO foncier.psc_foncier SELECT effet, geom FROM _psc;
DROP TABLE _psc;
CREATE INDEX ON foncier.psc_foncier USING gist (geom);

DROP TABLE IF EXISTS foncier.parcelle_indicateur CASCADE;
CREATE TABLE foncier.parcelle_indicateur AS
WITH zone AS (
    SELECT DISTINCT ON (pz.idu) pz.idu, z.typezone, z.libelle
    FROM foncier.parcelle_zone pz JOIN planif.zone_urba z ON z.gid = pz.zone_gid
    ORDER BY pz.idu, pz.part DESC
)
SELECT p.idu, p.insee, round(ST_Area(p.geom))::int AS surface_m2, z.typezone, z.libelle AS zone_libelle,
       pe.pente_pct
FROM foncier.parcelle p
JOIN zone z ON z.idu = p.idu
LEFT JOIN foncier.parcelle_pente pe ON pe.idu = p.idu
-- Repérage limité aux zones urbaines et à urbaniser : A et N ne sont pas ouvertes à la construction.
WHERE z.typezone IN ('U', 'AUc', 'AUs');
ALTER TABLE foncier.parcelle_indicateur ADD PRIMARY KEY (idu);

-- Surface bâtie : les bâtiments ne se recouvrent pas, la somme des intersections suffit.
ALTER TABLE foncier.parcelle_indicateur ADD COLUMN bati_m2 int NOT NULL DEFAULT 0;
UPDATE foncier.parcelle_indicateur i SET bati_m2 = b.s
FROM (SELECT p.idu, round(sum(ST_Area(ST_Intersection(p.geom, b.geom))))::int AS s
      FROM foncier.parcelle p JOIN foncier.batiment b ON ST_Intersects(p.geom, b.geom)
      WHERE p.idu IN (SELECT idu FROM foncier.parcelle_indicateur)
      GROUP BY p.idu) b
WHERE b.idu = i.idu;

-- Emprise exclue dominante et sa part dans la parcelle.
ALTER TABLE foncier.parcelle_indicateur ADD COLUMN emprise text, ADD COLUMN part_emprise real NOT NULL DEFAULT 0;
UPDATE foncier.parcelle_indicateur i SET emprise = e.categorie, part_emprise = e.part
FROM (SELECT DISTINCT ON (idu) idu, categorie, part FROM (
          SELECT p.idu, d.categorie, sum(ST_Area(ST_Intersection(p.geom, d.geom))) / ST_Area(p.geom) AS part
          FROM foncier.parcelle p JOIN foncier.emprise_decoupe d ON ST_Intersects(p.geom, d.geom)
          WHERE p.idu IN (SELECT idu FROM foncier.parcelle_indicateur)
          GROUP BY p.idu, d.categorie, p.geom) x
      ORDER BY idu, part DESC) e
WHERE e.idu = i.idu;

-- Effets des prescriptions : part de la parcelle couverte, par effet.
ALTER TABLE foncier.parcelle_indicateur
    ADD COLUMN part_inconstructible real NOT NULL DEFAULT 0,
    ADD COLUMN emplacement_reserve boolean NOT NULL DEFAULT false,
    ADD COLUMN oap boolean NOT NULL DEFAULT false,
    ADD COLUMN paysage boolean NOT NULL DEFAULT false;
UPDATE foncier.parcelle_indicateur i SET
    part_inconstructible = coalesce(x.inconstructible, 0),
    emplacement_reserve = coalesce(x.er, 0) > 0.1,
    oap = coalesce(x.oap, 0) > 0.1,
    paysage = coalesce(x.paysage, 0) > 0.1
FROM (SELECT p.idu,
             sum(ST_Area(ST_Intersection(p.geom, f.geom))) FILTER (WHERE f.effet = 'inconstructible') / ST_Area(p.geom) AS inconstructible,
             sum(ST_Area(ST_Intersection(p.geom, f.geom))) FILTER (WHERE f.effet = 'emplacement réservé') / ST_Area(p.geom) AS er,
             sum(ST_Area(ST_Intersection(p.geom, f.geom))) FILTER (WHERE f.effet = 'OAP') / ST_Area(p.geom) AS oap,
             sum(ST_Area(ST_Intersection(p.geom, f.geom))) FILTER (WHERE f.effet = 'paysage ou continuité écologique') / ST_Area(p.geom) AS paysage
      FROM foncier.parcelle p JOIN foncier.psc_foncier f ON ST_Intersects(p.geom, f.geom)
      WHERE p.idu IN (SELECT idu FROM foncier.parcelle_indicateur)
      GROUP BY p.idu, p.geom) x
WHERE x.idu = i.idu;

-- Servitudes : risque (PM1, plans de prévention) et patrimoine (AC1, AC2, AC4).
ALTER TABLE foncier.parcelle_indicateur ADD COLUMN risque boolean NOT NULL DEFAULT false, ADD COLUMN patrimoine boolean NOT NULL DEFAULT false;
UPDATE foncier.parcelle_indicateur i SET
    risque = s.categories && ARRAY['pm1', 'pm2', 'pm3'],
    patrimoine = s.categories && ARRAY['ac1', 'ac2', 'ac4']
FROM (SELECT ps.idu, array_agg(DISTINCT lower(s.suptype)) AS categories
      FROM foncier.parcelle_servitude ps JOIN planif.servitude s ON s.gid = ps.gid AND s.geom_type = ps.geom_type
      GROUP BY ps.idu) s
WHERE s.idu = i.idu;

-- Forme : largeur utile (diamètre du plus grand cercle inscrit) et trous. Une parcelle trouée entoure
-- d'autres parcelles, souvent les bâtiments d'un ensemble collectif dont elle porte les espaces communs.
ALTER TABLE foncier.parcelle_indicateur ADD COLUMN largeur_m int, ADD COLUMN entoure boolean;
UPDATE foncier.parcelle_indicateur i SET
    largeur_m = round(2 * (ST_MaximumInscribedCircle(p.geom)).radius)::int,
    entoure = EXISTS (SELECT 1 FROM ST_Dump(p.geom) d WHERE ST_NumInteriorRings(d.geom) > 0)
FROM foncier.parcelle p WHERE p.idu = i.idu;

ALTER TABLE foncier.parcelle_indicateur ADD COLUMN part_bati real GENERATED ALWAYS AS (bati_m2::real / greatest(surface_m2, 1)) STORED;
CREATE INDEX ON foncier.parcelle_indicateur (insee);

-- Candidats diffusés : parcelles de 150 m² et plus, bâties à moins de 30 %. Les curseurs de
-- l'interface filtrent dans ces bornes. Hors candidats, une parcelle n'est jamais un potentiel.
DROP MATERIALIZED VIEW IF EXISTS diffusion.parcelle_candidate CASCADE;
CREATE MATERIALIZED VIEW diffusion.parcelle_candidate AS
SELECT i.idu::text AS idu, i.insee::text AS insee, i.surface_m2, round(100 * i.part_bati)::int AS bati_pct,
       round(coalesce(i.pente_pct, 0))::int AS pente_pct, i.pente_pct IS NULL AS pente_inconnue,
       i.largeur_m, i.entoure,
       i.typezone, i.zone_libelle,
       CASE WHEN i.part_emprise >= 0.5 THEN i.emprise ELSE '' END AS emprise,
       round(100 * i.part_inconstructible)::int AS inconstructible_pct,
       i.emplacement_reserve, i.oap, i.paysage, i.risque, i.patrimoine,
       ST_Transform(p.geom, 3857) AS geom
FROM foncier.parcelle_indicateur i JOIN foncier.parcelle p USING (idu)
WHERE i.surface_m2 >= 150 AND round(100 * i.part_bati) < 30;
CREATE UNIQUE INDEX ON diffusion.parcelle_candidate (idu);
CREATE INDEX ON diffusion.parcelle_candidate USING gist (geom);
CREATE INDEX ON diffusion.parcelle_candidate (insee);

DROP VIEW IF EXISTS diffusion.parcelle_candidate_l93;
CREATE VIEW diffusion.parcelle_candidate_l93 AS
SELECT c.idu, c.insee, c.surface_m2, c.bati_pct, c.pente_pct, c.pente_inconnue, c.largeur_m, c.entoure, c.typezone, c.zone_libelle, c.emprise,
       c.inconstructible_pct, c.emplacement_reserve, c.oap, c.paysage, c.risque, c.patrimoine, p.geom
FROM diffusion.parcelle_candidate c JOIN foncier.parcelle p ON p.idu = c.idu;

GRANT SELECT ON diffusion.parcelle_candidate, diffusion.parcelle_candidate_l93 TO urba_lecteur;

-- Statistiques d'un secteur dessiné. Les fonctions lisent le schéma foncier pour le compte
-- du lecteur public, mais ne rendent que des agrégats : la règle des 5 ventes est appliquée ici,
-- pas dans l'API, pour qu'aucun client ne puisse la contourner.
CREATE OR REPLACE FUNCTION diffusion.dvf_secteur(p_geom geometry)
RETURNS TABLE (typologie text, nb int, prix_m2_median int)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
    SELECT m.typologie, count(*)::int,
           -- Arrondi à 10 €/m² : un secteur redessiné à une vente près ne livre pas le prix de cette vente.
           (round(percentile_cont(0.5) WITHIN GROUP (ORDER BY m.prix_m2) / 10) * 10)::int
    FROM foncier.dvf_mutation m
    JOIN foncier.parcelle p ON p.idu = m.parcelle_ref::bpchar
    WHERE m.motif_exclusion IS NULL AND m.typologie <> 'autre'
      AND ST_Intersects(p.geom, ST_Transform(p_geom, 2154))
      AND ST_Intersects(ST_PointOnSurface(p.geom), ST_Transform(p_geom, 2154))
    GROUP BY m.typologie
    HAVING count(*) >= 5
$$;

CREATE OR REPLACE FUNCTION diffusion.secteur_zonage(p_geom geometry)
RETURNS TABLE (typezone text, surface_m2 bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
    SELECT z.typezone, round(sum(ST_Area(ST_Intersection(z.geom, g))))::bigint
    FROM planif.zone_urba z, (SELECT ST_Transform(p_geom, 2154) AS g) s
    WHERE ST_Intersects(z.geom, g)
    GROUP BY z.typezone
$$;

CREATE OR REPLACE FUNCTION diffusion.secteur_bati(p_geom geometry)
RETURNS TABLE (nb int, emprise_m2 bigint, hauteur_mediane real)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
    SELECT count(*)::int, round(sum(ST_Area(ST_Intersection(b.geom, g))))::bigint,
           percentile_cont(0.5) WITHIN GROUP (ORDER BY b.hauteur)::real
    FROM foncier.batiment b, (SELECT ST_Transform(p_geom, 2154) AS g) s
    WHERE ST_Intersects(b.geom, g)
$$;

REVOKE ALL ON FUNCTION diffusion.dvf_secteur(geometry), diffusion.secteur_zonage(geometry), diffusion.secteur_bati(geometry) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION diffusion.dvf_secteur(geometry), diffusion.secteur_zonage(geometry), diffusion.secteur_bati(geometry) TO urba_lecteur;
