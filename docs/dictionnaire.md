# Dictionnaire des données

Unités : mètres et mètres carrés, en Lambert 93. Les dates CNIG gardent le format `AAAAMMJJ` du standard.

## ref

| Table | Champ | Type | Unité ou format | Source |
|---|---|---|---|---|
| source | source_id, nom, producteur, url, licence, version, date_version, date_telechargement, nb_objets | texte, date | | écrit par le chargement |
| journal | source_id, debut, fin, statut, lignes, message | | | écrit par le chargement |
| commune | insee | char(5) | code INSEE | ADMIN EXPRESS COG |
| commune | nom, pilote, geom | texte, booléen, multipolygone | EPSG:2154 | ADMIN EXPRESS COG |
| cnig_code | standard, liste, code, sous_code, libelle, geometries, page | texte, entier | page du PDF | PDF CNIG, registres CNIG |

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

Les chaînes vides du flux restent des chaînes vides. Le contrôle CNIG doit distinguer un champ vide d'un champ absent.

## foncier

| Table | Champ | Type | Unité | Source |
|---|---|---|---|---|
| parcelle | idu | char(14) | code INSEE, préfixe, section, numéro | cadastre Etalab |
| parcelle | contenance | entier | m² | cadastre Etalab |
| parcelle | geom | multipolygone | EPSG:2154 | cadastre Etalab, corrigé par `ST_MakeValid` |
| parcelle_zone | idu, zone_gid, surface_m2, part | | m², part de 0 à 1 | calcul |
| parcelle_servitude | idu, gid, geom_type, surface_m2 | | m² | calcul |

## diffusion

Vues lues par l'API et Martin avec le rôle `urba_lecteur`. Elles ne contiennent aucune donnée personnelle.
`zone_urba`, `prescription_surf`, `prescription_lin`, `prescription_pct`, `parcelle`, `servitude`, `commune` : vues matérialisées en EPSG:3857.
`prescription_l93`, `servitude_l93`, `parcelle_l93`, `parcelle_zone`, `parcelle_servitude`, `doc_urba` : vues en EPSG:2154.
