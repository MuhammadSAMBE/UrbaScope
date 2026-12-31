# Toutes les commandes Python passent par le conteneur, jamais par le poste.
DC = docker compose
PY = $(DC) run --rm etl

.PHONY: demarrer arreter construire schema charger controler tests tests-py tests-sql tests-web style web demo qgis qgis-exemple tests-qgis

construire:
	$(DC) build db etl

demarrer:
	$(DC) up -d db api martin

arreter:
	$(DC) stop

schema:
	$(PY) python3 -m etl.python.schema

charger:
	$(PY) python3 -m etl.python.charger $(ETAPES)

controler:
	$(PY) python3 -m etl.python.controler

tests: tests-py tests-sql tests-web

tests-py:
	$(PY) pytest -q tests/python

tests-sql:
	$(PY) python3 -m tests.sql.lancer

tests-web:
	cd web && npm test -- --run

style:
	$(DC) run --rm --no-deps etl python3 scripts/verifier_style.py

web:
	cd web && npm run dev

demo:
	$(PY) python3 -m etl.python.demo
	cd web && npm run build:demo

# QGIS sans écran (image urbascope-qgis:3.40, 2,1 Go sur le disque) : projet relié à PostGIS et mise en page.
qgis:
	$(DC) --profile outils run --rm qgis python3 qgis/creer_projet.py

# Deuxième PLU de test : zonages de Voiron (38563), lus dans les archives du GPU sans télécharger les PDF.
qgis-exemple:
	$(PY) python3 -m etl.python.plu_exemple

tests-qgis:
	$(DC) --profile outils run --rm --no-deps qgis python3 qgis/tester_comparaison.py
