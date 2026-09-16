"use client";

import { useEffect, useState } from "react";

interface Ember {
  left: number;
  size: number;
  duration: number;
  delay: number;
  drift: number;
}

const EMBER_COUNT = 14;

export function EmberField() {
  // Randomized purely on the client, after mount: generating these during
  // render would run on both the server and the client's first render with
  // different Math.random() results, causing a hydration mismatch. Starting
  // from an empty array (matching SSR output) and filling in after mount
  // avoids that entirely - the embers just fade in a beat after paint.
  const [embers, setEmbers] = useState<Ember[]>([]);

  useEffect(() => {
    // Client-only randomization after mount to avoid a server/client hydration
    // mismatch (see comment above) - the one legitimate case for this pattern.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setEmbers(
      Array.from({ length: EMBER_COUNT }, () => ({
        left: Math.random() * 100,
        size: 2 + Math.random() * 3,
        duration: 7 + Math.random() * 6,
        delay: Math.random() * 10,
        drift: (Math.random() - 0.5) * 60,
      }))
    );
  }, []);

  return (
    <div className="ember-field" aria-hidden="true">
      {embers.map((ember, i) => (
        <span
          key={i}
          className="ember"
          style={
            {
              left: `${ember.left}%`,
              "--ember-size": `${ember.size}px`,
              "--ember-duration": `${ember.duration}s`,
              "--ember-delay": `${ember.delay}s`,
              "--ember-drift": `${ember.drift}px`,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}
