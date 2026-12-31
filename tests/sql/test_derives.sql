-- Croisements précalculés : parts de zonage cohérentes, pas de doublon de servitude.
DO $$
DECLARE
    n bigint;
BEGIN
    SELECT count(*) INTO n FROM (SELECT idu FROM foncier.parcelle_zone GROUP BY idu HAVING sum(part) > 1.01) x;
    ASSERT n = 0, format('%s parcelles avec une somme de parts supérieure à 1', n);
    SELECT count(*) INTO n FROM (SELECT idu, zone_gid FROM foncier.parcelle_zone GROUP BY 1, 2 HAVING count(*) > 1) x;
    ASSERT n = 0, format('%s couples parcelle-zone en double', n);
    SELECT count(*) INTO n FROM diffusion.zone_urba WHERE ST_SRID(geom) <> 3857;
    ASSERT n = 0, 'zonage diffusé hors EPSG:3857';
    SELECT count(*) INTO n FROM planif.zone_urba WHERE ST_SRID(geom) <> 2154;
    ASSERT n = 0, 'zonage stocké hors EPSG:2154';
END $$;

-- Les PDF du serveur de la Métropole n'indiquent aucune licence : aucune source ne doit leur en prêter une.
DO $$
DECLARE
    n bigint;
BEGIN
    SELECT count(*) INTO n FROM ref.source
     WHERE url ILIKE '%sitdl.lametro.fr%' AND licence <> 'Document public, sans licence indiquée';
    ASSERT n = 0, format('%s sources de sitdl.lametro.fr avec une licence', n);
END $$;
