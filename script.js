(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const FIELDS = ["periods", "interestRate", "inflationRate"];
  const sliders = [...document.querySelectorAll("input[data-for]")];

  const money = (v) => v.toLocaleString("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const round = (v) => v.toLocaleString("en", { maximumFractionDigits: v < 1000 ? 2 : 0 });
  const compact = (v) => v.toLocaleString("en", { notation: "compact", maximumFractionDigits: 1 });
  const percent = (v) => (v * 100).toLocaleString("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + "%";

  // Percentages are the same for a loan of any size, so the amount is only an example.
  // Links from when it could be entered keep theirs.
  const EXAMPLE = 10000;
  let principal = EXAMPLE;

  let result = null; // the last valid loan, which the pictures draw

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

  // Everything is counted in periods, the time from one payment to the next.
  const PERIODS = {
    week: { perYear: 52, often: "Weekly", slider: { max: 1, step: 0.01 } },
    month: { perYear: 12, often: "Monthly", slider: { max: 4, step: 0.01 } },
    year: { perYear: 1, often: "Yearly", slider: { max: 30, step: 0.1 } },
  };
  const chosenPeriod = () => document.querySelector("[name=period]:checked").value;

  // How long `n` payments take, such as "2 years and 3 months".
  function duration(n, period) {
    const { perYear } = PERIODS[period];
    const part = (count, word) => (count ? `${count} ${word}${count === 1 ? "" : "s"}` : "");
    return [part(Math.floor(n / perYear), "year"), part(n % perYear, period)].filter(Boolean).join(" and ");
  }

  const annual = (v, period) => percent(LoanCalc.annualize(v / 100, PERIODS[period].perYear));

  function update() {
    const period = chosenPeriod();
    const problems = Object.fromEntries(FIELDS.map((id) => [id, problem(id)]));
    for (const id of FIELDS) {
      $(id).setAttribute("aria-invalid", String(Boolean(problems[id])));
      $(id + "-note").textContent = problems[id];
    }
    const values = FIELDS.map((id) => $(id).valueAsNumber);
    if (!problems.periods) $("periods-note").textContent = `${PERIODS[period].often} for ${duration(values[0], period)}`;
    for (const name of document.querySelectorAll(".period-name")) name.textContent = period;
    // People often know rates per year. A yearly rate typed by mistake stands out here too.
    [["interestRate", values[1]], ["inflationRate", values[2]]].forEach(([id, v]) => {
      if (!problems[id]) $(id + "-note").textContent = `Annualized: ${annual(v, period)}`;
    });
    for (const s of sliders) {
      const v = $(s.dataset.for).valueAsNumber;
      if (s.dataset.for.endsWith("Rate")) Object.assign(s, PERIODS[period].slider);
      if (!Number.isNaN(v)) s.value = v;
    }

    const bad = FIELDS.some((id) => problems[id]);
    document.body.classList.toggle("stale", bad);
    // While a number is invalid, keep showing the last valid loan, so that switching
    // sides still changes the whole page together.
    if (!bad) shown = { period, values };
    if (shown) show(shown);
    if (!bad) remember();
  }

  let shown;
  function show({ period, values: [n, r, f] }) {
    showWords();
    result = { principal, n, ...LoanCalc.analyse({ principal, n, interest: r / 100, inflation: f / 100 }) };

    showVerdict();
    showErosion();
    showPicture();
    showTipping({ f, even: r, period });
    showMethod(r / 100, f / 100, period);
    if ($("schedule").open) fillSchedule();
  }

  const isEven = (roi) => Math.abs(roi) < 0.00005;
  const signed = (v) => (v < 0 ? "\u2212" : "+") + money(Math.abs(v));

  // The two sides of the loan. One side's benefit is always the other's damage.
  const view = () => ($("view-lender").checked ? "lender" : "borrower");
  // The same figures, named as each side sees them.
  const WORDS = {
    borrower: { amount: "Amount borrowed", total: "Total repaid", soFar: "repaid", picture: "What comes in, what goes out" },
    lender: { amount: "Amount lent", total: "Total received", soFar: "received", picture: "What goes out, what comes back" },
  };
  function showWords() {
    const words = WORDS[view()];
    for (const el of document.querySelectorAll(".example")) el.textContent = round(principal);
    $("picture-title").textContent = words.picture;
  }
  const gainFor = (party, principal, real) => (party === "lender" ? real - principal : principal - real);
  // What a party gains when the repayments are worth `value`, with rounding noise removed.
  const net = (value) => (isEven(value / result.principal - 1) ? 0 : gainFor(view(), result.principal, value));
  const netText = (value) => (net(value) === 0 ? money(0) : signed(net(value)));
  // The same as a share of the loan, which is what the page leads with.
  const sharePercent = (share) => (share < 0 ? "\u2212" : "+") + percent(Math.abs(share));
  const netShare = (value) => (net(value) === 0 ? percent(0) : sharePercent(net(value) / result.principal));
  // The lender's return when the repayments are worth `value`.
  const roiText = (value) => {
    const roi = value / result.principal - 1;
    return isEven(roi) ? percent(0) : (roi < 0 ? "\u2212" : "+") + percent(Math.abs(roi));
  };
  const effect = (gain) => (gain < 0 ? "damage" : "benefit");

  function showVerdict() {
    const { principal, paid, real, roi } = result;
    const even = isEven(roi);
    const party = view();
    const gain = gainFor(party, principal, real);
    const gap = money(Math.abs(gain));
    document.body.dataset.side = even ? "even" : effect(gain);
    $("headline").textContent = even
      ? "No benefit, no damage"
      : `${gain < 0 ? "Damage" : "Benefit"}: ${netShare(real)}`;
    $("unit").textContent = even ? `NPV to the ${party} is zero` : `of the loan, as NPV to the ${party}`;
    $("nominal").textContent = `In nominal value: ${netShare(paid)} of the loan`;
    $("explain").textContent = (party === "lender"
      ? `For example, a lender who hands over ${round(principal)} today gets back ${money(paid)} in nominal value, with a present value (PV) of ${money(real)}. `
      : `For example, a borrower who gets ${round(principal)} today repays ${money(paid)} in nominal value, with a present value (PV) of ${money(real)}. `) +
      (even ? "In PV the two cancel out."
        : `In PV, that is equivalent to ${gain < 0 ? "giving away" : "being given"} ${gap} on the day of the loan.`);
    $("roi").textContent = party === "lender" && !even
      ? `This is also the lender's ROI in PV. Borrower's NPV: ${sharePercent(-roi)}`
      : `Lender's ROI in PV: ${roiText(real)}`;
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

    // The slider keeps its place in the loan when the number of payments changes.
    const walk = $("walk");
    const place = walk.max === "" ? 0.5 : walk.value / walk.max;
    walk.max = n;
    walk.value = Math.max(1, Math.round(place * n));
    walk.hidden = n === 1;
    showWalk();
  }

  function showWalk() {
    const { n, rows } = result;
    const p = rows[$("walk").value - 1];
    const bars = [...$("bars").children];
    const at = Math.min(bars.length, Math.ceil(p.k / Math.ceil(n / MOST_BARS))) - 1;
    bars.forEach((bar, i) => bar.classList.toggle("here", n > 1 && i === at));
    $("walk-note").innerHTML = `Payment ${p.k} of ${n} is <strong>${ofLoan(p.pay)}</strong> of the loan in nominal value and <strong>${ofLoan(p.today)}</strong> in PV. ` +
      `By then, ${ofLoan(p.paid)} is ${WORDS[view()].soFar} (${ofLoan(p.real)} in PV) and ${ofLoan(p.balance)} is still owed (${ofLoan(p.balance * toPV(p))} in PV).`;
  }
  // One payment can be a small part of the loan, so these shares get a third decimal.
  const ofLoan = (v) => (v / result.principal).toLocaleString("en", { style: "percent", minimumFractionDigits: 3, maximumFractionDigits: 3 });
  // What one unit of money paid on the date of payment `p` is worth today.
  const toPV = (p) => p.today / p.pay;

  // The loan and its repayments as two banknotes on one scale. A line marks the loan amount,
  // so the gaps on either side of it are the results in PV and in nominal value.
  function showPicture() {
    const { principal, paid, real } = result;
    const words = WORDS[view()];
    const full = Math.max(principal, paid);
    const at = (v) => (v / full) * 100;
    $("loan-text").innerHTML = `${words.amount}: <strong>${money(principal)}</strong> in nominal value and in PV`;
    $("back-text").innerHTML = `${words.total}: <strong>${money(paid)}</strong> in nominal value, <strong>${money(real)}</strong> in PV`;
    $("loan-bar").style.width = $("mark").style.left = `${at(principal)}%`;
    $("back-nominal").style.width = `${at(paid)}%`;
    $("back-pv").style.width = `${at(real)}%`;
    for (const [id, value, name] of [["gap-pv", real, "in PV (NPV)"], ["gap-nominal", paid, "in nominal value"]]) {
      const gain = net(value);
      const [bracket, text] = $(id).children;
      const from = at(Math.min(principal, value));
      const to = at(Math.max(principal, value));
      const middle = (from + to) / 2;
      bracket.className = gain === 0 ? "" : effect(gain);
      bracket.style.left = `${from}%`;
      bracket.style.width = `${to - from}%`;
      // Centred on the gap, sliding inwards near the edges so that it never leaves the picture.
      text.style.left = `${middle}%`;
      text.style.transform = `translateX(-${middle}%)`;
      text.innerHTML = `<strong>${netText(value)}</strong> ${name}<br>Lender's ROI: ${roiText(value)}`;
    }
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

  function showMethod(interest, inflation, period) {
    const { principal, n, pay, rows, paid, real } = result;
    const party = view();
    const difference = (value) => (party === "lender" ? [value, principal] : [principal, value]).map(money).join(" − ");
    const growth = plain(1 + inflation);

    const { perYear } = PERIODS[period];
    $("m-rates-why").textContent = `A period is the time from one payment to the next, here a ${period}. Interest and inflation are both entered per ${period}, so they are used as they are.`;
    setFormula("m-interest", `interest = ${rate(interest)} per ${period}`);
    setFormula("m-inflation", `inflation = ${rate(inflation)} per ${period}`);
    setFormula("m-annual", `annualized interest = (1 + ${rate(interest)})^{${perYear}} − 1 = ${annual(interest * 100, period)}`);
    setFormula("m-payment", interest === 0
      ? `With no interest, payment = ${money(principal)} ÷ ${n} = ${money(pay)}, nominal value`
      : `payment = ${money(principal)} × ${plain(interest)} ÷ (1 − ${plain(1 + interest)}^{−${n}}) = ${money(pay)}, nominal value`);
    const step = (p) => `PV of payment ${p.k} = ${money(pay)} (nominal value) ÷ ${growth}^{${p.k}} = ${money(p.today)}`;
    setFormula("m-first", step(rows[0]));
    $("m-last").hidden = n === 1;
    setFormula("m-last", step(rows[n - 1]));
    setFormula("m-sum", `PV of all repayments = ${money(real)}`);
    setFormula("m-gain", `NPV to the ${party} = ${difference(real)} = ${netText(real)}, or ${netShare(real)} of the loan`);
    setFormula("m-roi", `lender's ROI in PV = ${money(real)} ÷ ${money(principal)} − 1 = ${roiText(real)}`);
    setFormula("m-sum-nominal", `nominal value of all repayments = ${n} × ${money(pay)} = ${money(paid)}`);
    setFormula("m-gain-nominal", `nominal result for the ${party} = ${difference(paid)} = ${netText(paid)}, or ${netShare(paid)} of the loan`);
    setFormula("m-roi-nominal", `lender's ROI in nominal value = ${money(paid)} ÷ ${money(principal)} − 1 = ${roiText(paid)}`);
    setFormula("m-even", `break-even = interest = ${rate(interest)} per ${period}`);

    showChecks(inflation);
  }

  // Each check compares our figure with one obtained another way.
  function showChecks(inflation) {
    const { principal, n, pay, rows, real } = result;
    const same = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(Math.abs(a), Math.abs(b));
    const cents = (a, b) => Math.abs(a - b) < 0.005 + 1e-9;
    const checks = [
      ["Published payment, nominal value: 32,000 over 36 months at 0.5% a month (source 1)", 973.5, LoanCalc.payment(32000, 0.06 / 12, 36), cents],
      ["Published payment, nominal value: 140,000 over 240 months at 0.3% a month (source 1)", 819.16, LoanCalc.payment(140000, 0.036 / 12, 240), cents],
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

  // The result at every inflation rate, as a share of the loan, with a coin to slide along it.
  const H = 300;
  const PAD = { left: 52, right: 16, top: 16, bottom: 28 };
  let tipping = null;

  function showTipping({ f, even, period }) {
    const { n, pay } = result;
    const most = Math.max(f, even, 0.25) * 1.6;
    tipping = { f, even, most, gainAt: (inflation) => net(LoanCalc.presentValue(pay, inflation / 100, n)) / result.principal };
    $("try").max = most;
    $("try").value = f;
    $("even-text").textContent = `Borrower and lender come out even at ${rate(even / 100)} inflation per ${period}${period === "year" ? "" : ` (${annual(even, period)} annualized)`}. Above that rate the borrower benefits, below it the lender does.`;
    drawTipping();
  }

  function drawTipping() {
    if (!tipping) return;
    const { f, even, most, gainAt } = tipping;
    const tried = Math.abs($("try").valueAsNumber - f) < most / 200 ? f : $("try").valueAsNumber;
    const gain = gainAt(tried);
    const nominal = netShare(result.paid);
    const shownRate = tried === f ? rate(f / 100) : rate(Math.round(tried * 100) / 10000);
    $("what-if").innerHTML = `At ${shownRate} inflation${tried === f ? ", as entered" : ""}: ` +
      `<strong class="${gain === 0 ? "" : effect(gain)}">${gain === 0 ? percent(0) : sharePercent(gain)}</strong> of the loan in PV for the ${view()}, and ${nominal} in nominal value.`;
    $("try").setAttribute("aria-valuetext", `${shownRate} inflation`);

    const svg = $("chart");
    const width = svg.clientWidth;
    if (!width) return;
    const rates = [...Array.from({ length: 61 }, (_, i) => (i / 60) * most), even].sort((a, b) => a - b);
    const points = rates.map((p) => [p, gainAt(p)]);
    const gains = points.map((p) => p[1]);
    const low = Math.min(0, ...gains);
    const high = Math.max(0, ...gains);
    const room = (high - low) * 0.08;
    const x = (p) => PAD.left + (p / most) * (width - PAD.left - PAD.right);
    const y = (v) => PAD.top + ((high + room - v) / (high - low + 2 * room)) * (H - PAD.top - PAD.bottom);
    const path = (list) => list.map(([p, v]) => `${x(p)},${y(v)}`).join(" ");

    let out = "";
    const step = niceStep(high - low);
    for (let i = Math.ceil(low / step); i * step <= high; i++)
      out += `<line class="grid" x1="${PAD.left}" x2="${width - PAD.right}" y1="${y(i * step)}" y2="${y(i * step)}"/>` +
        `<text x="${PAD.left - 8}" y="${y(i * step) + 4}" text-anchor="end">${compact(i * step * 100)}%</text>`;
    const across = niceStep(most);
    for (let i = 0; i * across <= most; i++)
      out += `<text x="${x(i * across)}" y="${H - 6}" text-anchor="middle">${plain(i * across)}%</text>`;
    const below = points.filter(([p]) => p <= even);
    const above = points.filter(([p]) => p >= even);
    for (const side of [below, above])
      out += `<polygon class="${effect(side === below ? side[0][1] : side.at(-1)[1])}" points="${path([[side[0][0], 0], ...side, [side.at(-1)[0], 0]])}"/>`;
    const start = net(result.paid) / result.principal;
    // Labels go on the side of the lines that the curve leaves empty.
    const rising = view() === "borrower";
    out += `<line class="zero" x1="${PAD.left}" x2="${width - PAD.right}" y1="${y(0)}" y2="${y(0)}"/>` +
      `<line class="nominal" x1="${PAD.left}" x2="${width - PAD.right}" y1="${y(start)}" y2="${y(start)}"/>` +
      `<text class="label" x="${width - PAD.right}" y="${y(start) + (rising && start < 0 ? -8 : 18)}" text-anchor="end">Nominal: ${nominal}</text>` +
      `<polyline points="${path(points)}"/>` +
      `<circle class="even" cx="${x(even)}" cy="${y(0)}" r="5"/>` +
      `<text class="label" x="${x(even) + 9}" y="${y(0) + (rising ? 18 : -9)}">Even at ${rate(even / 100)}</text>` +
      `<line class="cross" x1="${x(tried)}" x2="${x(tried)}" y1="${y(gain)}" y2="${H - PAD.bottom}"/>` +
      `<circle class="coin" cx="${x(tried)}" cy="${y(gain)}" r="8"/>`;
    const title = $("chart-title");
    title.textContent = `NPV to the ${view()}, as a share of the loan, from 0% to ${percent(most / 100)} inflation: it starts at ${nominal}, is zero at ${rate(even / 100)} and is ${netShare(result.real)} at the rate entered.`;
    svg.setAttribute("viewBox", `0 0 ${width} ${H}`);
    svg.innerHTML = out; // numbers and fixed text only
    svg.prepend(title);
  }

  function fillSchedule() {
    $("rows").innerHTML = result.rows
      .map((p) => {
        return [p.k, ...[p.pay, p.today, p.interestPart, p.interestPart * toPV(p), p.balance, p.balance * toPV(p)].map(ofLoan)];
      })
      .map((cells) => `<tr>${cells.map((c) => `<td>${c}</td>`).join("")}</tr>`)
      .join("");
  }

  // The address keeps the loan, so a reload or a shared link opens the same one.
  function remember() {
    const q = new URLSearchParams(FIELDS.map((id) => [id, $(id).value]));
    q.set("period", chosenPeriod());
    if (principal !== EXAMPLE) q.set("amount", principal);
    q.set("view", view());
    try { history.replaceState(null, "", "?" + q); } catch { /* not allowed in some embeds */ }
  }

  function restore() {
    const q = new URLSearchParams(location.search);
    for (const id of FIELDS) {
      if (q.has(id)) $(id).value = q.get(id);
      // Older links held yearly rates for monthly payments.
      if (q.has(id) && q.get("rates") === "year" && id.endsWith("Rate") && !problem(id))
        $(id).value = Number((LoanCalc.perPeriod($(id).valueAsNumber / 100, 12) * 100).toPrecision(12));
      if (problem(id)) $(id).value = $(id).defaultValue;
    }
    const amount = Number(q.get("amount"));
    if (amount >= 1 && amount <= 1e12) principal = amount;
    const period = q.get("period") ?? "";
    if (Object.hasOwn(PERIODS, period)) document.querySelector(`[name=period][value=${period}]`).checked = true;
    if (q.get("view") === "lender") $("view-lender").checked = true;
  }

  $("form").addEventListener("input", (e) => {
    if (e.target.type === "range") $(e.target.dataset.for).value = e.target.value;
    update();
  });
  for (const id of ["view-borrower", "view-lender"]) $(id).addEventListener("change", update);
  $("form").addEventListener("submit", (e) => e.preventDefault());
  $("schedule").addEventListener("toggle", () => { if ($("schedule").open && result) fillSchedule(); });
  $("walk").addEventListener("input", showWalk);
  $("try").addEventListener("input", drawTipping);
  // Both pictures can also be pointed at directly.
  const point = (el, move) => {
    const track = (e) => {
      if (!result) return;
      const box = el.getBoundingClientRect();
      move(e.clientX - box.left, box.width);
    };
    el.addEventListener("pointermove", track);
    el.addEventListener("pointerdown", track);
  };
  point($("bars"), (left, width) => {
    $("walk").value = Math.ceil((left / width) * result.n);
    showWalk();
  });
  point($("chart"), (left, width) => {
    $("try").value = ((left - PAD.left) / (width - PAD.left - PAD.right)) * tipping.most;
    drawTipping();
  });

  restore();
  update();
  new ResizeObserver(drawTipping).observe($("chart"));
})();
