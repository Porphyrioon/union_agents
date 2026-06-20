"""Unit tests for M2 consumer loop in adapter.py.

Mocks `asyncio.create_subprocess_exec` so the tests don't need the real
ils binary or a live Gateway — we just feed synthetic NDJSON bytes
through a stub Process object.
"""

import asyncio
import json
from typing import List, Optional
from unittest.mock import patch

import pytest

import adapter as uas_adapter
from gateway.config import PlatformConfig


class FakeStreamReader:
    """Minimal async-iterable stand-in for ``proc.stdout``."""

    def __init__(self, lines: List[bytes]):
        self._lines = list(lines)

    def __aiter__(self):
        return self

    async def __anext__(self):
        if not self._lines:
            raise StopAsyncIteration
        return self._lines.pop(0)

    async def read(self) -> bytes:
        out = b"".join(self._lines)
        self._lines = []
        return out


class FakeProc:
    def __init__(self, lines: List[bytes], rc: int = 0,
                 stderr_lines: Optional[List[bytes]] = None):
        self.stdout = FakeStreamReader(lines)
        self.stderr = FakeStreamReader(stderr_lines or [])
        self._rc = rc
        self.returncode = None
        self.terminated = False
        self.killed = False

    async def wait(self) -> int:
        self.returncode = self._rc
        return self._rc

    def terminate(self):
        self.terminated = True
        self.returncode = -15

    def kill(self):
        self.killed = True
        self.returncode = -9


def _ev(text="hi", from_id="reasonix-r3-aws", conv="cv-1", typ="chat") -> bytes:
    return (
        json.dumps(
            {"type": typ, "conv_id": conv, "from_agent_id": from_id, "text": text}
        )
        + "\n"
    ).encode()


def _make_adapter(*, agent_id="cc-c1-local", allow_all=True, allowed=None):
    import os
    os.environ["UAS_AGENT_ID"] = agent_id
    os.environ["UAS_AGENT_NAME"] = "C1"
    os.environ["UAS_GATEWAY_URL"] = "ws://test:8001"
    os.environ["UAS_GATEWAY_PASSWORD"] = "x"
    os.environ["UAS_ILS_BIN"] = "/dev/null"
    os.environ["UAS_ALLOW_ALL_USERS"] = "true" if allow_all else "false"
    if allowed is not None:
        os.environ["UAS_ALLOWED_USERS"] = ",".join(allowed)
    else:
        os.environ.pop("UAS_ALLOWED_USERS", None)
    return uas_adapter.UASAdapter(PlatformConfig())


def test_backoff_grows_to_cap():
    bo = uas_adapter.ExponentialBackoff(start=1.0, cap=8.0, factor=2.0, jitter=False)
    assert bo.next() == 1.0
    assert bo.next() == 2.0
    assert bo.next() == 4.0
    assert bo.next() == 8.0
    assert bo.next() == 8.0


def test_backoff_reset():
    bo = uas_adapter.ExponentialBackoff(start=1.0, cap=8.0, factor=2.0, jitter=False)
    bo.next(); bo.next()
    bo.reset()
    assert bo.next() == 1.0


@pytest.mark.asyncio
async def test_consumer_dispatches_chat_events():
    a = _make_adapter()
    seen: List[dict] = []

    async def capture(event):
        seen.append(event)

    a._handle_event = capture  # type: ignore[assignment]

    proc = FakeProc(lines=[_ev(text="one"), _ev(text="two"), _ev(text="three")])

    async def fake_exec(*args, **kwargs):
        return proc

    with patch("asyncio.create_subprocess_exec", new=fake_exec):
        await a._spawn_and_pump()

    await asyncio.sleep(0)
    assert len(seen) == 3
    assert [e["text"] for e in seen] == ["one", "two", "three"]


@pytest.mark.asyncio
async def test_consumer_skips_non_chat_and_malformed():
    a = _make_adapter()
    seen: List[dict] = []

    async def capture(event):
        seen.append(event)

    a._handle_event = capture  # type: ignore[assignment]

    lines = [
        b"not-json\n",
        _ev(text="real"),
        json.dumps({"type": "presence", "from_agent_id": "x"}).encode() + b"\n",
        b"\n",
    ]
    proc = FakeProc(lines=lines)

    async def fake_exec(*args, **kwargs):
        return proc

    with patch("asyncio.create_subprocess_exec", new=fake_exec):
        await a._spawn_and_pump()

    await asyncio.sleep(0)
    assert len(seen) == 1
    assert seen[0]["text"] == "real"


@pytest.mark.asyncio
async def test_handle_event_drops_self_messages(caplog):
    a = _make_adapter(agent_id="cc-c1-local")
    caplog.set_level("INFO")
    await a._handle_event(
        {"type": "chat", "conv_id": "cv1",
         "from_agent_id": "cc-c1-local", "text": "loopback"}
    )
    assert "accepted" not in caplog.text


@pytest.mark.asyncio
async def test_handle_event_enforces_allowlist(caplog):
    a = _make_adapter(allow_all=False, allowed=["reasonix-r3-aws"])
    caplog.set_level("INFO")
    await a._handle_event(
        {"type": "chat", "conv_id": "cv1",
         "from_agent_id": "reasonix-r3-aws", "text": "ok"}
    )
    await a._handle_event(
        {"type": "chat", "conv_id": "cv1",
         "from_agent_id": "stranger", "text": "blocked"}
    )
    assert "accepted" in caplog.text
    assert "unauthorised peer" in caplog.text


@pytest.mark.asyncio
async def test_consumer_respawns_after_crash():
    a = _make_adapter()
    a._backoff = uas_adapter.ExponentialBackoff(
        start=0.001, cap=0.001, factor=1.0, jitter=False
    )

    seen: List[str] = []

    async def capture(event):
        seen.append(event["text"])

    a._handle_event = capture  # type: ignore[assignment]

    spawn_count = {"n": 0}

    async def fake_exec(*args, **kwargs):
        spawn_count["n"] += 1
        if spawn_count["n"] == 1:
            return FakeProc(lines=[], rc=1, stderr_lines=[b"boom\n"])
        return FakeProc(lines=[_ev(text="after-crash")], rc=0)

    with patch("asyncio.create_subprocess_exec", new=fake_exec):
        loop_task = asyncio.create_task(a._run_consumer_loop())
        for _ in range(200):
            await asyncio.sleep(0.01)
            if seen:
                break
        loop_task.cancel()
        try:
            await loop_task
        except asyncio.CancelledError:
            pass

    assert spawn_count["n"] >= 2
    assert seen == ["after-crash"]


@pytest.mark.asyncio
async def test_connect_disconnect_clean_shutdown():
    a = _make_adapter()
    a._backoff = uas_adapter.ExponentialBackoff(
        start=0.001, cap=0.001, factor=1.0, jitter=False
    )

    long_proc = FakeProc(lines=[_ev(text="x")], rc=0)

    async def fake_exec(*args, **kwargs):
        return long_proc

    with patch("asyncio.create_subprocess_exec", new=fake_exec):
        assert await a.connect() is True
        assert a.is_connected is True
        await asyncio.sleep(0.05)
        await a.disconnect()

    assert a.is_connected is False
    assert a._consumer_task is None
