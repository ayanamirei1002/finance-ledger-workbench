(function () {
  const store = window.LedgerStore;

  const MODULE_META = [
    { id: "home", title: "工作台首页", icon: "home" },
    { id: "reconcile", title: "① 对账", icon: "reconcile" },
    { id: "closing", title: "② 结账测算", icon: "closing" },
    { id: "invoice", title: "③ 发票验重", icon: "invoice" },
    { id: "aging", title: "④ 账龄差异", icon: "aging" },
    { id: "policy", title: "⑤ 政策预警", icon: "policy" },
    { id: "masking", title: "数据脱敏", icon: "masking" },
    { id: "permissions", title: "权限管控", icon: "permissions" },
    { id: "maintenance", title: "数据维护", icon: "maintenance" }
  ];

  // 支持通过 ?module=reconcile 直达指定模块（方便分享演示链接）
  const BOOT_MODULE = (() => {
    try {
      const m = new URLSearchParams(window.location.search).get("module");
      return m && MODULE_META.some((x) => x.id === m) ? m : "";
    } catch {
      return "";
    }
  })();
  let userNavigated = false;

  document.querySelectorAll("[data-icon]").forEach((el) => {
    const key = el.getAttribute("data-icon");
    el.innerHTML = window.AppIcons[key] || "";
  });

  function toast(message, level = "info") {
    const container = document.getElementById("toastContainer");
    const div = document.createElement("div");
    div.className = `toast ${level === "warn" ? "warn" : level === "danger" ? "danger" : ""}`;
    div.textContent = message;
    container.appendChild(div);
    setTimeout(() => div.remove(), 3400);
  }

  function openModal(title, html, onMount) {
    const backdrop = document.getElementById("modalBackdrop");
    document.getElementById("modalTitle").textContent = title;
    const body = document.getElementById("modalBody");
    body.innerHTML = html;
    backdrop.hidden = false;
    const close = () => {
      backdrop.hidden = true;
      body.innerHTML = "";
    };
    if (onMount) onMount(body, close);
  }

  document.getElementById("modalClose").addEventListener("click", () => {
    document.getElementById("modalBackdrop").hidden = true;
  });
  document.getElementById("modalBackdrop").addEventListener("click", (ev) => {
    if (ev.target.id === "modalBackdrop") ev.target.hidden = true;
  });

  function openQuickAddModal() {
    if (!store.canWrite()) return toast("当前为只读角色，无法新增流水", "danger");
    const state = store.getState();
    const acctOpts = state.accounts
      .map((a) => `<option value="${store.escapeHtml(a.name)}">${store.escapeHtml(a.name)}</option>`)
      .join("");
    openModal(
      "快速记一笔（同步更新账户余额与硬盘数据）",
      `
      <form id="quickAddForm" class="form-grid">
        <div class="form-field"><label>日期</label><input class="input" name="date" type="date" value="${store.getTodayStr()}" required /></div>
        <div class="form-field"><label>方向</label><select class="input" name="direction"><option value="expense">支出</option><option value="income">收入</option></select></div>
        <div class="form-field"><label>分类科目</label>
          <select class="input" name="category">
            <option value="主营业务收入">主营业务收入</option>
            <option value="销售回款">销售回款</option>
            <option value="工资薪金">工资薪金</option>
            <option value="办公与房租">办公与房租</option>
            <option value="薪酬社保">薪酬社保</option>
            <option value="税费缴纳">税费缴纳</option>
            <option value="云服务与软件">云服务与软件</option>
            <option value="差旅餐饮">差旅餐饮</option>
            <option value="其他收支">其他收支</option>
          </select>
        </div>
        <div class="form-field"><label>金额（元）</label><input class="input" name="amount" type="number" step="0.01" min="0.01" required /></div>
        <div class="form-field"><label>往来方 / 商户</label><input class="input" name="counterparty" placeholder="如：星辰科技 / 个人消费" required /></div>
        <div class="form-field"><label>资金账户</label><select class="input" name="account">${acctOpts}</select></div>
        <div class="form-field span-2"><label>摘要说明</label><input class="input" name="summary" placeholder="简要描述这笔收支" required /></div>
        <div class="form-field span-2"><button class="btn-primary full-width" type="submit">保存流水并落盘</button></div>
      </form>
      `,
      (body, close) => {
        body.querySelector("#quickAddForm").addEventListener("submit", (ev) => {
          ev.preventDefault();
          const fd = new FormData(ev.target);
          const date = String(fd.get("date"));
          store.update((s) => {
            s.ledgerEntries.unshift({
              id: "L-" + Date.now(),
              date,
              serialNo: "JZ" + Date.now().toString().slice(-8),
              direction: fd.get("direction"),
              category: fd.get("category"),
              counterparty: fd.get("counterparty"),
              summary: fd.get("summary"),
              amount: Number(fd.get("amount")),
              account: fd.get("account"),
              reconciled: false
            });
            s.selectedPeriod = date.slice(0, 7);
          }, "快速记账", `${fd.get("summary")} ¥${fd.get("amount")}`);
          close();
          toast("记账成功，账户余额已刷新并同步硬盘");
        });
      }
    );
  }

  function pickAndParseTable(callback) {
    const input = document.getElementById("hiddenFileInput");
    input.value = "";
    input.onchange = async () => {
      const file = input.files && input.files[0];
      if (!file) return;
      try {
        const rows = await window.ExcelHelper.parseTabularFile(file);
        callback(rows, file.name);
      } catch (err) {
        toast(err.message || "解析表格失败", "danger");
      }
    };
    input.click();
  }

  /**
   * 微信 / 支付宝 / 银行原表直导（自动识别编码与表头，预览确认后导入）
   */
  function openSmartImportModal(defaultTarget = "ledger") {
    if (!store.canWrite()) return toast("只读角色禁止导入", "danger");
    pickAndParseTable((rows, fileName) => {
      try {
        const detected = window.ExcelHelper.smartDetectStatement(rows);
        if (!detected.records.length) {
          return toast("已识别表头但未提取到有效金额行，请检查原表内容", "warn");
        }
        const state = store.getState();
        const acctOpts = state.accounts
          .map((a) => `<option value="${store.escapeHtml(a.name)}">${store.escapeHtml(a.name)}</option>`)
          .join("");
        const previewHtml = detected.records
          .slice(0, 5)
          .map(
            (r) => `
            <tr>
              <td>${store.escapeHtml(r.date)}</td>
              <td><span class="tag ${r.direction === "income" ? "tag-green" : r.direction === "transfer" ? "tag-info" : "tag-warn"}">${r.direction === "income" ? "收入" : r.direction === "transfer" ? "中性/互转" : "支出"}</span></td>
              <td>${store.escapeHtml(r.counterparty)}</td>
              <td>${store.escapeHtml(r.summary)}</td>
              <td class="num">${store.formatMoney(r.amount)}</td>
            </tr>`
          )
          .join("");

        openModal(
          `原表智能直导 · ${fileName}`,
          `
          <div style="display:flex;flex-direction:column;gap:12px;">
            <div class="switch-row">
              <div>
                <strong>自动识别格式：<span style="color:var(--green-700)">${detected.detectedSource}</span></strong>
                <div style="font-size:12px;color:var(--text-muted)">已自动跳过前 ${detected.headerRowIndex - 1} 行说明文字，共解析出 <b>${detected.records.length}</b> 笔有效流水</div>
              </div>
              <span class="tag tag-green">GBK / UTF-8 自适应</span>
            </div>

            <form id="smartImportConfirmForm" class="form-grid">
              <div class="form-field">
                <label>导入目标模块</label>
                <select class="input" name="target">
                  <option value="ledger" ${defaultTarget === "ledger" ? "selected" : ""}>导入企业/个人台账流水</option>
                  <option value="bank" ${defaultTarget === "bank" ? "selected" : ""}>导入银行/第三方对账单（用于①对账）</option>
                </select>
              </div>
              <div class="form-field">
                <label>归属资金账户（原表未指定时使用）</label>
                <select class="input" name="account">${acctOpts}</select>
              </div>
              <div class="form-field span-2">
                <label>前 5 笔解析预览</label>
                <div class="table-wrap">
                  <table>
                    <thead><tr><th>日期</th><th>方向</th><th>对方</th><th>摘要</th><th style="text-align:right">金额</th></tr></thead>
                    <tbody>${previewHtml}</tbody>
                  </table>
                </div>
              </div>
              <div class="form-field span-2">
                <button class="btn-primary full-width" type="submit">确认导入全部 ${detected.records.length} 笔流水</button>
              </div>
            </form>
          </div>
          `,
          (body, close) => {
            // 智能默认匹配账户
            const acctSel = body.querySelector('select[name="account"]');
            if (detected.detectedSource.includes("微信")) {
              const wxIdx = Array.from(acctSel.options).findIndex((o) => o.value.includes("微信"));
              if (wxIdx >= 0) acctSel.selectedIndex = wxIdx;
            } else if (detected.detectedSource.includes("支付宝")) {
              const aliIdx = Array.from(acctSel.options).findIndex((o) => o.value.includes("支付宝"));
              if (aliIdx >= 0) acctSel.selectedIndex = aliIdx;
            }

            body.querySelector("#smartImportConfirmForm").addEventListener("submit", (ev) => {
              ev.preventDefault();
              const fd = new FormData(ev.target);
              const target = fd.get("target");
              const fallbackAcct = fd.get("account");

              store.update((s) => {
                if (target === "bank") {
                  detected.records.forEach((r, idx) => {
                    if (r.direction === "transfer") return;
                    s.bankStatements.unshift({
                      id: "B-" + Date.now() + "-" + idx,
                      date: r.date,
                      serialNo: r.serialNo,
                      direction: r.direction,
                      counterparty: r.counterparty,
                      summary: r.summary,
                      amount: r.amount,
                      account: fallbackAcct,
                      matchedLedgerId: null
                    });
                  });
                } else {
                  detected.records.forEach((r, idx) => {
                    s.ledgerEntries.unshift({
                      id: "L-" + Date.now() + "-" + idx,
                      date: r.date,
                      serialNo: r.serialNo,
                      direction: r.direction === "transfer" ? "expense" : r.direction,
                      category: r.category,
                      counterparty: r.counterparty,
                      summary: r.summary,
                      amount: r.amount,
                      account: fallbackAcct,
                      reconciled: false
                    });
                  });
                  if (detected.records[0]) {
                    s.selectedPeriod = detected.records[0].date.slice(0, 7);
                  }
                }
              }, "原表直导", `${detected.detectedSource} -> ${target === "bank" ? "对账单" : "台账"}（${detected.records.length} 笔）`);
              close();
              toast(`成功直导 ${detected.records.length} 笔流水！`);
            });
          }
        );
      } catch (err) {
        toast(err.message || "原表识别失败", "danger");
      }
    });
  }

  function navigate(moduleId) {
    userNavigated = true;
    store.update((s) => {
      s.currentModule = moduleId;
    });
    document.getElementById("sidebar").classList.remove("open");
  }

  function lockScreen() {
    document.getElementById("lockError").textContent = "";
    document.getElementById("lockPinInput").value = "";
    document.getElementById("lockOverlay").hidden = false;
  }

  function updateDiskBadge(mode) {
    const dot = document.getElementById("storageStatusDot");
    const txt = document.getElementById("storageStatusText");
    if (!dot || !txt) return;
    if (mode === "synced") {
      dot.classList.remove("warn");
      txt.textContent = "硬盘已落盘 data/ledger.json";
    } else if (mode === "local-only") {
      dot.classList.add("warn");
      txt.textContent = "仅浏览器缓存（启动服务可落盘）";
    } else if (mode === "error") {
      dot.classList.add("warn");
      txt.textContent = "硬盘同步异常（已保底本地缓存）";
    } else {
      txt.textContent = "正在连接本地存储...";
    }
  }

  function updateHeaderAndBadges(state) {
    const meta = MODULE_META.find((m) => m.id === state.currentModule) || MODULE_META[0];
    document.getElementById("topbarModuleTitle").textContent = meta.title;
    document.getElementById("topbarModuleIcon").innerHTML = window.AppIcons[meta.icon] || "";
    document.getElementById("ledgerBookLabel").textContent = state.settings.ledgerName;

    document.querySelectorAll(".nav-item[data-module]").forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-module") === state.currentModule);
    });

    const periodSelect = document.getElementById("globalPeriodSelect");
    const periods = store.getPeriods();
    periodSelect.innerHTML = periods
      .map((p) => `<option value="${p}" ${p === state.selectedPeriod ? "selected" : ""}>${p}</option>`)
      .join("");

    const maskPill = document.getElementById("topbarMaskPill");
    const maskText = document.getElementById("topbarMaskText");
    maskText.textContent = state.settings.maskingEnabled ? "脱敏：已开启" : "脱敏：关闭";
    maskPill.classList.toggle("active-warn", state.settings.maskingEnabled);

    const roleMap = { admin: "管理员", bookkeeper: "记账员", viewer: "只读访客" };
    document.getElementById("topbarRoleText").textContent = `角色：${roleMap[state.settings.role] || "管理员"}`;

    const recCount = state.bankStatements.filter((b) => !b.matchedLedgerId).length;
    const invCount = window.LedgerModules._calcDuplicateInvoiceIds
      ? window.LedgerModules._calcDuplicateInvoiceIds(state.invoices).size
      : 0;
    const polCount = window.LedgerModules._calcPolicyAlerts
      ? window.LedgerModules._calcPolicyAlerts(state).length
      : 0;

    const setBadge = (id, n) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.hidden = n <= 0;
      el.textContent = n;
    };
    setBadge("badge-reconcile", recCount);
    setBadge("badge-invoice", invCount);
    setBadge("badge-policy", polCount);
  }

  function render() {
    const state = store.getState();
    if (BOOT_MODULE && !userNavigated) state.currentModule = BOOT_MODULE;
    updateHeaderAndBadges(state);
    const main = document.getElementById("mainContent");
    const renderer = window.LedgerModules[state.currentModule] || window.LedgerModules.home;
    renderer(main, {
      state,
      store,
      navigate,
      toast,
      openModal,
      openQuickAddModal,
      openSmartImportModal,
      pickAndParseTable,
      lockScreen,
      render
    });
  }

  document.querySelectorAll(".nav-item[data-module]").forEach((btn) => {
    btn.addEventListener("click", () => navigate(btn.getAttribute("data-module")));
  });

  document.getElementById("btnPrevModule").addEventListener("click", () => {
    const cur = store.getState().currentModule;
    const idx = MODULE_META.findIndex((m) => m.id === cur);
    const prev = MODULE_META[(idx - 1 + MODULE_META.length) % MODULE_META.length];
    navigate(prev.id);
  });

  document.getElementById("btnNextModule").addEventListener("click", () => {
    const cur = store.getState().currentModule;
    const idx = MODULE_META.findIndex((m) => m.id === cur);
    const next = MODULE_META[(idx + 1) % MODULE_META.length];
    navigate(next.id);
  });

  document.getElementById("globalPeriodSelect").addEventListener("change", (ev) => {
    store.update((s) => {
      s.selectedPeriod = ev.target.value;
    });
  });

  document.getElementById("topbarMaskPill").addEventListener("click", () => navigate("masking"));
  document.getElementById("topbarRolePill").addEventListener("click", () => navigate("permissions"));
  document.getElementById("btnQuickRecord").addEventListener("click", openQuickAddModal);

  document.getElementById("mobileMenuBtn").addEventListener("click", () => {
    document.getElementById("sidebar").classList.toggle("open");
  });

  document.getElementById("btnUnlock").addEventListener("click", async () => {
    const input = document.getElementById("lockPinInput").value.trim();
    if (await store.verifyPin(input)) {
      document.getElementById("lockOverlay").hidden = true;
      toast("解锁成功");
    } else {
      document.getElementById("lockError").textContent = "PIN 码错误，请重试";
    }
  });

  // 键盘快捷键：N 快速记账，/ 聚焦搜索框，Esc 关闭弹窗
  document.addEventListener("keydown", (ev) => {
    const tag = (ev.target && ev.target.tagName) || "";
    const isTyping = ["INPUT", "TEXTAREA", "SELECT"].includes(tag);
    if (ev.key === "Escape") {
      document.getElementById("modalBackdrop").hidden = true;
      return;
    }
    if (isTyping) return;
    if (ev.key === "n" || ev.key === "N") {
      ev.preventDefault();
      openQuickAddModal();
    } else if (ev.key === "/") {
      const searchEl = document.getElementById("homeSearchInput");
      if (searchEl) {
        ev.preventDefault();
        searchEl.focus();
      }
    }
  });

  if (store.getState().settings.lockEnabled) {
    lockScreen();
  }

  store.onDiskStatus(updateDiskBadge);
  store.subscribe(render);
  render();
  store.initDiskPersistence();
})();
