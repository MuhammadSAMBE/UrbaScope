# Modèle de données

Le modèle suit le standard CNIG PLU pour le schéma `planif`. Les autres schémas portent les données de référence, le foncier et les données dérivées.

```mermaid
classDiagram
    direction LR
    class doc_urba {
        idurba PK
        typedoc
        datappro
        etat
        nomproc
        nomreg, urlreg
        nomplan, urlplan
    }
    class doc_urba_com {
        idurba FK
        insee FK
    }
    class zone_urba {
        gid PK
        idurba FK
        libelle
        libelong
        typezone
        nomfic, urlfic
        datvalid
        lib_idzone
        geom
    }
    class prescription_surf_lin_pct {
        gid PK
        idurba FK
        libelle, txt
        typepsc, stypepsc
        nomfic, urlfic
        geom
    }
    class servitude {
        gid, geom_type PK
        suptype
        idass, idgen
        nomsuplitt
        geom
    }
    class commune {
        insee PK
        nom
        pilote
        geom
    }
    class parcelle {
        idu PK
        insee FK
        section, numero
        contenance
        geom
    }
    class parcelle_zone {
        idu FK
        zone_gid FK
        surface_m2
        part
    }
    class parcelle_servitude {
        idu FK
        gid FK
        surface_m2
    }
    class cnig_code {
        standard, liste, code, sous_code PK
        libelle
        geometries
        page
    }
    class source {
        source_id PK
        producteur
        licence
        version
        date_telechargement
    }
    doc_urba "1" -- "1..*" doc_urba_com
    doc_urba_com "*" -- "1" commune
    doc_urba "1" -- "*" zone_urba
    doc_urba "1" -- "*" prescription_surf_lin_pct
    commune "1" -- "*" parcelle
    parcelle "1" -- "*" parcelle_zone
    zone_urba "1" -- "*" parcelle_zone
    parcelle "1" -- "*" parcelle_servitude
    servitude "1" -- "*" parcelle_servitude
    prescription_surf_lin_pct "*" ..> "1" cnig_code : typepsc, stypepsc
    zone_urba "*" ..> "1" cnig_code : typezone
```

Le schéma `diffusion` expose des vues en lecture seule. Les vues matérialisées en EPSG:3857 servent les tuiles. Les vues simples en Lambert 93 servent l'API.

## Contrôle et migration (espace 2)

```mermaid
classDiagram
    direction LR
    class regle {
        code PK
        famille, objet
        libelle
        gravite
        reference, page
        origine
    }
    class anomalie {
        id PK
        jeu
        regle FK
        couche, gid
        valeur, message
        insee
        geom
    }
    class controle_bilan {
        jeu, regle, couche PK
        nb, nb_objets
        systematique
    }
    class migration_regle {
        code PK
        source, cible
        traitement
        page
    }
    class migration_journal {
        id PK
        cible
        regle FK
        couche, gid
        avant, apres
        proposition
    }
    regle "1" -- "*" anomalie
    regle "1" -- "*" controle_bilan
    migration_regle "1" -- "*" migration_journal
    anomalie "*" ..> "0..1" zone_urba : couche, gid
```

`anomalie.gid` désigne l'objet de la couche nommée par `couche`, dans le schéma contrôlé. Ce n'est pas une clé étrangère : un même jeu de règles lit plusieurs schémas.

## Foncier (espace 3)

```mermaid
classDiagram
    direction LR
    class dvf_ligne {
        id_mutation
        numero_disposition
        id_parcelle
        valeur_fonciere
        type_local, surfaces
    }
    class dvf_mutation {
        id_mutation PK
        typologie
        motif_exclusion
        prix_m2
        parcelle_ref
        typezone
    }
    class dvf_prix {
        niveau, code
        typologie, annee
        nb ≥ 5
        prix_m2_median
    }
    class parcelle {
        idu PK
        geom
    }
    class parcelle_indicateur {
        idu PK FK
        surface_m2, bati_m2
        pente_pct, largeur_m
        emprise, effets PLUi
        servitudes
    }
    class batiment {
        cleabs PK
        hauteur
        geom
    }
    class emprise_exclue {
        categorie
        geom
    }
    class parcelle_candidate {
        vue diffusion
        150 m² et plus
        moins de 30 % bâti
    }
    dvf_ligne "*" -- "1" dvf_mutation : regroupe
    dvf_mutation "*" -- "0..*" dvf_prix : agrège
    dvf_mutation "*" -- "1" parcelle : parcelle_ref
    parcelle "1" -- "0..1" parcelle_indicateur
    batiment "*" -- "*" parcelle_indicateur : intersection
    emprise_exclue "*" -- "*" parcelle_indicateur : intersection
    parcelle_indicateur "1" -- "0..1" parcelle_candidate : filtre
```

