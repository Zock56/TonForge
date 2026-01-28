import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useTonConnectUI, useTonWallet } from '@tonconnect/ui-react';
import { Zap, Clock, Plus, RefreshCw, Wallet } from 'lucide-react';
import { motion } from 'framer-motion';
import axios from 'axios';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || '';
const API = BACKEND_URL.includes('__BACKEND_URL__') ? '/api' : `${BACKEND_URL}/api`;

const Shop = () => {
  const { user, initData } = useAuth();
  const [tonConnectUI] = useTonConnectUI();
  const wallet = useTonWallet();
  const [processing, setProcessing] = useState(null);
  const [config, setConfig] = useState(null);

  useEffect(() => {
    loadConfig();
  }, []);

  const loadConfig = async () => {
    try {
      const response = await axios.get(`${API}/game/config`);
      setConfig(response.data);
    } catch (error) {
      console.error('Failed to load config:', error);
    }
  };

  const boosts = [
    {
      id: 'double_next_activation',
      name: '2x Next Activation',
      description: 'Double energy from your next item activation',
      price: config?.boost_prices?.double_next_activation || 0.1,
      icon: Zap,
      color: 'primary'
    },
    {
      id: 'extra_activation_today',
      name: '+1 Activation Today',
      description: 'Get an extra activation on one item right now',
      price: config?.boost_prices?.extra_activation_today || 0.15,
      icon: Plus,
      color: 'accent'
    },
    {
      id: 'double_8h',
      name: '2x for 8 Hours',
      description: 'Double energy generation for 8 hours',
      price: config?.boost_prices?.double_8h || 0.2,
      icon: Clock,
      color: 'secondary'
    },
    {
      id: 'auto_activation_2d',
      name: 'Auto-Activate 2 Days',
      description: 'All items auto-activate for 2 days',
      price: config?.boost_prices?.auto_activation_2d || 0.3,
      icon: RefreshCw,
      color: 'accent'
    }
  ];

  const handlePurchase = async (boost) => {
    if (!wallet) {
      await tonConnectUI.openModal();
      return;
    }

    setProcessing(boost.id);

    try {
      const paymentResponse = await axios.post(
        `${API}/payments/initiate-payment`,
        { 
          boost_id: boost.id,
          init_data: initData
        },
        {
          headers: { 'Content-Type': 'application/json' }
        }
      );

      const paymentData = paymentResponse.data;
      const transactionId = paymentData.transaction_id;

      const transaction = {
        validUntil: Math.floor(Date.now() / 1000) + 600,
        messages: [
          {
            address: paymentData.wallet_address,
            amount: String(paymentData.amount_nanoton),
            payload: Buffer.from(paymentData.payment_id).toString('base64')
          }
        ]
      };

      await tonConnectUI.sendTransaction(transaction);

      await pollTransactionStatus(transactionId);
    } catch (error) {
      console.error('Purchase failed:', error);
      alert(error.response?.data?.detail || 'Purchase failed');
    } finally {
      setProcessing(null);
    }
  };

  const pollTransactionStatus = async (transactionId) => {
    const maxAttempts = 60;
    let attempts = 0;

    while (attempts < maxAttempts) {
      try {
        const statusResponse = await axios.get(
          `${API}/payments/transaction-status/${transactionId}`
        );

        const statusData = statusResponse.data;

        if (statusData.status === 'confirmed') {
          alert('Purchase successful!');
          break;
        }

        if (statusData.status === 'failed') {
          alert('Payment failed');
          break;
        }

        await new Promise(resolve => setTimeout(resolve, 2000));
        attempts++;
      } catch (error) {
        console.error('Status check failed:', error);
        await new Promise(resolve => setTimeout(resolve, 2000));
        attempts++;
      }
    }

    if (attempts >= maxAttempts) {
      alert('Payment verification timeout. Please check your transaction manually.');
    }
  };

  const getColorClasses = (color) => {
    switch (color) {
      case 'primary':
        return 'border-primary/50 hover:border-primary hover:shadow-neon-primary';
      case 'secondary':
        return 'border-secondary/50 hover:border-secondary hover:shadow-neon-secondary';
      case 'accent':
        return 'border-accent/50 hover:border-accent hover:shadow-neon-accent';
      default:
        return 'border-white/10 hover:border-white/30';
    }
  };

  return (
    <div className="flex-1 p-4 space-y-6">
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        className="text-center mb-6"
      >
        <h1 className="font-heading text-3xl font-bold text-primary uppercase tracking-tighter">
          Shop
        </h1>
        <p className="text-muted-foreground text-sm">Purchase boosts with TON</p>
      </motion.div>

      {!wallet && (
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="bg-secondary/10 backdrop-blur-xl border border-secondary/50 rounded-xl p-6"
        >
          <div className="text-center space-y-4">
            <Wallet className="w-12 h-12 text-secondary mx-auto" />
            <div>
              <h3 className="font-heading text-xl font-bold text-secondary mb-2">Connect Wallet</h3>
              <p className="text-sm text-muted-foreground">
                Connect your TON wallet to purchase boosts
              </p>
            </div>
            <button
              data-testid="connect-wallet-button"
              onClick={() => tonConnectUI.openModal()}
              className="bg-secondary text-secondary-foreground font-heading font-bold uppercase tracking-wider py-3 px-6 rounded-sm hover:bg-secondary/90 transition-all active:scale-95"
            >
              Connect Wallet
            </button>
          </div>
        </motion.div>
      )}

      <div className="space-y-3">
        {boosts.map((boost, index) => {
          const Icon = boost.icon;
          
          return (
            <motion.div
              key={boost.id}
              data-testid={`boost-${boost.id}`}
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: index * 0.1 }}
              className={`bg-black/60 backdrop-blur-xl border rounded-xl p-6 transition-all ${getColorClasses(boost.color)}`}
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-4 flex-1">
                  <div className={`w-12 h-12 rounded-lg flex items-center justify-center bg-${boost.color}/20 border border-${boost.color}/50`}>
                    <Icon className={`w-6 h-6 text-${boost.color}`} />
                  </div>
                  
                  <div className="flex-1">
                    <h3 className="font-heading text-lg font-bold text-foreground mb-1">
                      {boost.name}
                    </h3>
                    <p className="text-sm text-muted-foreground mb-3">
                      {boost.description}
                    </p>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-2xl font-bold text-primary">
                        {boost.price} TON
                      </span>
                      {config?.ton_network === 'testnet' && (
                        <span className="text-xs bg-yellow-500/20 text-yellow-500 px-2 py-1 rounded">
                          TESTNET
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <button
                  data-testid={`buy-${boost.id}-button`}
                  onClick={() => handlePurchase(boost)}
                  disabled={!wallet || processing === boost.id}
                  className="bg-primary text-primary-foreground font-heading font-bold uppercase tracking-wider py-2 px-4 rounded-sm hover:bg-primary/90 transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
                >
                  {processing === boost.id ? 'Processing...' : 'Buy'}
                </button>
              </div>
            </motion.div>
          );
        })}
      </div>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-black/40 backdrop-blur-xl border border-white/10 rounded-xl p-6"
      >
        <h3 className="font-heading text-lg font-bold text-accent mb-3 uppercase">
          Inventory Slots
        </h3>
        <p className="text-sm text-muted-foreground mb-4">
          Purchase additional inventory slots to hold more items. Price increases with each slot purchased.
        </p>
        <div className="flex items-center justify-between">
          <span className="text-muted-foreground">Current slots: {user?.inventory_slots || 2}</span>
          <span className="font-mono text-xl font-bold text-primary">From 0.5 TON</span>
        </div>
      </motion.div>
    </div>
  );
};

export default Shop;
