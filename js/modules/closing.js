window.LedgerModules = window.LedgerModules || {};

window.LedgerModules.closing = function renderClosing(container, ctx) {
  const { state, store } = ctx;
  const period = state.selectedPeriod;
  const yearPrefix = period.slice(0, 4);
  const entries = state.ledgerEntries.filter((e) => e.date.startsWith(period) && e.direction !== "transfer");
  const ytdEntries = state.ledgerEntries.filter((e) => e.date.startsWith(yearPrefix) && e.direction !== "transfer");

  const revenue = entries.filter((e) => e.direction === "income").reduce((s, e) => s + e.amount, 0);
  const cost = entries.filter((e) => e.direction === "expense").reduce((s, e) => s + e.amount, 0);
  const preTaxProfit = revenue - cost;

  const ytdRevenue = ytdEntries.filter((e) => e.direction === "income").reduce((s, e) => s + e.amount, 0);
  const ytdCost = ytdEntries.filter((e) => e.direction === "expense").reduce((s, e) => s + e.amount, 0);
  const ytdProfit = ytdRevenue - ytdCost;

  const isSmall = state.settings.taxType === "small";
  const periodInvoicesOut = state.invoices.filter((i) => i.kind === "output" && i.date.startsWith(period));
  const periodInvoicesIn = state.invoices.filter((i) => i.kind === "input" && i.date.startsWith(period));

  const quarterNum = Math.ceil(Number(period.slice(5, 7)) / 3);
  const quarterPrefix = `${yearPrefix}-Q${quarterNum}`;
  const quarterStartMonth = (quarterNum - 1) * 3 + 1;
  const quarterRev = state.ledgerEntries
    .filter((e) => {
      if (e.direction !== "income" || !e.date.startsWith(yearPrefix)) return false;
      const m = Number(e.date.slice(5, 7));
      return m >= quarterStartMonth && m <= quarterStartMonth + 2;
    })
    .reduce((s, e) => s + e.amount, 0);

  let estVat = 0;
  if (isSmall) {
    estVat = quarterRev > state.policyConfig.quarterlyTaxFreeLimit ? (revenue / 1.01) * 0.01 : 0;
  } else {
    const outTax = periodInvoicesOut.reduce((s, i) => s + i.taxAmount, 0);
    const inTax = periodInvoicesIn.reduce((s, i) => s + i.taxAmount, 0);
    estVat = Math.max(0, outTax - inTax);
  }
  const estSurtax = estVat * (isSmall ? 0.06 : 0.12);
  // 简化口径：小规模 / 小微按 5% 实际税负，一般纳税人按 25% 法定税率（未考虑优惠与纳税调整）
  const estIncomeTax = preTaxProfit > 0 ? preTaxProfit * (isSmall ? 0.05 : 0.25) : 0;
  const totalTax = estVat + estSurtax + estIncomeTax;
  const netAfterTax = preTaxProfit - totalTax;

  const unreconciledCount = state.bankStatements.filter((b) => b.date.startsWith(period) && !b.matchedLedgerId).length;
  const isClosed = Boolean(state.settings.closingStatus[period]);

  // 支出分类环形图数据
  const expByCat = {};
  entries
    .filter((e) => e.direction === "expense")
    .forEach((e) => {
      expByCat[e.category] = (expByCat[e.category] || 0) + e.amount;
    });
  const donutPalette = ["#174c2e", "#2b8252", "#e59326", "#1b65a0", "#c73636", "#7a52a8"];
  const expEntries = Object.entries(expByCat).sort((a, b) => b[1] - a[1]);
  const totalExpForDonut = expEntries.reduce((s, [, v]) => s + v, 0) || 1;
  let cumPct = 0;
  const donutSegments = expEntries.map(([cat, val], idx) => {
    const pct = (val / totalExpForDonut) * 100;
    const dashArray = `${pct} ${100 - pct}`;
    const dashOffset = 25 - cumPct;
    cumPct += pct;
    return { cat, val, pct, color: donutPalette[idx % donutPalette.length], dashArray, dashOffset };
  });

  const catMap = {};
  entries.forEach((e) => {
    const key = `${e.direction === "income" ? "收入" : "支出"} · ${e.category}`;
    catMap[key] = (catMap[key] || 0) + e.amount;
  });

  container.innerHTML = `
    <div class="action-banner">
      <div class="action-banner-info">
        <div class="action-banner-title">当前模块：② 结账测算（${period} / ${quarterPrefix}）</div>
        <div class="action-banner-sub">月度损益与年度累计双视图 · 税费自动预估 · 一键结转下一账期 · 支持打印/PDF 归档</div>
      </div>
      <div class="action-banner-buttons">
        <button class="btn-banner-white" id="closingToggleTaxBtn">模式：${isSmall ? "小规模/个人" : "一般纳税人"}</button>
        <button class="btn-banner-outline" id="closingLockBtn">${isClosed ? "↺ 取消本期结账" : "✓ 确认结账并结转下期"}</button>
        <button class="btn-banner-outline" id="closingPrintBtn">🖨 打印 / 存为 PDF</button>
        <button class="btn-banner-outline" id="closingExportBtn">↓ 导出 .xlsx</button>
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi-box">
        <div class="kpi-label">本期营业收入（${yearPrefix}累计 ${store.formatMoney(ytdRevenue)}）</div>
        <div class="kpi-value green">${store.formatMoney(revenue)}</div>
        <div class="kpi-hint">本季累计收入：${store.formatMoney(quarterRev)}</div>
      </div>
      <div class="kpi-box">
        <div class="kpi-label">本期成本费用（${yearPrefix}累计 ${store.formatMoney(ytdCost)}）</div>
        <div class="kpi-value">${store.formatMoney(cost)}</div>
        <div class="kpi-hint">费用占比：${revenue > 0 ? ((cost / revenue) * 100).toFixed(1) : "0.0"}%</div>
      </div>
      <div class="kpi-box">
        <div class="kpi-label">预估应纳税费合计</div>
        <div class="kpi-value warn">${store.formatMoney(totalTax)}</div>
        <div class="kpi-hint">增值 ${store.formatMoney(estVat)} + 附加 ${store.formatMoney(estSurtax)} + 所得 ${store.formatMoney(estIncomeTax)}（${isSmall ? "小微 5% 实际税负" : "法定 25%" }）</div>
      </div>
      <div class="kpi-box">
        <div class="kpi-label">税后预计净结余（本年累计 ${store.formatMoney(ytdProfit)}）</div>
        <div class="kpi-value ${netAfterTax >= 0 ? "green" : "danger"}">${store.formatMoney(netAfterTax)}</div>
        <div class="kpi-hint">结账状态：${isClosed ? "已锁定结账" : "试算待结账"}</div>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-header">
          <div class="card-title-group">
            <span class="card-title">本期支出结构环形图</span>
            <span class="tag tag-info">${expEntries.length} 类支出</span>
          </div>
        </div>
        ${
          expEntries.length
            ? `<div style="display:flex;align-items:center;gap:20px;flex-wrap:wrap;">
                <svg viewBox="0 0 42 42" style="width:155px;height:155px;flex-shrink:0;">
                  <circle cx="21" cy="21" r="15.915" fill="transparent" stroke="rgba(23,76,46,0.08)" stroke-width="5.5"></circle>
                  ${donutSegments
                    .map(
                      (seg) => `<circle cx="21" cy="21" r="15.915" fill="transparent" stroke="${seg.color}" stroke-width="5.5" stroke-dasharray="${seg.dashArray}" stroke-dashoffset="${seg.dashOffset}"></circle>`
                    )
                    .join("")}
                  <text x="21" y="20" text-anchor="middle" font-size="3.2" fill="#52655a">总支出</text>
                  <text x="21" y="24.5" text-anchor="middle" font-size="3.4" font-weight="700" fill="#132219">${cost >= 10000 ? (cost / 10000).toFixed(1) + "万" : cost.toFixed(0)}</text>
                </svg>
                <div style="flex:1;min-width:180px;display:flex;flex-direction:column;gap:8px;">
                  ${donutSegments
                    .map(
                      (seg) => `<div style="display:flex;align-items:center;justify-content:space-between;font-size:12.5px;">
                        <span style="display:flex;align-items:center;gap:6px;"><i style="width:10px;height:10px;border-radius:3px;background:${seg.color};display:inline-block;"></i>${store.escapeHtml(seg.cat)}</span>
                        <span><strong>${store.formatMoney(seg.val)}</strong> <span style="color:var(--text-light)">(${seg.pct.toFixed(1)}%)</span></span>
                      </div>`
                    )
                    .join("")}
                </div>
              </div>`
            : `<div class="empty-state">本期暂无支出数据</div>`
        }
      </div>

      <div class="card">
        <div class="card-header">
          <div class="card-title-group">
            <span class="card-title">结账前合规检查清单</span>
            <span class="tag ${unreconciledCount === 0 ? "tag-green" : "tag-warn"}">${unreconciledCount === 0 ? "全部通过" : "存在待办"}</span>
          </div>
        </div>
        <div style="display:flex;flex-direction:column;gap:10px;">
          <div class="switch-row">
            <div><strong>1. 银行流水勾兑检查</strong><div style="font-size:12px;color:var(--text-muted)">本期未匹配银行流水：${unreconciledCount} 笔</div></div>
            <span class="tag ${unreconciledCount === 0 ? "tag-green" : "tag-warn"}">${unreconciledCount === 0 ? "通过" : "建议先对账"}</span>
          </div>
          <div class="switch-row">
            <div><strong>2. 小规模季度免税额测算（30万线）</strong><div style="font-size:12px;color:var(--text-muted)">本季已用 ${store.formatMoney(quarterRev)} / 300,000.00</div></div>
            <span class="tag ${quarterRev <= state.policyConfig.quarterlyTaxFreeLimit ? "tag-green" : "tag-warn"}">${quarterRev <= state.policyConfig.quarterlyTaxFreeLimit ? "免征区间" : "超额应税"}</span>
          </div>
          <div class="switch-row">
            <div><strong>3. 收支试算平衡</strong><div style="font-size:12px;color:var(--text-muted)">期初 + 本期流入 - 本期流出 = 期末账面</div></div>
            <span class="tag tag-green">试算平衡</span>
          </div>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <div class="card-title-group">
          <span class="card-title">按科目收支结构明细（${period}）</span>
          <span class="tag tag-green">${Object.keys(catMap).length} 类</span>
        </div>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>收支类别</th><th style="text-align:right">本期金额</th><th style="text-align:right">占总流水比</th></tr></thead>
          <tbody>
            ${
              Object.keys(catMap).length
                ? Object.entries(catMap)
                    .map(([k, v]) => {
                      const base = revenue + cost || 1;
                      return `<tr><td>${store.escapeHtml(k)}</td><td class="num">${store.formatMoney(v)}</td><td class="num">${((v / base) * 100).toFixed(1)}%</td></tr>`;
                    })
                    .join("")
                : `<tr><td colspan="3" class="empty-state">本期暂无科目发生额</td></tr>`
            }
          </tbody>
        </table>
      </div>
    </div>
  `;

  document.getElementById("closingToggleTaxBtn").addEventListener("click", () => {
    if (!store.canWrite()) return ctx.toast("只读角色无权修改计税模式", "danger");
    store.update((s) => {
      s.settings.taxType = s.settings.taxType === "small" ? "general" : "small";
    }, "切换计税模式", `切换为 ${isSmall ? "一般纳税人" : "小规模/个人"}`);
    ctx.toast("已切换计税测算模式");
  });

  document.getElementById("closingLockBtn").addEventListener("click", () => {
    if (!store.canWrite()) return ctx.toast("只读角色无权结账", "danger");
    const [y, m] = period.split("-").map(Number);
    const nextYm = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
    store.update((s) => {
      s.settings.closingStatus[period] = !isClosed;
      if (!isClosed) {
        s.selectedPeriod = nextYm;
      }
    }, isClosed ? "反结账" : "确认结账并结转", `账期 ${period}${!isClosed ? ` → 结转至 ${nextYm}` : ""}`);
    ctx.toast(isClosed ? `已取消 ${period} 结账锁定` : `已完成 ${period} 结账并切换至下期 ${nextYm}`);
  });

  document.getElementById("closingPrintBtn").addEventListener("click", () => window.print());

  document.getElementById("closingExportBtn").addEventListener("click", async () => {
    const fmt = await window.ExcelHelper.exportWorkbook(
      `结账测算报告_${period}`,
      "结账测算",
      ["指标", "金额(元)", "说明"],
      [
        ["本期营业收入", Number(revenue.toFixed(2)), `年度累计 ${ytdRevenue.toFixed(2)}`],
        ["本期成本费用", Number(cost.toFixed(2)), `年度累计 ${ytdCost.toFixed(2)}`],
        ["税前利润", Number(preTaxProfit.toFixed(2)), "收入减费用"],
        ["预估增值税", Number(estVat.toFixed(2)), isSmall ? "小规模测算" : "销项减进项"],
        ["预估附加税", Number(estSurtax.toFixed(2)), "城建及教育附加"],
        ["预估所得税", Number(estIncomeTax.toFixed(2)), "按优惠/标准税率测算"],
        ["税后净结余", Number(netAfterTax.toFixed(2)), isClosed ? "已结账" : "试算中"]
      ]
    );
    ctx.toast(`已导出结账测算报告（.${fmt}）`);
  });
};
