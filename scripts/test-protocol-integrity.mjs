import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
for (const page of ["Protocols", "Today", "ProtocolPage"]) {
  const source = await readFile(new URL("../src/pages/" + page + ".jsx", import.meta.url), "utf8");
  assert.doesNotMatch(source, /BrainDomain|brain_domains|BLEND|protocolFit|WeeklySummary|FormulaLogisticsCard/);
}
console.log("Protocol and Today source checks passed");
