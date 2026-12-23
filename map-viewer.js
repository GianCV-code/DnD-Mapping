// Visor de mapa con Pan & Zoom optimizado para ratón y gestos táctiles (Pinch-to-zoom)
import { getMarkerType, normalizeMarkerIcon, PARTY_TOKEN_DATA } from "./icons.js";

export class MapViewer {
  constructor({
    viewportEl,
    mapContainerEl,
    mapImageEl,
    markersLayerEl,
    partyLayerEl,
    routeSvgEl,
    measureSvgEl,
    routeBadgeEl,
    measureBadgeEl,
    dmMapImageEl,
    peekingLensRingEl,
    factionsSvgEl,
    hexNumbersSvgEl,
    hexTilesLayerEl,
    hexGridSvgEl,
    riversClipEl,
    onMarkerClick,
    onMarkerMove,
    onMapClick,
    onPartyClick,
    onMovePartyClick,
    onMoveMarkerClick,
    onHexClick,
    onTerrainHexClick,
    onRouteUpdate,
    onRouteFinish,
    onRouteDelete,
    onRouteBadgeClick
  }) {
    this.viewportEl = viewportEl;
    this.mapContainerEl = mapContainerEl;
    this.mapImageEl = mapImageEl;
    this.dmMapImageEl = dmMapImageEl;
    this.peekingLensRingEl = peekingLensRingEl;
    this.factionsSvgEl = factionsSvgEl;
    this.hexNumbersSvgEl = hexNumbersSvgEl;
    this.hexTilesLayerEl = hexTilesLayerEl;
    this.hexGridSvgEl = hexGridSvgEl;
    this.riversClipEl = riversClipEl;
    this.markersLayerEl = markersLayerEl;
    this.partyLayerEl = partyLayerEl;
    this.routeSvgEl = routeSvgEl;
    this.measureSvgEl = measureSvgEl;
    this.routeBadgeEl = routeBadgeEl;
    this.measureBadgeEl = measureBadgeEl;
    this.onMarkerClick = onMarkerClick;
    this.onMarkerMove = onMarkerMove;
    this.onMapClick = onMapClick;
    this.onPartyClick = onPartyClick;
    this.onMovePartyClick = onMovePartyClick;
    this.onMoveMarkerClick = onMoveMarkerClick;
    this.onHexClick = onHexClick;
    this.onTerrainHexClick = onTerrainHexClick;
    this.onRouteUpdate = onRouteUpdate;
    this.onRouteFinish = onRouteFinish;
    this.onRouteDelete = onRouteDelete;
    this.onRouteBadgeClick = onRouteBadgeClick;

    // Estado de Lupa Peeking y Mapa de DM
    this.isPeekingLensActive = false;
    this.isFullDmMapVisible = false;
    this.peekingRadius = 140;

    // Estado de transformación
    this.scale = 0.5;
    this.minScale = 0.2;
    this.maxScale = 4.0;
    this.translateX = 0;
    this.translateY = 0;

    // Arrastre directo de pines y fichas
    this.draggedPin = null;
    this.draggedPinEl = null;
    this.isDraggingPin = false;
    this.dragPinStartClientX = 0;
    this.dragPinStartClientY = 0;
    this.dragPinHasMoved = false;
    this.suppressPinClickUntil = 0;

    // Modo actual: 'explore' | 'add_pin' | 'measure' | 'move_party'
    this.mode = "explore";
    this.activeIconType = "camp";

    // Punteros y gestos
    this.isDragging = false;
    this.dragStartX = 0;
    this.dragStartY = 0;
    this.dragStartTranslateX = 0;
    this.dragStartTranslateY = 0;
    this.hasMovedSignificant = false;

    // Gestos táctiles
    this.activeTouches = new Map();
    this.initialPinchDistance = null;
    this.initialPinchScale = null;

    this.markers = [];
    this.selectedMarkerId = null;
    this.partyPos = null;
    this.onPartyClickCallback = null;
    this.activeFilterType = "all";
    this.hideResolved = false;

    // Estado de medición y camino por etapas
    this.routePoints = [];
    this.savedRoute = null;
    this.lastClickHexId = null;
    this.lastClickTime = 0;

    this.initEvents();
    this.renderHexNumbers();
  }

  renderHexNumbers() {
    if (!this.hexNumbersSvgEl) return;

    const colDx = 110.85125168440817; // 192 / sqrt(3)
    const col0X = 36.5;
    const totalCols = 26;
    const w = 2816;
    const labels = [];

    for (let colIdx = 0; colIdx < totalCols; colIdx++) {
      const colNum = colIdx + 1;
      const colStr = String(colNum).padStart(2, "0");
      const cx = col0X + colIdx * colDx;
      const x = Math.min(Math.max(cx, 24), w - 24).toFixed(1);

      if (colIdx % 2 === 0) {
        // Columnas impares (01, 03, 05...): 16 hexágonos completos
        for (let r = 0; r < 16; r++) {
          const rowStr = String(r + 1).padStart(2, "0");
          const cy = 63 + r * 128;
          const y = cy - 46;
          labels.push(`<text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="hanging" class="hex-number-label">${colStr}${rowStr}</text>`);
        }
      } else {
        // Columnas pares (02, 04, 06...): fila 01 arriba, 02..16 intermedias, 17 abajo
        labels.push(`<text x="${x}" y="16" text-anchor="middle" dominant-baseline="hanging" class="hex-number-label">${colStr}01</text>`);
        for (let r = 1; r < 16; r++) {
          const rowStr = String(r + 1).padStart(2, "0");
          const cy = 127 + (r - 1) * 128;
          const y = cy - 46;
          labels.push(`<text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="hanging" class="hex-number-label">${colStr}${rowStr}</text>`);
        }
        labels.push(`<text x="${x}" y="1995" text-anchor="middle" dominant-baseline="hanging" class="hex-number-label">${colStr}17</text>`);
      }
    }

    this.hexNumbersSvgEl.innerHTML = `<g class="hex-numbers-group">${labels.join("")}</g>`;
  }

  initEvents() {
    // --- Eventos de Ratón ---
    this.viewportEl.addEventListener("wheel", (e) => this.handleWheel(e), { passive: false });
    this.viewportEl.addEventListener("mousedown", (e) => this.handleMouseDown(e));
    window.addEventListener("mousemove", (e) => this.handleMouseMove(e));
    window.addEventListener("mouseup", (e) => this.handleMouseUp(e));

    // --- Eventos Táctiles (Móvil / Tablet) ---
    this.viewportEl.addEventListener("touchstart", (e) => this.handleTouchStart(e), { passive: false });
    window.addEventListener("touchmove", (e) => this.handleTouchMove(e), { passive: false });
    window.addEventListener("touchend", (e) => this.handleTouchEnd(e));
    window.addEventListener("touchcancel", (e) => this.handleTouchEnd(e));

    // Ajuste inicial de zoom cuando carga la imagen
    if (this.mapImageEl.complete) {
      this.centerView();
    } else {
      this.mapImageEl.addEventListener("load", () => this.centerView());
    }

    window.addEventListener("resize", () => this.applyTransform());

    this.viewportEl.addEventListener("dblclick", (e) => this.handleDoubleClick(e));

    this.viewportEl.addEventListener("mouseleave", () => {
      if (this.mode === "measure") {
        if (this.routePoints.length === 0) {
          this.clearActiveMeasurement();
        } else {
          this.drawActiveRouteWithPreview(null);
        }
      } else if (this.mode === "paint_terrain" || this.mode === "paint_faction") {
        this.clearActiveMeasurement();
      }
    });
  }

