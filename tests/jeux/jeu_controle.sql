-- Jeux de test du contrôle CNIG, construits sur la commune de Vaulnaveys-le-Haut (38529).
-- jeu_propre : document conforme, le contrôle ne doit rien signaler.
-- jeu_erreurs : copie du jeu propre avec une erreur volontaire par règle.
-- Les données sont fictives, sauf la limite communale du cadastre qui sert de cadre.
-- Prérequis : ref.commune_cadastre chargée, sql/10 à 12 appliqués.

DROP SCHEMA IF EXISTS jeu_propre CASCADE;
DROP SCHEMA IF EXISTS jeu_erreurs CASCADE;
CREATE SCHEMA jeu_propre;

DO $$
DECLARE
    t text;
BEGIN
    FOREACH t IN ARRAY ARRAY['doc_urba', 'doc_urba_com', 'zone_urba', 'prescription_surf', 'prescription_lin',
                             'prescription_pct', 'info_surf', 'info_lin', 'info_pct'] LOOP
        EXECUTE format('CREATE TABLE jeu_propre.%1$I (LIKE planif.%1$I INCLUDING DEFAULTS INCLUDING INDEXES)', t);
    END LOOP;
END $$;
ALTER TABLE jeu_propre.doc_urba DROP COLUMN source_id;

INSERT INTO jeu_propre.doc_urba (idurba, typedoc, datappro, datefin, etat, nomproc, nomreg, urlreg, nomplan, urlplan,
                                 urlpe, siteweb, typeref, dateref, siren, nomrapp, urlrapp)
VALUES ('200040715_PLUI_20260915', 'PLUI', '20260915', '', '03', 'M2', '200040715_reglement_20260915.pdf', '',
        '200040715_reglement_graphique_20260915.pdf', 'https://exemple.invalid/200040715_reglement_graphique_20260915.pdf',
        '', '', '01', '20140101', '200040715', '200040715_rapport_20260915.pdf', '');
INSERT INTO jeu_propre.doc_urba_com VALUES ('200040715_PLUI_20260915', '38529');

-- Zonage : la commune découpée par une grille de 5 x 5 mailles. Chaque partie devient une zone.
WITH commune AS (
    SELECT (SELECT ST_Union(ST_MakePolygon(ST_ExteriorRing(d.geom))) FROM ST_Dump(geom) d) AS g
    FROM ref.commune_cadastre WHERE insee = '38529'
), grille AS (
    SELECT ST_MakeEnvelope(ST_XMin(g) + i * (ST_XMax(g) - ST_XMin(g)) / 5, ST_YMin(g) + j * (ST_YMax(g) - ST_YMin(g)) / 5,
                           ST_XMin(g) + (i + 1) * (ST_XMax(g) - ST_XMin(g)) / 5, ST_YMin(g) + (j + 1) * (ST_YMax(g) - ST_YMin(g)) / 5,
                           2154) AS maille
    FROM commune, generate_series(0, 4) i, generate_series(0, 4) j
), parties AS (
    SELECT (ST_Dump(ST_Intersection(m.maille, c.g))).geom AS g FROM grille m, commune c
), zones AS (
    SELECT row_number() OVER (ORDER BY round(ST_XMin(g)), round(ST_YMin(g))) AS gid, g
    FROM parties WHERE ST_Area(g) > 100
)
INSERT INTO jeu_propre.zone_urba (gid, idurba, libelle, libelong, typezone, formdomi, destoui, destcdt, destnon,
                                  nomfic, urlfic, datvalid, lib_idzone, symbole, geom)
SELECT gid, '200040715_PLUI_20260915', tz || gid, 'Zone de test ' || gid, tz, '0100', '', '', '',
       '200040715_reglement_20260915.pdf', 'https://exemple.invalid/reglement_' || gid || '.pdf', '20260915',
       '200040715_PLUI_20260915_ZO' || gid, 'ZONE_' || tz || '_001', g
FROM zones, LATERAL (SELECT (ARRAY['U', 'AUc', 'AUs', 'A', 'N'])[1 + gid % 5] AS tz) t;

-- Centres des zones : servent à placer les prescriptions loin des limites.
CREATE TEMP TABLE centre AS
SELECT gid, (ST_MaximumInscribedCircle(geom)).center AS c FROM jeu_propre.zone_urba;

