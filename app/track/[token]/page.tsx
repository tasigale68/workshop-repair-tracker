import TrackClient from "@/components/TrackClient";
import OpenTracker from "@/components/OpenTracker";

export default async function TrackPage({ params }: PageProps<"/track/[token]">) {
  const { token } = await params;
  return (
    <>
      <OpenTracker token={token} />
      <TrackClient token={token} />
    </>
  );
}
