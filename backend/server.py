from fastapi import FastAPI, APIRouter, HTTPException, Depends
from fastapi.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from dotenv import load_dotenv
from pathlib import Path
import os
import logging
from datetime import datetime, timedelta, timezone
from typing import Optional

from models import (
    User, UserItem, BoostPurchase, ConstructionAttempt,
    TelegramAuth, ActivateItemRequest, ConstructionResult,
    ConvertEnergyRequest, PurchaseSlotRequest, InitiatePaymentRequest,
    Rarity
)
from telegram_auth import validate_telegram_init_data
from game_logic import (
    calculate_rarity_from_timing, get_random_item_by_rarity,
    can_activate_item, calculate_next_activation_time,
    calculate_slot_price, get_initial_item, get_item_by_id,
    ITEM_LIBRARY
)
from ton_service import TONPaymentMonitor, generate_payment_id

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

app = FastAPI(title="Forge TON Realms API")
api_router = APIRouter(prefix="/api")

ENERGY_CAP_BASE = int(os.getenv('ENERGY_CAP_BASE', 120))
ENERGY_PER_ACTIVATION = int(os.getenv('ENERGY_PER_ACTIVATION', 40))
ENERGY_TO_TON_RATE = int(os.getenv('ENERGY_TO_TON_RATE', 100000))
TELEGRAM_CHANNEL = os.getenv('TELEGRAM_CHANNEL', '@forge_ton_realms')

BOOST_PRICES = {
    'double_next_activation': 0.1,
    'double_8h': 0.2,
    'extra_activation_today': 0.15,
    'auto_activation_2d': 0.3
}

async def get_user_from_auth(init_data: str) -> dict:
    user_data = validate_telegram_init_data(init_data)
    user = await db['users'].find_one({'telegram_id': user_data['telegram_id']})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return user

@api_router.post("/auth/register")
async def register_user(auth: TelegramAuth):
    user_data = validate_telegram_init_data(auth.init_data)
    
    existing_user = await db['users'].find_one({'telegram_id': user_data['telegram_id']})
    if existing_user:
        return {
            "message": "User already exists",
            "user": {
                "telegram_id": existing_user['telegram_id'],
                "username": existing_user.get('username'),
                "first_name": existing_user.get('first_name'),
                "energy": existing_user.get('energy', 0),
                "energy_cap": existing_user.get('energy_cap', ENERGY_CAP_BASE),
                "inventory_slots": existing_user.get('inventory_slots', 2),
                "has_completed_onboarding": existing_user.get('has_completed_onboarding', False),
                "ton_wallet": existing_user.get('ton_wallet')
            }
        }
    
    # Check if development mode (no real bot token configured)
    bot_token = os.getenv('TELEGRAM_BOT_TOKEN', '')
    is_dev_mode = not bot_token or bot_token == 'your_telegram_bot_token_here'
    
    new_user = {
        'telegram_id': user_data['telegram_id'],
        'username': user_data.get('username'),
        'first_name': user_data.get('first_name'),
        'ton_wallet': None,
        'energy': 0,
        'energy_cap': ENERGY_CAP_BASE,
        'inventory_slots': 2,
        'has_completed_onboarding': is_dev_mode,  # Auto-complete in dev mode
        'created_at': datetime.now(timezone.utc),
        'updated_at': datetime.now(timezone.utc)
    }
    
    await db['users'].insert_one(new_user)
    
    # In dev mode, give starter item automatically
    if is_dev_mode:
        initial_item = get_initial_item()
        user_item = {
            'user_id': new_user['telegram_id'],
            'item_id': initial_item.id,
            'obtained_at': datetime.now(timezone.utc),
            'last_activation': None,
            'can_activate_at': datetime.now(timezone.utc),
            'activation_count': 0
        }
        await db['user_items'].insert_one(user_item)
    
    return {
        "message": "User registered successfully",
        "user": {
            "telegram_id": new_user['telegram_id'],
            "username": new_user.get('username'),
            "first_name": new_user.get('first_name'),
            "energy": new_user['energy'],
            "energy_cap": new_user['energy_cap'],
            "inventory_slots": new_user['inventory_slots'],
            "has_completed_onboarding": new_user['has_completed_onboarding']
        }
    }

@api_router.post("/auth/me")
async def get_current_user(auth: TelegramAuth):
    user = await get_user_from_auth(auth.init_data)
    return {
        "telegram_id": user['telegram_id'],
        "username": user.get('username'),
        "first_name": user.get('first_name'),
        "energy": user.get('energy', 0),
        "energy_cap": user.get('energy_cap', ENERGY_CAP_BASE),
        "inventory_slots": user.get('inventory_slots', 2),
        "has_completed_onboarding": user.get('has_completed_onboarding', False),
        "ton_wallet": user.get('ton_wallet')
    }

