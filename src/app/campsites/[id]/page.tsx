import CampSiteDetail from "@/components/CampSiteDetail";

export default async function CampSiteDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <CampSiteDetail campSiteId={id} />;
}
