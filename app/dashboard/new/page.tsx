'use client';

import { useState, useEffect } from 'react';
import { useWallet } from '@solana/wallet-adapter-react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { generateSlug } from '@/lib/utils';

export default function NewPaymentLink() {
  const { publicKey, connected } = useWallet();
  const router = useRouter();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [slug, setSlug] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!connected) router.push('/');
  }, [connected, router]);

  useEffect(() => {
    if (title.trim()) {
      setSlug(generateSlug(title));
    } else {
      setSlug('');
    }
  }, [title]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!title.trim()) return setError('Title is required.');
    const amountNum = parseFloat(amount);
    if (isNaN(amountNum) || amountNum < 0.01)
      return setError('Amount must be at least 0.01 USDC.');
    if (!slug.trim()) return setError('Slug is required.');

    setSubmitting(true);
    try {
      const wallet = publicKey!.toBase58();

      const { data: merchant, error: mErr } = await supabase
        .from('merchants')
        .select('id')
        .eq('wallet_address', wallet)
        .single();

      if (mErr || !merchant) throw new Error('Merchant not found.');

      const { error: insertErr } = await supabase
        .from('payment_links')
        .insert({
          merchant_id: merchant.id,
          slug: slug.trim(),
          title: title.trim(),
          description: description.trim() || null,
          amount_usdc: amountNum,
        });

      if (insertErr) {
        if (insertErr.code === '23505') {
          setError('That slug is already taken. Edit it below.');
        } else {
          throw insertErr;
        }
        setSubmitting(false);
        return;
      }

      router.push('/dashboard?created=1');
    } catch (err: unknown) {
      setError((err as Error).message || 'Something went wrong.');
      setSubmitting(false);
    }
  };

  if (!connected) return null;

  return (
    <div className="min-h-screen bg-bg">
      {/* Nav */}
      <nav className="border-b border-border px-6 py-4 flex items-center gap-4">
        <button
          onClick={() => router.push('/dashboard')}
          className="font-mono text-muted text-sm hover:text-white transition-colors"
        >
          ← BACK
        </button>
        <span className="font-mono text-accent text-xl font-bold tracking-widest">
          TABS
        </span>
      </nav>

      <main className="max-w-xl mx-auto px-6 py-12">
        <h1 className="font-mono text-2xl font-bold text-white mb-2">
          New Payment Link
        </h1>
        <p className="text-muted text-sm mb-8">
          Fill in the details below. Your link will be live instantly.
        </p>

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Title */}
          <div>
            <label className="font-mono text-xs text-muted tracking-widest block mb-2">
              TITLE *
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Indie Hacker Pro Plan"
              className="w-full bg-surface border border-border px-4 py-3 text-white font-sans placeholder:text-muted focus:outline-none focus:border-accent/60 transition-colors"
              required
            />
          </div>

          {/* Description */}
          <div>
            <label className="font-mono text-xs text-muted tracking-widest block mb-2">
              DESCRIPTION (optional)
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What does the customer get? Shown on the checkout page."
              rows={3}
              className="w-full bg-surface border border-border px-4 py-3 text-white font-sans placeholder:text-muted focus:outline-none focus:border-accent/60 transition-colors resize-none"
            />
          </div>

          {/* Amount */}
          <div>
            <label className="font-mono text-xs text-muted tracking-widest block mb-2">
              AMOUNT (USDC) *
            </label>
            <div className="relative">
              <input
                type="number"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                min="0.01"
                step="0.01"
                className="w-full bg-surface border border-border pl-4 pr-16 py-3 text-white font-mono text-lg placeholder:text-muted focus:outline-none focus:border-accent/60 transition-colors"
                required
              />
              <span className="absolute right-4 top-1/2 -translate-y-1/2 font-mono text-muted text-sm">
                USDC
              </span>
            </div>
          </div>

          {/* Slug */}
          <div>
            <label className="font-mono text-xs text-muted tracking-widest block mb-2">
              SLUG (editable)
            </label>
            <div className="flex items-center border border-border bg-surface">
              <span className="font-mono text-muted text-sm px-4 py-3 border-r border-border whitespace-nowrap">
                /pay/
              </span>
              <input
                type="text"
                value={slug}
                onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
                placeholder="auto-generated"
                className="flex-1 bg-transparent px-4 py-3 text-white font-mono text-sm focus:outline-none"
              />
            </div>
            <p className="text-muted text-xs mt-1.5 font-mono">
              {slug
                ? `${typeof window !== 'undefined' ? window.location.origin : ''}/pay/${slug}`
                : 'Fill in title to auto-generate'}
            </p>
          </div>

          {/* Error */}
          {error && (
            <div className="border border-red-500/30 bg-red-500/5 px-4 py-3">
              <p className="text-red-400 font-mono text-sm">{error}</p>
            </div>
          )}

          {/* Submit */}
          <button
            type="submit"
            disabled={submitting}
            className="w-full font-mono text-sm font-bold bg-accent text-black py-4 hover:bg-accent-dim transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {submitting ? 'CREATING...' : 'CREATE PAYMENT LINK'}
          </button>
        </form>
      </main>
    </div>
  );
}
