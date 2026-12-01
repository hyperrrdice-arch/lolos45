import Runner from "@/components/Runner";

export default async function PracticeRunPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <Runner attemptId={id} />;
}
