// Godot: presentation/battle/board_layout.gd (placement) and app/app.gd (centered design canvas).
export const terrainView = { width: 1280, height: 720 } as const;
export const terrainBoard = { x: 184, y: 150, columns: 8, rows: 5, cellWidth: 116, cellHeight: 82 } as const;
// Includes the lane markers, the defense line and the approach beyond the last cell.
export const terrainClearance = { x: 96, y: 130, width: 1116, height: 450 } as const;
export const terrainFormats = {
  '16:9': terrainView,
  '19,5:9': { width: 1560, height: 720 },
  '20:9': { width: 1600, height: 720 },
  '4:3': { width: 1280, height: 960 },
} as const;
export type TerrainFormat = keyof typeof terrainFormats;
export interface TerrainBox { x: number; y: number; width: number; height: number }

export const terrainGridBox: TerrainBox = {
  x: terrainBoard.x, y: terrainBoard.y,
  width: terrainBoard.cellWidth * terrainBoard.columns,
  height: terrainBoard.cellHeight * terrainBoard.rows,
};

export function terrainBoxStyle(box: TerrainBox, format: TerrainFormat) {
  const view = terrainFormats[format];
  return {
    left: (100 * (box.x + (view.width - terrainView.width) / 2) / view.width) + '%',
    top: (100 * (box.y + (view.height - terrainView.height) / 2) / view.height) + '%',
    width: (100 * box.width / view.width) + '%',
    height: (100 * box.height / view.height) + '%',
  };
}

const providerPanorama = { width: 1680, height: 720 } as const;
const sourceFormats = [terrainView, terrainFormats['19,5:9'], terrainFormats['20:9'], providerPanorama];

// Godot centers the 1280 × 720 board without stretching it when the screen widens.
export function terrainGuideLayout(gemini = false) {
  const view = gemini ? providerPanorama : terrainFormats['19,5:9'];
  const offset = (view.width - terrainView.width) / 2;
  const center = (box: TerrainBox) => ({...box, x: box.x + offset});
  return { view, board: center(terrainGridBox), clearance: center(terrainClearance) };
}

// Earlier 16:9 jobs remain applicable. Allow native pixel rounding, not a change of crop.
export function terrainRatio(size: { width: number; height: number }) {
  const ratio = size.width / size.height;
  return sourceFormats.map(frame => frame.width / frame.height).find(target => Math.abs(ratio / target - 1) < .01);
}

function limits(box: TerrainBox) {
  return `x=${box.x}–${box.x + box.width}, y=${box.y}–${box.y + box.height}`;
}

export function terrainComposition(gemini = false) {
  const {view, board, clearance} = terrainGuideLayout(gemini);
  return [
    `Gabarit de référence ${view.width} × ${view.height}, origine en haut à gauche, à transposer proportionnellement. Les ${terrainBoard.rows} allées horizontales et ${terrainBoard.columns} colonnes occupent ${limits(board)}.`,
    `Garde le sol praticable sur ${limits(clearance)}, défenses et arrivées comprises. Vérifie la première rangée et les deux extrémités de chacune des cinq allées.`,
    'Direction « Lumière douce ». Peins une matière vivante propre au lieu, terre granuleuse, pierre patinée ou béton usé. Nuances chaudes et fraîches, grain fin, larges taches de lumière filtrée et ombres diffuses suivent l’éclairage du film. Faible contraste local sous les personnages. Évite les aplats uniformes, arêtes dures, flaques brillantes, rails, racines et objets saillants dans les allées.',
    'En légère plongée, garde les seuils du fond dans les 15 % supérieurs. Le dialogue peut les masquer. Fais reconnaître le lieu aussi par les deux côtés avec des détails riches et asymétriques en profondeur, jusque dans les coins inférieurs. Préserve les entrées, la zone de jeu et le centre bas réservé aux commandes.',
  ].join(' ');
}
