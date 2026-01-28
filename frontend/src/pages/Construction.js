import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { X } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || '';
const API = BACKEND_URL.includes('__BACKEND_URL__') ? '/api' : `${BACKEND_URL}/api`;

const Construction = () => {
  const { initData, refreshUser } = useAuth();
  const navigate = useNavigate();
  const [gameState, setGameState] = useState('ready');
  const [position, setPosition] = useState(0);
  const [direction, setDirection] = useState(1);
  const [currentRound, setCurrentRound] = useState(0);
  const [rounds, setRounds] = useState([]);
  const [targetZone, setTargetZone] = useState({ min: 45, max: 55 });
  const [result, setResult] = useState(null);
  const [showWheel, setShowWheel] = useState(false);
  const animationRef = useRef(null);
  const directionRef = useRef(1);

  const SPEED = 0.8;
  const TOTAL_ROUNDS = 3;

  useEffect(() => {
    if (gameState === 'playing') {
      animate();
    }
    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
    };
  }, [gameState]);

  const animate = () => {
    setPosition(prev => {
      let newPos = prev + (directionRef.current * SPEED);
      
      if (newPos >= 100) {
        newPos = 100;
        directionRef.current = -1;
      } else if (newPos <= 0) {
        newPos = 0;
        directionRef.current = 1;
      }
      
      return newPos;
    });
    
    animationRef.current = requestAnimationFrame(animate);
  };

  const generateTargetZone = () => {
    const zoneSize = 5 + Math.random() * 15;
    const minPos = Math.random() * (100 - zoneSize);
    return {
      min: minPos,
      max: minPos + zoneSize
    };
  };

  const startGame = () => {
    setGameState('playing');
    setPosition(0);
    setDirection(1);
    directionRef.current = 1;
    setCurrentRound(0);
    setRounds([]);
    setResult(null);
    setTargetZone(generateTargetZone());
  };

  const stopGame = () => {
    if (animationRef.current) {
      cancelAnimationFrame(animationRef.current);
    }
    
    const isInZone = position >= targetZone.min && position <= targetZone.max;
    const zoneCenter = (targetZone.min + targetZone.max) / 2;
    const distanceFromCenter = Math.abs(position - zoneCenter);
    const zoneRadius = (targetZone.max - targetZone.min) / 2;
    const timingScore = isInZone ? Math.max(0, 1 - (distanceFromCenter / zoneRadius)) : 0;
    
    const newRounds = [...rounds, { score: timingScore, hit: isInZone }];
    setRounds(newRounds);
    
    if (currentRound + 1 < TOTAL_ROUNDS) {
      setCurrentRound(currentRound + 1);
      setPosition(0);
      setDirection(1);
      directionRef.current = 1;
      setTargetZone(generateTargetZone());
      setTimeout(() => {
        setGameState('playing');
      }, 500);
    } else {
      finishGame(newRounds);
    }
    
    setGameState('waiting');
  };

  const finishGame = async (finalRounds) => {
    setGameState('processing');
    
    const successfulHits = finalRounds.filter(r => r.hit);
    
    if (successfulHits.length === 0) {
      setResult({ failed: true });
      setGameState('finished');
      return;
    }
    
    const averageScore = successfulHits.reduce((sum, r) => sum + r.score, 0) / successfulHits.length;
    
    try {
      const response = await axios.post(`${API}/construction/play`, {
        timing_score: averageScore,
        init_data: initData
      }, {
        headers: { 'Content-Type': 'application/json' }
      });
      
      setResult(response.data);
      setShowWheel(true);
      
      setTimeout(() => {
        setShowWheel(false);
        setGameState('finished');
      }, 3000);
      
      await refreshUser();
    } catch (error) {
      console.error('Construction failed:', error);
      alert(error.response?.data?.detail || 'Failed to complete construction');
      setGameState('ready');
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
          <p className="text-muted-foreground text-sm">Hit 3 targets to craft an item!</p>
          {gameState !== 'ready' && gameState !== 'finished' && (
            <div className="flex justify-center gap-2 mt-3">
              {Array.from({ length: TOTAL_ROUNDS }).map((_, i) => (
                <div
                  key={i}
                  className={`w-8 h-8 rounded-full border-2 flex items-center justify-center font-bold ${
                    i < rounds.length
                      ? rounds[i].hit
                        ? 'border-accent bg-accent/20 text-accent'
                        : 'border-destructive bg-destructive/20 text-destructive'
                      : i === currentRound
                      ? 'border-primary bg-primary/20 text-primary animate-pulse'
                      : 'border-white/30 bg-white/10 text-white/30'
                  }`}
                >
                  {i < rounds.length ? (rounds[i].hit ? '✓' : '✗') : i + 1}
                </div>
              ))}
            </div>
          )}
        </motion.div>

        {gameState !== 'finished' && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-black/60 backdrop-blur-xl border border-primary/30 rounded-xl p-6"
          >
            <div className="relative h-16 bg-black/50 rounded-lg overflow-hidden border border-white/10 mb-6">
              <div
                className="absolute top-1/2 -translate-y-1/2"
                style={{
                  left: `${targetZone.min}%`,
                  width: `${targetZone.max - targetZone.min}%`,
                  height: '100%',
                  backgroundColor: 'rgba(0, 255, 148, 0.2)',
                  border: '2px solid rgba(0, 255, 148, 0.5)'
                }}
              />
              
              {(gameState === 'playing' || gameState === 'waiting') && (
                <motion.div
                  className="absolute top-0 bottom-0 w-1 bg-primary shadow-neon-primary"
                  style={{ left: `${position}%` }}
                />
              )}
            </div>

            {gameState === 'ready' && (
              <button
                data-testid="start-construction-button"
                onClick={startGame}
                className="w-full bg-primary text-primary-foreground font-heading font-bold uppercase tracking-wider py-4 px-6 rounded-sm hover:bg-primary/90 transition-all active:scale-95 shadow-neon-primary"
              >
                Start
              </button>
            )}

            {gameState === 'playing' && (
              <button
                data-testid="stop-construction-button"
                onClick={stopGame}
                className="w-full bg-accent text-accent-foreground font-heading font-bold uppercase tracking-wider py-4 px-6 rounded-sm hover:bg-accent/90 transition-all active:scale-95 shadow-neon-accent"
              >
                Hit!
              </button>
            )}

            {gameState === 'waiting' && (
              <div className="text-center">
                <div className={`text-2xl font-bold mb-2 ${rounds[rounds.length - 1]?.hit ? 'text-accent' : 'text-destructive'}`}>
                  {rounds[rounds.length - 1]?.hit ? 'HIT!' : 'MISS!'}
                </div>
                <div className="text-sm text-muted-foreground">
                  Next round starting...
                </div>
              </div>
            )}

            {gameState === 'processing' && (
              <div className="text-center text-muted-foreground font-heading uppercase">
                Processing...
              </div>
            )}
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
              {result.failed ? (
                <div className="text-center space-y-4">
                  <div className="text-6xl">💥</div>
                  <h3 className="font-heading text-2xl font-bold text-destructive mb-2">Construction Failed!</h3>
                  <p className="text-sm text-muted-foreground mb-4">
                    You missed all 3 targets. Try again!
                  </p>
                  <button
                    data-testid="try-again-button"
                    onClick={startGame}
                    className="w-full bg-primary text-primary-foreground font-heading font-bold uppercase tracking-wider py-3 px-6 rounded-sm hover:bg-primary/90 transition-all active:scale-95"
                  >
                    Try Again
                  </button>
                  <button
                    data-testid="continue-button"
                    onClick={handleClose}
                    className="w-full bg-secondary text-secondary-foreground font-heading font-bold uppercase tracking-wider py-3 px-6 rounded-sm hover:bg-secondary/90 transition-all active:scale-95"
                  >
                    Back to Dashboard
                  </button>
                </div>
              ) : (
                <div className="text-center">
                  <h3 className="font-heading text-2xl font-bold text-accent mb-2">Item Crafted!</h3>
                  <h4 className="font-heading text-xl font-bold text-foreground">{result.item.name}</h4>
                  <p className="text-sm text-muted-foreground mb-4">{result.item.description}</p>
                  <div className={`inline-block px-4 py-2 rounded-lg border-2 ${getRarityColor(result.item.rarity)}`}>
                    <span className="font-heading font-bold uppercase">{result.item.rarity}</span>
                  </div>

                  <div className="bg-accent/10 p-4 rounded-lg border border-accent/30 text-center mt-4">
                    <p className="text-accent font-mono text-2xl font-bold">+{result.item.energy_generation} Energy/Activation</p>
                  </div>

                  <div className="flex gap-2 mt-4 text-xs">
                    {rounds.map((round, i) => (
                      <div key={i} className={`flex-1 py-2 rounded ${round.hit ? 'bg-accent/20 text-accent' : 'bg-destructive/20 text-destructive'}`}>
                        Round {i + 1}: {round.hit ? 'HIT' : 'MISS'}
                      </div>
                    ))}
                  </div>

                  <button
                    data-testid="continue-button"
                    onClick={handleClose}
                    className="w-full mt-4 bg-secondary text-secondary-foreground font-heading font-bold uppercase tracking-wider py-3 px-6 rounded-sm hover:bg-secondary/90 transition-all active:scale-95"
                  >
                    Continue
                  </button>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};

export default Construction;