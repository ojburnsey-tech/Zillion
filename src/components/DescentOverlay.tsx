import { useEffect, useRef } from 'react';
import shrimpImage from '../assets/pink-shrimp.webp';
import { sampleDescent, type Descent } from '../lib/descent';
import { formatMetres } from '../lib/share';

export function DescentOverlay({ descent }: { descent: Descent }) {
  const traveller = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = traveller.current;
    if (!node) return;

    let request = 0;
    const animate = () => {
      const frame = sampleDescent(descent, Date.now());
      node.style.setProperty('--dive-y', (frame.screenY * 100).toFixed(2) + '%');
      node.style.setProperty('--dive-drift', frame.drift.toFixed(2) + 'px');
      if (frame.progress < 1) request = window.requestAnimationFrame(animate);
    };

    animate();
    return () => window.cancelAnimationFrame(request);
  }, [descent]);

  return (
    <div className="dive-sequence" data-tier={descent.tier}>
      <div ref={traveller} className="dive-traveller">
        <div className="dive-sequence-light" aria-hidden="true" />
        <h2 className="dive-sequence-answer">
          <span className="dive-answer-art" aria-hidden="true" />
          <img className="dive-answer-shrimp" src={shrimpImage} alt="" />
          <span className="dive-answer-name">“{descent.answer}”</span>
          <span className="dive-answer-caret" aria-hidden="true">▼</span>
        </h2>
      </div>
      <p className="dive-sequence-target"><span aria-hidden="true">↓</span> Descending to <strong>{formatMetres(descent.to)}</strong></p>
    </div>
  );
}
