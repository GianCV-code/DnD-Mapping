// Administrador de almacenamiento con sincronización en tiempo real vía Firebase Cloud Firestore
// y respaldo offline automático en localStorage

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import { getFirestore, doc, onSnapshot, setDoc } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

const STORAGE_KEY = "chult_campaign_markers_v1";
const PARTY_KEY = "chult_campaign_party_v1";
const ROUTE_KEY = "chult_campaign_route_v1";
const DM_PIN_HASH_KEY = "chult_dm_pin_hash_v1";
const FACTIONS_KEY = "chult_campaign_factions_v1";
const HEX_FACTIONS_KEY = "chult_campaign_hex_factions_v1";
const DM_MAP_SETTINGS_KEY = "chult_dm_map_settings_v1";
const HEX_TERRAIN_KEY = "chult_campaign_hex_terrain_v1";
const HEX_RIVERS_KEY = "chult_campaign_hex_rivers_v1";

// Configuración de Firebase para el proyecto existente: dnd-logros-campana-2026
const firebaseConfig = {
  projectId: "dnd-logros-campana-2026",
  appId: "1:325350183699:web:ae13d228b43f30fe7a00e6",
  storageBucket: "dnd-logros-campana-2026.firebasestorage.app",
  apiKey: "AIzaSyCw9XVgRGuRQryjOiVv3c-kJGMSRgFGr2E",
  authDomain: "dnd-logros-campana-2026.firebaseapp.com",
  messagingSenderId: "325350183699",
  measurementId: "G-83PZWF1WPM"
};

let listeners = [];
let markersCache = null;

let partyListeners = [];
let partyCache = null;

let routeListeners = [];
let routeCache = null;

let factionsListeners = [];
let factionsCache = null;

let hexFactionsListeners = [];
let hexFactionsCache = null;

let hexTerrainListeners = [];
let hexTerrainCache = null;

let hexRiversListeners = [];
let hexRiversCache = null;

let syncStatus = "connecting"; // 'online' | 'offline' | 'syncing'
let syncListeners = [];

let isRemoteUpdate = false;
let db = null;
let campaignDocRef = null;
let syncDebounceTimer = null;

// Inicialización de Firebase
try {
  const app = initializeApp(firebaseConfig);
  db = getFirestore(app);
  campaignDocRef = doc(db, "chult_campaign", "main_state");

  // Escucha en tiempo real (WebSockets / Long-Polling nativo de Firestore)
  onSnapshot(campaignDocRef, (docSnap) => {
    if (docSnap.exists()) {
      const data = docSnap.data();
      isRemoteUpdate = true;

      // 1. Sincronizar Marcadores
      if (Array.isArray(data.markers)) {
        markersCache = data.markers;
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(data.markers));
        } catch (e) {}
        notifyListeners();
      }

      // 2. Sincronizar Grupo
      if (data.party) {
        partyCache = data.party;
        try {
          localStorage.setItem(PARTY_KEY, JSON.stringify(data.party));
        } catch (e) {}
        notifyPartyListeners();
      }

      // 3. Sincronizar Ruta
      if (data.route !== undefined) {
        routeCache = data.route;
        try {
          if (data.route) {
            localStorage.setItem(ROUTE_KEY, JSON.stringify(data.route));
          } else {
            localStorage.removeItem(ROUTE_KEY);
          }
        } catch (e) {}
        notifyRouteListeners();
      }

      // 4. Sincronizar Terrenos 2MT
      if (data.hexTerrain && typeof data.hexTerrain === "object") {
        hexTerrainCache = data.hexTerrain;
        try {
          localStorage.setItem(HEX_TERRAIN_KEY, JSON.stringify(data.hexTerrain));
        } catch (e) {}
        notifyHexTerrainListeners();
      }

      // 5. Sincronizar Ríos Revelados
      if (Array.isArray(data.hexRivers)) {
        hexRiversCache = data.hexRivers;
        try {
          localStorage.setItem(HEX_RIVERS_KEY, JSON.stringify(data.hexRivers));
        } catch (e) {}
        notifyHexRiversListeners();
      }

      isRemoteUpdate = false;
      updateSyncStatus("online");
    } else {
      // El documento en la nube aún no existe; subimos el estado inicial
      pushStateToCloud();
      updateSyncStatus("online");
    }
  }, (error) => {
    console.warn("Aviso Firebase Firestore (usando respaldo local):", error.message);
    updateSyncStatus("offline");
  });

  // Timeout de seguridad: si Firestore tarda más de 3 segundos (por lentitud, adblocker o red),
  // pasar automáticamente a 'offline' (Modo Local) para que la interfaz nunca se quede en 'Conectando...'
  setTimeout(() => {
    if (syncStatus === "connecting") {
      updateSyncStatus("offline");
    }
  }, 3000);
} catch (err) {
  console.warn("Aviso inicialización Firebase (usando respaldo local):", err);
  updateSyncStatus("offline");
}

