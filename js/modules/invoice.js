window.LedgerModules = window.LedgerModules || {};

window.LedgerModules._calcInvoiceDupStats = function calcInvoiceDupStats(invoices) {
  const byExact = new Map();
  const byFuzzy = new Map();
  const exactIds = new Set();
  const fuzzyIds = new Set();

  invoices.forEach((inv) => {
    const code = String(inv.code || "").trim();
    const num = String(inv.number || "").trim();
    // 兼容数电票（无发票代码时按20位号码唯一识别）
    const exactKey = code ? `${code}#${num}` : `DE#${num}`;
    if (!byExact.has(exactKey)) byExact.set(exactKey, []);
    byExact.get(exactKey).push(inv.id);

    const fuzzyKey = `${String(inv.partner || "").trim()}#${String(inv.date || "").trim()}#${Number(inv.totalAmount || 0).toFixed(2)}`;
    if (!byFuzzy.has(fuzzyKey)) byFuzzy.set(fuzzyKey, []);
    byFuzzy.get(fuzzyKey).push(inv.id);
  });

  byExact.forEach((ids) => {
    if (ids.length > 1) ids.forEach((id) => exactIds.add(id));
  });
  byFuzzy.forEach((ids) => {
    if (ids.length > 1) {
      ids.forEach((id) => {
        if (!exactIds.has(id)) fuzzyIds.add(id);
      });
    }
  });

  return { exactIds, fuzzyIds };
};

window.LedgerModules._calcDuplicateInvoiceIds = function calcDuplicateInvoiceIds(invoices) {
  const { exactIds, fuzzyIds } = window.LedgerModules._calcInvoiceDupStats(invoices);
  return new Set([...exactIds, ...fuzzyIds]);
};

