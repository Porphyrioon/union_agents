from __future__ import annotations

import argparse
import json
import os
import socket
from typing import Any
from urllib import error, request

from worker.fingerprint import collect_fingerprint


DEFAULT_ORCHESTRATOR_URL = "http://***REMOVED***:8000"


def post_json(base_url: str, path: str, payload: dict[str, Any]) -> dict[str, Any]:
    url = f"{base_url.rstrip('/')}{path}"
    data = json.dumps(payload).encode("utf-8")
    req = request.Request(
        url,
        data=data,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with request.urlopen(req, timeout=30) as resp:
            body = resp.read().decode("utf-8")
    except error.HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"POST {url} failed with HTTP {exc.code}: {detail}") from exc
    except error.URLError as exc:
        raise RuntimeError(f"POST {url} failed: {exc.reason}") from exc

    if not body:
        return {}
    return json.loads(body)


def register_worker(args: argparse.Namespace) -> int:
    fingerprint = collect_fingerprint(args.workspace_root)
    payload = {
        "name": args.name,
        "agent_type": args.agent_type,
        "host_id": args.host_id,
        "os": fingerprint["os"],
        "shell": fingerprint["shell"],
        "python_version": fingerprint["python_version"],
        "available_commands": fingerprint["available_commands"],
        "workspace_root": fingerprint["workspace_root"],
        "model_policy": args.model_policy,
        "max_concurrency": args.max_concurrency,
        "network_capabilities": ["outbound-http"],
        "capabilities": {},
    }
    response = post_json(args.orchestrator_url, "/agents/register", payload)
    print(json.dumps(response, ensure_ascii=False, indent=2))
    return 0


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="UnionAgents worker CLI.")
    parser.add_argument(
        "--orchestrator-url",
        default=os.environ.get("ORCHESTRATOR_URL", DEFAULT_ORCHESTRATOR_URL),
        help="Base URL for the Orchestrator API.",
    )
    parser.add_argument("--name", default=socket.gethostname(), help="Worker display name.")
    parser.add_argument("--host-id", default=socket.gethostname(), help="Stable host id.")
    parser.add_argument(
        "--agent-type",
        default=os.environ.get("AGENT_TYPE", "generic"),
        choices=["reasonix", "codewhile", "opencode", "generic", "claude_code", "codex"],
        help="Agent type to register.",
    )
    parser.add_argument(
        "--workspace-root",
        default=os.environ.get("WORKSPACE_ROOT", os.getcwd()),
        help="Workspace root visible to this worker.",
    )
    parser.add_argument("--model-policy", default=os.environ.get("MODEL_POLICY"))
    parser.add_argument(
        "--max-concurrency",
        type=int,
        default=int(os.environ.get("MAX_CONCURRENCY", "1")),
        help="Maximum tasks this worker process may execute concurrently.",
    )

    subparsers = parser.add_subparsers(dest="command", required=True)
    subparsers.add_parser("register", help="Register this worker and print the agent id.")
    return parser


def main() -> int:
    parser = build_parser()
    args = parser.parse_args()
    if args.command == "register":
        return register_worker(args)
    parser.error(f"Unknown command: {args.command}")
    return 2


if __name__ == "__main__":
    raise SystemExit(main())
