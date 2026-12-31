# Dictionnaire des données

Unités : mètres et mètres carrés, en Lambert 93. Les dates CNIG gardent le format `AAAAMMJJ` du standard.

## ref

| Table | Champ | Type | Unité ou format | Source |
|---|---|---|---|---|
| source | source_id, nom, producteur, url, licence, version, date_version, date_telechargement, nb_objets | texte, date | | écrit par le chargement |
| journal | source_id, debut, fin, statut, lignes, message | | | écrit par le chargement |
| commune | insee | char(5) | code INSEE | ADMIN EXPRESS COG |
| commune | nom, pilote, geom | texte, booléen, multipolygone | EPSG:2154 | ADMIN EXPRESS COG |
| cnig_code | standard, liste, code, sous_code, libelle, geometries, page, numero | texte, entier, booléen | page du PDF ; numero : le code NOMPROC prend un numéro | PDF CNIG, registres CNIG |
| commune_cadastre | insee, geom | char(5), multipolygone | EPSG:2154 | cadastre Etalab, couche communes |

## planif

| Table | Champs | Source |
|---|---|---|
| doc_urba | idurba, typedoc, datappro, etat, nomproc, nomreg, urlreg, nomplan, urlplan, urlpe, siteweb, typeref, dateref, siren, gpu_doc_id, gpu_timestamp | WFS `wfs_du:doc_urba` |
| doc_urba_com | idurba, insee | WFS `wfs_du:doc_urba_com` |
| zone_urba | gid, idurba, libelle, libelong, typezone, destdomi, formdomi, destoui, destcdt, destnon, nomfic, urlfic, insee, datappro, datvalid, lib_idzone, idzone, symbole, geom | WFS `wfs_du:zone_urba` |
| prescription_surf, _lin, _pct | gid, idurba, libelle, txt, typepsc, stypepsc, nature, nomfic, urlfic, insee, datappro, datvalid, lib_idpsc, idpsc, symbole, geom | WFS `wfs_du:prescription_*` |
| info_surf, _lin, _pct | gid, idurba, libelle, txt, typeinf, stypeinf, nomfic, urlfic, insee, datappro, datvalid, lib_idinf, symbole, geom | WFS `wfs_du:info_*` (vides) |
| servitude | gid, geom_type (s, l, p), suptype, partition, idass, nomass, typeass, idgen, nomsuplitt, fichier, geom | WFS `wfs_sup:assiette_sup_*` |
| zone_commune | gid, insee | calcul : commune qui porte la plus grande part de la zone |
| servitude_decoupe | gid, geom_type, geom | calcul : `ST_Subdivide` à 256 sommets |

| regle | code, famille, objet, libelle, gravite, reference, page, origine, explication | catalogue du contrôle (sql/10_controle_regles.sql) |
| anomalie | id, jeu, idurba, regle, couche, gid, valeur, message, insee, geom, controle | calcul : `planif.controler(jeu, schema)` |
| controle_bilan | jeu, schema_source, regle, couche, nb, nb_objets, systematique | calcul : nombre d'anomalies par règle et couche |
| lien_verifie | url, statut, verifie | requête HTTP, gardée 7 jours |
| migration_regle | code, objet, source, cible, traitement, page, explication | table de correspondance (sql/13_migration.sql) |
| migration_journal | cible, regle, couche, gid, avant, apres, proposition | calcul : `planif.migrer(source, cible)` |

Schémas de travail : `migration_v2024` (PLUi migré), `jeu_propre` et `jeu_erreurs` (jeux de test fictifs).

Les chaînes vides du flux restent des chaînes vides. Le contrôle CNIG doit distinguer un champ vide d'un champ absent.

## foncier

