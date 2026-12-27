// Asks for the timetable of the network in the address before the app itself has arrived; the app takes this reply. The file names are checked by a test.
if (!/^#(boston\/)?(ride\/)?\d/.test(location.hash)) {
  const url = /^#boston(\/|$)/.test(location.hash) ? "/data/mbta-to-2027-03-31-evening.json" : "/data/bart-v72-evening.json", reply = fetch(url);
  reply.catch(() => {}); // the app says so if it failed
  window.early = { url, reply };
}
