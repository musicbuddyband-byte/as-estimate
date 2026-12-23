"use client";

/**
 * วางที่: components/FeatureGate.tsx
 * FeatureProvider · useFeatures · FeatureGate · FeatureButton
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ButtonHTMLAttributes,
  type ReactNode,
} from "react";
import { createClient } from "@/lib/supabase";
import {
  loadUserFeatures,
  isFeatureAllowed,
  featureLabel,
  featureKeyForPath,
  type FeatureMap,
} from "@/lib/features";

type FeaturesCtx = {
  loading: boolean;
  features: FeatureMap;
  allowed: (key: string, aliases?: string[]) => boolean;
  blocked: (key: string, aliases?: string[]) => boolean;
  reload: () => Promise<void>;
};

const Ctx = createContext<FeaturesCtx | null>(null);

export function FeatureProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [features, setFeatures] = useState<FeatureMap>({});

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        setFeatures({});
        return;
      }
      const { features: f } = await loadUserFeatures(user.id);
      setFeatures(f);
    } catch {
      setFeatures({});
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const value = useMemo<FeaturesCtx>(
    () => ({
      loading,
      features,
      allowed: (key, aliases = []) => isFeatureAllowed(features, key, aliases),
      blocked: (key, aliases = []) => !isFeatureAllowed(features, key, aliases),
      reload,
    }),
    [loading, features, reload]
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useFeatures(): FeaturesCtx {
  const ctx = useContext(Ctx);
  if (!ctx) {
    return {
      loading: false,
      features: {},
      allowed: () => true,
      blocked: () => false,
      reload: async () => {},
    };
  }
  return ctx;
}

export function FeatureLocked({
  featureKey,
  title,
}: {
  featureKey: string;
  title?: string;
}) {
  return (
    <div className="mx-auto max-w-lg p-6">
      <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-6 space-y-2">
        <p className="text-sm font-semibold text-amber-100">
          {title || "ฟีเจอร์นี้ยังไม่เปิดในแพ็กเกจของคุณ"}
        </p>
        <p className="text-xs text-amber-100/80 leading-relaxed">
          สิทธิ์ <code className="text-amber-50">{featureKey}</code>
          {" · "}
          {featureLabel(featureKey)}
        </p>
        <p className="text-[11px] text-slate-400 leading-relaxed">
          ติดต่อแอดมินแพลตฟอร์มเพื่อเปิดฟีเจอร์ในหน้าจัดการสมาชิก / แพ็กเกจ
        </p>
      </div>
    </div>
  );
}

export function useFeatureAccess(
  featureKey: string,
  aliases: string[] = []
): {
  loading: boolean;
  allowed: boolean | null;
  features: FeatureMap;
} {
  const ctx = useContext(Ctx);
  const [loading, setLoading] = useState(true);
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [features, setFeatures] = useState<FeatureMap>({});

  useEffect(() => {
    if (ctx) {
      setFeatures(ctx.features);
      setAllowed(ctx.allowed(featureKey, aliases));
      setLoading(ctx.loading);
      return;
    }
    let cancelled = false;
    (async () => {
      setLoading(true);
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        if (!cancelled) {
          setAllowed(false);
          setLoading(false);
        }
        return;
      }
      const { features: f } = await loadUserFeatures(user.id);
      if (cancelled) return;
      setFeatures(f);
      setAllowed(isFeatureAllowed(f, featureKey, aliases));
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [featureKey, aliases.join("|"), ctx, ctx?.features, ctx?.loading]);

  return { loading, allowed, features };
}

export default function FeatureGate({
  featureKey,
  aliases = [],
  children,
  title,
  fallback,
}: {
  featureKey: string;
  aliases?: string[];
  children: ReactNode;
  title?: string;
  fallback?: ReactNode;
}) {
  const { loading, allowed } = useFeatureAccess(featureKey, aliases);

  if (loading || allowed === null) {
    return (
      <div className="p-6 text-sm text-slate-400">กำลังตรวจสอบสิทธิ์...</div>
    );
  }
  if (allowed === false) {
    return fallback || <FeatureLocked featureKey={featureKey} title={title} />;
  }
  return <>{children}</>;
}

export function RouteFeatureGate({
  pathname,
  children,
}: {
  pathname: string;
  children: ReactNode;
}) {
  const key = featureKeyForPath(pathname);
  if (!key) return <>{children}</>;
  return <FeatureGate featureKey={key}>{children}</FeatureGate>;
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  featureKey: string;
  aliases?: string[];
  hideWhenLocked?: boolean;
};

export function FeatureButton({
  featureKey,
  aliases = [],
  hideWhenLocked = false,
  children,
  disabled,
  title,
  className = "",
  onClick,
  ...rest
}: BtnProps) {
  const { allowed, loading } = useFeatures();
  const ok = allowed(featureKey, aliases);

  if (hideWhenLocked && !ok) return null;

  return (
    <button
      type="button"
      {...rest}
      disabled={disabled || loading || !ok}
      title={!ok ? `ไม่มีสิทธิ์: ${featureLabel(featureKey)}` : title}
      onClick={(e) => {
        if (!ok) {
          e.preventDefault();
          e.stopPropagation();
          return;
        }
        onClick?.(e);
      }}
      className={`${className} ${!ok ? "opacity-40 cursor-not-allowed" : ""}`}
    >
      {children}
      {!ok && <span className="ml-1 text-[10px] opacity-70">ล็อก</span>}
    </button>
  );
}