// Envío diferido a Firestore (Debounce) para optimizar escrituras
function pushStateToCloud() {
  if (!db || !campaignDocRef || isRemoteUpdate) return;
  updateSyncStatus("syncing");

  if (syncDebounceTimer) {
    clearTimeout(syncDebounceTimer);
  }

  syncDebounceTimer = setTimeout(async () => {
    try {
      const payload = {
        markers: getMarkers(),
        party: getPartyPosition(),
        route: getRoute(),
        hexTerrain: getHexTerrain(),
        hexRivers: getRevealedRivers(),
        updatedAt: Date.now()
      };
      // Sin { merge: true } para que al borrar un hexágono del mapa hexTerrain se elimine también en Firestore
      await setDoc(campaignDocRef, payload);
      updateSyncStatus("online");
    } catch (err) {
      console.warn("Error guardando en Firestore:", err);
      updateSyncStatus("offline");
    }
  }, 300);
}

// Notificador de Estado de Sincronización
export function subscribeSyncStatus(callback) {
  syncListeners.push(callback);
  callback(syncStatus);
  return () => {
    syncListeners = syncListeners.filter(cb => cb !== callback);
  };
}

function updateSyncStatus(status) {
  if (syncStatus === status) return;
  syncStatus = status;
  syncListeners.forEach(cb => {
    try { cb(syncStatus); } catch (e) { console.error(e); }
  });
}

// --- Marcadores ---
export function getMarkers() {
  if (markersCache !== null) {
    return markersCache;
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    markersCache = raw ? JSON.parse(raw) : getInitialSeedMarkers();
  } catch (err) {
    console.error("Error leyendo localStorage:", err);
    markersCache = getInitialSeedMarkers();
  }
  return markersCache;
}

export function subscribeMarkers(callback) {
  listeners.push(callback);
  callback(getMarkers());
  return () => {
    listeners = listeners.filter(cb => cb !== callback);
  };
}

function notifyListeners() {
  const data = getMarkers();
  listeners.forEach(cb => {
    try {
      cb(data);
    } catch (e) {
      console.error("Error en listener de marcadores:", e);
    }
  });
}

export function saveMarker(markerData) {
  const markers = getMarkers();
  const now = Date.now();

  if (!markerData.id) {
    const newMarker = {
      ...markerData,
      id: "mk_" + now + "_" + Math.random().toString(36).substring(2, 7),
      createdAt: now,
      updatedAt: now
    };
    markers.push(newMarker);
  } else {
    const index = markers.findIndex(m => m.id === markerData.id);
    if (index !== -1) {
      markers[index] = {
        ...markers[index],
        ...markerData,
        updatedAt: now
      };
    } else {
      markers.push({ ...markerData, updatedAt: now });
    }
  }

  persistMarkers(markers);
  notifyListeners();
  pushStateToCloud();
  return markerData;
}

export function deleteMarker(markerId) {
  let markers = getMarkers();
  markers = markers.filter(m => m.id !== markerId);
  persistMarkers(markers);
  notifyListeners();
  pushStateToCloud();
}

function persistMarkers(markers) {
  markersCache = markers;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(markers));
  } catch (err) {
    console.error("Error guardando en localStorage:", err);
  }
}

// --- Posición del Grupo de Aventureros ---
export function getPartyPosition() {
  if (partyCache !== null) return partyCache;
  try {
    const raw = localStorage.getItem(PARTY_KEY);
    partyCache = raw ? JSON.parse(raw) : {
      x: 95.8,
      y: 12.2,
      note: "Campamento base en Puerto Nyanzaru antes de adentrarse en la selva.",
      updatedAt: Date.now()
    };
  } catch (err) {
    partyCache = { x: 95.8, y: 12.2, note: "", updatedAt: Date.now() };
  }
  return partyCache;
}

