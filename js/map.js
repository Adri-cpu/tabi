/**
 * Tabi v2 — Moteur Cartographique Double Carte (Japon complet & Tokyo 23-ku dédié)
 * - Zéro bouton +/- (zoom tactile / trackpad / molette fluide)
 * - Fond "Carte & Villes" OpenStreetMap + fallback Esri sans aucune clé API requise
 */

const JAPAN_BOUNDS = [[19.5, 121.0], [47.5, 150.0]];
const TOKYO_23_BOUNDS = [[35.42, 139.42], [35.95, 140.08]];

const OSM_TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const ESRI_FALLBACK_URL = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}';

export class JapanMapController {
  constructor({ containerId, geoCatalog, onSelectPlace }) {
    this.geo = geoCatalog;
    this.onSelectPlace = onSelectPlace;

    this.prefGeoJSON = null;
    this.tokyo23GeoJSON = null;
    this.muniGeoJSON = null;

    this.prefLayer = null;
    this.tokyo23Layer = null;
    this.muniLayer = null;
    this.tileLayer = null;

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

    this.map.on('zoomend', () => {
      if (this.mapScope === 'japan') {
        this.syncVisibleLayer();
      }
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
  }

  resetAllLayers() {
    this.clearVectorLayersFromMap();
    this.prefGeoJSON = null;
    this.tokyo23GeoJSON = null;
    this.muniGeoJSON = null;
    this.prefLayer = null;
    this.tokyo23Layer = null;
    this.muniLayer = null;
    this.activeLayerKey = null;
  }

  /**
   * Bascule entre les 2 cartes séparées : 'japan' (Japon complet) et 'tokyo23' (Tokyo 23-ku uniquement)
   */
  setMapScope(scope) {
    if (scope !== 'japan' && scope !== 'tokyo23') return;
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

      // Fallback automatique sans clé API si jamais OpenStreetMap est filtré par un réseau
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
    this.selection = selection;
    this.restyleAll();
    if (!selection) return;

    // Si on sélectionne un des 23-ku alors qu'on est sur la carte Tokyo 23-ku
    if (this.mapScope === 'tokyo23' && selection.type === 'municipality' && this.tokyo23Layer) {
      this.tokyo23Layer.eachLayer((layer) => {
        if (layer.feature?.properties?.muniId === selection.id && layer.getBounds) {
          this.map.flyToBounds(layer.getBounds(), { padding: [55, 55], maxZoom: 12.2, duration: 0.5 });
        }
      });
      return;
    }

    // Si on clique sur une préfecture dans la liste des 47 préfectures alors qu'on était sur Tokyo 23-ku, revenir sur Japon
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
    if (this.layerMode === 'municipalities' && this.muniLayer) return 'municipalities';
    if (this.muniLayer && this.map.getZoom() >= 7.75) return 'municipalities';
    return 'prefectures';
  }

  clearVectorLayersFromMap() {
    for (const l of [this.prefLayer, this.muniLayer, this.tokyo23Layer]) {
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
    } else if (this.prefLayer) {
      this.prefLayer.addTo(this.map);
    }

    this.restyleAll();
  }

  refreshThemeColors() {
    const isDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    this.defaultLandFill = isDark ? '#232936' : '#FDFBF7';
    this.defaultStroke = isDark ? '#4A5468' : '#AFB8C6';
  }

  buildPrefLayer() {
    this.refreshThemeColors();
    this.prefLayer = L.geoJSON(this.prefGeoJSON, {
      renderer: this.canvasRenderer,
      style: (feat) => this.styleForPrefecture(feat),
      onEachFeature: (feat, layer) => {
        layer.on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          this.onSelectPlace?.({ type: 'prefecture', id: feat.properties.code });
        });
        layer.bindTooltip(() => this.tooltipForPrefecture(feat.properties.code), {
          sticky: true,
          className: 'tabi-tooltip'
        });
      }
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
          this.onSelectPlace?.({ type: 'municipality', id: feat.properties.muniId });
        });
        layer.bindTooltip(() => this.tooltipForMunicipality(feat.properties), {
          sticky: true,
          className: 'tabi-tooltip'
        });
      }
    });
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
    return this.computePolygonStyle(status, isSelected, 0.75);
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
