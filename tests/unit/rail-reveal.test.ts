import { describe, expect, it } from 'vitest';
import { revealOffset } from '../../src/scripts/rail-reveal';

// Rail rows are 44px tall and the rail is the viewport minus the 56px app bar; these boxes stand in for that.
const rail = (height: number) => ({ top: 56, bottom: 56 + height, height });

describe('rail reveal offset', () => {
  it('leaves a rail alone when the current item is already fully visible', () => {
    expect(revealOffset({ top: 300, bottom: 344, height: 44 }, rail(600))).toBeNull();
    // Exactly inside both edges counts as visible.
    expect(revealOffset({ top: 56, bottom: 100, height: 44 }, rail(600))).toBeNull();
    expect(revealOffset({ top: 612, bottom: 656, height: 44 }, rail(600))).toBeNull();
  });

  it('centres an item that sits below the rail view', () => {
    const d = revealOffset({ top: 848, bottom: 892, height: 44 }, rail(600));
    expect(d).toBe(848 - 56 - (600 - 44) / 2);
  });

  it('centres an item that sits above the rail view', () => {
    const d = revealOffset({ top: 20, bottom: 64, height: 44 }, { top: 300, bottom: 900, height: 600 });
    expect(d).toBe(20 - 300 - (600 - 44) / 2);
  });

  it('puts the item centre on the rail centre', () => {
    const box = rail(544);
    const d = revealOffset({ top: 794, bottom: 838, height: 44 }, box);
    // Scrolling the rail down by d lifts the item's viewport position by d, onto the rail's centre.
    expect(794 - d! + 22).toBeCloseTo((box.top + box.bottom) / 2, 5);
  });

  it('returns a negative offset for a short list scrolled past the top, which the browser clamps to 0', () => {
    const d = revealOffset({ top: 120, bottom: 164, height: 44 }, { top: 200, bottom: 800, height: 600 });
    expect(d).toBeLessThan(0);
  });
});
