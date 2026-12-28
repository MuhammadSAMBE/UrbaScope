-- Espace 5 : consommation d'espaces naturels, agricoles et forestiers (Cerema, fichiers fonciers).
-- Le fichier conso_com.csv donne des flux annuels en m², malgré la mention « en hectares » du dictionnaire :
-- la part publiée artcom1125 ne se retrouve qu'avec des m². Le contrôle est dans tests/sql/test_sobriete.sql.
CREATE TABLE IF NOT EXISTS foncier.conso_flux (
    insee char(5) NOT NULL,
    -- Flux du 1er janvier de l'année au 1er janvier suivant : 2011 pour la colonne naf11art12.
    annee smallint NOT NULL CHECK (annee BETWEEN 2009 AND 2030),
    usage text NOT NULL CHECK (usage IN ('habitat', 'activite', 'mixte', 'route', 'fer', 'inconnu')),
    -- Pas de contrainte de signe : le Cerema publie quelques flux négatifs (Meylan, 2013 : -1 m²), gardés tels quels.
    surface_m2 numeric NOT NULL,
    PRIMARY KEY (insee, annee, usage)
);

-- Totaux publiés par le Cerema, gardés pour vérifier la somme des flux, et contexte démographique du même fichier.
CREATE TABLE IF NOT EXISTS foncier.conso_commune (
    insee char(5) PRIMARY KEY,
    nom text NOT NULL,
    naf11art21_m2 numeric NOT NULL,
    naf21art25_m2 numeric NOT NULL,
    naf11art25_m2 numeric NOT NULL,
    naf11art22_m2 numeric NOT NULL,
    surface_commune_m2 numeric NOT NULL,
    part_consommee_1125_pct numeric,
    pop11 integer, pop16 integer, pop22 integer,
    men11 integer, men16 integer, men22 integer,
    emp11 integer, emp16 integer, emp22 integer
);

-- Série historique du recensement (INSEE, API Melodi) : population et parc de logements par commune.
-- Les effectifs sont des estimations décimales de l'INSEE, gardées telles quelles.
CREATE TABLE IF NOT EXISTS obs.rp_serie (
    insee char(5) NOT NULL,
    annee smallint NOT NULL,
    mesure text NOT NULL CHECK (mesure IN ('population', 'logements', 'residences_principales', 'residences_secondaires', 'logements_vacants')),
    valeur numeric NOT NULL CHECK (valeur >= 0),
    PRIMARY KEY (insee, annee, mesure)
);
