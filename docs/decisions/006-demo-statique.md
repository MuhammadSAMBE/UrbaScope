# 006. Démo publique sans serveur

Date : 23/12/2026.

Décision : la démo GitHub Pages lit deux fichiers PMTiles produits par le pilote PMTiles de GDAL 3.13, et des fiches parcelles précalculées en JSON, un fichier par commune.

Raisons : GitHub Pages ne sert que des fichiers. GDAL écrit le PMTiles sans outil de plus. Les fiches précalculées donnent le même contenu que l'API.

Mesures du 23/12/2026 : 77 Mo en tout, `parcelles.pmtiles` 23 Mo, `plui.pmtiles` 17 Mo, fiche de Grenoble 3 Mo. Le plus gros fichier reste loin de la limite de 100 Mo. Première carte affichée en 0,9 à 1,5 s en local.

Limites : pas de clic sur une parcelle sous le zoom 15 dans la démo (pas d'API pour chercher la parcelle au point). Les fichiers sont recalculés par `make demo` à chaque mise à jour.
