# UrbaScope

Plateforme d'urbanisme sur les 49 communes de Grenoble-Alpes Métropole. Logiciels gratuits et données ouvertes.

Pour chaque parcelle, la fiche répond : que peut-on y faire, qu'est-ce qui l'empêche, qu'est-ce qui a changé ?

Document d'information sans valeur juridique. Seul le document approuvé par la collectivité fait foi.
Les dossiers d'instruction (espace 4) sont fictifs. L'interface le signale.

Démo : https://muhammadsambe.github.io/UrbaScope/ (communes pilotes : Grenoble, Meylan, Vaulnaveys-le-Haut).

![Fiche parcelle sur ordinateur](docs/captures/fiche_ordinateur.png)

<img src="docs/captures/fiche_telephone.png" alt="Fiche parcelle sur téléphone" width="300">

## Contenu

- 1. Explorateur du PLUi : zones, prescriptions, servitudes.
- 2. Contrôle CNIG : anomalies par règle, jeu de test, export.
- 3. Foncier : prix DVF agrégés (5 ventes au moins par groupe), parcelles à potentiel.
- 4. Droit des sols : autorisations Sitadel, instruction sur dossiers fictifs.
- 5. Sobriété foncière : consommation d'espaces par commune.
- Fiche parcelle : avis en tête, puis règles du PLUi, servitudes, préemption, risques et taxe,
  autorisation à prévoir, changements entre deux versions du PLUi. Export PDF.

Espaces 6 à 11 : en cours. État détaillé : [docs/ETAT.md](docs/ETAT.md).

## Lancer en local

Il faut Docker et Node 22. Python ne tourne que dans les conteneurs.

```sh
cp .env.example .env      # puis changer les mots de passe
make construire           # images de la base et des scripts
make demarrer             # base (port 55432), API (8710), tuiles (8711)
make charger              # téléchargement et chargement, environ 0,6 Go de données brutes
make controler            # contrôles CNIG
make tests                # pytest, tests SQL, Vitest
make web                  # interface sur http://localhost:5180
make demo                 # démo statique dans web/dist
```

## Sources et méthodes

- Sources, licences et dates : [docs/sources.md](docs/sources.md).
- Méthodes, seuils et limites : [docs/methodes.md](docs/methodes.md).
- Décisions techniques : [docs/decisions/](docs/decisions/).

Code sous licence MIT. Données sous la licence de leur producteur, le plus souvent Licence Ouverte 2.0.
