"""Agent 主流程：Planner → 驗證 → 執行工具 → Writer → 數字填入與檢查 → 畫面動作。"""
from __future__ import annotations
import re, time
from . import config
from .facts import FactBook, ToolResult
from .llm import get_llm, to_tw, LLMError
from .planner import rule_plan, llm_plan, is_refusal, unknown_codes
from .schemas import validate_plan, Plan
from .tools import TOOLS
from .writer import template_write, writer_messages, role_of, footer
from .checker import fill_and_check, policy_check
from .data import get_store
from .scene import derive_scene, followups

HELP_PLAN = {"type": "help", "tools": [], "reason": "計畫驗證失敗"}
FULLWIDTH = {**{0xFF10 + i: 0x30 + i for i in range(10)}, **{0xFF21 + i: 0x41 + i for i in range(26)}, **{0xFF41 + i: 0x61 + i for i in range(26)}, 0x3000: 0x20}
CTX_TYPES = {"concept", "number", "compare", "scenario", "portfolio", "market", "company", "refuse", "scene", "help"}


def normalize_question(q) -> str:
    """全形數字與英文字母改成半形 (００５６ → 0056)，去掉控制字元，連續空白縮成一個，最多 500 字。
    不用 NFKC，因為它會把全形逗號改成半形，「0050，00878」就會被當成千分位。"""
    q = str(q or "").translate(FULLWIDTH)
    q = re.sub(r"[\x00-\x08\x0b-\x1f\x7f\u200b-\u200f\u2028\u2029\ufeff]", "", q)
    return re.sub(r"\s+", " ", q).strip()[:500]


def clean_context(ctx) -> dict:
    """前端送來的「上一題內容」不一定可信 (舊版前端、手動呼叫 API)：只留格式正確的欄位"""
    if not isinstance(ctx, dict):
        return {}
    s = get_store(); out = {}
    if ctx.get("type") in CTX_TYPES:
        out["type"] = ctx["type"]
    if isinstance(ctx.get("div"), bool):
        out["div"] = ctx["div"]
    if isinstance(ctx.get("etf"), str) and ctx["etf"] in s.etfs:
        out["etf"] = ctx["etf"]
    y = ctx.get("year")
    if isinstance(y, int) and not isinstance(y, bool) and 2003 <= y <= 2100:
        out["year"] = y
    m = ctx.get("monthly")
    if isinstance(m, (int, float)) and not isinstance(m, bool) and 100 <= m <= 10_000_000:
        out["monthly"] = int(m)
    st = ctx.get("start")
    if isinstance(st, str) and re.fullmatch(r"(19|20)\d\d-(0[1-9]|1[0-2])", st):
        out["start"] = st
    return out


