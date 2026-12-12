from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship
from .database import Base


def utc_now():
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id = Column(String(64), primary_key=True, index=True)
    name = Column(String(120), nullable=False)
    email = Column(String(200), unique=True, nullable=False, index=True)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    transactions = relationship(
        "Transaction", back_populates="user", cascade="all, delete-orphan"
    )
    budgets = relationship(
        "Budget", back_populates="user", cascade="all, delete-orphan"
    )
    subscriptions = relationship(
        "Subscription", back_populates="user", cascade="all, delete-orphan"
    )
    savings_goals = relationship(
        "SavingsGoal", back_populates="user", cascade="all, delete-orphan"
    )
    credential = relationship(
        "UserCredential",
        back_populates="user",
        uselist=False,
        cascade="all, delete-orphan",
    )
    preference = relationship(
        "UserPreference",
        back_populates="user",
        uselist=False,
        cascade="all, delete-orphan",
    )
    bank_connections = relationship(
        "BankConnection", back_populates="user", cascade="all, delete-orphan"
    )


class Transaction(Base):
    __tablename__ = "transactions"

    id = Column(String(80), primary_key=True, index=True)
    user_id = Column(
        String(64),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        default="local-user",
        index=True,
    )
    title = Column(String(160), nullable=False)
    amount = Column(Float, nullable=False)
    type = Column(String(20), nullable=False, index=True)
    category = Column(String(50), nullable=False, index=True)
    date = Column(String(10), nullable=False, index=True)
    payment_method = Column(String(50), nullable=False, default="Other")
    description = Column(Text, nullable=False, default="")
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    user = relationship("User", back_populates="transactions")

    __table_args__ = (
        Index("ix_transactions_user_date", "user_id", "date"),
    )


class Budget(Base):
    __tablename__ = "budgets"

    id = Column(String(80), primary_key=True, index=True)
    user_id = Column(
        String(64),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        default="local-user",
        index=True,
    )
    category = Column(String(60), nullable=False)
    budget_amount = Column(Float, nullable=False)
    month = Column(Integer, nullable=False)
    year = Column(Integer, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    user = relationship("User", back_populates="budgets")

    __table_args__ = (
        UniqueConstraint(
            "user_id", "category", "month", "year", name="uq_budget_user_cat_month"
        ),
    )


class Subscription(Base):
    __tablename__ = "subscriptions"

    id = Column(String(80), primary_key=True, index=True)
    user_id = Column(
        String(64),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        default="local-user",
        index=True,
    )
    name = Column(String(120), nullable=False)
    amount = Column(Float, nullable=False)
    billing_cycle = Column(String(20), nullable=False, default="Monthly")
    next_payment_date = Column(String(10), nullable=False, index=True)
    category = Column(String(50), nullable=False, default="Entertainment")
    status = Column(String(20), nullable=False, default="active")
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    user = relationship("User", back_populates="subscriptions")


class SavingsGoal(Base):
    __tablename__ = "savings_goals"

    id = Column(String(80), primary_key=True, index=True)
    user_id = Column(
        String(64),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        default="local-user",
        index=True,
    )
    goal_name = Column(String(140), nullable=False)
    target_amount = Column(Float, nullable=False)
    saved_amount = Column(Float, nullable=False, default=0.0)
    target_date = Column(String(10), nullable=False, index=True)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    user = relationship("User", back_populates="savings_goals")


class UserCredential(Base):
    __tablename__ = "user_credentials"

    user_id = Column(
        String(64),
        ForeignKey("users.id", ondelete="CASCADE"),
        primary_key=True,
    )
    password_hash = Column(String(255), nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    user = relationship("User", back_populates="credential")


class UserPreference(Base):
    __tablename__ = "user_preferences"

    user_id = Column(
        String(64),
        ForeignKey("users.id", ondelete="CASCADE"),
        primary_key=True,
    )
    currency_code = Column(String(10), nullable=False, default="INR")
    currency_symbol = Column(String(6), nullable=False, default="₹")
    monthly_budget_target = Column(Float, nullable=False, default=0.0)
    budget_alerts_enabled = Column(Boolean, nullable=False, default=True)
    sub_reminders_enabled = Column(Boolean, nullable=False, default=True)
    theme = Column(String(16), nullable=False, default="light")

    user = relationship("User", back_populates="preference")


class BankConnection(Base):
    __tablename__ = "bank_connections"

    id = Column(String(80), primary_key=True, index=True)
    user_id = Column(
        String(64),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    bank_name = Column(String(100), nullable=False)
    fip_id = Column(String(60), nullable=False)
    aa_handle = Column(String(120), nullable=False)
    consent_id = Column(String(120), nullable=False)
    consent_status = Column(String(24), nullable=False, default="PENDING")
    account_mask = Column(String(32), nullable=False, default="XXXX 0000")
    consent_expiry = Column(String(10), nullable=False)
    last_synced_at = Column(String(32), nullable=False, default="")
    mode = Column(String(24), nullable=False, default="sandbox")
    redirect_url = Column(String(500), nullable=False, default="")
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    user = relationship("User", back_populates="bank_connections")
