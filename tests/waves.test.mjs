import assert from 'node:assert/strict';
import { WATER, heightAt, linePath } from '../dist/waves.mjs';

let nearest = Infinity;
for (let settled = 0; settled <= 1; settled += .05) {
  for (let time = 0; time < 400; time += 1.7) {
    for (let x = 0; x <= WATER.width; x += 6) {
      const [upper, lower] = [0, 1].map(line => heightAt(line, x, settled, time * .3, time * 1.15));
      assert.ok(upper > 3 && lower < WATER.height - 3, 'The water never leaves its place');
      nearest = Math.min(nearest, lower - upper);
    }
  }
}
assert.ok(nearest > 4, `The lines never touch: ${nearest}`);

for (let x = 0; x <= WATER.width; x += 10) {
  assert.ok(Math.abs(heightAt(1, x, 1, 2, 5) - heightAt(0, x, 1, 2, 5) - 34) < 1e-9, 'Settled lines lie in step');
  assert.equal(heightAt(0, x, 1, 2, 5), heightAt(0, x, 1, 2, 80), 'and no chop is left in them');
}
assert.match(linePath(0, .5, 1, 1), /^M4 [\d.]+(L\d+ [\d.]+)+$/);
console.log('Passed: the water stays in its place, its lines never touch, and they settle into step.');
