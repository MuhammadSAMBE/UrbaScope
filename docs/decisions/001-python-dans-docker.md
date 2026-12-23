# 001. Python 3.14 dans l'image GDAL 3.13.4

Date : 23/12/2026.

Contexte : le Python 3.15 du poste n'est pas pris en charge par toutes les bibliothèques SIG.

Décision : une seule image `urbascope-python`, construite sur `ghcr.io/osgeo/gdal:ubuntu-small-3.13.4` (arm64 natif). Elle sert au chargement, aux tests et à l'API.

Raisons : GDAL 3.13 écrit le GeoPackage et le PMTiles sans outil de plus. Toutes les dépendances ont une roue Python 3.14 pour arm64 (vérifié sur PyPI). Une seule image économise environ 1 Go de disque.

Conséquence : numpy reste en 2.3.5, la version du paquet système liée aux liaisons GDAL.
