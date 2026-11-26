import { JWT } from "google-auth-library";

let sheetsClient: JWT | undefined;

export function sheetsConnection(id = process.env.GOOGLE_SHEETS_ID) {
  const spreadsheetId = id?.trim();
  const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim();
  const key = process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, "\n");

  if (!spreadsheetId || !email || !key) {
    throw new Error("Google Sheets credentials are incomplete");
  }

  sheetsClient ??= new JWT({
    email,
    key,
    scopes: ["https://www.googleapis.com/auth/spreadsheets"],
  });

  return {
    client: sheetsClient,
    spreadsheetUrl: `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}`,
  };
}
