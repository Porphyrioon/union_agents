from __future__ import annotations

from iron_law import context as iron_context


def test_project_file_sanitizes_project_names(tmp_path, monkeypatch):
    monkeypatch.setattr(iron_context, "DATA_DIR", tmp_path)

    path = iron_context._project_file("../bad/name")

    assert path.name == "badname.json"
    assert path.parent == tmp_path / "projects"


def test_assemble_context_degrades_without_database(monkeypatch, tmp_path):
    monkeypatch.setattr(iron_context, "DATA_DIR", tmp_path)
    monkeypatch.setattr(iron_context, "DATABASE_URL", None)
    monkeypatch.setattr(iron_context, "_rag_search", lambda query, top_k=3: [])

    envelope = iron_context.assemble_context("ship the feature", project="omima")

    assert envelope["goal"] == "ship the feature"
    assert envelope["prior_failures"] == []
    assert envelope["similar_cases"] == []
    assert "assembled_at" in envelope


def test_leader_snapshot_degrades_without_database(monkeypatch, tmp_path):
    monkeypatch.setattr(iron_context, "DATA_DIR", tmp_path)
    monkeypatch.setattr(iron_context, "DATABASE_URL", None)

    snapshot = iron_context.assemble_leader_snapshot("session-1", project="omima")

    assert snapshot["session_id"] == "session-1"
    assert snapshot["open_tasks"] == []
    assert snapshot["online_agents"] == []
