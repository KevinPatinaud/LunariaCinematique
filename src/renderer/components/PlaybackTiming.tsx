import React from "react";
import type { PlaybackDuration } from "../../shared/playback.js";
import "./playbackTiming.css";

const seconds = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });
export function durationLabel(value: number, whole = false): string {
  // Remove floating point noise at decimal rounding boundaries after aggregation.
  const precise = Math.round(value * 1e9) / 1e9;
  if (precise < 60 || (!whole && precise < 1000))
    return precise > 0 && precise < 0.05 ? "< 0,1 s" : seconds.format(precise) + " s";
  const rounded = Math.round(precise);
  return Math.floor(rounded / 60) + " min " + String(rounded % 60).padStart(2, "0") + " s";
}

export function timingReason(value: PlaybackDuration) {
  const parts: string[] = [];
  if (value.dialogueOverrun > 1e-8) parts.push("Dialogues +" + durationLabel(value.dialogueOverrun));
  if (value.visualExit > 1e-8) parts.push("Fondu +" + durationLabel(value.visualExit));
  if (value.audioExtension > 1e-8) parts.push("Son +" + durationLabel(value.audioExtension));
  return parts.map(part => part.replaceAll(" ", "\u00A0")).join(" · ");
}

export function timingHint(value: PlaybackDuration) {
  return [
    "Minimum " + durationLabel(value.minimum),
    "Automatique " + durationLabel(value.automatic),
    timingReason(value),
    "Hors chargements. En manuel, la durée dépend du joueur.",
  ].filter(Boolean).join(" · ");
}

export function PlaybackTiming({ value, whole = false, compact = false }: {
  value: PlaybackDuration;
  whole?: boolean;
  compact?: boolean;
}) {
  const reason = timingReason(value);
  return (
    <span className="playback-timing" title={timingHint(value)}>
      <span className="timing-pair">
        <span className="timing-minimum">
          <span>{compact ? "Min." : "Minimum"}</span> {durationLabel(value.minimum, whole)}
        </span>
        <span className="timing-automatic">
          <span>{compact ? "Auto" : "Automatique"}</span> {durationLabel(value.automatic, whole)}
        </span>
      </span>
      {reason && <span className="timing-reason">{reason}</span>}
    </span>
  );
}
