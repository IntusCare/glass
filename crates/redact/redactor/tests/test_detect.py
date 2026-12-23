import logging

import pytest
from fastapi.testclient import TestClient

from api import index

SECRET = "test-secret"
TEXT = "Patient Maria Lopez can be reached at 916-555-0142 or mlopez48@example.com."


@pytest.fixture()
def client(monkeypatch):
    monkeypatch.setenv("REDACTOR_SECRET", SECRET)
    return TestClient(index.app)


def detect(client, text, secret=SECRET):
    headers = {"authorization": f"Bearer {secret}"} if secret else {}
    return client.post("/detect", json={"text": text}, headers=headers)


def test_returns_a_span_for_each_piece_of_phi(client):
    response = detect(client, TEXT)

    assert response.status_code == 200
    found = {TEXT[s["start"] : s["end"]]: s["entity_type"] for s in response.json()["spans"]}
    assert found["Maria Lopez"] == "PERSON"
    assert found["916-555-0142"] == "PHONE_NUMBER"
    assert found["mlopez48@example.com"] == "EMAIL_ADDRESS"


def test_reports_positions_in_characters(client):
    text = "😀 " + TEXT
    spans = detect(client, text).json()["spans"]
    assert "Maria Lopez" in {text[s["start"] : s["end"]] for s in spans}


def test_refuses_a_caller_without_the_shared_secret(client):
    assert detect(client, TEXT, secret=None).status_code == 401
    assert detect(client, TEXT, secret="wrong").status_code == 401


def test_refuses_everyone_when_no_secret_is_configured(client, monkeypatch):
    monkeypatch.delenv("REDACTOR_SECRET")
    assert detect(client, TEXT, secret="").status_code == 401


def test_never_logs_the_text(client, caplog):
    with caplog.at_level(logging.DEBUG):
        detect(client, TEXT)
    assert "Maria" not in caplog.text
    assert "916-555-0142" not in caplog.text
