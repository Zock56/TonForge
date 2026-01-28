from pydantic import BaseModel, Field
from datetime import datetime, timezone
from typing import Optional, List
from enum import Enum

class Rarity(str, Enum):
    COMMON = "common"
    RARE = "rare"
    EPIC = "epic"
    LEGENDARY = "legendary"

class User(BaseModel):
    telegram_id: int
    username: Optional[str] = None
    first_name: Optional[str] = None
    ton_wallet: Optional[str] = None
    energy: int = 0
    energy_cap: int = 120
    inventory_slots: int = 2
    has_completed_onboarding: bool = False
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class ItemType(BaseModel):
    id: str
    name: str
    rarity: Rarity
    energy_generation: int
    description: str
    icon: str

class UserItem(BaseModel):
    user_id: int
    item_id: str
    obtained_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    last_activation: Optional[datetime] = None
    can_activate_at: Optional[datetime] = None
    activation_count: int = 0

class BoostPurchase(BaseModel):
    user_id: int
    boost_id: str
    transaction_hash: Optional[str] = None
    amount_ton: float
    status: str = "pending"
    payment_id: str
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    confirmed_at: Optional[datetime] = None

class ConstructionAttempt(BaseModel):
    user_id: int
    timing_score: float
    rarity_rolled: Rarity
    item_id: str
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class TelegramAuth(BaseModel):
    init_data: str

class ActivateItemRequest(BaseModel):
    item_instance_id: str
    init_data: str

class ConstructionResult(BaseModel):
    timing_score: float
    init_data: str

class ConvertEnergyRequest(BaseModel):
    amount: int
    init_data: str

class PurchaseSlotRequest(BaseModel):
    init_data: str

class InitiatePaymentRequest(BaseModel):
    boost_id: str
    init_data: str