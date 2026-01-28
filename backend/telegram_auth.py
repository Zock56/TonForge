import hmac
import hashlib
from urllib.parse import parse_qs
import os
from fastapi import HTTPException

def validate_telegram_init_data(init_data: str) -> dict:
    """
    Validate Telegram WebApp initData using HMAC-SHA256.
    Returns parsed user data if valid, raises HTTPException if invalid.
    """
    bot_token = os.getenv('TELEGRAM_BOT_TOKEN', '')
    
    # Development mode: allow mock data when bot token is not configured
    if not bot_token or bot_token == 'your_telegram_bot_token_here':
        # Check if this is mock development data
        if 'mock' in init_data.lower() or init_data.startswith('user='):
            # Return mock user data for development
            return {
                'telegram_id': 123456789,
                'username': 'developer',
                'first_name': 'Dev'
            }
        raise HTTPException(status_code=500, detail="Bot token not configured")
    
    try:
        parsed = parse_qs(init_data)
        
        hash_value = parsed.get('hash', [''])[0]
        if not hash_value:
            raise HTTPException(status_code=401, detail="Missing hash in initData")
        
        data_check_string_parts = []
        for key in sorted(parsed.keys()):
            if key != 'hash':
                value = parsed[key][0]
                data_check_string_parts.append(f"{key}={value}")
        
        data_check_string = '\n'.join(data_check_string_parts)
        
        secret_key = hmac.new(
            b"WebAppData",
            bot_token.encode(),
            hashlib.sha256
        ).digest()
        
        calculated_hash = hmac.new(
            secret_key,
            data_check_string.encode(),
            hashlib.sha256
        ).hexdigest()
        
        if calculated_hash != hash_value:
            raise HTTPException(status_code=401, detail="Invalid initData hash")
        
        import json
        user_data = json.loads(parsed.get('user', ['{}'])[0])
        
        return {
            'telegram_id': user_data.get('id'),
            'username': user_data.get('username'),
            'first_name': user_data.get('first_name')
        }
    
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=401, detail=f"Invalid initData: {str(e)}")