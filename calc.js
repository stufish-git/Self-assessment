/* Self-employed Self Assessment calculation engine (cash basis).
   Rates checked December 2026 against GOV.UK and gov.scot. */
(function (root) {
  const INF = Infinity;
  // Band limits are cumulative TAXABLE income (after Personal Allowance), as HMRC applies them.
  const YEARS = {
    '2024-25': {
      label: '2024 to 2025', start: '6 April 2024', end: '5 April 2025',
      div: [0.0875, 0.3375, 0.3935], cb: [25.60, 16.95], sl: { p1: 24990, p2: 27295, p4: 31395, p5: null, pgl: 21000 },
      pa: 12570, paTaper: 100000,
      ruk: [[37700, 0.20, 'Basic rate'], [125140, 0.40, 'Higher rate'], [INF, 0.45, 'Additional rate']],
      scot: [[2306, 0.19, 'Starter rate'], [13991, 0.20, 'Basic rate'], [31092, 0.21, 'Intermediate rate'],
             [62430, 0.42, 'Higher rate'], [125140, 0.45, 'Advanced rate'], [INF, 0.48, 'Top rate']],
      lpl: 12570, upl: 50270, c4main: 0.06, c4add: 0.02, c2week: 3.45, lelWeek: 123, spt: 6725,
      deadline: '31 January 2026', poa2: '31 July 2026', nextYear: '2025 to 2026'
    },
    '2025-26': {
      label: '2025 to 2026', start: '6 April 2025', end: '5 April 2026',
      div: [0.0875, 0.3375, 0.3935], cb: [26.05, 17.25], sl: { p1: 26065, p2: 28470, p4: 32745, p5: null, pgl: 21000 },
      pa: 12570, paTaper: 100000,
      ruk: [[37700, 0.20, 'Basic rate'], [125140, 0.40, 'Higher rate'], [INF, 0.45, 'Additional rate']],
      scot: [[2827, 0.19, 'Starter rate'], [14921, 0.20, 'Basic rate'], [31092, 0.21, 'Intermediate rate'],
             [62430, 0.42, 'Higher rate'], [125140, 0.45, 'Advanced rate'], [INF, 0.48, 'Top rate']],
      lpl: 12570, upl: 50270, c4main: 0.06, c4add: 0.02, c2week: 3.50, lelWeek: 125, spt: 6845,
      deadline: '31 January 2027', poa2: '31 July 2027', nextYear: '2026 to 2027'
    },
    '2026-27': {
      label: '2026 to 2027', start: '6 April 2026', end: '5 April 2027',
      div: [0.1075, 0.3575, 0.3935], cb: [27.05, 17.90], sl: { p1: 26900, p2: 29385, p4: 33795, p5: 25000, pgl: 21000 },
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
    r.jobCash = pounds(s.employment);
    r.benefits = pounds(s.benefits);
    r.jobPay = r.jobCash + r.benefits;
    r.pensionInc = pounds(s.pensionInc);
    r.employment = r.jobPay + r.pensionInc;
    r.jobTax = pence(n(s.paye));
    r.pensionTax = pence(n(s.pensionTax));
    r.paye = pence(r.jobTax + r.pensionTax);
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

    r.nonSavings = r.taxableProfit + r.employment - r.sidewaysRelief;
    r.savings = pounds(s.savings);
    r.dividends = pounds(s.dividends);
    r.totalIncome = r.nonSavings + r.savings + r.dividends;
    r.ani = Math.max(0, r.totalIncome - r.bandExtension);
    const taper = Math.floor(Math.max(0, r.ani - Y.paTaper) / 2);
    r.pa = Math.max(0, Y.pa - taper);
    r.paReduced = taper > 0;
    // Personal Allowance goes against non-savings income first, then savings, then dividends
    r.taxable = Math.max(0, r.nonSavings - r.pa);
    let paLeft = Math.max(0, r.pa - r.nonSavings);
    r.savTaxable = Math.max(0, r.savings - paLeft); paLeft = Math.max(0, paLeft - r.savings);
    r.divTaxable = Math.max(0, r.dividends - paLeft);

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
    // Savings and dividends always use UK rates and bands, sitting on top of non-savings income
    const ukLimits = [37700 + r.bandExtension, 125140 + r.bandExtension, INF];
    const allTaxable = r.taxable + r.savTaxable + r.divTaxable;
    r.rateBand = allTaxable > ukLimits[1] ? 'additional' : allTaxable > ukLimits[0] ? 'higher' : 'basic';
    let pos = r.taxable;
    const fill = (amount, rates, names, out) => {
      let left = amount, t = 0;
      for (let i = 0; i < 3 && left > 0; i++) {
        const room = ukLimits[i] - pos; if (room <= 0) continue;
        const a = Math.min(left, room), x = pence(a * rates[i]);
        out.push({ name: names[i], rate: rates[i], amount: a, tax: x }); t += x; left -= a; pos += a;
      }
      return t;
    };
    r.savLines = []; r.divLines = [];
    let sTax = 0, dTax = 0;
    if (r.savTaxable) {
      const sr = Math.min(r.savTaxable, Math.max(0, 5000 - r.taxable));
      if (sr) { r.savLines.push({ name: 'Starting rate for savings', rate: 0, amount: sr, tax: 0 }); pos += sr; }
      r.psa = r.rateBand === 'basic' ? 1000 : r.rateBand === 'higher' ? 500 : 0;
      const ps = Math.min(r.savTaxable - sr, r.psa);
      if (ps) { r.savLines.push({ name: 'Personal Savings Allowance', rate: 0, amount: ps, tax: 0 }); pos += ps; }
      sTax = fill(r.savTaxable - sr - ps, [0.20, 0.40, 0.45], ['Savings basic rate', 'Savings higher rate', 'Savings additional rate'], r.savLines);
    }
    if (r.divTaxable) {
      const da = Math.min(r.divTaxable, 500);
      r.divLines.push({ name: 'Dividend Allowance', rate: 0, amount: da, tax: 0 }); pos += da;
      dTax = fill(r.divTaxable - da, Y.div, ['Dividend ordinary rate', 'Dividend upper rate', 'Dividend additional rate'], r.divLines);
    }
    r.savTax = pence(sTax); r.divTax = pence(dTax);
    r.incomeTax = pence(tax + sTax + dTax);

    // High Income Child Benefit Charge: 1% of Child Benefit for every £200 of adjusted net income over £60,000
    r.cbAmount = 0; r.hicbc = 0;
    const kids = Math.max(0, Math.floor(Number(s.cbChildren) || 0));
    if (s.hasCB) {
      r.cbAmount = n(s.cbAmount) ? pence(n(s.cbAmount)) : (kids ? pence(52 * (Y.cb[0] + (kids - 1) * Y.cb[1])) : 0);
      r.hicbcPct = Math.min(100, Math.floor(Math.max(0, r.ani - 60000) / 200));
      r.hicbcApplies = s.cbHigher && r.ani > 60000;
      r.hicbc = r.hicbcApplies ? Math.floor(r.cbAmount * r.hicbcPct / 100) : 0;
    }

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
    r.class1Qualifies = r.jobCash >= r.lel;
    r.c2Optional = r.belowSPT && !r.class1Qualifies;
    r.class2 = (r.c2Optional && s.voluntaryC2) ? pence(52 * Y.c2week) : 0;
    r.class2Credited = !r.spa && r.class4Profit >= Y.spt;

    // Student and postgraduate loans: 9% (6% postgraduate) of income over the plan threshold, whole pounds
    const unearned = r.savings + r.dividends + r.pensionInc;
    r.slIncome = r.taxableProfit + r.jobPay + (unearned > 2000 ? unearned : 0);
    r.slPlan = s.slPlan && s.slPlan !== 'none' ? s.slPlan : null;
    r.slThreshold = r.slPlan ? Y.sl['p' + r.slPlan] : null;
    r.sl = r.slThreshold ? Math.floor(Math.max(0, r.slIncome - r.slThreshold) * 0.09) : 0;
    r.pgl = s.pgl ? Math.floor(Math.max(0, r.slIncome - Y.sl.pgl) * 0.06) : 0;
    r.slPAYE = pence(n(s.slPAYE));
    r.loansDue = Math.max(0, pence(r.sl + r.pgl - r.slPAYE));

    r.taxAndNI = pence(r.incomeTax + r.hicbc + r.class4 + r.class2);
    r.owedForYear = pence(r.taxAndNI + r.loansDue - r.deducted);

    // Payments on account (income tax incl. HICBC + Class 4, less tax deducted at source; not loans or Class 2)
    const itc4 = pence(r.incomeTax + r.hicbc + r.class4);
    r.relevant = Math.max(0, pence(itc4 - r.deducted));
    r.poaNeeded = r.relevant > 1000 && r.deducted < 0.8 * itc4;
    r.poa = r.poaNeeded ? down(r.relevant / 2) : 0;
    r.poaMade = pence(n(s.poaMade));
    r.balancing = pence(r.owedForYear - r.poaMade);
    r.januaryTotal = pence(Math.max(0, r.balancing) + r.poa);
    r.repayment = r.balancing < 0 ? -r.balancing : 0;
    // PAYE position: tax due on job and pension income on their own, against what PAYE took off
    if (r.employment && !s._inner) {
      const alone = calculate({year: s.year, region: s.region, spa: s.spa, employment: s.employment, benefits: s.benefits, pensionInc: s.pensionInc, pensionNet: s.pensionNet, giftAid: s.giftAid, _inner: 1});
      r.payeDueAlone = pence(alone.incomeTax);
      r.payeDiff = pence(r.paye - r.payeDueAlone);   // > 0 overpaid through PAYE, < 0 underpaid
      r.restDue = pence(r.taxAndNI + r.loansDue - r.payeDueAlone);
    } else { r.payeDueAlone = 0; r.payeDiff = 0; r.restDue = pence(r.taxAndNI + r.loansDue); }
    r.takeHome = pence(Math.max(0, r.profit) + r.employment + r.savings + r.dividends - r.incomeTax - r.hicbc - r.class4 - r.class2 - r.sl - r.pgl);
    r.effectiveRate = r.totalIncome ? (r.incomeTax + r.hicbc + r.class4 + r.class2) / r.totalIncome : 0;

    // Figures for the short self-employment pages (SA103S, 2025 to 2026 layout)
    const e = r.expenses;
    r.boxes = r.useAllowance ? { 9: r.turnover, 10: r.otherBiz, '10.1': r.allowanceValue } : r.totalOnly ? {
      9: r.turnover, 10: r.otherBiz, 20: r.actualTotal - r.carCA
    } : {
      9: r.turnover, 10: r.otherBiz, 11: e.goods, 12: e.travel + Math.round(r.mileage), 13: e.wages,
      14: e.premisesExp + r.home + r.premAllowed, 15: e.repairs, 16: e.legal, 17: e.interest, 18: e.office,
      19: e.advertising + e.equipment + e.other + e.subcon, 20: r.actualTotal - r.carCA
    };
    if (!r.useAllowance && r.carCA) r.boxes[25] = r.carCA;
    if (r.profit >= 0) { r.boxes[21] = r.income - (r.boxes[20] || 0) - (r.boxes['10.1'] || 0); r.boxes[28] = r.profit; }
    else { r.boxes[22] = r.loss; r.boxes[32] = r.loss; }
    if (r.lossBFUsed) r.boxes[29] = r.lossBFUsed;
    if (r.profit >= 0) r.boxes[31] = r.taxableProfit;
    if (r.sidewaysRelief) r.boxes[33] = r.sidewaysRelief;
    if (r.lossCF) r.boxes[35] = r.lossCF;
    if (r.cis) r.boxes[38] = r.cis;
    r.box36 = r.class2 > 0; r.box37 = r.spa;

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
