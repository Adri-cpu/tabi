/**
 * Tabi v2 — Service Géographique du Japon & Carte dédiée Tokyo 23-ku
 * - Niveau 1 (Carte Japon) : Les 47 Préfectures
 * - Niveau 2 (Carte Japon zoomée) : Toutes les municipalités + 23 arrondissements de Tokyo
 *   (les arrondissements -ku des 20 autres grandes villes désignées sont fusionnés en 1 seule ville)
 * - Carte dédiée Tokyo 23-ku : Uniquement les 23 arrondissements spéciaux en haute précision (s0001)
 */

const IDB_NAME = 'tabi_geodata_idb_v2';
const IDB_STORE = 'geojson_layers';

// Sources CDN rapides (jsDelivr Brotli) + GitHub Raw + Découverte dynamique jsDelivr API
const PREF_URLS = [
  './data/japan_prefectures.geojson',
  'https://cdn.jsdelivr.net/gh/dataofjapan/land@master/japan.geojson',
  'https://raw.githubusercontent.com/dataofjapan/land/master/japan.geojson'
];

const TOKYO_URLS = [
  './data/tokyo_23ku.geojson',
  'https://cdn.jsdelivr.net/gh/smartnews-smri/japan-topography@main/data/municipality/geojson/s0001/N03-21_13_210101.json',
  'https://raw.githubusercontent.com/smartnews-smri/japan-topography/main/data/municipality/geojson/s0001/N03-21_13_210101.json',
  'https://cdn.jsdelivr.net/gh/dataofjapan/land@master/tokyo.geojson'
];

const MUNI_URLS = [
  './data/japan_municipalities.geojson',
  'https://cdn.jsdelivr.net/gh/smartnews-smri/japan-topography@main/data/municipality/geojson/s0010/N03-21_210101.json',
  'https://raw.githubusercontent.com/smartnews-smri/japan-topography/main/data/municipality/geojson/s0010/N03-21_210101.json'
];

const JSDELIVR_FLAT_SMRI = 'https://data.jsdelivr.com/v1/package/gh/smartnews-smri/japan-topography@main/flat';

export const PREF_KANJI_TO_CODE = {
  '北海道': '01', '青森県': '02', '岩手県': '03', '宮城県': '04', '秋田県': '05', '山形県': '06',
  '福島県': '07', '茨城県': '08', '栃木県': '09', '群馬県': '10', '埼玉県': '11', '千葉県': '12',
  '東京都': '13', '神奈川県': '14', '新潟県': '15', '富山県': '16', '石川県': '17', '福井県': '18',
  '山梨県': '19', '長野県': '20', '岐阜県': '21', '静岡県': '22', '愛知県': '23', '三重県': '24',
  '滋賀県': '25', '京都府': '26', '大阪府': '27', '兵庫県': '28', '奈良県': '29', '和歌山県': '30',
  '鳥取県': '31', '島根県': '32', '岡山県': '33', '広島県': '34', '山口県': '35', '徳島県': '36',
  '香川県': '37', '愛媛県': '38', '高知県': '39', '福岡県': '40', '佐賀県': '41', '長崎県': '42',
  '熊本県': '43', '大分県': '44', '宮崎県': '45', '鹿児島県': '46', '沖縄県': '47'
};

