import uuid
from typing import List, Optional
from sqlalchemy.orm import Session
from . import models, schemas

DEFAULT_USER_ID = "local-user"


def ensure_default_user(db: Session, user_id: str = DEFAULT_USER_ID) -> models.User:
    """Ensures the default local portfolio user exists before Phase 9 Auth is added."""
    user = db.query(models.User).filter(models.User.id == user_id).first()
    if user is None:
        user = models.User(
            id=user_id,
            name="Nishita",
            email="nishita@spendly.local",
        )
        db.add(user)
        db.commit()
        db.refresh(user)
    return user


def get_transactions(
    db: Session,
    user_id: str = DEFAULT_USER_ID,
    tx_type: Optional[str] = None,
    category: Optional[str] = None,
    month: Optional[str] = None,
) -> List[models.Transaction]:
    query = db.query(models.Transaction).filter(
        models.Transaction.user_id == user_id
    )
    if tx_type in ("income", "expense"):
        query = query.filter(models.Transaction.type == tx_type)
    if category:
        query = query.filter(models.Transaction.category == category)
    if month:
        query = query.filter(models.Transaction.date.like(f"{month}%"))

    return query.order_by(
        models.Transaction.date.desc(), models.Transaction.created_at.desc()
    ).all()


def create_transaction(
    db: Session,
    payload: schemas.TransactionCreate,
    user_id: str = DEFAULT_USER_ID,
) -> models.Transaction:
    ensure_default_user(db, user_id)
    tx_id = (payload.id or "").strip() or f"tx-{uuid.uuid4().hex[:12]}"

    db_tx = models.Transaction(
        id=tx_id,
        user_id=user_id,
        title=payload.title,
        amount=payload.amount,
        type=payload.type,
        category=payload.category,
        date=payload.date,
        payment_method=payload.payment_method,
        description=payload.description,
    )
    db.add(db_tx)
    db.commit()
    db.refresh(db_tx)
    return db_tx


def bulk_create_transactions(
    db: Session,
    items: List[schemas.TransactionCreate],
    user_id: str = DEFAULT_USER_ID,
) -> List[models.Transaction]:
    ensure_default_user(db, user_id)
    created_rows: List[models.Transaction] = []

    existing_ids = {
        row[0]
        for row in db.query(models.Transaction.id)
        .filter(models.Transaction.user_id == user_id)
        .all()
    }

    for item in items:
        tx_id = (item.id or "").strip()
        if not tx_id or tx_id in existing_ids:
            tx_id = f"tx-{uuid.uuid4().hex[:12]}"
        existing_ids.add(tx_id)

        created_rows.append(
            models.Transaction(
                id=tx_id,
                user_id=user_id,
                title=item.title,
                amount=item.amount,
                type=item.type,
                category=item.category,
                date=item.date,
                payment_method=item.payment_method,
                description=item.description,
            )
        )

    # Batch insert in chunks so large Kaggle CSV imports stay fast in SQLite
    chunk_size = 1000
    for i in range(0, len(created_rows), chunk_size):
        db.add_all(created_rows[i : i + chunk_size])
    db.commit()

    return created_rows


def update_transaction(
    db: Session,
    tx_id: str,
    payload: schemas.TransactionUpdate,
    user_id: str = DEFAULT_USER_ID,
) -> Optional[models.Transaction]:
    db_tx = (
        db.query(models.Transaction)
        .filter(
            models.Transaction.id == tx_id,
            models.Transaction.user_id == user_id,
        )
        .first()
    )
    if db_tx is None:
        return None

    db_tx.title = payload.title
    db_tx.amount = payload.amount
    db_tx.type = payload.type
    db_tx.category = payload.category
    db_tx.date = payload.date
    db_tx.payment_method = payload.payment_method
    db_tx.description = payload.description

    db.commit()
    db.refresh(db_tx)
    return db_tx