| Table | Champ | Type | Unité | Source |
|---|---|---|---|---|
| parcelle | idu | char(14) | code INSEE, préfixe, section, numéro | cadastre Etalab |
| parcelle | contenance | entier | m² | cadastre Etalab |
| parcelle | geom | multipolygone | EPSG:2154 | cadastre Etalab, corrigé par `ST_MakeValid` |
| parcelle_zone | idu, zone_gid, surface_m2, part | | m², part de 0 à 1 | calcul |
| parcelle_servitude | idu, gid, geom_type, surface_m2 | | m² | calcul |
| dvf_ligne | id_mutation, date_mutation, nature_mutation, valeur_fonciere, insee, id_parcelle, type_local, surface_reelle_bati, code_nature_culture, surface_terrain, geom | | €, m², point EPSG:2154 | DVF Etalab, sans adresse ; jamais diffusée |
| dvf_mutation | id_mutation, annee, typologie, motif_exclusion, prix_m2, parcelle_ref, typezone, zone_libelle | | €/m² | calcul, une ligne par mutation ; jamais diffusée |
| dvf_prix | niveau (metropole, commune, typezone, zone), code, typologie, annee, nb, prix_m2_median, surface_mediane | | €/m², m² | calcul, groupes d'au moins 5 ventes |
| batiment | cleabs, nature, usage_1, usage_2, hauteur, nb_etages, altitude_min_sol, altitude_max_toit, date_apparition, geom | | m | BD TOPO |
| emprise_exclue | categorie (parc ou espace public, équipement, parking, cimetière), nature, geom | | | BD TOPO |
| parcelle_pente | idu, pente_pct, nb_pixels | | %, pixels de 5 m | RGE ALTI, calcul |
| parcelle_indicateur | idu, insee, surface_m2, typezone, zone_libelle, pente_pct, bati_m2, part_bati, emprise, part_emprise, part_inconstructible, emplacement_reserve, oap, paysage, risque, patrimoine, largeur_m, entoure | | m², part de 0 à 1, m | calcul, parcelles en zone U et AU |
| emprise_decoupe, psc_foncier | categorie ou effet, geom | | | fusion par catégorie puis découpage en 256 sommets |

## foncier, consommation d'espaces (espace 5)

| Table | Champ | Type | Unité | Source |
|---|---|---|---|---|
| conso_flux | insee, annee (flux du 1er janvier au 1er janvier suivant), usage (habitat, activite, mixte, route, fer, inconnu), surface_m2 | | m² | Cerema, colonnes `artAAusageAA+1` |
| conso_commune | insee, nom, naf11art21_m2, naf21art25_m2, naf11art25_m2, naf11art22_m2, surface_commune_m2, part_consommee_1125_pct | | m², % | Cerema, totaux publiés |
| conso_commune | pop11, pop16, pop22, men11, men16, men22, emp11, emp16, emp22 | entier | habitants, ménages, emplois | Cerema, d'après l'INSEE |

## obs

| Table | Champ | Type | Unité | Source |
|---|---|---|---|---|
| rp_serie | insee, annee, mesure (population, logements, residences_principales, residences_secondaires, logements_vacants), valeur | | effectif estimé, décimal | INSEE, série historique du recensement |

## ads

| Table | Champ | Type | Unité | Source |
|---|---|---|---|---|
| sitadel | fichier (logements, locaux, amenager, demolir), insee, type_dau, etat, date_autorisation, date_chantier, date_achevement, an_depot | | | Sitadel, SDES |
| sitadel | section, numero | texte | référence au dépôt, sans préfixe | Sitadel ; jamais diffusés |
| sitadel | nature_projet, destination, nb_lgt, nb_lgt_ind, nb_lgt_col, surf_hab_creee, surf_loc_creee, superficie_terrain, zone_op | | logements, m² | Sitadel |
| sitadel | idu, precision (parcelle, section, commune), geom | | point EPSG:2154 | calcul, rapprochement avec le cadastre actuel |
| section_cadastre | insee, section, geom | | point EPSG:2154 | point intérieur à l'union des parcelles de la section |
| dossier | numero (avec X), fictif (toujours vrai), type_dau, idu, insee, objet, surface_plancher, nb_logements | | m² | généré, graine 2026 |
| dossier | date_depot, date_complet, delai_mois, majoration_mois, motif_majoration, date_limite, statut, decision, date_decision, date_reference | | dates, mois | généré, délais R423-23 et R423-24 |
| evenement | dossier_id, date_evenement, etape, libelle | | | généré |
| consultation | dossier_id, service, motif, date_envoi, date_avis, avis | | | généré à partir des servitudes de la parcelle |

