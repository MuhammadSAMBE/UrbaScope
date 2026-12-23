# 003. Ports et noms de conteneurs

Date : 23/12/2026.

Les projets `hydrosig` et `observatoire-rh` utilisent les ports 3000, 5001, 5050, 5433, 5434 et 8090. macOS occupe 5000 et 7000.

Décision : projet Compose `urbascope`, conteneurs préfixés `urbascope-`. Ports liés à 127.0.0.1 seulement : base 55432, API 8710, Martin 8711, interface 5180. Services optionnels à partir de 8712.