  setMode(mode, iconType = "camp") {
    this.mode = mode;
    this.activeIconType = iconType;

    this.viewportEl.classList.toggle("viewport-painting", mode === "paint_terrain" || mode === "paint_faction");

    if (mode === "add_pin" || mode === "measure" || mode === "move_party" || mode === "move_marker" || mode === "paint_faction" || mode === "paint_terrain") {
      this.viewportEl.classList.add("cursor-crosshair");
      this.viewportEl.classList.remove("cursor-grab", "cursor-grabbing");
    } else {
      this.viewportEl.classList.remove("cursor-crosshair");
      this.viewportEl.classList.add("cursor-grab");
    }

    if (mode !== "measure" && mode !== "paint_faction" && mode !== "paint_terrain") {
      this.clearActiveMeasurement();
    } else if (mode === "paint_terrain") {
      this.clearActiveMeasurement();
    } else if (mode === "measure") {
      // Al entrar en modo camino: si ya hay una ruta guardada, permitir editarla o verla
      if (this.savedRoute && this.savedRoute.points && this.savedRoute.points.length > 0) {
        this.routePoints = [...this.savedRoute.points];
        if (this.onRouteUpdate) {
          const calc = this.calculateRouteDistance(this.routePoints);
          this.onRouteUpdate({ points: this.routePoints, ...calc });
        }
      }
    }
  }

  centerView() {
    const vRect = this.viewportEl.getBoundingClientRect();
    const mapW = 2816;
    const mapH = 2048;

    const scaleX = vRect.width / mapW;
    const scaleY = vRect.height / mapH;
    this.scale = Math.max(Math.min(scaleX, scaleY) * 1.15, 0.45);

    // Centrar inicialmente hacia la zona revelada (Valle Madriguera, superior izquierda)
    this.translateX = -(mapW * 0.25 * this.scale - vRect.width * 0.5);
    this.translateY = -(mapH * 0.20 * this.scale - vRect.height * 0.35);

    this.applyTransform();
  }

  applyTransform() {
    this.mapContainerEl.style.transform = `translate(${this.translateX}px, ${this.translateY}px) scale(${this.scale})`;
  }

  handleWheel(e) {
    e.preventDefault();
    const vRect = this.viewportEl.getBoundingClientRect();
    const mouseX = e.clientX - vRect.left;
    const mouseY = e.clientY - vRect.top;

    const zoomFactor = e.deltaY < 0 ? 1.15 : 0.87;
    const newScale = Math.min(Math.max(this.scale * zoomFactor, this.minScale), this.maxScale);

    if (newScale !== this.scale) {
      this.translateX = mouseX - (mouseX - this.translateX) * (newScale / this.scale);
      this.translateY = mouseY - (mouseY - this.translateY) * (newScale / this.scale);
      this.scale = newScale;
      this.applyTransform();
    }
  }

  handleMouseDown(e) {
    if (e.button !== 0) return;
    this.isDragging = true;
    this.hasMovedSignificant = false;
    this.dragStartX = e.clientX;
    this.dragStartY = e.clientY;
    this.dragStartTranslateX = this.translateX;
    this.dragStartTranslateY = this.translateY;
    this.viewportEl.classList.add("cursor-grabbing");
  }

  startPinDrag(marker, pinEl, clientX, clientY) {
    this.draggedPin = { type: "marker", data: marker };
    this.draggedPinEl = pinEl;
    this.isDraggingPin = true;
    this.dragPinStartClientX = clientX;
    this.dragPinStartClientY = clientY;
    this.dragPinHasMoved = false;
  }

  startPartyDrag(partyPos, partyEl, clientX, clientY) {
    this.draggedPin = { type: "party", data: partyPos };
    this.draggedPinEl = partyEl;
    this.isDraggingPin = true;
    this.dragPinStartClientX = clientX;
    this.dragPinStartClientY = clientY;
    this.dragPinHasMoved = false;
  }

  handleMouseMove(e) {
    // Si estamos arrastrando un marcador o ficha
    if (this.isDraggingPin && this.draggedPinEl) {
      const dist = Math.hypot(e.clientX - this.dragPinStartClientX, e.clientY - this.dragPinStartClientY);
      if (dist > 5) {
        this.dragPinHasMoved = true;
        this.draggedPinEl.classList.add("is-dragging");
      }
      if (this.dragPinHasMoved) {
        const coords = this.screenToMapPercent(e.clientX, e.clientY);
        if (coords) {
          this.draggedPinEl.style.left = `${coords.x}%`;
          this.draggedPinEl.style.top = `${coords.y}%`;
          this.draggedPinEl.style.setProperty("--cluster-dx", "0px");
          this.draggedPinEl.style.setProperty("--cluster-dy", "0px");
          const pxX = (coords.x / 100) * 2816;
          const pxY = (coords.y / 100) * 2048;
          const snap = this.snapToHexCenter(pxX, pxY);
          if (snap) {
            this.drawHoverHex(snap);
          }
        }
      }
      return;
    }

    // Lupa Peeking: si está activa, actualizar el clip-path y posición del aro de la lente
    if (this.isPeekingLensActive && !this.isDragging) {
      const coords = this.screenToMapPercent(e.clientX, e.clientY);
      if (coords && coords.x >= 0 && coords.x <= 100 && coords.y >= 0 && coords.y <= 100) {
        const pxX = (coords.x / 100) * 2816;
        const pxY = (coords.y / 100) * 2048;
        this.updatePeekingLens(pxX, pxY);
      } else {
        this.hidePeekingLens();
      }
    }

    // Modo pintar facción o terreno: previsualizar hexágono al pasar el cursor
    if ((this.mode === "paint_faction" || this.mode === "paint_terrain") && !this.isDragging) {
      const coords = this.screenToMapPercent(e.clientX, e.clientY);
      if (coords && coords.x >= 0 && coords.x <= 100 && coords.y >= 0 && coords.y <= 100) {
        const curPxX = (coords.x / 100) * 2816;
        const curPxY = (coords.y / 100) * 2048;
        const snapped = this.snapToHexCenter(curPxX, curPxY);
        if (snapped) {
          if (this.mode === "paint_terrain") {
            this.drawTerrainHoverHex(snapped);
          } else {
            this.drawHoverHex(snapped);
          }
        }
      }
    }

    // Si estamos en modo camino/regla sin arrastrar, previsualizar snap al hexágono y paso
    if (this.mode === "measure" && !this.isDragging) {
      const coords = this.screenToMapPercent(e.clientX, e.clientY);
      if (coords) {
        const curPxX = (coords.x / 100) * 2816;
        const curPxY = (coords.y / 100) * 2048;
        const snapped = this.snapToHexCenter(curPxX, curPxY);

        if (snapped) {
          if (this.routePoints.length === 0) {
            this.drawHoverHex(snapped);
          } else {
            this.drawActiveRouteWithPreview(snapped);
          }
        }
      }
    }

    if (!this.isDragging) return;
    const dx = e.clientX - this.dragStartX;
    const dy = e.clientY - this.dragStartY;

    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
      this.hasMovedSignificant = true;
    }

