import React, { useState } from "react";
import type { Asset } from "../../shared/model.js";
import type { GameProject, LevelDefinition, PlantDefinition } from "../../shared/game/types.js";
import { terrainBoard as board, terrainBoxStyle, terrainClearance, terrainFormats,
  terrainGridBox, type TerrainFormat } from "../../shared/terrainLayout.js";
import { ImagePreview } from "../presentation/ImagePicker.js";
import "./terrainInspection.css";

export function TerrainGrid({format = "19,5:9", label}: {format?: TerrainFormat; label: string}) {
  return <>
    <div className="terrain-clearance" style={terrainBoxStyle(terrainClearance, format)} aria-hidden="true"/>
    <div className="terrain-placement" aria-label={label}
      style={{...terrainBoxStyle(terrainGridBox, format),
        gridTemplateColumns: `repeat(${board.columns}, 1fr)`,
        gridTemplateRows: `repeat(${board.rows}, 1fr)`}}>
      {Array.from({length: board.rows * board.columns}, (_, i) => <span key={i}/>)}
    </div>
  </>;
}

type PreviewUnit = Pick<PlantDefinition, "visual" | "name">;

function Figure({unit, assets, format, column, row}: {
  unit: PreviewUnit; assets: Asset[]; format: TerrainFormat; column: number; row: number;
}) {
  const visual = unit.visual;
  if (!visual) return null;
  const asset = assets.find(item => item.ref === visual.sprite.asset);
  if (!asset) return null;
  const {width, height, baseline, sprite} = visual;
  const x = board.x + column * board.cellWidth - width / 2;
  const y = board.y + (row + .5) * board.cellHeight + baseline - height;
  return <div className="terrain-figure" style={terrainBoxStyle({x, y, width, height}, format)}>
    <ImagePreview asset={asset} region={sprite.region} label={unit.name}/>
  </div>;
}

interface Props {
  project: GameProject;
  level?: LevelDefinition;
  assets: Asset[];
  polluted: string;
  restored: string;
  grid: boolean;
}

export function TerrainInspection({project, level, assets, polluted, restored, grid}: Props) {
  const [format, setFormat] = useState<TerrainFormat>("19,5:9");
  const [progress, setProgress] = useState(50);
  const [overlay, setOverlay] = useState(true);
  const [open, setOpen] = useState(false);
  const {width, height} = terrainFormats[format];
  const plant = project.balance.plants.find(item => level?.allowedPlants.includes(item.id) && item.visual);
  const enemyId = level?.waves[0]?.groups[0]?.enemyId;
  const enemy = project.balance.enemies.find(item => item.id === enemyId);
  // Match the dock footprint for the level roster (plant_dock.gd).
  const count = level?.allowedPlants.length || 2;
  const columns = count <= 15 ? count : Math.ceil(count / 2);
  const gap = count <= 15 ? 8 : 6;
  const cards = Math.min(1024, columns * (count <= 15 ? 104 : 80) + (columns - 1) * gap);
  const toolsX = 536 + cards / 2 + 20;
  // Match the soft left-to-right reveal in world_art.gd.
  const edge = progress / 100 * (width + 120) - 60;
  const fade = `linear-gradient(to right, black ${100 * (edge - 40) / width}%, transparent ${100 * (edge + 40) / width}%)`;
  return <details className="terrain-inspection" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>Vérifier le nettoyage et les formats d’écran</summary>
    {open && <>
      <div className="terrain-review-controls">
        <label>Écran
          <select aria-label="Format de l’aperçu" value={format} onChange={event => setFormat(event.target.value as TerrainFormat)}>
            {Object.keys(terrainFormats).map(value => <option key={value}>{value}</option>)}
          </select>
        </label>
        <label>Nettoyage · {progress} %
          <input type="range" min="0" max="100" aria-label="Progression du nettoyage" value={progress}
            onChange={event => setProgress(event.target.valueAsNumber)}/>
        </label>
        <label><input type="checkbox" checked={overlay} onChange={event => setOverlay(event.target.checked)}/>Repères de combat</label>
      </div>
      <div className="terrain-reveal" style={{aspectRatio: width + " / " + height}}>
        <img src={polluted} alt="Avant nettoyage"/>
        <img src={restored} alt="Après nettoyage" style={{maskImage: fade}}/>
        {grid && <TerrainGrid format={format} label="Cases pendant le nettoyage"/>}
        {overlay && <>
          {plant && <Figure unit={plant} assets={assets} format={format} row={0} column={1.5}/>}
          {enemy && <Figure unit={enemy} assets={assets} format={format} row={4} column={7.5}/>}
          {Array.from({length: board.rows}, (_, row) => <b key={row} className="terrain-marker"
            style={terrainBoxStyle({x:110,y:board.y+(row+.5)*board.cellHeight-13,width:26,height:26},format)}>{row+1}</b>)}
          <div className="terrain-hud" style={terrainBoxStyle({x:24,y:16,width:178,height:68}, format)}>Lunas</div>
          <div className="terrain-hud" style={terrainBoxStyle({x:1029,y:16,width:211,height:80}, format)}>Graines</div>
          {level?.objective.type === "escort" &&
            <div className="terrain-hud" style={terrainBoxStyle({x:706,y:15,width:305,height:102}, format)}>Allées sécurisées</div>}
          <div className="terrain-hud" style={terrainBoxStyle({x:536-cards/2,y:574,width:cards,height:130}, format)}>Cartes</div>
          <div className="terrain-hud" style={terrainBoxStyle(count <= 5
            ? {x:toolsX,y:608,width:420,height:96}
            : {x:toolsX,y:564,width:204,height:148}, format)}>Commandes</div>
        </>}
      </div>
      <p>Les pointillés délimitent le sol à dégager autour des cases, jusqu’aux entrées des ennemis. Les commandes et les personnages disponibles servent de repères approximatifs.</p>
    </>}
  </details>;
}