## Droit des sols (espace 4)

```mermaid
classDiagram
    direction LR
    class sitadel {
        id PK
        fichier, type_dau, etat
        date_autorisation
        nb_lgt, surfaces
        idu, precision
    }
    class section_cadastre {
        insee, section
        point intérieur
    }
    class sitadel_carreau {
        vue diffusion
        carreau de 200 m
        annee, type_dau, nb
    }
    class dossier {
        id PK
        numero avec X
        fictif = vrai
        delai_mois, majoration_mois
        date_limite, statut
    }
    class evenement {
        dossier_id FK
        date, etape
    }
    class consultation {
        dossier_id FK
        service, avis
    }
    class parcelle {
        idu PK
    }
    sitadel "*" -- "0..1" parcelle : référence au dépôt
    sitadel "*" -- "0..1" section_cadastre : à défaut
    sitadel "*" -- "*" sitadel_carreau : agrège
    dossier "*" -- "1" parcelle : parcelle support réelle
    dossier "1" -- "*" evenement
    dossier "1" -- "*" consultation
```

## Sobriété foncière (espace 5)

```mermaid
classDiagram
    direction LR
    class conso_flux {
        insee, annee, usage PK
        surface_m2
    }
    class conso_commune {
        insee PK
        totaux publiés
        surface_commune_m2
    }
    class rp_serie {
        insee, annee, mesure PK
        valeur
    }
    class sitadel {
        logements autorisés
    }
    class conso_bilan {
        vue diffusion
        enveloppe indicative
        part consommée
        m² par logement
    }
    conso_commune "1" -- "*" conso_flux : contrôle des sommes
    conso_flux "*" -- "1" conso_bilan
    rp_serie "*" -- "1" conso_bilan : 2012 et 2023
    sitadel "*" -- "1" conso_bilan : 2021 à 2024
```

## Fiche parcelle, droit de l'urbanisme

L'API assemble les faits d'une parcelle depuis les vues `diffusion`. L'interface calcule l'avis (décision 015).

```mermaid
classDiagram
    direction LR
    class parcelle {
        idu PK
        geom
    }
    class parcelle_zone {
        idu, zone_gid
        part
    }
    class prescription_regle {
        couche, gid
        document, page
    }
    class prescription_effet {
        typepsc, stypepsc PK
        effet, resume
    }
    class parcelle_servitude {
        idu, gid
        surface_m2
    }
    class sup_categorie {
        code PK
        resume, page 1A1
    }
    class parcelle_preemption {
        idu, type
        statut, methode
    }
    class parcelle_argile_sis_pprt {
        idu
        part
    }
    class parcelle_ta {
        idu
        taux
    }
    class plui_version_objet {
        gid, version
        geom
    }
    class parcelle_evolution {
        idu
        nature, avant, après
        part_ecart
    }
    parcelle "1" -- "*" parcelle_zone : bloc A
    prescription_effet "1" -- "*" prescription_regle : bloc A
    parcelle "1" -- "*" parcelle_servitude : bloc B
    sup_categorie "1" -- "*" parcelle_servitude : catégorie
    parcelle "1" -- "*" parcelle_preemption : bloc C
    parcelle "1" -- "*" parcelle_argile_sis_pprt : bloc D
    parcelle "1" -- "1" parcelle_ta : bloc D
    plui_version_objet "*" -- "*" parcelle_evolution : bloc F
    parcelle "1" -- "*" parcelle_evolution
```

