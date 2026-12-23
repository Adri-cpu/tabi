/**
 * Tabi v8 — Moteur Cartographique Double Carte (Japon complet & Tokyo 23-ku dédié)
 * - Zéro bouton +/- (zoom tactile / trackpad / molette fluide)
 * - Fond "Carte & Villes" OpenStreetMap + fallback Esri sans aucune clé API requise
 * - Contours des 47 préfectures toujours visibles par-dessus le découpage par villes
 * - Mise en évidence (highlight) d'une ou plusieurs municipalités au clic depuis le Journal
 */

const JAPAN_BOUNDS = [[19.5, 121.0], [47.5, 150.0]];
const TOKYO_23_BOUNDS = [[35.42, 139.42], [35.95, 140.08]];

const OSM_TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const ESRI_FALLBACK_URL = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}';

export class JapanMapController {
  constructor({ containerId, geoCatalog, onSelectPlace, onClearHighlight }) {
    this.geo = geoCatalog;
    this.onSelectPlace = onSelectPlace;
    this.onClearHighlight = onClearHighlight;

    this.prefGeoJSON = null;
    this.tokyo23GeoJSON = null;
    this.muniGeoJSON = null;

    this.prefLayer = null;
    this.prefOutlineLayer = null;
    this.tokyo23Layer = null;
    this.muniLayer = null;
    this.tileLayer = null;

    this.highlightHaloLayer = null;
    this.highlightStrokeLayer = null;
    this.highlightedMuniIds = new Set();
    this.pendingFlyToHighlight = false;

    this.mapScope = 'japan';   // 'japan' (Archipel complet) | 'tokyo23' (Carte dédiée aux 23 ku)
    this.layerMode = 'auto';   // 'auto' | 'prefectures' | 'municipalities' (applicable à mapScope === 'japan')
    this.showBasemap = false;
    this.activeLayerKey = null; // 'prefectures' | 'municipalities' | 'tokyo23'

    this.prefStatuses = new Map();
    this.muniStatuses = new Map();
    this.prefCounts = new Map();
    this.muniCounts = new Map();
    this.selection = null;

    this.canvasRenderer = L.canvas({ padding: 0.5 });

    this.map = L.map(containerId, {
      center: [36.5, 137.8],
      zoom: 5.4,
      minZoom: 4.5,
      maxZoom: 15,
      zoomSnap: 0.25,
      preferCanvas: true,
      renderer: this.canvasRenderer,
      maxBounds: JAPAN_BOUNDS,
      maxBoundsViscosity: 0.85,
      attributionControl: false,
      zoomControl: false
    });

    // Pane dédié aux contours des 47 préfectures par-dessus les municipalités (sans intercepter les clics)
    const prefPane = this.map.createPane('prefBoundariesPane');
    prefPane.style.zIndex = '450';
    prefPane.style.pointerEvents = 'none';
    this.prefOutlineRenderer = L.canvas({ pane: 'prefBoundariesPane', padding: 0.5 });

    // Pane supérieur dédié à la surbrillance d'une visite cliquée dans le Journal
    const hlPane = this.map.createPane('highlightPane');
    hlPane.style.zIndex = '480';
    hlPane.style.pointerEvents = 'none';
    this.highlightRenderer = L.canvas({ pane: 'highlightPane', padding: 0.5 });

    this.map.on('zoomend', () => {
      if (this.mapScope === 'japan') {
        this.syncVisibleLayer();
      }
    });

    this.map.on('click', () => {
      if (this.highlightedMuniIds.size > 0) {
        this.clearHighlight();
        this.onClearHighlight?.();
      }
      if (this.selection) {
        this.onSelectPlace?.(null);
      }
    });

    const darkMQ = window.matchMedia?.('(prefers-color-scheme: dark)');
    darkMQ?.addEventListener?.('change', () => {
      this.restyleAll();
      this.rebuildHighlightOverlay();
    });
  }

  setFastLayers({ prefecturesGeoJSON, tokyo23GeoJSON }) {
    if (prefecturesGeoJSON && !this.prefLayer) {
      this.prefGeoJSON = prefecturesGeoJSON;
      this.buildPrefLayer();
    }
    if (tokyo23GeoJSON && !this.tokyo23Layer) {
      this.tokyo23GeoJSON = tokyo23GeoJSON;
      this.buildTokyo23Layer();
    }
    this.activeLayerKey = null;
    this.syncVisibleLayer();
    if (this.highlightedMuniIds.size > 0) {
      this.rebuildHighlightOverlay();
    }
  }

