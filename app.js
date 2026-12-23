// Controlador Principal de la Aplicación de Exploración de Chult
import { MARKER_TYPES, getMarkerType } from "./icons.js";
import {
  getMarkers,
  saveMarker,
  deleteMarker,
  subscribeMarkers,
  getPartyPosition,
  savePartyPosition,
  subscribeParty,
  getRoute,
  saveRoute,
  clearRoute,
  subscribeRoute,
  exportBackup,
  importBackup,
  hasDmPin,
  setDmPin,
  verifyDmPin,
  getFactions,
  saveFaction,
  deleteFaction,
  subscribeFactions,
  getHexFactions,
  toggleHexFaction,
  subscribeHexFactions,
  getDmMapSettings,
  saveDmMapSettings,
  getCustomDmMapImage,
  saveCustomDmMapImage,
  subscribeSyncStatus,
  getHexTerrain,
  subscribeHexTerrain,
  setHexBiome,
  removeHexBiome,
  getRevealedRivers,
  subscribeRevealedRivers,
  toggleHexRiver,
  removeHexRiver
} from "./storage.js?v=3.2";
import { MapViewer } from "./map-viewer.js";

const TERRAIN_BIOMES = [
  { id: "forest", label: "Bosque", files: ["forest_1.webp", "forest_2.webp", "forest_3.webp", "forest_4.webp", "forest_5.webp"] },
  { id: "plains", label: "Pradera", files: ["plains_1.webp", "plains_2.webp", "plains_3.webp", "plains_4.webp", "plains_5.webp"] },
  { id: "hill", label: "Colina", files: ["hill_1.webp", "hill_2.webp", "hill_3.webp", "hill_4.webp", "hill_5.webp"] },
  { id: "mountain", label: "Montaña", files: ["mountain_1.webp", "mountain_2.webp", "mountain_3.webp", "mountain_4.webp"] },
  { id: "swamp", label: "Pantano", files: ["swamp_1.webp", "swamp_2.webp", "swamp_3.webp", "swamp_4.webp", "swamp_5.webp"] },
  { id: "volcano", label: "Volcán", files: ["volcano_1.webp", "volcano_2.webp"] },
  { id: "water", label: "Agua", files: ["water_1.webp", "water_2.webp", "water_3.webp", "water_4.webp"] },
  { id: "ruins", label: "Ruinas", files: ["ruins_1.webp"] },
  { id: "settlement", label: "Aldea", files: ["settlement_1.webp", "settlement_2.webp", "settlement_3.webp", "settlement_4.webp"] }
];

const WATER_HEXES = new Set([
  "0316","0402","0403","0416","0417","0501","0502","0503","0515","0516",
  "0601","0602","0603","0615","0616","0617","0701","0715","0716","0801",
  "0802","0811","0815","0816","0817","0901","0909","0915","0916","1001",
  "1002","1010","1016","1017","1101","1107","1108","1115","1116","1205",
  "1206","1207","1208","1216","1217","1304","1305","1306","1307","1316",
  "1405","1406","1407","1416","1417","1504","1505","1506","1507","1515",
  "1516","1605","1606","1607","1616","1617","1705","1706","1712","1715",
  "1716","1805","1806","1807","1813","1816","1817","1902","1903","1906",
  "1907","1911","1912","1916","2001","2002","2003","2010","2011","2016",
  "2017","2101","2102","2103","2109","2110","2111","2116","2201","2202",
  "2203","2206","2208","2209","2210","2211","2216","2217","2301","2302",
  "2303","2304","2305","2307","2309","2316","2401","2402","2403","2404",
  "2405","2410","2416","2417","2501","2502","2503","2516","2603","2616","2617"
]);

