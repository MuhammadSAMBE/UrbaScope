"""API UrbaScope. La documentation OpenAPI est servie sur /docs."""
from __future__ import annotations

import os
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .routes import ads, controle, droit, foncier, memoire, plui, sobriete


@asynccontextmanager
async def cycle(_app: FastAPI):
    yield
    # Fermeture du pool : sans elle, ses fils restent ouverts à l'arrêt.
    from .db import fermer
    fermer()


app = FastAPI(
    lifespan=cycle,
    title="UrbaScope",
    version="0.1.0",
    description=("API d'urbanisme sur Grenoble-Alpes Métropole. Données ouvertes, voir /sources. "
                 "Document d'information sans valeur juridique."),
)

# CORS limité aux origines listées dans .env : l'API n'est pas ouverte à tout site.
origines = [o.strip() for o in os.environ.get("API_CORS_ORIGINS", "").split(",") if o.strip()]
app.add_middleware(CORSMiddleware, allow_origins=origines, allow_methods=["GET", "POST", "PUT", "DELETE"],
                   allow_headers=["Authorization", "Content-Type"])

app.include_router(plui.router)
app.include_router(controle.router)
app.include_router(foncier.router)
app.include_router(ads.router)
app.include_router(sobriete.router)
app.include_router(droit.router)
app.include_router(memoire.router)


@app.get("/sante", tags=["Service"])
def sante() -> dict:
    from .db import ligne
    return {"statut": "ok", "base": ligne("SELECT postgis_lib_version() AS postgis")}
