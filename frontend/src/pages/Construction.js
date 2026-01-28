import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { X, Box, Zap, AlertTriangle, Sparkles } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || '';
const API = BACKEND_URL.includes('__BACKEND_URL__') ? '/api' : `${BACKEND_URL}/api`;

const Construction = () => {
  const { user, initData, refreshUser } = useAuth();
  const navigate = useNavigate();
  const [gameState, setGameState] = useState('info');
  const [sessionId, setSessionId] = useState(null);
  const [blocksPlaced, setBlocksPlaced] = useState(0);
  const [blocksRequired, setBlocksRequired] = useState(50);
  const [availableRarities, setAvailableRarities] = useState({});
  const [result, setResult] = useState(null);
  const [showWheel, setShowWheel] = useState(false);
  const [showBotWarning, setShowBotWarning] = useState(false);
  const [botCountdown, setBotCountdown] = useState(5);
  const [config, setConfig] = useState(null);
  const [placedBlocks, setPlacedBlocks] = useState([]);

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

  const startConstruction = async () => {
    if (!user || user.energy < (config?.energy_cost_per_construction || 20)) {
      alert('Not enough energy to start construction!');
      return;
    }

    try {
      const response = await axios.post(`${API}/construction/start`, {
        init_data: initData
      });

      setSessionId(response.data.session_id);
      setBlocksRequired(response.data.blocks_required);
      setBlocksPlaced(response.data.blocks_placed || 0);
      setAvailableRarities(response.data.available_rarities || {});
      setGameState('building');
      
      if (response.data.blocks_placed > 0) {
        const blocks = [];
        for (let i = 0; i < response.data.blocks_placed; i++) {
          blocks.push({ id: i, x: (i % 10) * 10, y: Math.floor(i / 10) * 10 });
        }
        setPlacedBlocks(blocks);
      }
      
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

      const newBlocksPlaced = response.data.blocks_placed;
      setBlocksPlaced(newBlocksPlaced);
      
      const newBlock = {
        id: newBlocksPlaced - 1,
        x: ((newBlocksPlaced - 1) % 10) * 10,
        y: Math.floor((newBlocksPlaced - 1) / 10) * 10
      };
      setPlacedBlocks([...placedBlocks, newBlock]);
      
      await refreshUser();

      if (newBlocksPlaced >= blocksRequired) {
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
      setGameState('info');
    }
  };

  const handleClose = () => {
    navigate('/dashboard');
  };

  const getRarityColor = (rarity) => {
    switch (rarity) {
      case 'legendary': return { text: 'text-yellow-400', border: 'border-yellow-400', bg: 'bg-yellow-400' };
      case 'epic': return { text: 'text-purple-400', border: 'border-purple-400', bg: 'bg-purple-400' };
      case 'rare': return { text: 'text-blue-400', border: 'border-blue-400', bg: 'bg-blue-400' };
      default: return { text: 'text-gray-400', border: 'border-gray-400', bg: 'bg-gray-400' };
    }
  };

  const getRarityName = (rarity) => {
    return rarity.charAt(0).toUpperCase() + rarity.slice(1);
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
          <p className="text-muted-foreground text-sm">Build your item block by block!</p>
        </motion.div>

        {gameState === 'info' && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-black/60 backdrop-blur-xl border border-primary/30 rounded-xl p-6 space-y-4"
          >
            <div className="bg-black/40 p-4 rounded-lg border border-white/10 space-y-3">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Energy Cost:</span>
                <span className="text-primary font-bold flex items-center gap-1">
                  <Zap className="w-4 h-4" />
                  {config?.energy_cost_per_construction || 20}
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Blocks Required:</span>
                <span className="text-accent font-bold flex items-center gap-1">
                  <Box className="w-4 h-4" />
                  {config?.blocks_required_per_construction || 50}
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Your Energy:</span>
                <span className="text-foreground font-bold">{user?.energy || 0}</span>
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="font-heading text-sm font-bold text-accent uppercase text-center">
                How it works
              </h3>
              <ul className="text-xs text-muted-foreground space-y-1">
                <li>• Click to place blocks one by one</li>
                <li>• Watch your item form visually</li>
                <li>• Possible rarities are shown as colored circles</li>
                <li>• Final rarity is determined by chance</li>
              </ul>
            </div>

            <button
              data-testid="start-construction-button"
              onClick={startConstruction}
              disabled={!user || user.energy < (config?.energy_cost_per_construction || 20)}
              className="w-full bg-primary text-primary-foreground font-heading font-bold uppercase tracking-wider py-4 px-6 rounded-sm hover:bg-primary/90 transition-all active:scale-95 shadow-neon-primary disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              <Sparkles className="w-5 h-5" />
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
            <div className="flex items-center justify-between">
              <div className="flex gap-2">
                {Object.keys(availableRarities).map((rarity) => {
                  const colors = getRarityColor(rarity);
                  return (
                    <motion.div
                      key={rarity}
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      data-testid={`rarity-indicator-${rarity}`}
                      className={`w-8 h-8 rounded-full ${colors.bg} border-2 ${colors.border} shadow-lg`}
                      title={getRarityName(rarity)}
                    />
                  );
                })}
              </div>
              <div className="text-right">
                <div className="font-mono text-2xl font-bold text-accent">
                  {blocksPlaced} / {blocksRequired}
                </div>
                <div className="text-xs text-muted-foreground">Blocks</div>
              </div>
            </div>

            <div 
              data-testid="construction-plot"
              className="relative h-64 bg-black/50 rounded-lg border-2 border-white/10 overflow-hidden"
              style={{
                backgroundImage: 'repeating-linear-gradient(0deg, transparent, transparent 10%, rgba(255,255,255,0.03) 10%, rgba(255,255,255,0.03) 20%)',
                backgroundSize: '10% 10%'
              }}
            >
              {placedBlocks.map((block) => (
                <motion.div
                  key={block.id}
                  initial={{ scale: 0, y: -50 }}
                  animate={{ scale: 1, y: 0 }}
                  transition={{ type: 'spring', stiffness: 300, damping: 20 }}
                  className="absolute w-[10%] h-[10%] bg-accent/80 border border-accent shadow-neon-accent"
                  style={{
                    left: `${block.x}%`,
                    top: `${block.y}%`
                  }}
                />
              ))}
            </div>

            <div className="relative h-4 bg-black/50 rounded-full overflow-hidden border border-white/10">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${progress}%` }}
                transition={{ duration: 0.3 }}
                className="absolute inset-y-0 left-0 bg-gradient-to-r from-accent to-primary rounded-full"
              />
            </div>

            <button
              data-testid="place-block-button"
              onClick={placeBlock}
              disabled={!user || user.blocks < 1}
              className="w-full h-24 bg-accent text-accent-foreground font-heading font-bold uppercase tracking-wider text-2xl rounded-sm hover:bg-accent/90 transition-all active:scale-95 shadow-neon-accent flex items-center justify-center gap-3 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Box className="w-8 h-8" />
              Place Block
            </button>

            <div className="flex justify-between text-xs text-muted-foreground">
              <span>Your Blocks: {user?.blocks || 0}</span>
              <span>{progress.toFixed(0)}% Complete</span>
            </div>
          </motion.div>
        )}

        {gameState === 'processing' && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-black/60 backdrop-blur-xl border border-primary/30 rounded-xl p-8 text-center"
          >
            <Sparkles className="w-12 h-12 text-accent mx-auto mb-4 animate-pulse" />
            <div className="text-muted-foreground font-heading uppercase">
              Determining Rarity...
            </div>
          </motion.div>
        )}

        <AnimatePresence>
          {showWheel && result && (
            <motion.div
              initial={{ opacity: 0, rotate: 0, scale: 0 }}
              animate={{ opacity: 1, rotate: 720, scale: 1 }}
              exit={{ opacity: 0, scale: 0 }}
              transition={{ duration: 1.5, type: 'spring' }}
              data-testid="rarity-wheel"
              className={`bg-black/80 backdrop-blur-xl border-4 rounded-xl p-8 ${getRarityColor(result.rarity).border}`}
            >
              <div className="text-center space-y-4">
                <h2 className={`font-heading text-5xl font-bold uppercase ${getRarityColor(result.rarity).text}`}>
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
                <div className={`inline-block px-4 py-2 rounded-lg border-2 ${getRarityColor(result.item.rarity).border}`}>
                  <span className={`font-heading font-bold uppercase ${getRarityColor(result.item.rarity).text}`}>
                    {result.item.rarity}
                  </span>
                </div>
              </div>

              <div className="bg-accent/10 p-4 rounded-lg border border-accent/30 text-center">
                <p className="text-accent font-mono text-2xl font-bold">+{result.item.blocks_per_hour} Blocks/h</p>
              </div>

              <div className="bg-black/40 p-3 rounded-lg border border-white/10">
                <div className="text-xs text-center text-muted-foreground mb-2">Possible Rarities</div>
                <div className="flex justify-center gap-2">
                  {Object.keys(result.available_rarities || {}).map((rarity) => (
                    <div key={rarity} className={`w-6 h-6 rounded-full ${getRarityColor(rarity).bg}`} />
                  ))}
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
                    Autoclicker Detected
                  </h2>
                  <p className="text-sm text-muted-foreground mb-4">
                    Suspicious activity detected. Verify you are human.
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
