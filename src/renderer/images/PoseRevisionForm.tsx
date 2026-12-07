import React, { useState } from 'react';

export function PoseRevisionForm({ disabled, onRevise }: {
  disabled: boolean;
  onRevise: (instructions: string) => void;
}) {
  const [instructions, setInstructions] = useState('');
  return <form className="pose-revision-form" onSubmit={event => {
    event.preventDefault();
    if (!disabled && instructions.trim()) onRevise(instructions.trim());
  }}>
    <label>Que veux-tu corriger sur cette pose ?
      <textarea value={instructions} onChange={event => setInstructions(event.target.value)}
        placeholder="Ex. Remonte un peu le regard de Radis, en gardant son expression surprise."
        maxLength={5000} rows={2} disabled={disabled} />
    </label>
    <button type="submit" className="button primary" disabled={disabled || !instructions.trim()}>
      Relancer avec cette correction
    </button>
  </form>;
}
