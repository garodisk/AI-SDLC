// `npm run dev` starts the web app, which opens the browser, with this in front of it: it waits
// until the API answers its health check. The first start on Supabase creates the tables and the
// sample data over the network, which takes a while, and a sign-in tried before the API is up
// fails. Usage: node scripts/wait-for-api.mjs <the API's port>
const url = `http://127.0.0.1:${process.argv[2]}/api/health`;
const GIVE_UP_AFTER_SECONDS = 180;
const ASK_EVERY_MS = 500;
const ANSWER_WITHIN_MS = 2000;

async function isUp() {
  try {
    return (await fetch(url, { signal: AbortSignal.timeout(ANSWER_WITHIN_MS) })).ok;
  } catch {
    return false; // nothing is listening yet
  }
}

console.log('Waiting for the API to start (the first start on Supabase creates the tables and the sample data, so it can take a minute)…');
const giveUpAt = Date.now() + GIVE_UP_AFTER_SECONDS * 1000;
while (!(await isUp())) {
  if (Date.now() > giveUpAt) {
    console.error(`\nThe API didn't start within ${GIVE_UP_AFTER_SECONDS} seconds. Its output above says why, if it said anything.`);
    process.exit(1);
  }
  await new Promise((resolve) => setTimeout(resolve, ASK_EVERY_MS));
}
