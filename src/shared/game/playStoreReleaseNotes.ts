export const PLAY_STORE_RELEASE_NOTES_MAX_LENGTH = 500;

export type PlayStoreReleaseNoteTone = 'botanical' | 'journal' | 'polish' | 'sober';

export const DEFAULT_PLAY_STORE_RELEASE_NOTE_TONE: PlayStoreReleaseNoteTone = 'botanical';

export interface PlayStoreReleaseNoteToneOption {
  id: PlayStoreReleaseNoteTone;
  emoji: string;
  label: string;
  description: string;
}

export interface PlayStoreReleaseCampaignSummary {
  levels: number;
  films: number;
}

export const PLAY_STORE_RELEASE_NOTE_TONES: readonly PlayStoreReleaseNoteToneOption[] = [
  {
    id: 'botanical',
    emoji: '🌿',
    label: 'Botanique',
    description: 'Chaleureux et vivant, aux couleurs de la serre Lunaria.',
  },
  {
    id: 'journal',
    emoji: '📖',
    label: 'Carnet',
    description: 'Plus narratif, dans l’esprit du carnet de voyage illustré.',
  },
  {
    id: 'polish',
    emoji: '🌱',
    label: 'Polissage',
    description: 'Idéal pour les mises à jour de correctifs, confort et finitions.',
  },
  {
    id: 'sober',
    emoji: '✨',
    label: 'Sobre',
    description: 'Clair, concis et épuré avec puces typographiques.',
  },
];

function plural(count: number, singular: string, pluralWord: string): string {
  const safe = Math.max(0, Math.trunc(Number.isFinite(count) ? count : 0));
  return `${safe} ${safe > 1 ? pluralWord : singular}`;
}

function campaignScope(campaign: PlayStoreReleaseCampaignSummary): {
  levelsText: string;
  hasFilms: boolean;
  summary: string;
} {
  const levels = Math.max(0, Math.trunc(Number.isFinite(campaign.levels) ? campaign.levels : 0));
  const films = Math.max(0, Math.trunc(Number.isFinite(campaign.films) ? campaign.films : 0));
  const levelsText = plural(levels, 'niveau', 'niveaux');
  const hasFilms = films > 0;
  const summary = hasFilms
    ? `${levelsText} et ${plural(films, 'cinématique', 'cinématiques')}`
    : levelsText;
  return { levelsText, hasFilms, summary };
}

export function formatPlayStoreReleaseNotes(
  tone: PlayStoreReleaseNoteTone,
  campaign: PlayStoreReleaseCampaignSummary,
): string {
  const { hasFilms, summary } = campaignScope(campaign);

  let text: string;
  switch (tone) {
    case 'journal':
      text = [
        '📖 Journal de la serre — Nouvelle étape',
        '',
        'Sous la verrière, Radis et ses compagnons affûtent leurs pousses pour repousser les pollueurs :',
        hasFilms
          ? '🌿 Ambiance, cinématiques et animations enrichies'
          : '🌿 Ambiance, décors et animations enrichis',
        '🧭 Fluidité et confort de jeu soignés au fil du carnet de voyage',
        `✨ ${summary} · 100 % hors ligne, sans pub`,
        '',
        'Prenez racine, la rébellion végétale continue !',
      ].join('\n');
      break;

    case 'polish':
      text = [
        '🌱 Petits soins dans la serre de Lunaria',
        '',
        'Nous avons taillé quelques mauvaises herbes et bichonné les détails :',
        '• Corrections et stabilité renforcées pour une aventure fluide',
        hasFilms
          ? '• Finitions visuelles, audio et cinématiques affinées'
          : '• Finitions visuelles, audio et animations affinées',
        `• ${summary} jouables hors ligne, sans pub`,
        '',
        'Bon jeu aux côtés de Radis et de sa troupe ! ✨',
      ].join('\n');
      break;

    case 'sober':
      text = [
        '✨ Mise à jour de Lunaria – Founder Edition',
        '',
        hasFilms
          ? '• Cinématiques, animations et détails visuels peaufinés'
          : '• Décors, animations et détails visuels peaufinés',
        '• Équilibrage et confort de jeu améliorés',
        `• ${summary} jouables hors ligne, sans publicité`,
        '',
        'Merci aux Fondateurs de faire vivre Lunaria ! 🌿',
      ].join('\n');
      break;

    case 'botanical':
    default:
      text = [
        '🌿 La serre de Lunaria continue de fleurir !',
        '',
        'Cette mise à jour peaufine votre aventure botanique aux côtés de Radis et de sa troupe :',
        hasFilms
          ? '🎬 Cinématiques, mise en scène et animations retravaillées'
          : '🎨 Mise en scène, décors et animations retravaillés',
        '🌱 Confort de jeu, équilibrage et finitions visuelles améliorés',
        `✨ ${summary} jouables hors ligne, sans pub`,
        '',
        'Merci aux Fondateurs de faire grandir la rébellion végétale !',
      ].join('\n');
      break;
  }

  return text.slice(0, PLAY_STORE_RELEASE_NOTES_MAX_LENGTH);
}

export function defaultPlayStoreReleaseNotes(
  campaign: PlayStoreReleaseCampaignSummary,
): string {
  return formatPlayStoreReleaseNotes(DEFAULT_PLAY_STORE_RELEASE_NOTE_TONE, campaign);
}

function normalizeNotes(value: string): string {
  return value.replace(/\r\n/g, '\n').trim();
}

export function detectPlayStoreReleaseNoteTone(
  notes: string,
  campaign: PlayStoreReleaseCampaignSummary,
): PlayStoreReleaseNoteTone | null {
  const normalized = normalizeNotes(notes);
  if (!normalized) return null;
  for (const option of PLAY_STORE_RELEASE_NOTE_TONES) {
    if (normalizeNotes(formatPlayStoreReleaseNotes(option.id, campaign)) === normalized) {
      return option.id;
    }
  }
  return null;
}
