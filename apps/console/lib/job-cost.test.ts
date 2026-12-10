import { describe, expect, it } from "vitest";
import { costTotals, jobCost } from "./job-cost";

describe("jobCost (2026-12-10)", () => {
  it("says no charge only when nothing is held; an unfinished release still holds money", () => {
    expect(jobCost({ state: "failed", noCharge: true, priceKnown: true, reservedUsd: 0 }).state).toBe("no-charge");
    const held = jobCost({ state: "failed", noCharge: true, priceKnown: true, reservedUsd: 5.29 });
    expect(held.state).toBe("failed-held");
    expect(held.heldUsd).toBe(5.29);
    const totals = costTotals([{ state: "failed", noCharge: true, priceKnown: true, reservedUsd: 5.29 }]);
    expect(totals.notBilled).toBe(0);
    expect(totals.heldUsd).toBe(5.29);
  });
});
