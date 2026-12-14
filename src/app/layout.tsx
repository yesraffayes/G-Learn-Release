import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "G-Learn — Learn at your own pace",
  description: "A modern learning platform for everyone."
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="id"><body>{children}</body></html>;
}
