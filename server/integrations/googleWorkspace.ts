export interface GmailMessagePayload {
  gmailId: string;
  threadId: string;
  fromEmail: string;
  fromName: string;
  subject: string;
  snippet: string;
  bodyText: string;
  receivedAt: string;
}

export interface CalendarBusyPeriod {
  start: string;
  end: string;
}

export interface GoogleCalendarEventItem {
  id: string;
  summary: string;
  startIso: string;
  endIso: string;
  location: string | null;
  htmlLink: string | null;
}

function decodeBase64Url(input: string): string {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  return Buffer.from(normalized, 'base64').toString('utf-8');
}

function extractPlainBodyFromPayload(payload: any): string {
  if (!payload) return '';
  if (payload.mimeType === 'text/plain' && payload.body?.data) {
    return decodeBase64Url(payload.body.data);
  }
  if (Array.isArray(payload.parts)) {
    for (const part of payload.parts) {
      if (part.mimeType === 'text/plain' && part.body?.data) {
        return decodeBase64Url(part.body.data);
      }
    }
    for (const part of payload.parts) {
      const nested = extractPlainBodyFromPayload(part);
      if (nested) return nested;
    }
  }
  if (payload.body?.data) {
    return decodeBase64Url(payload.body.data).replace(/<[^>]+>/g, ' ');
  }
  return '';
}

function parseFromHeader(rawFrom: string): { name: string; email: string } {
  const match = rawFrom.match(/^(?:"?([^"]*)"?\s*)?<([^>]+)>$/);
  if (match) {
    return {
      name: (match[1] || match[2]).trim(),
      email: match[2].trim(),
    };
  }
  return { name: rawFrom.trim(), email: rawFrom.trim() };
}

export async function fetchRecentGmailMessages(
  accessToken: string,
  maxResults = 15,
  query = 'in:inbox'
): Promise<GmailMessagePayload[]> {
  const listUrl = new URL('https://gmail.googleapis.com/gmail/v1/users/me/messages');
  listUrl.searchParams.set('maxResults', String(maxResults));
  if (query) listUrl.searchParams.set('q', query);

  const listRes = await fetch(listUrl.toString(), {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!listRes.ok) {
    const errText = await listRes.text();
    throw new Error(`Gmail API error (${listRes.status}): ${errText}`);
  }

  const listData = (await listRes.json()) as { messages?: Array<{ id: string }> };
  const messageIds = listData.messages ?? [];
  if (messageIds.length === 0) return [];

  const detailed: GmailMessagePayload[] = [];
  for (const item of messageIds.slice(0, maxResults)) {
    const msgRes = await fetch(
      `https://gmail.googleapis.com/gmail/v1/users/me/messages/${item.id}?format=full`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    if (!msgRes.ok) continue;
    const msg = (await msgRes.json()) as any;
    const headers: Array<{ name: string; value: string }> = msg.payload?.headers ?? [];
    const getHeader = (name: string) =>
      headers.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value ?? '';

    const { name, email } = parseFromHeader(getHeader('From'));
    const subject = getHeader('Subject') || '(No Subject)';
    const dateStr = getHeader('Date');
    const receivedAt = dateStr ? new Date(dateStr).toISOString() : new Date().toISOString();
    const bodyText =
      extractPlainBodyFromPayload(msg.payload).trim() || msg.snippet || '';

    detailed.push({
      gmailId: msg.id,
      threadId: msg.threadId || msg.id,
      fromEmail: email,
      fromName: name,
      subject,
      snippet: msg.snippet || bodyText.slice(0, 140),
      bodyText: bodyText.slice(0, 6000),
      receivedAt,
    });
  }

  return detailed;
}

export async function sendGmailMessage(params: {
  accessToken: string;
  to: string;
  subject: string;
  bodyText: string;
  threadId?: string;
}): Promise<{ id: string; threadId: string }> {
  const mimeLines = [
    `To: ${params.to}`,
    `Subject: ${params.subject}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    '',
    params.bodyText,
  ];
  const raw = Buffer.from(mimeLines.join('\r\n'))
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

  const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${params.accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      raw,
      ...(params.threadId ? { threadId: params.threadId } : {}),
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to send Gmail message (${res.status}): ${errText}`);
  }

  const data = (await res.json()) as { id: string; threadId: string };
  return data;
}

export async function listGoogleCalendarEvents(params: {
  accessToken: string;
  timeMinIso?: string;
  timeMaxIso?: string;
  maxResults?: number;
}): Promise<GoogleCalendarEventItem[]> {
  const now = new Date();
  const timeMin = params.timeMinIso || now.toISOString();
  const timeMax =
    params.timeMaxIso || new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();

  const url = new URL('https://www.googleapis.com/calendar/v3/calendars/primary/events');
  url.searchParams.set('singleEvents', 'true');
  url.searchParams.set('orderBy', 'startTime');
  url.searchParams.set('timeMin', timeMin);
  url.searchParams.set('timeMax', timeMax);
  url.searchParams.set('maxResults', String(params.maxResults ?? 40));

  const res = await fetch(url.toString(), {
    headers: { Authorization: `Bearer ${params.accessToken}` },
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Google Calendar API error (${res.status}): ${errText}`);
  }

  const data = (await res.json()) as { items?: any[] };
  return (data.items ?? [])
    .filter((item) => item.start && item.end)
    .map((item) => ({
      id: item.id,
      summary: item.summary || 'Busy',
      startIso: item.start.dateTime || `${item.start.date}T00:00:00Z`,
      endIso: item.end.dateTime || `${item.end.date}T23:59:59Z`,
      location: item.location || null,
      htmlLink: item.htmlLink || null,
    }));
}

export async function getGoogleCalendarFreeBusy(params: {
  accessToken: string;
  timeMinIso: string;
  timeMaxIso: string;
  timeZone: string;
}): Promise<CalendarBusyPeriod[]> {
  const res = await fetch('https://www.googleapis.com/calendar/v3/freeBusy', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${params.accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      timeMin: params.timeMinIso,
      timeMax: params.timeMaxIso,
      timeZone: params.timeZone,
      items: [{ id: 'primary' }],
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Calendar FreeBusy API error (${res.status}): ${errText}`);
  }

  const data = (await res.json()) as any;
  return data?.calendars?.primary?.busy ?? [];
}

export async function createGoogleCalendarEvent(params: {
  accessToken: string;
  summary: string;
  description: string;
  location: string;
  startIso: string;
  endIso: string;
  timeZone: string;
}): Promise<{ id: string; htmlLink: string | null }> {
  const res = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${params.accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      summary: params.summary,
      description: params.description,
      location: params.location,
      start: { dateTime: params.startIso, timeZone: params.timeZone },
      end: { dateTime: params.endIso, timeZone: params.timeZone },
      reminders: {
        useDefault: false,
        overrides: [
          { method: 'email', minutes: 1440 },
          { method: 'popup', minutes: 30 },
        ],
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to create Calendar event (${res.status}): ${errText}`);
  }

  const data = (await res.json()) as { id: string; htmlLink?: string };
  return { id: data.id, htmlLink: data.htmlLink ?? null };
}
