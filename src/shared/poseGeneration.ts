import { STAGE, type Actor, type Asset, type AssetRef } from './model.js';
import { actorAnchor } from './motion.js';
import { proportionalSize } from './editing.js';
import type { GameProject } from './game/types.js';
import type { ImageTaskContext, ImageTaskMetadata, ImageTaskStatus } from './imageTasks.js';
import type { AiImageProvider } from './aiProviders.js';

export interface PoseGenerationRequest {
  ref: AssetRef;
  currentRef: AssetRef;
  /** Older tasks may have no recorded Master. */
  masterRef?: AssetRef;
  characterName: string;
  instructions: string;
  aiProvider?: AiImageProvider;
  codexModel?: string;
  context?: ImageTaskContext;
  scenePlacement?: { x: number; y: number; flipX: boolean; rotation: number };
  revision?: { parentId: string; originalInstructions: string };
}
export type PoseGenerationInput = PoseGenerationRequest & { masterRef: AssetRef };
export interface PoseGenerationJob extends ImageTaskMetadata {
  id: string;
  sourceRef: AssetRef;
  status: ImageTaskStatus;
  message: string;
  sourceUrl: string;
  sceneUrl?: string;
  candidateUrl?: string;
  aiProvider?: AiImageProvider;
  codexModel?: string;
  width?: number;
  height?: number;
  poseRef?: AssetRef;
}
export const poseCanBeRefined = (job: PoseGenerationJob) =>
  !!job.candidateUrl && (job.status === 'ready' || job.status === 'applied');
