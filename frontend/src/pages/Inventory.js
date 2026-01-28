import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { Lock, Package } from 'lucide-react';
import { motion } from 'framer-motion';
import axios from 'axios';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || '';
const API = BACKEND_URL.includes('__BACKEND_URL__') ? '/api' : `${BACKEND_URL}/api`;

const Inventory = () => {
  const { user, refreshUser, initData } = useAuth();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadItems();
  }, []);

  const loadItems = async () => {
    try {
      const response = await axios.post(`${API}/items/list`, {
        init_data: initData
      });
      setItems(response.data.items || []);
    } catch (error) {
      console.error('Failed to load items:', error);
    } finally {
      setLoading(false);
    }
  };

  const totalSlots = user?.inventory_slots || 2;
  const usedSlots = items.length;
  const emptySlots = Math.max(0, totalSlots - usedSlots);

  const formatTime = (date) => {
    if (!date) return 'Now';
    const diff = new Date(date) - new Date();
    if (diff <= 0) return 'Ready';
    
    const hours = Math.floor(diff / (1000 * 60 * 60));
    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    return `${hours}h ${minutes}m`;
  };

  return (
    <div className="flex-1 p-4 space-y-6">
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        className="text-center mb-6"
      >
        <h1 className="font-heading text-3xl font-bold text-primary uppercase tracking-tighter">
          Inventory
        </h1>
        <p className="text-muted-foreground text-sm">
          {usedSlots} / {totalSlots} Slots Used
        </p>
      </motion.div>

      <div className="grid grid-cols-2 gap-3" data-testid="inventory-grid">
        {items.map((item, index) => {
          const Icon = require('lucide-react')[item.icon] || Package;
          
          return (
            <motion.div
              key={item.instance_id}
              data-testid={`inventory-item-${index}`}
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: index * 0.05 }}
              className={`bg-black/60 backdrop-blur-xl border rounded-lg p-4 relative ${
                item.rarity === 'legendary' ? 'border-yellow-500/50 shadow-[0_0_15px_rgba(234,179,8,0.3)]' :
                item.rarity === 'epic' ? 'border-purple-500/50 shadow-[0_0_15px_rgba(168,85,247,0.3)]' :
                item.rarity === 'rare' ? 'border-blue-500/50 shadow-[0_0_15px_rgba(59,130,246,0.3)]' :
                'border-white/10'
              }`}
            >
              <div className="flex flex-col items-center text-center space-y-2">
                <div className={`w-16 h-16 rounded-lg flex items-center justify-center ${
                  item.rarity === 'legendary' ? 'bg-yellow-500/20' :
                  item.rarity === 'epic' ? 'bg-purple-500/20' :
                  item.rarity === 'rare' ? 'bg-blue-500/20' :
                  'bg-gray-500/20'
                }`}>
                  <Icon className={`w-8 h-8 ${
                    item.rarity === 'legendary' ? 'text-yellow-400' :
                    item.rarity === 'epic' ? 'text-purple-400' :
                    item.rarity === 'rare' ? 'text-blue-400' :
                    'text-gray-400'
                  }`} />
                </div>
                
                <div>
                  <h3 className="font-heading font-bold text-sm text-foreground">{item.name}</h3>
                  <p className="text-xs text-accent font-mono">+{item.energy_generation}</p>
                </div>

                <div className={`text-xs font-mono ${
                  item.can_activate ? 'text-accent' : 'text-muted-foreground'
                }`}>
                  {item.can_activate ? 'Ready' : formatTime(item.next_activation)}
                </div>

                <div className="text-xs text-muted-foreground">
                  Used {item.activation_count}x
                </div>
              </div>
            </motion.div>
          );
        })}

        {Array.from({ length: emptySlots }).map((_, index) => (
          <motion.div
            key={`empty-${index}`}
            data-testid={`empty-slot-${index}`}
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: (items.length + index) * 0.05 }}
            className="bg-black/40 backdrop-blur-xl border border-dashed border-white/20 rounded-lg p-4 flex items-center justify-center"
          >
            <Package className="w-8 h-8 text-muted-foreground" />
          </motion.div>
        ))}

        <motion.div
          data-testid="buy-slot-card"
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: (items.length + emptySlots) * 0.05 }}
          className="bg-gradient-to-br from-secondary/20 to-primary/20 backdrop-blur-xl border border-secondary/50 rounded-lg p-4 flex flex-col items-center justify-center text-center space-y-2 cursor-pointer hover:scale-105 transition-transform"
          onClick={() => alert('Purchase slots in the Shop!')}
        >
          <Lock className="w-8 h-8 text-secondary" />
          <p className="font-heading font-bold text-xs text-secondary uppercase">Buy More Slots</p>
          <p className="text-xs text-muted-foreground">From 0.5 TON</p>
        </motion.div>
      </div>
    </div>
  );
};

export default Inventory;