    this.translateX = this.dragStartTranslateX + dx;
    this.translateY = this.dragStartTranslateY + dy;
    this.applyTransform();
  }

  handleMouseUp(e) {
    if (this.isDraggingPin) {
      const dragged = this.draggedPin;
      const pinEl = this.draggedPinEl;
      const hasMoved = this.dragPinHasMoved;

      this.isDraggingPin = false;
      this.draggedPin = null;
      this.draggedPinEl = null;
      this.dragPinHasMoved = false;

      if (pinEl) pinEl.classList.remove("is-dragging");
      this.clearActiveMeasurement();

      if (hasMoved) {
        this.suppressPinClickUntil = Date.now() + 250;
        const coords = this.screenToMapPercent(e.clientX, e.clientY);
        if (coords) {
          const pxX = (coords.x / 100) * 2816;
          const pxY = (coords.y / 100) * 2048;
          const snap = this.snapToHexCenter(pxX, pxY);
          const finalX = snap ? snap.percentX : coords.x;
          const finalY = snap ? snap.percentY : coords.y;

          if (dragged.type === "marker") {
            if (this.onMarkerMove) {
              this.onMarkerMove(dragged.data.id, finalX, finalY, snap ? snap.hexId : null);
            }
          } else if (dragged.type === "party") {
            if (this.onMovePartyClick) {
              this.onMovePartyClick(finalX, finalY);
            }
          }
        }
      }
      return;
    }

    if (!this.isDragging) return;
    this.isDragging = false;
    this.viewportEl.classList.remove("cursor-grabbing");

    if (!this.hasMovedSignificant) {
      this.processMapClick(e.clientX, e.clientY);
    }
  }

  // --- Manejo Táctil Móvil ---
  handleTouchStart(e) {
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      this.activeTouches.set(t.identifier, { x: t.clientX, y: t.clientY });
    }

    if (this.activeTouches.size === 1) {
      const t = e.touches[0];
      this.isDragging = true;
      this.hasMovedSignificant = false;
      this.dragStartX = t.clientX;
      this.dragStartY = t.clientY;
      this.dragStartTranslateX = this.translateX;
      this.dragStartTranslateY = this.translateY;
    } else if (this.activeTouches.size === 2) {
      this.isDragging = false;
      const [t1, t2] = Array.from(this.activeTouches.values());
      this.initialPinchDistance = Math.hypot(t2.x - t1.x, t2.y - t1.y);
      this.initialPinchScale = this.scale;
    }
  }

  handleTouchMove(e) {
    if (this.isDraggingPin && this.draggedPinEl && e.touches.length === 1) {
      e.preventDefault();
      const t = e.touches[0];
      const dist = Math.hypot(t.clientX - this.dragPinStartClientX, t.clientY - this.dragPinStartClientY);
      if (dist > 6) {
        this.dragPinHasMoved = true;
        this.draggedPinEl.classList.add("is-dragging");
      }
      if (this.dragPinHasMoved) {
        const coords = this.screenToMapPercent(t.clientX, t.clientY);
        if (coords) {
          this.draggedPinEl.style.left = `${coords.x}%`;
          this.draggedPinEl.style.top = `${coords.y}%`;
          this.draggedPinEl.style.setProperty("--cluster-dx", "0px");
          this.draggedPinEl.style.setProperty("--cluster-dy", "0px");
          const pxX = (coords.x / 100) * 2816;
          const pxY = (coords.y / 100) * 2048;
          const snap = this.snapToHexCenter(pxX, pxY);
          if (snap) {
            this.drawHoverHex(snap);
          }
        }
      }
      return;
    }

    e.preventDefault();
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      this.activeTouches.set(t.identifier, { x: t.clientX, y: t.clientY });
    }

    if (this.activeTouches.size === 1 && this.isDragging) {
      const t = e.touches[0];
      const dx = t.clientX - this.dragStartX;
      const dy = t.clientY - this.dragStartY;
      if (Math.abs(dx) > 6 || Math.abs(dy) > 6) {
        this.hasMovedSignificant = true;
      }
      this.translateX = this.dragStartTranslateX + dx;
      this.translateY = this.dragStartTranslateY + dy;
      this.applyTransform();
    } else if (this.activeTouches.size === 2 && this.initialPinchDistance) {
      const [t1, t2] = Array.from(this.activeTouches.values());
      const currentDist = Math.hypot(t2.x - t1.x, t2.y - t1.y);
      const ratio = currentDist / this.initialPinchDistance;

      const newScale = Math.min(Math.max(this.initialPinchScale * ratio, this.minScale), this.maxScale);

      const vRect = this.viewportEl.getBoundingClientRect();
      const midX = (t1.x + t2.x) / 2 - vRect.left;
      const midY = (t1.y + t2.y) / 2 - vRect.top;

      this.translateX = midX - (midX - this.translateX) * (newScale / this.scale);
      this.translateY = midY - (midY - this.translateY) * (newScale / this.scale);
      this.scale = newScale;
      this.applyTransform();
    }
  }

  handleTouchEnd(e) {
    if (this.isDraggingPin) {
      const dragged = this.draggedPin;
      const pinEl = this.draggedPinEl;
      const hasMoved = this.dragPinHasMoved;

      this.isDraggingPin = false;
      this.draggedPin = null;
      this.draggedPinEl = null;
      this.dragPinHasMoved = false;

      if (pinEl) pinEl.classList.remove("is-dragging");
      this.clearActiveMeasurement();

      if (hasMoved && e.changedTouches && e.changedTouches.length > 0) {
        this.suppressPinClickUntil = Date.now() + 250;
        const t = e.changedTouches[0];
        const coords = this.screenToMapPercent(t.clientX, t.clientY);
        if (coords) {
          const pxX = (coords.x / 100) * 2816;
          const pxY = (coords.y / 100) * 2048;
          const snap = this.snapToHexCenter(pxX, pxY);
          const finalX = snap ? snap.percentX : coords.x;
          const finalY = snap ? snap.percentY : coords.y;

          if (dragged.type === "marker") {
            if (this.onMarkerMove) {
              this.onMarkerMove(dragged.data.id, finalX, finalY, snap ? snap.hexId : null);
            }
          } else if (dragged.type === "party") {
            if (this.onMovePartyClick) {
              this.onMovePartyClick(finalX, finalY);
            }
          }
        }
      }
      return;
    }

    for (let i = 0; i < e.changedTouches.length; i++) {
      this.activeTouches.delete(e.changedTouches[i].identifier);
    }

    if (this.activeTouches.size === 0) {
      if (this.isDragging && !this.hasMovedSignificant && e.changedTouches.length === 1) {
        const t = e.changedTouches[0];
        this.processMapClick(t.clientX, t.clientY);
      }
      this.isDragging = false;
      this.initialPinchDistance = null;
    } else if (this.activeTouches.size === 1) {
      const remaining = Array.from(this.activeTouches.values())[0];
      this.isDragging = true;
      this.hasMovedSignificant = true;
      this.dragStartX = remaining.x;
      this.dragStartY = remaining.y;
      this.dragStartTranslateX = this.translateX;
      this.dragStartTranslateY = this.translateY;
    }
  }

  processMapClick(clientX, clientY) {
    const target = document.elementFromPoint(clientX, clientY);
    if (this.mode !== "paint_terrain" && this.mode !== "paint_faction" && target && target.closest(".map-marker-pin, .party-token-pin")) {
      return;
    }

    const coords = this.screenToMapPercent(clientX, clientY);
    if (!coords || coords.x < 0 || coords.x > 100 || coords.y < 0 || coords.y > 100) return;

    if (this.mode === "add_pin") {
      this.onMapClick(coords.x, coords.y, this.activeIconType);
    } else if (this.mode === "move_party") {
      if (this.onMovePartyClick) {
        this.onMovePartyClick(coords.x, coords.y);
      }
    } else if (this.mode === "move_marker") {
      if (this.onMoveMarkerClick) {
        this.onMoveMarkerClick(coords.x, coords.y);
      }
    } else if (this.mode === "paint_terrain") {
      const pxX = (coords.x / 100) * 2816;
      const pxY = (coords.y / 100) * 2048;
      const snapped = this.snapToHexCenter(pxX, pxY);
      if (snapped && this.onTerrainHexClick) {
        this.onTerrainHexClick(snapped.hexId, snapped);
      }
    } else if (this.mode === "paint_faction") {
      const pxX = (coords.x / 100) * 2816;
      const pxY = (coords.y / 100) * 2048;
      const snapped = this.snapToHexCenter(pxX, pxY);
      if (snapped && this.onHexClick) {
        this.onHexClick(snapped.hexId, snapped);
      }
    } else if (this.mode === "measure") {
      const pxX = (coords.x / 100) * 2816;
      const pxY = (coords.y / 100) * 2048;
      const snapped = this.snapToHexCenter(pxX, pxY);
      if (!snapped) return;

      const now = Date.now();

      // Si ya hay puntos en el camino:
      if (this.routePoints.length > 0) {
        const lastPt = this.routePoints[this.routePoints.length - 1];

        // Si se hace clic en el mismo hexágono que el último punto, finaliza el camino
        if (lastPt.hexId === snapped.hexId) {
          if (this.routePoints.length >= 2) {
            this.finishRoute();
          }
          return;
        }

        // Si el intervalo entre clics es menor a 350ms, interpretar como doble clic y finalizar
        if (now - this.lastClickTime < 350 && this.routePoints.length >= 2) {
          this.finishRoute();
          return;
        }
      }

      this.routePoints.push(snapped);
      this.lastClickHexId = snapped.hexId;
      this.lastClickTime = now;

      this.drawActiveRouteWithPreview(snapped);

      if (this.onRouteUpdate) {
        const calc = this.calculateRouteDistance(this.routePoints);
        this.onRouteUpdate({ points: this.routePoints, ...calc });
      }
    }
  }

  handleDoubleClick(e) {
    if (this.mode === "measure") {
      e.preventDefault();
      e.stopPropagation();
      if (this.routePoints.length >= 2) {
        this.finishRoute();
      }
    }
  }

  screenToMapPercent(clientX, clientY) {
    const imgRect = this.mapImageEl.getBoundingClientRect();
    if (!imgRect.width || !imgRect.height) return null;

    const x = ((clientX - imgRect.left) / imgRect.width) * 100;
    const y = ((clientY - imgRect.top) / imgRect.height) * 100;

    return {
      x: Math.round(x * 100) / 100,
      y: Math.round(y * 100) / 100
    };
  }

  // Centrar y enfocar un marcador específico
  focusOnMarker(percentX, percentY, targetScale = 1.3) {
    const vRect = this.viewportEl.getBoundingClientRect();
    const mapW = 2816;
    const mapH = 2048;

    this.scale = targetScale;
    const mapPxX = (percentX / 100) * mapW;
    const mapPxY = (percentY / 100) * mapH;

    this.translateX = vRect.width * 0.5 - mapPxX * this.scale;
    this.translateY = vRect.height * 0.5 - mapPxY * this.scale;

    this.applyTransform();
  }

  zoomIn() {
    const vRect = this.viewportEl.getBoundingClientRect();
    const cx = vRect.width / 2;
    const cy = vRect.height / 2;
    const newScale = Math.min(this.scale * 1.3, this.maxScale);
    this.translateX = cx - (cx - this.translateX) * (newScale / this.scale);
    this.translateY = cy - (cy - this.translateY) * (newScale / this.scale);
    this.scale = newScale;
    this.applyTransform();
  }

  zoomOut() {
    const vRect = this.viewportEl.getBoundingClientRect();
    const cx = vRect.width / 2;
    const cy = vRect.height / 2;
    const newScale = Math.max(this.scale / 1.3, this.minScale);
    this.translateX = cx - (cx - this.translateX) * (newScale / this.scale);
    this.translateY = cy - (cy - this.translateY) * (newScale / this.scale);
    this.scale = newScale;
    this.applyTransform();
  }

  // --- Geometría y Snap Hexagonal ---
  snapToHexCenter(pxX, pxY) {
    const colDx = 110.85125168440817; // 192 / Math.sqrt(3)
    const col0X = 36.5;
    const totalCols = 26;

    let best = null;
    let minDistanceSq = Infinity;

    const cEst = Math.round((pxX - col0X) / colDx);
    const cCandidates = [cEst - 1, cEst, cEst + 1].filter((c) => c >= 0 && c < totalCols);

    for (const c of cCandidates) {
      const cx = col0X + c * colDx;
      const isEvenCol = c % 2 === 0;

      if (isEvenCol) {
        // Columnas pares de índice (01, 03, 05...): Filas 01 a 16: cy = 63 + r * 128 (r = 0..15)
        const rEst = Math.round((pxY - 63.0) / 128.0);
        const rCandidates = [rEst - 1, rEst, rEst + 1].filter((r) => r >= 0 && r <= 15);

        for (const r of rCandidates) {
          const cy = 63.0 + r * 128.0;
          const distSq = (pxX - cx) ** 2 + (pxY - cy) ** 2;
          if (distSq < minDistanceSq) {
            minDistanceSq = distSq;
            const colNum = c + 1;
            const rowNum = r + 1;
            const hexId = `${String(colNum).padStart(2, "0")}${String(rowNum).padStart(2, "0")}`;
            best = {
              x: cx,
              y: cy,
              percentX: Math.round(((cx / 2816) * 100) * 100) / 100,
              percentY: Math.round(((cy / 2048) * 100) * 100) / 100,
              hexId,
              col: colNum,
              row: rowNum,
              distFromCursor: Math.sqrt(distSq)
            };
          }
        }
      } else {
        // Columnas impares de índice (02, 04, 06...): Filas 01 a 17: cy = -1 + r * 128 (r = 0..16)
        const rEst = Math.round((pxY - (-1.0)) / 128.0);
        const rCandidates = [rEst - 1, rEst, rEst + 1].filter((r) => r >= 0 && r <= 16);

        for (const r of rCandidates) {
          const cy = -1.0 + r * 128.0;
          const distSq = (pxX - cx) ** 2 + (pxY - cy) ** 2;
          if (distSq < minDistanceSq) {
            minDistanceSq = distSq;
            const colNum = c + 1;
            const rowNum = r + 1;
            const hexId = `${String(colNum).padStart(2, "0")}${String(rowNum).padStart(2, "0")}`;
            best = {
              x: cx,
              y: cy,
              percentX: Math.round(((cx / 2816) * 100) * 100) / 100,
              percentY: Math.round(((cy / 2048) * 100) * 100) / 100,
              hexId,
              col: colNum,
              row: rowNum,
              distFromCursor: Math.sqrt(distSq)
            };
          }
        }
      }
    }

    return best;
  }

  getHexPolygonPoints(cx, cy, pad = 0) {
    const R = 73.900826 + pad; // 128 / Math.sqrt(3)
    const halfR = R / 2;
    const halfH = 64.0 + pad * 0.866;
    // 6 vértices en sentido horario para hexágono flat-topped (borde sup e inf horizontales):
    return [
      `${(cx + R).toFixed(1)},${cy.toFixed(1)}`,
      `${(cx + halfR).toFixed(1)},${(cy - halfH).toFixed(1)}`,
      `${(cx - halfR).toFixed(1)},${(cy - halfH).toFixed(1)}`,
      `${(cx - R).toFixed(1)},${cy.toFixed(1)}`,
      `${(cx - halfR).toFixed(1)},${(cy + halfH).toFixed(1)}`,
      `${(cx + halfR).toFixed(1)},${(cy + halfH).toFixed(1)}`
    ].join(" ");
  }

  // --- Renderizado de Terrenos 2MT y Ríos ---
  renderHexTerrain(terrainMap = {}, biomesList = []) {
    if (!this.hexTilesLayerEl) return;

    const biomeById = new Map();
    (biomesList || []).forEach(b => biomeById.set(b.id, b));

    const TILE_DRAW_W = 292;
    const TILE_DRAW_H = 254;
    const TILE_OFFSET_X = 0.7;
    const TILE_OFFSET_Y = 0.8;

    const entries = Object.entries(terrainMap || {})
      .map(([hexId, data]) => {
        const center = this.getHexCenterFromId(hexId);
        if (!center || !data || !data.biomeId) return null;
        return { hexId, ...data, ...center };
      })
      .filter(Boolean)
      .sort((a, b) => a.cy - b.cy);

    this.hexTilesLayerEl.innerHTML = entries.map(e => {
      const biome = biomeById.get(e.biomeId);
      if (!biome || !biome.files || biome.files.length === 0) return "";
      const idx = Math.abs(e.variantIdx || 0) % biome.files.length;
      const file = biome.files[idx];
      return `<img class="hex-tile-img" src="assets/hex-tiles/${file}" style="left:${e.cx + TILE_OFFSET_X}px; top:${e.cy + TILE_OFFSET_Y}px; width:${TILE_DRAW_W}px; height:${TILE_DRAW_H}px;" draggable="false">`;
    }).join("");

    if (this.hexGridSvgEl) {
      this.hexGridSvgEl.innerHTML = entries.map(e =>
        `<polygon points="${this.getHexPolygonPoints(e.cx, e.cy)}" stroke="rgba(18, 22, 18, 0.5)" stroke-width="1.6" fill="none" />`
      ).join("");
    }
  }

  renderRevealedRivers(riversList = []) {
    if (!this.riversClipEl) return;
    const polys = (riversList || []).map(hexId => {
      const center = this.getHexCenterFromId(hexId);
      if (!center) return "";
      return `<polygon points="${this.getHexPolygonPoints(center.cx, center.cy, 2.2)}" />`;
    }).filter(Boolean);
    this.riversClipEl.innerHTML = polys.join("");
  }

  drawTerrainHoverHex(snapped) {
    if (!this.measureSvgEl) return;
    const color = this.activeIconType === "river" ? "#38bdf8"
      : (this.activeIconType === "erase" ? "#ef4444" : "#d4af37");
    this.measureSvgEl.innerHTML = `
      <g class="measure-group-hover">
        <polygon points="${this.getHexPolygonPoints(snapped.x, snapped.y)}" fill="none" style="fill: none !important;" stroke="${color}" stroke-width="3" stroke-dasharray="8 4" />
      </g>
    `;
    if (this.measureBadgeEl) {
      this.measureBadgeEl.classList.add("hidden");
    }
  }

  getHexCenterFromId(hexId) {
    if (!hexId || hexId.length !== 4) return null;
    const colNum = parseInt(hexId.slice(0, 2), 10);
    const rowNum = parseInt(hexId.slice(2, 4), 10);
    if (isNaN(colNum) || isNaN(rowNum)) return null;

    const colDx = 110.85125168440817;
    const col0X = 36.5;
    const c = colNum - 1;
    const r = rowNum - 1;

    const cx = col0X + c * colDx;
    let cy;
    if (c % 2 === 0) {
      // Columnas impares de numeración (01, 03...): cy = 63 + r * 128
      cy = 63.0 + r * 128.0;
    } else {
      // Columnas pares de numeración (02, 04...): cy = -1 + r * 128
      cy = -1.0 + r * 128.0;
    }
    return { cx, cy, colNum, rowNum };
  }

  // --- Renderizado de Facciones y Territorios en Disputa ---
  renderFactions(hexFactionsMap = {}, factionsList = [], isDmUnlocked = false) {
    if (!this.factionsSvgEl) return;
    if (!isDmUnlocked || !hexFactionsMap) {
      this.factionsSvgEl.innerHTML = "";
      return;
    }

    const factionById = new Map();
    (factionsList || []).forEach(f => factionById.set(f.id, f));

    const patterns = [];
    const polygons = [];
    const processedPatterns = new Set();

    for (const [hexId, factionIds] of Object.entries(hexFactionsMap)) {
      if (!factionIds || factionIds.length === 0) continue;
      const center = this.getHexCenterFromId(hexId);
      if (!center) continue;

      const pts = this.getHexPolygonPoints(center.cx, center.cy);

      if (factionIds.length === 1) {
        const fac = factionById.get(factionIds[0]);
        const color = fac ? fac.color : "#ef4444";
        polygons.push(`
          <polygon 
            data-hex-id="${hexId}" 
            points="${pts}" 
            fill="${color}" 
            fill-opacity="0.38" 
            stroke="${color}" 
            stroke-width="2.5" 
            class="hex-faction-poly"
          >
            <title>${fac ? fac.name : 'Facción'} (Hex ${hexId})</title>
          </polygon>
        `);
      } else {
        // Territorio en disputa (2 o más facciones)
        const colors = factionIds.map(id => (factionById.get(id) ? factionById.get(id).color : "#cccccc"));
        const patId = "dispute_" + factionIds.map(id => id.replace(/[^a-zA-Z0-9]/g, "")).join("_");

        if (!processedPatterns.has(patId)) {
          processedPatterns.add(patId);
          const stripeWidth = 24 / colors.length;
          const rects = colors.map((col, idx) => `
            <rect x="${idx * stripeWidth}" width="${stripeWidth}" height="24" fill="${col}" fill-opacity="0.45" />
          `).join("");

          patterns.push(`
            <pattern id="${patId}" width="24" height="24" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              ${rects}
            </pattern>
          `);
        }

        const facNames = factionIds.map(id => (factionById.get(id) ? factionById.get(id).name : id)).join(" vs ");
        polygons.push(`
          <polygon 
            data-hex-id="${hexId}" 
            points="${pts}" 
            fill="url(#${patId})" 
            stroke="#f59e0b" 
            stroke-width="3" 
            stroke-dasharray="6 3" 
            class="hex-faction-poly dispute"
          >
            <title>Disputa: ${facNames} (Hex ${hexId})</title>
          </polygon>
        `);
      }
    }

    this.factionsSvgEl.innerHTML = `
      <defs>
        ${patterns.join("\n")}
      </defs>
      <g class="factions-group">
        ${polygons.join("\n")}
      </g>
    `;
  }

  // --- Métodos de Lupa Peeking y Mapa DM ---
  setPeekingLensActive(active) {
    this.isPeekingLensActive = active;
    if (!active) {
      this.hidePeekingLens();
    }
  }

  updatePeekingLens(pxX, pxY) {
    if (!this.dmMapImageEl || !this.peekingLensRingEl) return;
    this.dmMapImageEl.classList.remove("hidden");
    this.peekingLensRingEl.classList.remove("hidden");

    this.dmMapImageEl.style.clipPath = `circle(${this.peekingRadius}px at ${pxX}px ${pxY}px)`;
    this.peekingLensRingEl.style.left = `${pxX}px`;
    this.peekingLensRingEl.style.top = `${pxY}px`;
    this.peekingLensRingEl.style.width = `${this.peekingRadius * 2}px`;
    this.peekingLensRingEl.style.height = `${this.peekingRadius * 2}px`;
  }

  hidePeekingLens() {
    if (this.peekingLensRingEl) {
      this.peekingLensRingEl.classList.add("hidden");
    }
    if (this.dmMapImageEl && !this.isFullDmMapVisible) {
      this.dmMapImageEl.classList.add("hidden");
    }
  }

  setFullDmMapVisible(visible) {
    this.isFullDmMapVisible = visible;
    if (!this.dmMapImageEl) return;
    if (visible) {
      this.dmMapImageEl.classList.remove("hidden");
      this.dmMapImageEl.classList.add("full-dm-visible");
      this.dmMapImageEl.style.clipPath = "none";
      if (this.peekingLensRingEl) this.peekingLensRingEl.classList.add("hidden");
    } else {
      this.dmMapImageEl.classList.remove("full-dm-visible");
      if (!this.isPeekingLensActive) {
        this.dmMapImageEl.classList.add("hidden");
      }
    }
  }

  setDmMapSource(src) {
    if (this.dmMapImageEl && src) {
      this.dmMapImageEl.src = src;
    }
  }

  // --- Herramienta de Camino / Regla Multi-etapa ---
  setSavedRoute(routeData) {
    this.savedRoute = routeData;
    this.renderSavedRoute();
  }

  calculateDistance(x1, y1, x2, y2) {
    const distPx = Math.hypot(x2 - x1, y2 - y1);
    // 128 px = distancia exacta entre centros adyacentes = 1 hexágono = 3 millas
    const rawHexes = distPx / 128.0;
    const hexes = Math.round(rawHexes * 10) / 10;
    const miles = Math.round((hexes * 3.0) * 10) / 10;

    return {
      hexes,
      miles,
      distPx
    };
  }

  calculateRouteDistance(points) {
    if (!points || points.length < 2) {
      return { totalHexes: 0, totalMiles: 0, segments: [] };
    }
    let totalHexes = 0;
    const segments = [];
    for (let i = 0; i < points.length - 1; i++) {
      const p1 = points[i];
      const p2 = points[i + 1];
      const dist = this.calculateDistance(p1.x, p1.y, p2.x, p2.y);
      totalHexes += dist.hexes;
      segments.push({ from: p1, to: p2, distPx: dist.distPx, hexes: dist.hexes, miles: dist.miles });
    }
    totalHexes = Math.round(totalHexes * 10) / 10;
    const totalMiles = Math.round((totalHexes * 3.0) * 10) / 10;
    return {
      totalHexes,
      totalMiles,
      segments,
      stepsCount: points.length
    };
  }

  drawHoverHex(snapped) {
    if (!this.measureSvgEl) return;
    this.measureSvgEl.innerHTML = `
      <g class="measure-group-hover">
        <polygon points="${this.getHexPolygonPoints(snapped.x, snapped.y)}" fill="none" style="fill: none !important;" stroke="#38bdf8" stroke-width="2.5" stroke-dasharray="6 4" />
        <circle cx="${snapped.x}" cy="${snapped.y}" r="8" fill="#38bdf8" stroke="#ffffff" stroke-width="2" />
        <circle cx="${snapped.x}" cy="${snapped.y}" r="3" fill="#ffffff" />
        <text x="${snapped.x}" y="${snapped.y - 18}" text-anchor="middle" class="measure-hex-label preview">HEX ${snapped.hexId}</text>
      </g>
    `;
    if (this.measureBadgeEl) {
      this.measureBadgeEl.style.left = `${(snapped.x / 2816) * 100}%`;
      this.measureBadgeEl.style.top = `${(snapped.y / 2048) * 100}%`;
      if (this.mode === "paint_faction") {
        this.measureBadgeEl.innerHTML = `
          <span class="measure-hexes">Hex <strong>${snapped.hexId}</strong></span>
          <span class="measure-sep">•</span>
          <span class="measure-prompt">Clic para asignar / retirar</span>
        `;
      } else {
        this.measureBadgeEl.innerHTML = `
          <span class="measure-hexes">Hex <strong>${snapped.hexId}</strong></span>
          <span class="measure-sep">•</span>
          <span class="measure-prompt">Clic para iniciar camino</span>
        `;
      }
      this.measureBadgeEl.classList.remove("hidden");
    }
  }

  drawActiveRouteWithPreview(hoverHex) {
    if (!this.measureSvgEl) return;
    if (this.routePoints.length === 0) {
      if (hoverHex) this.drawHoverHex(hoverHex);
      return;
    }

    const points = [...this.routePoints];
    const lastConfirmed = points[points.length - 1];
    const isHoveringOtherHex = hoverHex && hoverHex.hexId !== lastConfirmed.hexId;

    let allPoints = points;
    if (isHoveringOtherHex) {
      allPoints = [...points, hoverHex];
    }

    const calc = this.calculateRouteDistance(allPoints);
    const confirmedCalc = this.calculateRouteDistance(points);

    // Solo dibujamos el contorno hueco (fill: none) del hexágono donde se encuentra el cursor
    let hoverOutlineHtml = "";
    if (isHoveringOtherHex) {
      hoverOutlineHtml = `<polygon points="${this.getHexPolygonPoints(hoverHex.x, hoverHex.y)}" fill="none" style="fill: none !important;" stroke="#38bdf8" stroke-width="2.5" stroke-dasharray="6 4" />`;
    }

    // Líneas del camino (sin sombras negras gruesas ni rellenos opacos)
    let linesHtml = "";
    if (points.length >= 2) {
      const confirmedPtsStr = points.map((p) => `${p.x},${p.y}`).join(" ");
      linesHtml += `<polyline points="${confirmedPtsStr}" class="route-polyline-trail" fill="none" style="fill: none !important;" />`;
    }

    if (isHoveringOtherHex) {
      linesHtml += `
        <line x1="${lastConfirmed.x}" y1="${lastConfirmed.y}" x2="${hoverHex.x}" y2="${hoverHex.y}" class="measure-line preview" style="fill: none !important;" />
      `;
    }

    // Nodos en los centros de los hexágonos con anillos blancos y etiquetas legibles
    let nodesHtml = "";
    points.forEach((p, idx) => {
      if (idx === 0) {
        nodesHtml += `
          <circle cx="${p.x}" cy="${p.y}" r="11" fill="#22c55e" stroke="#ffffff" stroke-width="2.5" filter="drop-shadow(0 2px 5px rgba(0,0,0,0.7))" />
          <circle cx="${p.x}" cy="${p.y}" r="4" fill="#ffffff" />
          <text x="${p.x}" y="${p.y - 18}" text-anchor="middle" class="route-node-label start">INICIO (1)</text>
        `;
      } else if (idx === points.length - 1 && !isHoveringOtherHex) {
        nodesHtml += `
          <circle cx="${p.x}" cy="${p.y}" r="11" fill="#ef4444" stroke="#ffffff" stroke-width="2.5" filter="drop-shadow(0 2px 5px rgba(0,0,0,0.7))" />
          <circle cx="${p.x}" cy="${p.y}" r="4" fill="#ffffff" />
          <text x="${p.x}" y="${p.y - 18}" text-anchor="middle" class="route-node-label end">FIN (${idx + 1})</text>
        `;
      } else {
        nodesHtml += `
          <circle cx="${p.x}" cy="${p.y}" r="9" fill="#f59e0b" stroke="#ffffff" stroke-width="2" filter="drop-shadow(0 2px 5px rgba(0,0,0,0.7))" />
          <circle cx="${p.x}" cy="${p.y}" r="3" fill="#ffffff" />
          <text x="${p.x}" y="${p.y - 16}" text-anchor="middle" class="route-node-label">${idx + 1}</text>
        `;
      }
    });

    if (isHoveringOtherHex) {
      nodesHtml += `
        <circle cx="${hoverHex.x}" cy="${hoverHex.y}" r="9" fill="#38bdf8" stroke="#ffffff" stroke-width="2" filter="drop-shadow(0 2px 5px rgba(0,0,0,0.7))" />
        <circle cx="${hoverHex.x}" cy="${hoverHex.y}" r="3" fill="#ffffff" />
        <text x="${hoverHex.x}" y="${hoverHex.y - 18}" text-anchor="middle" class="measure-hex-label preview">${points.length + 1}</text>
      `;
    }

    this.measureSvgEl.innerHTML = `
      <g class="measure-group">
        ${hoverOutlineHtml}
        ${linesHtml}
        ${nodesHtml}
      </g>
    `;

    // Insignia flotante de medición
    if (this.measureBadgeEl) {
      let badgeX = lastConfirmed.x;
      let badgeY = lastConfirmed.y;
      if (isHoveringOtherHex) {
        badgeX = (lastConfirmed.x + hoverHex.x) / 2;
        badgeY = (lastConfirmed.y + hoverHex.y) / 2;
        const stepDist = this.calculateDistance(lastConfirmed.x, lastConfirmed.y, hoverHex.x, hoverHex.y);
        this.measureBadgeEl.innerHTML = `
          <span class="measure-hexes"><strong>+${stepDist.hexes}</strong> hex</span>
          <span class="measure-sep">•</span>
          <span class="measure-miles">Total: <strong>${calc.totalHexes}</strong> hex (${calc.totalMiles} mi)</span>
          <span class="measure-tag">Paso ${allPoints.length}</span>
        `;
      } else {
        this.measureBadgeEl.innerHTML = `
          <span class="measure-hexes"><strong>${confirmedCalc.totalHexes}</strong> hex</span>
          <span class="measure-sep">•</span>
          <span class="measure-miles"><strong>${confirmedCalc.totalMiles}</strong> millas</span>
          <span class="measure-tag">${points.length} etapas</span>
        `;
      }

      this.measureBadgeEl.style.left = `${(badgeX / 2816) * 100}%`;
      this.measureBadgeEl.style.top = `${(badgeY / 2048) * 100}%`;
      this.measureBadgeEl.classList.remove("hidden");
    }
  }

  undoRouteStep() {
    if (this.routePoints.length > 0) {
      this.routePoints.pop();
      if (this.routePoints.length === 0) {
        this.clearActiveMeasurement();
      } else {
        this.drawActiveRouteWithPreview(this.routePoints[this.routePoints.length - 1]);
      }
      if (this.onRouteUpdate) {
        const calc = this.calculateRouteDistance(this.routePoints);
        this.onRouteUpdate({ points: this.routePoints, ...calc });
      }
    }
  }

  finishRoute() {
    if (this.routePoints.length < 2) {
      return null;
    }
    const calc = this.calculateRouteDistance(this.routePoints);
    const routeData = {
      points: [...this.routePoints],
      totalHexes: calc.totalHexes,
      totalMiles: calc.totalMiles,
      date: Date.now()
    };
    this.savedRoute = routeData;
    this.renderSavedRoute();
    this.clearActiveMeasurement();

    if (this.onRouteFinish) {
      this.onRouteFinish(routeData);
    }
    return routeData;
  }

  clearRoute() {
    this.routePoints = [];
    this.savedRoute = null;
    if (this.routeSvgEl) this.routeSvgEl.innerHTML = "";
    if (this.routeBadgeEl) this.routeBadgeEl.classList.add("hidden");
    this.clearActiveMeasurement();
    if (this.onRouteUpdate) {
      this.onRouteUpdate(null);
    }
  }

  renderSavedRoute() {
    if (!this.routeSvgEl) return;
    if (!this.savedRoute || !this.savedRoute.points || this.savedRoute.points.length < 2) {
      this.routeSvgEl.innerHTML = "";
      if (this.routeBadgeEl) this.routeBadgeEl.classList.add("hidden");
      return;
    }

    const points = this.savedRoute.points;
    const calc = this.calculateRouteDistance(points);

    // Líneas del camino persistente (sin polígonos rellenos ni sombras negras)
    const ptsStr = points.map((p) => `${p.x},${p.y}`).join(" ");
    const linesHtml = `<polyline points="${ptsStr}" class="route-polyline-trail" fill="none" style="fill: none !important;" />`;

    let nodesHtml = "";
    points.forEach((p, idx) => {
      if (idx === 0) {
        nodesHtml += `
          <circle cx="${p.x}" cy="${p.y}" r="12" fill="#22c55e" stroke="#ffffff" stroke-width="2.5" filter="drop-shadow(0 2px 5px rgba(0,0,0,0.7))" />
          <circle cx="${p.x}" cy="${p.y}" r="4" fill="#ffffff" />
          <text x="${p.x}" y="${p.y - 18}" text-anchor="middle" class="route-node-label start">INICIO (1)</text>
        `;
      } else if (idx === points.length - 1) {
        nodesHtml += `
          <circle cx="${p.x}" cy="${p.y}" r="12" fill="#ef4444" stroke="#ffffff" stroke-width="2.5" filter="drop-shadow(0 2px 5px rgba(0,0,0,0.7))" />
          <circle cx="${p.x}" cy="${p.y}" r="4" fill="#ffffff" />
          <text x="${p.x}" y="${p.y - 18}" text-anchor="middle" class="route-node-label end">FIN (${idx + 1})</text>
        `;
      } else {
        nodesHtml += `
          <circle cx="${p.x}" cy="${p.y}" r="9" fill="#f59e0b" stroke="#ffffff" stroke-width="2" filter="drop-shadow(0 2px 5px rgba(0,0,0,0.7))" />
          <circle cx="${p.x}" cy="${p.y}" r="3" fill="#ffffff" />
          <text x="${p.x}" y="${p.y - 16}" text-anchor="middle" class="route-node-label">${idx + 1}</text>
        `;
      }
    });

    this.routeSvgEl.innerHTML = `
      <g class="saved-route-group">
        ${linesHtml}
        ${nodesHtml}
      </g>
    `;

    if (this.routeBadgeEl) {
      const lastPt = points[points.length - 1];
      this.routeBadgeEl.style.left = `${(lastPt.x / 2816) * 100}%`;
      this.routeBadgeEl.style.top = `${(lastPt.y / 2048) * 100}%`;
      this.routeBadgeEl.innerHTML = `
        <span class="route-badge-icon">🗺️</span>
        <span class="route-badge-text"><strong>${calc.totalHexes}</strong> hex • <strong>${calc.totalMiles}</strong> millas (${points.length} etapas)</span>
        <button type="button" class="route-badge-btn-delete" title="Borrar este camino">🗑️ Borrar</button>
      `;
      this.routeBadgeEl.classList.remove("hidden");

      const delBtn = this.routeBadgeEl.querySelector(".route-badge-btn-delete");
      if (delBtn) {
        delBtn.onclick = (e) => {
          e.stopPropagation();
          if (this.onRouteDelete) {
            this.onRouteDelete();
          } else {
            this.clearRoute();
          }
        };
      }

      this.routeBadgeEl.onclick = (e) => {
        if (e.target.closest(".route-badge-btn-delete")) return;
        if (this.onRouteBadgeClick) {
          this.onRouteBadgeClick();
        }
      };
    }
  }

  clearActiveMeasurement() {
    this.routePoints = [];
    if (this.measureSvgEl) this.measureSvgEl.innerHTML = "";
    if (this.measureBadgeEl) this.measureBadgeEl.classList.add("hidden");
  }

  clearMeasurement() {
    this.clearActiveMeasurement();
  }

  // --- Token del Grupo de Aventureros ---
  renderPartyToken(partyPos, onPartyClick) {
    this.partyPos = partyPos;
    this.onPartyClickCallback = onPartyClick;
    this.renderAllHexClusters();
  }

  // --- Capa de Marcadores ---
  renderMarkers(markers, activeFilterType = "all", hideResolved = false) {
    this.markers = markers;
    this.activeFilterType = activeFilterType;
    this.hideResolved = hideResolved;
    this.renderAllHexClusters();
  }

  // --- Renderizado Coordinado en Cluster por Hexágono ---
  renderAllHexClusters() {
    if (!this.markersLayerEl || !this.partyLayerEl) return;
    this.markersLayerEl.innerHTML = "";
    this.partyLayerEl.innerHTML = "";

    // 1. Filtrar marcadores visibles
    const visibleMarkers = (this.markers || []).filter((marker) => {
      if (this.activeFilterType !== "all" && normalizeMarkerIcon(marker.icon) !== this.activeFilterType) {
        return false;
      }
      if (this.hideResolved && marker.resolved) {
        return false;
      }
      return true;
    });

    // 2. Agrupar por hexId
    const hexGroups = new Map();

    const getGroup = (snap, fallbackId, fallbackX, fallbackY) => {
      const hexKey = snap ? snap.hexId : `free_${fallbackId}`;
      if (!hexGroups.has(hexKey)) {
        hexGroups.set(hexKey, {
          hexId: snap ? snap.hexId : null,
          centerPercentX: snap ? snap.percentX : fallbackX,
          centerPercentY: snap ? snap.percentY : fallbackY,
          items: []
        });
      }
      return hexGroups.get(hexKey);
    };

    // Añadir ficha del grupo si existe
    if (this.partyPos) {
      const pxX = (this.partyPos.x / 100) * 2816;
      const pxY = (this.partyPos.y / 100) * 2048;
      const snap = this.snapToHexCenter(pxX, pxY);
      const group = getGroup(snap, "party", this.partyPos.x, this.partyPos.y);
      group.items.push({
        type: "party",
        data: this.partyPos,
        snap
      });
    }

    // Añadir marcadores visibles
    visibleMarkers.forEach((marker) => {
      const pxX = (marker.x / 100) * 2816;
      const pxY = (marker.y / 100) * 2048;
      const snap = this.snapToHexCenter(pxX, pxY);
      const group = getGroup(snap, marker.id, marker.x, marker.y);
      group.items.push({
        type: "marker",
        data: marker,
        snap
      });
    });

    // 3. Renderizar cada grupo con cálculo de cluster interior
    hexGroups.forEach((group) => {
      const total = group.items.length;
      let sizeClass = "cluster-size-full";
      let offsets = [{ dx: 0, dy: 10 }];

      if (total === 2) {
        sizeClass = "cluster-size-duo";
        offsets = [
          { dx: -22, dy: 10 },
          { dx: 22, dy: 10 }
        ];
      } else if (total === 3) {
        sizeClass = "cluster-size-trio";
        offsets = [
          { dx: 0, dy: -8 },
          { dx: -19, dy: 24 },
          { dx: 19, dy: 24 }
        ];
      } else if (total >= 4) {
        sizeClass = "cluster-size-trio";
        offsets = [
          { dx: -19, dy: -8 },
          { dx: 19, dy: -8 },
          { dx: -19, dy: 24 },
          { dx: 19, dy: 24 }
        ];
      }

      group.items.forEach((item, idx) => {
        const offset = offsets[idx] || { dx: 0, dy: 10 };

        if (item.type === "party") {
          const partyPos = item.data;
          const hexTag = item.snap ? `(Hex #${item.snap.hexId})` : "";
          const hasNote = Boolean(partyPos.note && partyPos.note.trim());
          const isTopArea = group.centerPercentY < 15;

          const partyEl = document.createElement("div");
          partyEl.className = `party-token-pin ${sizeClass}`;
          partyEl.id = "party-token-node";
          partyEl.style.left = `${group.centerPercentX}%`;
          partyEl.style.top = `${group.centerPercentY}%`;
          partyEl.style.setProperty("--cluster-dx", `${offset.dx}px`);
          partyEl.style.setProperty("--cluster-dy", `${offset.dy}px`);

          partyEl.innerHTML = `
            <div class="party-pulse-ring"></div>
            <div class="party-pin-wrap" title="Grupo de Aventureros ${hexTag}">
              <img src="${PARTY_TOKEN_DATA.imgSrc}" alt="Grupo de Aventureros" class="party-pin-img" draggable="false">
              <span class="party-tag">GRUPO</span>
            </div>
            <div class="pin-popup ${isTopArea ? "popup-bottom" : ""}">
              <div class="pin-popup-header">
                <div class="pin-popup-title-wrap">
                  <img src="${PARTY_TOKEN_DATA.imgSrc}" alt="" class="popup-sprite-icon" draggable="false">
                  <span class="pin-popup-title">Grupo de Aventureros</span>
                </div>
                ${hexTag ? `<span class="pin-popup-day">${hexTag}</span>` : ""}
              </div>
              <div class="pin-popup-notes">${escapeHtml(hasNote ? partyPos.note : "Campamento base en expedición activa.")}</div>
              <div class="pin-popup-arrow"></div>
            </div>
          `;

          // Arrastrar ficha del grupo
          partyEl.addEventListener("mousedown", (e) => {
            if (e.button !== 0 || this.mode !== "explore") return;
            e.stopPropagation();
            this.startPartyDrag(partyPos, partyEl, e.clientX, e.clientY);
          });

          partyEl.addEventListener("touchstart", (e) => {
            if (this.mode !== "explore" || e.touches.length !== 1) return;
            e.stopPropagation();
            const t = e.touches[0];
            this.startPartyDrag(partyPos, partyEl, t.clientX, t.clientY);
          }, { passive: false });

          partyEl.addEventListener("click", (e) => {
            e.stopPropagation();
            if (Date.now() < this.suppressPinClickUntil) return;
            if (this.onPartyClickCallback) this.onPartyClickCallback(partyPos);
          });

          this.partyLayerEl.appendChild(partyEl);

        } else if (item.type === "marker") {
          const marker = item.data;
          const typeInfo = getMarkerType(marker.icon);
          const pinEl = document.createElement("div");
          pinEl.className = `map-marker-pin ${sizeClass} ${marker.resolved ? "resolved" : ""} ${marker.isSecret ? "marker-is-secret" : ""}`;
          pinEl.dataset.id = marker.id;
          pinEl.style.left = `${group.centerPercentX}%`;
          pinEl.style.top = `${group.centerPercentY}%`;
          pinEl.style.setProperty("--cluster-dx", `${offset.dx}px`);
          pinEl.style.setProperty("--cluster-dy", `${offset.dy}px`);
          pinEl.style.setProperty("--pin-color", typeInfo.color);
          pinEl.style.setProperty("--pin-bg", typeInfo.bgColor);

          const hasTitle = Boolean(marker.title && marker.title.trim());
          const hasNotes = Boolean(marker.notes && marker.notes.trim());
          const hasPopup = hasTitle || hasNotes;
          const isTopArea = group.centerPercentY < 15;

          const popupHtml = hasPopup ? `
            <div class="pin-popup ${isTopArea ? "popup-bottom" : ""}">
              <div class="pin-popup-header">
                <div class="pin-popup-title-wrap">
                  <img src="${typeInfo.imgSrc}" alt="" class="popup-sprite-icon" draggable="false">
                  <span class="pin-popup-title">${escapeHtml(hasTitle ? marker.title : "Bandera")}</span>
                </div>
                ${marker.day ? `<span class="pin-popup-day">${escapeHtml(marker.day)}</span>` : ""}
              </div>
              ${marker.isSecret ? `<div class="secret-badge-tag mb-1">👁️ Marcador Secreto DM</div>` : ""}
              ${hasNotes ? `<div class="pin-popup-notes">${escapeHtml(marker.notes)}</div>` : ""}
              ${marker.resolved ? `<div class="pin-popup-status">✓ Resuelto / Superado</div>` : ""}
              <div class="pin-popup-arrow"></div>
            </div>
          ` : "";

          pinEl.innerHTML = `
            <div class="flag-pin-wrap" title="${escapeHtml(marker.title || "Bandera")}">
              <img src="${typeInfo.imgSrc}" alt="" class="flag-pin-img" draggable="false">
            </div>
            ${marker.resolved ? '<span class="pin-check">✓</span>' : ""}
            ${marker.isSecret ? '<span class="pin-secret-badge">👁️</span>' : ""}
            ${popupHtml}
          `;

          // Arrastrar marcador
          pinEl.addEventListener("mousedown", (e) => {
            if (e.button !== 0 || this.mode !== "explore") return;
            e.stopPropagation();
            this.startPinDrag(marker, pinEl, e.clientX, e.clientY);
          });

          pinEl.addEventListener("touchstart", (e) => {
            if (this.mode !== "explore" || e.touches.length !== 1) return;
            e.stopPropagation();
            const t = e.touches[0];
            this.startPinDrag(marker, pinEl, t.clientX, t.clientY);
          }, { passive: false });

          pinEl.addEventListener("click", (e) => {
            e.stopPropagation();
            if (Date.now() < this.suppressPinClickUntil) return;
            this.selectedMarkerId = marker.id;
            this.onMarkerClick(marker);
          });

          this.markersLayerEl.appendChild(pinEl);
        }
      });
    });
  }
}

function escapeHtml(str) {
  if (!str) return "";
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
