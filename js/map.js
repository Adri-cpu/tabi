/**
 * Tabi — Moteur Cartographique Leaflet (Canvas 60 FPS dédié exclusivement au Japon)
 */

export class JapanMapController {
  constructor({ containerId, geoCatalog, onSelectPlace }) {
    this.geo = geoCatalog;
    this.onSelectPlace = onSelectPlace;

    this.prefGeoJSON = null;
    this.muniGeoJSON = null;
    this.prefLayer = null;
    this.muniLayer = null;
    this.tileLayer = null;

    this.layerMode = 'auto'; // 'auto' | 'prefectures' | 'municipalities'
    this.showBasemap = false;
    this.activeLayerType = null; // 'prefectures' | 'municipalities'

    this.prefStatuses = new Map();
    this.muniStatuses = new Map();
    this.prefCounts = new Map();
    this.muniCounts = new Map();
    this.selection = null; // { type: 'prefecture' | 'municipality', id: string }

    this.canvasRenderer = L.canvas({ padding: 0.5 });

    this.map = L.map(containerId, {
      center: [36.5, 137.8],
      zoom: 5.4,
      minZoom: 4.5,
      maxZoom: 14,
      zoomSnap: 0.25,
      preferCanvas: true,
      renderer: this.canvasRenderer,
      maxBounds: [[19.5, 121.0], [47.5, 150.0]],
      maxBoundsViscosity: 0.85,
      attributionControl: false,
      zoomControl: false
    });

    L.control.zoom({ position: 'topright' }).addTo(this.map);

    this.map.on('zoomend', () => {
      this.syncVisibleLayer();
    });
  }

  setGeoJSON({ prefecturesGeoJSON, municipalitiesGeoJSON }) {
    this.prefGeoJSON = prefecturesGeoJSON;
    this.muniGeoJSON = municipalitiesGeoJSON;
    this.buildVectorLayers();
    this.syncVisibleLayer();
  }

  toggleBasemap() {
    this.showBasemap = !this.showBasemap;
    if (this.showBasemap) {
      const isDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      const url = isDark
        ? 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png'
        : 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png';
      this.tileLayer = L.tileLayer(url, { maxZoom: 18, opacity: 0.88 }).addTo(this.map);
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
    this.syncVisibleLayer();
  }

  zoomToJapan() {
    this.map.flyTo([36.5, 137.8], 5.4, { duration: 0.65 });
  }

  zoomToTokyoWards() {
    this.map.flyTo([35.685, 139.75], 10.75, { duration: 0.75 });
  }

  focusSelection(selection) {
    this.selection = selection;
    this.restyleAll();
    if (!selection) return;

    const targetGroup = selection.type === 'prefecture' ? this.prefLayer : this.muniLayer;
    if (!targetGroup) return;

    targetGroup.eachLayer((layer) => {
      const p = layer.feature?.properties || {};
      const id = selection.type === 'prefecture' ? p.code : p.muniId;
      if (id === selection.id && layer.getBounds) {
        this.map.flyToBounds(layer.getBounds(), { padding: [55, 55], maxZoom: selection.type === 'prefecture' ? 8.5 : 11.5, duration: 0.6 });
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

  shouldShowMunicipalities() {
    if (!this.muniLayer) return false;
    if (this.layerMode === 'prefectures') return false;
    if (this.layerMode === 'municipalities') return true;
    return this.map.getZoom() >= 7.75;
  }

  syncVisibleLayer() {
    const wantMunis = this.shouldShowMunicipalities();
    const target = wantMunis ? 'municipalities' : 'prefectures';
    if (this.activeLayerType === target) return;
    this.activeLayerType = target;

    if (wantMunis) {
      if (this.prefLayer && this.map.hasLayer(this.prefLayer)) this.map.removeLayer(this.prefLayer);
      if (this.muniLayer && !this.map.hasLayer(this.muniLayer)) this.muniLayer.addTo(this.map);
    } else {
      if (this.muniLayer && this.map.hasLayer(this.muniLayer)) this.map.removeLayer(this.muniLayer);
      if (this.prefLayer && !this.map.hasLayer(this.prefLayer)) this.prefLayer.addTo(this.map);
    }
    this.restyleAll();
  }

  buildVectorLayers() {
    const isDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    this.defaultLandFill = isDark ? '#232936' : '#FDFBF7';
    this.defaultStroke = isDark ? '#434C5E' : '#B8C0CC';

    if (this.prefGeoJSON) {
      this.prefLayer = L.geoJSON(this.prefGeoJSON, {
        renderer: this.canvasRenderer,
        style: (feat) => this.styleForPrefecture(feat),
        onEachFeature: (feat, layer) => {
          layer.on('click', (e) => {
            L.DomEvent.stopPropagation(e);
            const code = feat.properties.code;
            this.onSelectPlace?.({ type: 'prefecture', id: code });
          });
          layer.bindTooltip(() => this.tooltipForPrefecture(feat.properties.code), {
            sticky: true,
            className: 'tabi-tooltip'
          });
        }
      });
    }

    if (this.muniGeoJSON) {
      this.muniLayer = L.geoJSON(this.muniGeoJSON, {
        renderer: this.canvasRenderer,
        style: (feat) => this.styleForMunicipality(feat),
        onEachFeature: (feat, layer) => {
          layer.on('click', (e) => {
            L.DomEvent.stopPropagation(e);
            const muniId = feat.properties.muniId;
            this.onSelectPlace?.({ type: 'municipality', id: muniId });
          });
          layer.bindTooltip(() => this.tooltipForMunicipality(feat.properties), {
            sticky: true,
            className: 'tabi-tooltip'
          });
        }
      });
    }
  }

  styleForPrefecture(feat) {
    const code = feat.properties?.code;
    const status = this.prefStatuses.get(code);
    const isSelected = this.selection?.type === 'prefecture' && this.selection?.id === code;
    return this.computePolygonStyle(status, isSelected, true);
  }

  styleForMunicipality(feat) {
    const muniId = feat.properties?.muniId;
    const status = this.muniStatuses.get(muniId);
    const isSelected = this.selection?.type === 'municipality' && this.selection?.id === muniId;
    return this.computePolygonStyle(status, isSelected, false);
  }

  computePolygonStyle(status, isSelected, isPrefecture) {
    const overTiles = this.showBasemap;
    if (status === 'visited') {
      return {
        fillColor: '#D93829',
        fillOpacity: isSelected ? 0.85 : (overTiles ? 0.58 : 0.76),
        color: isSelected ? '#111827' : '#8F1D14',
        weight: isSelected ? 2.4 : (isPrefecture ? 1.1 : 0.75)
      };
    }
    if (status === 'transit') {
      return {
        fillColor: '#F29F58',
        fillOpacity: isSelected ? 0.78 : (overTiles ? 0.50 : 0.65),
        color: isSelected ? '#111827' : '#B8621B',
        weight: isSelected ? 2.2 : (isPrefecture ? 1.0 : 0.7)
      };
    }
    return {
      fillColor: this.defaultLandFill,
      fillOpacity: overTiles ? (isSelected ? 0.35 : 0.08) : 0.94,
      color: isSelected ? '#D93829' : this.defaultStroke,
      weight: isSelected ? 2.2 : (isPrefecture ? 0.9 : 0.55)
    };
  }

  restyleAll() {
    if (this.prefLayer) this.prefLayer.setStyle((f) => this.styleForPrefecture(f));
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
