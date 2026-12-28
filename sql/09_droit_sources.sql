-- Volet droit de l'urbanisme, bloc A : effet des prescriptions et page du règlement.

-- Effet d'un type de prescription, tiré du libellé CNIG et du texte du règlement (ref/plui/effets_prescriptions.csv).
CREATE TABLE IF NOT EXISTS ref.prescription_effet (
    typepsc text NOT NULL,
    stypepsc text NOT NULL,
    effet text NOT NULL CHECK (effet IN ('interdit', 'limite', 'oblige', 'protège', 'informe')),
    resume text NOT NULL,
    document text,
    page smallint,
    section text,
    PRIMARY KEY (typepsc, stypepsc)
);

-- Page du règlement de chaque prescription, avec la méthode qui l'a trouvée.
CREATE TABLE IF NOT EXISTS planif.prescription_regle (
    couche text NOT NULL CHECK (couche IN ('surf', 'lin', 'pct')),
    gid bigint NOT NULL,
    document text,
    url text,
    page smallint,
    methode text NOT NULL CHECK (methode IN ('identifiant', 'catégorie', 'sommaire', 'document', 'non trouvée')),
    PRIMARY KEY (couche, gid)
);

-- Article 1.1 des règlements de zone : logement neuf interdit ou soumis à condition (ref/plui/zones_logement.csv).
-- « secteur » : libellé où la règle s'applique seule ; « exception » : libellé où elle ne s'applique pas.
CREATE TABLE IF NOT EXISTS ref.zone_logement (
    reglement text PRIMARY KEY,
    regle text NOT NULL CHECK (regle IN ('interdit', 'conditionnel')),
    secteur text,
    exception text,
    page smallint NOT NULL,
    extrait text NOT NULL
);