## Volet droit de l'urbanisme (fiche parcelle)

Parts de 0 à 1, surfaces en m². Les dates CNIG gardent le format `AAAAMMJJ`.

| Table | Champs | Source |
|---|---|---|
| ref.prescription_effet | typepsc, stypepsc, effet (interdit, limite, oblige, protège, informe), resume, document, page, section | lecture du règlement, `ref/plui/effets_prescriptions.csv` |
| planif.prescription_regle | couche, gid, document, url, page, methode (identifiant, catégorie, document, sommaire, non trouvée) | calcul : page du règlement de chaque prescription |
| ref.zone_logement | reglement, regle (interdit, conditionnel), secteur, exception, page, extrait | article 1.1 des 48 règlements de zone, `ref/plui/zones_logement.csv` |
| ref.sup_categorie | code, titre, page, references_texte, services, plan, effet, resume, document, document_page | annexe 1A1 du PLUi |
| ref.sup_categorie_commune | code, insee | annexe 1A1 : communes citées par catégorie |
| planif.sup_generateur, sup_servitude, sup_acte, sup_gestionnaire | identifiants GPU, catégorie, nom, actes (type, décision, date, url), nom de l'organisme gestionnaire | WFS `wfs_sup` |
| planif.sup_absente | insee, code, titre, page, plan | calcul : catégorie citée par l'annexe 1A1 sans assiette publiée |
| foncier.preemption_perimetre, preemption_decoupe | type (dpu, dpur, zad), geom | atlas 5B numérisé, découpé en 256 sommets |
| foncier.parcelle_preemption | idu, type (dpu, dpur, zad), statut (oui, non, à vérifier), part, couverture, methode (zonage, atlas) | calcul |
| foncier.preemption_commune | insee, part_calee, planches_calees, planches_non_calees | calcul |
| ref.commune_risque | insee, sismicite_code, sismicite, radon_classe | API Géorisques |
| planif.ppr | id_gaspar, insee, famille (PPRN, PPRT, PPRM), libelle, modele, date_modification, zonage_existe, types | API Géorisques, base Gaspar |
| planif.pprt_zone | gid, id_gaspar, nom, codezone, typereg, urlfic, geom | WFS de la DDT de l'Isère |
| planif.pprn_plan | id_gaspar, idsup (enveloppe PM1 du GPU), libelle, zonage (date et échelle), reglement (lien) | arrêtés et notes de modification des trois plans |
| planif.pprn_zone | gid, id_gaspar, idsup, codezone, typereg (01, 02, 03), nom, geom | Atom Géo-IDE de la DDT de l'Isère |
| planif.argile, planif.sis | classe ou id_inventaire et nom, geom | WFS Géorisques |
| foncier.parcelle_argile, parcelle_sis, parcelle_pprt | idu, classe ou objet, part | calcul |
| foncier.parcelle_pprn | idu, id_gaspar, typereg (00 hors zone), codes, part, present (régime dans la parcelle ou à moins de la tolérance), tolerance_m | calcul |
| foncier.ta_taux | siren, zone_application, insee, idu, section, date_effet, date_fin, taux (%), def_prov | DGFiP, DELTA |
| foncier.parcelle_ta | idu, taux_communal, origine (parcelle, section, commune), date_effet, taux_departemental, date_effet_departement | calcul : taux en vigueur |
| planif.plui_version_objet | gid, version (AAAAMMJJ), geom_type, libelle, libelong, typezone, typepsc, stypepsc, txt, urlfic, geom | archives CNIG du GPU (05/03/2026 et 15/09/2026) |
| planif.plui_version_diff | mêmes champs que plui_version_objet | calcul : objets présents dans une seule version |
| planif.plui_version_attribut | gid_avant, gid_apres, geom_type, typepsc, stypepsc, libelle_avant, libelle_apres, url_avant, url_apres, nature (pièce, correction, libellé), geom | calcul : même géométrie, attribut changé |
| planif.plui_version_trace | gid, version, geom_type, libelle, typezone, typepsc, stypepsc, urlfic, geom | calcul : objet retracé sans changement d'attribut |
| foncier.parcelle_evolution_ecart | idu, geom_type, libelle, typezone, typepsc, stypepsc, mesure_avant, mesure_apres | calcul : m² ou m par parcelle et par version |
| foncier.parcelle_evolution_zone | idu, version, zones, types | calcul : zonage de la parcelle par version |
| foncier.parcelle_evolution | idu, insee, nature (zone, ajout, suppression, extension, réduction, libellé, correction, pièce), typepsc, stypepsc, objet, avant, apres, part_ecart, consequence, effet | calcul : changements de plus de 1 m² |