@api_router.post("/onboarding/complete")
async def complete_onboarding(auth: TelegramAuth):
    user_data = validate_telegram_init_data(auth.init_data)
    user = await db['users'].find_one({'telegram_id': user_data['telegram_id']})
    
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    if user.get('has_completed_onboarding'):
        raise HTTPException(status_code=400, detail="Onboarding already completed")
    
    initial_item = get_initial_item()
    
    user_item = {
        'user_id': user['telegram_id'],
        'item_id': initial_item.id,
        'obtained_at': datetime.now(timezone.utc),
        'last_activation': None,
        'can_activate_at': datetime.now(timezone.utc),
        'activation_count': 0
    }
    
    await db['user_items'].insert_one(user_item)
    
    await db['users'].update_one(
        {'telegram_id': user['telegram_id']},
        {
            '$set': {
                'has_completed_onboarding': True,
                'updated_at': datetime.now(timezone.utc)
            }
        }
    )
    
    return {
        "message": "Onboarding completed",
        "reward_item": {
            "id": initial_item.id,
            "name": initial_item.name,
            "rarity": initial_item.rarity,
            "energy_generation": initial_item.energy_generation,
            "description": initial_item.description,
            "icon": initial_item.icon
        }
    }

@api_router.post("/items/list")
async def list_user_items(auth: TelegramAuth):
    user = await get_user_from_auth(auth.init_data)
    
    items_cursor = db['user_items'].find({'user_id': user['telegram_id']})
    user_items = await items_cursor.to_list(length=100)
    
    result = []
    for user_item in user_items:
        item_type = get_item_by_id(user_item['item_id'])
        if item_type:
            can_activate = can_activate_item(user_item.get('last_activation'))
            next_activation = calculate_next_activation_time(user_item.get('last_activation')) if user_item.get('last_activation') else datetime.now(timezone.utc)
            
            result.append({
                "instance_id": str(user_item['_id']),
                "item_id": item_type.id,
                "name": item_type.name,
                "rarity": item_type.rarity,
                "energy_generation": item_type.energy_generation,
                "description": item_type.description,
                "icon": item_type.icon,
                "can_activate": can_activate,
                "last_activation": user_item.get('last_activation'),
                "next_activation": next_activation,
                "activation_count": user_item.get('activation_count', 0)
            })
    
    return {"items": result}

@api_router.post("/items/activate")
async def activate_item(request: ActivateItemRequest):
    from bson import ObjectId
    
    user = await get_user_from_auth(request.init_data)
    
    try:
        user_item = await db['user_items'].find_one({'_id': ObjectId(request.item_instance_id)})
    except:
        raise HTTPException(status_code=400, detail="Invalid item ID")
    
    if not user_item or user_item['user_id'] != user['telegram_id']:
        raise HTTPException(status_code=404, detail="Item not found")
    
    if not can_activate_item(user_item.get('last_activation')):
        raise HTTPException(status_code=400, detail="Item cannot be activated yet")
    
    item_type = get_item_by_id(user_item['item_id'])
    if not item_type:
        raise HTTPException(status_code=404, detail="Item type not found")
    
    energy_to_add = item_type.energy_generation
    current_energy = user.get('energy', 0)
    energy_cap = user.get('energy_cap', ENERGY_CAP_BASE)
    
    new_energy = min(current_energy + energy_to_add, energy_cap)
    energy_wasted = (current_energy + energy_to_add) - new_energy
    
    now = datetime.now(timezone.utc)
    next_activation = now + timedelta(hours=4)
    
    await db['user_items'].update_one(
        {'_id': user_item['_id']},
        {
            '$set': {
                'last_activation': now,
                'can_activate_at': next_activation
            },
            '$inc': {'activation_count': 1}
        }
    )
    
    await db['users'].update_one(
        {'telegram_id': user['telegram_id']},
        {
            '$set': {
                'energy': new_energy,
                'updated_at': now
            }
        }
    )
    
    return {
        "message": "Item activated successfully",
        "energy_gained": energy_to_add,
        "energy_wasted": energy_wasted,
        "new_energy": new_energy,
        "energy_cap": energy_cap,
        "next_activation": next_activation
    }

@api_router.post("/construction/play")
async def play_construction(result: ConstructionResult):
    user = await get_user_from_auth(result.init_data)
    
    if result.timing_score < 0 or result.timing_score > 1:
        raise HTTPException(status_code=400, detail="Invalid timing score")
    
    rarity = calculate_rarity_from_timing(result.timing_score)
    item = get_random_item_by_rarity(rarity)
    
    user_items_count = await db['user_items'].count_documents({'user_id': user['telegram_id']})
    
    if user_items_count >= user.get('inventory_slots', 2):
        raise HTTPException(status_code=400, detail="Inventory full. Purchase more slots to continue.")
    
    user_item = {
        'user_id': user['telegram_id'],
        'item_id': item.id,
        'obtained_at': datetime.now(timezone.utc),
        'last_activation': None,
        'can_activate_at': datetime.now(timezone.utc),
        'activation_count': 0
    }
    
    await db['user_items'].insert_one(user_item)
    
    attempt = {
        'user_id': user['telegram_id'],
        'timing_score': result.timing_score,
        'rarity_rolled': rarity,
        'item_id': item.id,
        'created_at': datetime.now(timezone.utc)
    }
    
    await db['construction_attempts'].insert_one(attempt)
    
    return {
        "rarity": rarity,
        "item": {
            "id": item.id,
            "name": item.name,
            "rarity": item.rarity,
            "energy_generation": item.energy_generation,
            "description": item.description,
            "icon": item.icon
        }
    }

