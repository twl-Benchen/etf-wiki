"""抓當日行情，寫成 data/daily.json。兩個來源都不需要金鑰：
1. 證交所基本市況報導 (MIS，mis.twse.com.tw)：上市、上櫃都有，收盤後當天就是收盤價 (z 成交價，y 昨收)。
2. 證交所 OpenAPI (上市個股、大盤指數) 與櫃買中心 OpenAPI (上櫃個股)：常常晚一天才更新，當作備用與補缺。
用比較新的那一天；同一天時 MIS 缺的股票用 OpenAPI 補。比現有 daily.json 舊的資料不會寫入。
欄位名稱以實際回傳為準，這裡做了容錯；任何一步失敗都會記在 data/_fetch_daily_log.json，不會覆蓋掉舊的 daily.json。
用法：python scripts/fetch_daily.py"""
import json, time, datetime as dt
from pathlib import Path
import requests
D = Path(__file__).resolve().parents[1] / "data"
LOG = {"time": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"), "steps": {}}
UA = {"User-Agent": "Mozilla/5.0 (etf-metropolis course project)", "Accept": "application/json"}
URLS = {"twse": "https://openapi.twse.com.tw/v1/exchangeReport/STOCK_DAY_ALL", "tpex": "https://www.tpex.org.tw/openapi/v1/tpex_mainboard_daily_close_quotes",
        "index": "https://openapi.twse.com.tw/v1/exchangeReport/MI_INDEX"}
MIS = "https://mis.twse.com.tw/stock/api/getStockInfo.jsp"


def num(x):
    try:
        return float(str(x).replace(",", "").replace("+", "").strip())
    except Exception:
        return None


def roc(d):   # 民國日期 1151117 → 2026-11-17
    d = str(d or "").replace("/", "").strip()
    if len(d) == 7 and d.isdigit():
        return f"{int(d[:3]) + 1911}-{d[3:5]}-{d[5:]}"
    if len(d) == 8 and d.isdigit():
        return f"{d[:4]}-{d[4:6]}-{d[6:]}"
    return None


def get(name, tries=3):
    for i in range(tries):   # 證交所偶爾會中途切斷連線，等幾秒再試
        try:
            r = requests.get(URLS[name], headers=UA, timeout=40); r.raise_for_status(); j = r.json(); break
        except (requests.ConnectionError, requests.Timeout):
            if i == tries - 1:
                raise
            time.sleep(5 * (i + 1))
    LOG["steps"][name] = {"rows": len(j), "keys": list(j[0].keys()) if j else []}
    return j


def pick(row, *keys):
    for k in keys:
        if k in row and str(row[k]).strip() not in ("", "--", "---"):
            return row[k]
    return None


def openapi(want):
    """證交所與櫃買 OpenAPI → (stocks, date, index)。"""
    stocks, date = {}, None
    for src in ("twse", "tpex"):
        try:
            for row in get(src):
                code = str(pick(row, "Code", "SecuritiesCompanyCode", "證券代號") or "").strip()
                if code not in want:
                    continue
                close = num(pick(row, "ClosingPrice", "Close", "收盤價")); chg = num(pick(row, "Change", "漲跌價差"))
                date = date or roc(pick(row, "Date", "日期"))
                if close is None or chg is None:
                    continue
                prev = close - chg
                stocks[code] = {"name": want[code], "close": close, "change": chg, "pct": round(chg / prev * 100, 2) if prev else 0.0, "market": src}
        except Exception as e:
            LOG["steps"][src] = {"error": str(e)[:300]}
    index = None
    try:
        for row in get("index"):
            name = str(pick(row, "指數", "Index") or "")
            if name.strip() == "發行量加權股價指數":
                pct = num(pick(row, "漲跌百分比", "ChangePercent")); sign = str(pick(row, "漲跌", "Dir") or "")
                if pct is not None and "-" in sign and pct > 0:
                    pct = -pct
                index = {"name": "加權指數", "close": num(pick(row, "收盤指數", "ClosingIndex")), "pct": pct}; date = date or roc(pick(row, "日期", "Date")); break
    except Exception as e:
        LOG["steps"]["index"] = {"error": str(e)[:300]}
    return stocks, date, index


def mis_rows(chans, tries=3):
    rows = []
    for k in range(0, len(chans), 40):   # 一次查 40 檔，中間停一下，避免太頻繁被證交所擋
        part = "|".join(chans[k:k + 40])
        for i in range(tries):
            try:
                r = requests.get(MIS, params={"ex_ch": part, "json": "1", "delay": "0"}, headers=UA, timeout=30); r.raise_for_status()
                rows += r.json().get("msgArray", []); break
            except (requests.RequestException, ValueError):
                if i == tries - 1:
                    raise
                time.sleep(5 * (i + 1))
        time.sleep(2)
    return rows


def mis(want, markets):
    """證交所 MIS → (stocks, date, index)。收盤後 z 是最後成交價 (收盤價)，y 是昨收。"""
    stocks, dates, index = {}, [], None
    chans = [f"{'otc' if markets.get(c) == 'TPEx' else 'tse'}_{c}.tw" for c in want] + ["tse_t00.tw"]
    try:
        rows = mis_rows(chans)
    except Exception as e:
        LOG["steps"]["mis"] = {"error": str(e)[:300]}
        return {}, None, None
    for row in rows:
        code = str(row.get("c", "")).strip(); z = num(row.get("z")); y = num(row.get("y")); d = roc(row.get("d"))
        if z is None or not y:
            continue
        chg = round(z - y, 2); pct = round(chg / y * 100, 2)
        if code == "t00":
            index = {"name": "加權指數", "close": z, "pct": pct}
        elif code in want:
            stocks[code] = {"name": want[code], "close": z, "change": chg, "pct": pct, "market": "tpex" if row.get("ex") == "otc" else "twse"}
        if d:
            dates.append(d)
    date = max(set(dates), key=dates.count) if dates else None
    LOG["steps"]["mis"] = {"rows": len(rows), "stocks": len(stocks), "date": date}
    return stocks, date, index


def main():
    companies = json.loads((D / "companies.json").read_text(encoding="utf-8"))["companies"]
    want = {c["code"]: n for n, c in companies.items()}; etfs = json.loads((D / "etfs.json").read_text(encoding="utf-8"))["etfs"]
    want.update({k: e["name"] for k, e in etfs.items()})
    markets = {c["code"]: c.get("market") for c in companies.values()}
    need = [c["code"] for c in companies.values()]
    ok = lambda st, ix: sum(c in st for c in need) >= len(need) * 0.8 and ix and ix.get("pct") is not None
    m_st, m_date, m_ix = mis(want, markets)
    o_st, o_date, o_ix = openapi(want)
    LOG["sources"] = {"mis": {"date": m_date, "stocks": len(m_st)}, "openapi": {"date": o_date, "stocks": len(o_st)}}
    cands = []
    if m_date and ok(m_st, m_ix):
        st = dict(m_st)
        if o_date == m_date:   # 同一天：MIS 缺的用 OpenAPI 補
            for c, v in o_st.items():
                st.setdefault(c, v)
        cands.append((m_date, st, m_ix, "臺灣證券交易所基本市況報導 (MIS)、證交所與櫃買中心 OpenAPI"))
    if o_date and ok(o_st, o_ix):
        cands.append((o_date, o_st, o_ix, "臺灣證券交易所 OpenAPI、證券櫃檯買賣中心 OpenAPI"))
    if not cands:
        LOG["written"] = False; return
    date, stocks, index, source = max(cands, key=lambda x: x[0])   # 日期一樣時取第一個 (MIS)
    try:
        old = json.loads((D / "daily.json").read_text(encoding="utf-8")).get("date", "")
    except Exception:
        old = ""
    missing = [n for c, n in want.items() if c not in stocks]
    LOG["result"] = {"date": date, "stocks": len(stocks), "missing": missing, "index": index, "source": source}
    if old and date < old:
        LOG["written"] = False; LOG["skip"] = f"抓到的 {date} 比現有的 {old} 舊"; return
    (D / "daily.json").write_text(json.dumps({"date": date, "demo": False, "index": index, "stocks": stocks, "source": source},
                                             ensure_ascii=False, indent=1), encoding="utf-8")
    LOG["written"] = True


if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        LOG["fatal"] = str(e)[:300]
    (D / "_fetch_daily_log.json").write_text(json.dumps(LOG, ensure_ascii=False, indent=1), encoding="utf-8")
    print(json.dumps(LOG, ensure_ascii=False)[:2000])
    raise SystemExit(0 if LOG.get("written") else 1)
