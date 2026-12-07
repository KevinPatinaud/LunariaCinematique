import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Asset, AssetRef, Cinematic, LibrarySnapshot } from '../../shared/model.js';
import { assetMatchesTab, buildFolderTree, filterLibraryAssets, folderLabel, normalizeSearch, parentFolders,
  type FolderNode, type LibraryPreferences, type LibraryTab } from '../../shared/libraryBrowser.js';
import { cinematicUsedAssetCounts, resolveCinematicLibraryAssets, type CinematicLibraryEntry } from '../../shared/game/cinematicSelections.js';
import { ASSET_MIME, ASSET_KIND_MIME, isGif, isImage } from '../../shared/assets.js';
import { api } from '../browserBridge.js';
import { Icon } from './Icon.js';
import { LibraryResizeHandle } from './LibraryResizeHandle.js';
import { AnimatedElementLibrary, type ElementLibraryActions } from '../presentation/AnimatedElementLibrary.js';
export type { LibraryTab } from '../../shared/libraryBrowser.js';
export { folderLabel } from '../../shared/libraryBrowser.js';

const tabs = [
  ['environment', 'image', 'Décors'], ['character', 'actor', 'Personnages'], ['enemy', 'enemy', 'Ennemis'], ['prop', 'prop', 'Objets'],
  ['ui', 'bubble', 'Bulles'], ['audio', 'music', 'Audio'], ['animated', 'motion', 'Éléments animés']
] as const;
const allLabels: Record<LibraryTab, string> = { environment: 'Tous les lieux', character: 'Tous les personnages', enemy: 'Tous les ennemis', prop: 'Tous les objets', ui: 'Tous les modèles', audio: 'Tous les sons', animated: 'Tous les éléments animés' };
const actionLabels: Record<LibraryTab, string> = { environment: 'Utiliser comme décor', character: 'Ajouter le personnage', enemy: 'Ajouter l’ennemi', prop: 'Ajouter l’objet', ui: 'Appliquer à la bulle', audio: 'Configurer ce son', animated: 'Ajouter au plan' };
export interface CinematicLibrarySelection {
  cinematicId: string;
  doc: Cinematic;
  pinned: readonly AssetRef[];
  hidden: readonly AssetRef[];
  toggle: (ref: AssetRef, usedInCinematic: boolean) => void;
}
export interface LibraryProps {
  library: LibrarySnapshot | null; tab: LibraryTab; setTab: (tab: LibraryTab) => void;
  choose: () => void; refresh: () => void; useAsset: (asset: Asset, as: LibraryTab) => boolean | Promise<boolean>;
  disabled: boolean; busy: boolean;
  animatedElements?: ElementLibraryActions;
  cinematicSelection?: CinematicLibrarySelection;
  collections: {favorites: readonly string[]; recent: readonly string[]; favoriteFolders: readonly string[];
    toggle: (ref: Asset['ref']) => void; toggleFolder: (path: string) => void; use: (ref: Asset['ref']) => void; clearRecent: () => void};
  layout: { preferences: LibraryPreferences; width: number; maxWidth: number; update: (patch: Partial<LibraryPreferences>) => void };
  picker?: { label: string; multiple: boolean; chosen: readonly string[]; toggle: (ref: string) => void;
    select: (refs: string[]) => void; close: () => void; importFiles: () => void; importing: boolean; error: string };
}

function FolderTree({ nodes, folder, select, openPaths, toggle, total, allLabel, favorites, toggleFavorite }: {
  nodes: FolderNode[]; folder: string; select: (folder: string) => void; openPaths: Set<string>;
  toggle: (path: string) => void; total: number; allLabel: string;
  favorites: readonly string[]; toggleFavorite: (path: string) => void;
}) {
  const [query, setQuery] = useState('');
  const needle = normalizeSearch(query);
  const matches = (node: FolderNode): boolean => normalizeSearch(node.path + ' ' + node.label).includes(needle) || node.children.some(matches);
  const render = (siblings: FolderNode[], depth: number): React.ReactNode => siblings.filter(n => !needle || matches(n)).map(node => {
    const hasChildren = node.children.length > 0, open = !!needle || openPaths.has(node.path);
    const favorite = favorites.includes(node.path);
    const favoriteAction = `${favorite ? 'Retirer' : 'Ajouter'} le dossier ${node.label} ${favorite ? 'des' : 'aux'} favoris`;
    return <li key={node.path}>
      <div className={`folder-row ${folder === node.path ? 'selected' : ''}`} style={{ paddingLeft: 5 + depth * 13 }}>
        {hasChildren ? <button className={`tree-toggle ${open ? 'open' : ''}`} aria-label={`${open ? 'Replier' : 'Déplier'} ${node.label}`}
          aria-expanded={open} onClick={() => toggle(node.path)}><Icon name="chevron" size={12}/></button> : <span className="tree-spacer"/>}
        <button className="folder-name" aria-current={folder === node.path ? 'location' : undefined} onClick={() => select(node.path)} title={node.path}>
          <Icon name="folder" size={14}/><span>{node.label}</span><small>{node.count}</small>
        </button>
        <button className={`folder-favorite ${favorite ? 'active' : ''}`} title={`${favoriteAction} · ${node.path}`}
          aria-label={favoriteAction} aria-pressed={favorite} onClick={() => toggleFavorite(node.path)}><Icon name="star" size={13}/></button>
      </div>
      {hasChildren && open && <ul>{render(node.children, depth + 1)}</ul>}
    </li>;
  });
  return <div className="folder-browser">
    <div className="folder-filter"><Icon name="search" size={14}/><input aria-label="Filtrer les dossiers" placeholder="Trouver un dossier…" value={query} onChange={e => setQuery(e.target.value)}/></div>
    <nav className="folder-tree" aria-label="Continent et lieu">
      <button className={`all-folders ${!folder ? 'selected' : ''}`} aria-current={!folder ? 'location' : undefined} onClick={() => select('')}><Icon name="grid" size={14}/>{allLabel}<small>{total}</small></button>
      <ul>{render(nodes, 0)}</ul>
      {!!needle && !nodes.some(matches) && <p className="folder-no-match">Aucun dossier correspondant.</p>}
    </nav>
  </div>;
}

