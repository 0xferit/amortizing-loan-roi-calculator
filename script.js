(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const FIELDS = ["amount", "periods", "interestRate", "inflationRate"];
  const sliders = [...document.querySelectorAll("input[type=range]")];

  const money = (v) => v.toLocaleString("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const round = (v) => v.toLocaleString("en", { maximumFractionDigits: v < 1000 ? 2 : 0 });
  const compact = (v) => v.toLocaleString("en", { notation: "compact", maximumFractionDigits: 1 });
  const percent = (v) => (v * 100).toLocaleString("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + "%";

  let result = null; // the last valid loan, which the chart draws
  let hovered = null;

  function problem(id) {
    const input = $(id);
    const v = input.valueAsNumber;
    const min = Number(input.min);
    const max = Number(input.max);
    if (Number.isNaN(v)) return "Enter a number.";
    if (id === "periods" && !Number.isInteger(v)) return "Enter a whole number.";
    if (v < min || v > max) return `Enter a number from ${min.toLocaleString("en")} to ${max.toLocaleString("en")}.`;
    return "";
  }

  function duration(months) {
    const y = Math.floor(months / 12);
    const m = months % 12;
    const part = (n, word) => (n ? `${n} ${word}${n === 1 ? "" : "s"}` : "");
    return [part(y, "year"), part(m, "month")].filter(Boolean).join(" and ");
  }

  function update() {
    const yearly = $("basis-year").checked;
    const problems = Object.fromEntries(FIELDS.map((id) => [id, problem(id)]));
    for (const id of FIELDS) {
      $(id).setAttribute("aria-invalid", String(Boolean(problems[id])));
      $(id + "-note").textContent = problems[id];
    }
    const values = FIELDS.map((id) => $(id).valueAsNumber);
    if (!problems.amount) $("amount-note").textContent = "Paid out today, so PV and nominal value are equal";
    if (yearly && !problems.periods) $("periods-note").textContent = `Monthly for ${duration(values[1])}`;
    for (const s of sliders) {
      const v = $(s.dataset.for).valueAsNumber;
      if (!Number.isNaN(v)) s.value = v;
    }

    const bad = FIELDS.some((id) => problems[id]);
    document.body.classList.toggle("stale", bad);
    // While a number is invalid, keep showing the last valid loan, so that switching
    // sides still changes the whole page together.
    if (!bad) shown = { yearly, values };
    if (shown) show(shown);
    if (!bad) remember(yearly);
  }

  let shown;
  function show({ yearly, values: [principal, n, r, f] }) {
    showWords();
    const ratesAt = (inflation) => yearly
      ? LoanCalc.monthlyRates(r / 100, inflation / 100)
      : { interest: r / 100, inflation: inflation / 100 };
    result = { principal, n, ...LoanCalc.analyse({ principal, n, ...ratesAt(f) }) };
    hovered = null;

    showVerdict();
    showErosion();
    showScenarios(f, ratesAt);
    showMethod(yearly, r, f, ratesAt(f));
    showFigures(yearly, r);
    drawChart();
    if ($("schedule").open) fillSchedule();
  }

  const isEven = (roi) => Math.abs(roi) < 0.00005;
  const signed = (v) => (v < 0 ? "\u2212" : "+") + money(Math.abs(v));

  // The two sides of the loan. One side's benefit is always the other's damage.
  const view = () => ($("view-lender").checked ? "lender" : "borrower");
  // The same figures, named as each side sees them.
  const WORDS = {
    borrower: { amount: "Amount borrowed", pay: "payment made", total: "Total repaid", soFar: "Repaid", lent: "Borrowed", even: "The borrower benefits above it" },
    lender: { amount: "Amount lent", pay: "payment received", total: "Total received", soFar: "Received", lent: "Lent", even: "The lender benefits below it" },
  };
  function showWords() {
    const words = WORDS[view()];
    $("amount-label").textContent = words.amount;
    $("chart-heading").textContent = `${words.soFar} so far`;
  }
  const gainFor = (party, principal, real) => (party === "lender" ? real - principal : principal - real);
  // What a party gains when the repayments are worth `value`, with rounding noise removed.
  const net = (value) => (isEven(value / result.principal - 1) ? 0 : gainFor(view(), result.principal, value));
  const netText = (value) => (net(value) === 0 ? money(0) : signed(net(value)));
  // The lender's return when the repayments are worth `value`.
  const roiText = (value) => {
    const roi = value / result.principal - 1;
    return isEven(roi) ? percent(0) : (roi < 0 ? "\u2212" : "+") + percent(Math.abs(roi));
  };
  const effect = (gain) => (gain < 0 ? "damage" : "benefit");

  // Every figure in one place, in nominal value and in PV.
  function showFigures(yearly, r) {
    const { principal, n, pay, paid, real, rows } = result;
    const words = WORDS[view()];
    const [first, last] = [money(rows[0].today), money(rows[n - 1].today)];
    const figures = [
      [words.amount, money(principal), money(principal)],
      [`${yearly ? "Monthly" : "Each"} ${words.pay}`, money(pay), first === last ? first : `${first} to ${last}<small>first to last payment</small>`],
      [words.total, money(paid), money(real)],
      [`Net result for the ${view()}`, netText(paid), `${netText(real)}<small>NPV</small>`],
      ["Lender's ROI", roiText(paid), roiText(real)],
    ];
    $("figures").innerHTML = figures.map(([name, ...values]) =>
      `<tr><th scope="row">${name}</th>${values.map((v) => `<td>${v}</td>`).join("")}</tr>`).join("") +
      `<tr><th scope="row">Break-even inflation</th><td colspan="2">${percent(yearly ? LoanCalc.yearlyBreakEven(r / 100) : r / 100)}` +
      `<small>${yearly ? "per year" : "per payment period"}. ${words.even}.</small></td></tr>`;
  }

  function showVerdict() {
    const { principal, paid, real, roi } = result;
    const even = isEven(roi);
    const party = view();
    const gain = gainFor(party, principal, real);
    const gap = money(Math.abs(gain));
    const share = (v) => (v < 0 ? "\u2212" : "+") + percent(Math.abs(v));
    document.body.dataset.side = even ? "even" : effect(gain);
    $("headline").textContent = even
      ? "No benefit, no damage"
      : `${gain < 0 ? "Damage" : "Benefit"}: ${signed(gain)}`;
    $("unit").textContent = `net present value (NPV) to the ${party}`;
    $("nominal").textContent = `In nominal value: ${netText(paid)}`;
    $("explain").textContent = (party === "lender"
      ? `The lender hands over ${round(principal)} today and gets back ${money(paid)} in nominal value, with a present value (PV) of ${money(real)}. `
      : `The borrower gets ${round(principal)} today and repays ${money(paid)} in nominal value, with a present value (PV) of ${money(real)}. `) +
      (even ? "In PV the two cancel out."
        : `That is equivalent to ${gain < 0 ? "giving away" : "being given"} ${gap} on the day of the loan.`);
    const lenderRoi = `Lender's ROI in PV: ${even ? "0.00%" : share(roi)}`;
    $("roi").textContent = even ? lenderRoi
      : party === "lender" ? `${lenderRoi}. Borrower's NPV: ${signed(-gain)}`
        : `NPV is ${share(-roi)} of the amount borrowed. ${lenderRoi}`;
  }

  // One bar per payment, or evenly spaced payments when there are too many to draw.
  // Bars are reused so that they grow and shrink as the numbers change.
  const MOST_BARS = 60;
  function showErosion() {
    const { n, pay, rows } = result;
    const every = Math.ceil(n / MOST_BARS);
    const shown = rows.filter((p) => p.k % every === 0 || n === 1);
    const box = $("bars");
    while (box.children.length > shown.length) box.lastChild.remove();
    while (box.children.length < shown.length) box.append(document.createElement("i"));
    shown.forEach((p, i) => box.children[i].style.setProperty("--left", p.today / pay));

    const first = money(rows[0].today);
    const last = money(rows[n - 1].today);
    $("erosion-note").textContent = n === 1
      ? `The only payment has a nominal value of ${money(pay)} and a PV of ${first}.`
      : `Every payment has a nominal value of ${money(pay)}. The PV of the first is ${first}, and of the last ${last}.` +
        (every > 1 ? ` One bar is shown for every ${every} payments.` : "");
  }

  // The same loan at five inflation rates, with the one entered in the middle.
  function showScenarios(f, ratesAt) {
    const { principal, n } = result;
    const party = view();
    $("scenarios-note").textContent = `NPV to the ${party} at each rate. In nominal value it is ${netText(result.paid)} at every rate, because inflation does not change the payments.`;
    const step = f > 0 ? f / 2 : 1;
    const list = [0, 1, 2, 3, 4].map((i) => {
      const inflation = i * step;
      const { real, roi } = LoanCalc.analyse({ principal, n, ...ratesAt(inflation) });
      return { inflation, gain: isEven(roi) ? 0 : gainFor(party, principal, real), entered: inflation === f };
    });
    const largest = Math.max(...list.map((s) => Math.abs(s.gain))) || 1;
    $("scenarios").innerHTML = list.map(({ inflation, gain, entered }) => {
      const label = inflation.toLocaleString("en", { maximumFractionDigits: 2 }) + "%";
      return `<li${entered ? ' class="entered"' : ""}><span>${label}${entered ? " (entered)" : ""}</span>` +
        `<span class="track"><i class="${effect(gain)}" style="width:${(Math.abs(gain) / largest) * 50}%"></i></span>` +
        `<span>${gain === 0 ? money(0) : signed(gain)}</span></li>`;
    }).join("");
  }

  const rate = (v) => (v * 100).toLocaleString("en", { maximumFractionDigits: 6 }) + "%";
  const plain = (v) => v.toLocaleString("en", { maximumFractionDigits: 8 });

  // Text with ^{...} shown as a superscript.
  function setFormula(id, text) {
    $(id).replaceChildren(...text.split(/\^\{(.*?)\}/).map((part, i) => {
      if (i % 2 === 0) return part;
      const sup = document.createElement("sup");
      sup.textContent = part;
      return sup;
    }));
  }

  function showMethod(yearly, r, f, { interest, inflation }) {
    const { principal, n, pay, rows, paid, real } = result;
    const party = view();
    const difference = (value) => (party === "lender" ? [value, principal] : [principal, value]).map(money).join(" − ");
    const growth = plain(1 + inflation);

    $("m-rates-why").textContent = yearly
      ? "The rates entered are yearly and payments are monthly. Lenders usually quote a yearly rate that is 12 times the monthly one, so interest is divided by 12 (sources 1 and 4). Yearly inflation is the total rise in prices after 12 months of compounding, so its monthly rate is the 12th root."
      : "The rates entered are per payment period, so they are used as they are.";
    setFormula("m-interest", yearly
      ? `interest = ${rate(r / 100)} ÷ 12 = ${rate(interest)} per month`
      : `interest = ${rate(interest)} per period`);
    setFormula("m-inflation", yearly
      ? `inflation = (1 + ${rate(f / 100)})^{1/12} − 1 = ${rate(inflation)} per month`
      : `inflation = ${rate(inflation)} per period`);
    setFormula("m-payment", interest === 0
      ? `With no interest, payment = ${money(principal)} ÷ ${n} = ${money(pay)}, nominal value`
      : `payment = ${money(principal)} × ${plain(interest)} ÷ (1 − ${plain(1 + interest)}^{−${n}}) = ${money(pay)}, nominal value`);
    const step = (p) => `PV of payment ${p.k} = ${money(pay)} (nominal value) ÷ ${growth}^{${p.k}} = ${money(p.today)}`;
    setFormula("m-first", step(rows[0]));
    $("m-last").hidden = n === 1;
    setFormula("m-last", step(rows[n - 1]));
    setFormula("m-sum", `PV of all repayments = ${money(real)}`);
    setFormula("m-gain", `NPV to the ${party} = ${difference(real)} = ${netText(real)}`);
    setFormula("m-roi", `lender's ROI in PV = ${money(real)} ÷ ${money(principal)} − 1 = ${roiText(real)}`);
    setFormula("m-sum-nominal", `nominal value of all repayments = ${n} × ${money(pay)} = ${money(paid)}`);
    setFormula("m-gain-nominal", `nominal result for the ${party} = ${difference(paid)} = ${netText(paid)}`);
    setFormula("m-roi-nominal", `lender's ROI in nominal value = ${money(paid)} ÷ ${money(principal)} − 1 = ${roiText(paid)}`);
    setFormula("m-even", yearly
      ? `break-even = (1 + ${rate(interest)})^{12} − 1 = ${percent(LoanCalc.yearlyBreakEven(r / 100))} per year`
      : `break-even = ${rate(interest)} per period`);

    showChecks(inflation);
  }

  // Each check compares our figure with one obtained another way.
  function showChecks(inflation) {
    const { principal, n, pay, rows, real } = result;
    const same = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(Math.abs(a), Math.abs(b));
    const cents = (a, b) => Math.abs(a - b) < 0.005 + 1e-9;
    const checks = [
      ["Published payment, nominal value: 32,000 over 36 months at 6% a year (source 1)", 973.5, LoanCalc.payment(32000, 0.06 / 12, 36), cents],
      ["Published payment, nominal value: 140,000 over 240 months at 3.6% a year (source 1)", 819.16, LoanCalc.payment(140000, 0.036 / 12, 240), cents],
      ["This loan, nominal value: the parts of each payment that repay debt add up to the amount borrowed", principal, rows.reduce((sum, p) => sum + p.pay - p.interestPart, 0), same],
      ["This loan, PV: adding payments one by one matches the present value formula for equal payments", LoanCalc.presentValue(pay, inflation, n), real, same],
    ];
    $("checks").innerHTML = checks.map(([name, expected, ours, test]) =>
      `<tr><th scope="row">${name}</th><td>${money(expected)}</td><td>${money(ours)}</td>` +
      `<td>${test(expected, ours) ? "✓ Match" : "✗ No match"}</td></tr>`).join("");
  }

  // Round step for about four gridlines.
  function niceStep(max) {
    const raw = max / 4;
    const base = Math.pow(10, Math.floor(Math.log10(raw)));
    return [1, 2, 2.5, 5, 10].find((m) => m * base >= raw) * base;
  }

  const H = 280;
  const PAD = { left: 52, right: 12, top: 24, bottom: 28 };
  let xAt = null;

  function drawChart() {
    if (!result) return;
    const svg = $("chart");
    const width = svg.clientWidth;
    if (!width) return;
    const { rows, n, principal, paid, real } = result;
    const top = Math.max(paid, real, principal) * 1.05;
    const x = (k) => PAD.left + (k / n) * (width - PAD.left - PAD.right);
    const y = (v) => H - PAD.bottom - (v / top) * (H - PAD.top - PAD.bottom);
    xAt = x;

    let out = "";
    const step = niceStep(top);
    for (let v = 0; v <= top; v += step)
      out += `<line class="grid" x1="${PAD.left}" x2="${width - PAD.right}" y1="${y(v)}" y2="${y(v)}"/>` +
        `<text x="${PAD.left - 8}" y="${y(v) + 4}" text-anchor="end">${compact(v)}</text>`;
    const line = (key) => [`${x(0)},${y(0)}`, ...rows.map((p) => `${x(p.k)},${y(p[key])}`)].join(" ");
    out += `<text x="${PAD.left}" y="${H - 6}">Start</text>` +
      `<text x="${width - PAD.right}" y="${H - 6}" text-anchor="end">Payment ${n}</text>` +
      `<line class="lent" x1="${PAD.left}" x2="${width - PAD.right}" y1="${y(principal)}" y2="${y(principal)}"/>` +
      `<polyline points="${line("paid")}" style="stroke:var(--paid)"/>` +
      `<polyline points="${line("real")}" style="stroke:var(--ink)"/>` +
      `<text class="lent-label" x="${PAD.left + 6}" y="${y(principal) - 8}">${WORDS[view()].lent} (nominal and PV)</text>`;
    if (hovered) {
      const p = rows[hovered - 1];
      out += `<line class="cross" x1="${x(p.k)}" x2="${x(p.k)}" y1="${PAD.top}" y2="${H - PAD.bottom}"/>` +
        `<circle cx="${x(p.k)}" cy="${y(p.paid)}" r="5" style="fill:var(--paid)"/>` +
        `<circle cx="${x(p.k)}" cy="${y(p.real)}" r="5" style="fill:var(--ink)"/>`;
    }
    const title = $("chart-title");
    title.textContent =
      `${WORDS[view()].soFar} after ${n} payments: ${money(paid)} in nominal value, or ${money(real)} in PV, against a loan of ${money(principal)}.`;
    svg.setAttribute("viewBox", `0 0 ${width} ${H}`);
    svg.innerHTML = out; // numbers and fixed text only
    svg.prepend(title);
    const party = view();
    $("chart-note").textContent = isEven(result.roi)
      ? `The PV line ends level with the ${WORDS[party].amount.toLowerCase()}.`
      : `The PV line ${real < principal ? "stops short of" : "ends above"} the ${WORDS[party].amount.toLowerCase()}. ` +
        `That gap is the NPV, the ${party}'s ${effect(gainFor(party, principal, real))}.`;
    showTip(width);
  }

  function showTip(width) {
    const tip = $("tip");
    tip.hidden = !hovered;
    if (!hovered) return;
    const p = result.rows[hovered - 1];
    tip.innerHTML = `${WORDS[view()].soFar} by payment ${p.k}` +
      `<p><i class="k-paid"></i><strong>${money(p.paid)}</strong> nominal value</p>` +
      `<p><i class="k-real"></i><strong>${money(p.real)}</strong> PV</p>`;
    const at = xAt(p.k);
    tip.style.left = Math.max(0, at + 242 > width ? at - 242 : at + 12) + "px";
  }

  function hover(k) {
    if (k === hovered) return;
    hovered = k;
    drawChart();
  }

  function fillSchedule() {
    $("rows").innerHTML = result.rows
      .map((p) => {
        const toPV = p.today / p.pay; // what one unit of money paid on that date is worth today
        return [p.k, ...[p.pay, p.today, p.interestPart, p.interestPart * toPV, p.balance, p.balance * toPV].map(money)];
      })
      .map((cells) => `<tr>${cells.map((c) => `<td>${c}</td>`).join("")}</tr>`)
      .join("");
  }

  // The address keeps the loan, so a reload or a shared link opens the same one.
  function remember(yearly) {
    const q = new URLSearchParams(FIELDS.map((id) => [id, $(id).value]));
    q.set("rates", yearly ? "year" : "payment");
    q.set("view", view());
    try { history.replaceState(null, "", "?" + q); } catch { /* not allowed in some embeds */ }
  }

  function restore() {
    const q = new URLSearchParams(location.search);
    for (const id of FIELDS) {
      if (q.has(id)) $(id).value = q.get(id);
      if (problem(id)) $(id).value = $(id).defaultValue;
    }
    if (q.get("rates") === "payment") $("basis-payment").checked = true;
    if (q.get("view") === "lender") $("view-lender").checked = true;
  }

  $("form").addEventListener("input", (e) => {
    if (e.target.type === "range") $(e.target.dataset.for).value = e.target.value;
    update();
  });
  for (const id of ["view-borrower", "view-lender"]) $(id).addEventListener("change", update);
  $("form").addEventListener("submit", (e) => e.preventDefault());
  $("schedule").addEventListener("toggle", () => { if ($("schedule").open && result) fillSchedule(); });
  const track = (e) => {
    if (!result) return;
    const box = $("chart").getBoundingClientRect();
    const share = (e.clientX - box.left - PAD.left) / (box.width - PAD.left - PAD.right);
    hover(Math.min(result.n, Math.max(1, Math.round(share * result.n))));
  };
  $("chart").addEventListener("pointermove", track);
  $("chart").addEventListener("pointerdown", track);
  $("chart").addEventListener("pointerleave", () => hover(null));

  restore();
  update();
  new ResizeObserver(drawChart).observe($("chart"));
})();
