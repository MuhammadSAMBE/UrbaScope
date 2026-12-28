-- Bloc F : ce qui a changé entre deux versions du PLUi, par parcelle.
-- Versions comparées : archives CNIG du 05/03/2026 (avant) et du 15/09/2026 (après), table planif.plui_version_objet.
CREATE EXTENSION IF NOT EXISTS fuzzystrmatch;

-- Objets présents dans une seule version : attributs ou géométrie différents.
DROP TABLE IF EXISTS planif.plui_version_diff CASCADE;
CREATE TABLE planif.plui_version_diff AS
WITH k AS (
    SELECT o.*, md5(concat_ws('|', libelle, typezone, typepsc, stypepsc, txt, urlfic, ST_AsBinary(geom))) AS h
    FROM planif.plui_version_objet o
)
SELECT k.gid, k.version, k.geom_type, k.libelle, k.libelong, k.typezone, k.typepsc, k.stypepsc, k.txt, k.urlfic, k.geom
FROM k WHERE NOT EXISTS (SELECT 1 FROM k k2 WHERE k2.version <> k.version AND k2.h = k.h);
CREATE INDEX ON planif.plui_version_diff USING gist (geom);

-- Seuil de tracé : 1 m². Entre les deux archives, un objet retracé à l'identique diffère au plus de 0,01 m²
-- (réécriture des sommets). Les vrais changements mesurés commencent à 17 000 m². Le seuil laisse un facteur 100
-- au-dessus du bruit et ne perd aucun changement réel. Pour une ligne : 1 m de longueur.
-- Paires d'objets de même tracé dont seuls les attributs changent : libellé, texte ou pièce écrite.
DROP TABLE IF EXISTS planif.plui_version_attribut CASCADE;
CREATE TABLE planif.plui_version_attribut AS
SELECT a.gid AS gid_avant, b.gid AS gid_apres, a.geom_type, b.typepsc, b.stypepsc,
       a.libelle AS libelle_avant, b.libelle AS libelle_apres, a.urlfic AS url_avant, b.urlfic AS url_apres,
       CASE
           WHEN a.libelle IS NOT DISTINCT FROM b.libelle AND a.txt IS NOT DISTINCT FROM b.txt THEN 'pièce'
           -- Trois caractères au plus d'écart, casse comprise : faute de frappe ou majuscule corrigée.
           WHEN levenshtein(lower(left(a.libelle, 255)), lower(left(b.libelle, 255))) <= 3 THEN 'correction'
           ELSE 'libellé'
       END AS nature,
       b.geom
FROM planif.plui_version_diff a
JOIN planif.plui_version_diff b
  ON a.version = '20260305' AND b.version = '20260915' AND a.geom_type = b.geom_type
 AND a.geom && b.geom
 AND a.typepsc IS NOT DISTINCT FROM b.typepsc AND a.stypepsc IS NOT DISTINCT FROM b.stypepsc
 AND a.typezone IS NOT DISTINCT FROM b.typezone
 AND CASE a.geom_type
         WHEN 'p' THEN ST_Distance(a.geom, b.geom) < 0.01
         WHEN 'l' THEN ST_HausdorffDistance(a.geom, b.geom) < 0.01
         ELSE ST_Area(ST_SymDifference(a.geom, b.geom)) < 1
     END
-- Une zone renommée change de règlement : elle passe par la comparaison des tracés, pas par ici.
WHERE (a.geom_type <> 'z' OR a.libelle = b.libelle)
  -- Un objet seulement retracé, sans autre changement, n'est pas un changement d'attribut.
  AND (a.libelle, a.txt, a.urlfic) IS DISTINCT FROM (b.libelle, b.txt, b.urlfic);

-- Objets dont le tracé change, découpés pour accélérer le croisement avec les parcelles.
DROP TABLE IF EXISTS planif.plui_version_trace CASCADE;
CREATE TABLE planif.plui_version_trace AS
SELECT d.gid, d.version, d.geom_type, d.libelle, d.typezone, d.typepsc, d.stypepsc, d.urlfic,
       g.geom
FROM planif.plui_version_diff d
CROSS JOIN LATERAL (SELECT ST_Subdivide(d.geom, 256) AS geom WHERE d.geom_type IN ('z', 's')
                    UNION ALL SELECT d.geom WHERE d.geom_type IN ('l', 'p')) g
WHERE NOT EXISTS (SELECT 1 FROM planif.plui_version_attribut x WHERE d.gid IN (x.gid_avant, x.gid_apres));
CREATE INDEX ON planif.plui_version_trace USING gist (geom);