export function subscribeParty(callback) {
  partyListeners.push(callback);
  callback(getPartyPosition());
  return () => {
    partyListeners = partyListeners.filter(cb => cb !== callback);
  };
}

function notifyPartyListeners() {
  const data = getPartyPosition();
  partyListeners.forEach(cb => {
    try { cb(data); } catch (e) { console.error(e); }
  });
}

export function savePartyPosition(posData) {
  const current = getPartyPosition();
  partyCache = {
    ...current,
    ...posData,
    updatedAt: Date.now()
  };
  try {
    localStorage.setItem(PARTY_KEY, JSON.stringify(partyCache));
  } catch (err) {
    console.error("Error guardando posición del grupo:", err);
  }
  notifyPartyListeners();
  pushStateToCloud();
  return partyCache;
}

// --- Ruta / Camino de Expedición ---
export function getRoute() {
  if (routeCache !== null) return routeCache;
  try {
    const raw = localStorage.getItem(ROUTE_KEY);
    routeCache = raw ? JSON.parse(raw) : null;
  } catch (err) {
    routeCache = null;
  }
  return routeCache;
}

export function subscribeRoute(callback) {
  routeListeners.push(callback);
  callback(getRoute());
  return () => {
    routeListeners = routeListeners.filter(cb => cb !== callback);
  };
}

function notifyRouteListeners() {
  const data = getRoute();
  routeListeners.forEach(cb => {
    try { cb(data); } catch (e) { console.error(e); }
  });
}

export function saveRoute(routeData) {
  routeCache = routeData;
  try {
    if (routeData) {
      localStorage.setItem(ROUTE_KEY, JSON.stringify(routeData));
    } else {
      localStorage.removeItem(ROUTE_KEY);
    }
  } catch (err) {
    console.error("Error guardando ruta:", err);
  }
  notifyRouteListeners();
  pushStateToCloud();
  return routeCache;
}

export function clearRoute() {
  return saveRoute(null);
}

// --- Seguridad y PIN de DM (Hardcodeado: 199117) ---
const HARDCODED_DM_PIN_HASH = "03b25491583e5cd5bc43418c39ce2cce5c60adc498a3f9ec5bd33052b622a965";

async function hashPin(pin) {
  const enc = new TextEncoder().encode(String(pin).trim());
  const buf = await crypto.subtle.digest("SHA-256", enc);
  return Array.from(new Uint8Array(buf))
    .map(b => b.toString(16).padStart(2, "0"))
    .join("");
}

export function hasDmPin() {
  return true;
}

export async function setDmPin(_pin) {
  // El código de DM está fijado en el sistema
  return true;
}

export async function verifyDmPin(pin) {
  try {
    const computed = await hashPin(pin);
    return computed === HARDCODED_DM_PIN_HASH;
  } catch (err) {
    console.error("Error verificando PIN:", err);
    return false;
  }
}

// --- Facciones de Campaña ---
const DEFAULT_FACTIONS = [];
const LEGACY_DEFAULT_FACTION_IDS = new Set([
  "fac_batiri", "fac_flaming_fist", "fac_undead", "fac_grung", "fac_yuanti", "fac_aarakocra"
]);

export function getFactions() {
  if (factionsCache !== null) return factionsCache;
  try {
    const raw = localStorage.getItem(FACTIONS_KEY);
    if (!raw) {
      factionsCache = [];
      return factionsCache;
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      // Filtrar las facciones predeterminadas de ejemplo si aún residen en el localStorage
      const cleaned = parsed.filter(f => !LEGACY_DEFAULT_FACTION_IDS.has(f.id));
      if (cleaned.length !== parsed.length) {
        localStorage.setItem(FACTIONS_KEY, JSON.stringify(cleaned));
      }
      factionsCache = cleaned;
    } else {
      factionsCache = [];
    }
  } catch (err) {
    factionsCache = [];
  }
  return factionsCache;
}

export function subscribeFactions(callback) {
  factionsListeners.push(callback);
  callback(getFactions());
  return () => {
    factionsListeners = factionsListeners.filter(cb => cb !== callback);
  };
}

