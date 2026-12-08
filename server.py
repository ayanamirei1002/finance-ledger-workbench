"""本地财务台账工作台服务（Python 标准库）
支持：
1. 静态页面托管
2. 本地硬盘 JSON 落盘持久化 (/api/state)
3. 原生 .xlsx 解析 (/api/parse-xlsx) 与原生 .xlsx 导出 (/api/export-xlsx)
"""
import http.server
import io
import json
import os
import socketserver
import sys
import threading
import webbrowser
import xml.etree.ElementTree as ET
from xml.sax.saxutils import escape
import zipfile

PORT = 8765
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.path.join(BASE_DIR, "data")
STATE_FILE = os.path.join(DATA_DIR, "ledger.json")


def parse_xlsx_bytes(raw_bytes: bytes):
    """使用 Python 标准库 zipfile + xml 解析常见 .xlsx 第一个工作表。"""
    with zipfile.ZipFile(io.BytesIO(raw_bytes)) as zf:
        shared_strings = []
        if "xl/sharedStrings.xml" in zf.namelist():
            ss_root = ET.fromstring(zf.read("xl/sharedStrings.xml"))
            ns = {"s": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
            for si in ss_root.findall("s:si", ns):
                texts = [t.text or "" for t in si.iter("{http://schemas.openxmlformats.org/spreadsheetml/2006/main}t")]
                shared_strings.append("".join(texts))

        sheet_names = sorted(n for n in zf.namelist() if n.startswith("xl/worksheets/sheet") and n.endswith(".xml"))
        if not sheet_names:
            return []

        ws_root = ET.fromstring(zf.read(sheet_names[0]))
        ns_uri = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
        rows = []
        for row in ws_root.iter(f"{{{ns_uri}}}row"):
            cells = []
            for c in row.findall(f"{{{ns_uri}}}c"):
                ctype = c.attrib.get("t", "")
                val_node = c.find(f"{{{ns_uri}}}v")
                if val_node is None:
                    is_node = c.find(f"{{{ns_uri}}}is")
                    if is_node is not None:
                        cells.append("".join(t.text or "" for t in is_node.iter(f"{{{ns_uri}}}t")))
                    else:
                        cells.append("")
                    continue
                val = val_node.text or ""
                if ctype == "s":
                    idx = int(val)
                    cells.append(shared_strings[idx] if 0 <= idx < len(shared_strings) else val)
                else:
                    cells.append(val)
            if any(str(x).strip() for x in cells):
                rows.append(cells)
        return rows


def col_letter(idx: int) -> str:
    """0-based column index -> Excel column letters (A, B, ..., AA)."""
    res = ""
    n = idx + 1
    while n > 0:
        n, rem = divmod(n - 1, 26)
        res = chr(65 + rem) + res
    return res


def build_xlsx_bytes(sheet_name: str, headers: list, rows: list) -> bytes:
    """生成最小标准 .xlsx 二进制字节流（Excel 打开无格式警告）。"""
    all_rows = [headers] + rows
    sheet_rows_xml = []
    for r_idx, row in enumerate(all_rows, start=1):
        cells_xml = []
        for c_idx, val in enumerate(row):
            ref = f"{col_letter(c_idx)}{r_idx}"
            style_attr = ' s="1"' if r_idx == 1 else ""
            if isinstance(val, (int, float)) and not isinstance(val, bool) and r_idx > 1:
                cells_xml.append(f'<c r="{ref}"{style_attr}><v>{val}</v></c>')
            else:
                text = escape(str("" if val is None else val))
                cells_xml.append(f'<c r="{ref}" t="inlineStr"{style_attr}><is><t>{text}</t></is></c>')
        sheet_rows_xml.append(f'<row r="{r_idx}">{"".join(cells_xml)}</row>')

    sheet_xml = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
        f'<sheetData>{"".join(sheet_rows_xml)}</sheetData>'
        '</worksheet>'
    )
    styles_xml = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
        '<fonts count="2">'
        '<font><sz val="11"/><name val="Microsoft YaHei"/></font>'
        '<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Microsoft YaHei"/></font>'
        '</fonts>'
        '<fills count="3">'
        '<fill><patternFill patternType="none"/></fill>'
        '<fill><patternFill patternType="gray125"/></fill>'
        '<fill><patternFill patternType="solid"><fgColor rgb="FF174C2E"/></patternFill></fill>'
        '</fills>'
        '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'
        '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
        '<cellXfs count="2">'
        '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'
        '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>'
        '</cellXfs>'
        '</styleSheet>'
    )
    safe_name = escape(str(sheet_name or "台账")[:31])
    workbook_xml = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" '
        'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
        f'<sheets><sheet name="{safe_name}" sheetId="1" r:id="rId1"/></sheets>'
        '</workbook>'
    )
    wb_rels = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>'
        '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>'
        '</Relationships>'
    )
    root_rels = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>'
        '</Relationships>'
    )
    content_types = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-officedocument.relationships+xml"/>'
        '<Default Extension="xml" ContentType="application/xml"/>'
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
        '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
        '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
        '</Types>'
    )

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("[Content_Types].xml", content_types)
        zf.writestr("_rels/.rels", root_rels)
        zf.writestr("xl/workbook.xml", workbook_xml)
        zf.writestr("xl/_rels/workbook.xml.rels", wb_rels)
        zf.writestr("xl/styles.xml", styles_xml)
        zf.writestr("xl/worksheets/sheet1.xml", sheet_xml)
    return buf.getvalue()


