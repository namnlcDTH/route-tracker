import { redirect } from 'next/navigation';
import { getOwner } from '@/lib/auth/get-owner';
import { NewTripForm } from './NewTripForm';

export default async function NewTripPage() {
  if (!(await getOwner())) redirect('/login');
  return (
    <main className="mx-auto max-w-3xl space-y-4 p-4">
      <h1 className="text-xl font-semibold">Tạo chuyến</h1>
      <NewTripForm />
    </main>
  );
}
