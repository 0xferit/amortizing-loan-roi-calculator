# amortizing-loan-roi-calculator

Shows how good or bad a loan is by putting a number on the benefit or damage, as a percentage of the loan, once inflation is counted. The result can be viewed from the borrower's side or the lender's. Every payment is converted to present value (PV), using expected inflation as the discount rate, and compared with the amount borrowed, which gives the lender's return on investment (ROI). The lender's loss is the borrower's benefit, and the lender's gain is the borrower's damage. The benefit or damage is the net present value (NPV). The page draws the loan and its repayments as banknotes on one scale, and has sliders to follow each payment and to try other inflation rates. The percentages do not depend on the size of the loan, so the page asks for no amount and shows each payment as a share of the loan, with money totals for an example loan. Every amount is given in both nominal value and PV. A handy calculator for those who want to snipe loans.

## Use

Open `index.html` in a browser. There is nothing to install or build.

Payments can be weekly, monthly or yearly. Interest and inflation are entered for that same period, and the page shows each one annualized. The page address keeps the numbers, so a bookmark or a shared link opens the same loan.

The page explains its method step by step with the numbers entered, lists its assumptions and sources, and checks itself against published examples.

## Changing the code

`index.html` loads the scripts and the stylesheet with a version taken from their contents, such as `script.js?v=1a2b3c4d`. Without it, returning visitors can get a new page with old scripts from their browser's cache. After changing one of those files, run `node scripts/version.js` to update the versions. `node --test` fails if they are out of date.

## Code

- `calc.js`: the loan maths, with no page code
- `script.js`: inputs, results, chart and schedule
- `fonts/`: Besley and Public Sans with their licences, so the page asks no other site for anything
- `scripts/version.js`: updates the file versions in `index.html`
- `test/`: run with `node --test` (Node 18 or later)
