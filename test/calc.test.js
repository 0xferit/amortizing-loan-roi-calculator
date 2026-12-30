const test = require("node:test");
const assert = require("node:assert/strict");
const { payment, presentValue, monthlyRates, analyse } = require("../calc.js");

const near = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `${a} is not close to ${b}`);

// The formula used by the first version of the calculator.
function originalRoi(n, r, f) {
  const epf = r === 0 ? 1 / n : (r * (1 + r) ** n) / ((1 + r) ** n - 1);
  let pva = 0;
  for (let i = 1; i <= n; i++) pva += 1 / (1 + f) ** i;
  return epf * pva - 1;
}

test("gives the same ROI as the original calculator", () => {
  for (const [n, r, f] of [[12, 0.07, 0.1], [1, 0.05, 0], [360, 0.004, 0.002], [24, 0, 0.03], [10, 0.2, 0.05]])
    near(analyse({ principal: 1, n, interest: r, inflation: f }).roi, originalRoi(n, r, f));
});

test("matches a textbook payment: 200,000 over 30 years at 6% is 1,199.10 a month", () => {
  near(payment(200000, 0.06 / 12, 360), 1199.10, 0.005);
});

test("matches the examples in OpenStax Principles of Finance, section 8.3", () => {
  near(payment(32000, 0.06 / 12, 36), 973.5, 0.005);
  near(payment(140000, 0.036 / 12, 240), 819.16, 0.005);
});

test("adding payments one by one matches the present value formula", () => {
  for (const inflation of [0, 0.008, 0.1]) {
    const { pay, real } = analyse({ principal: 10000, n: 36, interest: 0.006, inflation });
    near(real, presentValue(pay, inflation, 36), 1e-7);
  }
});

test("the debt still adds up on long loans with high interest", () => {
  const { rows } = analyse({ principal: 10000, n: 500, interest: 0.2, inflation: 0 });
  near(rows.reduce((sum, r) => sum + r.pay - r.interestPart, 0), 10000, 1e-6);
  for (const r of rows) assert.ok(r.balance >= 0 && r.balance <= 10000);
});

test("breaks even when inflation equals interest", () => {
  near(analyse({ principal: 5000, n: 48, interest: 0.02, inflation: 0.02 }).roi, 0);
});

test("yearly rates are effective: 12 months compound to the rate entered", () => {
  const { interest, inflation } = monthlyRates(0.07, 0.1);
  near((1 + interest) ** 12, 1.07);
  near((1 + inflation) ** 12, 1.1);
});

test("breaks even when yearly inflation equals yearly interest", () => {
  for (const yearly of [0, 0.07, 1]) {
    const { interest, inflation } = monthlyRates(yearly, yearly);
    near(analyse({ principal: 5000, n: 36, interest, inflation }).roi, 0);
  }
});

test("ROI does not depend on the amount borrowed", () => {
  const at = (principal) => analyse({ principal, n: 12, interest: 0.07, inflation: 0.1 }).roi;
  near(at(1), at(1e6));
});

test("principal parts add up to the loan and the balance ends at zero", () => {
  const { rows } = analyse({ principal: 10000, n: 36, interest: 0.01, inflation: 0 });
  near(rows.reduce((sum, r) => sum + r.pay - r.interestPart, 0), 10000, 1e-6);
  near(rows[34].balance, rows[35].pay - rows[35].interestPart, 1e-6);
  assert.equal(rows[35].balance, 0);
});

test("stays finite and accurate at the extremes", () => {
  assert.ok(Number.isFinite(analyse({ principal: 1, n: 1000, interest: 5, inflation: 1 }).roi));
  near(payment(1200, 1e-15, 12), 100, 1e-6);
});
