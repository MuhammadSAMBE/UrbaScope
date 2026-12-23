import os

import pytest

# L'API est testée avec le rôle en lecture seule, comme en service.
os.environ["PGUSER"] = "urba_lecteur"
os.environ["PGPASSWORD"] = os.environ.get("URBA_LECTEUR_PASSWORD", "")


@pytest.fixture(scope="session")
def client():
    from fastapi.testclient import TestClient

    from api.main import app
    with TestClient(app) as c:
        yield c


@pytest.fixture(scope="session")
def admin():
    """Connexion propriétaire, pour vérifier l'état de la base."""
    import psycopg
    cnx = psycopg.connect(user=os.environ["POSTGRES_USER"], password=os.environ["POSTGRES_PASSWORD"])
    yield cnx
    cnx.close()


def pytest_collection_modifyitems(config, items):
    """Sans base chargée (intégration continue), les tests qui en dépendent sont sautés."""
    import psycopg
    try:
        psycopg.connect(connect_timeout=2).close()
        return
    except Exception:
        pass
    saut = pytest.mark.skip(reason="base UrbaScope non disponible")
    for item in items:
        if "client" in item.fixturenames or "admin" in item.fixturenames or "lecteur" in item.name:
            item.add_marker(saut)