INSERT INTO jeu_propre.prescription_surf (gid, idurba, libelle, txt, typepsc, stypepsc, nature, nomfic, urlfic, datvalid, lib_idpsc, symbole, geom)
SELECT gid, '200040715_PLUI_20260915', 'Espace boisé ' || gid, 'EBC', '01', '00', 'boisement', '', '', '20260915',
       '200040715_PLUI_20260915_PS' || gid, 'PSC-S_01-00_001', ST_Expand(c, 10)
FROM centre WHERE gid <= 14;
-- Pièce écrite territorialisée : 97-00 exige NOMFIC (page 22), nommé selon la page 52.
INSERT INTO jeu_propre.prescription_surf (gid, idurba, libelle, txt, typepsc, stypepsc, nature, nomfic, urlfic, datvalid, lib_idpsc, symbole, geom)
SELECT 15, '200040715_PLUI_20260915', 'Règlement de secteur', '', '97', '00', 'pièce écrite',
       '200040715_reglement_97_00_1_20260915.pdf', '', '20260915', '200040715_PLUI_20260915_PS15', 'PSC-S_97-00_001',
       ST_Expand(c, 30)
FROM centre WHERE gid = 15;

INSERT INTO jeu_propre.prescription_lin (gid, idurba, libelle, txt, typepsc, stypepsc, nature, nomfic, urlfic, datvalid, lib_idpsc, symbole, geom)
SELECT gid, '200040715_PLUI_20260915', 'Élargissement de voie ' || gid, 'ER' || gid, '05', '01', 'voirie', '', '', '20260915',
       '200040715_PLUI_20260915_PL' || gid, 'PSC-L_05-01_001', ST_MakeLine(ST_Translate(c, -15, 15), ST_Translate(c, 15, 15))
FROM centre WHERE gid <= 4;

INSERT INTO jeu_propre.prescription_pct (gid, idurba, libelle, txt, typepsc, stypepsc, nature, nomfic, urlfic, datvalid, lib_idpsc, symbole, geom)
SELECT gid, '200040715_PLUI_20260915', 'Élément bâti ' || gid, '', '07', '00', 'patrimoine', '', '', '20260915',
       '200040715_PLUI_20260915_PP' || gid, 'PSC-P_07-00_001', ST_Translate(c, 20, -20)
FROM centre WHERE gid <= 4;

INSERT INTO jeu_propre.info_surf (gid, idurba, libelle, txt, typeinf, stypeinf, nomfic, urlfic, datvalid, lib_idinf, symbole, geom)
SELECT gid, '200040715_PLUI_20260915', 'ZAC de test ' || gid, '', '02', '00', '', '', '20260915',
       '200040715_PLUI_20260915_IS' || gid, 'INF-S_02-00_001', ST_Expand(c, 12)
FROM centre WHERE gid <= 4;

---------------------------------------------------------------- jeu_erreurs
CREATE SCHEMA jeu_erreurs;
DO $$
DECLARE
    t text;
BEGIN
    FOREACH t IN ARRAY ARRAY['doc_urba', 'doc_urba_com', 'zone_urba', 'prescription_surf', 'prescription_lin',
                             'prescription_pct', 'info_surf', 'info_lin', 'info_pct'] LOOP
        EXECUTE format('CREATE TABLE jeu_erreurs.%1$I (LIKE jeu_propre.%1$I INCLUDING ALL); INSERT INTO jeu_erreurs.%1$I SELECT * FROM jeu_propre.%1$I', t);
    END LOOP;
END $$;

-- Document de référence (le premier par IDURBA) : D04, D05, D06, D07, D08.
UPDATE jeu_erreurs.doc_urba SET typedoc = 'PLUi', etat = '3', nomproc = 'MC2', nomreg = '', urlreg = '', nomrapp = '', urlrapp = '';
-- Second document : D01 (deux lignes), D02 et D03 (date), D09, D11, D12.
INSERT INTO jeu_erreurs.doc_urba (idurba, typedoc, datappro, datefin, etat, nomproc, nomreg, urlreg, nomplan, urlplan,
                                  urlpe, siteweb, typeref, dateref, siren, nomrapp, urlrapp)
