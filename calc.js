// Loan maths, free of any page code so that it can be tested on its own.
// Rates are fractions per payment period (0.07 means 7%).
(function (root) {
  "use strict";

  const MONTHS = 12;

  // Fixed payment that clears `principal` in `n` payments at rate `r`.
  function payment(principal, r, n) {
    // expm1/log1p stay accurate for tiny rates and never overflow for long loans.
    return r === 0 ? principal / n : (principal * r) / -Math.expm1(-n * Math.log1p(r));
  }

  // Present value of `n` payments of `pay`, discounted at `rate` per period.
  function presentValue(pay, rate, n) {
    return rate === 0 ? pay * n : (pay * -Math.expm1(-n * Math.log1p(rate))) / rate;
  }

  // Yearly rates to rates per monthly payment. Loans quote interest as a nominal
  // yearly rate, so it is divided by 12. Inflation compounds, so its root is taken.
  function monthlyRates(yearlyInterest, yearlyInflation) {
    return {
      interest: yearlyInterest / MONTHS,
      inflation: Math.expm1(Math.log1p(yearlyInflation) / MONTHS),
    };
  }

  // Yearly inflation at which a loan with this nominal yearly rate costs nothing.
  function yearlyBreakEven(yearlyInterest) {
    return Math.expm1(MONTHS * Math.log1p(yearlyInterest / MONTHS));
  }

  // rows[k] describes payment k + 1. `roi` is the lender's gain in present value,
  // as a fraction of the principal. It is negative when the borrower comes out ahead.
  function analyse({ principal, n, interest, inflation }) {
    const pay = payment(principal, interest, n);
    const rows = [];
    let balance = principal;
    let paid = 0;
    let real = 0;
    for (let k = 1; k <= n; k++) {
      const interestPart = balance * interest;
      const today = pay * Math.pow(1 + inflation, -k);
      // What is owed is the value of the payments still to come. Subtracting step by
      // step instead would let rounding errors grow with interest on long loans.
      balance = presentValue(pay, interest, n - k);
      paid += pay;
      real += today;
      rows.push({ k, pay, interestPart, today, balance, paid, real });
    }
    return { pay, rows, paid, real, roi: real / principal - 1 };
  }

  const api = { payment, presentValue, monthlyRates, yearlyBreakEven, analyse };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.LoanCalc = api;
})(this);
