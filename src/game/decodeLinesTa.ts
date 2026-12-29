/**
 * The Tamil lines of the decode exhibits that the engine writes in English (the Tamil puzzle families are worded in
 * full by their own engines). Each line is matched by pattern, so the numbers, the carried pointers ‹1› ‹2› and the
 * names in it are kept and only the words around them change. A line that no pattern fits stays as the engine wrote it.
 *
 * The book cipher's page words read in Tamil too (bookTa.ts), and its answer may be typed in Tamil.
 */
import { bookWordTa } from '../engine/bookTa';
import { nameTa } from './decodeTitlesTa';

/** Things on receipts and ledger lines, and the branches of the harbor books. */
const THINGS_TA: Record<string, string> = {
  'Train ticket': 'ரயில் சீட்டு', Coffee: 'காபி', Lighter: 'லைட்டர்', Rope: 'கயிறு', Gloves: 'கையுறைகள்', Torch: 'டார்ச் விளக்கு',
  Map: 'வரைபடம்', Newspaper: 'செய்தித்தாள்', Batteries: 'பேட்டரிகள்', Padlock: 'பூட்டு', Umbrella: 'குடை', Sandwich: 'சாண்ட்விச்',
  'Rail pass': 'ரயில் பாஸ்', Postcards: 'அஞ்சல் அட்டைகள்',
  Paint: 'பெயிண்ட்', Crates: 'பெட்டிகள்', Nets: 'வலைகள்', Oil: 'எண்ணெய்', Salt: 'உப்பு', Ice: 'ஐஸ்', Lamps: 'விளக்குகள்', Tar: 'தார்',
  Timber: 'மரக்கட்டை', Sailcloth: 'பாய்த்துணி', Barrels: 'பீப்பாய்கள்',
  'North quay': 'வடக்குத் துறை', 'South quay': 'தெற்குத் துறை', 'Fish hall': 'மீன் கூடம்', 'Ice house': 'பனிக்கூடம்', 'Net loft': 'வலை மாடம்',
  'Customs shed': 'சுங்கக் கொட்டகை',
};
const thing = (s: string) => THINGS_TA[s] ?? nameTa(s);

const PLACE_TA: Record<string, string> = { first: 'முதல்', second: 'இரண்டாம்', third: 'மூன்றாம்', fourth: 'நான்காம்', fifth: 'ஐந்தாம்', sixth: 'ஆறாம்' };
const place = (s: string) => PLACE_TA[s] ?? s;

/** What a man in the dilemma does, as the "if" of the line says it. */
const DOES_TA: Record<string, [string, string]> = {
  confesses: ['ஒப்புக்கொண்டு', 'ஒப்புக்கொண்டால்'],
  'stays silent': ['மௌனமாக இருந்து', 'மௌனமாக இருந்தால்'],
  'names the boss': ['தலைவனைக் காட்டிக்கொடுத்து', 'தலைவனைக் காட்டிக்கொடுத்தால்'],
};

/** A number as the engine writes it: digits, a carried pointer, or both (as in $‹1›91). */
const N = '([\\d‹›]+)';
/** A clock time, 21:15 or a carried pointer. */
const T = '([\\d:‹›]+)';
const re = (s: string) => new RegExp(`^${s}$`);

