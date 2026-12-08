window.LedgerModules = window.LedgerModules || {};

// 模块级勾选状态（保留当前页面多选勾兑）
const selectedBankIds = new Set();
const selectedLedgerIds = new Set();

window.LedgerModules.reconcile = function renderReconcile(container, ctx) {
  const { state, store } = ctx;

  // 银行对账只统计该银行账户口径：避免支付宝 / 微信 / 现金混入“企业账面余额”
  const bankAccount = (state.accounts.find((a) => a.type === "银行卡") || {}).name || "";
  const bookEntries = state.ledgerEntries.filter(
    (e) => e.direction !== "transfer" && (!bankAccount || e.account === bankAccount)
  );
  const bankRows = state.bankStatements.filter((b) => !bankAccount || b.account === bankAccount);

  const bookIn = bookEntries.filter((e) => e.direction === "income").reduce((s, e) => s + e.amount, 0);
  const bookOut = bookEntries.filter((e) => e.direction === "expense").reduce((s, e) => s + e.amount, 0);
  const bookBalance = state.settings.openingBookBalance + bookIn - bookOut;

  const bankIn = bankRows.filter((b) => b.direction === "income").reduce((s, b) => s + b.amount, 0);
  const bankOut = bankRows.filter((b) => b.direction === "expense").reduce((s, b) => s + b.amount, 0);
  const bankBalance = state.settings.openingBankBalance + bankIn - bankOut;

  const unmatchedBank = bankRows.filter((b) => !b.matchedLedgerId);
  const unmatchedLedger = bookEntries.filter((e) => !e.reconciled);

  // 清理已失效勾选
  Array.from(selectedBankIds).forEach((id) => {
    if (!unmatchedBank.some((b) => b.id === id)) selectedBankIds.delete(id);
  });
  Array.from(selectedLedgerIds).forEach((id) => {
    if (!unmatchedLedger.some((l) => l.id === id)) selectedLedgerIds.delete(id);
  });

  const bankSelectedSum = unmatchedBank
    .filter((b) => selectedBankIds.has(b.id))
    .reduce((s, b) => s + (b.direction === "income" ? b.amount : -b.amount), 0);
  const ledgerSelectedSum = unmatchedLedger
    .filter((l) => selectedLedgerIds.has(l.id))
    .reduce((s, l) => s + (l.direction === "income" ? l.amount : -l.amount), 0);
  const selectedDiff = Number((bankSelectedSum - ledgerSelectedSum).toFixed(2));
  const canBatchMatch = selectedBankIds.size > 0 && selectedLedgerIds.size > 0 && Math.abs(selectedDiff) <= 0.01;

  const bankUnmatchedNet = unmatchedBank.reduce((s, b) => s + (b.direction === "income" ? b.amount : -b.amount), 0);
  const ledgerUnmatchedNet = unmatchedLedger.reduce((s, e) => s + (e.direction === "income" ? e.amount : -e.amount), 0);
  const adjustedBank = bankBalance + ledgerUnmatchedNet;
  const adjustedBook = bookBalance + bankUnmatchedNet;
  const diff = Math.abs(bankBalance - bookBalance);
  const adjustedDiff = Math.abs(adjustedBank - adjustedBook);

  container.innerHTML = `
    <div class="action-banner">
      <div class="action-banner-info">
        <div class="action-banner-title">当前模块：① 对账</div>
        <div class="action-banner-sub">支持微信/支付宝/银行原表直导、1对1智能自动对账，以及多对一/一对多合单手工勾选勾兑</div>
      </div>
      <div class="action-banner-buttons">
        <button class="btn-banner-white" id="recImportExcelBtn">↑ 原表直导银行流水</button>
        <button class="btn-banner-outline" id="recAutoMatchBtn">⚡ 一键自动对账</button>
        <button class="btn-banner-outline" id="recExportBtn">↓ 导出余额调节表</button>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <div class="card-title-group">
          <span class="card-title">① 银行对账</span>
          <span class="tag tag-green">高频·高错</span>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn-secondary btn-xs" id="recDownloadTplBtn">下载对账单模板</button>
          <button class="btn-secondary btn-xs" id="recAddBankBtn">＋ 录入银行流水</button>
        </div>
      </div>

      <div class="kpi-grid" style="margin-bottom:16px;">
        <div class="kpi-box">
          <div class="kpi-label">企业账面余额（${store.escapeHtml(store.maskText(bankAccount, "account") || "银行账户")}口径）</div>
          <div class="kpi-value">${store.formatMoney(bookBalance)}</div>
          <div class="kpi-hint">期初 ${store.formatMoney(state.settings.openingBookBalance)} · 企业侧未达 ${unmatchedLedger.length} 笔</div>
        </div>
        <div class="kpi-box">
          <div class="kpi-label">银行对账单余额</div>
          <div class="kpi-value green">${store.formatMoney(bankBalance)}</div>
          <div class="kpi-hint">银行侧未达 ${unmatchedBank.length} 笔 · 调节后 ${store.formatMoney(adjustedBank)}</div>
        </div>
        <div class="kpi-box">
          <div class="kpi-label">调节后差额（相符应为 ¥0.00）</div>
          <div class="kpi-value ${adjustedDiff < 0.01 ? "green" : "danger"}">${store.formatMoney(adjustedDiff)}</div>
          <div class="kpi-hint">未调节账实差额 ${store.formatMoney(diff)} · 调节后账面 ${store.formatMoney(adjustedBook)}</div>
        </div>
      </div>

      <!-- 多对一 / 一对多手工合单勾兑栏 -->
      <div class="batch-match-bar">
        <div style="font-size:13px;">
          <strong>手工合单核对（支持多笔银行流水 ↔ 多笔台账）：</strong>
          已选银行 <b>${selectedBankIds.size}</b> 笔（净额 ${store.formatMoney(bankSelectedSum)}）｜
          已选台账 <b>${selectedLedgerIds.size}</b> 笔（净额 ${store.formatMoney(ledgerSelectedSum)}）｜
          选中差额：<b style="color:${Math.abs(selectedDiff) <= 0.01 ? "var(--success)" : "var(--danger)"}">${store.formatMoney(selectedDiff)}</b>
        </div>
        <div style="display:flex;gap:8px;">
          <button class="btn-secondary btn-xs" id="recClearSelectBtn">清空勾选</button>
          <button class="btn-primary btn-xs" id="recBatchMatchBtn" ${canBatchMatch ? "" : "disabled style='opacity:0.45;cursor:not-allowed;'"}>✓ 合并勾兑所选</button>
        </div>
      </div>

      <div class="grid-2">
        <div>
          <div class="card-header" style="margin-bottom:8px;">
            <div class="card-title-group">
              <span class="card-title" style="font-size:14.5px;">未达账项（银行侧）</span>
              <span class="tag ${unmatchedBank.length ? "tag-warn" : "tag-green"}">${unmatchedBank.length} 笔</span>
            </div>
          </div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th style="width:34px;">选</th>
                  <th>日期 / 流水号</th>
                  <th>摘要</th>
                  <th style="text-align:right">金额</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                ${
                  unmatchedBank.length
                    ? unmatchedBank
                        .map(
                          (b) => `
                      <tr>
                        <td><input type="checkbox" data-chk-bank="${b.id}" ${selectedBankIds.has(b.id) ? "checked" : ""} /></td>
                        <td>${store.escapeHtml(b.date)}<div style="font-size:11px;color:var(--text-light)"><code>${store.escapeHtml(b.serialNo)}</code></div></td>
                        <td>${store.escapeHtml(b.summary)}<div style="font-size:11px;color:var(--text-muted)">${store.escapeHtml(store.maskText(b.counterparty, "name"))}</div></td>
                        <td class="num ${b.direction}">${b.direction === "income" ? "+" : "-"}${store.formatMoney(b.amount).replace("¥", "")}</td>
                        <td style="white-space:nowrap;">
                          ${
                            store.canWrite()
                              ? `<button class="btn-secondary btn-xs" data-post-ledger="${b.id}" title="生成台账并平账">补录</button>
                                 <button class="btn-danger-outline btn-xs" data-del-bank="${b.id}">删</button>`
                              : `<span style="color:var(--text-light)">只读</span>`
                          }
                        </td>
                      </tr>`
                        )
                        .join("")
                    : `<tr><td colspan="5" class="empty-state">银行侧无未达账项！</td></tr>`
                }
              </tbody>
            </table>
          </div>
        </div>

        <div>
          <div class="card-header" style="margin-bottom:8px;">
            <div class="card-title-group">
              <span class="card-title" style="font-size:14.5px;">未勾兑台账（企业侧）</span>
              <span class="tag tag-info">${unmatchedLedger.length} 笔</span>
            </div>
          </div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th style="width:34px;">选</th>
                  <th>日期 / 流水号</th>
                  <th>摘要</th>
                  <th style="text-align:right">金额</th>
                  <th>账户</th>
                </tr>
              </thead>
              <tbody>
                ${
                  unmatchedLedger.length
                    ? unmatchedLedger
                        .map(
                          (e) => `
                      <tr>
                        <td><input type="checkbox" data-chk-ledger="${e.id}" ${selectedLedgerIds.has(e.id) ? "checked" : ""} /></td>
                        <td>${store.escapeHtml(e.date)}<div style="font-size:11px;color:var(--text-light)"><code>${store.escapeHtml(e.serialNo)}</code></div></td>
                        <td>${store.escapeHtml(e.summary)}<div style="font-size:11px;color:var(--text-muted)">${store.escapeHtml(store.maskText(e.counterparty, "name"))}</div></td>
                        <td class="num ${e.direction}">${e.direction === "income" ? "+" : "-"}${store.formatMoney(e.amount).replace("¥", "")}</td>
                        <td style="font-size:12px;">${store.escapeHtml(store.maskText(e.account, "account"))}</td>
                      </tr>`
                        )
                        .join("")
                    : `<tr><td colspan="5" class="empty-state">企业台账已全部勾兑！</td></tr>`
                }
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  `;

  container.querySelectorAll("[data-chk-bank]").forEach((chk) => {
    chk.addEventListener("change", () => {
      const id = chk.getAttribute("data-chk-bank");
      if (chk.checked) selectedBankIds.add(id);
      else selectedBankIds.delete(id);
      ctx.render();
    });
  });

  container.querySelectorAll("[data-chk-ledger]").forEach((chk) => {
    chk.addEventListener("change", () => {
      const id = chk.getAttribute("data-chk-ledger");
      if (chk.checked) selectedLedgerIds.add(id);
      else selectedLedgerIds.delete(id);
      ctx.render();
    });
  });

  document.getElementById("recClearSelectBtn").addEventListener("click", () => {
    selectedBankIds.clear();
    selectedLedgerIds.clear();
    ctx.render();
  });

  document.getElementById("recBatchMatchBtn").addEventListener("click", () => {
    if (!store.canWrite()) return ctx.toast("只读角色无操作权限", "danger");
    if (!canBatchMatch) return ctx.toast("两边选中金额净额不一致，无法合并勾兑", "warn");
    const bIds = Array.from(selectedBankIds);
    const lIds = Array.from(selectedLedgerIds);
    store.update((s) => {
      s.bankStatements.forEach((b) => {
        if (bIds.includes(b.id)) b.matchedLedgerId = lIds.join(",");
      });
      s.ledgerEntries.forEach((l) => {
        if (lIds.includes(l.id)) l.reconciled = true;
      });
    }, "合单手工勾兑", `银行 ${bIds.length} 笔 ↔ 台账 ${lIds.length} 笔完成勾兑`);
    selectedBankIds.clear();
    selectedLedgerIds.clear();
    ctx.toast(`已完成合单勾兑（银行 ${bIds.length} 笔 ↔ 台账 ${lIds.length} 笔）`);
  });

  document.getElementById("recAutoMatchBtn").addEventListener("click", () => {
    if (!store.canWrite()) return ctx.toast("只读角色无操作权限", "danger");
    let matchedCount = 0;
    store.update((s) => {
      s.bankStatements.forEach((b) => {
        if (b.matchedLedgerId) return;
        const candidate = s.ledgerEntries.find((l) => {
          if (l.reconciled || l.direction === "transfer") return false;
          if (l.direction !== b.direction) return false;
          if (Math.abs(l.amount - b.amount) > 0.01) return false;
          const dayDiff = Math.abs(new Date(l.date) - new Date(b.date)) / 86400000;
          return Number.isFinite(dayDiff) && dayDiff <= 5;
        });
        if (candidate) {
          candidate.reconciled = true;
          b.matchedLedgerId = candidate.id;
          matchedCount++;
        }
      });
    }, "一键自动对账", `智能勾兑匹配 ${matchedCount} 笔银行与台账流水`);
    ctx.toast(matchedCount ? `成功自动勾兑 ${matchedCount} 笔流水` : "未发现新的可自动匹配流水", matchedCount ? "info" : "warn");
  });

  container.querySelectorAll("[data-post-ledger]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const bankId = btn.getAttribute("data-post-ledger");
      store.update((s) => {
        const b = s.bankStatements.find((x) => x.id === bankId);
        if (!b) return;
        const newId = "L-" + Date.now();
        s.ledgerEntries.unshift({
          id: newId,
          date: b.date,
          serialNo: b.serialNo,
          direction: b.direction,
          category: b.direction === "income" ? "销售回款" : "银行扣款/税费",
          counterparty: b.counterparty,
          summary: b.summary,
          amount: b.amount,
          account: b.account || "招商银行尾号8821",
          reconciled: true
        });
        b.matchedLedgerId = newId;
      }, "未达账项补录台账", `银行流水 ${bankId} 已补录进台账并完成勾兑`);
      ctx.toast("已补录进企业台账并完成勾兑");
    });
  });

  container.querySelectorAll("[data-del-bank]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const bankId = btn.getAttribute("data-del-bank");
      store.update((s) => {
        s.bankStatements = s.bankStatements.filter((x) => x.id !== bankId);
      }, "删除银行流水", `删除银行流水 ${bankId}`);
      ctx.toast("已删除该银行流水");
    });
  });

  document.getElementById("recDownloadTplBtn").addEventListener("click", () => {
    window.ExcelHelper.exportCsv(
      "银行对账单导入模板",
      ["日期", "流水号", "方向", "对方户名", "摘要", "金额", "账户"],
      [["2026-12-08", "SK2026120801", "收入", "示例客户公司", "货款回款", "12500.00", "招商银行尾号8821"]]
    );
    ctx.toast("已下载银行对账单 CSV 模板");
  });

  document.getElementById("recExportBtn").addEventListener("click", async () => {
    const headers = ["项目", "流水号/日期", "摘要", "金额"];
    const rows = [
      ["企业账面余额", state.selectedPeriod, "账面计算余额", Number(bookBalance.toFixed(2))],
      ["银行对账单余额", state.selectedPeriod, "银行流水计算余额", Number(bankBalance.toFixed(2))],
      ["调节后企业账面余额", state.selectedPeriod, "账面 + 银行已收企业未收 - 银行已付企业未付", Number(adjustedBook.toFixed(2))],
      ["调节后银行对账单余额", state.selectedPeriod, "对账单 + 企业已收银行未收 - 企业已付银行未付", Number(adjustedBank.toFixed(2))],
      ["调节后差额", state.selectedPeriod, adjustedDiff < 0.01 ? "相符（应为 0）" : "存在未解释差额", Number(adjustedDiff.toFixed(2))],
      ...unmatchedBank.map((b) => ["银行侧未达账项", `${b.date} / ${b.serialNo}`, b.summary, b.direction === "income" ? b.amount : -b.amount]),
      ...unmatchedLedger.map((e) => ["企业侧未达账项", `${e.date} / ${e.serialNo}`, e.summary, e.direction === "income" ? e.amount : -e.amount])
    ];
    const fmt = await window.ExcelHelper.exportWorkbook(`银行余额调节表_${state.selectedPeriod}`, "余额调节表", headers, rows);
    ctx.toast(`已导出银行余额调节表（.${fmt}）`);
  });

  document.getElementById("recImportExcelBtn").addEventListener("click", () => ctx.openSmartImportModal("bank"));

  document.getElementById("recAddBankBtn").addEventListener("click", () => {
    if (!store.canWrite()) return ctx.toast("只读角色无操作权限", "danger");
    const acctOpts = state.accounts.map((a) => `<option value="${store.escapeHtml(a.name)}">${store.escapeHtml(a.name)}</option>`).join("");
    ctx.openModal("录入银行流水", `
      <form id="bankAddForm" class="form-grid">
        <div class="form-field"><label>交易日期</label><input class="input" name="date" type="date" value="${store.getTodayStr()}" required /></div>
        <div class="form-field"><label>银行流水号</label><input class="input" name="serialNo" value="SK${Date.now().toString().slice(-8)}" required /></div>
        <div class="form-field"><label>收支方向</label><select class="input" name="direction"><option value="income">收入</option><option value="expense">支出</option></select></div>
        <div class="form-field"><label>金额（元）</label><input class="input" name="amount" type="number" step="0.01" min="0.01" required /></div>
        <div class="form-field"><label>对方户名</label><input class="input" name="counterparty" placeholder="例如：招商银行/客户名" required /></div>
        <div class="form-field"><label>对应账户</label><select class="input" name="account">${acctOpts}</select></div>
        <div class="form-field span-2"><label>摘要</label><input class="input" name="summary" placeholder="例如：货款回款 / 手续费" required /></div>
        <div class="form-field span-2"><button class="btn-primary full-width" type="submit">保存银行流水</button></div>
      </form>
    `, (modalEl, close) => {
      modalEl.querySelector("#bankAddForm").addEventListener("submit", (ev) => {
        ev.preventDefault();
        const fd = new FormData(ev.target);
        store.update((s) => {
          s.bankStatements.unshift({
            id: "B-" + Date.now(),
            date: fd.get("date"),
            serialNo: fd.get("serialNo"),
            direction: fd.get("direction"),
            counterparty: fd.get("counterparty"),
            summary: fd.get("summary"),
            amount: Number(fd.get("amount")),
            account: fd.get("account"),
            matchedLedgerId: null
          });
        }, "录入银行流水", `新增银行流水 ${fd.get("serialNo")}`);
        close();
        ctx.toast("已新增银行流水");
      });
    });
  });
};