VALUES ('200040715_PLUI_20270101', 'PLUI', '20271301', '', '03', 'E', '200040715_reglement_20271301.pdf', '',
        '200040715_reglement_graphique_20271301.pdf', 'https://exemple.invalid/pieces/200040715_reglement_20271301.pdf',
        '', '', '6', '2014', '200040715', '200040715_rapport_20271301.pdf', '');
-- D10 : commune hors du référentiel.
INSERT INTO jeu_erreurs.doc_urba_com VALUES ('200040715_PLUI_20260915', '38999');

-- Z01 : pointe aller-retour sur le contour de la zone 1. L'emprise ne change pas.
UPDATE jeu_erreurs.zone_urba z SET geom = ST_MakePolygon(ST_MakeLine(
        ARRAY[p0, ST_LineInterpolatePoint(ST_MakeLine(p0, ST_Centroid(z.geom)), least(1, 15 / ST_Distance(p0, ST_Centroid(z.geom))))]
        || ARRAY(SELECT (ST_DumpPoints(ST_ExteriorRing(z.geom))).geom)))
FROM (SELECT ST_StartPoint(ST_ExteriorRing(geom)) AS p0 FROM jeu_erreurs.zone_urba WHERE gid = 1) d
WHERE z.gid = 1;
UPDATE jeu_erreurs.zone_urba SET typezone = 'Ub', symbole = '' WHERE gid = 2;                 -- Z02
UPDATE jeu_erreurs.zone_urba SET libelle = '' WHERE gid = 3;                                 -- Z03
INSERT INTO jeu_erreurs.zone_urba (gid, idurba, libelle, libelong, typezone, formdomi, destoui, destcdt, destnon,
                                   nomfic, urlfic, datvalid, lib_idzone, symbole, geom)       -- Z04 : zone posée sur la zone 4
SELECT 104, idurba, 'N104', 'Zone en double', 'N', '0800', '', '', '', nomfic, urlfic, datvalid,
       '200040715_PLUI_20260915_ZO104', 'ZONE_N_001', ST_Expand(c.c, 10)
FROM jeu_erreurs.zone_urba z JOIN centre c USING (gid) WHERE gid = 4;
UPDATE jeu_erreurs.zone_urba z SET geom = ST_Difference(z.geom, ST_Expand(c.c, 5))        -- Z05 : trou de 100 m²
FROM centre c WHERE c.gid = z.gid AND z.gid = 5;
UPDATE jeu_erreurs.zone_urba SET lib_idzone = '' WHERE gid = 6;                              -- Z06
-- Z07 : la zone 7 reçoit une enclave prise dans la zone 8. La partition reste complète.
UPDATE jeu_erreurs.zone_urba z SET geom = ST_Collect(z.geom, ST_Expand(c.c, 5)) FROM centre c WHERE c.gid = 8 AND z.gid = 7;
UPDATE jeu_erreurs.zone_urba z SET geom = ST_Difference(z.geom, ST_Expand(c.c, 5)) FROM centre c WHERE c.gid = 8 AND z.gid = 8;
-- Z08 : entaille de 40 m x 40 m sur la limite communale, au point le plus à l'est.
-- La zone 1, invalide, est à l'ouest : la différence ne la touche pas.
UPDATE jeu_erreurs.zone_urba z SET geom = ST_Difference(z.geom, ST_Expand(p.pt, 20))
FROM (SELECT d.geom AS pt FROM ref.commune_cadastre c, ST_DumpPoints(c.geom) d
      WHERE c.insee = '38529' ORDER BY ST_X(d.geom) DESC LIMIT 1) p
WHERE z.geom && ST_Expand(p.pt, 20) AND ST_Intersects(z.geom, ST_Expand(p.pt, 20));
UPDATE jeu_erreurs.zone_urba SET idurba = '200040715_PLUI_20250101' WHERE gid = 10;          -- Z09
UPDATE jeu_erreurs.zone_urba SET datvalid = '20270101' WHERE gid = 11;                       -- Z10
UPDATE jeu_erreurs.zone_urba SET nomfic = '200040715_zonage.pdf' WHERE gid = 12;             -- Z11
UPDATE jeu_erreurs.zone_urba SET nomfic = '200040715_reglement_graphique_20260915.pdf' WHERE gid = 13; -- Z12
UPDATE jeu_erreurs.zone_urba SET urlfic = 'ftp://exemple.invalid/reglement.pdf' WHERE gid = 14; -- Z13
UPDATE jeu_erreurs.zone_urba SET libelle = 'UA1-trop-long' WHERE gid = 15;                   -- Z14
UPDATE jeu_erreurs.zone_urba SET symbole = 'ZONE_N_001' WHERE gid = 16 AND typezone <> 'N';  -- Z15
UPDATE jeu_erreurs.zone_urba SET formdomi = '0504' WHERE gid = 17;                           -- Z16 : code du registre 2026-08 seulement

