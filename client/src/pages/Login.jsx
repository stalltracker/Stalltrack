import { useState } from 'react';
import { supabase } from '../lib/supabase.js';

export default function Login() {
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [step, setStep] = useState('email');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function sendOtp(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    const { error } = await supabase.auth.signInWithOtp({ email });
    setLoading(false);
    if (error) { setError(error.message); return; }
    setStep('otp');
  }

  async function verifyOtp(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    const { error } = await supabase.auth.verifyOtp({ email, token: otp, type: 'email' });
    setLoading(false);
    if (error) setError(error.message);
  }

  return (
    <div className="min-h-screen flex flex-col hero-gradient">
      {/* Top decorative section */}
      <div className="flex-1 flex flex-col items-center justify-center px-6 pt-16 pb-8">
        <div className="w-20 h-20 bg-white/20 backdrop-blur rounded-3xl flex items-center justify-center mb-5 shadow-lg border border-white/30">
          <span className="text-white text-3xl font-bold tracking-tight">ST</span>
        </div>
        <h1 className="text-3xl font-bold text-white tracking-tight">StallTrack</h1>
        <p className="text-blue-200 mt-1.5 text-sm">Track your sales and stock</p>
      </div>

      {/* Form card */}
      <div className="bg-white rounded-t-3xl px-6 pt-8 pb-10 shadow-2xl">
        {step === 'email' ? (
          <form onSubmit={sendOtp} className="space-y-4">
            <div>
              <h2 className="text-xl font-bold text-gray-900 mb-1">Sign in</h2>
              <p className="text-sm text-gray-400 mb-5">We'll send a 6-digit code to your email</p>
              <label className="block text-sm font-semibold text-gray-700 mb-1.5">Email address</label>
              <input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="input"
                required
                autoComplete="email"
                autoFocus
              />
            </div>
            {error && (
              <div className="bg-red-50 border border-red-100 rounded-2xl px-4 py-3">
                <p className="text-red-600 text-sm">{error}</p>
              </div>
            )}
            <button type="submit" className="btn-primary mt-2" disabled={loading}>
              {loading ? 'Sending…' : 'Send code'}
            </button>
          </form>
        ) : (
          <form onSubmit={verifyOtp} className="space-y-4">
            <div>
              <h2 className="text-xl font-bold text-gray-900 mb-1">Enter your code</h2>
              <p className="text-sm text-gray-400 mb-5">Sent to <span className="font-medium text-gray-600">{email}</span></p>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]{6}"
                value={otp}
                onChange={e => setOtp(e.target.value)}
                placeholder="000000"
                className="input text-center text-3xl tracking-[0.5em] font-bold"
                maxLength={6}
                required
                autoComplete="one-time-code"
                autoFocus
              />
            </div>
            {error && (
              <div className="bg-red-50 border border-red-100 rounded-2xl px-4 py-3">
                <p className="text-red-600 text-sm">{error}</p>
              </div>
            )}
            <button type="submit" className="btn-primary" disabled={loading}>
              {loading ? 'Verifying…' : 'Confirm code'}
            </button>
            <button type="button" className="btn-secondary" onClick={() => setStep('email')}>
              Use a different email
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