const LINES_TA: [RegExp, (...m: string[]) => string][] = [
  // dial
  [/^Start at 0\.$/, () => '0-இல் தொடங்கு.'],
  [re(`R ${N}`), (_, n) => `வ ${n}`],
  [re(`L ${N}`), (_, n) => `இ ${n}`],
  [re(`Numbers 0 to ${N}, then back to 0\\. R turns up, L turns down\\. The code is where the dial stops after each turn, two digits each\\.`), (_, n) =>
    `எண்கள் 0 முதல் ${n} வரை, பிறகு மீண்டும் 0. வ (வலம்) எண்ணைக் கூட்டும், இ (இடம்) எண்ணைக் குறைக்கும். ஒவ்வொரு சுற்றுக்குப் பிறகும் சுழல் நிற்கும் எண்ணே குறியீடு, ஒவ்வொன்றும் இரண்டு இலக்கம்.`],
  // check
  [/^The last digit is the sum of all the other digits, ignoring tens \(only the ones digit counts\)\.$/, () =>
    'கடைசி இலக்கம் மற்ற எல்லா இலக்கங்களின் கூட்டுத்தொகை, பத்துகளை விட்டுவிட்டு (ஒன்றாம் இட இலக்கம் மட்டுமே கணக்கு).'],
  [re(`Add the digits before the last, counting the 2nd, 4th, \\.\\.\\. digits ${N} times\\. Divide that total by ${N}: what is left over is the last digit\\.`), (_, w, m) =>
    `கடைசிக்கு முந்தைய இலக்கங்களைக் கூட்டுங்கள்; 2-ஆவது, 4-ஆவது, ... இலக்கங்களை ${w} முறை எண்ணுங்கள். அந்தக் கூட்டுத்தொகையை ${m}-ஆல் வகுங்கள்: மீதியே கடைசி இலக்கம்.`],
  [/^Add the digits before the last, counting the 2nd, 4th, \.\.\. digits three times\. The ones digit of that total is the last digit\.$/, () =>
    'கடைசிக்கு முந்தைய இலக்கங்களைக் கூட்டுங்கள்; 2-ஆவது, 4-ஆவது, ... இலக்கங்களை மூன்று முறை எண்ணுங்கள். அந்தக் கூட்டுத்தொகையின் ஒன்றாம் இட இலக்கமே கடைசி இலக்கம்.'],
  // smudge
  [/^Smudged keys: (.+)$/, (_, k) => `கறை படிந்த விசைகள்: ${k}`],
  [/^These are the keys with fingerprint smudges\.$/, () => 'இவை கைரேகைக் கறை படிந்த விசைகள்.'],
  [re(`The PIN has ${N} digits and uses each smudged key once\\.`), (_, n) => `ரகசிய எண்ணில் ${n} இலக்கங்கள்; கறை படிந்த ஒவ்வொரு விசையும் ஒரு முறை வருகிறது.`],
  [/^The (\w+) digit is bigger than the (\w+) digit\.$/, (_, a, b) => `${place(a)} இலக்கம் ${place(b)} இலக்கத்தை விடப் பெரியது.`],
  [re(`The (\\w+) and (\\w+) digits add up to ${N}\\.`), (_, a, b, n) => `${place(a)}, ${place(b)} இலக்கங்களின் கூட்டுத்தொகை ${n}.`],
  [/^The (\w+) digit is even\.$/, (_, a) => `${place(a)} இலக்கம் இரட்டைப்படை.`],
  [/^The (\w+) digit is odd\.$/, (_, a) => `${place(a)} இலக்கம் ஒற்றைப்படை.`],
  // receipt
  [/^(.+): \$▒▒ \(torn off\)$/, (_, i) => `${thing(i)}: $▒▒ (கிழிந்துவிட்டது)`],
  [re(`Tax: ${N}% of the subtotal`), (_, n) => `வரி: இடைக்கூட்டுத்தொகையில் ${n}%`],
  [re(`Paid: \\$${N}`), (_, n) => `கொடுத்தது: $${n}`],
  [re(`Change given: \\$${N}`), (_, n) => `திருப்பிக் கொடுத்த சில்லறை: $${n}`],
  [/^Tax is added on top of the subtotal \(the prices added together\)\. Total = subtotal \+ tax\. Change = money paid - total\.$/, () =>
    'வரி இடைக்கூட்டுத்தொகையின் (விலைகளின் கூட்டு) மேல் சேர்க்கப்படுகிறது. மொத்தம் = இடைக்கூட்டு + வரி. சில்லறை = கொடுத்த பணம் - மொத்தம்.'],
  // zone
  [re(`The watch stopped at ${T}`), (_, t) => `கடிகாரம் ${t}-இல் நின்றது`],
  [/^Ticket: (.+) \(UTC([+-])([\d.‹›]+)\) to (.+) \(UTC([+-])([\d.‹›]+)\)$/, (_, a, sa, oa, b, sb, ob) =>
    `பயணச்சீட்டு: ${nameTa(a)} (உலக நேரம் ${sa}${oa}) இலிருந்து ${nameTa(b)} (உலக நேரம் ${sb}${ob})`],
  [/^The watch was never reset after the flight, so it still shows (.+) time\. Time zones are hours \(and half-hours\) ahead of or behind UTC\. The clock wraps at midnight\.$/, (_, a) =>
    `விமானப் பயணத்துக்குப் பிறகு கடிகாரத்தை மாற்றவே இல்லை, அதனால் அது இன்னும் ${nameTa(a)} நேரத்தையே காட்டுகிறது. ஒவ்வொரு நேர மண்டலமும் உலக நேரத்தை விட சில மணிகள் (அல்லது அரை மணிகள்) முன்னால் அல்லது பின்னால் இருக்கும். நள்ளிரவில் கடிகாரம் மீண்டும் 00:00-இல் தொடங்கும்.`],
  // cooling
  [re(`Found at ${T}, reading ${N} degrees`), (_, t, n) => `${t}-க்குக் கண்டெடுத்தபோது ${n} டிகிரி`],
  [re(`Poured at ${N} degrees`), (_, n) => `ஊற்றியபோது ${n} டிகிரி`],
  [re(`Loses ${N} degrees every hour`), (_, n) => `ஒவ்வொரு மணிக்கும் ${n} டிகிரி குறைகிறது`],
  [/^The loss was steady, the same every hour, from the moment it was poured until it was found\. Count back from the time it was found\.$/, () =>
    'ஊற்றிய நொடியிலிருந்து கண்டெடுக்கும் வரை, ஒவ்வொரு மணிக்கும் ஒரே அளவு சீராகக் குறைந்தது. கண்டெடுத்த நேரத்திலிருந்து பின்னோக்கி எண்ணுங்கள்.'],
  [re(`The clock that stamped the finding runs ${N} minutes fast`), (_, n) => `கண்டெடுத்த நேரத்தைப் பதிவு செய்த கடிகாரம் ${n} நிமிடங்கள் முந்தி ஓடுகிறது`],
  [/^A clock that runs fast shows a later time than the true one, so take those minutes off the time it stamped before counting back\.$/, () =>
    'முந்தி ஓடும் கடிகாரம் உண்மையான நேரத்தை விடப் பிந்தைய நேரத்தைக் காட்டும்; ஆகவே பின்னோக்கி எண்ணும் முன், பதிவான நேரத்திலிருந்து அந்த நிமிடங்களைக் கழியுங்கள்.'],
  // triangulate
  [re(`Tower at ${N}, ${N}: the signal came from exactly ${N} blocks away`), (_, x, y, d) => `கோபுரம் ${x}, ${y}: சமிக்ஞை சரியாக ${d} தெருக்கட்டத் தொலைவிலிருந்து வந்தது`],
  [re(`Streets run on a grid, crossings numbered 0 to ${N} both ways \\(x then y\\)\\. "Blocks away" is counted along the streets: the difference in x plus the difference in y\\.`), (_, n) =>
    `தெருக்கள் கட்டமாக ஓடுகின்றன; சந்திப்புகள் இரு திசைகளிலும் 0 முதல் ${n} வரை எண்ணிடப்பட்டுள்ளன (முதலில் x, பிறகு y). "தெருக்கட்டத் தொலைவு" தெருக்கள் வழியே எண்ணப்படுகிறது: x-இன் வேறுபாடு கூட்டல் y-இன் வேறுபாடு.`],
  // pin
  [re(`Week ${N}: first two digits ${N} and ${N}, last two ${N}`), (_, w, a, b, c) => `வாரம் ${w}: முதல் இரண்டு இலக்கங்கள் ${a}, ${b}; கடைசி இரண்டு ${c}`],
  [re(`Week ${N}: ${N}`), (_, w, p) => `வாரம் ${w}: ${p}`],
  [/^A man who changes his PIN every week does not pick it at random\./, () =>
    'வாரந்தோறும் ரகசிய எண்ணை மாற்றுபவன் அதைத் தற்செயலாகத் தேர்வதில்லை. ஒவ்வொரு புதிய எண்ணையும் முந்தையதிலிருந்து ஒரே நிலையான முறையில், அதிகபட்சம் இரண்டு எளிய படிகளில் உருவாக்குகிறான்: ஒவ்வொரு இலக்கத்துடனும் ஓர் எண்ணைக் கூட்டுவது (9 கூட்டல் 1 என்பது 0), இலக்கங்களைச் சுழற்றி நகர்த்துவது, தலைகீழாக்குவது, அல்லது அடுத்தடுத்த இணைகளை இடம் மாற்றுவது.'],
  // twin
  [/^Copy B, (.+): the same as copy A$/, (_, n) => `இரண்டாம் படி, ${thing(n)}: முதல் படியில் உள்ளதே`],
  [re(`Copy (A|B), (.+): \\$${N}`), (_, c, n, v) => `${c === 'A' ? 'முதல்' : 'இரண்டாம்'} படி, ${thing(n)}: $${v}`],
  [/^One line in one copy was altered by swapping two neighbouring digits\. The genuine copy is the one whose total divides by 11 exactly\.$/, () =>
    'ஒரு படியில் ஒரு வரி, அடுத்தடுத்த இரண்டு இலக்கங்களை இடம் மாற்றித் திருத்தப்பட்டது. மொத்தத் தொகை 11-ஆல் மீதியின்றி வகுபடும் படியே உண்மையானது.'],
  // framing
  [re(`A stallholder: "${N} in every 100 people walked out before the speech ended\\."`), (_, n) => `ஒரு கடைக்காரர்: "பேச்சு முடியும் முன் 100 பேரில் ${n} பேர் வெளியேறினார்கள்."`],
  [re(`The caretaker: "Only ${N} were still in their seats when I locked up\\."`), (_, n) => `காவலாளி: "நான் பூட்டும்போது ${n} பேர் மட்டுமே இருக்கைகளில் இருந்தார்கள்."`],
  [re(`(.+), banging the table: "${N} people, it was packed to the doors!"`), (_, w, n) => `${nameTa(w)}, மேசையைத் தட்டியபடி: "${n} பேர், கதவு வரை கூட்டம்!"`],
  [re(`(.+) says there were ${N} people\\.`), (_, w, n) => `${n} பேர் இருந்தார்கள் என்கிறார் ${nameTa(w)}.`],
  [/^The ones who stayed are whoever did not walk out\. Neither the share nor the count of the ones who stayed is the crowd on its own\.$/, () =>
    'தங்கியவர்கள் என்றால் வெளியேறாதவர்கள். வெளியேறியவர்களின் பங்கோ, தங்கியவர்களின் எண்ணிக்கையோ தனியாகக் கூட்டத்தின் அளவு ஆகாது.'],
  // anchor
  [re(`(.+), banging the table: "${N} crates, no fewer!"`), (_, w, n) => `${nameTa(w)}, மேசையைத் தட்டியபடி: "${n} பெட்டிகள், ஒன்று கூடக் குறையாது!"`],
  [re(`(.+) says there were ${N} crates\\.`), (_, w, n) => `${n} பெட்டிகள் இருந்தன என்கிறார் ${nameTa(w)}.`],
  [re(`Weigh-ticket: truck and load together ${N} kg`), (_, n) => `எடைச் சீட்டு: லாரியும் சரக்கும் சேர்ந்து ${n} கிலோ`],
  [re(`Empty truck: ${N} kg`), (_, n) => `காலி லாரி: ${n} கிலோ`],
  [re(`Each crate is stamped ${N} kg`), (_, n) => `ஒவ்வொரு பெட்டியிலும் ${n} கிலோ என்று முத்திரை`],
  // opposite
  [/^Note taped inside the safe: "The code is the opposite of my birth year\."$/, () => 'பெட்டகத்தின் உள்ளே ஒட்டிய சீட்டு: "குறியீடு என் பிறந்த ஆண்டின் எதிர்."'],
  [/^Opposite means each digit is swapped for the digit that makes 9 with it/, () =>
    'எதிர் என்றால், ஒவ்வொரு இலக்கத்துக்கும் பதிலாக அதனுடன் சேர்ந்து 9 ஆகும் இலக்கம் (0-உம் 9-உம், 1-உம் 8-உம், 2-உம் 7-உம், இப்படியே).'],
  [/^Opposite means the year turned upside down, as if the plate were turned half a turn/, () =>
    'எதிர் என்றால், தகட்டை அரைச் சுற்று திருப்பியது போல ஆண்டைத் தலைகீழாக்குவது (6 என்பது 9 ஆகும், 9 என்பது 6 ஆகும்; 0, 1, 8 அப்படியே இருக்கும்).'],
  [/^Opposite means the year turned upside down \(a 6 becomes a 9/, () =>
    'எதிர் என்றால், ஆண்டைத் தலைகீழாக்கி (6 என்பது 9 ஆகும், 9 என்பது 6 ஆகும்; 0, 1, 8 அப்படியே இருக்கும்), பிறகு ஒவ்வொரு இலக்கத்துக்கும் பதிலாக அதனுடன் சேர்ந்து 9 ஆகும் இலக்கம்.'],
  [re(`The owner turned ${N} in ${N}\\.`), (_, a, y) => `உரிமையாளருக்கு ${y}-இல் ${a} வயது ஆனது.`],
  [re(`The owner was married in ${N}\\.`), (_, y) => `உரிமையாளருக்கு ${y}-இல் திருமணம் நடந்தது.`],
  // offset
  [re(`The witness swears it happened at ${T} by his watch\\.`), (_, t) => `தன் கடிகாரப்படி அது ${t}-க்கு நடந்தது என்று சாட்சி சத்தியம் செய்கிறார்.`],
  [re(`The harbor bell struck at ${T}, and his watch read ${T} at that moment\\.`), (_, b, w) => `துறைமுக மணி ${b}-க்கு அடித்தது; அந்த நொடியில் அவருடைய கடிகாரம் ${w} காட்டியது.`],
  [re(`He set his watch right at ${T}\\.`), (_, t) => `${t}-க்கு அவர் தன் கடிகாரத்தைச் சரியாக வைத்தார்.`],
  [/^The watch is wrong by the same amount all night\. The bell is the one clock that was right\.$/, () =>
    'இரவு முழுவதும் கடிகாரம் ஒரே அளவு தவறாக இருக்கிறது. சரியாக இருந்த ஒரே கடிகாரம் மணிதான்.'],
  [/^A watch that gains or loses keeps the same rate all night\./, () =>
    'முந்தும் அல்லது பிந்தும் கடிகாரம் இரவு முழுவதும் ஒரே வேகத்தில் ஓடும். சரியாக வைத்ததிலிருந்து அது எண்ணிய நேரம், உண்மையில் கடந்த நேரத்துக்கு விகித சமமாக இருக்கும்.'],
  // dilemma
  [re(`If (.+?) (confesses|stays silent|names the boss) and (.+?) (confesses|stays silent|names the boss): (.+?) serves ${N} years, (.+?) serves ${N} years\\.`), (_, a, x, b, y, a2, n, b2, m) =>
    `${nameTa(a)} ${DOES_TA[x][0]}, ${nameTa(b)} ${DOES_TA[y][1]}: ${nameTa(a2)} ${n} ஆண்டுகள், ${nameTa(b2)} ${m} ஆண்டுகள்.`],
  [/^(.+) and (.+) are held in separate rooms and cannot talk\./, (_, a, b) =>
    `${nameTa(a)}, ${nameTa(b)} இருவரும் தனித்தனி அறைகளில் அடைக்கப்பட்டுள்ளனர், பேசிக்கொள்ள முடியாது. மற்றவர் எதைத் தேர்ந்தாலும் ஒவ்வொருவரும் தனக்குச் சிறந்ததையே தேர்வார்கள்; மற்றவரின் தேர்வைப் பார்த்த பிறகும் யாரும் மனம் மாற மாட்டார்கள்.`],
  // mirror
  [/^(.+) writes every amount as a palindrome, a number that reads the same backwards\./, (_, w) =>
    `${nameTa(w)} எல்லாத் தொகைகளையும் முன்னிருந்தும் பின்னிருந்தும் ஒரே மாதிரி படிக்கும் எண்ணாகவே எழுதுகிறார். ${nameTa(w)} பெயரில் உள்ள ஒரு பதிவு மட்டும், அதன் கடைசி இலக்கத்தை மாற்றிப் போலியாக்கப்பட்டது.`],
  // benford
  [/^(.+), leading digits 1 to 9: (.+)$/, (_, b, list) => `${thing(b)}, முதல் இலக்கம் 1 முதல் 9: ${list}`],
  [/^In honest books about 3 entries in 10 begin with a 1/, () =>
    'நேர்மையான கணக்குகளில் 10 பதிவுகளில் ஏறக்குறைய 3 பதிவுகள் 1-இல் தொடங்கும்; முதல் இலக்கம் கூடும் ஒவ்வொரு முறையும் எண்ணிக்கை குறையும், மீண்டும் கூடாது. 100-இல் 25 முதல் 36 வரை 1-இல் தொடங்குவது இயல்பு. சரியாக ஒரு கிளை மட்டுமே தன் தொகைகளைப் புனைந்தது.'],
  // book: the page's words in Tamil too, and the player types the Tamil words
  [/^p(\d+) l(\d+): (.+)$/, (_, p, l, ws) => `ப${p} வ${l}: ${ws.split(' ').map(bookWordTa).join(' ')}`],
  // a name or a thing with an amount (receipt prices, mirror entries)
  [re(`(.+): \\$${N}`), (_, w, n) => `${thing(w)}: $${n}`],
];

/** A decode exhibit line in Tamil, or the English one when no Tamil wording fits it yet. */
export function lineTa(line: string): string {
  for (const [pattern, say] of LINES_TA) {
    const m = line.match(pattern);
    if (m) return say(...m);
  }
  return line;
}