-- Écart de mesure par parcelle et par objet du PLUi (clé : zone, ou code et libellé de prescription).
DROP TABLE IF EXISTS foncier.parcelle_evolution_ecart CASCADE;
CREATE TABLE foncier.parcelle_evolution_ecart AS
WITH m AS (
    SELECT p.idu, t.version, t.geom_type, coalesce(t.libelle, '') AS libelle, t.typezone, t.typepsc, t.stypepsc,
           CASE t.geom_type
               WHEN 'p' THEN 1
               WHEN 'l' THEN ST_Length(ST_Intersection(p.geom, t.geom))
               ELSE ST_Area(ST_Intersection(p.geom, t.geom))
           END AS mesure
    FROM planif.plui_version_trace t
    JOIN foncier.parcelle p ON p.geom && t.geom AND ST_Intersects(p.geom, t.geom)
)
SELECT idu, geom_type, libelle, max(typezone) AS typezone, typepsc, stypepsc,
       sum(mesure) FILTER (WHERE version = '20260305') AS mesure_avant,
       sum(mesure) FILTER (WHERE version = '20260915') AS mesure_apres
FROM m
GROUP BY idu, geom_type, libelle, typepsc, stypepsc
HAVING abs(coalesce(sum(mesure) FILTER (WHERE version = '20260915'), 0)
         - coalesce(sum(mesure) FILTER (WHERE version = '20260305'), 0)) >= 1;

-- Part de la parcelle couverte par chaque zone, avant et après, pour les parcelles dont le zonage change.
DROP TABLE IF EXISTS foncier.parcelle_evolution_zone CASCADE;
CREATE TABLE foncier.parcelle_evolution_zone AS
WITH p AS (SELECT DISTINCT e.idu, f.geom FROM foncier.parcelle_evolution_ecart e JOIN foncier.parcelle f USING (idu)
           WHERE e.geom_type = 'z'),
z AS (
    SELECT p.idu, o.version, o.libelle, o.typezone,
           sum(ST_Area(ST_Intersection(p.geom, o.geom))) / nullif(ST_Area(p.geom), 0) AS part
    FROM p JOIN planif.plui_version_objet o ON o.geom_type = 'z' AND o.geom && p.geom AND ST_Intersects(o.geom, p.geom)
    GROUP BY p.idu, o.version, o.libelle, o.typezone, p.geom
)
SELECT idu, version,
       string_agg(libelle || ' ' || round(part * 100)::text || ' %', ', ' ORDER BY part DESC) AS zones,
       string_agg(DISTINCT typezone, ', ') AS types
FROM z WHERE part >= 0.005
GROUP BY idu, version;

