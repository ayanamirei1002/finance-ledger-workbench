window.LedgerModules = window.LedgerModules || {};

window.LedgerModules._calcPolicyAlerts = function calcPolicyAlerts(state) {
  const alerts = [];
  const cfg = state.policyConfig;
  const rules = cfg.rulesEnabled || {};
  const period = state.selectedPeriod;
  const todayStr = state.agingAsOfDate || (window.LedgerStore ? window.LedgerStore.getTodayStr() : "2026-12-08");
  const today = new Date(todayStr + "T00:00:00");

  // 1. 小规模季度30万免税额度监控
  if (rules.taxFree !== false) {
    const monthNum = Number(period.slice(5, 7));
    const qStart = (Math.ceil(monthNum / 3) - 1) * 3 + 1;
    const qRevenue = state.ledgerEntries
      .filter((e) => e.direction === "income" && e.date.startsWith(period.slice(0, 4)))
      .filter((e) => {
        const m = Number(e.date.slice(5, 7));
        return m >= qStart && m <= qStart + 2;
      })
      .reduce((s, e) => s + e.amount, 0);

    if (qRevenue >= cfg.quarterlyTaxFreeLimit * 0.8) {
      alerts.push({
        level: qRevenue > cfg.quarterlyTaxFreeLimit ? "danger" : "warn",
        rule: "小规模季度免税额阈值监控",
        detail: `本季度累计收入 ¥${qRevenue.toLocaleString()}，${
          qRevenue > cfg.quarterlyTaxFreeLimit ? "已超过" : "已逼近"
        } ${cfg.quarterlyTaxFreeLimit.toLocaleString()} 元临界线（已使用 ${((qRevenue / cfg.quarterlyTaxFreeLimit) * 100).toFixed(1)}%）`
      });
    }
  }

  // 2. 单笔大额支出预警
  if (rules.singleExpense !== false) {
    state.ledgerEntries
      .filter((e) => e.direction === "expense" && e.amount >= cfg.singleExpenseAlert)
      .forEach((e) => {
        alerts.push({
          level: "warn",
          rule: "单笔大额支出风控",
          detail: `${e.date}「${e.summary}」单笔支出 ¥${e.amount.toLocaleString()}，超过阈值 ¥${cfg.singleExpenseAlert.toLocaleString()}`
        });
      });
  }

  // 3. 历史发票超期提醒
  if (rules.invoiceStale !== false) {
    state.invoices.forEach((inv) => {
      const days = Math.floor((today - new Date(inv.date + "T00:00:00")) / 86400000);
      if (days > cfg.invoiceStaleDays) {
        alerts.push({
          level: "warn",
          rule: "历史发票跨期/超期提醒",
          detail: `发票 ${inv.number}（${inv.partner}，¥${inv.totalAmount.toLocaleString()}）开票距基准日已 ${days} 天（超 ${cfg.invoiceStaleDays} 天）`
        });
      }
    });
  }

  // 4. 往来款逾期预警
  if (rules.overdue !== false) {
    state.agingItems.forEach((ag) => {
      const unpaid = ag.contractAmount - ag.paidAmount;
      const overdue = Math.floor((today - new Date(ag.dueDate + "T00:00:00")) / 86400000);
      if (unpaid > 0 && overdue > cfg.overdueDaysAlert) {
        alerts.push({
          level: "danger",
          rule: "往来款长期逾期预警",
          detail: `${ag.partner} 尚有 ¥${unpaid.toLocaleString()} 未清，已逾期 ${overdue} 天（警戒线 ${cfg.overdueDaysAlert} 天）`
        });
      }
    });
  }

  // 5. 多账户总现金流安全储备监控
  if (rules.cashReserve !== false) {
    let totalCash = 0;
    if (window.LedgerStore && window.LedgerStore.getAccountBalances) {
      totalCash = window.LedgerStore.getAccountBalances().reduce((s, a) => s + a.balance, 0);
    } else {
      const allIn = state.ledgerEntries.filter((e) => e.direction === "income").reduce((s, e) => s + e.amount, 0);
      const allOut = state.ledgerEntries.filter((e) => e.direction === "expense").reduce((s, e) => s + e.amount, 0);
      totalCash = state.settings.openingBookBalance + allIn - allOut;
    }
    if (totalCash < cfg.minCashReserve) {
      alerts.push({
        level: "danger",
        rule: "多账户现金储备警戒",
        detail: `当前全账户总可用余额 ¥${totalCash.toLocaleString()} 低于最低安全备付金 ¥${cfg.minCashReserve.toLocaleString()}`
      });
    }
  }

  // 6. 月度支出环比激增预警
  if (rules.momSpike !== false) {
    const [y, m] = period.split("-").map(Number);
    const prevPeriod = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
    const curExp = state.ledgerEntries
      .filter((e) => e.date.startsWith(period) && e.direction === "expense")
      .reduce((s, e) => s + e.amount, 0);
    const prevExp = state.ledgerEntries
      .filter((e) => e.date.startsWith(prevPeriod) && e.direction === "expense")
      .reduce((s, e) => s + e.amount, 0);
    if (prevExp > 0) {
      const pct = ((curExp - prevExp) / prevExp) * 100;
      const limitPct = Number(cfg.momExpenseSpikePct || 30);
      if (pct >= limitPct) {
        alerts.push({
          level: "warn",
          rule: "月度支出环比激增提醒",
          detail: `${period} 支出 ¥${curExp.toLocaleString()} 较上月 ${prevPeriod}（¥${prevExp.toLocaleString()}）增长 ${pct.toFixed(1)}%（阈值 +${limitPct}%）`
        });
      }
    }
  }

  return alerts;
};

