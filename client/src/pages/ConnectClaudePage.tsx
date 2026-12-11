import { useEffect, useState } from "react";
import { SparkIcon } from "../components/Badges";
import { useAuth } from "../context/AuthContext";
import { api } from "../lib/api";
import { formatDateTime } from "../lib/format";
import type { McpTokenInfo } from "../lib/types";

const PROMPTS = [
  "[attach a receipt photo] Submit this as an expense for the Acme client visit.",
  "Log ₹840 for an Uber to the airport yesterday, category travel.",
  "What expenses do I still have pending?",
  "Change the amount on request #13 to ₹2,450.",
  "How much have I spent this month?",
];

export function ConnectClaudePage() {
  const { user } = useAuth();
  const [info, setInfo] = useState<McpTokenInfo | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [freshUrl, setFreshUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.getMcpToken().then((d) => {
      setInfo(d.token);
      setLoaded(true);
    });
  }, []);

  async function generate() {
    if (info && !window.confirm("Generate a new link? The current link will stop working immediately.")) return;
    setBusy(true);
    try {
      const d = await api.createMcpToken();
      setFreshUrl(d.mcp_url);
      setInfo(d.token);
      setCopied(false);
    } finally {
      setBusy(false);
    }
  }

  async function revoke() {
    if (!window.confirm("Disconnect Claude? The current link will stop working immediately.")) return;
    await api.revokeMcpToken();
    setInfo(null);
    setFreshUrl(null);
  }

  async function copy() {
    if (!freshUrl) return;
    await navigator.clipboard.writeText(freshUrl);
    setCopied(true);
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Connect Claude</h1>
        <p className="mt-1 text-sm text-slate-500">
          Claude reads receipts and fills in the details using your own Claude plan. SpendSnap stores the request
          and sends it for approval. Claude acts as <strong>{user?.name}</strong> ({user?.role}) and can never
          approve or reject — only a manager can, here.
        </p>
      </div>

      <section className="card p-6">
        <h2 className="font-semibold">1. Your private connector link</h2>
        {!loaded ? (
          <div className="mt-4 h-10 animate-pulse rounded-lg bg-slate-100" />
        ) : freshUrl ? (
          <div className="mt-4 space-y-3">
            <div className="flex gap-2">
              <input readOnly value={freshUrl} className="input font-mono text-xs" onFocus={(e) => e.target.select()} />
              <button className="btn-primary shrink-0" onClick={copy}>
                {copied ? "Copied ✓" : "Copy"}
              </button>
            </div>
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
              Copy it now — for security this link is shown only once. Treat it like a password: anyone with it
              can submit requests as you. You can regenerate or disconnect it at any time.
            </p>
          </div>
        ) : info ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-slate-50 p-4 text-sm">
            <div>
              <div className="font-medium text-emerald-700">● Connected</div>
              <div className="mt-1 text-xs text-slate-500">
                Token {info.hint} · created {formatDateTime(info.created_at)} ·{" "}
                {info.last_used_at ? `last used ${formatDateTime(info.last_used_at)}` : "not used yet"}
              </div>
            </div>
            <div className="flex gap-2">
              <button className="btn-secondary" onClick={generate} disabled={busy}>Regenerate link</button>
              <button className="btn-secondary text-rose-600" onClick={revoke}>Disconnect</button>
            </div>
          </div>
        ) : (
          <div className="mt-4">
            <button className="btn-primary" onClick={generate} disabled={busy}>
              {busy ? "Generating…" : "Generate connector link"}
            </button>
          </div>
        )}
      </section>

      <section className="card p-6">
        <h2 className="font-semibold">2. Add it to Claude</h2>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-slate-700">
          <li>Open Claude (web or desktop) and go to <strong>Customize → Connectors</strong>.</li>
          <li>Click <strong>+ Add</strong> → <strong>Custom</strong> → <strong>Web</strong> (some plans show <strong>Add custom connector</strong>).</li>
          <li>Name it <strong>SpendSnap</strong> and paste the link above as the server URL. Click <strong>Continue</strong>.</li>
          <li>No sign-in is needed — leave OAuth settings empty and click <strong>Add</strong>.</li>
          <li>In a chat, open the <strong>+</strong> menu → <strong>Connectors</strong> and make sure SpendSnap is on.</li>
        </ol>
        <p className="mt-3 text-xs text-slate-500">Free Claude plans allow one custom connector; Pro and above allow more.</p>
      </section>

      <section className="card p-6">
        <h2 className="flex items-center gap-2 font-semibold">
          <SparkIcon className="h-4 w-4 text-orange-500" /> 3. Try these in Claude
        </h2>
        <ul className="mt-3 space-y-2">
          {PROMPTS.map((p) => (
            <li key={p} className="rounded-lg bg-slate-50 px-3 py-2 font-mono text-xs text-slate-700">
              {p}
            </li>
          ))}
        </ul>
        <p className="mt-4 text-xs text-slate-500">
          Available actions: <code>create_request</code>, <code>list_requests</code>, <code>update_request</code>,{" "}
          <code>get_spend_summary</code>.
        </p>
      </section>
    </div>
  );
}
