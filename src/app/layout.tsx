import type { Metadata } from "next";
import { ThemeProvider } from "@/components/ThemeProvider";
import "@/styles/globals.css";

export const metadata: Metadata = {
  title: "Study Tracker",
  description:
    "Focused study tracker for topics, lessons, daily streaks, and progress.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="relative min-h-screen overflow-x-hidden">
        {/* Layer 1: Calm background with max 2 soft blurred shapes */}
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
        >
          <div
            className="absolute -top-24 -left-24 h-80 w-80 rounded-full blur-3xl"
            style={{ backgroundColor: "var(--bg-orb-1)" }}
          />
          <div
            className="absolute right-0 bottom-0 h-96 w-96 rounded-full blur-3xl"
            style={{ backgroundColor: "var(--bg-orb-2)" }}
          />
        </div>

        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}

