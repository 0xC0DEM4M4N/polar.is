"use client";

import { useState, useEffect, useId } from "react";
import { useToast } from "@/components/ui/toast";
import { useTranslations } from "next-intl";
import { useAuth } from "@/components/providers/auth-provider";
import { GoalForm } from "@/components/goals/goal-form";
import { WeeklyEmailForm } from "@/components/email/weekly-email-form";
import { ImportCard } from "@/components/import/import-card";
import { Avatar, AVATAR_PRESETS } from "@/components/ui/avatar";
import type { UserProfile } from "@/types/profile";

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
      <WeeklyEmailForm />
      <ImportCard />
      <AccountCard />
    </div>
  );
}

function ProfileForm() {
  const { profile, refreshProfile } = useAuth();
  const t = useTranslations("dashboard.settings");
  const ids = useId();
  const [name, setName] = useState(profile?.name || "");
  const [avatar, setAvatar] = useState(profile?.avatar || "initial");
  const [colorFrom, setColorFrom] = useState(profile?.colorFrom || "#C6F432");
  const [colorTo, setColorTo] = useState(profile?.colorTo || "#1D9E75");
  const [saving, setSaving] = useState(false);
  const toast = useToast();

  // The profile arrives after the first render (the /api/auth/status check
  // hasn't resolved yet at mount), so the useState initialisers above miss
  // it. Sync the fields once it loads rather than leaving them on defaults.
  useEffect(() => {
    if (!profile) return;
    setName(profile.name || "");
    setAvatar(profile.avatar || "initial");
    setColorFrom(profile.colorFrom || "#C6F432");
    setColorTo(profile.colorTo || "#1D9E75");
  }, [profile]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/auth/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, avatar, colorFrom, colorTo }),
      });
      if (!res.ok) throw new Error("Failed to save");
      await refreshProfile();
      toast({ text: t("saved") });
    } catch {
      toast({ text: t("saveFailed"), tone: "error" });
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

        <AvatarPicker
          value={avatar}
          onChange={setAvatar}
          profile={{ ...profile, name, colorFrom, colorTo }}
          onUploaded={async () => {
            setAvatar("photo");
            await refreshProfile();
          }}
        />

        <div className="flex gap-6 items-end flex-wrap">
          <div>
            <label htmlFor={`${ids}-from`} className={labelClass} style={{ color: "var(--text-muted)" }}>{t("colorFrom")}</label>
            <input id={`${ids}-from`} type="color" value={colorFrom} onChange={(e) => setColorFrom(e.target.value)} className="w-14 h-10 rounded-lg cursor-pointer" style={field} />
          </div>
          <div>
            <label htmlFor={`${ids}-to`} className={labelClass} style={{ color: "var(--text-muted)" }}>{t("colorTo")}</label>
            <input id={`${ids}-to`} type="color" value={colorTo} onChange={(e) => setColorTo(e.target.value)} className="w-14 h-10 rounded-lg cursor-pointer" style={field} />
          </div>
          <div className="ml-auto">
            <Avatar profile={{ ...profile, name, avatar, colorFrom, colorTo }} size={44} />
          </div>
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

/** Square-crops and shrinks a photo to 256 px in the browser before upload. */
async function resizePhoto(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, 256, 256);
  const webp = canvas.toDataURL("image/webp", 0.85);
  return webp.startsWith("data:image/webp") ? webp : canvas.toDataURL("image/jpeg", 0.85);
}

function AvatarPicker({ value, onChange, profile, onUploaded }: { value: string; onChange: (v: string) => void; profile: Partial<UserProfile>; onUploaded: () => Promise<void> }) {
  const t = useTranslations("dashboard.settings");
  const ids = useId();
  const [uploading, setUploading] = useState(false);
  const toast = useToast();
  const options = ["initial", ...Object.keys(AVATAR_PRESETS).map((k) => `preset:${k}`), ...(profile.photoVersion ? ["photo"] : [])];
  return (
    <fieldset className="m-0 p-0 border-0">
      <legend className={labelClass} style={{ color: "var(--text-muted)" }}>{t("avatar")}</legend>
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t("avatar")}>
        {options.map((o) => (
          <button
            key={o}
            type="button"
            role="radio"
            aria-checked={value === o}
            aria-label={t(`avatarOption.${o === "initial" || o === "photo" ? o : o.slice(7)}`)}
            onClick={() => onChange(o)}
            className="rounded-full p-0.5 cursor-pointer"
            style={{ outline: value === o ? "2.5px solid var(--accent-text)" : "2.5px solid transparent", outlineOffset: 1 }}
          >
            <Avatar profile={{ ...profile, avatar: o }} size={40} />
          </button>
        ))}
      </div>
      <div className="mt-3 flex items-center gap-3 flex-wrap">
        <label htmlFor={`${ids}-photo`} className="press inline-flex items-center min-h-[40px] px-4 rounded-full text-[13px] font-semibold cursor-pointer" style={{ border: "1px solid var(--border)", color: "var(--text)" }}>
          {uploading ? t("uploading") : t("uploadPhoto")}
        </label>
        <input
          id={`${ids}-photo`}
          type="file"
          accept="image/*"
          className="sr-only"
          disabled={uploading}
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            setUploading(true);
            try {
              const dataUrl = await resizePhoto(file);
              const r = await fetch("/api/auth/avatar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ dataUrl }) });
              if (!r.ok) throw new Error();
              await onUploaded();
              toast({ text: t("photoUploaded") });
            } catch {
              toast({ text: t("uploadFailed"), tone: "error" });
            } finally {
              setUploading(false);
            }
          }}
        />
        <span className="text-[12px]" style={{ color: "var(--text-muted)" }}>{t("photoHint")}</span>
      </div>
    </fieldset>
  );
}
