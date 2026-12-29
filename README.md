# amortizing-loan-roi-calculator

Shows whether a loan is worth taking once inflation is counted. Every payment is converted to today's money and compared with the amount borrowed, which gives the lender's return on investment (ROI). A negative ROI means the borrower comes out ahead. A handy calculator for those who want to snipe loans.

## Use

Open `index.html` in a browser. There is nothing to install or build.

Rates can be entered per year with monthly payments, or per payment period, which is how the first version worked. The page address keeps the numbers, so a bookmark or a shared link opens the same loan.

## Code

- `calc.js`: the loan maths, with no page code
- `script.js`: inputs, results, chart and schedule
- `test/`: run with `node --test` (Node 18 or later)