@api_router.post("/inventory/purchase-slot")
async def purchase_slot(request: PurchaseSlotRequest):
    user = await get_user_from_auth(request.init_data)
    
    current_slots = user.get('inventory_slots', 2)
    slot_price = calculate_slot_price(current_slots)
    
    return {
        "message": "Slot purchase initiated",
        "current_slots": current_slots,
        "new_slots": current_slots + 1,
        "price_ton": slot_price,
        "note": "Use /payments/initiate-payment with boost_id='inventory_slot' to complete purchase"
    }

@api_router.post("/energy/convert")
async def convert_energy(request: ConvertEnergyRequest):
    user = await get_user_from_auth(request.init_data)
    
    if request.amount <= 0:
        raise HTTPException(status_code=400, detail="Invalid amount")
    
    current_energy = user.get('energy', 0)
    
    if current_energy < request.amount:
        raise HTTPException(status_code=400, detail="Insufficient energy")
    
    ton_amount = request.amount / ENERGY_TO_TON_RATE
    
    await db['users'].update_one(
        {'telegram_id': user['telegram_id']},
        {
            '$set': {
                'energy': current_energy - request.amount,
                'updated_at': datetime.now(timezone.utc)
            }
        }
    )
    
    conversion_record = {
        'user_id': user['telegram_id'],
        'energy_spent': request.amount,
        'ton_earned': ton_amount,
        'created_at': datetime.now(timezone.utc)
    }
    
    await db['energy_conversions'].insert_one(conversion_record)
    
    return {
        "message": "Energy converted successfully",
        "energy_spent": request.amount,
        "ton_earned": ton_amount,
        "remaining_energy": current_energy - request.amount
    }

@api_router.post("/payments/initiate-payment")
async def initiate_payment(request: InitiatePaymentRequest):
    user = await get_user_from_auth(request.init_data)
    
    if request.boost_id not in BOOST_PRICES:
        raise HTTPException(status_code=400, detail="Invalid boost ID")
    
    payment_id = generate_payment_id()
    amount_ton = BOOST_PRICES[request.boost_id]
    
    purchase = {
        'user_id': user['telegram_id'],
        'boost_id': request.boost_id,
        'payment_id': payment_id,
        'amount_ton': amount_ton,
        'status': 'pending',
        'transaction_hash': None,
        'created_at': datetime.now(timezone.utc),
        'confirmed_at': None
    }
    
    result = await db['boost_purchases'].insert_one(purchase)
    
    return {
        'payment_id': payment_id,
        'amount_nanoton': int(amount_ton * 1e9),
        'wallet_address': os.getenv('BOT_WALLET_ADDRESS'),
        'transaction_id': str(result.inserted_id),
        'boost_id': request.boost_id,
        'amount_ton': amount_ton
    }

@api_router.get("/payments/transaction-status/{transaction_id}")
async def get_transaction_status(transaction_id: str):
    from bson import ObjectId
    
    try:
        transaction = await db['boost_purchases'].find_one({'_id': ObjectId(transaction_id)})
        if not transaction:
            raise HTTPException(status_code=404, detail="Transaction not found")
        
        return {
            'transaction_id': str(transaction['_id']),
            'status': transaction['status'],
            'boost_id': transaction['boost_id'],
            'confirmed_at': transaction.get('confirmed_at')
        }
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@api_router.get("/game/config")
async def get_game_config():
    return {
        "energy_cap_base": ENERGY_CAP_BASE,
        "energy_per_activation": ENERGY_PER_ACTIVATION,
        "energy_to_ton_rate": ENERGY_TO_TON_RATE,
        "telegram_channel": TELEGRAM_CHANNEL,
        "boost_prices": BOOST_PRICES,
        "ton_network": os.getenv('TON_NETWORK', 'testnet')
    }

@api_router.get("/items/library")
async def get_item_library():
    return {
        "items": [
            {
                "id": item.id,
                "name": item.name,
                "rarity": item.rarity,
                "energy_generation": item.energy_generation,
                "description": item.description,
                "icon": item.icon
            }
            for item in ITEM_LIBRARY
        ]
    }

app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()

@app.get("/health")
async def health_check():
    return {
        "status": "healthy",
        "network": os.getenv('TON_NETWORK', 'testnet'),
        "channel": TELEGRAM_CHANNEL
    }