## Mémoire du PLUi

Versions au format `AAAAMMJJ`, parts de 0 à 1, surfaces en m². Hauteur en mètres, emprise en %, `Infinity` pour « non réglementée ».

| Table | Champs | Source |
|---|---|---|
| planif.memoire_version | version, gpu_id, depot, depots, date_fichiers, nb_zones, nb_prescriptions | API document du GPU : dernier dépôt de chaque date |
| planif.memoire_procedure | version, procedure, reglement_graphique, page | `ref/plui/procedures_plui.csv`, tableau des procédures |
| planif.memoire_objet | version, geom_type, gid, libelle, libelong, typezone, typepsc, stypepsc, txt, urlfic, geom | archives CNIG des 14 versions |
| planif.memoire_ecarte_objet | gpu_id, version, depot, gid, libelle, typezone, geom | zones des dépôts écartés |
| ref.hauteur_emprise | libelle, reglement, hauteur_m, page_hauteur, emprise_pct, page_emprise, note | `ref/plui/hauteur_emprise.csv`, règlement par zone |
| planif.memoire_changement | id, avant, apres, gid_avant, gid_apres, lib_avant, lib_apres, type_avant, type_apres, nouveau, classe, insee, surface_m2, geom | calcul : morceaux de libellé différent, pour chaque paire de versions |
| planif.memoire_depot_ecarte | gpu_id, version, depot, zones, zonage_identique_a | calcul : versions de même zonage qu'un dépôt écarté |
| planif.memoire_parcelle | avant, apres, idu, insee, part, classe | calcul : part de la parcelle dans un morceau changé, classe du plus grand morceau |
| foncier.parcelle_memoire | idu, version, zones, types | calcul : zonage de la parcelle à chaque version |
| planif.memoire_regle_exclue | code, raison | règles CNIG écartées du contrôle des versions, suivi du standard page 4 |
| planif.memoire_anomalie | version, regle, couche, gid, valeur, message, insee, cle, point | contrôle CNIG de chaque version ; `cle` suit une anomalie d'une version à l'autre |
| planif.memoire_annonce | insee, point, volume, page, lib_avant, lib_apres, parcelles, titre | `ref/plui/modification3_annonce.csv`, notice relue |
| planif.memoire_annonce_commune | insee, volume, points_lus, sans_zonage | `ref/plui/modification3_communes.csv` |
| planif.memoire_annonce_lecture | insee, lib_avant, lib_apres, lecture | `ref/plui/modification3_ecarts.csv`, relecture de chaque écart |
| planif.memoire_apres_passage | version, precedente, effet, jours_sitadel, jours_dvf | calcul : date de la procédure et durée des fenêtres |
| planif.memoire_apres_parcelle | version, classe, groupe, idu, typezone | calcul : parcelles changées et voisines |
| planif.memoire_apres, planif.memoire_apres_prix | version, classe, groupe, parcelles, autorisations, logements, ventes ; prix médian par type de bien | calcul : Sitadel et DVF ; prix vide sous 5 ventes |