function notifyFactionsListeners() {
  const data = getFactions();
  factionsListeners.forEach(cb => {
    try { cb(data); } catch (e) { console.error(e); }
  });
}

export function saveFaction(factionData) {
  const factions = [...getFactions()];
  if (!factionData.id) {
    const newFac = {
      ...factionData,
      id: "fac_" + Date.now() + "_" + Math.random().toString(36).substring(2, 6)
    };
    factions.push(newFac);
  } else {
    const idx = factions.findIndex(f => f.id === factionData.id);
    if (idx !== -1) {
      factions[idx] = { ...factions[idx], ...factionData };
    } else {
      factions.push(factionData);
    }
  }
  factionsCache = factions;
  try {
    localStorage.setItem(FACTIONS_KEY, JSON.stringify(factions));
  } catch (err) {
    console.error("Error guardando facciones:", err);
  }
  notifyFactionsListeners();
  return factions;
}

export function deleteFaction(factionId) {
  let factions = getFactions().filter(f => f.id !== factionId);
  factionsCache = factions;
  try {
    localStorage.setItem(FACTIONS_KEY, JSON.stringify(factions));
  } catch (err) {
    console.error(err);
  }
  notifyFactionsListeners();

  // Limpiar también las referencias a esta facción en los hexágonos
  const hexMap = getHexFactions();
  let changed = false;
  for (const hexId in hexMap) {
    if (hexMap[hexId].includes(factionId)) {
      hexMap[hexId] = hexMap[hexId].filter(id => id !== factionId);
      if (hexMap[hexId].length === 0) {
        delete hexMap[hexId];
      }
      changed = true;
    }
  }
  if (changed) {
    persistHexFactions(hexMap);
  }
}

// --- Territorios Hexagonales (hexFactions: { [hexId]: string[] }) ---
export function getHexFactions() {
  if (hexFactionsCache !== null) return hexFactionsCache;
  try {
    const raw = localStorage.getItem(HEX_FACTIONS_KEY);
    if (!raw) {
      hexFactionsCache = {};
      return hexFactionsCache;
    }
    const map = JSON.parse(raw);
    let changed = false;
    for (const hexId in map) {
      if (Array.isArray(map[hexId])) {
        const filtered = map[hexId].filter(id => !LEGACY_DEFAULT_FACTION_IDS.has(id));
        if (filtered.length !== map[hexId].length) {
          changed = true;
          if (filtered.length > 0) {
            map[hexId] = filtered;
          } else {
            delete map[hexId];
          }
        }
      }
    }
    if (changed) {
      localStorage.setItem(HEX_FACTIONS_KEY, JSON.stringify(map));
    }
    hexFactionsCache = map;
  } catch (err) {
    hexFactionsCache = {};
  }
  return hexFactionsCache;
}

export function subscribeHexFactions(callback) {
  hexFactionsListeners.push(callback);
  callback(getHexFactions());
  return () => {
    hexFactionsListeners = hexFactionsListeners.filter(cb => cb !== callback);
  };
}

function persistHexFactions(hexMap) {
  hexFactionsCache = hexMap;
  try {
    localStorage.setItem(HEX_FACTIONS_KEY, JSON.stringify(hexMap));
  } catch (err) {
    console.error("Error guardando hexFactions:", err);
  }
  hexFactionsListeners.forEach(cb => {
    try { cb(hexFactionsCache); } catch (e) { console.error(e); }
  });
}

export function toggleHexFaction(hexId, factionId) {
  const hexMap = { ...getHexFactions() };
  const current = hexMap[hexId] ? [...hexMap[hexId]] : [];
  let updated;
  if (current.includes(factionId)) {
    updated = current.filter(id => id !== factionId);
  } else {
    updated = [...current, factionId];
  }

  if (updated.length === 0) {
    delete hexMap[hexId];
  } else {
    hexMap[hexId] = updated;
  }

  persistHexFactions(hexMap);
  return hexMap;
}

export function clearHexFactions() {
  persistHexFactions({});
}

// --- Ajustes e Imagen del Mapa de DM (IndexedDB) ---
const IDB_NAME = "ChultMapDB_v1";
const IDB_STORE = "dm_images";

function openIndexedDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveCustomDmMapImage(fileBlob) {
  try {
    const db = await openIndexedDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).put(fileBlob, "custom_dm_map");
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.error("Error guardando imagen en IndexedDB:", err);
    throw err;
  }
}

export async function getCustomDmMapImage() {
  try {
    const db = await openIndexedDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, "readonly");
      const req = tx.objectStore(IDB_STORE).get("custom_dm_map");
      req.onsuccess = () => {
        if (req.result) {
          resolve(URL.createObjectURL(req.result));
        } else {
          resolve(null);
        }
      };
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn("No se pudo cargar imagen personalizada de IndexedDB:", err);
    return null;
  }
}

export async function clearCustomDmMapImage() {
  try {
    const db = await openIndexedDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).delete("custom_dm_map");
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.error(err);
  }
}

export function getDmMapSettings() {
  try {
    const raw = localStorage.getItem(DM_MAP_SETTINGS_KEY);
    return raw ? JSON.parse(raw) : { sourceUrl: "mapa_dm.jpg", isCustom: false };
  } catch (err) {
    return { sourceUrl: "mapa_dm.jpg", isCustom: false };
  }
}

export function saveDmMapSettings(settings) {
  try {
    localStorage.setItem(DM_MAP_SETTINGS_KEY, JSON.stringify(settings));
  } catch (err) {
    console.error(err);
  }
}

// --- Terrenos Hexagonales (Biomas 2MT) ---
export function getHexTerrain() {
  if (hexTerrainCache !== null) return hexTerrainCache;
  try {
    const raw = localStorage.getItem(HEX_TERRAIN_KEY);
    hexTerrainCache = raw ? JSON.parse(raw) : {};
  } catch (err) {
    hexTerrainCache = {};
  }
  return hexTerrainCache;
}

export function subscribeHexTerrain(callback) {
  hexTerrainListeners.push(callback);
  callback(getHexTerrain());
  return () => {
    hexTerrainListeners = hexTerrainListeners.filter(cb => cb !== callback);
  };
}

function notifyHexTerrainListeners() {
  const data = getHexTerrain();
  hexTerrainListeners.forEach(cb => {
    try { cb(data); } catch (e) { console.error(e); }
  });
}

function persistHexTerrain(terrainMap) {
  hexTerrainCache = terrainMap;
  try {
    localStorage.setItem(HEX_TERRAIN_KEY, JSON.stringify(terrainMap));
  } catch (err) {
    console.error("Error guardando terrenos:", err);
  }
  notifyHexTerrainListeners();
  pushStateToCloud();
}

export function setHexBiome(hexId, biomeId, totalVariants = 1) {
  const current = { ...getHexTerrain() };
  const existing = current[hexId];
  if (existing && existing.biomeId === biomeId) {
    current[hexId] = {
      biomeId,
      variantIdx: (existing.variantIdx + 1) % Math.max(1, totalVariants)
    };
  } else {
    current[hexId] = {
      biomeId,
      variantIdx: Math.floor(Math.random() * Math.max(1, totalVariants))
    };
  }
  persistHexTerrain(current);
  return current;
}

export function removeHexBiome(hexId) {
  const current = { ...getHexTerrain() };
  if (current[hexId]) {
    delete current[hexId];
    persistHexTerrain(current);
  }
  return current;
}

// --- Ríos Revelados por Hexágono ---
export function getRevealedRivers() {
  if (hexRiversCache !== null) return hexRiversCache;
  try {
    const raw = localStorage.getItem(HEX_RIVERS_KEY);
    hexRiversCache = raw ? JSON.parse(raw) : [];
  } catch (err) {
    hexRiversCache = [];
  }
  return hexRiversCache;
}

export function subscribeRevealedRivers(callback) {
  hexRiversListeners.push(callback);
  callback(getRevealedRivers());
  return () => {
    hexRiversListeners = hexRiversListeners.filter(cb => cb !== callback);
  };
}

function notifyHexRiversListeners() {
  const data = getRevealedRivers();
  hexRiversListeners.forEach(cb => {
    try { cb(data); } catch (e) { console.error(e); }
  });
}

function persistRevealedRivers(riversList) {
  hexRiversCache = riversList;
  try {
    localStorage.setItem(HEX_RIVERS_KEY, JSON.stringify(riversList));
  } catch (err) {
    console.error("Error guardando ríos:", err);
  }
  notifyHexRiversListeners();
  pushStateToCloud();
}

