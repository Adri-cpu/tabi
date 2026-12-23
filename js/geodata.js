/**
 * Tabi v7 — Service Géographique Autonome (1 741 municipalités Romaji + Kanji intégrées)
 * - Traduction 100 % embarquée dans data/places_catalog.json (aucun traducteur externe)
 * - Décodage TopoJSON natif + fusion topologique des arcs partagés :
 *   supprime intégralement les frontières intérieures des arrondissements pour les 20 grandes villes
 *   désignées hors Tokyo (Yokohama, Kawasaki, Osaka, Nagoya, Kyoto, Kobe, Sapporo, Fukuoka, etc.)
 * - Carte dédiée Tokyo : les 23 arrondissements spéciaux (Tokubetsu-ku) en haute précision
 */

const IDB_NAME = 'tabi_geodata_idb_v7';
const IDB_STORE = 'geojson_layers';
const OLD_IDB_NAMES = ['tabi_geodata_idb_v1', 'tabi_geodata_idb_v2', 'tabi_geodata_idb_v6'];

const PREF_URLS = [
  './data/japan_prefectures.geojson?v=8',
  'https://cdn.jsdelivr.net/gh/dataofjapan/land@master/japan.geojson',
  'https://raw.githubusercontent.com/dataofjapan/land/master/japan.geojson'
];

// Sources TopoJSON prioritaires (arcs partagés exacts entre arrondissements + 3x plus léger)
const TOKYO_TOPO_URLS = [
  'https://cdn.jsdelivr.net/gh/smartnews-smri/japan-topography@main/data/municipality/topojson/s0001/N03-21_13_210101.json',
  'https://raw.githubusercontent.com/smartnews-smri/japan-topography/main/data/municipality/topojson/s0001/N03-21_13_210101.json'
];

const TOKYO_GEO_URLS = [
  './data/tokyo_23ku.geojson?v=8',
  'https://cdn.jsdelivr.net/gh/smartnews-smri/japan-topography@main/data/municipality/geojson/s0001/N03-21_13_210101.json',
  'https://raw.githubusercontent.com/smartnews-smri/japan-topography/main/data/municipality/geojson/s0001/N03-21_13_210101.json',
  'https://cdn.jsdelivr.net/gh/dataofjapan/land@master/tokyo.geojson'
];

const MUNI_TOPO_URLS = [
  'https://cdn.jsdelivr.net/gh/smartnews-smri/japan-topography@main/data/municipality/topojson/s0010/N03-21_210101.json',
  'https://raw.githubusercontent.com/smartnews-smri/japan-topography/main/data/municipality/topojson/s0010/N03-21_210101.json'
];

