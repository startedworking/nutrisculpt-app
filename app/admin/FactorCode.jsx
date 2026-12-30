export default function FactorCode({ id, recovery = false, label = "Authenticator code" }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium text-slate-200">
        {recovery ? "Recovery code" : label}
      </label>
      <input id={id} name="code" required autoComplete="one-time-code" autoCapitalize="none"
        spellCheck={false} type={recovery ? "password" : "text"} inputMode={recovery ? "text" : "numeric"}
        maxLength={recovery ? 64 : 6} pattern={recovery ? undefined : "[0-9]{6}"}
        className="min-h-11 w-full min-w-0 rounded-lg border border-slate-500 bg-slate-900 px-3 py-2 font-mono text-white focus:outline-none focus:ring-2 focus:ring-sky-400" />
    </div>
  );
}
