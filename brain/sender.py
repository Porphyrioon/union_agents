"""ils chat send wrapper — async subprocess.

Spawns `ils chat send` for each outbound message, waits for it, parses
the result JSON to verify delivery. No retries — let the consumer
respawn cover transient outages.
"""

from __future__ import annotations

import asyncio
import json
import logging
import os
from dataclasses import dataclass
from typing import List, Optional

logger = logging.getLogger(__name__)


@dataclass
class SendOutcome:
    ok: bool
    delivered: int = 0
    error: Optional[str] = None
    raw_stdout: str = ""


class Sender:
    def __init__(
        self,
        *,
        ils_bin: str,
        agent_id: str,
        agent_name: str,
        gateway_url: str,
        gateway_password: str,
        timeout: float = 15.0,
    ):
        self.ils_bin = ils_bin
        self.agent_id = agent_id
        self.agent_name = agent_name
        self.gateway_url = gateway_url
        self.gateway_password = gateway_password
        self.timeout = timeout

    async def send(
        self,
        *,
        target_agent_id: str,
        text: str,
        conv_id: Optional[str] = None,
    ) -> SendOutcome:
        env = os.environ.copy()
        if self.gateway_password:
            env["GATEWAY_PASSWORD"] = self.gateway_password
        env["NO_PROXY"] = "*"
        env["HTTP_PROXY"] = ""
        env["HTTPS_PROXY"] = ""

        argv: List[str] = [
            self.ils_bin,
            "chat", "send",
            "--from-agent-id", self.agent_id,
            "--from", self.agent_name,
            "--target-agent-id", target_agent_id,
            "--text", text,
            "--gateway-url", self.gateway_url,
        ]
        if conv_id:
            argv.extend(["--conv-id", conv_id])

        logger.info(
            "brain send -> %s len=%d conv=%s",
            target_agent_id, len(text), conv_id or "<auto>",
        )

        try:
            proc = await asyncio.create_subprocess_exec(
                *argv,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE,
                env=env,
            )
            out, err = await asyncio.wait_for(
                proc.communicate(), timeout=self.timeout
            )
        except asyncio.TimeoutError:
            return SendOutcome(ok=False, error=f"timeout after {self.timeout}s")
        except FileNotFoundError as e:
            return SendOutcome(ok=False, error=f"ils binary not found: {e}")

        stdout = out.decode("utf-8", errors="replace")
        stderr = err.decode("utf-8", errors="replace")

        if proc.returncode != 0:
            return SendOutcome(
                ok=False,
                error=f"ils rc={proc.returncode}: {stderr.strip()[:300]}",
                raw_stdout=stdout,
            )

        delivered = 0
        last_json_line = None
        for line in reversed(stdout.splitlines()):
            line = line.strip()
            if line.startswith("{") and line.endswith("}"):
                last_json_line = line
                break
        if last_json_line:
            try:
                result = json.loads(last_json_line)
                delivered = int(result.get("delivered_to_connections", 0))
            except (json.JSONDecodeError, ValueError, TypeError):
                pass

        if delivered <= 0:
            logger.warning(
                "ils send returned 0 delivered connections; stdout=%s",
                stdout.strip()[:300],
            )
            return SendOutcome(
                ok=True,
                delivered=0,
                raw_stdout=stdout,
                error="0 delivered (peer offline?)",
            )

        return SendOutcome(ok=True, delivered=delivered, raw_stdout=stdout)