-- Prescriptions.
UPDATE jeu_erreurs.prescription_surf p SET geom = ST_MakePolygon(ST_MakeLine(ARRAY[      -- P01 : polygone en nœud papillon
        ST_Translate(c.c, -10, -10), ST_Translate(c.c, 10, 10), ST_Translate(c.c, 10, -10), ST_Translate(c.c, -10, 10), ST_Translate(c.c, -10, -10)]))
FROM centre c WHERE c.gid = p.gid AND p.gid = 1;
UPDATE jeu_erreurs.prescription_surf SET typepsc = '99', stypepsc = '99' WHERE gid = 2;      -- P02
UPDATE jeu_erreurs.prescription_lin SET typepsc = '37', stypepsc = '02' WHERE gid = 3;       -- P03 : code surfacique en ligne
UPDATE jeu_erreurs.prescription_surf SET libelle = '' WHERE gid = 4;                         -- P04
UPDATE jeu_erreurs.prescription_surf SET stypepsc = '' WHERE gid = 5;                        -- P05
UPDATE jeu_erreurs.prescription_surf SET lib_idpsc = '' WHERE gid = 6;                       -- P06
UPDATE jeu_erreurs.prescription_lin SET geom = ST_Collect(geom, ST_Translate(geom, 0, -30)) WHERE gid = 1; -- P07
UPDATE jeu_erreurs.prescription_surf SET txt = 'TEXTE TROP LONG' WHERE gid = 8;              -- P08
UPDATE jeu_erreurs.prescription_surf SET datvalid = '2026-09-15' WHERE gid = 9;              -- P09
UPDATE jeu_erreurs.prescription_surf SET typepsc = '97', stypepsc = '00', nomfic = '' WHERE gid = 10; -- P10
UPDATE jeu_erreurs.prescription_surf SET nomfic = 'reglement.pdf' WHERE gid = 11;            -- P11
UPDATE jeu_erreurs.prescription_surf SET urlfic = 'www.exemple.invalid/doc.pdf' WHERE gid = 12; -- P12
UPDATE jeu_erreurs.prescription_pct p SET geom = ST_Translate(geom, -(ST_X(geom) - ST_XMin(e.g)) - 500, 0)  -- P13 : 500 m hors de l'emprise
FROM (SELECT ST_Extent(geom)::geometry AS g FROM jeu_erreurs.zone_urba) e WHERE p.gid = 2;
UPDATE jeu_erreurs.prescription_pct SET symbole = NULL;                                      -- S01 : SYMBOLE nul sur toute la couche

-- Informations.
UPDATE jeu_erreurs.info_surf p SET geom = ST_MakePolygon(ST_MakeLine(ARRAY[              -- I01
        ST_Translate(c.c, -12, -12), ST_Translate(c.c, 12, 12), ST_Translate(c.c, 12, -12), ST_Translate(c.c, -12, 12), ST_Translate(c.c, -12, -12)]))
FROM centre c WHERE c.gid = p.gid AND p.gid = 1;
UPDATE jeu_erreurs.info_surf SET typeinf = '99', stypeinf = '99' WHERE gid = 2;              -- I02
INSERT INTO jeu_erreurs.info_lin (gid, idurba, libelle, txt, typeinf, stypeinf, nomfic, urlfic, datvalid, lib_idinf, symbole, geom)
SELECT 3, idurba, 'ZAC en ligne', '', '02', '00', '', '', '20260915', '200040715_PLUI_20260915_IL3', 'INF-L_02-00_001',
       ST_MakeLine(ST_Translate(c.c, -20, -25), ST_Translate(c.c, 20, -25))                  -- I03 : code surfacique en ligne
FROM jeu_erreurs.info_surf i JOIN centre c USING (gid) WHERE i.gid = 3;
UPDATE jeu_erreurs.info_surf SET libelle = '' WHERE gid = 4;                                 -- I04

DROP TABLE centre;
