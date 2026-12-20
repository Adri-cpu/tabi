/**
 * Tabi — Service Géographique du Japon (Zéro Terminal requis)
 * - Niveau 1 : Les 47 Préfectures
 * - Niveau 2 : Toutes les municipalités + les 23 arrondissements spéciaux de Tokyo
 *              (les arrondissements -ku des 20 autres grandes villes désignées sont fusionnés en 1 seule ville)
 * - Cache persistant hors-ligne dans IndexedDB pour un affichage quasi-instantané.
 */

const IDB_NAME = 'tabi_geodata_idb_v1';
const IDB_STORE = 'geojson_layers';

const CDN_PREFECTURES = 'https://raw.githubusercontent.com/smartnews-smri/japan-topography/main/data/municipality/geojson/s0010/prefectures.json';
const CDN_MUNICIPALITIES = 'https://raw.githubusercontent.com/smartnews-smri/japan-topography/main/data/municipality/geojson/s0010/municipalities.json';
const FALLBACK_PREFECTURES = 'https://raw.githubusercontent.com/dataofjapan/land/master/japan.geojson';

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

// Les 20 villes désignées hors Tokyo dont les arrondissements (-ku) sont regroupés en une seule ville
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

    // 1. Alias de quartiers / spots connus (ex: Asakusa -> Taitō-ku)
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

    // 2. Municipalités & Arrondissements (Romaji, Kanji ou nom de Préfecture)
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

  /**
   * Charge les GeoJSON des 47 préfectures et des municipalités (avec cache IndexedDB hors-ligne)
   */
  async loadMapLayers(onStatus) {
    // 1. Vérifier le cache IndexedDB local
    const cachedPrefs = await idbGet('prefectures_v1');
    const cachedMunis = await idbGet('municipalities_v1');

    if (cachedPrefs && cachedMunis) {
      this.ingestGeoJSONMunicipalities(cachedMunis);
      return { prefecturesGeoJSON: cachedPrefs, municipalitiesGeoJSON: cachedMunis };
    }

    // 2. Vérifier si les GeoJSON pré-construits existent dans ./data/ (via GitHub Action)
    let prefGeo = await tryFetchJSON('./data/japan_prefectures.geojson');
    let muniGeo = await tryFetchJSON('./data/japan_municipalities.geojson');

    // 3. Sinon, téléchargement automatique & fusion instantanée côté navigateur
    if (!prefGeo) {
      onStatus?.('Téléchargement de la carte des 47 préfectures…');
      const rawPref = (await tryFetchJSON(CDN_PREFECTURES)) || (await tryFetchJSON(FALLBACK_PREFECTURES));
      if (rawPref) {
        prefGeo = this.normalizePrefecturesGeoJSON(rawPref);
      }
    }

    if (!muniGeo) {
      onStatus?.('Préparation des villes & 23 arrondissements de Tokyo (1re ouverture)…');
      const rawMuni = await tryFetchJSON(CDN_MUNICIPALITIES);
      if (rawMuni) {
        muniGeo = this.normalizeAndMergeMunicipalitiesGeoJSON(rawMuni);
      }
    }

    if (prefGeo) await idbSet('prefectures_v1', prefGeo);
    if (muniGeo) {
      this.ingestGeoJSONMunicipalities(muniGeo);
      await idbSet('municipalities_v1', muniGeo);
    }

    return { prefecturesGeoJSON: prefGeo, municipalitiesGeoJSON: muniGeo };
  }

  normalizePrefecturesGeoJSON(rawGeo) {
    const features = [];
    for (const feat of (rawGeo.features || [])) {
      if (!feat.geometry) continue;
      const p = feat.properties || {};
      const kanji = p.N03_001 || p.nam_ja || p.kanji || '';
      let code = p.code || PREF_KANJI_TO_CODE[kanji];
      if (!code && p.id != null) {
        code = String(p.id).padStart(2, '0');
      }
      if (!code && p.N03_007) {
        code = String(p.N03_007).slice(0, 2);
      }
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

  normalizeAndMergeMunicipalitiesGeoJSON(rawGeo) {
    const grouped = new Map();

    for (const feat of (rawGeo.features || [])) {
      if (!feat.geometry) continue;
      const p = feat.properties || {};

      // Si déjà normalisé par le script GitHub Action
      if (p.muniId && p.prefCode) {
        grouped.set(p.muniId, feat);
        continue;
      }

      const prefKanji = p.N03_001 || '';
      const n03_003 = (p.N03_003 || '').trim();
      const n03_004 = (p.N03_004 || '').trim();
      const jis = String(p.N03_007 || '').trim();
      const prefCode = PREF_KANJI_TO_CODE[prefKanji] || (jis.length >= 2 ? jis.slice(0, 2) : '');
      if (!prefCode) continue;

      // Règle Tabi : Hors Tokyo (13), fusionner tous les arrondissements (-ku) des villes désignées en 1 seule ville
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
        grouped.set(muniId, {
          prefCode,
          muniId,
          kanji: targetKanji,
          romaji,
          polygons: []
        });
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

async function tryFetchJSON(url) {
  try {
    const r = await fetch(url);
    if (!r.ok) return null;
    return await r.json();
  } catch {
    return null;
  }
}

// MARK: - Helpers IndexedDB minimalistes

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
  } catch {
    // Ignore quota errors
  }
}
