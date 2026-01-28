import httpx
import os
from datetime import datetime, timezone
import logging
import uuid

logger = logging.getLogger(__name__)

class TONPaymentMonitor:
    def __init__(self):
        self.api_key = os.getenv('TON_API_KEY', '')
        self.network = os.getenv('TON_NETWORK', 'testnet')
        self.api_url = self._get_api_url()
        self.wallet_address = os.getenv('BOT_WALLET_ADDRESS', '')
    
    def _get_api_url(self):
        if self.network == 'testnet':
            return 'https://testnet.toncenter.com/api/v2'
        return 'https://toncenter.com/api/v2'
    
    async def get_transactions(self, limit: int = 50):
        try:
            async with httpx.AsyncClient() as client:
                params = {
                    'address': self.wallet_address,
                    'limit': limit,
                    'api_key': self.api_key
                }
                response = await client.get(
                    f'{self.api_url}/getTransactions',
                    params=params,
                    timeout=10.0
                )
                response.raise_for_status()
                return response.json()
        except Exception as e:
            logger.error(f'Failed to fetch transactions: {str(e)}')
            return {'ok': False, 'result': []}
    
    def parse_comment_from_transaction(self, transaction: dict) -> str:
        try:
            in_msg = transaction.get('in_msg', {})
            message = in_msg.get('message', '')
            return message
        except:
            return None
    
    async def verify_transaction(self, tx_hash: str):
        try:
            async with httpx.AsyncClient() as client:
                params = {
                    'hash': tx_hash,
                    'api_key': self.api_key
                }
                response = await client.get(
                    f'{self.api_url}/getBlockchainTransaction',
                    params=params,
                    timeout=10.0
                )
                response.raise_for_status()
                data = response.json()
                return data.get('result', {}).get('in_msg', {})
        except Exception as e:
            logger.error(f'Transaction verification failed: {str(e)}')
            return None
    
    async def process_pending_payments(self, db):
        try:
            transactions = await self.get_transactions(limit=100)
            
            if not transactions.get('ok'):
                logger.error('Failed to fetch transactions from TON API')
                return
            
            for tx in transactions.get('result', []):
                try:
                    in_msg = tx.get('in_msg', {})
                    comment = self.parse_comment_from_transaction(tx)
                    amount = int(in_msg.get('value', 0)) / 1e9
                    
                    pending_payment = await db['boost_purchases'].find_one({
                        'payment_id': comment,
                        'status': 'pending'
                    })
                    
                    if pending_payment and abs(amount - pending_payment['amount_ton']) < 0.001:
                        await db['boost_purchases'].update_one(
                            {'_id': pending_payment['_id']},
                            {
                                '$set': {
                                    'status': 'confirmed',
                                    'transaction_hash': tx.get('transaction_id', {}).get('hash'),
                                    'confirmed_at': datetime.now(timezone.utc)
                                }
                            }
                        )
                        
                        await self._apply_boost_to_user(
                            db,
                            pending_payment['user_id'],
                            pending_payment['boost_id']
                        )
                        
                        logger.info(f'Confirmed payment for user {pending_payment["user_id"]}')
                
                except Exception as e:
                    logger.error(f'Error processing transaction: {str(e)}')
                    continue
        
        except Exception as e:
            logger.error(f'Payment processing error: {str(e)}')
    
    async def _apply_boost_to_user(self, db, user_id: int, boost_id: str):
        """Apply purchased boost effects to user"""
        pass

def generate_payment_id() -> str:
    return str(uuid.uuid4())[:12]