export function toggleHexRiver(hexId) {
  const list = [...getRevealedRivers()];
  const idx = list.indexOf(hexId);
  if (idx !== -1) {
    list.splice(idx, 1);
  } else {
    list.push(hexId);
  }
  persistRevealedRivers(list);
  return list;
}

export function removeHexRiver(hexId) {
  const list = getRevealedRivers();
  if (list.includes(hexId)) {
    persistRevealedRivers(list.filter(id => id !== hexId));
  }
  return getRevealedRivers();
}

// --- Copia de Seguridad ---
export function exportBackup() {
  const backupObject = {
    version: 5,
    date: new Date().toISOString(),
    markers: getMarkers(),
    party: getPartyPosition(),
    route: getRoute(),
    hexTerrain: getHexTerrain(),
    hexRivers: getRevealedRivers(),
    factions: getFactions(),
    hexFactions: getHexFactions(),
    dmSettings: getDmMapSettings()
  };
  const data = JSON.stringify(backupObject, null, 2);
  const blob = new Blob([data], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `campana_mapa_${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function importBackup(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const imported = JSON.parse(e.target.result);
        if (Array.isArray(imported)) {
          persistMarkers(imported);
          notifyListeners();
          pushStateToCloud();
          resolve(imported.length);
        } else if (imported && Array.isArray(imported.markers)) {
          persistMarkers(imported.markers);
          notifyListeners();
          if (imported.party) {
            savePartyPosition(imported.party);
          }
          if (imported.route !== undefined) {
            saveRoute(imported.route);
          }
          if (imported.hexTerrain && typeof imported.hexTerrain === "object") {
            persistHexTerrain(imported.hexTerrain);
          }
          if (Array.isArray(imported.hexRivers)) {
            persistRevealedRivers(imported.hexRivers);
          }
          if (Array.isArray(imported.factions)) {
            factionsCache = imported.factions;
            localStorage.setItem(FACTIONS_KEY, JSON.stringify(imported.factions));
            notifyFactionsListeners();
          }
          if (imported.hexFactions) {
            persistHexFactions(imported.hexFactions);
          }
          if (imported.dmSettings) {
            saveDmMapSettings(imported.dmSettings);
          }
          pushStateToCloud();
          resolve(imported.markers.length);
        } else {
          reject(new Error("El archivo no tiene el formato de campaña esperado."));
        }
      } catch (err) {
        reject(err);
      }
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });
}

// Marcadores iniciales de ejemplo para Chult
function getInitialSeedMarkers() {
  return [
    {
      id: "mk_port_nyanzaru",
      icon: "settlement",
      title: "Puerto Nyanzaru",
      notes: "La gran ciudad amurallada de Chult. Gobernada por los 7 Príncipes Mercantes. Punto de partida de nuestra expedición.",
      day: "Día 1",
      resolved: false,
      x: 96.5,
      y: 11.8,
      createdAt: Date.now(),
      updatedAt: Date.now()
    },
    {
      id: "mk_bay_chult",
      icon: "water",
      title: "Bahía de Chult",
      notes: "Aguas profundas custodiadas por canoas de guerra y el dios dragón Aremag.",
      day: "Día 1",
      resolved: true,
      x: 84.2,
      y: 4.8,
      createdAt: Date.now(),
      updatedAt: Date.now()
    },
    {
      id: "mk_eastern_mountains",
      icon: "mountain",
      title: "Montañas Orientales",
      notes: "Picos rocosos que descienden hacia la costa. Nidos de pterafolk y gargantas estrechas.",
      day: "Día 2",
      resolved: false,
      x: 96.8,
      y: 25.5,
      createdAt: Date.now(),
      updatedAt: Date.now()
    },
    {
      id: "mk_dense_jungle",
      icon: "forest",
      title: "Selva Virgen de Chult",
      notes: "Densa vegetación con doseles impenetrables. El calor y la humedad exigen constante provisión de agua limpia.",
      day: "Día 3",
      resolved: false,
      x: 78.5,
      y: 28.0,
      createdAt: Date.now(),
      updatedAt: Date.now()
    }
  ];
}
