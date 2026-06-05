"""
Tests for ILS v2.3 Task Decomposer engine.

Unit tests for pure-logic functions (cosine_similarity, _normalize_dag, _parse_llm_json).
Integration tests require DATABASE_URL and EMBEDDING_API_KEY.
"""
from __future__ import annotations

import json
import math
from uuid import UUID

import pytest


# -- Unit tests (no external dependencies) ---------------------------------


class TestCosineSimilarity:
    def test_identical_vectors(self):
        from iron_law.decomposer import cosine_similarity
        a = [1.0, 2.0, 3.0]
        assert cosine_similarity(a, a) == pytest.approx(1.0)

    def test_orthogonal_vectors(self):
        from iron_law.decomposer import cosine_similarity
        a = [1.0, 0.0]
        b = [0.0, 1.0]
        assert cosine_similarity(a, b) == pytest.approx(0.0)

    def test_opposite_vectors(self):
        from iron_law.decomposer import cosine_similarity
        a = [1.0, 0.0]
        b = [-1.0, 0.0]
        assert cosine_similarity(a, b) == pytest.approx(-1.0)

    def test_zero_vector(self):
        from iron_law.decomposer import cosine_similarity
        assert cosine_similarity([0.0, 0.0], [1.0, 2.0]) == 0.0

    def test_similar_vectors(self):
        from iron_law.decomposer import cosine_similarity
        a = [1.0, 1.0, 0.0]
        b = [1.0, 0.9, 0.1]
        sim = cosine_similarity(a, b)
        assert 0.9 < sim < 1.0


class TestNormalizeDag:
    def test_basic_normalization(self):
        from iron_law.decomposer import _normalize_dag
        raw = [
            {"title": "Task A", "payload": {"instruction": "Do A"}},
            {"title": "Task B", "dependencies": [0], "payload": {"instruction": "Do B"}},
        ]
        dag = _normalize_dag(raw)
        assert len(dag) == 2
        assert dag[0]["title"] == "Task A"
        assert dag[1]["title"] == "Task B"
        assert len(dag[1]["dependencies"]) == 1
        assert dag[1]["dependencies"][0] == dag[0]["id"]
        assert dag[0]["dependencies"] == []

    def test_valid_uuids(self):
        from iron_law.decomposer import _normalize_dag
        raw = [{"title": "T1"}, {"title": "T2"}]
        dag = _normalize_dag(raw)
        for t in dag:
            UUID(t["id"])

    def test_capability_list_to_dict(self):
        from iron_law.decomposer import _normalize_dag
        raw = [{"title": "T", "required_capabilities": ["agent:claude", "review"]}]
        dag = _normalize_dag(raw)
        caps = dag[0]["required_capabilities"]
        assert caps["agent"] == "claude"
        assert caps["review"] is True

    def test_default_acceptance_check(self):
        from iron_law.decomposer import _normalize_dag
        raw = [{"title": "T"}]
        dag = _normalize_dag(raw)
        assert dag[0]["acceptance_check"]["type"] == "command"

    def test_self_dependency_filtered(self):
        from iron_law.decomposer import _normalize_dag
        raw = [{"title": "T", "dependencies": [0]}]
        dag = _normalize_dag(raw)
        assert dag[0]["dependencies"] == []

    def test_out_of_range_dependency_filtered(self):
        from iron_law.decomposer import _normalize_dag
        raw = [
            {"title": "T1", "dependencies": [5]},
            {"title": "T2", "dependencies": [-1]},
        ]
        dag = _normalize_dag(raw)
        assert dag[0]["dependencies"] == []
        assert dag[1]["dependencies"] == []


class TestParseLlmJson:
    def test_plain_json(self):
        from iron_law.decomposer import _parse_llm_json
        raw = chr(123) + chr(34) + "tasks" + chr(34) + ": [{" + chr(34) + "title" + chr(34) + ": " + chr(34) + "T1" + chr(34) + "}]}"
        result = _parse_llm_json(raw)
        assert result["tasks"][0]["title"] == "T1"

    def test_invalid_json_raises(self):
        from iron_law.decomposer import _parse_llm_json
        with pytest.raises(json.JSONDecodeError):
            _parse_llm_json("not json")