  setGeoJSON({ prefecturesGeoJSON, tokyo23GeoJSON, municipalitiesGeoJSON }) {
    if (prefecturesGeoJSON) {
      this.prefGeoJSON = prefecturesGeoJSON;
      if (!this.prefLayer) this.buildPrefLayer();
    }
    if (tokyo23GeoJSON) {
      this.tokyo23GeoJSON = tokyo23GeoJSON;
      if (!this.tokyo23Layer) this.buildTokyo23Layer();
    }
    if (municipalitiesGeoJSON) {
      this.muniGeoJSON = municipalitiesGeoJSON;
      this.buildMuniLayer();
    }
    this.activeLayerKey = null;
    this.syncVisibleLayer();

    if (this.highlightedMuniIds.size > 0) {
      this.rebuildHighlightOverlay();
      if (this.pendingFlyToHighlight && this.muniGeoJSON) {
        this.pendingFlyToHighlight = false;
        this.flyToCurrentHighlight();
      }
    }
  }

  resetAllLayers() {
    this.clearVectorLayersFromMap();
    this.clearHighlightLayersFromMap();
    this.prefGeoJSON = null;
    this.tokyo23GeoJSON = null;
    this.muniGeoJSON = null;
    this.prefLayer = null;
    this.prefOutlineLayer = null;
    this.tokyo23Layer = null;
    this.muniLayer = null;
    this.activeLayerKey = null;
  }

  /**
   * Bascule silencieusement le scope ('japan' | 'tokyo23') sans animation globale,
   * utilisé juste avant un flyToBounds ciblé sur une visite du Journal.
   */
  setMapScopeQuiet(scope) {
    if (scope !== 'japan' && scope !== 'tokyo23') return;
    this.mapScope = scope;
    this.activeLayerKey = null;
    if (scope === 'tokyo23') {
      this.map.setMaxBounds(TOKYO_23_BOUNDS);
      this.map.setMinZoom(9.0);
    } else {
      this.map.setMaxBounds(JAPAN_BOUNDS);
      this.map.setMinZoom(4.5);
    }
    this.syncVisibleLayer();
  }

  /**
   * Bascule entre les 2 cartes séparées : 'japan' (Japon complet) et 'tokyo23' (Tokyo 23-ku uniquement)
   */
  setMapScope(scope) {
    if (scope !== 'japan' && scope !== 'tokyo23') return;
    this.clearHighlight();
    this.mapScope = scope;
    this.activeLayerKey = null;

    if (scope === 'tokyo23') {
      this.map.setMaxBounds(null);
      this.map.setMinZoom(9.0);
      this.syncVisibleLayer();

      if (this.tokyo23Layer && this.tokyo23Layer.getLayers().length > 0) {
        this.map.fitBounds(this.tokyo23Layer.getBounds(), { padding: [24, 24], animate: true, duration: 0.55 });
      } else {
        this.map.setView([35.685, 139.75], 10.75);
      }
      setTimeout(() => {
        if (this.mapScope === 'tokyo23') {
          this.map.setMaxBounds(TOKYO_23_BOUNDS);
        }
      }, 650);
    } else {
      this.map.setMaxBounds(JAPAN_BOUNDS);
      this.map.setMinZoom(4.5);
      this.syncVisibleLayer();
      this.map.flyTo([36.5, 137.8], 5.4, { duration: 0.6 });
    }
  }

  toggleBasemap() {
    this.showBasemap = !this.showBasemap;
    if (this.showBasemap) {
      let tileErrors = 0;
      this.tileLayer = L.tileLayer(OSM_TILE_URL, {
        maxZoom: 19,
        opacity: 0.90,
        className: 'tabi-basemap-tiles'
      });

      this.tileLayer.on('tileerror', () => {
        tileErrors++;
        if (tileErrors === 4 && this.tileLayer && this.showBasemap) {
          this.map.removeLayer(this.tileLayer);
          this.tileLayer = L.tileLayer(ESRI_FALLBACK_URL, {
            maxZoom: 18,
            opacity: 0.90,
            className: 'tabi-basemap-tiles'
          }).addTo(this.map);
          this.tileLayer.bringToBack();
        }
      });

      this.tileLayer.addTo(this.map);
      this.tileLayer.bringToBack();
    } else if (this.tileLayer) {
      this.map.removeLayer(this.tileLayer);
      this.tileLayer = null;
    }
    this.restyleAll();
    this.rebuildHighlightOverlay();
    return this.showBasemap;
  }

  setLayerMode(mode) {
    this.layerMode = mode;
    if (this.mapScope === 'japan') {
      this.activeLayerKey = null;
      this.syncVisibleLayer();
    }
  }

