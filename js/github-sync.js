/**
 * Tabi — Synchronisation GitHub via Gist Secret (Token uniquement, style WorkLog / Yen)
 * Fusion déterministe par identifiant unique (id), révision monotone (rev / updatedAt)
 * et registre de suppressions (deletedIds / isDeleted) :
 * - Les nouvelles entrées créées simultanément sur iPhone et Mac sont toutes conservées.
 * - Toute modification d'une entrée existante met à jour la même carte sans créer de doublon.
 * - Toute suppression effectuée sur un appareil supprime l'entrée sur tous les autres appareils.
 */

const CONFIG_STORAGE_KEY = 'tabi_github_config_v1';
const GIST_FILENAME = 'tabi_japan_visits.json';

export function loadGitHubConfig() {
  try {
    const raw = localStorage.getItem(CONFIG_STORAGE_KEY);
    if (!raw) return defaultConfig();
    const parsed = JSON.parse(raw);
    return {
      token: parsed.token || '',
      gistId: parsed.gistId || ''
    };
  } catch {
    return defaultConfig();
  }
}

export function saveGitHubConfig(cfg) {
  localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify({
    token: (cfg.token || '').trim(),
    gistId: (cfg.gistId || '').trim()
  }));
}

export function clearGitHubConfig() {
  localStorage.removeItem(CONFIG_STORAGE_KEY);
}

export function defaultConfig() {
  return {
    token: '',
    gistId: ''
  };
}

export function isGitHubConfigured(cfg = loadGitHubConfig()) {
  return Boolean(cfg.token && cfg.token.trim());
}

/**
 * Compare deux versions d'une même entrée (même id) :
 * 1. Le compteur de révision `rev` le plus élevé l'emporte.
 * 2. À révision égale, l'horodatage `updatedAt` le plus récent l'emporte.
 * 3. À égalité parfaite, la suppression (`isDeleted: true`) l'emporte.
 */
function pickWinningEntry(a, b) {
  const revA = Number(a.rev || 1);
  const revB = Number(b.rev || 1);
  if (revA !== revB) {
    return revA > revB ? a : b;
  }
  const timeA = Date.parse(a.updatedAt || 0) || 0;
  const timeB = Date.parse(b.updatedAt || 0) || 0;
  if (timeA !== timeB) {
    return timeA > timeB ? a : b;
  }
  if (Boolean(a.isDeleted) !== Boolean(b.isDeleted)) {
    return a.isDeleted ? a : b;
  }
  return a;
}

/**
 * Fusionne la base locale et la base distante entrée par entrée via leur `id` unique,
 * en appliquant les suppressions (`deletedIds` & `isDeleted`) sur tous les appareils.
 */
