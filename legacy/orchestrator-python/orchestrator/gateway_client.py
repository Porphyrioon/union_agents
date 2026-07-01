"""Gateway client — manages auth token and HTTP dispatch calls.

Shared by main.py (task/session notify) and scanner.py (redispatch loop).
Token is cached in module state; refreshed on 401 or TTL expiry.

Dispatch flow:
  1. Task created → notify_gateway_task_dispatch() sends /tasks/dispatch
  2. Scanner re-dispatches stale queued tasks every cycle
  3. Gateway routes to the appropriate agent (claude_code, reasonix, etc.)
  4. Agent polls orchestrator directly, not through gateway
"""
from __future__ import annotations

import json
import logging
import os
import time
import urllib.error
import urllib.request
from typing import Any

logger = logging.getLogger("***REMOVED***.gateway_client")

GATEWAY_URL = os.environ.get("STREAMING_GATEWAY_URL", "http://***REMOVED***:8001")
# Credentials: prefer dedicated GATEWAY_AUTH_* vars; fall back to AUTH_* (same .env)
_GW_USERNAME = os.environ.get("GATEWAY_AUTH_USERNAME") or os.environ.get("AUTH_USERNAME", "admin")
_GW_PASSWORD = os.environ.get("GATEWAY_AUTH_PASSWORD") or os.environ.get("AUTH_PASSWORD", "")

_TOKEN: str = ""
_TOKEN_TS: float = 0.0
_TOKEN_TTL = 3300  # refresh 55 min — gateway HMAC tokens carry a timestamp


def _login() -> str:
    global _TOKEN, _TOKEN_TS
    body = json.dumps({"username": _GW_USERNAME, "password": _GW_PASSWORD}).encode()
    req = urllib.request.Request(
        f"{GATEWAY_URL.rstrip('/')}/auth/login",
        data=body,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    resp = urllib.request.urlopen(req, timeout=5)
    data = json.loads(resp.read())
    _TOKEN = data.get("token", "")
    _TOKEN_TS = time.monotonic()
    logger.info("gateway_client: token refreshed (len=%d)", len(_TOKEN))
    return _TOKEN


def _get_token() -> str:
    if not _TOKEN or (time.monotonic() - _TOKEN_TS) > _TOKEN_TTL:
        _login()
    return _TOKEN


def gateway_post(path: str, payload: dict[str, Any], *, _retry: bool = True) -> bool:
    """POST to gateway with auth. Returns True on 2xx, False on failure.

    Retries once with a fresh token on 401.
    Never raises — caller should treat False as a soft failure.
    """
    try:
        token = _get_token()
    except Exception as exc:
        logger.warning("gateway_client: cannot get token — %s", exc)
        return False

    body = json.dumps(payload).encode()
    req = urllib.request.Request(
        f"{GATEWAY_URL.rstrip('/')}{path}",
        data=body,
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {token}",
        },
        method="POST",
    )
    try:
        urllib.request.urlopen(req, timeout=5)
        return True
    except urllib.error.HTTPError as exc:
        if exc.code == 401 and _retry:
            logger.warning("gateway_client: 401 on %s — refreshing token", path)
            _login()
            return gateway_post(path, payload, _retry=False)
        logger.warning("gateway_client: HTTP %d on %s", exc.code, path)
        return False
    except Exception as exc:
        logger.warning("gateway_client: error on %s — %s", path, exc)
        return False