function AssetThumbnail({ asset, usedShots = 0 }: { asset: Asset; usedShots?: number }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [asset]);
  return <div className={`asset-image ${asset.kind === 'ui' || asset.kind === 'character' || asset.kind === 'enemy' || asset.kind === 'prop' ? 'checker' : ''}`}>
    {asset.kind === 'audio' ? <Icon name="music" size={27}/> : failed ? <span title="Image illisible · Actualiser pour réessayer"><Icon name="warning" size={22}/></span> : <img onError={() => setFailed(true)} src={asset.thumbnail} loading="lazy" decoding="async" alt="" draggable={false}/>}
    {usedShots > 0 && <span className="asset-used-badge" title={`Utilisée dans ${usedShots} plan${usedShots > 1 ? 's' : ''} de cette cinématique`}>{usedShots} plan{usedShots > 1 ? 's' : ''}</span>}
  </div>;
}

function AssetResults({ assets, selectedRef, chosenRefs, onPick, onUse, onReveal, disabled, view, size, resetKey, expanded, tab, empty, favorites, toggleFavorite, actionLabel, picker,
  cinematicEntries, cinematicTotal, cinematicOpen, onToggleCinematicOpen, cinematicSelectedRefs, cinematicUsedCounts, onToggleCinematic, showCinematicSection, resultsHeading, query }: {
  assets: Asset[]; selectedRef: string | null; onPick: (ref: string) => void; onUse: (asset: Asset) => void;
  onReveal?: (asset: Asset) => void;
  disabled: boolean; view: LibraryPreferences['view']; size: LibraryPreferences['size']; resetKey: string;
  expanded: boolean; tab: LibraryTab; empty: React.ReactNode; favorites: readonly string[]; toggleFavorite: (ref: Asset['ref']) => void;
  chosenRefs?: readonly string[]; actionLabel: string; picker: boolean;
  cinematicEntries?: readonly CinematicLibraryEntry[]; cinematicTotal?: number; cinematicOpen?: boolean; onToggleCinematicOpen?: () => void;
  cinematicSelectedRefs?: ReadonlySet<AssetRef>; cinematicUsedCounts?: ReadonlyMap<AssetRef, number>;
  onToggleCinematic?: (ref: AssetRef, usedInCinematic: boolean) => void;
  showCinematicSection?: boolean; resultsHeading?: string; query?: string;
}) {
  const scroller = useRef<HTMLDivElement>(null), sentinel = useRef<HTMLDivElement>(null);
  const [limit, setLimit] = useState(60);
  useEffect(() => { setLimit(60); if (scroller.current) scroller.current.scrollTop = 0; }, [resetKey]);
  useEffect(() => {
    const root = scroller.current, target = sentinel.current;
    if (!root || !target || limit >= assets.length) return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting)) setLimit(n => Math.min(n + 60, assets.length));
    }, { root, rootMargin: '240px 0px' });
    observer.observe(target); return () => observer.disconnect();
  }, [limit, assets.length, resetKey]);
  const renderTile = (asset: Asset, inCinematicSection: boolean, usedShots = 0) => {
    const isSelectedForCinematic = cinematicSelectedRefs?.has(asset.ref) ?? false;
    const usedInCinematic = (cinematicUsedCounts?.get(asset.ref) ?? 0) > 0;
    const folderDisplay = asset.folder.split('/').map(folderLabel).join(' / ') || 'Racine';
    const metaFolder = inCinematicSection && usedShots > 0
      ? `${usedShots} plan${usedShots > 1 ? 's' : ''} · ${folderDisplay}`
      : folderDisplay;
    const pinLabel = isSelectedForCinematic
      ? `Retirer de cette cinématique : ${asset.name}`
      : `Repérer pour cette cinématique : ${asset.name}`;
    return <div className={`asset-tile ${selectedRef === asset.ref ? 'picked' : ''} ${inCinematicSection ? 'in-cinematic-selection' : ''}`} key={asset.ref}>
      <button className={`asset-card ${selectedRef === asset.ref ? 'picked' : ''}`} data-asset-ref={asset.ref}
        aria-label={asset.name} aria-pressed={selectedRef === asset.ref} disabled={disabled} draggable={!disabled && !expanded && !picker}
        title={`${asset.path}\n${picker ? 'Double-cliquer pour choisir cette image.' : expanded ? 'Double-cliquer pour ajouter au plan et revenir à la scène.' : 'Double-cliquer pour ajouter · Glisser vers la scène.'}`}
        onDragStart={e => { onPick(asset.ref); e.dataTransfer.setData(ASSET_MIME, asset.ref); e.dataTransfer.setData(ASSET_KIND_MIME, tab); e.dataTransfer.effectAllowed = 'copy'; }}
        onClick={() => onPick(asset.ref)} onDoubleClick={() => onUse(asset)}
        onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); onUse(asset); } }}>
        <AssetThumbnail asset={asset} usedShots={inCinematicSection ? usedShots : 0}/>
        <span className="asset-copy"><span className="asset-name">{asset.name}</span><span className="asset-folder">{metaFolder}</span></span>
        {chosenRefs?.includes(asset.ref) && <span className="asset-picker-order" aria-label={`Image choisie ${chosenRefs.indexOf(asset.ref) + 1}`}>{chosenRefs.indexOf(asset.ref) + 1}</span>}
      </button>
      {onToggleCinematic && <button type="button"
        className={`asset-cinematic-pin ${isSelectedForCinematic ? 'active' : ''} ${inCinematicSection ? 'remove-mode' : ''}`}
        title={isSelectedForCinematic ? 'Retirer de la sélection de cette cinématique' : 'Repérer pour cette cinématique'}
        aria-label={pinLabel} aria-pressed={isSelectedForCinematic} disabled={disabled}
        onClick={() => onToggleCinematic(asset.ref, usedInCinematic)}>
        <Icon name={inCinematicSection ? 'close' : 'pin'} size={inCinematicSection ? 12 : 13}/>
      </button>}
      <div className="asset-tile-actions">
        <button className={`asset-favorite ${favorites.includes(asset.ref) ? 'active' : ''}`} title={favorites.includes(asset.ref) ? 'Retirer des favoris' : 'Ajouter aux favoris'} aria-label={`${favorites.includes(asset.ref) ? 'Retirer des favoris' : 'Ajouter aux favoris'} : ${asset.name}`} aria-pressed={favorites.includes(asset.ref)} disabled={disabled} onClick={()=>toggleFavorite(asset.ref)}><Icon name="star" size={13}/></button>
        <button className="asset-quick-add" title={actionLabel} aria-label={`${actionLabel} : ${asset.name}`} disabled={disabled} onClick={() => onUse(asset)}><Icon name="plus" size={14}/></button>
        {onReveal && asset.kind !== 'audio' && <button type="button" className="asset-reveal" title="Afficher dans l’Explorateur"
          aria-label={`Afficher dans l’Explorateur : ${asset.name}`} disabled={disabled} onClick={() => onReveal(asset)}><Icon name="folder" size={14}/></button>}
      </div>
    </div>;
  };
  const selectionItems = cinematicEntries ?? [];
  const totalSelection = cinematicTotal ?? selectionItems.length;
  // The sidebar stays mounted while the expanded browser is open, so its scroll is kept.
  return <div className={`library-results view-${view} size-${size}`} ref={scroller} aria-label="Résultats de la bibliothèque">
    {showCinematicSection && <section className={`cinematic-selection-section ${selectionItems.length ? 'has-items' : 'is-empty'}`} data-section="cinematic-selection" aria-label="Sélection pour cette cinématique">
      <button type="button" className={`cinematic-selection-toggle ${cinematicOpen ? 'open' : ''}`} aria-expanded={!!cinematicOpen} onClick={onToggleCinematicOpen}>
        <Icon name="chevron" size={11}/>
        <Icon name="pin" size={11}/>
        <span>POUR CETTE CINÉMATIQUE</span>
        <strong aria-live="polite">{query?.trim() && selectionItems.length !== totalSelection ? `${selectionItems.length}/${totalSelection}` : totalSelection}</strong>
      </button>
      {cinematicOpen && (selectionItems.length
        ? <div className="asset-grid cinematic-selection-grid">{selectionItems.map(entry => renderTile(entry.asset, true, entry.usedShots))}</div>
        : <p className="cinematic-selection-empty">{query?.trim() && totalSelection > 0 ? 'Aucune image de cette cinématique ne correspond à la recherche.' : 'Épingle une vignette ou utilise-la dans un plan pour la garder ici.'}</p>)}
    </section>}
    {showCinematicSection && resultsHeading && <div className="results-heading results-heading-inline"><span>{resultsHeading}</span><strong aria-live="polite">{assets.length}</strong></div>}
    <div className="asset-grid" data-section="library-all">{assets.slice(0, limit).map(asset => renderTile(asset, false, 0))}</div>
    {!assets.length && empty}
    {!!assets.length && <div ref={sentinel} className="library-scroll-end">
      {limit < assets.length ? <button className="link-button" onClick={() => setLimit(n => Math.min(n + 60, assets.length))}>Charger la suite</button> : <span>{assets.length} élément{assets.length > 1 ? 's' : ''} · Fin de la sélection</span>}
    </div>}
  </div>;
}

