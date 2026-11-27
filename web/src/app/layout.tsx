import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "NeoRemit",
  description: "A Base Sepolia remittance corridor simulation.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
