// Asks for the timetable of the network in the address before the app itself has arrived. The file names are checked by a test.
{ const l = document.createElement("link"); l.rel = "preload"; l.as = "fetch"; l.crossOrigin = "";
  l.href = /^#boston(\/|$)/.test(location.hash) ? "/data/mbta-to-2027-03-31-evening.json" : "/data/bart-v72-evening.json";
  if (!/^#(boston\/)?(ride\/)?\d/.test(location.hash)) document.head.append(l); }
