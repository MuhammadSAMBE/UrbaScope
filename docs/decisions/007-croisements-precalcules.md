# 007. Croisements parcelles, zones et servitudes précalculés

Date : 23/12/2026.

Contexte : les enveloppes des PPRI (servitudes PM1) comptent jusqu'à 66 994 sommets. Croiser 163 857 parcelles avec ces polygones prenait plus de 5 minutes.

Décision : les servitudes sont découpées par `ST_Subdivide` en morceaux de 256 sommets au plus. Les tables `foncier.parcelle_zone` et `foncier.parcelle_servitude` sont recalculées à chaque chargement.

Mesures : 48 s pour les parts de zones, 10 s pour les servitudes. Fiche parcelle servie en 0,18 à 0,33 s par l'API.
