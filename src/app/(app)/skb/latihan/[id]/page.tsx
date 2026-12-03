import SkbRunner from "@/components/SkbRunner";

export default async function SkbPracticePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <SkbRunner attemptId={id} />;
}
