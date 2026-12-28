import OnlineRoomPage from './room';

export default async function RoomPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <OnlineRoomPage code={code.toUpperCase()} />;
}