// Table officielle JIS X 0402 des 23 Arrondissements Spéciaux de Tokyo (13101 à 13123)
export const TOKYO_23_WARDS = [
  { jis: '13101', id: '13-chiyoda-ku', romaji: 'Chiyoda-ku', kanji: '千代田区', en: 'chiyoda' },
  { jis: '13102', id: '13-chuo-ku', romaji: 'Chūō-ku', kanji: '中央区', en: 'chuo' },
  { jis: '13103', id: '13-minato-ku', romaji: 'Minato-ku', kanji: '港区', en: 'minato' },
  { jis: '13104', id: '13-shinjuku-ku', romaji: 'Shinjuku-ku', kanji: '新宿区', en: 'shinjuku' },
  { jis: '13105', id: '13-bunkyo-ku', romaji: 'Bunkyō-ku', kanji: '文京区', en: 'bunkyo' },
  { jis: '13106', id: '13-taito-ku', romaji: 'Taitō-ku', kanji: '台東区', en: 'taito' },
  { jis: '13107', id: '13-sumida-ku', romaji: 'Sumida-ku', kanji: '墨田区', en: 'sumida' },
  { jis: '13108', id: '13-koto-ku', romaji: 'Kōtō-ku', kanji: '江東区', en: 'koto' },
  { jis: '13109', id: '13-shinagawa-ku', romaji: 'Shinagawa-ku', kanji: '品川区', en: 'shinagawa' },
  { jis: '13110', id: '13-meguro-ku', romaji: 'Meguro-ku', kanji: '目黒区', en: 'meguro' },
  { jis: '13111', id: '13-ota-ku', romaji: 'Ōta-ku', kanji: '大田区', en: 'ota' },
  { jis: '13112', id: '13-setagaya-ku', romaji: 'Setagaya-ku', kanji: '世田谷区', en: 'setagaya' },
  { jis: '13113', id: '13-shibuya-ku', romaji: 'Shibuya-ku', kanji: '渋谷区', en: 'shibuya' },
  { jis: '13114', id: '13-nakano-ku', romaji: 'Nakano-ku', kanji: '中野区', en: 'nakano' },
  { jis: '13115', id: '13-suginami-ku', romaji: 'Suginami-ku', kanji: '杉並区', en: 'suginami' },
  { jis: '13116', id: '13-toshima-ku', romaji: 'Toshima-ku', kanji: '豊島区', en: 'toshima' },
  { jis: '13117', id: '13-kita-ku', romaji: 'Kita-ku', kanji: '北区', en: 'kita' },
  { jis: '13118', id: '13-arakawa-ku', romaji: 'Arakawa-ku', kanji: '荒川区', en: 'arakawa' },
  { jis: '13119', id: '13-itabashi-ku', romaji: 'Itabashi-ku', kanji: '板橋区', en: 'itabashi' },
  { jis: '13120', id: '13-nerima-ku', romaji: 'Nerima-ku', kanji: '練馬区', en: 'nerima' },
  { jis: '13121', id: '13-adachi-ku', romaji: 'Adachi-ku', kanji: '足立区', en: 'adachi' },
  { jis: '13122', id: '13-katsushika-ku', romaji: 'Katsushika-ku', kanji: '葛飾区', en: 'katsushika' },
  { jis: '13123', id: '13-edogawa-ku', romaji: 'Edogawa-ku', kanji: '江戸川区', en: 'edogawa' }
];

const WARD_BY_JIS = new Map(TOKYO_23_WARDS.map((w) => [w.jis, w]));
const WARD_BY_KANJI = new Map(TOKYO_23_WARDS.map((w) => [w.kanji, w]));
const WARD_BY_ID = new Map(TOKYO_23_WARDS.map((w) => [w.id, w]));

const DESIGNATED_CITIES_KANJI = [
  '札幌市', '仙台市', 'さいたま市', '千葉市', '横浜市', '川崎市', '相模原市',
  '新潟市', '静岡市', '浜松市', '名古屋市', '京都市', '大阪市', '堺市',
  '神戸市', '岡山市', '広島市', '北九州市', '福岡市', '熊本市'
];

export function normalizeKanji(str) {
  if (!str) return '';
  return str.trim().replace(/ヶ/g, 'ケ').replace(/ヵ/g, 'カ');
}

export function foldText(str) {
  if (!str) return '';
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/ō/g, 'o')
    .replace(/ū/g, 'u')
    .trim();
}

export class GeoCatalog {
  constructor() {
    this.prefectures = [];
    this.prefByCode = new Map();
    this.municipalities = [];
    this.muniById = new Map();
    this.muniByPrefAndKanji = new Map();
    this.aliases = [];
  }

