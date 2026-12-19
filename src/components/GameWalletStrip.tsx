import React from 'react';
import { WalletLedgerEntry } from '../types/sportsbook';

interface GameWalletStripProps {
  balance: number;
  inPlayStake?: number;
  isLoggedIn?: boolean;
  walletLedger?: WalletLedgerEntry[];
  onOpenWallet?: () => void;
  onLogin?: () => void;
}

// Intentionally blank inside games per user request.
export const GameWalletStrip: React.FC<GameWalletStripProps> = () => null;
