"use client";

import { useState } from "react";
import { Lock, Mail, User, X } from "lucide-react";

interface AuthModalProps {
  initialMode?: "login" | "register";
  googleEnabled: boolean;
  firebaseEnabled: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export function AuthModal({
  initialMode = "login",
  googleEnabled,
  firebaseEnabled,
  onClose,
  onSuccess,
}: AuthModalProps) {
  const [mode, setMode] = useState<"login" | "register">(initialMode);
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const endpoint =
        mode === "register" ? "/api/auth/register" : "/api/auth/login";
      const payload =
        mode === "register"
          ? { email, displayName, password }
          : { email, password };
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Authentication failed.");
        return;
      }
      window.dispatchEvent(new Event("sc-auth-changed"));
      onSuccess();
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const handleDemo = async (persona: "alex" | "sam") => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ persona }),
      });
      if (res.ok) {
        window.dispatchEvent(new Event("sc-auth-changed"));
        onSuccess();
        onClose();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleClick = () => {
    if (googleEnabled) {
      window.location.href = "/api/auth/google";
      return;
    }
    if (firebaseEnabled) {
      setError(
        "Firebase client config detected—connect the Firebase Google popup handler or set GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET in .env.local."
      );
      return;
    }
    setError(
      "Google Sign-In is ready once GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET (or Firebase keys) are set in .env.local. Email & Password works right now."
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md border border-[#414752] bg-[#15171A] shadow-[8px_8px_0_#050607]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-1 w-full bg-[#D4FF00]" />
        <div className="flex items-start justify-between border-b border-[#2B2F36] px-6 py-4">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#D4FF00]">
              PLAYER ACCESS // NO STEAM PASSWORD
            </div>
            <h2 className="font-display mt-0.5 text-3xl font-extrabold uppercase text-[#F4F1EA]">
              {mode === "login" ? "Sign In" : "Create Account"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="border border-[#2B2F36] p-1.5 text-[#8B9097] transition hover:border-[#F4F1EA] hover:text-[#F4F1EA]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-6">
          <button
            type="button"
            disabled={busy}
            onClick={handleGoogleClick}
            className="flex w-full items-center justify-center gap-2.5 border border-[#414752] bg-[#F4F1EA] px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-[#0D0E10] transition hover:bg-white disabled:opacity-50"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
              />
            </svg>
            Continue with Google
          </button>

          <div className="flex items-center gap-3">
            <div className="h-[1px] flex-1 bg-[#2B2F36]" />
            <span className="font-mono text-[10px] uppercase tracking-widest text-[#686E77]">
              OR EMAIL
            </span>
            <div className="h-[1px] flex-1 bg-[#2B2F36]" />
          </div>

          <div className="grid grid-cols-2 border border-[#2B2F36] bg-[#0D0E10] p-0.5 text-xs font-bold uppercase tracking-wider">
            <button
              type="button"
              onClick={() => {
                setMode("login");
                setError(null);
              }}
              className={`py-2 transition ${
                mode === "login"
                  ? "bg-[#1C1F24] text-[#D4FF00]"
                  : "text-[#7D828A] hover:text-[#F4F1EA]"
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("register");
                setError(null);
              }}
              className={`py-2 transition ${
                mode === "register"
                  ? "bg-[#1C1F24] text-[#D4FF00]"
                  : "text-[#7D828A] hover:text-[#F4F1EA]"
              }`}
            >
              Register
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            {mode === "register" && (
              <div>
                <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#9A9E9C]">
                  Display Name
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#62676C]" />
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={32}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Your gamertag"
                    className="w-full border border-[#2B2F36] bg-[#0D0E10] py-2.5 pl-9 pr-3 text-sm text-[#F4F1EA] placeholder:text-[#555A62] focus:border-[#D4FF00] focus:outline-none"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#9A9E9C]">
                Email Address
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#62676C]" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full border border-[#2B2F36] bg-[#0D0E10] py-2.5 pl-9 pr-3 text-sm text-[#F4F1EA] placeholder:text-[#555A62] focus:border-[#D4FF00] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[#9A9E9C]">
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#62676C]" />
                <input
                  type="password"
                  required
                  minLength={mode === "register" ? 8 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={
                    mode === "register" ? "Min 8 characters" : "••••••••"
                  }
                  className="w-full border border-[#2B2F36] bg-[#0D0E10] py-2.5 pl-9 pr-3 text-sm text-[#F4F1EA] placeholder:text-[#555A62] focus:border-[#D4FF00] focus:outline-none"
                />
              </div>
            </div>

            {error && (
              <div className="border border-[#FF2A55] bg-[#FF2A55]/10 px-3 py-2 text-xs text-[#ffb3c1]">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full bg-[#D4FF00] py-2.5 text-xs font-extrabold uppercase tracking-widest text-[#0D0E10] shadow-[3px_3px_0_#050607] transition hover:bg-[#e1ff4d] disabled:opacity-50"
            >
              {busy
                ? "WORKING..."
                : mode === "register"
                ? "Create Account →"
                : "Sign In →"}
            </button>
          </form>

          <div className="border-t border-[#2B2F36] pt-3">
            <div className="mb-2 font-mono text-[10px] uppercase tracking-wider text-[#7D828A]">
              Quick Local Demo (Pre-Loaded Steam × Epic Overlap)
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => handleDemo("alex")}
                className="border border-[#00D2FF]/50 bg-[#00D2FF]/10 py-2 font-mono text-xs font-bold uppercase text-[#00D2FF] transition hover:bg-[#00D2FF] hover:text-[#0D0E10]"
              >
                P1: Alex
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleDemo("sam")}
                className="border border-[#FF4D2E]/50 bg-[#FF4D2E]/10 py-2 font-mono text-xs font-bold uppercase text-[#FF4D2E] transition hover:bg-[#FF4D2E] hover:text-[#0D0E10]"
              >
                P2: Sam
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
