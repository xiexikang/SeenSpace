from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import ForeignKey, String, Text, select
from sqlalchemy.orm import Mapped, Session, mapped_column

from app.api.dependencies import get_current_user
from app.core.database import Base, get_db
from app.models.user import User


class ResourceExample(Base):
    __tablename__ = "resource_examples"

    owner_id: Mapped[str] = mapped_column(String(64), ForeignKey("users.id"), primary_key=True)
    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    type: Mapped[str] = mapped_column(String(16), nullable=False)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    server: Mapped[str] = mapped_column(String(255), nullable=False)
    path: Mapped[str] = mapped_column(Text, nullable=False)
    method: Mapped[str] = mapped_column(String(16), nullable=False)
    body: Mapped[str] = mapped_column(Text, nullable=False)


class ExampleRecord(BaseModel):
    id: str = Field(min_length=1, max_length=64)
    type: Literal["knowledge", "api", "database", "mcp"]
    title: str = Field(min_length=1, max_length=160)
    server: str = Field(min_length=1, max_length=255)
    path: str
    method: str = Field(max_length=16)
    body: str

    model_config = {"from_attributes": True}


router = APIRouter(prefix="/resource-examples", tags=["resource-examples"])


@router.get("", response_model=list[ExampleRecord])
def list_examples(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return db.scalars(select(ResourceExample).where(ResourceExample.owner_id == user.id)).all()


@router.post("", response_model=ExampleRecord)
def create_example(request: ExampleRecord, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    example = db.get(ResourceExample, (user.id, request.id))
    if example is None:
        example = ResourceExample(owner_id=user.id, **request.model_dump())
        db.add(example)
        db.commit()
        db.refresh(example)
    return example


@router.patch("/{example_id}", response_model=ExampleRecord)
def update_example(example_id: str, request: ExampleRecord, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    example = db.get(ResourceExample, (user.id, example_id))
    if example is None:
        raise HTTPException(status_code=404, detail="示例不存在。")
    if request.id != example_id:
        raise HTTPException(status_code=400, detail="示例标识不一致。")
    for key, value in request.model_dump(exclude={"id"}).items():
        setattr(example, key, value)
    db.commit()
    db.refresh(example)
    return example


@router.delete("/{example_id}")
def delete_example(example_id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    example = db.get(ResourceExample, (user.id, example_id))
    if example is None:
        raise HTTPException(status_code=404, detail="示例不存在。")
    db.delete(example)
    db.commit()
    return {"ok": True}
