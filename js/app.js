/**
 * Tabi v8 — Contrôleur Principal Multiplateforme (iPhone, iPad, Mac)
 */

import {
  loadGitHubConfig,
  saveGitHubConfig,
  clearGitHubConfig,
  isGitHubConfigured,
  syncWithGitHub
} from './github-sync.js?v=9';
import { GeoCatalog, foldText } from './geodata.js?v=9';
import { JapanMapController } from './map.js?v=9';

const LOCAL_DB_KEY = 'tabi_local_database_v1';

// Cycle en 1 clic sur le bouton de découpage : Auto → 47 préfectures → Villes & 23-ku
const LAYER_CYCLE = [
  { mode: 'auto', label: 'Auto' },
  { mode: 'prefectures', label: '47 préfectures' },
  { mode: 'municipalities', label: 'Villes & 23-ku' }
];

const state = {
  db: loadLocalDatabase(),
  mapScope: 'japan', // 'japan' | 'tokyo23'
  layerModeIndex: 0,
  filters: {
    year: null,
    month: null,
    context: null,
    onlyCamera: false,
    companion: null,
    journalQuery: '',
    prefSearch: ''
  },
  selection: null,
  highlightedVisitId: null,
  isSyncing: false,
  syncQueued: false,
  lastAutoSyncAt: 0,
  form: {
    editingId: null,
    municipalityIds: [],
    experienceLevel: 'visited',
    contextTag: 'perso',
    companions: new Set(['Solo'])
  }
};

const geo = new GeoCatalog();
let mapCtrl = null;

function emptyDatabase() {
  return {
    schemaVersion: 2,
    knownCompanions: ['Solo'],
    archivedCompanions: [],
    companionArchiveState: {},
    deletedIds: {},
    visits: []
  };
}

function loadLocalDatabase() {
  try {
    const raw = localStorage.getItem(LOCAL_DB_KEY);
    if (!raw) return emptyDatabase();
    const parsed = JSON.parse(raw);
    return {
      schemaVersion: parsed.schemaVersion || 2,
      knownCompanions: Array.isArray(parsed.knownCompanions) && parsed.knownCompanions.length
        ? parsed.knownCompanions
        : ['Solo'],
      archivedCompanions: Array.isArray(parsed.archivedCompanions)
        ? parsed.archivedCompanions
        : [],
      companionArchiveState: parsed.companionArchiveState && typeof parsed.companionArchiveState === 'object'
        ? parsed.companionArchiveState
        : {},
      deletedIds: parsed.deletedIds && typeof parsed.deletedIds === 'object'
        ? parsed.deletedIds
        : {},
      visits: Array.isArray(parsed.visits) ? parsed.visits : []
    };
  } catch {
    return emptyDatabase();
  }
}

function saveLocalDatabase() {
  localStorage.setItem(LOCAL_DB_KEY, JSON.stringify(state.db));
}

function generateUUID() {
  if (crypto?.randomUUID) return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

/**
 * Garantit un horodatage strictement croissant même si une visite importée avait une date future
 */
function nextMonotonicISO(previousISO) {
  const prevMs = Date.parse(previousISO || 0) || 0;
  const nextMs = Math.max(Date.now(), prevMs + 1);
  return new Date(nextMs).toISOString();
}

// MARK: - Gestion de l'archivage des accompagnants

function getArchivedCompanionsSet() {
  const set = new Set(state.db.archivedCompanions || []);
  const meta = state.db.companionArchiveState || {};
  for (const [name, info] of Object.entries(meta)) {
    if (info && typeof info === 'object') {
      if (info.archived) set.add(name);
      else set.delete(name);
    }
  }
  set.delete('Solo');
  return set;
}

function setCompanionArchived(name, shouldArchive) {
  if (!name || name === 'Solo') return;
  if (!state.db.companionArchiveState || typeof state.db.companionArchiveState !== 'object') {
    state.db.companionArchiveState = {};
  }
  const prevTime = state.db.companionArchiveState[name]?.updatedAt;
  state.db.companionArchiveState[name] = {
    archived: Boolean(shouldArchive),
    updatedAt: nextMonotonicISO(prevTime)
  };
  state.db.archivedCompanions = Array.from(getArchivedCompanionsSet())
    .sort((a, b) => a.localeCompare(b, 'fr'));

  saveLocalDatabase();
  refreshDynamicFilterOptions();
  renderSettingsCompanions();
  if (!document.getElementById('modal-visit').classList.contains('hidden')) {
    renderCompanionPills();
  }
  if (isGitHubConfigured()) {
    triggerSync(false);
  }
}

function renderSettingsCompanions() {
  const wrap = document.getElementById('settings-companions-list');
  if (!wrap) return;
  wrap.innerHTML = '';

  const allKnown = new Set(state.db.knownCompanions || []);
  for (const v of activeVisits()) {
    (v.companions || []).forEach((c) => c && allKnown.add(c));
  }
  allKnown.delete('Solo');

  const sorted = Array.from(allKnown).sort((a, b) => a.localeCompare(b, 'fr'));
  if (!sorted.length) {
    wrap.innerHTML = '<span class="field-hint">Aucun accompagnant enregistré pour le moment.</span>';
    return;
  }

  const archivedSet = getArchivedCompanionsSet();
  for (const person of sorted) {
    const isArch = archivedSet.has(person);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `comp-pill${isArch ? ' archived' : ''}`;
    btn.textContent = person;
    btn.title = isArch ? 'Cliquer pour réafficher dans les nouvelles visites' : 'Cliquer pour archiver';
    btn.addEventListener('click', () => {
      setCompanionArchived(person, !isArch);
    });
    wrap.appendChild(btn);
  }
}

// MARK: - Initialisation

async function init() {
  if ('serviceWorker' in navigator) {
    const hadController = Boolean(navigator.serviceWorker.controller);
    let refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hadController && !refreshing) {
        refreshing = true;
        window.location.reload();
      }
    });
    navigator.serviceWorker.register('./sw.js?v=9').then((reg) => {
      reg.update().catch(() => {});
    }).catch(() => {});
  }

  await geo.loadCatalog();

  mapCtrl = new JapanMapController({
    containerId: 'japan-map',
    geoCatalog: geo,
    onSelectPlace: (sel) => selectPlace(sel, false),
    onClearHighlight: () => {
      state.highlightedVisitId = null;
      renderFocusedVisitCard();
      renderJournal(filteredVisits());
    }
  });

  bindEvents();
  refreshDynamicFilterOptions();
  renderAll();

  await loadAndAttachMapLayers();

  if (isGitHubConfigured()) {
    triggerSync(false);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && isGitHubConfigured()) {
      if (Date.now() - state.lastAutoSyncAt > 10000) {
        triggerSync(false);
      }
    }
  });
  window.addEventListener('online', () => {
    if (isGitHubConfigured()) triggerSync(false);
  });
}

