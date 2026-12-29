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
    const [principal, n, r, f] = FIELDS.map((id) => $(id).valueAsNumber);
    if (!problems.amount) $("amount-note").textContent = "Today's value, as you receive it today";
    if (yearly && !problems.periods) $("periods-note").textContent = `Monthly for ${duration(n)}`;
    for (const s of sliders) {
      const v = $(s.dataset.for).valueAsNumber;
      if (!Number.isNaN(v)) s.value = v;
    }

    const bad = FIELDS.some((id) => problems[id]);
    document.body.classList.toggle("stale", bad);
    if (bad) return;

    const ratesAt = (inflation) => yearly
      ? LoanCalc.monthlyRates(r / 100, inflation / 100)
      : { interest: r / 100, inflation: inflation / 100 };
    result = { principal, n, ...LoanCalc.analyse({ principal, n, ...ratesAt(f) }) };
    hovered = null;

    showVerdict();
    showErosion();
    showScenarios(f, ratesAt);
    showMethod(yearly, r, f, ratesAt(f));
    $("pay-label").textContent = yearly ? "Monthly payment" : "Each payment";
    $("pay").textContent = money(result.pay);
    $("paid").textContent = money(result.paid);
    $("real").textContent = money(result.real);
    $("breakeven-unit").textContent = yearly ? "per year" : "per payment period";
    $("breakeven").textContent = percent(yearly ? LoanCalc.yearlyBreakEven(r / 100) : r / 100);
    drawChart();
    if ($("schedule").open) fillSchedule();
    remember(yearly);
  }

  const isEven = (roi) => Math.abs(roi) < 0.00005;
  // Your side of the deal: plus is a benefit, minus is damage.
  const signed = (v) => (v < 0 ? "\u2212" : "+") + money(Math.abs(v));

  function showVerdict() {
    const { principal, paid, real, roi } = result;
    const even = isEven(roi);
    const youWin = roi < 0;
    const gap = money(Math.abs(principal - real));
    const share = percent(Math.abs(roi));
    document.body.dataset.side = even ? "even" : youWin ? "you" : "lender";
    $("headline").textContent = even
      ? "No benefit, no damage"
      : `${youWin ? "Benefit" : "Damage"}: ${signed(principal - real)}`;
    $("unit").hidden = even;
    $("explain").textContent =
      `You get ${round(principal)} today. You repay ${money(paid)} in value when paid, which is ${money(real)} in today's value. ` +
      (even ? "In today's value the two cancel out."
        : youWin ? `That is like being given ${gap} on the day you borrow.`
          : `That is like paying ${gap} on the day you borrow.`);
    $("roi").textContent = even
      ? "Lender's ROI: 0.00%"
      : `${share} of what you borrow. Lender's ROI: ${youWin ? "\u2212" : "+"}${share}`;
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
      ? `Your only payment is ${money(pay)} when paid, and ${first} in today's value.`
      : `Every payment is ${money(pay)} when paid. In today's value, the first is ${first} and the last is ${last}.` +
        (every > 1 ? ` One bar is shown for every ${every} payments.` : "");
  }

  // The same loan at five inflation rates, with yours in the middle.
  function showScenarios(f, ratesAt) {
    const { principal, n } = result;
    const step = f > 0 ? f / 2 : 1;
    const list = [0, 1, 2, 3, 4].map((i) => {
      const inflation = i * step;
      const { real, roi } = LoanCalc.analyse({ principal, n, ...ratesAt(inflation) });
      return { inflation, gain: isEven(roi) ? 0 : principal - real, yours: inflation === f };
    });
    const largest = Math.max(...list.map((s) => Math.abs(s.gain))) || 1;
    $("scenarios").innerHTML = list.map(({ inflation, gain, yours }) => {
      const label = inflation.toLocaleString("en", { maximumFractionDigits: 2 }) + "%";
      const side = gain < 0 ? "damage" : "benefit";
      return `<li${yours ? ' class="yours"' : ""}><span>${label}${yours ? " (yours)" : ""}</span>` +
        `<span class="track"><i class="${side}" style="width:${(Math.abs(gain) / largest) * 50}%"></i></span>` +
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
    const { principal, n, pay, rows, real, roi } = result;
    const gain = isEven(roi) ? 0 : principal - real;
    const growth = plain(1 + inflation);

    $("m-rates-why").textContent = yearly
      ? "You entered yearly rates and pay monthly. Lenders usually quote a yearly rate that is 12 times the monthly one, so interest is divided by 12 (sources 1 and 4). Yearly inflation is the total rise in prices after 12 months of compounding, so its monthly rate is the 12th root."
      : "You entered rates per payment period, so they are used as they are.";
    setFormula("m-interest", yearly
      ? `interest = ${rate(r / 100)} ÷ 12 = ${rate(interest)} per month`
      : `interest = ${rate(interest)} per period`);
    setFormula("m-inflation", yearly
      ? `inflation = (1 + ${rate(f / 100)})^{1/12} − 1 = ${rate(inflation)} per month`
      : `inflation = ${rate(inflation)} per period`);
    setFormula("m-payment", interest === 0
      ? `With no interest, payment = ${money(principal)} ÷ ${n} = ${money(pay)}, value when paid`
      : `payment = ${money(principal)} × ${plain(interest)} ÷ (1 − ${plain(1 + interest)}^{−${n}}) = ${money(pay)}, value when paid`);
    const step = (p) => `payment ${p.k}: ${money(pay)} ÷ ${growth}^{${p.k}} = ${money(p.today)} in today's value`;
    setFormula("m-first", step(rows[0]));
    $("m-last").hidden = n === 1;
    setFormula("m-last", step(rows[n - 1]));
    setFormula("m-sum", `repayments in today's value = ${money(real)}`);
    setFormula("m-gain", `${gain < 0 ? "damage" : "benefit"} = ${money(principal)} − ${money(real)} = ${gain === 0 ? money(0) : signed(gain)} in today's value`);
    setFormula("m-roi", `lender's ROI = ${money(real)} ÷ ${money(principal)} − 1 = ${roi < 0 && !isEven(roi) ? "\u2212" : isEven(roi) ? "" : "+"}${percent(Math.abs(roi))}`);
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
      ["Published payment, value when paid: 32,000 over 36 months at 6% a year (source 1)", 973.5, LoanCalc.payment(32000, 0.06 / 12, 36), cents],
      ["Published payment, value when paid: 140,000 over 240 months at 3.6% a year (source 1)", 819.16, LoanCalc.payment(140000, 0.036 / 12, 240), cents],
      ["Your loan, value when paid: the parts of each payment that repay debt add up to the amount borrowed", principal, rows.reduce((sum, p) => sum + p.pay - p.interestPart, 0), same],
      ["Your loan, today's value: adding payments one by one matches the present value formula for equal payments", LoanCalc.presentValue(pay, inflation, n), real, same],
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
      `<text class="lent-label" x="${PAD.left + 6}" y="${y(principal) - 8}">Borrowed (today's value)</text>`;
    if (hovered) {
      const p = rows[hovered - 1];
      out += `<line class="cross" x1="${x(p.k)}" x2="${x(p.k)}" y1="${PAD.top}" y2="${H - PAD.bottom}"/>` +
        `<circle cx="${x(p.k)}" cy="${y(p.paid)}" r="5" style="fill:var(--paid)"/>` +
        `<circle cx="${x(p.k)}" cy="${y(p.real)}" r="5" style="fill:var(--ink)"/>`;
    }
    const title = $("chart-title");
    title.textContent =
      `After ${n} payments you have repaid ${money(paid)} in value when paid, or ${money(real)} in today's value, against ${money(principal)} borrowed.`;
    svg.setAttribute("viewBox", `0 0 ${width} ${H}`);
    svg.innerHTML = out; // numbers and fixed text only
    svg.prepend(title);
    $("chart-note").textContent = real < principal
      ? "The line for today's value stops short of the amount you borrowed. That gap is your benefit."
      : "Where the line for today's value ends above the amount you borrowed, the difference is your damage.";
    if (isEven(result.roi)) $("chart-note").textContent = "The line for today's value ends level with the amount you borrowed.";
    showTip(width);
  }

  function showTip(width) {
    const tip = $("tip");
    tip.hidden = !hovered;
    if (!hovered) return;
    const p = result.rows[hovered - 1];
    tip.innerHTML = `Repaid by payment ${p.k}` +
      `<p><i class="k-paid"></i><strong>${money(p.paid)}</strong> value when paid</p>` +
      `<p><i class="k-real"></i><strong>${money(p.real)}</strong> today's value</p>`;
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
      .map((p) => `<tr>${[p.k, ...[p.pay, p.interestPart, p.balance, p.today].map(money)].map((c) => `<td>${c}</td>`).join("")}</tr>`)
      .join("");
  }

  // The address keeps the loan, so a reload or a shared link opens the same one.
  function remember(yearly) {
    const q = new URLSearchParams(FIELDS.map((id) => [id, $(id).value]));
    q.set("rates", yearly ? "year" : "payment");
    try { history.replaceState(null, "", "?" + q); } catch { /* not allowed in some embeds */ }
  }

  function restore() {
    const q = new URLSearchParams(location.search);
    for (const id of FIELDS) {
      if (q.has(id)) $(id).value = q.get(id);
      if (problem(id)) $(id).value = $(id).defaultValue;
    }
    if (q.get("rates") === "payment") $("basis-payment").checked = true;
  }

  $("form").addEventListener("input", (e) => {
    if (e.target.type === "range") $(e.target.dataset.for).value = e.target.value;
    update();
  });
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
