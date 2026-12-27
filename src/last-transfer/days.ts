// Written by scripts/import_day.py. Each file is named after the first date it serves; the letters give the file of each date from `first` on.
export const DAYS: Record<string, { first: string; files: string[]; days: string }> = {
 "bart": {
  "first": "2026-12-26",
  "files": [
   "/data/day-bart-20261226.json",
   "/data/day-bart-20261227.json",
   "/data/day-bart-20261228.json",
   "/data/day-bart-20261231.json",
   "/data/day-bart-20270101.json",
   "/data/day-bart-20270111.json",
   "/data/day-bart-20270116.json",
   "/data/day-bart-20270117.json"
  ],
  "days": "abcccdeabcccccabfffffghgffffghfffffghfffffghfffffghgffffghfffffghfffffghfffffghfffffghfffffghfffffghfffffghfffffghfffffghfffffghfffffghfffffghfffffghhffffghfffffghfffffghfffffghfffffghfffffghfffffghfffffghfffffghfffffghfffffgh"
 },
 "boston": {
  "first": "2026-12-26",
  "files": [
   "/data/day-boston-20261226.json",
   "/data/day-boston-20261227.json",
   "/data/day-boston-20261228.json",
   "/data/day-boston-20261231.json",
   "/data/day-boston-20270101.json",
   "/data/day-boston-20270105.json",
   "/data/day-boston-20270108.json",
   "/data/day-boston-20270118.json",
   "/data/day-boston-20270314.json"
  ],
  "days": "abcccdeabcfccgabccccgabhcccgabccccgabccccgabccccgabhcccgabccccgabccccgabccccgaiccccgabccccgabccc"
 }
};
