import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { Zap, Box, Play, RefreshCw } from 'lucide-react';
import { motion } from 'framer-motion';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || '';
const API = BACKEND_URL.includes('__BACKEND_URL__') ? '/api' : `${BACKEND_URL}/api`;

const Dashboard = () => {
  const { user, refreshUser, initData, collectBlocks } = useAuth();
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [collecting, setCollecting] = useState(false);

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

  const handleCollectBlocks = async () => {
    setCollecting(true);
    try {
      await collectBlocks();
    } catch (error) {
      console.error('Failed to collect blocks:', error);
    } finally {
      setCollecting(false);
    }
  };

  const handleDevUpdate = async () => {
    try {
      const response = await axios.post(`${API}/dev/update-resources`, {
        init_data: initData
      });
      alert(`Resources updated! Blocks: ${response.data.blocks}, Energy: ${response.data.energy}`);
      await refreshUser();
    } catch (error) {
      console.error('Failed to update resources:', error);
    }
  };

  const totalBlocksPerHour = items.reduce((sum, item) => sum + item.blocks_per_hour, 0);
  const energyPercentage = user ? (user.energy / user.energy_cap) * 100 : 0;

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

      <div className="grid grid-cols-2 gap-3">
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          data-testid="blocks-display"
          className="bg-black/60 backdrop-blur-xl border border-accent/30 rounded-xl p-4 shadow-neon-accent"
        >
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <Box className="w-5 h-5 text-accent" />
              <span className="font-heading text-sm font-bold uppercase">Blocks</span>
            </div>
            <button
              data-testid="collect-blocks-button"
              onClick={handleCollectBlocks}
              disabled={collecting}
              className="text-accent hover:text-accent/80 transition-colors active:scale-95"
            >
              <RefreshCw className={`w-4 h-4 ${collecting ? 'animate-spin' : ''}`} />
            </button>
          </div>
          <div className="font-mono text-3xl font-bold text-accent">
            {user?.blocks || 0}
          </div>
          <div className="text-xs text-muted-foreground mt-1">
            +{totalBlocksPerHour}/hour
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          data-testid="energy-display"
          className="bg-black/60 backdrop-blur-xl border border-primary/30 rounded-xl p-4 shadow-neon-primary"
        >
          <div className="flex items-center gap-2 mb-2">
            <Zap className="w-5 h-5 text-primary" />
            <span className="font-heading text-sm font-bold uppercase">Energy</span>
          </div>
          <div className="font-mono text-3xl font-bold text-primary">
            {user?.energy || 0}
          </div>
          <div className="relative h-2 bg-black/50 rounded-full overflow-hidden border border-white/10 mt-2">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${energyPercentage}%` }}
              transition={{ duration: 0.5 }}
              className="absolute inset-y-0 left-0 bg-gradient-to-r from-primary to-accent rounded-full"
            />
          </div>
        </motion.div>
      </div>

      {items.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-3"
        >
          <h2 className="font-heading text-xl font-bold text-secondary uppercase tracking-tight">
            Your Items
          </h2>

          <div className="grid grid-cols-1 gap-3">
            {items.map((item) => {
              const Icon = require('lucide-react')[item.icon] || Box;
              
              return (
                <motion.div
                  key={item.instance_id}
                  data-testid={`item-${item.item_id}`}
                  whileHover={{ scale: 1.02 }}
                  className="bg-black/40 backdrop-blur-xl border border-white/10 rounded-lg p-4 hover:border-accent/50 transition-all"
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
                        <p className="text-xs text-accent font-mono">+{item.blocks_per_hour} Blocks/h</p>
                      </div>
                    </div>

                    <div className={`px-3 py-1 rounded-full text-xs font-bold uppercase ${
                      item.rarity === 'legendary' ? 'bg-yellow-500/20 text-yellow-400' :
                      item.rarity === 'epic' ? 'bg-purple-500/20 text-purple-400' :
                      item.rarity === 'rare' ? 'bg-blue-500/20 text-blue-400' :
                      'bg-gray-500/20 text-gray-400'
                    }`}>
                      {item.rarity}
                    </div>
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
      </motion.button>

      <button
        onClick={handleDevUpdate}
        className="w-full bg-yellow-500 text-black font-heading font-bold uppercase tracking-wider py-2 px-4 rounded-sm hover:bg-yellow-400 transition-all text-sm"
      >
        🔧 Dev: Add 10k Resources
      </button>

      <div className="grid grid-cols-3 gap-3 text-center">
        <div className="bg-black/40 backdrop-blur-xl border border-white/10 rounded-lg p-3">
          <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">Items</p>
          <p className="font-mono text-xl font-bold text-foreground">{items.length}</p>
        </div>
        <div className="bg-black/40 backdrop-blur-xl border border-white/10 rounded-lg p-3">
          <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">Slots</p>
          <p className="font-mono text-xl font-bold text-foreground">{items.length}/{user?.inventory_slots || 2}</p>
        </div>
        <div className="bg-black/40 backdrop-blur-xl border border-white/10 rounded-lg p-3">
          <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">B/h</p>
          <p className="font-mono text-xl font-bold text-accent">{totalBlocksPerHour}</p>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
