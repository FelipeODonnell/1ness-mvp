import { AlertCircle, ArrowRight, Lock, ShieldCheck } from "lucide-react";
import { useState, type FormEvent } from "react";
import { api, setStoredAccessCode } from "../api.ts";

export function AccessGate({ onUnlocked }: { onUnlocked: () => void }) {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!code.trim()) {
      setError("Please enter the access code.");
      return;
    }
    try {
      setSubmitting(true);
      setError(null);
      await api.verifyAccessCode(code.trim());
      setStoredAccessCode(code.trim());
      onUnlocked();
    } catch (err: any) {
      setError(err?.message ?? "Invalid access code.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="min-h-screen flex items-center justify-center p-4"
      style={{
        background: "radial-gradient(circle at 20% 20%, #1E3256 0%, #101C33 60%, #09101D 100%)",
      }}
    >
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden">
        {/* Top Navy Header */}
        <div className="bg-[#16243E] px-6 py-5 border-b border-slate-700 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-white text-[#16243E] font-extrabold text-base flex items-center justify-center tracking-tight shadow-xs">
              1N
            </div>
            <div>
              <div className="text-lg font-bold text-white leading-tight">1ness</div>
              <div className="text-[11px] text-slate-300">
                OTC Derivatives Post-Trade Platform
              </div>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/10 border border-white/20 text-[10px] font-bold uppercase tracking-wider text-amber-300">
            <Lock className="w-3 h-3" /> Restricted
          </span>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          <div>
            <h1 className="text-lg font-bold text-[#16243E]">Private Demo Access</h1>
            <p className="text-xs text-slate-600 mt-1 leading-relaxed">
              Enter your authorized access code to launch the 1ness OTC derivatives post-trade workspace.
            </p>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="access-code-input" className="block text-xs font-bold text-[#16243E]">
              Access Code
            </label>
            <input
              id="access-code-input"
              type="password"
              inputMode="numeric"
              autoComplete="off"
              autoFocus
              value={code}
              onChange={(e) => {
                setCode(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Enter access code"
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm font-semibold tracking-widest text-[#16243E] focus:outline-none focus:ring-2 focus:ring-[#16243E]"
            />
          </div>

          {error && (
            <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs font-medium text-rose-800 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#16243E] hover:bg-[#243B5E] text-white text-sm font-bold transition disabled:opacity-50 cursor-pointer"
          >
            <span>{submitting ? "Verifying..." : "Enter Platform"}</span>
            <ArrowRight className="w-4 h-4" />
          </button>

          <div className="pt-3 border-t border-slate-200 flex items-center gap-2 text-[11px] text-slate-500">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Session-protected environment • Bilateral data &amp; credit caps isolated per role</span>
          </div>
        </form>
      </div>
    </div>
  );
}
