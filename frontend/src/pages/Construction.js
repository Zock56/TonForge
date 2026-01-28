import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { X, Zap, AlertTriangle, Sparkles } from 'lucide-react';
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
  const [isHolding, setIsHolding] = useState(false);
  const holdIntervalRef = useRef(null);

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
          blocks.push(createBlockPosition(i));
        }
        setPlacedBlocks(blocks);
      }
      
      await refreshUser();
    } catch (error) {
      console.error('Failed to start construction:', error);
      alert(error.response?.data?.detail || 'Failed to start construction');
    }
  };

  const createBlockPosition = (index) => {
    const layer = Math.floor(index / 9);
    const posInLayer = index % 9;
    const row = Math.floor(posInLayer / 3);
    const col = posInLayer % 3;
    
    return {
      id: index,
      x: (col - 1) * 35,
      y: (row - 1) * 35,
      z: layer * 35
    };
  };

  const placeBlock = async () => {
    if (!sessionId || !user || user.blocks < 1) return;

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
      
      const newBlock = createBlockPosition(newBlocksPlaced - 1);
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

  const handleHoldStart = () => {
    setIsHolding(true);
    placeBlock();
    holdIntervalRef.current = setInterval(() => {
      placeBlock();
    }, 100);
  };

  const handleHoldEnd = () => {
    setIsHolding(false);
    if (holdIntervalRef.current) {
      clearInterval(holdIntervalRef.current);
      holdIntervalRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      if (holdIntervalRef.current) {
        clearInterval(holdIntervalRef.current);
      }
    };
  }, []);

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

  const progress = blocksRequired > 0 ? (blocksPlaced / blocksRequired) * 100 : 0;

  return (
    <div className="fixed inset-0 z-50 bg-black flex flex-col">
      <div className="flex items-center justify-between p-4 border-b border-white/10">
        <button
          onClick={handleClose}
          className="text-muted-foreground hover:text-foreground transition-colors flex items-center gap-2"
        >
          <X className="w-6 h-6" />
          <span className="font-heading uppercase text-sm">Back</span>
        </button>
        
        {gameState === 'building' && (
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 bg-black/60 px-4 py-2 rounded-full border border-accent/30">
              <span className="text-xs text-muted-foreground">Blocks</span>
              <span className="font-mono text-lg font-bold text-accent">{user?.blocks || 0}</span>
            </div>
            <div className="flex items-center gap-2 bg-black/60 px-4 py-2 rounded-full border border-primary/30">
              <Zap className="w-4 h-4 text-primary" />
              <span className="font-mono text-lg font-bold text-primary">{user?.energy || 0}</span>
            </div>
          </div>
        )}
      </div>

      <div className="flex-1 flex flex-col items-center justify-center p-4">
        {gameState === 'info' && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            className="w-full max-w-md space-y-6"
          >
            <div className="text-center">
              <Sparkles className="w-16 h-16 text-primary mx-auto mb-4" />
              <h1 className="font-heading text-4xl font-bold text-primary uppercase tracking-tighter mb-2">
                Random Model
              </h1>
              <p className="text-lg text-accent font-heading uppercase">Free</p>
            </div>

            <div className="bg-black/60 backdrop-blur-xl border border-white/10 rounded-xl p-6 space-y-4">
              <div className="space-y-3">
                <div className="flex justify-between items-center">
                  <span className="text-muted-foreground">Cost</span>
                  <span className="text-primary font-bold font-mono">{config?.energy_cost_per_construction || 20} Energy</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-muted-foreground">Blocks Required</span>
                  <span className="text-accent font-bold font-mono">{config?.blocks_required_per_construction || 50}</span>
                </div>
              </div>

              <button
                data-testid="start-construction-button"
                onClick={startConstruction}
                disabled={!user || user.energy < (config?.energy_cost_per_construction || 20)}
                className="w-full bg-primary text-black font-heading font-bold uppercase tracking-wider py-4 px-6 rounded-lg hover:bg-primary/90 transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Start Build
              </button>
            </div>
          </motion.div>
        )}

        {gameState === 'building' && (
          <div className="w-full h-full flex flex-col">
            <div className="flex justify-center gap-2 mb-4">
              {Object.keys(availableRarities).map((rarity) => {
                const colors = getRarityColor(rarity);
                return (
                  <motion.div
                    key={rarity}
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    className={`w-8 h-8 rounded-full ${colors.bg} border-2 ${colors.border} shadow-lg`}
                  />
                );
              })}
            </div>

            <div 
              className="flex-1 flex items-center justify-center mb-4"
              style={{
                perspective: '1000px',
                perspectiveOrigin: '50% 50%'
              }}
            >
              <div 
                className="relative"
                style={{
                  width: '300px',
                  height: '300px',
                  transformStyle: 'preserve-3d',
                  transform: 'rotateX(60deg) rotateZ(45deg)'
                }}
              >
                <div 
                  className="absolute inset-0"
                  style={{
                    backgroundImage: 'repeating-linear-gradient(0deg, transparent, transparent 30px, rgba(0,240,255,0.1) 30px, rgba(0,240,255,0.1) 31px), repeating-linear-gradient(90deg, transparent, transparent 30px, rgba(0,240,255,0.1) 30px, rgba(0,240,255,0.1) 31px)',
                    backgroundSize: '30px 30px',
                    transform: 'translateZ(0px)'
                  }}
                />

                {placedBlocks.map((block) => (
                  <motion.div
                    key={block.id}
                    initial={{ y: -200, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    transition={{ type: 'spring', stiffness: 200, damping: 20 }}
                    className="absolute bg-gradient-to-br from-accent to-primary border border-accent/50"
                    style={{
                      width: '30px',
                      height: '30px',
                      left: `${150 + block.x}px`,
                      top: `${150 + block.y}px`,
                      transform: `translateZ(${block.z}px)`,
                      boxShadow: '0 0 20px rgba(0,255,148,0.5)',
                      transformStyle: 'preserve-3d'
                    }}
                  >
                    <div className="absolute inset-0 bg-white/10"></div>
                  </motion.div>
                ))}
              </div>
            </div>

            <div className="space-y-4 px-4">
              <div className="bg-black/60 rounded-full h-12 border border-white/10 overflow-hidden">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${progress}%` }}
                  className="h-full bg-gradient-to-r from-accent to-primary flex items-center justify-center"
                >
                  <span className="font-mono font-bold text-black text-sm">
                    {progress.toFixed(1)}%
                  </span>
                </motion.div>
              </div>

              <button
                data-testid="hold-to-build-button"
                onMouseDown={handleHoldStart}
                onMouseUp={handleHoldEnd}
                onMouseLeave={handleHoldEnd}
                onTouchStart={handleHoldStart}
                onTouchEnd={handleHoldEnd}
                disabled={!user || user.blocks < 1}
                className={`w-full py-6 rounded-lg font-heading font-bold uppercase tracking-wider text-lg transition-all ${
                  isHolding 
                    ? 'bg-accent/80 scale-95' 
                    : 'bg-primary hover:bg-primary/90'
                } text-black disabled:opacity-50 disabled:cursor-not-allowed`}
              >
                {isHolding ? 'Building...' : 'Hold to Build'}
              </button>
            </div>
          </div>
        )}

        {gameState === 'processing' && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            className="text-center"
          >
            <Sparkles className="w-16 h-16 text-accent mx-auto mb-4 animate-pulse" />
            <div className="text-muted-foreground font-heading uppercase text-xl">
              Revealing Item...
            </div>
          </motion.div>
        )}

        <AnimatePresence>
          {showWheel && result && (
            <motion.div
              initial={{ opacity: 0, rotate: 0, scale: 0 }}
              animate={{ opacity: 1, rotate: 1080, scale: 1 }}
              exit={{ opacity: 0, scale: 0 }}
              transition={{ duration: 2, type: 'spring' }}
              className={`absolute inset-0 flex items-center justify-center bg-black/90 backdrop-blur-xl z-50`}
            >
              <div className={`border-4 rounded-2xl p-12 ${getRarityColor(result.rarity).border}`}>
                <h2 className={`font-heading text-6xl font-bold uppercase ${getRarityColor(result.rarity).text}`}>
                  {result.rarity}
                </h2>
              </div>
            </motion.div>
          )}

          {gameState === 'finished' && result && (
            <motion.div
              initial={{ opacity: 0, y: 50 }}
              animate={{ opacity: 1, y: 0 }}
              className="w-full max-w-md space-y-6"
            >
              <div className="bg-black/80 backdrop-blur-xl border border-accent/30 rounded-xl p-6 space-y-4">
                <div className="text-center">
                  <h3 className="font-heading text-3xl font-bold text-accent mb-2">{result.item.name}</h3>
                  <p className="text-sm text-muted-foreground mb-4">{result.item.description}</p>
                  <div className={`inline-block px-6 py-3 rounded-lg border-2 ${getRarityColor(result.item.rarity).border}`}>
                    <span className={`font-heading font-bold uppercase ${getRarityColor(result.item.rarity).text}`}>
                      {result.item.rarity}
                    </span>
                  </div>
                </div>

                <div className="bg-accent/10 p-4 rounded-lg border border-accent/30 text-center">
                  <p className="text-accent font-mono text-2xl font-bold">+{result.item.blocks_per_hour} B/h</p>
                </div>

                <button
                  onClick={handleClose}
                  className="w-full bg-primary text-black font-heading font-bold uppercase tracking-wider py-4 rounded-lg hover:bg-primary/90 transition-all"
                >
                  Continue
                </button>
              </div>
            </motion.div>
          )}

          {showBotWarning && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="fixed inset-0 bg-black/95 backdrop-blur-xl flex items-center justify-center z-[100]"
            >
              <div className="bg-destructive/20 border-2 border-destructive rounded-xl p-8 max-w-sm space-y-6">
                <div className="text-center">
                  <AlertTriangle className="w-16 h-16 text-destructive mx-auto mb-4" />
                  <h2 className="font-heading text-2xl font-bold text-destructive uppercase mb-2">
                    Autoclicker Detected
                  </h2>
                  <p className="text-sm text-muted-foreground mb-4">
                    Verify you are human within {botCountdown} seconds
                  </p>
                  <div className="font-mono text-6xl font-bold text-destructive">
                    {botCountdown}
                  </div>
                </div>

                <button
                  onClick={verifyHuman}
                  className="w-full bg-accent text-black font-heading font-bold uppercase py-4 rounded-lg hover:bg-accent/90"
                >
                  I am Human
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};

export default Construction;