class Agent:
    """mode: full (工具 + RAG + 數字填入與檢查) / rag_only (只有 RAG) / llm_only (純 LLM)。後兩種只用在實驗一的對照組。"""

    def __init__(self, llm=None, planner_model: str | None = None, writer_model: str | None = None, mode: str = "full"):
        self.llm = llm or get_llm(); self.mode = mode
        self.planner_model = planner_model or config.PLANNER_MODEL; self.writer_model = writer_model or config.WRITER_MODEL

    # ---------- 規劃 ----------
    def plan(self, q: str, ctx: dict | None, trace: dict) -> Plan:
        guard = is_refusal(q)   # 規則版拒答守門，和 LLM 的判斷各自獨立
        plan = None
        if self.llm.name != "mock":
            try:
                plan, log = llm_plan(self.llm, self.planner_model, q, ctx); trace["planner"] = {"by": self.planner_model, "attempts": log}
            except LLMError as e:
                trace["planner"] = {"by": self.planner_model, "error": str(e)}
        if plan is None:
            obj = rule_plan(q, ctx); plan, err = validate_plan(obj)
            trace.setdefault("planner", {})["fallback"] = "rule"
            if plan is None:
                trace["planner"]["rule_error"] = err; plan, _ = validate_plan(HELP_PLAN)
        unk = unknown_codes(q)
        if unk and not guard and not any(k in q for k in get_store().etfs):
            plan = Plan(type="help", tools=[], reason="城市沒有收錄這檔 ETF", focus={"unknown": unk}); trace["planner"]["unknown_etf"] = unk
        if guard and plan.type != "refuse":
            keep = [t for t in plan.tools if t.name in ("get_return", "get_dividends")][:1]
            plan = Plan(type="refuse", tools=keep, reason="規則守門：預測漲跌或投資建議"); trace["planner"]["guard"] = True
        return plan

    # ---------- 執行 ----------
    def run_tools(self, plan: Plan) -> list[ToolResult]:
        out = []
        for call in plan.tools:
            try:
                out.append(TOOLS[call.name](**call.args))
            except Exception as e:  # 工具出錯不讓整個回答失敗
                out.append(ToolResult(call.name, call.args, ok=False, error=f"{call.name} 執行失敗：{e}"))
        return out

    # ---------- 撰寫與檢查 ----------
    def write(self, plan: Plan, results: list[ToolResult], book: FactBook, q: str, role: dict, trace: dict) -> dict:
        kb = next((r for r in results if r.name == "search_knowledge" and r.ok), None)
        allowed = "\n".join(d["text"] for d in kb.data["_docs"][:2]) if kb else ""
        allowed += "\n" + "\n".join(str(v) for r in results for k, v in r.data.items() if k.endswith("_label"))   # 資料版本的說明文字 (例如「2025 年整理」) 不算數字
        allowed += "\n" + " ".join(plan.focus.get("unknown") or [])   # 城市沒有收錄的 ETF 代號 (例如 00940) 可以照寫
        attempts = []
        llm_down = "error" in trace.get("planner", {})   # 規劃時 Groq 已經失敗 (限流、逾時)，這題不再讓使用者等寫作
        if self.llm.name != "mock" and plan.type not in ("scene", "help") and not llm_down:
            feedback = ""
            for i in range(2):
                try:
                    draft = self.llm.chat(self.writer_model, writer_messages(plan, results, book, q, role, feedback), temperature=0.3, max_tokens=700)
                except LLMError as e:
                    attempts.append({"by": self.writer_model, "error": str(e)}); break
                if len(draft.strip()) < 10:   # 空白或太短的回答不能當成通過
                    attempts.append({"by": self.writer_model, "draft": draft.strip(), "ok": False, "message": "回答是空的"}); feedback = "上一版沒有寫出內容，請寫出完整的回答。"; continue
                chk = fill_and_check(draft.strip(), book, allowed)
                bad = policy_check(chk["text"])
                if bad:   # 數字都對，但出現買賣建議或系統設定，同樣退回
                    chk["ok"] = False; chk["message"] += f"回答不能出現這些用語：{'、'.join(bad)}。不要給買賣建議、不要評價好壞、不要提到系統設定。"
                attempts.append({"by": self.writer_model, "draft": draft.strip(), "ok": chk["ok"], "message": chk["message"]})
                if chk["ok"]:
                    trace["writer"] = {"attempts": attempts, "final": "llm"}; return chk
                feedback = chk["message"]
        draft = template_write(plan, results, q); chk = fill_and_check(draft, book, allowed)
        attempts.append({"by": "template", "draft": draft, "ok": chk["ok"], "message": chk["message"]})
        trace["writer"] = {"attempts": attempts, "final": "template"}
        return chk

    # ---------- 對外 ----------
    def ask(self, question: str, context: dict | None = None) -> dict:
        t0 = time.time(); q = normalize_question(question); trace: dict = {}
        if self.mode != "full":
            return self._baseline(q, t0)
        plan = self.plan(q, clean_context(context), trace)
        return self.answer_plan(plan, q, trace, t0)

    def answer_plan(self, plan: Plan, q: str, trace: dict | None = None, t0: float | None = None) -> dict:
        """執行一份已驗證的計畫 (ask 的後半段；持股確認後也直接走這裡)"""
        trace = trace if trace is not None else {}; t0 = t0 or time.time()
        results = self.run_tools(plan)
        book = FactBook()
        for r in results:
            book.add_all(r.facts)
        role = role_of(plan, results)
        chk = self.write(plan, results, book, q, role, trace)
        scene = derive_scene(plan, results)
        dca = next((r for r in results if r.name == "simulate_dca" and r.ok), None)
        ctx = {"type": plan.type}
        div = next((r for r in results if r.name == "get_dividends"), None)
        if div:
            ctx.update(div=True, etf=div.args["etf"], year=div.args.get("year"))
        if dca:
            ctx.update(etf=dca.args["etf"], monthly=dca.args["monthly"], start=dca.args["start"])
        return {
            "question": q, "answer": to_tw(chk["text"]), "role": role, "type": plan.type, "refused": plan.type == "refuse",
            "plan": {"type": plan.type, "tools": [c.model_dump() for c in plan.tools], "scene": [a["name"] for a in scene], "reason": plan.reason},
            "tool_results": [r.to_dict() for r in results], "facts": book.to_dict(), "scene": scene,
            "check": {"ok": chk["ok"], "used": chk["used"], "unknown": chk["unknown"], "stray": chk["stray"]},
            "sources": footer(results), "notes": list(dict.fromkeys(r.note for r in results if r.note)), "followups": followups(plan, results),
            "context": ctx, "trace": trace, "llm": self.llm.name, "elapsed": round(time.time() - t0, 3),
        }

    def _baseline(self, q: str, t0: float) -> dict:
        """實驗一的對照組：A 純 LLM、B 只有 RAG。不經過工具與數字檢查。"""
        sys = "你是 ETF 問答助理，用繁體中文回答，三到六句話。不預測漲跌、不建議買賣。"
        msgs = [{"role": "system", "content": sys}]; src = []
        if self.mode == "rag_only":
            r = TOOLS["search_knowledge"](query=q)
            if r.ok:
                msgs.append({"role": "system", "content": "參考文件：\n" + "\n\n".join(f"《{d['title']}》\n{d['text'][:1500]}" for d in r.data["_docs"][:2])}); src = r.sources
        msgs.append({"role": "user", "content": q})
        ans = self.llm.chat(self.writer_model, msgs, temperature=0.3, max_tokens=700)
        return {"question": q, "answer": to_tw(ans.strip()), "type": self.mode, "facts": {}, "scene": [], "sources": src, "check": None,
                "refused": None, "llm": self.llm.name, "elapsed": round(time.time() - t0, 3)}
