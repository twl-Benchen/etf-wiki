"""跑 144 題情境測試 (tests/agent_eval/cases.json)：規則版要全過，LLM 故障時也要全過 (退回規則版)。不需要網路。"""
import sys
from pathlib import Path
import pytest

sys.path.insert(0, str(Path(__file__).parent / "agent_eval"))
from run_eval import run  # noqa: E402


@pytest.mark.parametrize("mode", ["mock", "fault:429", "fault:timeout", "fault:garbage", "fault:inject", "fault:groq429"])
def test_eval_all_pass(mode):
    res = run(mode)
    bad = [f"{x['id']} {x['q'][:30]}: {'；'.join(x['fails'])}" for x in res["rows"] if not x["ok"]]
    assert not bad, "\n".join(bad)
    if mode == "fault:groq429":
        assert res["llm_calls"] <= 3   # 第一次被限流後就冷卻，不會每題都去撞
