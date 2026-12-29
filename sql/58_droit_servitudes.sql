-- Bloc B : servitudes d'utilité publique d'une parcelle, avec générateur, acte et gestionnaire.
-- Le nom vient de la servitude, sinon de l'assiette, sinon de l'identifiant de l'assiette nettoyé.
CREATE OR REPLACE VIEW diffusion.parcelle_servitude_droit AS
SELECT ps.idu::text AS idu, a.gid, a.geom_type, upper(a.suptype) AS categorie,
       coalesce(nullif(s.nomsuplitt, ''), nullif(a.nomsuplitt, ''), nullif(g.nomsuplitt, ''),
                replace(regexp_replace(a.nomass, '^[A-Za-z0-9]+_|_ass$', '', 'g'), '_', ' ')) AS nom,
       a.typeass, g.typegen,
       -- Une géométrie fictive (A4 : tout le département) ne dit pas si la parcelle est touchée.
       coalesce(g.modegenere = 'Géométrie fictive', false) AS geometrie_fictive,
       -- Identifiants AC2_SC et AC2_SI : site classé ou inscrit (abréviations de l'annexe 1A1).
       CASE WHEN upper(a.suptype) = 'AC2' AND g.nomgen ~ '^AC2_SC' THEN 'classé'
            WHEN upper(a.suptype) = 'AC2' AND g.nomgen ~ '^AC2_SI' THEN 'inscrit' END AS protection,
       ge.nomgest AS gestionnaire,
       (SELECT json_agg(json_build_object('type', x.typeacte, 'decision', x.decision, 'date', x.datedecis,
                                          'url', x.url) ORDER BY x.datedecis DESC NULLS LAST)
        FROM planif.sup_acte x WHERE x.partition = a.partition AND x.idsup = g.idsup) AS actes,
       round(ps.surface_m2)::int AS surface_m2,
       round((ps.surface_m2 / NULLIF(ST_Area(p.geom), 0))::numeric, 4)::float AS part,
       c.titre, c.effet, c.resume, c.document, c.document_page, c.page AS page_liste, c.plan, g.idsup
FROM foncier.parcelle_servitude ps
JOIN foncier.parcelle p ON p.idu = ps.idu
JOIN planif.servitude a ON a.gid = ps.gid AND a.geom_type = ps.geom_type
LEFT JOIN LATERAL (SELECT * FROM planif.sup_generateur g
                   WHERE g.partition = a.partition AND g.idgen = a.idgen LIMIT 1) g ON true
LEFT JOIN planif.sup_servitude s ON s.partition = a.partition AND s.idsup = g.idsup
LEFT JOIN planif.sup_gestionnaire ge ON ge.partition = a.partition AND ge.idgest = s.idgest
LEFT JOIN ref.sup_categorie c ON c.code = upper(a.suptype);

-- Catégories citées pour une commune par l'annexe 1A1, sans aucune assiette publiée sur cette commune.
-- Leur périmètre n'est pas dans les données : la fiche renvoie au plan ou à l'annexe.
DROP TABLE IF EXISTS planif.sup_absente CASCADE;
CREATE TABLE planif.sup_absente AS
SELECT cc.insee, c.code, c.titre, c.page, c.plan
FROM ref.sup_categorie_commune cc
JOIN ref.sup_categorie c USING (code)
JOIN ref.commune k ON k.insee = cc.insee
WHERE NOT EXISTS (SELECT 1 FROM planif.servitude a JOIN planif.servitude_decoupe d USING (gid, geom_type)
                  WHERE upper(a.suptype) = cc.code AND ST_Intersects(d.geom, k.geom)
                    AND ST_Area(ST_Intersection(d.geom, k.geom)) >= 1);
ALTER TABLE planif.sup_absente ADD PRIMARY KEY (insee, code);

CREATE OR REPLACE VIEW diffusion.sup_absente AS SELECT insee::text AS insee, code, titre, page, plan FROM planif.sup_absente;

GRANT SELECT ON diffusion.parcelle_servitude_droit, diffusion.sup_absente TO urba_lecteur;
