window.LedgerModules = window.LedgerModules || {};

window.LedgerModules.aging = function renderAging(container, ctx) {
  const { state, store } = ctx;
  const asOfStr = state.agingAsOfDate || store.getTodayStr();
  const today = new Date(asOfStr + "T00:00:00");

  const enriched = state.agingItems.map((item) => {
    const unpaid = Math.max(0, Number((item.contractAmount - item.paidAmount).toFixed(2)));
    const due = new Date(item.dueDate + "T00:00:00");
    const overdueDays = Math.max(0, Math.floor((today - due) / 86400000));
    const biz = new Date(item.bizDate + "T00:00:00");
    const ageDays = Math.max(0, Math.floor((today - biz) / 86400000));
    let bucket = "0-30天";
    if (ageDays > 90) bucket = "90天以上";
    else if (ageDays > 60) bucket = "61-90天";
    else if (ageDays > 30) bucket = "31-60天";
    const variance = Number((unpaid - item.partnerReportedBalance).toFixed(2));
    return { ...item, unpaid, overdueDays, ageDays, bucket, variance };
  });

  const totalAR = enriched.filter((i) => i.type === "receivable").reduce((s, i) => s + i.unpaid, 0);
  const totalAP = enriched.filter((i) => i.type === "payable").reduce((s, i) => s + i.unpaid, 0);
  const varianceItems = enriched.filter((i) => Math.abs(i.variance) > 0.01);
  const overdueItems = enriched.filter((i) => i.unpaid > 0 && i.overdueDays > 0);

  const buckets = ["0-30天", "31-60天", "61-90天", "90天以上"];
  const bucketTotals = buckets.map((b) => ({
    label: b,
    ar: enriched.filter((i) => i.type === "receivable" && i.bucket === b).reduce((s, i) => s + i.unpaid, 0),
    ap: enriched.filter((i) => i.type === "payable" && i.bucket === b).reduce((s, i) => s + i.unpaid, 0)
  }));

  container.innerHTML = `
    <div class="action-banner">
      <div class="action-banner-info">
        <div class="action-banner-title">当前模块：④ 账龄差异</div>
        <div class="action-banner-sub">动态基准日账龄分段、往来对账差异核查，支持分期部分收付款核销并同步生成台账流水</div>
      </div>
      <div class="action-banner-buttons">
        <button class="btn-banner-white" id="agingAddBtn">＋ 新增往来单据</button>
        <button class="btn-banner-outline" id="agingPrintBtn">🖨 打印账龄表</button>
        <button class="btn-banner-outline" id="agingExportBtn">↓ 导出 .xlsx</button>
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi-box">
        <div class="kpi-label">应收账款未收回总额</div>
        <div class="kpi-value green">${store.formatMoney(totalAR)}</div>
        <div class="kpi-hint">待客户回款总计</div>
      </div>
      <div class="kpi-box">
        <div class="kpi-label">应付账款未支付总额</div>
        <div class="kpi-value">${store.formatMoney(totalAP)}</div>
        <div class="kpi-hint">待付供应商/服务商款项</div>
      </div>
      <div class="kpi-box">
        <div class="kpi-label">往来对账差异笔数</div>
        <div class="kpi-value ${varianceItems.length ? "danger" : "green"}">${varianceItems.length} 笔</div>
        <div class="kpi-hint">我方未清额 ≠ 对方回函余额</div>
      </div>
      <div class="kpi-box">
        <div class="kpi-label">已逾期往来单据</div>
        <div class="kpi-value ${overdueItems.length ? "warn" : "green"}">${overdueItems.length} 笔</div>
        <div class="kpi-hint">当前基准日：${asOfStr}</div>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <div class="card-title-group">
          <span class="card-title">账龄分段分布</span>
          <span class="tag tag-info">结构分析</span>
        </div>
        <div style="display:flex;align-items:center;gap:8px;font-size:12.5px;color:var(--text-muted);">
          <span>核算基准日</span>
          <input class="input" type="date" id="agingAsOfInput" value="${asOfStr}" style="padding:5px 9px;" />
        </div>
      </div>
      <div class="grid-2">
        ${bucketTotals
          .map((bt) => {
            const sum = bt.ar + bt.ap;
            const totalAll = totalAR + totalAP || 1;
            const pct = Math.round((sum / totalAll) * 100);
            return `
              <div class="switch-row" style="flex-direction:column;align-items:stretch;">
                <div style="display:flex;justify-content:space-between;margin-bottom:6px;">
                  <strong>${bt.label}</strong>
                  <span style="font-size:12px;color:var(--text-muted)">占比 ${pct}%</span>
                </div>
                <div class="progress-bar" style="margin-bottom:8px;"><div class="progress-fill" style="width:${pct}%"></div></div>
                <div style="font-size:12.5px;color:var(--text-muted);display:flex;justify-content:space-between;">
                  <span>应收：${store.formatMoney(bt.ar)}</span>
                  <span>应付：${store.formatMoney(bt.ap)}</span>
                </div>
              </div>
            `;
          })
          .join("")}
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <div class="card-title-group">
          <span class="card-title">④ 往来账龄与对账差异明细</span>
          <span class="tag ${varianceItems.length ? "tag-warn" : "tag-green"}">${varianceItems.length ? `${varianceItems.length} 笔有差异` : "往来一致"}</span>
        </div>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>往来单位</th>
              <th>性质</th>
              <th>业务日 / 到期日</th>
              <th>账龄区间</th>
              <th style="text-align:right">我方未清余额</th>
              <th style="text-align:right">对方对账余额</th>
              <th style="text-align:right">差异额</th>
              <th>状态</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            ${
              enriched.length
                ? enriched
                    .map(
                      (i) => `
                  <tr>
                    <td><strong>${store.escapeHtml(store.maskText(i.partner, "name"))}</strong><div style="font-size:11.5px;color:var(--text-light)">${store.escapeHtml(i.note || "")}</div></td>
                    <td><span class="tag ${i.type === "receivable" ? "tag-green" : "tag-info"}">${i.type === "receivable" ? "应收" : "应付"}</span></td>
                    <td>${i.bizDate}<div style="font-size:11.5px;color:${i.overdueDays > 0 && i.unpaid > 0 ? "var(--danger)" : "var(--text-light)"}">到期 ${i.dueDate}${i.overdueDays > 0 && i.unpaid > 0 ? ` (逾期${i.overdueDays}天)` : ""}</div></td>
                    <td>${i.bucket} (${i.ageDays}天)</td>
                    <td class="num">${store.formatMoney(i.unpaid)}</td>
                    <td class="num">${store.formatMoney(i.partnerReportedBalance)}</td>
                    <td class="num ${Math.abs(i.variance) > 0.01 ? "expense" : ""}">${store.formatMoney(i.variance)}</td>
                    <td><span class="tag ${i.unpaid <= 0.01 ? "tag-green" : Math.abs(i.variance) > 0.01 ? "tag-danger" : i.overdueDays > 0 ? "tag-warn" : "tag-green"}">${i.unpaid <= 0.01 ? "已结清" : Math.abs(i.variance) > 0.01 ? "存在差异" : i.overdueDays > 0 ? "已逾期" : "正常"}</span></td>
                    <td style="white-space:nowrap;">
                      ${
                        store.canWrite()
                          ? `<button class="btn-secondary btn-xs" data-part-settle="${i.id}">分期核销</button>
                             <button class="btn-danger-outline btn-xs" data-del-aging="${i.id}">删除</button>`
                          : `<span style="color:var(--text-light)">只读</span>`
                      }
                    </td>
                  </tr>
                `
                    )
                    .join("")
                : `<tr><td colspan="9" class="empty-state">暂无往来账龄数据</td></tr>`
            }
          </tbody>
        </table>
      </div>
    </div>
  `;

  document.getElementById("agingAsOfInput").addEventListener("change", (ev) => {
    if (!ev.target.value) return;
    store.update((s) => {
      s.agingAsOfDate = ev.target.value;
    });
  });

  container.querySelectorAll("[data-part-settle]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.getAttribute("data-part-settle");
      const item = enriched.find((x) => x.id === id);
      if (!item) return;
      const acctOpts = state.accounts.map((a) => `<option value="${store.escapeHtml(a.name)}">${store.escapeHtml(a.name)}</option>`).join("");
      ctx.openModal(`分期收付款核销 · ${item.partner}`, `
        <form id="partSettleForm" class="form-grid">
          <div class="form-field span-2">
            <label>当前我方未清余额：${store.formatMoney(item.unpaid)}</label>
          </div>
          <div class="form-field"><label>本次核销金额（元）</label><input class="input" name="amount" type="number" step="0.01" min="0.01" max="${item.unpaid > 0 ? item.unpaid : 99999999}" value="${item.unpaid}" required /></div>
          <div class="form-field"><label>收付款日期</label><input class="input" name="date" type="date" value="${store.getTodayStr()}" required /></div>
          <div class="form-field"><label>同步入账资金账户</label><select class="input" name="account">${acctOpts}</select></div>
          <div class="form-field" style="justify-content:flex-end;">
            <label class="switch-row" style="padding:8px 12px;">
              <span>同步生成台账流水</span>
              <input type="checkbox" class="toggle" name="syncLedger" checked />
            </label>
          </div>
          <div class="form-field span-2"><button class="btn-primary full-width" type="submit">确认核销</button></div>
        </form>
      `, (body, close) => {
        body.querySelector("#partSettleForm").addEventListener("submit", (ev) => {
          ev.preventDefault();
          const fd = new FormData(ev.target);
          const amt = Number(fd.get("amount"));
          const sync = fd.get("syncLedger") === "on";
          const date = String(fd.get("date"));
          store.update((s) => {
            const target = s.agingItems.find((x) => x.id === id);
            if (!target) return;
            target.paidAmount = Number((target.paidAmount + amt).toFixed(2));
            target.partnerReportedBalance = Math.max(0, Number((target.partnerReportedBalance - amt).toFixed(2)));
            if (target.contractAmount - target.paidAmount <= 0.01) {
              target.note = (target.note ? target.note + " · " : "") + "已结清";
            }
            if (sync) {
              s.ledgerEntries.unshift({
                id: "L-" + Date.now(),
                date,
                serialNo: "HX" + Date.now().toString().slice(-8),
                direction: target.type === "receivable" ? "income" : "expense",
                category: target.type === "receivable" ? "应收回款" : "应付结算",
                counterparty: target.partner,
                summary: `往来核销：${target.partner}`,
                amount: amt,
                account: fd.get("account"),
                reconciled: false
              });
            }
          }, "往来分期核销", `${item.partner} 核销 ¥${amt}`);
          close();
          ctx.toast(`已核销 ¥${amt}${sync ? "，并同步写入台账流水" : ""}`);
        });
      });
    });
  });

  container.querySelectorAll("[data-del-aging]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.getAttribute("data-del-aging");
      store.update((s) => {
        s.agingItems = s.agingItems.filter((x) => x.id !== id);
      }, "删除往来单据", `删除往来单据 ${id}`);
      ctx.toast("已删除该往来单据");
    });
  });

  document.getElementById("agingAddBtn").addEventListener("click", () => {
    if (!store.canWrite()) return ctx.toast("只读角色无操作权限", "danger");
    ctx.openModal("新增应收/应付往来单据", `
      <form id="agingAddForm" class="form-grid">
        <div class="form-field"><label>往来单位</label><input class="input" name="partner" required /></div>
        <div class="form-field"><label>往来性质</label><select class="input" name="type"><option value="receivable">应收账款</option><option value="payable">应付账款</option></select></div>
        <div class="form-field"><label>业务发生日期</label><input class="input" name="bizDate" type="date" value="${store.getTodayStr()}" required /></div>
        <div class="form-field"><label>约定到期日</label><input class="input" name="dueDate" type="date" value="${store.getTodayStr()}" required /></div>
        <div class="form-field"><label>合同/单据总额</label><input class="input" name="contractAmount" type="number" step="0.01" min="0.01" required /></div>
        <div class="form-field"><label>已收/已付金额</label><input class="input" name="paidAmount" type="number" step="0.01" value="0" required /></div>
        <div class="form-field"><label>对方对账余额（用于核查差异）</label><input class="input" name="partnerReportedBalance" type="number" step="0.01" required /></div>
        <div class="form-field"><label>备注</label><input class="input" name="note" /></div>
        <div class="form-field span-2"><button class="btn-primary full-width" type="submit">保存往来单据</button></div>
      </form>
    `, (modalEl, close) => {
      modalEl.querySelector("#agingAddForm").addEventListener("submit", (ev) => {
        ev.preventDefault();
        const fd = new FormData(ev.target);
        store.update((s) => {
          s.agingItems.unshift({
            id: "AG-" + Date.now(),
            partner: fd.get("partner"),
            type: fd.get("type"),
            bizDate: fd.get("bizDate"),
            dueDate: fd.get("dueDate"),
            contractAmount: Number(fd.get("contractAmount")),
            paidAmount: Number(fd.get("paidAmount")),
            partnerReportedBalance: Number(fd.get("partnerReportedBalance")),
            note: fd.get("note") || ""
          });
        }, "新增往来单据", `新增 ${fd.get("partner")}`);
        close();
        ctx.toast("已保存往来单据");
      });
    });
  });

  document.getElementById("agingPrintBtn").addEventListener("click", () => window.print());

  document.getElementById("agingExportBtn").addEventListener("click", async () => {
    const fmt = await window.ExcelHelper.exportWorkbook(
      "账龄差异分析表",
      "账龄差异",
      ["往来单位", "性质", "业务日", "到期日", "账龄区间", "我方未清余额", "对方对账余额", "差异额", "逾期天数"],
      enriched.map((i) => [
        store.maskText(i.partner, "name"),
        i.type === "receivable" ? "应收" : "应付",
        i.bizDate,
        i.dueDate,
        i.bucket,
        i.unpaid,
        i.partnerReportedBalance,
        i.variance,
        i.overdueDays
      ])
    );
    ctx.toast(`已导出账龄差异表（.${fmt}）`);
  });
};
