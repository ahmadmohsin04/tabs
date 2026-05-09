import type { Metadata } from "next";
import "./globals.css";
import SolanaWalletProvider from "@/components/WalletProvider";

export const metadata: Metadata = {
  title: "TABS — Get paid in USDC",
  description:
    "Payment links for SaaS founders in Pakistan, India, Philippines & Nigeria. No Stripe needed.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="bg-bg text-white font-sans">
        <SolanaWalletProvider>{children}</SolanaWalletProvider>
      </body>
    </html>
  );
}
