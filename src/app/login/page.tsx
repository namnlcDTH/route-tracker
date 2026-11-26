import { LoginForm } from './LoginForm';

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <main className="mx-auto max-w-sm space-y-4 p-6">
      <h1 className="text-xl font-semibold">Đăng nhập</h1>
      {error && <p className="text-red-700">Link đăng nhập không hợp lệ hoặc đã hết hạn.</p>}
      <LoginForm />
    </main>
  );
}