def delete_transaction(
    db: Session,
    tx_id: str,
    user_id: str = DEFAULT_USER_ID,
) -> bool:
    deleted_count = (
        db.query(models.Transaction)
        .filter(
            models.Transaction.id == tx_id,
            models.Transaction.user_id == user_id,
        )
        .delete()
    )
    db.commit()
    return deleted_count > 0


def clear_user_transactions(
    db: Session,
    user_id: str = DEFAULT_USER_ID,
) -> int:
    deleted_count = (
        db.query(models.Transaction)
        .filter(models.Transaction.user_id == user_id)
        .delete()
    )
    db.commit()
    return deleted_count



# ---------- Budgets CRUD ----------


def get_budgets(
    db: Session,
    user_id: str = DEFAULT_USER_ID,
    month: Optional[int] = None,
    year: Optional[int] = None,
) -> List[models.Budget]:
    query = db.query(models.Budget).filter(models.Budget.user_id == user_id)
    if month is not None:
        query = query.filter(models.Budget.month == month)
    if year is not None:
        query = query.filter(models.Budget.year == year)
    return query.order_by(
        models.Budget.year.desc(),
        models.Budget.month.desc(),
        models.Budget.category.asc(),
    ).all()


def get_budget_by_scope(
    db: Session,
    category: str,
    month: int,
    year: int,
    user_id: str = DEFAULT_USER_ID,
) -> Optional[models.Budget]:
    return (
        db.query(models.Budget)
        .filter(
            models.Budget.user_id == user_id,
            models.Budget.category == category,
            models.Budget.month == month,
            models.Budget.year == year,
        )
        .first()
    )


def create_budget(
    db: Session,
    payload: schemas.BudgetCreate,
    user_id: str = DEFAULT_USER_ID,
) -> models.Budget:
    ensure_default_user(db, user_id)
    budget_id = (payload.id or "").strip() or f"bdg-{uuid.uuid4().hex[:12]}"

    db_budget = models.Budget(
        id=budget_id,
        user_id=user_id,
        category=payload.category,
        budget_amount=payload.budget_amount,
        month=payload.month,
        year=payload.year,
    )
    db.add(db_budget)
    db.commit()
    db.refresh(db_budget)
    return db_budget


def update_budget(
    db: Session,
    budget_id: str,
    payload: schemas.BudgetUpdate,
    user_id: str = DEFAULT_USER_ID,
) -> Optional[models.Budget]:
    db_budget = (
        db.query(models.Budget)
        .filter(
            models.Budget.id == budget_id,
            models.Budget.user_id == user_id,
        )
        .first()
    )
    if db_budget is None:
        return None

    db_budget.category = payload.category
    db_budget.budget_amount = payload.budget_amount
    db_budget.month = payload.month
    db_budget.year = payload.year
    db.commit()
    db.refresh(db_budget)
    return db_budget


def delete_budget(
    db: Session,
    budget_id: str,
    user_id: str = DEFAULT_USER_ID,
) -> bool:
    deleted_count = (
        db.query(models.Budget)
        .filter(
            models.Budget.id == budget_id,
            models.Budget.user_id == user_id,
        )
        .delete()
    )
    db.commit()
    return deleted_count > 0


# ---------- Subscriptions CRUD ----------


def get_subscriptions(
    db: Session,
    user_id: str = DEFAULT_USER_ID,
) -> List[models.Subscription]:
    return (
        db.query(models.Subscription)
        .filter(models.Subscription.user_id == user_id)
        .order_by(models.Subscription.next_payment_date.asc())
        .all()
    )


def create_subscription(
    db: Session,
    payload: schemas.SubscriptionCreate,
    user_id: str = DEFAULT_USER_ID,
) -> models.Subscription:
    ensure_default_user(db, user_id)
    sub_id = (payload.id or "").strip() or f"sub-{uuid.uuid4().hex[:12]}"

    db_sub = models.Subscription(
        id=sub_id,
        user_id=user_id,
        name=payload.name,
        amount=payload.amount,
        billing_cycle=payload.billing_cycle,
        next_payment_date=payload.next_payment_date,
        category=payload.category,
        status=payload.status,
    )
    db.add(db_sub)
    db.commit()
    db.refresh(db_sub)
    return db_sub


