# Tabi (v7) — Application Japon & Tokyo

Mise à jour v7 :
- **1 741 municipalités du Japon intégrées directement dans `data/places_catalog.json` (Romaji + Kanji)** : plus aucun traducteur ni fichier CSV externe, 100 % des communes s'affichent en alphabet latin + Kanji et toutes les visites (Kuroshio, Niijima / Shikinejima, Nanto / Ainokura, Ōno, Katsuyama, Nagakute, Fukaya, Mobara…) se colorient immédiatement.
- **Fusion topologique TopoJSON des 20 grandes villes hors Tokyo** : lecture directe du TopoJSON officiel avec suppression par index d'arcs de toutes les frontières intérieures des arrondissements (Yokohama, Kawasaki, Osaka, Nagoya, Kyoto, Kobe, Sapporo, Fukuoka, etc.).
- **Anti-cache automatique (`?v=7` + purge IndexedDB)** : force le navigateur et le Service Worker à remplacer immédiatement l'ancienne carte v5 sans action manuelle.
- **Favicon navigateur sur ordinateur** : kanji rouge `旅` sur fond transparent.
