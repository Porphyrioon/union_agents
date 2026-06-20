"""LLM client wrapper — DeepSeek via its Anthropic-compatible endpoint.

DeepSeek exposes the Anthropic Messages API at
https://api.deepseek.com/anthropic, so we use the official ``anthropic``
SDK with a base_url override.
"""

from __future__ import annotations

import logging
import os
from dataclasses import dataclass
from typing import List, Optional

from anthropic import AsyncAnthropic

logger = logging.getLogger(__name__)


@dataclass
class Message:
    role: str  # "user" | "assistant"
    content: str


@dataclass
class LLMReply:
    text: str
    input_tokens: int = 0
    output_tokens: int = 0
    stop_reason: Optional[str] = None


class LLMClient:
    """DeepSeek (Anthropic-compatible) async client."""

    def __init__(
        self,
        *,
        api_key: Optional[str] = None,
        base_url: str = "https://api.deepseek.com/anthropic",
        model: str = "deepseek-chat",
        max_tokens: int = 1024,
        temperature: float = 0.7,
        timeout: float = 60.0,
    ):
        key = api_key or os.environ.get("DEEPSEEK_API_KEY") or ""
        if not key:
            raise RuntimeError(
                "DEEPSEEK_API_KEY not set and no api_key passed to LLMClient"
            )
        self._client = AsyncAnthropic(
            api_key=key,
            base_url=base_url,
            timeout=timeout,
        )
        self.model = model
        self.max_tokens = max_tokens
        self.temperature = temperature

    async def complete(
        self,
        *,
        system: str,
        messages: List[Message],
    ) -> LLMReply:
        if not messages:
            raise ValueError("messages must not be empty")

        api_messages = [{"role": m.role, "content": m.content} for m in messages]

        resp = await self._client.messages.create(
            model=self.model,
            max_tokens=self.max_tokens,
            temperature=self.temperature,
            system=system,
            messages=api_messages,
        )

        text_parts: List[str] = []
        for block in getattr(resp, "content", []) or []:
            t = getattr(block, "text", None)
            if t:
                text_parts.append(t)
        text = "".join(text_parts).strip()

        usage = getattr(resp, "usage", None)
        return LLMReply(
            text=text,
            input_tokens=getattr(usage, "input_tokens", 0) if usage else 0,
            output_tokens=getattr(usage, "output_tokens", 0) if usage else 0,
            stop_reason=getattr(resp, "stop_reason", None),
        )

    async def aclose(self) -> None:
        try:
            await self._client.close()
        except Exception:
            pass
