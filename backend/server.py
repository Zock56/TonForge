from fastapi import FastAPI, APIRouter, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from dotenv import load_dotenv
from pathlib import Path
import os
import logging
from datetime import datetime, timedelta, timezone
from typing import Optional
from bson import ObjectId
import uuid

from models import (
    User, UserItem, ConstructionSession, BoostPurchase,
    TelegramAuth, PlaceBlockRequest, StartConstructionRequest,
    CompleteConstructionRequest, FuseItemsRequest, ConvertEnergyRequest,
    PurchaseSlotRequest, InitiatePaymentRequest, HumanVerificationRequest,
    PurchaseEnergyRequest, Rarity
)
from telegram_auth import validate_telegram_init_data
from game_logic import (
    calculate_blocks_generated, get_random_item_by_rarity,
    detect_bot_behavior, calculate_slot_price, get_initial_item,
    get_item_by_id, ITEM_LIBRARY, ENERGY_COST_PER_CONSTRUCTION,
    can_fuse_items, get_next_rarity, get_items_by_rarity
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

app = FastAPI(title="Forge TON Realms API - Refactored")
api_router = APIRouter(prefix="/api")

ENERGY_CAP_BASE = int(os.getenv('ENERGY_CAP_BASE', 100))
TELEGRAM_CHANNEL = os.getenv('TELEGRAM_CHANNEL', '@forge_ton_realms')
ENERGY_RECHARGE_HOURS = 24
ENERGY_RECHARGE_AMOUNT = 100

BOOST_PRICES = {
    'double_blocks_per_click': 0.1,
    'auto_build_30min': 0.2,
    'increased_rarity_chance': 0.25,
    'extra_energy_100': 0.05,
    'extra_energy_500': 0.2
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
                "blocks": existing_user.get('blocks', 0),
                "energy": existing_user.get('energy', ENERGY_CAP_BASE),
                "energy_cap": existing_user.get('energy_cap', ENERGY_CAP_BASE),
                "inventory_slots": existing_user.get('inventory_slots', 2),
                "has_completed_onboarding": existing_user.get('has_completed_onboarding', False),
                "ton_wallet": existing_user.get('ton_wallet')
            }
        }
    
    bot_token = os.getenv('TELEGRAM_BOT_TOKEN', '')
    is_dev_mode = not bot_token or bot_token == 'your_telegram_bot_token_here'
    
    new_user = {
        'telegram_id': user_data['telegram_id'],
        'username': user_data.get('username'),
        'first_name': user_data.get('first_name'),
        'ton_wallet': None,
        'blocks': 10000 if is_dev_mode else 0,
        'energy': 10000 if is_dev_mode else ENERGY_CAP_BASE,
        'energy_cap': 10000 if is_dev_mode else ENERGY_CAP_BASE,
        'inventory_slots': 2,
        'has_completed_onboarding': is_dev_mode,
        'last_blocks_collection': datetime.now(timezone.utc),
        'last_energy_recharge': datetime.now(timezone.utc),
        'created_at': datetime.now(timezone.utc),
        'updated_at': datetime.now(timezone.utc)
    }
    
    await db['users'].insert_one(new_user)
    
    if is_dev_mode:
        initial_item = get_initial_item()
        user_item = {
            'user_id': new_user['telegram_id'],
            'item_id': initial_item.id,
            'obtained_at': datetime.now(timezone.utc)
        }
        await db['user_items'].insert_one(user_item)
    
    return {
        "message": "User registered successfully",
        "user": {
            "telegram_id": new_user['telegram_id'],
            "username": new_user.get('username'),
            "first_name": new_user.get('first_name'),
            "blocks": new_user['blocks'],
            "energy": new_user['energy'],
            "energy_cap": new_user['energy_cap'],
            "inventory_slots": new_user['inventory_slots'],
            "has_completed_onboarding": new_user['has_completed_onboarding']
        }
    }

@api_router.post("/auth/me")
async def get_current_user(auth: TelegramAuth):
    user = await get_user_from_auth(auth.init_data)
    
    await collect_blocks_for_user(user)
    await recharge_energy_for_user(user)
    
    updated_user = await db['users'].find_one({'telegram_id': user['telegram_id']})
    
    return {
        "telegram_id": updated_user['telegram_id'],
        "username": updated_user.get('username'),
        "first_name": updated_user.get('first_name'),
        "blocks": updated_user.get('blocks', 0),
        "energy": updated_user.get('energy', ENERGY_CAP_BASE),
        "energy_cap": updated_user.get('energy_cap', ENERGY_CAP_BASE),
        "inventory_slots": updated_user.get('inventory_slots', 2),
        "has_completed_onboarding": updated_user.get('has_completed_onboarding', False),
        "ton_wallet": updated_user.get('ton_wallet'),
        "last_energy_recharge": updated_user.get('last_energy_recharge')
    }

