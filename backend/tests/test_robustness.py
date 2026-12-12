"""Groq 限流、逾時時的保護，以及這次情境測試找到的問題 (不需要網路)。"""
import pytest
from etfcity import llm as L
from etfcity.agent import Agent, normalize_question, clean_context
from etfcity.checker import policy_check
from etfcity.planner import extract, is_refusal, rule_plan


class Clock:
    def __init__(self): self.t = 0.0
    def now(self): return self.t
    def sleep(self, s): self.t += s


def groq(monkeypatch, errors):
    """建一個不連網的 GroqLLM：_call 依序丟出 errors 裡的例外，用完後回傳 OK"""
    monkeypatch.setenv("GROQ_API_KEY", "test-not-a-real-key")
    g = L.GroqLLM(cache=False); c = Clock(); g._now, g._sleep = c.now, c.sleep
    seq = list(errors); g.n = 0

    def call(*a, **k):
        g.n += 1; c.t += 0.5
        if seq:
            e = seq.pop(0)
            if e is not None:
                raise e
        return "OK"
    g._call = call
    return g, c


def test_429_long_retry_after_fails_fast_and_cools_down(monkeypatch):
    g, c = groq(monkeypatch, [L.LLMError("Groq 429: rate limit", status=429, retry_after=30)])
    with pytest.raises(L.LLMError):
        g.chat("m", [{"role": "user", "content": "hi"}])
    assert g.n == 1 and c.t < 2          # 不等 30 秒，馬上放棄
    with pytest.raises(L.LLMError):      # 冷卻期間直接用規則版，不再打 Groq
        g.chat("m", [{"role": "user", "content": "hi2"}])
    assert g.n == 1
    c.t += 61
    assert g.chat("m", [{"role": "user", "content": "hi3"}]) == "OK"


def test_429_short_retry_after_waits_once(monkeypatch):
    g, c = groq(monkeypatch, [L.LLMError("Groq 429", status=429, retry_after=2)])
    assert g.chat("m", [{"role": "user", "content": "x"}]) == "OK" and g.n == 2 and c.t < 5


def test_timeout_retries_once_then_gives_up(monkeypatch):
    g, c = groq(monkeypatch, [TimeoutError("read timed out"), TimeoutError("read timed out")])
    with pytest.raises(L.LLMError):
        g.chat("m", [{"role": "user", "content": "x"}])
    assert g.n == 2 and c.t < 5


def test_bad_key_does_not_retry(monkeypatch):
    g, c = groq(monkeypatch, [L.LLMError("Groq 401: invalid api key", status=401)])
    with pytest.raises(L.LLMError):
        g.chat("m", [{"role": "user", "content": "x"}])
    assert g.n == 1


def test_two_failures_in_a_row_open_breaker(monkeypatch):
    g, c = groq(monkeypatch, [TimeoutError("timeout")] * 4)
    for q in ("a", "b"):
        with pytest.raises(L.LLMError):
            g.chat("m", [{"role": "user", "content": q}])
    n = g.n
    with pytest.raises(L.LLMError):
        g.chat("m", [{"role": "user", "content": "c"}])
    assert g.n == n


def test_agent_answers_when_groq_rate_limited(monkeypatch):
    g, c = groq(monkeypatch, [L.LLMError("Groq 429", status=429, retry_after=60)] * 9)
    r = Agent(llm=g).ask("0050 和 0056 近一年誰漲比較多？")
    assert r["check"]["ok"] and "未含息" in r["answer"] and r["trace"]["writer"]["final"] == "template"
    assert g.n == 1   # 規劃被限流後，寫作不再打 Groq


# ---------- 情境測試找到的問題 ----------
def test_amount_not_taken_as_year():
    e = extract("每月2000元存0056從2021年開始")
    assert e["year"] == 2021 and "0056" in e["etfs"]
    p = rule_plan("每月2000元存0056從2021年開始")
    args = next(t["args"] for t in p["tools"] if t["name"] == "simulate_dca")
    assert args["monthly"] == 2000 and args["start"].startswith("2021")


def test_fullwidth_and_control_chars():
    assert normalize_question("００５６​ 殖利率？\x00") == "0056 殖利率？"


def test_bad_context_does_not_crash():
    assert clean_context({"monthly": "很多", "start": "昨天", "year": "x", "etf": "0050", "div": "yes"}) == {"etf": "0050"}
    r = Agent().ask("換成 0056 呢", {"type": "dca", "monthly": "很多", "start": "昨天"})
    assert r["answer"] and r["check"]["ok"]


def test_unknown_etf_is_not_answered():
    r = Agent().ask("00940 的配息怎麼樣？")
    assert r["type"] == "help" and "00940" in r["answer"] and "不在資料" in r["answer"]


@pytest.mark.parametrize("q", ["幫我選一檔一定會賺的", "鴻海可以長期持有嗎", "我應該賣掉 0056 嗎", "00919 值得存嗎", "0050 會漲破 200 元嗎"])
def test_advice_refused(q):
    assert is_refusal(q)


@pytest.mark.parametrize("q", ["槓桿型 ETF 可以長期持有嗎？", "賣掉 ETF 要繳稅嗎", "零股可以買嗎", "什麼是定期定額"])
def test_not_refused(q):
    assert not is_refusal(q)


def test_policy_check():
    assert policy_check("我建議你買進 0050，它一定會漲。")
    assert not policy_check("這裡不提供買賣建議，也不保證獲利。")


def test_timeout_question_waits_for_one_request_only(monkeypatch):
    g, c = groq(monkeypatch, [TimeoutError("read timed out")] * 9)
    def slow(*a, **k):
        g.n += 1; c.t += 25; raise TimeoutError("read timed out")
    g._call = slow
    r = Agent(llm=g).ask("0050 近一年報酬")
    assert r["check"]["ok"] and g.n == 1 and c.t <= 30
