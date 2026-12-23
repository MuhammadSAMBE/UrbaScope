# 008. Worker de MapLibre 6 sous Vite

Date : 23/12/2026.

MapLibre GL JS 6 charge son worker depuis un module séparé. Le pré-empaquetage de Vite casse le chemin relatif. Les couches vectorielles ne s'affichaient pas.

Décision : `setWorkerUrl` avec l'import `maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url`. Vite empaquette le worker en développement et en production.
