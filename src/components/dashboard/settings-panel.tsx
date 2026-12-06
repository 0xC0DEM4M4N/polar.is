"use client";

import { useState, useEffect, useId } from "react";
import { useTranslations } from "next-intl";
import { useAuth } from "@/components/providers/auth-provider";
import { GoalForm } from "@/components/goals/goal-form";

const card = { background: "var(--surface)", border: "1px solid var(--border)" };
const field = { background: "var(--surface-light)", border: "1px solid var(--border)", color: "var(--text)" };
const labelClass = "text-[11px] tracking-widest uppercase block mb-1.5";

/** Account → Settings: profile appearance, plus connection and data controls. */
export function SettingsSection() {
  const { isLoggedIn, isDemo } = useAuth();
  const t = useTranslations("dashboard.settings");

  if (!isLoggedIn) {
    return (
      <div className="grid gap-5 max-w-[680px]">
        {isDemo && <GoalForm />}
        <div className="rounded-2xl p-8" style={card}>
          <p className="text-sm m-0" style={{ color: "var(--text-dim)" }}>
            {isDemo ? t("demoUnavailable") : t("signInRequired")}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-5 max-w-[680px]">
      <GoalForm />
      <ProfileForm />
      <AccountCard />
    </div>
  );
}

function ProfileForm() {
  const { profile, refreshProfile } = useAuth();
  const t = useTranslations("dashboard.settings");
  const ids = useId();
  const [name, setName] = useState(profile?.name || "");
  const [avatar, setAvatar] = useState(profile?.avatar || "🧑");
  const [colorFrom, setColorFrom] = useState(profile?.colorFrom || "#C6F432");
  const [colorTo, setColorTo] = useState(profile?.colorTo || "#1D9E75");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  // The profile arrives after the first render (the /api/auth/status check
  // hasn't resolved yet at mount), so the useState initialisers above miss
  // it. Sync the fields once it loads rather than leaving them on defaults.
  useEffect(() => {
    if (!profile) return;
    setName(profile.name || "");
    setAvatar(profile.avatar || "🧑");
    setColorFrom(profile.colorFrom || "#C6F432");
    setColorTo(profile.colorTo || "#1D9E75");
  }, [profile]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setSaved(false);
    try {
      const res = await fetch("/api/auth/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, avatar, colorFrom, colorTo }),
      });
      if (!res.ok) throw new Error("Failed to save");
      await refreshProfile();
      setSaved(true);
    } catch {
      setError(t("saveFailed"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <section aria-labelledby={`${ids}-profile`} className="rounded-2xl p-6 sm:p-8" style={card}>
      <h2 id={`${ids}-profile`} className="font-display text-lg font-bold mb-1" style={{ color: "var(--text)" }}>
        {t("profile")}
      </h2>
      <p className="text-[13px] mb-6" style={{ color: "var(--text-dim)" }}>{t("profileHint")}</p>

      <form onSubmit={handleSave} className="space-y-5">
        <div>
          <label htmlFor={`${ids}-name`} className={labelClass} style={{ color: "var(--text-muted)" }}>{t("name")}</label>
          <input
            id={`${ids}-name`}
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={50}
            autoComplete="nickname"
            className="w-full rounded-lg px-3 py-2 text-sm"
            style={field}
          />
        </div>

        <div>
          <label htmlFor={`${ids}-avatar`} className={labelClass} style={{ color: "var(--text-muted)" }}>{t("avatar")}</label>
          <input
            id={`${ids}-avatar`}
            type="text"
            value={avatar}
            onChange={(e) => setAvatar(e.target.value)}
            maxLength={8}
            className="w-20 rounded-lg px-3 py-2 text-lg text-center"
            style={field}
          />
        </div>

        <div className="flex gap-6 items-end flex-wrap">
          <div>
            <label htmlFor={`${ids}-from`} className={labelClass} style={{ color: "var(--text-muted)" }}>{t("colorFrom")}</label>
            <input id={`${ids}-from`} type="color" value={colorFrom} onChange={(e) => setColorFrom(e.target.value)} className="w-14 h-10 rounded-lg cursor-pointer" style={field} />
          </div>
          <div>
            <label htmlFor={`${ids}-to`} className={labelClass} style={{ color: "var(--text-muted)" }}>{t("colorTo")}</label>
            <input id={`${ids}-to`} type="color" value={colorTo} onChange={(e) => setColorTo(e.target.value)} className="w-14 h-10 rounded-lg cursor-pointer" style={field} />
          </div>
          <div
            aria-hidden="true"
            className="ml-auto w-10 h-10 rounded-full flex items-center justify-center font-display text-sm font-bold text-dark"
            style={{ background: `linear-gradient(135deg, ${colorFrom}, ${colorTo})` }}
          >
            {name.charAt(0).toUpperCase() || "P"}
          </div>
        </div>

        <div aria-live="polite">
          {error && (
            <div className="rounded-lg px-4 py-3 text-xs" style={{ background: "var(--error-bg)", border: "1px solid var(--error-border)", color: "var(--error-text)" }}>
              {error}
            </div>
          )}
          {saved && (
            <div className="rounded-lg px-4 py-3 text-xs" style={{ background: "rgba(93,202,165,0.12)", border: "1px solid rgba(93,202,165,0.3)", color: "var(--accent-text)" }}>
              {t("saved")}
            </div>
          )}
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="press bg-mint text-dark text-sm font-medium px-5 min-h-[44px] rounded-full hover:brightness-110 cursor-pointer"
            style={{ opacity: saving ? 0.6 : 1 }}
          >
            {saving ? t("saving") : t("save")}
          </button>
        </div>
      </form>
    </section>
  );
}

function AccountCard() {
  const { logout, deleteAccount } = useAuth();
  const t = useTranslations("dashboard.settings");
  const ids = useId();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const outline = { color: "var(--text-dim)", border: "1px solid var(--border)", background: "transparent" };

  return (
    <section aria-labelledby={`${ids}-account`} className="rounded-2xl p-6 sm:p-8" style={card}>
      <h2 id={`${ids}-account`} className="font-display text-lg font-bold mb-1" style={{ color: "var(--text)" }}>
        {t("account")}
      </h2>
      <p className="text-[13px] mb-6" style={{ color: "var(--text-dim)" }}>{t("accountHint")}</p>

      <div className="flex flex-wrap gap-3 items-center">
        <button type="button" onClick={() => logout()} className="press text-sm px-5 min-h-[44px] rounded-full cursor-pointer" style={outline}>
          {t("disconnect")}
        </button>

        {!confirmDelete ? (
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="press text-sm px-5 min-h-[44px] rounded-full cursor-pointer"
            style={{ color: "var(--error-text)", border: "1px solid var(--error-border)", background: "transparent" }}
          >
            {t("deleteData")}
          </button>
        ) : (
          <div role="alert" className="w-full rounded-xl p-4" style={{ background: "var(--error-bg)", border: "1px solid var(--error-border)" }}>
            <p className="text-[13px] mb-3" style={{ color: "var(--text)" }}>{t("deleteConfirm")}</p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => deleteAccount()}
                className="press text-sm px-5 min-h-[44px] rounded-full cursor-pointer font-medium"
                style={{ color: "#fff", background: "#b91c1c", border: "1px solid #b91c1c" }}
              >
                {t("deleteConfirmButton")}
              </button>
              <button type="button" onClick={() => setConfirmDelete(false)} className="press text-sm px-5 min-h-[44px] rounded-full cursor-pointer" style={outline}>
                {t("cancel")}
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
