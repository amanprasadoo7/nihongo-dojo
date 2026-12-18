"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { LlmProvider, LlmProviderStatus } from "@/types/dojo";

const PROVIDERS: { id: LlmProvider; label: string }[] = [
  { id: "gemini", label: "Gemini" },
  { id: "groq", label: "Groq" },
];

export const LLM_PROVIDER_EVENT = "llm-provider-changed";

interface LlmProviderSwitchProps {
  initialStatus?: LlmProviderStatus | null;
  onChanged?: (status: LlmProviderStatus) => void;
}

export function LlmProviderSwitch({
  initialStatus = null,
  onChanged,
}: LlmProviderSwitchProps) {
  const [status, setStatus] = useState<LlmProviderStatus | null>(initialStatus);
  const [switching, setSwitching] = useState(false);

  useEffect(() => {
    if (initialStatus) {
      setStatus(initialStatus);
    } else {
      api.getLlmProvider().then(setStatus).catch(() => {});
    }
  }, [initialStatus]);

  useEffect(() => {
    const handler = (event: Event) => {
      const custom = event as CustomEvent<LlmProviderStatus>;
      if (custom.detail) {
        setStatus(custom.detail);
        onChanged?.(custom.detail);
      }
    };
    window.addEventListener(LLM_PROVIDER_EVENT, handler);
    return () => window.removeEventListener(LLM_PROVIDER_EVENT, handler);
  }, [onChanged]);

  if (!status) return null;

  const handleSelect = async (provider: LlmProvider) => {
    if (switching || provider === status.provider) return;
    setSwitching(true);
    try {
      const updated = await api.setLlmProvider(provider);
      setStatus(updated);
      onChanged?.(updated);
      window.dispatchEvent(
        new CustomEvent<LlmProviderStatus>(LLM_PROVIDER_EVENT, { detail: updated })
      );
    } catch {
      // Keep previous provider if request fails
    } finally {
      setSwitching(false);
    }
  };

  return (
    <div
      className="inline-flex items-center rounded-xl border border-[#E6DFD3] bg-white p-0.5 text-xs"
      role="group"
      aria-label="LLM Provider"
    >
      {PROVIDERS.map(({ id, label }) => {
        const active = status.provider === id;
        const info = status.providers[id];
        const title = info.configured
          ? `${label} (${info.model})`
          : `${label} (${info.model}) — API key not configured in .env`;

        return (
          <button
            key={id}
            type="button"
            disabled={switching}
            onClick={() => handleSelect(id)}
            title={title}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-medium transition-colors ${
              active
                ? info.configured
                  ? "bg-[#3E7B5A] text-white"
                  : "bg-amber-500 text-white"
                : "text-[#6A706C] hover:text-[#1E2421]"
            }`}
          >
            <span>{label}</span>
            {!info.configured && (
              <span
                className="h-1.5 w-1.5 rounded-full bg-amber-200"
                aria-hidden="true"
              />
            )}
          </button>
        );
      })}
    </div>
  );
}
