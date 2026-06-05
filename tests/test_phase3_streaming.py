from __future__ import annotations

import asyncio
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from streaming_gateway.main import (
    AgentStreamEvent,
    LauncherEvent,
    launcher_event_to_agent_event,
    publish_event,
    session_history,
    sse_frame,
)


def test_sse_frame_uses_agent_output_event() -> None:
    event = AgentStreamEvent(
        session_id="s1",
        agent_id="a1",
        type="text",
        payload={"content": "hello"},
    )

    frame = sse_frame(event)

    assert frame.startswith("event: agent_output\n")
    assert frame.endswith("\n\n")
    data = frame.split("data: ", 1)[1].strip()
    payload = json.loads(data)
    assert payload["session_id"] == "s1"
    assert payload["type"] == "text"
    assert payload["payload"]["content"] == "hello"


def test_launcher_stdout_maps_to_text_event() -> None:
    event = launcher_event_to_agent_event(
        "wuying-01",
        LauncherEvent(type="stdout", session_id="s1", data="line\n"),
    )

    assert event.session_id == "s1"
    assert event.agent_id == "wuying-01"
    assert event.type == "text"
    assert event.payload["content"] == "line\n"


def test_publish_event_keeps_session_history() -> None:
    async def run() -> None:
        event = AgentStreamEvent(
            session_id="history-test",
            agent_id="a1",
            type="phase",
            payload={"phase": "execute", "status": "start"},
        )
        await publish_event(event)
        assert session_history["history-test"][-1].msg_id == event.msg_id

    asyncio.run(run())
