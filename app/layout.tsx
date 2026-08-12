import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "部落换卡局 · Clash Card Matchmaker",
  description: "部落冲突集卡活动的双向卡牌交换匹配工具",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN">
      <head>
        <meta name="theme-color" content="#111819" />
        <link rel="stylesheet" href="/styles.css" />
        <script type="module" src="/app.js" defer />
      </head>
      <body>{children}</body>
    </html>
  );
}