window.LedgerModules.policy = function renderPolicy(container, ctx) {
  const { state, store } = ctx;
  const alerts = window.LedgerModules._calcPolicyAlerts(state);
  const cfg = state.policyConfig;
  const rules = cfg.rulesEnabled || {};

  const ruleSwitches = [
    { key: "taxFree", label: "小规模季度免税额阈值监控" },
    { key: "singleExpense", label: "单笔大额支出风控" },
    { key: "momSpike", label: "月度支出环比激增提醒" },
    { key: "invoiceStale", label: "历史发票跨期/超期提醒" },
    { key: "overdue", label: "往来款长期逾期预警" },
    { key: "cashReserve", label: "全账户最低安全备付金监控" }
  ];

  container.innerHTML = `
    <div class="action-banner">
      <div class="action-banner-info">
        <div class="action-banner-title">当前模块：⑤ 政策预警</div>
        <div class="action-banner-sub">6 大财税与个人消费风控规则实时扫描，支持每条规则独立开关与阈值微调</div>
      </div>
      <div class="action-banner-buttons">
        <button class="btn-banner-white" id="policyRescanBtn">🛡 立即重新扫描</button>
        <button class="btn-banner-outline" id="policyExportBtn">↓ 导出 .xlsx</button>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-header">
          <div class="card-title-group">
            <span class="card-title">⑤ 实时政策与风控预警清单</span>
            <span class="tag ${alerts.length ? "tag-danger" : "tag-green"}">${alerts.length} 条命中</span>
          </div>
        </div>
        <div style="display:flex;flex-direction:column;gap:10px;">
          ${
            alerts.length
              ? alerts
                  .map(
                    (a) => `
                  <div style="border:1px solid ${a.level === "danger" ? "rgba(199,54,54,0.32)" : "rgba(191,115,18,0.3)"};background:${a.level === "danger" ? "var(--danger-bg)" : "var(--warn-bg)"};border-radius:13px;padding:12px 14px;">
                    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
                      <strong>${store.escapeHtml(a.rule)}</strong>
                      <span class="tag ${a.level === "danger" ? "tag-danger" : "tag-warn"}">${a.level === "danger" ? "高风险" : "关注提醒"}</span>
                    </div>
                    <div style="font-size:13px;color:var(--text-main);">${store.escapeHtml(a.detail)}</div>
                  </div>
                `
                  )
                  .join("")
              : `<div class="empty-state">当前已启用的财税与内控指标均处于安全区间！</div>`
          }
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div class="card-title-group">
            <span class="card-title">规则引擎开关与阈值配置</span>
            <span class="tag tag-info">自定义风控</span>
          </div>
        </div>
        <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:14px;">
          ${ruleSwitches
            .map(
              (r) => `
            <label class="switch-row" style="padding:9px 12px;">
              <span style="font-size:13px;font-weight:500;">${r.label}</span>
              <input type="checkbox" class="toggle" data-rule-toggle="${r.key}" ${rules[r.key] !== false ? "checked" : ""} />
            </label>
          `
            )
            .join("")}
        </div>
        <form id="policyRuleForm" class="form-grid">
          <div class="form-field">
            <label>季度免税上限（元）</label>
            <input class="input" name="quarterlyTaxFreeLimit" type="number" value="${cfg.quarterlyTaxFreeLimit}" />
          </div>
          <div class="form-field">
            <label>单笔大额支出阈值（元）</label>
            <input class="input" name="singleExpenseAlert" type="number" value="${cfg.singleExpenseAlert}" />
          </div>
          <div class="form-field">
            <label>支出环比激增阈值（%）</label>
            <input class="input" name="momExpenseSpikePct" type="number" value="${cfg.momExpenseSpikePct || 30}" />
          </div>
          <div class="form-field">
            <label>往来款逾期警戒天数</label>
            <input class="input" name="overdueDaysAlert" type="number" value="${cfg.overdueDaysAlert}" />
          </div>
          <div class="form-field">
            <label>发票跨期提醒天数</label>
            <input class="input" name="invoiceStaleDays" type="number" value="${cfg.invoiceStaleDays}" />
          </div>
          <div class="form-field">
            <label>最低现金备付金（元）</label>
            <input class="input" name="minCashReserve" type="number" value="${cfg.minCashReserve}" />
          </div>
          <div class="form-field span-2">
            <button class="btn-primary full-width" type="submit">保存预警规则并生效</button>
          </div>
        </form>
      </div>
    </div>
  `;

  container.querySelectorAll("[data-rule-toggle]").forEach((chk) => {
    chk.addEventListener("change", () => {
      if (!store.canWrite()) {
        chk.checked = !chk.checked;
        return ctx.toast("只读角色无权修改规则", "danger");
      }
      const key = chk.getAttribute("data-rule-toggle");
      store.update((s) => {
        s.policyConfig.rulesEnabled[key] = chk.checked;
      }, "开关预警规则", `${key}: ${chk.checked ? "开启" : "关闭"}`);
    });
  });

  document.getElementById("policyRescanBtn").addEventListener("click", () => {
    ctx.render();
    ctx.toast(`扫描完成，发现 ${alerts.length} 条政策与风控提醒`);
  });

  document.getElementById("policyRuleForm").addEventListener("submit", (ev) => {
    ev.preventDefault();
    if (!store.canWrite()) return ctx.toast("只读角色无权修改规则", "danger");
    const fd = new FormData(ev.target);
    store.update((s) => {
      s.policyConfig.quarterlyTaxFreeLimit = Number(fd.get("quarterlyTaxFreeLimit"));
      s.policyConfig.singleExpenseAlert = Number(fd.get("singleExpenseAlert"));
      s.policyConfig.momExpenseSpikePct = Number(fd.get("momExpenseSpikePct"));
      s.policyConfig.overdueDaysAlert = Number(fd.get("overdueDaysAlert"));
      s.policyConfig.invoiceStaleDays = Number(fd.get("invoiceStaleDays"));
      s.policyConfig.minCashReserve = Number(fd.get("minCashReserve"));
    }, "更新政策预警阈值", "更新财税预警规则参数");
    ctx.toast("已保存预警规则并重新计算");
  });

  document.getElementById("policyExportBtn").addEventListener("click", async () => {
    const fmt = await window.ExcelHelper.exportWorkbook(
      "政策与风控预警报告",
      "预警清单",
      ["风险等级", "规则名称", "详情"],
      alerts.map((a) => [a.level === "danger" ? "高风险" : "关注提醒", a.rule, a.detail])
    );
    ctx.toast(`已导出政策预警清单（.${fmt}）`);
  });
};
