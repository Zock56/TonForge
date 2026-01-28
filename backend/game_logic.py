import random
from models import Rarity, ItemType
from datetime import datetime, timedelta, timezone
import os

ITEM_LIBRARY = [
    ItemType(id="forge_hammer", name="Forge Hammer", rarity=Rarity.COMMON, energy_generation=40, description="A basic forging tool", icon="Hammer"),
    ItemType(id="cyber_drill", name="Cyber Drill", rarity=Rarity.COMMON, energy_generation=40, description="Extracts energy from the grid", icon="Drill"),
    ItemType(id="neon_core", name="Neon Core", rarity=Rarity.RARE, energy_generation=45, description="Pulsing with digital energy", icon="Cpu"),
    ItemType(id="quantum_battery", name="Quantum Battery", rarity=Rarity.RARE, energy_generation=50, description="Stores energy from parallel dimensions", icon="Battery"),
    ItemType(id="void_extractor", name="Void Extractor", rarity=Rarity.EPIC, energy_generation=60, description="Harvests energy from the void", icon="Zap"),
    ItemType(id="plasma_forge", name="Plasma Forge", rarity=Rarity.EPIC, energy_generation=65, description="Forges pure plasma energy", icon="Flame"),
    ItemType(id="stellar_reactor", name="Stellar Reactor", rarity=Rarity.LEGENDARY, energy_generation=100, description="Harnesses the power of stars", icon="Star"),
    ItemType(id="infinity_engine", name="Infinity Engine", rarity=Rarity.LEGENDARY, energy_generation=120, description="An engine beyond comprehension", icon="Infinity"),
]

def get_item_by_id(item_id: str) -> ItemType:
    for item in ITEM_LIBRARY:
        if item.id == item_id:
            return item
    return None

def calculate_rarity_from_timing(timing_score: float) -> Rarity:
    """
    Calculate rarity based on timing score (0-1, where 1 is perfect).
    Better timing = higher chance of rare items.
    """
    roll = random.random()
    
    if timing_score >= 0.95:
        if roll < 0.02:
            return Rarity.LEGENDARY
        elif roll < 0.15:
            return Rarity.EPIC
        elif roll < 0.40:
            return Rarity.RARE
        else:
            return Rarity.COMMON
    
    elif timing_score >= 0.85:
        if roll < 0.01:
            return Rarity.LEGENDARY
        elif roll < 0.10:
            return Rarity.EPIC
        elif roll < 0.30:
            return Rarity.RARE
        else:
            return Rarity.COMMON
    
    elif timing_score >= 0.70:
        if roll < 0.005:
            return Rarity.LEGENDARY
        elif roll < 0.05:
            return Rarity.EPIC
        elif roll < 0.20:
            return Rarity.RARE
        else:
            return Rarity.COMMON
    
    else:
        if roll < 0.001:
            return Rarity.LEGENDARY
        elif roll < 0.02:
            return Rarity.EPIC
        elif roll < 0.10:
            return Rarity.RARE
        else:
            return Rarity.COMMON

def get_random_item_by_rarity(rarity: Rarity) -> ItemType:
    items_of_rarity = [item for item in ITEM_LIBRARY if item.rarity == rarity]
    if items_of_rarity:
        return random.choice(items_of_rarity)
    return ITEM_LIBRARY[0]

def can_activate_item(last_activation: datetime) -> bool:
    if not last_activation:
        return True
    now = datetime.now(timezone.utc)
    time_since_activation = now - last_activation
    return time_since_activation >= timedelta(hours=4)

def calculate_next_activation_time(last_activation: datetime) -> datetime:
    if not last_activation:
        return datetime.now(timezone.utc)
    return last_activation + timedelta(hours=4)

def calculate_slot_price(current_slots: int) -> float:
    """
    Progressive pricing for inventory slots.
    Slot 3: 0.5 TON
    Slot 4: 1.0 TON
    Slot 5: 2.0 TON
    etc.
    """
    base_price = 0.5
    return base_price * (2 ** (current_slots - 2))

def get_initial_item() -> ItemType:
    """Returns a random common item for onboarding reward"""
    common_items = [item for item in ITEM_LIBRARY if item.rarity == Rarity.COMMON]
    return random.choice(common_items)