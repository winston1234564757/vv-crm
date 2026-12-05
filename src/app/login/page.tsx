"use client";

import { useState, useRef, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ChevronRight,
  Clock,
  Eye,
  EyeOff,
  Loader2,
  ShieldCheck,
  Trash2,
  UserPlus,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { MobiMarketLogo } from "@/components/shop/MobiMarketLogo";
import { parseError } from "@/lib/utils/errors";
import {
  getKyivDateKey,
  isDesktopUserAgent,
  setDesktopSessionCookie,
} from "@/lib/utils/desktop-session";
import {
  decryptPcProfilePassword,
  getSavedPcProfiles,
  removeSavedPcProfile,
  savePcProfile,
  type SavedPcProfile,
} from "@/lib/utils/pc-profiles";
import type { UserRole } from "@/lib/roles";

const ROLE_LABELS: Record<UserRole, string> = {
  owner: "Власник",
  manager: "Менеджер",
  sales: "Продавець",
  technician: "Технік",
};

const ROLE_AVATAR_STYLES: Record<UserRole, string> = {
  owner: "bg-[#1338BE] text-white shadow-[0_6px_16px_-4px_rgba(19,56,190,0.45)]",
  manager: "bg-[#0B5FFF] text-white shadow-[0_6px_16px_-4px_rgba(11,95,255,0.4)]",
  sales: "bg-[#93C901] text-[#0B1220] shadow-[0_6px_16px_-4px_rgba(147,201,1,0.45)]",
  technician: "bg-[#0B1D6B] text-white shadow-[0_6px_16px_-4px_rgba(11,29,107,0.4)]",
};

const ROLE_BADGE_STYLES: Record<UserRole, string> = {
  owner: "bg-[#EEF3FF] text-[#1338BE]",
  manager: "bg-[#E8F1FF] text-[#0B5FFF]",
  sales: "bg-[#F1F8DC] text-[#3F6212]",
  technician: "bg-[#EDF1FA] text-[#0B1D6B]",
};

function getInitials(fullName: string, email: string): string {
  const clean = fullName.trim();
  if (clean) {
    const parts = clean.split(/\s+/);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return clean.slice(0, 2).toUpperCase();
  }
  return email.slice(0, 2).toUpperCase();
}

const emptySubscribe = () => () => {};

export default function LoginPage() {
  const router = useRouter();
  const supabaseRef = useRef(createClient());
  const supabase = supabaseRef.current;

  const hydrated = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
  const isDesktop = hydrated ? isDesktopUserAgent(navigator.userAgent) : false;
  const shiftEnded = hydrated
    ? new URLSearchParams(window.location.search).get("reason") === "shift_ended"
    : false;

  const [profilesOverride, setProfilesOverride] = useState<SavedPcProfile[] | null>(null);
  const savedProfiles =
    profilesOverride ?? (hydrated && isDesktop ? getSavedPcProfiles() : []);
  const [modeOverride, setModeOverride] = useState<"picker" | "form" | null>(null);
  const mode: "picker" | "form" =
    modeOverride ?? (isDesktop && savedProfiles.length > 0 ? "picker" : "form");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberProfile, setRememberProfile] = useState(true);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [signingInProfileId, setSigningInProfileId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  async function finalizeSignIn(
    userId: string,
    userEmail: string,
    plainPassword: string,
    shouldSaveProfile: boolean
  ) {
    if (isDesktop) {
      setDesktopSessionCookie(getKyivDateKey());

      if (shouldSaveProfile) {
        try {
          const { data: profile } = await supabase
            .from("profiles")
            .select("full_name, role")
            .eq("id", userId)
            .single();

          const fullName = profile?.full_name?.trim() || userEmail.split("@")[0];
          const role = (profile?.role as UserRole) || "sales";

          const updated = await savePcProfile({
            id: userId,
            email: userEmail,
            fullName,
            role,
            password: plainPassword,
          });
          setProfilesOverride(updated);
        } catch {
          // Не блокуємо вхід, якщо не вдалося зберегти локальний профіль
        }
      }
    }

    router.push("/admin");
    router.refresh();
  }

  // Self-registration is deliberately absent. The signup form that used to live
  // here handed anyone who found /login an `authenticated` session, and the
  // handle_new_user trigger assigned them role 'sales' — which the RLS policies
  // trust with full read/write on customers, sales, repairs and devices.
  // Accounts are created by an owner in Supabase; signup is disabled project-wide.
  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");

    const { data, error: authError } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (authError || !data.user) {
      setError(authError ? parseError(authError) : "Не вдалося увійти");
      setLoading(false);
      return;
    }

    await finalizeSignIn(
      data.user.id,
      data.user.email || email,
      password,
      isDesktop && rememberProfile
    );
  }

  async function handleQuickProfileLogin(profile: SavedPcProfile) {
    if (signingInProfileId || loading) return;
    setConfirmDeleteId(null);
    setError("");
    setSigningInProfileId(profile.id);

    try {
      const plainPassword = await decryptPcProfilePassword(profile);
      const { data, error: authError } = await supabase.auth.signInWithPassword({
        email: profile.email,
        password: plainPassword,
      });

      if (authError || !data.user) {
        // Якщо пароль змінився — відкриваємо форму з уже підставленим email
        setEmail(profile.email);
        setPassword("");
        setRememberProfile(true);
        setModeOverride("form");
        setError("Пароль змінився або недійсний. Введіть актуальний пароль для оновлення профілю.");
        setSigningInProfileId(null);
        return;
      }

      await finalizeSignIn(data.user.id, profile.email, plainPassword, true);
    } catch {
      setEmail(profile.email);
      setPassword("");
      setModeOverride("form");
      setError("Не вдалося розшифрувати збережений пароль. Увійдіть вручну.");
      setSigningInProfileId(null);
    }
  }

  function handleDeleteProfile(e: React.MouseEvent, id: string) {
    e.stopPropagation();
    if (confirmDeleteId !== id) {
      setConfirmDeleteId(id);
      return;
    }
    const next = removeSavedPcProfile(id);
    setProfilesOverride(next);
    setConfirmDeleteId(null);
    if (next.length === 0) {
      setModeOverride("form");
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F6F8FC] p-4 sm:p-6">
      <div className="mm-bezel w-full max-w-md">
        <div className="mm-bezel-core p-6 sm:p-8">
          <div className="flex flex-col items-center text-center">
            <MobiMarketLogo size="lg" showDescriptor />
            <span className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#EEF3FF] px-3 py-1 font-display text-[11px] font-bold uppercase tracking-wider text-[#1338BE]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#93C901]" />
              Панель керування CRM
            </span>
          </div>

          {shiftEnded && (
            <div className="mt-5 flex items-center gap-2.5 rounded-[var(--radius-md)] border border-[#1338BE]/20 bg-[#EEF3FF] px-3.5 py-2.5 text-xs font-medium text-[#0B1D6B]">
              <Clock className="h-4 w-4 shrink-0 text-[#1338BE]" />
              <span>
                Зміну завершено о 23:59. Оберіть свій профіль, щоб почати нову.
              </span>
            </div>
          )}

          {!hydrated ? (
            <div className="mt-8 flex justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-[#1338BE]" />
            </div>
          ) : (
            <AnimatePresence mode="popLayout">
              {mode === "picker" && isDesktop && savedProfiles.length > 0 ? (
                <motion.div
                  key="picker"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.18 }}
                  className="mt-6"
                >
                  <div className="mb-4 text-center">
                    <h1 className="text-base font-bold text-ink">
                      Хто сьогодні на зміні?
                    </h1>
                    <p className="mt-0.5 text-xs text-muted">
                      Натисніть на свій профіль для миттєвого входу
                    </p>
                  </div>

                  <div className="space-y-2.5">
                    {savedProfiles.map((profile) => {
                      const isSigningIn = signingInProfileId === profile.id;
                      const isConfirmingDelete = confirmDeleteId === profile.id;

                      return (
                        <div
                          key={profile.id}
                          role="button"
                          tabIndex={0}
                          onClick={() => void handleQuickProfileLogin(profile)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              void handleQuickProfileLogin(profile);
                            }
                          }}
                          className={`group relative flex w-full cursor-pointer items-center gap-3.5 rounded-[var(--radius-lg)] border bg-surface p-3.5 text-left transition-all ${
                            isSigningIn
                              ? "border-[#1338BE] bg-[#EEF3FF]/60 shadow-sm"
                              : "border-border hover:border-[#1338BE]/45 hover:bg-[#F8FAFF] hover:shadow-[0_8px_20px_-10px_rgba(19,56,190,0.25)]"
                          }`}
                        >
                          <div
                            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl font-display text-sm font-bold tracking-wide ${
                              ROLE_AVATAR_STYLES[profile.role] ?? ROLE_AVATAR_STYLES.sales
                            }`}
                          >
                            {getInitials(profile.fullName, profile.email)}
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="truncate text-sm font-bold text-ink">
                                {profile.fullName}
                              </span>
                              <span
                                className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                  ROLE_BADGE_STYLES[profile.role] ?? ROLE_BADGE_STYLES.sales
                                }`}
                              >
                                {ROLE_LABELS[profile.role] ?? profile.role}
                              </span>
                            </div>
                            <p className="mt-0.5 truncate text-xs text-muted">
                              {profile.email}
                            </p>
                          </div>

                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              onClick={(e) => handleDeleteProfile(e, profile.id)}
                              title={
                                isConfirmingDelete
                                  ? "Натисніть ще раз для видалення"
                                  : "Прибрати профіль із цього ПК"
                              }
                              className={`rounded-lg px-2 py-1.5 text-[11px] font-semibold transition-colors ${
                                isConfirmingDelete
                                  ? "bg-danger text-white"
                                  : "text-faint opacity-0 group-hover:opacity-100 hover:bg-danger-subtle hover:text-danger"
                              }`}
                            >
                              {isConfirmingDelete ? (
                                "Видалити?"
                              ) : (
                                <Trash2 className="h-3.5 w-3.5" />
                              )}
                            </button>

                            <div className="flex h-8 w-8 items-center justify-center rounded-full text-muted transition-colors group-hover:bg-[#EEF3FF] group-hover:text-[#1338BE]">
                              {isSigningIn ? (
                                <Loader2 className="h-4 w-4 animate-spin text-[#1338BE]" />
                              ) : (
                                <ChevronRight className="h-4 w-4" />
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {error && (
                    <p className="mt-3 rounded-[var(--radius-md)] border border-danger/25 bg-danger-subtle px-3 py-2 text-center text-xs font-medium text-danger">
                      {error}
                    </p>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setError("");
                      setConfirmDeleteId(null);
                      setEmail("");
                      setPassword("");
                      setModeOverride("form");
                    }}
                    className="mt-4 flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-full border border-border bg-surface px-4 text-xs font-semibold text-ink transition-colors hover:border-[#1338BE]/40 hover:bg-[#EEF3FF]/50"
                  >
                    <UserPlus className="h-3.5 w-3.5 text-[#1338BE]" />
                    Увійти в інший акаунт
                  </button>
                </motion.div>
              ) : (
                <motion.div
                  key="form"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.18 }}
                  className="mt-6"
                >
                  {isDesktop && savedProfiles.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setError("");
                        setModeOverride("picker");
                      }}
                      className="mb-4 inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-[#1338BE] transition-opacity hover:opacity-80"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      До вибору профілю ({savedProfiles.length})
                    </button>
                  )}

                  <form onSubmit={handleSubmit} className="space-y-4">
                    <div>
                      <label htmlFor="email" className="text-xs font-semibold text-muted">
                        Email
                      </label>
                      <input
                        id="email"
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="mt-1.5 w-full rounded-[var(--radius-md)] border border-border bg-surface px-4 py-3 text-base sm:text-sm text-ink placeholder-faint outline-none transition-colors focus:border-accent"
                        placeholder="vlasnyk@vv-crm.com"
                      />
                    </div>

                    <div>
                      <label htmlFor="password" className="text-xs font-semibold text-muted">
                        Пароль
                      </label>
                      <div className="relative mt-1.5">
                        <input
                          id="password"
                          type={showPassword ? "text" : "password"}
                          required
                          minLength={6}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          className="w-full rounded-[var(--radius-md)] border border-border bg-surface py-3 pl-4 pr-11 text-base sm:text-sm text-ink placeholder-faint outline-none transition-colors focus:border-accent"
                          placeholder="••••••"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          tabIndex={-1}
                          className="absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer text-faint transition-colors hover:text-ink"
                          aria-label={showPassword ? "Сховати пароль" : "Показати пароль"}
                        >
                          {showPassword ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    {isDesktop && (
                      <label className="flex cursor-pointer items-center gap-2.5 rounded-[var(--radius-md)] border border-border-subtle bg-[#F8FAFF] px-3.5 py-2.5 text-xs text-ink select-none">
                        <input
                          type="checkbox"
                          checked={rememberProfile}
                          onChange={(e) => setRememberProfile(e.target.checked)}
                          className="h-4 w-4 rounded border-border accent-[#1338BE]"
                        />
                        <ShieldCheck className="h-4 w-4 shrink-0 text-[#1338BE]" />
                        <span>
                          Зберегти профіль для швидкого входу на цьому ПК
                        </span>
                      </label>
                    )}

                    {error && (
                      <p className="rounded-[var(--radius-md)] border border-danger/25 bg-danger-subtle px-3 py-2 text-center text-xs font-medium text-danger">
                        {error}
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={loading}
                      className="btn-press flex h-12 w-full cursor-pointer items-center justify-center rounded-full bg-[#1338BE] px-5 text-sm font-bold text-white shadow-[0_10px_24px_-8px_rgba(19,56,190,0.45)] transition-colors hover:bg-[#0B5FFF] disabled:opacity-50"
                    >
                      {loading ? "Зачекайте..." : "Увійти в CRM"}
                    </button>
                  </form>
                </motion.div>
              )}
            </AnimatePresence>
          )}

          <p className="mt-5 text-center text-xs text-muted">
            Немає доступу? Зверніться до власника — акаунти створює він.
          </p>
        </div>
      </div>
    </div>
  );
}
