import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { Flame, Check } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import axios from 'axios';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || '';
const API = BACKEND_URL.includes('__BACKEND_URL__') ? '/api' : `${BACKEND_URL}/api`;

const Fusion = () => {
  const { user, refreshUser, initData } = useAuth();
  const [items, setItems] = useState([]);
  const [selectedItems, setSelectedItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [fusing, setFusing] = useState(false);
  const [result, setResult] = useState(null);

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

  const toggleItemSelection = (itemId) => {
    if (selectedItems.includes(itemId)) {
      setSelectedItems(selectedItems.filter(id => id !== itemId));
    } else if (selectedItems.length < 5) {
      setSelectedItems([...selectedItems, itemId]);
    }
  };

  const canFuse = () => {
    if (selectedItems.length !== 5) return false;

    const selected = items.filter(item => selectedItems.includes(item.instance_id));
    const rarities = [...new Set(selected.map(item => item.rarity))];

    return rarities.length === 1 && rarities[0] !== 'legendary';
  };

  const getNextRarity = (currentRarity) => {
    const rarityOrder = ['common', 'rare', 'epic', 'legendary'];
    const currentIndex = rarityOrder.indexOf(currentRarity);
    return rarityOrder[currentIndex + 1] || 'legendary';
  };

  const handleFusion = async () => {
    if (!canFuse()) return;

    setFusing(true);
    try {
      const response = await axios.post(`${API}/items/fuse`, {
        item_ids: selectedItems,
        init_data: initData
      });

      setResult(response.data);
      setSelectedItems([]);
      await refreshUser();
      await loadItems();

      setTimeout(() => {
        setResult(null);
      }, 5000);
    } catch (error) {
      console.error('Fusion failed:', error);
      alert(error.response?.data?.detail || 'Fusion failed');
    } finally {
      setFusing(false);
    }
  };

  const getRarityColor = (rarity) => {
    switch (rarity) {
      case 'legendary': return 'text-yellow-400 border-yellow-400 bg-yellow-500/20';
      case 'epic': return 'text-purple-400 border-purple-400 bg-purple-500/20';
      case 'rare': return 'text-blue-400 border-blue-400 bg-blue-500/20';
      default: return 'text-gray-400 border-gray-400 bg-gray-500/20';
    }
  };

  const selectedRarity = selectedItems.length > 0
    ? items.find(item => item.instance_id === selectedItems[0])?.rarity
    : null;

  const nextRarity = selectedRarity ? getNextRarity(selectedRarity) : null;

  return (
    <div className="flex-1 p-4 space-y-6">
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        className="text-center mb-6"
      >
        <h1 className="font-heading text-3xl font-bold text-primary uppercase tracking-tighter">
          Item Fusion
        </h1>
        <p className="text-muted-foreground text-sm">
          Combine 5 items of same rarity
        </p>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-black/60 backdrop-blur-xl border border-accent/30 rounded-xl p-6"
      >
        <div className="flex items-center justify-center gap-4 mb-4">
          <div className="text-center">
            <div className="text-sm text-muted-foreground mb-2">Selected</div>
            <div className="font-mono text-3xl font-bold text-accent">
              {selectedItems.length} / 5
            </div>
          </div>

          {selectedItems.length === 5 && canFuse() && (
            <>
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                className="flex items-center"
              >
                <Flame className="w-8 h-8 text-accent animate-pulse" />
              </motion.div>

              <div className="text-center">
                <div className="text-sm text-muted-foreground mb-2">Result</div>
                <div className={`px-4 py-2 rounded-lg border-2 ${getRarityColor(nextRarity)}`}>
                  <span className="font-heading font-bold uppercase text-sm">{nextRarity}</span>
                </div>
              </div>
            </>
          )}
        </div>

        {selectedItems.length === 5 && canFuse() && (
          <button
            data-testid="fuse-button"
            onClick={handleFusion}
            disabled={fusing}
            className="w-full bg-accent text-accent-foreground font-heading font-bold uppercase tracking-wider py-4 px-6 rounded-sm hover:bg-accent/90 transition-all active:scale-95 shadow-neon-accent disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            <Flame className="w-5 h-5" />
            {fusing ? 'Fusing...' : 'Fuse Items'}
          </button>
        )}

        {selectedItems.length > 0 && selectedItems.length < 5 && (
          <div className="text-center text-sm text-muted-foreground">
            Select {5 - selectedItems.length} more item{5 - selectedItems.length !== 1 ? 's' : ''}
          </div>
        )}
      </motion.div>

      <div className="bg-black/40 backdrop-blur-xl border border-white/10 rounded-xl p-4 space-y-2 text-xs">
        <h3 className="font-heading font-bold uppercase text-accent">Fusion Rules</h3>
        <ul className="space-y-1 text-muted-foreground">
          <li>• Select exactly 5 items of the same rarity</li>
          <li>• 5 Common → 1 Rare</li>
          <li>• 5 Rare → 1 Epic</li>
          <li>• 5 Epic → 1 Legendary</li>
          <li>• Original items are consumed permanently</li>
          <li>• Legendary items cannot be fused further</li>
        </ul>
      </div>

      <div className="grid grid-cols-2 gap-3" data-testid="fusion-grid">
        {items.map((item) => {
          const Icon = require('lucide-react')[item.icon] || Flame;
          const isSelected = selectedItems.includes(item.instance_id);
          const isDisabled = selectedItems.length === 5 && !isSelected;
          const isDifferentRarity = selectedItems.length > 0 && 
            selectedRarity !== item.rarity;

          return (
            <motion.div
              key={item.instance_id}
              data-testid={`fusion-item-${item.instance_id}`}
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              whileTap={{ scale: 0.95 }}
              onClick={() => !isDisabled && !isDifferentRarity && toggleItemSelection(item.instance_id)}
              className={`relative bg-black/60 backdrop-blur-xl border-2 rounded-lg p-4 cursor-pointer transition-all ${
                isSelected
                  ? `${getRarityColor(item.rarity)} border-opacity-100`
                  : isDifferentRarity || isDisabled
                  ? 'border-white/10 opacity-30 cursor-not-allowed'
                  : 'border-white/20 hover:border-white/40'
              }`}
            >
              {isSelected && (
                <div className="absolute top-2 right-2 w-6 h-6 bg-accent rounded-full flex items-center justify-center">
                  <Check className="w-4 h-4 text-black" />
                </div>
              )}

              <div className="flex flex-col items-center text-center space-y-2">
                <div className={`w-12 h-12 rounded-lg flex items-center justify-center ${getRarityColor(item.rarity)}`}>
                  <Icon className="w-6 h-6" />
                </div>

                <div>
                  <h3 className="font-heading font-bold text-xs text-foreground">{item.name}</h3>
                  <p className="text-xs text-muted-foreground">{item.blocks_per_hour} B/h</p>
                </div>

                <div className={`px-2 py-1 rounded text-xs font-bold uppercase ${getRarityColor(item.rarity)}`}>
                  {item.rarity}
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>

      {items.length === 0 && !loading && (
        <div className="text-center py-8 text-muted-foreground">
          No items available for fusion
        </div>
      )}

      <AnimatePresence>
        {result && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9 }}
            className="fixed inset-0 bg-black/90 backdrop-blur-xl flex items-center justify-center z-50"
          >
            <div className="bg-black/80 border-2 border-accent rounded-xl p-8 max-w-sm space-y-6 text-center">
              <div className="text-6xl mb-4">✨</div>
              <h2 className="font-heading text-3xl font-bold text-accent uppercase">
                Fusion Successful!
              </h2>
              <div>
                <h3 className="font-heading text-xl font-bold text-foreground mb-2">
                  {result.result_item.name}
                </h3>
                <p className="text-sm text-muted-foreground mb-4">
                  {result.result_item.description}
                </p>
                <div className={`inline-block px-6 py-3 rounded-lg border-2 ${getRarityColor(result.result_item.rarity)}`}>
                  <span className="font-heading font-bold uppercase text-lg">
                    {result.result_item.rarity}
                  </span>
                </div>
              </div>
              <div className="bg-accent/10 p-4 rounded-lg border border-accent/30">
                <p className="text-accent font-mono text-xl font-bold">
                  +{result.result_item.blocks_per_hour} Blocks/h
                </p>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default Fusion;
