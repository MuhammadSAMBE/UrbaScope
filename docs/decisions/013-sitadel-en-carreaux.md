# 013. Sitadel en carreaux de 200 m, dossiers d'instruction fictifs

Date : 23/12/2026.

Contexte : les listes Sitadel donnent pour chaque autorisation la référence cadastrale, l'adresse, le numéro de dossier et, pour une personne morale, le demandeur. La note du SDES classe la localisation et le numéro parmi les données indirectement personnelles. Les dossiers d'instruction réels ne sont pas ouverts.

Décision : l'API DiDo n'est interrogée que sur les colonnes utiles. Le demandeur, le SIREN, le numéro et l'adresse ne sont jamais téléchargés. La référence cadastrale sert à localiser, dans le schéma `ads`, puis n'est pas diffusée. La carte montre des carreaux de 200 m par année et par type. Les tableaux restent à la commune. Les dossiers d'instruction sont générés, avec une graine fixe, un X dans le numéro et un bandeau « Données fictives ».

Conséquences : la carte ne permet pas de retrouver une autorisation précise, même si un carreau n'en compte qu'une. 5 % des logements autorisés, localisés à la commune seule, ne sont pas sur la carte. Les jours restants des dossiers fictifs dépendent de leur date de génération, affichée dans l'interface.
