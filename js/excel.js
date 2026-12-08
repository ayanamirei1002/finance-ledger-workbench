(function () {
  function escapeCsvCell(val) {
    const s = String(val ?? "");
    if (/[",\n\r]/.test(s)) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  }

  function exportCsv(filename, headers, rows) {
    const lines = [
      headers.map(escapeCsvCell).join(","),
      ...rows.map((r) => r.map(escapeCsvCell).join(","))
    ];
    const bom = "\uFEFF";
    const blob = new Blob([bom + lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
    downloadBlob(filename.endsWith(".csv") ? filename : `${filename}.csv`, blob);
  }

  function exportExcelXml(filename, sheetName, headers, rows) {
    const esc = (v) =>
      String(v ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");

    const headerCells = headers
      .map((h) => `<Cell ss:StyleID="hdr"><Data ss:Type="String">${esc(h)}</Data></Cell>`)
      .join("");

    const dataRows = rows
      .map((row) => {
        const cells = row
          .map((cell) => {
            const isNum = typeof cell === "number" && Number.isFinite(cell);
            return `<Cell><Data ss:Type="${isNum ? "Number" : "String"}">${esc(cell)}</Data></Cell>`;
          })
          .join("");
        return `<Row>${cells}</Row>`;
      })
      .join("");

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Styles>
  <Style ss:ID="hdr">
   <Font ss:Bold="1" ss:Color="#FFFFFF"/>
   <Interior ss:Color="#174C2E" ss:Pattern="Solid"/>
  </Style>
 </Styles>
 <Worksheet ss:Name="${esc(sheetName || "台账")}">
  <Table>
   <Row>${headerCells}</Row>
   ${dataRows}
  </Table>
 </Worksheet>
</Workbook>`;

    const blob = new Blob([xml], { type: "application/vnd.ms-excel;charset=utf-8;" });
    downloadBlob(filename.endsWith(".xls") ? filename : `${filename}.xls`, blob);
  }

  async function exportWorkbook(filename, sheetName, headers, rows) {
    try {
      const resp = await fetch("/api/export-xlsx", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sheetName, headers, rows })
      });
      if (resp.ok) {
        const blob = await resp.blob();
        downloadBlob(filename.endsWith(".xlsx") ? filename : `${filename}.xlsx`, blob);
        return "xlsx";
      }
    } catch {
      // 静态打开时降级为 Excel XML
    }
    exportExcelXml(filename, sheetName, headers, rows);
    return "xls";
  }

  function downloadBlob(filename, blob) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function decodeBytesAuto(buffer) {
    try {
      return new TextDecoder("utf-8", { fatal: true }).decode(buffer);
    } catch {
      try {
        return new TextDecoder("gb18030").decode(buffer);
      } catch {
        return new TextDecoder("utf-8").decode(buffer);
      }
    }
  }

  function parseCsvText(text) {
    const clean = text.replace(/^\uFEFF/, "");
    const rows = [];
    let current = [];
    let field = "";
    let inQuotes = false;

    for (let i = 0; i < clean.length; i++) {
      const ch = clean[i];
      const next = clean[i + 1];
      if (inQuotes) {
        if (ch === '"' && next === '"') {
          field += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          field += ch;
        }
      } else {
        if (ch === '"') {
          inQuotes = true;
        } else if (ch === "," || ch === "\t") {
          current.push(field.trim());
          field = "";
        } else if (ch === "\r" && next === "\n") {
          current.push(field.trim());
          if (current.some((c) => c !== "")) rows.push(current);
          current = [];
          field = "";
          i++;
        } else if (ch === "\n" || ch === "\r") {
          current.push(field.trim());
          if (current.some((c) => c !== "")) rows.push(current);
          current = [];
          field = "";
        } else {
          field += ch;
        }
      }
    }
    if (field !== "" || current.length > 0) {
      current.push(field.trim());
      if (current.some((c) => c !== "")) rows.push(current);
    }
    return rows;
  }

  async function parseTabularFile(file) {
    const name = file.name.toLowerCase();
    if (name.endsWith(".csv") || name.endsWith(".tsv") || name.endsWith(".txt")) {
      const buf = await file.arrayBuffer();
      return parseCsvText(decodeBytesAuto(buf));
    }
    if (name.endsWith(".xlsx")) {
      try {
        const buf = await file.arrayBuffer();
        const resp = await fetch("/api/parse-xlsx", {
          method: "POST",
          headers: { "Content-Type": "application/octet-stream" },
          body: buf
        });
        if (resp.ok) {
          const data = await resp.json();
          if (Array.isArray(data.rows)) return data.rows;
        }
      } catch {
        // fallback message below
      }
      throw new Error("直接打开静态页暂不支持解析 .xlsx，请通过 start.bat 启动本地服务，或另存为 CSV 后导入。");
    }
    if (name.endsWith(".xls")) {
      const buf = await file.arrayBuffer();
      const text = decodeBytesAuto(buf);
      if (text.includes("<Workbook") && text.includes("<Row>")) {
        const doc = new DOMParser().parseFromString(text, "text/xml");
        const rowNodes = Array.from(doc.querySelectorAll("Row"));
        return rowNodes.map((row) =>
          Array.from(row.querySelectorAll("Cell Data")).map((d) => d.textContent.trim())
        );
      }
      throw new Error("旧版二进制 .xls 请在 Excel 中另存为 .xlsx 或 .csv 后导入。");
    }
    throw new Error("不支持的文件格式，请选择 .csv / .xlsx / .xls");
  }

  /**
   * 智能识别微信账单、支付宝账单、银行流水与通用台账原表结构
   */
  function smartDetectStatement(rows) {
    if (!rows || !rows.length) {
      throw new Error("表格内容为空");
    }

    const headerScore = (row) => {
      const joined = row.map((c) => String(c || "").trim()).join("|");
      let score = 0;
      if (/日期|时间|交易日/.test(joined)) score += 2;
      if (/金额|收入|支出|发生额/.test(joined)) score += 2;
      if (/对方|商户|摘要|备注|商品|交易类型|收\/支|收支/.test(joined)) score += 2;
      if (row.length >= 4) score += 1;
      return score;
    };

    let headerIdx = 0;
    let bestScore = -1;
    const scanLimit = Math.min(35, rows.length);
    for (let i = 0; i < scanLimit; i++) {
      const sc = headerScore(rows[i]);
      if (sc > bestScore) {
        bestScore = sc;
        headerIdx = i;
      }
    }

    const headers = rows[headerIdx].map((h) => String(h || "").trim());
    const joinedAll = rows.slice(0, headerIdx + 1).flat().join(" ");
    let detectedSource = "通用流水表";
    if (/微信支付|支付方式/.test(joinedAll) && headers.some((h) => /交易单号|商品/.test(h))) {
      detectedSource = "微信支付原表";
    } else if (/支付宝|交易号|商家订单号|收\/付款方式/.test(joinedAll)) {
      detectedSource = "支付宝原表";
    } else if (headers.some((h) => /流水号|对方户名|卡号|余额/.test(h))) {
      detectedSource = "银行对账单原表";
    }

    const findCol = (patterns) =>
      headers.findIndex((h) => patterns.some((re) => re.test(h)));

    const idxDate = findCol([/交易时间/, /记账日期/, /交易日期/, /^日期$/]);
    const idxDir = findCol([/收\/支/, /收支/, /方向/, /借贷/]);
    const idxAmt = findCol([/金额\(元\)/, /^金额$/, /交易金额/, /发生额/]);
    const idxInAmt = findCol([/^收入/, /贷方/]);
    const idxOutAmt = findCol([/^支出/, /借方/]);
    const idxParty = findCol([/交易对方/, /对方户名/, /往来方/, /对方单位/, /商户/]);
    const idxSummary = findCol([/商品说明/, /^商品$/, /摘要/, /备注/, /交易分类/, /交易类型/]);
    const idxCat = findCol([/交易分类/, /交易类型/, /科目/, /分类/]);
    const idxSerial = findCol([/交易单号/, /交易号/, /流水号/, /凭证号/]);
    const idxAccount = findCol([/支付方式/, /收\/付款方式/, /账户/, /卡号/]);

    const records = [];
    for (let i = headerIdx + 1; i < rows.length; i++) {
      const r = rows[i];
      if (!r || !r.length) continue;
      const rawDate = String(r[idxDate >= 0 ? idxDate : 0] || "").trim();
      const dateMatch = rawDate.match(/(\d{4})[-/年.](\d{1,2})[-/月.](\d{1,2})/);
      if (!dateMatch) continue;
      const date = `${dateMatch[1]}-${dateMatch[2].padStart(2, "0")}-${dateMatch[3].padStart(2, "0")}`;

      let amount = 0;
      let direction = "expense";
      const cleanNum = (v) => Number(String(v ?? "").replace(/[,¥￥元\s]/g, ""));

      if (idxInAmt >= 0 && idxOutAmt >= 0) {
        const inc = cleanNum(r[idxInAmt]);
        const exp = cleanNum(r[idxOutAmt]);
        if (inc > 0) {
          amount = inc;
          direction = "income";
        } else if (exp > 0) {
          amount = exp;
          direction = "expense";
        }
      } else {
        const colIdx = idxAmt >= 0 ? idxAmt : Math.min(r.length - 1, 5);
        const val = cleanNum(r[colIdx]);
        if (!Number.isFinite(val) || val === 0) continue;
        amount = Math.abs(val);
        const dirRaw = idxDir >= 0 ? String(r[idxDir] || "") : "";
        if (/不计收支|中性/.test(dirRaw)) {
          direction = "transfer";
        } else if (/收|贷|入/.test(dirRaw) || (!dirRaw && val > 0 && detectedSource === "通用流水表")) {
          direction = "income";
        } else if (/支|借|出/.test(dirRaw) || val < 0) {
          direction = "expense";
        }
      }

      if (!Number.isFinite(amount) || amount <= 0) continue;

      const counterparty = String(r[idxParty] || "账单交易对手").trim();
      const summary = String(r[idxSummary] || counterparty || "原表直导流水").trim();
      const category = String(r[idxCat] || (direction === "income" ? "营业/其他收入" : "日常/运营支出")).trim();
      const serialNo = String(r[idxSerial] || `IMP${Date.now().toString().slice(-6)}${i}`).trim();
      const account = idxAccount >= 0 && r[idxAccount] ? String(r[idxAccount]).trim() : "";

      records.push({
        date,
        direction,
        amount: Number(amount.toFixed(2)),
        counterparty,
        summary,
        category,
        serialNo,
        account
      });
    }

    return {
      detectedSource,
      headerRowIndex: headerIdx + 1,
      headers,
      records
    };
  }

  window.ExcelHelper = {
    exportCsv,
    exportExcelXml,
    exportWorkbook,
    parseTabularFile,
    smartDetectStatement,
    downloadBlob
  };
})();