async function loadAndAttachMapLayers() {
  const pill = document.getElementById('map-loading-pill');
  const pillText = document.getElementById('map-loading-text');
  try {
    const layers = await geo.loadMapLayers({
      onStatus: (msg) => {
        pill.classList.remove('hidden');
        pillText.textContent = msg;
      },
      onFastLayersReady: (fastLayers) => {
        mapCtrl.setFastLayers(fastLayers);
        renderAll();
      }
    });
    mapCtrl.setGeoJSON(layers);
    renderAll();
  } finally {
    pill.classList.add('hidden');
  }
}

// MARK: - Calculs des visites filtrées & statuts géographiques

function activeVisits() {
  const deletedMap = state.db.deletedIds || {};
  return state.db.visits
    .filter((v) => !v.isDeleted && !deletedMap[v.id])
    .sort((a, b) => (a.startDate < b.startDate ? 1 : a.startDate > b.startDate ? -1 : 0));
}

function filteredVisits() {
  return activeVisits().filter((v) => {
    const yr = v.startDate ? Number(v.startDate.slice(0, 4)) : null;
    const mo = v.startDate ? Number(v.startDate.slice(5, 7)) : null;

    if (state.filters.year && yr !== state.filters.year) return false;
    if (state.filters.month && mo !== state.filters.month) return false;
    if (state.filters.context && v.contextTag !== state.filters.context) return false;
    if (state.filters.onlyCamera && !v.hasCameraPhotos) return false;
    if (state.filters.companion && !(v.companions || []).includes(state.filters.companion)) return false;
    return true;
  });
}

function computeGeoAggregates(visits) {
  const prefStatuses = new Map();
  const muniStatuses = new Map();
  const prefCounts = new Map();
  const muniCounts = new Map();

  const upgrade = (map, key, level) => {
    const cur = map.get(key);
    if (!cur || (cur === 'transit' && level === 'visited')) {
      map.set(key, level);
    }
  };

  for (const v of visits) {
    const level = v.experienceLevel === 'transit' ? 'transit' : 'visited';
    const prefsInVisit = new Set(v.prefectureCodes || []);

    for (const muniId of (v.municipalityIds || [])) {
      upgrade(muniStatuses, muniId, level);
      muniCounts.set(muniId, (muniCounts.get(muniId) || 0) + 1);
      const pCode = String(muniId).slice(0, 2);
      if (pCode.length === 2) prefsInVisit.add(pCode);
    }

    for (const pCode of prefsInVisit) {
      upgrade(prefStatuses, pCode, level);
      prefCounts.set(pCode, (prefCounts.get(pCode) || 0) + 1);
    }
  }

  return { prefStatuses, muniStatuses, prefCounts, muniCounts };
}

// MARK: - Rendu Global

function renderAll() {
  const visits = filteredVisits();
  const agg = computeGeoAggregates(visits);

  renderStats(visits, agg);
  renderPrefectureList(agg);
  renderJournal(visits);
  renderInspector(visits);
  renderFocusedVisitCard();

  if (mapCtrl) {
    mapCtrl.updateStatuses({
      ...agg,
      selection: state.selection
    });
  }

  updateFilterChipsUI();
  updateMapScopeUI();
  updateSyncIndicator();
}

function renderStats(visits, { prefStatuses, muniStatuses }) {
  let visitedPrefs = 0;
  let transitPrefs = 0;
  for (const st of prefStatuses.values()) {
    if (st === 'visited') visitedPrefs++;
    else if (st === 'transit') transitPrefs++;
  }

  let tokyoWardsVisited = 0;
  for (const [mId, st] of muniStatuses.entries()) {
    if (mId.startsWith('13-') && mId.endsWith('-ku') && st === 'visited') {
      tokyoWardsVisited++;
    }
  }

  const prefPct = Math.round((visitedPrefs / 47) * 100);
  const tokyoPct = Math.round((tokyoWardsVisited / 23) * 100);

  document.getElementById('stat-pref-visited').textContent = visitedPrefs;
  document.getElementById('stat-pref-pct').textContent = `${prefPct}%`;
  document.getElementById('bar-pref').style.width = `${prefPct}%`;
  document.getElementById('stat-pref-transit').textContent =
    transitPrefs > 0 ? `+ ${transitPrefs} traversée${transitPrefs > 1 ? 's' : ''}` : 'Visitées';

  document.getElementById('stat-tokyo-visited').textContent = tokyoWardsVisited;
  document.getElementById('stat-tokyo-pct').textContent = `${tokyoPct}%`;
  document.getElementById('bar-tokyo').style.width = `${tokyoPct}%`;
  document.getElementById('stat-muni-total').textContent =
    `${muniStatuses.size} ville${muniStatuses.size > 1 ? 's' : ''} / ku au total`;

  document.getElementById('m-stat-pref').textContent = visitedPrefs;
  document.getElementById('m-stat-tokyo').textContent = tokyoWardsVisited;
  document.getElementById('m-stat-visits').textContent = visits.length;
}

function renderPrefectureList({ prefStatuses, prefCounts }) {
  const container = document.getElementById('prefecture-list');
  const q = foldText(state.filters.prefSearch);
  container.innerHTML = '';

  let currentRegion = null;

  for (const p of geo.prefectures) {
    if (q && !foldText(p.romaji).includes(q) && !p.kanji.includes(state.filters.prefSearch) && !foldText(p.region).includes(q)) {
      continue;
    }

    if (p.region !== currentRegion) {
      currentRegion = p.region;
      const rh = document.createElement('div');
      rh.className = 'region-header';
      rh.textContent = currentRegion;
      container.appendChild(rh);
    }

    const st = prefStatuses.get(p.code);
    const count = prefCounts.get(p.code) || 0;
    const isSelected = state.selection?.type === 'prefecture' && state.selection?.id === p.code;

    const row = document.createElement('div');
    row.className = `pref-row${st === 'visited' ? ' is-visited' : ''}${isSelected ? ' selected' : ''}`;
    const dotClass = st === 'visited' ? 'dot-visited' : (st === 'transit' ? 'dot-transit' : '');

    row.innerHTML = `
      <div class="pref-row-left">
        <span class="dot ${dotClass}"></span>
        <div>
          <span class="pref-romaji">${escapeHTML(p.romaji)}</span>
          <span class="pref-kanji">${escapeHTML(p.kanji)}</span>
        </div>
      </div>
      ${count > 0 ? `<span class="pref-count-badge">${count}</span>` : ''}
    `;

    row.addEventListener('click', () => {
      if (state.mapScope !== 'japan') {
        switchMapScope('japan');
      }
      switchMobileTab('map');
      selectPlace({ type: 'prefecture', id: p.code }, true);
    });
    container.appendChild(row);
  }
}

