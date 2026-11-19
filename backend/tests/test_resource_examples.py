from types import SimpleNamespace

from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.api.dependencies import get_current_user
from app.api.routes.resource_examples import ResourceExample, router
from app.core.database import Base, get_db


def test_resource_examples_crud_and_user_isolation():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    app = FastAPI()
    app.include_router(router)
    current_user = SimpleNamespace(id="user-a")

    def get_session():
        with Session(engine) as session:
            yield session

    app.dependency_overrides[get_db] = get_session
    app.dependency_overrides[get_current_user] = lambda: current_user
    client = TestClient(app)
    example = {"id": "example-1", "type": "api", "title": "示例", "server": "service", "path": "", "method": "POST", "body": "{}"}

    assert client.post('/resource-examples', json=example).json() == example
    assert client.post('/resource-examples', json=example).json() == example
    assert client.get('/resource-examples').json() == [example]
    updated = {**example, "title": "更新示例"}
    assert client.patch('/resource-examples/example-1', json=updated).json() == updated
    current_user.id = "user-b"
    assert client.get('/resource-examples').json() == []
    assert client.delete('/resource-examples/example-1').status_code == 404
    current_user.id = "user-a"
    assert client.delete('/resource-examples/example-1').status_code == 200
    assert client.get('/resource-examples').json() == []
    engine.dispose()
