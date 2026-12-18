import sharp from "sharp";
import { terrainBoard, terrainClearance, terrainGuideLayout, terrainView } from "../shared/terrainLayout.js";

// A neutral placement reference keeps the geometry independent of the film's palette.
// The white area also covers the lane indicators and the incoming enemies.
export function terrainGuide(gemini = false) {
  const {view, clearance: {x, y, width, height}} = terrainGuideLayout(gemini);
  return sharp({create: {...view, channels: 3, background: "#282828"}})
    .composite([{
      input: {create: {width, height, channels: 3, background: "#ffffff"}},
      left: x, top: y,
    }]).removeAlpha().png().toBuffer();
}

// A concentration of sharp neighboring pixels can hide a unit or lane marker.
// Report it for author review. This is a contrast heuristic, not object recognition.
export async function busyTerrainLanes(bytes: Buffer): Promise<number[]> {
  const { width, height } = terrainView;
  const pixels = await sharp(bytes, {limitInputPixels: 64 * 1024 * 1024})
    .resize(width, height, {fit: "cover"}).removeAlpha().greyscale().raw().toBuffer();
  const lanes: number[] = [];
  const { rows, columns, cellHeight, cellWidth, x, y } = terrainBoard;
  for (let row = 0; row < rows; row++) {
    const top = y + row * cellHeight;
    // Test the left and right approach separately so small obstructions aren't averaged away.
    for (let col = -1; col <= columns; col++) {
      const left = Math.max(terrainClearance.x, x + col * cellWidth);
      const right = Math.min(terrainClearance.x + terrainClearance.width, x + (col + 1) * cellWidth);
      // Painted grain can produce many small changes in luminance. Separate
      // sharp contours from mid-tone texture, but still flag very dense grain.
      let sharpEdges = 0, textured = 0;
      for (let j = top; j < top + cellHeight; j++) {
        for (let i = j * width + left; i < j * width + right; i++) {
          const contrast = Math.max(Math.abs(pixels[i] - pixels[i-1]), Math.abs(pixels[i] - pixels[i-width]));
          if (contrast > 32) sharpEdges++;
          if (contrast > 16) textured++;
        }
      }
      const area = (right - left) * cellHeight;
      if (sharpEdges > .06 * area || textured > .25 * area) {
        lanes.push(row + 1);
        break;
      }
    }
  }
  return lanes;
}