  focusSelection(selection) {
    this.clearHighlight();
    this.selection = selection;
    this.restyleAll();
    if (!selection) return;

    if (this.mapScope === 'tokyo23' && selection.type === 'municipality' && this.tokyo23Layer) {
      this.tokyo23Layer.eachLayer((layer) => {
        if (layer.feature?.properties?.muniId === selection.id && layer.getBounds) {
          this.map.flyToBounds(layer.getBounds(), { padding: [55, 55], maxZoom: 12.2, duration: 0.5 });
        }
      });
      return;
    }

    const targetGroup = selection.type === 'prefecture' ? this.prefLayer : (this.muniLayer || this.tokyo23Layer);
    if (!targetGroup) return;

    targetGroup.eachLayer((layer) => {
      const p = layer.feature?.properties || {};
      const id = selection.type === 'prefecture' ? p.code : p.muniId;
      if (id === selection.id && layer.getBounds) {
        this.map.flyToBounds(layer.getBounds(), {
          padding: [55, 55],
          maxZoom: selection.type === 'prefecture' ? 8.2 : 11.5,
          duration: 0.6
        });
      }
    });
  }

  /**
   * Met en évidence le ou les lieux d'une visite cliquée dans le Journal et zoome dessus.
   */
  highlightMunicipalities(muniIds, { fly = true } = {}) {
    const validIds = (muniIds || []).filter(Boolean);
    if (!validIds.length) return;

    this.highlightedMuniIds = new Set(validIds);
    this.pendingFlyToHighlight = Boolean(fly && this.mapScope === 'japan' && !this.muniGeoJSON);

    this.activeLayerKey = null;
    this.syncVisibleLayer();
    this.rebuildHighlightOverlay();

    if (fly) {
      this.flyToCurrentHighlight();
    }
  }

  clearHighlight() {
    if (this.highlightedMuniIds.size === 0 && !this.highlightHaloLayer && !this.highlightStrokeLayer) return;
    this.highlightedMuniIds.clear();
    this.pendingFlyToHighlight = false;
    this.clearHighlightLayersFromMap();
  }

  clearHighlightLayersFromMap() {
    if (this.highlightHaloLayer && this.map.hasLayer(this.highlightHaloLayer)) {
      this.map.removeLayer(this.highlightHaloLayer);
    }
    if (this.highlightStrokeLayer && this.map.hasLayer(this.highlightStrokeLayer)) {
      this.map.removeLayer(this.highlightStrokeLayer);
    }
    this.highlightHaloLayer = null;
    this.highlightStrokeLayer = null;
  }

  rebuildHighlightOverlay() {
    this.clearHighlightLayersFromMap();
    if (this.highlightedMuniIds.size === 0) return;

    let matchingFeatures = [];

    if (this.mapScope === 'tokyo23' && this.tokyo23GeoJSON?.features) {
      matchingFeatures = this.tokyo23GeoJSON.features.filter((f) =>
        this.highlightedMuniIds.has(f.properties?.muniId)
      );
    } else if (this.muniGeoJSON?.features && this.activeLayerKey === 'municipalities') {
      matchingFeatures = this.muniGeoJSON.features.filter((f) =>
        this.highlightedMuniIds.has(f.properties?.muniId)
      );
    } else if (this.prefGeoJSON?.features) {
      const prefSet = new Set(Array.from(this.highlightedMuniIds).map((id) => String(id).slice(0, 2)));
      matchingFeatures = this.prefGeoJSON.features.filter((f) =>
        prefSet.has(f.properties?.code)
      );
    }

    if (!matchingFeatures.length) return;

    const isDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const fc = { type: 'FeatureCollection', features: matchingFeatures };

    this.highlightHaloLayer = L.geoJSON(fc, {
      pane: 'highlightPane',
      renderer: this.highlightRenderer,
      interactive: false,
      style: () => ({
        fill: false,
        color: isDark ? '#0B0F17' : '#FFFFFF',
        weight: 6.2,
        opacity: 0.96,
        lineJoin: 'round',
        lineCap: 'round'
      })
    }).addTo(this.map);

    this.highlightStrokeLayer = L.geoJSON(fc, {
      pane: 'highlightPane',
      renderer: this.highlightRenderer,
      interactive: false,
      style: () => ({
        fill: true,
        fillColor: '#FACC15',
        fillOpacity: isDark ? 0.22 : 0.16,
        color: isDark ? '#FACC15' : '#111827',
        weight: 2.8,
        opacity: 1,
        lineJoin: 'round',
        lineCap: 'round'
      })
    }).addTo(this.map);
  }

