import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { X, Box, Zap, AlertTriangle } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || '';
const API = BACKEND_URL.includes('__BACKEND_URL__') ? '/api' : `${BACKEND_URL}/api`;

const Construction = () => {
  const { user, initData, refreshUser } = useAuth();
  const navigate = useNavigate();
  const [gameState, setGameState] = useState('select');
  const [selectedRarity, setSelectedRarity] = useState('common');
  const [sessionId, setSessionId] = useState(null);
  const [blocksPlaced, setBlocksPlaced] = useState(0);
  const [blocksRequired, setBlocksRequired] = useState(0);
  const [result, setResult] = useState(null);
  const [showWheel, setShowWheel] = useState(false);
  const [showBotWarning, setShowBotWarning] = useState(false);
  const [botCountdown, setBotCountdown] = useState(5);
  const [config, setConfig] = useState(null);

  useEffect(() => {
    loadConfig();
  }, []);

  useEffect(() => {
    let timer;
    if (showBotWarning && botCountdown > 0) {
      timer = setTimeout(() => {
        setBotCountdown(botCountdown - 1);
      }, 1000);
    } else if (showBotWarning && botCountdown === 0) {
      window.location.reload();
    }
    return () => clearTimeout(timer);
  }, [showBotWarning, botCountdown]);

  const loadConfig = async () => {
    try {
      const response = await axios.get(`${API}/game/config`);
      setConfig(response.data);
    } catch (error) {
      console.error('Failed to load config:', error);
    }
  };

  const costs = config?.construction_costs || {
    common: 20,
    rare: 50,
    epic: 120,
    legendary: 300
  };

  const startConstruction = async () => {
    if (!user || user.energy < (config?.energy_cost_per_construction || 20)) {
      alert('Not enough energy to start construction!');
      return;
    }

    if (!user || user.blocks < costs[selectedRarity]) {
      alert(`Not enough blocks! Need ${costs[selectedRarity]} blocks.`);
      return;
    }

    try {
      const response = await axios.post(`${API}/construction/start`, {
        target_rarity: selectedRarity,
        init_data: initData
      });

      setSessionId(response.data.session_id);
      setBlocksRequired(response.data.blocks_required);
      setBlocksPlaced(0);
      setGameState('building');
      await refreshUser();
    } catch (error) {
      console.error('Failed to start construction:', error);
      alert(error.response?.data?.detail || 'Failed to start construction');
    }
  };

  const placeBlock = async () => {
    if (!sessionId) return;

    try {
      const response = await axios.post(`${API}/construction/place-block`, {
        session_id: sessionId,
        timestamp: Date.now() / 1000,
        init_data: initData
      });

      if (response.data.bot_detected) {
        setShowBotWarning(true);
        setBotCountdown(5);
        return;
      }

      setBlocksPlaced(response.data.blocks_placed);
      await refreshUser();

      if (response.data.blocks_placed >= blocksRequired) {
        completeConstruction();
      }
    } catch (error) {
      console.error('Failed to place block:', error);
      if (error.response?.status === 400) {
        alert(error.response.data.detail);
      }
    }
  };

  const verifyHuman = async () => {
    try {
      await axios.post(`${API}/construction/verify-human`, {
        session_id: sessionId,
        init_data: initData
      });
      setShowBotWarning(false);
      setBotCountdown(5);
    } catch (error) {
      console.error('Verification failed:', error);
      alert(error.response?.data?.detail || 'Verification failed');
      window.location.reload();
    }
  };

  const completeConstruction = async () => {
    setGameState('processing');

    try {
      const response = await axios.post(`${API}/construction/complete`, {
        session_id: sessionId,
        init_data: initData
      });

      setResult(response.data);
      setShowWheel(true);

      setTimeout(() => {
        setShowWheel(false);
        setGameState('finished');
      }, 3000);

      await refreshUser();
    } catch (error) {
      console.error('Failed to complete construction:', error);
      alert(error.response?.data?.detail || 'Failed to complete construction');
      setGameState('select');
    }
  };

  const handleClose = () => {
    navigate('/dashboard');
  };

  const getRarityColor = (rarity) => {
    switch (rarity) {
      case 'legendary': return 'text-yellow-400 border-yellow-400';
      case 'epic': return 'text-purple-400 border-purple-400';
      case 'rare': return 'text-blue-400 border-blue-400';
      default: return 'text-gray-400 border-gray-400';
    }
  };

  const progress = blocksRequired > 0 ? (blocksPlaced / blocksRequired) * 100 : 0;

  return (
    <div className="fixed inset-0 z-50 bg-black/95 backdrop-blur-xl flex items-center justify-center p-4">
      <button
        data-testid="close-construction-button"
        onClick={handleClose}
        className="absolute top-4 right-4 text-muted-foreground hover:text-foreground transition-colors"
      >
        <X className="w-8 h-8" />
      </button>

      <div className="w-full max-w-md space-y-6">
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center"
        >
          <h1 className="font-heading text-3xl font-bold text-primary uppercase tracking-tighter mb-2">
            Construction
          </h1>
          <p className="text-muted-foreground text-sm">Click to place blocks!</p>
        </motion.div>

        {gameState === 'select' && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-black/60 backdrop-blur-xl border border-primary/30 rounded-xl p-6 space-y-4"
          >
            <h3 className="font-heading text-xl font-bold text-accent uppercase text-center mb-4">
              Select Target Rarity
            </h3>

            <div className="grid grid-cols-2 gap-3">
              {Object.entries(costs).map(([rarity, cost]) => (
                <button
                  key={rarity}
                  data-testid={`select-${rarity}-button`}
                  onClick={() => setSelectedRarity(rarity)}
                  className={`p-4 rounded-lg border-2 transition-all ${
                    selectedRarity === rarity
                      ? `${getRarityColor(rarity)} bg-white/10`
                      : 'border-white/20 hover:border-white/40'
                  }`}
                >
                  <div className="font-heading font-bold uppercase text-sm mb-2">{rarity}</div>
                  <div className="text-xs text-muted-foreground">{cost} blocks</div>
                </button>
              ))}
            </div>

            <div className="bg-black/40 p-4 rounded-lg border border-white/10 space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Energy Cost:</span>
                <span className="text-primary font-bold">{config?.energy_cost_per_construction || 20}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Blocks Required:</span>
                <span className="text-accent font-bold">{costs[selectedRarity]}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Your Blocks:</span>
                <span className="text-foreground font-bold">{user?.blocks || 0}</span>
              </div>
            </div>

            <button
              data-testid="start-construction-button"
              onClick={startConstruction}
              disabled={!user || user.blocks < costs[selectedRarity] || user.energy < (config?.energy_cost_per_construction || 20)}
              className="w-full bg-primary text-primary-foreground font-heading font-bold uppercase tracking-wider py-4 px-6 rounded-sm hover:bg-primary/90 transition-all active:scale-95 shadow-neon-primary disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Start Construction
            </button>
          </motion.div>
        )}

        {gameState === 'building' && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-black/60 backdrop-blur-xl border border-primary/30 rounded-xl p-6 space-y-4"
          >
            <div className="text-center space-y-2">
              <div className="font-heading text-4xl font-bold text-accent">
                {blocksPlaced} / {blocksRequired}
              </div>
              <div className="text-sm text-muted-foreground">Blocks Placed</div>
            </div>

            <div className="relative h-16 bg-black/50 rounded-lg overflow-hidden border border-white/10">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${progress}%` }}
                transition={{ duration: 0.3 }}
                className="absolute inset-y-0 left-0 bg-gradient-to-r from-accent to-primary rounded-lg flex items-center justify-center"
              >
                <span className="font-mono text-sm font-bold text-black">
                  {progress.toFixed(0)}%
                </span>
              </motion.div>
            </div>

            <button
              data-testid="place-block-button"
              onClick={placeBlock}
              className="w-full h-32 bg-accent text-accent-foreground font-heading font-bold uppercase tracking-wider text-2xl rounded-sm hover:bg-accent/90 transition-all active:scale-95 shadow-neon-accent flex items-center justify-center gap-3"
            >
              <Box className="w-8 h-8" />
              Place Block
            </button>

            <div className="flex justify-between text-xs text-muted-foreground">
              <span>Your Blocks: {user?.blocks || 0}</span>
              <span>Target: {selectedRarity}</span>
            </div>
          </motion.div>
        )}

        {gameState === 'processing' && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-black/60 backdrop-blur-xl border border-primary/30 rounded-xl p-8 text-center"
          >
            <div className="text-muted-foreground font-heading uppercase">
              Determining Rarity...
            </div>
          </motion.div>
        )}

        <AnimatePresence>
          {showWheel && result && (
            <motion.div
              initial={{ opacity: 0, rotate: 0, scale: 0 }}
              animate={{ opacity: 1, rotate: 360, scale: 1 }}
              exit={{ opacity: 0, scale: 0 }}
              transition={{ duration: 1, type: 'spring' }}
              data-testid="rarity-wheel"
              className={`bg-black/80 backdrop-blur-xl border-2 rounded-xl p-8 ${getRarityColor(result.rarity)}`}
            >
              <div className="text-center space-y-4">
                <h2 className={`font-heading text-4xl font-bold uppercase ${getRarityColor(result.rarity)}`}>
                  {result.rarity}
                </h2>
              </div>
            </motion.div>
          )}

          {gameState === 'finished' && result && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              data-testid="construction-result"
              className="bg-black/60 backdrop-blur-xl border border-primary/30 rounded-xl p-6 space-y-4"
            >
              <div className="text-center">
                <h3 className="font-heading text-2xl font-bold text-accent mb-2">Item Crafted!</h3>
                <h4 className="font-heading text-xl font-bold text-foreground">{result.item.name}</h4>
                <p className="text-sm text-muted-foreground mb-4">{result.item.description}</p>
                <div className={`inline-block px-4 py-2 rounded-lg border-2 ${getRarityColor(result.item.rarity)}`}>
                  <span className="font-heading font-bold uppercase">{result.item.rarity}</span>
                </div>
              </div>

              <div className="bg-accent/10 p-4 rounded-lg border border-accent/30 text-center">
                <p className="text-accent font-mono text-2xl font-bold">+{result.item.blocks_per_hour} Blocks/h</p>
              </div>

              <div className="bg-black/40 p-3 rounded-lg border border-white/10 text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Blocks Placed:</span>
                  <span className="text-foreground">{result.performance.blocks_placed}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Completion:</span>
                  <span className="text-foreground">{(result.performance.completion_ratio * 100).toFixed(1)}%</span>
                </div>
              </div>

              <button
                data-testid="continue-button"
                onClick={handleClose}
                className="w-full bg-secondary text-secondary-foreground font-heading font-bold uppercase tracking-wider py-3 px-6 rounded-sm hover:bg-secondary/90 transition-all active:scale-95"
              >
                Continue
              </button>
            </motion.div>
          )}

          {showBotWarning && (
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              className="fixed inset-0 bg-black/90 backdrop-blur-xl flex items-center justify-center z-[100]"
            >
              <div className="bg-destructive/20 border-2 border-destructive rounded-xl p-8 max-w-sm space-y-6">
                <div className="text-center">
                  <AlertTriangle className="w-16 h-16 text-destructive mx-auto mb-4" />
                  <h2 className="font-heading text-2xl font-bold text-destructive uppercase mb-2">
                    Suspicious Activity
                  </h2>
                  <p className="text-sm text-muted-foreground mb-4">
                    Autoclicker or bot behavior detected. Verify you are human.
                  </p>
                  <div className="font-mono text-6xl font-bold text-destructive">
                    {botCountdown}
                  </div>
                </div>

                <button
                  data-testid="verify-human-button"
                  onClick={verifyHuman}
                  className="w-full bg-accent text-accent-foreground font-heading font-bold uppercase tracking-wider py-4 px-6 rounded-sm hover:bg-accent/90 transition-all active:scale-95"
                >
                  I am Human
                </button>

                <p className="text-xs text-center text-muted-foreground">
                  Page will reload if not verified in time
                </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};

export default Construction;
