const BASE = "https://api.congress.gov/v3";
const API_KEY = process.env.EXPO_PUBLIC_CONGRESS_API_KEY;

async function makeRequest(url: string) {
  const res = await fetch(url);
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`API request failed: ${res.status} ${text}`);
  }
  return res.json();
}

export async function fetchLatestBills(limit = 4, query?: string) {
  const params = new URLSearchParams({
    api_key: API_KEY ?? "",
    sort: "updateDate+desc",
    limit: String(limit),
  });
  if (query) params.append("query", query);

  const url = `${BASE}/bill?${params.toString()}`;
  console.log("➡️ Fetching bills:", url);

  const data = await makeRequest(url);
  return data?.bills ?? [];
}

export async function fetchBillTitles(
  congress: number,
  billType: string,
  number: number
) {
  const params = new URLSearchParams({
    api_key: API_KEY ?? ""  
  });
  const normalizedBillType = (billType || '').toLowerCase();
  const url = `${BASE}/bill/${congress}/${normalizedBillType}/${number}/titles?${params}`;
  console.log("➡️ Fetching titles:", url);
  const data = await makeRequest(url);
  return data?.titles ?? [];
}

export async function fetchBillDetails(
  congress: number,
  billType: string,
  number: number
) {
  const params = new URLSearchParams({ api_key: API_KEY ?? '' });
  const normalizedBillType = (billType || '').toLowerCase();
  const url = `${BASE}/bill/${congress}/${normalizedBillType}/${number}?${params}`;
  console.log('➡️ Fetching bill details:', url);
  const data = await makeRequest(url);

  const raw = data?.bill ?? data?.bills?.[0] ?? data;

  const sponsorName = raw?.sponsor?.name || raw?.sponsorName || raw?.sponsor;
  const sponsorParty = raw?.sponsor?.party || raw?.sponsorParty;

  const purpose = raw?.purpose || raw?.summary || raw?.shortTitle || '';

  const enacted = raw?.enactedDate || raw?.enactmentDate || raw?.dateEnacted || raw?.lastActionDate || null;

  try {
    console.log('⬇️ Congress.gov bill details raw:', JSON.stringify(raw, null, 2));
  } catch (e) {
    console.log('⬇️ Congress.gov bill details (raw, non-serializable)', raw);
  }

  return {
    sponsorName: sponsorName || null,
    sponsorParty: sponsorParty || null,
    purpose: purpose || null,
    enactmentDate: enacted || null,
    originChamber: raw?.originChamber || raw?.origin || raw?.chamber || raw?.source?.chamber || null,
    committees: raw?.committees || raw?.committee || raw?.committeeNames || null,
    cosponsorCount: raw?.cosponsorsCount || raw?.cosponsorCount || (Array.isArray(raw?.cosponsors) ? raw.cosponsors.length : null),
    raw,
  };
}