def update_subscription(
    db: Session,
    sub_id: str,
    payload: schemas.SubscriptionUpdate,
    user_id: str = DEFAULT_USER_ID,
) -> Optional[models.Subscription]:
    db_sub = (
        db.query(models.Subscription)
        .filter(
            models.Subscription.id == sub_id,
            models.Subscription.user_id == user_id,
        )
        .first()
    )
    if db_sub is None:
        return None

    db_sub.name = payload.name
    db_sub.amount = payload.amount
    db_sub.billing_cycle = payload.billing_cycle
    db_sub.next_payment_date = payload.next_payment_date
    db_sub.category = payload.category
    db_sub.status = payload.status
    db.commit()
    db.refresh(db_sub)
    return db_sub


def delete_subscription(
    db: Session,
    sub_id: str,
    user_id: str = DEFAULT_USER_ID,
) -> bool:
    deleted_count = (
        db.query(models.Subscription)
        .filter(
            models.Subscription.id == sub_id,
            models.Subscription.user_id == user_id,
        )
        .delete()
    )
    db.commit()
    return deleted_count > 0



# ---------- Savings Goals CRUD ----------


def get_goals(
    db: Session,
    user_id: str = DEFAULT_USER_ID,
) -> List[models.SavingsGoal]:
    return (
        db.query(models.SavingsGoal)
        .filter(models.SavingsGoal.user_id == user_id)
        .order_by(models.SavingsGoal.target_date.asc())
        .all()
    )


def create_goal(
    db: Session,
    payload: schemas.SavingsGoalCreate,
    user_id: str = DEFAULT_USER_ID,
) -> models.SavingsGoal:
    ensure_default_user(db, user_id)
    goal_id = (payload.id or "").strip() or f"goal-{uuid.uuid4().hex[:12]}"

    db_goal = models.SavingsGoal(
        id=goal_id,
        user_id=user_id,
        goal_name=payload.goal_name,
        target_amount=payload.target_amount,
        saved_amount=payload.saved_amount,
        target_date=payload.target_date,
    )
    db.add(db_goal)
    db.commit()
    db.refresh(db_goal)
    return db_goal


def update_goal(
    db: Session,
    goal_id: str,
    payload: schemas.SavingsGoalUpdate,
    user_id: str = DEFAULT_USER_ID,
) -> Optional[models.SavingsGoal]:
    db_goal = (
        db.query(models.SavingsGoal)
        .filter(
            models.SavingsGoal.id == goal_id,
            models.SavingsGoal.user_id == user_id,
        )
        .first()
    )
    if db_goal is None:
        return None

    db_goal.goal_name = payload.goal_name
    db_goal.target_amount = payload.target_amount
    db_goal.saved_amount = payload.saved_amount
    db_goal.target_date = payload.target_date
    db.commit()
    db.refresh(db_goal)
    return db_goal


def delete_goal(
    db: Session,
    goal_id: str,
    user_id: str = DEFAULT_USER_ID,
) -> bool:
    deleted_count = (
        db.query(models.SavingsGoal)
        .filter(
            models.SavingsGoal.id == goal_id,
            models.SavingsGoal.user_id == user_id,
        )
        .delete()
    )
    db.commit()
    return deleted_count > 0


# ---------- Users, Auth & Preferences CRUD ----------

CURRENCY_SYMBOLS = {
    "INR": "₹",
    "USD": "$",
    "EUR": "€",
    "GBP": "£",
}


def get_user_by_email(db: Session, email: str) -> Optional[models.User]:
    return (
        db.query(models.User)
        .filter(models.User.email == email.strip().lower())
        .first()
    )


def get_user_credential(
    db: Session, user_id: str
) -> Optional[models.UserCredential]:
    return (
        db.query(models.UserCredential)
        .filter(models.UserCredential.user_id == user_id)
        .first()
    )


