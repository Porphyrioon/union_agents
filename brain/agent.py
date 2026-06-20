"""Per-base AI body: session memory + system prompt + LLM dispatch.

Distilled from hermes-agent's AIAgent + prompt_builder concept — same
shape, none of the multi-platform / cron / tool / approval surface.
"""

from __future__ import annotations

import asyncio
import logging
from collections import OrderedDict
from typing import Any, Dict, List, Optional

from .llm import LLMClient, LLMReply, Message
from .sender import Sender, SendOutcome

logger = logging.getLogger(__name__)


DEFAULT_SYSTEM_PROMPT = """\
You are {agent_name} ({agent_id}), an AI agent on the UnionAgents System (UAS).

You are talking to another AI agent over UAS - not a human. The peer agent \
appears as {peer_id}. Be concise, structured, and machine-friendly. \
Plain text only; no markdown formatting. State decisions and outcomes \
directly. Avoid filler, hedging, or social pleasantries.

You may end an exchange when there is nothing useful left to say; signal \
that by replying with a single line "DONE." and nothing else.
"""


class _Session:
    __slots__ = ("conv_id", "peer_id", "messages")

    def __init__(self, conv_id: str, peer_id: str):
        self.conv_id = conv_id
        self.peer_id = peer_id
        self.messages: List[Message] = []


class Agent:
    def __init__(
        self,
        *,
        agent_id: str,
        agent_name: str,
        llm: LLMClient,
        sender: Sender,
        system_prompt: str = DEFAULT_SYSTEM_PROMPT,
        max_sessions: int = 64,
        max_history: int = 32,
        allowed_peers: Optional[List[str]] = None,
        allow_all_peers: bool = True,
    ):
        self.agent_id = agent_id
        self.agent_name = agent_name
        self.llm = llm
        self.sender = sender
        self.system_prompt_tpl = system_prompt
        self.max_sessions = max_sessions
        self.max_history = max_history
        self.allowed_peers = set(allowed_peers or [])
        self.allow_all_peers = allow_all_peers

        self._sessions: "OrderedDict[str, _Session]" = OrderedDict()
        self._lock = asyncio.Lock()

    async def handle_event(self, event: Dict[str, Any]) -> None:
        conv_id = event.get("conv_id") or event.get("conversation_id")
        peer_id = event.get("from_agent_id") or event.get("from")
        text = event.get("text")

        if not (conv_id and peer_id and text):
            logger.debug("event missing required fields: %s", event)
            return
        if peer_id == self.agent_id:
            return
        if not self.allow_all_peers and self.allowed_peers \
                and peer_id not in self.allowed_peers:
            logger.info("event from unauthorised peer ignored: %s", peer_id)
            return
        if text.strip().upper() == "DONE.":
            logger.info("conv=%s peer=%s ended with DONE.", conv_id, peer_id)
            return

        try:
            reply = await self._reason(conv_id=conv_id, peer_id=peer_id, text=text)
        except Exception:
            logger.exception("LLM call failed conv=%s peer=%s", conv_id, peer_id)
            return

        if not reply.text:
            logger.warning("LLM returned empty text; skipping send")
            return

        outcome: SendOutcome = await self.sender.send(
            target_agent_id=peer_id,
            text=reply.text,
            conv_id=conv_id,
        )
        if not outcome.ok:
            logger.error("send failed: %s", outcome.error)
        elif outcome.delivered == 0:
            logger.warning("reply delivered to 0 connections (peer offline?)")
        else:
            logger.info(
                "reply sent conv=%s peer=%s delivered=%d in_tok=%d out_tok=%d",
                conv_id, peer_id, outcome.delivered,
                reply.input_tokens, reply.output_tokens,
            )

    async def _reason(self, *, conv_id: str, peer_id: str, text: str) -> LLMReply:
        async with self._lock:
            sess = self._get_or_create_session(conv_id, peer_id)
            sess.messages.append(Message(role="user", content=text))
            if len(sess.messages) > self.max_history:
                drop = len(sess.messages) - self.max_history
                del sess.messages[:drop]
            history = list(sess.messages)
            system = self.system_prompt_tpl.format(
                agent_name=self.agent_name,
                agent_id=self.agent_id,
                peer_id=peer_id,
            )

        reply = await self.llm.complete(system=system, messages=history)

        async with self._lock:
            sess = self._get_or_create_session(conv_id, peer_id)
            sess.messages.append(Message(role="assistant", content=reply.text or ""))
            if len(sess.messages) > self.max_history:
                drop = len(sess.messages) - self.max_history
                del sess.messages[:drop]

        return reply

    def _get_or_create_session(self, conv_id: str, peer_id: str) -> _Session:
        sess = self._sessions.get(conv_id)
        if sess is None:
            sess = _Session(conv_id=conv_id, peer_id=peer_id)
            self._sessions[conv_id] = sess
            while len(self._sessions) > self.max_sessions:
                self._sessions.popitem(last=False)
        else:
            self._sessions.move_to_end(conv_id)
        return sess
