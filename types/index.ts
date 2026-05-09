export interface Merchant {
  id: string;
  wallet_address: string;
  created_at: string;
}

export interface PaymentLink {
  id: string;
  merchant_id: string;
  slug: string;
  title: string;
  description: string | null;
  amount_usdc: number;
  currency_display: string;
  is_active: boolean;
  created_at: string;
  payment_count?: number;
  total_received?: number;
}

export interface Payment {
  id: string;
  link_id: string;
  payer_wallet: string;
  tx_signature: string;
  amount_usdc: number;
  paid_at: string;
}
