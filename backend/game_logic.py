import random
from models import Rarity, ItemType
from datetime import datetime, timedelta, timezone
import os

ITEM_LIBRARY = [
    ItemType(id="forge_hammer", name="Forge Hammer", rarity=Rarity.COMMON, blocks_per_hour=5, description="A basic forging tool", icon="Hammer"),
    ItemType(id="cyber_drill", name="Cyber Drill", rarity=Rarity.COMMON, blocks_per_hour=5, description="Extracts blocks from the grid", icon="Drill"),
    ItemType(id="neon_core", name="Neon Core", rarity=Rarity.RARE, blocks_per_hour=10, description="Pulsing with digital energy", icon="Cpu"),
    ItemType(id="quantum_battery", name="Quantum Battery", rarity=Rarity.RARE, blocks_per_hour=10, description="Generates blocks from quantum fields", icon="Battery"),
    ItemType(id="void_extractor", name="Void Extractor", rarity=Rarity.EPIC, blocks_per_hour=20, description="Harvests blocks from the void", icon="Zap"),
    ItemType(id="plasma_forge", name="Plasma Forge", rarity=Rarity.EPIC, blocks_per_hour=20, description="Forges pure plasma blocks", icon="Flame"),
    ItemType(id="stellar_reactor", name="Stellar Reactor", rarity=Rarity.LEGENDARY, blocks_per_hour=40, description="Harnesses stellar power", icon="Star"),
    ItemType(id="infinity_engine", name="Infinity Engine", rarity=Rarity.LEGENDARY, blocks_per_hour=40, description="An engine beyond comprehension", icon="Infinity"),
]

BLOCKS_REQUIRED_PER_CONSTRUCTION = 50
ENERGY_COST_PER_CONSTRUCTION = 20

RARITY_BASE_PROBABILITIES = {
    Rarity.COMMON: 0.60,
    Rarity.RARE: 0.33,
    Rarity.EPIC: 0.05,
    Rarity.LEGENDARY: 0.02
}

RARITY_AVAILABILITY_CHANCES = {
    Rarity.COMMON: 1.0,
    Rarity.RARE: 0.70,
    Rarity.EPIC: 0.30,
    Rarity.LEGENDARY: 0.15
}

def get_item_by_id(item_id: str) -> ItemType:
    for item in ITEM_LIBRARY:
        if item.id == item_id:
            return item
    return None

def get_items_by_rarity(rarity: Rarity) -> list:
    return [item for item in ITEM_LIBRARY if item.rarity == rarity]

def calculate_blocks_generated(user_items: list, hours_elapsed: float) -> int:
    total_blocks = 0
    for user_item in user_items:
        item_type = get_item_by_id(user_item['item_id'])
        if item_type:
            total_blocks += int(item_type.blocks_per_hour * hours_elapsed)
    return total_blocks

def determine_rarity_from_performance(blocks_placed: int, blocks_required: int, avg_click_speed: float) -> Rarity:
    completion_ratio = blocks_placed / blocks_required
    
    if completion_ratio < 0.5:
        return Rarity.COMMON
    
    is_slow_and_steady = avg_click_speed > 0.3 and avg_click_speed < 1.5
    
    roll = random.random()
    
    if completion_ratio >= 0.95 and is_slow_and_steady:
        if roll < 0.02:
            return Rarity.LEGENDARY
        elif roll < 0.15:
            return Rarity.EPIC
        elif roll < 0.40:
            return Rarity.RARE
        else:
            return Rarity.COMMON
    
    elif completion_ratio >= 0.85:
        if roll < 0.01:
            return Rarity.LEGENDARY
        elif roll < 0.10:
            return Rarity.EPIC
        elif roll < 0.30:
            return Rarity.RARE
        else:
            return Rarity.COMMON
    
    elif completion_ratio >= 0.70:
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
    items_of_rarity = get_items_by_rarity(rarity)
    if items_of_rarity:
        return random.choice(items_of_rarity)
    return ITEM_LIBRARY[0]

def detect_bot_behavior(click_timestamps: list) -> bool:
    if len(click_timestamps) < 10:
        return False
    
    recent_clicks = click_timestamps[-20:]
    intervals = []
    
    for i in range(1, len(recent_clicks)):
        interval = recent_clicks[i] - recent_clicks[i-1]
        intervals.append(interval)
    
    if not intervals:
        return False
    
    avg_interval = sum(intervals) / len(intervals)
    
    if avg_interval < 0.05:
        return True
    
    variance = sum((x - avg_interval) ** 2 for x in intervals) / len(intervals)
    std_dev = variance ** 0.5
    
    if std_dev < 0.01 and len(intervals) > 10:
        return True
    
    return False

def calculate_slot_price(current_slots: int) -> float:
    base_price = 0.5
    return base_price * (2 ** (current_slots - 2))

def get_initial_item() -> ItemType:
    common_items = get_items_by_rarity(Rarity.COMMON)
    return random.choice(common_items)

def can_fuse_items(items: list) -> tuple:
    if len(items) != 5:
        return False, "Fusion requires exactly 5 items"
    
    rarities = [item.get('rarity') for item in items]
    
    if len(set(rarities)) != 1:
        return False, "All items must be of the same rarity"
    
    rarity = rarities[0]
    
    if rarity == Rarity.LEGENDARY:
        return False, "Legendary items cannot be fused further"
    
    return True, None

def get_next_rarity(current_rarity: Rarity) -> Rarity:
    rarity_order = [Rarity.COMMON, Rarity.RARE, Rarity.EPIC, Rarity.LEGENDARY]
    current_index = rarity_order.index(current_rarity)
    if current_index < len(rarity_order) - 1:
        return rarity_order[current_index + 1]
    return current_rarity