async def collect_blocks_for_user(user: dict):
    last_collection = user.get('last_blocks_collection')
    if not last_collection:
        last_collection = user.get('created_at', datetime.now(timezone.utc))
    
    if not last_collection:
        return
    
    if isinstance(last_collection, datetime) and last_collection.tzinfo is None:
        last_collection = last_collection.replace(tzinfo=timezone.utc)
    
    now = datetime.now(timezone.utc)
    hours_elapsed = (now - last_collection).total_seconds() / 3600
    
    if hours_elapsed < 0.01:
        return
    
    user_items = await db['user_items'].find({'user_id': user['telegram_id']}).to_list(length=100)
    
    blocks_generated = calculate_blocks_generated(user_items, hours_elapsed)
    
    if blocks_generated > 0:
        await db['users'].update_one(
            {'telegram_id': user['telegram_id']},
            {
                '$inc': {'blocks': blocks_generated},
                '$set': {
                    'last_blocks_collection': now,
                    'updated_at': now
                }
            }
        )

async def recharge_energy_for_user(user: dict):
    last_recharge = user.get('last_energy_recharge')
    if not last_recharge:
        last_recharge = user.get('created_at', datetime.now(timezone.utc))
    
    if not last_recharge:
        return
    
    if isinstance(last_recharge, datetime) and last_recharge.tzinfo is None:
        last_recharge = last_recharge.replace(tzinfo=timezone.utc)
    
    now = datetime.now(timezone.utc)
    hours_since_recharge = (now - last_recharge).total_seconds() / 3600
    
    if hours_since_recharge >= ENERGY_RECHARGE_HOURS:
        energy_cap = user.get('energy_cap', ENERGY_CAP_BASE)
        
        await db['users'].update_one(
            {'telegram_id': user['telegram_id']},
            {
                '$set': {
                    'energy': energy_cap,
                    'last_energy_recharge': now,
                    'updated_at': now
                }
            }
        )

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
        'obtained_at': datetime.now(timezone.utc)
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
            "blocks_per_hour": initial_item.blocks_per_hour,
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
            result.append({
                "instance_id": str(user_item['_id']),
                "item_id": item_type.id,
                "name": item_type.name,
                "rarity": item_type.rarity,
                "blocks_per_hour": item_type.blocks_per_hour,
                "description": item_type.description,
                "icon": item_type.icon,
                "obtained_at": user_item.get('obtained_at')
            })
    
    return {"items": result}

@api_router.post("/construction/start")
async def start_construction(request: StartConstructionRequest):
    user = await get_user_from_auth(request.init_data)
    
    active_session = await db['construction_sessions'].find_one({
        'user_id': user['telegram_id'],
        'is_active': True
    })
    
    if active_session:
        return {
            "session_id": str(active_session['_id']),
            "blocks_placed": active_session['blocks_placed'],
            "blocks_required": active_session['blocks_required'],
            "available_rarities": active_session.get('available_rarities', {}),
            "message": "Resuming active construction"
        }
    
    if user.get('energy', 0) < ENERGY_COST_PER_CONSTRUCTION:
        raise HTTPException(status_code=400, detail=f"Insufficient energy. Need {ENERGY_COST_PER_CONSTRUCTION}")
    
    from game_logic import generate_available_rarities, BLOCKS_REQUIRED_PER_CONSTRUCTION
    
    available_rarities = generate_available_rarities()
    
    await db['users'].update_one(
        {'telegram_id': user['telegram_id']},
        {'$inc': {'energy': -ENERGY_COST_PER_CONSTRUCTION}}
    )
    
    session = {
        'user_id': user['telegram_id'],
        'blocks_placed': 0,
        'blocks_required': BLOCKS_REQUIRED_PER_CONSTRUCTION,
        'available_rarities': available_rarities,
        'start_time': datetime.now(timezone.utc),
        'click_history': [],
        'is_active': True,
        'bot_warning_shown': False,
        'completed_at': None
    }
    
    result = await db['construction_sessions'].insert_one(session)
    
    return {
        "session_id": str(result.inserted_id),
        "blocks_required": BLOCKS_REQUIRED_PER_CONSTRUCTION,
        "available_rarities": available_rarities,
        "energy_cost": ENERGY_COST_PER_CONSTRUCTION
    }