const MUNI_GEO_URLS = [
  './data/japan_municipalities.geojson?v=8',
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

// Les 23 Arrondissements Spéciaux de Tokyo (JIS 13101 à 13123)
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

// Territoires du Nord présents dans les fichiers MLIT N03 (JIS 01695..01700)
const NORTHERN_TERRITORIES_BY_JIS = new Map([
  ['01695', { muniId: '01-shikotan-mura', prefCode: '01', romaji: 'Shikotan-mura', kanji: '色丹村' }],
  ['01696', { muniId: '01-tomari-kunashiri-mura', prefCode: '01', romaji: 'Tomari-mura (Kunashiri)', kanji: '泊村' }],
  ['01697', { muniId: '01-ruyobetsu-mura', prefCode: '01', romaji: 'Ruyobetsu-mura', kanji: '留夜別村' }],
  ['01698', { muniId: '01-rubetsu-mura', prefCode: '01', romaji: 'Rubetsu-mura', kanji: '留別村' }],
  ['01699', { muniId: '01-shana-mura', prefCode: '01', romaji: 'Shana-mura', kanji: '紗那村' }],
  ['01700', { muniId: '01-shibetoro-mura', prefCode: '01', romaji: 'Shibetoro-mura', kanji: '蘂取村' }]
]);

// Les 20 grandes villes désignées hors Tokyo (Seirei shitei toshi) dont les arrondissements (-ku)
// sont d'un niveau inférieur à la municipalité et sont fusionnés en un seul polygone de ville sans lignes internes
const DESIGNATED_CITIES = [
  { pref: '01', prefix3: '011', kanji: '札幌市', id: '01-sapporo-shi', romaji: 'Sapporo-shi' },
  { pref: '04', prefix3: '041', kanji: '仙台市', id: '04-sendai-shi', romaji: 'Sendai-shi' },
  { pref: '11', prefix3: '111', kanji: 'さいたま市', id: '11-saitama-shi', romaji: 'Saitama-shi' },
  { pref: '12', prefix3: '121', kanji: '千葉市', id: '12-chiba-shi', romaji: 'Chiba-shi' },
  { pref: '14', prefix3: null, jisMin: 14100, jisMax: 14129, kanji: '横浜市', id: '14-yokohama-shi', romaji: 'Yokohama-shi' },
  { pref: '14', prefix3: null, jisMin: 14130, jisMax: 14149, kanji: '川崎市', id: '14-kawasaki-shi', romaji: 'Kawasaki-shi' },
  { pref: '14', prefix3: null, jisMin: 14150, jisMax: 14169, kanji: '相模原市', id: '14-sagamihara-shi', romaji: 'Sagamihara-shi' },
  { pref: '15', prefix3: '151', kanji: '新潟市', id: '15-niigata-shi', romaji: 'Niigata-shi' },
  { pref: '22', prefix3: null, jisMin: 22100, jisMax: 22129, kanji: '静岡市', id: '22-shizuoka-shi', romaji: 'Shizuoka-shi' },
  { pref: '22', prefix3: null, jisMin: 22130, jisMax: 22159, kanji: '浜松市', id: '22-hamamatsu-shi', romaji: 'Hamamatsu-shi' },
  { pref: '23', prefix3: '231', kanji: '名古屋市', id: '23-nagoya-shi', romaji: 'Nagoya-shi' },
  { pref: '26', prefix3: '261', kanji: '京都市', id: '26-kyoto-shi', romaji: 'Kyōto-shi' },
  { pref: '27', prefix3: null, jisMin: 27100, jisMax: 27139, kanji: '大阪市', id: '27-osaka-shi', romaji: 'Ōsaka-shi' },
  { pref: '27', prefix3: null, jisMin: 27140, jisMax: 27159, kanji: '堺市', id: '27-sakai-shi', romaji: 'Sakai-shi' },
  { pref: '28', prefix3: '281', kanji: '神戸市', id: '28-kobe-shi', romaji: 'Kōbe-shi' },
  { pref: '33', prefix3: '331', kanji: '岡山市', id: '33-okayama-shi', romaji: 'Okayama-shi' },
  { pref: '34', prefix3: '341', kanji: '広島市', id: '34-hiroshima-shi', romaji: 'Hiroshima-shi' },
  { pref: '40', prefix3: null, jisMin: 40100, jisMax: 40129, kanji: '北九州市', id: '40-kitakyushu-shi', romaji: 'Kitakyūshū-shi' },
  { pref: '40', prefix3: null, jisMin: 40130, jisMax: 40159, kanji: '福岡市', id: '40-fukuoka-shi', romaji: 'Fukuoka-shi' },
  { pref: '43', prefix3: '431', kanji: '熊本市', id: '43-kumamoto-shi', romaji: 'Kumamoto-shi' }
];

export function normalizeKanji(str) {
  if (!str) return '';
  let s = str
    .trim()
    .replace(/ヶ/g, 'ケ')
    .replace(/ヵ/g, 'カ')
    .replace(/鰺/g, '鯵')
    .replace(/檜/g, '桧')
    .replace(/檮/g, '梼')
    .replace(/驒/g, '騨')
    .replace(/竈/g, '釜');
  if (s === '篠山市') s = '丹波篠山市';
  return s;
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

function findDesignatedCity(prefCode, jis, n03_003, n03_004) {
  if (prefCode === '13') return null;
  const jisNum = jis && /^\d{5}$/.test(jis) ? Number(jis) : null;
  for (const dc of DESIGNATED_CITIES) {
    if (dc.pref !== prefCode) continue;
    if (n03_003 === dc.kanji || n03_004 === dc.kanji || n03_004.startsWith(dc.kanji)) return dc;
    if (dc.prefix3 && jis.startsWith(dc.prefix3)) return dc;
    if (jisNum !== null && dc.jisMin && jisNum >= dc.jisMin && jisNum <= dc.jisMax) return dc;
  }
  return null;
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
    // Purge les anciennes bases IndexedDB (v1, v2, v6) contenant des polygones non fusionnés ou en Kanji
    for (const oldName of OLD_IDB_NAMES) {
      try { indexedDB.deleteDatabase(oldName); } catch {}
    }

    const resp = await fetch('./data/places_catalog.json?v=8', { cache: 'no-cache' });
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
    // Compatibilité ancien nom avant passage en ville (Fukuoka: Nakagawa-machi -> Nakagawa-shi)
    const nakagawaFukuoka = this.muniById.get('40-nakagawa-shi');
    if (nakagawaFukuoka) {
      this.muniByPrefAndKanji.set('40:那珂川町', nakagawaFukuoka);
    }
    // Homonyme Esashi-chō à Hokkaido : JIS 01514 (Esashi-gun, Sōya) vs JIS 01361 (Hiyama-gun)
    this.esashiSoya = this.muniById.get('01-esashi-kita-cho');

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

  /**
   * Résout n'importe quelle entité MLIT N03 vers sa municipalité traduite dans le catalogue complet (1 741 municipalités)
   */
  resolveN03Properties(p) {
    if (!p) return null;
    if (p.muniId && p.prefCode) {
      const known = this.muniById.get(p.muniId);
      return {
        muniId: p.muniId,
        prefCode: p.prefCode,
        romaji: known ? known.romaji : (p.romaji || p.kanji),
        kanji: known ? known.kanji : (p.kanji || p.romaji)
      };
    }

    const jis = String(p.N03_007 || p.code || p.id || '').trim();

    if (WARD_BY_JIS.has(jis)) {
      const w = WARD_BY_JIS.get(jis);
      return { muniId: w.id, prefCode: '13', romaji: w.romaji, kanji: w.kanji };
    }

    if (NORTHERN_TERRITORIES_BY_JIS.has(jis)) {
      return NORTHERN_TERRITORIES_BY_JIS.get(jis);
    }

    if (jis === '01514' && this.esashiSoya) {
      return { muniId: this.esashiSoya.id, prefCode: '01', romaji: this.esashiSoya.romaji, kanji: this.esashiSoya.kanji };
    }

    const prefKanji = (p.N03_001 || '').trim();
    const n03_003 = (p.N03_003 || '').trim();
    const n03_004 = (p.N03_004 || '').trim();
    const prefCode = PREF_KANJI_TO_CODE[prefKanji] || (jis.length >= 2 ? jis.slice(0, 2) : '');
    if (!prefCode) return null;

    // Si c'est un arrondissement d'une des 20 grandes villes désignées hors Tokyo -> fusionner sous la ville parente
    const designated = findDesignatedCity(prefCode, jis, n03_003, n03_004);
    if (designated) {
      return {
        muniId: designated.id,
        prefCode: designated.pref,
        romaji: designated.romaji,
        kanji: designated.kanji
      };
    }

    // Tokyo 23-ku par Kanji au cas où le code JIS soit absent
    if (prefCode === '13' && WARD_BY_KANJI.has(n03_004)) {
      const w = WARD_BY_KANJI.get(n03_004);
      return { muniId: w.id, prefCode: '13', romaji: w.romaji, kanji: w.kanji };
    }

    const targetKanji = (prefCode !== '13' && n03_003.endsWith('市')) ? n03_003 : (n03_004 || n03_003);
    if (!targetKanji || targetKanji.includes('所属未定')) return null;

    const known = this.muniByPrefAndKanji.get(`${prefCode}:${normalizeKanji(targetKanji)}`);
    if (known) {
      return {
        muniId: known.id,
        prefCode,
        romaji: known.romaji,
        kanji: known.kanji
      };
    }

    return {
      muniId: `${prefCode}-${jis || targetKanji}`,
      prefCode,
      romaji: targetKanji,
      kanji: targetKanji
    };
  }

  resolveTokyo23Properties(p) {
    if (!p) return null;
    if (p.muniId && WARD_BY_ID.has(p.muniId)) {
      const w = WARD_BY_ID.get(p.muniId);
      return { muniId: w.id, prefCode: '13', romaji: w.romaji, kanji: w.kanji };
    }
    const jis = String(p.N03_007 || p.code || p.id || '').trim();
    if (WARD_BY_JIS.has(jis)) {
      const w = WARD_BY_JIS.get(jis);
      return { muniId: w.id, prefCode: '13', romaji: w.romaji, kanji: w.kanji };
    }
    const kCand = (p.N03_004 || p.ward_ja || p.nam_ja || p.kanji || p.name_ja || '').trim();
    if (WARD_BY_KANJI.has(kCand)) {
      const w = WARD_BY_KANJI.get(kCand);
      return { muniId: w.id, prefCode: '13', romaji: w.romaji, kanji: w.kanji };
    }
    const enCand = foldText(p.ward_en || p.nam || p.name || '').replace(/\s*(ku|ward)$/, '');
    if (enCand) {
      const w = TOKYO_23_WARDS.find((x) => x.en === enCand);
      if (w) return { muniId: w.id, prefCode: '13', romaji: w.romaji, kanji: w.kanji };
    }
    return null;
  }

  isSameAsMunicipalityName(aliasStr, muniRomaji) {
    const cleanAlias = foldText(aliasStr).replace(/[^a-z0-9]/g, '');
    const baseMuni = String(muniRomaji || '')
      .replace(/\s*\(.*\)$/, '')
      .replace(/-(shi|ku|machi|chō|cho|mura|son)$/i, '');
    const cleanMuniBase = foldText(baseMuni).replace(/[^a-z0-9]/g, '');
    const cleanMuniFull = foldText(muniRomaji).replace(/[^a-z0-9]/g, '');
    return cleanAlias === cleanMuniBase || cleanAlias === cleanMuniFull;
  }

  searchPlaces(query) {
    const qRaw = (query || '').trim();
    if (!qRaw) return [];
    const qFold = foldText(qRaw);
    const qPhonetic = qFold.replace(/n([bp])/g, 'm$1');
    const results = [];
    const seenKeys = new Set();

    for (const al of this.aliases) {
      const alFold = foldText(al.alias);
      const alPhonetic = alFold.replace(/n([bp])/g, 'm$1');
      if (alFold.includes(qFold) || alPhonetic.includes(qPhonetic) || (al.kanji && al.kanji.includes(qRaw))) {
        const muni = this.muniById.get(al.municipalityId);
        if (muni && !this.isSameAsMunicipalityName(al.alias, muni.romaji)) {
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
    let prefGeo = await idbGet('prefectures_v7');
    let tokyo23Geo = await idbGet('tokyo23_v7');
    let muniGeo = await idbGet('municipalities_v7');

    if (!prefGeo || !tokyo23Geo) {
      onStatus?.('Chargement des cartes Japon & Tokyo…');
      const [fetchedPref, fetchedTokyo] = await Promise.all([
        prefGeo ? Promise.resolve(prefGeo) : this.fetchPrefecturesLayer(),
        tokyo23Geo ? Promise.resolve(tokyo23Geo) : this.fetchTokyo23Layer()
      ]);

      if (fetchedPref && !prefGeo) {
        prefGeo = fetchedPref;
        await idbSet('prefectures_v7', prefGeo);
      }
      if (fetchedTokyo && !tokyo23Geo) {
        tokyo23Geo = fetchedTokyo;
        await idbSet('tokyo23_v7', tokyo23Geo);
      }
    }

    onFastLayersReady?.({ prefecturesGeoJSON: prefGeo, tokyo23GeoJSON: tokyo23Geo });

    if (!muniGeo) {
      onStatus?.('Préparation des 1 741 municipalités du Japon…');
      muniGeo = await this.fetchAllMunicipalitiesLayer();
      if (muniGeo?.features?.length) {
        await idbSet('municipalities_v7', muniGeo);
      }
    }

    if ((!tokyo23Geo || !tokyo23Geo.features?.length) && muniGeo) {
      tokyo23Geo = this.extractTokyo23FromGeoJSON(muniGeo);
      if (tokyo23Geo?.features?.length) {
        await idbSet('tokyo23_v7', tokyo23Geo);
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
    // 1. TopoJSON haute précision (fusionne les îles/berges internes de chaque arrondissement sans coutures)
    for (const url of TOKYO_TOPO_URLS) {
      const rawTopo = await tryFetchJSON(url);
      if (rawTopo?.type === 'Topology') {
        const fc = decodeTopologyAndMergeGroups(rawTopo, (p) => this.resolveTokyo23Properties(p));
        if (fc.features.length >= 20) return fc;
      }
    }

    const dynTopo = await discoverSmriPath(/\/topojson\/s0001\/N03-.*_13_.*\.json$/);
    if (dynTopo) {
      const rawTopo = await tryFetchJSON(`https://cdn.jsdelivr.net/gh/smartnews-smri/japan-topography@main${dynTopo}`);
      if (rawTopo?.type === 'Topology') {
        const fc = decodeTopologyAndMergeGroups(rawTopo, (p) => this.resolveTokyo23Properties(p));
        if (fc.features.length >= 20) return fc;
      }
    }

    // 2. Fallback GeoJSON
    for (const url of TOKYO_GEO_URLS) {
      const rawGeo = await tryFetchJSON(url);
      if (rawGeo?.features?.length) {
        const fc = this.extractTokyo23FromGeoJSON(rawGeo);
        if (fc.features.length >= 20) return fc;
      }
    }
    return null;
  }

  async fetchAllMunicipalitiesLayer() {
    // 1. Priorité au TopoJSON officiel : fusion topologique exacte des arcs partagés entre arrondissements
    //    (zéro ligne intérieure dans Yokohama, Kawasaki, Osaka, Nagoya, Kyoto, Kobe, Sapporo, Fukuoka...)
    for (const url of MUNI_TOPO_URLS) {
      const rawTopo = await tryFetchJSON(url);
      if (rawTopo?.type === 'Topology') {
        const fc = decodeTopologyAndMergeGroups(rawTopo, (p) => this.resolveN03Properties(p));
        if (fc.features.length > 1000) return fc;
      }
    }

    const dynTopo = await discoverSmriPath(/\/topojson\/s0010\/N03-[0-9]+_[0-9]+\.json$/);
    if (dynTopo) {
      const rawTopo = await tryFetchJSON(`https://cdn.jsdelivr.net/gh/smartnews-smri/japan-topography@main${dynTopo}`);
      if (rawTopo?.type === 'Topology') {
        const fc = decodeTopologyAndMergeGroups(rawTopo, (p) => this.resolveN03Properties(p));
        if (fc.features.length > 1000) return fc;
      }
    }

    // 2. Fallback GeoJSON (pré-construit par GitHub Action ou CDN)
    for (const url of MUNI_GEO_URLS) {
      const rawGeo = await tryFetchJSON(url);
      if (rawGeo?.features?.length) {
        return this.normalizeAndDissolveGeoJSON(rawGeo);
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

  extractTokyo23FromGeoJSON(rawGeo) {
    const grouped = new Map();
    for (const feat of (rawGeo.features || [])) {
      if (!feat.geometry) continue;
      const info = this.resolveTokyo23Properties(feat.properties || {});
      if (!info) continue;
      if (!grouped.has(info.muniId)) {
        grouped.set(info.muniId, { ...info, polygons: [] });
      }
      pushGeometryPolygons(grouped.get(info.muniId).polygons, feat.geometry);
    }

    const features = [];
    for (const entry of grouped.values()) {
      if (!entry.polygons.length) continue;
      const dissolved = dissolvePolygonsHalfEdge(entry.polygons, 5);
      features.push({
        type: 'Feature',
        properties: {
          muniId: entry.muniId,
          prefCode: '13',
          romaji: entry.romaji,
          kanji: entry.kanji
        },
        geometry: dissolved.length === 1
          ? { type: 'Polygon', coordinates: dissolved[0] }
          : { type: 'MultiPolygon', coordinates: dissolved }
      });
    }
    return { type: 'FeatureCollection', features };
  }

  normalizeAndDissolveGeoJSON(rawGeo) {
    const grouped = new Map();
    for (const feat of (rawGeo.features || [])) {
      if (!feat.geometry) continue;
      const info = this.resolveN03Properties(feat.properties || {});
      if (!info) continue;
      if (!grouped.has(info.muniId)) {
        grouped.set(info.muniId, { ...info, polygons: [] });
      }
      pushGeometryPolygons(grouped.get(info.muniId).polygons, feat.geometry);
    }

    const features = [];
    for (const entry of grouped.values()) {
      if (!entry.polygons.length) continue;
      const dissolved = entry.polygons.length === 1
        ? entry.polygons
        : dissolvePolygonsHalfEdge(entry.polygons, 5);
      features.push({
        type: 'Feature',
        properties: {
          muniId: entry.muniId,
          prefCode: entry.prefCode,
          romaji: entry.romaji,
          kanji: entry.kanji
        },
        geometry: dissolved.length === 1
          ? { type: 'Polygon', coordinates: dissolved[0] }
          : { type: 'MultiPolygon', coordinates: dissolved }
      });
    }
    return { type: 'FeatureCollection', features };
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
// DÉCODEUR TOPOJSON NATIF & DISSOLUTION TOPOLOGIQUE DES ARRONDISSEMENTS
// ============================================================================

function signedAreaFloat(pts) {
  let s = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    s += pts[i][0] * pts[i + 1][1] - pts[i + 1][0] * pts[i][1];
  }
  return s / 2;
}

/**
 * Décode une topologie TopoJSON en regroupant les géométries ayant le même `muniId`
 * et en supprimant tous les arcs intérieurs partagés entre arrondissements d'une même ville.
 */
function decodeTopologyAndMergeGroups(topo, resolvePropsFn) {
  const tf = topo.transform;
  const sx = tf ? tf.scale[0] : 1;
  const sy = tf ? tf.scale[1] : 1;
  const tx = tf ? tf.translate[0] : 0;
  const ty = tf ? tf.translate[1] : 0;

  const rawArcsQ = new Array(topo.arcs.length);
  const rawArcsF = new Array(topo.arcs.length);

  for (let aIdx = 0; aIdx < topo.arcs.length; aIdx++) {
    const arc = topo.arcs[aIdx];
    let qx = 0;
    let qy = 0;
    const qPts = new Array(arc.length);
    const fPts = new Array(arc.length);
    for (let i = 0; i < arc.length; i++) {
      const pt = arc[i];
      if (tf) {
        qx += pt[0];
        qy += pt[1];
        qPts[i] = `${qx},${qy}`;
        fPts[i] = [qx * sx + tx, qy * sy + ty];
      } else {
        qPts[i] = `${Math.round(pt[0] * 1e6)},${Math.round(pt[1] * 1e6)}`;
        fPts[i] = [pt[0], pt[1]];
      }
    }
    rawArcsQ[aIdx] = qPts;
    rawArcsF[aIdx] = fPts;
  }

  const getArcF = (idx) => (idx >= 0 ? rawArcsF[idx] : rawArcsF[~idx].slice().reverse());
  const getArcQ = (idx) => (idx >= 0 ? rawArcsQ[idx] : rawArcsQ[~idx].slice().reverse());

  const decodeRingF = (arcIndices) => {
    const pts = [];
    for (let i = 0; i < arcIndices.length; i++) {
      const seg = getArcF(arcIndices[i]);
      if (i === 0) {
        for (let j = 0; j < seg.length; j++) pts.push(seg[j]);
      } else {
        for (let j = 1; j < seg.length; j++) pts.push(seg[j]);
      }
    }
    return pts;
  };

  const objKey = Object.keys(topo.objects || {})[0];
  if (!objKey) return { type: 'FeatureCollection', features: [] };
  const geoms = topo.objects[objKey].geometries || [];

  const grouped = new Map();
  for (const g of geoms) {
    if (g.type !== 'Polygon' && g.type !== 'MultiPolygon') continue;
    const info = resolvePropsFn(g.properties || {});
    if (!info) continue;
    if (!grouped.has(info.muniId)) {
      grouped.set(info.muniId, { ...info, polyArcs: [] });
    }
    const entry = grouped.get(info.muniId);
    if (g.type === 'Polygon') {
      entry.polyArcs.push(g.arcs);
    } else {
      for (const pa of g.arcs) entry.polyArcs.push(pa);
    }
  }

  const features = [];
  for (const entry of grouped.values()) {
    const polyArcsList = entry.polyArcs;
    let geometry = null;

    if (polyArcsList.length === 1) {
      const ringsF = [];
      for (const ringArcs of polyArcsList[0]) {
        const pts = decodeRingF(ringArcs);
        if (pts.length >= 4) ringsF.push(pts);
      }
      if (ringsF.length > 0) {
        geometry = { type: 'Polygon', coordinates: ringsF };
      }
    } else {
      // Plusieurs polygones (ex: les 18 arrondissements de Yokohama, 7 de Kawasaki, 24 d'Osaka...)
      const arcUsage = new Map();
      const directedArcs = [];

      for (const polyRings of polyArcsList) {
        for (let rIdx = 0; rIdx < polyRings.length; rIdx++) {
          const ringArcs = polyRings[rIdx];
          if (!ringArcs || ringArcs.length === 0) continue;
          const ptsF = decodeRingF(ringArcs);
          if (ptsF.length < 4) continue;
          const area = signedAreaFloat(ptsF);
          if (Math.abs(area) < 1e-13) continue;

          let normArcs = ringArcs;
          if ((rIdx === 0 && area < 0) || (rIdx > 0 && area > 0)) {
            normArcs = new Array(ringArcs.length);
            for (let i = 0; i < ringArcs.length; i++) {
              normArcs[i] = ~ringArcs[ringArcs.length - 1 - i];
            }
          }

          for (let i = 0; i < normArcs.length; i++) {
            const a = normArcs[i];
            const canon = a >= 0 ? a : ~a;
            arcUsage.set(canon, (arcUsage.get(canon) || 0) + 1);
            directedArcs.push(a);
          }
        }
      }

      // Les arcs utilisés 2 fois sont les frontières internes entre deux arrondissements -> éliminés !
      const surviving = directedArcs.filter((a) => arcUsage.get(a >= 0 ? a : ~a) === 1);

      const outgoing = new Map();
      const arcData = new Array(surviving.length);
      for (let k = 0; k < surviving.length; k++) {
        const a = surviving[k];
        const qSeg = getArcQ(a);
        const fSeg = getArcF(a);
        const u = qSeg[0];
        const v = qSeg[qSeg.length - 1];
        arcData[k] = { u, v, fSeg };
        if (!outgoing.has(u)) outgoing.set(u, []);
        outgoing.get(u).push(k);
      }

      const ringsFAll = [];
      while (outgoing.size > 0) {
        const startU = outgoing.keys().next().value;
        const kList = outgoing.get(startU);
        const firstK = kList.pop();
        if (kList.length === 0) outgoing.delete(startU);

        let { v: currV, fSeg: firstF } = arcData[firstK];
        const ringPtsF = firstF.slice();
        let prevDirPt = firstF.length >= 2 ? firstF[firstF.length - 2] : firstF[0];

        let guard = 0;
        while (currV !== startU && guard < 150000) {
          guard++;
          const candKs = outgoing.get(currV);
          if (!candKs || candKs.length === 0) break;

          let nextK;
          if (candKs.length === 1) {
            nextK = candKs.pop();
            outgoing.delete(currV);
          } else {
            const currPt = ringPtsF[ringPtsF.length - 1];
            const inAng = Math.atan2(prevDirPt[1] - currPt[1], prevDirPt[0] - currPt[0]);
            let bestIdx = 0;
            let bestDelta = Infinity;
            for (let ci = 0; ci < candKs.length; ci++) {
              const cf = arcData[candKs[ci]].fSeg;
              const nxtPt = cf.length >= 2 ? cf[1] : cf[cf.length - 1];
              const outAng = Math.atan2(nxtPt[1] - currPt[1], nxtPt[0] - currPt[0]);
              let delta = (inAng - outAng) % (2 * Math.PI);
              if (delta < 0) delta += 2 * Math.PI;
              if (delta < bestDelta) {
                bestDelta = delta;
                bestIdx = ci;
              }
            }
            nextK = candKs.splice(bestIdx, 1)[0];
            if (candKs.length === 0) outgoing.delete(currV);
          }

          const nextData = arcData[nextK];
          const nf = nextData.fSeg;
          for (let j = 1; j < nf.length; j++) ringPtsF.push(nf[j]);
          prevDirPt = nf.length >= 2 ? nf[nf.length - 2] : ringPtsF[ringPtsF.length - 2];
          currV = nextData.v;
        }

        if (ringPtsF.length >= 4) {
          const firstPt = ringPtsF[0];
          const lastPt = ringPtsF[ringPtsF.length - 1];
          if (firstPt[0] !== lastPt[0] || firstPt[1] !== lastPt[1]) {
            ringPtsF.push([firstPt[0], firstPt[1]]);
          }
          ringsFAll.push(ringPtsF);
        }
      }

      const outers = [];
      const holes = [];
      for (const r of ringsFAll) {
        if (signedAreaFloat(r) >= 0) outers.push([r]);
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

      if (outers.length > 0) {
        geometry = outers.length === 1
          ? { type: 'Polygon', coordinates: outers[0] }
          : { type: 'MultiPolygon', coordinates: outers };
      } else {
        // Fallback sécurisé si topologie atypique
        const rawPolys = [];
        for (const polyRings of polyArcsList) {
          const rf = polyRings.map(decodeRingF).filter((r) => r.length >= 4);
          if (rf.length > 0) rawPolys.push(rf);
        }
        if (rawPolys.length > 0) {
          geometry = rawPolys.length === 1
            ? { type: 'Polygon', coordinates: rawPolys[0] }
            : { type: 'MultiPolygon', coordinates: rawPolys };
        }
      }
    }

    if (geometry) {
      features.push({
        type: 'Feature',
        properties: {
          muniId: entry.muniId,
          prefCode: entry.prefCode,
          romaji: entry.romaji,
          kanji: entry.kanji
        },
        geometry
      });
    }
  }

  return { type: 'FeatureCollection', features };
}

// Fallback Half-Edge Dissolution pour sources GeoJSON
function dissolvePolygonsHalfEdge(polyCoordsList, decimals = 5) {
  const qkey = (pt) => `${pt[0].toFixed(decimals)},${pt[1].toFixed(decimals)}`;
  const coordsByKey = new Map();
  const edgeBalance = new Map();

  for (const rings of polyCoordsList) {
    for (let rIdx = 0; rIdx < rings.length; rIdx++) {
      const rawRing = rings[rIdx];
      if (!rawRing || rawRing.length < 4) continue;
      const pts = rawRing.slice();
      if (qkey(pts[0]) !== qkey(pts[pts.length - 1])) pts.push(pts[0]);
      const area = signedAreaFloat(pts);
      if (Math.abs(area) < 1e-13) continue;
      if ((rIdx === 0 && area < 0) || (rIdx > 0 && area > 0)) pts.reverse();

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

    while (currV !== startU && guard < 200000) {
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
    if (signedAreaFloat(r) >= 0) outers.push([r]);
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
