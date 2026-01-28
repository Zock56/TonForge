import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { Zap, Play, ArrowRight } from 'lucide-react';
import { motion } from 'framer-motion';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const Dashboard = () => {
  const { user, refreshUser, initData } = useAuth();
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activating, setActivating] = useState(null);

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

  const handleActivateItem = async (itemInstanceId) => {
    setActivating(itemInstanceId);
    try {
      const requestBody = {
        item_instance_id: itemInstanceId,
        init_data: initData
      };
      
      const response = await axios.post(
        `${API}/items/activate?init_data=${encodeURIComponent(initData)}`,
        { item_instance_id: itemInstanceId },
        {
          headers: {
            'Content-Type': 'application/json'
          }
        }
      );

      await refreshUser();
      await loadItems();
      
      alert(`+${response.data.energy_gained} Energy!${response.data.energy_wasted > 0 ? ` (${response.data.energy_wasted} wasted - cap reached)` : ''}`);
    } catch (error) {
      console.error('Activation failed:', error);
      alert(error.response?.data?.detail || 'Failed to activate item');
    } finally {
      setActivating(null);
    }
  };

  const energyPercentage = user ? (user.energy / user.energy_cap) * 100 : 0;
  const activeItems = items.filter(item => item.can_activate);

  return (
    <div className="flex-1 p-4 space-y-6">
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        className="text-center mb-6"
      >
        <h1 className="font-heading text-3xl font-bold text-primary uppercase tracking-tighter">
          Dashboard
        </h1>
        <p className="text-muted-foreground text-sm">Welcome, {user?.first_name}</p>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        data-testid="energy-display"
        className="bg-black/60 backdrop-blur-xl border border-primary/30 rounded-xl p-6 shadow-neon-primary"
      >
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Zap className="w-6 h-6 text-accent" />
            <span className="font-heading text-lg font-bold uppercase">Energy</span>
          </div>
          <span className="font-mono text-2xl font-bold text-primary">
            {user?.energy || 0}
          </span>
        </div>

        <div className="relative h-4 bg-black/50 rounded-full overflow-hidden border border-white/10">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${energyPercentage}%` }}
            transition={{ duration: 0.5 }}
            className="absolute inset-y-0 left-0 bg-gradient-to-r from-primary to-accent rounded-full"
            style={{
              boxShadow: '0 0 10px rgba(0, 240, 255, 0.5)'
            }}
          />
        </div>

        <div className="flex justify-between mt-2 text-xs text-muted-foreground">
          <span>Cap: {user?.energy_cap || 120}</span>
          <span>{energyPercentage.toFixed(1)}%</span>
        </div>
      </motion.div>

      {activeItems.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-3"
        >
          <h2 className="font-heading text-xl font-bold text-secondary uppercase tracking-tight">
            Ready to Activate
          </h2>

          <div className="grid grid-cols-1 gap-3">
            {activeItems.map((item) => {
              const Icon = require('lucide-react')[item.icon] || Zap;
              
              return (
                <motion.div
                  key={item.instance_id}
                  data-testid={`item-${item.item_id}`}
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  className="bg-black/40 backdrop-blur-xl border border-white/10 rounded-lg p-4 hover:border-primary/50 transition-all"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className={`w-12 h-12 rounded-lg flex items-center justify-center ${
                        item.rarity === 'legendary' ? 'bg-yellow-500/20 border border-yellow-500/50' :
                        item.rarity === 'epic' ? 'bg-purple-500/20 border border-purple-500/50' :
                        item.rarity === 'rare' ? 'bg-blue-500/20 border border-blue-500/50' :
                        'bg-gray-500/20 border border-gray-500/50'
                      }`}>
                        <Icon className={`w-6 h-6 ${
                          item.rarity === 'legendary' ? 'text-yellow-400' :
                          item.rarity === 'epic' ? 'text-purple-400' :
                          item.rarity === 'rare' ? 'text-blue-400' :
                          'text-gray-400'
                        }`} />
                      </div>
                      
                      <div>
                        <h3 className="font-heading font-bold text-foreground">{item.name}</h3>
                        <p className="text-xs text-accent font-mono">+{item.energy_generation} Energy</p>
                      </div>
                    </div>

                    <button
                      data-testid={`activate-${item.item_id}-button`}
                      onClick={() => handleActivateItem(item.instance_id)}
                      disabled={activating === item.instance_id}
                      className="bg-primary text-primary-foreground font-heading font-bold uppercase tracking-wider py-2 px-4 rounded-sm hover:bg-primary/90 transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed text-sm"
                    >
                      {activating === item.instance_id ? 'Activating...' : 'Activate'}
                    </button>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </motion.div>
      )}

      <motion.button
        data-testid="construct-button"
        onClick={() => navigate('/construct')}
        whileHover={{ scale: 1.02 }}
        whileTap={{ scale: 0.98 }}
        className="w-full bg-secondary text-secondary-foreground font-heading font-bold uppercase tracking-wider py-4 px-6 rounded-sm hover:bg-secondary/90 transition-all shadow-neon-secondary flex items-center justify-center gap-2"
      >
        <Play className="w-5 h-5" />
        Start Construction
        <ArrowRight className="w-5 h-5" />
      </motion.button>

      <div className="grid grid-cols-2 gap-3 text-center">
        <div className="bg-black/40 backdrop-blur-xl border border-white/10 rounded-lg p-4">
          <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">Items</p>
          <p className="font-mono text-2xl font-bold text-foreground">{items.length}</p>
        </div>
        <div className="bg-black/40 backdrop-blur-xl border border-white/10 rounded-lg p-4">
          <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">Slots</p>
          <p className="font-mono text-2xl font-bold text-foreground">{items.length}/{user?.inventory_slots || 2}</p>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