@api_router.post("/construction/place-block")
async def place_block(request: PlaceBlockRequest):
    user = await get_user_from_auth(request.init_data)
    
    try:
        session = await db['construction_sessions'].find_one({
            '_id': ObjectId(request.session_id),
            'user_id': user['telegram_id'],
            'is_active': True
        })
    except:
        raise HTTPException(status_code=400, detail="Invalid session ID")
    
    if not session:
        raise HTTPException(status_code=404, detail="Active session not found")
    
    if session['blocks_placed'] >= session['blocks_required']:
        raise HTTPException(status_code=400, detail="Construction already complete")
    
    click_history = session.get('click_history', [])
    click_history.append(request.timestamp)
    
    is_bot = detect_bot_behavior(click_history)
    
    if is_bot and not session.get('bot_warning_shown'):
        await db['construction_sessions'].update_one(
            {'_id': session['_id']},
            {
                '$set': {
                    'bot_warning_shown': True,
                    'bot_warning_time': datetime.now(timezone.utc)
                },
                '$push': {'click_history': request.timestamp}
            }
        )
        return {
            "bot_detected": True,
            "message": "Suspicious activity detected. Please verify you are human.",
            "blocks_placed": session['blocks_placed'],
            "blocks_required": session['blocks_required']
        }
    
    if user.get('blocks', 0) < 1:
        raise HTTPException(status_code=400, detail="No blocks available")
    
    await db['users'].update_one(
        {'telegram_id': user['telegram_id']},
        {'$inc': {'blocks': -1}}
    )
    
    new_blocks_placed = session['blocks_placed'] + 1
    
    await db['construction_sessions'].update_one(
        {'_id': session['_id']},
        {
            '$set': {'blocks_placed': new_blocks_placed},
            '$push': {'click_history': request.timestamp}
        }
    )
    
    return {
        "success": True,
        "blocks_placed": new_blocks_placed,
        "blocks_required": session['blocks_required'],
        "progress": (new_blocks_placed / session['blocks_required']) * 100
    }

@api_router.post("/construction/verify-human")
async def verify_human(request: HumanVerificationRequest):
    user = await get_user_from_auth(request.init_data)
    
    try:
        session = await db['construction_sessions'].find_one({
            '_id': ObjectId(request.session_id),
            'user_id': user['telegram_id'],
            'is_active': True
        })
    except:
        raise HTTPException(status_code=400, detail="Invalid session ID")
    
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    
    warning_time = session.get('bot_warning_time')
    if not warning_time:
        raise HTTPException(status_code=400, detail="No verification required")
    
    time_since_warning = (datetime.now(timezone.utc) - warning_time).total_seconds()
    
    if time_since_warning > 5:
        await db['construction_sessions'].update_one(
            {'_id': session['_id']},
            {'$set': {'is_active': False}}
        )
        raise HTTPException(status_code=400, detail="Verification timeout. Construction cancelled.")
    
    await db['construction_sessions'].update_one(
        {'_id': session['_id']},
        {
            '$set': {
                'bot_warning_shown': False,
                'bot_warning_time': None,
                'click_history': []
            }
        }
    )
    
    return {"message": "Verification successful. You may continue building."}

@api_router.post("/construction/complete")
async def complete_construction(request: CompleteConstructionRequest):
    user = await get_user_from_auth(request.init_data)
    
    try:
        session = await db['construction_sessions'].find_one({
            '_id': ObjectId(request.session_id),
            'user_id': user['telegram_id'],
            'is_active': True
        })
    except:
        raise HTTPException(status_code=400, detail="Invalid session ID")
    
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    
    if session['blocks_placed'] < session['blocks_required']:
        raise HTTPException(status_code=400, detail="Construction not complete")
    
    from game_logic import determine_final_rarity
    
    available_rarities = session.get('available_rarities', {})
    
    final_rarity = determine_final_rarity(available_rarities)
    
    item = get_random_item_by_rarity(final_rarity)
    
    user_items_count = await db['user_items'].count_documents({'user_id': user['telegram_id']})
    
    if user_items_count >= user.get('inventory_slots', 2):
        raise HTTPException(status_code=400, detail="Inventory full. Purchase more slots to continue.")
    
    user_item = {
        'user_id': user['telegram_id'],
        'item_id': item.id,
        'obtained_at': datetime.now(timezone.utc)
    }
    
    await db['user_items'].insert_one(user_item)
    
    await db['construction_sessions'].update_one(
        {'_id': session['_id']},
        {
            '$set': {
                'is_active': False,
                'completed_at': datetime.now(timezone.utc),
                'final_rarity': final_rarity
            }
        }
    )
    
    return {
        "rarity": final_rarity,
        "item": {
            "id": item.id,
            "name": item.name,
            "rarity": item.rarity,
            "blocks_per_hour": item.blocks_per_hour,
            "description": item.description,
            "icon": item.icon
        },
        "available_rarities": available_rarities,
        "performance": {
            "blocks_placed": session['blocks_placed'],
            "blocks_required": session['blocks_required']
        }
    }

