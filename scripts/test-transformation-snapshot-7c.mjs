import assert from "node:assert";
import { calculatePercentMaxRanges, calculateHrrRanges, predictMaxHR, weightBasedDailyLiters, literToFlOzHydration } from "../lib/calculators.mjs";

assert.equal(weightBasedDailyLiters(70), 2.485);
assert.equal(weightBasedDailyLiters(92), 3.266);
assert.equal(Math.round(literToFlOzHydration(2.485) * 10) / 10, 84.0);

function me(m, v) { return m + 2 * v; }
assert.equal(me(90, 30), 150);
assert.equal(me(100, 0), 100);
assert.equal(me(0, 75), 150);
assert.equal(me(150, 75), 300);
assert.equal(me(0, 0), 0);

const maxHR = predictMaxHR({ methodId: "tanaka", age: 26, sex: "male" });
assert.equal(maxHR, 189.8);
assert.equal(Math.round(maxHR), 190);
const pct = calculatePercentMaxRanges(maxHR);
assert.equal(pct.moderate.min, 123);
assert.equal(pct.moderate.max, 142);
assert.equal(pct.vigorous.min, 144);
assert.equal(pct.vigorous.max, 182);
const hrr = calculateHrrRanges(maxHR, 80);
assert.equal(hrr.moderate.min, 124);
assert.equal(hrr.moderate.max, 145);
assert.equal(hrr.vigorous.min, 146);
assert.equal(hrr.vigorous.max, 178);

console.info("7C snapshot tests passed");
