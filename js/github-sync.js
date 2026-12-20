/**
 * Tabi — Synchronisation confidentielle GitHub (Gist Secret ou Dépôt Privé)
 * Aucune donnée personnelle ni token n'est présent dans le code source.
 * La configuration est stockée exclusivement dans le localStorage de l'appareil.
 */

const CONFIG_STORAGE_KEY = 'tabi_github_config_v1';
const GIST_FILENAME = 'tabi_japan_visits.json';

export function loadGitHubConfig() {
  try {
    const raw = localStorage.getItem(CONFIG_STORAGE_KEY);
    if (!raw) return defaultConfig();
    return { ...defaultConfig(), ...JSON.parse(raw) };
  } catch {
    return defaultConfig();
  }
}

export function saveGitHubConfig(cfg) {
  localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(cfg));
}

export function clearGitHubConfig() {
  localStorage.removeItem(CONFIG_STORAGE_KEY);
}

export function defaultConfig() {
  return {
    mode: 'gist', // 'gist' (Token seul) ou 'repo' (Dépôt privé)
    token: '',
    gistId: '',
    owner: '',
    repo: '',
    branch: 'main',
    filePath: 'data/japan_visits.json'
  };
}

export function isGitHubConfigured(cfg = loadGitHubConfig()) {
  if (!cfg.token || !cfg.token.trim()) return false;
  if (cfg.mode === 'gist') return true;
  return Boolean(cfg.owner?.trim() && cfg.repo?.trim() && cfg.filePath?.trim());
}

/**
 * Fusion déterministe entrée par entrée (id, updatedAt, isDeleted) + union de knownCompanions
 */
export function mergeDatabases(localDB, remoteDB) {
  const map = new Map();

  for (const v of (remoteDB?.visits || [])) {
    if (v && v.id) map.set(v.id, v);
  }

  for (const lv of (localDB?.visits || [])) {
    if (!lv || !lv.id) continue;
    const rv = map.get(lv.id);
    if (!rv) {
      map.set(lv.id, lv);
    } else {
      const lt = Date.parse(lv.updatedAt || 0) || 0;
      const rt = Date.parse(rv.updatedAt || 0) || 0;
      if (lt >= rt) {
        map.set(lv.id, lv);
      }
    }
  }

  const mergedVisits = Array.from(map.values()).sort((a, b) => {
    if (a.startDate !== b.startDate) return a.startDate < b.startDate ? -1 : 1;
    return String(a.id).localeCompare(String(b.id));
  });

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

  return {
    schemaVersion: 1,
    knownCompanions: Array.from(companions).sort((a, b) => a.localeCompare(b, 'fr')),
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
 * Synchronise la base locale avec GitHub (Gist Secret ou Dépôt Privé)
 */
export async function syncWithGitHub(localDB, config = loadGitHubConfig()) {
  if (!isGitHubConfigured(config)) {
    throw new Error("Token GitHub manquant dans les réglages.");
  }
  if (config.mode === 'gist') {
    return await syncViaSecretGist(localDB, config);
  }
  return await syncViaPrivateRepo(localDB, config);
}

// MARK: - Mode 1 : Gist Secret (1 seul champ requis : le Token !)

async function syncViaSecretGist(localDB, config) {
  let gistId = (config.gistId || '').trim();

  // Si aucun gistId enregistré sur cet appareil, on cherche automatiquement dans les Gists du compte
  if (!gistId) {
    const listResp = await fetch('https://api.github.com/gists?per_page=100', {
      headers: ghHeaders(config.token),
      cache: 'no-store'
    });
    if (!listResp.ok) {
      throw new Error(`Erreur GitHub (${listResp.status}) : vérifie ton Token et la permission 'gist'.`);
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
    const createResp = await fetch('https://api.github.com/gists', {
      method: 'POST',
      headers: { ...ghHeaders(config.token), 'Content-Type': 'application/json' },
      body: JSON.stringify({
        description: 'Tabi 旅 — Données privées de mes voyages au Japon',
        public: false,
        files: {
          [GIST_FILENAME]: { content: JSON.stringify(localDB, null, 2) }
        }
      })
    });
    if (!createResp.ok) {
      throw new Error(`Impossible de créer le Gist secret (${createResp.status}).`);
    }
    const created = await createResp.json();
    config.gistId = created.id;
    saveGitHubConfig(config);
    return localDB;
  }

  // Lecture du Gist existant
  const getResp = await fetch(`https://api.github.com/gists/${gistId}`, {
    headers: ghHeaders(config.token),
    cache: 'no-store'
  });
  if (!getResp.ok) {
    throw new Error(`Impossible de lire le Gist ${gistId} (${getResp.status}).`);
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

  const merged = remoteDB ? mergeDatabases(localDB, remoteDB) : localDB;
  const serializedMerged = JSON.stringify(merged, null, 2);

  if (!remoteDB || JSON.stringify(remoteDB, null, 2) !== serializedMerged) {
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

// MARK: - Mode 2 : Dépôt Privé GitHub (Contents API v3 avec encodage Base64 UTF-8 sûr)

function utf8ToBase64(str) {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToUtf8(b64) {
  const clean = b64.replace(/\s+/g, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

async function syncViaPrivateRepo(localDB, config, retry = 0) {
  const owner = config.owner.trim();
  const repo = config.repo.trim();
  const branch = (config.branch || 'main').trim();
  const cleanPath = config.filePath.trim().replace(/^\/+/, '').split('/').map(encodeURIComponent).join('/');
  const baseUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${cleanPath}`;

  const getResp = await fetch(`${baseUrl}?ref=${encodeURIComponent(branch)}`, {
    headers: ghHeaders(config.token),
    cache: 'no-store'
  });

  let sha = null;
  let remoteDB = null;

  if (getResp.status !== 404) {
    if (!getResp.ok) {
      throw new Error(`Erreur dépôt privé GitHub (${getResp.status}). Vérifie owner/repo et les droits Contents du Token.`);
    }
    const payload = await getResp.json();
    sha = payload.sha;
    if (payload.content) {
      remoteDB = JSON.parse(base64ToUtf8(payload.content));
    }
  }

  const merged = remoteDB ? mergeDatabases(localDB, remoteDB) : localDB;
  const serializedMerged = JSON.stringify(merged, null, 2);

  if (!remoteDB || JSON.stringify(remoteDB, null, 2) !== serializedMerged) {
    const activeCount = merged.visits.filter((v) => !v.isDeleted).length;
    const putBody = {
      message: `Tabi sync (${activeCount} visites)`,
      content: utf8ToBase64(serializedMerged),
      branch
    };
    if (sha) putBody.sha = sha;

    const putResp = await fetch(baseUrl, {
      method: 'PUT',
      headers: { ...ghHeaders(config.token), 'Content-Type': 'application/json' },
      body: JSON.stringify(putBody)
    });

    if (putResp.status === 409 && retry < 1) {
      return await syncViaPrivateRepo(localDB, config, retry + 1);
    }
    if (!putResp.ok) {
      throw new Error(`Échec d'écriture sur le dépôt privé (${putResp.status}).`);
    }
  }

  return merged;
}