  flyToCurrentHighlight() {
    requestAnimationFrame(() => {
      this.map.invalidateSize({ animate: false });
      const targetLayer = this.highlightStrokeLayer;
      if (!targetLayer || targetLayer.getLayers().length === 0) return;
      const bounds = targetLayer.getBounds();
      if (!bounds || !bounds.isValid()) return;
      this.map.flyToBounds(bounds, {
        padding: [68, 68],
        maxZoom: this.mapScope === 'tokyo23' ? 12.4 : 11.2,
        duration: 0.65
      });
    });
  }

  updateStatuses({ prefStatuses, muniStatuses, prefCounts, muniCounts, selection }) {
    this.prefStatuses = prefStatuses;
    this.muniStatuses = muniStatuses;
    this.prefCounts = prefCounts;
    this.muniCounts = muniCounts;
    this.selection = selection;
    this.restyleAll();
  }

  desiredLayerKey() {
    if (this.mapScope === 'tokyo23') {
      return 'tokyo23';
    }
    if (this.layerMode === 'prefectures') return 'prefectures';
    if (this.highlightedMuniIds.size > 0 && this.muniLayer) return 'municipalities';
    if (this.layerMode === 'municipalities' && this.muniLayer) return 'municipalities';
    if (this.muniLayer && this.map.getZoom() >= 7.75) return 'municipalities';
    return 'prefectures';
  }

  clearVectorLayersFromMap() {
    for (const l of [this.prefLayer, this.prefOutlineLayer, this.muniLayer, this.tokyo23Layer]) {
      if (l && this.map.hasLayer(l)) {
        this.map.removeLayer(l);
      }
    }
  }

  syncVisibleLayer() {
    const target = this.desiredLayerKey();
    if (this.activeLayerKey === target) return;

    this.clearVectorLayersFromMap();
    this.activeLayerKey = target;

    if (target === 'tokyo23' && this.tokyo23Layer) {
      this.tokyo23Layer.addTo(this.map);
    } else if (target === 'municipalities' && this.muniLayer) {
      this.muniLayer.addTo(this.map);
      // Superposer systématiquement les frontières des 47 préfectures en mode découpage villes
      if (this.prefOutlineLayer) {
        this.prefOutlineLayer.addTo(this.map);
      }
    } else if (this.prefLayer) {
      this.prefLayer.addTo(this.map);
    }

    this.restyleAll();
    if (this.highlightedMuniIds.size > 0) {
      this.rebuildHighlightOverlay();
    }
  }

  refreshThemeColors() {
    const isDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    this.isDarkTheme = isDark;
    this.defaultLandFill = isDark ? '#232936' : '#FDFBF7';
    this.defaultStroke = isDark ? '#454F63' : '#BAC2CE';
    this.prefBoundaryStroke = isDark
      ? '#CBD5E1'
      : (this.showBasemap ? '#1E293B' : '#334155');
  }

