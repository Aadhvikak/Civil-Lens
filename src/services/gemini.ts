const GEMINI_KEY = process.env.EXPO_PUBLIC_GEMINI_API_KEY;

export async function simplifyBill(raw: { latestActionText?: string; titles?: string[] }) {
  if (!GEMINI_KEY) {
    return { simpleTitle: 'Bill Update', summary: raw.latestActionText ?? 'Latest action.' };
  }

  const prompt = `Summarize this U.S. bill info as JSON with a 3-4 word title and 1 sentence summary:
  Titles: ${raw.titles?.join(', ')}
  Latest Action: ${raw.latestActionText}`;

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${GEMINI_KEY}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
    }
  );

  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
  try {
    return JSON.parse(text);
  } catch {
    return { simpleTitle: 'Bill Summary', summary: raw.latestActionText ?? '' };
  }
}

export async function summarizeBillDetails(input: {
  purpose?: string | null;
  enactmentDate?: string | null;
  sponsorName?: string | null;
  sponsorParty?: string | null;
  titles?: string[];
  latestActionText?: string;
  raw?: any;
}) {
  // Build a fallback formatted string in case the model is unavailable
  function fallback() {
    const parts: string[] = [];
    const title = input.titles?.[0] || 'Bill details';
    parts.push(title);
    if (input.purpose) parts.push(`Purpose: ${input.purpose}`);
    if (input.latestActionText) parts.push(`Latest action: ${input.latestActionText}`);
    if (input.enactmentDate) parts.push(`Enactment date: ${input.enactmentDate}`);
    if (input.sponsorName) parts.push(`Sponsor: ${input.sponsorName}${input.sponsorParty ? ` (${input.sponsorParty})` : ''}`);
    // include a small dump of raw keys to help debugging
    if (input.raw) parts.push(`(raw fields: ${Object.keys(input.raw).join(', ')})`);
    return {
      title,
      purposeSummary: input.purpose || input.latestActionText || 'No purpose available.',
      enactmentDate: input.enactmentDate || null,
      sponsor: input.sponsorName ? `${input.sponsorName} (${input.sponsorParty || 'Unknown'})` : null,
      formattedText: parts.join('\n\n'),
    };
  }

  if (!GEMINI_KEY) return fallback();

  // Ask Gemini to return a JSON object with a human-readable formattedText
  const prompt = `Return EXACTLY valid JSON (no surrounding text) with keys: title, purposeSummary, enactmentDate, sponsor, originChamber (if known), formattedText.
The formattedText value should be a short, readable paragraph (2-4 sentences) that summarizes who the bill affects, what it does, enactment date (if any), and the sponsor. Use values from the provided fields.

Provide the following fields for context:
Titles: ${input.titles?.join(', ')}
Purpose: ${input.purpose || ''}
Latest Action: ${input.latestActionText || ''}
Enactment Date: ${input.enactmentDate || ''}
Sponsor: ${input.sponsorName || ''} ${input.sponsorParty ? '(' + input.sponsorParty + ')' : ''}
Raw keys: ${input.raw ? Object.keys(input.raw).join(', ') : ''}
`;

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${GEMINI_KEY}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
      }
    );

    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
    return JSON.parse(text);
  } catch (err) {
    console.error('Gemini summarizeBillDetails failed:', err);
    return fallback();
  }
}
