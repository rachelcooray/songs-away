import type { Song } from "./types";

// Original music by Tanner Helland, free to use with credit (CC BY 4.0). See public/songs/CREDITS.txt.
export const CREDIT = {
  name: "Tanner Helland",
  url: "https://tannerhelland.com/music.html",
  licence: "https://creativecommons.org/licenses/by/4.0/",
};

const TRACKS: [file: string, title: string, seconds: number][] = [
  ["a-memory-away", "A Memory Away", 126],
  ["clowns", "Clowns", 145],
  ["crossroads", "Crossroads", 242],
  ["daybreak", "Daybreak", 114],
  ["deeper", "Deeper", 258],
  ["defiance", "Defiance", 165],
  ["deserve-to-be-loved", "Deserve to be Loved", 206],
  ["destiny", "Destiny", 211],
  ["faith", "Faith", 306],
  ["familiar-roads", "Familiar Roads", 223],
  ["fate", "Fate", 111],
  ["find-you", "Find You", 103],
  ["from-here", "From Here", 164],
  ["hidden-tears", "Hidden Tears", 106],
  ["home", "Home", 90],
  ["king-of-the-desert", "King of the Desert", 202],
  ["leaving-millie", "Leaving Millie", 153],
  ["lost-islands", "Lost Islands", 94],
  ["nevermore", "Nevermore", 146],
  ["now-or-never", "Now or Never", 86],
  ["retribution", "Retribution", 207],
  ["syntheticity", "Syntheticity", 205],
  ["the-forest-awakes", "The Forest Awakes", 125],
  ["thugs", "Thugs", 173],
  ["unknown", "Unknown", 95],
  ["wild-waters", "Wild Waters", 82],
];

export const builtIn: Song[] = TRACKS.map(([file, title, seconds]) => ({
  id: `builtin-${file}`,
  title,
  artist: CREDIT.name,
  from: CREDIT.name,
  seconds,
  file: `/songs/${file}.mp3`,
}));
