/**
 * SplitText — Text animation component (adapted from ReactBits)
 * https://reactbits.dev/text-animations/split-text
 *
 * Splits text into individual characters and animates each one
 * with a staggered entrance using GSAP.
 */

import React, { useRef, useEffect, useState } from 'react';
import { gsap } from 'gsap';
import { SplitText as GSAPSplitText } from 'gsap/SplitText';
import { useGSAP } from '@gsap/react';

gsap.registerPlugin(GSAPSplitText, useGSAP);

interface SplitTextProps {
  text: string;
  className?: string;
  /** Delay in ms between each letter (stagger) */
  delay?: number;
  /** Duration in seconds for each letter animation */
  duration?: number;
  ease?: string;
  /** Split by 'chars', 'words', or 'lines' */
  splitType?: 'chars' | 'words' | 'lines';
  from?: gsap.TweenVars;
  to?: gsap.TweenVars;
  textAlign?: React.CSSProperties['textAlign'];
  /** HTML tag to render, e.g. 'p', 'span', 'h1' */
  tag?: string;
  /** Called when all letters have finished animating */
  onLetterAnimationComplete?: () => void;
  /** Re-trigger animation when this key changes */
  animationKey?: string | number;
}

const SplitText: React.FC<SplitTextProps> = ({
  text,
  className = '',
  delay = 60,
  duration = 0.8,
  ease = 'power3.out',
  splitType = 'chars',
  from = { opacity: 0, y: 20 },
  to = { opacity: 1, y: 0 },
  textAlign = 'left',
  tag: Tag = 'span',
  onLetterAnimationComplete,
  animationKey,
}) => {
  const ref = useRef<HTMLElement>(null);
  const onCompleteRef = useRef(onLetterAnimationComplete);
  const [fontsLoaded, setFontsLoaded] = useState(false);

  // Keep callback ref updated without re-triggering effects
  useEffect(() => {
    onCompleteRef.current = onLetterAnimationComplete;
  }, [onLetterAnimationComplete]);

  // Wait for fonts to be ready so GSAP measures correctly
  useEffect(() => {
    if (document.fonts.status === 'loaded') {
      setFontsLoaded(true);
    } else {
      document.fonts.ready.then(() => setFontsLoaded(true));
    }
  }, []);

  useGSAP(
    () => {
      if (!ref.current || !text || !fontsLoaded) return;

      const el = ref.current as any;

      // Revert any previous split instance
      if (el._rbsplitInstance) {
        try { el._rbsplitInstance.revert(); } catch (_) { /* noop */ }
        el._rbsplitInstance = null;
      }

      // Create the GSAP SplitText instance
      const split = new GSAPSplitText(el, {
        type: splitType,
        linesClass: 'split-line',
      });
      el._rbsplitInstance = split;

      const elements: Element[] =
        splitType === 'chars'
          ? split.chars
          : splitType === 'words'
          ? split.words
          : split.lines;

      if (!elements || elements.length === 0) return;

      // Set initial state
      gsap.set(elements, from);

      const totalLetters = elements.length;
      let completedCount = 0;

      gsap.to(elements, {
        ...to,
        duration,
        ease,
        stagger: delay / 1000,
        onComplete: function () {
          completedCount++;
          if (completedCount === totalLetters && onCompleteRef.current) {
            onCompleteRef.current();
          }
        },
      });
    },
    // Re-run when animationKey changes (e.g. on slide change)
    { scope: ref, dependencies: [text, fontsLoaded, animationKey] }
  );

  return (
    // @ts-ignore — dynamic tag
    <Tag
    ref={ref as any}
      className={className}
      style={{ textAlign, display: 'inline-block' }}
    >
      {text}
    </Tag>
  );
};

export default SplitText;
