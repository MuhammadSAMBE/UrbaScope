# Toutes les commandes Python passent par le conteneur, jamais par le poste.
DC = docker compose
PY = $(DC) run --rm etl

.PHONY: demarrer arreter construire schema charger controler tests tests-py tests-sql tests-web style web demo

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
