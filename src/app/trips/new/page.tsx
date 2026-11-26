import { NewTripForm } from './NewTripForm';

export default function NewTripPage() {
  return (
    <main className="mx-auto max-w-3xl space-y-4 p-4">
      <h1 className="text-xl font-semibold">Tạo chuyến</h1>
      <NewTripForm />
    </main>
  );
}