  buildPrefLayer() {
    this.refreshThemeColors();
    this.prefLayer = L.geoJSON(this.prefGeoJSON, {
      renderer: this.canvasRenderer,
      style: (feat) => this.styleForPrefecture(feat),
      onEachFeature: (feat, layer) => {
        layer.on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          if (this.highlightedMuniIds.size > 0) {
            this.clearHighlight();
            this.onClearHighlight?.();
          }
          this.onSelectPlace?.({ type: 'prefecture', id: feat.properties.code });
        });
        layer.bindTooltip(() => this.tooltipForPrefecture(feat.properties.code), {
          sticky: true,
          className: 'tabi-tooltip'
        });
      }
    });

    // Calque non-interactif affichant uniquement les contours des 47 préfectures par-dessus les villes
    this.prefOutlineLayer = L.geoJSON(this.prefGeoJSON, {
      pane: 'prefBoundariesPane',
      renderer: this.prefOutlineRenderer,
      interactive: false,
      style: () => this.styleForPrefectureOutline()
    });
  }

  buildTokyo23Layer() {
    this.refreshThemeColors();
    this.tokyo23Layer = L.geoJSON(this.tokyo23GeoJSON, {
      renderer: this.canvasRenderer,
      style: (feat) => this.styleForTokyoWard(feat),
      onEachFeature: (feat, layer) => {
        layer.on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          if (this.highlightedMuniIds.size > 0) {
            this.clearHighlight();
            this.onClearHighlight?.();
          }
          this.onSelectPlace?.({ type: 'municipality', id: feat.properties.muniId });
        });
        layer.bindTooltip(() => this.tooltipForMunicipality(feat.properties), {
          sticky: true,
          className: 'tabi-tooltip'
        });
      }
    });
  }

  buildMuniLayer() {
    this.refreshThemeColors();
    this.muniLayer = L.geoJSON(this.muniGeoJSON, {
      renderer: this.canvasRenderer,
      style: (feat) => this.styleForMunicipality(feat),
      onEachFeature: (feat, layer) => {
        layer.on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          if (this.highlightedMuniIds.size > 0) {
            this.clearHighlight();
            this.onClearHighlight?.();
          }
          this.onSelectPlace?.({ type: 'municipality', id: feat.properties.muniId });
        });
        layer.bindTooltip(() => this.tooltipForMunicipality(feat.properties), {
          sticky: true,
          className: 'tabi-tooltip'
        });
      }
    });
  }

  styleForPrefectureOutline() {
    this.refreshThemeColors();
    return {
      fill: false,
      color: this.prefBoundaryStroke,
      weight: this.isDarkTheme ? 1.85 : 1.9,
      opacity: this.isDarkTheme ? 0.86 : 0.92,
      lineJoin: 'round'
    };
  }

  styleForPrefecture(feat) {
    const code = feat.properties?.code;
    const status = this.prefStatuses.get(code);
    const isSelected = this.selection?.type === 'prefecture' && this.selection?.id === code;
    return this.computePolygonStyle(status, isSelected, 1.1);
  }

  styleForTokyoWard(feat) {
    const muniId = feat.properties?.muniId;
    const status = this.muniStatuses.get(muniId);
    const isSelected = this.selection?.type === 'municipality' && this.selection?.id === muniId;
    return this.computePolygonStyle(status, isSelected, 1.25);
  }

  styleForMunicipality(feat) {
    const muniId = feat.properties?.muniId;
    const status = this.muniStatuses.get(muniId);
    const isSelected = this.selection?.type === 'municipality' && this.selection?.id === muniId;
    return this.computePolygonStyle(status, isSelected, 0.65);
  }

  computePolygonStyle(status, isSelected, baseWeight) {
    this.refreshThemeColors();
    const overTiles = this.showBasemap;
    if (status === 'visited') {
      return {
        fillColor: '#D93829',
        fillOpacity: isSelected ? 0.86 : (overTiles ? 0.56 : 0.78),
        color: isSelected ? '#111827' : '#8F1D14',
        weight: isSelected ? 2.5 : baseWeight
      };
    }
    if (status === 'transit') {
      return {
        fillColor: '#F29F58',
        fillOpacity: isSelected ? 0.78 : (overTiles ? 0.48 : 0.66),
        color: isSelected ? '#111827' : '#B8621B',
        weight: isSelected ? 2.3 : baseWeight
      };
    }
    return {
      fillColor: this.defaultLandFill,
      fillOpacity: overTiles ? (isSelected ? 0.35 : 0.12) : 0.96,
      color: isSelected ? '#D93829' : this.defaultStroke,
      weight: isSelected ? 2.3 : baseWeight
    };
  }

  restyleAll() {
    if (this.prefLayer) this.prefLayer.setStyle((f) => this.styleForPrefecture(f));
    if (this.prefOutlineLayer) this.prefOutlineLayer.setStyle(() => this.styleForPrefectureOutline());
    if (this.tokyo23Layer) this.tokyo23Layer.setStyle((f) => this.styleForTokyoWard(f));
    if (this.muniLayer) this.muniLayer.setStyle((f) => this.styleForMunicipality(f));
  }

  tooltipForPrefecture(code) {
    const label = this.geo.prefectureDisplay(code);
    const count = this.prefCounts.get(code) || 0;
    const status = this.prefStatuses.get(code);
    const stateTxt = status === 'visited' ? ' · Visité' : (status === 'transit' ? ' · Traversé' : '');
    return `<strong>${label}</strong>${stateTxt}${count ? `<br/>${count} visite${count > 1 ? 's' : ''}` : ''}`;
  }

  tooltipForMunicipality(props) {
    const muniId = props.muniId;
    const title = this.geo.municipalityFullDisplay(muniId);
    const pref = this.geo.prefByCode.get(props.prefCode);
    const count = this.muniCounts.get(muniId) || 0;
    const status = this.muniStatuses.get(muniId);
    const stateTxt = status === 'visited' ? ' · Visité' : (status === 'transit' ? ' · Traversé' : '');
    return `<strong>${title}</strong><br/><span style="opacity:0.75">${pref ? pref.romaji : ''}${stateTxt}${count ? ` · ${count} visite${count > 1 ? 's' : ''}` : ''}</span>`;
  }

  invalidateSize() {
    setTimeout(() => this.map.invalidateSize(), 60);
  }
}