## diffusion

Vues lues par l'API et Martin avec le rôle `urba_lecteur`. Elles ne contiennent aucune donnée personnelle.
`zone_urba`, `prescription_surf`, `prescription_lin`, `prescription_pct`, `parcelle`, `servitude`, `commune` : vues matérialisées en EPSG:3857.
`prescription_l93`, `servitude_l93`, `parcelle_l93`, `parcelle_zone`, `parcelle_servitude`, `doc_urba` : vues en EPSG:2154.
Espace 2 : `regle`, `controle_bilan`, `anomalie_l93`, `migration_regle`, `migration_bilan`, `migration_journal`, `migration_comparaison` (vues) ; `anomalie`, `anomalie_repere`, `zone_controle` (vues matérialisées en EPSG:3857). `anomalie` exclut les règles systématiques.
Espace 3 : `dvf_prix`, `dvf_bilan`, `dvf_periode` (vues d'agrégats, sans vente) ; `parcelle_candidate` (vue matérialisée en EPSG:3857, parcelles de 150 m² et plus bâties à moins de 30 %) et `parcelle_candidate_l93` ; fonctions `dvf_secteur`, `secteur_zonage`, `secteur_bati` (SECURITY DEFINER, agrégats seulement).
Espace 4 : `sitadel_precision`, `sitadel_commune` (vues d'agrégats) ; `sitadel_carreau` (vue matérialisée, carreaux de 200 m en EPSG:3857, sans référence cadastrale) ; `ads_dossier`, `ads_evenement`, `ads_consultation` (vues des dossiers fictifs, point de la parcelle en EPSG:4326).
Espace 5 : `conso_annuelle` (flux en ha par commune, année et destination) ; `conso_bilan` (par commune : consommation 2011-2021 et 2021-2025, enveloppe indicative, part consommée, recensements 2012 et 2023, m² d'habitat par logement supplémentaire, logements autorisés 2021-2024).
Fiche parcelle, blocs A et B : `prescription_droit`, `zone_logement`, `parcelle_servitude_droit`, `sup_absente`.
Bloc C : `parcelle_preemption`, `preemption_planche`, `preemption_deliberation`, `preemption_commune`, `preemption_tuile` (vue matérialisée en EPSG:3857).
Bloc D : `parcelle_argile`, `parcelle_sis`, `parcelle_pprt`, `parcelle_pprn`, `ppr_commune`, `commune_risque`, `parcelle_ta`.
Bloc F : `parcelle_evolution` (avec `en_limite` sous 5 % de la parcelle), `evolution_commune` (`change_regle`, `change_regle_net`), `evolution_versions`.
Accueil : `chiffres_cles` (parcelles, communes, zones, prescriptions, parcelles dont la règle a changé, dates des deux versions).
Mémoire du PLUi : `memoire_version` (procédures et dépôts écartés en JSON), `memoire_changement` (vue, géométrie GeoJSON en EPSG:4326), `memoire_paire_classe`, `memoire_paire_commune`, `memoire_parcelle`, `parcelle_memoire`, `memoire_regle` (vue matérialisée).
Aussi : `memoire_controle`, `memoire_controle_regle` (contrôle des versions) ; `memoire_annonce`, `memoire_annonce_commune` (annoncé et constaté) ; `memoire_apres`, `memoire_apres_passage`, `memoire_apres_sitadel` (et après, agrégats seulement) ; `memoire_changement_l93` (projet QGIS, EPSG:2154).
