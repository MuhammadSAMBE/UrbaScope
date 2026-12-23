-- Croisement parcelles et servitudes, précalculé.
-- Les enveloppes des PPRI comptent jusqu'à 67 000 sommets : on les découpe en morceaux
-- de 256 sommets au plus, pour que l'index spatial filtre vraiment.
DROP TABLE IF EXISTS planif.servitude_decoupe CASCADE;
CREATE TABLE planif.servitude_decoupe AS
SELECT gid, geom_type, ST_Subdivide(geom, 256) AS geom FROM planif.servitude;
CREATE INDEX ON planif.servitude_decoupe USING gist (geom);
ANALYZE planif.servitude_decoupe;

DROP TABLE IF EXISTS foncier.parcelle_servitude CASCADE;
CREATE TABLE foncier.parcelle_servitude AS
SELECT p.idu, s.gid, s.geom_type, sum(ST_Area(ST_Intersection(p.geom, s.geom))) AS surface_m2
FROM foncier.parcelle p
JOIN planif.servitude_decoupe s ON ST_Intersects(p.geom, s.geom)
GROUP BY p.idu, s.gid, s.geom_type
HAVING sum(ST_Area(ST_Intersection(p.geom, s.geom))) >= 1;
ALTER TABLE foncier.parcelle_servitude ADD PRIMARY KEY (idu, gid, geom_type);

CREATE OR REPLACE VIEW diffusion.parcelle_servitude AS
SELECT ps.idu::text AS idu, s.categorie, nullif(s.nomsuplitt, '') AS nomsuplitt, s.typeass, s.fichier,
       round(ps.surface_m2)::int AS surface_m2
FROM foncier.parcelle_servitude ps
JOIN diffusion.servitude_l93 s ON s.gid = ps.gid AND s.geom_type = ps.geom_type;
GRANT SELECT ON diffusion.parcelle_servitude TO urba_lecteur;