window.LedgerModules.invoice = function renderInvoice(container, ctx) {
  const { state, store } = ctx;
  const { exactIds, fuzzyIds } = window.LedgerModules._calcInvoiceDupStats(state.invoices);
  const allDupIds = new Set([...exactIds, ...fuzzyIds]);
  const inputSum = state.invoices.filter((i) => i.kind === "input").reduce((s, i) => s + i.totalAmount, 0);
  const outputSum = state.invoices.filter((i) => i.kind === "output").reduce((s, i) => s + i.totalAmount, 0);

  container.innerHTML = `
    <div class="action-banner">
      <div class="action-banner-info">
        <div class="action-banner-title">当前模块：③ 发票验重（兼容数电票）</div>
        <div class="action-banner-sub">支持纸票/数电票（无代码20位号码），提供「严格同号重复」与「同商户+同日+同金额模糊疑重」双层拦截</div>
      </div>
      <div class="action-banner-buttons">
        <button class="btn-banner-white" id="invAddBtn">＋ 登记发票</button>
        <button class="btn-banner-outline" id="invImportBtn">↑ 导入发票 CSV/Excel</button>
        <button class="btn-banner-outline" id="invCleanDupBtn">🧹 一键去重（保留首张）</button>
        <button class="btn-banner-outline" id="invExportBtn">↓ 导出 .xlsx</button>
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi-box">
        <div class="kpi-label">已登记发票总数</div>
        <div class="kpi-value">${state.invoices.length} 张</div>
        <div class="kpi-hint">含数电票 ${state.invoices.filter((i) => !i.code).length} 张 · 进项 ${state.invoices.filter((i) => i.kind === "input").length} / 销项 ${state.invoices.filter((i) => i.kind === "output").length}</div>
      </div>
      <div class="kpi-box">
        <div class="kpi-label">疑似重复发票</div>
        <div class="kpi-value ${allDupIds.size ? "danger" : "green"}">${allDupIds.size} 条</div>
        <div class="kpi-hint">严格重复 ${exactIds.size} · 模糊疑重 ${fuzzyIds.size}</div>
      </div>
      <div class="kpi-box">
        <div class="kpi-label">进项价税合计</div>
        <div class="kpi-value">${store.formatMoney(inputSum)}</div>
        <div class="kpi-hint">可用于进项抵扣/成本归集</div>
      </div>
      <div class="kpi-box">
        <div class="kpi-label">销项价税合计</div>
        <div class="kpi-value green">${store.formatMoney(outputSum)}</div>
        <div class="kpi-hint">已开具收入发票总额</div>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <div class="card-title-group">
          <span class="card-title">③ 发票台账与双层查重明细</span>
          <span class="tag ${allDupIds.size ? "tag-danger" : "tag-green"}">${allDupIds.size ? "存在疑重风险" : "验重通过"}</span>
        </div>
        <select class="input" id="invKindFilter">
          <option value="all">全部发票</option>
          <option value="dup">仅看严格/模糊疑重</option>
          <option value="input">进项发票</option>
          <option value="output">销项发票</option>
        </select>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>开票日期</th>
              <th>类型</th>
              <th>发票代码（数电票可空）</th>
              <th>发票号码</th>
              <th>开票/购方单位</th>
              <th style="text-align:right">税额</th>
              <th style="text-align:right">价税合计</th>
              <th>验重状态</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody id="invTbody"></tbody>
        </table>
      </div>
    </div>
  `;

  function renderRows() {
    const filter = document.getElementById("invKindFilter").value;
    const rows = state.invoices.filter((inv) => {
      if (filter === "dup") return allDupIds.has(inv.id);
      if (filter === "input" || filter === "output") return inv.kind === filter;
      return true;
    });
    const tbody = document.getElementById("invTbody");
    if (!rows.length) {
      tbody.innerHTML = `<tr><td colspan="9" class="empty-state">当前条件下暂无发票记录</td></tr>`;
      return;
    }
    tbody.innerHTML = rows
      .map((inv) => {
        const isExact = exactIds.has(inv.id);
        const isFuzzy = fuzzyIds.has(inv.id);
        const statusTag = isExact
          ? `<span class="tag tag-danger">⚠ 号码重复</span>`
          : isFuzzy
          ? `<span class="tag tag-warn">⚠ 同方同日同额</span>`
          : `<span class="tag tag-green">正常唯一</span>`;
        return `
          <tr style="${isExact ? "background:rgba(255,235,235,0.65);" : isFuzzy ? "background:rgba(255,246,230,0.65);" : ""}">
            <td>${store.escapeHtml(inv.date)}</td>
            <td><span class="tag ${inv.kind === "output" ? "tag-green" : "tag-info"}">${inv.kind === "output" ? "销项" : "进项"}</span></td>
            <td>${inv.code ? `<code>${store.escapeHtml(inv.code)}</code>` : `<span class="tag tag-info">数电票</span>`}</td>
            <td><code>${store.escapeHtml(inv.number)}</code></td>
            <td>${store.escapeHtml(store.maskText(inv.partner, "name"))}</td>
            <td class="num">${store.formatMoney(inv.taxAmount)}</td>
            <td class="num">${store.formatMoney(inv.totalAmount)}</td>
            <td>${statusTag}</td>
            <td>
              ${store.canWrite() ? `<button class="btn-danger-outline btn-xs" data-del-inv="${inv.id}">删除</button>` : `<span style="color:var(--text-light)">只读</span>`}
            </td>
          </tr>
        `;
      })
      .join("");

    tbody.querySelectorAll("[data-del-inv]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-del-inv");
        store.update((s) => {
          s.invoices = s.invoices.filter((x) => x.id !== id);
        }, "删除发票记录", `删除发票 ${id}`);
        ctx.toast("已删除发票记录");
      });
    });
  }

  renderRows();
  document.getElementById("invKindFilter").addEventListener("change", renderRows);

  document.getElementById("invCleanDupBtn").addEventListener("click", () => {
    if (!store.canWrite()) return ctx.toast("只读角色无操作权限", "danger");
    if (!exactIds.size) return ctx.toast("没有严格重复（同代码/号码）的发票需要自动清理", "warn");
    let removed = 0;
    store.update((s) => {
      const seen = new Set();
      s.invoices = s.invoices.filter((inv) => {
        const code = String(inv.code || "").trim();
        const num = String(inv.number || "").trim();
        const key = code ? `${code}#${num}` : `DE#${num}`;
        if (seen.has(key)) {
          removed++;
          return false;
        }
        seen.add(key);
        return true;
      });
    }, "发票一键去重", `自动清理 ${removed} 张重复发票`);
    ctx.toast(`已清理 ${removed} 张严格重复发票，保留首张记录`);
  });

  document.getElementById("invAddBtn").addEventListener("click", () => {
    if (!store.canWrite()) return ctx.toast("只读角色无操作权限", "danger");
    ctx.openModal("登记新发票（支持数电票 · 实时双层查重）", `
      <form id="invAddForm" class="form-grid">
        <div class="form-field"><label>开票日期</label><input class="input" name="date" type="date" value="${store.getTodayStr()}" required /></div>
        <div class="form-field"><label>发票类型</label><select class="input" name="kind"><option value="input">进项（收到）</option><option value="output">销项（开出）</option></select></div>
        <div class="form-field"><label>发票代码（数电票留空）</label><input class="input" name="code" placeholder="数电票无需填写" /></div>
        <div class="form-field"><label>发票号码（8位或20位数电号）</label><input class="input" name="number" placeholder="如 26312000000188429109" required /></div>
        <div class="form-field"><label>开票方/购方</label><input class="input" name="partner" required /></div>
        <div class="form-field"><label>税率（如 0.03 / 0.06 / 0.13）</label><input class="input" name="taxRate" type="number" step="0.01" value="0.03" required /></div>
        <div class="form-field span-2"><label>价税合计（元）</label><input class="input" name="totalAmount" type="number" step="0.01" min="0.01" required /></div>
        <div class="form-field span-2"><label>备注</label><input class="input" name="note" placeholder="可选" /></div>
        <div class="form-field span-2"><button class="btn-primary full-width" type="submit">校验并保存发票</button></div>
      </form>
    `, (modalEl, close) => {
      modalEl.querySelector("#invAddForm").addEventListener("submit", (ev) => {
        ev.preventDefault();
        const fd = new FormData(ev.target);
        const code = String(fd.get("code") || "").trim();
        const number = String(fd.get("number") || "").trim();
        const partner = String(fd.get("partner") || "").trim();
        const date = String(fd.get("date"));
        const total = Number(fd.get("totalAmount"));

        const exactMatch = state.invoices.some((i) =>
          code ? i.code === code && i.number === number : !i.code && i.number === number
        );
        if (exactMatch) {
          ctx.toast("⚠ 拦截警告：该发票号码已存在，禁止重复入账！", "danger");
          return;
        }
        const fuzzyMatch = state.invoices.some(
          (i) => i.partner === partner && i.date === date && Math.abs(i.totalAmount - total) < 0.01
        );
        const rate = Number(fd.get("taxRate"));
        const exTax = Number((total / (1 + rate)).toFixed(2));
        const tax = Number((total - exTax).toFixed(2));
        store.update((s) => {
          s.invoices.unshift({
            id: "INV-" + Date.now(),
            date,
            kind: fd.get("kind"),
            code,
            number,
            partner,
            taxRate: rate,
            amountExTax: exTax,
            taxAmount: tax,
            totalAmount: total,
            note: fd.get("note") || (code ? "" : "数电票")
          });
        }, "登记发票", `登记发票 ${number}`);
        close();
        ctx.toast(fuzzyMatch ? "已保存，但检测到「同单位同日同额」模糊疑重，请核查！" : "验重通过，已保存发票", fuzzyMatch ? "warn" : "info");
      });
    });
  });

  document.getElementById("invImportBtn").addEventListener("click", () => {
    if (!store.canWrite()) return ctx.toast("只读角色禁止导入", "danger");
    ctx.pickAndParseTable((rows) => {
      if (rows.length < 2) return ctx.toast("没有有效发票数据", "warn");
      let added = 0;
      store.update((s) => {
        for (let i = 1; i < rows.length; i++) {
          const r = rows[i];
          const total = Number(String(r[6] || r[5] || "").replace(/[,¥￥\s]/g, ""));
          if (!r[3] || !Number.isFinite(total)) continue;
          const rate = Number(r[5] || 0.03) || 0.03;
          const exTax = Number((total / (1 + rate)).toFixed(2));
          s.invoices.unshift({
            id: "INV-" + Date.now() + "-" + i,
            date: String(r[0] || store.getTodayStr()).slice(0, 10),
            kind: String(r[1] || "").includes("销") ? "output" : "input",
            code: String(r[2] || "").trim(),
            number: String(r[3]).trim(),
            partner: r[4] || "导入单位",
            taxRate: rate,
            amountExTax: exTax,
            taxAmount: Number((total - exTax).toFixed(2)),
            totalAmount: total,
            note: "批量导入"
          });
          added++;
        }
      }, "批量导入发票", `导入 ${added} 张发票`);
      ctx.toast(`导入 ${added} 张发票，已自动触发双层查重`);
    });
  });

  document.getElementById("invExportBtn").addEventListener("click", async () => {
    const fmt = await window.ExcelHelper.exportWorkbook(
      "发票验重台账",
      "发票明细",
      ["开票日期", "类型", "发票代码", "发票号码", "单位", "不含税金额", "税额", "价税合计", "验重状态"],
      state.invoices.map((i) => [
        i.date,
        i.kind === "output" ? "销项" : "进项",
        i.code || "数电票",
        i.number,
        store.maskText(i.partner, "name"),
        i.amountExTax,
        i.taxAmount,
        i.totalAmount,
        exactIds.has(i.id) ? "严格重复" : fuzzyIds.has(i.id) ? "模糊疑重" : "唯一"
      ])
    );
    ctx.toast(`已导出发票验重台账（.${fmt}）`);
  });
};
