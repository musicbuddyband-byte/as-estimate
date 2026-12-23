import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { FeatureProvider } from "@/components/FeatureGate";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Smart Cost Code · SCC",
  description:
    "ระบบถอดปริมาณและประมาณราคาก่อสร้าง — โครงสร้าง สถาปัตย์ ไฟฟ้า สุขาภิบาล · ส่งเข้า BOQ",
  applicationName: "Smart Cost Code",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="th"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col bg-slate-950 text-slate-100">
       <FeatureProvider>
        {children}
        </FeatureProvider>
      </body>
    </html>
  );
}
