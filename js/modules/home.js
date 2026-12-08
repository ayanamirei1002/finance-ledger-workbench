window.LedgerModules = window.LedgerModules || {};

window.LedgerModules.home = function renderHome(container, ctx) {
  const { state, store, navigate } = ctx;
  const period = state.selectedPeriod;
  const acctFilter = state.selectedAccountFilter || "all";

  const accountBalances = store.getAccountBalances();
  const totalAssets = accountBalances.reduce((s, a) => s + a.balance, 0);

  const periodEntriesAll = state.ledgerEntries.filter((e) => e.date.startsWith(period));
  const periodEntries = acctFilter === "all"
    ? periodEntriesAll
    : periodEntriesAll.filter((e) => e.account === acctFilter || e.toAccount === acctFilter);

  const totalIn = periodEntriesAll.filter((e) => e.direction === "income").reduce((s, e) => s + e.amount, 0);
  const totalOut = periodEntriesAll.filter((e) => e.direction === "expense").reduce((s, e) => s + e.amount, 0);
  const netProfit = totalIn - totalOut;

  const unreconciledBank = state.bankStatements.filter((b) => !b.matchedLedgerId).length;
  const dupStats = window.LedgerModules._calcInvoiceDupStats
    ? window.LedgerModules._calcInvoiceDupStats(state.invoices)
    : { exactIds: new Set(), fuzzyIds: new Set() };
  const dupCount = new Set([...dupStats.exactIds, ...dupStats.fuzzyIds]).size;
  const alertsCount = window.LedgerModules._calcPolicyAlerts ? window.LedgerModules._calcPolicyAlerts(state).length : 0;

  // 近4个月收支对比柱状图 SVG
  const months = store.getPeriods().slice(0, 4).reverse();
  const chartData = months.map((m) => {
    const rows = state.ledgerEntries.filter((e) => e.date.startsWith(m));
    return {
      m,
      inc: rows.filter((r) => r.direction === "income").reduce((s, r) => s + r.amount, 0),
      exp: rows.filter((r) => r.direction === "expense").reduce((s, r) => s + r.amount, 0)
    };
  });
  const maxVal = Math.max(1, ...chartData.flatMap((d) => [d.inc, d.exp]));

  const svgBars = chartData
    .map((d, idx) => {
      const xBase = 44 + idx * 120;
      const hIn = Math.round((d.inc / maxVal) * 108);
      const hOut = Math.round((d.exp / maxVal) * 108);
      return `
        <g>
          <rect x="${xBase}" y="${128 - hIn}" width="26" height="${hIn}" rx="6" fill="#1d5d39"></rect>
          <rect x="${xBase + 32}" y="${128 - hOut}" width="26" height="${hOut}" rx="6" fill="#e59326"></rect>
          <text x="${xBase + 29}" y="149" text-anchor="middle" font-size="11" fill="#52655a">${d.m}</text>
        </g>
      `;
    })
    .join("");

  container.innerHTML = `
    <div class="action-banner">
      <div class="action-banner-info">
        <div class="action-banner-title">当前账套：${store.escapeHtml(state.settings.ledgerName)} · 账期 ${period}</div>
        <div class="action-banner-sub">支持微信/支付宝/银行原表智能直导、多账户余额实时联动与本地硬盘落盘（data/ledger.json）</div>
      </div>
      <div class="action-banner-buttons">
        <button class="btn-banner-white" id="homeQuickAddBtn">＋ 新增流水</button>
        <button class="btn-banner-outline" id="homeTransferBtn">⇄ 账户互转</button>
        <button class="btn-banner-outline" id="homeSmartImportBtn">↑ 原表直导 (微信/支付宝/银行)</button>
        <button class="btn-banner-outline" id="homeExportLedgerBtn">↓ 导出本月 .xlsx</button>
      </div>
    </div>

    <!-- 多账户余额看板 -->
    <div class="card">
      <div class="card-header">
        <div class="card-title-group">
          <span class="card-title">多账户实时余额看板</span>
          <span class="tag tag-green">总可用余额 ${store.formatMoney(totalAssets)}</span>
          ${acctFilter !== "all" ? `<span class="tag tag-info">已筛选：${store.escapeHtml(store.maskText(acctFilter, "account"))}</span>` : ""}
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          ${acctFilter !== "all" ? `<button class="btn-secondary btn-xs" id="homeClearAcctFilter">显示全部账户</button>` : ""}
          <button class="btn-secondary btn-xs" id="homeAddAccountBtn">＋ 新增资金账户</button>
        </div>
      </div>
      <div class="account-grid">
        ${accountBalances
          .map(
            (acc) => `
          <button class="account-card ${acctFilter === acc.name ? "active" : ""}" style="--acc-color:${store.escapeHtml(acc.accent || "#174c2e")}" data-filter-account="${store.escapeHtml(acc.name)}">
            <div class="account-card-top">
              <span class="account-name">${store.escapeHtml(store.maskText(acc.name, "account"))}</span>
              <span class="tag tag-green">${store.escapeHtml(acc.type || "账户")}</span>
            </div>
            <div class="account-balance">${store.formatMoney(acc.balance)}</div>
            <div class="account-meta">
              <span>累计入 +${store.formatMoney(acc.income + acc.transferIn)}</span>
              <span>出 -${store.formatMoney(acc.expense + acc.transferOut)}</span>
            </div>
          </button>
        `
          )
          .join("")}
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi-box">
        <div class="kpi-label">本期收入（${period}）</div>
        <div class="kpi-value green">${store.formatMoney(totalIn)}</div>
        <div class="kpi-hint">共 ${periodEntriesAll.filter((e) => e.direction === "income").length} 笔（不含账户互转）</div>
      </div>
      <div class="kpi-box">
        <div class="kpi-label">本期支出（${period}）</div>
        <div class="kpi-value danger">${store.formatMoney(totalOut)}</div>
        <div class="kpi-hint">共 ${periodEntriesAll.filter((e) => e.direction === "expense").length} 笔付款</div>
      </div>
      <div class="kpi-box">
        <div class="kpi-label">本期净现金流</div>
        <div class="kpi-value ${netProfit >= 0 ? "green" : "danger"}">${store.formatMoney(netProfit)}</div>
        <div class="kpi-hint">多账户合计净资产：${store.formatMoney(totalAssets)}</div>
      </div>
      <div class="kpi-box">
        <div class="kpi-label">待处理风险待办</div>
        <div class="kpi-value warn">${unreconciledBank + dupCount + alertsCount} 项</div>
        <div class="kpi-hint">未达流水 ${unreconciledBank} · 疑重发票 ${dupCount} · 预警 ${alertsCount}</div>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-header">
          <div class="card-title-group">
            <span class="card-title">月度收支趋势对比</span>
            <span class="tag tag-green">实时汇总</span>
          </div>
          <span style="font-size:12px;color:var(--text-muted)">■ 收入 &nbsp; <span style="color:#e59326">■ 支出</span></span>
        </div>
        <svg viewBox="0 0 540 165" style="width:100%;height:175px;display:block;">
          <line x1="24" y1="128" x2="520" y2="128" stroke="rgba(23,76,46,0.14)" stroke-width="1"></line>
          <line x1="24" y1="74" x2="520" y2="74" stroke="rgba(23,76,46,0.08)" stroke-dasharray="4 4"></line>
          <line x1="24" y1="20" x2="520" y2="20" stroke="rgba(23,76,46,0.08)" stroke-dasharray="4 4"></line>
          ${svgBars}
        </svg>
      </div>

      <div class="card">
        <div class="card-header">
          <div class="card-title-group">
            <span class="card-title">五大自动化模块状态</span>
            <span class="tag tag-info">一键直达</span>
          </div>
        </div>
        <div style="display:flex;flex-direction:column;gap:9px;">
          <div class="switch-row" style="cursor:pointer" data-jump="reconcile">
            <div><strong>① 对账</strong><div style="font-size:12px;color:var(--text-muted)">支持合单勾选 · 银行侧未达 ${unreconciledBank} 笔</div></div>
            <span class="tag ${unreconciledBank ? "tag-warn" : "tag-green"}">${unreconciledBank ? "待核对" : "已平账"}</span>
          </div>
          <div class="switch-row" style="cursor:pointer" data-jump="closing">
            <div><strong>② 结账测算</strong><div style="font-size:12px;color:var(--text-muted)">含年度累计看板、环形图与结转</div></div>
            <span class="tag ${state.settings.closingStatus[period] ? "tag-green" : "tag-info"}">${state.settings.closingStatus[period] ? "已结账" : "测算中"}</span>
          </div>
          <div class="switch-row" style="cursor:pointer" data-jump="invoice">
            <div><strong>③ 发票验重</strong><div style="font-size:12px;color:var(--text-muted)">兼容数电票 · 严格+模糊双层查重</div></div>
            <span class="tag ${dupCount ? "tag-danger" : "tag-green"}">${dupCount ? `发现 ${dupCount} 条疑重` : "无重复"}</span>
          </div>
          <div class="switch-row" style="cursor:pointer" data-jump="policy">
            <div><strong>⑤ 政策预警</strong><div style="font-size:12px;color:var(--text-muted)">含环比支出激增监控与规则开关</div></div>
            <span class="tag ${alertsCount ? "tag-danger" : "tag-green"}">${alertsCount ? `${alertsCount} 条预警` : "合规正常"}</span>
          </div>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <div class="card-title-group">
          <span class="card-title">台账流水明细（${period}）</span>
          <span class="tag tag-green">${periodEntries.length} 条</span>
        </div>
        <div class="filter-bar" style="margin-bottom:0">
          <input class="input" id="homeSearchInput" placeholder="按 / 聚焦搜索：摘要/往来方/流水号..." />
          <select class="input" id="homeDirFilter">
            <option value="all">全部类型</option>
            <option value="income">仅看收入</option>
            <option value="expense">仅看支出</option>
            <option value="transfer">仅看账户互转</option>
          </select>
        </div>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>日期</th>
              <th>凭证/流水号</th>
              <th>分类科目</th>
              <th>往来方 / 转入账户</th>
              <th>摘要</th>
              <th>资金账户</th>
              <th style="text-align:right">金额</th>
              <th>对账</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody id="homeLedgerTbody"></tbody>
        </table>
      </div>
    </div>
  `;

  function renderRows() {
    const q = (document.getElementById("homeSearchInput").value || "").trim().toLowerCase();
    const dir = document.getElementById("homeDirFilter").value;
    const filtered = periodEntries.filter((e) => {
      if (dir !== "all" && e.direction !== dir) return false;
      if (!q) return true;
      return [e.serialNo, e.category, e.counterparty, e.summary, e.account, e.toAccount]
        .some((v) => String(v || "").toLowerCase().includes(q));
    });

    const tbody = document.getElementById("homeLedgerTbody");
    if (!filtered.length) {
      tbody.innerHTML = `<tr><td colspan="9" class="empty-state">当前筛选条件下暂无台账流水，点击「＋ 新增流水」或「↑ 原表直导」开始记账。</td></tr>`;
      return;
    }

    tbody.innerHTML = filtered
      .sort((a, b) => b.date.localeCompare(a.date))
      .map((e) => {
        const isTransfer = e.direction === "transfer";
        const sign = isTransfer ? "⇄ " : e.direction === "income" ? "+" : "-";
        const partyText = isTransfer
          ? `转入 → ${store.maskText(e.toAccount || e.counterparty, "account")}`
          : store.maskText(e.counterparty, "name");
        return `
          <tr>
            <td>${store.escapeHtml(e.date)}</td>
            <td><code>${store.escapeHtml(e.serialNo)}</code></td>
            <td><span class="tag ${isTransfer ? "tag-info" : "tag-green"}">${store.escapeHtml(e.category)}</span></td>
            <td>${store.escapeHtml(partyText)}</td>
            <td>${store.escapeHtml(e.summary)}</td>
            <td>${store.escapeHtml(store.maskText(e.account, "account"))}</td>
            <td class="num ${e.direction}">${sign}${store.formatMoney(e.amount)}</td>
            <td><span class="tag ${e.reconciled ? "tag-green" : "tag-warn"}">${e.reconciled ? "已勾兑" : "未对账"}</span></td>
            <td>
              ${store.canWrite() ? `<button class="btn-danger-outline btn-xs" data-del-ledger="${e.id}">删除</button>` : `<span style="color:var(--text-light);font-size:12px">只读</span>`}
            </td>
          </tr>
        `;
      })
      .join("");

    tbody.querySelectorAll("[data-del-ledger]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-del-ledger");
        store.update((s) => {
          s.ledgerEntries = s.ledgerEntries.filter((x) => x.id !== id);
          s.bankStatements.forEach((b) => {
            if (b.matchedLedgerId === id) b.matchedLedgerId = null;
          });
        }, "删除台账流水", `删除流水 ${id}`);
        ctx.toast("已删除该笔流水并同步更新账户余额");
      });
    });
  }

  renderRows();
  document.getElementById("homeSearchInput").addEventListener("input", renderRows);
  document.getElementById("homeDirFilter").addEventListener("change", renderRows);

  container.querySelectorAll("[data-filter-account]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const name = btn.getAttribute("data-filter-account");
      store.update((s) => {
        s.selectedAccountFilter = s.selectedAccountFilter === name ? "all" : name;
      });
    });
  });

  const clearBtn = document.getElementById("homeClearAcctFilter");
  if (clearBtn) {
    clearBtn.addEventListener("click", () => {
      store.update((s) => {
        s.selectedAccountFilter = "all";
      });
    });
  }

  document.getElementById("homeAddAccountBtn").addEventListener("click", () => {
    if (!store.canWrite()) return ctx.toast("只读角色无操作权限", "danger");
    ctx.openModal("新增资金账户", `
      <form id="addAcctForm" class="form-grid">
        <div class="form-field"><label>账户名称</label><input class="input" name="name" placeholder="如：工商银行尾号3302" required /></div>
        <div class="form-field"><label>账户类型</label><select class="input" name="type"><option>银行卡</option><option>微信</option><option>支付宝</option><option>现金</option><option>信用卡</option></select></div>
        <div class="form-field"><label>期初余额（元）</label><input class="input" name="initialBalance" type="number" step="0.01" value="0" required /></div>
        <div class="form-field"><label>卡片标识色</label><input class="input" name="accent" type="color" value="#174c2e" style="height:38px;padding:3px;" /></div>
        <div class="form-field span-2"><button class="btn-primary full-width" type="submit">创建账户</button></div>
      </form>
    `, (body, close) => {
      body.querySelector("#addAcctForm").addEventListener("submit", (ev) => {
        ev.preventDefault();
        const fd = new FormData(ev.target);
        const name = String(fd.get("name")).trim();
        if (state.accounts.some((a) => a.name === name)) {
          return ctx.toast("该账户名称已存在", "warn");
        }
        store.update((s) => {
          s.accounts.push({
            id: "ACC-" + Date.now(),
            name,
            type: fd.get("type"),
            initialBalance: Number(fd.get("initialBalance") || 0),
            accent: fd.get("accent") || "#174c2e"
          });
        }, "新增资金账户", `新增账户 ${name}`);
        close();
        ctx.toast(`已创建账户：${name}`);
      });
    });
  });

  document.getElementById("homeTransferBtn").addEventListener("click", () => {
    if (!store.canWrite()) return ctx.toast("只读角色无操作权限", "danger");
    const opts = accountBalances
      .map((a) => `<option value="${store.escapeHtml(a.name)}">${store.escapeHtml(a.name)} (${store.formatMoney(a.balance)})</option>`)
      .join("");
    ctx.openModal("账户内部互转（不影响损益收支）", `
      <form id="transferForm" class="form-grid">
        <div class="form-field"><label>转出账户</label><select class="input" name="fromAccount">${opts}</select></div>
        <div class="form-field"><label>转入账户</label><select class="input" name="toAccount">${opts}</select></div>
        <div class="form-field"><label>日期</label><input class="input" name="date" type="date" value="${store.getTodayStr()}" required /></div>
        <div class="form-field"><label>转账金额（元）</label><input class="input" name="amount" type="number" step="0.01" min="0.01" required /></div>
        <div class="form-field span-2"><label>备注说明</label><input class="input" name="summary" value="账户内部资金调拨/提现" required /></div>
        <div class="form-field span-2"><button class="btn-primary full-width" type="submit">确认互转</button></div>
      </form>
    `, (body, close) => {
      const toSelect = body.querySelector('select[name="toAccount"]');
      if (toSelect.options.length > 1) toSelect.selectedIndex = 1;
      body.querySelector("#transferForm").addEventListener("submit", (ev) => {
        ev.preventDefault();
        const fd = new FormData(ev.target);
        const from = fd.get("fromAccount");
        const to = fd.get("toAccount");
        if (from === to) return ctx.toast("转出和转入账户不能相同", "warn");
        const date = String(fd.get("date"));
        store.update((s) => {
          s.ledgerEntries.unshift({
            id: "L-" + Date.now(),
            date,
            serialNo: "TR" + Date.now().toString().slice(-8),
            direction: "transfer",
            category: "内部互转",
            counterparty: to,
            toAccount: to,
            summary: fd.get("summary"),
            amount: Number(fd.get("amount")),
            account: from,
            reconciled: true
          });
          s.selectedPeriod = date.slice(0, 7);
        }, "账户内部互转", `${from} → ${to} ¥${fd.get("amount")}`);
        close();
        ctx.toast("互转成功，两账户余额已同步更新");
      });
    });
  });

  container.querySelectorAll("[data-jump]").forEach((el) => {
    el.addEventListener("click", () => navigate(el.getAttribute("data-jump")));
  });

  document.getElementById("homeQuickAddBtn").addEventListener("click", () => ctx.openQuickAddModal());
  document.getElementById("homeSmartImportBtn").addEventListener("click", () => ctx.openSmartImportModal("ledger"));

  document.getElementById("homeExportLedgerBtn").addEventListener("click", async () => {
    const headers = ["日期", "流水号", "方向", "科目", "往来方", "摘要", "资金账户", "金额", "对账状态"];
    const rows = periodEntries.map((e) => [
      e.date,
      e.serialNo,
      e.direction === "transfer" ? "互转" : e.direction === "income" ? "收入" : "支出",
      e.category,
      store.maskText(e.toAccount || e.counterparty, "name"),
      e.summary,
      store.maskText(e.account, "account"),
      e.direction === "expense" ? -e.amount : e.amount,
      e.reconciled ? "已勾兑" : "未对账"
    ]);
    const fmt = await window.ExcelHelper.exportWorkbook(`财务台账_${period}`, `台账_${period}`, headers, rows);
    ctx.toast(`已导出 ${period} 台账（.${fmt}）`);
  });
};
