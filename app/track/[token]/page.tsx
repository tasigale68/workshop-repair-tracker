import TrackClient from "@/components/TrackClient";

export default async function TrackPage({ params }: PageProps<"/track/[token]">) {
  const { token } = await params;
  return <TrackClient token={token} />;
}
