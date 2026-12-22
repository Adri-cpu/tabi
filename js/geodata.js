/**
 * Tabi v6 — Service Géographique Complet du Japon & Carte dédiée Tokyo
 * - Traduction Romaji (alphabet latin) intégrale des ~1 741 municipalités du Japon
 *   (catalogue embarqué + table officielle Geolonia indexée par code JIS à 5 chiffres)
 * - Fusion géométrique réelle (suppression complète des frontières intérieures des arrondissements)
 *   pour les 20 grandes villes désignées hors Tokyo (Yokohama, Kawasaki, Osaka, Kyoto, Nagoya, Kobe, Sapporo, Fukuoka...)
 * - Carte dédiée Tokyo : les 23 arrondissements spéciaux (Tokubetsu-ku) en haute précision
 */

const IDB_NAME = 'tabi_geodata_idb_v6';
const IDB_STORE = 'geojson_layers';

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

const GEOLONIA_ROMAJI_CSV_URLS = [
  'https://raw.githubusercontent.com/geolonia/japanese-addresses/master/data/latest.csv',
  'https://cdn.jsdelivr.net/gh/geolonia/japanese-addresses@master/data/latest.csv',
  'https://geolonia.github.io/japanese-addresses/data/latest.csv'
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

// Les 23 Arrondissements Spéciaux de Tokyo (municipalités à part entière : JIS 13101 à 13123)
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

// Villages des Territoires du Nord présents dans les données MLIT N03 (absents des fichiers postaux)
const NORTHERN_TERRITORIES_BY_JIS = new Map([
  ['01695', { id: '01-shikotan-mura', prefCode: '01', romaji: 'Shikotan-mura', kanji: '色丹村' }],
  ['01696', { id: '01-tomari-kunashiri-mura', prefCode: '01', romaji: 'Tomari-mura', kanji: '泊村' }],
  ['01697', { id: '01-ruyobetsu-mura', prefCode: '01', romaji: 'Ruyobetsu-mura', kanji: '留夜別村' }],
  ['01698', { id: '01-rubetsu-mura', prefCode: '01', romaji: 'Rubetsu-mura', kanji: '留別村' }],
  ['01699', { id: '01-shana-mura', prefCode: '01', romaji: 'Shana-mura', kanji: '紗那村' }],
  ['01700', { id: '01-shibetoro-mura', prefCode: '01', romaji: 'Shibetoro-mura', kanji: '蘂取村' }]
]);

// Les 20 villes désignées par ordonnance gouvernementale (Seirei shitei toshi) dont les arrondissements (-ku)
// sont des sous-découpages administratifs inférieurs à la municipalité et doivent être fusionnés sans lignes internes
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

function hasJapaneseChars(str) {
  return /[\u3040-\u30ff\u3400-\u9fff]/.test(str || '');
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
    const existing = this.muniById.get(m.id);
    if (!existing) {
      this.municipalities.push(m);
      this.muniById.set(m.id, m);
    } else if (hasJapaneseChars(existing.romaji) && !hasJapaneseChars(m.romaji)) {
      existing.romaji = m.romaji;
    }
    this.muniByPrefAndKanji.set(`${m.prefectureCode}:${normalizeKanji(m.kanji)}`, this.muniById.get(m.id));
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

    // 2. Municipalités & Arrondissements (toutes les ~1 741 municipalités en Romaji & Kanji)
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
      if (results.length >= 45) break;
    }

    return results;
  }

  async clearCache() {
    await idbClear();
  }

  async loadMapLayers({ onStatus, onFastLayersReady }) {
    let prefGeo = await idbGet('prefectures_v6');
    let tokyo23Geo = await idbGet('tokyo23_v6');
    let muniGeo = await idbGet('municipalities_v6');

    // Phase 1 : 47 Préfectures + Tokyo 23-ku haute définition (affichage immédiat)
    if (!prefGeo || !tokyo23Geo) {
      onStatus?.('Chargement des cartes Japon & Tokyo…');
      const [fetchedPref, fetchedTokyo] = await Promise.all([
        prefGeo ? Promise.resolve(prefGeo) : this.fetchPrefecturesLayer(),
        tokyo23Geo ? Promise.resolve(tokyo23Geo) : this.fetchTokyo23Layer()
      ]);

      if (fetchedPref && !prefGeo) {
        prefGeo = fetchedPref;
        await idbSet('prefectures_v6', prefGeo);
      }
      if (fetchedTokyo && !tokyo23Geo) {
        tokyo23Geo = fetchedTokyo;
        await idbSet('tokyo23_v6', tokyo23Geo);
      }
    }

    onFastLayersReady?.({ prefecturesGeoJSON: prefGeo, tokyo23GeoJSON: tokyo23Geo });

    // Phase 2 : Toutes les municipalités du Japon (Romaji intégral + fusion sans frontières internes des grandes villes)
    if (!muniGeo) {
      onStatus?.('Traduction Romaji & fusion des contours des villes du Japon…');
      const built = await this.fetchAllMunicipalitiesLayer();
      if (built?.geoJSON) {
        muniGeo = built.geoJSON;
        if (built.fullyTranslated) {
          await idbSet('municipalities_v6', muniGeo);
        }
      }
    }

    if ((!tokyo23Geo || !tokyo23Geo.features?.length) && muniGeo) {
      tokyo23Geo = await this.extractTokyo23GeoJSON(muniGeo);
      if (tokyo23Geo?.features?.length) {
        await idbSet('tokyo23_v6', tokyo23Geo);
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
    const topoTools = await loadTopoTools();
    for (const url of TOKYO_URLS) {
      const raw = await tryFetchJSON(url);
      if (raw?.features?.length) {
        const extracted = await this.extractTokyo23GeoJSON(raw, topoTools);
        if (extracted.features.length >= 20) return extracted;
      }
    }

    const dynamicPath = await discoverSmriPath(/\/geojson\/s0001\/N03-.*_13_.*\.json$/);
    if (dynamicPath) {
      const raw = await tryFetchJSON(`https://cdn.jsdelivr.net/gh/smartnews-smri/japan-topography@main${dynamicPath}`);
      if (raw?.features?.length) {
        const extracted = await this.extractTokyo23GeoJSON(raw, topoTools);
        if (extracted.features.length >= 20) return extracted;
      }
    }
    return null;
  }

  async fetchAllMunicipalitiesLayer() {
    // 1. Si un fichier statique pré-fusionné existe déjà dans ./data/japan_municipalities.geojson
    const prebuilt = await tryFetchJSON('./data/japan_municipalities.geojson');
    if (prebuilt?.features?.length) {
      const hasUntranslated = prebuilt.features.some((f) => hasJapaneseChars(f.properties?.romaji));
      if (!hasUntranslated) {
        return { geoJSON: prebuilt, fullyTranslated: true };
      }
    }

    // 2. Télécharger en parallèle : GeoJSON national + Dictionnaire officiel Romaji (Geolonia) + outils topologiques
    const [rawGeo, romajiTable, topoTools] = await Promise.all([
      this.fetchRawMunicipalitiesGeoJSON(),
      fetchOfficialRomajiTable(),
      loadTopoTools()
    ]);

    if (!rawGeo?.features?.length) return null;
    return this.normalizeAndMergeMunicipalitiesGeoJSON(rawGeo, romajiTable, topoTools);
  }

  async fetchRawMunicipalitiesGeoJSON() {
    for (const url of MUNI_URLS.slice(1)) {
      const raw = await tryFetchJSON(url);
      if (raw?.features?.length) return raw;
    }
    const dynamicPath = await discoverSmriPath(/\/geojson\/s0010\/N03-[0-9]+_[0-9]+\.json$/);
    if (dynamicPath) {
      const raw = await tryFetchJSON(`https://cdn.jsdelivr.net/gh/smartnews-smri/japan-topography@main${dynamicPath}`);
      if (raw?.features?.length) return raw;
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

  async extractTokyo23GeoJSON(rawGeo, topoTools = null) {
    const grouped = new Map();

    for (const feat of (rawGeo.features || [])) {
      if (!feat.geometry) continue;
      const p = feat.properties || {};

      let ward = null;
      if (p.muniId && WARD_BY_ID.has(p.muniId)) ward = WARD_BY_ID.get(p.muniId);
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
        if (enCand) ward = TOKYO_23_WARDS.find((w) => w.en === enCand) || null;
      }
      if (!ward) continue;

      if (!grouped.has(ward.id)) {
        grouped.set(ward.id, { ward, polygons: [] });
      }
      const entry = grouped.get(ward.id);
      if (feat.geometry.type === 'Polygon') entry.polygons.push(feat.geometry.coordinates);
      else if (feat.geometry.type === 'MultiPolygon') entry.polygons.push(...feat.geometry.coordinates);
    }

    const features = [];
    for (const { ward, polygons } of grouped.values()) {
      if (!polygons.length) continue;
      const dissolvedGeometry = dissolveMunicipalityPolygons(polygons, topoTools);
      features.push({
        type: 'Feature',
        properties: {
          muniId: ward.id,
          prefCode: '13',
          romaji: ward.romaji,
          kanji: ward.kanji
        },
        geometry: dissolvedGeometry
      });
    }

    return { type: 'FeatureCollection', features };
  }

  normalizeAndMergeMunicipalitiesGeoJSON(rawGeo, romajiTable, topoTools) {
    const grouped = new Map();
    let untranslatedCount = 0;

    for (const feat of (rawGeo.features || [])) {
      if (!feat.geometry) continue;
      const p = feat.properties || {};

      if (p.muniId && p.prefCode && p.romaji && !hasJapaneseChars(p.romaji)) {
        grouped.set(p.muniId, feat);
        continue;
      }

      const jis = String(p.N03_007 || '').trim();

      // 1. Les 23 arrondissements spéciaux de Tokyo (JIS 13101..13123) restent des entités séparées
      if (WARD_BY_JIS.has(jis)) {
        const w = WARD_BY_JIS.get(jis);
        if (!grouped.has(w.id)) {
          grouped.set(w.id, { prefCode: '13', muniId: w.id, kanji: w.kanji, romaji: w.romaji, polygons: [] });
        }
        pushGeometryPolygons(grouped.get(w.id).polygons, feat.geometry);
        continue;
      }

      // 2. Îles des Territoires du Nord (JIS 01695..01700)
      if (NORTHERN_TERRITORIES_BY_JIS.has(jis)) {
        const nt = NORTHERN_TERRITORIES_BY_JIS.get(jis);
        if (!grouped.has(nt.id)) {
          grouped.set(nt.id, { prefCode: nt.prefCode, muniId: nt.id, kanji: nt.kanji, romaji: nt.romaji, polygons: [] });
        }
        pushGeometryPolygons(grouped.get(nt.id).polygons, feat.geometry);
        continue;
      }

      const prefKanji = p.N03_001 || '';
      const n03_003 = (p.N03_003 || '').trim();
      const n03_004 = (p.N03_004 || '').trim();
      const prefCode = PREF_KANJI_TO_CODE[prefKanji] || (jis.length >= 2 ? jis.slice(0, 2) : '');
      if (!prefCode) continue;

      // 3. Hors Tokyo (13), regrouper tous les arrondissements (-ku) d'une grande ville désignée sous la ville parente (-shi)
      let targetKanji = '';
      let isDesignatedCity = false;
      if (prefCode !== '13' && n03_003.endsWith('市')) {
        targetKanji = n03_003;
        isDesignatedCity = true;
      } else if (prefCode !== '13' && !n03_003) {
        const matchedCity = DESIGNATED_CITIES_KANJI.find((c) => n03_004.startsWith(c));
        if (matchedCity) {
          targetKanji = matchedCity;
          isDesignatedCity = true;
        } else {
          targetKanji = n03_004;
        }
      } else {
        targetKanji = n03_004 || n03_003;
      }

      if (!targetKanji || targetKanji.includes('所属未定')) continue;

      const normTargetK = normalizeKanji(targetKanji);
      const normFullK = normalizeKanji(n03_003 + n03_004);

      // Résolution Romaji & ID :
      // Priorité 1 : Catalogue embarqué (places_catalog.json — macrons soignés & compatibilité 100 % avec 2024/2026)
      // Priorité 2 : Table officielle Geolonia (par code JIS 5 chiffres, puis par Kanji complet/court)
      const knownCatalog = this.muniByPrefAndKanji.get(`${prefCode}:${normTargetK}`);
      let muniId = '';
      let romaji = '';

      if (knownCatalog) {
        muniId = knownCatalog.id;
        romaji = knownCatalog.romaji;
      } else {
        const geoMatch =
          (!isDesignatedCity && jis ? romajiTable?.byJis.get(jis) : null) ||
          romajiTable?.byPrefKanji.get(`${prefCode}:${normTargetK}`) ||
          romajiTable?.byPrefKanji.get(`${prefCode}:${normFullK}`);

        if (geoMatch) {
          muniId = `${prefCode}-${geoMatch.slug}`;
          romaji = geoMatch.romaji;
        } else {
          muniId = `${prefCode}-${jis || targetKanji}`;
          romaji = targetKanji;
          untranslatedCount++;
        }
      }

      if (!grouped.has(muniId)) {
        grouped.set(muniId, { prefCode, muniId, kanji: targetKanji, romaji, polygons: [] });
      }
      pushGeometryPolygons(grouped.get(muniId).polygons, feat.geometry);
    }

    const features = [];
    for (const val of grouped.values()) {
      if (val.type === 'Feature') {
        features.push(val);
        continue;
      }
      if (!val.polygons.length) continue;

      // Fusion géométrique réelle : supprime toutes les frontières intérieures des arrondissements (Yokohama, Kawasaki, Osaka...)
      const dissolvedGeometry = dissolveMunicipalityPolygons(val.polygons, topoTools);

      features.push({
        type: 'Feature',
        properties: {
          muniId: val.muniId,
          prefCode: val.prefCode,
          romaji: val.romaji,
          kanji: val.kanji
        },
        geometry: dissolvedGeometry
      });
    }

    return {
      geoJSON: { type: 'FeatureCollection', features },
      fullyTranslated: untranslatedCount === 0 && features.length > 1000
    };
  }

  ingestGeoJSONMunicipalities(muniGeo) {
    if (!muniGeo?.features) return;
    for (const f of muniGeo.features) {
      const p = f.properties || {};
      if (p.muniId && p.prefCode) {
        this.registerMunicipality({
          id: p.muniId,
          prefectureCode: p.prefCode,
          romaji: p.romaji || p.kanji || p.muniId,
          kanji: p.kanji || p.romaji || p.muniId
        });
      }
    }
    this.municipalities.sort((a, b) => a.romaji.localeCompare(b.romaji, 'fr'));
  }
}

function pushGeometryPolygons(targetList, geometry) {
  if (geometry.type === 'Polygon') {
    targetList.push(geometry.coordinates);
  } else if (geometry.type === 'MultiPolygon') {
    targetList.push(...geometry.coordinates);
  }
}

// ============================================================================
// 1. DICTIONNAIRE OFFICIEL ROMAJI DES ~1 741 MUNICIPALITÉS (Geolonia CSV)
// ============================================================================

function parseFirstNCSVFields(line, maxFields = 8) {
  const fields = [];
  let i = 0;
  const n = line.length;
  while (i < n && fields.length < maxFields) {
    if (line[i] === '"') {
      i++;
      let start = i;
      let val = '';
      while (i < n) {
        if (line[i] === '"') {
          if (i + 1 < n && line[i + 1] === '"') {
            val += line.slice(start, i) + '"';
            i += 2;
            start = i;
          } else {
            val += line.slice(start, i);
            i++;
            break;
          }
        } else {
          i++;
        }
      }
      fields.push(val);
      while (i < n && line[i] !== ',') i++;
      i++;
    } else {
      const comma = line.indexOf(',', i);
      if (comma === -1) {
        fields.push(line.slice(i).trim());
        break;
      }
      fields.push(line.slice(i, comma));
      i = comma + 1;
    }
  }
  return fields;
}

function formatGeoloniaRomaji(rawRomaji, rawKanji, prefCode) {
  let r = (rawRomaji || '').trim();
  const k = (rawKanji || '').trim();

  // Ville désignée hors Tokyo : "KAWASAKI SHI NAKAHARA KU" -> "KAWASAKI SHI"
  if (prefCode !== '13' && k.includes('市') && k.endsWith('区') && r.includes(' SHI ')) {
    r = r.split(' SHI ')[0] + ' SHI';
  }
  // Retirer le préfixe de district (GUN) ou de sous-préfecture insulaire (SHICHO / SHINKOKYOKU)
  if (r.includes(' GUN ')) r = r.split(' GUN ').pop();
  if (r.includes(' SHICHO ')) r = r.split(' SHICHO ').pop();
  if (r.includes(' SHINKOKYOKU ')) r = r.split(' SHINKOKYOKU ').pop();

  const slug = r
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  const parts = slug.split('-').filter(Boolean);
  const suffixes = { shi: '-shi', ku: '-ku', machi: '-machi', cho: '-chō', mura: '-mura', son: '-son' };
  let romaji = '';
  if (parts.length >= 2 && suffixes[parts[parts.length - 1]]) {
    const suffix = suffixes[parts[parts.length - 1]];
    const base = parts
      .slice(0, -1)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join('-');
    romaji = `${base}${suffix}`;
  } else {
    romaji = parts.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join('-');
  }

  return { slug, romaji };
}

async function fetchOfficialRomajiTable() {
  let csvText = null;
  for (const url of GEOLONIA_ROMAJI_CSV_URLS) {
    try {
      const resp = await fetch(url);
      if (resp.ok) {
        csvText = await resp.text();
        if (csvText && csvText.length > 10000) break;
      }
    } catch {}
  }

  const byJis = new Map();
  const byPrefKanji = new Map();
  if (!csvText) return { byJis, byPrefKanji };

  const cleanText = csvText.charCodeAt(0) === 0xFEFF ? csvText.slice(1) : csvText;
  const firstNL = cleanText.indexOf('\n');
  if (firstNL === -1) return { byJis, byPrefKanji };

  const headerLine = cleanText.slice(0, firstNL).replace(/\r$/, '');
  const headers = parseFirstNCSVFields(headerLine, 12);

  const pCodeIdx = headers.indexOf('都道府県コード');
  const pKanjiIdx = headers.indexOf('都道府県名');
  const jisIdx = headers.indexOf('市区町村コード');
  const mKanjiIdx = headers.indexOf('市区町村名');
  const mRomajiIdx = headers.indexOf('市区町村名ローマ字');

  if (jisIdx === -1 || mKanjiIdx === -1 || mRomajiIdx === -1) {
    return { byJis, byPrefKanji };
  }

  const maxNeeded = Math.max(pCodeIdx, pKanjiIdx, jisIdx, mKanjiIdx, mRomajiIdx) + 1;
  let pos = firstNL + 1;
  const totalLen = cleanText.length;

  while (pos < totalLen) {
    let nextNL = cleanText.indexOf('\n', pos);
    if (nextNL === -1) nextNL = totalLen;
    const line = cleanText.slice(pos, nextNL).replace(/\r$/, '');
    pos = nextNL + 1;
    if (!line) continue;

    const cols = parseFirstNCSVFields(line, maxNeeded);
    const jis = (cols[jisIdx] || '').trim();
    if (!jis || byJis.has(jis)) continue;

    const rawKanji = (cols[mKanjiIdx] || '').trim();
    const rawRomaji = (cols[mRomajiIdx] || '').trim();
    const prefCode = pCodeIdx >= 0 && cols[pCodeIdx]
      ? String(cols[pCodeIdx]).trim().padStart(2, '0')
      : (PREF_KANJI_TO_CODE[(cols[pKanjiIdx] || '').trim()] || jis.slice(0, 2));

    if (!prefCode || !rawKanji || !rawRomaji) continue;

    const entry = formatGeoloniaRomaji(rawRomaji, rawKanji, prefCode);
    byJis.set(jis, entry);

    const normFull = normalizeKanji(rawKanji);
    byPrefKanji.set(`${prefCode}:${normFull}`, entry);

    // Indexer également sans le préfixe de district (ex: "幡多郡黒潮町" -> "黒潮町")
    if (normFull.includes('郡')) {
      const shortK = normFull.split('郡').pop();
      if (shortK) byPrefKanji.set(`${prefCode}:${shortK}`, entry);
    }
    // Et pour les grandes villes désignées hors Tokyo (ex: "川崎市中原区" -> "川崎市")
    if (prefCode !== '13' && normFull.includes('市') && normFull.endsWith('区')) {
      const cityK = normFull.split('市')[0] + '市';
      byPrefKanji.set(`${prefCode}:${cityK}`, entry);
    }
  }

  return { byJis, byPrefKanji };
}

// ============================================================================
// 2. FUSION GÉOMÉTRIQUE DES ARRONDISSEMENTS INTERNES (TopoJSON + Half-Edge)
// ============================================================================

async function loadTopoTools() {
  try {
    const [topoClient, topoServer] = await Promise.all([
      import('https://cdn.jsdelivr.net/npm/topojson-client@3.1.0/+esm'),
      import('https://cdn.jsdelivr.net/npm/topojson-server@3.0.1/+esm')
    ]);
    if (topoClient?.merge && topoServer?.topology) {
      return { merge: topoClient.merge, topology: topoServer.topology };
    }
  } catch {}
  return null;
}

function snapRingCoords(polygons) {
  return polygons.map((rings) =>
    rings.map((ring) =>
      ring.map((pt) => [Math.round(pt[0] * 1e6) / 1e6, Math.round(pt[1] * 1e6) / 1e6])
    )
  );
}

/**
 * Fusionne plusieurs polygones adjacents (ex: les 7 arrondissements de Kawasaki ou 18 de Yokohama)
 * en un seul contour extérieur propre sans aucune frontière interne.
 */
function dissolveMunicipalityPolygons(polygons, topoTools) {
  if (!polygons || polygons.length === 0) {
    return { type: 'Polygon', coordinates: [] };
  }
  if (polygons.length === 1) {
    return { type: 'Polygon', coordinates: polygons[0] };
  }

  const snapped = snapRingCoords(polygons);

  // Méthode 1 : Fusion d'arcs topologiques via topojson-server + topojson-client
  if (topoTools?.topology && topoTools?.merge) {
    try {
      const fc = {
        type: 'FeatureCollection',
        features: snapped.map((coords) => ({
          type: 'Feature',
          properties: {},
          geometry: { type: 'Polygon', coordinates: coords }
        }))
      };
      const topo = topoTools.topology({ m: fc });
      const merged = topoTools.merge(topo, topo.objects.m.geometries);
      if (merged?.coordinates?.length) {
        return merged.coordinates.length === 1
          ? { type: 'Polygon', coordinates: merged.coordinates[0] }
          : { type: 'MultiPolygon', coordinates: merged.coordinates };
      }
    } catch {}
  }

  // Méthode 2 (Fallback pur JS sans dépendance) : Annulation d'arêtes orientées opposées (Half-Edge Dissolution)
  const dissolved = dissolvePolygonsHalfEdge(snapped);
  return dissolved.length === 1
    ? { type: 'Polygon', coordinates: dissolved[0] }
    : { type: 'MultiPolygon', coordinates: dissolved };
}

function signedRingArea(ring) {
  let area = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    area += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
  }
  return area / 2;
}

function dissolvePolygonsHalfEdge(polyCoordsList) {
  const qkey = (pt) => `${pt[0].toFixed(6)},${pt[1].toFixed(6)}`;
  const coordsByKey = new Map();
  const edgeBalance = new Map();

  for (const rings of polyCoordsList) {
    for (let rIdx = 0; rIdx < rings.length; rIdx++) {
      const rawRing = rings[rIdx];
      if (!rawRing || rawRing.length < 4) continue;
      let pts = rawRing.slice();
      if (qkey(pts[0]) !== qkey(pts[pts.length - 1])) {
        pts.push(pts[0]);
      }
      const area = signedRingArea(pts);
      if ((rIdx === 0 && area < 0) || (rIdx > 0 && area > 0)) {
        pts.reverse();
      }
      for (let i = 0; i < pts.length - 1; i++) {
        const u = qkey(pts[i]);
        const v = qkey(pts[i + 1]);
        if (u === v) continue;
        coordsByKey.set(u, pts[i]);
        coordsByKey.set(v, pts[i + 1]);

        const rev = `${v}|${u}`;
        const fwd = `${u}|${v}`;
        const revCount = edgeBalance.get(rev) || 0;
        if (revCount > 0) {
          if (revCount === 1) edgeBalance.delete(rev);
          else edgeBalance.set(rev, revCount - 1);
        } else {
          edgeBalance.set(fwd, (edgeBalance.get(fwd) || 0) + 1);
        }
      }
    }
  }

  const outgoing = new Map();
  for (const [edgeKey, count] of edgeBalance.entries()) {
    const sep = edgeKey.indexOf('|');
    const u = edgeKey.slice(0, sep);
    const v = edgeKey.slice(sep + 1);
    if (!outgoing.has(u)) outgoing.set(u, []);
    const arr = outgoing.get(u);
    for (let c = 0; c < count; c++) arr.push(v);
  }

  const ringsOut = [];
  while (outgoing.size > 0) {
    const startU = outgoing.keys().next().value;
    const vList = outgoing.get(startU);
    let currV = vList.pop();
    if (vList.length === 0) outgoing.delete(startU);

    const ringKeys = [startU, currV];
    let prevU = startU;
    let guard = 0;

    while (currV !== startU && guard < 250000) {
      guard++;
      const candList = outgoing.get(currV);
      if (!candList || candList.length === 0) break;

      let nextW;
      if (candList.length === 1) {
        nextW = candList.pop();
        outgoing.delete(currV);
      } else {
        const pPrev = coordsByKey.get(prevU);
        const pCurr = coordsByKey.get(currV);
        const inAng = Math.atan2(pPrev[1] - pCurr[1], pPrev[0] - pCurr[0]);
        let bestIdx = 0;
        let bestDelta = Infinity;
        for (let idx = 0; idx < candList.length; idx++) {
          const pNext = coordsByKey.get(candList[idx]);
          const outAng = Math.atan2(pNext[1] - pCurr[1], pNext[0] - pCurr[0]);
          let delta = (inAng - outAng) % (2 * Math.PI);
          if (delta < 0) delta += 2 * Math.PI;
          if (delta < bestDelta) {
            bestDelta = delta;
            bestIdx = idx;
          }
        }
        nextW = candList.splice(bestIdx, 1)[0];
        if (candList.length === 0) outgoing.delete(currV);
      }
      ringKeys.push(nextW);
      prevU = currV;
      currV = nextW;
    }

    if (ringKeys.length >= 4 && ringKeys[0] === ringKeys[ringKeys.length - 1]) {
      ringsOut.push(ringKeys.map((k) => coordsByKey.get(k)));
    }
  }

  const outers = [];
  const holes = [];
  for (const r of ringsOut) {
    if (signedRingArea(r) >= 0) outers.push([r]);
    else holes.push(r);
  }

  for (const h of holes) {
    for (const o of outers) {
      if (pointInRing(h[0], o[0])) {
        o.push(h);
        break;
      }
    }
  }

  return outers.length > 0 ? outers : polyCoordsList;
}

function pointInRing(pt, ring) {
  const x = pt[0];
  const y = pt[1];
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1];
    const xj = ring[j][0], yj = ring[j][1];
    if (((yi > y) !== (yj > y)) && (x < ((xj - xi) * (y - yi)) / (yj - yi) + xi)) {
      inside = !inside;
    }
  }
  return inside;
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
