from datetime import datetime, timezone

from sqlalchemy import (Boolean, Column, Date, DateTime, ForeignKey, Integer,
                        String, Text, create_engine)
from sqlalchemy.orm import declarative_base, sessionmaker

from .config import DATABASE_URL

engine = create_engine(DATABASE_URL, pool_pre_ping=True)
SessionLocal = sessionmaker(bind=engine, autoflush=False)
Base = declarative_base()


def now():
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = 'users'
    id = Column(Integer, primary_key=True)
    username = Column(String(50), unique=True, nullable=False)
    email = Column(String(120), unique=True, nullable=False)
    password_hash = Column(String(100), nullable=False)
    role = Column(String(10), nullable=False, default='user')
    created_at = Column(DateTime, default=now)


class Item(Base):
    __tablename__ = 'items'
    id = Column(Integer, primary_key=True)
    owner_id = Column(Integer, ForeignKey('users.id'), nullable=False)
    category = Column(String(30), nullable=False)
    title = Column(String(100), nullable=False)
    description = Column(Text, nullable=False)
    location = Column(String(100), nullable=False)
    date_occurred = Column(Date, nullable=False)
    secret_detail_encrypted = Column(Text, nullable=False)
    contact_phone_encrypted = Column(Text, nullable=False)
    status = Column(String(10), nullable=False, default='open')
    created_at = Column(DateTime, default=now)


class Claim(Base):
    __tablename__ = 'claims'
    id = Column(Integer, primary_key=True)
    item_id = Column(Integer, ForeignKey('items.id'), nullable=False)
    claimant_id = Column(Integer, ForeignKey('users.id'), nullable=False)
    is_correct = Column(Boolean, nullable=False)
    created_at = Column(DateTime, default=now)
