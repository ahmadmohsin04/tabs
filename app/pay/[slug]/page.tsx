'use client';

import { useEffect, useState, useCallback } from 'react';
import { useParams } from 'next/navigation';
import { useWallet, useConnection } from '@solana/wallet-adapter-react';
import { useWalletModal } from '@solana/wallet-adapter-react-ui';
import { PublicKey, Transaction } from '@solana/web3.js';
import {
  getAssociatedTokenAddress,
  createAssociatedTokenAccountInstruction,
  createTransferCheckedInstruction,
  getAccount,
} from '@solana/spl-token';
import { supabase } from '@/lib/supabase';
import { truncateWallet, formatUSDC } from '@/lib/utils';
import type { PaymentLink, Merchant } from '@/types';

type LinkWithMerchant = PaymentLink & { merchants: Merchant };

type PaymentState = 'idle' | 'connecting' | 'sending' | 'confirming' | 'success' | 'error';

const USDC_MINT_ADDRESS =
  process.env.NEXT_PUBLIC_USDC_MINT || '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU';
const USDC_DECIMALS = 6;

export default function CheckoutPage() {
  const { slug } = useParams<{ slug: string }>();
  const { connection } = useConnection();
  const { publicKey, connected, sendTransaction } = useWallet();
  const { setVisible } = useWalletModal();

  const [link, setLink] = useState<LinkWithMerchant | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [payState, setPayState] = useState<PaymentState>('idle');
  const [txSig, setTxSig] = useState('');
  const [errMsg, setErrMsg] = useState('');
  const [confetti, setConfetti] = useState(false);

  const fetchLink = useCallback(async () => {
    const { data, error } = await supabase
      .from('payment_links')
      .select('*, merchants(*)')
      .eq('slug', slug)
      .single();

    if (error || !data) {
      setNotFound(true);
      return;
    }
    setLink(data as LinkWithMerchant);
  }, [slug]);

  useEffect(() => {
    fetchLink();
  }, [fetchLink]);

  const handlePay = async () => {
    if (!link) return;

    if (!connected || !publicKey) {
      setPayState('connecting');
      setVisible(true);
      return;
    }

    try {
      setPayState('sending');
      setErrMsg('');

      const usdcMint = new PublicKey(USDC_MINT_ADDRESS);
      const recipient = new PublicKey(link.merchants.wallet_address);
      const amountLamports = Math.round(link.amount_usdc * Math.pow(10, USDC_DECIMALS));

      const senderATA = await getAssociatedTokenAddress(usdcMint, publicKey);
      const recipientATA = await getAssociatedTokenAddress(usdcMint, recipient);

      const tx = new Transaction();

      // Attach a recent blockhash so we can use it for confirmation later
      const { blockhash, lastValidBlockHeight } =
        await connection.getLatestBlockhash('confirmed');
      tx.recentBlockhash = blockhash;
      tx.feePayer = publicKey;

      // Create recipient ATA if it doesn't exist
      try {
        await getAccount(connection, recipientATA);
      } catch {
        tx.add(
          createAssociatedTokenAccountInstruction(
            publicKey,
            recipientATA,
            recipient,
            usdcMint
          )
        );
      }

      tx.add(
        createTransferCheckedInstruction(
          senderATA,
          usdcMint,
          recipientATA,
          publicKey,
          amountLamports,
          USDC_DECIMALS
        )
      );

      const signature = await sendTransaction(tx, connection);
      setTxSig(signature);

      setPayState('confirming');

      // Use blockhash-based confirmation (non-deprecated)
      await connection.confirmTransaction(
        { signature, blockhash, lastValidBlockHeight },
        'confirmed'
      );

      const res = await fetch('/api/confirm-payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          txSignature: signature,
          linkId: link.id,
          payerWallet: publicKey.toBase58(),
        }),
      });

      if (!res.ok) {
        const body = await res.json();
        throw new Error(body.error || 'Payment confirmation failed');
      }

      setPayState('success');
      setConfetti(true);
      setTimeout(() => setConfetti(false), 4000);
    } catch (err: unknown) {
      const e = err as Error;
      if (e.message?.includes('User rejected')) {
        setPayState('idle');
      } else {
        setErrMsg(e.message || 'Transaction failed. Please try again.');
        setPayState('error');
      }
    }
  };

  useEffect(() => {
    if (connected && payState === 'connecting') {
      handlePay();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connected, payState]);

  if (notFound) {
    return (
      <div className="min-h-screen bg-bg flex items-center justify-center px-6">
        <div className="text-center">
          <p className="font-mono text-4xl mb-4">404</p>
          <p className="font-mono text-white font-bold mb-2">Link not found</p>
          <p className="text-muted text-sm">This payment link doesn&apos;t exist.</p>
        </div>
      </div>
    );
  }

  if (!link) {
    return (
      <div className="min-h-screen bg-bg flex items-center justify-center">
        <span className="font-mono text-muted text-sm animate-pulse">Loading...</span>
      </div>
    );
  }

  if (!link.is_active) {
    return (
      <div className="min-h-screen bg-bg flex items-center justify-center px-6">
        <div className="text-center max-w-sm">
          <div className="border border-border bg-surface p-10">
            <p className="font-mono text-3xl mb-4">🔒</p>
            <p className="font-mono text-white font-bold mb-2">
              This payment link is no longer active
            </p>
            <p className="text-muted text-sm">
              The merchant has deactivated this link.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const network = process.env.NEXT_PUBLIC_NETWORK || 'devnet';
  const solscanBase =
    network === 'mainnet-beta'
      ? 'https://solscan.io/tx'
      : 'https://solscan.io/tx';
  const solscanCluster = network === 'mainnet-beta' ? '' : '?cluster=devnet';

  return (
    <div className={`min-h-screen bg-bg flex flex-col ${confetti ? 'green-flash' : ''}`}>
      {/* Confetti overlay */}
      {confetti && <ConfettiEffect />}

      {/* Nav */}
      <nav className="border-b border-border px-6 py-4">
        <span className="font-mono text-accent text-xl font-bold tracking-widest">
          TABS
        </span>
      </nav>

      <main className="flex-1 flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-md">
          {payState === 'success' ? (
            <SuccessScreen
              txSig={txSig}
              solscanBase={solscanBase}
              solscanCluster={solscanCluster}
              link={link}
            />
          ) : (
            <div className="border border-border bg-surface fade-in">
              {/* Merchant badge */}
              <div className="border-b border-border px-6 py-4 flex items-center gap-2">
                <span className="w-2 h-2 bg-accent rounded-full pulse-glow" />
                <span className="font-mono text-muted text-xs">
                  {truncateWallet(link.merchants.wallet_address)}
                </span>
              </div>

              {/* Product details */}
              <div className="px-6 py-8">
                <h1 className="font-mono text-xl font-bold text-white mb-2">
                  {link.title}
                </h1>
                {link.description && (
                  <p className="text-muted text-sm mb-6 leading-relaxed">
                    {link.description}
                  </p>
                )}

                <div className="border border-border bg-bg px-6 py-5 mb-8 flex items-baseline gap-2">
                  <span className="font-mono text-4xl font-bold text-accent">
                    {formatUSDC(link.amount_usdc)}
                  </span>
                  <span className="font-mono text-muted text-lg">USDC</span>
                </div>

                {/* Pay button */}
                {payState === 'idle' || payState === 'connecting' ? (
                  <button
                    onClick={handlePay}
                    disabled={payState === 'connecting'}
                    className="w-full font-mono text-sm font-bold bg-accent text-black py-4 hover:bg-accent-dim transition-colors disabled:opacity-50"
                  >
                    {payState === 'connecting'
                      ? 'CONNECTING WALLET...'
                      : 'PAY WITH SOLANA WALLET'}
                  </button>
                ) : payState === 'sending' ? (
                  <div className="w-full border border-accent/30 bg-accent/5 py-4 text-center">
                    <p className="font-mono text-accent text-sm animate-pulse">
                      CONFIRM IN YOUR WALLET...
                    </p>
                  </div>
                ) : payState === 'confirming' ? (
                  <div className="w-full border border-accent/30 bg-accent/5 py-4 text-center">
                    <p className="font-mono text-accent text-sm animate-pulse">
                      CONFIRMING ON-CHAIN...
                    </p>
                    <p className="text-muted text-xs mt-1 font-mono truncate px-4">
                      {txSig.slice(0, 20)}...
                    </p>
                  </div>
                ) : payState === 'error' ? (
                  <div className="space-y-3">
                    <div className="border border-red-500/30 bg-red-500/5 px-4 py-3">
                      <p className="text-red-400 font-mono text-sm">{errMsg}</p>
                    </div>
                    <button
                      onClick={() => setPayState('idle')}
                      className="w-full font-mono text-sm font-bold bg-accent text-black py-4 hover:bg-accent-dim transition-colors"
                    >
                      TRY AGAIN
                    </button>
                  </div>
                ) : null}

                {connected && publicKey && (
                  <p className="text-muted text-xs text-center mt-4 font-mono">
                    Paying from {truncateWallet(publicKey.toBase58())}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      </main>

      <footer className="border-t border-border px-6 py-4 text-center">
        <span className="font-mono text-muted text-xs">
          Powered by{' '}
          <span className="text-accent">TABS</span>
          {' · '}Solana · USDC
        </span>
      </footer>
    </div>
  );
}

function SuccessScreen({
  txSig,
  solscanBase,
  solscanCluster,
  link,
}: {
  txSig: string;
  solscanBase: string;
  solscanCluster: string;
  link: LinkWithMerchant;
}) {
  return (
    <div className="border border-accent/40 bg-surface fade-in shadow-glow-md text-center p-10">
      <div className="text-5xl mb-4">✅</div>
      <h2 className="font-mono text-2xl font-bold text-accent mb-2">
        Payment sent!
      </h2>
      <p className="text-white font-bold mb-1">{link.title}</p>
      <p className="font-mono text-accent text-xl mb-6">
        {formatUSDC(link.amount_usdc)} USDC
      </p>
      <a
        href={`${solscanBase}/${txSig}${solscanCluster}`}
        target="_blank"
        rel="noopener noreferrer"
        className="font-mono text-xs text-muted border border-border px-4 py-2 hover:border-accent/40 hover:text-accent transition-colors inline-block"
      >
        VIEW ON SOLSCAN →
      </a>
      <p className="text-muted text-xs mt-6 font-mono break-all">
        {txSig}
      </p>
    </div>
  );
}

function ConfettiEffect() {
  useEffect(() => {
    import('canvas-confetti').then((mod) => {
      const confetti = mod.default;
      confetti({
        particleCount: 120,
        spread: 90,
        colors: ['#00ff88', '#00cc6a', '#ffffff', '#00ff88'],
        origin: { y: 0.4 },
      });
    });
  }, []);
  return null;
}
