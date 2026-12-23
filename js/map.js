/**
 * Tabi v9 — Moteur Cartographique Double Carte (Japon complet & Tokyo 23-ku dédié)
 * - Zéro bouton +/- (zoom tactile / trackpad / molette fluide)
 * - Fond "Carte & Villes" OpenStreetMap + fallback Esri sans aucune clé API requise
 * - Contours des 47 préfectures ultra-fins et discrets (adaptés au niveau de zoom) en mode Villes
 * - Surbrillance fidèle à la couleur du Journal (rouge Visité / orange Traversé) sans bordure noire épaisse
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
    this.highlightedPrefCodes = new Set();
    this.highlightedExperienceLevel = 'visited'; // 'visited' | 'transit'
    this.pendingFlyToHighlight = false;

    this.mapScope = 'japan';   // 'japan' (Archipel complet) | 'tokyo23' (Carte dédiée aux 23 ku)
    this.layerMode = 'auto';   // 'auto' | 'prefectures' | 'municipalities'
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

    // Pane dédié aux contours discrets des 47 préfectures par-dessus les municipalités
    const prefPane = this.map.createPane('prefBoundariesPane');
    prefPane.style.zIndex = '450';
    prefPane.style.pointerEvents = 'none';
    this.prefOutlineRenderer = L.canvas({ pane: 'prefBoundariesPane', padding: 0.5 });

    // Pane supérieur dédié à la fine surbrillance d'une visite cliquée dans le Journal
    const hlPane = this.map.createPane('highlightPane');
    hlPane.style.zIndex = '480';
    hlPane.style.pointerEvents = 'none';
    this.highlightRenderer = L.canvas({ pane: 'highlightPane', padding: 0.5 });

    this.map.on('zoomend', () => {
      if (this.mapScope === 'japan') {
        const beforeKey = this.activeLayerKey;
        this.syncVisibleLayer();
        if (this.activeLayerKey === beforeKey) {
          this.restyleAll();
          this.updateHighlightStyles();
        }
      } else {
        this.restyleAll();
        this.updateHighlightStyles();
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

  // MARK: - Épaisseurs adaptatives selon le niveau de zoom (jamais épaisses au dézoom)

  currentZoom() {
    return this.map ? this.map.getZoom() : 6.0;
  }

  municipalityStrokeWeight() {
    const z = this.currentZoom();
    if (z < 6.5) return 0.35;
    if (z < 8.0) return 0.45;
    if (z < 10.0) return 0.55;
    return 0.65;
  }

  prefectureOutlineMetrics() {
    const z = this.currentZoom();
    if (z < 6.0) return { weight: 0.42, opacity: 0.18 };
    if (z < 7.5) return { weight: 0.55, opacity: 0.23 };
    if (z < 9.5) return { weight: 0.68, opacity: 0.28 };
    return { weight: 0.82, opacity: 0.34 };
  }

  highlightMetrics() {
    const z = this.currentZoom();
    if (z < 6.0) return { halo: 1.25, stroke: 0.72 };
    if (z < 7.8) return { halo: 1.55, stroke: 0.90 };
    if (z < 9.8) return { halo: 1.90, stroke: 1.10 };
    return { halo: 2.25, stroke: 1.28 };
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
   * Met en évidence le ou les lieux d'une visite cliquée dans le Journal
   * en conservant strictement sa couleur du Journal ('visited' = rouge, 'transit' = orange).
   */
  highlightMunicipalities(muniIds, { experienceLevel = 'visited', fly = true } = {}) {
    const validIds = (muniIds || []).filter(Boolean);
    if (!validIds.length) return;

    this.highlightedMuniIds = new Set(validIds);
    this.highlightedPrefCodes = new Set(validIds.map((id) => String(id).slice(0, 2)));
    this.highlightedExperienceLevel = experienceLevel === 'transit' ? 'transit' : 'visited';
    this.pendingFlyToHighlight = Boolean(fly && this.mapScope === 'japan' && !this.muniGeoJSON);

    this.activeLayerKey = null;
    this.syncVisibleLayer();
    this.restyleAll();
    this.rebuildHighlightOverlay();

    if (fly) {
      this.flyToCurrentHighlight();
    }
  }

  clearHighlight() {
    const hadHighlight = this.highlightedMuniIds.size > 0 || this.highlightHaloLayer || this.highlightStrokeLayer;
    if (!hadHighlight) return;
    this.highlightedMuniIds.clear();
    this.highlightedPrefCodes.clear();
    this.pendingFlyToHighlight = false;
    this.clearHighlightLayersFromMap();
    this.restyleAll();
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

  highlightHaloStyle() {
    const isDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const { halo } = this.highlightMetrics();
    return {
      fill: false,
      color: isDark ? '#0B0F17' : '#FFFFFF',
      weight: halo,
      opacity: 0.85,
      lineJoin: 'round',
      lineCap: 'round'
    };
  }

  highlightStrokeStyle() {
    const isDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const { stroke } = this.highlightMetrics();
    const isTransit = this.highlightedExperienceLevel === 'transit';
    let strokeColor;
    if (isTransit) {
      strokeColor = isDark ? '#FDE68A' : '#9A4E12';
    } else {
      strokeColor = isDark ? '#FECACA' : '#7F1D1D';
    }
    return {
      fill: false, // Aucun voile coloré : le polygone garde exactement son rouge Visité ou son orange Traversé !
      color: strokeColor,
      weight: stroke,
      opacity: 0.95,
      lineJoin: 'round',
      lineCap: 'round'
    };
  }

  updateHighlightStyles() {
    if (this.highlightHaloLayer) {
      this.highlightHaloLayer.setStyle(() => this.highlightHaloStyle());
    }
    if (this.highlightStrokeLayer) {
      this.highlightStrokeLayer.setStyle(() => this.highlightStrokeStyle());
    }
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
      matchingFeatures = this.prefGeoJSON.features.filter((f) =>
        this.highlightedPrefCodes.has(f.properties?.code)
      );
    }

    if (!matchingFeatures.length) return;

    const fc = { type: 'FeatureCollection', features: matchingFeatures };

    this.highlightHaloLayer = L.geoJSON(fc, {
      pane: 'highlightPane',
      renderer: this.highlightRenderer,
      interactive: false,
      style: () => this.highlightHaloStyle()
    }).addTo(this.map);

    this.highlightStrokeLayer = L.geoJSON(fc, {
      pane: 'highlightPane',
      renderer: this.highlightRenderer,
      interactive: false,
      style: () => this.highlightStrokeStyle()
    }).addTo(this.map);
  }

  flyToCurrentHighlight() {
    requestAnimationFrame(() => {
      this.map.invalidateSize({ animate: false });
      const targetLayer = this.highlightStrokeLayer;
      if (!targetLayer || targetLayer.getLayers().length === 0) return;
      const bounds = targetLayer.getBounds();
      if (!bounds || !bounds.isValid()) return;

      const isMobile = window.innerWidth <= 960;
      const topBarEl = document.querySelector('.floating-top-bar');
      const cardEl = document.getElementById('map-focused-visit');
      const topH = (topBarEl?.offsetHeight || 96) + 24;
      const cardH = (cardEl && !cardEl.classList.contains('hidden')) ? cardEl.offsetHeight : 0;

      const padX = isMobile ? 38 : 68;
      const padTop = topH;
      const padBottom = isMobile ? (cardH + 102) : Math.max(72, cardH > 0 ? 90 : 72);

      this.map.flyToBounds(bounds, {
        paddingTopLeft: [padX, padTop],
        paddingBottomRight: [padX, padBottom],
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
    this.defaultStroke = isDark ? '#40495C' : '#C2C9D4';
    this.prefBoundaryStroke = isDark ? '#8895AA' : '#748094';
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

    // Calque ultra-fin et discret affichant à peine la silhouette des 47 préfectures en mode Villes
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
    const { weight, opacity } = this.prefectureOutlineMetrics();
    return {
      fill: false,
      color: this.prefBoundaryStroke,
      weight,
      opacity,
      lineJoin: 'round'
    };
  }

  styleForPrefecture(feat) {
    const code = feat.properties?.code;
    const isHighlightedFallback = this.highlightedPrefCodes.has(code) && !this.muniLayer;
    const status = isHighlightedFallback ? this.highlightedExperienceLevel : this.prefStatuses.get(code);
    const isSelected = this.selection?.type === 'prefecture' && this.selection?.id === code;
    const baseW = this.currentZoom() < 6.2 ? 0.8 : 1.0;
    return this.computePolygonStyle(status, isSelected, baseW);
  }

  styleForTokyoWard(feat) {
    const muniId = feat.properties?.muniId;
    const isHighlighted = this.highlightedMuniIds.has(muniId);
    const status = isHighlighted ? this.highlightedExperienceLevel : this.muniStatuses.get(muniId);
    const isSelected = this.selection?.type === 'municipality' && this.selection?.id === muniId;
    return this.computePolygonStyle(status, isSelected, 1.05, isHighlighted);
  }

  styleForMunicipality(feat) {
    const muniId = feat.properties?.muniId;
    const isHighlighted = this.highlightedMuniIds.has(muniId);
    const status = isHighlighted ? this.highlightedExperienceLevel : this.muniStatuses.get(muniId);
    const isSelected = this.selection?.type === 'municipality' && this.selection?.id === muniId;
    return this.computePolygonStyle(status, isSelected, this.municipalityStrokeWeight(), isHighlighted);
  }

  computePolygonStyle(status, isSelected, baseWeight, isHighlighted = false) {
    this.refreshThemeColors();
    const overTiles = this.showBasemap;
    const selWeight = Math.max(baseWeight + 0.4, this.highlightMetrics().stroke);

    if (status === 'visited') {
      return {
        fillColor: '#D93829',
        fillOpacity: (isSelected || isHighlighted) ? (overTiles ? 0.66 : 0.86) : (overTiles ? 0.56 : 0.78),
        color: isSelected ? (this.isDarkTheme ? '#FECACA' : '#7F1D1D') : '#8F1D14',
        weight: isSelected ? selWeight : baseWeight
      };
    }
    if (status === 'transit') {
      return {
        fillColor: '#F29F58',
        fillOpacity: (isSelected || isHighlighted) ? (overTiles ? 0.58 : 0.76) : (overTiles ? 0.48 : 0.66),
        color: isSelected ? (this.isDarkTheme ? '#FDE68A' : '#9A4E12') : '#B8621B',
        weight: isSelected ? selWeight : baseWeight
      };
    }
    return {
      fillColor: this.defaultLandFill,
      fillOpacity: overTiles ? (isSelected ? 0.28 : 0.12) : 0.96,
      color: isSelected ? '#D93829' : this.defaultStroke,
      weight: isSelected ? selWeight : baseWeight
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