  async loadCatalog() {
    const resp = await fetch('./data/places_catalog.json');
    const data = await resp.json();

    this.prefectures = (data.prefectures || []).sort((a, b) => a.code.localeCompare(b.code));
    this.prefByCode.clear();
    for (const p of this.prefectures) {
      this.prefByCode.set(p.code, p);
    }

    this.municipalities = [];
    this.muniById.clear();
    this.muniByPrefAndKanji.clear();
    for (const m of (data.municipalities || [])) {
      this.registerMunicipality(m);
    }

    this.aliases = data.aliases || [];
  }

  registerMunicipality(m) {
    if (!this.muniById.has(m.id)) {
      this.municipalities.push(m);
    }
    this.muniById.set(m.id, m);
    this.muniByPrefAndKanji.set(`${m.prefectureCode}:${normalizeKanji(m.kanji)}`, m);
  }

  prefectureDisplay(code) {
    const p = this.prefByCode.get(code);
    return p ? `${p.romaji} · ${p.kanji}` : `Préfecture ${code}`;
  }

  municipalityDisplay(id) {
    const m = this.muniById.get(id);
    if (m) return m.romaji;
    const slug = String(id).split('-').slice(1).join('-');
    return slug ? slug.charAt(0).toUpperCase() + slug.slice(1) : id;
  }

  municipalityFullDisplay(id) {
    const m = this.muniById.get(id);
    if (!m) return this.municipalityDisplay(id);
    return m.romaji === m.kanji ? m.kanji : `${m.romaji} · ${m.kanji}`;
  }

  searchPlaces(query) {
    const qRaw = (query || '').trim();
    if (!qRaw) return [];
    const qFold = foldText(qRaw);
    const results = [];
    const seenKeys = new Set();

    // 1. Alias de quartiers / spots connus
    for (const al of this.aliases) {
      if (foldText(al.alias).includes(qFold) || (al.kanji && al.kanji.includes(qRaw))) {
        const muni = this.muniById.get(al.municipalityId);
        if (muni) {
          const pref = this.prefByCode.get(muni.prefectureCode);
          const key = `alias:${al.alias}:${muni.id}`;
          if (!seenKeys.has(key)) {
            seenKeys.add(key);
            results.push({
              municipality: muni,
              prefectureName: pref ? pref.romaji : muni.prefectureCode,
              suggestedAreaDetail: al.alias,
              title: `${al.alias} (${muni.romaji})`,
              subtitle: `${al.kanji} — ${pref ? pref.romaji : ''} · ${muni.kanji}`
            });
          }
        }
      }
    }

    // 2. Municipalités & Arrondissements
    for (const muni of this.municipalities) {
      const pref = this.prefByCode.get(muni.prefectureCode);
      const prefRomaji = pref ? pref.romaji : '';
      const match =
        foldText(muni.romaji).includes(qFold) ||
        (muni.kanji && muni.kanji.includes(qRaw)) ||
        foldText(prefRomaji).includes(qFold) ||
        (pref?.kanji && pref.kanji.includes(qRaw));

      if (match) {
        const key = `muni:${muni.id}`;
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          results.push({
            municipality: muni,
            prefectureName: prefRomaji,
            suggestedAreaDetail: null,
            title: muni.romaji === muni.kanji ? muni.kanji : `${muni.romaji} · ${muni.kanji}`,
            subtitle: `${prefRomaji} (${pref ? pref.kanji : muni.prefectureCode})`
          });
        }
      }
      if (results.length >= 40) break;
    }