function parseSearchDateToISO(rawQuery) {
  const clean = (rawQuery || '').trim();
  const frMatch = clean.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/);
  if (frMatch) {
    const dd = frMatch[1].padStart(2, '0');
    const mm = frMatch[2].padStart(2, '0');
    const yyyy = frMatch[3];
    return `${yyyy}-${mm}-${dd}`;
  }
  const isoMatch = clean.match(/^(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})$/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}-${isoMatch[3].padStart(2, '0')}`;
  }
  return null;
}

function visitMatchesDateQuery(v, qFold, rawQuery) {
  const startISO = v.startDate || '';
  const endISO = v.endDate || startISO;
  if (!startISO) return false;

  const targetISO = parseSearchDateToISO(rawQuery);
  if (targetISO && targetISO >= startISO && targetISO <= endISO) {
    return true;
  }

  const formatted = formatVisitDate(v.startDate, v.endDate).toLowerCase();
  const normQuery = qFold.replace(/[\-.]/g, '/');
  const shortDates = [v.startDate, v.endDate].filter(Boolean).map((iso) => {
    const p = iso.split('-');
    if (p.length !== 3) return iso;
    return `${p[2]}/${p[1]}/${p[0]} ${Number(p[2])}/${Number(p[1])}/${p[0]}`;
  }).join(' ');

  return (
    formatted.includes(normQuery) ||
    shortDates.includes(normQuery) ||
    startISO.includes(qFold) ||
    (v.endDate || '').includes(qFold)
  );
}

function renderJournal(visits) {
  const rawQ = state.filters.journalQuery || '';
  const q = foldText(rawQ);
  const matching = !q ? visits : visits.filter((v) => {
    const munisTxt = (v.municipalityIds || []).map((id) => geo.municipalityFullDisplay(id)).join(' ');
    const compsTxt = (v.companions || []).join(' ');
    return (
      foldText(v.areaDetail).includes(q) ||
      foldText(v.note).includes(q) ||
      foldText(munisTxt).includes(q) ||
      foldText(compsTxt).includes(q) ||
      visitMatchesDateQuery(v, q, rawQ)
    );
  });

  const listEl = document.getElementById('global-visits-list');
  renderVisitCardsInto(listEl, matching, 'Aucune visite enregistrée pour le moment.');
}

function renderInspector(visits) {
  const desktopInsp = document.getElementById('place-inspector');
  const desktopJournal = document.getElementById('global-journal');
  const mobileSheet = document.getElementById('mobile-place-sheet');

  if (!state.selection) {
    desktopInsp.classList.add('hidden');
    desktopJournal.classList.remove('hidden');
    mobileSheet.classList.add('hidden');
    return;
  }

  desktopInsp.classList.remove('hidden');
  desktopJournal.classList.add('hidden');
  if (window.innerWidth <= 960 && document.getElementById('panel-map').classList.contains('active-mobile-tab')) {
    mobileSheet.classList.remove('hidden');
  }

  const sel = state.selection;
  let overline = '';
  let title = '';
  let subset = [];

  if (sel.type === 'prefecture') {
    const p = geo.prefByCode.get(sel.id);
    overline = p ? `PRÉFECTURE · ${p.region.toUpperCase()}` : 'PRÉFECTURE';
    title = geo.prefectureDisplay(sel.id);
    subset = visits.filter((v) =>
      (v.prefectureCodes || []).includes(sel.id) ||
      (v.municipalityIds || []).some((m) => m.startsWith(`${sel.id}-`))
    );
  } else {
    const prefCode = String(sel.id).slice(0, 2);
    const p = geo.prefByCode.get(prefCode);
    overline = p ? `${p.romaji.toUpperCase()} (${p.kanji})` : 'MUNICIPALITÉ';
    title = geo.municipalityFullDisplay(sel.id);
    subset = visits.filter((v) => (v.municipalityIds || []).includes(sel.id));
  }

  const subTxt = `${subset.length} visite${subset.length > 1 ? 's' : ''} enregistrée${subset.length > 1 ? 's' : ''}`;

  document.getElementById('insp-overline').textContent = overline;
  document.getElementById('insp-title').textContent = title;
  document.getElementById('insp-subtitle').textContent = subTxt;
  renderVisitCardsInto(
    document.getElementById('inspector-visits-list'),
    subset,
    'Aucun passage noté ici avec les filtres actuels.'
  );

  document.getElementById('m-insp-overline').textContent = overline;
  document.getElementById('m-insp-title').textContent = title;
  document.getElementById('m-insp-subtitle').textContent = subTxt;
  renderVisitCardsInto(
    document.getElementById('m-inspector-visits-list'),
    subset,
    'Aucun passage noté ici.'
  );
}

function renderVisitCardsInto(container, visits, emptyText) {
  container.innerHTML = '';
  if (!visits.length) {
    container.innerHTML = `<div class="empty-state"><p>${escapeHTML(emptyText)}</p></div>`;
    return;
  }

  const cameraSvg = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" title="Photos prises à l’appareil photo"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/></svg>';
  const pencilSvg = '<svg width="12.5" height="12.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/></svg>';

  for (const v of visits) {
    const card = document.createElement('div');
    const isHighlighted = state.highlightedVisitId === v.id;
    card.className = `visit-card${isHighlighted ? ' is-highlighted' : ''}`;

    const dateTxt = formatVisitDate(v.startDate, v.endDate);
    const expBadge = v.experienceLevel === 'transit'
      ? '<span class="badge badge-transit">Traversé</span>'
      : '<span class="badge badge-visited">Visité</span>';
    const ctxBadge = v.contextTag === 'pro'
      ? '<span class="badge badge-pro">Pro</span>'
      : '<span class="badge badge-perso">Perso</span>';
    const camIcon = v.hasCameraPhotos ? `<span style="color:var(--vermilion);display:inline-flex">${cameraSvg}</span>` : '';

    const munisLabel = (v.municipalityIds || [])
      .map((id) => {
        const pCode = String(id).slice(0, 2);
        const pName = geo.prefByCode.get(pCode)?.romaji;
        return pName ? `${geo.municipalityDisplay(id)} (${pName})` : geo.municipalityDisplay(id);
      })
      .join(' · ');

    const companionsHTML = (v.companions || [])
      .map((c) => `<span class="companion-mini-pill">${escapeHTML(c)}</span>`)
      .join('');

    card.innerHTML = `
      <div class="vc-top">
        <span class="vc-date">${escapeHTML(dateTxt)}</span>
        <div class="vc-badges">${camIcon}${ctxBadge}${expBadge}</div>
      </div>
      ${v.areaDetail ? `<div class="vc-area">${escapeHTML(v.areaDetail)}</div>` : ''}
      <div class="vc-munis">${escapeHTML(munisLabel)}</div>
      ${v.note ? `<div class="vc-note">${escapeHTML(v.note)}</div>` : ''}
      <div class="vc-footer">
        <div class="vc-companions">${companionsHTML}</div>
        <button type="button" class="vc-edit-btn" title="Modifier la visite" aria-label="Modifier la visite">${pencilSvg}</button>
      </div>
    `;

    card.querySelector('.vc-edit-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      openVisitModal(v);
    });

    card.addEventListener('click', () => focusVisitOnMap(v));
    container.appendChild(card);
  }
}

function renderFocusedVisitCard() {
  const el = document.getElementById('map-focused-visit');
  if (!el) return;

  const v = state.highlightedVisitId
    ? activeVisits().find((item) => item.id === state.highlightedVisitId)
    : null;

  if (!v) {
    el.classList.add('hidden');
    el.innerHTML = '';
    return;
  }

  const cameraSvg = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" title="Photos prises à l’appareil photo"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/></svg>';
  const pencilSvg = '<svg width="12.5" height="12.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/></svg>';

  const dateTxt = formatVisitDate(v.startDate, v.endDate);
  const expBadge = v.experienceLevel === 'transit'
    ? '<span class="badge badge-transit">Traversé</span>'
    : '<span class="badge badge-visited">Visité</span>';
  const ctxBadge = v.contextTag === 'pro'
    ? '<span class="badge badge-pro">Pro</span>'
    : '<span class="badge badge-perso">Perso</span>';
  const camIcon = v.hasCameraPhotos ? `<span style="color:var(--vermilion);display:inline-flex">${cameraSvg}</span>` : '';

  const munisLabel = (v.municipalityIds || [])
    .map((id) => {
      const pCode = String(id).slice(0, 2);
      const pName = geo.prefByCode.get(pCode)?.romaji;
      return pName ? `${geo.municipalityDisplay(id)} (${pName})` : geo.municipalityDisplay(id);
    })
    .join(' · ');

  const companionsHTML = (v.companions || [])
    .map((c) => `<span class="companion-mini-pill">${escapeHTML(c)}</span>`)
    .join('');

  el.innerHTML = `
    <div class="vc-top">
      <span class="vc-date">${escapeHTML(dateTxt)}</span>
      <div class="vc-badges">
        ${camIcon}${ctxBadge}${expBadge}
        <button type="button" class="vc-close-btn" title="Fermer" aria-label="Fermer">✕</button>
      </div>
    </div>
    ${v.areaDetail ? `<div class="vc-area">${escapeHTML(v.areaDetail)}</div>` : ''}
    <div class="vc-munis">${escapeHTML(munisLabel)}</div>
    ${v.note ? `<div class="vc-note">${escapeHTML(v.note)}</div>` : ''}
    <div class="vc-footer">
      <div class="vc-companions">${companionsHTML}</div>
      <button type="button" class="vc-edit-btn" title="Modifier la visite" aria-label="Modifier la visite">${pencilSvg}</button>
    </div>
  `;

  el.classList.remove('hidden');

  el.querySelector('.vc-close-btn').addEventListener('click', (e) => {
    e.stopPropagation();
    state.highlightedVisitId = null;
    mapCtrl?.clearHighlight();
    renderFocusedVisitCard();
    renderJournal(filteredVisits());
  });

  el.querySelector('.vc-edit-btn').addEventListener('click', (e) => {
    e.stopPropagation();
    openVisitModal(v);
  });

  el.onclick = () => {
    mapCtrl?.flyToCurrentHighlight();
  };
}

function focusVisitOnMap(v) {
  const muniIds = (v.municipalityIds || []).filter(Boolean);
  if (!muniIds.length) return;

  state.selection = null;
  state.highlightedVisitId = v.id;

  const allInTokyo23 = muniIds.every((id) => id.startsWith('13-') && id.endsWith('-ku'));
  if (state.mapScope === 'tokyo23' && !allInTokyo23) {
    state.mapScope = 'japan';
    mapCtrl?.setMapScopeQuiet('japan');
  }

  if (state.mapScope === 'japan' && LAYER_CYCLE[state.layerModeIndex].mode === 'prefectures') {
    state.layerModeIndex = 0;
    mapCtrl?.setLayerMode('auto');
  }

  switchMobileTab('map');
  renderAll();
  mapCtrl?.highlightMunicipalities(muniIds, {
    experienceLevel: v.experienceLevel,
    fly: true
  });
}

function formatVisitDate(start, end) {
  const pretty = (iso) => {
    if (!iso) return '';
    const p = iso.split('-');
    return p.length === 3 ? `${p[2]}/${p[1]}/${p[0]}` : iso;
  };
  if (end && end !== start) {
    return `${pretty(start)} → ${pretty(end)}`;
  }
  return pretty(start);
}

// MARK: - Sélection Carte, Bascule Japon / Tokyo 23-ku, Cycle Découpage & Filtres

function switchMapScope(scope) {
  state.mapScope = scope;
  state.selection = null;
  state.highlightedVisitId = null;
  updateMapScopeUI();
  mapCtrl?.setMapScope(scope);
  renderAll();
}

function cycleLayerMode() {
  state.layerModeIndex = (state.layerModeIndex + 1) % LAYER_CYCLE.length;
  const current = LAYER_CYCLE[state.layerModeIndex];
  mapCtrl?.setLayerMode(current.mode);
  updateMapScopeUI();
}

function updateMapScopeUI() {
  const isTokyo = state.mapScope === 'tokyo23';
  document.getElementById('btn-scope-japan').classList.toggle('active', !isTokyo);
  document.getElementById('btn-scope-tokyo').classList.toggle('active', isTokyo);

  const cycleBtn = document.getElementById('btn-cycle-layer');
  const currentLayer = LAYER_CYCLE[state.layerModeIndex];
  document.getElementById('cycle-layer-label').textContent = currentLayer.label;
  cycleBtn.classList.toggle('active', currentLayer.mode !== 'auto');
  cycleBtn.classList.toggle('hidden', isTokyo);
}

function selectPlace(sel, shouldFly) {
  state.selection = sel;
  state.highlightedVisitId = null;
  if (!sel) {
    mapCtrl?.clearHighlight();
  }
  renderAll();
  if (shouldFly && mapCtrl && sel) {
    mapCtrl.focusSelection(sel);
  }
}

function refreshDynamicFilterOptions() {
  const yearSel = document.getElementById('filter-year');
  const curYear = yearSel.value;
  const years = Array.from(
    new Set(activeVisits().map((v) => v.startDate?.slice(0, 4)).filter(Boolean))
  ).sort((a, b) => b.localeCompare(a));

  yearSel.innerHTML = '<option value="">Toutes années</option>' +
    years.map((y) => `<option value="${y}">${y}</option>`).join('');
  if (years.includes(curYear)) yearSel.value = curYear;

  const compSel = document.getElementById('filter-companion');
  const curComp = compSel.value;
  const comps = state.db.knownCompanions || [];
  const archivedSet = getArchivedCompanionsSet();

  const activeComps = comps.filter((c) => !archivedSet.has(c));
  const archivedComps = comps.filter((c) => archivedSet.has(c));

  let compHTML = '<option value="">Avec qui (Tous)</option>';
  compHTML += activeComps.map((c) => `<option value="${escapeHTML(c)}">${escapeHTML(c)}</option>`).join('');
  if (archivedComps.length > 0) {
    compHTML += '<optgroup label="Archivés">' +
      archivedComps.map((c) => `<option value="${escapeHTML(c)}">${escapeHTML(c)}</option>`).join('') +
      '</optgroup>';
  }
  compSel.innerHTML = compHTML;
  if (comps.includes(curComp)) compSel.value = curComp;
}

function updateFilterChipsUI() {
  document.getElementById('filter-year').classList.toggle('active', Boolean(state.filters.year));
  document.getElementById('filter-month').classList.toggle('active', Boolean(state.filters.month));
  document.getElementById('filter-context').classList.toggle('active', Boolean(state.filters.context));
  document.getElementById('filter-camera-btn').classList.toggle('active', state.filters.onlyCamera);
  document.getElementById('filter-companion').classList.toggle('active', Boolean(state.filters.companion));

  const anyActive = Boolean(
    state.filters.year ||
    state.filters.month ||
    state.filters.context ||
    state.filters.onlyCamera ||
    state.filters.companion
  );
  document.getElementById('btn-reset-filters').classList.toggle('hidden', !anyActive);
}

// MARK: - Modale Création / Édition / Suppression d'une Visite (avec id + rev monotone)

function openVisitModal(existingVisit = null, prefillMunicipalityId = null) {
  const modal = document.getElementById('modal-visit');
  const titleEl = document.getElementById('modal-visit-title');
  const delBtn = document.getElementById('btn-delete-visit');
  const todayISO = new Date().toISOString().slice(0, 10);

  if (existingVisit) {
    titleEl.textContent = 'Modifier la visite';
    delBtn.classList.remove('hidden');
    state.form.editingId = existingVisit.id;
    state.form.municipalityIds = [...(existingVisit.municipalityIds || [])];
    state.form.experienceLevel = existingVisit.experienceLevel || 'visited';
    state.form.contextTag = existingVisit.contextTag || 'perso';
    state.form.companions = new Set(existingVisit.companions?.length ? existingVisit.companions : ['Solo']);

    document.getElementById('visit-area-detail').value = existingVisit.areaDetail || '';
    document.getElementById('visit-start-date').value = existingVisit.startDate || todayISO;

    const hasEnd = Boolean(existingVisit.endDate && existingVisit.endDate !== existingVisit.startDate);
    document.getElementById('visit-is-interval').checked = hasEnd;
    document.getElementById('visit-end-date').value = hasEnd ? existingVisit.endDate : existingVisit.startDate;
    toggleIntervalUI(hasEnd);

    document.getElementById('visit-camera').checked = Boolean(existingVisit.hasCameraPhotos);
    document.getElementById('visit-note').value = existingVisit.note || '';
  } else {
    titleEl.textContent = 'Nouvelle visite';
    delBtn.classList.add('hidden');
    state.form.editingId = null;
    state.form.municipalityIds = prefillMunicipalityId ? [prefillMunicipalityId] : [];
    state.form.experienceLevel = 'visited';
    state.form.contextTag = 'perso';
    state.form.companions = new Set(['Solo']);

    document.getElementById('visit-area-detail').value = '';
    document.getElementById('visit-start-date').value = todayISO;
    document.getElementById('visit-end-date').value = todayISO;
    document.getElementById('visit-is-interval').checked = false;
    toggleIntervalUI(false);

    document.getElementById('visit-camera').checked = false;
    document.getElementById('visit-note').value = '';
  }

  document.getElementById('place-search-input').value = '';
  document.getElementById('place-search-results').classList.add('hidden');

  setSegmentedActive('seg-experience', state.form.experienceLevel);
  setSegmentedActive('seg-context', state.form.contextTag);
  renderSelectedMuniChips();
  renderCompanionPills();

  modal.classList.remove('hidden');
}

function closeVisitModal() {
  document.getElementById('modal-visit').classList.add('hidden');
}

function toggleIntervalUI(isInterval) {
  document.getElementById('end-date-wrap').classList.toggle('hidden', !isInterval);
  document.getElementById('label-start-date').textContent = isInterval ? 'Du' : 'Date';
}

function renderSelectedMuniChips() {
  const wrap = document.getElementById('selected-munis-chips');
  wrap.innerHTML = '';
  for (const muniId of state.form.municipalityIds) {
    const chip = document.createElement('span');
    chip.className = 'muni-chip';
    chip.innerHTML = `${escapeHTML(geo.municipalityDisplay(muniId))} <button type="button" aria-label="Retirer">×</button>`;
    chip.querySelector('button').addEventListener('click', () => {
      state.form.municipalityIds = state.form.municipalityIds.filter((x) => x !== muniId);
      renderSelectedMuniChips();
    });
    wrap.appendChild(chip);
  }
}

function renderCompanionPills() {
  const wrap = document.getElementById('companions-pills');
  wrap.innerHTML = '';
  const archivedSet = getArchivedCompanionsSet();

  // Masque les accompagnants archivés lors des nouvelles visites,
  // tout en conservant affichés ceux déjà présents sur une ancienne visite en cours de modification
  const all = Array.from(new Set([...(state.db.knownCompanions || []), ...state.form.companions]))
    .filter((person) => !archivedSet.has(person) || state.form.companions.has(person))
    .sort((a, b) => (a === 'Solo' ? -1 : b === 'Solo' ? 1 : a.localeCompare(b, 'fr')));

  for (const person of all) {
    const btn = document.createElement('button');
    btn.type = 'button';
    const isSel = state.form.companions.has(person);
    btn.className = `comp-pill${isSel ? ' selected' : ''}`;
    btn.textContent = person;
    btn.addEventListener('click', () => {
      if (state.form.companions.has(person)) {
        state.form.companions.delete(person);
        if (state.form.companions.size === 0) state.form.companions.add('Solo');
      } else {
        if (person === 'Solo') {
          state.form.companions = new Set(['Solo']);
        } else {
          state.form.companions.delete('Solo');
          state.form.companions.add(person);
        }
      }
      renderCompanionPills();
    });
    wrap.appendChild(btn);
  }
}

function saveVisitFromForm(e) {
  e.preventDefault();
  if (!state.form.municipalityIds.length) {
    alert('Choisis au moins une ville ou un arrondissement de Tokyo dans la barre de recherche.');
    return;
  }

  const startDate = document.getElementById('visit-start-date').value;
  const isInterval = document.getElementById('visit-is-interval').checked;
  let endDate = isInterval ? document.getElementById('visit-end-date').value : null;
  if (endDate && endDate <= startDate) endDate = null;

  const prefCodes = Array.from(
    new Set(state.form.municipalityIds.map((id) => String(id).slice(0, 2)))
  ).sort();

  const idx = state.form.editingId
    ? state.db.visits.findIndex((v) => v.id === state.form.editingId)
    : -1;
  const prevEntry = idx >= 0 ? state.db.visits[idx] : null;
  const nextRev = prevEntry ? Number(prevEntry.rev || 1) + 1 : 1;

  const companionsArr = Array.from(state.form.companions);
  const visitObj = {
    id: prevEntry ? prevEntry.id : generateUUID(),
    rev: nextRev,
    municipalityIds: [...state.form.municipalityIds],
    prefectureCodes: prefCodes,
    areaDetail: document.getElementById('visit-area-detail').value.trim(),
    startDate,
    endDate,
    experienceLevel: state.form.experienceLevel,
    contextTag: state.form.contextTag,
    companions: companionsArr.length ? companionsArr : ['Solo'],
    hasCameraPhotos: document.getElementById('visit-camera').checked,
    note: document.getElementById('visit-note').value.trim(),
    updatedAt: nextMonotonicISO(prevEntry?.updatedAt),
    isDeleted: false
  };

  if (idx >= 0) {
    state.db.visits[idx] = visitObj;
  } else {
    state.db.visits.push(visitObj);
  }

  if (state.db.deletedIds && state.db.deletedIds[visitObj.id]) {
    delete state.db.deletedIds[visitObj.id];
  }

  const compSet = new Set(state.db.knownCompanions || []);
  visitObj.companions.forEach((c) => compSet.add(c));
  state.db.knownCompanions = Array.from(compSet).sort((a, b) => a.localeCompare(b, 'fr'));

  saveLocalDatabase();
  refreshDynamicFilterOptions();
  closeVisitModal();
  if (state.highlightedVisitId === visitObj.id) {
    mapCtrl?.highlightMunicipalities(visitObj.municipalityIds, {
      experienceLevel: visitObj.experienceLevel,
      fly: false
    });
  }
  renderAll();

  if (isGitHubConfigured()) {
    triggerSync(false);
  }
}

function deleteCurrentEditingVisit() {
  if (!state.form.editingId) return;
  if (!confirm('Supprimer cette visite ?')) return;

  const idx = state.db.visits.findIndex((v) => v.id === state.form.editingId);
  if (idx >= 0) {
    const prev = state.db.visits[idx];
    const delRev = Number(prev.rev || 1) + 1;
    const delTime = nextMonotonicISO(prev.updatedAt);

    state.db.visits[idx] = {
      ...prev,
      rev: delRev,
      isDeleted: true,
      updatedAt: delTime
    };

    if (!state.db.deletedIds) state.db.deletedIds = {};
    state.db.deletedIds[prev.id] = { rev: delRev, deletedAt: delTime };

    if (state.highlightedVisitId === prev.id) {
      state.highlightedVisitId = null;
      mapCtrl?.clearHighlight();
    }

    saveLocalDatabase();
    closeVisitModal();
    renderAll();
    if (isGitHubConfigured()) triggerSync(false);
  }
}

// MARK: - Fenêtre Contextuelle Réglages (Gist Secret + Token seul, style WorkLog + Accompagnants)

function openSettingsModal() {
  refreshSettingsModalView();
  renderSettingsCompanions();
  document.getElementById('sync-status-msg').textContent = '';
  document.getElementById('import-status-msg').textContent = '';
  document.getElementById('modal-settings').classList.remove('hidden');
}

function closeSettingsModal() {
  document.getElementById('modal-settings').classList.add('hidden');
}

function refreshSettingsModalView() {
  const cfg = loadGitHubConfig();
  const connected = isGitHubConfigured(cfg);
  document.getElementById('gh-setup-state').classList.toggle('hidden', connected);
  document.getElementById('gh-connected-state').classList.toggle('hidden', !connected);
  if (!connected) {
    document.getElementById('gh-token').value = '';
  }
}

async function triggerSync(showFeedback = false) {
  if (state.isSyncing) {
    state.syncQueued = true;
    return;
  }

  const msgEl = document.getElementById('sync-status-msg');
  const subEl = document.getElementById('settings-sync-subtitle');
  state.isSyncing = true;
  state.lastAutoSyncAt = Date.now();
  updateSyncIndicator('syncing');

  if (showFeedback) {
    msgEl.className = 'status-msg';
    msgEl.textContent = 'Synchronisation en cours…';
  }

  try {
    const merged = await syncWithGitHub(state.db);
    state.db = merged;
    saveLocalDatabase();
    refreshDynamicFilterOptions();
    refreshSettingsModalView();
    renderSettingsCompanions();
    renderAll();
    updateSyncIndicator('ok');

    const count = activeVisits().length;
    const nowStr = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    subEl.textContent = `Dernière synchro à ${nowStr} (${count} visites)`;

    if (showFeedback) {
      msgEl.className = 'status-msg ok';
      msgEl.textContent = `✓ Synchronisé (${count} visites).`;
    }
  } catch (err) {
    updateSyncIndicator('err');
    if (showFeedback) {
      msgEl.className = 'status-msg err';
      msgEl.textContent = err.message || 'Erreur de synchronisation GitHub.';
    }
  } finally {
    state.isSyncing = false;
    if (state.syncQueued) {
      state.syncQueued = false;
      triggerSync(false);
    }
  }
}

function updateSyncIndicator(forceState = null) {
  const dot = document.getElementById('sync-dot');
  if (!dot) return;
  dot.className = 'settings-sync-dot';
  if (forceState) {
    dot.classList.add(forceState);
  } else if (isGitHubConfigured()) {
    dot.classList.add('ok');
  }
}

function deduplicationSignature(v) {
  const munis = [...(v.municipalityIds || [])].sort().join(',');
  return `${v.startDate || ''}|${v.endDate || ''}|${munis}|${(v.areaDetail || '').trim().toLowerCase()}|${(v.note || '').trim().toLowerCase()}`;
}

async function handleImportJSONFile(file) {
  const statusEl = document.getElementById('import-status-msg');
  try {
    const text = await file.text();
    const incoming = JSON.parse(text);
    if (!Array.isArray(incoming.visits)) {
      throw new Error("Le fichier JSON ne contient pas de tableau 'visits'.");
    }

    const nowMs = Date.now();
    const deletedMap = state.db.deletedIds || {};
    const byId = new Map(state.db.visits.map((v) => [v.id, v]));
    const existingSigs = new Set(
      activeVisits().map(deduplicationSignature)
    );

    let added = 0;
    let updated = 0;
    let skipped = 0;

    for (const rawItem of incoming.visits) {
      const item = { ...rawItem };
      if (!item.id) item.id = generateUUID();
      if (!item.rev) item.rev = 1;

      const parsedTime = Date.parse(item.updatedAt || 0) || nowMs;
      item.updatedAt = new Date(Math.min(parsedTime, nowMs)).toISOString();

      if (deletedMap[item.id]) {
        delete deletedMap[item.id];
      }

      const cur = byId.get(item.id);
      if (cur) {
        if (cur.isDeleted || Number(item.rev) > Number(cur.rev || 1)) {
          byId.set(item.id, { ...item, isDeleted: false, rev: Number(cur.rev || 1) + 1, updatedAt: new Date(nowMs).toISOString() });
          updated++;
        } else {
          skipped++;
        }
      } else if (!item.isDeleted && existingSigs.has(deduplicationSignature(item))) {
        skipped++;
      } else {
        byId.set(item.id, item);
        if (!item.isDeleted) existingSigs.add(deduplicationSignature(item));
        added++;
      }
    }

    const comps = new Set([...(state.db.knownCompanions || []), ...(incoming.knownCompanions || [])]);
    for (const v of byId.values()) {
      if (!v.isDeleted && Array.isArray(v.companions)) {
        v.companions.forEach((c) => c && comps.add(c));
      }
    }

    if (Array.isArray(incoming.archivedCompanions)) {
      if (!state.db.companionArchiveState || typeof state.db.companionArchiveState !== 'object') {
        state.db.companionArchiveState = {};
      }
      for (const archName of incoming.archivedCompanions) {
        if (archName && archName !== 'Solo' && !state.db.companionArchiveState[archName]) {
          state.db.companionArchiveState[archName] = { archived: true, updatedAt: '1970-01-01T00:00:00.000Z' };
        }
      }
      state.db.archivedCompanions = Array.from(getArchivedCompanionsSet()).sort((a, b) => a.localeCompare(b, 'fr'));
    }

    state.db.visits = Array.from(byId.values()).sort((a, b) => (a.startDate || '').localeCompare(b.startDate || ''));
    state.db.knownCompanions = Array.from(comps).sort((a, b) => a.localeCompare(b, 'fr'));
    saveLocalDatabase();
    refreshDynamicFilterOptions();
    renderSettingsCompanions();
    renderAll();

    statusEl.className = 'status-msg ok';
    statusEl.textContent = `✓ Import réussi : ${added} ajoutées, ${updated} mises à jour (${skipped} doublons ignorés).`;

    if (isGitHubConfigured()) {
      await triggerSync(true);
    }
  } catch (err) {
    statusEl.className = 'status-msg err';
    statusEl.textContent = `Erreur d'import : ${err.message}`;
  }
}

