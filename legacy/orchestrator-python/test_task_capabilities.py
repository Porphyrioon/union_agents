from __future__ import annotations

from orchestrator.main import normalize_task_capabilities


def test_coding_model_task_requires_provider_auth():
    caps = normalize_task_capabilities("coding", {"agent": "reasonix"})

    assert caps == {"agent": "reasonix", "provider_auth": True}


def test_non_model_task_does_not_require_provider_auth():
    caps = normalize_task_capabilities("ops_check", {"agent": "hermes"})

    assert caps == {"agent": "hermes"}


def test_explicit_provider_auth_is_preserved():
    caps = normalize_task_capabilities("coding", {"agent": "reasonix", "provider_auth": False})

    assert caps == {"agent": "reasonix", "provider_auth": False}


def test_standby_capability_does_not_imply_provider_auth():
    caps = normalize_task_capabilities("coding", {"agent": "reasonix", "standby": True})

    assert caps == {"agent": "reasonix", "standby": True, "provider_auth": True}