export function mergeDatabases(localDB, remoteDB) {
  // 1. Fusionner le registre explicite des suppressions (deletedIds: { [id]: { rev, deletedAt } })
  const tombstones = new Map();
  const ingestTombstones = (db) => {
    const dict = db?.deletedIds || {};
    for (const [id, meta] of Object.entries(dict)) {
      const incoming = typeof meta === 'object' && meta !== null
        ? { rev: Number(meta.rev || 1), deletedAt: meta.deletedAt || new Date(0).toISOString() }
        : { rev: 1, deletedAt: String(meta) };
      const cur = tombstones.get(id);
      if (!cur || incoming.rev > cur.rev || (incoming.rev === cur.rev && (Date.parse(incoming.deletedAt) || 0) > (Date.parse(cur.deletedAt) || 0))) {
        tombstones.set(id, incoming);
      }
    }
    for (const v of (db?.visits || [])) {
      if (v?.id && v.isDeleted) {
        const incoming = { rev: Number(v.rev || 1), deletedAt: v.updatedAt || new Date(0).toISOString() };
        const cur = tombstones.get(v.id);
        if (!cur || incoming.rev > cur.rev || (incoming.rev === cur.rev && (Date.parse(incoming.deletedAt) || 0) > (Date.parse(cur.deletedAt) || 0))) {
          tombstones.set(v.id, incoming);
        }
      }
    }
  };

  ingestTombstones(remoteDB);
  ingestTombstones(localDB);

  // 2. Fusionner toutes les cartes de visite par identifiant unique `id`
  const byId = new Map();

  for (const rv of (remoteDB?.visits || [])) {
    if (rv && rv.id) byId.set(rv.id, { ...rv, rev: Number(rv.rev || 1) });
  }

  for (const lv of (localDB?.visits || [])) {
    if (!lv || !lv.id) continue;
    const normLocal = { ...lv, rev: Number(lv.rev || 1) };
    const existing = byId.get(lv.id);
    if (!existing) {
      byId.set(lv.id, normLocal);
    } else {
      byId.set(lv.id, pickWinningEntry(normLocal, existing));
    }
  }

  // 3. Appliquer les suppressions (tombstones) pour qu'une entrée supprimée sur Mac disparaisse aussi sur iPhone
  for (const [id, tomb] of tombstones.entries()) {
    const entry = byId.get(id);
    if (entry) {
      const entryTime = Date.parse(entry.updatedAt || 0) || 0;
      const tombTime = Date.parse(tomb.deletedAt || 0) || 0;
      if (tomb.rev > entry.rev || (tomb.rev === entry.rev && tombTime >= entryTime)) {
        byId.set(id, {
          ...entry,
          isDeleted: true,
          rev: tomb.rev,
          updatedAt: tomb.deletedAt
        });
      }
    }
  }

  const mergedVisits = Array.from(byId.values()).sort((a, b) => {
    const da = a.startDate || '';
    const db = b.startDate || '';
    if (da !== db) return da < db ? -1 : 1;
    return String(a.id).localeCompare(String(b.id));
  });

  const deletedIdsObj = {};
  for (const [id, meta] of tombstones.entries()) {
    deletedIdsObj[id] = meta;
  }

  // 4. Synchroniser les pastilles "Avec qui" connues ainsi que leur état d'archivage (par horodatage)
  const companions = new Set([
    ...(localDB?.knownCompanions || []),
    ...(remoteDB?.knownCompanions || [])
  ]);
  for (const v of mergedVisits) {
    if (!v.isDeleted && Array.isArray(v.companions)) {
      v.companions.forEach((c) => c && companions.add(c));
    }
  }
  if (companions.size === 0) companions.add('Solo');

  const archiveStateMap = new Map();
  const ingestArchiveListAndState = (db) => {
    if (!db) return;
    if (Array.isArray(db.archivedCompanions)) {
      for (const name of db.archivedCompanions) {
        if (!name || name === 'Solo') continue;
        if (!archiveStateMap.has(name)) {
          archiveStateMap.set(name, { archived: true, updatedAt: '1970-01-01T00:00:00.000Z' });
        }
      }
    }
    if (db.companionArchiveState && typeof db.companionArchiveState === 'object') {
      for (const [name, meta] of Object.entries(db.companionArchiveState)) {
        if (!name || name === 'Solo' || !meta || typeof meta !== 'object') continue;
        const incoming = {
          archived: Boolean(meta.archived),
          updatedAt: meta.updatedAt || '1970-01-01T00:00:00.000Z'
        };
        const cur = archiveStateMap.get(name);
        if (!cur || (Date.parse(incoming.updatedAt) || 0) >= (Date.parse(cur.updatedAt) || 0)) {
          archiveStateMap.set(name, incoming);
        }
      }
    }
  };

  ingestArchiveListAndState(remoteDB);
  ingestArchiveListAndState(localDB);

  const companionArchiveStateObj = {};
  const archivedCompanionsArr = [];
  for (const [name, meta] of Array.from(archiveStateMap.entries()).sort((a, b) => a[0].localeCompare(b[0], 'fr'))) {
    companionArchiveStateObj[name] = meta;
    if (meta.archived) {
      archivedCompanionsArr.push(name);
    }
  }

  return {
    schemaVersion: 2,
    knownCompanions: Array.from(companions).sort((a, b) => a.localeCompare(b, 'fr')),
    archivedCompanions: archivedCompanionsArr,
    companionArchiveState: companionArchiveStateObj,
    deletedIds: deletedIdsObj,
    visits: mergedVisits
  };
}

