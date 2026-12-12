from datetime import datetime
from typing import List, Literal, Optional
from pydantic import BaseModel, ConfigDict, Field, field_validator


def round_money(value: float) -> float:
    return round(float(value), 2)


class TransactionBase(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    title: str = Field(..., min_length=1, max_length=160)
    amount: float = Field(..., gt=0, le=100_000_000_000)
    type: Literal["income", "expense"]
    category: str = Field(..., min_length=1, max_length=50)
    date: str = Field(..., min_length=10, max_length=10)
    payment_method: str = Field(
        default="Other", alias="paymentMethod", min_length=1, max_length=50
    )
    description: str = Field(default="", max_length=500)

    @field_validator("title", "category", "payment_method")
    @classmethod
    def strip_required_text(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Field cannot be empty.")
        return cleaned

    @field_validator("description")
    @classmethod
    def strip_description(cls, value: str) -> str:
        return value.strip()

    @field_validator("amount")
    @classmethod
    def validate_amount(cls, value: float) -> float:
        rounded = round_money(value)
        if rounded <= 0:
            raise ValueError("Amount must be greater than 0.")
        return rounded

    @field_validator("date")
    @classmethod
    def validate_iso_date(cls, value: str) -> str:
        cleaned = value.strip()
        try:
            datetime.strptime(cleaned, "%Y-%m-%d")
        except ValueError as exc:
            raise ValueError("Date must be in YYYY-MM-DD format.") from exc
        return cleaned


class TransactionCreate(TransactionBase):
    id: Optional[str] = Field(default=None, max_length=80)


class TransactionUpdate(TransactionBase):
    pass


class TransactionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True, populate_by_name=True)

    id: str
    title: str
    amount: float
    type: Literal["income", "expense"]
    category: str
    date: str
    paymentMethod: str = Field(..., validation_alias="payment_method")
    description: str


class BulkImportRequest(BaseModel):
    transactions: List[TransactionCreate] = Field(..., min_length=1)



class BudgetBase(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    category: str = Field(..., min_length=1, max_length=60)
    budget_amount: float = Field(
        ..., alias="budgetAmount", gt=0, le=100_000_000_000
    )
    month: int = Field(..., ge=1, le=12)
    year: int = Field(..., ge=2000, le=2100)

    @field_validator("category")
    @classmethod
    def clean_category(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Category cannot be empty.")
        return cleaned

    @field_validator("budget_amount")
    @classmethod
    def validate_budget_amount(cls, value: float) -> float:
        rounded = round_money(value)
        if rounded <= 0:
            raise ValueError("Budget amount must be greater than 0.")
        return rounded


class BudgetCreate(BudgetBase):
    id: Optional[str] = Field(default=None, max_length=80)


class BudgetUpdate(BudgetBase):
    pass


class BudgetOut(BaseModel):
    model_config = ConfigDict(from_attributes=True, populate_by_name=True)

    id: str
    category: str
    budgetAmount: float = Field(..., validation_alias="budget_amount")
    month: int
    year: int


class SubscriptionBase(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    name: str = Field(..., min_length=1, max_length=120)
    amount: float = Field(..., gt=0, le=100_000_000_000)
    billing_cycle: Literal["Monthly", "Yearly", "Weekly", "Quarterly"] = Field(
        default="Monthly", alias="billingCycle"
    )
    next_payment_date: str = Field(
        ..., alias="nextPaymentDate", min_length=10, max_length=10
    )
    category: str = Field(default="Entertainment", min_length=1, max_length=50)
    status: Literal["active", "paused"] = Field(default="active")

    @field_validator("name", "category")
    @classmethod
    def strip_text(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Field cannot be empty.")
        return cleaned

    @field_validator("amount")
    @classmethod
    def validate_sub_amount(cls, value: float) -> float:
        rounded = round_money(value)
        if rounded <= 0:
            raise ValueError("Amount must be greater than 0.")
        return rounded

    @field_validator("next_payment_date")
    @classmethod
    def validate_next_date(cls, value: str) -> str:
        cleaned = value.strip()
        try:
            datetime.strptime(cleaned, "%Y-%m-%d")
        except ValueError as exc:
            raise ValueError("Next payment date must be YYYY-MM-DD.") from exc
        return cleaned


class SubscriptionCreate(SubscriptionBase):
    id: Optional[str] = Field(default=None, max_length=80)


class SubscriptionUpdate(SubscriptionBase):
    pass


class SubscriptionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True, populate_by_name=True)

    id: str
    name: str
    amount: float
    billingCycle: Literal["Monthly", "Yearly", "Weekly", "Quarterly"] = Field(
        ..., validation_alias="billing_cycle"
    )
    nextPaymentDate: str = Field(..., validation_alias="next_payment_date")
    category: str
    status: Literal["active", "paused"]



class SavingsGoalBase(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    goal_name: str = Field(..., alias="goalName", min_length=1, max_length=140)
    target_amount: float = Field(
        ..., alias="targetAmount", gt=0, le=100_000_000_000
    )
    saved_amount: float = Field(
        default=0.0, alias="savedAmount", ge=0, le=100_000_000_000
    )
    target_date: str = Field(
        ..., alias="targetDate", min_length=10, max_length=10
    )

    @field_validator("goal_name")
    @classmethod
    def clean_goal_name(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Goal name cannot be empty.")
        return cleaned

    @field_validator("target_amount")
    @classmethod
    def validate_target(cls, value: float) -> float:
        rounded = round_money(value)
        if rounded <= 0:
            raise ValueError("Target amount must be greater than 0.")
        return rounded

    @field_validator("saved_amount")
    @classmethod
    def validate_saved(cls, value: float) -> float:
        rounded = round_money(value)
        if rounded < 0:
            raise ValueError("Saved amount cannot be negative.")
        return rounded

    @field_validator("target_date")
    @classmethod
    def validate_target_date(cls, value: str) -> str:
        cleaned = value.strip()
        try:
            datetime.strptime(cleaned, "%Y-%m-%d")
        except ValueError as exc:
            raise ValueError("Target date must be YYYY-MM-DD.") from exc
        return cleaned


class SavingsGoalCreate(SavingsGoalBase):
    id: Optional[str] = Field(default=None, max_length=80)


class SavingsGoalUpdate(SavingsGoalBase):
    pass


class SavingsGoalOut(BaseModel):
    model_config = ConfigDict(from_attributes=True, populate_by_name=True)

    id: str
    goalName: str = Field(..., validation_alias="goal_name")
    targetAmount: float = Field(..., validation_alias="target_amount")
    savedAmount: float = Field(..., validation_alias="saved_amount")
    targetDate: str = Field(..., validation_alias="target_date")



class ChatMessageItem(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(..., min_length=1, max_length=2000)


class AiChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=1000)
    month: Optional[str] = Field(default=None, max_length=7)
    history: List[ChatMessageItem] = Field(default_factory=list)

    @field_validator("message")
    @classmethod
    def clean_message(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Message cannot be empty.")
        return cleaned


class AiChatResponse(BaseModel):
    reply: str
    provider: str
    disclaimer: str
    period: str



class SignupRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    email: str = Field(..., min_length=3, max_length=200)
    password: str = Field(..., min_length=6, max_length=128)

    @field_validator("name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Name cannot be empty.")
        return cleaned

    @field_validator("email")
    @classmethod
    def clean_email(cls, value: str) -> str:
        cleaned = value.strip().lower()
        if "@" not in cleaned or "." not in cleaned.split("@")[-1]:
            raise ValueError("Please enter a valid email address.")
        return cleaned


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=200)
    password: str = Field(..., min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def clean_email(cls, value: str) -> str:
        return value.strip().lower()


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    email: str


class UserProfileUpdate(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    email: str = Field(..., min_length=3, max_length=200)

    @field_validator("name")
    @classmethod
    def clean_name(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Name cannot be empty.")
        return cleaned

    @field_validator("email")
    @classmethod
    def clean_email(cls, value: str) -> str:
        cleaned = value.strip().lower()
        if "@" not in cleaned or "." not in cleaned.split("@")[-1]:
            raise ValueError("Please enter a valid email address.")
        return cleaned


class UserPreferencesSchema(BaseModel):
    model_config = ConfigDict(from_attributes=True, populate_by_name=True)

    currencyCode: Literal["INR", "USD", "EUR", "GBP"] = Field(
        default="INR", validation_alias="currency_code"
    )
    currencySymbol: str = Field(default="₹", validation_alias="currency_symbol")
    monthlyBudgetTarget: float = Field(
        default=0.0,
        validation_alias="monthly_budget_target",
        ge=0,
        le=100_000_000_000,
    )
    budgetAlertsEnabled: bool = Field(
        default=True, validation_alias="budget_alerts_enabled"
    )
    subRemindersEnabled: bool = Field(
        default=True, validation_alias="sub_reminders_enabled"
    )
    theme: Literal["light", "dark"] = Field(default="light")


class AuthResponse(BaseModel):
    token: str
    user: UserOut
    preferences: UserPreferencesSchema



class BankConsentCreateRequest(BaseModel):
    bankName: str = Field(..., min_length=2, max_length=100)
    fipId: str = Field(..., min_length=2, max_length=60)
    aaHandle: str = Field(..., min_length=4, max_length=120)
    durationMonths: int = Field(default=6, ge=1, le=24)

    @field_validator("bankName", "fipId")
    @classmethod
    def clean_bank_fields(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Bank field cannot be empty.")
        return cleaned

    @field_validator("aaHandle")
    @classmethod
    def validate_aa_handle(cls, value: str) -> str:
        cleaned = value.strip().lower()
        if "@" not in cleaned or len(cleaned.split("@")[0]) < 3:
            raise ValueError(
                "Enter a valid AA handle such as 9876543210@finvu or name@onemoney."
            )
        return cleaned


class BankConnectionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True, populate_by_name=True)

    id: str
    bankName: str = Field(..., validation_alias="bank_name")
    fipId: str = Field(..., validation_alias="fip_id")
    aaHandle: str = Field(..., validation_alias="aa_handle")
    consentId: str = Field(..., validation_alias="consent_id")
    consentStatus: str = Field(..., validation_alias="consent_status")
    accountMask: str = Field(..., validation_alias="account_mask")
    consentExpiry: str = Field(..., validation_alias="consent_expiry")
    lastSyncedAt: str = Field(..., validation_alias="last_synced_at")
    mode: str
    redirectUrl: str = Field(..., validation_alias="redirect_url")