def get_or_create_preferences(
    db: Session, user_id: str
) -> models.UserPreference:
    pref = (
        db.query(models.UserPreference)
        .filter(models.UserPreference.user_id == user_id)
        .first()
    )
    if pref is None:
        pref = models.UserPreference(
            user_id=user_id,
            currency_code="INR",
            currency_symbol="₹",
            monthly_budget_target=0.0,
            budget_alerts_enabled=True,
            sub_reminders_enabled=True,
            theme="light",
        )
        db.add(pref)
        db.commit()
        db.refresh(pref)
    return pref


def create_user_account(
    db: Session,
    name: str,
    email: str,
    password_hash: str,
) -> models.User:
    user_id = f"usr-{uuid.uuid4().hex[:12]}"
    user = models.User(
        id=user_id,
        name=name.strip(),
        email=email.strip().lower(),
    )
    db.add(user)
    db.flush()

    cred = models.UserCredential(user_id=user_id, password_hash=password_hash)
    pref = models.UserPreference(
        user_id=user_id,
        currency_code="INR",
        currency_symbol="₹",
        monthly_budget_target=0.0,
        budget_alerts_enabled=True,
        sub_reminders_enabled=True,
        theme="light",
    )
    db.add(cred)
    db.add(pref)
    db.commit()
    db.refresh(user)
    return user


def update_user_profile(
    db: Session,
    user: models.User,
    payload: schemas.UserProfileUpdate,
) -> models.User:
    user.name = payload.name
    user.email = payload.email
    db.commit()
    db.refresh(user)
    return user


def update_user_preferences(
    db: Session,
    user_id: str,
    payload: schemas.UserPreferencesSchema,
) -> models.UserPreference:
    pref = get_or_create_preferences(db, user_id)
    pref.currency_code = payload.currencyCode
    pref.currency_symbol = CURRENCY_SYMBOLS.get(payload.currencyCode, "₹")
    pref.monthly_budget_target = round(float(payload.monthlyBudgetTarget), 2)
    pref.budget_alerts_enabled = payload.budgetAlertsEnabled
    pref.sub_reminders_enabled = payload.subRemindersEnabled
    pref.theme = payload.theme
    db.commit()
    db.refresh(pref)
    return pref


# ---------- Bank Connections (RBI Account Aggregator) CRUD ----------


def get_bank_connections(
    db: Session,
    user_id: str,
) -> List[models.BankConnection]:
    return (
        db.query(models.BankConnection)
        .filter(models.BankConnection.user_id == user_id)
        .order_by(models.BankConnection.created_at.desc())
        .all()
    )


def get_bank_connection_by_id(
    db: Session,
    conn_id: str,
    user_id: str,
) -> Optional[models.BankConnection]:
    return (
        db.query(models.BankConnection)
        .filter(
            models.BankConnection.id == conn_id,
            models.BankConnection.user_id == user_id,
        )
        .first()
    )


def create_bank_connection(
    db: Session,
    user_id: str,
    bank_name: str,
    fip_id: str,
    aa_handle: str,
    consent_id: str,
    consent_status: str,
    account_mask: str,
    consent_expiry: str,
    mode: str,
    redirect_url: str = "",
) -> models.BankConnection:
    conn = models.BankConnection(
        id=f"bank-{uuid.uuid4().hex[:12]}",
        user_id=user_id,
        bank_name=bank_name,
        fip_id=fip_id,
        aa_handle=aa_handle,
        consent_id=consent_id,
        consent_status=consent_status,
        account_mask=account_mask,
        consent_expiry=consent_expiry,
        last_synced_at="",
        mode=mode,
        redirect_url=redirect_url,
    )
    db.add(conn)
    db.commit()
    db.refresh(conn)
    return conn


def delete_bank_connection(
    db: Session,
    conn_id: str,
    user_id: str,
) -> bool:
    deleted = (
        db.query(models.BankConnection)
        .filter(
            models.BankConnection.id == conn_id,
            models.BankConnection.user_id == user_id,
        )
        .delete()
    )
    db.commit()
    return deleted > 0
