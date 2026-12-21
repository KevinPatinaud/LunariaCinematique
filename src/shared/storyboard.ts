import type { Cinematic, Shot } from "./model.js";

export type DialogueMatch = {
  shotId: string;
  shotNumber: number;
  bubbleId: string;
  bubbleNumber: number;
  speaker?: string;
  text: string;
  matchStart: number;
  matchLength: number;
};

const compact = (value: string) => value.replace(/\s+/g, " ").trim();
const normalize = (value: string) =>
  compact(value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/’/g, "'")).toLowerCase();

export function shotCaption(shot: Shot) {
  const name = compact(shot.name);
  if (name && !/^Nouveau plan(?: — (?:suite|copie))*$/i.test(name)) return name;
  const line = shot.bubbles.find(b => b.text.trim());
  if (line) return compact(line.text);
  const actors = [...new Set(shot.actors.map(actor => compact(actor.name)).filter(Boolean))];
  return actors.join(" · ") || (shot.background.asset ? "Décor seul" : "Plan vide");
}

export function searchFilm(film: Cinematic, query: string): DialogueMatch[] | undefined {
  const term = normalize(query);
  const hits: DialogueMatch[] = [];
  if (!term) return hits;
  for (const [i, shot] of film.shots.entries()) {
    for (const [j, bubble] of shot.bubbles.entries()) {
      const speaker = bubble.speakerId
        ? shot.actors.find(a => a.id === bubble.speakerId)?.name
        : undefined;
      const text = compact(bubble.text).normalize("NFC");
      const matchStart = normalize(text).indexOf(term);
      if (matchStart < 0 && !(speaker && normalize(speaker).includes(term))) continue;
      hits.push({
        shotId: shot.id, shotNumber: i + 1, bubbleId: bubble.id, bubbleNumber: j + 1,
        speaker, text, matchStart, matchLength: term.length,
      });
    }
  }
  if (hits.length || normalize([film.title, film.id, film.category].join(" ")).includes(term)) return hits;
}