    return results;
  }

  async clearCache() {
    await idbClear();
  }

  /**
   * Charge d'abord ultra-rapidement les 47 préfectures + la carte dédiée Tokyo 23-ku,
   * puis charge toutes les municipalités du Japon en arrière-plan.
   */
  async loadMapLayers({ onStatus, onFastLayersReady }) {
    let prefGeo = await idbGet('prefectures_v2');
    let tokyo23Geo = await idbGet('tokyo23_v2');
    let muniGeo = await idbGet('municipalities_v2');

    // Phase 1 : 47 Préfectures + Tokyo 23-ku haute définition (affichage immédiat)
    if (!prefGeo || !tokyo23Geo) {
      onStatus?.('Chargement des cartes Japon & Tokyo 23-ku…');
      const [fetchedPref, fetchedTokyo] = await Promise.all([
        prefGeo ? Promise.resolve(prefGeo) : this.fetchPrefecturesLayer(),
        tokyo23Geo ? Promise.resolve(tokyo23Geo) : this.fetchTokyo23Layer()
      ]);

      if (fetchedPref && !prefGeo) {
        prefGeo = fetchedPref;
        await idbSet('prefectures_v2', prefGeo);
      }
      if (fetchedTokyo && !tokyo23Geo) {
        tokyo23Geo = fetchedTokyo;
        await idbSet('tokyo23_v2', tokyo23Geo);
      }
    }

    onFastLayersReady?.({ prefecturesGeoJSON: prefGeo, tokyo23GeoJSON: tokyo23Geo });

    // Phase 2 : Toutes les municipalités du Japon (pour le zoom villes sur la carte Japon)
    if (!muniGeo) {
      onStatus?.('Préparation des villes du Japon…');
      muniGeo = await this.fetchAllMunicipalitiesLayer();
      if (muniGeo) {
        await idbSet('municipalities_v2', muniGeo);
      }
    }

    // Fallback de sécurité : si Tokyo 23-ku n'avait pas pu être isolé en phase 1, on l'extrait des municipalités nationales
    if ((!tokyo23Geo || !tokyo23Geo.features?.length) && muniGeo) {
      tokyo23Geo = this.extractTokyo23GeoJSON(muniGeo);
      if (tokyo23Geo?.features?.length) {
        await idbSet('tokyo23_v2', tokyo23Geo);
      }
    }

    if (muniGeo) {
      this.ingestGeoJSONMunicipalities(muniGeo);
    }

    return {
      prefecturesGeoJSON: prefGeo,
      tokyo23GeoJSON: tokyo23Geo,
      municipalitiesGeoJSON: muniGeo
    };
  }

  async fetchPrefecturesLayer() {
    for (const url of PREF_URLS) {
      const raw = await tryFetchJSON(url);
      if (raw?.features?.length) {
        return this.normalizePrefecturesGeoJSON(raw);
      }
    }
    return null;
  }

  async fetchTokyo23Layer() {
    for (const url of TOKYO_URLS) {
      const raw = await tryFetchJSON(url);
      if (raw?.features?.length) {
        const extracted = this.extractTokyo23GeoJSON(raw);
        if (extracted.features.length >= 20) return extracted;
      }
    }

    // Découverte dynamique via l'API publique jsDelivr au cas où le fichier N03 aurait changé de millésime
    const dynamicPath = await discoverSmriPath(/\/geojson\/s0001\/N03-.*_13_.*\.json$/);
    if (dynamicPath) {
      const raw = await tryFetchJSON(`https://cdn.jsdelivr.net/gh/smartnews-smri/japan-topography@main${dynamicPath}`);
      if (raw?.features?.length) {
        const extracted = this.extractTokyo23GeoJSON(raw);
        if (extracted.features.length >= 20) return extracted;
      }
    }

    return null;
  }

  async fetchAllMunicipalitiesLayer() {
    for (const url of MUNI_URLS) {
      const raw = await tryFetchJSON(url);
      if (raw?.features?.length) {
        return this.normalizeAndMergeMunicipalitiesGeoJSON(raw);
      }
    }

    // Découverte dynamique du fichier national s0010 (ex: N03-21_210101.json ou N03-23_230101.json)
    const dynamicPath = await discoverSmriPath(/\/geojson\/s0010\/N03-[0-9]+_[0-9]+\.json$/);
    if (dynamicPath) {
      const raw = await tryFetchJSON(`https://cdn.jsdelivr.net/gh/smartnews-smri/japan-topography@main${dynamicPath}`);
      if (raw?.features?.length) {
        return this.normalizeAndMergeMunicipalitiesGeoJSON(raw);
      }
    }

    return null;
  }

  normalizePrefecturesGeoJSON(rawGeo) {
    const features = [];
    for (const feat of (rawGeo.features || [])) {
      if (!feat.geometry) continue;
      const p = feat.properties || {};
      const kanji = p.N03_001 || p.nam_ja || p.kanji || '';
      let code = p.code || PREF_KANJI_TO_CODE[kanji];
      if (!code && p.id != null) code = String(p.id).padStart(2, '0');
      if (!code && p.N03_007) code = String(p.N03_007).slice(0, 2);
      if (!code) continue;

      features.push({
        type: 'Feature',
        properties: {
          code,
          kanji: kanji || (this.prefByCode.get(code)?.kanji ?? ''),
          romaji: this.prefByCode.get(code)?.romaji ?? code
        },
        geometry: feat.geometry
      });
    }
    return { type: 'FeatureCollection', features };
  }

  /**
   * Isole et regroupe proprement les 23 Arrondissements Spéciaux de Tokyo (13-*-ku)
   */
  extractTokyo23GeoJSON(rawGeo) {
    const grouped = new Map();

    for (const feat of (rawGeo.features || [])) {
      if (!feat.geometry) continue;
      const p = feat.properties || {};

      let ward = null;
      if (p.muniId && WARD_BY_ID.has(p.muniId)) {
        ward = WARD_BY_ID.get(p.muniId);
      }
      if (!ward) {
        const jis = String(p.N03_007 || p.code || p.id || '').trim();
        if (WARD_BY_JIS.has(jis)) ward = WARD_BY_JIS.get(jis);
      }
      if (!ward) {
        const kCand = (p.N03_004 || p.ward_ja || p.nam_ja || p.kanji || p.name_ja || '').trim();
        if (WARD_BY_KANJI.has(kCand)) ward = WARD_BY_KANJI.get(kCand);
      }
      if (!ward) {
        const enCand = foldText(p.ward_en || p.nam || p.name || '').replace(/\s*(ku|ward)$/, '');
        if (enCand) {
          ward = TOKYO_23_WARDS.find((w) => w.en === enCand) || null;
        }
      }

      if (!ward) continue;

      if (!grouped.has(ward.id)) {
        grouped.set(ward.id, { ward, polygons: [] });
      }
      const entry = grouped.get(ward.id);
      if (feat.geometry.type === 'Polygon') {
        entry.polygons.push(feat.geometry.coordinates);
      } else if (feat.geometry.type === 'MultiPolygon') {
        entry.polygons.push(...feat.geometry.coordinates);
      }
    }

    const features = [];
    for (const { ward, polygons } of grouped.values()) {
      if (!polygons.length) continue;
      features.push({
        type: 'Feature',
        properties: {
          muniId: ward.id,
          prefCode: '13',
          romaji: ward.romaji,
          kanji: ward.kanji
        },
        geometry: polygons.length === 1
          ? { type: 'Polygon', coordinates: polygons[0] }
          : { type: 'MultiPolygon', coordinates: polygons }
      });
    }

    return { type: 'FeatureCollection', features };
  }

  normalizeAndMergeMunicipalitiesGeoJSON(rawGeo) {
    const grouped = new Map();

    for (const feat of (rawGeo.features || [])) {
      if (!feat.geometry) continue;
      const p = feat.properties || {};

      if (p.muniId && p.prefCode) {
        grouped.set(p.muniId, feat);
        continue;
      }

      const jis = String(p.N03_007 || '').trim();

      // Reconnaissance directe des 23 arrondissements spéciaux de Tokyo par code JIS officiel (13101..13123)
      if (WARD_BY_JIS.has(jis)) {
        const w = WARD_BY_JIS.get(jis);
        if (!grouped.has(w.id)) {
          grouped.set(w.id, { prefCode: '13', muniId: w.id, kanji: w.kanji, romaji: w.romaji, polygons: [] });
        }
        const entry = grouped.get(w.id);
        if (feat.geometry.type === 'Polygon') entry.polygons.push(feat.geometry.coordinates);
        else if (feat.geometry.type === 'MultiPolygon') entry.polygons.push(...feat.geometry.coordinates);
        continue;
      }

      const prefKanji = p.N03_001 || '';
      const n03_003 = (p.N03_003 || '').trim();
      const n03_004 = (p.N03_004 || '').trim();
      const prefCode = PREF_KANJI_TO_CODE[prefKanji] || (jis.length >= 2 ? jis.slice(0, 2) : '');
      if (!prefCode) continue;

      // Hors Tokyo (13), fusionner tous les arrondissements (-ku) des grandes villes désignées en 1 seule ville
      let targetKanji = '';
      if (prefCode !== '13' && n03_003.endsWith('市')) {
        targetKanji = n03_003;
      } else if (prefCode !== '13' && !n03_003) {
        const matchedCity = DESIGNATED_CITIES_KANJI.find((c) => n03_004.startsWith(c));
        targetKanji = matchedCity || n03_004;
      } else {
        targetKanji = n03_004 || n03_003;
      }

      if (!targetKanji || targetKanji.includes('所属未定')) continue;

      const known = this.muniByPrefAndKanji.get(`${prefCode}:${normalizeKanji(targetKanji)}`);
      const muniId = known ? known.id : `${prefCode}-${jis || targetKanji}`;
      const romaji = known ? known.romaji : targetKanji;

      if (!grouped.has(muniId)) {
        grouped.set(muniId, { prefCode, muniId, kanji: targetKanji, romaji, polygons: [] });
      }
      const entry = grouped.get(muniId);
      if (feat.geometry.type === 'Polygon') {
        entry.polygons.push(feat.geometry.coordinates);
      } else if (feat.geometry.type === 'MultiPolygon') {
        entry.polygons.push(...feat.geometry.coordinates);
      }
    }

    const features = [];
    for (const val of grouped.values()) {
      if (val.type === 'Feature') {
        features.push(val);
        continue;
      }
      if (!val.polygons.length) continue;
      features.push({
        type: 'Feature',
        properties: {
          muniId: val.muniId,
          prefCode: val.prefCode,
          romaji: val.romaji,
          kanji: val.kanji
        },
        geometry: val.polygons.length === 1
          ? { type: 'Polygon', coordinates: val.polygons[0] }
          : { type: 'MultiPolygon', coordinates: val.polygons }
      });
    }

    return { type: 'FeatureCollection', features };
  }

  ingestGeoJSONMunicipalities(muniGeo) {
    if (!muniGeo?.features) return;
    for (const f of muniGeo.features) {
      const p = f.properties || {};
      if (p.muniId && p.prefCode && !this.muniById.has(p.muniId)) {
        this.registerMunicipality({
          id: p.muniId,
          prefectureCode: p.prefCode,
          romaji: p.romaji || p.kanji || p.muniId,
          kanji: p.kanji || p.romaji || p.muniId
        });
      }
    }
  }
}

async function discoverSmriPath(regex) {
  const meta = await tryFetchJSON(JSDELIVR_FLAT_SMRI);
  if (!meta?.files) return null;
  const match = meta.files.find((f) => f.name && regex.test(f.name));
  return match ? match.name : null;
}

async function tryFetchJSON(url) {
  try {
    const r = await fetch(url);
    if (!r.ok) return null;
    return await r.json();
  } catch {
    return null;
  }
}

// MARK: - IndexedDB

function openIDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore(IDB_STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGet(key) {
  try {
    const db = await openIDB();
    return await new Promise((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

async function idbSet(key, val) {
  try {
    const db = await openIDB();
    await new Promise((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(val, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {}
}

async function idbClear() {
  try {
    const db = await openIDB();
    await new Promise((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {}
}