def read_disk_state():
    if not os.path.exists(STATE_FILE):
        return None
    with open(STATE_FILE, "r", encoding="utf-8") as f:
        return json.load(f)


def write_disk_state(data: dict):
    os.makedirs(DATA_DIR, exist_ok=True)
    tmp_path = STATE_FILE + ".tmp"
    with open(tmp_path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
    os.replace(tmp_path, STATE_FILE)


class LedgerHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=BASE_DIR, **kwargs)

    def _send_json(self, code: int, obj: dict):
        payload = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(payload)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(payload)

    def do_GET(self):
        if self.path == "/api/state":
            try:
                data = read_disk_state()
                self._send_json(200, {"exists": data is not None, "state": data, "path": "data/ledger.json"})
            except Exception as exc:
                self._send_json(500, {"error": str(exc)})
            return
        super().do_GET()

    def do_POST(self):
        length = int(self.headers.get("Content-Length", "0"))
        body = self.rfile.read(length)

        if self.path == "/api/state":
            try:
                parsed = json.loads(body.decode("utf-8"))
                if not isinstance(parsed, dict):
                    raise ValueError("Invalid state payload")
                write_disk_state(parsed)
                self._send_json(200, {"ok": True, "path": "data/ledger.json"})
            except Exception as exc:
                self._send_json(400, {"error": str(exc)})
            return

        if self.path == "/api/parse-xlsx":
            try:
                rows = parse_xlsx_bytes(body)
                self._send_json(200, {"rows": rows})
            except Exception as exc:
                self._send_json(400, {"error": str(exc)})
            return

        if self.path == "/api/export-xlsx":
            try:
                req = json.loads(body.decode("utf-8"))
                xlsx_bytes = build_xlsx_bytes(
                    req.get("sheetName", "台账"),
                    req.get("headers", []),
                    req.get("rows", []),
                )
                self.send_response(200)
                self.send_header("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
                self.send_header("Content-Length", str(len(xlsx_bytes)))
                self.end_headers()
                self.wfile.write(xlsx_bytes)
            except Exception as exc:
                self._send_json(400, {"error": str(exc)})
            return

        self.send_error(404)


if __name__ == "__main__":
    socketserver.TCPServer.allow_reuse_address = True
    with socketserver.TCPServer(("127.0.0.1", PORT), LedgerHandler) as httpd:
        url = f"http://127.0.0.1:{PORT}"
        print(f"Finance Ledger Workbench running at {url}")
        if "--open" in sys.argv:
            threading.Timer(0.4, lambda: webbrowser.open(url)).start()
        httpd.serve_forever()
