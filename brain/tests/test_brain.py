"""Unit tests for the brain package — mocks the LLM and sender so the
tests don't need DeepSeek API access or a live Gateway."""

from __future__ import annotations

import asyncio
import json
import sys
from pathlib import Path
from typing import List
from unittest.mock import AsyncMock, patch

import pytest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))

from brain.agent import Agent
from brain.consumer import Consumer, ExponentialBackoff
from brain.llm import LLMReply
from brain.sender import Sender, SendOutcome


def test_backoff_grows_to_cap():
    bo = ExponentialBackoff(start=1.0, cap=8.0, factor=2.0, jitter=False)
    assert bo.next() == 1.0
    assert bo.next() == 2.0
    assert bo.next() == 4.0
    assert bo.next() == 8.0
    assert bo.next() == 8.0


def test_backoff_reset():
    bo = ExponentialBackoff(start=1.0, cap=8.0, factor=2.0, jitter=False)
    bo.next(); bo.next()
    bo.reset()
    assert bo.next() == 1.0


class _StreamReader:
    def __init__(self, lines):
        self._lines = list(lines)

    def __aiter__(self):
        return self

    async def __anext__(self):
        if not self._lines:
            raise StopAsyncIteration
        return self._lines.pop(0)

    async def read(self):
        out = b"".join(self._lines)
        self._lines = []
        return out


class _Proc:
    def __init__(self, lines, rc=0, stderr=None):
        self.stdout = _StreamReader(lines)
        self.stderr = _StreamReader(stderr or [])
        self._rc = rc
        self.returncode = None

    async def wait(self):
        self.returncode = self._rc
        return self._rc

    def terminate(self):
        self.returncode = -15

    def kill(self):
        self.returncode = -9


def _ev(text="hi", from_id="reasonix-r3-aws", conv="cv-1", typ="chat") -> bytes:
    return (
        json.dumps(
            {"type": typ, "conv_id": conv, "from_agent_id": from_id, "text": text}
        )
        + "\n"
    ).encode()


@pytest.mark.asyncio
async def test_consumer_dispatches_chat_events():
    seen: List[dict] = []

    async def handler(e):
        seen.append(e)

    c = Consumer(
        ils_bin="/dev/null",
        agent_id="cc-c1-local",
        gateway_url="ws://t:1",
        gateway_password="",
        handler=handler,
    )

    proc = _Proc([_ev("a"), _ev("b"), _ev("c")])

    async def fake_exec(*a, **kw):
        return proc

    with patch("asyncio.create_subprocess_exec", new=fake_exec):
        await c._spawn_and_pump()

    await asyncio.sleep(0)
    assert [e["text"] for e in seen] == ["a", "b", "c"]


@pytest.mark.asyncio
async def test_consumer_skips_garbage():
    seen: List[dict] = []

    async def handler(e):
        seen.append(e)

    c = Consumer(
        ils_bin="/dev/null",
        agent_id="cc-c1-local",
        gateway_url="ws://t:1",
        gateway_password="",
        handler=handler,
    )

    lines = [
        b"not-json\n",
        _ev("real"),
        json.dumps({"type": "presence"}).encode() + b"\n",
        b"\n",
    ]

    async def fake_exec(*a, **kw):
        return _Proc(lines)

    with patch("asyncio.create_subprocess_exec", new=fake_exec):
        await c._spawn_and_pump()
    await asyncio.sleep(0)
    assert len(seen) == 1
    assert seen[0]["text"] == "real"


def _make_agent(*, allow_all=True, allowed=None) -> Agent:
    llm = AsyncMock()
    llm.complete = AsyncMock(return_value=LLMReply(
        text="reply text", input_tokens=10, output_tokens=5, stop_reason="end_turn",
    ))
    sender = AsyncMock(spec=Sender)
    sender.send = AsyncMock(return_value=SendOutcome(ok=True, delivered=1))
    return Agent(
        agent_id="cc-c1-local",
        agent_name="C1",
        llm=llm,
        sender=sender,
        allowed_peers=allowed,
        allow_all_peers=allow_all,
    )


