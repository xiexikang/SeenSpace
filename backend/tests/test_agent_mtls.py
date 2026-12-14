import asyncio
import json
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

import httpx
import pytest

from app.api.routes.auth import _refresh_agent_token, agent_login
from app.core.agent_http import agent_http_client
from app.core.config import settings
from app.schemas.auth import AgentLoginRequest


@pytest.mark.parametrize("pki_enabled", [False, True])
def test_refresh_authentication_and_token_rotation(monkeypatch, pki_enabled):
    calls = []

    def upstream(request):
        calls.append(json.loads(request.content))
        return httpx.Response(200, json={
            "code": 0, "msg": "success", "data": {
                "access_token": "at_new", "refresh_token": "rt_new",
                "token_type": "Bearer", "expires_in": 300,
            },
        })

    monkeypatch.setattr(settings, "agent_pki_enabled", pki_enabled)
    monkeypatch.setattr(settings, "agent_client_secret", "test-secret")
    monkeypatch.setattr("app.api.routes.auth.agent_http_client", lambda **kwargs: httpx.AsyncClient(
        transport=httpx.MockTransport(upstream), **kwargs,
    ))
    session = SimpleNamespace(agent_refresh_token="rt_old")
    commits = []
    result = asyncio.run(_refresh_agent_token(session, SimpleNamespace(commit=lambda: commits.append(True))))

    expected = {
        "grant_type": "refresh_token", "refresh_token": "rt_old", "client_id": settings.agent_client_id,
        "client_secret": "test-secret",
    }
    assert calls == [expected]
    assert result.data.access_token == session.agent_access_token == "at_new"
    assert session.agent_refresh_token == "rt_new"
    assert session.agent_access_token_expires_at is not None
    assert commits == [True]


def test_agent_http_ignores_pki_files_when_pki_is_disabled(monkeypatch):
    monkeypatch.setattr(settings, "agent_pki_enabled", False)
    monkeypatch.setattr(settings, "agent_tls_ca_cert", "C:/path/that/does/not/exist/root_ca.crt")

    client = agent_http_client()
    asyncio.run(client.aclose())


def test_agent_login_sends_client_secret_with_mtls(monkeypatch):
    calls = []

    def upstream(request):
        if request.url.path.endswith("/token"):
            calls.append(json.loads(request.content))
            return httpx.Response(200, json={
                "code": 0,
                "msg": "success",
                "data": {
                    "access_token": "at_login",
                    "refresh_token": "rt_login",
                    "token_type": "Bearer",
                    "expires_in": 300,
                },
            })
        return httpx.Response(200, json={
            "code": 0,
            "data": {"userId": 42, "userName": "tester", "fullName": "Test User"},
        })

    class FakeDb:
        def get(self, _model, _state):
            return SimpleNamespace(
                code_verifier="verifier",
                expires_at=datetime.now(UTC).replace(tzinfo=None) + timedelta(minutes=5),
            )

        def delete(self, _session):
            return None

        def commit(self):
            return None

    monkeypatch.setattr(settings, "agent_pki_enabled", True)
    monkeypatch.setattr(settings, "agent_client_id", "test-client")
    monkeypatch.setattr(settings, "agent_client_secret", "test-secret")
    monkeypatch.setattr("app.api.routes.auth.agent_http_client", lambda **kwargs: httpx.AsyncClient(
        transport=httpx.MockTransport(upstream), **kwargs,
    ))
    monkeypatch.setattr("app.api.routes.auth.upsert_agent_user", lambda *_args: "logged-in")

    result = asyncio.run(
        agent_login(AgentLoginRequest(code="code-1", state="state-1"), FakeDb())
    )

    assert result == "logged-in"
    assert calls == [{
        "code": "code-1",
        "grant_type": "authorization_code",
        "client_id": "test-client",
        "client_secret": "test-secret",
        "redirect_uri": settings.agent_redirect_uri,
        "code_verifier": "verifier",
    }]
