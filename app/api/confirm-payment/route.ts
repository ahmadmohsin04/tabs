import { NextRequest, NextResponse } from 'next/server';
import { Connection } from '@solana/web3.js';
import { createClient } from '@supabase/supabase-js';

const RPC_URL =
  process.env.NEXT_PUBLIC_SOLANA_RPC_URL || 'https://api.devnet.solana.com';
const USDC_MINT =
  process.env.NEXT_PUBLIC_USDC_MINT ||
  '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU';

function getSupabase() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
}

/** Retry getParsedTransaction up to `attempts` times with a delay.
 *  The RPC sometimes hasn't indexed a tx yet even after confirmTransaction. */
async function fetchParsedTx(
  connection: Connection,
  signature: string,
  attempts = 5,
  delayMs = 1500
) {
  for (let i = 0; i < attempts; i++) {
    const tx = await connection.getParsedTransaction(signature, {
      maxSupportedTransactionVersion: 0,
      commitment: 'confirmed',
    });
    if (tx) return tx;
    if (i < attempts - 1) {
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
  return null;
}

export async function POST(req: NextRequest) {
  try {
    const { txSignature, linkId, payerWallet } = await req.json();

    if (!txSignature || !linkId || !payerWallet) {
      return NextResponse.json(
        { error: 'Missing required fields' },
        { status: 400 }
      );
    }

    const supabase = getSupabase();

    // Fetch payment link from DB
    const { data: link, error: linkErr } = await supabase
      .from('payment_links')
      .select('*, merchants(wallet_address)')
      .eq('id', linkId)
      .single();

    if (linkErr || !link) {
      return NextResponse.json({ error: 'Link not found' }, { status: 404 });
    }

    if (!link.is_active) {
      return NextResponse.json(
        { error: 'Payment link is inactive' },
        { status: 400 }
      );
    }

    // Idempotency: skip if already recorded
    const { data: existing } = await supabase
      .from('payments')
      .select('id')
      .eq('tx_signature', txSignature)
      .single();

    if (existing) {
      return NextResponse.json({ success: true, duplicate: true });
    }

    // Verify on-chain — retry because RPC may not have indexed it yet
    const connection = new Connection(RPC_URL, 'confirmed');
    const tx = await fetchParsedTx(connection, txSignature);

    if (!tx) {
      return NextResponse.json(
        { error: 'Transaction not found on-chain after retries. Please contact support with your tx signature.' },
        { status: 400 }
      );
    }

    if (tx.meta?.err) {
      return NextResponse.json(
        { error: 'Transaction failed on-chain.' },
        { status: 400 }
      );
    }

    const recipientAddress = (link.merchants as { wallet_address: string }).wallet_address;
    const expectedAmount = Number(link.amount_usdc);

    // Scan token balance deltas to verify recipient received the correct USDC amount
    let verified = false;
    const postBalances = tx.meta?.postTokenBalances ?? [];
    const preBalances = tx.meta?.preTokenBalances ?? [];

    for (const post of postBalances) {
      if (post.mint !== USDC_MINT || post.owner !== recipientAddress) continue;

      const pre = preBalances.find(
        (p) => p.accountIndex === post.accountIndex
      );
      const preAmount = Number(pre?.uiTokenAmount.uiAmount ?? 0);
      const postAmount = Number(post.uiTokenAmount.uiAmount ?? 0);
      const delta = postAmount - preAmount;

      // Allow 0.001 USDC tolerance (rounding in uiAmount)
      if (Math.abs(delta - expectedAmount) < 0.001) {
        verified = true;
        break;
      }
    }

    if (!verified) {
      return NextResponse.json(
        { error: 'Transaction verification failed: amount or recipient mismatch.' },
        { status: 400 }
      );
    }

    // Write payment record
    const { error: insertErr } = await supabase.from('payments').insert({
      link_id: linkId,
      payer_wallet: payerWallet,
      tx_signature: txSignature,
      amount_usdc: expectedAmount,
      paid_at: new Date().toISOString(),
    });

    if (insertErr) {
      console.error('Insert error:', insertErr);
      return NextResponse.json(
        { error: 'Failed to record payment' },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('confirm-payment error:', err);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