-- Résultat par parcelle : avant, après, conséquence, règle en cause.
DROP TABLE IF EXISTS foncier.parcelle_evolution CASCADE;
CREATE TABLE foncier.parcelle_evolution AS
WITH s AS (SELECT idu, ST_Area(geom) AS surface FROM foncier.parcelle),
zone AS (
    SELECT e.idu, 'zone'::text AS nature, NULL::text AS typepsc, NULL::text AS stypepsc,
           string_agg(DISTINCT e.libelle, ', ') AS objet,
           max(a.zones) AS avant, max(b.zones) AS apres,
           max(abs(coalesce(e.mesure_apres, 0) - coalesce(e.mesure_avant, 0))) / max(s.surface) AS part_ecart,
           CASE WHEN max(a.types) IS DISTINCT FROM max(b.types)
                THEN 'Le zonage change : type ' || coalesce(max(a.types), '?') || ' avant, ' || coalesce(max(b.types), '?')
                     || ' après. Le règlement de la nouvelle zone s''applique sur la partie concernée.'
                ELSE 'Le zonage change. Le règlement de la nouvelle zone s''applique sur la partie concernée.' END AS consequence,
           NULL::text AS effet
    FROM foncier.parcelle_evolution_ecart e
    JOIN s USING (idu)
    LEFT JOIN foncier.parcelle_evolution_zone a ON a.idu = e.idu AND a.version = '20260305'
    LEFT JOIN foncier.parcelle_evolution_zone b ON b.idu = e.idu AND b.version = '20260915'
    WHERE e.geom_type = 'z'
    GROUP BY e.idu
),
psc AS (
    SELECT e.idu,
           CASE WHEN coalesce(e.mesure_avant, 0) = 0 THEN 'ajout'
                WHEN coalesce(e.mesure_apres, 0) = 0 THEN 'suppression'
                WHEN e.mesure_apres > e.mesure_avant THEN 'extension'
                ELSE 'réduction' END AS nature,
           e.typepsc, e.stypepsc, e.libelle AS objet,
           CASE e.geom_type WHEN 'p' THEN coalesce(e.mesure_avant, 0)::int::text || ' objet(s)'
                            WHEN 'l' THEN round(coalesce(e.mesure_avant, 0))::text || ' m'
                            ELSE replace(round((coalesce(e.mesure_avant, 0) / s.surface * 100)::numeric, 1)::text, '.', ',') || ' % de la parcelle' END AS avant,
           CASE e.geom_type WHEN 'p' THEN coalesce(e.mesure_apres, 0)::int::text || ' objet(s)'
                            WHEN 'l' THEN round(coalesce(e.mesure_apres, 0))::text || ' m'
                            ELSE replace(round((coalesce(e.mesure_apres, 0) / s.surface * 100)::numeric, 1)::text, '.', ',') || ' % de la parcelle' END AS apres,
           CASE WHEN e.geom_type IN ('z', 's')
                THEN abs(coalesce(e.mesure_apres, 0) - coalesce(e.mesure_avant, 0)) / s.surface END AS part_ecart,
           CASE WHEN coalesce(e.mesure_avant, 0) = 0 THEN 'Nouvelle prescription. '
                WHEN coalesce(e.mesure_apres, 0) = 0 THEN 'Prescription supprimée : elle ne s''applique plus. '
                ELSE 'Emprise de la prescription modifiée. ' END
             || coalesce(r.resume, 'Effet non classé : à lire dans le règlement.') AS consequence,
           r.effet
    FROM foncier.parcelle_evolution_ecart e
    JOIN s USING (idu)
    LEFT JOIN ref.prescription_effet r ON r.typepsc = e.typepsc AND r.stypepsc = e.stypepsc
    WHERE e.geom_type <> 'z'
),
attr AS (
    SELECT DISTINCT p.idu, x.nature, x.typepsc, x.stypepsc, x.libelle_apres AS objet,
           CASE x.nature WHEN 'pièce' THEN x.url_avant ELSE x.libelle_avant END AS avant,
           CASE x.nature WHEN 'pièce' THEN x.url_apres ELSE x.libelle_apres END AS apres,
           NULL::double precision AS part_ecart,
           CASE x.nature WHEN 'correction' THEN 'Correction d''écriture du libellé.'
                         WHEN 'pièce' THEN 'Lien vers la pièce écrite modifié.'
                         ELSE 'Libellé modifié : relire la prescription.' END AS consequence,
           NULL::text AS effet
    FROM planif.plui_version_attribut x
    JOIN foncier.parcelle p ON p.geom && x.geom AND ST_Intersects(p.geom, x.geom)
       -- Un contact de bord ne suffit pas : la parcelle doit porter au moins 1 m² de l'objet.
       AND (x.geom_type IN ('p', 'l') OR ST_Area(ST_Intersection(p.geom, x.geom)) >= 1)
)
SELECT u.*, p.insee
FROM (SELECT * FROM zone UNION ALL SELECT * FROM psc UNION ALL SELECT * FROM attr) u
JOIN foncier.parcelle p USING (idu);
CREATE INDEX ON foncier.parcelle_evolution (idu);
CREATE INDEX ON foncier.parcelle_evolution (insee);

-- Vues publiques.
CREATE OR REPLACE VIEW diffusion.parcelle_evolution AS
SELECT e.idu::text AS idu, e.insee::text AS insee, e.nature, e.typepsc, e.stypepsc, e.objet, e.avant, e.apres,
       e.part_ecart::float AS part_ecart,
       -- Sous 5 % de la parcelle, l'écart vient souvent du calage entre PLUi et cadastre (même règle qu'au bloc A).
       coalesce(e.part_ecart < 0.05, false) AS en_limite,
       e.consequence, e.effet, c.libelle AS libelle_cnig
FROM foncier.parcelle_evolution e
LEFT JOIN ref.cnig_code c ON c.standard = '2024-2025-06' AND c.liste = 'typepsc'
                         AND c.code = e.typepsc AND c.sous_code = e.stypepsc;

CREATE OR REPLACE VIEW diffusion.evolution_commune AS
SELECT insee::text AS insee, idu::text AS idu,
       array_agg(DISTINCT nature ORDER BY nature) AS natures,
       -- Une correction d'écriture ou un lien ne change pas la règle : la liste les sépare.
       bool_or(nature NOT IN ('correction', 'pièce')) AS change_regle,
       bool_or(nature NOT IN ('correction', 'pièce') AND coalesce(part_ecart >= 0.05, true)) AS change_regle_net
FROM foncier.parcelle_evolution
GROUP BY insee, idu;

CREATE OR REPLACE VIEW diffusion.evolution_versions AS
SELECT '20260305'::text AS avant, '20260915'::text AS apres,
       (SELECT count(*) FROM planif.plui_version_diff) AS objets_differents,
       (SELECT count(*) FROM planif.plui_version_attribut) AS objets_attribut,
       (SELECT count(DISTINCT gid) FROM planif.plui_version_trace) AS objets_trace;

GRANT SELECT ON diffusion.parcelle_evolution, diffusion.evolution_commune, diffusion.evolution_versions TO urba_lecteur;