function ghHeaders(token) {
  return {
    'Authorization': `Bearer ${token.trim()}`,
    'Accept': 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28'
  };
}

/**
 * Synchronise la base locale avec le Gist Secret GitHub
 */
export async function syncWithGitHub(localDB, config = loadGitHubConfig()) {
  if (!isGitHubConfigured(config)) {
    throw new Error('Token GitHub manquant.');
  }

  let gistId = (config.gistId || '').trim();

  // Détection automatique du Gist secret existant sur le compte si l'ID n'est pas encore mémorisé
  if (!gistId) {
    const listResp = await fetch('https://api.github.com/gists?per_page=100', {
      headers: ghHeaders(config.token),
      cache: 'no-store'
    });
    if (!listResp.ok) {
      throw new Error(`Erreur GitHub (${listResp.status}) : vérifie ton Token (permission gist).`);
    }
    const gists = await listResp.json();
    const found = gists.find((g) => g.files && g.files[GIST_FILENAME]);
    if (found) {
      gistId = found.id;
      config.gistId = gistId;
      saveGitHubConfig(config);
    }
  }

  // Création initiale du Gist secret s'il n'existe pas encore
  if (!gistId) {
    const normalizedInitial = mergeDatabases(localDB, null);
    const createResp = await fetch('https://api.github.com/gists', {
      method: 'POST',
      headers: { ...ghHeaders(config.token), 'Content-Type': 'application/json' },
      body: JSON.stringify({
        description: 'Tabi — Données synchronisées',
        public: false,
        files: {
          [GIST_FILENAME]: { content: JSON.stringify(normalizedInitial, null, 2) }
        }
      })
    });
    if (!createResp.ok) {
      throw new Error(`Impossible de créer le Gist secret (${createResp.status}).`);
    }
    const created = await createResp.json();
    config.gistId = created.id;
    saveGitHubConfig(config);
    return normalizedInitial;
  }

  // Lecture de la dernière version distante (avec anti-cache)
  const getResp = await fetch(`https://api.github.com/gists/${gistId}?t=${Date.now()}`, {
    headers: ghHeaders(config.token),
    cache: 'no-store'
  });

  if (getResp.status === 404) {
    // Si le Gist a été supprimé manuellement sur GitHub, on réinitialise gistId et on recrée
    config.gistId = '';
    saveGitHubConfig(config);
    return await syncWithGitHub(localDB, config);
  }

  if (!getResp.ok) {
    throw new Error(`Impossible de lire le Gist (${getResp.status}).`);
  }

  const gistData = await getResp.json();
  const fileObj = gistData.files?.[GIST_FILENAME];

  let remoteDB = null;
  if (fileObj) {
    let rawContent = fileObj.content;
    if (fileObj.truncated && fileObj.raw_url) {
      const rawResp = await fetch(fileObj.raw_url, { cache: 'no-store' });
      rawContent = await rawResp.text();
    }
    if (rawContent) {
      remoteDB = JSON.parse(rawContent);
    }
  }

  const merged = remoteDB ? mergeDatabases(localDB, remoteDB) : mergeDatabases(localDB, null);
  const serializedMerged = JSON.stringify(merged, null, 2);
  const serializedRemote = remoteDB ? JSON.stringify(remoteDB, null, 2) : '';

  if (serializedRemote !== serializedMerged) {
    const patchResp = await fetch(`https://api.github.com/gists/${gistId}`, {
      method: 'PATCH',
      headers: { ...ghHeaders(config.token), 'Content-Type': 'application/json' },
      body: JSON.stringify({
        files: {
          [GIST_FILENAME]: { content: serializedMerged }
        }
      })
    });
    if (!patchResp.ok) {
      throw new Error(`Échec de mise à jour du Gist (${patchResp.status}).`);
    }
  }

  return merged;
}