export function Library(props: LibraryProps) {
  const { library, tab, setTab, layout } = props;
  const picker = props.picker;
  const elements = tab === 'animated' ? props.animatedElements : undefined;
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<'all'|'favorites'|'recent'>('all');
  const [folders, setFolders] = useState<Partial<Record<LibraryTab, string>>>({});
  const folder = folders[tab] ?? '';
  const [picked, setPicked] = useState<string | null>(null), [folderOpen, setFolderOpen] = useState(false);
  const [cinematicOpen, setCinematicOpen] = useState(true);
  const [large, setLarge] = useState(false), [inserting, setInserting] = useState(false);
  const [openPaths, setOpenPaths] = useState(new Set<string>());
  const navRef = useRef<HTMLDivElement>(null), folderTrigger = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null), expandButton = useRef<HTMLButtonElement>(null);
  const disabled = props.disabled || props.busy || inserting;
  const insertLock = useRef(false);
  const [actionError, setActionError] = useState('');
  useEffect(() => {
    setFolders({}); setPicked(null); setQuery(''); setFolderOpen(false);
    setOpenPaths(new Set()); setScope('all'); setActionError('');
  }, [library?.rootPath]);
  useEffect(() => { setPicked(null); setFolderOpen(false); setQuery(''); }, [tab]);
  useEffect(() => { if (props.disabled) { setLarge(false); setFolderOpen(false); } }, [props.disabled]);
  useEffect(() => {
    if (!folderOpen) return;
    const outside = (e: PointerEvent) => { if (!navRef.current?.contains(e.target as Node)) setFolderOpen(false); };
    document.addEventListener('pointerdown', outside); return () => document.removeEventListener('pointerdown', outside);
  }, [folderOpen]);
  useEffect(() => {
    if (!large && !picker) return;
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => { if (dialog?.open) dialog.close(); if (!picker) expandButton.current?.focus(); };
  }, [large, !!picker]);
  const tabAssets = useMemo(() => library?.assets.filter(asset => assetMatchesTab(asset, tab) && (!picker || isImage(asset.path))) ?? [], [library, tab, !!picker]);
  const nodes = useMemo(() => buildFolderTree(tabAssets), [tabAssets]);
  useEffect(() => {
    if (tab !== 'environment' && nodes.length === 1 && nodes[0].children.length) {
      setOpenPaths(previous => new Set([...previous, nodes[0].path]));
    }
  }, [tab, nodes]);
  const cinematicSelection = picker ? undefined : props.cinematicSelection;
  const cinematicUsedCounts = useMemo(
    () => (cinematicSelection ? cinematicUsedAssetCounts(cinematicSelection.doc) : undefined),
    [cinematicSelection?.doc],
  );
  const cinematicAll = useMemo(
    () => (cinematicSelection
      ? resolveCinematicLibraryAssets(tabAssets, cinematicSelection.doc, {
        pinned: cinematicSelection.pinned,
        hidden: cinematicSelection.hidden,
      })
      : null),
    [tabAssets, cinematicSelection?.doc, cinematicSelection?.pinned, cinematicSelection?.hidden],
  );
  const cinematicEntries = useMemo(() => {
    if (!cinematicAll) return [];
    if (!query.trim()) return cinematicAll.entries;
    const matched = new Set(filterLibraryAssets(cinematicAll.entries.map(entry => entry.asset), '', query).map(asset => asset.ref));
    return cinematicAll.entries.filter(entry => matched.has(entry.asset.ref));
  }, [cinematicAll, query]);
  const cinematicSelectedRefs = useMemo(
    () => new Set(cinematicAll?.entries.map(entry => entry.asset.ref) ?? []),
    [cinematicAll],
  );
  const showCinematicSection = !!cinematicSelection && scope === 'all';
  const results = useMemo(() => {
    const base=filterLibraryAssets(tabAssets, scope==='all'?folder:'', query);
    if(scope==='favorites') return base.filter(a=>props.collections.favorites.includes(a.ref));
    if(scope==='recent') return props.collections.recent.flatMap(ref=>{const a=base.find(a=>a.ref===ref);return a?[a]:[];});
    return base;
  }, [tabAssets, folder, query, scope, props.collections.favorites, props.collections.recent]);
  useEffect(() => {
    if (folder && !tabAssets.some(a => a.folder === folder || a.folder.startsWith(folder + '/'))) setFolders(previous => ({ ...previous, [tab]: '' }));
  }, [tabAssets, folder, tab]);
  const selected = results.find(a => a.ref === picked) ?? cinematicEntries.find(e => e.asset.ref === picked)?.asset;
  const counts = useMemo(() => Object.fromEntries(tabs.map(([key]) => [key, key === 'animated' ? props.animatedElements?.clips.length ?? 0 : library?.assets.filter(a => assetMatchesTab(a, key) && (!picker || isImage(a.path))).length ?? 0])), [library, !!picker, props.animatedElements?.clips.length]);
  const folderTabs = useMemo(() => {
    const available = new Map<string, LibraryTab>();
    for (const asset of library?.assets ?? []) {
      if (picker && !isImage(asset.path)) continue;
      const kind = asset.kind === 'other' ? 'environment' : asset.kind;
      for (const path of parentFolders(asset.folder)) if (!available.has(path)) available.set(path, kind);
    }
    return available;
  }, [library, !!picker]);
  const selectFolder = (path: string) => { setScope('all');
    setFolders(previous => ({ ...previous, [tab]: path })); setPicked(null); setFolderOpen(false);
    setOpenPaths(previous => new Set([...previous, ...parentFolders(path)]));
    if (!large) requestAnimationFrame(() => folderTrigger.current?.focus());
  };
  const toggleFolder = (path: string) => setOpenPaths(previous => { const next = new Set(previous); next.has(path) ? next.delete(path) : next.add(path); return next; });
  const changeTab = (value: LibraryTab) => { setTab(value); setQuery(''); setPicked(null); setFolderOpen(false); };
  async function useAsset(asset: Asset, as = tab) {
    if (disabled || insertLock.current) return;
    if (picker) { if (picker.multiple) picker.toggle(asset.ref); else picker.select([asset.ref]); return; }
    insertLock.current = true; setInserting(true); setActionError('');
    try { const ok = await props.useAsset(asset, as); if (ok && large) setLarge(false); else if (!ok) setActionError('La ressource n’a pas été ajoutée. Vérifie son type ou son intégrité.'); }
    catch (error) { setActionError(error instanceof Error ? error.message : String(error)); }
    finally { insertLock.current = false; setInserting(false); }
  }
  async function revealAsset(asset: Asset) {
    if (!library) return;
    setActionError('');
    try { await api.revealLibraryAsset(asset.ref, library.rootPath); }
    catch { setActionError(`Impossible d’afficher « ${asset.name} » dans l’Explorateur. Vérifie que le fichier est toujours dans la bibliothèque.`); }
  }
  async function importBackgrounds() {
    if (!library || disabled || insertLock.current) return;
    insertLock.current = true; setInserting(true); setActionError('');
    try {
      const imported = await api.importImages(true);
      if (!imported?.length) return;
      props.refresh();
      const backdrop = imported.find(asset => assetMatchesTab(asset, 'environment'));
      if (backdrop) {
        selectFolder(backdrop.folder);
        setQuery('');
        setPicked(backdrop.ref);
      }
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Impossible d’importer le décor.');
    } finally { insertLock.current = false; setInserting(false); }
  }
  const folderTree = () => <FolderTree nodes={nodes} folder={folder} select={selectFolder} openPaths={openPaths} toggle={toggleFolder} total={tabAssets.length} allLabel={allLabels[tab]}
    favorites={props.collections.favoriteFolders} toggleFavorite={props.collections.toggleFolder}/>;
  const favoriteTab = (path:string):LibraryTab|undefined => folderTabs.get(path);
  const openFavoriteFolder = (path:string) => {
    const target=favoriteTab(path);if(!target)return;
    setTab(target);setFolders(previous=>({...previous,[target]:path}));setScope('all');setQuery('');setPicked(null);setFolderOpen(false);
    setOpenPaths(previous=>new Set([...previous,...parentFolders(path)]));
  };
  const favoriteFolderLinks = () => props.collections.favoriteFolders.length ? <div className="library-folder-favorites" role="group" aria-label="Dossiers favoris">
    <span>DOSSIERS FAVORIS</span><div>{props.collections.favoriteFolders.map(path=>{const label=folderLabel(path.split('/').at(-1)!);return <div className="favorite-folder-link" key={path}>
      <button title={path} disabled={!favoriteTab(path)} onClick={()=>openFavoriteFolder(path)}><Icon name="folder" size={13}/><span>{label}</span></button>
      <button title={`Retirer le dossier ${label} des favoris`} aria-label={`Retirer le dossier ${label} des favoris`} onClick={()=>props.collections.toggleFolder(path)}><Icon name="close" size={12}/></button>
    </div>;})}</div>
  </div> : null;
  const tabStrip = () => <div className="library-tabs" role="tablist" aria-label="Types de ressources">{tabs.filter(([id]) => id === 'animated' ? !picker && !!props.animatedElements : !picker || id !== 'audio').map(([id, icon, label]) =>
    <button key={id} data-tab={id} role="tab" disabled={props.busy || inserting} aria-selected={tab === id} className={tab === id ? 'active' : ''} onClick={() => changeTab(id)} title={`${label} (${counts[id]})`}>
      <Icon name={icon} size={15}/><span>{label}</span><small>{counts[id]}</small>
    </button>)}</div>;
  const search = (autofocus = false) => <div className="search">
    <Icon name="search" size={16}/><input autoFocus={autofocus} aria-label="Rechercher un asset" value={query} onChange={e => { setQuery(e.target.value); setPicked(null); }} placeholder={folder ? `Rechercher dans ${folderLabel(folder.split('/').pop()!)}…` : 'Rechercher un nom, un lieu…'}/>
    {!!query && <button className="icon-button" aria-label="Effacer la recherche" onClick={() => setQuery('')}><Icon name="close" size={13}/></button>}
  </div>;
  const collectionControls = () => <div className="library-collections" role="group" aria-label="Collections de ressources">
    {([['all','grid','Tout'],['favorites','star','Favoris'],['recent','history','Récents']] as const).map(([value,icon,label])=><button key={value} className={scope===value?'active':''} aria-pressed={scope===value} onClick={()=>{setScope(value);setPicked(null);}}><Icon name={icon} size={12}/>{label}</button>)}
    {scope==='recent' && !!props.collections.recent.length && <button title="Vider les récents" aria-label="Vider les récents" onClick={props.collections.clearRecent}><Icon name="trash" size={12}/></button>}
  </div>;
  const viewControls = () => <div className="library-view-controls">
    <div className="library-view-toggle" role="group" aria-label="Affichage des ressources">
      <button className={`icon-button ${layout.preferences.view === 'grid' ? 'toggled' : ''}`} aria-label="Vue en grille" aria-pressed={layout.preferences.view === 'grid'} title="Vue en grille" onClick={() => layout.update({ view: 'grid' })}><Icon name="grid" size={14}/></button>
      <button className={`icon-button ${layout.preferences.view === 'list' ? 'toggled' : ''}`} aria-label="Vue en liste" aria-pressed={layout.preferences.view === 'list'} title="Vue en liste compacte" onClick={() => layout.update({ view: 'list' })}><Icon name="list" size={16}/></button>
    </div>
    <div className="library-size-controls" role="group" aria-label="Taille des vignettes">
      <span>Vignettes</span>{([['small', 'Petites', 'S'], ['medium', 'Moyennes', 'M'], ['large', 'Grandes', 'L']] as const).map(([size, label, letter]) =>
        <button key={size} aria-label={`Vignettes ${label.toLowerCase()}`} aria-pressed={layout.preferences.size === size} disabled={layout.preferences.view === 'list'} title={label} className={layout.preferences.size === size ? 'active' : ''} onClick={() => layout.update({ size })}>{letter}</button>)}
    </div>
  </div>;
  const breadcrumbs = () => <nav className="library-breadcrumbs" aria-label="Dossier sélectionné">
    <button onClick={() => selectFolder('')} title={allLabels[tab]}>{allLabels[tab]}</button>
    {parentFolders(folder).map(path => <React.Fragment key={path}><Icon name="chevron" size={10}/><button title={path} aria-current={path === folder ? 'location' : undefined} onClick={() => selectFolder(path)}>{folderLabel(path.split('/').pop()!)}</button></React.Fragment>)}
  </nav>;
  const empty = <div className="library-empty"><Icon name={tab === 'enemy' ? 'enemy' : tab === 'character' ? 'actor' : 'image'} size={28}/>
    <p>{!library ? 'Ta bibliothèque, sans la copier.' : scope==='favorites' ? 'Aucun favori dans cette catégorie.' : scope==='recent' ? 'Aucune ressource récente dans cette catégorie.' : query ? 'Aucun résultat pour cette recherche.' : 'Aucun élément dans ce dossier.'}</p>
    <small>{!library ? 'Connecte le dossier commun pour retrouver tes images.' : query ? 'Recherche par nom de fichier, personnage ou lieu, même sans accents.' : tab === 'prop' ? 'Place les images dans « 07_props », « objets » ou « decorations » de ta bibliothèque commune. Les PNG transparents sont adaptés aux éléments détachés du décor.' : tab === 'enemy' ? 'Les images du dossier « 03_enemies » (ou « ennemis ») apparaissent ici, y compris les sous-dossiers de stages, poses et expressions. Actualise après ajout ; aucune copie vers characters n’est nécessaire.' : tab === 'character' ? 'Les PNG sont à placer dans un dossier « characters » ou « personnages » de la bibliothèque commune.' : 'Essaie un autre dossier ou un autre type de ressource.'}</small>
    {(folder || query) && <button className="button subtle" onClick={() => { selectFolder(''); setQuery(''); }}>Tout afficher</button>}
    {!!folder && !!query && <button className="link-button" onClick={() => selectFolder('')}>Rechercher dans toute la catégorie</button>}
  </div>;
  const resultsLabel = query ? 'RÉSULTATS' : 'RESSOURCES DISPONIBLES';
  const assetResults = (expanded: boolean) => <AssetResults assets={results} selectedRef={picked} chosenRefs={picker?.multiple ? picker.chosen : undefined} onPick={setPicked} onUse={asset => void useAsset(asset)} disabled={disabled}
    onReveal={window.lunaria && !picker ? asset => void revealAsset(asset) : undefined}
    view={layout.preferences.view} size={layout.preferences.size} resetKey={`${library?.rootPath}|${cinematicSelection?.cinematicId ?? ''}|${tab}|${folder}|${query}|${scope}`} expanded={expanded} tab={tab} empty={empty} favorites={props.collections.favorites} toggleFavorite={props.collections.toggle} actionLabel={picker ? picker.multiple ? 'Choisir cette image' : 'Utiliser cette image' : actionLabels[tab]} picker={!!picker}
    cinematicEntries={cinematicEntries} cinematicTotal={cinematicAll?.totalCount ?? 0} cinematicOpen={cinematicOpen} onToggleCinematicOpen={() => setCinematicOpen(open => !open)}
    cinematicSelectedRefs={cinematicSelectedRefs} cinematicUsedCounts={cinematicUsedCounts} onToggleCinematic={cinematicSelection?.toggle}
    showCinematicSection={showCinematicSection} resultsHeading={resultsLabel} query={query}/>;

  return <>
    {!picker && <aside className="library panel" data-library-surface="sidebar" aria-label="Bibliothèque de ressources">
      <div className="panel-heading"><span>BIBLIOTHÈQUE</span><div className="library-heading-actions">
        <button className="icon-button" title="Actualiser la bibliothèque" aria-label="Actualiser la bibliothèque" onClick={props.refresh} disabled={props.busy || disabled}><Icon name="refresh" size={15}/></button>
        <button ref={expandButton} className="button library-expand" title="Parcourir en grand" aria-label="Agrandir la bibliothèque" onClick={() => { setFolderOpen(false); setLarge(true); }} disabled={disabled}><Icon name="expand" size={14}/><span>Agrandir</span></button>
      </div></div>
      <button className="library-root" onClick={props.choose} disabled={disabled || props.busy} title={library?.rootPath ?? 'Choisir le dossier commun'}><Icon name="folder" size={16}/><span>{props.busy ? 'Lecture de la bibliothèque…' : library?.rootName ?? 'Connecter ma bibliothèque'}</span><Icon name="chevron" size={12}/></button>
      {tabStrip()}{elements ? <>{search()}<AnimatedElementLibrary actions={elements} assets={library?.assets ?? []} disabled={disabled} query={query}/></> : <>
      {tab === 'environment' && window.lunaria && <button className="button subtle" disabled={!library || disabled}
        onClick={() => void importBackgrounds()}><Icon name="plus" size={14}/>Importer un décor</button>}
      {collectionControls()}{search()}
      <div className="folder-navigation" ref={navRef}>
        <button ref={folderTrigger} className={`folder-trigger ${folderOpen ? 'active' : ''}`} aria-expanded={folderOpen} aria-label="Choisir un dossier" disabled={!library || disabled || scope!=='all'} onClick={() => setFolderOpen(!folderOpen)}><Icon name="folder" size={15}/><span>{folder ? folderLabel(folder.split('/').pop()!) : allLabels[tab]}</span><small>{results.length}</small><Icon name="down" size={13}/></button>
        {!!folder && scope==='all' && breadcrumbs()}
        {folderOpen && <div className="folder-popover" onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); setFolderOpen(false); folderTrigger.current?.focus(); } }}>
          <div className="folder-popover-heading"><span>Parcourir les dossiers</span><button className="icon-button" aria-label="Fermer les dossiers" onClick={() => { setFolderOpen(false); folderTrigger.current?.focus(); }}><Icon name="close" size={14}/></button></div>
          {folderTree()}
        </div>}
      </div>
      <div className="library-contents">
        {favoriteFolderLinks()}
        {viewControls()}
        {!showCinematicSection && <div className="results-heading"><span>{resultsLabel}</span><strong aria-live="polite">{results.length}</strong></div>}
        {assetResults(false)}
      </div>
      {selected && <div className="asset-selection">
        <div className="asset-selection-copy"><strong title={selected.path}>{selected.name}</strong><span>Référence partagée · aucun fichier copié</span></div>
        <button className="icon-button" title="Voir l’aperçu en grand" aria-label="Voir l’aperçu en grand" onClick={() => setLarge(true)}><Icon name="expand" size={15}/></button>
        <button className="button primary" disabled={disabled} title={actionLabels[tab]} aria-label={actionLabels[tab]} onClick={() => void useAsset(selected)}><Icon name="plus" size={16}/></button>
      </div>}
      {!!actionError && <p className="library-inline-error" role="alert">{actionError}</p>}
      </>}
      {!!library?.warnings.length && <details className="library-warnings"><summary>{library.warnings.length} avertissement(s) bibliothèque</summary>{library.warnings.map((w,i) => <p key={i}>{w}</p>)}</details>}
      <div className="library-note"><span className="status-dot"/> Double-clic pour ajouter · Glisser vers la scène</div>
      <LibraryResizeHandle width={layout.width} maxWidth={layout.maxWidth} resize={width => layout.update({ width })}/>
    </aside>}
    {(large || picker) && createPortal(<dialog ref={dialogRef} className="asset-browser-dialog" aria-label={picker ? `Bibliothèque d’images pour ${picker.label}` : 'Bibliothèque agrandie'} data-library-surface="expanded"
      onCancel={e => { e.preventDefault(); picker ? picker.close() : setLarge(false); }} onKeyDown={e => e.stopPropagation()} onClick={e => { if (e.target === e.currentTarget) picker ? picker.close() : setLarge(false); }}>
      <div className="asset-browser-shell">
        <header className="asset-browser-header"><div><span className="overline">LUNARIA · BIBLIOTHÈQUE COMMUNE</span><h2>{picker ? picker.label : 'Choisis les éléments de ton plan.'}</h2><p>{picker ? picker.multiple ? 'Choisis plusieurs images dans l’ordre, puis confirme la sélection.' : 'Double-clique sur une image pour la choisir.' : 'Double-clique sur une ressource pour l’ajouter et revenir à la scène.'}</p></div>
          <button className="button subtle" onClick={picker ? picker.close : () => setLarge(false)}><Icon name="close" size={16}/> {picker ? 'Fermer' : 'Retour à la scène'} <kbd>ÉCHAP</kbd></button>
        </header>
        <div className="asset-browser-toolbar">{tabStrip()}{!elements && collectionControls()}{search(true)}{!elements && viewControls()}{picker && <button className="button subtle" disabled={picker.importing} onClick={picker.importFiles}>{picker.importing ? 'Import en cours…' : 'Importer des fichiers…'}</button>}</div>
        {elements ? <AnimatedElementLibrary actions={elements} assets={library?.assets ?? []} disabled={disabled} query={query} close={() => setLarge(false)}/> : <div className="asset-browser-body">
          <aside className="asset-browser-folders"><div className="browser-section-label"><Icon name="folder" size={14}/> DOSSIERS <button className="link-button" onClick={() => setOpenPaths(new Set())}>Replier</button></div>{favoriteFolderLinks()}{folderTree()}</aside>
          <section className="asset-browser-gallery"><div className="asset-browser-location">{breadcrumbs()}<strong aria-live="polite">{results.length} élément{results.length > 1 ? 's' : ''}</strong></div>{assetResults(true)}</section>
          <aside className="asset-browser-preview"><div className="browser-section-label">APERÇU</div>
            {selected ? <><div className="asset-preview-image checker">{selected.kind === 'audio' ? <audio controls src={selected.url} preload="none" aria-label={`Écouter ${selected.name}`}/> : <img src={selected.url} alt={selected.name}/>}</div>
              <h3>{selected.name}</h3><p className="asset-preview-path">{selected.path}</p><small>{selected.bytes ? (selected.bytes / 1024 / 1024).toFixed(1) + ' Mo · ' : ''}Référence partagée</small>
               <button className="button primary full" disabled={disabled} onClick={() => void useAsset(selected)}><Icon name="plus" size={16}/>{picker ? picker.multiple ? picker.chosen.includes(selected.ref) ? 'Retirer de la sélection' : 'Choisir cette image' : 'Utiliser cette image' : actionLabels[tab]}</button>
               {cinematicSelection && <button type="button" className="button subtle full asset-preview-pin" disabled={disabled}
                 onClick={() => cinematicSelection.toggle(selected.ref, (cinematicUsedCounts?.get(selected.ref) ?? 0) > 0)}>
                 <Icon name="pin" size={14}/>{cinematicSelectedRefs.has(selected.ref) ? 'Retirer de cette cinématique' : 'Repérer pour cette cinématique'}
               </button>}
               {!picker && !isGif(selected.path) && tab !== 'audio' && tab !== 'enemy' && <button className="link-button" disabled={disabled} onClick={() => void useAsset(selected, 'enemy')}>Ajouter comme ennemi</button>}
               {!picker && !isGif(selected.path) && tab !== 'audio' && tab !== 'prop' && <button className="link-button" disabled={disabled} onClick={() => void useAsset(selected, 'prop')}>Ajouter comme objet de décoration</button>}
            </> : <div className="asset-preview-empty"><Icon name="image" size={32}/><p>Sélectionne une ressource pour l’examiner ici.</p><small>Un clic pour choisir.<br/>Double-clic pour l’utiliser.</small></div>}
             {!!(picker?.error || actionError) && <p className="library-inline-error" role="alert">{picker?.error || actionError}</p>}<div className="asset-preview-note"><Icon name="leaf" size={16}/><span>Les images restent dans ta bibliothèque. Seul leur chemin est enregistré.</span></div>
           </aside>
        </div>}
        {picker?.multiple && <div className="asset-browser-picker-actions"><span>{picker.chosen.length} image{picker.chosen.length > 1 ? 's' : ''} choisie{picker.chosen.length > 1 ? 's' : ''}</span><button className="button primary" disabled={!picker.chosen.length} onClick={() => picker.select([...picker.chosen])}>Ajouter {picker.chosen.length} image{picker.chosen.length > 1 ? 's' : ''}</button></div>}
      </div>
    </dialog>, document.body)}
  </>;
}
