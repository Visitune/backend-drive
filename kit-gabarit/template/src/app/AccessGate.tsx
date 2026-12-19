import { useState, type FormEvent } from 'react';
import { unlockWithCode } from './accessControl';

export function AccessGate({ onUnlock }: { onUnlock: () => void }) {
  const [code, setCode] = useState('');
  const [error, setError] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (await unlockWithCode(code)) onUnlock();
    else setError(true);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <form onSubmit={submit} className="w-full max-w-xs bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
        <h1 className="text-lg font-bold text-slate-900">Accès réservé</h1>
        <input
          type="password"
          autoFocus
          value={code}
          onChange={(e) => {
            setCode(e.target.value);
            setError(false);
          }}
          placeholder="Code d'accès"
          className="w-full min-h-[44px] px-3 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
        />
        {error && <p className="text-xs text-red-700">Code incorrect.</p>}
        <button className="w-full min-h-[44px] rounded-xl bg-blue-700 text-white text-sm font-semibold">
          Entrer
        </button>
      </form>
    </div>
  );
}
