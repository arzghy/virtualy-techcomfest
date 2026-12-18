import type { Metadata, Viewport } from "next";
import { Bitter, Poppins } from "next/font/google";
import { ThemeProvider } from "@/components/theme-provider";
import { BoutiqueAudioProvider } from "@/components/audio-provider";
import { AuthSessionGuard } from "@/components/auth/AuthSessionGuard";
import { themeInitializationScript } from "@/lib/theme";
import "./globals.css";
import "@/components/virty/virty-avatar.css";

const bitter = Bitter({
  variable: "--font-brand",
  subsets: ["latin"],
  display: "swap",
});

const poppins = Poppins({
  variable: "--font-poppins",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Virtualy · Ruang baru untuk fesyen lokal",
    template: "%s | Virtualy",
  },
  description:
    "Platform toko virtual untuk menemukan dan mengembangkan fesyen UMKM Indonesia.",
  icons: {
    icon: [{ url: "/images/virty/head.webp", type: "image/webp" }],
    shortcut: "/images/virty/head.webp",
    apple: "/images/virty/head.webp",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FFFFFF" },
    { media: "(prefers-color-scheme: dark)", color: "#0D1829" },
  ],
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitializationScript }} />
      </head>
      <body className={`${bitter.variable} ${poppins.variable} font-sans`}>
        <ThemeProvider>
          <BoutiqueAudioProvider>
            <AuthSessionGuard />
            {children}
          </BoutiqueAudioProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
