"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { LogOut } from "lucide-react";
import type { PublicUser } from "@/types";
import { AuthModal } from "@/components/AuthModal";

interface MeResponse {
  user: PublicUser | null;
  gameCount: number;
  integrations: {
    steamApi: boolean;
    epicOAuth: boolean;
    googleOAuth: boolean;
    firebaseAuth: boolean;
    geminiAi: boolean;
  };
}

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const [me, setMe] = useState<MeResponse | null>(null);
  const [switching, setSwitching] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<
    "login" | "register" | null
  >(null);

  const fetchMe = async () => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as MeResponse;
        setMe(data);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    void fetchMe();
    const onAuthChange = () => void fetchMe();
    const onOpenAuth = () => setAuthModalMode("login");
    window.addEventListener("sc-auth-changed", onAuthChange);
    window.addEventListener("sc-open-auth-modal", onOpenAuth);
    return () => {
      window.removeEventListener("sc-auth-changed", onAuthChange);
      window.removeEventListener("sc-open-auth-modal", onOpenAuth);
    };
  }, [pathname]);

  const handleDemoSwitch = async (persona: "alex" | "sam") => {
    setSwitching(true);
    try {
      await fetch("/api/auth/demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ persona }),
      });
      await fetchMe();
      router.refresh();
      window.dispatchEvent(new Event("sc-auth-changed"));
    } finally {
      setSwitching(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/auth/me", { method: "DELETE" });
    setMe((prev) => (prev ? { ...prev, user: null, gameCount: 0 } : null));
    router.push("/");
    router.refresh();
    window.dispatchEvent(new Event("sc-auth-changed"));
  };

  const navTab = (href: string, code: string, label: string) => {
    const active =
      href === "/" ? pathname === "/" : pathname?.startsWith(href);
    return (
      <Link
        href={href}
        className={`relative flex h-14 items-center gap-2 border-b-2 px-3 text-xs font-semibold uppercase tracking-widest transition ${
          active
            ? "border-[#D4FF00] text-[#F4F1EA]"
            : "border-transparent text-[#8B9097] hover:text-[#F4F1EA]"
        }`}
      >
        <span className="font-mono text-[10px] text-[#5C626B]">{code}</span>
        <span>{label}</span>
      </Link>
    );
  };

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-[#2B2F36] bg-[#0D0E10]/95 backdrop-blur-sm">
        <div className="h-[2px] w-full bg-[#D4FF00]" />
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-8">
            <Link href="/" className="group flex items-center gap-3">
              <div className="grid h-8 w-8 grid-cols-2 gap-[2px] border border-[#2B2F36] bg-[#15171A] p-1 transition group-hover:border-[#D4FF00]">
                <span className="bg-[#00D2FF]" />
                <span className="bg-[#2B2F36]" />
                <span className="bg-[#2B2F36]" />
                <span className="bg-[#FF4D2E]" />
              </div>
              <div className="leading-none">
                <span className="font-display block text-2xl font-extrabold uppercase tracking-wider text-[#F4F1EA]">
                  BINGOUT
                </span>
                <span className="font-mono text-[9px] uppercase tracking-[0.2em] text-[#7D828A]">
                  STEAM × EPIC ARENA
                </span>
              </div>
            </Link>

            <nav className="hidden items-center gap-1 md:flex">
              {navTab("/", "01", "Hub")}
              {navTab("/library", "02", "Library")}
              {navTab("/lobby/new", "03", "New Match")}
            </nav>
          </div>

          <div className="flex items-center gap-2.5">
            {me?.integrations.geminiAi && (
              <span className="hidden border border-[#2B2F36] bg-[#15171A] px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-[#D4FF00] sm:inline-block">
                ● AI ENGINE
              </span>
            )}

            {me?.user ? (
              <div className="flex items-center gap-2">
                {(me.user.id === "demo-player-alex" ||
                  me.user.id === "demo-player-sam") && (
                  <div className="hidden items-center border border-[#2B2F36] bg-[#15171A] p-0.5 font-mono text-[11px] sm:flex">
                    <button
                      type="button"
                      disabled={switching}
                      onClick={() => handleDemoSwitch("alex")}
                      className={`px-2 py-1 font-bold uppercase transition ${
                        me.user.id === "demo-player-alex"
                          ? "bg-[#00D2FF] text-[#0D0E10]"
                          : "text-[#8B9097] hover:text-[#F4F1EA]"
                      }`}
                      title="Switch to Demo Player 1 (Alex)"
                    >
                      P1:Alex
                    </button>
                    <button
                      type="button"
                      disabled={switching}
                      onClick={() => handleDemoSwitch("sam")}
                      className={`px-2 py-1 font-bold uppercase transition ${
                        me.user.id === "demo-player-sam"
                          ? "bg-[#FF4D2E] text-[#0D0E10]"
                          : "text-[#8B9097] hover:text-[#F4F1EA]"
                      }`}
                      title="Switch to Demo Player 2 (Sam)"
                    >
                      P2:Sam
                    </button>
                  </div>
                )}

                <Link
                  href="/library"
                  className="flex items-center gap-2 border border-[#2B2F36] bg-[#15171A] px-3 py-1.5 text-xs font-semibold text-[#F4F1EA] transition hover:border-[#D4FF00]"
                >
                  <span className="h-2 w-2 bg-[#D4FF00]" />
                  <span className="max-w-[120px] truncate">
                    {me.user.displayName}
                  </span>
                  <span className="border-l border-[#2B2F36] pl-2 font-mono text-[11px] text-[#9A9E9C]">
                    {me.gameCount}G
                  </span>
                </Link>

                <button
                  type="button"
                  onClick={handleLogout}
                  title="Sign out"
                  className="border border-[#2B2F36] bg-[#15171A] p-2 text-[#8B9097] transition hover:border-[#FF4D2E] hover:text-[#FF4D2E]"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAuthModalMode("login")}
                  className="border border-[#2B2F36] bg-[#15171A] px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider text-[#F4F1EA] transition hover:border-[#F4F1EA]"
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => setAuthModalMode("register")}
                  className="bg-[#D4FF00] px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider text-[#0D0E10] transition hover:bg-[#e1ff4d]"
                >
                  Sign Up
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {authModalMode && (
        <AuthModal
          initialMode={authModalMode}
          googleEnabled={Boolean(me?.integrations.googleOAuth)}
          firebaseEnabled={Boolean(me?.integrations.firebaseAuth)}
          onClose={() => setAuthModalMode(null)}
          onSuccess={() => {
            void fetchMe();
            router.refresh();
          }}
        />
      )}
    </>
  );
}
