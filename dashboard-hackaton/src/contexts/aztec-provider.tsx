'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from 'react';
import { AztecWallet } from '@azguardwallet/aztec-wallet';
// Use types from the exported module
type Wallet = Awaited<ReturnType<typeof AztecWallet.connect>>;
type Aliased<T> = { item: T; alias?: string };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AztecAddress = any; // Aztec address type
import { aztecConfig } from '@/config/aztec-config';

interface AztecAccount {
  address: string;
  chainId?: string;
}

interface AztecProviderContextType {
  account: AztecAccount | null;
  accounts: Aliased<AztecAddress>[] | null;
  isConnected: boolean;
  isConnecting: boolean;
  wallet: Wallet | null;
  connect: () => Promise<void>;
  disconnect: () => Promise<void>;
  switchChain?: (chainId: string) => Promise<void>;
}

const AztecContext = createContext<AztecProviderContextType | undefined>(undefined);

interface AztecProviderProps {
  children: ReactNode;
}

export function AztecProvider({ children }: AztecProviderProps): React.JSX.Element {
  const [account, setAccount] = useState<AztecAccount | null>(null);
  const [accounts, setAccounts] = useState<Aliased<AztecAddress>[] | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [wallet, setWallet] = useState<Wallet | null>(null);

  // Check if wallet is available before initializing
  const isWalletAvailable = React.useCallback(() => {
    if (globalThis.window === undefined) {
      return false;
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const windowAny = globalThis.window as any;
    return windowAny.azguard !== undefined || windowAny.aztec !== undefined;
  }, []);

  // Initialize and check connection
  // In production, only initialize when wallet is explicitly available to avoid errors
  useEffect(() => {
    const initializeWallet = async () => {
      // Only try to initialize if wallet is available
      if (!isWalletAvailable()) {
        return;
      }

      // In production, add a small delay to ensure wallet is fully loaded
      // This helps avoid race conditions with WalletConnect initialization
      if (process.env.NODE_ENV === 'production') {
        await new Promise(resolve => setTimeout(resolve, 100));
        
        // Double-check wallet is still available after delay
        if (!isWalletAvailable()) {
          return;
        }
      }

      try {
        // Try to connect automatically if session already exists
        const aztecWallet = await AztecWallet.connect(
          aztecConfig.metadata,
          aztecConfig.defaultChain
        );
        
        if (aztecWallet.connected) {
          setWallet(aztecWallet);
          setIsConnected(true);
          
          // Get accounts
          const walletAccounts = await aztecWallet.getAccounts();
          setAccounts(walletAccounts);
          
          if (walletAccounts && walletAccounts.length > 0) {
            const firstAccount = walletAccounts[0].item;
            setAccount({
              address: firstAccount.toString(),
            });
          }
        }
        
        // Listen for connection/disconnection events
        aztecWallet.onConnected.addHandler(() => {
          setIsConnected(true);
          updateAccounts(aztecWallet);
        });
        
        aztecWallet.onDisconnected.addHandler(() => {
          setIsConnected(false);
          setAccount(null);
          setAccounts(null);
        });
        
      } catch (error) {
        // Wallet not installed or not connected - this is normal
        // Silently handle initialization errors to prevent console noise in production
        // These errors are expected when wallet is not installed
        // In production, completely suppress these errors as they're expected
        if (process.env.NODE_ENV === 'development') {
          console.debug('Azguard Wallet not available:', error);
        }
        // Don't throw or log errors in production to avoid console noise
      }
    };

    // Suppress unhandled promise rejections from WalletConnect in production
    initializeWallet().catch(() => {
      // Silently ignore - wallet initialization errors are expected
    });
  }, [isWalletAvailable]);

  const updateAccounts = async (aztecWallet: Wallet) => {
    try {
      const walletAccounts = await aztecWallet.getAccounts();
      setAccounts(walletAccounts);
      
      if (walletAccounts && walletAccounts.length > 0) {
        const firstAccount = walletAccounts[0].item;
        setAccount({
          address: firstAccount.toString(),
        });
      }
    } catch (error) {
      console.error('Error updating accounts:', error);
      // Don't throw error, as wallet may not be connected
    }
  };

  const connect = useCallback(async () => {
    // Check if wallet is available before attempting to connect
    if (!isWalletAvailable()) {
      throw new Error('Azguard Wallet not found. Please install the Azguard Wallet extension.');
    }

    setIsConnecting(true);
    try {
      // Connect to Azguard Wallet using the official package
      const aztecWallet = await AztecWallet.connect(
        aztecConfig.metadata,
        aztecConfig.defaultChain
      );
      
      setWallet(aztecWallet);
      setIsConnected(aztecWallet.connected);
      
      // Get accounts
      if (aztecWallet.connected) {
        await updateAccounts(aztecWallet);
      }
      
      // Listen for connection/disconnection events
      aztecWallet.onConnected.addHandler(() => {
        setIsConnected(true);
        updateAccounts(aztecWallet);
      });
      
      aztecWallet.onDisconnected.addHandler(() => {
        setIsConnected(false);
        setAccount(null);
        setAccounts(null);
      });
      
    } catch (error_) {
      const error = error_ instanceof Error ? error_ : new Error(String(error_));
      const errorMessage = error.message || String(error_);
      
      // Only log errors in development to reduce console noise in production
      if (process.env.NODE_ENV === 'development') {
        console.error('Error connecting to Azguard Wallet:', error);
      }
      
      if (errorMessage.includes('user rejected') || errorMessage.includes('User rejected')) {
        throw new Error('User rejected the connection request.');
      }
      if (errorMessage.includes('not found') || errorMessage.includes('not installed') || errorMessage.includes('Initialization failed')) {
        throw new Error('Azguard Wallet not found. Please install the Azguard Wallet extension.');
      }
      throw error;
    } finally {
      setIsConnecting(false);
    }
  }, [isWalletAvailable]);

  const disconnect = useCallback(async () => {
    try {
      if (wallet) {
        await wallet.disconnect();
      }
      setAccount(null);
      setAccounts(null);
      setIsConnected(false);
      setWallet(null);
    } catch (error) {
      // Only log errors in development to reduce console noise in production
      if (process.env.NODE_ENV === 'development') {
        console.error('Error disconnecting from Azguard Wallet:', error);
      }
    }
  }, [wallet]);

  const switchChain = useCallback(async (chainId: string) => {
    // Aztec Wallet uses a different mechanism for network switching
    // Can reconnect with a new chain ID
    if (wallet && isWalletAvailable()) {
      try {
        await wallet.disconnect();
        const aztecWallet = await AztecWallet.connect(
          aztecConfig.metadata,
          chainId as 'devnet' | 'sandbox' | `aztec:${number}`
        );
        setWallet(aztecWallet);
        setIsConnected(aztecWallet.connected);
        if (aztecWallet.connected) {
          await updateAccounts(aztecWallet);
        }
      } catch (error) {
        if (process.env.NODE_ENV === 'development') {
          console.error('Error switching chain:', error);
        }
        throw error;
      }
    }
  }, [wallet, isWalletAvailable]);

  const value: AztecProviderContextType = {
    account,
    accounts,
    isConnected,
    isConnecting,
    wallet,
    connect,
    disconnect,
    switchChain,
  };

  return <AztecContext.Provider value={value}>{children}</AztecContext.Provider>;
}

export function useAztec(): AztecProviderContextType {
  const context = useContext(AztecContext);
  if (context === undefined) {
    throw new Error('useAztec must be used within an AztecProvider');
  }
  return context;
}