@api_router.post("/items/fuse")
async def fuse_items(request: FuseItemsRequest):
    user = await get_user_from_auth(request.init_data)
    
    if len(request.item_ids) != 5:
        raise HTTPException(status_code=400, detail="Fusion requires exactly 5 items")
    
    items = []
    for item_id in request.item_ids:
        try:
            user_item = await db['user_items'].find_one({
                '_id': ObjectId(item_id),
                'user_id': user['telegram_id']
            })
            if not user_item:
                raise HTTPException(status_code=404, detail=f"Item {item_id} not found")
            
            item_type = get_item_by_id(user_item['item_id'])
            if not item_type:
                raise HTTPException(status_code=404, detail="Item type not found")
            
            items.append({
                '_id': user_item['_id'],
                'item_id': item_type.id,
                'rarity': item_type.rarity
            })
        except:
            raise HTTPException(status_code=400, detail="Invalid item ID")
    
    can_fuse, error = can_fuse_items(items)
    if not can_fuse:
        raise HTTPException(status_code=400, detail=error)
    
    current_rarity = items[0]['rarity']
    next_rarity = get_next_rarity(current_rarity)
    
    for item in items:
        await db['user_items'].delete_one({'_id': item['_id']})
    
    new_item = get_random_item_by_rarity(next_rarity)
    
    user_item = {
        'user_id': user['telegram_id'],
        'item_id': new_item.id,
        'obtained_at': datetime.now(timezone.utc)
    }
    
    await db['user_items'].insert_one(user_item)
    
    return {
        "message": "Fusion successful!",
        "result_item": {
            "id": new_item.id,
            "name": new_item.name,
            "rarity": new_item.rarity,
            "blocks_per_hour": new_item.blocks_per_hour,
            "description": new_item.description,
            "icon": new_item.icon
        },
        "consumed_rarity": current_rarity,
        "result_rarity": next_rarity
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

@api_router.post("/energy/purchase")
async def purchase_energy(request: PurchaseEnergyRequest):
    user = await get_user_from_auth(request.init_data)
    
    if request.amount not in [100, 500]:
        raise HTTPException(status_code=400, detail="Invalid energy amount. Choose 100 or 500.")
    
    boost_id = f'extra_energy_{request.amount}'
    
    if boost_id not in BOOST_PRICES:
        raise HTTPException(status_code=400, detail="Invalid energy package")
    
    payment_id = generate_payment_id()
    amount_ton = BOOST_PRICES[boost_id]
    
    purchase = {
        'user_id': user['telegram_id'],
        'boost_id': boost_id,
        'payment_id': payment_id,
        'amount_ton': amount_ton,
        'energy_amount': request.amount,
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
        'boost_id': boost_id,
        'amount_ton': amount_ton,
        'energy_amount': request.amount
    }

@api_router.get("/payments/transaction-status/{transaction_id}")
async def get_transaction_status(transaction_id: str):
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
    from game_logic import BLOCKS_REQUIRED_PER_CONSTRUCTION
    
    return {
        "energy_cap_base": ENERGY_CAP_BASE,
        "energy_cost_per_construction": ENERGY_COST_PER_CONSTRUCTION,
        "blocks_required_per_construction": BLOCKS_REQUIRED_PER_CONSTRUCTION,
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
                "blocks_per_hour": item.blocks_per_hour,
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
async def health_check_root():
    return {
        "status": "healthy",
        "network": os.getenv('TON_NETWORK', 'testnet'),
        "channel": TELEGRAM_CHANNEL,
        "version": "2.0 - Blocks System"
    }

@api_router.get("/health")
async def health_check():
    return {
        "status": "healthy",
        "network": os.getenv('TON_NETWORK', 'testnet'),
        "channel": TELEGRAM_CHANNEL,
        "version": "2.0 - Blocks System"
    }

@api_router.post("/dev/update-resources")
async def update_dev_resources(auth: TelegramAuth):
    bot_token = os.getenv('TELEGRAM_BOT_TOKEN', '')
    is_dev_mode = not bot_token or bot_token == 'your_telegram_bot_token_here'
    
    if not is_dev_mode:
        raise HTTPException(status_code=403, detail="Only available in dev mode")
    
    user = await get_user_from_auth(auth.init_data)
    
    await db['users'].update_one(
        {'telegram_id': user['telegram_id']},
        {
            '$set': {
                'blocks': 10000,
                'energy': 10000,
                'energy_cap': 10000,
                'updated_at': datetime.now(timezone.utc)
            }
        }
    )
    
    updated_user = await db['users'].find_one({'telegram_id': user['telegram_id']})
    
    return {
        "message": "Resources updated",
        "blocks": updated_user['blocks'],
        "energy": updated_user['energy']
    }
