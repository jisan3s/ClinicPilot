import { LoginForm } from './login-form';

export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="mb-1 text-xl font-semibold">ClinicPilot</h1>
        <p className="mb-6 text-sm text-slate-500">Sign in to manage patient enquiries.</p>
        <LoginForm />
        <p className="mt-6 text-xs text-slate-400">
          Demo only, with synthetic data. Try owner@mintleaf.test / Demo1234!
        </p>
      </div>
    </main>
  );
}