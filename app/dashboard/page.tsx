'use client';

import { useEffect, useState, useCallback } from 'react';
import { useWallet } from '@solana/wallet-adapter-react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { truncateWallet, formatUSDC } from '@/lib/utils';
import type { PaymentLink } from '@/types';

export default function Dashboard() {
  const { publicKey, connected, disconnect } = useWallet();
  const router = useRouter();

  const [links, setLinks] = useState<PaymentLink[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Show toast when redirected after link creation — read from window directly
  // to avoid useSearchParams() which requires a Suspense boundary in Next 14
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('created') === '1') {
        setToast('Payment link created!');
        setTimeout(() => setToast(null), 3000);
        window.history.replaceState({}, '', '/dashboard');
      }
    }
  }, []);

  const upsertMerchant = useCallback(async (wallet: string) => {
    await supabase
      .from('merchants')
      .upsert({ wallet_address: wallet }, { onConflict: 'wallet_address' });
  }, []);

  const fetchLinks = useCallback(async (wallet: string) => {
    setLoading(true);

    const { data: merchant } = await supabase
      .from('merchants')
      .select('id')
      .eq('wallet_address', wallet)
      .single();

    if (!merchant) {
      setLoading(false); // ← was missing; spinner hung forever
      return;
    }

    // Fetch payment_links + their payments (only amount_usdc needed)
    // Note: do NOT include 'count' – it's not a column; use .length for count
    const { data } = await supabase
      .from('payment_links')
      .select('*, payments(amount_usdc)')
      .eq('merchant_id', merchant.id)
      .order('created_at', { ascending: false });

    if (data) {
      const enriched = data.map((link: Record<string, unknown>) => {
        const payments = (link.payments as { amount_usdc: number }[]) || [];
        const paymentCount = payments.length;
        const totalReceived = payments.reduce(
          (sum: number, p: { amount_usdc: number }) => sum + Number(p.amount_usdc),
          0
        );
        return { ...link, payment_count: paymentCount, total_received: totalReceived };
      });
      setLinks(enriched as PaymentLink[]);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!connected) {
      router.push('/');
      return;
    }
    const wallet = publicKey!.toBase58();
    upsertMerchant(wallet).then(() => fetchLinks(wallet));
  }, [connected, publicKey, router, upsertMerchant, fetchLinks]);

  const copyLink = (slug: string) => {
    navigator.clipboard.writeText(`${window.location.origin}/pay/${slug}`);
    setCopiedSlug(slug);
    setTimeout(() => setCopiedSlug(null), 1500);
  };

  const toggleActive = async (link: PaymentLink) => {
    setTogglingId(link.id);
    await supabase
      .from('payment_links')
      .update({ is_active: !link.is_active })
      .eq('id', link.id);
    setLinks((prev) =>
      prev.map((l) =>
        l.id === link.id ? { ...l, is_active: !l.is_active } : l
      )
    );
    setTogglingId(null);
  };

  if (!connected) return null;

  return (
    <div className="min-h-screen bg-bg">
      {/* Success toast */}
      {toast && (
        <div className="fixed top-4 right-4 z-50 border border-accent/40 bg-surface px-5 py-3 font-mono text-sm text-accent shadow-glow fade-in">
          ✓ {toast}
        </div>
      )}

      {/* Nav */}
      <nav className="border-b border-border px-6 py-4 flex items-center justify-between">
        <span
          className="font-mono text-accent text-xl font-bold tracking-widest cursor-pointer"
          onClick={() => router.push('/')}
        >
          TABS
        </span>
        <div className="flex items-center gap-4">
          <span className="font-mono text-muted text-sm hidden sm:block">
            {truncateWallet(publicKey!.toBase58())}
          </span>
          <button
            onClick={() => disconnect()}
            className="font-mono text-xs text-muted border border-border px-3 py-2 hover:border-accent/40 hover:text-white transition-colors"
          >
            DISCONNECT
          </button>
        </div>
      </nav>

      <main className="max-w-5xl mx-auto px-6 py-10">
        {/* Header row */}
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="font-mono text-2xl font-bold text-white mb-1">
              Payment Links
            </h1>
            <p className="text-muted text-sm">
              {links.length} link{links.length !== 1 ? 's' : ''} created
            </p>
          </div>
          <button
            onClick={() => router.push('/dashboard/new')}
            className="font-mono text-sm font-bold bg-accent text-black px-5 py-3 hover:bg-accent-dim transition-colors"
          >
            + NEW LINK
          </button>
        </div>

        {/* Content */}
        {loading ? (
          <div className="text-muted font-mono text-sm animate-pulse">
            Loading...
          </div>
        ) : links.length === 0 ? (
          <div className="border border-border bg-surface p-16 text-center">
            <p className="font-mono text-3xl mb-4">⚡</p>
            <p className="font-mono text-white font-bold mb-2">
              No payment links yet
            </p>
            <p className="text-muted text-sm mb-6">
              Create your first link and start getting paid in USDC.
            </p>
            <button
              onClick={() => router.push('/dashboard/new')}
              className="font-mono text-sm font-bold bg-accent text-black px-6 py-3 hover:bg-accent-dim transition-colors"
            >
              CREATE YOUR FIRST LINK
            </button>
          </div>
        ) : (
          <div className="space-y-px">
            {/* Table header */}
            <div className="hidden sm:grid grid-cols-[1fr_120px_160px_80px_80px] gap-4 px-4 py-2 border border-border bg-surface/50">
              {['TITLE', 'AMOUNT', 'URL', 'PAYMENTS', 'ACTIVE'].map((h) => (
                <span key={h} className="font-mono text-muted text-xs tracking-widest">
                  {h}
                </span>
              ))}
            </div>

            {links.map((link) => (
              <div
                key={link.id}
                className="border border-border bg-surface hover:shadow-glow transition-shadow p-4 grid sm:grid-cols-[1fr_120px_160px_80px_80px] gap-4 items-center"
              >
                {/* Title */}
                <div>
                  <p className="font-mono text-white font-bold text-sm truncate">
                    {link.title}
                  </p>
                  {link.description && (
                    <p className="text-muted text-xs mt-0.5 truncate">
                      {link.description}
                    </p>
                  )}
                  <p className="text-muted text-xs mt-1 font-mono sm:hidden">
                    {link.amount_usdc} USDC
                  </p>
                </div>

                {/* Amount */}
                <div className="hidden sm:block">
                  <span className="font-mono text-accent font-bold">
                    {formatUSDC(link.amount_usdc)}
                  </span>
                  <span className="text-muted text-xs ml-1">USDC</span>
                </div>

                {/* Copy URL */}
                <button
                  onClick={() => copyLink(link.slug)}
                  className="font-mono text-xs text-muted border border-border px-3 py-1.5 hover:border-accent/40 hover:text-accent transition-colors text-left w-full sm:w-auto flex items-center gap-2"
                >
                  <span className="truncate max-w-[100px] hidden sm:block">
                    /pay/{link.slug}
                  </span>
                  <span className="sm:hidden">COPY LINK</span>
                  <span className="ml-auto">
                    {copiedSlug === link.slug ? '✓' : '⧉'}
                  </span>
                </button>

                {/* Payment stats */}
                <div className="text-center hidden sm:block">
                  <p className="font-mono text-white text-sm">
                    {link.payment_count ?? 0}
                  </p>
                  <p className="text-muted text-xs">
                    {formatUSDC(link.total_received ?? 0)} USDC
                  </p>
                </div>

                {/* Toggle */}
                <div className="flex justify-end sm:justify-center">
                  <button
                    onClick={() => toggleActive(link)}
                    disabled={togglingId === link.id}
                    className={`w-10 h-6 relative transition-colors ${
                      link.is_active ? 'bg-accent' : 'bg-border'
                    }`}
                  >
                    <span
                      className={`absolute top-1 w-4 h-4 bg-black transition-all ${
                        link.is_active ? 'left-5' : 'left-1'
                      }`}
                    />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
