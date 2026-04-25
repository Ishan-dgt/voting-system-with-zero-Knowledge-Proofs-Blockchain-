/**
 * client/src/context/Web3Context.jsx
 * ─────────────────────────────────────
 * MetaMask wallet connection state.
 * Provides wallet address, signer, and connection helpers.
 */

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
} from "react";
import { ethers } from "ethers";

const Web3Context = createContext(null);

export function Web3Provider({ children }) {
  const [provider, setProvider] = useState(null);
  const [signer, setSigner] = useState(null);
  const [walletAddress, setWalletAddress] = useState(null);
  const [chainId, setChainId] = useState(null);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState(null);

  // Supported chain IDs
  const SUPPORTED_CHAINS = {
    31337: "Hardhat Local",
    5: "Goerli Testnet",
    11155111: "Sepolia Testnet",
    80001: "Mumbai Testnet",
  };

  // ─── Auto-connect if previously connected ───────────────

  useEffect(() => {
    if (window.ethereum) {
      // Check if already connected
      window.ethereum
        .request({ method: "eth_accounts" })
        .then((accounts) => {
          if (accounts.length > 0) {
            initProvider();
          }
        })
        .catch(() => {});

      // Listen for account/chain changes
      window.ethereum.on("accountsChanged", handleAccountsChanged);
      window.ethereum.on("chainChanged", handleChainChanged);

      return () => {
        window.ethereum.removeListener("accountsChanged", handleAccountsChanged);
        window.ethereum.removeListener("chainChanged", handleChainChanged);
      };
    }
  }, []);

  const handleAccountsChanged = (accounts) => {
    if (accounts.length === 0) {
      disconnect();
    } else {
      setWalletAddress(accounts[0]);
    }
  };

  const handleChainChanged = () => {
    // Reload on chain change (recommended by MetaMask)
    window.location.reload();
  };

  // ─── Initialize provider ────────────────────────────────

  const initProvider = async () => {
    const web3Provider = new ethers.BrowserProvider(window.ethereum);
    const web3Signer = await web3Provider.getSigner();
    const network = await web3Provider.getNetwork();
    const address = await web3Signer.getAddress();

    setProvider(web3Provider);
    setSigner(web3Signer);
    setWalletAddress(address.toLowerCase());
    setChainId(Number(network.chainId));
  };

  // ─── Connect ─────────────────────────────────────────────

  const connect = useCallback(async () => {
    if (!window.ethereum) {
      setError(
        "MetaMask not found. Please install MetaMask: https://metamask.io"
      );
      return null;
    }

    setConnecting(true);
    setError(null);

    try {
      await window.ethereum.request({ method: "eth_requestAccounts" });
      await initProvider();

      const accounts = await window.ethereum.request({
        method: "eth_accounts",
      });
      return accounts[0];
    } catch (err) {
      if (err.code === 4001) {
        setError("Connection rejected by user");
      } else {
        setError(err.message);
      }
      return null;
    } finally {
      setConnecting(false);
    }
  }, []);

  // ─── Disconnect ──────────────────────────────────────────

  const disconnect = useCallback(() => {
    setProvider(null);
    setSigner(null);
    setWalletAddress(null);
    setChainId(null);
  }, []);

  // ─── Sign message ────────────────────────────────────────

  const signMessage = useCallback(
    async (message) => {
      if (!signer) throw new Error("Wallet not connected");
      return await signer.signMessage(message);
    },
    [signer]
  );

  // ─── Switch chain ────────────────────────────────────────

  const switchToLocalChain = useCallback(async () => {
    try {
      await window.ethereum.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: "0x7A69" }], // 31337 in hex
      });
    } catch (err) {
      if (err.code === 4902) {
        // Chain not added — add it
        await window.ethereum.request({
          method: "wallet_addEthereumChain",
          params: [
            {
              chainId: "0x7A69",
              chainName: "Hardhat Local",
              rpcUrls: ["http://127.0.0.1:8545"],
              nativeCurrency: {
                name: "Ethereum",
                symbol: "ETH",
                decimals: 18,
              },
            },
          ],
        });
      }
    }
  }, []);

  const isChainSupported = chainId ? !!SUPPORTED_CHAINS[chainId] : false;
  const chainName = chainId ? SUPPORTED_CHAINS[chainId] : null;

  const value = {
    provider,
    signer,
    walletAddress,
    chainId,
    chainName,
    connecting,
    error,
    isConnected: !!walletAddress,
    isChainSupported,
    connect,
    disconnect,
    signMessage,
    switchToLocalChain,
  };

  return <Web3Context.Provider value={value}>{children}</Web3Context.Provider>;
}

export function useWeb3() {
  const ctx = useContext(Web3Context);
  if (!ctx) throw new Error("useWeb3 must be used within Web3Provider");
  return ctx;
}
