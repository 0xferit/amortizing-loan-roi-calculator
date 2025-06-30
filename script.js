document.getElementById("calculate").addEventListener("click", function () {
  const n = parseFloat(document.getElementById("periods").value);
  const r = parseFloat(document.getElementById("interestRate").value) / 100;
  const f = parseFloat(document.getElementById("inflationRate").value) / 100;

  // Enhanced input validation
  if (isNaN(n) || isNaN(r) || isNaN(f)) {
    alert("Please enter valid numeric values for all fields.");
    return;
  }
  
  if (n < 1 || !Number.isInteger(n)) {
    alert("Number of periods must be a positive integer.");
    return;
  }
  
  if (r < 0) {
    alert("Interest rate cannot be negative.");
    return;
  }
  
  if (f < 0) {
    alert("Inflation rate cannot be negative.");
    return;
  }

  // Calculate EPF with special handling for r = 0
  let epf;
  if (r === 0) {
    // When interest rate is 0, payment is simply principal divided by periods
    epf = 1 / n;
  } else {
    epf = (r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1);
  }
  
  // Calculate present value of annuity
  const pva = Array.from({ length: n }, (_, i) => 1 / Math.pow(1 + f, i + 1)).reduce((a, b) => a + b, 0);
  
  // Calculate ROI
  const roi = (epf * pva - 1) * 100;

  if (roi < 0) {
    document.getElementById("roiResult").textContent = `Lender will end up losing ${Math.abs(roi).toFixed(2)}% in terms of present value.`;
  } else {
    document.getElementById("roiResult").textContent = `Lender will profit ${Math.abs(roi).toFixed(2)}% in terms of present value.`;
  }
});

