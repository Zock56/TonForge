import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { Check, ExternalLink } from 'lucide-react';
import { motion } from 'framer-motion';
import axios from 'axios';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || '';
const API = BACKEND_URL.includes('__BACKEND_URL__') ? '/api' : `${BACKEND_URL}/api`;

const Onboarding = ({ onComplete }) => {
  const { user, completeOnboarding } = useAuth();
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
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

  const handleJoinChannel = () => {
    if (config?.telegram_channel) {
      const channelUrl = `https://t.me/${config.telegram_channel.replace('@', '')}`;
      window.open(channelUrl, '_blank');
      setStep(2);
    }
  };

  const handleComplete = async () => {
    setLoading(true);
    try {
      const result = await completeOnboarding();
      onComplete(result);
    } catch (error) {
      console.error('Onboarding failed:', error);
      alert('Failed to complete onboarding. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        className="w-full max-w-md"
      >
        <div className="bg-black/60 backdrop-blur-xl border border-primary/30 rounded-xl p-8 shadow-neon-primary">
          <div className="text-center mb-8">
            <h1 className="font-heading text-4xl font-bold text-primary uppercase tracking-tighter mb-2">
              Forge TON Realms
            </h1>
            <p className="text-muted-foreground">Welcome to the cyberpunk idle game</p>
          </div>

          {step === 1 && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-6"
            >
              <div className="bg-muted/30 p-4 rounded-lg border border-white/10">
                <h3 className="font-heading text-xl font-bold text-accent mb-2">Mission Required</h3>
                <p className="text-sm text-muted-foreground mb-4">
                  Join our Telegram channel to receive your first item and start your journey.
                </p>
              </div>

              <button
                data-testid="join-channel-button"
                onClick={handleJoinChannel}
                className="w-full bg-primary text-primary-foreground font-heading font-bold uppercase tracking-wider py-3 px-6 rounded-sm hover:bg-primary/90 transition-all active:scale-95 shadow-neon-primary flex items-center justify-center gap-2"
              >
                <ExternalLink className="w-5 h-5" />
                Join Channel
              </button>
            </motion.div>
          )}

          {step === 2 && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-6"
            >
              <div className="bg-accent/10 p-4 rounded-lg border border-accent/30 text-center">
                <Check className="w-12 h-12 text-accent mx-auto mb-3" />
                <h3 className="font-heading text-xl font-bold text-accent mb-2">Channel Joined!</h3>
                <p className="text-sm text-muted-foreground">
                  Complete onboarding to receive your starter item.
                </p>
              </div>

              <button
                data-testid="complete-onboarding-button"
                onClick={handleComplete}
                disabled={loading}
                className="w-full bg-secondary text-secondary-foreground font-heading font-bold uppercase tracking-wider py-3 px-6 rounded-sm hover:bg-secondary/90 transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? 'Processing...' : 'Claim Starter Item'}
              </button>
            </motion.div>
          )}
        </div>
      </motion.div>
    </div>
  );
};

export default Onboarding;