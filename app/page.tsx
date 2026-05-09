'use client';

import { useWallet } from '@solana/wallet-adapter-react';
import { useWalletModal } from '@solana/wallet-adapter-react-ui';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

export default function LandingPage() {
  const { connected } = useWallet();
  const { setVisible } = useWalletModal();
  const router = useRouter();

  useEffect(() => {
    if (connected) {
      router.push('/dashboard');
    }
  }, [connected, router]);

  return (
    <main className="min-h-screen bg-bg flex flex-col">
      {/* Nav */}
      <nav className="border-b border-border px-6 py-4 flex items-center justify-between">
        <span className="font-mono text-accent text-xl font-bold tracking-widest">
          TABS
        </span>
        <button
          onClick={() => setVisible(true)}
          className="font-mono text-sm font-bold bg-accent text-black px-5 py-2 hover:bg-accent-dim transition-colors"
        >
          CONNECT WALLET
        </button>
      </nav>

      {/* Hero */}
      <section className="flex-1 flex flex-col items-center justify-center px-6 py-20 text-center">
        <div className="fade-in max-w-2xl">
          <div className="inline-block border border-accent/30 bg-accent/5 px-3 py-1 mb-8">
            <span className="font-mono text-accent text-xs tracking-widest">
              SOLANA · USDC · NO STRIPE NEEDED
            </span>
          </div>

          <h1 className="font-mono text-4xl sm:text-6xl font-bold text-white leading-tight mb-6">
            Get paid in{' '}
            <span className="text-accent">USDC.</span>
            <br />
            No Stripe needed.
          </h1>

          <p className="text-muted text-lg sm:text-xl mb-10 font-sans leading-relaxed">
            Payment links for SaaS founders in Pakistan, India,
            <br className="hidden sm:block" />
            Philippines &amp; Nigeria.
          </p>

          <button
            onClick={() => setVisible(true)}
            className="font-mono text-base font-bold bg-accent text-black px-8 py-4 hover:bg-accent-dim transition-colors pulse-glow"
          >
            CONNECT WALLET → CREATE YOUR FIRST LINK
          </button>
        </div>
      </section>

      {/* Features */}
      <section className="border-t border-border px-6 py-16">
        <div className="max-w-4xl mx-auto grid grid-cols-1 sm:grid-cols-3 gap-px bg-border">
          {[
            {
              icon: '⚡',
              title: 'Ready in 60 seconds',
              body: 'Connect your wallet, set a price, share the link. Your payment page is live immediately.',
            },
            {
              icon: '💳',
              title: 'Any Solana wallet',
              body: 'Your customers pay with Phantom, Backpack, or any Solana-compatible wallet. No account needed.',
            },
            {
              icon: '🏦',
              title: 'Funds land instantly',
              body: 'USDC goes straight to your wallet. No intermediary, no holds, no 7-day settlement.',
            },
          ].map((f) => (
            <div
              key={f.title}
              className="bg-surface p-8 hover:shadow-glow transition-shadow group"
            >
              <div className="text-3xl mb-4">{f.icon}</div>
              <h3 className="font-mono text-white font-bold mb-2 group-hover:text-accent transition-colors">
                {f.title}
              </h3>
              <p className="text-muted text-sm leading-relaxed">{f.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border px-6 py-6 flex items-center justify-between">
        <span className="font-mono text-accent font-bold">TABS</span>
        <span className="text-muted text-sm font-mono">
          Built on Solana
        </span>
      </footer>
    </main>
  );
}
