# Tabi (v6) — Application Japon & Tokyo

Mise à jour v6 :
- **Traduction Romaji intégrale (~1 741 municipalités)** : toutes les municipalités du Japon affichent désormais leur nom en alphabet latin + Kanji (via le catalogue enrichi + la table officielle Geolonia indexée par code JIS à 5 chiffres) et toutes les visites (Kuroshio, Niijima/Shikinejima, etc.) colorient bien leur municipalité.
- **Suppression des frontières intérieures des arrondissements hors Tokyo** : fusion géométrique réelle (`topojson.merge` + dissolution d'arêtes orientées) pour les 20 grandes villes désignées (Yokohama, Kawasaki, Osaka, Kyoto, Nagoya, Kobe, Sapporo, Fukuoka…), affichées chacune d'un seul tenant sans sous-découpages internes.
- **Favicon navigateur sur fond transparent** : onglet navigateur sur ordinateur avec uniquement le kanji rouge `旅` sur fond transparent (`favicon-64.png` / `favicon-192.png`), sans toucher à l'icône d'application sur fond noir de l'iPhone.
