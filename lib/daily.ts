import { dailyJoinAvailableAt } from "@/lib/daily-time";

type DailyRoom = { name: string; url: string };

function dailyKey() {
  const key = process.env.DAILY_API_KEY;
  if (!key) throw new Error("Video calls are not configured yet.");
  return key;
}

function dailyDomain() {
  const domain = process.env.DAILY_DOMAIN;
  if (!domain) throw new Error("Video calls are not configured yet.");
  return domain.replace(/^https?:\/\//, "").replace(/\/$/, "");
}

async function daily<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`https://api.daily.co/v1${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${dailyKey()}`,
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
  });
  if (!response.ok) throw new Error("Daily video service request failed.");
  return (await response.json()) as T;
}

export async function createDailyRoom(bookingId: string, endsAt: string) {
  const name = `reppd-${bookingId}`;
  try {
    return await daily<DailyRoom>(`/rooms/${name}`);
  } catch {
    const exp = Math.floor(new Date(endsAt).getTime() / 1000) + 60 * 60;
    return daily<DailyRoom>("/rooms", {
      method: "POST",
      body: JSON.stringify({
        name,
        privacy: "private",
        properties: {
          exp,
          start_audio_off: true,
          start_video_off: true,
          enable_recording: false,
          enable_transcription_storage: false,
          enable_live_captions_ui: false,
        },
      }),
    });
  }
}

export async function updateDailyRoomExpiry(roomName: string, endsAt: string) {
  const exp = Math.floor(new Date(endsAt).getTime() / 1000) + 60 * 60;
  await daily<DailyRoom>(`/rooms/${roomName}`, {
    method: "POST",
    body: JSON.stringify({ properties: { exp } }),
  });
}

export async function createDailyToken({
  roomName,
  userName,
  startsAt,
  endsAt,
  transcriptionEnabled = false,
}: {
  roomName: string;
  userName: string;
  startsAt: string;
  endsAt: string;
  transcriptionEnabled?: boolean;
}) {
  const nbf = Math.floor(Date.parse(dailyJoinAvailableAt(startsAt)) / 1000);
  const exp = Math.floor(new Date(endsAt).getTime() / 1000) + 60 * 60;
  const result = await daily<{ token: string }>("/meeting-tokens", {
    method: "POST",
    body: JSON.stringify({
      properties: {
        room_name: roomName,
        user_name: userName,
        nbf,
        exp,
        eject_at_token_exp: true,
        ...(transcriptionEnabled ? {
          // Prebuilt auto-start requires an owner token. Grant a transcription
          // admin token instead; the client starts it only after mutual consent.
          permissions: { canAdmin: ["transcription"] },
        } : {}),
        enable_recording_ui: false,
      },
    }),
  });
  return result.token;
}

export function dailyRoomUrl(roomName: string) {
  return `https://${dailyDomain()}/${roomName}`;
}
