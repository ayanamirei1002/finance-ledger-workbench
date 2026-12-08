(function () {
  const STORAGE_KEY = "my_finance_ledger_v2";
  const LEGACY_KEY = "my_finance_ledger_v1";

  function getTodayStr() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  function createSeedState() {
    const today = getTodayStr();
    const curYm = today.slice(0, 7);
    return {
      version: 2,
      currentModule: "home",
      selectedPeriod: "2026-12",
      selectedAccountFilter: "all",
      agingAsOfDate: today,
      settings: {
        ledgerName: "个人/工作室主账套",
        taxType: "small",
        openingBankBalance: 98000.0,
        openingBookBalance: 98000.0,
        maskingEnabled: false,
        maskNames: true,
        maskAccounts: true,
        maskAmounts: false,
        role: "admin",
        lockEnabled: false,
        pinHash: "41f2bb0786fe2d62cfd3b1b29fbe3924a9feba0e20fd0b8093602f1cb056294f",
        closingStatus: {}
      },
      accounts: [
        { id: "ACC-CMB", name: "招商银行尾号8821", type: "银行卡", initialBalance: 98000.0, accent: "#174c2e" },
        { id: "ACC-ALI", name: "支付宝账户", type: "支付宝", initialBalance: 22000.0, accent: "#1b6ec2" },
        { id: "ACC-WX", name: "微信零钱", type: "微信", initialBalance: 6000.0, accent: "#218c4f" },
        { id: "ACC-CASH", name: "现金备用金", type: "现金", initialBalance: 3000.0, accent: "#8c6221" }
      ],
      policyConfig: {
        singleExpenseAlert: 30000,
        quarterlyTaxFreeLimit: 300000,
        overdueDaysAlert: 30,
        minCashReserve: 50000,
        invoiceStaleDays: 90,
        momExpenseSpikePct: 30,
        rulesEnabled: {
          taxFree: true,
          singleExpense: true,
          invoiceStale: true,
          overdue: true,
          cashReserve: true,
          momSpike: true
        }
      },
      ledgerEntries: [
        { id: "L-001", date: "2026-10-15", serialNo: "JZ2026101501", direction: "income", category: "主营业务收入", counterparty: "星辰科技有限公司", summary: "项目立项定金", amount: 82000.0, account: "招商银行尾号8821", reconciled: true },
        { id: "L-002", date: "2026-11-05", serialNo: "JZ2026110502", direction: "income", category: "主营业务收入", counterparty: "华云数智股份", summary: "11月顾问服务费", amount: 95000.0, account: "招商银行尾号8821", reconciled: true },
        { id: "L-003", date: "2026-11-20", serialNo: "JZ2026112001", direction: "expense", category: "采购成本", counterparty: "云鼎供应链", summary: "硬件采购首付款", amount: 5000.0, account: "招商银行尾号8821", reconciled: true },
        { id: "L-004", date: "2026-11-25", serialNo: "JZ2026112501", direction: "expense", category: "薪酬社保", counterparty: "代发工资专户", summary: "11月工资与社保", amount: 24500.0, account: "招商银行尾号8821", reconciled: true },
        { id: "L-005", date: "2026-12-02", serialNo: "JZ2026120201", direction: "income", category: "主营业务收入", counterparty: "星辰科技有限公司", summary: "技术服务回款（一期）", amount: 68000.0, account: "招商银行尾号8821", reconciled: true },
        { id: "L-006", date: "2026-12-03", serialNo: "JZ2026120302", direction: "expense", category: "办公与房租", counterparty: "远景物业管理处", summary: "12月工作室租金与物业费", amount: 8500.0, account: "招商银行尾号8821", reconciled: true },
        { id: "L-007", date: "2026-12-04", serialNo: "JZ2026120403", direction: "expense", category: "税费缴纳", counterparty: "国家税务总局", summary: "第三季度税费缴纳", amount: 17153.41, account: "招商银行尾号8821", reconciled: true },
        { id: "L-008", date: "2026-12-06", serialNo: "JZ2026120605", direction: "expense", category: "薪酬社保", counterparty: "代发工资专户", summary: "12月工资与社保发放", amount: 43922.81, account: "招商银行尾号8821", reconciled: true },
        { id: "L-009", date: "2026-12-06", serialNo: "JZ2026120604", direction: "income", category: "销售回款", counterparty: "明远商贸集团", summary: "产品定制款尾款", amount: 47007.26, account: "招商银行尾号8821", reconciled: true },
        { id: "L-010", date: "2026-12-28", serialNo: "JZ2026122801", direction: "income", category: "销售回款", counterparty: "恒信文化传媒", summary: "项目预付款（银行尚未到账）", amount: 15000.0, account: "招商银行尾号8821", reconciled: false },
        { id: "L-011", date: "2026-12-30", serialNo: "JZ2026123001", direction: "expense", category: "采购成本", counterparty: "华印面料供应商", summary: "面料采购预付（银行尚未扣款）", amount: 12000.0, account: "招商银行尾号8821", reconciled: false },
        { id: "L-012", date: "2026-11-22", serialNo: "JZ2026112202", direction: "expense", category: "云服务与软件", counterparty: "阿里云计算", summary: "年度服务器续费", amount: 12800.0, account: "支付宝账户", reconciled: true },
        { id: "L-013", date: "2026-12-08", serialNo: "JZ2026120806", direction: "expense", category: "云服务与软件", counterparty: "阿里云计算", summary: "云服务与存储续费", amount: 6800.0, account: "支付宝账户", reconciled: true },
        { id: "L-014", date: "2026-12-07", serialNo: "JZ2026120701", direction: "expense", category: "差旅餐饮", counterparty: "瑞幸咖啡 / 滴滴出行", summary: "商务接待与市内交通", amount: 386.5, account: "微信零钱", reconciled: true },
        { id: "L-015", date: "2026-12-10", serialNo: "JZ2026121001", direction: "expense", category: "差旅餐饮", counterparty: "滴滴出行", summary: "市内交通月结", amount: 1200.0, account: "微信零钱", reconciled: true },
        { id: "L-016", date: "2026-12-12", serialNo: "JZ2026121201", direction: "expense", category: "办公与房租", counterparty: "晨光文具", summary: "办公用品采购", amount: 1500.0, account: "现金备用金", reconciled: true }
      ],
      bankStatements: [
        { id: "B-001", date: "2026-10-15", serialNo: "SK2026101577", direction: "income", counterparty: "星辰科技有限公司", summary: "项目立项定金", amount: 82000.0, account: "招商银行尾号8821", matchedLedgerId: "L-001" },
        { id: "B-002", date: "2026-11-05", serialNo: "SK2026110561", direction: "income", counterparty: "华云数智股份", summary: "顾问服务费", amount: 95000.0, account: "招商银行尾号8821", matchedLedgerId: "L-002" },
        { id: "B-003", date: "2026-11-20", serialNo: "SK2026112034", direction: "expense", counterparty: "云鼎供应链", summary: "硬件采购首付款", amount: 5000.0, account: "招商银行尾号8821", matchedLedgerId: "L-003" },
        { id: "B-004", date: "2026-11-25", serialNo: "SK2026112590", direction: "expense", counterparty: "代发工资专户", summary: "工资发放", amount: 24500.0, account: "招商银行尾号8821", matchedLedgerId: "L-004" },
        { id: "B-005", date: "2026-12-02", serialNo: "SK2026120288", direction: "income", counterparty: "星辰科技有限公司", summary: "技术服务回款", amount: 68000.0, account: "招商银行尾号8821", matchedLedgerId: "L-005" },
        { id: "B-006", date: "2026-12-03", serialNo: "FK2026120319", direction: "expense", counterparty: "远景物业管理处", summary: "12月房租物业", amount: 8500.0, account: "招商银行尾号8821", matchedLedgerId: "L-006" },
        { id: "B-007", date: "2026-12-03", serialNo: "SK2026852944", direction: "expense", counterparty: "税务扣款专户", summary: "第三季度税费缴纳", amount: 17153.41, account: "招商银行尾号8821", matchedLedgerId: "L-007" },
        { id: "B-008", date: "2026-12-06", serialNo: "SK2026115273", direction: "expense", counterparty: "代发工资专户", summary: "工资发放", amount: 43922.81, account: "招商银行尾号8821", matchedLedgerId: "L-008" },
        { id: "B-009", date: "2026-12-06", serialNo: "SK2026497665", direction: "income", counterparty: "明远商贸集团", summary: "销售回款", amount: 47007.26, account: "招商银行尾号8821", matchedLedgerId: "L-009" },
        { id: "B-010", date: "2026-12-16", serialNo: "SK2026121644", direction: "income", counterparty: "方正印务有限公司", summary: "货款预付（企业未入账）", amount: 8000.0, account: "招商银行尾号8821", matchedLedgerId: null },
        { id: "B-011", date: "2026-12-31", serialNo: "SK2026123108", direction: "expense", counterparty: "招商银行", summary: "账户管理费与网银服务费（企业未入账）", amount: 320.0, account: "招商银行尾号8821", matchedLedgerId: null }
      ],
      invoices: [
        { id: "INV-01", code: "031002600111", number: "88412001", date: "2026-12-02", kind: "output", partner: "星辰科技有限公司", amountExTax: 67326.73, taxRate: 0.01, taxAmount: 673.27, totalAmount: 68000.0, note: "正常销项（小规模1%征收率）" },
        { id: "INV-02", code: "031002600111", number: "88412002", date: "2026-12-03", kind: "input", partner: "远景物业管理处", amountExTax: 7798.17, taxRate: 0.09, taxAmount: 701.83, totalAmount: 8500.0, note: "房租专票（9%）" },
        { id: "INV-03", code: "031002600111", number: "88412002", date: "2026-12-03", kind: "input", partner: "远景物业管理处", amountExTax: 7798.17, taxRate: 0.09, taxAmount: 701.83, totalAmount: 8500.0, note: "同一号码二次报销（严格重复）" },
        { id: "INV-04", code: "", number: "26312000000188429103", date: "2026-11-22", kind: "input", partner: "阿里云计算有限公司", amountExTax: 12075.47, taxRate: 0.06, taxAmount: 724.53, totalAmount: 12800.0, note: "数电专票（无发票代码，20位号码）" },
        { id: "INV-05", code: "031002600315", number: "10938472", date: "2026-08-19", kind: "input", partner: "京东企业购", amountExTax: 4247.79, taxRate: 0.13, taxAmount: 552.21, totalAmount: 4800.0, note: "办公设备采购（超90天未认证）" },
        { id: "INV-06", code: "031002600420", number: "55678123", date: "2026-12-20", kind: "input", partner: "云鼎供应链", amountExTax: 4424.78, taxRate: 0.13, taxAmount: 575.22, totalAmount: 5000.0, note: "硬件采购（首次报送）" },
        { id: "INV-07", code: "031002600421", number: "55678199", date: "2026-12-20", kind: "input", partner: "云鼎供应链", amountExTax: 4424.78, taxRate: 0.13, taxAmount: 575.22, totalAmount: 5000.0, note: "同商户同日同金额（模糊疑重）" }
      ],
      agingItems: [
        { id: "AG-01", partner: "星辰科技有限公司", type: "receivable", bizDate: "2026-11-20", dueDate: "2026-12-20", contractAmount: 45000.0, paidAmount: 15000.0, partnerReportedBalance: 30000.0, note: "二期验收款，未到期" },
        { id: "AG-02", partner: "明远商贸集团", type: "receivable", bizDate: "2026-10-05", dueDate: "2026-11-05", contractAmount: 80000.0, paidAmount: 47007.26, partnerReportedBalance: 28000.0, note: "存在4992.74尾款差异待核" },
        { id: "AG-03", partner: "智联创意工作室", type: "receivable", bizDate: "2026-08-12", dueDate: "2026-09-12", contractAmount: 22000.0, paidAmount: 0.0, partnerReportedBalance: 22000.0, note: "逾期超90天，已发催收函" },
        { id: "AG-04", partner: "云鼎供应链", type: "payable", bizDate: "2026-11-01", dueDate: "2026-12-01", contractAmount: 18500.0, paidAmount: 5000.0, partnerReportedBalance: 13500.0, note: "硬件采购应付，已逾期7天" },
        { id: "AG-05", partner: "顺达财税咨询", type: "payable", bizDate: "2026-12-01", dueDate: "2026-12-31", contractAmount: 3600.0, paidAmount: 0.0, partnerReportedBalance: 3000.0, note: "代理记账费，金额差600元待核" }
      ],
      auditLogs: [
        { time: `${curYm}-08 15:40:00`, actor: "管理员", action: "系统初始化", detail: "初始化个人/工作室财务台账工作台（演示数据）" },
        { time: `${curYm}-07 10:05:12`, actor: "记账员", action: "原表直导", detail: "招商银行流水 -> 对账单（7 笔）" },
        { time: `${curYm}-06 09:12:31`, actor: "管理员", action: "一键自动对账", detail: "智能勾兑匹配 9 笔银行与台账流水" },
        { time: `${curYm}-05 18:20:09`, actor: "记账员", action: "快速记账", detail: "云服务与存储续费 ¥6800" }
      ]
    };
  }

  function mergeWithDefaults(raw) {
    const seed = createSeedState();
    const merged = Object.assign({}, seed, raw || {});
    merged.settings = Object.assign({}, seed.settings, (raw && raw.settings) || {});
    merged.policyConfig = Object.assign({}, seed.policyConfig, (raw && raw.policyConfig) || {});
    // 旧版账套里存的是明文 pinCode：优先按明文校验，等下次保存再换成摘要
    if (raw && raw.settings && raw.settings.pinCode && !raw.settings.pinHash) {
      merged.settings.pinHash = "";
    }
    merged.policyConfig.rulesEnabled = Object.assign(
      {},
      seed.policyConfig.rulesEnabled,
      (raw && raw.policyConfig && raw.policyConfig.rulesEnabled) || {}
    );
    if (!Array.isArray(merged.accounts) || merged.accounts.length === 0) {
      merged.accounts = seed.accounts;
    }
    if (!merged.agingAsOfDate) merged.agingAsOfDate = getTodayStr();
    return merged;
  }

  let state = loadLocalState();
  let diskSyncMode = "checking"; // checking | synced | local-only | error
  let syncTimer = null;
  const listeners = new Set();
  const statusListeners = new Set();

  function loadLocalState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_KEY);
      if (!raw) return createSeedState();
      return mergeWithDefaults(JSON.parse(raw));
    } catch {
      return createSeedState();
    }
  }

  function saveLocal() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      console.error("Failed to save localStorage:", e);
    }
  }

  function setDiskStatus(mode) {
    diskSyncMode = mode;
    statusListeners.forEach((fn) => fn(mode));
  }

  async function pushToDiskNow() {
    try {
      const resp = await fetch("/api/state", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(state)
      });
      if (resp.ok) {
        setDiskStatus("synced");
        return true;
      }
      setDiskStatus("error");
      return false;
    } catch {
      setDiskStatus("local-only");
      return false;
    }
  }

  function scheduleDiskSync() {
    if (syncTimer) clearTimeout(syncTimer);
    syncTimer = setTimeout(() => {
      pushToDiskNow();
    }, 260);
  }

  async function initDiskPersistence() {
    try {
      const resp = await fetch("/api/state", { cache: "no-store" });
      if (!resp.ok) {
        setDiskStatus("local-only");
        return;
      }
      const data = await resp.json();
      if (data.exists && data.state) {
        state = mergeWithDefaults(data.state);
        saveLocal();
        setDiskStatus("synced");
        listeners.forEach((fn) => fn(state));
      } else {
        // 首次运行：把当前本地数据落盘到 data/ledger.json
        await pushToDiskNow();
      }
    } catch {
      setDiskStatus("local-only");
    }
  }

  function notify() {
    saveLocal();
    scheduleDiskSync();
    listeners.forEach((fn) => fn(state));
  }

  function addLog(action, detail) {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
    const roleMap = { admin: "管理员", bookkeeper: "记账员", viewer: "只读访客" };
    state.auditLogs.unshift({
      time: stamp,
      actor: roleMap[state.settings.role] || "管理员",
      action,
      detail
    });
    if (state.auditLogs.length > 100) state.auditLogs.length = 100;
  }

  function getAccountBalances() {
    const map = new Map();
    state.accounts.forEach((acc) => {
      map.set(acc.name, {
        ...acc,
        income: 0,
        expense: 0,
        transferIn: 0,
        transferOut: 0,
        balance: Number(acc.initialBalance || 0)
      });
    });

    const ensure = (accName) => {
      if (!map.has(accName)) {
        map.set(accName, {
          id: "ACC-AUTO-" + accName,
          name: accName,
          type: "其他账户",
          initialBalance: 0,
          accent: "#257348",
          income: 0,
          expense: 0,
          transferIn: 0,
          transferOut: 0,
          balance: 0
        });
      }
      return map.get(accName);
    };

    state.ledgerEntries.forEach((e) => {
      const amt = Number(e.amount || 0);
      if (e.direction === "transfer") {
        const from = ensure(e.account);
        const to = ensure(e.toAccount || e.counterparty);
        from.transferOut += amt;
        from.balance -= amt;
        to.transferIn += amt;
        to.balance += amt;
      } else if (e.direction === "income") {
        const acc = ensure(e.account || "默认账户");
        acc.income += amt;
        acc.balance += amt;
      } else if (e.direction === "expense") {
        const acc = ensure(e.account || "默认账户");
        acc.expense += amt;
        acc.balance -= amt;
      }
    });

    return Array.from(map.values());
  }

  function canWrite() {
    return state.settings.role !== "viewer";
  }

  function canAdmin() {
    return state.settings.role === "admin";
  }

  /**
   * PIN 相关：账套（含 data/ledger.json 落盘）只保存 SHA-256 摘要，不保存明文。
   * 当前演示 PIN 为 1234，其摘要已写入 seed（settings.pinHash）。
   */
  function simpleHash(text) {
    let h1 = 0x811c9dc5;
    let h2 = 0x1000193;
    for (let i = 0; i < text.length; i++) {
      h1 = (h1 ^ text.charCodeAt(i)) * 0x01000193;
      h2 = (h2 + text.charCodeAt(i) * (i + 7)) % 0x7fffffff;
    }
    return `fnv:${(h1 >>> 0).toString(16).padStart(8, "0")}${(h2 >>> 0).toString(16).padStart(8, "0")}`;
  }

  async function hashPin(pin) {
    const text = `ledger::${String(pin || "").trim()}`;
    try {
      if (window.crypto && window.crypto.subtle && window.isSecureContext) {
        const buf = await window.crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
        return Array.from(new Uint8Array(buf))
          .map((b) => b.toString(16).padStart(2, "0"))
          .join("");
      }
    } catch (e) {
      console.warn("SHA-256 不可用，降级为轻量摘要：", e);
    }
    return simpleHash(text);
  }

  async function verifyPin(input) {
    const settings = state.settings;
    if (settings.pinHash) return (await hashPin(input)) === settings.pinHash;
    // 兼容旧版明文 pinCode：只在读取时比一次，下次保存即改存摘要
    return Boolean(settings.pinCode) && String(input) === String(settings.pinCode);
  }

  async function setPin(pin) {
    state.settings.pinHash = await hashPin(pin);
    delete state.settings.pinCode;
  }

  function formatMoney(num, options = {}) {
    const val = Number(num || 0);
    if (state.settings.maskingEnabled && state.settings.maskAmounts && !options.ignoreMask) {
      return "¥ ***,***.**";
    }
    const sign = val < 0 ? "-" : "";
    const abs = Math.abs(val).toLocaleString("zh-CN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
    return `${sign}¥${abs}`;
  }

  function maskText(str, type = "name") {
    const text = String(str || "");
    if (!state.settings.maskingEnabled || !text) return text;
    if (type === "name" && state.settings.maskNames) {
      if (text.length <= 2) return text[0] + "*";
      return text[0] + "*".repeat(Math.min(4, text.length - 2)) + text[text.length - 1];
    }
    if (type === "account" && state.settings.maskAccounts) {
      if (text.length <= 4) return "****";
      return text.slice(0, 2) + "****" + text.slice(-4);
    }
    return text;
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function getPeriods() {
    const set = new Set([getTodayStr().slice(0, 7), "2026-12", "2026-11", "2026-10"]);
    state.ledgerEntries.forEach((e) => {
      if (e.date && e.date.length >= 7) set.add(e.date.slice(0, 7));
    });
    state.bankStatements.forEach((b) => {
      if (b.date && b.date.length >= 7) set.add(b.date.slice(0, 7));
    });
    return Array.from(set).sort().reverse();
  }

  window.LedgerStore = {
    getTodayStr,
    getState: () => state,
    getDiskStatus: () => diskSyncMode,
    onDiskStatus: (fn) => {
      statusListeners.add(fn);
      fn(diskSyncMode);
      return () => statusListeners.delete(fn);
    },
    initDiskPersistence,
    pushToDiskNow,
    subscribe: (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    update: (mutator, logAction, logDetail) => {
      mutator(state);
      if (logAction) addLog(logAction, logDetail || "");
      notify();
    },
    resetToDemo: () => {
      state = createSeedState();
      addLog("重置演示数据", "恢复初始示例台账数据并同步至本地硬盘");
      notify();
    },
    clearBusinessData: () => {
      state.ledgerEntries = [];
      state.bankStatements = [];
      state.invoices = [];
      state.agingItems = [];
      state.settings.openingBankBalance = 0;
      state.settings.openingBookBalance = 0;
      state.settings.closingStatus = {};
      state.accounts.forEach((a) => {
        a.initialBalance = 0;
      });
      addLog("清空业务台账", "清空流水、银行对账单、发票与往来数据");
      notify();
    },
    replaceState: (newState) => {
      state = mergeWithDefaults(newState);
      addLog("恢复 JSON 备份", "从本地备份文件恢复全部账套数据");
      notify();
    },
    getAccountBalances,
    hashPin,
    verifyPin,
    setPin,
    canWrite,
    canAdmin,
    formatMoney,
    maskText,
    escapeHtml,
    getPeriods,
    addLog: (a, d) => {
      addLog(a, d);
      notify();
    }
  };
})();