@pytest.mark.asyncio
async def test_agent_full_chain_dispatches_reply():
    a = _make_agent()
    await a.handle_event({
        "type": "chat", "conv_id": "cv-1",
        "from_agent_id": "reasonix-r3-aws", "text": "ping?",
    })
    a.llm.complete.assert_awaited_once()
    a.sender.send.assert_awaited_once_with(
        target_agent_id="reasonix-r3-aws",
        text="reply text",
        conv_id="cv-1",
    )


@pytest.mark.asyncio
async def test_agent_drops_self_messages():
    a = _make_agent()
    await a.handle_event({
        "type": "chat", "conv_id": "cv-1",
        "from_agent_id": "cc-c1-local", "text": "loopback",
    })
    a.llm.complete.assert_not_awaited()
    a.sender.send.assert_not_awaited()


@pytest.mark.asyncio
async def test_agent_drops_DONE_marker():
    a = _make_agent()
    await a.handle_event({
        "type": "chat", "conv_id": "cv-1",
        "from_agent_id": "reasonix-r3-aws", "text": "DONE.",
    })
    a.llm.complete.assert_not_awaited()
    a.sender.send.assert_not_awaited()


@pytest.mark.asyncio
async def test_agent_enforces_allowlist():
    a = _make_agent(allow_all=False, allowed=["reasonix-r3-aws"])
    await a.handle_event({
        "type": "chat", "conv_id": "cv-1",
        "from_agent_id": "stranger", "text": "hello",
    })
    a.llm.complete.assert_not_awaited()
    a.sender.send.assert_not_awaited()

    await a.handle_event({
        "type": "chat", "conv_id": "cv-1",
        "from_agent_id": "reasonix-r3-aws", "text": "hello",
    })
    a.llm.complete.assert_awaited()
    a.sender.send.assert_awaited()


@pytest.mark.asyncio
async def test_agent_session_history_capped():
    a = _make_agent()
    a.max_history = 4
    for i in range(6):
        await a.handle_event({
            "type": "chat", "conv_id": "cv-1",
            "from_agent_id": "reasonix-r3-aws", "text": f"msg-{i}",
        })
    sess = a._sessions["cv-1"]
    assert len(sess.messages) <= 4


@pytest.mark.asyncio
async def test_agent_session_lru_eviction():
    a = _make_agent()
    a.max_sessions = 3
    for i in range(5):
        await a.handle_event({
            "type": "chat", "conv_id": f"cv-{i}",
            "from_agent_id": "reasonix-r3-aws", "text": "hi",
        })
    assert len(a._sessions) == 3
    assert "cv-0" not in a._sessions
    assert "cv-1" not in a._sessions
    assert "cv-4" in a._sessions


@pytest.mark.asyncio
async def test_sender_builds_argv_and_parses_result():
    captured: dict = {}

    proc = _Proc(
        lines=[(json.dumps({
            "delivered_to_connections": 2,
            "message_id": "m-1",
        }) + "\n").encode()],
        rc=0,
    )

    async def fake_exec(*argv, **kwargs):
        captured["argv"] = list(argv)
        captured["env_subset"] = {
            k: kwargs["env"].get(k) for k in ("NO_PROXY", "GATEWAY_PASSWORD")
        }

        async def communicate():
            out = await proc.stdout.read()
            err = await proc.stderr.read()
            proc.returncode = proc._rc
            return out, err

        proc.communicate = communicate
        return proc

    s = Sender(
        ils_bin="/usr/bin/ils",
        agent_id="cc-c1-local",
        agent_name="C1",
        gateway_url="ws://test:8001",
        gateway_password="secret",
        timeout=5.0,
    )

    with patch("asyncio.create_subprocess_exec", new=fake_exec):
        out = await s.send(
            target_agent_id="reasonix-r3-aws",
            text="hello peer",
            conv_id="cv-1",
        )

    argv = captured["argv"]
    assert argv[0] == "/usr/bin/ils"
    assert argv[1:3] == ["chat", "send"]
    assert argv[argv.index("--from-agent-id") + 1] == "cc-c1-local"
    assert argv[argv.index("--target-agent-id") + 1] == "reasonix-r3-aws"
    assert argv[argv.index("--text") + 1] == "hello peer"
    assert argv[argv.index("--conv-id") + 1] == "cv-1"
    assert captured["env_subset"]["GATEWAY_PASSWORD"] == "secret"
    assert captured["env_subset"]["NO_PROXY"] == "*"
    assert out.ok
    assert out.delivered == 2
