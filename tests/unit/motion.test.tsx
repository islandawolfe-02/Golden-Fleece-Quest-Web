// Step 13 (plan row 13): the phase and morph transitions. Reduced motion means no slide, no unfold and no morph,
// only a short cross-fade. The expected numbers are the plan's (springs.ts section 5): 150 ms fade, 12 px rise.
import { MotionConfigContext } from 'motion/react';
import { render, waitFor } from '@testing-library/react';
import { useContext } from 'react';
import { describe, expect, test } from 'vitest';
import { MotionRoot } from '../../src/motion/MotionRoot';
import { PhaseTransition } from '../../src/motion/PhaseTransition';
import { chooseTransition, chooseUnfold } from '../../src/motion/transitions';

function ReducedMotionSetting() {
  const { reducedMotion } = useContext(MotionConfigContext);
  return <p>setting: {String(reducedMotion)}</p>;
}

describe('MotionConfig', () => {
  test('MotionConfig is set to reducedMotion user', () => {
    const { container } = render(
      <MotionRoot>
        <ReducedMotionSetting />
      </MotionRoot>,
    );

    expect(container.textContent).toBe('setting: user');
  });
});

describe('chooseTransition', () => {
  test('chooseTransition returns a zero-distance config when reduced', () => {
    expect(chooseTransition(true)).toEqual({
      initial: { opacity: 0 },
      animate: { opacity: 1 },
      exit: { opacity: 0 },
      transition: { duration: 0.15, ease: 'linear' },
    });
  });

  test('a full-motion panel rises 12 px and falls away 12 px, on a spring', () => {
    const full = chooseTransition(false);

    expect(full.initial).toEqual({ opacity: 0, y: 12 });
    expect(full.animate).toEqual({ opacity: 1, y: 0 });
    expect(full.exit).toEqual({ opacity: 0, y: -12 });
    expect(full.transition).toMatchObject({ type: 'spring' });
  });

  test('the chart unfolds from a smaller size, and under reduced motion only fades', () => {
    expect(chooseUnfold(false).initial).toEqual({ opacity: 0, scale: 0.96 });
    expect(chooseUnfold(false).animate).toEqual({ opacity: 1, scale: 1 });
    expect(chooseUnfold(true)).toEqual({
      initial: { opacity: 0 },
      animate: { opacity: 1 },
      transition: { duration: 0.15, ease: 'linear' },
    });
  });
});

describe('PhaseTransition', () => {
  test('the old panel stays until its exit finishes', async () => {
    const { rerender, queryByText } = render(
      <PhaseTransition phase="harbour">
        <p>Old panel</p>
      </PhaseTransition>,
    );

    rerender(
      <PhaseTransition phase="voyage">
        <p>New panel</p>
      </PhaseTransition>,
    );

    expect(queryByText('Old panel')).not.toBeNull();
    expect(queryByText('New panel')).toBeNull();
    await waitFor(() => expect(queryByText('Old panel')).toBeNull(), { timeout: 3000 });
    await waitFor(() => expect(queryByText('New panel')).not.toBeNull(), { timeout: 3000 });
  });

  test('the first panel is shown at once, with no entrance animation', () => {
    const { queryByText } = render(
      <PhaseTransition phase="harbour">
        <p>First panel</p>
      </PhaseTransition>,
    );

    expect(queryByText('First panel')).not.toBeNull();
  });
});
