// Definición del Pin del Grupo (Opción C) y Banderas de Colores Libres (Assets 2MT)

export const PARTY_TOKEN_DATA = {
  id: "party",
  label: "Grupo de Aventureros",
  color: "#e12d2d",
  bgColor: "#fbf5e8",
  borderColor: "#f3cf65",
  imgSrc: "assets/markers/party_pin.webp",
  svg: `<svg viewBox="0 0 24 24" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <path d="M5 2l5 5-2 2-5-5V2h2z"/>
    <path d="M19 2l-5 5 2 2 5-5V2h-2z"/>
    <path d="M7 7l10 10M17 7L7 17"/>
    <path d="M4 22l4-4-2-2-4 4v2h2z"/>
    <path d="M20 22l-4-4 2-2 4 4v2h-2z"/>
  </svg>`
};

// Paleta libre de 8 banderas de colores (sin categorías ni subtítulos fijos)
export const MARKER_TYPES = {
  flag_crimson: {
    id: "flag_crimson",
    label: "Bandera",
    color: "#e12d2d",
    bgColor: "rgba(225, 45, 45, 0.22)",
    borderColor: "#e12d2d",
    imgSrc: "assets/markers/flag_crimson.webp"
  },
  flag_orange: {
    id: "flag_orange",
    label: "Bandera",
    color: "#f97316",
    bgColor: "rgba(249, 115, 22, 0.22)",
    borderColor: "#f97316",
    imgSrc: "assets/markers/flag_orange.webp"
  },
  flag_gold: {
    id: "flag_gold",
    label: "Bandera",
    color: "#eab308",
    bgColor: "rgba(234, 179, 8, 0.22)",
    borderColor: "#eab308",
    imgSrc: "assets/markers/flag_gold.webp"
  },
  flag_emerald: {
    id: "flag_emerald",
    label: "Bandera",
    color: "#22c55e",
    bgColor: "rgba(34, 197, 94, 0.22)",
    borderColor: "#22c55e",
    imgSrc: "assets/markers/flag_emerald.webp"
  },
  flag_cyan: {
    id: "flag_cyan",
    label: "Bandera",
    color: "#06b6d4",
    bgColor: "rgba(6, 182, 212, 0.22)",
    borderColor: "#06b6d4",
    imgSrc: "assets/markers/flag_cyan.webp"
  },
  flag_blue: {
    id: "flag_blue",
    label: "Bandera",
    color: "#3b82f6",
    bgColor: "rgba(59, 130, 246, 0.22)",
    borderColor: "#3b82f6",
    imgSrc: "assets/markers/flag_blue.webp"
  },
  flag_purple: {
    id: "flag_purple",
    label: "Bandera",
    color: "#a855f7",
    bgColor: "rgba(168, 85, 247, 0.22)",
    borderColor: "#a855f7",
    imgSrc: "assets/markers/flag_purple.webp"
  },
  flag_white: {
    id: "flag_white",
    label: "Bandera",
    color: "#f1f5f9",
    bgColor: "rgba(241, 245, 249, 0.22)",
    borderColor: "#f1f5f9",
    imgSrc: "assets/markers/flag_white.webp"
  }
};

// Mapeo automático para retrocompatibilidad con marcadores previos en Firebase
const LEGACY_ICON_MAP = {
  danger: "flag_crimson",
  mystery: "flag_orange",
  hill: "flag_orange",
  treasure: "flag_gold",
  camp: "flag_emerald",
  forest: "flag_emerald",
  plains: "flag_emerald",
  river: "flag_cyan",
  water: "flag_cyan",
  swamp: "flag_cyan",
  settlement: "flag_blue",
  ruins: "flag_purple",
  mountain: "flag_white",
  note: "flag_white"
};

export function normalizeMarkerIcon(typeId) {
  if (!typeId) return "flag_gold";
  if (typeId === "party") return "party";
  if (MARKER_TYPES[typeId]) return typeId;
  return LEGACY_ICON_MAP[typeId] || "flag_gold";
}

export function getMarkerType(typeId) {
  if (typeId === "party") {
    return PARTY_TOKEN_DATA;
  }
  const normalized = normalizeMarkerIcon(typeId);
  return MARKER_TYPES[normalized] || MARKER_TYPES.flag_gold;
}

export function renderMarkerIconHtml(typeId, size = 20) {
  const type = getMarkerType(typeId);
  return `<img src="${type.imgSrc}" alt="" class="marker-sprite-icon" style="width:${size}px;height:${size}px;object-fit:contain;" draggable="false">`;
}
