window.LedgerModules = window.LedgerModules || {};

window.LedgerModules.masking = function renderMasking(container, ctx) {
  const { state, store } = ctx;
  const s = state.settings;

  container.innerHTML = `
    <div class="action-banner">
      <div class="action-banner-info">
        <div class="action-banner-title">当前模块：数据脱敏（隐私保护模式）</div>
        <div class="action-banner-sub">开启后，演示汇报或截图分享时自动隐藏往来单位名称、银行卡号及敏感金额</div>
      </div>
      <div class="action-banner-buttons">
        <button class="btn-banner-white" id="maskToggleMasterBtn">${s.maskingEnabled ? "🔓 一键关闭脱敏" : "👁 一键开启全局脱敏"}</button>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-header">
          <div class="card-title-group">
            <span class="card-title">脱敏规则开关</span>
            <span class="tag ${s.maskingEnabled ? "tag-warn" : "tag-green"}">${s.maskingEnabled ? "脱敏生效中" : "明文展示"}</span>
          </div>
        </div>
        <div style="display:flex;flex-direction:column;gap:10px;">
          <label class="switch-row">
            <div><strong>全局数据脱敏总开关</strong><div style="font-size:12px;color:var(--text-muted)">控制工作台界面与导出报表脱敏</div></div>
            <input type="checkbox" class="toggle" id="chkMaskMaster" ${s.maskingEnabled ? "checked" : ""} />
          </label>
          <label class="switch-row">
            <div><strong>往来单位 / 个人姓名脱敏</strong><div style="font-size:12px;color:var(--text-muted)">如「星辰科技有限公司」→「星****司」</div></div>
            <input type="checkbox" class="toggle" id="chkMaskNames" ${s.maskNames ? "checked" : ""} />
          </label>
          <label class="switch-row">
            <div><strong>银行卡号 / 账户脱敏</strong><div style="font-size:12px;color:var(--text-muted)">如「招商银行尾号8821」→「招商****8821」</div></div>
            <input type="checkbox" class="toggle" id="chkMaskAccounts" ${s.maskAccounts ? "checked" : ""} />
          </label>
          <label class="switch-row">
            <div><strong>金额隐藏打码（演示模式）</strong><div style="font-size:12px;color:var(--text-muted)">将所有金额显示为 ¥ ***,***.**</div></div>
            <input type="checkbox" class="toggle" id="chkMaskAmounts" ${s.maskAmounts ? "checked" : ""} />
          </label>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div class="card-title-group">
            <span class="card-title">实时脱敏效果预览</span>
            <span class="tag tag-info">所见即所得</span>
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>字段类型</th><th>原始示例</th><th>当前显示效果</th></tr></thead>
            <tbody>
              <tr><td>往来客户</td><td>星辰科技有限公司</td><td><strong>${store.escapeHtml(store.maskText("星辰科技有限公司", "name"))}</strong></td></tr>
              <tr><td>收款账户</td><td>招商银行尾号8821</td><td><strong>${store.escapeHtml(store.maskText("招商银行尾号8821", "account"))}</strong></td></tr>
              <tr><td>交易金额</td><td>¥68,000.00</td><td><strong>${store.formatMoney(68000)}</strong></td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  const bindToggle = (id, key, label) => {
    document.getElementById(id).addEventListener("change", (ev) => {
      if (!store.canWrite()) {
        ev.target.checked = !ev.target.checked;
        return ctx.toast("只读角色无权更改脱敏设置", "danger");
      }
      store.update((st) => {
        st.settings[key] = ev.target.checked;
      }, "调整脱敏规则", `${label}: ${ev.target.checked ? "开启" : "关闭"}`);
    });
  };

  bindToggle("chkMaskMaster", "maskingEnabled", "全局脱敏");
  bindToggle("chkMaskNames", "maskNames", "姓名脱敏");
  bindToggle("chkMaskAccounts", "maskAccounts", "账户脱敏");
  bindToggle("chkMaskAmounts", "maskAmounts", "金额打码");

  document.getElementById("maskToggleMasterBtn").addEventListener("click", () => {
    if (!store.canWrite()) return ctx.toast("只读角色无权操作", "danger");
    store.update((st) => {
      st.settings.maskingEnabled = !st.settings.maskingEnabled;
    }, "切换全局脱敏", s.maskingEnabled ? "关闭脱敏" : "开启脱敏");
    ctx.toast(s.maskingEnabled ? "已关闭全局脱敏" : "已开启全局脱敏保护");
  });
};

window.LedgerModules.permissions = function renderPermissions(container, ctx) {
  const { state, store } = ctx;
  const s = state.settings;
  const roles = [
    { key: "admin", name: "管理员（全部权限）", desc: "可记账、对账、结账、修改预警规则、执行数据清空与权限管理" },
    { key: "bookkeeper", name: "记账员（业务录入）", desc: "可日常记账、导入对账、发票查重与往来核销，不可清空账套或修改PIN" },
    { key: "viewer", name: "只读访客（审阅模式）", desc: "仅可查看看板与报表、导出数据，禁止任何新增/修改/删除操作" }
  ];

  container.innerHTML = `
    <div class="action-banner">
      <div class="action-banner-info">
        <div class="action-banner-title">当前模块：权限管控与锁屏保护</div>
        <div class="action-banner-sub">切换角色权限模拟、配置本地锁屏 PIN 码，并记录全部敏感操作审计日志</div>
      </div>
      <div class="action-banner-buttons">
        <button class="btn-banner-white" id="permLockNowBtn">🔒 立即锁定工作台</button>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-header">
          <div class="card-title-group">
            <span class="card-title">角色权限矩阵</span>
            <span class="tag tag-green">当前：${roles.find((r) => r.key === s.role)?.name.split("（")[0]}</span>
          </div>
        </div>
        <div style="display:flex;flex-direction:column;gap:10px;">
          ${roles
            .map(
              (r) => `
            <div class="switch-row" style="border-color:${s.role === r.key ? "var(--green-700)" : "rgba(255,255,255,0.8)"};background:${s.role === r.key ? "var(--green-50)" : "rgba(255,255,255,0.62)"};">
              <div>
                <strong>${r.name}</strong>
                <div style="font-size:12px;color:var(--text-muted);margin-top:2px;">${r.desc}</div>
              </div>
              <button class="${s.role === r.key ? "btn-primary" : "btn-secondary"} btn-xs" data-set-role="${r.key}">
                ${s.role === r.key ? "当前角色" : "切换"}
              </button>
            </div>
          `
            )
            .join("")}
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div class="card-title-group">
            <span class="card-title">PIN 锁屏密码设置</span>
            <span class="tag ${s.lockEnabled ? "tag-green" : "tag-info"}">${s.lockEnabled ? "启动锁屏已启用" : "未强制锁屏"}</span>
          </div>
        </div>
        <form id="pinForm" class="form-grid">
          <div class="form-field span-2">
            <label>修改解锁 PIN 码（4-8位数字/字符，留空则不修改）</label>
            <input class="input" name="pinCode" type="password" value="" placeholder="已加密存储，仅保存 SHA-256 摘要" minlength="4" maxlength="8" />
          </div>
          <div class="form-field span-2">
            <label class="switch-row">
              <span>打开页面时自动要求 PIN 解锁</span>
              <input type="checkbox" class="toggle" name="lockEnabled" ${s.lockEnabled ? "checked" : ""} />
            </label>
          </div>
          <div class="form-field span-2">
            <button class="btn-primary full-width" type="submit">保存安全策略</button>
          </div>
        </form>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <div class="card-title-group">
          <span class="card-title">操作审计日志</span>
          <span class="tag tag-info">最近 ${state.auditLogs.length} 条</span>
        </div>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>时间</th><th>操作人</th><th>操作动作</th><th>详情</th></tr></thead>
          <tbody>
            ${state.auditLogs
              .slice(0, 20)
              .map(
                (l) => `<tr><td>${store.escapeHtml(l.time)}</td><td>${store.escapeHtml(l.actor)}</td><td><strong>${store.escapeHtml(l.action)}</strong></td><td>${store.escapeHtml(l.detail)}</td></tr>`
              )
              .join("")}
          </tbody>
        </table>
      </div>
    </div>
  `;

  container.querySelectorAll("[data-set-role]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const role = btn.getAttribute("data-set-role");
      store.update((st) => {
        st.settings.role = role;
      }, "切换操作角色", `切换为 ${role}`);
      ctx.toast(`已切换角色：${role}`);
    });
  });

  document.getElementById("pinForm").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    if (!store.canAdmin()) return ctx.toast("仅管理员可修改 PIN 安全策略", "danger");
    const fd = new FormData(ev.target);
    const nextPin = String(fd.get("pinCode") || "").trim();
    if (nextPin && (nextPin.length < 4 || nextPin.length > 8)) {
      return ctx.toast("PIN 长度需为 4-8 位", "warn");
    }
    if (nextPin) await store.setPin(nextPin);
    store.update((st) => {
      st.settings.lockEnabled = fd.get("lockEnabled") === "on";
    }, "更新安全策略", nextPin ? "更新 PIN 摘要与锁屏策略" : "更新锁屏策略（PIN 未变更）");
    ctx.toast(nextPin ? "安全策略已更新，新 PIN 已加密保存" : "锁屏策略已更新");
  });

  document.getElementById("permLockNowBtn").addEventListener("click", () => ctx.lockScreen());
};

window.LedgerModules.maintenance = function renderMaintenance(container, ctx) {
  const { state, store } = ctx;
  const s = state.settings;
  const diskStatus = store.getDiskStatus();

  container.innerHTML = `
    <div class="action-banner">
      <div class="action-banner-info">
        <div class="action-banner-title">当前模块：数据维护与本地硬盘落盘</div>
        <div class="action-banner-sub">每次操作自动落盘写入本地硬盘 data/ledger.json，并支持 JSON 手动备份与清空重建</div>
      </div>
      <div class="action-banner-buttons">
        <button class="btn-banner-white" id="maintSyncDiskBtn">💾 立即同步落盘</button>
        <button class="btn-banner-outline" id="maintBackupJsonBtn">↓ 导出 JSON 备份</button>
        <button class="btn-banner-outline" id="maintRestoreJsonBtn">↑ 从 JSON 恢复</button>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-header">
          <div class="card-title-group">
            <span class="card-title">账套基础参数设置</span>
            <span class="tag ${diskStatus === "synced" ? "tag-green" : "tag-warn"}">${diskStatus === "synced" ? "硬盘已同步 data/ledger.json" : "仅浏览器本地缓存"}</span>
          </div>
        </div>
        <form id="ledgerSettingsForm" class="form-grid">
          <div class="form-field span-2">
            <label>账套名称</label>
            <input class="input" name="ledgerName" value="${store.escapeHtml(s.ledgerName)}" required />
          </div>
          <div class="form-field">
            <label>期初企业账面余额（元）</label>
            <input class="input" name="openingBookBalance" type="number" step="0.01" value="${s.openingBookBalance}" required />
          </div>
          <div class="form-field">
            <label>期初银行对账单余额（元）</label>
            <input class="input" name="openingBankBalance" type="number" step="0.01" value="${s.openingBankBalance}" required />
          </div>
          <div class="form-field span-2">
            <button class="btn-primary full-width" type="submit">保存账套基础设置</button>
          </div>
        </form>
      </div>

      <div class="card">
        <div class="card-header">
          <div class="card-title-group">
            <span class="card-title">数据容量与维护操作</span>
            <span class="tag tag-warn">谨慎操作</span>
          </div>
        </div>
        <div style="display:flex;flex-direction:column;gap:12px;">
          <div style="font-size:13px;color:var(--text-muted);line-height:1.7;">
            • 资金账户：<strong>${state.accounts.length}</strong> 个 &nbsp;|&nbsp; 台账流水：<strong>${state.ledgerEntries.length}</strong> 条<br />
            • 银行流水：<strong>${state.bankStatements.length}</strong> 条 &nbsp;|&nbsp; 发票记录：<strong>${state.invoices.length}</strong> 条 &nbsp;|&nbsp; 往来单据：<strong>${state.agingItems.length}</strong> 条
          </div>
          <div class="switch-row">
            <div><strong>恢复初始示例数据</strong><div style="font-size:12px;color:var(--text-muted)">用于体验全流程演示，覆盖当前数据</div></div>
            <button class="btn-secondary btn-xs" id="maintResetDemoBtn">恢复演示数据</button>
          </div>
          <div class="switch-row">
            <div><strong>清空全部业务数据（开启纯个人新账套）</strong><div style="font-size:12px;color:var(--text-muted)">清空所有演示记录，保留账户结构从零记账</div></div>
            <button class="btn-danger-outline btn-xs" id="maintClearAllBtn">清空业务数据</button>
          </div>
        </div>
      </div>
    </div>
  `;

  document.getElementById("maintSyncDiskBtn").addEventListener("click", async () => {
    const ok = await store.pushToDiskNow();
    ctx.toast(ok ? "已成功写入硬盘 data/ledger.json" : "当前未连接本地 Python 服务，已保存在浏览器缓存", ok ? "info" : "warn");
  });

  document.getElementById("ledgerSettingsForm").addEventListener("submit", (ev) => {
    ev.preventDefault();
    if (!store.canWrite()) return ctx.toast("只读角色无权修改账套参数", "danger");
    const fd = new FormData(ev.target);
    store.update((st) => {
      st.settings.ledgerName = String(fd.get("ledgerName")).trim();
      st.settings.openingBookBalance = Number(fd.get("openingBookBalance"));
      st.settings.openingBankBalance = Number(fd.get("openingBankBalance"));
    }, "更新账套参数", `修改账套 ${fd.get("ledgerName")}`);
    ctx.toast("账套参数已保存并落盘");
  });

  document.getElementById("maintBackupJsonBtn").addEventListener("click", () => {
    const json = JSON.stringify(state, null, 2);
    const blob = new Blob([json], { type: "application/json;charset=utf-8;" });
    window.ExcelHelper.downloadBlob(`财务台账备份_${state.selectedPeriod}.json`, blob);
    store.addLog("导出全量备份", "导出 JSON 全量账套文件");
    ctx.toast("已导出 JSON 全量备份");
  });

  document.getElementById("maintRestoreJsonBtn").addEventListener("click", () => {
    if (!store.canAdmin()) return ctx.toast("仅管理员可恢复全量备份", "danger");
    const input = document.getElementById("hiddenFileInput");
    input.value = "";
    input.onchange = async () => {
      const file = input.files && input.files[0];
      if (!file) return;
      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        if (!parsed || !Array.isArray(parsed.ledgerEntries)) {
          throw new Error("备份文件结构不正确");
        }
        store.replaceState(parsed);
        ctx.toast("成功恢复 JSON 备份并同步落盘");
      } catch (err) {
        ctx.toast("恢复失败：" + err.message, "danger");
      }
    };
    input.click();
  });

  document.getElementById("maintResetDemoBtn").addEventListener("click", () => {
    if (!store.canAdmin()) return ctx.toast("仅管理员可执行重置", "danger");
    store.resetToDemo();
    ctx.toast("已恢复初始示例数据");
  });

  document.getElementById("maintClearAllBtn").addEventListener("click", () => {
    if (!store.canAdmin()) return ctx.toast("仅管理员可执行清空", "danger");
    if (!confirm("确定要清空所有演示业务数据并从零开始记账吗？建议先导出 JSON 备份。")) return;
    store.clearBusinessData();
    ctx.toast("已清空业务数据，现在可以开始记录你自己的台账了");
  });
};
