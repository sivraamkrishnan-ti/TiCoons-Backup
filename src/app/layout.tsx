import "./globals.css";
import { AuthProvider } from "@/lib/auth-context";
import { ToastContextProvider } from "@/lib/toast-context";
import { PostHogProvider } from "../lib/posthog";
import PostHogPageview from "@/components/PostHogPageview";

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="h-full">
      <body className="h-full m-0 p-0">
        <AuthProvider>
          <PostHogProvider>
            <ToastContextProvider>
              <PostHogPageview />
              {children}
            </ToastContextProvider>
          </PostHogProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