function initApp() {
  // Estado local de la interfaz
  let currentFilterCategory = "all";
  let hideResolved = false;
  let searchQuery = "";
  let activeAddIcon = "camp";
  let pendingDeleteId = null;

  // Estado de Visión de DM
  let isDmUnlocked = false;
  let isPeekingActive = false;
  let isFullDmMapActive = false;
  let isPaintingFactions = false;
  let activeFactionId = null;

  // Estado de Terreno
  let activeTerrainTool = "forest"; // biomeId | "river" | "erase"
  let toastTimer = null;

  // Elementos DOM Principales
  const viewportEl = document.getElementById("map-viewport");
  const mapContainerEl = document.getElementById("map-container");
  const mapImageEl = document.getElementById("map-image");
  const hexTilesLayerEl = document.getElementById("hex-tiles-layer");
  const hexGridSvgEl = document.getElementById("hex-grid-svg");
  const riversClipEl = document.getElementById("dm-rivers-clip");
  const dmMapImageEl = document.getElementById("dm-map-image");
  const peekingLensRingEl = document.getElementById("peeking-lens-ring");
  const factionsSvgEl = document.getElementById("factions-svg");
  const hexNumbersSvgEl = document.getElementById("hex-numbers-svg");
  const quickToastEl = document.getElementById("quick-toast");
  const markersLayerEl = document.getElementById("markers-layer");
  const partyLayerEl = document.getElementById("party-layer");
  const routeSvgEl = document.getElementById("route-svg");
  const measureSvgEl = document.getElementById("measure-svg");
  const routeBadgeEl = document.getElementById("route-badge");
  const measureBadgeEl = document.getElementById("measure-badge");

  // Indicador de Sincronización en Tiempo Real
  const syncStatusPill = document.getElementById("sync-status-pill");
  const syncText = document.getElementById("sync-text");

  if (syncStatusPill && syncText) {
    subscribeSyncStatus((status) => {
      syncStatusPill.className = `status-pill sync-${status}`;
      if (status === "online") {
        syncText.textContent = "En vivo (Nube)";
        syncStatusPill.title = "Sincronizado en tiempo real con Firebase Firestore. Todos los jugadores ven los cambios al instante.";
      } else if (status === "syncing") {
        syncText.textContent = "Guardando...";
        syncStatusPill.title = "Guardando cambios en la nube...";
      } else {
        syncText.textContent = "Modo Local";
        syncStatusPill.title = "Trabajando con respaldo local.";
      }
    });
  }

  // Barra de estado y modo
  const modeStatusPill = document.getElementById("mode-status-pill");
  const modeText = document.getElementById("mode-text");
  const btnTerrain = document.getElementById("btn-terrain");
  const terrainBar = document.getElementById("terrain-bar");
  const terrainPalette = document.getElementById("terrain-palette");
  const terrainHint = document.getElementById("terrain-hint");
  const btnCloseTerrain = document.getElementById("btn-close-terrain");
  const btnAddPin = document.getElementById("btn-add-pin");
  const btnMeasure = document.getElementById("btn-measure");
  const btnLocateParty = document.getElementById("btn-locate-party");
  let pendingMoveMarkerId = null;

  // Acceso y Barra de DM
  const btnDmLock = document.getElementById("btn-dm-lock");
  const dmToolbar = document.getElementById("dm-toolbar");
  const btnDmLens = document.getElementById("btn-dm-lens");
  const btnDmFullMap = document.getElementById("btn-dm-full-map");
  const btnDmFactionsToggle = document.getElementById("btn-dm-factions-toggle");
  const btnDmOpenMapSettings = document.getElementById("btn-dm-open-map-settings");
  const btnDmLockout = document.getElementById("btn-dm-lockout");
  const dmActiveMapName = document.getElementById("dm-active-map-name");
  const dmFactionsSubpanel = document.getElementById("dm-factions-subpanel");
  const dmFactionsPalette = document.getElementById("dm-factions-palette");
  const btnAddFaction = document.getElementById("btn-add-faction");

  // Modales de DM
  const dmPinModal = document.getElementById("dm-pin-modal");
  const dmPinModalTitle = document.getElementById("dm-pin-modal-title");
  const dmPinModalDesc = document.getElementById("dm-pin-modal-desc");
  const inputDmPin = document.getElementById("input-dm-pin");
  const dmPinError = document.getElementById("dm-pin-error");
  const btnDmPinClose = document.getElementById("btn-dm-pin-close");
  const btnDmPinCancel = document.getElementById("btn-dm-pin-cancel");
  const btnDmPinSubmit = document.getElementById("btn-dm-pin-submit");

  const dmMapModal = document.getElementById("dm-map-modal");
  const btnDmMapClose = document.getElementById("btn-dm-map-close");
  const btnDmMapCancel = document.getElementById("btn-dm-map-cancel");
  const btnDmMapSave = document.getElementById("btn-dm-map-save");
  const inputDmMapFile = document.getElementById("input-dm-map-file");

  const factionModal = document.getElementById("faction-modal");
  const factionModalTitle = document.getElementById("faction-modal-title");
  const inputFactionId = document.getElementById("input-faction-id");
  const inputFactionName = document.getElementById("input-faction-name");
  const inputFactionColor = document.getElementById("input-faction-color");
  const factionColorHex = document.getElementById("faction-color-hex");
  const factionPresetColorsContainer = document.getElementById("faction-preset-colors");
  const btnFactionDelete = document.getElementById("btn-faction-delete");
  const btnFactionModalClose = document.getElementById("btn-faction-modal-close");
  const btnFactionCancel = document.getElementById("btn-faction-cancel");
  const btnFactionSave = document.getElementById("btn-faction-save");

  // Barra de Camino / Regla
  const routeControlBar = document.getElementById("route-control-bar");
  const routeBarStats = document.getElementById("route-bar-stats");
  const btnUndoRouteStep = document.getElementById("btn-undo-route-step");
  const btnFinishRoute = document.getElementById("btn-finish-route");
  const btnClearRoute = document.getElementById("btn-clear-route");
  const btnCloseRouteMode = document.getElementById("btn-close-route-mode");

  // Barra lateral
  const sidebarDrawer = document.getElementById("sidebar-drawer");
  const btnToggleSidebar = document.getElementById("btn-toggle-sidebar");
  const btnCloseSidebar = document.getElementById("btn-close-sidebar");
  const sidebarBackdrop = document.getElementById("sidebar-backdrop");
  const sidebarCounter = document.getElementById("sidebar-counter");
  const totalMarkersCount = document.getElementById("total-markers-count");
  const inputSearch = document.getElementById("input-search-markers");
  const btnClearSearch = document.getElementById("btn-clear-search");
  const filterPillsContainer = document.getElementById("filter-pills-container");
  const checkboxHideResolved = document.getElementById("checkbox-hide-resolved");
  const sidebarMarkersList = document.getElementById("sidebar-markers-list");

  // Modal de Marcador
  const markerModal = document.getElementById("marker-modal");
  const modalTitle = document.getElementById("modal-title");
  const markerForm = document.getElementById("marker-form");
  const markerFormId = document.getElementById("marker-form-id");
  const markerFormX = document.getElementById("marker-form-x");
  const markerFormY = document.getElementById("marker-form-y");
  const modalCategoryPicker = document.getElementById("modal-category-picker");
  const inputTitle = document.getElementById("marker-title");
  const inputDay = document.getElementById("marker-day");
  const checkboxResolved = document.getElementById("marker-resolved");
  const formGroupSecret = document.getElementById("form-group-secret");
  const markerSecret = document.getElementById("marker-secret");
  const inputNotes = document.getElementById("marker-notes");
  const btnDeleteMarker = document.getElementById("btn-delete-marker");
  const btnMoveMarker = document.getElementById("btn-move-marker");
  const btnCancelMarker = document.getElementById("btn-cancel-marker");
  const btnModalClose = document.getElementById("btn-modal-close");

  // Modal del Grupo
  const partyModal = document.getElementById("party-modal");
  const btnPartyClose = document.getElementById("btn-party-close");
  const btnMovePartyMode = document.getElementById("btn-move-party-mode");
  const inputPartyNotes = document.getElementById("party-notes");
  const btnSavePartyNotes = document.getElementById("btn-save-party-notes");

  // Modal de Confirmación
  const confirmModal = document.getElementById("confirm-modal");
  const btnConfirmCancel = document.getElementById("btn-confirm-cancel");
  const btnConfirmDelete = document.getElementById("btn-confirm-delete");

  // Modal de Backup
  const backupModal = document.getElementById("backup-modal");
  const btnOpenBackup = document.getElementById("btn-open-backup");
  const btnBackupClose = document.getElementById("btn-backup-close");
  const btnBackupOk = document.getElementById("btn-backup-ok");
  const btnExportBackup = document.getElementById("btn-export-backup");
  const btnTriggerImport = document.getElementById("btn-trigger-import");
  const inputImportFile = document.getElementById("input-import-file");

  // Controles flotantes de zoom
  const btnZoomIn = document.getElementById("btn-zoom-in");
  const btnZoomOut = document.getElementById("btn-zoom-out");
  const btnZoomReset = document.getElementById("btn-zoom-reset");
  const btnFullscreen = document.getElementById("btn-fullscreen");

  // Inicializar Visor de Mapa
  const mapViewer = new MapViewer({
    viewportEl,
    mapContainerEl,
    mapImageEl,
    dmMapImageEl,
    peekingLensRingEl,
    factionsSvgEl,
    hexNumbersSvgEl,
    hexTilesLayerEl,
    hexGridSvgEl,
    riversClipEl,
    markersLayerEl,
    partyLayerEl,
    routeSvgEl,
    measureSvgEl,
    routeBadgeEl,
    measureBadgeEl,
    onMarkerClick: (marker) => {
      openEditMarkerModal(marker);
    },
    onMarkerMove: (markerId, finalX, finalY, hexId) => {
      saveMarker({ id: markerId, x: finalX, y: finalY });
    },
    onHexClick: (hexId, snap) => {
      if (isDmUnlocked && isPaintingFactions && activeFactionId) {
        toggleHexFaction(hexId, activeFactionId);
      }
    },
    onTerrainHexClick: (hexId) => {
      handleTerrainHexClick(hexId);
    },
    onMapClick: (percentX, percentY) => {
      const pxX = (percentX / 100) * 2816;
      const pxY = (percentY / 100) * 2048;
      const snap = mapViewer.snapToHexCenter(pxX, pxY);
      const posX = snap ? snap.percentX : percentX;
      const posY = snap ? snap.percentY : percentY;
      openCreateMarkerModal(posX, posY, "camp", snap ? snap.hexId : null);
    },
    onMoveMarkerClick: (percentX, percentY) => {
      if (pendingMoveMarkerId) {
        const pxX = (percentX / 100) * 2816;
        const pxY = (percentY / 100) * 2048;
        const snap = mapViewer.snapToHexCenter(pxX, pxY);
        const posX = snap ? snap.percentX : percentX;
        const posY = snap ? snap.percentY : percentY;
        saveMarker({ id: pendingMoveMarkerId, x: posX, y: posY });
        pendingMoveMarkerId = null;
        setExploreMode();
      }
    },
    onPartyClick: (partyPos) => {
      openPartyModal(partyPos);
    },
    onMovePartyClick: (percentX, percentY) => {
      const pxX = (percentX / 100) * 2816;
      const pxY = (percentY / 100) * 2048;
      const snap = mapViewer.snapToHexCenter(pxX, pxY);
      if (snap) {
        savePartyPosition({
          x: snap.percentX,
          y: snap.percentY,
          hexId: snap.hexId
        });
      } else {
        savePartyPosition({ x: percentX, y: percentY });
      }
      setExploreMode();
    },
    onRouteUpdate: (routeData) => {
      updateRouteBarUI(routeData);
    },
    onRouteFinish: (routeData) => {
      saveRoute(routeData);
      updateRouteBarUI(routeData);
      setExploreMode();
    },
    onRouteDelete: () => {
      clearRoute();
      mapViewer.clearRoute();
      renderSidebarList();
    },
    onRouteBadgeClick: () => {
      setMeasureMode();
    }
  });

  // Renderizar selectores de categorías iniciales
  renderModalCategoryPicker();
  renderFilterPills();

  // Suscribirse a marcadores reactivos
  subscribeMarkers((markers) => {
    updateUIWithMarkers(markers);
  });

  // Suscribirse a la posición del grupo de aventureros
  subscribeParty((partyPos) => {
    mapViewer.renderPartyToken(partyPos, (pos) => openPartyModal(pos));
  });

  // Suscribirse a la ruta / camino guardado
  subscribeRoute((savedRoute) => {
    mapViewer.setSavedRoute(savedRoute);
    updateRouteBarUI(savedRoute);
    renderSidebarList();
  });

  // Suscribirse a terrenos y ríos (sincronizados en vivo)
  subscribeHexTerrain((terrainMap) => {
    mapViewer.renderHexTerrain(terrainMap, TERRAIN_BIOMES);
  });

  subscribeRevealedRivers((riversList) => {
    mapViewer.renderRevealedRivers(riversList);
  });

  function showQuickToast(msg) {
    if (!quickToastEl) return;
    quickToastEl.textContent = msg;
    quickToastEl.classList.add("show");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => quickToastEl.classList.remove("show"), 2200);
  }

  function handleTerrainHexClick(hexId) {
    if (activeTerrainTool === "river") {
      const current = getRevealedRivers();
      if (current.includes(hexId)) {
        toggleHexRiver(hexId);
      } else if (!WATER_HEXES.has(hexId)) {
        showQuickToast("No hay río en este hexágono.");
      } else {
        toggleHexRiver(hexId);
      }
    } else if (activeTerrainTool === "erase") {
      const currentRivers = getRevealedRivers();
      if (currentRivers.includes(hexId)) {
        removeHexRiver(hexId);
      } else {
        removeHexBiome(hexId);
      }
    } else {
      const biome = TERRAIN_BIOMES.find(b => b.id === activeTerrainTool);
      if (!biome) return;
      setHexBiome(hexId, biome.id, biome.files.length);
    }
  }

  function renderTerrainPalette() {
    if (!terrainPalette) return;
    const biomeChips = TERRAIN_BIOMES.map(b => `
      <button type="button" class="terrain-chip ${activeTerrainTool === b.id ? "active" : ""}" data-tool="${b.id}">
        <img src="assets/hex-tiles/${b.files[0]}" alt="">
        <span>${b.label}</span>
      </button>
    `).join("");

    terrainPalette.innerHTML = `
      ${biomeChips}
      <span class="terrain-divider"></span>
      <button type="button" class="terrain-chip river-chip ${activeTerrainTool === "river" ? "active" : ""}" data-tool="river">
        <span class="terrain-chip-icon">🌊</span>
        <span>Río</span>
      </button>
      <button type="button" class="terrain-chip erase-chip ${activeTerrainTool === "erase" ? "active" : ""}" data-tool="erase">
        <span class="terrain-chip-icon">🧹</span>
        <span>Borrar</span>
      </button>
    `;

    terrainPalette.querySelectorAll("[data-tool]").forEach(btn => {
      btn.addEventListener("click", () => {
        activeTerrainTool = btn.dataset.tool;
        mapViewer.setMode("paint_terrain", activeTerrainTool);
        renderTerrainPalette();
        updateTerrainHint();
      });
    });
    updateTerrainHint();
  }

  function updateTerrainHint() {
    if (!terrainHint) return;
    if (activeTerrainTool === "river") {
      terrainHint.textContent = "Clic en un hexágono para añadir o quitar el río";
    } else if (activeTerrainTool === "erase") {
      terrainHint.textContent = "Clic en un hexágono para limpiar río o terreno";
    } else {
      terrainHint.textContent = "Clic en un hexágono para colocar · Repite clic para cambiar estilo";
    }
  }

  function updateRouteBarUI(routeData) {
    if (!routeBarStats) return;
    if (!routeData || !routeData.points || routeData.points.length === 0) {
      routeBarStats.innerHTML = `
        <span class="route-stats-hexes"><strong>0</strong> hex</span>
        <span class="route-stats-sep">•</span>
        <span class="route-stats-miles"><strong>0</strong> millas</span>
        <span class="route-stats-steps">(0 etapas)</span>
      `;
    } else {
      routeBarStats.innerHTML = `
        <span class="route-stats-hexes"><strong>${routeData.totalHexes}</strong> hex</span>
        <span class="route-stats-sep">•</span>
        <span class="route-stats-miles"><strong>${routeData.totalMiles}</strong> millas</span>
        <span class="route-stats-steps">(${routeData.points.length} etapas)</span>
      `;
    }
  }

  // ==========================================================================
  // Manejo de Modos: Explorar, Terreno, Añadir Nota, Medir, Mover Grupo
  // ==========================================================================
  if (btnTerrain) {
    btnTerrain.addEventListener("click", () => {
      if (mapViewer.mode === "paint_terrain") {
        setExploreMode();
      } else {
        setTerrainMode();
      }
    });
  }

  if (btnCloseTerrain) {
    btnCloseTerrain.addEventListener("click", () => {
      setExploreMode();
    });
  }

  btnAddPin.addEventListener("click", () => {
    if (mapViewer.mode === "add_pin" || mapViewer.mode === "move_marker") {
      setExploreMode();
    } else {
      setAddPinMode();
    }
  });

  btnMeasure.addEventListener("click", () => {
    if (mapViewer.mode === "measure") {
      setExploreMode();
    } else {
      setMeasureMode();
    }
  });

  function closeOtherToolbars() {
    routeControlBar.classList.add("hidden");
    if (terrainBar) terrainBar.classList.add("hidden");
    document.body.classList.remove("terrain-open");
    if (isPaintingFactions) {
      isPaintingFactions = false;
      btnDmFactionsToggle.classList.remove("active");
      dmFactionsSubpanel.classList.add("hidden");
    }
  }

  function resetNavButtons() {
    if (btnTerrain) {
      btnTerrain.classList.remove("btn-secondary");
      btnTerrain.classList.add("btn-primary");
      btnTerrain.innerHTML = '<span class="btn-icon">🗺️</span><span class="btn-label">Terreno</span>';
    }
    btnAddPin.classList.remove("btn-primary");
    btnAddPin.classList.add("btn-secondary");
    btnAddPin.innerHTML = '<span class="btn-icon">📍</span><span class="btn-label">+ Nota</span>';

    btnMeasure.classList.remove("btn-primary");
    btnMeasure.classList.add("btn-secondary");
    btnMeasure.innerHTML = '<span class="btn-icon">📏</span><span class="btn-label">Camino</span>';
  }

  function setExploreMode() {
    pendingMoveMarkerId = null;
    closeOtherToolbars();
    mapViewer.setMode("explore");
    modeStatusPill.className = "status-pill mode-explore";
    modeText.textContent = "Explorar";
    resetNavButtons();
  }

  function setTerrainMode() {
    pendingMoveMarkerId = null;
    closeOtherToolbars();
    resetNavButtons();
    mapViewer.setMode("paint_terrain", activeTerrainTool);
    if (terrainBar) terrainBar.classList.remove("hidden");
    document.body.classList.add("terrain-open");
    renderTerrainPalette();

    modeStatusPill.className = "status-pill mode-adding";
    modeText.textContent = "Terreno";

    if (btnTerrain) {
      btnTerrain.classList.remove("btn-primary");
      btnTerrain.classList.add("btn-secondary");
      btnTerrain.innerHTML = '<span class="btn-icon">✕</span><span class="btn-label">Cerrar</span>';
    }
  }

  function setAddPinMode() {
    pendingMoveMarkerId = null;
    closeOtherToolbars();
    resetNavButtons();
    mapViewer.setMode("add_pin");
    modeStatusPill.className = "status-pill mode-adding";
    modeText.textContent = "Añadir nota";

    btnAddPin.classList.remove("btn-secondary");
    btnAddPin.classList.add("btn-primary");
    btnAddPin.innerHTML = '<span class="btn-icon">✕</span><span class="btn-label">Cancelar</span>';
  }

  function setMoveMarkerMode() {
    closeOtherToolbars();
    resetNavButtons();
    mapViewer.setMode("move_marker");
    modeStatusPill.className = "status-pill mode-adding";
    modeText.textContent = "Toca el hexágono de destino";

    btnAddPin.classList.remove("btn-secondary");
    btnAddPin.classList.add("btn-primary");
    btnAddPin.innerHTML = '<span class="btn-icon">✕</span><span class="btn-label">Cancelar</span>';
  }

  function setMeasureMode() {
    closeOtherToolbars();
    resetNavButtons();
    mapViewer.setMode("measure");
    routeControlBar.classList.remove("hidden");
    modeStatusPill.className = "status-pill mode-adding";
    modeText.textContent = "Camino";

    btnMeasure.classList.remove("btn-secondary");
    btnMeasure.classList.add("btn-primary");
    btnMeasure.innerHTML = '<span class="btn-icon">✕</span><span class="btn-label">Cerrar</span>';
  }

  // Botones de acción de la barra de camino
  btnUndoRouteStep.addEventListener("click", () => {
    mapViewer.undoRouteStep();
  });

  btnFinishRoute.addEventListener("click", () => {
    mapViewer.finishRoute();
  });

  btnClearRoute.addEventListener("click", () => {
    clearRoute();
    mapViewer.clearRoute();
    renderSidebarList();
  });

  btnCloseRouteMode.addEventListener("click", () => {
    setExploreMode();
  });

  // Atajos de teclado para trazar el camino
  window.addEventListener("keydown", (e) => {
    if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA") return;
    if (mapViewer.mode === "measure") {
      if (e.key === "Backspace" || (e.key === "z" && (e.ctrlKey || e.metaKey))) {
        e.preventDefault();
        mapViewer.undoRouteStep();
      } else if (e.key === "Enter") {
        e.preventDefault();
        mapViewer.finishRoute();
      } else if (e.key === "Escape") {
        e.preventDefault();
        setExploreMode();
      }
    } else if (e.key === "Escape" && mapViewer.mode === "paint_terrain") {
      e.preventDefault();
      setExploreMode();
    }
  });

  function setMovePartyMode() {
    mapViewer.setMode("move_party");
    modeStatusPill.className = "status-pill mode-adding";
    modeText.textContent = "📍 Toca el mapa para reubicar al Grupo";
  }

  function renderModalCategoryPicker() {
    modalCategoryPicker.innerHTML = "";
    Object.values(MARKER_TYPES).forEach((type) => {
      const card = document.createElement("div");
      card.className = "category-select-card";
      card.dataset.type = type.id;
      card.style.setProperty("--opt-bg", type.bgColor);
      card.style.setProperty("--opt-border", type.borderColor);
      card.innerHTML = `
        <span class="category-card-icon" style="color: ${type.color}; width: 22px; height: 22px; display: inline-flex; align-items: center; justify-content: center;">${type.svg}</span>
        <span class="category-card-label">${type.label}</span>
      `;
      card.addEventListener("click", () => {
        document.querySelectorAll(".category-select-card").forEach(c => c.classList.remove("active"));
        card.classList.add("active");
      });
      modalCategoryPicker.appendChild(card);
    });
  }

  // ==========================================================================
  // Barra Lateral (Bitácora & Filtros)
  // ==========================================================================
  btnToggleSidebar.addEventListener("click", () => {
    sidebarDrawer.classList.toggle("closed");
    const isOpen = !sidebarDrawer.classList.contains("closed");
    if (window.innerWidth <= 768) {
      sidebarBackdrop.classList.toggle("hidden", !isOpen);
    }
  });

  btnCloseSidebar.addEventListener("click", () => {
    sidebarDrawer.classList.add("closed");
    sidebarBackdrop.classList.add("hidden");
  });

  sidebarBackdrop.addEventListener("click", () => {
    sidebarDrawer.classList.add("closed");
    sidebarBackdrop.classList.add("hidden");
  });

  inputSearch.addEventListener("input", (e) => {
    searchQuery = e.target.value.trim().toLowerCase();
    btnClearSearch.classList.toggle("hidden", searchQuery.length === 0);
    renderSidebarList();
  });

  btnClearSearch.addEventListener("click", () => {
    inputSearch.value = "";
    searchQuery = "";
    btnClearSearch.classList.add("hidden");
    renderSidebarList();
  });

  checkboxHideResolved.addEventListener("change", (e) => {
    hideResolved = e.target.checked;
    mapViewer.renderMarkers(getMarkers(), currentFilterCategory, hideResolved);
    renderSidebarList();
  });

  function renderFilterPills() {
    filterPillsContainer.innerHTML = "";
    const markers = getMarkers();

    const allPill = document.createElement("button");
    allPill.className = `filter-pill ${currentFilterCategory === "all" ? "active" : ""}`;
    const visibleMarkers = getMarkers().filter(m => isDmUnlocked || !m.isSecret);
    const count = visibleMarkers.length;
    allPill.innerHTML = `<span>Todos</span> <span class="badge-count">${count}</span>`;
    allPill.addEventListener("click", () => {
      currentFilterCategory = "all";
      renderFilterPills();
      mapViewer.renderMarkers(getMarkers().filter(m => isDmUnlocked || !m.isSecret), currentFilterCategory, hideResolved);
      renderSidebarList();
    });
    filterPillsContainer.appendChild(allPill);

    Object.values(MARKER_TYPES).forEach((type) => {
      const count = visibleMarkers.filter(m => m.icon === type.id).length;
      const pill = document.createElement("button");
      pill.className = `filter-pill ${currentFilterCategory === type.id ? "active" : ""}`;
      pill.style.setProperty("--pill-bg", type.bgColor);
      pill.style.setProperty("--pill-border", type.borderColor);
      pill.innerHTML = `<span class="filter-pill-icon" style="color: ${type.color}; width: 16px; height: 16px; display: inline-flex; align-items: center; justify-content: center;">${type.svg}</span> <span>${type.label}</span> <span class="badge-count">${count}</span>`;
      pill.addEventListener("click", () => {
        currentFilterCategory = type.id;
        renderFilterPills();
        mapViewer.renderMarkers(getMarkers().filter(m => isDmUnlocked || !m.isSecret), currentFilterCategory, hideResolved);
        renderSidebarList();
      });
      filterPillsContainer.appendChild(pill);
    });
  }

  function updateUIWithMarkers(markers) {
    const visibleMarkers = (markers || []).filter(m => isDmUnlocked || !m.isSecret);
    sidebarCounter.textContent = visibleMarkers.length;
    totalMarkersCount.textContent = `${visibleMarkers.length} descubrimientos`;
    renderFilterPills();
    mapViewer.renderMarkers(visibleMarkers, currentFilterCategory, hideResolved);
    renderSidebarList();
  }

  function renderSidebarList() {
    const allMarkers = getMarkers();
    const markers = allMarkers.filter(m => isDmUnlocked || !m.isSecret);
    const savedRoute = getRoute();
    sidebarMarkersList.innerHTML = "";

    // Si hay un camino trazado, mostrar tarjeta destacada de la expedición
    if (savedRoute && savedRoute.points && savedRoute.points.length >= 2) {
      const routeCard = document.createElement("div");
      routeCard.className = "sidebar-route-card";
      routeCard.innerHTML = `
        <div class="sidebar-route-header">
          <div class="sidebar-route-title-wrap">
            <span class="sidebar-route-emoji">🗺️</span>
            <div>
              <div class="sidebar-route-title">Camino de Expedición</div>
              <div class="sidebar-route-sub">${savedRoute.totalHexes} hex • ${savedRoute.totalMiles} millas (${savedRoute.points.length} etapas)</div>
            </div>
          </div>
          <button type="button" class="btn-sidebar-clear-route" title="Borrar este camino">🗑️ Borrar</button>
        </div>
      `;
      routeCard.querySelector(".btn-sidebar-clear-route").addEventListener("click", (e) => {
        e.stopPropagation();
        clearRoute();
        mapViewer.clearRoute();
        renderSidebarList();
      });
      routeCard.addEventListener("click", () => {
        const firstPt = savedRoute.points[0];
        const percentX = (firstPt.x / 2816) * 100;
        const percentY = (firstPt.y / 2048) * 100;
        mapViewer.focusOnMarker(percentX, percentY, 1.2);
        if (window.innerWidth <= 768) {
          sidebarDrawer.classList.add("closed");
          sidebarBackdrop.classList.add("hidden");
        }
      });
      sidebarMarkersList.appendChild(routeCard);
    }

    const filtered = markers.filter((m) => {
      if (currentFilterCategory !== "all" && m.icon !== currentFilterCategory) {
        return false;
      }
      if (hideResolved && m.resolved) {
        return false;
      }
      if (searchQuery) {
        const typeInfo = getMarkerType(m.icon);
        const displayTitle = m.title || typeInfo.label || "Marcador";
        const titleMatch = displayTitle.toLowerCase().includes(searchQuery);
        const notesMatch = (m.notes || "").toLowerCase().includes(searchQuery);
        const dayMatch = (m.day || "").toLowerCase().includes(searchQuery);
        if (!titleMatch && !notesMatch && !dayMatch) return false;
      }
      return true;
    });

    if (filtered.length === 0) {
      sidebarMarkersList.innerHTML = `
        <div class="empty-state-notice">
          No hay marcadores que coincidan con la búsqueda o filtro.
        </div>
      `;
      return;
    }

    filtered.forEach((m) => {
      const typeInfo = getMarkerType(m.icon);
      const card = document.createElement("div");
      card.className = `sidebar-marker-card ${m.resolved ? "resolved" : ""}`;
      card.style.setProperty("--card-border", typeInfo.borderColor);

      card.innerHTML = `
        <div class="card-header-row">
          <div class="card-title-group">
            <span class="card-icon" style="color: ${typeInfo.color}; width: 18px; height: 18px; display: inline-flex; align-items: center; justify-content: center;">${typeInfo.svg}</span>
            <span class="card-title">${escapeHtml(m.title || typeInfo.label || "Marcador")}</span>
          </div>
          <div class="card-meta-row">
            ${m.day ? `<span class="card-badge-day">${escapeHtml(m.day)}</span>` : ""}
            ${m.isSecret ? `<span class="secret-badge-tag">👁️ Secreto</span>` : ""}
            <span class="card-status-pill ${m.resolved ? "resolved" : ""}">${m.resolved ? "Resuelto" : "Activo"}</span>
          </div>
        </div>
        ${m.notes ? `<p class="card-notes-preview">${escapeHtml(m.notes)}</p>` : ""}
      `;

      card.addEventListener("click", () => {
        mapViewer.focusOnMarker(m.x, m.y, 1.4);
        if (window.innerWidth <= 768) {
          sidebarDrawer.classList.add("closed");
          sidebarBackdrop.classList.add("hidden");
        }
        openEditMarkerModal(m);
      });

      sidebarMarkersList.appendChild(card);
    });
  }

  // ==========================================================================
  // Modal de Marcador (Crear y Editar)
  // ==========================================================================
  function openCreateMarkerModal(percentX, percentY, iconType = "camp", hexId = null) {
    modalTitle.textContent = hexId ? `Nuevo Marcador (Hex #${hexId})` : "Nuevo Marcador";
    markerFormId.value = "";
    markerFormX.value = percentX;
    markerFormY.value = percentY;
    inputTitle.value = "";
    inputDay.value = "";
    inputNotes.value = "";
    checkboxResolved.checked = false;
    if (markerSecret) markerSecret.checked = false;
    btnDeleteMarker.classList.add("hidden");
    if (btnMoveMarker) btnMoveMarker.classList.add("hidden");

    selectModalCategory(iconType);
    markerModal.classList.remove("hidden");
    inputTitle.focus();
  }

  function openEditMarkerModal(marker) {
    modalTitle.textContent = "Editar Marcador";
    markerFormId.value = marker.id;
    markerFormX.value = marker.x;
    markerFormY.value = marker.y;
    inputTitle.value = marker.title || "";
    inputDay.value = marker.day || "";
    inputNotes.value = marker.notes || "";
    checkboxResolved.checked = !!marker.resolved;
    if (markerSecret) markerSecret.checked = !!marker.isSecret;
    btnDeleteMarker.classList.remove("hidden");
    if (btnMoveMarker) btnMoveMarker.classList.remove("hidden");

    selectModalCategory(marker.icon);
    markerModal.classList.remove("hidden");
  }

  function selectModalCategory(typeId) {
    document.querySelectorAll(".category-select-card").forEach((card) => {
      card.classList.toggle("active", card.dataset.type === typeId);
    });
  }

  function getSelectedModalCategory() {
    const active = document.querySelector(".category-select-card.active");
    return active ? active.dataset.type : "camp";
  }

  function closeMarkerModal() {
    markerModal.classList.add("hidden");
  }

  btnCancelMarker.addEventListener("click", closeMarkerModal);
  btnModalClose.addEventListener("click", closeMarkerModal);

  markerForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const title = inputTitle.value.trim();

    const markerData = {
      id: markerFormId.value || undefined,
      x: parseFloat(markerFormX.value),
      y: parseFloat(markerFormY.value),
      icon: getSelectedModalCategory(),
      title: title,
      day: inputDay.value.trim(),
      notes: inputNotes.value.trim(),
      resolved: checkboxResolved.checked,
      isSecret: markerSecret ? Boolean(markerSecret.checked) : false
    };

    saveMarker(markerData);
    closeMarkerModal();
    setExploreMode();
  });

  // Botón de reubicar marcador desde modal
  if (btnMoveMarker) {
    btnMoveMarker.addEventListener("click", () => {
      pendingMoveMarkerId = markerFormId.value;
      closeMarkerModal();
      setMoveMarkerMode();
    });
  }

  // Eliminación con confirmación
  btnDeleteMarker.addEventListener("click", () => {
    pendingDeleteId = markerFormId.value;
    confirmModal.classList.remove("hidden");
  });

  btnConfirmCancel.addEventListener("click", () => {
    confirmModal.classList.add("hidden");
    pendingDeleteId = null;
  });

  btnConfirmDelete.addEventListener("click", () => {
    if (pendingDeleteId) {
      deleteMarker(pendingDeleteId);
      pendingDeleteId = null;
      confirmModal.classList.add("hidden");
      closeMarkerModal();
    }
  });

  // ==========================================================================
  // Posición del Grupo de Aventureros
  // ==========================================================================
  btnLocateParty.addEventListener("click", () => {
    const party = getPartyPosition();
    mapViewer.focusOnMarker(party.x, party.y, 1.4);
    openPartyModal(party);
  });

  function openPartyModal(partyPos) {
    const pxX = (partyPos.x / 100) * 2816;
    const pxY = (partyPos.y / 100) * 2048;
    const snap = mapViewer.snapToHexCenter(pxX, pxY);
    const hexBadgeEl = document.getElementById("party-modal-hex-pill");
    if (hexBadgeEl) {
      hexBadgeEl.textContent = snap ? `Hexágono #${snap.hexId}` : "Chult";
    }
    inputPartyNotes.value = partyPos.note || "";
    partyModal.classList.remove("hidden");
  }

  btnPartyClose.addEventListener("click", () => {
    partyModal.classList.add("hidden");
  });

  btnSavePartyNotes.addEventListener("click", () => {
    savePartyPosition({ note: inputPartyNotes.value.trim() });
    partyModal.classList.add("hidden");
  });

  btnMovePartyMode.addEventListener("click", () => {
    partyModal.classList.add("hidden");
    setMovePartyMode();
  });

  // ==========================================================================
  // Modal de Copia de Seguridad
  // ==========================================================================
  btnOpenBackup.addEventListener("click", () => {
    backupModal.classList.remove("hidden");
  });

  btnBackupClose.addEventListener("click", () => {
    backupModal.classList.add("hidden");
  });

  btnBackupOk.addEventListener("click", () => {
    backupModal.classList.add("hidden");
  });

  btnExportBackup.addEventListener("click", () => {
    exportBackup();
  });

  btnTriggerImport.addEventListener("click", () => {
    inputImportFile.click();
  });

  inputImportFile.addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const count = await importBackup(file);
      alert(`¡Copia restaurada con éxito! Se cargaron ${count} marcadores.`);
      backupModal.classList.add("hidden");
    } catch (err) {
      alert("Error al importar el archivo: " + err.message);
    }
    inputImportFile.value = "";
  });

  // ==========================================================================
  // Suite de Visión de DM: PIN, Lupa Peeking, Facciones y Mapa
  // ==========================================================================

  // Inicializar fuente del mapa de DM (IndexedDB o archivo predeterminado)
  async function initDmMapSource() {
    const settings = getDmMapSettings();
    if (settings.isCustom) {
      const customUrl = await getCustomDmMapImage();
      if (customUrl) {
        mapViewer.setDmMapSource(customUrl);
        if (dmActiveMapName) dmActiveMapName.textContent = "Mapa: Personalizado";
        return;
      }
    }
    const legacyDefaults = ["MAPS - Chult 2.0 DM.png", "Chult 2.0 - DM.png"];
    const defaultUrl = (settings.sourceUrl && !legacyDefaults.includes(settings.sourceUrl))
      ? settings.sourceUrl
      : "mapa_dm.jpg";
    mapViewer.setDmMapSource(defaultUrl);
    if (dmActiveMapName) dmActiveMapName.textContent = "Mapa: DM";
  }
  initDmMapSource();

  // Suscribirse a cambios en facciones y territorios
  subscribeFactions((factions) => {
    if (isDmUnlocked) {
      renderFactionsPalette();
      mapViewer.renderFactions(getHexFactions(), factions, true);
    }
  });

  subscribeHexFactions((hexFactions) => {
    if (isDmUnlocked) {
      mapViewer.renderFactions(hexFactions, getFactions(), true);
    }
  });

  // --- Manejo del PIN y Desbloqueo de Sesión de DM ---
  function openDmPinModal() {
    dmPinModalTitle.textContent = "Acceso de DM";
    dmPinModalDesc.textContent = "Ingresa tu PIN de seguridad para acceder a la visión de DM:";
    btnDmPinSubmit.textContent = "Desbloquear";
    inputDmPin.value = "";
    dmPinError.classList.add("hidden");
    dmPinModal.classList.remove("hidden");
    setTimeout(() => inputDmPin.focus(), 100);
  }

  function closeDmPinModal() {
    dmPinModal.classList.add("hidden");
    inputDmPin.value = "";
    dmPinError.classList.add("hidden");
  }

  btnDmLock.addEventListener("click", () => {
    if (isDmUnlocked) {
      // Si ya está desbloqueado, alternar visibilidad de la barra o confirmar bloqueo
      dmToolbar.classList.toggle("hidden");
    } else {
      openDmPinModal();
    }
  });

  btnDmPinClose.addEventListener("click", closeDmPinModal);
  btnDmPinCancel.addEventListener("click", closeDmPinModal);

  async function handlePinSubmit() {
    const pin = inputDmPin.value.trim();
    if (!pin) {
      dmPinError.textContent = "Ingresa el PIN de acceso.";
      dmPinError.classList.remove("hidden");
      return;
    }

    const isValid = await verifyDmPin(pin);
    if (isValid) {
      closeDmPinModal();
      unlockDmMode();
    } else {
      dmPinError.textContent = "PIN incorrecto. Inténtalo de nuevo.";
      dmPinError.classList.remove("hidden");
      inputDmPin.value = "";
      inputDmPin.focus();
    }
  }

  btnDmPinSubmit.addEventListener("click", handlePinSubmit);
  inputDmPin.addEventListener("keydown", (e) => {
    if (e.key === "Enter") handlePinSubmit();
    if (e.key === "Escape") closeDmPinModal();
  });

  // Atajo de teclado discreto: Ctrl + Shift + D
  window.addEventListener("keydown", (e) => {
    if (e.ctrlKey && e.shiftKey && (e.key === "D" || e.key === "d")) {
      e.preventDefault();
      if (!isDmUnlocked) {
        openDmPinModal();
      } else {
        lockDmMode();
      }
    }
  });

  function unlockDmMode() {
    isDmUnlocked = true;
    btnDmLock.classList.add("is-unlocked");
    btnDmLock.innerHTML = "👑";
    btnDmLock.title = "Dungeon Master (Sesión Abierta)";
    dmToolbar.classList.remove("hidden");
    if (formGroupSecret) formGroupSecret.classList.remove("hidden");

    // Actualizar marcadores para mostrar los secretos
    updateUIWithMarkers(getMarkers());

    // Actualizar capa de facciones
    mapViewer.renderFactions(getHexFactions(), getFactions(), true);
    renderFactionsPalette();
  }

  function lockDmMode() {
    isDmUnlocked = false;
    isPeekingActive = false;
    isFullDmMapActive = false;
    isPaintingFactions = false;

    mapViewer.setPeekingLensActive(false);
    mapViewer.setFullDmMapVisible(false);
    mapViewer.setMode("explore");

    btnDmLens.classList.remove("active");
    btnDmFullMap.classList.remove("active");
    btnDmFactionsToggle.classList.remove("active");
    dmFactionsSubpanel.classList.add("hidden");

    btnDmLock.classList.remove("is-unlocked");
    btnDmLock.innerHTML = "🔒";
    btnDmLock.title = "Acceso de DM";
    dmToolbar.classList.add("hidden");
    if (formGroupSecret) formGroupSecret.classList.add("hidden");

    // Filtrar marcadores (los secretos desaparecen del DOM)
    updateUIWithMarkers(getMarkers());

    // Limpiar capa de facciones de la pantalla
    mapViewer.renderFactions({}, [], false);
  }

  btnDmLockout.addEventListener("click", () => {
    lockDmMode();
  });

  // --- Botón de Lupa Peeking ---
  btnDmLens.addEventListener("click", () => {
    if (!isDmUnlocked) return;
    isPeekingActive = !isPeekingActive;
    if (isPeekingActive) {
      isFullDmMapActive = false;
      mapViewer.setFullDmMapVisible(false);
      btnDmFullMap.classList.remove("active");
    }
    mapViewer.setPeekingLensActive(isPeekingActive);
    btnDmLens.classList.toggle("active", isPeekingActive);
  });

  // --- Botón de Mapa DM Completo ---
  btnDmFullMap.addEventListener("click", () => {
    if (!isDmUnlocked) return;
    isFullDmMapActive = !isFullDmMapActive;
    if (isFullDmMapActive) {
      isPeekingActive = false;
      mapViewer.setPeekingLensActive(false);
      btnDmLens.classList.remove("active");
    }
    mapViewer.setFullDmMapVisible(isFullDmMapActive);
    btnDmFullMap.classList.toggle("active", isFullDmMapActive);
  });

  // --- Herramienta de Delimitación de Facciones ---
  btnDmFactionsToggle.addEventListener("click", () => {
    if (!isDmUnlocked) return;
    const nextState = !isPaintingFactions;
    if (nextState) {
      closeOtherToolbars();
      resetNavButtons();
      isPaintingFactions = true;
      btnDmFactionsToggle.classList.add("active");
      dmFactionsSubpanel.classList.remove("hidden");
      mapViewer.setMode("paint_faction");
      const factions = getFactions();
      if (!activeFactionId && factions.length > 0) {
        activeFactionId = factions[0].id;
      }
      renderFactionsPalette();
    } else {
      setExploreMode();
    }
  });

  // 25 Colores Vivos y de Alto Contraste Curados para el Mapa de Chult
  const FACTION_PRESET_COLORS = [
    { hex: "#ef4444", name: "Rojo Carmesí" },
    { hex: "#dc2626", name: "Rojo Escarlata" },
    { hex: "#f43f5e", name: "Rosa Rubí" },
    { hex: "#e11d48", name: "Carmín Intenso" },
    { hex: "#f97316", name: "Naranja Fuego" },
    { hex: "#ea580c", name: "Naranja Lava" },
    { hex: "#f59e0b", name: "Ámbar Dorado" },
    { hex: "#d97706", name: "Oro Ocre" },
    { hex: "#eab308", name: "Oro Dragón" },
    { hex: "#facc15", name: "Amarillo Neón" },
    { hex: "#84cc16", name: "Verde Lima" },
    { hex: "#22c55e", name: "Verde Esmeralda" },
    { hex: "#10b981", name: "Verde Jade" },
    { hex: "#14b8a6", name: "Turquesa Selva" },
    { hex: "#06b6d4", name: "Cian Glacial" },
    { hex: "#0ea5e9", name: "Azul Celeste" },
    { hex: "#38bdf8", name: "Azul Cielo" },
    { hex: "#2563eb", name: "Azul Real" },
    { hex: "#4f46e5", name: "Azul Índigo" },
    { hex: "#7c3aed", name: "Violeta Místico" },
    { hex: "#8b5cf6", name: "Amatista" },
    { hex: "#a855f7", name: "Púrpura Arcano" },
    { hex: "#d946ef", name: "Magenta Neón" },
    { hex: "#ec4899", name: "Fucsia Intenso" },
    { hex: "#fb7185", name: "Coral Brillante" }
  ];

  function initFactionPresetColors() {
    if (!factionPresetColorsContainer) return;
    factionPresetColorsContainer.innerHTML = "";
    FACTION_PRESET_COLORS.forEach(({ hex, name }) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "preset-color-swatch";
      btn.style.backgroundColor = hex;
      btn.title = `${name} (${hex})`;
      btn.dataset.color = hex.toLowerCase();
      btn.addEventListener("click", () => {
        selectFactionColor(hex);
      });
      factionPresetColorsContainer.appendChild(btn);
    });
  }

  function selectFactionColor(hex) {
    if (!hex) return;
    inputFactionColor.value = hex;
    factionColorHex.textContent = hex;
    updateActivePresetSwatch(hex);
  }

  function updateActivePresetSwatch(hex) {
    if (!factionPresetColorsContainer) return;
    const target = (hex || "").toLowerCase();
    factionPresetColorsContainer.querySelectorAll(".preset-color-swatch").forEach((swatch) => {
      swatch.classList.toggle("active", swatch.dataset.color === target);
    });
  }

  initFactionPresetColors();

  function openCreateFactionModal() {
    factionModalTitle.textContent = "Nueva Facción";
    inputFactionId.value = "";
    inputFactionName.value = "";
    selectFactionColor("#ef4444");
    btnFactionDelete.classList.add("hidden");
    btnFactionSave.textContent = "Crear Facción";
    factionModal.classList.remove("hidden");
    inputFactionName.focus();
  }

  function openEditFactionModal(fac) {
    factionModalTitle.textContent = "Editar Facción";
    inputFactionId.value = fac.id;
    inputFactionName.value = fac.name;
    selectFactionColor(fac.color || "#ef4444");
    btnFactionDelete.classList.remove("hidden");
    btnFactionSave.textContent = "Guardar Cambios";
    factionModal.classList.remove("hidden");
    inputFactionName.focus();
  }

  function renderFactionsPalette() {
    if (!dmFactionsPalette) return;
    dmFactionsPalette.innerHTML = "";
    const factions = getFactions();

    if (factions.length === 0) {
      dmFactionsPalette.innerHTML = `<span class="text-xs text-slate-400">Sin facciones creadas. Haz clic en '+ Nueva Facción'.</span>`;
      return;
    }

    if (!activeFactionId || !factions.some(f => f.id === activeFactionId)) {
      activeFactionId = factions[0].id;
    }

    factions.forEach((fac) => {
      const pill = document.createElement("div");
      pill.className = `faction-pill ${fac.id === activeFactionId ? "active" : ""}`;
      pill.style.setProperty("--fac-color", fac.color);
      pill.innerHTML = `
        <button type="button" class="faction-pill-select" title="Seleccionar '${escapeHtml(fac.name)}' para pintar hexágonos">
          <span class="faction-pill-dot" style="background-color: ${fac.color};"></span>
          <span>${escapeHtml(fac.name)}</span>
        </button>
        <button type="button" class="faction-pill-edit-btn" title="Editar '${escapeHtml(fac.name)}'">
          ✏️
        </button>
      `;

      const selectBtn = pill.querySelector(".faction-pill-select");
      selectBtn.addEventListener("click", () => {
        activeFactionId = fac.id;
        renderFactionsPalette();
      });

      const editBtn = pill.querySelector(".faction-pill-edit-btn");
      editBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        openEditFactionModal(fac);
      });

      pill.addEventListener("dblclick", () => {
        openEditFactionModal(fac);
      });

      dmFactionsPalette.appendChild(pill);
    });
  }

  btnAddFaction.addEventListener("click", openCreateFactionModal);

  btnFactionModalClose.addEventListener("click", () => factionModal.classList.add("hidden"));
  btnFactionCancel.addEventListener("click", () => factionModal.classList.add("hidden"));

  inputFactionColor.addEventListener("input", (e) => {
    factionColorHex.textContent = e.target.value;
    updateActivePresetSwatch(e.target.value);
  });

  btnFactionSave.addEventListener("click", () => {
    const name = inputFactionName.value.trim();
    if (!name) {
      alert("Por favor escribe el nombre de la facción.");
      return;
    }
    const id = inputFactionId.value;
    const factionData = {
      ...(id ? { id } : {}),
      name,
      color: inputFactionColor.value
    };
    saveFaction(factionData);
    activeFactionId = id || factionData.id;
    factionModal.classList.add("hidden");
    renderFactionsPalette();
  });

  btnFactionDelete.addEventListener("click", () => {
    const id = inputFactionId.value;
    if (!id) return;
    const fac = getFactions().find(f => f.id === id);
    const name = fac ? fac.name : "esta facción";
    if (confirm(`¿Eliminar la facción "${name}"? Se borrará su territorio pintado en el mapa.`)) {
      deleteFaction(id);
      if (activeFactionId === id) {
        const remaining = getFactions().filter(f => f.id !== id);
        activeFactionId = remaining.length > 0 ? remaining[0].id : null;
      }
      factionModal.classList.add("hidden");
      renderFactionsPalette();
    }
  });

  // --- Modal de Configurar Imagen del Mapa DM ---
  btnDmOpenMapSettings.addEventListener("click", () => {
    if (!isDmUnlocked) return;
    dmMapModal.classList.remove("hidden");
  });

  btnDmMapClose.addEventListener("click", () => dmMapModal.classList.add("hidden"));
  btnDmMapCancel.addEventListener("click", () => dmMapModal.classList.add("hidden"));

  btnDmMapSave.addEventListener("click", async () => {
    const choice = document.querySelector('input[name="dm-map-choice"]:checked')?.value || "default";
    if (choice === "custom") {
      const file = inputDmMapFile.files[0];
      if (!file) {
        alert("Por favor selecciona un archivo de imagen desde tu equipo.");
        return;
      }
      try {
        await saveCustomDmMapImage(file);
        saveDmMapSettings({ sourceUrl: "", isCustom: true });
        const url = URL.createObjectURL(file);
        mapViewer.setDmMapSource(url);
        if (dmActiveMapName) dmActiveMapName.textContent = "Mapa: Personalizado";
        dmMapModal.classList.add("hidden");
      } catch (err) {
        alert("Error guardando la imagen: " + err.message);
      }
    } else {
      saveDmMapSettings({ sourceUrl: "mapa_dm.jpg", isCustom: false });
      mapViewer.setDmMapSource("mapa_dm.jpg");
      if (dmActiveMapName) dmActiveMapName.textContent = "Mapa: DM";
      dmMapModal.classList.add("hidden");
    }
  });

  // ==========================================================================
  // Controles de Zoom Flotantes
  // ==========================================================================
  btnZoomIn.addEventListener("click", () => mapViewer.zoomIn());
  btnZoomOut.addEventListener("click", () => mapViewer.zoomOut());
  btnZoomReset.addEventListener("click", () => mapViewer.centerView());

  btnFullscreen.addEventListener("click", () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  });

  window.mapViewer = mapViewer;
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initApp);
} else {
  initApp();
}

function escapeHtml(str) {
  if (!str) return "";
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
