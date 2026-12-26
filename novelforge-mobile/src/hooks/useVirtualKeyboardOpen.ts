import { useEffect, useRef, useState } from 'react';

const KEYBOARD_MIN_HEIGHT_DELTA_PX = 120;
const KEYBOARD_HEIGHT_RATIO_THRESHOLD = 0.78;

/**
 * Detects whether a mobile virtual keyboard is open via window.visualViewport.
 * Only tracks height shrinkage while `active` is true (e.g. manuscript textarea focused).
 */
export function useVirtualKeyboardOpen(active: boolean): boolean {
  const [isOpen, setIsOpen] = useState(false);
  const baselineHeightRef = useRef(0);

  useEffect(() => {
    if (!active || typeof window === 'undefined' || !window.visualViewport) {
      setIsOpen(false);
      return;
    }

    const vv = window.visualViewport;
    baselineHeightRef.current = Math.max(window.innerHeight, vv.height);

    const evaluate = () => {
      const currentHeight = vv.height;
      // Keep baseline updated upward if browser chrome collapses or viewport grows
      if (currentHeight > baselineHeightRef.current) {
        baselineHeightRef.current = currentHeight;
      }
      const baseline = baselineHeightRef.current;
      const delta = baseline - currentHeight;
      const ratio = baseline > 0 ? currentHeight / baseline : 1;
      setIsOpen(delta >= KEYBOARD_MIN_HEIGHT_DELTA_PX || ratio < KEYBOARD_HEIGHT_RATIO_THRESHOLD);
    };

    const handleOrientationChange = () => {
      baselineHeightRef.current = window.innerHeight;
      evaluate();
    };

    evaluate();
    vv.addEventListener('resize', evaluate);
    vv.addEventListener('scroll', evaluate);
    window.addEventListener('orientationchange', handleOrientationChange);

    return () => {
      vv.removeEventListener('resize', evaluate);
      vv.removeEventListener('scroll', evaluate);
      window.removeEventListener('orientationchange', handleOrientationChange);
    };
  }, [active]);

  return active ? isOpen : false;
}
