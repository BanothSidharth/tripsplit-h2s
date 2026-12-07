import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { upiLink } from "../lib/upi";

describe("upi links", () => {
  it("carries the payee, the amount and the note", () => {
    const link = upiLink({ vpa: "aman@okhdfc", name: "Aman", amountPaise: 130_050, note: "Rajasthan Trip" });
    const url = new URL(link.replace("upi://pay?", "https://upi/pay?"));
    assert.equal(url.searchParams.get("pa"), "aman@okhdfc");
    assert.equal(url.searchParams.get("pn"), "Aman");
    assert.equal(url.searchParams.get("am"), "1300.50");
    assert.equal(url.searchParams.get("cu"), "INR");
    assert.equal(url.searchParams.get("tn"), "Rajasthan Trip");
    assert.match(link, /^upi:\/\/pay\?/);
  });

  it("omits the amount for an open request", () => {
    const link = upiLink({ vpa: "riya@ybl", name: "Riya" });
    assert.equal(link.includes("am="), false);
    assert.match(link, /pa=riya%40ybl/);
  });

  it("escapes names that would otherwise break the query", () => {
    const link = upiLink({ vpa: "a@b", name: "A & B", amountPaise: 100 });
    assert.equal(link.includes("pn=A+%26+B") || link.includes("pn=A%20%26%20B"), true);
  });
});