function exportDatabaseJSON() {
  const blob = new Blob([JSON.stringify(state.db, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const day = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `tabi_japan_backup_${day}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

// MARK: - Navigation Onglets (iPhone flottant : 3 onglets)

function switchMobileTab(tabName) {
  document.querySelectorAll('.mobile-tabbar .tab-item').forEach((b) => {
    b.classList.toggle('active', b.dataset.tab === tabName);
  });

  document.getElementById('panel-map').classList.toggle('active-mobile-tab', tabName === 'map');
  document.getElementById('panel-prefectures').classList.toggle('active-mobile-tab', tabName === 'prefectures');
  document.getElementById('panel-journal').classList.toggle('active-mobile-tab', tabName === 'journal');

  if (tabName !== 'map') {
    document.getElementById('mobile-place-sheet').classList.add('hidden');
  } else if (mapCtrl) {
    mapCtrl.invalidateSize();
    if (state.selection && window.innerWidth <= 960) {
      document.getElementById('mobile-place-sheet').classList.remove('hidden');
    }
  }
}

function bindEvents() {
  // Bouton flottant + Nouvelle visite
  document.getElementById('btn-fab-add').addEventListener('click', () => {
    const prefill = state.selection?.type === 'municipality' ? state.selection.id : null;
    openVisitModal(null, prefill);
  });

  // Petit engrenage discret dans les onglets 47 Préfectures & Journal
  document.getElementById('btn-open-settings').addEventListener('click', openSettingsModal);
  document.getElementById('btn-open-settings-journal').addEventListener('click', openSettingsModal);
  document.getElementById('btn-close-settings-modal').addEventListener('click', closeSettingsModal);
  document.getElementById('modal-settings').addEventListener('click', (e) => {
    if (e.target.id === 'modal-settings') closeSettingsModal();
  });

  // Bascule entre les 2 cartes séparées : Japon complet vs Tokyo 23-ku
  document.getElementById('btn-scope-japan').addEventListener('click', () => switchMapScope('japan'));
  document.getElementById('btn-scope-tokyo').addEventListener('click', () => switchMapScope('tokyo23'));

  // Bascule Fond Épuré / Carte & Villes
  document.getElementById('btn-toggle-basemap').addEventListener('click', (e) => {
    const on = mapCtrl?.toggleBasemap();
    e.currentTarget.classList.toggle('active', Boolean(on));
    document.getElementById('basemap-label').textContent = on ? 'Carte & Villes' : 'Épuré';
    document.getElementById('osm-attribution').classList.toggle('hidden', !on);
  });

  // Bouton cycle Découpage en 1 clic (Auto → 47 préfectures → Villes & 23-ku)
  document.getElementById('btn-cycle-layer').addEventListener('click', cycleLayerMode);

  // Filtres
  document.getElementById('filter-year').addEventListener('change', (e) => {
    state.filters.year = e.target.value ? Number(e.target.value) : null;
    renderAll();
  });
  document.getElementById('filter-month').addEventListener('change', (e) => {
    state.filters.month = e.target.value ? Number(e.target.value) : null;
    renderAll();
  });
  document.getElementById('filter-context').addEventListener('change', (e) => {
    state.filters.context = e.target.value || null;
    renderAll();
  });
  document.getElementById('filter-camera-btn').addEventListener('click', () => {
    state.filters.onlyCamera = !state.filters.onlyCamera;
    renderAll();
  });
  document.getElementById('filter-companion').addEventListener('change', (e) => {
    state.filters.companion = e.target.value || null;
    renderAll();
  });
  document.getElementById('btn-reset-filters').addEventListener('click', () => {
    state.filters.year = null;
    state.filters.month = null;
    state.filters.context = null;
    state.filters.onlyCamera = false;
    state.filters.companion = null;
    document.getElementById('filter-year').value = '';
    document.getElementById('filter-month').value = '';
    document.getElementById('filter-context').value = '';
    document.getElementById('filter-companion').value = '';
    renderAll();
  });

  // Recherches latérales
  document.getElementById('pref-search-input').addEventListener('input', (e) => {
    state.filters.prefSearch = e.target.value;
    renderAll();
  });
  document.getElementById('journal-search-input').addEventListener('input', (e) => {
    state.filters.journalQuery = e.target.value;
    renderJournal(filteredVisits());
  });

  // Inspecteur & Bottom Sheet
  document.getElementById('btn-close-inspector').addEventListener('click', () => selectPlace(null, false));
  document.getElementById('m-btn-close-sheet').addEventListener('click', () => selectPlace(null, false));
  document.getElementById('btn-add-visit-here').addEventListener('click', () => {
    const prefill = state.selection?.type === 'municipality' ? state.selection.id : null;
    openVisitModal(null, prefill);
  });
  document.getElementById('m-btn-add-visit-here').addEventListener('click', () => {
    const prefill = state.selection?.type === 'municipality' ? state.selection.id : null;
    openVisitModal(null, prefill);
  });

  // Barre de navigation flottante iPhone (3 onglets)
  document.querySelectorAll('.mobile-tabbar .tab-item').forEach((btn) => {
    btn.addEventListener('click', () => switchMobileTab(btn.dataset.tab));
  });

  // Modale Visite : recherche intelligente Quartier / Romaji / Kanji
  const searchInput = document.getElementById('place-search-input');
  const dropdown = document.getElementById('place-search-results');

  searchInput.addEventListener('input', () => {
    const res = geo.searchPlaces(searchInput.value);
    if (!res.length) {
      dropdown.classList.add('hidden');
      return;
    }
    dropdown.innerHTML = '';
    for (const item of res.slice(0, 10)) {
      const row = document.createElement('div');
      row.className = 'ac-item';
      row.innerHTML = `
        <div>
          <div class="ac-title">${escapeHTML(item.title)}</div>
          <div class="ac-sub">${escapeHTML(item.subtitle)}</div>
        </div>
        <span>+</span>
      `;
      row.addEventListener('click', () => {
        if (!state.form.municipalityIds.includes(item.municipality.id)) {
          state.form.municipalityIds.push(item.municipality.id);
          renderSelectedMuniChips();
        }
        if (item.suggestedAreaDetail) {
          const areaInput = document.getElementById('visit-area-detail');
          const cur = areaInput.value.trim();
          if (!cur) areaInput.value = item.suggestedAreaDetail;
          else if (!cur.toLowerCase().includes(item.suggestedAreaDetail.toLowerCase())) {
            areaInput.value = `${cur} → ${item.suggestedAreaDetail}`;
          }
        }
        searchInput.value = '';
        dropdown.classList.add('hidden');
      });
      dropdown.appendChild(row);
    }
    dropdown.classList.remove('hidden');
  });

  document.getElementById('visit-is-interval').addEventListener('change', (e) => {
    toggleIntervalUI(e.target.checked);
  });

  bindSegmented('seg-experience', (val) => { state.form.experienceLevel = val; });
  bindSegmented('seg-context', (val) => { state.form.contextTag = val; });

  document.getElementById('btn-add-companion').addEventListener('click', addNewCompanionFromInput);
  document.getElementById('new-companion-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addNewCompanionFromInput();
    }
  });

  document.getElementById('form-visit').addEventListener('submit', saveVisitFromForm);
  document.getElementById('btn-close-visit-modal').addEventListener('click', closeVisitModal);
  document.getElementById('btn-cancel-visit').addEventListener('click', closeVisitModal);
  document.getElementById('btn-delete-visit').addEventListener('click', deleteCurrentEditingVisit);

  // Actions de la petite fenêtre Réglages (Gist Secret + Token uniquement)
  document.getElementById('btn-save-sync').addEventListener('click', () => {
    const token = document.getElementById('gh-token').value.trim();
    if (!token) {
      const msgEl = document.getElementById('sync-status-msg');
      msgEl.className = 'status-msg err';
      msgEl.textContent = 'Entre ton Token GitHub.';
      return;
    }
    saveGitHubConfig({ token, gistId: '' });
    refreshSettingsModalView();
    triggerSync(true);
  });

  document.getElementById('btn-sync-now').addEventListener('click', () => {
    triggerSync(true);
  });

  document.getElementById('btn-clear-token').addEventListener('click', () => {
    clearGitHubConfig();
    refreshSettingsModalView();
    updateSyncIndicator();
    document.getElementById('sync-status-msg').textContent = '';
  });

  document.getElementById('input-import-json').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (file) handleImportJSONFile(file);
    e.target.value = '';
  });

  document.getElementById('btn-export-json').addEventListener('click', exportDatabaseJSON);
}

function addNewCompanionFromInput() {
  const input = document.getElementById('new-companion-input');
  const val = input.value.trim();
  if (!val) return;
  if (!state.db.knownCompanions.includes(val)) {
    state.db.knownCompanions.push(val);
    state.db.knownCompanions.sort((a, b) => a.localeCompare(b, 'fr'));
  }
  if (getArchivedCompanionsSet().has(val)) {
    setCompanionArchived(val, false);
  }
  state.form.companions.delete('Solo');
  state.form.companions.add(val);
  input.value = '';
  renderCompanionPills();
}

function bindSegmented(containerId, onChange) {
  const wrap = document.getElementById(containerId);
  wrap.querySelectorAll('.seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      setSegmentedActive(containerId, btn.dataset.val);
      onChange(btn.dataset.val);
    });
  });
}

function setSegmentedActive(containerId, val) {
  const wrap = document.getElementById(containerId);
  wrap.querySelectorAll('.seg-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.val === val);
  });
}

function escapeHTML(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

document.addEventListener('DOMContentLoaded', init);
