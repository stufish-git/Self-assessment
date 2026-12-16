/* Self-employed Self Assessment calculation engine (cash basis).
   Rates checked December 2026 against GOV.UK and gov.scot. */
(function (root) {
  const INF = Infinity;
  // Band limits are cumulative TAXABLE income (after Personal Allowance), as HMRC applies them.
  const YEARS = {
    '2024-25': {
      label: '2024 to 2025', start: '6 April 2024', end: '5 April 2025',
      pa: 12570, paTaper: 100000,
      ruk: [[37700, 0.20, 'Basic rate'], [125140, 0.40, 'Higher rate'], [INF, 0.45, 'Additional rate']],
      scot: [[2306, 0.19, 'Starter rate'], [13991, 0.20, 'Basic rate'], [31092, 0.21, 'Intermediate rate'],
             [62430, 0.42, 'Higher rate'], [125140, 0.45, 'Advanced rate'], [INF, 0.48, 'Top rate']],
      lpl: 12570, upl: 50270, c4main: 0.06, c4add: 0.02, c2week: 3.45, lelWeek: 123, spt: 6725,
      deadline: '31 January 2026', poa2: '31 July 2026', nextYear: '2025 to 2026'
    },
    '2025-26': {
      label: '2025 to 2026', start: '6 April 2025', end: '5 April 2026',
      pa: 12570, paTaper: 100000,
      ruk: [[37700, 0.20, 'Basic rate'], [125140, 0.40, 'Higher rate'], [INF, 0.45, 'Additional rate']],
      scot: [[2827, 0.19, 'Starter rate'], [14921, 0.20, 'Basic rate'], [31092, 0.21, 'Intermediate rate'],
             [62430, 0.42, 'Higher rate'], [125140, 0.45, 'Advanced rate'], [INF, 0.48, 'Top rate']],
      lpl: 12570, upl: 50270, c4main: 0.06, c4add: 0.02, c2week: 3.50, lelWeek: 125, spt: 6845,
      deadline: '31 January 2027', poa2: '31 July 2027', nextYear: '2026 to 2027'
    },
    '2026-27': {
      label: '2026 to 2027', start: '6 April 2026', end: '5 April 2027',
      pa: 12570, paTaper: 100000,
      ruk: [[37700, 0.20, 'Basic rate'], [125140, 0.40, 'Higher rate'], [INF, 0.45, 'Additional rate']],
      scot: [[3967, 0.19, 'Starter rate'], [16956, 0.20, 'Basic rate'], [31092, 0.21, 'Intermediate rate'],
             [62430, 0.42, 'Higher rate'], [125140, 0.45, 'Advanced rate'], [INF, 0.48, 'Top rate']],
      lpl: 12570, upl: 50270, c4main: 0.06, c4add: 0.02, c2week: 3.65, lelWeek: 129, spt: 7105,
      deadline: '31 January 2028', poa2: '31 July 2028', nextYear: '2027 to 2028'
    }
  };

  const SIMPLE = {
    carFirst: 0.45, carAfter: 0.25, carLimit: 10000, bike: 0.24,
    home: [10, 18, 26],                 // per month: 25-50h, 51-100h, 101h+
    premises: { 1: 350, 2: 500, 3: 650 } // per month by people living there
  };

  const EXPENSE_KEYS = ['goods', 'subcon', 'wages', 'travel', 'premisesExp', 'repairs', 'office',
    'advertising', 'interest', 'legal', 'equipment', 'other'];

  const n = v => { const x = Number(v); return isFinite(x) && x > 0 ? x : 0; };
  const pounds = v => Math.floor(n(v));          // HMRC rounds income and deductions to whole pounds
  const pence = v => Math.round(v * 100 + 1e-9) / 100;
  const down = v => Math.floor(v * 100 + 1e-9) / 100;

  function calculate(s) {
    const Y = YEARS[s.year] || YEARS['2025-26'];
    const r = { year: Y, lines: [], warnings: [] };

    // Income
    r.turnover = pounds(s.turnover);
    r.otherBiz = pounds(s.otherBiz);
    r.income = r.turnover + r.otherBiz;

    // Simplified expenses
    const carMiles = pounds(s.carMiles), bikeMiles = pounds(s.bikeMiles);
    r.mileage = pence(Math.min(carMiles, SIMPLE.carLimit) * SIMPLE.carFirst +
      Math.max(0, carMiles - SIMPLE.carLimit) * SIMPLE.carAfter + bikeMiles * SIMPLE.bike);
    const hm = [pounds(s.home1), pounds(s.home2), pounds(s.home3)];
    if (hm[0] + hm[1] + hm[2] > 12) r.warnings.push('Working from home months add up to more than 12.');
    r.home = hm[0] * SIMPLE.home[0] + hm[1] * SIMPLE.home[1] + hm[2] * SIMPLE.home[2];
    const people = Math.min(3, Math.max(1, Math.floor(Number(s.premPeople) || 1)));
    const premMonths = Math.min(12, pounds(s.premMonths));
    r.premCosts = pounds(s.premCosts);
    r.premPrivate = premMonths * SIMPLE.premises[people];
    r.premAllowed = Math.max(0, r.premCosts - r.premPrivate);
    if (premMonths && !r.premCosts) r.warnings.push('Add your premises running costs, or the living-at-premises adjustment has nothing to reduce.');

    // Actual expenses
    r.expenses = {};
    let actual = 0;
    r.totalOnly = s.expMethod === 'total';
    if (r.totalOnly) {
      actual = pounds(s.expTotalOnly);
      if (r.income >= 90000) r.warnings.push('With turnover of £90,000 or more, HMRC needs your expenses itemised by category rather than one total.');
    } else EXPENSE_KEYS.forEach(k => { r.expenses[k] = pounds(s[k]); actual += r.expenses[k]; });
    r.carCA = r.totalOnly ? 0 : pounds(s.carCA);
    if (r.carCA && carMiles) r.warnings.push('You cannot claim capital allowances and mileage on the same vehicle.');
    r.actualTotal = Math.floor(actual + r.carCA + r.mileage + r.home + r.premAllowed);

    // Trading allowance alternative
    r.allowanceValue = Math.min(1000, r.income);
    r.useAllowance = s.expMethod === 'allowance';
    r.totalExpenses = r.useAllowance ? r.allowanceValue : r.actualTotal;

    r.profit = r.income - r.totalExpenses;
    r.loss = r.profit < 0 ? -r.profit : 0;
    const gross = Math.max(0, r.profit);

    // Losses brought forward from earlier years of the same trade (no cap applies)
    r.lossBF = pounds(s.lossBF);
    r.lossBFUsed = Math.min(r.lossBF, gross);
    r.taxableProfit = gross - r.lossBFUsed;
    // Class 4 keeps its own loss record: losses used against other income still carry forward for Class 4
    r.c4LossBF = (s.c4LossBF === '' || s.c4LossBF == null) ? r.lossBF : pounds(s.c4LossBF);
    r.c4LossUsed = Math.min(r.c4LossBF, gross);
    r.class4Profit = gross - r.c4LossUsed;

    // Other income and reliefs
    r.jobPay = pounds(s.employment);
    r.pensionInc = pounds(s.pensionInc);
    r.employment = r.jobPay + r.pensionInc;
    r.paye = pence(n(s.paye));
    r.cis = pence(n(s.cis));
    r.deducted = pence(r.paye + r.cis);
    r.pensionGross = pounds(n(s.pensionNet) / 0.8);
    r.giftAidGross = pounds(n(s.giftAid) / 0.8);
    r.bandExtension = r.pensionGross + r.giftAidGross;

    // This year's loss: set against other income this year (sideways relief) or carry forward
    r.lossUse = s.lossUse === 'sideways' ? 'sideways' : 'carry';
    const ati = Math.max(0, r.taxableProfit + r.employment - r.pensionGross);
    r.reliefCap = Math.max(50000, Math.floor(ati * 0.25));
    r.sidewaysPossible = r.loss > 0 && r.employment > 0;
    // All-or-nothing: the claim uses as much of the loss as there is other income (up to the cap)
    r.sidewaysRelief = r.sidewaysPossible && r.lossUse === 'sideways' ? Math.min(r.loss, r.employment, r.reliefCap) : 0;
    r.lossCF = r.loss - r.sidewaysRelief + (r.lossBF - r.lossBFUsed);
    r.c4LossCF = r.loss + (r.c4LossBF - r.c4LossUsed);

    r.totalIncome = r.taxableProfit + r.employment - r.sidewaysRelief;
    r.ani = Math.max(0, r.totalIncome - r.bandExtension);
    const taper = Math.floor(Math.max(0, r.ani - Y.paTaper) / 2);
    r.pa = Math.max(0, Y.pa - taper);
    r.paReduced = taper > 0;
    r.taxable = Math.max(0, r.totalIncome - r.pa);

    // Income tax through the bands
    const bands = s.region === 'scot' ? Y.scot : Y.ruk;
    let prev = 0, left = r.taxable, tax = 0;
    r.bands = [];
    bands.forEach((b, i) => {
      // Gross pension and Gift Aid extend the basic (and higher) band limits; Scotland: every limit above starter.
      const ext = (s.region === 'scot' && i === 0) ? 0 : r.bandExtension;
      const limit = b[0] === INF ? INF : b[0] + ext;
      const size = limit - prev;
      const amt = Math.max(0, Math.min(left, size));
      const t = pence(amt * b[1]);
      r.bands.push({ name: b[2], rate: b[1], from: prev, to: limit, amount: amt, tax: t });
      tax += t; left -= amt; prev = limit;
    });
    r.incomeTax = pence(tax);

    // National Insurance
    r.spa = !!s.spa;
    if (r.spa) {
      r.c4main = 0; r.c4add = 0; r.c4mainAmt = 0; r.c4addAmt = 0;
    } else {
      r.c4mainAmt = Math.max(0, Math.min(r.class4Profit, Y.upl) - Y.lpl);
      r.c4addAmt = Math.max(0, r.class4Profit - Y.upl);
      r.c4main = pence(r.c4mainAmt * Y.c4main);
      r.c4add = pence(r.c4addAmt * Y.c4add);
    }
    r.class4 = pence(r.c4main + r.c4add);
    r.belowSPT = !r.spa && r.class4Profit < Y.spt;
    // Job pay at or above the Class 1 Lower Earnings Limit already makes the year count for State Pension
    r.lel = 52 * Y.lelWeek;
    r.class1Qualifies = r.jobPay >= r.lel;
    r.c2Optional = r.belowSPT && !r.class1Qualifies;
    r.class2 = (r.c2Optional && s.voluntaryC2) ? pence(52 * Y.c2week) : 0;
    r.class2Credited = !r.spa && r.class4Profit >= Y.spt;

    r.taxAndNI = pence(r.incomeTax + r.class4 + r.class2);
    r.owedForYear = pence(r.taxAndNI - r.deducted);

    // Payments on account (income tax + Class 4, less tax deducted at source)
    const itc4 = pence(r.incomeTax + r.class4);
    r.relevant = Math.max(0, pence(itc4 - r.deducted));
    r.poaNeeded = r.relevant > 1000 && r.deducted < 0.8 * itc4;
    r.poa = r.poaNeeded ? down(r.relevant / 2) : 0;
    r.poaMade = pence(n(s.poaMade));
    r.balancing = pence(r.owedForYear - r.poaMade);
    r.januaryTotal = pence(Math.max(0, r.balancing) + r.poa);
    r.repayment = r.balancing < 0 ? -r.balancing : 0;
    r.takeHome = pence(Math.max(0, r.profit) + r.employment - r.incomeTax - r.class4 - r.class2);
    r.effectiveRate = r.totalIncome ? (r.incomeTax + r.class4 + r.class2) / r.totalIncome : 0;

    // Comparison for the trading allowance tip
    r.allowanceBetter = r.allowanceValue > r.actualTotal;
    // Making Tax Digital for Income Tax: qualifying income (turnover before expenses) for this year decides the start
    const MTD = { '2024-25': [50000, 2026], '2025-26': [30000, 2027], '2026-27': [20000, 2028] }[s.year] || null;
    r.mtd = MTD && r.income > MTD[0] ? { threshold: MTD[0], start: MTD[1] } : null;
    r.mtdLater = !r.mtd && s.year !== '2026-27' && r.income > 20000;
    return r;
  }

  const api = { YEARS, SIMPLE, EXPENSE_KEYS, calculate };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SACalc = api;
})(this);
