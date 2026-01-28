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
    blocks: int = 0
    energy: int = 100
    energy_cap: int = 100
    inventory_slots: int = 2
    has_completed_onboarding: bool = False
    last_blocks_collection: Optional[datetime] = None
    last_energy_recharge: Optional[datetime] = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class ItemType(BaseModel):
    id: str
    name: str
    rarity: Rarity
    blocks_per_hour: int
    description: str
    icon: str

class UserItem(BaseModel):
    user_id: int
    item_id: str
    obtained_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class ConstructionSession(BaseModel):
    user_id: int
    blocks_placed: int = 0
    blocks_required: int = 50
    probability_common: float = 0.88
    probability_rare: float = 0.05
    probability_epic: float = 0.05
    probability_legendary: float = 0.02
    start_time: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    click_history: List[float] = []
    is_active: bool = True
    bot_warning_shown: bool = False
    bot_warning_time: Optional[datetime] = None
    completed_at: Optional[datetime] = None

class BoostPurchase(BaseModel):
    user_id: int
    boost_id: str
    transaction_hash: Optional[str] = None
    amount_ton: float
    status: str = "pending"
    payment_id: str
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    confirmed_at: Optional[datetime] = None

class TelegramAuth(BaseModel):
    init_data: str

class PlaceBlockRequest(BaseModel):
    session_id: str
    timestamp: float
    init_data: str

class StartConstructionRequest(BaseModel):
    init_data: str

class CompleteConstructionRequest(BaseModel):
    session_id: str
    init_data: str

class FuseItemsRequest(BaseModel):
    item_ids: List[str]
    init_data: str

class ConvertEnergyRequest(BaseModel):
    amount: int
    init_data: str

class PurchaseSlotRequest(BaseModel):
    init_data: str

class InitiatePaymentRequest(BaseModel):
    boost_id: str
    init_data: str

class PurchaseEnergyRequest(BaseModel):
    amount: int
    init_data: str

class HumanVerificationRequest(BaseModel):
    session_id: str
    init_data: str