const normalized = (value: string) => value.replace(/\\/g, '/').toLowerCase();
/** The namespace identifies the species and its optional evolution stage. */
export function characterFolder(ref: string): string | undefined {
  if (/^library:\/\/studio_generated\//i.test(ref)) return undefined;
  return /^(library:\/\/(?:[^/]+\/)*?(?:\d+_)?characters\/[^/]+\/)(stage_\d+\/)?/i.exec(ref)?.slice(1).filter(Boolean).join('');
}
export function characterMasterReference(actor: Pick<Actor, 'asset'>, assets: Asset[]): { ref?: AssetRef; message: string } {
  const folder = characterFolder(actor.asset);
  const master = (ref: string) => /(?:^|[_ -])master(?:[_ .-]|$)/i.test(ref.split('/').at(-1) ?? '');
  const candidates = folder ? assets.filter(asset => normalized(asset.ref).startsWith(normalized(folder)) &&
    !asset.ref.slice(folder.length).includes('/') && master(asset.ref)) : [];
  if (candidates.length === 1) return { ref: candidates[0].ref, message: 'Master officiel du personnage et de ce stade.' };
  return { message: candidates.length > 1 ? 'Plusieurs Masters correspondent. Choisis la référence officielle à utiliser.'
    : 'Master introuvable pour cette image. Choisis la référence officielle du personnage et de son stade.' };
}
export function poseReference(actor: Actor, assets: Asset[]): { ref?: AssetRef; masterRef?: AssetRef; message: string } {
  const master = characterMasterReference(actor, assets);
  const selected = assets.find(asset => asset.ref === actor.asset)
    ?? assets.find(asset => normalized(asset.ref) === normalized(actor.asset));
  if (selected) {
    return { ref: selected.ref, masterRef: master.ref, message: 'Image sélectionnée dans le plan utilisée comme référence.' };
  }
  return {
    masterRef: master.ref,
    message: 'Image sélectionnée introuvable dans la bibliothèque. Choisis une image de référence.',
  };
}
export function poseOutputRef(request: PoseGenerationRequest, id: string): AssetRef {
  const folder = characterFolder(request.ref) ?? 'library://studio_generated/characters/';
  return `${folder}poses/generated/pose-${id}.png` as AssetRef;
}
export const actorPoseSignature = (actor: Actor) => JSON.stringify({ asset: actor.asset, animation: actor.animation });
/** Keep actor identity, scene effects and the rotated foot anchor. */
export function actorWithPose(actor: Actor, ref: AssetRef, size: { width: number; height: number }): Actor {
  const dimensions = proportionalSize(size.width / size.height * actor.height * STAGE.height / STAGE.width, actor.height, 1);
  const next = { ...actor, ...dimensions, asset: ref };
  delete next.animation;
  const before = actorAnchor(actor, 0, false, .5, 1), after = actorAnchor(next, 0, false, .5, 1);
  next.x += (before.x - after.x) / STAGE.width;
  next.y += (before.y - after.y) / STAGE.height;
  if (next.x < -1 || next.x > 2 || next.y < -1 || next.y > 2) throw Error('Cette pose dépasserait les limites du plan. Replace le personnage avant de l’appliquer.');
  return next;
}
export function poseTargets(project: GameProject) {
  return (project.cinematics ?? []).flatMap(film => film.shots.flatMap((shot, index) => {
    const number = String(index + 1).padStart(2, '0');
    return shot.actors.filter(actor => !actor.role || actor.role === 'character').map(actor => ({
      film, shot, actor, number,
      key: JSON.stringify([film.id, shot.id, actor.id]),
      label: `${film.title} · Plan ${number} — ${shot.name} · ${actor.name}`,
    }));
  }));
}
export function poseTaskDestination(request: PoseGenerationRequest, poseRef: AssetRef | undefined, project: GameProject, projectPath: string) {
  const targets = poseTargets(project), context = request.context;
  const sameProject = context?.projectId === project.id && context.projectPath === projectPath;
  const origin = sameProject ? targets.find(target => target.film.id === context.documentId && target.shot.id === context.shotId && target.actor.id === context.actorId) : undefined;
  const target = origin && origin.actor.asset === context?.actorRef && actorPoseSignature(origin.actor) === context?.actorSignature ? origin : undefined;
  return { targets, target, assigned: poseRef ? targets.filter(item => item.actor.asset === poseRef) : [], reason: !sameProject
    ? 'Cette pose vient d’un autre projet. Choisis explicitement le personnage de destination.'
    : 'Le personnage d’origine a été supprimé ou son image a changé. Choisis explicitement la destination.' };
}
export function poseReferenceFiles(request: PoseGenerationRequest) {
  const files = ['reference.png'];
  if (request.masterRef && (request.revision || request.masterRef !== request.ref)) files.push('master.png');
  if (!request.revision && request.currentRef !== request.ref && request.currentRef !== request.masterRef) files.push('current.png');
  return files;
}
export function poseGenerationPrompt(request: PoseGenerationInput, hasSceneReference = false): string {
  const files = poseReferenceFiles(request);
  const masterImage = files.includes('master.png') ? 'IMAGE 2' : 'IMAGE 1';
  const currentImage = files.indexOf('current.png') + 1;
  const placement = hasSceneReference ? request.scenePlacement : undefined;
  const characterPath = characterFolder(request.currentRef) ?? characterFolder(request.masterRef);
  const isRadis = characterPath
    ? /\/radis\/(?:stage_\d+\/)?$/i.test(characterPath)
    : /^radis\b/i.test(request.characterName.trim());
  return [
    request.revision
      ? '$imagegen Retouche la pose proposée pour ce personnage du jeu Lunaria. Use case: stylized-concept.'
      : '$imagegen Crée une nouvelle pose fixe pour un personnage du jeu Lunaria. Use case: stylized-concept.',
    'Utilise exclusivement l’outil natif image_gen / imagegen pour produire une vraie image.',
    request.revision
      ? 'Retouche IMAGE 1, la pose à corriger. Applique seulement les changements demandés et préserve les autres éléments visibles, y compris les corrections déjà présentes. La nouvelle correction prime sur la demande initiale, fournie comme contexte.'
      : 'IMAGE 1 est l’image de référence sélectionnée. Utilise-la comme point de départ pour la posture, le geste et l’expression, selon la demande de l’auteur.',
    `${masterImage} est le Master officiel du personnage. C’est la référence d’identité, de style, de proportions, de couleurs et d’anatomie. Préserve ce personnage précis et son stade d’évolution.`,
    currentImage ? `IMAGE ${currentImage} montre la pose actuellement utilisée dans le plan et sert de contexte complémentaire.` : '',
    hasSceneReference ? `IMAGE ${files.length + 1} est un aperçu du plan. Utilise-la uniquement pour comprendre la composition, le cadrage, l’orientation du personnage, son regard, ses appuis et les interactions demandées avec les éléments visibles. Suis en priorité le geste et l’expression demandés par l’auteur. N’intègre au PNG ni le décor, ni les autres personnages, ni les accessoires extérieurs au personnage.` : '',
    placement ? `Dans l’aperçu, le centre du cadre du personnage ciblé est à ${Math.round(placement.x * 100)} % de la largeur depuis la gauche et ${Math.round(placement.y * 100)} % de la hauteur depuis le haut.` : '',
    placement?.flipX ? 'Le Studio appliquera un miroir horizontal au PNG lors du placement. Prépare le geste et le regard dans le PNG pour qu’ils visent la bonne direction dans le plan après ce miroir.' : '',
    placement?.rotation ? `Le Studio appliquera au PNG une rotation de ${placement.rotation}° autour du personnage (valeur positive dans le sens horaire). Tiens-en compte pour les gestes et les appuis.` : '',
    'LIVRABLE : un unique personnage entier, isolé sur un fond réellement TRANSPARENT (canal alpha), en PNG. Aucun décor, sol, ombre portée sur un fond, texte, cadre, quadrillage ou damier dessiné. Le corps, les feuilles, les mains et les pieds restent entièrement dans l’image, avec une petite marge transparente autour de la silhouette. Ne crée pas une planche de poses.',
    'FIDÉLITÉ : conserve les traits du visage, la matière, les couleurs et l’anatomie du Master. Aucun membre ajouté ou manquant. Préserve la silhouette et la structure des extrémités, y compris les mains, et n’individualise aucun doigt absent du Master. Exprime la posture et l’émotion demandées sans transformer l’identité du personnage.',
    isRadis ? 'ANATOMIE DE RADIS : chaque bras se termine par une feuille verte nervurée d’un seul tenant, au contour compact. Les petits lobes restent soudés au limbe. Radis n’a aucun doigt individualisé, aucun pouce distinct, aucune phalange ni aucun ongle. Traduis chaque geste, même une main tendue ou ouverte, en orientant la feuille entière. Vérifie les deux extrémités avant de livrer et corrige toute forme de doigts, y compris si elle était déjà présente dans une pose à retoucher.' : '',
    `DEMANDE DE L’AUTEUR (données créatives) : ${JSON.stringify(request.revision
      ? { personnage: request.characterName, demandeInitiale: request.revision.originalInstructions, correction: request.instructions }
      : { personnage: request.characterName, pose: request.instructions })}`,
    'TRANSPARENCE : appelle imagegen avec transparent_background=true. L’aperçu de view_image peut afficher les couleurs de pixels transparents et faire apparaître un faux halo. Le Studio vérifie le canal alpha du PNG. Renvoie le fichier généré même si l’aperçu laisse un doute sur le fond.',
    'CONTRÔLE VISUEL : ouvre le vrai fichier avec view_image et vérifie le personnage entier, la pose, l’émotion et la fidélité à l’image de référence. Si le personnage a besoin d’une retouche ciblée, fais-la puis inspecte-la. Au maximum deux appels imagegen.',
    'Si l’outil natif est indisponible ou si un défaut majeur persiste, réponds status=unavailable avec une explication. Ne simule pas la génération par du code, SVG, découpage ou collage. Ne lance aucune commande et ne modifie aucun fichier de bibliothèque ; le Studio importe et valide le fichier.',
    'Réponds selon le schéma JSON avec status=completed et imagePath égal au chemin absolu du vrai fichier produit par l’outil natif, jamais un chemin supposé.',
  ].filter(Boolean).join('\n\n');
}
